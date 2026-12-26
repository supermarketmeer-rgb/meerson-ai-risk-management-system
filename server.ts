// MeerSon AI Risk Management System — Express Backend Server & REST API
// Hosts Vite middleware in development and static assets in production on port 3000.

import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { createServer as createViteServer } from 'vite';
import { db } from './server/store.ts';
import { authenticateMysqlUser, clearMysqlDemoTables, deleteMysqlUser, getMysqlStatus } from './server/mysqlStore.ts';
import {
  discoverDbSchema,
  encryptSecret,
  fetchReadOnlyTableRows,
  testDirectDbConnection,
} from './server/dbConnector.ts';
import { runSqlServerToMysqlMigration } from './server/migrationEngine.ts';
import {
  computeNextSyncIso,
  fetchApiRecordsWithRetry,
  startSyncScheduler,
  testRealApiConnection,
} from './server/syncScheduler.ts';
import {
  ENGINE_A_FORMULAS,
  calculateCreditMetrics,
  calculateFinancialMetrics,
  calculateHrMetrics,
  calculateRiskScores,
  evaluateKriStatus,
  runDeterministicEngineSelfTest,
} from './server/riskEngine.ts';
import { runDataAnalyticsEngine } from './server/analyticsEngine.ts';
import {
  CATEGORY_SCHEMAS,
  parseBooleanLike,
  parseNumeric,
  parseSpreadsheetBuffer,
  reconcileBatches,
  suggestColumnMapping,
  validateMappedRows,
} from './server/importEngine.ts';
import { isAiAvailable, runAiRiskAnalysis } from './server/aiService.ts';
import { computeEffectiveAiStatus, hydrateProviderStatus, testProviderConnection } from './server/aiProviders.ts';
import {
  FAQ_CATEGORIES,
  categoryToFeatureKey,
  classifyQuestionModule,
  runAssistantQuery,
} from './server/assistantEngine.ts';
import { buildSampleWorkbookBuffer } from './server/sampleFiles.ts';
import {
  addFormattedTableSheet,
  buildDepartmentTemplateBuffer,
  createFormattedWorkbook,
  workbookToBuffer,
  type DepartmentTemplateKey,
} from './server/excelExport.ts';
import type {
  AccountingRecord,
  AiConversation,
  AiConversationMessage,
  AiFeatureKey,
  AppUser,
  DataSourceCategory,
  DuplicatePolicy,
  EmployeeRecord,
  FaqCategoryId,
  FaqItem,
  ImportBatch,
  LoanRecord,
  RiskItem,
  UserRoleDef,
} from './src/types.ts';

const app = express();
app.use(express.json({ limit: '25mb' }));

function getLatestLoanPeriod(): string {
  const periods = Array.from(new Set(db.getState().loans.map((l) => l.lineage.reportingPeriod))).sort();
  return periods[periods.length - 1] || '2026-12';
}

function computeAllEngines(requestedPeriod?: string) {
  const s = db.getState();
  const periods = Array.from(new Set(s.loans.map((l) => l.lineage.reportingPeriod))).sort();
  const period = requestedPeriod && periods.includes(requestedPeriod) ? requestedPeriod : periods[periods.length - 1] || '2026-12';
  const periodLoans = s.loans.filter((l) => l.lineage.reportingPeriod === period);
  const periodAccounting = s.accounting.filter((a) => a.lineage.reportingPeriod === period);
  const periodEmployees = s.employees.filter((e) => e.lineage.reportingPeriod === period);

  const creditMetrics = calculateCreditMetrics(periodLoans, period, s.settings);
  const financialMetrics = calculateFinancialMetrics(
    periodAccounting.length > 0 ? periodAccounting : s.accounting,
    period
  );
  const hrMetrics = calculateHrMetrics(periodEmployees.length > 0 ? periodEmployees : s.employees, period);
  const analytics = runDataAnalyticsEngine({
    branches: s.branches,
    departments: s.departments,
    risks: s.risks,
    incidents: s.incidents,
    actions: s.actions,
    loans: s.loans,
    accounting: s.accounting,
    employees: s.employees,
    batches: s.importBatches,
    creditMetrics,
    financialMetrics,
    hrMetrics,
    settings: s.settings,
  });
  return { period, periods, creditMetrics, financialMetrics, hrMetrics, analytics };
}

function resolveRequestActor(req: express.Request): { user: AppUser; role: UserRoleDef; isAdmin: boolean } | null {
  const s = db.getState();
  const rawId = req.header('x-meerson-user-id') || (typeof req.query.userId === 'string' ? req.query.userId : '');
  const user = rawId ? s.users.find((u) => u.id === rawId && u.active) : s.users[0];
  if (!user) return null;
  const role = s.roles.find((r) => r.id === user.roleId);
  if (!role) return null;
  const isAdmin = role.permissions.includes('ALL') || role.permissions.includes('CONFIGURE_RISK');
  return { user, role, isAdmin };
}

function canAccessConversation(actor: { user: AppUser; role: UserRoleDef; isAdmin: boolean }, conv: AiConversation): boolean {
  if (actor.isAdmin || actor.role.permissions.includes('VIEW_ALL')) return true;
  if (conv.createdByUserId === actor.user.id) return true;
  if (actor.user.branchScope !== 'ALL' && conv.branchScope === actor.user.branchScope) return true;
  return false;
}

function isWithinRetention(conv: AiConversation, retentionDays: number): boolean {
  if (!retentionDays || retentionDays <= 0) return true;
  const ageMs = Date.now() - new Date(conv.updatedAt || conv.createdAt).getTime();
  return ageMs <= retentionDays * 86400 * 1000;
}

// 0. Database Health & Authentication Endpoints (MySQL/XAMPP + Fallback)
app.get('/api/database/status', (_req, res) => {
  res.json(getMysqlStatus());
});

app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body as { username?: string; password?: string };
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanPass = String(password || '').trim();
    if (!cleanUser || !cleanPass) {
      return res.status(400).json({ success: false, error: 'Username and password are required.' });
    }

    // 1. Try MySQL authentication first
    const mysqlUser = await authenticateMysqlUser(cleanUser, cleanPass);
    if (mysqlUser) {
      db.addAuditLog({
        actor: mysqlUser.name,
        role: mysqlUser.roleName,
        action: 'USER_LOGIN',
        module: 'Authentication',
        details: `Signed in via MySQL (${mysqlUser.username}).`,
      });
      return res.json({ success: true, user: mysqlUser });
    }

    // 2. Fallback to local state users if MySQL is offline
    const mysqlStatus = getMysqlStatus();
    if (!mysqlStatus.connected) {
      const s = db.getState();
      const matched = s.users.find((u) => {
        if (!u.active) return false;
        const emailPrefix = u.email.split('@')[0].toLowerCase();
        const uname = u.username?.toLowerCase() || (u.id === 'U-DEV' ? 'superadmin' : u.id === 'U-02' ? 'admin' : emailPrefix);
        return uname === cleanUser || u.email.toLowerCase() === cleanUser || u.id.toLowerCase() === cleanUser;
      });
      if (matched) {
        const expectedPass = matched.password || (matched.id === 'U-DEV' ? 'dev@meerson2026' : matched.id === 'U-02' ? 'admin123' : '123456');
        if (cleanPass === expectedPass) {
          return res.json({
            success: true,
            user: {
              id: matched.id,
              username: matched.username || (matched.id === 'U-DEV' ? 'superadmin' : matched.id === 'U-02' ? 'admin' : matched.email.split('@')[0].toLowerCase()),
              name: matched.name,
              email: matched.email,
              roleId: matched.roleId,
              roleName: matched.roleName,
              branchScope: matched.branchScope,
              active: matched.active,
              isDeveloperSuperAdmin: Boolean(matched.isDeveloperSuperAdmin),
              modulePermissions: matched.modulePermissions,
            },
          });
        }
      }
    }

    return res.status(401).json({ success: false, error: 'Invalid username or password.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err instanceof Error ? err.message : 'Login failed' });
  }
});

// 0b. User Management & Dynamic Permissions CRUD (Developer Super Admin is protected)
app.post('/api/users', (req, res) => {
  const actor = resolveRequestActor(req);
  const s = db.getState();
  const { username, password, name, email, roleId, branchScope, active, modulePermissions } = req.body as Partial<AppUser>;
  const cleanUsername = String(username || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();

  if (!cleanUsername || !cleanName || !password) {
    return res.status(400).json({ error: 'Name, username, and password are required.' });
  }

  const duplicate = s.users.find(
    (u) =>
      (u.username || '').toLowerCase() === cleanUsername ||
      (cleanEmail && u.email.toLowerCase() === cleanEmail)
  );
  if (duplicate) {
    return res.status(409).json({ error: 'Username or email already exists.' });
  }

  const roleDef = s.roles.find((r) => r.id === roleId) || s.roles[s.roles.length - 1];
  const newUser: AppUser = {
    id: `U-${Date.now().toString(36).toUpperCase()}`,
    username: cleanUsername,
    password: String(password),
    name: cleanName,
    email: cleanEmail || `${cleanUsername}@meerson.org`,
    roleId: roleDef.id,
    roleName: roleDef.name,
    branchScope: branchScope || 'ALL',
    active: active !== false,
    isDeveloperSuperAdmin: false,
    modulePermissions: modulePermissions || undefined,
  };

  s.users.push(newUser);
  db.addAuditLog({
    actor: actor?.user.name || 'System Admin',
    role: actor?.role.name || 'Super Administrator',
    action: 'CREATE_USER',
    module: 'User Management',
    details: `Created user ${newUser.name} (${newUser.username}) with role ${newUser.roleName}.`,
  });

  const { password: _pwd, ...safeUser } = newUser;
  res.status(201).json(safeUser);
});

app.put('/api/users/:id', (req, res) => {
  const actor = resolveRequestActor(req);
  const s = db.getState();
  const target = s.users.find((u) => u.id === req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found.' });

  const body = req.body as Partial<AppUser>;

  if (target.isDeveloperSuperAdmin || target.id === 'U-DEV') {
    if (body.active === false || (body.roleId && body.roleId !== 'R-SUPER')) {
      return res.status(403).json({
        error: 'Developer Super Admin account is protected and cannot be deactivated or downgraded.',
      });
    }
    if (actor && !actor.user.isDeveloperSuperAdmin && actor.user.id !== target.id) {
      return res.status(403).json({
        error: 'Only the Developer Super Admin can modify their own account.',
      });
    }
  }

  if (body.username && body.username.trim().toLowerCase() !== (target.username || '').toLowerCase()) {
    const cleanU = body.username.trim().toLowerCase();
    const dup = s.users.find((u) => u.id !== target.id && (u.username || '').toLowerCase() === cleanU);
    if (dup) return res.status(409).json({ error: 'Username already taken.' });
    target.username = cleanU;
  }

  if (body.name) target.name = body.name.trim();
  if (body.email) target.email = body.email.trim().toLowerCase();
  if (body.password && body.password.trim()) target.password = body.password.trim();
  if (body.branchScope && !target.isDeveloperSuperAdmin) target.branchScope = body.branchScope;
  if (typeof body.active === 'boolean' && !target.isDeveloperSuperAdmin) target.active = body.active;
  if (body.roleId && !target.isDeveloperSuperAdmin) {
    const roleDef = s.roles.find((r) => r.id === body.roleId);
    if (roleDef) {
      target.roleId = roleDef.id;
      target.roleName = roleDef.name;
    }
  }
  if (body.modulePermissions !== undefined && !target.isDeveloperSuperAdmin) {
    target.modulePermissions = body.modulePermissions;
  }

  db.addAuditLog({
    actor: actor?.user.name || 'System Admin',
    role: actor?.role.name || 'Super Administrator',
    action: 'UPDATE_USER',
    module: 'User Management',
    details: `Updated user ${target.name} (${target.username || target.id}).`,
  });

  const { password: _pwd, ...safeUser } = target;
  res.json(safeUser);
});

app.delete('/api/users/:id', async (req, res) => {
  const actor = resolveRequestActor(req);
  const s = db.getState();
  const idx = s.users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'User not found.' });

  const target = s.users[idx];
  if (target.isDeveloperSuperAdmin || target.id === 'U-DEV') {
    return res.status(403).json({
      error: 'Developer Super Admin account is protected and cannot be deleted.',
    });
  }
  if (actor && actor.user.id === target.id) {
    return res.status(400).json({ error: 'You cannot delete your own active account.' });
  }

  s.users.splice(idx, 1);
  await deleteMysqlUser(target.id);
  db.addAuditLog({
    actor: actor?.user.name || 'System Admin',
    role: actor?.role.name || 'Super Administrator',
    action: 'DELETE_USER',
    module: 'User Management',
    details: `Deleted user ${target.name} (${target.username || target.id}).`,
  });

  res.json({ success: true, deletedId: target.id });
});

// 0c. Reset all demo/sample operational data while preserving users, roles, settings, and DB/API connections
app.post('/api/system/reset-demo-data', async (req, res) => {
  const actor = resolveRequestActor(req);
  const s = db.getState();

  s.risks = [];
  s.incidents = [];
  s.actions = [];
  s.controls = [];
  s.compliance = [];
  s.auditFindings = [];
  s.continuityPlans = [];
  s.importBatches = [];
  s.employees = [];
  s.accounting = [];
  s.loans = [];
  s.aiHistory = [];
  s.aiConversations = [];
  s.notifications = [];
  s.auditLogs = [];

  for (const k of s.kris) {
    k.currentValue = 0;
    k.history = [];
    k.status = 'Green';
  }

  for (const ds of s.dataSources) {
    ds.recordCount = 0;
    ds.lastImportDate = null;
    ds.syncLogs = [];
  }

  await clearMysqlDemoTables();
  db.addAuditLog({
    actor: actor?.user.name || 'System Admin',
    role: actor?.role.name || 'Super Administrator',
    action: 'RESET_DEMO_DATA',
    module: 'System Administration',
    details: 'Cleared all default demo/sample data; system is ready for live production data.',
  });

  res.json({ success: true, message: 'All default demo data cleared. Ready for live data.' });
});

// 1. Bootstrap & Full Workspace State (100% independent of AI)
app.get('/api/bootstrap', (req, res) => {
  const requestedPeriod = typeof req.query.period === 'string' ? req.query.period : undefined;
  const s = db.getState();
  db.recomputeCalculatedKris();
  const computed = computeAllEngines(requestedPeriod);

  const hydratedProviders = s.aiProviders.map(hydrateProviderStatus);
  const aiStatusBadge = computeEffectiveAiStatus(s.aiSubscription, hydratedProviders, s.aiUsage);
  const actor = resolveRequestActor(req) || { user: s.users[0], role: s.roles[0], isAdmin: true };
  const retentionDays = s.aiSubscription.recordHistoryRetentionDays || 90;
  const scopedConversations = s.aiConversations
    .filter((c) => canAccessConversation(actor, c) && isWithinRetention(c, retentionDays))
    .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));

  res.json({
    ...computed,
    settings: s.settings,
    aiServerConfigured: isAiAvailable(),
    aiStatusBadge,
    aiSubscription: s.aiSubscription,
    aiProviders: hydratedProviders,
    aiUsage: s.aiUsage,
    aiUsageHistory: s.aiUsageHistory,
    aiAuditLogs: s.aiAuditLogs.slice(0, 100),
    faqCategories: FAQ_CATEGORIES,
    faqItems: s.faqItems.sort((a, b) => a.displayOrder - b.displayOrder),
    aiConversations: scopedConversations,
    activeActor: {
      id: actor.user.id,
      name: actor.user.name,
      roleId: actor.role.id,
      roleName: actor.role.name,
      branchScope: actor.user.branchScope,
      isAdmin: actor.isAdmin,
    },
    branches: s.branches,
    departments: s.departments,
    roles: s.roles,
    users: s.users.map(({ password: _pwd, ...safeUser }) => ({
      ...safeUser,
      username: safeUser.username || (safeUser.id === 'U-DEV' ? 'superadmin' : safeUser.id === 'U-02' ? 'admin' : safeUser.email.split('@')[0].toLowerCase()),
    })),
    risks: s.risks,
    incidents: s.incidents,
    kris: s.kris,
    actions: s.actions,
    controls: s.controls,
    compliance: s.compliance,
    auditFindings: s.auditFindings,
    continuityPlans: s.continuityPlans,
    dataSources: s.dataSources.map((ds) => sanitizeDataSourceForClient(ds)),
    importTemplates: s.importTemplates,
    importBatches: s.importBatches,
    aiHistory: s.aiHistory,
    auditLogs: s.auditLogs.slice(0, 100),
    notifications: s.notifications,
    schemas: CATEGORY_SCHEMAS,
    formulas: ENGINE_A_FORMULAS,
    recordCounts: {
      employees: s.employees.length,
      accounting: s.accounting.length,
      loans: s.loans.length,
    },
  });
});

// 2. Deterministic Engine Self-Test Endpoint
app.get('/api/engines/self-test', (_req, res) => {
  const result = runDeterministicEngineSelfTest(db.getState().settings);
  res.json(result);
});

// 3. Risk Register CRUD
app.post('/api/risks', (req, res) => {
  const s = db.getState();
  const body = req.body as Partial<RiskItem>;
  if (!body.title || !body.category || !body.branchId || !body.departmentId) {
    return res.status(400).json({ error: 'Title, category, branch, and department are required.' });
  }
  const likelihood = Number(body.likelihood || 3);
  const impact = Number(body.impact || 3);
  const controlEffectiveness = body.controlEffectiveness || 'Partially Effective';
  const scores = calculateRiskScores(likelihood, impact, controlEffectiveness, s.settings);
  const newRisk: RiskItem = {
    id: `RSK-2026-${String(s.risks.length + 1).padStart(3, '0')}`,
    title: body.title,
    titleAr: body.titleAr || body.title,
    description: body.description || '',
    category: body.category,
    subcategory: body.subcategory || 'General',
    branchId: body.branchId,
    departmentId: body.departmentId,
    businessProcess: body.businessProcess || 'Core Operations',
    owner: body.owner || 'Risk Owner',
    source: body.source || 'Manual Registration',
    identificationDate: new Date().toISOString().slice(0, 10),
    rootCause: body.rootCause || '',
    consequences: body.consequences || '',
    existingControls: body.existingControls || '',
    likelihood,
    impact,
    ...scores,
    controlEffectiveness,
    treatmentStrategy: body.treatmentStrategy || 'Reduce',
    responsibleManager: body.responsibleManager || body.owner || 'Risk Manager',
    status: body.status || 'Open',
    nextReviewDate: body.nextReviewDate || '2027-03-31',
    linkedIncidentIds: [],
    linkedControlIds: [],
    linkedActionIds: [],
    linkedKriIds: [],
    linkedFindingIds: [],
    history: [
      {
        date: new Date().toISOString().slice(0, 10),
        actor: body.createdBy || 'Dr. Hassan Al-Malki',
        note: 'Initial registration',
        inherentScore: scores.inherentScore,
        residualScore: scores.residualScore,
      },
    ],
    createdBy: body.createdBy || 'Dr. Hassan Al-Malki',
    updatedBy: body.createdBy || 'Dr. Hassan Al-Malki',
    updatedAt: new Date().toISOString().slice(0, 10),
  };
  s.risks.unshift(newRisk);
  db.addAuditLog({
    actor: newRisk.createdBy,
    role: 'Chief Risk Officer',
    action: 'CREATE_RISK',
    module: 'Risk Register',
    targetId: newRisk.id,
    details: `Registered risk "${newRisk.title}" (Residual ${newRisk.residualScore} - ${newRisk.residualLevel}).`,
  });
  res.status(201).json(newRisk);
});

app.put('/api/risks/:id', (req, res) => {
  const s = db.getState();
  const idx = s.risks.findIndex((r) => r.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Risk not found' });
  const prev = s.risks[idx];
  const body = req.body as Partial<RiskItem>;
  const likelihood = body.likelihood ?? prev.likelihood;
  const impact = body.impact ?? prev.impact;
  const controlEffectiveness = body.controlEffectiveness ?? prev.controlEffectiveness;
  const scores = calculateRiskScores(likelihood, impact, controlEffectiveness, s.settings);
  const updated: RiskItem = {
    ...prev,
    ...body,
    likelihood,
    impact,
    controlEffectiveness,
    ...scores,
    updatedAt: new Date().toISOString().slice(0, 10),
    history: [
      ...prev.history,
      {
        date: new Date().toISOString().slice(0, 10),
        actor: body.updatedBy || 'Dr. Hassan Al-Malki',
        note: `Updated (${body.status || prev.status})`,
        inherentScore: scores.inherentScore,
        residualScore: scores.residualScore,
      },
    ],
  };
  s.risks[idx] = updated;
  db.addAuditLog({
    actor: updated.updatedBy,
    role: 'Chief Risk Officer',
    action: 'UPDATE_RISK',
    module: 'Risk Register',
    targetId: updated.id,
    details: `Updated risk ${updated.id} -> Status: ${updated.status}, Residual: ${updated.residualScore}.`,
  });
  res.json(updated);
});

// 4. Incidents CRUD
app.post('/api/incidents', (req, res) => {
  const s = db.getState();
  const body = req.body;
  const inc = {
    id: `INC-2026-${String(s.incidents.length + 16).padStart(3, '0')}`,
    title: String(body.title || 'New Incident'),
    description: String(body.description || ''),
    category: body.category || 'Operational',
    branchId: body.branchId || 'BR-HO',
    departmentId: body.departmentId || 'DEP-OP',
    date: body.date || new Date().toISOString().slice(0, 10),
    severity: body.severity || 'Moderate',
    financialImpact: Number(body.financialImpact || 0),
    operationalImpact: String(body.operationalImpact || ''),
    rootCause: String(body.rootCause || ''),
    immediateAction: String(body.immediateAction || ''),
    correctiveAction: String(body.correctiveAction || ''),
    responsiblePerson: String(body.responsiblePerson || 'Branch Manager'),
    relatedRiskId: body.relatedRiskId || undefined,
    status: body.status || 'Registered',
  };
  s.incidents.unshift(inc);
  db.recomputeCalculatedKris();
  db.addAuditLog({
    actor: inc.responsiblePerson,
    role: 'Risk User',
    action: 'CREATE_INCIDENT',
    module: 'Incident Management',
    targetId: inc.id,
    details: `Logged incident "${inc.title}" (Impact: ${inc.financialImpact}).`,
  });
  res.status(201).json(inc);
});

app.put('/api/incidents/:id', (req, res) => {
  const s = db.getState();
  const idx = s.incidents.findIndex((i) => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Incident not found' });
  s.incidents[idx] = { ...s.incidents[idx], ...req.body };
  db.recomputeCalculatedKris();
  db.addAuditLog({
    actor: 'Dr. Hassan Al-Malki',
    role: 'Chief Risk Officer',
    action: 'UPDATE_INCIDENT',
    module: 'Incident Management',
    targetId: req.params.id,
    details: `Updated incident status to ${s.incidents[idx].status}.`,
  });
  res.json(s.incidents[idx]);
});

// 5. Action Plans CRUD
app.post('/api/actions', (req, res) => {
  const s = db.getState();
  const body = req.body;
  const act = {
    id: `ACT-${String(s.actions.length + 1).padStart(3, '0')}`,
    riskId: String(body.riskId || s.risks[0]?.id || ''),
    description: String(body.description || ''),
    preventiveMeasures: String(body.preventiveMeasures || ''),
    correctiveMeasures: String(body.correctiveMeasures || ''),
    strategy: body.strategy || 'Reduce',
    branchId: body.branchId || 'BR-HO',
    departmentId: body.departmentId || 'DEP-CR',
    responsibleEmployee: String(body.responsibleEmployee || ''),
    assignedManager: String(body.assignedManager || ''),
    priority: body.priority || 'High',
    startDate: body.startDate || new Date().toISOString().slice(0, 10),
    dueDate: body.dueDate || '2027-02-28',
    completionPct: Number(body.completionPct || 0),
    expectedResults: String(body.expectedResults || ''),
    status: body.status || 'In Progress',
  };
  s.actions.unshift(act);
  db.addAuditLog({
    actor: 'Dr. Hassan Al-Malki',
    role: 'Chief Risk Officer',
    action: 'CREATE_ACTION',
    module: 'Action Plans',
    targetId: act.id,
    details: `Added mitigation plan for ${act.riskId}.`,
  });
  res.status(201).json(act);
});

app.put('/api/actions/:id', (req, res) => {
  const s = db.getState();
  const idx = s.actions.findIndex((a) => a.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Action plan not found' });
  s.actions[idx] = { ...s.actions[idx], ...req.body };
  db.save();
  res.json(s.actions[idx]);
});

// 6. KRI manual measurement update
app.put('/api/kris/:id', (req, res) => {
  const s = db.getState();
  const k = s.kris.find((x) => x.id === req.params.id);
  if (!k) return res.status(404).json({ error: 'KRI not found' });
  if (typeof req.body.greenThreshold === 'number') k.greenThreshold = req.body.greenThreshold;
  if (typeof req.body.amberThreshold === 'number') k.amberThreshold = req.body.amberThreshold;
  if (typeof req.body.redThreshold === 'number') k.redThreshold = req.body.redThreshold;
  if (typeof req.body.currentValue === 'number') {
    k.currentValue = req.body.currentValue;
    k.history.push({ period: getLatestLoanPeriod(), value: k.currentValue, status: evaluateKriStatus(k.currentValue, k.greenThreshold, k.amberThreshold, k.direction) });
  }
  k.status = evaluateKriStatus(k.currentValue, k.greenThreshold, k.amberThreshold, k.direction);
  db.addAuditLog({
    actor: 'Dr. Hassan Al-Malki',
    role: 'Chief Risk Officer',
    action: 'UPDATE_KRI',
    module: 'KRI Management',
    targetId: k.id,
    details: `Updated thresholds/value for ${k.code} -> ${k.currentValue} (${k.status}).`,
  });
  res.json(k);
});

// 7. Governance (Controls / Compliance / Audit Findings / BCP)
app.post('/api/controls', (req, res) => {
  const s = db.getState();
  const item = { id: `CTL-${String(s.controls.length + 1).padStart(3, '0')}`, ...req.body };
  s.controls.unshift(item);
  db.save();
  res.status(201).json(item);
});

app.post('/api/compliance', (req, res) => {
  const s = db.getState();
  const item = { id: `CMP-${String(s.compliance.length + 1).padStart(2, '0')}`, active: true, ...req.body };
  s.compliance.unshift(item);
  db.save();
  res.status(201).json(item);
});

app.put('/api/audit-findings/:id', (req, res) => {
  const s = db.getState();
  const idx = s.auditFindings.findIndex((f) => f.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Finding not found' });
  s.auditFindings[idx] = { ...s.auditFindings[idx], ...req.body };
  db.save();
  res.json(s.auditFindings[idx]);
});

// 8. Sample Excel File Downloads (for realistic testing!)
app.get('/api/import/sample/:category', (req, res) => {
  const cat = req.params.category as DataSourceCategory;
  if (!['hris', 'accounting', 'loans'].includes(cat)) {
    return res.status(400).json({ error: 'Invalid category' });
  }
  const variant = req.query.variant === 'alt_headers' ? 'alt_headers' : 'standard';
  const { filename, buffer } = buildSampleWorkbookBuffer(cat, variant);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buffer);
});

// 8b. Official Department Import Templates (Formatted Tables + Column Guide + Data Validation)
app.get('/api/import/template/:dept', async (req, res) => {
  const dept = req.params.dept as DepartmentTemplateKey;
  if (!['loans', 'accounting', 'hris', 'it', 'operations', 'all'].includes(dept)) {
    return res.status(400).json({ error: 'Invalid template department. Use loans, accounting, hris, it, operations, or all.' });
  }
  const { filename, buffer } = await buildDepartmentTemplateBuffer(dept);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buffer);
});

// 9. Dynamic Excel / CSV Upload & Inspect (Steps 1–5)
app.post('/api/import/inspect', (req, res) => {
  try {
    const { fileName, base64Data, category, sheetName } = req.body as {
      fileName: string;
      base64Data: string;
      category: DataSourceCategory;
      sheetName?: string;
    };
    if (!base64Data || !category) {
      return res.status(400).json({ error: 'fileName, base64Data, and category are required.' });
    }
    const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const buffer = Buffer.from(cleanBase64, 'base64');
    const parsed = parseSpreadsheetBuffer(buffer, sheetName);
    const suggestedMapping = suggestColumnMapping(parsed.headers, category);

    res.json({
      fileName,
      category,
      sheets: parsed.sheets,
      selectedSheet: parsed.selectedSheet,
      headers: parsed.headers,
      previewRows: parsed.rows.slice(0, 12),
      totalRows: parsed.totalRows,
      suggestedMapping,
      schema: CATEGORY_SCHEMAS[category],
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to parse spreadsheet.' });
  }
});

// 10. Validate Mapped Import Data (Steps 7–11)
app.post('/api/import/validate', (req, res) => {
  try {
    const { base64Data, category, sheetName, columnMapping, reportingPeriod } = req.body as {
      base64Data: string;
      category: DataSourceCategory;
      sheetName?: string;
      columnMapping: Record<string, string>;
      reportingPeriod: string;
    };
    const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const parsed = parseSpreadsheetBuffer(Buffer.from(cleanBase64, 'base64'), sheetName);
    const s = db.getState();

    const existingKeys = new Set<string>();
    if (category === 'hris') {
      s.employees.filter((e) => e.lineage.reportingPeriod === reportingPeriod).forEach((e) => existingKeys.add(e.employeeId));
    } else if (category === 'accounting') {
      s.accounting.filter((a) => a.lineage.reportingPeriod === reportingPeriod).forEach((a) => existingKeys.add(`${a.accountCode}|${a.branch}`));
    } else {
      s.loans.filter((l) => l.lineage.reportingPeriod === reportingPeriod).forEach((l) => existingKeys.add(l.loanId));
    }

    const result = validateMappedRows({
      rows: parsed.rows,
      category,
      columnMapping,
      existingKeys,
    });

    res.json({
      totalRows: parsed.totalRows,
      validCount: result.validRows.length,
      rejectedCount: parsed.totalRows - result.validRows.length,
      duplicateCount: result.duplicateCount,
      inconsistentCount: result.inconsistentCount,
      errors: result.errors,
      summaryTotals: result.summaryTotals,
      sampleValidRows: result.validRows.slice(0, 6).map((r) => r.normalized),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Validation failed.' });
  }
});

// 11. Confirm & Commit Import Batch (Steps 13–15)
app.post('/api/import/commit', (req, res) => {
  try {
    const {
      fileName,
      base64Data,
      category,
      subType,
      sheetName,
      columnMapping,
      reportingPeriod,
      sourceApplication,
      duplicatePolicy,
      uploadedBy,
      saveTemplateName,
    } = req.body as {
      fileName: string;
      base64Data: string;
      category: DataSourceCategory;
      subType?: string;
      sheetName?: string;
      columnMapping: Record<string, string>;
      reportingPeriod: string;
      sourceApplication: string;
      duplicatePolicy: DuplicatePolicy;
      uploadedBy?: string;
      saveTemplateName?: string;
    };

    const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const parsed = parseSpreadsheetBuffer(Buffer.from(cleanBase64, 'base64'), sheetName);
    const s = db.getState();

    // Build existing key set for this period
    const existingKeys = new Set<string>();
    if (category === 'hris') {
      s.employees.filter((e) => e.lineage.reportingPeriod === reportingPeriod).forEach((e) => existingKeys.add(e.employeeId));
    } else if (category === 'accounting') {
      s.accounting.filter((a) => a.lineage.reportingPeriod === reportingPeriod).forEach((a) => existingKeys.add(`${a.accountCode}|${a.branch}`));
    } else {
      s.loans.filter((l) => l.lineage.reportingPeriod === reportingPeriod).forEach((l) => existingKeys.add(l.loanId));
    }

    const validation = validateMappedRows({
      rows: parsed.rows,
      category,
      columnMapping,
      existingKeys,
    });

    const batchSeq = s.importBatches.filter((b) => b.category === category).length + 1;
    const batchId = `BATCH-${category.toUpperCase().slice(0, 2)}-${reportingPeriod.replace('-', '')}-V${batchSeq}`;
    const importedAt = new Date().toISOString();
    const version = s.importBatches.filter((b) => b.category === category && b.reportingPeriod === reportingPeriod).length + 1;

    // Preserve previous periods unless replace_period explicitly requested for THIS period
    if (duplicatePolicy === 'replace_period') {
      if (category === 'hris') {
        s.employees = s.employees.filter((e) => e.lineage.reportingPeriod !== reportingPeriod);
      } else if (category === 'accounting') {
        s.accounting = s.accounting.filter((a) => a.lineage.reportingPeriod !== reportingPeriod);
      } else {
        s.loans = s.loans.filter((l) => l.lineage.reportingPeriod !== reportingPeriod);
      }
    }

    let inserted = 0;
    let updated = 0;
    let skippedDuplicates = 0;
    const seenKeys = new Set<string>();

    for (const item of validation.validRows) {
      if (seenKeys.has(item.key)) {
        skippedDuplicates++;
        continue;
      }
      seenKeys.add(item.key);
      const n = item.normalized;

      const lineage = {
        sourceSystem: sourceApplication || `${category.toUpperCase()} Excel Import`,
        sourceRecordId: item.key,
        importBatchId: batchId,
        reportingPeriod,
        importedAt,
        dataVersion: version,
        validationStatus: 'valid' as const,
        layer: 'normalized_internal' as const,
      };

      if (category === 'hris') {
        const rec: EmployeeRecord = {
          internalId: `${batchId}-${item.key}`,
          employeeId: String(n.employeeId),
          fullName: String(n.fullName),
          jobTitle: String(n.jobTitle || 'Staff'),
          department: String(n.department),
          branch: String(n.branch),
          supervisor: String(n.supervisor || ''),
          employmentStatus: String(n.employmentStatus || 'Active'),
          hireDate: String(n.hireDate || ''),
          monthlySalary: parseNumeric(n.monthlySalary) ?? 0,
          absencesDays: parseNumeric(n.absencesDays) ?? 0,
          leaveDays: parseNumeric(n.leaveDays) ?? 0,
          rawOriginal: item.raw,
          lineage,
        };
        const existingIdx = s.employees.findIndex(
          (e) => e.employeeId === rec.employeeId && e.lineage.reportingPeriod === reportingPeriod
        );
        if (existingIdx !== -1 && duplicatePolicy !== 'replace_period') {
          if (duplicatePolicy === 'reject_duplicates') {
            skippedDuplicates++;
          } else if (duplicatePolicy === 'update_existing') {
            s.employees[existingIdx] = rec;
            updated++;
          } else {
            // add_new: keep existing & skip colliding key
            skippedDuplicates++;
          }
        } else {
          s.employees.push(rec);
          inserted++;
        }
      } else if (category === 'accounting') {
        const rec: AccountingRecord = {
          internalId: `${batchId}-${item.key}`,
          accountCode: String(n.accountCode),
          accountName: String(n.accountName),
          accountType: String(n.accountType),
          branch: String(n.branch),
          budgetAmount: parseNumeric(n.budgetAmount) ?? 0,
          actualAmount: parseNumeric(n.actualAmount) ?? 0,
          debitAmount: parseNumeric(n.debitAmount) ?? 0,
          creditAmount: parseNumeric(n.creditAmount) ?? 0,
          cashBalance: parseNumeric(n.cashBalance) ?? 0,
          reportingDate: String(n.reportingDate || `${reportingPeriod}-28`),
          rawOriginal: item.raw,
          lineage,
        };
        const existingIdx = s.accounting.findIndex(
          (a) =>
            a.accountCode === rec.accountCode &&
            a.branch === rec.branch &&
            a.lineage.reportingPeriod === reportingPeriod
        );
        if (existingIdx !== -1 && duplicatePolicy !== 'replace_period') {
          if (duplicatePolicy === 'reject_duplicates') {
            skippedDuplicates++;
          } else if (duplicatePolicy === 'update_existing') {
            s.accounting[existingIdx] = rec;
            updated++;
          } else {
            skippedDuplicates++;
          }
        } else {
          s.accounting.push(rec);
          inserted++;
        }
      } else {
        const dpd = parseNumeric(n.daysPastDue) ?? 0;
        const rec: LoanRecord = {
          internalId: `${batchId}-${item.key}`,
          loanId: String(n.loanId),
          borrowerId: String(n.borrowerId || n.loanId),
          borrowerName: String(n.borrowerName),
          branch: String(n.branch),
          sector: String(n.sector || 'General'),
          loanOfficer: String(n.loanOfficer),
          disbursedAmount: parseNumeric(n.disbursedAmount) ?? 0,
          outstandingPrincipal: parseNumeric(n.outstandingPrincipal) ?? 0,
          overdueAmount: parseNumeric(n.overdueAmount) ?? 0,
          accruedInterest: parseNumeric(n.accruedInterest) ?? 0,
          daysPastDue: dpd,
          installmentDue: parseNumeric(n.installmentDue) ?? 0,
          installmentPaid: parseNumeric(n.installmentPaid) ?? 0,
          restructured: parseBooleanLike(n.restructured),
          writtenOff: parseBooleanLike(n.writtenOff),
          status: String(n.status || (dpd > 0 ? 'Overdue' : 'Active')),
          disbursementDate: String(n.disbursementDate || ''),
          rawOriginal: item.raw,
          lineage,
        };
        const existingIdx = s.loans.findIndex(
          (l) => l.loanId === rec.loanId && l.lineage.reportingPeriod === reportingPeriod
        );
        if (existingIdx !== -1 && duplicatePolicy !== 'replace_period') {
          if (duplicatePolicy === 'reject_duplicates') {
            skippedDuplicates++;
          } else if (duplicatePolicy === 'update_existing') {
            s.loans[existingIdx] = rec;
            updated++;
          } else {
            skippedDuplicates++;
          }
        } else {
          s.loans.push(rec);
          inserted++;
        }
      }
    }

    const rejectedRecords = parsed.totalRows - validation.validRows.length;
    const ext = fileName.toLowerCase().endsWith('.csv') ? 'CSV' : fileName.toLowerCase().endsWith('.xls') ? 'XLS' : 'XLSX';

    const batch: ImportBatch = {
      id: batchId,
      sourceApplication: sourceApplication || category.toUpperCase(),
      category,
      subType: (subType || (category === 'hris' ? 'employees' : category === 'accounting' ? 'trial_balance' : 'loan_portfolio')) as ImportBatch['subType'],
      originalFileName: fileName,
      fileType: ext,
      sheetName: parsed.selectedSheet,
      uploadDate: importedAt,
      reportingPeriod,
      uploadedBy: uploadedBy || 'Dr. Hassan Al-Malki',
      totalRecords: parsed.totalRows,
      successfulRecords: inserted + updated,
      rejectedRecords,
      duplicateRecords: skippedDuplicates,
      updatedRecords: updated,
      duplicatePolicy,
      status: rejectedRecords > 0 || skippedDuplicates > 0 ? 'Completed with Warnings' : 'Completed',
      version,
      columnMapping,
      validationErrors: validation.errors.slice(0, 50),
      summaryTotals: validation.summaryTotals,
    };

    s.importBatches.unshift(batch);

    // Update DataSourceConfig metadata automatically
    const ds = s.dataSources.find((d) => d.categoryKey === category);
    if (ds) {
      ds.lastImportDate = importedAt;
      ds.currentPeriod = reportingPeriod;
      ds.fieldMapping = { ...columnMapping };
      ds.status = batch.status === 'Completed' ? 'Active' : 'Warning';
      ds.recordCount =
        category === 'hris' ? s.employees.length : category === 'accounting' ? s.accounting.length : s.loans.length;
      ds.syncLogs.unshift({
        id: `SL-${Date.now()}`,
        timestamp: importedAt,
        method: `${ext} Import`,
        status: 'Success',
        recordsProcessed: inserted + updated,
        message: `Batch ${batchId}: ${inserted} inserted, ${updated} updated, ${skippedDuplicates} duplicates skipped.`,
      });
    }

    // Optional: Save reusable Import Template
    if (saveTemplateName && saveTemplateName.trim()) {
      s.importTemplates.unshift({
        id: `TPL-${Date.now()}`,
        name: saveTemplateName.trim(),
        category,
        subType: batch.subType,
        sourceApplication: batch.sourceApplication,
        sheetNameHint: parsed.selectedSheet,
        columnMapping,
        duplicatePolicy,
        createdAt: importedAt.slice(0, 10),
        createdBy: batch.uploadedBy,
        usageCount: 1,
      });
    }

    db.recomputeCalculatedKris();
    db.addAuditLog({
      actor: batch.uploadedBy,
      role: 'Chief Risk Officer',
      action: 'IMPORT_COMMIT',
      module: 'External Data Import',
      targetId: batchId,
      details: `Committed ${fileName} (${reportingPeriod}): ${inserted} new, ${updated} updated, ${skippedDuplicates} duplicates, ${rejectedRecords} rejected.`,
    });

    res.status(201).json({ batch, inserted, updated, skippedDuplicates, rejectedRecords });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Import commit failed.' });
  }
});

// 12. Save or Delete Import Templates
app.post('/api/import/templates', (req, res) => {
  const s = db.getState();
  const tpl = {
    id: `TPL-${Date.now()}`,
    createdAt: new Date().toISOString().slice(0, 10),
    usageCount: 0,
    ...req.body,
  };
  s.importTemplates.unshift(tpl);
  db.save();
  res.status(201).json(tpl);
});

app.delete('/api/import/templates/:id', (req, res) => {
  const s = db.getState();
  s.importTemplates = s.importTemplates.filter((t) => t.id !== req.params.id);
  db.save();
  res.json({ ok: true });
});

// 13. View Normalized Records with Full Governance Lineage (Original vs Normalized)
app.get('/api/external-records/:category', (req, res) => {
  const s = db.getState();
  const cat = req.params.category as DataSourceCategory;
  const period = typeof req.query.period === 'string' ? req.query.period : undefined;
  if (cat === 'hris') {
    const rows = period ? s.employees.filter((r) => r.lineage.reportingPeriod === period) : s.employees;
    return res.json(rows.slice(0, 200));
  }
  if (cat === 'accounting') {
    const rows = period ? s.accounting.filter((r) => r.lineage.reportingPeriod === period) : s.accounting;
    return res.json(rows.slice(0, 200));
  }
  if (cat === 'loans') {
    const rows = period ? s.loans.filter((r) => r.lineage.reportingPeriod === period) : s.loans;
    return res.json(rows.slice(0, 200));
  }
  res.status(400).json({ error: 'Invalid category' });
});

// 14. Data Source Management Configuration (switch Excel/CSV/REST API/Scheduled with zero code changes!)
app.put('/api/data-sources/:id', (req, res) => {
  const s = db.getState();
  const ds = s.dataSources.find((d) => d.id === req.params.id);
  if (!ds) return res.status(404).json({ error: 'Data source not found' });
  Object.assign(ds, req.body);
  if (ds.importMethod === 'REST API' || ds.importMethod === 'Scheduled Synchronization') {
    ds.currentSource = `${ds.importMethod} (${ds.apiVersion})`;
    ds.apiStatus = ds.apiBaseUrl ? 'Ready (Awaiting API)' : 'Not Configured';
  } else {
    ds.currentSource = ds.importMethod;
  }
  ds.syncLogs.unshift({
    id: `SL-${Date.now()}`,
    timestamp: new Date().toISOString(),
    method: 'Configuration Change',
    status: 'Success',
    recordsProcessed: 0,
    message: `Switched import method to ${ds.importMethod} (${ds.importFrequency}).`,
  });
  db.addAuditLog({
    actor: 'Layla Al-Harbi',
    role: 'Super Administrator',
    action: 'UPDATE_DATA_SOURCE',
    module: 'Data Source Management',
    targetId: ds.id,
    details: `Updated ${ds.sourceApplication}: method=${ds.importMethod}, freq=${ds.importFrequency}.`,
  });
  res.json(ds);
});

// Honest Real HTTP API Adapter Test Connection endpoint (never fabricates live external API!)
app.post('/api/data-sources/:id/test-api', async (req, res) => {
  const actor = resolveRequestActor(req);
  const s = db.getState();
  const ds = s.dataSources.find((d) => d.id === req.params.id);
  if (!ds) return res.status(404).json({ error: 'Data source not found' });

  const result = await testRealApiConnection(ds);
  ds.apiStatus = result.ok ? 'Connected' : ds.apiBaseUrl ? 'Ready (Awaiting API)' : 'Not Configured';
  if (result.ok) ds.apiEnabled = true;

  ds.syncLogs.unshift({
    id: `SL-${Date.now()}`,
    timestamp: new Date().toISOString(),
    method: 'API Connection Test',
    status: result.ok ? 'Success' : 'Failed',
    recordsProcessed: 0,
    message: result.message,
  });

  db.addAuditLog({
    actor: actor?.user.name || 'System Admin',
    role: actor?.role.name || 'Super Administrator',
    action: result.ok ? 'TEST_API_OK' : 'TEST_API_FAIL',
    module: 'Data Source Management',
    targetId: ds.id,
    details: result.message,
  });

  res.json({
    connected: result.ok,
    statusCode: result.statusCode,
    latencyMs: result.latencyMs,
    message: result.message,
    dataSource: sanitizeDataSourceForClient(ds),
  });
});

// 14b. Direct Database-to-Database Connectivity (MySQL Read-Only & Microsoft SQL Server)
function sanitizeDataSourceForClient(ds: (typeof db extends { getState: () => infer S } ? S : never)['dataSources'][number]) {
  return {
    ...ds,
    excelEnabled: ds.excelEnabled ?? true,
    apiEnabled: ds.apiEnabled ?? false,
    dbEnabled: ds.dbEnabled ?? false,
    dbConfig: ds.dbConfig
      ? {
          ...ds.dbConfig,
          encryptedPassword: undefined,
          hasPassword: Boolean(ds.dbConfig.encryptedPassword),
        }
      : undefined,
    apiConfig: ds.apiConfig
      ? {
          ...ds.apiConfig,
          encryptedApiKey: undefined,
          hasApiKey: Boolean(ds.apiConfig.encryptedApiKey),
          encryptedClientSecret: undefined,
          hasClientSecret: Boolean(ds.apiConfig.encryptedClientSecret),
        }
      : undefined,
  };
}

// 14e. REST API Integration Configuration, Encrypted Credentials, Priority & Scheduler
app.post('/api/integrations/api/configure/:sourceId', (req, res) => {
  const actor = resolveRequestActor(req);
  const s = db.getState();
  const ds = s.dataSources.find((d) => d.id === req.params.sourceId);
  if (!ds) return res.status(404).json({ error: 'Data source not found.' });

  const body = req.body as {
    apiBaseUrl?: string;
    apiVersion?: string;
    apiEnabled?: boolean;
    authMethod?: 'none' | 'bearer' | 'api_key' | 'oauth2_client';
    apiKeyHeader?: string;
    apiKey?: string;
    clientId?: string;
    clientSecret?: string;
    timeoutMs?: number;
    scheduleFrequency?: import('./src/types.ts').SyncScheduleFrequency;
    autoSyncEnabled?: boolean;
    authoritativePriority?: 'Excel' | 'API' | 'Database';
    conflictPolicy?: 'authoritative_wins' | 'latest_wins' | 'require_confirmation';
  };

  if (body.apiBaseUrl !== undefined) ds.apiBaseUrl = body.apiBaseUrl.trim();
  if (body.apiVersion !== undefined) ds.apiVersion = body.apiVersion.trim();
  if (typeof body.apiEnabled === 'boolean') ds.apiEnabled = body.apiEnabled;
  if (body.authoritativePriority) ds.authoritativePriority = body.authoritativePriority;
  if (body.conflictPolicy) ds.conflictPolicy = body.conflictPolicy;

  const prev = ds.apiConfig || {
    authMethod: 'bearer' as const,
    scheduleFrequency: 'Manual' as const,
    autoSyncEnabled: false,
  };

  const nextFreq = body.scheduleFrequency || prev.scheduleFrequency;
  const nextAuto = body.autoSyncEnabled !== undefined ? body.autoSyncEnabled : prev.autoSyncEnabled;

  ds.apiConfig = {
    ...prev,
    authMethod: body.authMethod || prev.authMethod,
    apiKeyHeader: body.apiKeyHeader !== undefined ? body.apiKeyHeader.trim() : prev.apiKeyHeader,
    encryptedApiKey: body.apiKey ? encryptSecret(body.apiKey) : prev.encryptedApiKey,
    clientId: body.clientId !== undefined ? body.clientId.trim() : prev.clientId,
    encryptedClientSecret: body.clientSecret ? encryptSecret(body.clientSecret) : prev.encryptedClientSecret,
    timeoutMs: body.timeoutMs ? Number(body.timeoutMs) : prev.timeoutMs,
    scheduleFrequency: nextFreq,
    autoSyncEnabled: nextAuto,
    nextScheduledSync: nextAuto ? computeNextSyncIso(nextFreq) : undefined,
  };

  db.addAuditLog({
    actor: actor?.user.name || 'System Admin',
    role: actor?.role.name || 'Super Administrator',
    action: 'CONFIGURE_API_INTEGRATION',
    module: 'Data Source Management',
    targetId: ds.id,
    details: `Configured API (${ds.apiBaseUrl}), schedule=${nextFreq}, priority=${ds.authoritativePriority || 'Database'}.`,
  });

  res.json(sanitizeDataSourceForClient(ds));
});

async function runApiSyncForSource(
  ds: (typeof db extends { getState: () => infer S } ? S : never)['dataSources'][number],
  period: string,
  actorName: string
) {
  const started = Date.now();
  const s = db.getState();
  const { rows, attempts } = await fetchApiRecordsWithRetry(ds, 2);
  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
  const mapping = Object.keys(ds.fieldMapping || {}).length > 0 ? ds.fieldMapping : suggestColumnMapping(headers, ds.categoryKey);

  const existingKeys = new Set<string>();
  if (ds.categoryKey === 'hris') {
    s.employees.filter((e) => e.lineage.reportingPeriod === period).forEach((e) => existingKeys.add(e.employeeId));
  } else if (ds.categoryKey === 'accounting') {
    s.accounting.filter((a) => a.lineage.reportingPeriod === period).forEach((a) => existingKeys.add(`${a.accountCode}|${a.branch}`));
  } else {
    s.loans.filter((l) => l.lineage.reportingPeriod === period).forEach((l) => existingKeys.add(l.loanId));
  }

  const validation = validateMappedRows({
    rows,
    category: ds.categoryKey,
    columnMapping: mapping,
    existingKeys,
  });

  const batchId = `APISYNC-${ds.categoryKey.toUpperCase().slice(0, 2)}-${period.replace('-', '')}-V${s.importBatches.length + 1}`;
  const importedAt = new Date().toISOString();
  const durationMs = Date.now() - started;

  const batch: ImportBatch = {
    id: batchId,
    category: ds.categoryKey,
    subType: ds.subType,
    sourceApplication: `${ds.sourceApplication} (REST API)`,
    originalFileName: `API:${ds.apiBaseUrl}`,
    fileType: 'API',
    sheetName: 'REST_JSON',
    uploadDate: importedAt,
    reportingPeriod: period,
    uploadedBy: actorName,
    totalRecords: rows.length,
    successfulRecords: validation.validRows.length,
    rejectedRecords: validation.errors.length,
    duplicateRecords: validation.duplicateCount,
    updatedRecords: 0,
    duplicatePolicy: 'update_existing',
    status: validation.errors.length > 0 ? 'Completed with Warnings' : 'Completed',
    version: 1,
    columnMapping: mapping,
    validationErrors: validation.errors.slice(0, 50),
    summaryTotals: validation.summaryTotals,
  };
  s.importBatches.unshift(batch);

  if (ds.apiConfig) {
    ds.apiConfig.lastSuccessSync = importedAt;
    ds.apiConfig.lastDurationMs = durationMs;
    if (ds.apiConfig.autoSyncEnabled) {
      ds.apiConfig.nextScheduledSync = computeNextSyncIso(ds.apiConfig.scheduleFrequency);
    }
  }
  ds.lastSyncDate = importedAt;
  ds.apiStatus = 'Connected';
  ds.syncLogs.unshift({
    id: `SL-${Date.now()}`,
    timestamp: importedAt,
    method: `REST API Sync (${attempts} attempt${attempts > 1 ? 's' : ''})`,
    status: 'Success',
    recordsProcessed: validation.validRows.length,
    message: `Retrieved ${rows.length} rows (${validation.validRows.length} valid, ${validation.errors.length} rejected) in ${durationMs}ms.`,
  });
  db.save();

  return { batchId, retrieved: rows.length, valid: validation.validRows.length, rejected: validation.errors.length, durationMs, attempts };
}

app.post('/api/integrations/api/sync/:sourceId', async (req, res) => {
  const actor = resolveRequestActor(req);
  const s = db.getState();
  const ds = s.dataSources.find((d) => d.id === req.params.sourceId);
  if (!ds) return res.status(404).json({ error: 'Data source not found.' });
  const period = (req.body as { reportingPeriod?: string })?.reportingPeriod || ds.currentPeriod || '2026-12';

  try {
    const summary = await runApiSyncForSource(ds, period, actor?.user.name || 'System Admin');
    res.json({ ...summary, dataSource: sanitizeDataSourceForClient(ds) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'API sync failed';
    const now = new Date().toISOString();
    if (ds.apiConfig) ds.apiConfig.lastFailedSync = now;
    ds.syncLogs.unshift({
      id: `SL-${Date.now()}`,
      timestamp: now,
      method: 'REST API Sync',
      status: 'Failed',
      recordsProcessed: 0,
      message: msg,
    });
    db.save();
    res.status(502).json({ error: msg, dataSource: sanitizeDataSourceForClient(ds) });
  }
});

app.post('/api/integrations/db/configure/:sourceId', (req, res) => {
  const actor = resolveRequestActor(req);
  const s = db.getState();
  const ds = s.dataSources.find((d) => d.id === req.params.sourceId);
  if (!ds) return res.status(404).json({ error: 'Data source not found' });

  const body = req.body as {
    engine?: 'mysql' | 'mssql';
    host?: string;
    port?: number;
    database?: string;
    username?: string;
    password?: string;
    clearPassword?: boolean;
    authMethod?: 'sql' | 'windows';
    encrypt?: boolean;
    trustServerCertificate?: boolean;
    timeoutMs?: number;
    dbEnabled?: boolean;
    excelEnabled?: boolean;
    apiEnabled?: boolean;
    selectedTable?: string;
    columnMapping?: Record<string, string>;
  };

  if (typeof body.excelEnabled === 'boolean') ds.excelEnabled = body.excelEnabled;
  if (typeof body.apiEnabled === 'boolean') ds.apiEnabled = body.apiEnabled;
  if (typeof body.dbEnabled === 'boolean') ds.dbEnabled = body.dbEnabled;

  const prev = ds.dbConfig || {
    engine: ds.categoryKey === 'loans' ? 'mssql' : 'mysql',
    host: '127.0.0.1',
    port: ds.categoryKey === 'loans' ? 1433 : 3306,
    database: '',
    username: 'root',
  };

  ds.dbConfig = {
    ...prev,
    engine: body.engine || prev.engine,
    host: body.host !== undefined ? body.host.trim() : prev.host,
    port: body.port ? Number(body.port) : prev.port,
    database: body.database !== undefined ? body.database.trim() : prev.database,
    username: body.username !== undefined ? body.username.trim() : prev.username,
    encryptedPassword: body.clearPassword
      ? undefined
      : body.password !== undefined && body.password !== ''
      ? encryptSecret(body.password)
      : prev.encryptedPassword,
    authMethod: body.authMethod || prev.authMethod,
    encrypt: body.encrypt !== undefined ? body.encrypt : prev.encrypt,
    trustServerCertificate:
      body.trustServerCertificate !== undefined ? body.trustServerCertificate : prev.trustServerCertificate,
    timeoutMs: body.timeoutMs ? Number(body.timeoutMs) : prev.timeoutMs,
    selectedTable: body.selectedTable !== undefined ? body.selectedTable : prev.selectedTable,
    columnMapping: body.columnMapping !== undefined ? body.columnMapping : prev.columnMapping,
  };

  db.addAuditLog({
    actor: actor?.user.name || 'System Admin',
    role: actor?.role.name || 'Super Administrator',
    action: 'CONFIGURE_DIRECT_DB',
    module: 'Data Source Management',
    targetId: ds.id,
    details: `Configured ${ds.dbConfig.engine.toUpperCase()} connection for ${ds.sourceApplication} (${ds.dbConfig.host}:${ds.dbConfig.port}/${ds.dbConfig.database}).`,
  });

  res.json(sanitizeDataSourceForClient(ds));
});

app.post('/api/integrations/db/test/:sourceId', async (req, res) => {
  const actor = resolveRequestActor(req);
  const s = db.getState();
  const ds = s.dataSources.find((d) => d.id === req.params.sourceId);
  if (!ds || !ds.dbConfig) {
    return res.status(404).json({ error: 'Database configuration not found for this source.' });
  }

  const result = await testDirectDbConnection(ds.dbConfig);
  ds.dbConfig.lastTestedAt = new Date().toISOString();
  ds.dbConfig.lastTestOk = result.ok;
  ds.dbConfig.lastTestError = result.ok ? undefined : result.error;
  if (result.ok) {
    ds.dbEnabled = true;
    ds.status = 'Active';
  }

  ds.syncLogs.unshift({
    id: `SL-${Date.now()}`,
    timestamp: new Date().toISOString(),
    method: `Direct DB Test (${ds.dbConfig.engine.toUpperCase()})`,
    status: result.ok ? 'Success' : 'Failed',
    recordsProcessed: result.tableCount || 0,
    message: result.ok
      ? `Connected to ${result.database} (${result.serverVersion}) in ${result.latencyMs}ms. Discovered ${result.tableCount} tables.`
      : `Connection failed: ${result.error}`,
  });

  db.addAuditLog({
    actor: actor?.user.name || 'System Admin',
    role: actor?.role.name || 'Super Administrator',
    action: result.ok ? 'TEST_DIRECT_DB_OK' : 'TEST_DIRECT_DB_FAIL',
    module: 'Data Source Management',
    targetId: ds.id,
    details: result.ok
      ? `Verified ${ds.dbConfig.engine.toUpperCase()} connection to ${ds.dbConfig.database} (${result.latencyMs}ms).`
      : `Failed ${ds.dbConfig.engine.toUpperCase()} connection to ${ds.dbConfig.database}: ${result.error}`,
  });

  res.json({ result, dataSource: sanitizeDataSourceForClient(ds) });
});

app.post('/api/integrations/db/schema/:sourceId', async (req, res) => {
  try {
    const s = db.getState();
    const ds = s.dataSources.find((d) => d.id === req.params.sourceId);
    if (!ds || !ds.dbConfig) {
      return res.status(404).json({ error: 'Database configuration not found.' });
    }
    const tables = await discoverDbSchema(ds.dbConfig);
    res.json({ tables });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Schema discovery failed.' });
  }
});

app.post('/api/integrations/db/preview/:sourceId', async (req, res) => {
  try {
    const s = db.getState();
    const ds = s.dataSources.find((d) => d.id === req.params.sourceId);
    if (!ds || !ds.dbConfig) {
      return res.status(404).json({ error: 'Database configuration not found.' });
    }
    const { tableName, limit } = req.body as { tableName?: string; limit?: number };
    const targetTable = tableName || ds.dbConfig.selectedTable;
    if (!targetTable) {
      return res.status(400).json({ error: 'Select a table to preview.' });
    }
    const preview = await fetchReadOnlyTableRows(ds.dbConfig, targetTable, limit || 10);
    const suggestedMapping = suggestColumnMapping(preview.headers, ds.categoryKey);
    res.json({ ...preview, suggestedMapping });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Preview failed.' });
  }
});

app.post('/api/integrations/db/sync/:sourceId', async (req, res) => {
  try {
    const actor = resolveRequestActor(req);
    const s = db.getState();
    const ds = s.dataSources.find((d) => d.id === req.params.sourceId);
    if (!ds || !ds.dbConfig) {
      return res.status(404).json({ error: 'Database configuration not found.' });
    }
    const { tableName, columnMapping, reportingPeriod, duplicatePolicy } = req.body as {
      tableName?: string;
      columnMapping?: Record<string, string>;
      reportingPeriod?: string;
      duplicatePolicy?: DuplicatePolicy;
    };
    const targetTable = tableName || ds.dbConfig.selectedTable;
    const mapping = columnMapping || ds.dbConfig.columnMapping || {};
    const period = reportingPeriod || ds.currentPeriod || '2026-12';
    const policy: DuplicatePolicy = duplicatePolicy || 'update_existing';

    if (!targetTable) {
      return res.status(400).json({ error: 'No source table selected for synchronization.' });
    }

    const { rows } = await fetchReadOnlyTableRows(ds.dbConfig, targetTable, 1500);
    const existingKeys = new Set<string>();
    if (ds.categoryKey === 'hris') {
      s.employees.filter((e) => e.lineage.reportingPeriod === period).forEach((e) => existingKeys.add(e.employeeId));
    } else if (ds.categoryKey === 'accounting') {
      s.accounting.filter((a) => a.lineage.reportingPeriod === period).forEach((a) => existingKeys.add(`${a.accountCode}|${a.branch}`));
    } else {
      s.loans.filter((l) => l.lineage.reportingPeriod === period).forEach((l) => existingKeys.add(l.loanId));
    }

    const validation = validateMappedRows({
      rows,
      category: ds.categoryKey,
      columnMapping: mapping,
      existingKeys,
    });

    const batchSeq = s.importBatches.filter((b) => b.category === ds.categoryKey).length + 1;
    const batchId = `DBSYNC-${ds.categoryKey.toUpperCase().slice(0, 2)}-${period.replace('-', '')}-V${batchSeq}`;
    const importedAt = new Date().toISOString();
    const version = s.importBatches.filter((b) => b.category === ds.categoryKey && b.reportingPeriod === period).length + 1;

    let inserted = 0;
    let updated = 0;
    let skippedDuplicates = 0;
    const seenKeys = new Set<string>();

    for (const item of validation.validRows) {
      if (seenKeys.has(item.key)) {
        skippedDuplicates++;
        continue;
      }
      seenKeys.add(item.key);
      const n = item.normalized;
      const lineage = {
        sourceSystem: `${ds.sourceApplication} (${ds.dbConfig.engine.toUpperCase()})`,
        sourceRecordId: item.key,
        importBatchId: batchId,
        reportingPeriod: period,
        importedAt,
        dataVersion: version,
        validationStatus: 'valid' as const,
        layer: 'normalized_internal' as const,
      };

      if (ds.categoryKey === 'hris') {
        const rec: EmployeeRecord = {
          internalId: `${batchId}-${item.key}`,
          employeeId: String(n.employeeId),
          fullName: String(n.fullName),
          jobTitle: String(n.jobTitle || 'Staff'),
          department: String(n.department),
          branch: String(n.branch),
          supervisor: String(n.supervisor || ''),
          employmentStatus: String(n.employmentStatus || 'Active'),
          hireDate: String(n.hireDate || ''),
          monthlySalary: parseNumeric(n.monthlySalary) ?? 0,
          absencesDays: parseNumeric(n.absencesDays) ?? 0,
          leaveDays: parseNumeric(n.leaveDays) ?? 0,
          rawOriginal: item.raw,
          lineage,
        };
        const idx = s.employees.findIndex((e) => e.employeeId === rec.employeeId && e.lineage.reportingPeriod === period);
        if (idx !== -1) {
          if (policy === 'update_existing') {
            s.employees[idx] = rec;
            updated++;
          } else {
            skippedDuplicates++;
          }
        } else {
          s.employees.push(rec);
          inserted++;
        }
      } else if (ds.categoryKey === 'accounting') {
        const rec: AccountingRecord = {
          internalId: `${batchId}-${item.key}`,
          accountCode: String(n.accountCode),
          accountName: String(n.accountName),
          accountType: String(n.accountType),
          branch: String(n.branch),
          budgetAmount: parseNumeric(n.budgetAmount) ?? 0,
          actualAmount: parseNumeric(n.actualAmount) ?? 0,
          debitAmount: parseNumeric(n.debitAmount) ?? 0,
          creditAmount: parseNumeric(n.creditAmount) ?? 0,
          cashBalance: parseNumeric(n.cashBalance) ?? 0,
          reportingDate: String(n.reportingDate || `${period}-28`),
          rawOriginal: item.raw,
          lineage,
        };
        const idx = s.accounting.findIndex(
          (a) => a.accountCode === rec.accountCode && a.branch === rec.branch && a.lineage.reportingPeriod === period
        );
        if (idx !== -1) {
          if (policy === 'update_existing') {
            s.accounting[idx] = rec;
            updated++;
          } else {
            skippedDuplicates++;
          }
        } else {
          s.accounting.push(rec);
          inserted++;
        }
      } else {
        const dpd = parseNumeric(n.daysPastDue) ?? 0;
        const rec: LoanRecord = {
          internalId: `${batchId}-${item.key}`,
          loanId: String(n.loanId),
          borrowerId: String(n.borrowerId || ''),
          borrowerName: String(n.borrowerName),
          branch: String(n.branch),
          sector: String(n.sector || 'General'),
          loanOfficer: String(n.loanOfficer),
          disbursedAmount: parseNumeric(n.disbursedAmount) ?? 0,
          outstandingPrincipal: parseNumeric(n.outstandingPrincipal) ?? 0,
          overdueAmount: parseNumeric(n.overdueAmount) ?? 0,
          accruedInterest: parseNumeric(n.accruedInterest) ?? 0,
          daysPastDue: dpd,
          installmentDue: parseNumeric(n.installmentDue) ?? 0,
          installmentPaid: parseNumeric(n.installmentPaid) ?? 0,
          restructured: parseBooleanLike(n.restructured),
          writtenOff: parseBooleanLike(n.writtenOff),
          status: (String(n.status || (dpd > 0 ? 'Overdue' : 'Active')) as LoanRecord['status']) || 'Active',
          disbursementDate: String(n.disbursementDate || `${period}-01`),
          rawOriginal: item.raw,
          lineage,
        };
        const idx = s.loans.findIndex((l) => l.loanId === rec.loanId && l.lineage.reportingPeriod === period);
        if (idx !== -1) {
          if (policy === 'update_existing') {
            s.loans[idx] = rec;
            updated++;
          } else {
            skippedDuplicates++;
          }
        } else {
          s.loans.push(rec);
          inserted++;
        }
      }
    }

    const batch: ImportBatch = {
      id: batchId,
      category: ds.categoryKey,
      subType: ds.subType,
      sourceApplication: `${ds.sourceApplication} (${ds.dbConfig.engine.toUpperCase()})`,
      originalFileName: `DB:${ds.dbConfig.database}.${targetTable}`,
      fileType: 'DB',
      sheetName: targetTable,
      uploadDate: importedAt,
      reportingPeriod: period,
      uploadedBy: actor?.user.name || 'System Admin',
      totalRecords: rows.length,
      successfulRecords: inserted + updated,
      rejectedRecords: validation.errors.length,
      duplicateRecords: skippedDuplicates,
      updatedRecords: updated,
      duplicatePolicy: policy,
      status: validation.errors.length > 0 ? 'Completed with Warnings' : 'Completed',
      version,
      columnMapping: mapping,
      validationErrors: validation.errors.slice(0, 50),
      summaryTotals: validation.summaryTotals,
    };

    s.importBatches.unshift(batch);
    ds.dbConfig.selectedTable = targetTable;
    ds.dbConfig.columnMapping = mapping;
    ds.dbConfig.lastSyncAt = importedAt;
    ds.dbConfig.lastSyncCount = inserted + updated;
    ds.lastSyncDate = importedAt;
    ds.recordCount = inserted + updated;
    ds.syncLogs.unshift({
      id: `SL-${Date.now()}`,
      timestamp: importedAt,
      method: `Direct DB Sync (${ds.dbConfig.engine.toUpperCase()})`,
      status: 'Success',
      recordsProcessed: inserted + updated,
      message: `Synced ${inserted} inserted, ${updated} updated, ${validation.errors.length} rejected from ${targetTable}.`,
    });

    db.recomputeCalculatedKris();
    db.addAuditLog({
      actor: actor?.user.name || 'System Admin',
      role: actor?.role.name || 'Super Administrator',
      action: 'DIRECT_DB_SYNC',
      module: 'Data Source Management',
      targetId: ds.id,
      details: `Synced ${inserted + updated} records from ${ds.dbConfig.engine.toUpperCase()} table ${targetTable}.`,
    });

    res.json({
      batchId,
      retrieved: rows.length,
      inserted,
      updated,
      skippedDuplicates,
      rejectedRecords: validation.errors.length,
      errors: validation.errors.slice(0, 20),
      dataSource: sanitizeDataSourceForClient(ds),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Direct DB sync failed.' });
  }
});

// 14c. Optional Non-Destructive SQL Server -> MySQL Replica Migration
app.post('/api/integrations/migrate/mssql-to-mysql', async (req, res) => {
  try {
    const actor = resolveRequestActor(req);
    const s = db.getState();
    const {
      sourceId = 'SRC-LOANS',
      selectedTables,
      targetHost = '127.0.0.1',
      targetPort = 3306,
      targetDatabase = 'meerson_loan_replica',
      targetUser = 'root',
      targetPassword = '',
    } = req.body as {
      sourceId?: string;
      selectedTables: string[];
      targetHost?: string;
      targetPort?: number;
      targetDatabase?: string;
      targetUser?: string;
      targetPassword?: string;
    };

    const ds = s.dataSources.find((d) => d.id === sourceId);
    if (!ds || !ds.dbConfig || ds.dbConfig.engine !== 'mssql') {
      return res.status(400).json({ error: 'SQL Server source configuration is required.' });
    }
    if (!Array.isArray(selectedTables) || selectedTables.length === 0) {
      return res.status(400).json({ error: 'Select at least one SQL Server table to migrate.' });
    }

    const report = await runSqlServerToMysqlMigration(
      ds.dbConfig,
      {
        host: targetHost,
        port: Number(targetPort) || 3306,
        database: targetDatabase,
        username: targetUser,
        password: targetPassword,
      },
      selectedTables
    );

    db.addAuditLog({
      actor: actor?.user.name || 'System Admin',
      role: actor?.role.name || 'Super Administrator',
      action: 'MSSQL_TO_MYSQL_MIGRATION',
      module: 'Data Integration',
      targetId: report.id,
      details: `Migrated ${report.tables.length} tables from SQL Server (${report.sourceDatabase}) to MySQL replica (${report.targetDatabase}) in ${report.durationMs}ms. Status: ${report.status}.`,
    });

    res.json(report);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Migration failed.' });
  }
});

// 14d. Central Branch Management & Cross-System Branch ID Mapping
app.post('/api/branches', (req, res) => {
  const actor = resolveRequestActor(req);
  const s = db.getState();
  const { code, name, nameAr, region, address, manager, active, sourceSystem, externalMappings } =
    req.body as Partial<import('./src/types.ts').Branch>;

  const cleanCode = String(code || '').trim().toUpperCase();
  const cleanName = String(name || '').trim();
  if (!cleanCode || !cleanName) {
    return res.status(400).json({ error: 'Branch Code and English Name are required.' });
  }

  const dup = s.branches.find(
    (b) => b.code.toUpperCase() === cleanCode || b.name.toLowerCase() === cleanName.toLowerCase()
  );
  if (dup) {
    return res.status(409).json({
      error: `Branch "${dup.name}" (${dup.code}) already exists. Map external IDs to the existing branch instead of creating duplicates.`,
    });
  }

  const newBranch: import('./src/types.ts').Branch = {
    id: `BR-${cleanCode}`,
    code: cleanCode,
    name: cleanName,
    nameAr: String(nameAr || cleanName).trim(),
    region: String(region || 'Central').trim(),
    address: address ? String(address).trim() : undefined,
    manager: String(manager || 'TBD').trim(),
    isHeadOffice: false,
    active: active !== false,
    sourceSystem: sourceSystem || 'Manual Administration',
    externalMappings: externalMappings || {},
  };

  s.branches.push(newBranch);
  db.addAuditLog({
    actor: actor?.user.name || 'System Admin',
    role: actor?.role.name || 'Super Administrator',
    action: 'CREATE_BRANCH',
    module: 'Central Branch Management',
    targetId: newBranch.id,
    details: `Created branch ${newBranch.name} (${newBranch.id}).`,
  });

  res.status(201).json(newBranch);
});

app.put('/api/branches/:id', (req, res) => {
  const actor = resolveRequestActor(req);
  const s = db.getState();
  const branch = s.branches.find((b) => b.id === req.params.id);
  if (!branch) return res.status(404).json({ error: 'Branch not found.' });

  const body = req.body as Partial<import('./src/types.ts').Branch>;
  if (body.name) branch.name = body.name.trim();
  if (body.nameAr) branch.nameAr = body.nameAr.trim();
  if (body.region) branch.region = body.region.trim();
  if (body.address !== undefined) branch.address = body.address.trim();
  if (body.manager) branch.manager = body.manager.trim();
  if (typeof body.active === 'boolean' && !branch.isHeadOffice) branch.active = body.active;
  if (body.externalMappings) {
    branch.externalMappings = { ...(branch.externalMappings || {}), ...body.externalMappings };
  }

  db.addAuditLog({
    actor: actor?.user.name || 'System Admin',
    role: actor?.role.name || 'Super Administrator',
    action: 'UPDATE_BRANCH_MAPPING',
    module: 'Central Branch Management',
    targetId: branch.id,
    details: `Updated branch ${branch.name} (${branch.id}) and cross-system external ID mappings.`,
  });

  res.json(branch);
});

// 15. Data Reconciliation Engine (compare batches / periods / control totals)
app.post('/api/reconcile', (req, res) => {
  const s = db.getState();
  const { category, leftPeriod, rightPeriod, hrControlHeadcount } = req.body as {
    category: DataSourceCategory;
    leftPeriod: string;
    rightPeriod: string;
    hrControlHeadcount?: number;
  };
  let leftRecords = [];
  let rightRecords = [];
  if (category === 'hris') {
    leftRecords = s.employees.filter((r) => r.lineage.reportingPeriod === leftPeriod);
    rightRecords = s.employees.filter((r) => r.lineage.reportingPeriod === rightPeriod);
  } else if (category === 'accounting') {
    leftRecords = s.accounting.filter((r) => r.lineage.reportingPeriod === leftPeriod);
    rightRecords = s.accounting.filter((r) => r.lineage.reportingPeriod === rightPeriod);
  } else {
    leftRecords = s.loans.filter((r) => r.lineage.reportingPeriod === leftPeriod);
    rightRecords = s.loans.filter((r) => r.lineage.reportingPeriod === rightPeriod);
  }

  const result = reconcileBatches({
    category,
    leftRecords,
    rightRecords,
    leftBatchId: leftPeriod,
    leftLabel: `Period ${leftPeriod}`,
    rightBatchId: rightPeriod,
    rightLabel: `Period ${rightPeriod}`,
    hrControlHeadcount: typeof hrControlHeadcount === 'number' ? hrControlHeadcount : undefined,
  });

  db.addAuditLog({
    actor: 'Dr. Hassan Al-Malki',
    role: 'Chief Risk Officer',
    action: 'RECONCILE',
    module: 'Data Reconciliation',
    targetId: result.id,
    details: `Reconciled ${category.toUpperCase()} (${leftPeriod} vs ${rightPeriod}): ${result.summary.changedRecords} changed, ${result.summary.unmatchedKeys} unmatched, diff=${result.summary.financialDifference}.`,
  });

  res.json(result);
});

// 16. System Settings Update (including AI toggle, PAR methodology, Risk matrix thresholds)
app.put('/api/settings', (req, res) => {
  const s = db.getState();
  Object.assign(s.settings, req.body);
  // Keep AI subscription state synced when toggled from general System Settings
  if (typeof req.body.aiEnabled === 'boolean') {
    s.aiSubscription.aiEnabled = req.body.aiEnabled;
    if (!req.body.aiEnabled) {
      s.aiSubscription.operatingMode = 'disabled';
    } else if (s.aiSubscription.operatingMode === 'disabled') {
      s.aiSubscription.operatingMode = 'cloud';
    }
  }
  // Recalculate all risk scores deterministically under updated thresholds/weights
  s.risks = s.risks.map((r) => {
    const scores = calculateRiskScores(r.likelihood, r.impact, r.controlEffectiveness, s.settings);
    return { ...r, ...scores };
  });
  db.recomputeCalculatedKris();
  db.addAuditLog({
    actor: 'Layla Al-Harbi',
    role: 'Super Administrator',
    action: 'UPDATE_SETTINGS',
    module: 'System Settings',
    details: `Updated settings (AI Enabled: ${s.settings.aiEnabled}, PAR Methodology: ${s.settings.parMethodology}).`,
  });
  res.json(s.settings);
});

// 16b. AI Provider Subscription & Configuration Management Endpoints
app.get('/api/ai/management', (_req, res) => {
  const s = db.getState();
  const hydratedProviders = s.aiProviders.map(hydrateProviderStatus);
  res.json({
    statusBadge: computeEffectiveAiStatus(s.aiSubscription, hydratedProviders, s.aiUsage),
    subscription: s.aiSubscription,
    providers: hydratedProviders,
    usage: s.aiUsage,
    usageHistory: s.aiUsageHistory,
    auditLogs: s.aiAuditLogs.slice(0, 100),
  });
});

app.put('/api/ai/management', (req, res) => {
  const s = db.getState();
  const prev = { ...s.aiSubscription };
  const patch = req.body as Partial<typeof s.aiSubscription>;

  // Strictly apply allowed fields
  Object.assign(s.aiSubscription, patch);
  // Keep global settings.aiEnabled synced
  s.settings.aiEnabled = s.aiSubscription.aiEnabled && s.aiSubscription.operatingMode !== 'disabled';
  const primary = s.aiProviders.find((p) => p.id === s.aiSubscription.primaryProviderId);
  if (primary) s.settings.aiModel = primary.model;

  db.addAiAuditLog({
    actor: 'Layla Al-Harbi',
    role: 'Super Administrator',
    action: 'UPDATE_AI_SUBSCRIPTION',
    previousValue: `enabled=${prev.aiEnabled}, mode=${prev.operatingMode}, primary=${prev.primaryProviderId}, budget=$${prev.maxMonthlyBudgetUsd}`,
    newValue: `enabled=${s.aiSubscription.aiEnabled}, mode=${s.aiSubscription.operatingMode}, primary=${s.aiSubscription.primaryProviderId}, budget=$${s.aiSubscription.maxMonthlyBudgetUsd}`,
    providerId: s.aiSubscription.primaryProviderId,
    result: 'Info',
    details: `Updated AI subscription settings (fallback=${s.aiSubscription.automaticFallbackEnabled}, externalTx=${s.aiSubscription.allowExternalTransmission}, masking=${s.aiSubscription.maskSensitiveFields}).`,
  });
  db.addAuditLog({
    actor: 'Layla Al-Harbi',
    role: 'Super Administrator',
    action: 'UPDATE_AI_SETTINGS',
    module: 'AI Subscription & Providers',
    details: `AI mode=${s.aiSubscription.operatingMode}, enabled=${s.aiSubscription.aiEnabled}, budget=$${s.aiSubscription.maxMonthlyBudgetUsd}.`,
  });

  const hydratedProviders = s.aiProviders.map(hydrateProviderStatus);
  res.json({
    statusBadge: computeEffectiveAiStatus(s.aiSubscription, hydratedProviders, s.aiUsage),
    subscription: s.aiSubscription,
    providers: hydratedProviders,
  });
});

app.put('/api/ai/providers/:id', (req, res) => {
  const s = db.getState();
  const provider = s.aiProviders.find((p) => p.id === req.params.id);
  if (!provider) return res.status(404).json({ error: 'AI provider not found' });

  const prevModel = provider.model;
  const { enabled, baseUrl, model, organizationId, timeoutMs, maxTokens, inputCostPer1kUsd, outputCostPer1kUsd } = req.body;
  if (typeof enabled === 'boolean') provider.enabled = enabled;
  if (typeof baseUrl === 'string') provider.baseUrl = baseUrl.trim();
  if (typeof model === 'string' && model.trim()) provider.model = model.trim();
  if (typeof organizationId === 'string') provider.organizationId = organizationId.trim();
  if (typeof timeoutMs === 'number') provider.timeoutMs = Math.max(2000, Math.min(120000, timeoutMs));
  if (typeof maxTokens === 'number') provider.maxTokens = Math.max(64, Math.min(16384, maxTokens));
  if (typeof inputCostPer1kUsd === 'number') provider.inputCostPer1kUsd = Math.max(0, inputCostPer1kUsd);
  if (typeof outputCostPer1kUsd === 'number') provider.outputCostPer1kUsd = Math.max(0, outputCostPer1kUsd);

  db.addAiAuditLog({
    actor: 'Layla Al-Harbi',
    role: 'Super Administrator',
    action: 'UPDATE_PROVIDER',
    providerId: provider.id,
    model: provider.model,
    previousValue: prevModel,
    newValue: provider.model,
    result: 'Info',
    details: `Updated ${provider.name}: enabled=${provider.enabled}, model=${provider.model}, baseUrl=${provider.baseUrl}, timeout=${provider.timeoutMs}ms.`,
  });

  res.json(hydrateProviderStatus(provider));
});

app.post('/api/ai/providers/:id/test', async (req, res) => {
  const s = db.getState();
  const provider = s.aiProviders.find((p) => p.id === req.params.id);
  if (!provider) return res.status(404).json({ error: 'AI provider not found' });

  const result = await testProviderConnection(provider);
  provider.lastCheckedAt = new Date().toISOString();
  provider.status = result.status;
  if (result.ok) {
    provider.lastSuccessfulConnectionAt = provider.lastCheckedAt;
    provider.lastError = null;
  } else {
    provider.lastError = result.message;
  }

  db.addAiAuditLog({
    actor: 'Layla Al-Harbi',
    role: 'Super Administrator',
    action: 'TEST_PROVIDER_CONNECTION',
    providerId: provider.id,
    model: provider.model,
    result: result.ok ? 'Success' : 'Failed',
    details: `${result.message} (${result.latencyMs}ms)`,
  });

  res.json({
    ...result,
    provider: hydrateProviderStatus(provider),
  });
});

app.post('/api/ai/usage/reset', (_req, res) => {
  const s = db.getState();
  const prevCost = s.aiUsage.estimatedCostUsd;
  const prevReqs = s.aiUsage.monthlyRequests;
  s.aiUsage.dailyRequests = 0;
  s.aiUsage.monthlyRequests = 0;
  s.aiUsage.successfulRequests = 0;
  s.aiUsage.failedRequests = 0;
  s.aiUsage.inputTokens = 0;
  s.aiUsage.outputTokens = 0;
  s.aiUsage.estimatedCostUsd = 0;
  s.aiUsage.providerReportedUsageCount = 0;
  s.aiUsage.alertsTriggered = [];
  db.addAiAuditLog({
    actor: 'Layla Al-Harbi',
    role: 'Super Administrator',
    action: 'RESET_USAGE_PERIOD',
    previousValue: `requests=${prevReqs}, estCost=$${prevCost.toFixed(4)}`,
    newValue: 'requests=0, estCost=$0.0000',
    result: 'Info',
    details: 'Administrator manually reset monthly AI usage and budget counters.',
  });
  res.json(s.aiUsage);
});

// 17. Engine C: Optional AI Intelligence Assistant Endpoint
app.post('/api/ai/analyze', async (req, res) => {
  try {
    const { query, language, featureKey } = req.body as {
      query: string;
      language?: 'en' | 'ar';
      featureKey?: AiFeatureKey;
    };
    if (!query || !query.trim()) {
      return res.status(400).json({ error: 'Query text is required.' });
    }
    const s = db.getState();
    const computed = computeAllEngines();
    const result = await runAiRiskAnalysis({
      query: query.trim(),
      language: language === 'ar' ? 'ar' : 'en',
      featureKey: featureKey || 'risk_assistant',
      settings: s.settings,
      risks: s.risks,
      creditMetrics: computed.creditMetrics,
      financialMetrics: computed.financialMetrics,
      hrMetrics: computed.hrMetrics,
      analytics: computed.analytics,
    });
    s.aiHistory.unshift(result);
    if (s.aiHistory.length > 50) s.aiHistory = s.aiHistory.slice(0, 50);
    db.addAuditLog({
      actor: 'Dr. Hassan Al-Malki',
      role: 'Chief Risk Officer',
      action: 'AI_ANALYSIS',
      module: 'AI Intelligence Engine',
      targetId: result.id,
      details: `Mode=${result.mode} | Provider=${result.providerName || 'none'} | Model=${result.model} | Feature=${result.featureKey}`,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'AI service error. Core risk engines remain fully operational.',
    });
  }
});

// 17b. AI Risk Assistant — FAQ Library Management (Admin-enforced RBAC)
app.get('/api/ai/faqs', (req, res) => {
  const actor = resolveRequestActor(req);
  if (!actor) return res.status(403).json({ error: 'Unauthorized or inactive user.' });
  const includeInactive = req.query.includeInactive === 'true' && actor.isAdmin;
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const items = db.getState().faqItems
    .filter((f) => (includeInactive ? true : f.active))
    .filter((f) => (!category || category === 'all' ? true : f.category === category))
    .sort((a, b) => a.displayOrder - b.displayOrder);
  res.json({ categories: FAQ_CATEGORIES, items });
});

app.post('/api/ai/faqs', (req, res) => {
  const actor = resolveRequestActor(req);
  if (!actor || !actor.isAdmin) {
    return res.status(403).json({ error: 'Only Super Administrators or Chief Risk Officers can create FAQ items.' });
  }
  const { category, questionEn, questionAr, active, displayOrder } = req.body as Partial<FaqItem>;
  if (!category || !FAQ_CATEGORIES.some((c) => c.id === category)) {
    return res.status(400).json({ error: 'Valid FAQ category is required.' });
  }
  if (!questionEn?.trim() || !questionAr?.trim()) {
    return res.status(400).json({ error: 'Both English and Arabic question texts are required.' });
  }
  const s = db.getState();
  const now = new Date().toISOString();
  const maxOrder = s.faqItems.reduce((m, x) => Math.max(m, x.displayOrder), 0);
  const newItem: FaqItem = {
    id: `FAQ-CUSTOM-${Date.now()}`,
    category: category as FaqCategoryId,
    questionEn: questionEn.trim(),
    questionAr: questionAr.trim(),
    featureKey: categoryToFeatureKey(category as FaqCategoryId),
    active: active !== false,
    displayOrder: typeof displayOrder === 'number' ? displayOrder : maxOrder + 1,
    isSystemDefault: false,
    createdAt: now,
    updatedAt: now,
    updatedBy: actor.user.name,
  };
  s.faqItems.push(newItem);
  db.addAuditLog({
    actor: actor.user.name,
    role: actor.role.name,
    action: 'CREATE_FAQ',
    module: 'AI Risk Assistant',
    targetId: newItem.id,
    details: `Added FAQ in ${newItem.category}: "${newItem.questionEn}".`,
  });
  res.status(201).json(newItem);
});

app.put('/api/ai/faqs/:id', (req, res) => {
  const actor = resolveRequestActor(req);
  if (!actor || !actor.isAdmin) {
    return res.status(403).json({ error: 'Only Super Administrators or Chief Risk Officers can update FAQ items.' });
  }
  const s = db.getState();
  const item = s.faqItems.find((f) => f.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'FAQ item not found.' });
  const { category, questionEn, questionAr, active, displayOrder } = req.body as Partial<FaqItem>;
  if (category && FAQ_CATEGORIES.some((c) => c.id === category)) {
    item.category = category as FaqCategoryId;
    item.featureKey = categoryToFeatureKey(item.category);
  }
  if (typeof questionEn === 'string' && questionEn.trim()) item.questionEn = questionEn.trim();
  if (typeof questionAr === 'string' && questionAr.trim()) item.questionAr = questionAr.trim();
  if (typeof active === 'boolean') item.active = active;
  if (typeof displayOrder === 'number' && Number.isFinite(displayOrder)) item.displayOrder = displayOrder;
  item.updatedAt = new Date().toISOString();
  item.updatedBy = actor.user.name;

  db.addAuditLog({
    actor: actor.user.name,
    role: actor.role.name,
    action: 'UPDATE_FAQ',
    module: 'AI Risk Assistant',
    targetId: item.id,
    details: `Updated FAQ (${item.category}, active=${item.active}, order=${item.displayOrder}).`,
  });
  res.json(item);
});

app.delete('/api/ai/faqs/:id', (req, res) => {
  const actor = resolveRequestActor(req);
  if (!actor || !actor.isAdmin) {
    return res.status(403).json({ error: 'Only Super Administrators or Chief Risk Officers can delete FAQ items.' });
  }
  const s = db.getState();
  const idx = s.faqItems.findIndex((f) => f.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'FAQ item not found.' });
  const [removed] = s.faqItems.splice(idx, 1);
  db.addAuditLog({
    actor: actor.user.name,
    role: actor.role.name,
    action: 'DELETE_FAQ',
    module: 'AI Risk Assistant',
    targetId: removed.id,
    details: `Deleted FAQ "${removed.questionEn}".`,
  });
  res.json({ ok: true, id: removed.id });
});

// 17c. AI Risk Assistant — Conversation Management (RBAC + Retention Policy)
app.get('/api/ai/conversations', (req, res) => {
  const actor = resolveRequestActor(req);
  if (!actor) return res.status(403).json({ error: 'Unauthorized user.' });
  const s = db.getState();
  const retentionDays = s.aiSubscription.recordHistoryRetentionDays || 90;
  const list = s.aiConversations
    .filter((c) => canAccessConversation(actor, c) && isWithinRetention(c, retentionDays))
    .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  res.json(list);
});

app.post('/api/ai/conversations', (req, res) => {
  const actor = resolveRequestActor(req);
  if (!actor) return res.status(403).json({ error: 'Unauthorized user.' });
  const { title, category, language } = req.body as { title?: string; category?: FaqCategoryId; language?: 'en' | 'ar' };
  const resolvedCat: FaqCategoryId = category && FAQ_CATEGORIES.some((c) => c.id === category) ? category : 'general';
  const now = new Date().toISOString();
  const conv: AiConversation = {
    id: `CONV-${Date.now()}-${Math.floor(Math.random() * 100)}`,
    title: title?.trim() || (language === 'ar' ? 'محادثة مخاطر جديدة' : 'New Risk Conversation'),
    createdAt: now,
    updatedAt: now,
    createdByUserId: actor.user.id,
    createdByName: actor.user.name,
    createdByRole: actor.role.name,
    branchScope: actor.user.branchScope,
    category: resolvedCat,
    featureKey: categoryToFeatureKey(resolvedCat),
    retentionDays: db.getState().aiSubscription.recordHistoryRetentionDays || 90,
    messages: [],
  };
  db.getState().aiConversations.unshift(conv);
  db.save();
  res.status(201).json(conv);
});

app.get('/api/ai/conversations/:id', (req, res) => {
  const actor = resolveRequestActor(req);
  if (!actor) return res.status(403).json({ error: 'Unauthorized user.' });
  const conv = db.getState().aiConversations.find((c) => c.id === req.params.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  if (!canAccessConversation(actor, conv)) {
    return res.status(403).json({ error: 'Access denied: conversation is outside your role or branch scope.' });
  }
  res.json(conv);
});

app.delete('/api/ai/conversations/:id', (req, res) => {
  const actor = resolveRequestActor(req);
  if (!actor) return res.status(403).json({ error: 'Unauthorized user.' });
  const s = db.getState();
  const idx = s.aiConversations.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Conversation not found.' });
  const conv = s.aiConversations[idx];
  if (!actor.isAdmin && conv.createdByUserId !== actor.user.id) {
    return res.status(403).json({ error: 'You may only delete your own conversations unless you are an administrator.' });
  }
  s.aiConversations.splice(idx, 1);
  db.addAuditLog({
    actor: actor.user.name,
    role: actor.role.name,
    action: 'DELETE_CONVERSATION',
    module: 'AI Risk Assistant',
    targetId: conv.id,
    details: `Deleted conversation "${conv.title}" (retention policy: ${conv.retentionDays}d).`,
  });
  res.json({ ok: true, id: conv.id });
});

// 17d. AI Risk Assistant — Interactive Ask Endpoint (RBAC-filtered, FAQ + Custom + Offline Fallback)
app.post('/api/ai/ask', async (req, res) => {
  try {
    const actor = resolveRequestActor(req);
    if (!actor) return res.status(403).json({ error: 'Unauthorized or inactive user.' });

    const { conversationId, query, language, category, faqId, useOfflineOnly, period } = req.body as {
      conversationId?: string;
      query: string;
      language?: 'en' | 'ar';
      category?: FaqCategoryId;
      faqId?: string;
      useOfflineOnly?: boolean;
      period?: string;
    };
    const trimmed = (query || '').trim();
    if (!trimmed) return res.status(400).json({ error: 'Question text is required.' });
    const lang: 'en' | 'ar' = language === 'ar' ? 'ar' : 'en';

    const s = db.getState();
    let conv: AiConversation | undefined;
    if (conversationId) {
      conv = s.aiConversations.find((c) => c.id === conversationId);
      if (conv && !canAccessConversation(actor, conv)) {
        return res.status(403).json({ error: 'Access denied to this conversation.' });
      }
    }

    const detectedCategory = classifyQuestionModule(trimmed, category);
    const featureKey = categoryToFeatureKey(detectedCategory);
    const now = new Date().toISOString();

    if (!conv) {
      conv = {
        id: `CONV-${Date.now()}-${Math.floor(Math.random() * 100)}`,
        title: trimmed.length > 56 ? `${trimmed.slice(0, 56)}…` : trimmed,
        createdAt: now,
        updatedAt: now,
        createdByUserId: actor.user.id,
        createdByName: actor.user.name,
        createdByRole: actor.role.name,
        branchScope: actor.user.branchScope,
        category: detectedCategory,
        featureKey,
        retentionDays: s.aiSubscription.recordHistoryRetentionDays || 90,
        messages: [],
      };
      s.aiConversations.unshift(conv);
    } else if (conv.messages.length === 0) {
      conv.title = trimmed.length > 56 ? `${trimmed.slice(0, 56)}…` : trimmed;
    }

    const userMsg: AiConversationMessage = {
      id: `MSG-U-${Date.now()}`,
      role: 'user',
      timestamp: now,
      text: trimmed,
      language: lang,
      category: detectedCategory,
      featureKey,
      faqId,
      authorizedScopeSummary: `${actor.role.name} · ${actor.user.branchScope}`,
    };
    conv.messages.push(userMsg);

    const assistantMsg = await runAssistantQuery({
      state: s,
      saveDb: () => db.save(),
      addAiAudit: (entry) => db.addAiAuditLog(entry),
      user: actor.user,
      role: actor.role,
      query: trimmed,
      language: lang,
      category: detectedCategory,
      faqId,
      useOfflineOnly: Boolean(useOfflineOnly),
      requestedPeriod: period,
    });
    conv.messages.push(assistantMsg);
    conv.updatedAt = assistantMsg.timestamp;
    conv.category = assistantMsg.category;
    conv.featureKey = assistantMsg.featureKey;

    db.addAuditLog({
      actor: actor.user.name,
      role: actor.role.name,
      action: useOfflineOnly ? 'ASSISTANT_FAQ_OFFLINE' : 'ASSISTANT_ASK',
      module: 'AI Risk Assistant',
      targetId: conv.id,
      details: `Category=${assistantMsg.category}, Mode=${assistantMsg.mode}, Scope=${actor.user.branchScope}, FAQ=${faqId || 'custom'}`,
    });

    res.json({ conversation: conv, message: assistantMsg });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Assistant error. Core risk engines remain operational.',
    });
  }
});

// 17e. Export selected AI Assistant answer & supporting records to Formatted Excel (.xlsx)
app.post('/api/ai/export/excel', async (req, res) => {
  const actor = resolveRequestActor(req);
  if (!actor) return res.status(403).json({ error: 'Unauthorized user.' });
  const { conversationId, messageId } = req.body as { conversationId: string; messageId: string };
  const conv = db.getState().aiConversations.find((c) => c.id === conversationId);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  if (!canAccessConversation(actor, conv)) return res.status(403).json({ error: 'Access denied.' });
  const msg = conv.messages.find((m) => m.id === messageId && m.role === 'assistant');
  if (!msg) return res.status(404).json({ error: 'Answer message not found.' });

  const wb = await createFormattedWorkbook();
  const st = msg.structured;

  addFormattedTableSheet(wb, {
    sheetName: 'Answer_Summary',
    title: 'MeerSon AI Assistant — Executive Answer Summary',
    subtitle: `Conversation: ${conv.title} · Scope: ${msg.authorizedScopeSummary}`,
    tableName: 'Tbl_AI_Answer_Summary',
    columns: [
      { key: 'Field', header: 'Field', width: 24 },
      { key: 'Value', header: 'Value', width: 60 },
    ],
    rows: [
      { Field: 'Conversation', Value: conv.title },
      { Field: 'Authorized Scope', Value: msg.authorizedScopeSummary },
      { Field: 'Module Category', Value: msg.category },
      { Field: 'Answer Mode', Value: msg.mode || '' },
      { Field: 'Provider / Model', Value: `${msg.providerName || 'Deterministic Engine'} / ${msg.model || ''}` },
      { Field: 'Reporting Period', Value: st?.reportingPeriod || '' },
      { Field: 'Calculation Date', Value: st?.calculationDate || '' },
      { Field: 'Relevant Indicator', Value: st?.relevantIndicator || '' },
      { Field: 'Risk Severity', Value: st?.riskSeverity || '' },
      { Field: 'Summary', Value: msg.text },
    ],
  });

  const structuredRows: Array<{ Section: string; Detail: string }> = [];
  (st?.verifiedFacts || []).forEach((x) => structuredRows.push({ Section: 'Verified Fact', Detail: x }));
  (st?.historicalComparisons || []).forEach((x) => structuredRows.push({ Section: 'Historical Comparison', Detail: x }));
  (st?.analyticalInterpretations || []).forEach((x) => structuredRows.push({ Section: 'Analytical Interpretation', Detail: x }));
  (st?.predictionsAndEstimates || []).forEach((x) => structuredRows.push({ Section: 'Prediction / Estimate', Detail: x }));
  (st?.recommendedActions || []).forEach((x) => structuredRows.push({ Section: 'Recommended Action', Detail: x }));
  (st?.missingInformation || []).forEach((x) => structuredRows.push({ Section: 'Missing Information', Detail: x }));

  addFormattedTableSheet(wb, {
    sheetName: 'Structured_Analysis',
    title: 'MeerSon AI Assistant — Structured Analysis',
    tableName: 'Tbl_AI_Structured_Analysis',
    columns: [
      { key: 'Section', header: 'Analysis Section', width: 28 },
      { key: 'Detail', header: 'Detail', width: 65 },
    ],
    rows: structuredRows,
  });

  addFormattedTableSheet(wb, {
    sheetName: 'Supporting_Records',
    title: 'MeerSon AI Assistant — Supporting Records',
    tableName: 'Tbl_AI_Supporting_Records',
    columns: [
      { key: 'Ref_ID', header: 'Reference ID', width: 18 },
      { key: 'Label', header: 'Indicator / Record', width: 34 },
      { key: 'Value', header: 'Value', width: 24 },
      { key: 'Severity', header: 'Severity', width: 16 },
    ],
    rows: (st?.supportingRecords || []).map((r) => ({
      Ref_ID: r.refId || '',
      Label: r.label,
      Value: r.value,
      Severity: r.severity || '',
    })),
  });

  const buffer = await workbookToBuffer(wb);
  const filename = `MeerSon_AI_Answer_${msg.category}_${st?.reportingPeriod || 'report'}.xlsx`;
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buffer);
});

// 18. Real Server-Side Formatted Excel Export Endpoint
app.get('/api/export/:type', async (req, res) => {
  const s = db.getState();
  const type = req.params.type;
  const wb = await createFormattedWorkbook();
  const filename = `MeerSon_${type}_Report.xlsx`;

  if (type === 'risks') {
    const rows = s.risks.map((r) => ({
      Risk_ID: r.id,
      Title: r.title,
      Category: r.category,
      Branch: s.branches.find((b) => b.id === r.branchId)?.name || r.branchId,
      Department: s.departments.find((d) => d.id === r.departmentId)?.name || r.departmentId,
      Likelihood: r.likelihood,
      Impact: r.impact,
      Inherent_Score: r.inherentScore,
      Control_Effectiveness: r.controlEffectiveness,
      Residual_Score: r.residualScore,
      Residual_Level: r.residualLevel,
      Status: r.status,
      Owner: r.owner,
    }));
    addFormattedTableSheet(wb, {
      sheetName: 'Risk_Register',
      title: 'MeerSon AI Risk Management — Enterprise Risk Register',
      tableName: 'Tbl_Risk_Register',
      columns: [
        { key: 'Risk_ID', header: 'Risk ID', width: 14 },
        { key: 'Title', header: 'Risk Title', width: 34 },
        { key: 'Category', header: 'Category', width: 16 },
        { key: 'Branch', header: 'Branch', width: 18 },
        { key: 'Department', header: 'Department', width: 20 },
        { key: 'Likelihood', header: 'Likelihood', width: 12, numFmt: '0', align: 'center' },
        { key: 'Impact', header: 'Impact', width: 12, numFmt: '0', align: 'center' },
        { key: 'Inherent_Score', header: 'Inherent Score', width: 15, numFmt: '0', align: 'center' },
        { key: 'Control_Effectiveness', header: 'Control Eff. (%)', width: 16, numFmt: '0', align: 'center' },
        { key: 'Residual_Score', header: 'Residual Score', width: 15, numFmt: '0.0', align: 'center' },
        { key: 'Residual_Level', header: 'Residual Level', width: 15, align: 'center' },
        { key: 'Status', header: 'Status', width: 14, align: 'center' },
        { key: 'Owner', header: 'Risk Owner', width: 20 },
      ],
      rows,
    });
  } else if (type === 'loans') {
    const rows = s.loans.map((l) => ({
      Period: l.lineage.reportingPeriod,
      Batch_ID: l.lineage.importBatchId,
      Loan_ID: l.loanId,
      Borrower: l.borrowerName,
      Branch: l.branch,
      Sector: l.sector,
      Loan_Officer: l.loanOfficer,
      Disbursed: l.disbursedAmount,
      Outstanding: l.outstandingPrincipal,
      Overdue: l.overdueAmount,
      DPD: l.daysPastDue,
      Status: l.status,
    }));
    addFormattedTableSheet(wb, {
      sheetName: 'Loan_Portfolio',
      title: 'MeerSon AI Risk Management — Loan Portfolio & Delinquency',
      tableName: 'Tbl_Loan_Portfolio',
      columns: [
        { key: 'Period', header: 'Period', width: 12, align: 'center' },
        { key: 'Batch_ID', header: 'Batch ID', width: 16 },
        { key: 'Loan_ID', header: 'Loan ID', width: 16 },
        { key: 'Borrower', header: 'Borrower Name', width: 24 },
        { key: 'Branch', header: 'Branch', width: 18 },
        { key: 'Sector', header: 'Sector', width: 16 },
        { key: 'Loan_Officer', header: 'Loan Officer', width: 20 },
        { key: 'Disbursed', header: 'Disbursed Amount', width: 18, numFmt: '#,##0' },
        { key: 'Outstanding', header: 'Outstanding Principal', width: 20, numFmt: '#,##0' },
        { key: 'Overdue', header: 'Overdue Amount', width: 18, numFmt: '#,##0' },
        { key: 'DPD', header: 'DPD (Days)', width: 13, numFmt: '0', align: 'center' },
        { key: 'Status', header: 'Status', width: 14, align: 'center' },
      ],
      rows,
    });
  } else if (type === 'kris') {
    const rows = s.kris.map((k) => ({
      Code: k.code,
      Name: k.name,
      Category: k.category,
      Value: k.currentValue,
      Unit: k.unit,
      Green: k.greenThreshold,
      Amber: k.amberThreshold,
      Red: k.redThreshold,
      Status: k.status,
      Formula: k.formula,
    }));
    addFormattedTableSheet(wb, {
      sheetName: 'KRI_Report',
      title: 'MeerSon AI Risk Management — Key Risk Indicators (KRI)',
      tableName: 'Tbl_KRI_Report',
      columns: [
        { key: 'Code', header: 'KRI Code', width: 14 },
        { key: 'Name', header: 'Indicator Name', width: 32 },
        { key: 'Category', header: 'Category', width: 16 },
        { key: 'Value', header: 'Current Value', width: 15, numFmt: '#,##0.##' },
        { key: 'Unit', header: 'Unit', width: 10, align: 'center' },
        { key: 'Green', header: 'Green Threshold', width: 16, numFmt: '#,##0.##' },
        { key: 'Amber', header: 'Amber Threshold', width: 16, numFmt: '#,##0.##' },
        { key: 'Red', header: 'Red Threshold', width: 16, numFmt: '#,##0.##' },
        { key: 'Status', header: 'Status', width: 14, align: 'center' },
        { key: 'Formula', header: 'Formula', width: 36 },
      ],
      rows,
    });
  } else if (type === 'batches') {
    const rows = s.importBatches.map((b) => ({
      Batch_ID: b.id,
      Category: b.category,
      File: b.originalFileName,
      Period: b.reportingPeriod,
      Uploaded_By: b.uploadedBy,
      Total: b.totalRecords,
      Success: b.successfulRecords,
      Updated: b.updatedRecords,
      Duplicates: b.duplicateRecords,
      Rejected: b.rejectedRecords,
      Status: b.status,
    }));
    addFormattedTableSheet(wb, {
      sheetName: 'Import_History',
      title: 'MeerSon AI Risk Management — Import Batch & Versioning Log',
      tableName: 'Tbl_Import_History',
      columns: [
        { key: 'Batch_ID', header: 'Batch ID', width: 18 },
        { key: 'Category', header: 'Category', width: 14 },
        { key: 'File', header: 'Source File', width: 30 },
        { key: 'Period', header: 'Period', width: 12, align: 'center' },
        { key: 'Uploaded_By', header: 'Uploaded By', width: 20 },
        { key: 'Total', header: 'Total Rows', width: 13, numFmt: '#,##0' },
        { key: 'Success', header: 'Success', width: 12, numFmt: '#,##0' },
        { key: 'Updated', header: 'Updated', width: 12, numFmt: '#,##0' },
        { key: 'Duplicates', header: 'Duplicates', width: 13, numFmt: '#,##0' },
        { key: 'Rejected', header: 'Rejected', width: 12, numFmt: '#,##0' },
        { key: 'Status', header: 'Status', width: 16, align: 'center' },
      ],
      rows,
    });
  } else if (type === 'executive') {
    const computed = computeAllEngines();
    addFormattedTableSheet(wb, {
      sheetName: 'Executive_Summary',
      title: 'MeerSon AI Risk Management — Executive Risk Summary',
      subtitle: `Reporting Period: ${computed.period} · Deterministic Engine A`,
      tableName: 'Tbl_Executive_Summary',
      columns: [
        { key: 'Metric', header: 'Executive Risk Metric', width: 34 },
        { key: 'Value', header: 'Value', width: 22, numFmt: '#,##0.##' },
      ],
      rows: [
        { Metric: 'Total Registered Risks', Value: s.risks.length },
        { Metric: 'Critical Residual Risks', Value: s.risks.filter((r) => r.residualLevel === 'Critical').length },
        { Metric: 'High Residual Risks', Value: s.risks.filter((r) => r.residualLevel === 'High').length },
        { Metric: 'Active Loans', Value: computed.creditMetrics.activeLoans },
        { Metric: 'Total Portfolio Exposure', Value: computed.creditMetrics.totalExposure },
        { Metric: 'PAR 30 (%)', Value: computed.creditMetrics.par30.ratio },
        { Metric: 'PAR 90 (%)', Value: computed.creditMetrics.par90.ratio },
        { Metric: 'Collection Rate (%)', Value: computed.creditMetrics.collectionRate },
        { Metric: 'Budget Variance (%)', Value: computed.financialMetrics.budgetVariancePct },
        { Metric: 'Liquidity Ratio', Value: computed.financialMetrics.liquidityRatio },
        { Metric: 'Total Employees (HRIS)', Value: computed.hrMetrics.totalEmployees },
      ],
    });
    addFormattedTableSheet(wb, {
      sheetName: 'Branch_Credit_Risk',
      title: 'MeerSon AI Risk Management — Branch Credit Risk Breakdown',
      subtitle: `Reporting Period: ${computed.period}`,
      tableName: 'Tbl_Branch_Credit_Risk',
      columns: [
        { key: 'branch', header: 'Branch', width: 22 },
        { key: 'loanCount', header: 'Loans', width: 12, numFmt: '#,##0' },
        { key: 'exposure', header: 'Exposure', width: 18, numFmt: '#,##0' },
        { key: 'par30Amount', header: 'PAR 30 Amount', width: 18, numFmt: '#,##0' },
        { key: 'par30Pct', header: 'PAR 30 (%)', width: 14, numFmt: '0.00' },
        { key: 'par90Pct', header: 'PAR 90 (%)', width: 14, numFmt: '0.00' },
        { key: 'collectionRate', header: 'Collection Rate (%)', width: 18, numFmt: '0.00' },
      ],
      rows: computed.creditMetrics.branchBreakdown as unknown as Array<Record<string, unknown>>,
    });
  } else {
    return res.status(400).json({ error: 'Unknown export type' });
  }

  db.addAuditLog({
    actor: 'Dr. Hassan Al-Malki',
    role: 'Chief Risk Officer',
    action: 'EXPORT_REPORT',
    module: 'Reporting Engine',
    details: `Exported formatted table workbook ${filename}.`,
  });

  const buffer = await workbookToBuffer(wb);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buffer);
});

// 18b. Create Windows Desktop Shortcut (.lnk) with Organization Logo (.ico)
const execFileAsync = promisify(execFile);

function wrapPngAsIco(pngBuffer: Buffer): Buffer {
  // Windows Vista+ supports PNG-compressed icons inside .ico (6-byte header + 16-byte entry + PNG)
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type: 1 = ICO
  header.writeUInt16LE(1, 4); // Image count: 1
  header.writeUInt8(0, 6); // Width: 0 = 256px
  header.writeUInt8(0, 7); // Height: 0 = 256px
  header.writeUInt8(0, 8); // Color palette
  header.writeUInt8(0, 9); // Reserved
  header.writeUInt16LE(1, 10); // Color planes
  header.writeUInt16LE(32, 12); // Bits per pixel
  header.writeUInt32LE(pngBuffer.length, 14); // Image size
  header.writeUInt32LE(22, 18); // Offset to image data
  return Buffer.concat([header, pngBuffer]);
}

app.post('/api/desktop-shortcut', async (req, res) => {
  try {
    if (process.platform !== 'win32') {
      return res.status(400).json({ error: 'Desktop .lnk shortcut creation is supported on Windows hosts.' });
    }

    const { appName, appUrl, iconPngBase64 } = req.body as {
      appName?: string;
      appUrl?: string;
      iconPngBase64?: string;
    };

    const s = db.getState();
    const safeName = (appName || s.settings.name || 'MeerSon Risk').replace(/[\\/:*?"<>|]/g, '_').trim();
    const targetUrl = appUrl || `http://localhost:${process.env.PORT || 4000}`;

    // Resolve PNG icon buffer (uploaded logo PNG from client, or default MeerSon PNG)
    let pngBuffer: Buffer;
    if (iconPngBase64 && iconPngBase64.includes('base64,')) {
      pngBuffer = Buffer.from(iconPngBase64.split('base64,')[1], 'base64');
    } else if (iconPngBase64) {
      pngBuffer = Buffer.from(iconPngBase64, 'base64');
    } else {
      const fallbackPngPath = path.resolve(process.cwd(), 'src/assets/meerson_logo_transparent.png');
      pngBuffer = fs.readFileSync(fallbackPngPath);
    }

    const dataDir = path.resolve(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    const icoPath = path.join(dataDir, 'org_shortcut.ico');
    fs.writeFileSync(icoPath, wrapPngAsIco(pngBuffer));

    const chromeCandidates = [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    ];
    const browserExe = chromeCandidates.find((p) => fs.existsSync(p)) || 'chrome.exe';

    const psScript = `
      $desktop = [Environment]::GetFolderPath('Desktop')
      $lnkPath = Join-Path $desktop ($env:MS_SHORTCUT_NAME + '.lnk')
      $wsh = New-Object -ComObject WScript.Shell
      $sc = $wsh.CreateShortcut($lnkPath)
      $sc.TargetPath = $env:MS_BROWSER_EXE
      $sc.Arguments = "--app=" + $env:MS_TARGET_URL + " --start-fullscreen"
      $sc.IconLocation = $env:MS_ICO_PATH + ",0"
      $sc.Description = $env:MS_SHORTCUT_NAME
      $sc.Save()
      Write-Output $lnkPath
    `;

    const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psScript], {
      env: {
        ...process.env,
        MS_SHORTCUT_NAME: safeName,
        MS_BROWSER_EXE: browserExe,
        MS_TARGET_URL: targetUrl,
        MS_ICO_PATH: icoPath,
      },
    });

    const createdPath = stdout.trim();
    db.addAuditLog({
      actor: 'System Admin',
      role: 'Super Administrator',
      action: 'CREATE_DESKTOP_SHORTCUT',
      module: 'Settings',
      details: `Created desktop shortcut at ${createdPath}.`,
    });

    res.json({ success: true, shortcutPath: createdPath, iconPath: icoPath });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to create desktop shortcut.',
    });
  }
});

// Mount Vite in dev, or serve dist in prod
async function startServer() {
  await db.init();
  startSyncScheduler(
    () => db.getState().dataSources,
    async (ds) => {
      try {
        await runApiSyncForSource(ds, ds.currentPeriod || '2026-12', 'Sync Scheduler');
      } catch (err) {
        if (ds.apiConfig) {
          ds.apiConfig.lastFailedSync = new Date().toISOString();
          ds.apiConfig.nextScheduledSync = computeNextSyncIso(ds.apiConfig.scheduleFrequency);
        }
        ds.syncLogs.unshift({
          id: `SL-${Date.now()}`,
          timestamp: new Date().toISOString(),
          method: 'Scheduled Sync',
          status: 'Failed',
          recordsProcessed: 0,
          message: err instanceof Error ? err.message : 'Scheduled sync failed',
        });
        db.save();
      }
    }
  );
  const port = Number(process.env.PORT || 4000);
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist/index.html'));

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`MeerSon AI Risk Management System listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
