// Optional Non-Destructive SQL Server -> MySQL Replica Migration Engine
// Reads from Microsoft SQL Server in strictly read-only mode, maps SQL Server types to MySQL 8/MariaDB,
// creates replica tables, transfers records in batches, and verifies source vs target row counts.

import mysql from 'mysql2/promise';
import sql from 'mssql';
import { decryptSecret } from './dbConnector.ts';
import type { DirectDbConfig, MigrationReport, MigrationTableResult } from '../src/types.ts';

export interface MysqlTargetConfig {
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
}

export function mapSqlServerTypeToMysql(
  sqlType: string,
  maxLen: number | null,
  precision: number | null,
  scale: number | null
): string {
  const t = sqlType.toLowerCase();
  if (t === 'bit') return 'TINYINT(1)';
  if (t === 'tinyint') return 'TINYINT UNSIGNED';
  if (t === 'smallint') return 'SMALLINT';
  if (t === 'int') return 'INT';
  if (t === 'bigint') return 'BIGINT';
  if (t === 'float' || t === 'real') return 'DOUBLE';
  if (t === 'money' || t === 'smallmoney') return 'DECIMAL(19,4)';
  if (t === 'decimal' || t === 'numeric') {
    const p = Math.min(Math.max(precision || 18, 1), 65);
    const s = Math.min(Math.max(scale || 2, 0), 30);
    return `DECIMAL(${p},${s})`;
  }
  if (t === 'date') return 'DATE';
  if (t === 'time') return 'TIME';
  if (t === 'datetime' || t === 'datetime2' || t === 'smalldatetime' || t === 'datetimeoffset') {
    return 'DATETIME';
  }
  if (t === 'uniqueidentifier') return 'CHAR(36)';
  if (t === 'binary' || t === 'varbinary' || t === 'image') return 'LONGBLOB';
  if (t === 'xml' || t === 'text' || t === 'ntext') return 'LONGTEXT';
  if (t === 'char' || t === 'nchar') {
    const len = maxLen && maxLen > 0 && maxLen <= 255 ? maxLen : 64;
    return `CHAR(${len})`;
  }
  if (t === 'varchar' || t === 'nvarchar') {
    if (!maxLen || maxLen < 0 || maxLen > 1000) return 'LONGTEXT';
    return `VARCHAR(${maxLen})`;
  }
  return 'TEXT';
}

export async function runSqlServerToMysqlMigration(
  sourceCfg: DirectDbConfig,
  targetCfg: MysqlTargetConfig,
  selectedTables: string[]
): Promise<MigrationReport> {
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const results: MigrationTableResult[] = [];

  const sourcePassword = decryptSecret(sourceCfg.encryptedPassword);
  const mssqlPool = new sql.ConnectionPool({
    server: sourceCfg.host,
    port: Number(sourceCfg.port || 1433),
    database: sourceCfg.database,
    user: sourceCfg.username,
    password: sourcePassword,
    connectionTimeout: 10000,
    requestTimeout: 30000,
    options: {
      encrypt: Boolean(sourceCfg.encrypt),
      trustServerCertificate: sourceCfg.trustServerCertificate !== false,
    },
  });

  await mssqlPool.connect();

  const targetDbSafe = targetCfg.database.replace(/`/g, '');
  const bootstrapConn = await mysql.createConnection({
    host: targetCfg.host || '127.0.0.1',
    port: Number(targetCfg.port || 3306),
    user: targetCfg.username || 'root',
    password: targetCfg.password || '',
  });
  await bootstrapConn.query(
    `CREATE DATABASE IF NOT EXISTS \`${targetDbSafe}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await bootstrapConn.end();

  const mysqlConn = await mysql.createConnection({
    host: targetCfg.host || '127.0.0.1',
    port: Number(targetCfg.port || 3306),
    user: targetCfg.username || 'root',
    password: targetCfg.password || '',
    database: targetDbSafe,
  });

  try {
    // Discover valid SQL Server tables & columns
    const colRes = await mssqlPool.request().query(`
      SELECT TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME, DATA_TYPE,
             CHARACTER_MAXIMUM_LENGTH, NUMERIC_PRECISION, NUMERIC_SCALE, IS_NULLABLE
      FROM INFORMATION_SCHEMA.COLUMNS
      ORDER BY TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION
    `);

    const pkRes = await mssqlPool.request().query(`
      SELECT ku.TABLE_SCHEMA, ku.TABLE_NAME, ku.COLUMN_NAME
      FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS tc
      JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE ku
        ON tc.CONSTRAINT_NAME = ku.CONSTRAINT_NAME AND tc.TABLE_SCHEMA = ku.TABLE_SCHEMA
      WHERE tc.CONSTRAINT_TYPE = 'PRIMARY KEY'
    `);

    const pkMap = new Map<string, string[]>();
    for (const r of pkRes.recordset || []) {
      const key = `${r.TABLE_SCHEMA}.${r.TABLE_NAME}`;
      if (!pkMap.has(key)) pkMap.set(key, []);
      pkMap.get(key)!.push(String(r.COLUMN_NAME));
    }

    const tableCols = new Map<string, Array<{
      name: string;
      mysqlType: string;
      nullable: boolean;
    }>>();

    for (const r of colRes.recordset || []) {
      const fullName = `${r.TABLE_SCHEMA}.${r.TABLE_NAME}`;
      if (!tableCols.has(fullName)) tableCols.set(fullName, []);
      tableCols.get(fullName)!.push({
        name: String(r.COLUMN_NAME),
        mysqlType: mapSqlServerTypeToMysql(
          String(r.DATA_TYPE),
          r.CHARACTER_MAXIMUM_LENGTH !== null ? Number(r.CHARACTER_MAXIMUM_LENGTH) : null,
          r.NUMERIC_PRECISION !== null ? Number(r.NUMERIC_PRECISION) : null,
          r.NUMERIC_SCALE !== null ? Number(r.NUMERIC_SCALE) : null
        ),
        nullable: String(r.IS_NULLABLE).toUpperCase() === 'YES',
      });
    }

    for (const tbl of selectedTables) {
      const cols = tableCols.get(tbl);
      if (!cols || cols.length === 0) {
        results.push({
          tableName: tbl,
          sourceCount: 0,
          targetCount: 0,
          insertedOrUpdated: 0,
          matched: false,
          errors: [`Table "${tbl}" not found in SQL Server schema.`],
        });
        continue;
      }

      const [schemaPart, namePart] = tbl.includes('.') ? tbl.split('.', 2) : ['dbo', tbl];
      const safeTargetTable = namePart.replace(/[^A-Za-z0-9_]/g, '_');
      const pkCols = pkMap.get(tbl) || [];
      const errors: string[] = [];

      const colDefs = cols.map((c) => {
        const safeCol = `\`${c.name.replace(/`/g, '``')}\``;
        const nullSql = pkCols.includes(c.name) ? 'NOT NULL' : c.nullable ? 'NULL' : 'NOT NULL';
        return `${safeCol} ${c.mysqlType} ${nullSql}`;
      });
      if (pkCols.length > 0 && pkCols.every((pk) => cols.some((c) => c.name === pk))) {
        colDefs.push(`PRIMARY KEY (${pkCols.map((pk) => `\`${pk.replace(/`/g, '``')}\``).join(', ')})`);
      }

      await mysqlConn.query(
        `CREATE TABLE IF NOT EXISTS \`${safeTargetTable}\` (${colDefs.join(', ')}) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
      );

      const mssqlSchema = `[${schemaPart.replace(/\]/g, ']]')}]`;
      const mssqlTable = `[${namePart.replace(/\]/g, ']]')}]`;

      const countRes = await mssqlPool.request().query(`SELECT COUNT(*) AS cnt FROM ${mssqlSchema}.${mssqlTable}`);
      const sourceCount = Number(countRes.recordset?.[0]?.cnt || 0);

      const dataRes = await mssqlPool.request().query(`SELECT * FROM ${mssqlSchema}.${mssqlTable}`);
      const rows = (dataRes.recordset || []) as Array<Record<string, unknown>>;

      let transferred = 0;
      const colNamesSql = cols.map((c) => `\`${c.name.replace(/`/g, '``')}\``).join(', ');
      const placeholders = cols.map(() => '?').join(', ');
      const updateSql =
        pkCols.length > 0
          ? `ON DUPLICATE KEY UPDATE ${cols
              .filter((c) => !pkCols.includes(c.name))
              .map((c) => `\`${c.name.replace(/`/g, '``')}\` = VALUES(\`${c.name.replace(/`/g, '``')}\`)`)
              .join(', ')}`
          : '';

      const insertVerb = pkCols.length > 0 ? 'INSERT INTO' : 'INSERT IGNORE INTO';
      const sqlStmt = `${insertVerb} \`${safeTargetTable}\` (${colNamesSql}) VALUES (${placeholders}) ${updateSql}`;

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const vals = cols.map((c) => {
          const v = row[c.name];
          if (v === undefined || v === null) return null;
          if (v instanceof Date) return v.toISOString().slice(0, 19).replace('T', ' ');
          if (typeof v === 'boolean') return v ? 1 : 0;
          return v;
        });
        try {
          await mysqlConn.query(sqlStmt, vals);
          transferred++;
        } catch (err) {
          if (errors.length < 20) {
            errors.push(`Row ${i + 1}: ${err instanceof Error ? err.message : String(err)}`);
          }
        }
      }

      const [targetCountRows] = await mysqlConn.query<mysql.RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM \`${safeTargetTable}\``
      );
      const targetCount = Number(targetCountRows[0]?.cnt || 0);

      results.push({
        tableName: tbl,
        sourceCount,
        targetCount,
        insertedOrUpdated: transferred,
        matched: sourceCount === targetCount && errors.length === 0,
        errors,
      });
    }
  } finally {
    await mssqlPool.close().catch(() => {});
    await mysqlConn.end().catch(() => {});
  }

  const finishedAt = new Date().toISOString();
  const hasFailures = results.some((r) => !r.matched || r.errors.length > 0);
  return {
    id: `MIG-${Date.now().toString(36).toUpperCase()}`,
    startedAt,
    finishedAt,
    durationMs: Date.now() - t0,
    sourceServer: `${sourceCfg.host}:${sourceCfg.port}`,
    sourceDatabase: sourceCfg.database,
    targetDatabase: targetCfg.database,
    tables: results,
    status: results.length === 0 ? 'Failed' : hasFailures ? 'Completed with Warnings' : 'Completed',
  };
}
