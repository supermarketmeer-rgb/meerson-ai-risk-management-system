// Secure Direct Database-to-Database Connector (Read-Only)
// Supports MySQL (XAMPP / Cloud MySQL) via mysql2 and Microsoft SQL Server via mssql.
// All credentials are encrypted server-side using AES-256-GCM; table/column identifiers
// are strictly validated against live INFORMATION_SCHEMA metadata to prevent SQL injection.

import crypto from 'crypto';
import mysql from 'mysql2/promise';
import sql from 'mssql';
import type { DirectDbConfig } from '../src/types.ts';

function getEncryptionKey(): Buffer {
  const raw =
    process.env.MEERSON_CREDENTIAL_SECRET ||
    process.env.GEMINI_API_KEY ||
    'meerson-risk-local-integration-secret-key';
  return crypto.createHash('sha256').update(raw).digest();
}

export function encryptSecret(plain: string): string {
  if (!plain) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

export function decryptSecret(payload?: string): string {
  if (!payload || !payload.includes(':')) return '';
  const parts = payload.split(':');
  if (parts.length !== 3) return '';
  try {
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const data = Buffer.from(parts[2], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

export interface DiscoveredColumn {
  name: string;
  dataType: string;
  nullable: boolean;
}

export interface DiscoveredTable {
  schema: string;
  name: string;
  fullName: string;
  type: 'TABLE' | 'VIEW';
  columns: DiscoveredColumn[];
}

export interface DbConnectionTestResult {
  ok: boolean;
  engine: 'mysql' | 'mssql';
  host: string;
  port: number;
  database: string;
  latencyMs: number;
  serverVersion?: string;
  tableCount?: number;
  error?: string;
}

async function withMysqlConn<T>(cfg: DirectDbConfig, fn: (conn: mysql.Connection) => Promise<T>): Promise<T> {
  const password = decryptSecret(cfg.encryptedPassword);
  const conn = await mysql.createConnection({
    host: cfg.host || '127.0.0.1',
    port: Number(cfg.port || 3306),
    user: cfg.username || 'root',
    password,
    database: cfg.database || undefined,
    connectTimeout: Math.min(Math.max(cfg.timeoutMs || 6000, 2000), 20000),
  });
  try {
    return await fn(conn);
  } finally {
    await conn.end().catch(() => {});
  }
}

async function withMssqlPool<T>(cfg: DirectDbConfig, fn: (pool: sql.ConnectionPool) => Promise<T>): Promise<T> {
  const password = decryptSecret(cfg.encryptedPassword);
  const pool = new sql.ConnectionPool({
    server: cfg.host || '127.0.0.1',
    port: Number(cfg.port || 1433),
    database: cfg.database,
    user: cfg.username,
    password,
    connectionTimeout: Math.min(Math.max(cfg.timeoutMs || 8000, 2000), 25000),
    requestTimeout: 15000,
    options: {
      encrypt: Boolean(cfg.encrypt),
      trustServerCertificate: cfg.trustServerCertificate !== false,
    },
  });
  await pool.connect();
  try {
    return await fn(pool);
  } finally {
    await pool.close().catch(() => {});
  }
}

export async function testDirectDbConnection(cfg: DirectDbConfig): Promise<DbConnectionTestResult> {
  const started = Date.now();
  try {
    if (!cfg.host || !cfg.database) {
      return {
        ok: false,
        engine: cfg.engine,
        host: cfg.host || '',
        port: cfg.port,
        database: cfg.database || '',
        latencyMs: Date.now() - started,
        error: 'Host and Database Name are required.',
      };
    }

    if (cfg.engine === 'mysql') {
      return await withMysqlConn(cfg, async (conn) => {
        const [verRows] = await conn.query<mysql.RowDataPacket[]>('SELECT VERSION() AS ver');
        const [tblRows] = await conn.query<mysql.RowDataPacket[]>(
          `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ?`,
          [cfg.database]
        );
        return {
          ok: true,
          engine: 'mysql',
          host: cfg.host,
          port: cfg.port,
          database: cfg.database,
          latencyMs: Date.now() - started,
          serverVersion: String(verRows[0]?.ver || 'MySQL'),
          tableCount: Number(tblRows[0]?.cnt || 0),
        };
      });
    } else {
      return await withMssqlPool(cfg, async (pool) => {
        const verRes = await pool.request().query('SELECT @@VERSION AS ver');
        const tblRes = await pool
          .request()
          .query(`SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE IN ('BASE TABLE','VIEW')`);
        const rawVer = String(verRes.recordset?.[0]?.ver || 'SQL Server').split('\n')[0].trim();
        return {
          ok: true,
          engine: 'mssql',
          host: cfg.host,
          port: cfg.port,
          database: cfg.database,
          latencyMs: Date.now() - started,
          serverVersion: rawVer,
          tableCount: Number(tblRes.recordset?.[0]?.cnt || 0),
        };
      });
    }
  } catch (err) {
    return {
      ok: false,
      engine: cfg.engine,
      host: cfg.host,
      port: cfg.port,
      database: cfg.database,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function discoverDbSchema(cfg: DirectDbConfig): Promise<DiscoveredTable[]> {
  if (cfg.engine === 'mysql') {
    return withMysqlConn(cfg, async (conn) => {
      const [rows] = await conn.query<mysql.RowDataPacket[]>(
        `SELECT t.TABLE_SCHEMA, t.TABLE_NAME, t.TABLE_TYPE, c.COLUMN_NAME, c.DATA_TYPE, c.IS_NULLABLE
         FROM INFORMATION_SCHEMA.TABLES t
         JOIN INFORMATION_SCHEMA.COLUMNS c
           ON c.TABLE_SCHEMA = t.TABLE_SCHEMA AND c.TABLE_NAME = t.TABLE_NAME
         WHERE t.TABLE_SCHEMA = ?
         ORDER BY t.TABLE_NAME, c.ORDINAL_POSITION`,
        [cfg.database]
      );
      const map = new Map<string, DiscoveredTable>();
      for (const r of rows) {
        const name = String(r.TABLE_NAME);
        if (!map.has(name)) {
          map.set(name, {
            schema: String(r.TABLE_SCHEMA),
            name,
            fullName: name,
            type: String(r.TABLE_TYPE).includes('VIEW') ? 'VIEW' : 'TABLE',
            columns: [],
          });
        }
        map.get(name)!.columns.push({
          name: String(r.COLUMN_NAME),
          dataType: String(r.DATA_TYPE),
          nullable: String(r.IS_NULLABLE).toUpperCase() === 'YES',
        });
      }
      return Array.from(map.values());
    });
  } else {
    return withMssqlPool(cfg, async (pool) => {
      const res = await pool.request().query(
        `SELECT t.TABLE_SCHEMA, t.TABLE_NAME, t.TABLE_TYPE, c.COLUMN_NAME, c.DATA_TYPE, c.IS_NULLABLE
         FROM INFORMATION_SCHEMA.TABLES t
         JOIN INFORMATION_SCHEMA.COLUMNS c
           ON c.TABLE_SCHEMA = t.TABLE_SCHEMA AND c.TABLE_NAME = t.TABLE_NAME
         WHERE t.TABLE_TYPE IN ('BASE TABLE','VIEW')
         ORDER BY t.TABLE_SCHEMA, t.TABLE_NAME, c.ORDINAL_POSITION`
      );
      const map = new Map<string, DiscoveredTable>();
      for (const r of res.recordset || []) {
        const schema = String(r.TABLE_SCHEMA);
        const name = String(r.TABLE_NAME);
        const fullName = `${schema}.${name}`;
        if (!map.has(fullName)) {
          map.set(fullName, {
            schema,
            name,
            fullName,
            type: String(r.TABLE_TYPE).includes('VIEW') ? 'VIEW' : 'TABLE',
            columns: [],
          });
        }
        map.get(fullName)!.columns.push({
          name: String(r.COLUMN_NAME),
          dataType: String(r.DATA_TYPE),
          nullable: String(r.IS_NULLABLE).toUpperCase() === 'YES',
        });
      }
      return Array.from(map.values());
    });
  }
}

export async function fetchReadOnlyTableRows(
  cfg: DirectDbConfig,
  tableFullName: string,
  limit: number = 10
): Promise<{ headers: string[]; rows: Record<string, unknown>[] }> {
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 2000);
  const tables = await discoverDbSchema(cfg);
  const matched = tables.find((t) => t.fullName === tableFullName || t.name === tableFullName);
  if (!matched) {
    throw new Error(`Table "${tableFullName}" was not found in database "${cfg.database}".`);
  }

  const headers = matched.columns.map((c) => c.name);
  if (cfg.engine === 'mysql') {
    const safeIdent = `\`${matched.name.replace(/`/g, '``')}\``;
    return withMysqlConn(cfg, async (conn) => {
      const [rows] = await conn.query<mysql.RowDataPacket[]>(`SELECT * FROM ${safeIdent} LIMIT ?`, [safeLimit]);
      const normalized = rows.map((r) => {
        const obj: Record<string, unknown> = {};
        for (const h of headers) {
          const v = r[h];
          obj[h] = v instanceof Date ? v.toISOString().slice(0, 10) : v ?? '';
        }
        return obj;
      });
      return { headers, rows: normalized };
    });
  } else {
    const safeSchema = `[${matched.schema.replace(/\]/g, ']]')}]`;
    const safeTable = `[${matched.name.replace(/\]/g, ']]')}]`;
    return withMssqlPool(cfg, async (pool) => {
      const res = await pool
        .request()
        .input('lim', sql.Int, safeLimit)
        .query(`SELECT TOP (@lim) * FROM ${safeSchema}.${safeTable}`);
      const normalized = (res.recordset || []).map((r: Record<string, unknown>) => {
        const obj: Record<string, unknown> = {};
        for (const h of headers) {
          const v = r[h];
          obj[h] = v instanceof Date ? v.toISOString().slice(0, 10) : v ?? '';
        }
        return obj;
      });
      return { headers, rows: normalized };
    });
  }
}
