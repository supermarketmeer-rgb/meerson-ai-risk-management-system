// MySQL / XAMPP Auto-Initialization & Persistence Adapter for MeerSon AI Risk Management System
// Automatically creates the database and tables on first run (XAMPP locally or Cloud MySQL),
// seeds initial data, and syncs relational tables + full state snapshot on every save.

import mysql from 'mysql2/promise';
import type { DatabaseState } from './store.ts';

export interface MysqlStatus {
  connected: boolean;
  host: string;
  port: number;
  database: string;
  error?: string;
}

const DB_HOST = process.env.DB_HOST || process.env.MYSQLHOST || '127.0.0.1';
const DB_PORT = Number(process.env.DB_PORT || process.env.MYSQLPORT || 3306);
const DB_USER = process.env.DB_USER || process.env.MYSQLUSER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD ?? process.env.MYSQLPASSWORD ?? '';
const DB_NAME = process.env.DB_NAME || process.env.MYSQLDATABASE || 'meerson_risk_db';

let pool: mysql.Pool | null = null;
let status: MysqlStatus = {
  connected: false,
  host: DB_HOST,
  port: DB_PORT,
  database: DB_NAME,
};

let syncTimer: NodeJS.Timeout | null = null;
let syncInFlight = false;
let pendingState: DatabaseState | null = null;

export function getMysqlStatus(): MysqlStatus {
  return { ...status };
}

export async function authenticateMysqlUser(usernameOrEmail: string, password: string): Promise<{
  id: string;
  username: string;
  name: string;
  email: string;
  roleId: string;
  roleName: string;
  branchScope: string;
  active: boolean;
  isDeveloperSuperAdmin: boolean;
  modulePermissions?: Record<string, 'none' | 'read' | 'write'>;
} | null> {
  if (!pool || !status.connected) return null;
  const clean = usernameOrEmail.trim().toLowerCase();
  const [rows] = await pool.query<mysql.RowDataPacket[]>(
    `SELECT id, username, password, name, email, role_id, role_name, branch_scope, active, is_developer_super_admin, module_permissions_json
     FROM users
     WHERE (LOWER(username) = ? OR LOWER(email) = ?) AND active = 1
     LIMIT 1`,
    [clean, clean]
  );
  if (!rows || rows.length === 0) return null;
  const u = rows[0];
  if (String(u.password || '') !== password) return null;
  let perms: Record<string, 'none' | 'read' | 'write'> | undefined;
  if (u.module_permissions_json) {
    try {
      perms = JSON.parse(String(u.module_permissions_json));
    } catch {}
  }
  return {
    id: String(u.id),
    username: String(u.username),
    name: String(u.name),
    email: String(u.email),
    roleId: String(u.role_id),
    roleName: String(u.role_name),
    branchScope: String(u.branch_scope),
    active: Boolean(u.active),
    isDeveloperSuperAdmin: Boolean(u.is_developer_super_admin),
    modulePermissions: perms,
  };
}

export async function deleteMysqlUser(userId: string): Promise<void> {
  if (!pool || !status.connected) return;
  await pool.query(`DELETE FROM users WHERE id = ? AND is_developer_super_admin = 0`, [userId]);
}

export async function clearMysqlDemoTables(): Promise<void> {
  if (!pool || !status.connected) return;
  const tables = ['risks', 'incidents', 'import_batches', 'loans', 'accounting_records', 'employees', 'audit_logs'];
  for (const tbl of tables) {
    await pool.query(`TRUNCATE TABLE \`${tbl}\``);
  }
}

async function createSchemaTables(p: mysql.Pool): Promise<void> {
  await p.query(`
    CREATE TABLE IF NOT EXISTS app_state_snapshot (
      id VARCHAR(32) PRIMARY KEY,
      state_json LONGTEXT NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS branches (
      id VARCHAR(32) PRIMARY KEY,
      code VARCHAR(16) NOT NULL,
      name VARCHAR(120) NOT NULL,
      name_ar VARCHAR(120) NOT NULL,
      region VARCHAR(80),
      manager VARCHAR(120),
      is_head_office TINYINT(1) DEFAULT 0,
      active TINYINT(1) DEFAULT 1
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS departments (
      id VARCHAR(32) PRIMARY KEY,
      code VARCHAR(16) NOT NULL,
      name VARCHAR(120) NOT NULL,
      name_ar VARCHAR(120) NOT NULL,
      head VARCHAR(120)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS roles (
      id VARCHAR(32) PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      name_ar VARCHAR(100) NOT NULL,
      permissions_json TEXT,
      user_count INT DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(32) PRIMARY KEY,
      username VARCHAR(64) NOT NULL UNIQUE,
      password VARCHAR(128) NOT NULL DEFAULT '123456',
      name VARCHAR(120) NOT NULL,
      email VARCHAR(160) NOT NULL,
      role_id VARCHAR(32) NOT NULL,
      role_name VARCHAR(100) NOT NULL,
      branch_scope VARCHAR(64) DEFAULT 'ALL',
      active TINYINT(1) DEFAULT 1,
      is_developer_super_admin TINYINT(1) DEFAULT 0,
      module_permissions_json TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Safe migration for existing XAMPP/MySQL installations
  try {
    const [cols] = await p.query<mysql.RowDataPacket[]>(`SHOW COLUMNS FROM users LIKE 'is_developer_super_admin'`);
    if (!cols || cols.length === 0) {
      await p.query(`ALTER TABLE users ADD COLUMN is_developer_super_admin TINYINT(1) DEFAULT 0`);
    }
    const [permCols] = await p.query<mysql.RowDataPacket[]>(`SHOW COLUMNS FROM users LIKE 'module_permissions_json'`);
    if (!permCols || permCols.length === 0) {
      await p.query(`ALTER TABLE users ADD COLUMN module_permissions_json TEXT`);
    }
  } catch {}

  await p.query(`
    CREATE TABLE IF NOT EXISTS risks (
      id VARCHAR(32) PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      category VARCHAR(64) NOT NULL,
      branch_id VARCHAR(32),
      department_id VARCHAR(32),
      likelihood INT DEFAULT 1,
      impact INT DEFAULT 1,
      inherent_score INT DEFAULT 1,
      control_effectiveness INT DEFAULT 0,
      residual_score DECIMAL(8,2) DEFAULT 0,
      residual_level VARCHAR(32),
      status VARCHAR(32),
      owner VARCHAR(120),
      updated_at VARCHAR(40)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS incidents (
      id VARCHAR(32) PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      category VARCHAR(64),
      branch_id VARCHAR(32),
      severity VARCHAR(32),
      financial_impact DECIMAL(18,2) DEFAULT 0,
      status VARCHAR(32),
      reported_date VARCHAR(40)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS kris (
      id VARCHAR(32) PRIMARY KEY,
      code VARCHAR(32),
      name VARCHAR(255) NOT NULL,
      category VARCHAR(64),
      current_value DECIMAL(18,4) DEFAULT 0,
      unit VARCHAR(16),
      status VARCHAR(32)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS import_batches (
      id VARCHAR(48) PRIMARY KEY,
      category VARCHAR(32),
      original_file_name VARCHAR(255),
      reporting_period VARCHAR(32),
      uploaded_by VARCHAR(120),
      total_records INT DEFAULT 0,
      successful_records INT DEFAULT 0,
      duplicate_records INT DEFAULT 0,
      rejected_records INT DEFAULT 0,
      status VARCHAR(32),
      uploaded_at VARCHAR(40)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS loans (
      id VARCHAR(48) PRIMARY KEY,
      loan_id VARCHAR(48),
      borrower_name VARCHAR(160),
      branch VARCHAR(100),
      sector VARCHAR(80),
      loan_officer VARCHAR(120),
      disbursed_amount DECIMAL(18,2) DEFAULT 0,
      outstanding_principal DECIMAL(18,2) DEFAULT 0,
      overdue_amount DECIMAL(18,2) DEFAULT 0,
      days_past_due INT DEFAULT 0,
      status VARCHAR(32),
      reporting_period VARCHAR(32)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS accounting_records (
      id VARCHAR(48) PRIMARY KEY,
      account_code VARCHAR(48),
      account_name VARCHAR(160),
      account_type VARCHAR(48),
      branch VARCHAR(100),
      budget_amount DECIMAL(18,2) DEFAULT 0,
      actual_amount DECIMAL(18,2) DEFAULT 0,
      reporting_period VARCHAR(32)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS employees (
      id VARCHAR(48) PRIMARY KEY,
      employee_id VARCHAR(48),
      full_name VARCHAR(160),
      job_title VARCHAR(120),
      department VARCHAR(120),
      branch VARCHAR(100),
      employment_status VARCHAR(48),
      monthly_salary DECIMAL(18,2) DEFAULT 0,
      reporting_period VARCHAR(32)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id VARCHAR(48) PRIMARY KEY,
      timestamp VARCHAR(40),
      actor VARCHAR(120),
      role VARCHAR(100),
      action VARCHAR(80),
      module VARCHAR(100),
      details TEXT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
}

function defaultUsernameForUser(u: { id: string; username?: string; email: string; name: string }): string {
  if (u.username) return u.username.toLowerCase();
  if (u.id === 'U-DEV') return 'superadmin';
  if (u.id === 'U-02') return 'admin';
  if (u.email && u.email.includes('@')) return u.email.split('@')[0].toLowerCase();
  return u.id.toLowerCase();
}

function defaultPasswordForUser(u: { id: string; password?: string }): string {
  if (u.password) return u.password;
  if (u.id === 'U-DEV') return 'dev@meerson2026';
  return u.id === 'U-02' ? 'admin123' : '123456';
}

async function syncRelationalTables(p: mysql.Pool, state: DatabaseState): Promise<void> {
  await p.query(
    `INSERT INTO app_state_snapshot (id, state_json) VALUES ('primary', ?)
     ON DUPLICATE KEY UPDATE state_json = VALUES(state_json)`,
    [JSON.stringify(state)]
  );

  for (const b of state.branches) {
    await p.query(
      `INSERT INTO branches (id, code, name, name_ar, region, manager, is_head_office, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE code=VALUES(code), name=VALUES(name), name_ar=VALUES(name_ar), region=VALUES(region), manager=VALUES(manager), is_head_office=VALUES(is_head_office), active=VALUES(active)`,
      [b.id, b.code, b.name, b.nameAr, b.region, b.manager, b.isHeadOffice ? 1 : 0, b.active ? 1 : 0]
    );
  }

  for (const d of state.departments) {
    await p.query(
      `INSERT INTO departments (id, code, name, name_ar, head)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE code=VALUES(code), name=VALUES(name), name_ar=VALUES(name_ar), head=VALUES(head)`,
      [d.id, d.code, d.name, d.nameAr, d.head]
    );
  }

  for (const r of state.roles) {
    await p.query(
      `INSERT INTO roles (id, name, name_ar, permissions_json, user_count)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name=VALUES(name), name_ar=VALUES(name_ar), permissions_json=VALUES(permissions_json), user_count=VALUES(user_count)`,
      [r.id, r.name, r.nameAr, JSON.stringify(r.permissions), r.userCount]
    );
  }

  for (const u of state.users) {
    const uname = defaultUsernameForUser(u);
    const pwd = defaultPasswordForUser(u);
    const isDev = u.isDeveloperSuperAdmin ? 1 : 0;
    const permsJson = u.modulePermissions ? JSON.stringify(u.modulePermissions) : null;
    await p.query(
      `INSERT INTO users (id, username, password, name, email, role_id, role_name, branch_scope, active, is_developer_super_admin, module_permissions_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE username=VALUES(username), password=VALUES(password), name=VALUES(name), email=VALUES(email), role_id=VALUES(role_id), role_name=VALUES(role_name), branch_scope=VALUES(branch_scope), active=VALUES(active), is_developer_super_admin=VALUES(is_developer_super_admin), module_permissions_json=VALUES(module_permissions_json)`,
      [u.id, uname, pwd, u.name, u.email, u.roleId, u.roleName, u.branchScope, u.active ? 1 : 0, isDev, permsJson]
    );
  }

  for (const rk of state.risks) {
    await p.query(
      `INSERT INTO risks (id, title, category, branch_id, department_id, likelihood, impact, inherent_score, control_effectiveness, residual_score, residual_level, status, owner, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE title=VALUES(title), category=VALUES(category), branch_id=VALUES(branch_id), department_id=VALUES(department_id), likelihood=VALUES(likelihood), impact=VALUES(impact), inherent_score=VALUES(inherent_score), control_effectiveness=VALUES(control_effectiveness), residual_score=VALUES(residual_score), residual_level=VALUES(residual_level), status=VALUES(status), owner=VALUES(owner), updated_at=VALUES(updated_at)`,
      [
        rk.id,
        rk.title,
        rk.category,
        rk.branchId,
        rk.departmentId,
        rk.likelihood,
        rk.impact,
        rk.inherentScore,
        rk.controlEffectiveness,
        rk.residualScore,
        rk.residualLevel,
        rk.status,
        rk.owner,
        rk.updatedAt || '',
      ]
    );
  }

  for (const inc of state.incidents) {
    await p.query(
      `INSERT INTO incidents (id, title, category, branch_id, severity, financial_impact, status, reported_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE title=VALUES(title), category=VALUES(category), branch_id=VALUES(branch_id), severity=VALUES(severity), financial_impact=VALUES(financial_impact), status=VALUES(status), reported_date=VALUES(reported_date)`,
      [inc.id, inc.title, inc.category, inc.branchId, inc.severity, inc.financialImpact, inc.status, inc.date]
    );
  }

  for (const k of state.kris) {
    await p.query(
      `INSERT INTO kris (id, code, name, category, current_value, unit, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE code=VALUES(code), name=VALUES(name), category=VALUES(category), current_value=VALUES(current_value), unit=VALUES(unit), status=VALUES(status)`,
      [k.id, k.code, k.name, k.category, k.currentValue, k.unit, k.status]
    );
  }

  for (const b of state.importBatches) {
    await p.query(
      `INSERT INTO import_batches (id, category, original_file_name, reporting_period, uploaded_by, total_records, successful_records, duplicate_records, rejected_records, status, uploaded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE status=VALUES(status), successful_records=VALUES(successful_records)`,
      [
        b.id,
        b.category,
        b.originalFileName,
        b.reportingPeriod,
        b.uploadedBy,
        b.totalRecords,
        b.successfulRecords,
        b.duplicateRecords,
        b.rejectedRecords,
        b.status,
        b.uploadDate,
      ]
    );
  }

  for (const l of state.loans) {
    await p.query(
      `INSERT INTO loans (id, loan_id, borrower_name, branch, sector, loan_officer, disbursed_amount, outstanding_principal, overdue_amount, days_past_due, status, reporting_period)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE outstanding_principal=VALUES(outstanding_principal), overdue_amount=VALUES(overdue_amount), days_past_due=VALUES(days_past_due), status=VALUES(status)`,
      [
        `${l.loanId}_${l.lineage.reportingPeriod}`,
        l.loanId,
        l.borrowerName,
        l.branch,
        l.sector,
        l.loanOfficer,
        l.disbursedAmount,
        l.outstandingPrincipal,
        l.overdueAmount,
        l.daysPastDue,
        l.status,
        l.lineage.reportingPeriod,
      ]
    );
  }

  for (const a of state.accounting) {
    await p.query(
      `INSERT INTO accounting_records (id, account_code, account_name, account_type, branch, budget_amount, actual_amount, reporting_period)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE actual_amount=VALUES(actual_amount), budget_amount=VALUES(budget_amount)`,
      [`${a.accountCode}_${a.lineage.reportingPeriod}`, a.accountCode, a.accountName, a.accountType, a.branch, a.budgetAmount, a.actualAmount, a.lineage.reportingPeriod]
    );
  }

  for (const e of state.employees) {
    await p.query(
      `INSERT INTO employees (id, employee_id, full_name, job_title, department, branch, employment_status, monthly_salary, reporting_period)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE employment_status=VALUES(employment_status), monthly_salary=VALUES(monthly_salary)`,
      [`${e.employeeId}_${e.lineage.reportingPeriod}`, e.employeeId, e.fullName, e.jobTitle, e.department, e.branch, e.employmentStatus, e.monthlySalary, e.lineage.reportingPeriod]
    );
  }

  for (const log of state.auditLogs.slice(0, 100)) {
    await p.query(
      `INSERT IGNORE INTO audit_logs (id, timestamp, actor, role, action, module, details)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [log.id, log.timestamp, log.actor, log.role, log.action, log.module, log.details]
    );
  }
}

export async function initMysqlDatabase(fallbackState: DatabaseState): Promise<DatabaseState | null> {
  try {
    const connUrl = process.env.MYSQL_URL || process.env.DATABASE_URL;
    if (!connUrl) {
      const bootstrapConn = await mysql.createConnection({
        host: DB_HOST,
        port: DB_PORT,
        user: DB_USER,
        password: DB_PASSWORD,
      });
      await bootstrapConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${DB_NAME.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
      await bootstrapConn.end();

      pool = mysql.createPool({
        host: DB_HOST,
        port: DB_PORT,
        user: DB_USER,
        password: DB_PASSWORD,
        database: DB_NAME,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
      });
    } else {
      pool = mysql.createPool(connUrl);
    }

    await pool.query('SELECT 1');
    await createSchemaTables(pool);

    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT state_json FROM app_state_snapshot WHERE id = 'primary' LIMIT 1`
    );

    status = {
      connected: true,
      host: DB_HOST,
      port: DB_PORT,
      database: DB_NAME,
    };

    if (rows && rows.length > 0 && rows[0].state_json) {
      console.log(`[MySQL] Connected to ${DB_NAME} on ${DB_HOST}:${DB_PORT} (loaded existing state).`);
      const parsed = JSON.parse(String(rows[0].state_json)) as DatabaseState;
      return parsed;
    }

    await syncRelationalTables(pool, fallbackState);
    console.log(`[MySQL] Initialized database '${DB_NAME}' and seeded all tables on ${DB_HOST}:${DB_PORT}.`);
    return null;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    status = {
      connected: false,
      host: DB_HOST,
      port: DB_PORT,
      database: DB_NAME,
      error: msg,
    };
    console.warn(`[MySQL] Not connected (${msg}). Using local JSON store (data/meerson_db.json).`);
    return null;
  }
}

export function scheduleMysqlSync(state: DatabaseState): void {
  if (!pool || !status.connected) return;
  pendingState = state;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    if (syncInFlight || !pendingState || !pool) return;
    const toSync = pendingState;
    pendingState = null;
    syncInFlight = true;
    try {
      await syncRelationalTables(pool, toSync);
    } catch (err) {
      console.error('[MySQL] Background sync error:', err instanceof Error ? err.message : err);
    } finally {
      syncInFlight = false;
    }
  }, 250);
}
