// Independent Server-Side Persistent Database Store for MeerSon AI Risk Management System
// Strictly isolated from MeerSon HRIS and MeerSon Accounting databases.
// All external data arrives via Import Batches or future API adapters with full lineage metadata.

import fs from 'fs';
import path from 'path';
import type {
  AccountingRecord,
  ActionPlanItem,
  AiAnalysisRecord,
  AiAuditLogEntry,
  AiConversation,
  AiMonthlyUsageSnapshot,
  AiProviderConfig,
  AiSubscriptionSettings,
  AiUsageCounters,
  AppUser,
  FaqItem,
  AuditFindingItem,
  AuditLogEntry,
  Branch,
  ComplianceItem,
  ContinuityPlanItem,
  DataSourceConfig,
  Department,
  EmployeeRecord,
  ImportBatch,
  ImportTemplate,
  IncidentItem,
  InternalControlItem,
  KriDefinition,
  LoanRecord,
  NotificationItem,
  OrganizationSettings,
  RiskItem,
  UserRoleDef,
} from '../src/types.ts';
import { calculateCreditMetrics, calculateFinancialMetrics, calculateHrMetrics, calculateRiskScores, evaluateKriStatus } from './riskEngine.ts';
import { createDefaultFaqItems } from './assistantEngine.ts';
import { initMysqlDatabase, scheduleMysqlSync } from './mysqlStore.ts';

export interface DatabaseState {
  settings: OrganizationSettings;
  branches: Branch[];
  departments: Department[];
  roles: UserRoleDef[];
  users: AppUser[];
  risks: RiskItem[];
  incidents: IncidentItem[];
  kris: KriDefinition[];
  actions: ActionPlanItem[];
  controls: InternalControlItem[];
  compliance: ComplianceItem[];
  auditFindings: AuditFindingItem[];
  continuityPlans: ContinuityPlanItem[];
  dataSources: DataSourceConfig[];
  importTemplates: ImportTemplate[];
  importBatches: ImportBatch[];
  employees: EmployeeRecord[];
  accounting: AccountingRecord[];
  loans: LoanRecord[];
  aiHistory: AiAnalysisRecord[];
  faqItems: FaqItem[];
  aiConversations: AiConversation[];
  aiSubscription: AiSubscriptionSettings;
  aiProviders: AiProviderConfig[];
  aiUsage: AiUsageCounters;
  aiUsageHistory: AiMonthlyUsageSnapshot[];
  aiAuditLogs: AiAuditLogEntry[];
  auditLogs: AuditLogEntry[];
  notifications: NotificationItem[];
}

export function createDefaultAiState(): {
  aiSubscription: AiSubscriptionSettings;
  aiProviders: AiProviderConfig[];
  aiUsage: AiUsageCounters;
  aiUsageHistory: AiMonthlyUsageSnapshot[];
  aiAuditLogs: AiAuditLogEntry[];
} {
  const nowPeriod = new Date().toISOString().slice(0, 7);
  const nowDay = new Date().toISOString().slice(0, 10);

  const aiProviders: AiProviderConfig[] = [
    {
      id: 'prov-gemini',
      kind: 'gemini',
      name: 'Google Gemini API',
      isCloud: true,
      enabled: true,
      baseUrl: 'https://generativelanguage.googleapis.com',
      model: 'gemini-helium',
      availableModels: ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-neon'],
      organizationId: '',
      timeoutMs: 25000,
      maxTokens: 2048,
      envKeyName: 'GEMINI_API_KEY',
      credentialConfigured: false,
      credentialStatusLabel: 'Awaiting Server Env',
      inputCostPer1kUsd: 0.0005,
      outputCostPer1kUsd: 0.0015,
      status: 'Ready',
      lastCheckedAt: null,
      lastSuccessfulConnectionAt: null,
      lastError: null,
    },
    {
      id: 'prov-openai',
      kind: 'openai',
      name: 'OpenAI API',
      isCloud: true,
      enabled: true,
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      availableModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
      organizationId: '',
      timeoutMs: 25000,
      maxTokens: 2048,
      envKeyName: 'OPENAI_API_KEY',
      credentialConfigured: false,
      credentialStatusLabel: 'Awaiting Server Env',
      inputCostPer1kUsd: 0.00015,
      outputCostPer1kUsd: 0.0006,
      status: 'Not Configured',
      lastCheckedAt: null,
      lastSuccessfulConnectionAt: null,
      lastError: null,
    },
    {
      id: 'prov-anthropic',
      kind: 'anthropic',
      name: 'Anthropic Claude API',
      isCloud: true,
      enabled: false,
      baseUrl: 'https://api.anthropic.com/v1',
      model: 'claude-3-5-sonnet-latest',
      availableModels: ['claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest'],
      organizationId: '',
      timeoutMs: 25000,
      maxTokens: 2048,
      envKeyName: 'ANTHROPIC_API_KEY',
      credentialConfigured: false,
      credentialStatusLabel: 'Awaiting Server Env',
      inputCostPer1kUsd: 0.003,
      outputCostPer1kUsd: 0.015,
      status: 'Disabled',
      lastCheckedAt: null,
      lastSuccessfulConnectionAt: null,
      lastError: null,
    },
    {
      id: 'prov-custom',
      kind: 'custom',
      name: 'Compatible REST AI Provider',
      isCloud: true,
      enabled: false,
      baseUrl: 'https://api.compatible-ai.example/v1',
      model: 'default-model',
      availableModels: ['default-model'],
      organizationId: '',
      timeoutMs: 25000,
      maxTokens: 2048,
      envKeyName: 'CUSTOM_AI_API_KEY',
      credentialConfigured: false,
      credentialStatusLabel: 'Awaiting Server Env',
      inputCostPer1kUsd: 0.001,
      outputCostPer1kUsd: 0.002,
      status: 'Disabled',
      lastCheckedAt: null,
      lastSuccessfulConnectionAt: null,
      lastError: null,
    },
    {
      id: 'prov-local',
      kind: 'local',
      name: 'Local AI Server (Ollama / Compatible)',
      isCloud: false,
      enabled: true,
      baseUrl: 'http://localhost:11434',
      model: 'llama3.1',
      availableModels: ['llama3.1', 'qwen2.5:14b', 'mistral'],
      organizationId: 'on-premise',
      timeoutMs: 30000,
      maxTokens: 2048,
      envKeyName: 'LOCAL_AI_NONE',
      credentialConfigured: true,
      credentialStatusLabel: 'Local Endpoint Configured (No Key Required)',
      inputCostPer1kUsd: 0,
      outputCostPer1kUsd: 0,
      status: 'Ready',
      lastCheckedAt: null,
      lastSuccessfulConnectionAt: null,
      lastError: null,
    },
  ];

  const aiSubscription: AiSubscriptionSettings = {
    aiEnabled: true,
    operatingMode: 'cloud',
    primaryProviderId: 'prov-gemini',
    secondaryProviderId: 'prov-openai',
    automaticFallbackEnabled: false,
    automaticRequestsEnabled: false,
    allowExternalTransmission: true,
    maskSensitiveFields: true,
    excludePersonalData: true,
    recordHistoryRetentionDays: 90,
    maxMonthlyBudgetUsd: 50,
    maxDailyRequests: 50,
    maxMonthlyRequests: 500,
    maxTokensPerRequest: 2048,
    warningThresholdsPct: [70, 85, 100],
    autoSuspendOnBudget: true,
    featureToggles: [
      { key: 'credit_risk', module: 'Credit Risk', moduleAr: 'مخاطر الائتمان', featureName: 'AI Credit Risk Analysis', featureNameAr: 'تحليل مخاطر الائتمان بالذكاء الاصطناعي', enabled: true, allowExternalCloud: true },
      { key: 'operational_risk', module: 'Operational Risk', moduleAr: 'المخاطر التشغيلية', featureName: 'AI Operational Risk Analysis', featureNameAr: 'تحليل المخاطر التشغيلية', enabled: true, allowExternalCloud: true },
      { key: 'financial_risk', module: 'Financial Risk', moduleAr: 'المخاطر المالية', featureName: 'AI Financial Analysis', featureNameAr: 'التحليل المالي بالذكاء الاصطناعي', enabled: true, allowExternalCloud: true },
      { key: 'compliance', module: 'Compliance', moduleAr: 'الالتزام والرقابة', featureName: 'AI Compliance Assistant', featureNameAr: 'مساعد الالتزام التنظيمي', enabled: true, allowExternalCloud: true },
      { key: 'hr_risk', module: 'HR Risk', moduleAr: 'مخاطر الموارد البشرية', featureName: 'AI HR Risk Analysis', featureNameAr: 'تحليل مخاطر الموارد البشرية', enabled: false, allowExternalCloud: false },
      { key: 'it_risk', module: 'IT Risk', moduleAr: 'مخاطر تقنية المعلومات', featureName: 'AI IT Risk Analysis', featureNameAr: 'تحليل مخاطر تقنية المعلومات', enabled: true, allowExternalCloud: true },
      { key: 'risk_register', module: 'Risk Register', moduleAr: 'سجل المخاطر', featureName: 'AI Risk Assessment Suggestions', featureNameAr: 'مقترحات تقييم المخاطر', enabled: true, allowExternalCloud: true },
      { key: 'risk_dashboard', module: 'Risk Dashboard', moduleAr: 'لوحة المخاطر', featureName: 'AI Insights', featureNameAr: 'رؤى الذكاء الاصطناعي', enabled: true, allowExternalCloud: true },
      { key: 'reporting', module: 'Reporting', moduleAr: 'التقارير', featureName: 'AI Report Interpretation', featureNameAr: 'تفسير التقارير التنفيذية', enabled: true, allowExternalCloud: true },
      { key: 'executive_dashboard', module: 'Executive Dashboard', moduleAr: 'لوحة الإدارة التنفيذية', featureName: 'AI Executive Summary', featureNameAr: 'الملخص التنفيذي الذكي', enabled: true, allowExternalCloud: true },
      { key: 'risk_assistant', module: 'Risk Assistant', moduleAr: 'مساعد المخاطر', featureName: 'Natural Language Questions', featureNameAr: 'الاستعلامات باللغة الطبيعية', enabled: true, allowExternalCloud: true },
    ],
  };

  const aiUsage: AiUsageCounters = {
    period: nowPeriod,
    dayKey: nowDay,
    dailyRequests: 0,
    monthlyRequests: 0,
    successfulRequests: 0,
    failedRequests: 0,
    inputTokens: 0,
    outputTokens: 0,
    estimatedCostUsd: 0,
    providerReportedUsageCount: 0,
    lastRequestAt: null,
    alertsTriggered: [],
  };

  const aiUsageHistory: AiMonthlyUsageSnapshot[] = [
    { period: '2026-10', providerId: 'prov-gemini', requests: 0, successful: 0, failed: 0, inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 },
    { period: '2026-11', providerId: 'prov-gemini', requests: 0, successful: 0, failed: 0, inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 },
    { period: nowPeriod, providerId: 'prov-gemini', requests: 0, successful: 0, failed: 0, inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 },
  ];

  const aiAuditLogs: AiAuditLogEntry[] = [
    {
      id: 'AIAUD-INIT',
      timestamp: new Date().toISOString(),
      actor: 'System',
      role: 'Platform Init',
      action: 'INITIALIZE_ADAPTERS',
      providerId: 'prov-gemini',
      model: 'gemini-helium',
      result: 'Info',
      details: 'Initialized 5 modular AI provider adapters (Gemini, OpenAI, Anthropic, Compatible REST, Local Ollama). AI remains optional.',
    },
  ];

  return { aiSubscription, aiProviders, aiUsage, aiUsageHistory, aiAuditLogs };
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'meerson_db.json');

function createSeedState(): DatabaseState {
  const settings: OrganizationSettings = {
    name: 'MeerSon Microfinance Institution',
    nameAr: 'مؤسسة ميرسون للتمويل الأصغر',
    currency: 'IQD',
    secondaryCurrency: 'USD',
    usdToIqdRate: 1310,
    country: 'Iraq',
    defaultLanguage: 'en',
    timeZone: 'Asia/Baghdad',
    dateFormat: 'YYYY-MM-DD',
    aiEnabled: true,
    aiModel: 'gemini-helium',
    aiDataPrivacyMode: 'aggregated_only',
    parMethodology: 'outstanding_principal',
    parThresholds: {
      par1Max: 8,
      par7Max: 6,
      par30Max: 4,
      par60Max: 2.5,
      par90Max: 1.5,
    },
    concentrationLimits: {
      maxBranchSharePct: 40,
      maxSectorSharePct: 35,
      maxSingleBorrowerPct: 5,
    },
    riskMatrixThresholds: {
      lowMax: 4,
      moderateMax: 9,
      highMax: 16,
    },
    controlEffectivenessWeights: {
      effective: 0.5,
      partiallyEffective: 0.25,
      ineffective: 0,
    },
    likelihoodLabels: ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost Certain'],
    impactLabels: ['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'],
  };

  const branches: Branch[] = [
    { id: 'BR-HO', code: 'HO', name: 'Head Office', nameAr: 'المقر الرئيسي', region: 'Central', manager: 'Khalid Al-Saud', isHeadOffice: true, active: true },
    { id: 'BR-RYD', code: 'RYD', name: 'Riyadh Central', nameAr: 'الرياض المركزي', region: 'Central', manager: 'Tariq Al-Mansoor', isHeadOffice: false, active: true },
    { id: 'BR-JED', code: 'JED', name: 'Jeddah North', nameAr: 'شمال جدة', region: 'Western', manager: 'Omar Farooq', isHeadOffice: false, active: true },
    { id: 'BR-DMM', code: 'DMM', name: 'Dammam East', nameAr: 'شرق الدمام', region: 'Eastern', manager: 'Rami Al-Harbi', isHeadOffice: false, active: true },
    { id: 'BR-ABH', code: 'ABH', name: 'Abha South', nameAr: 'جنوب أبها', region: 'Southern', manager: 'Mona Al-Qahtani', isHeadOffice: false, active: true },
  ];

  const departments: Department[] = [
    { id: 'DEP-CR', code: 'CR', name: 'Credit Operations', nameAr: 'عمليات الائتمان', head: 'Amira Al-Rashid' },
    { id: 'DEP-OP', code: 'OP', name: 'Branch Operations', nameAr: 'عمليات الفروع', head: 'Salim Al-Badr' },
    { id: 'DEP-FIN', code: 'FIN', name: 'Finance & Accounting', nameAr: 'المالية والمحاسبة', head: 'Noura Al-Fahad' },
    { id: 'DEP-HR', code: 'HR', name: 'Human Resources', nameAr: 'الموارد البشرية', head: 'Reem Al-Ghamdi' },
    { id: 'DEP-CMP', code: 'CMP', name: 'Compliance & Risk', nameAr: 'الالتزام والمخاطر', head: 'Dr. Hassan Al-Malki' },
    { id: 'DEP-AUD', code: 'AUD', name: 'Internal Audit', nameAr: 'التدقيق الداخلي', head: 'Karim Saleh' },
  ];

  const roles: UserRoleDef[] = [
    { id: 'R-SUPER', name: 'Super Administrator', nameAr: 'مدير النظام الأعلى', permissions: ['ALL'], userCount: 1 },
    { id: 'R-CRO', name: 'Chief Risk Officer', nameAr: 'رئيس إدارة المخاطر', permissions: ['VIEW_ALL', 'APPROVE_RISK', 'CONFIGURE_RISK', 'EXPORT', 'RUN_IMPORT', 'RECONCILE'], userCount: 1 },
    { id: 'R-BM', name: 'Branch Manager', nameAr: 'مدير فرع', permissions: ['VIEW_BRANCH', 'CREATE_INCIDENT', 'UPDATE_ACTION'], userCount: 4 },
    { id: 'R-AUD', name: 'Internal Auditor', nameAr: 'مدقق داخلي', permissions: ['VIEW_ALL', 'MANAGE_AUDIT', 'TEST_CONTROLS', 'EXPORT'], userCount: 2 },
    { id: 'R-CMP', name: 'Compliance Officer', nameAr: 'مسؤول الالتزام', permissions: ['VIEW_ALL', 'MANAGE_COMPLIANCE', 'EXPORT'], userCount: 1 },
    { id: 'R-RO', name: 'Read-Only User', nameAr: 'مستخدم قراءة فقط', permissions: ['VIEW_ALL'], userCount: 3 },
  ];

  const users: AppUser[] = [
    {
      id: 'U-DEV',
      username: 'superadmin',
      password: 'dev@meerson2026',
      name: 'Developer Super Admin',
      email: 'dev.superadmin@meerson.org',
      roleId: 'R-SUPER',
      roleName: 'Super Administrator',
      branchScope: 'ALL',
      active: true,
      isDeveloperSuperAdmin: true,
    },
    { id: 'U-01', username: 'hassan.malki', password: '123456', name: 'Dr. Hassan Al-Malki', email: 'hassan.malki@meerson.org', roleId: 'R-CRO', roleName: 'Chief Risk Officer', branchScope: 'ALL', active: true },
    { id: 'U-02', username: 'admin', password: 'admin123', name: 'Layla Al-Harbi', email: 'layla.harbi@meerson.org', roleId: 'R-SUPER', roleName: 'Super Administrator', branchScope: 'ALL', active: true },
    { id: 'U-03', username: 'omar.farooq', password: '123456', name: 'Omar Farooq', email: 'omar.farooq@meerson.org', roleId: 'R-BM', roleName: 'Branch Manager', branchScope: 'BR-JED', active: true },
    { id: 'U-04', username: 'karim.saleh', password: '123456', name: 'Karim Saleh', email: 'karim.saleh@meerson.org', roleId: 'R-AUD', roleName: 'Internal Auditor', branchScope: 'ALL', active: true },
  ];

  // Helper to construct risk with deterministic scores
  const makeRisk = (r: Omit<RiskItem, 'inherentScore' | 'residualScore' | 'riskLevel' | 'residualLevel' | 'appetiteStatus'>): RiskItem => {
    const scored = calculateRiskScores(r.likelihood, r.impact, r.controlEffectiveness, settings);
    return { ...r, ...scored };
  };

  const risks: RiskItem[] = [
    makeRisk({
      id: 'RSK-2026-001',
      title: 'Elevated Delinquency in Jeddah North Retail Portfolio',
      titleAr: 'ارتفاع التعثر في محفظة التجزئة بفرع شمال جدة',
      description: 'Trade and service sector micro-loans in Jeddah North have experienced rising 30+ day arrears over the past quarter.',
      category: 'Credit',
      subcategory: 'Delinquency Risk',
      branchId: 'BR-JED',
      departmentId: 'DEP-CR',
      businessProcess: 'Loan Collection & Monitoring',
      owner: 'Amira Al-Rashid',
      source: 'Portfolio Import Batch BATCH-LN-202612',
      identificationDate: '2026-10-12',
      rootCause: 'Reduced field follow-up cadence and loosening of informal income verification checks.',
      consequences: 'Higher loan loss provisions, reduced net interest margin, and regulatory capital pressure.',
      existingControls: 'Weekly arrears dashboard and automated SMS reminders at DPD 3.',
      likelihood: 5,
      impact: 4,
      controlEffectiveness: 'Partially Effective',
      treatmentStrategy: 'Reduce',
      responsibleManager: 'Omar Farooq',
      status: 'Under Treatment',
      nextReviewDate: '2027-01-15',
      linkedIncidentIds: ['INC-2026-014'],
      linkedControlIds: ['CTL-001'],
      linkedActionIds: ['ACT-001'],
      linkedKriIds: ['KRI-PAR30'],
      linkedFindingIds: ['AUD-F01'],
      history: [
        { date: '2026-10-12', actor: 'Amira Al-Rashid', note: 'Initial assessment registered', inherentScore: 16, residualScore: 12 },
        { date: '2026-12-10', actor: 'Dr. Hassan Al-Malki', note: 'Escalated likelihood after Dec portfolio import', inherentScore: 20, residualScore: 15 },
      ],
      createdBy: 'Amira Al-Rashid',
      updatedBy: 'Dr. Hassan Al-Malki',
      updatedAt: '2026-12-10',
    }),
    makeRisk({
      id: 'RSK-2026-002',
      title: 'Cash Handling Discrepancies at Branch Vaults',
      titleAr: 'فروقات النقدية في خزائن الفروع',
      description: 'Dual-custody cash count logs identified recurring end-of-day variance alerts across two regional branches.',
      category: 'Operational',
      subcategory: 'Cash Handling Risk',
      branchId: 'BR-DMM',
      departmentId: 'DEP-OP',
      businessProcess: 'Daily Cash Vault Reconciliation',
      owner: 'Salim Al-Badr',
      source: 'Incident Register',
      identificationDate: '2026-09-20',
      rootCause: 'Manual spreadsheet tally sheets and single-supervisor overrides during peak hours.',
      consequences: 'Direct operational loss and heightened internal fraud vulnerability.',
      existingControls: 'End-of-day dual signoff and monthly surprise cash counts.',
      likelihood: 4,
      impact: 4,
      controlEffectiveness: 'Ineffective',
      treatmentStrategy: 'Reduce',
      responsibleManager: 'Rami Al-Harbi',
      status: 'Open',
      nextReviewDate: '2027-01-08',
      linkedIncidentIds: ['INC-2026-011', 'INC-2026-015'],
      linkedControlIds: ['CTL-002'],
      linkedActionIds: ['ACT-002'],
      linkedKriIds: ['KRI-INC'],
      linkedFindingIds: ['AUD-F02'],
      history: [{ date: '2026-09-20', actor: 'Salim Al-Badr', note: 'Registered after vault exception', inherentScore: 16, residualScore: 16 }],
      createdBy: 'Salim Al-Badr',
      updatedBy: 'Salim Al-Badr',
      updatedAt: '2026-11-28',
    }),
    makeRisk({
      id: 'RSK-2026-003',
      title: 'Agricultural Sector Portfolio Concentration',
      titleAr: 'تركز المحفظة في القطاع الزراعي',
      description: 'High share of Dammam and Abha active principal concentrated in seasonal agricultural enterprises.',
      category: 'Credit',
      subcategory: 'Sector Concentration Risk',
      branchId: 'BR-ABH',
      departmentId: 'DEP-CR',
      businessProcess: 'Portfolio Allocation',
      owner: 'Amira Al-Rashid',
      source: 'Risk Analytics Engine',
      identificationDate: '2026-08-15',
      rootCause: 'Strong regional demand without automated sector ceiling enforcement.',
      consequences: 'Correlated repayment shocks during adverse weather or harvest delays.',
      existingControls: 'Quarterly credit committee concentration review.',
      likelihood: 3,
      impact: 5,
      controlEffectiveness: 'Partially Effective',
      treatmentStrategy: 'Reduce',
      responsibleManager: 'Mona Al-Qahtani',
      status: 'Under Treatment',
      nextReviewDate: '2027-02-01',
      linkedIncidentIds: [],
      linkedControlIds: ['CTL-003'],
      linkedActionIds: ['ACT-003'],
      linkedKriIds: ['KRI-CONC'],
      linkedFindingIds: [],
      history: [{ date: '2026-08-15', actor: 'Dr. Hassan Al-Malki', note: 'Initial baseline', inherentScore: 15, residualScore: 11 }],
      createdBy: 'Dr. Hassan Al-Malki',
      updatedBy: 'Dr. Hassan Al-Malki',
      updatedAt: '2026-12-01',
    }),
    makeRisk({
      id: 'RSK-2026-004',
      title: 'Operating Expense Budget Overrun in Branch Expansion',
      titleAr: 'تجاوز موازنة المصروفات التشغيلية للتوسع',
      description: 'Field branch operating costs exceeded planned budget due to accelerated staffing and facility leases.',
      category: 'Financial',
      subcategory: 'Budget Variance Risk',
      branchId: 'BR-RYD',
      departmentId: 'DEP-FIN',
      businessProcess: 'Budget & Variance Control',
      owner: 'Noura Al-Fahad',
      source: 'Accounting Import Batch BATCH-ACC-202612',
      identificationDate: '2026-11-05',
      rootCause: 'Unforecasted lease escalations and overtime allowances.',
      consequences: 'Erosion of operating self-sufficiency ratio.',
      existingControls: 'Monthly CFO variance sign-off.',
      likelihood: 3,
      impact: 4,
      controlEffectiveness: 'Effective',
      treatmentStrategy: 'Reduce',
      responsibleManager: 'Noura Al-Fahad',
      status: 'Open',
      nextReviewDate: '2027-01-20',
      linkedIncidentIds: [],
      linkedControlIds: ['CTL-004'],
      linkedActionIds: ['ACT-004'],
      linkedKriIds: ['KRI-BUD'],
      linkedFindingIds: [],
      history: [{ date: '2026-11-05', actor: 'Noura Al-Fahad', note: 'Flagged from Trial Balance import', inherentScore: 12, residualScore: 6 }],
      createdBy: 'Noura Al-Fahad',
      updatedBy: 'Noura Al-Fahad',
      updatedAt: '2026-12-18',
    }),
    makeRisk({
      id: 'RSK-2026-005',
      title: 'Incomplete KYC / AML Documentation Files',
      titleAr: 'نقص مستندات اعرف عميلك ومكافحة غسل الأموال',
      description: 'Sample audit identified missing beneficiary verification forms on 7% of newly disbursed micro-loans.',
      category: 'Compliance',
      subcategory: 'KYC Compliance',
      branchId: 'BR-JED',
      departmentId: 'DEP-CMP',
      businessProcess: 'Borrower Onboarding',
      owner: 'Dr. Hassan Al-Malki',
      source: 'Internal Audit Review',
      identificationDate: '2026-10-02',
      rootCause: 'Paper-based onboarding checklist not mandatory prior to disbursement.',
      consequences: 'Regulatory fines, remediation orders, and reputational damage.',
      existingControls: 'Pre-disbursement compliance sampling (15% of loans).',
      likelihood: 4,
      impact: 5,
      controlEffectiveness: 'Partially Effective',
      treatmentStrategy: 'Avoid',
      responsibleManager: 'Dr. Hassan Al-Malki',
      status: 'Under Treatment',
      nextReviewDate: '2027-01-10',
      linkedIncidentIds: [],
      linkedControlIds: ['CTL-005'],
      linkedActionIds: ['ACT-005'],
      linkedKriIds: [],
      linkedFindingIds: ['AUD-F03'],
      history: [{ date: '2026-10-02', actor: 'Karim Saleh', note: 'Raised from Q3 compliance sampling', inherentScore: 20, residualScore: 15 }],
      createdBy: 'Karim Saleh',
      updatedBy: 'Dr. Hassan Al-Malki',
      updatedAt: '2026-12-05',
    }),
    makeRisk({
      id: 'RSK-2026-006',
      title: 'Loan Officer Turnover & Key Staff Dependency',
      titleAr: 'معدل دوران مسؤولي القروض والاعتماد على الكفاءات الرئيسية',
      description: 'High workload and turnover among junior loan officers weakening borrower relationship continuity.',
      category: 'Human Resources',
      subcategory: 'Employee Turnover',
      branchId: 'BR-DMM',
      departmentId: 'DEP-HR',
      businessProcess: 'Workforce Retention',
      owner: 'Reem Al-Ghamdi',
      source: 'HRIS Import Batch BATCH-HR-202612',
      identificationDate: '2026-09-10',
      rootCause: 'Competitive poaching and lack of structured incentive caps.',
      consequences: 'Higher handover delinquency spikes and recruitment costs.',
      existingControls: 'Exit interviews and semi-annual compensation benchmarking.',
      likelihood: 3,
      impact: 3,
      controlEffectiveness: 'Partially Effective',
      treatmentStrategy: 'Reduce',
      responsibleManager: 'Reem Al-Ghamdi',
      status: 'Open',
      nextReviewDate: '2027-03-01',
      linkedIncidentIds: [],
      linkedControlIds: [],
      linkedActionIds: [],
      linkedKriIds: ['KRI-TURN'],
      linkedFindingIds: [],
      history: [{ date: '2026-09-10', actor: 'Reem Al-Ghamdi', note: 'Baseline HR risk review', inherentScore: 9, residualScore: 7 }],
      createdBy: 'Reem Al-Ghamdi',
      updatedBy: 'Reem Al-Ghamdi',
      updatedAt: '2026-12-12',
    }),
    makeRisk({
      id: 'RSK-2026-007',
      title: 'Delayed Backup Verification on Core Branch Servers',
      titleAr: 'تأخر التحقق من النسخ الاحتياطي لخوادم الفروع',
      description: 'Disaster recovery drill identified unverified backup restoration steps for offline branch databases.',
      category: 'IT',
      subcategory: 'Backup Failure',
      branchId: 'BR-HO',
      departmentId: 'DEP-OP',
      businessProcess: 'Data Backup & Recovery',
      owner: 'Layla Al-Harbi',
      source: 'DR Tabletop Exercise',
      identificationDate: '2026-10-25',
      rootCause: 'Manual monthly restore verification without automated alerting.',
      consequences: 'Extended downtime during server outage or ransomware event.',
      existingControls: 'Daily incremental snapshots stored offsite.',
      likelihood: 2,
      impact: 5,
      controlEffectiveness: 'Effective',
      treatmentStrategy: 'Reduce',
      responsibleManager: 'Layla Al-Harbi',
      status: 'Open',
      nextReviewDate: '2027-01-30',
      linkedIncidentIds: ['INC-2026-013'],
      linkedControlIds: [],
      linkedActionIds: [],
      linkedKriIds: [],
      linkedFindingIds: [],
      history: [{ date: '2026-10-25', actor: 'Layla Al-Harbi', note: 'Logged after DR check', inherentScore: 10, residualScore: 5 }],
      createdBy: 'Layla Al-Harbi',
      updatedBy: 'Layla Al-Harbi',
      updatedAt: '2026-11-18',
    }),
    makeRisk({
      id: 'RSK-2026-008',
      title: 'Network Interruption Disrupting Rural Collections',
      titleAr: 'انقطاع الشبكة وتأثيره على التحصيل الميداني',
      description: 'Intermittent telecom links at Abha South branch delaying real-time receipt posting.',
      category: 'Business Continuity',
      subcategory: 'Network Failure',
      branchId: 'BR-ABH',
      departmentId: 'DEP-OP',
      businessProcess: 'Field Collection Connectivity',
      owner: 'Mona Al-Qahtani',
      source: 'Branch Continuity Plan',
      identificationDate: '2026-07-11',
      rootCause: 'Single primary ISP without automatic LTE failover.',
      consequences: 'Delayed reconciliation and manual paper receipts.',
      existingControls: 'Backup manual receipt books with next-day batch upload.',
      likelihood: 3,
      impact: 2,
      controlEffectiveness: 'Effective',
      treatmentStrategy: 'Accept',
      responsibleManager: 'Mona Al-Qahtani',
      status: 'Accepted',
      nextReviewDate: '2027-04-01',
      linkedIncidentIds: [],
      linkedControlIds: [],
      linkedActionIds: [],
      linkedKriIds: [],
      linkedFindingIds: [],
      history: [{ date: '2026-07-11', actor: 'Mona Al-Qahtani', note: 'Accepted pending fiber rollout', inherentScore: 6, residualScore: 3 }],
      createdBy: 'Mona Al-Qahtani',
      updatedBy: 'Mona Al-Qahtani',
      updatedAt: '2026-10-01',
    }),
  ];

  const incidents: IncidentItem[] = [
    {
      id: 'INC-2026-011',
      title: 'End-of-day vault cash shortage (USD 4,200 / IQD 5,502,000)',
      description: 'Unreconciled cash discrepancy noted during Friday closing count at Dammam East.',
      category: 'Operational',
      branchId: 'BR-DMM',
      departmentId: 'DEP-OP',
      date: '2026-11-18',
      severity: 'High',
      financialImpact: 4200,
      operationalImpact: 'Delayed Saturday opening by 45 minutes',
      rootCause: 'Manual tally entry error compounded by missed supervisor dual check.',
      immediateAction: 'Vault locked and full recount ordered with Internal Audit.',
      correctiveAction: 'Mandate digital cash count log with dual PIN confirmation.',
      responsiblePerson: 'Rami Al-Harbi',
      relatedRiskId: 'RSK-2026-002',
      status: 'Corrective Action',
    },
    {
      id: 'INC-2026-013',
      title: 'Branch LAN outage lasting 3.5 hours',
      description: 'Primary switch failure prevented posting loan repayments at Riyadh Central.',
      category: 'IT',
      branchId: 'BR-RYD',
      departmentId: 'DEP-OP',
      date: '2026-11-29',
      severity: 'Moderate',
      financialImpact: 850,
      operationalImpact: 'Temporary fallback to offline receipt slips',
      rootCause: 'Aged UPS battery failed during power surge.',
      immediateAction: 'Replaced switch port and uploaded receipts next morning.',
      correctiveAction: 'Scheduled UPS battery replacement across all branches.',
      responsiblePerson: 'Layla Al-Harbi',
      relatedRiskId: 'RSK-2026-007',
      status: 'Verification',
    },
    {
      id: 'INC-2026-014',
      title: 'Unapproved loan grace period extension',
      description: 'Two delinquent accounts received verbal grace extensions without committee approval.',
      category: 'Credit',
      branchId: 'BR-JED',
      departmentId: 'DEP-CR',
      date: '2026-12-08',
      severity: 'High',
      financialImpact: 12500,
      operationalImpact: 'Distorted weekly arrears aging report',
      rootCause: 'Lack of system lock preventing off-cycle restructuring notes.',
      immediateAction: 'Reverted accounts to accurate DPD status.',
      correctiveAction: 'Enforce committee approval memo for any grace adjustment.',
      responsiblePerson: 'Omar Farooq',
      relatedRiskId: 'RSK-2026-001',
      status: 'Investigation',
    },
    {
      id: 'INC-2026-015',
      title: 'Duplicate petty cash voucher posting',
      description: 'Supervisor approved same fuel reimbursement voucher twice during peak week.',
      category: 'Operational',
      branchId: 'BR-DMM',
      departmentId: 'DEP-OP',
      date: '2026-12-14',
      severity: 'Moderate',
      financialImpact: 1150,
      operationalImpact: 'Reversal journal entry required',
      rootCause: 'Missing duplicate voucher reference check.',
      immediateAction: 'Recovered funds from employee petty float.',
      correctiveAction: 'Implement mandatory voucher serial verification.',
      responsiblePerson: 'Rami Al-Harbi',
      relatedRiskId: 'RSK-2026-002',
      status: 'Under Review',
    },
  ];

  const actions: ActionPlanItem[] = [
    {
      id: 'ACT-001',
      riskId: 'RSK-2026-001',
      description: 'Deploy intensified field recovery task force for Jeddah North 30+ DPD borrowers.',
      preventiveMeasures: 'Mandatory phone + site verification prior to disbursement.',
      correctiveMeasures: 'Bi-weekly restructuring review for viable distressed micro-businesses.',
      strategy: 'Reduce',
      branchId: 'BR-JED',
      departmentId: 'DEP-CR',
      responsibleEmployee: 'Faisal Al-Harbi',
      assignedManager: 'Omar Farooq',
      priority: 'Critical',
      startDate: '2026-11-01',
      dueDate: '2026-12-20',
      completionPct: 65,
      expectedResults: 'Reduce Jeddah North PAR 30 below 5.0% within 90 days.',
      status: 'Overdue',
    },
    {
      id: 'ACT-002',
      riskId: 'RSK-2026-002',
      description: 'Roll out standardized dual-custody digital cash count register.',
      preventiveMeasures: 'Automatic variance flag above USD 100 (IQD 131,000).',
      correctiveMeasures: 'Unannounced monthly audits by Head Office Finance.',
      strategy: 'Reduce',
      branchId: 'BR-DMM',
      departmentId: 'DEP-OP',
      responsibleEmployee: 'Rami Al-Harbi',
      assignedManager: 'Salim Al-Badr',
      priority: 'High',
      startDate: '2026-11-15',
      dueDate: '2027-01-31',
      completionPct: 40,
      expectedResults: 'Zero unverified vault variances.',
      status: 'In Progress',
    },
    {
      id: 'ACT-003',
      riskId: 'RSK-2026-003',
      description: 'Cap agricultural loan share at 35% of active portfolio and diversify into trade/services.',
      preventiveMeasures: 'Quarterly portfolio allocation ceilings per branch.',
      correctiveMeasures: 'Targeted promotion of urban micro-retail products.',
      strategy: 'Reduce',
      branchId: 'BR-ABH',
      departmentId: 'DEP-CR',
      responsibleEmployee: 'Mona Al-Qahtani',
      assignedManager: 'Amira Al-Rashid',
      priority: 'High',
      startDate: '2026-10-01',
      dueDate: '2027-03-31',
      completionPct: 50,
      expectedResults: 'Balanced sector exposure under policy limits.',
      status: 'In Progress',
    },
    {
      id: 'ACT-004',
      riskId: 'RSK-2026-004',
      description: 'Institute pre-commitment PO approval freeze on non-essential branch capex.',
      preventiveMeasures: 'Monthly rolling expense re-forecast.',
      correctiveMeasures: 'Renegotiate logistics vendor SLA.',
      strategy: 'Reduce',
      branchId: 'BR-RYD',
      departmentId: 'DEP-FIN',
      responsibleEmployee: 'Noura Al-Fahad',
      assignedManager: 'Noura Al-Fahad',
      priority: 'Medium',
      startDate: '2026-12-01',
      dueDate: '2027-01-25',
      completionPct: 75,
      expectedResults: 'Bring budget variance within ±8%.',
      status: 'In Progress',
    },
    {
      id: 'ACT-005',
      riskId: 'RSK-2026-005',
      description: 'Complete remediation of missing KYC files and make checklist mandatory before payout.',
      preventiveMeasures: 'Pre-disbursement compliance sign-off.',
      correctiveMeasures: 'Collect missing ID and beneficial ownership attestations.',
      strategy: 'Avoid',
      branchId: 'BR-JED',
      departmentId: 'DEP-CMP',
      responsibleEmployee: 'Dr. Hassan Al-Malki',
      assignedManager: 'Dr. Hassan Al-Malki',
      priority: 'Critical',
      startDate: '2026-10-15',
      dueDate: '2026-12-15',
      completionPct: 80,
      expectedResults: '100% KYC document completeness.',
      status: 'Overdue',
    },
  ];

  const controls: InternalControlItem[] = [
    {
      id: 'CTL-001',
      name: 'Pre-Disbursement Credit Scoring & Income Check',
      description: 'Mandatory standardized cashflow worksheet verification by supervisor.',
      objective: 'Prevent adverse borrower selection and over-indebtedness.',
      relatedRiskId: 'RSK-2026-001',
      type: 'Preventive',
      frequency: 'Daily',
      departmentId: 'DEP-CR',
      owner: 'Amira Al-Rashid',
      testingMethod: 'Sample inspection of 25 loan files per branch.',
      lastTestDate: '2026-11-22',
      testResult: 'Pass with Exceptions',
      effectiveness: 'Partially Effective',
      deficiencies: '4 of 25 sampled Jeddah files lacked secondary income proof.',
      remediationPlan: 'Retrain branch supervisors by Q1 2027.',
    },
    {
      id: 'CTL-002',
      name: 'Dual-Custody End-of-Day Vault Reconciliation',
      description: 'Two independent custodians verify cash drawer counts against GL.',
      objective: 'Detect and deter cash misappropriation and posting errors.',
      relatedRiskId: 'RSK-2026-002',
      type: 'Detective',
      frequency: 'Daily',
      departmentId: 'DEP-OP',
      owner: 'Salim Al-Badr',
      testingMethod: 'Observation and review of signed vault logs.',
      lastTestDate: '2026-12-03',
      testResult: 'Fail',
      effectiveness: 'Ineffective',
      deficiencies: 'Single signature used on 3 evening closings in Dammam East.',
      remediationPlan: 'Deploy mandatory digital dual sign-off.',
    },
    {
      id: 'CTL-003',
      name: 'Quarterly Concentration Limit Review',
      description: 'Credit Committee monitors branch and sector caps against policy.',
      objective: 'Maintain diversified portfolio resilience.',
      relatedRiskId: 'RSK-2026-003',
      type: 'Detective',
      frequency: 'Quarterly',
      departmentId: 'DEP-CR',
      owner: 'Dr. Hassan Al-Malki',
      testingMethod: 'Review meeting minutes and portfolio report reconciliation.',
      lastTestDate: '2026-10-15',
      testResult: 'Pass',
      effectiveness: 'Partially Effective',
      deficiencies: 'No automated block when sector nears cap.',
      remediationPlan: 'Enable automated threshold alert in analytics engine.',
    },
    {
      id: 'CTL-004',
      name: 'Monthly Budget vs. Actual CFO Sign-Off',
      description: 'Variance exceeding ±10% requires written branch explanation.',
      objective: 'Preserve institutional financial discipline.',
      relatedRiskId: 'RSK-2026-004',
      type: 'Detective',
      frequency: 'Monthly',
      departmentId: 'DEP-FIN',
      owner: 'Noura Al-Fahad',
      testingMethod: 'Trace variance memos to Trial Balance import.',
      lastTestDate: '2026-12-05',
      testResult: 'Pass',
      effectiveness: 'Effective',
      deficiencies: 'None noted.',
      remediationPlan: 'Continue monitoring.',
    },
    {
      id: 'CTL-005',
      name: 'KYC & AML Pre-Onboarding Checklist',
      description: 'Mandatory identity verification and sanctions screening.',
      objective: 'Ensure regulatory compliance on every borrower.',
      relatedRiskId: 'RSK-2026-005',
      type: 'Preventive',
      frequency: 'Daily',
      departmentId: 'DEP-CMP',
      owner: 'Dr. Hassan Al-Malki',
      testingMethod: 'Compliance sampling of disbursed accounts.',
      lastTestDate: '2026-11-30',
      testResult: 'Pass with Exceptions',
      effectiveness: 'Partially Effective',
      deficiencies: 'Missing beneficiary declaration forms in Jeddah.',
      remediationPlan: 'Remediation drive underway (ACT-005).',
    },
  ];

  const compliance: ComplianceItem[] = [
    { id: 'CMP-01', reference: 'REG-AML-04', title: 'Customer Due Diligence & KYC Retention', framework: 'AML/CFT Regulation', category: 'KYC / AML', owner: 'Dr. Hassan Al-Malki', deadline: '2027-01-15', status: 'Partially Compliant', violationsCount: 2, correctiveAction: 'ACT-005 file remediation', active: true },
    { id: 'CMP-02', reference: 'REG-MFI-12', title: 'Monthly Portfolio & PAR Regulatory Return', framework: 'Central Bank MFI Rules', category: 'Reporting', owner: 'Noura Al-Fahad', deadline: '2027-01-10', status: 'Compliant', violationsCount: 0, correctiveAction: 'N/A', active: true },
    { id: 'CMP-03', reference: 'POL-CR-08', title: 'Single Borrower Concentration Limit (<= 5%)', framework: 'Internal Lending Policy', category: 'Credit Policy', owner: 'Amira Al-Rashid', deadline: '2027-03-31', status: 'Compliant', violationsCount: 0, correctiveAction: 'Automated monitoring enabled', active: true },
    { id: 'CMP-04', reference: 'REG-DP-02', title: 'Personal Data Protection & Access Logs', framework: 'National Data Protection Law', category: 'Data Privacy', owner: 'Layla Al-Harbi', deadline: '2027-02-28', status: 'Pending Review', violationsCount: 1, correctiveAction: 'Enforce annual access recertification', active: true },
  ];

  const auditFindings: AuditFindingItem[] = [
    { id: 'AUD-F01', auditRef: 'IA-2026-Q4-CR', title: 'Informal grace extensions bypassed committee log', branchId: 'BR-JED', departmentId: 'DEP-CR', relatedRiskId: 'RSK-2026-001', relatedControlId: 'CTL-001', severity: 'High', recommendation: 'Restrict DPD modification rights to Head Office Credit Ops.', responsibleEmployee: 'Omar Farooq', deadline: '2027-01-15', status: 'In Progress' },
    { id: 'AUD-F02', auditRef: 'IA-2026-Q4-OP', title: 'Missing secondary sign-off on vault closing sheet', branchId: 'BR-DMM', departmentId: 'DEP-OP', relatedRiskId: 'RSK-2026-002', relatedControlId: 'CTL-002', severity: 'Critical', recommendation: 'Deploy tamper-evident digital dual-custody count sheet.', responsibleEmployee: 'Rami Al-Harbi', deadline: '2026-12-22', status: 'Overdue' },
    { id: 'AUD-F03', auditRef: 'IA-2026-Q3-CMP', title: '7% sample missing updated beneficial owner form', branchId: 'BR-JED', departmentId: 'DEP-CMP', relatedRiskId: 'RSK-2026-005', relatedControlId: 'CTL-005', severity: 'High', recommendation: 'Complete retroactive KYC outreach and update checklist.', responsibleEmployee: 'Dr. Hassan Al-Malki', deadline: '2027-01-10', status: 'Open' },
    { id: 'AUD-F04', auditRef: 'IA-2026-Q3-FIN', title: 'Reconciled bank statements signed 6 days late', branchId: 'BR-HO', departmentId: 'DEP-FIN', relatedRiskId: 'RSK-2026-004', relatedControlId: 'CTL-004', severity: 'Low', recommendation: 'Add automated monthly reconciliation deadline reminder.', responsibleEmployee: 'Noura Al-Fahad', deadline: '2026-11-30', status: 'Closed' },
  ];

  const continuityPlans: ContinuityPlanItem[] = [
    { id: 'BCP-01', processName: 'Core Loan Servicing & Collections', branchId: 'BR-HO', departmentId: 'DEP-CR', criticality: 'Mission Critical', rtoHours: 4, rpoHours: 1, owner: 'Layla Al-Harbi', emergencyContact: '+966-50-555-0101', lastTestDate: '2026-10-25', lastTestResult: 'Successful', correctiveAction: 'Automate monthly backup verification.' },
    { id: 'BCP-02', processName: 'Branch Cash Vault Continuity', branchId: 'BR-RYD', departmentId: 'DEP-OP', criticality: 'Essential', rtoHours: 8, rpoHours: 4, owner: 'Salim Al-Badr', emergencyContact: '+966-50-555-0104', lastTestDate: '2026-09-12', lastTestResult: 'Partial', correctiveAction: 'Designate alternate nearby branch vault partner.' },
    { id: 'BCP-03', processName: 'Offline Rural Field Receipt Collection', branchId: 'BR-ABH', departmentId: 'DEP-OP', criticality: 'Standard', rtoHours: 24, rpoHours: 12, owner: 'Mona Al-Qahtani', emergencyContact: '+966-50-555-0108', lastTestDate: '2026-08-20', lastTestResult: 'Successful', correctiveAction: 'Keep 200 pre-numbered receipt books ready.' },
  ];

  // Realistic Imported External Data (3 reporting periods for Loans so trends & reconciliation work immediately!)
  const nowIso = '2026-12-20T09:15:00.000Z';

  const makeLoan = (
    period: string,
    batchId: string,
    id: string,
    bId: string,
    name: string,
    branch: string,
    sector: string,
    officer: string,
    disb: number,
    out: number,
    ov: number,
    dpd: number,
    due: number,
    paid: number,
    restructured = false
  ): LoanRecord => ({
    internalId: `${batchId}-${id}`,
    loanId: id,
    borrowerId: bId,
    borrowerName: name,
    branch,
    sector,
    loanOfficer: officer,
    disbursedAmount: disb,
    outstandingPrincipal: out,
    overdueAmount: ov,
    accruedInterest: Number((out * 0.015).toFixed(2)),
    daysPastDue: dpd,
    installmentDue: due,
    installmentPaid: paid,
    restructured,
    writtenOff: false,
    status: dpd > 0 ? 'Overdue' : restructured ? 'Restructured' : 'Active',
    disbursementDate: '2026-02-15',
    rawOriginal: { Loan_No: id, Borrower: name, Branch: branch, Outstanding: out, DPD: dpd },
    lineage: {
      sourceSystem: 'External Loan Management (Excel Import)',
      sourceRecordId: id,
      importBatchId: batchId,
      reportingPeriod: period,
      importedAt: nowIso,
      dataVersion: period === '2026-12' ? 3 : period === '2026-11' ? 2 : 1,
      validationStatus: 'valid',
      layer: 'normalized_internal',
    },
  });

  const loanBase = [
    ['LN-1001', 'B-01', 'Al-Amal Grocery', 'Riyadh Central', 'Trade', 'Hana Al-Otaibi', 50000, 38000, 0, 0, 4200, 4200, false],
    ['LN-1002', 'B-02', 'Badr Auto Care', 'Riyadh Central', 'Services', 'Hana Al-Otaibi', 42000, 29000, 0, 0, 3500, 3500, false],
    ['LN-1003', 'B-03', 'Najd Textile Craft', 'Riyadh Central', 'Manufacturing', 'Walid Darwish', 65000, 47000, 3200, 12, 4800, 1600, false],
    ['LN-1004', 'B-04', 'Sahara Logistics', 'Riyadh Central', 'Services', 'Walid Darwish', 55000, 41000, 0, 0, 4100, 4100, false],
    ['LN-1005', 'B-05', 'Red Sea Seafoods', 'Jeddah North', 'Trade', 'Faisal Al-Harbi', 70000, 54000, 11800, 46, 5600, 1200, false],
    ['LN-1006', 'B-06', 'Tala Beauty Salon', 'Jeddah North', 'Services', 'Faisal Al-Harbi', 30000, 22000, 4200, 34, 2500, 600, false],
    ['LN-1007', 'B-07', 'Al-Hijaz Bakery', 'Jeddah North', 'Trade', 'Nadia Karim', 48000, 35000, 0, 0, 3900, 3900, false],
    ['LN-1008', 'B-08', 'Corniche Coffee Roasters', 'Jeddah North', 'Trade', 'Nadia Karim', 38000, 27500, 2100, 9, 3100, 1000, false],
    ['LN-1009', 'B-09', 'Eastern Oasis Farms', 'Dammam East', 'Agriculture', 'Sami Al-Zahrani', 85000, 66000, 14500, 94, 6500, 1000, true],
    ['LN-1010', 'B-10', 'Gulf Packaging Co', 'Dammam East', 'Manufacturing', 'Sami Al-Zahrani', 60000, 44000, 0, 0, 5000, 5000, false],
    ['LN-1011', 'B-11', 'Al-Khobar Dates', 'Dammam East', 'Agriculture', 'Sami Al-Zahrani', 52000, 39000, 0, 0, 4000, 4000, false],
    ['LN-1012', 'B-12', 'Asir Honey Producers', 'Abha South', 'Agriculture', 'Khalid Saeed', 44000, 33000, 0, 0, 3400, 3400, false],
    ['LN-1013', 'B-13', 'Highland Poultry', 'Abha South', 'Agriculture', 'Khalid Saeed', 58000, 45000, 3800, 62, 4200, 1200, true],
    ['LN-1014', 'B-14', 'Southern Tailoring', 'Abha South', 'Trade', 'Khalid Saeed', 26000, 18000, 0, 0, 2200, 2200, false],
  ] as const;

  const loans: LoanRecord[] = [
    // 2026-10 (cleaner baseline)
    ...loanBase.map((l) =>
      makeLoan(
        '2026-10', 'BATCH-LN-202610', l[0], l[1], l[2], l[3], l[4], l[5],
        l[6], Math.round(l[7] * 1.07), l[9] >= 40 ? Math.round(l[8] * 0.45) : 0,
        l[9] >= 40 ? Math.max(0, l[9] - 28) : 0, l[10], l[9] >= 40 ? Math.round(l[10] * 0.78) : l[10], l[12]
      )
    ),
    // 2026-11 (slight uptick in arrears)
    ...loanBase.map((l) =>
      makeLoan(
        '2026-11', 'BATCH-LN-202611', l[0], l[1], l[2], l[3], l[4], l[5],
        l[6], Math.round(l[7] * 1.03), l[9] >= 20 ? Math.round(l[8] * 0.75) : 0,
        l[9] >= 20 ? Math.max(0, l[9] - 12) : 0, l[10], l[9] >= 20 ? Math.round(l[10] * 0.55) : l[10], l[12]
      )
    ),
    // 2026-12 (latest imported portfolio)
    ...loanBase.map((l) =>
      makeLoan('2026-12', 'BATCH-LN-202612', l[0], l[1], l[2], l[3], l[4], l[5], l[6], l[7], l[8], l[9], l[10], l[11], l[12])
    ),
  ];

  const employees: EmployeeRecord[] = [
    ['EMP-101', 'Amira Al-Rashid', 'Head of Credit', 'Credit Operations', 'Head Office', 'CEO', 'Active', '2020-04-01', 18500, 0, 1],
    ['EMP-102', 'Omar Farooq', 'Branch Manager', 'Branch Operations', 'Jeddah North', 'Salim Al-Badr', 'Active', '2021-06-15', 13800, 1, 2],
    ['EMP-103', 'Tariq Al-Mansoor', 'Branch Manager', 'Branch Operations', 'Riyadh Central', 'Salim Al-Badr', 'Active', '2021-02-10', 14200, 0, 0],
    ['EMP-104', 'Rami Al-Harbi', 'Branch Manager', 'Branch Operations', 'Dammam East', 'Salim Al-Badr', 'Active', '2022-01-20', 13600, 2, 1],
    ['EMP-105', 'Mona Al-Qahtani', 'Branch Manager', 'Branch Operations', 'Abha South', 'Salim Al-Badr', 'Active', '2022-05-03', 13400, 0, 3],
    ['EMP-106', 'Hana Al-Otaibi', 'Senior Loan Officer', 'Credit Operations', 'Riyadh Central', 'Tariq Al-Mansoor', 'Active', '2022-08-14', 9400, 0, 1],
    ['EMP-107', 'Faisal Al-Harbi', 'Loan Officer', 'Credit Operations', 'Jeddah North', 'Omar Farooq', 'Active', '2023-03-01', 8200, 3, 2],
    ['EMP-108', 'Sami Al-Zahrani', 'Loan Officer', 'Credit Operations', 'Dammam East', 'Rami Al-Harbi', 'Active', '2023-07-12', 8100, 1, 0],
    ['EMP-109', 'Nadia Karim', 'Loan Officer', 'Credit Operations', 'Jeddah North', 'Omar Farooq', 'Active', '2024-01-05', 7800, 0, 0],
    ['EMP-110', 'Khalid Saeed', 'Loan Officer', 'Credit Operations', 'Abha South', 'Mona Al-Qahtani', 'Active', '2023-11-19', 7900, 1, 1],
    ['EMP-111', 'Noura Al-Fahad', 'CFO', 'Finance & Accounting', 'Head Office', 'CEO', 'Active', '2019-09-01', 21000, 0, 0],
    ['EMP-112', 'Yasser Al-Dossary', 'Loan Officer', 'Credit Operations', 'Dammam East', 'Rami Al-Harbi', 'Resigned', '2024-02-01', 7500, 4, 0],
    ['EMP-113', 'Zainab Hassan', 'Credit Analyst', 'Credit Operations', 'Riyadh Central', 'Amira Al-Rashid', 'Resigned', '2023-05-11', 9000, 2, 0],
  ].map((e) => ({
    internalId: `BATCH-HR-202612-${e[0]}`,
    employeeId: e[0] as string,
    fullName: e[1] as string,
    jobTitle: e[2] as string,
    department: e[3] as string,
    branch: e[4] as string,
    supervisor: e[5] as string,
    employmentStatus: e[6] as string,
    hireDate: e[7] as string,
    monthlySalary: e[8] as number,
    absencesDays: e[9] as number,
    leaveDays: e[10] as number,
    rawOriginal: { Emp_ID: e[0], Name: e[1], Dept: e[3], Branch: e[4], Status: e[6], Salary: e[8] },
    lineage: {
      sourceSystem: 'MeerSon HRIS (Excel Import)',
      sourceRecordId: e[0] as string,
      importBatchId: 'BATCH-HR-202612',
      reportingPeriod: '2026-12',
      importedAt: '2026-12-19T14:20:00.000Z',
      dataVersion: 1,
      validationStatus: 'valid',
      layer: 'normalized_internal',
    },
  }));

  const accounting: AccountingRecord[] = [
    ['1101', 'Vault & Bank Liquid Cash', 'Asset', 'Head Office', 950000, 1020000, 1020000, 0, 1020000],
    ['1102', 'Branch Cash Float', 'Asset', 'Riyadh Central', 140000, 145000, 145000, 0, 145000],
    ['1103', 'Branch Cash Float', 'Asset', 'Jeddah North', 125000, 118000, 118000, 0, 118000],
    ['2101', 'Short-Term Funding Payables', 'Liability', 'Head Office', 520000, 560000, 0, 560000, 0],
    ['2102', 'Client Security Deposits', 'Liability', 'Head Office', 210000, 215000, 0, 215000, 0],
    ['4101', 'Microfinance Profit / Interest Revenue', 'Revenue', 'Riyadh Central', 260000, 272000, 0, 272000, 0],
    ['4102', 'Microfinance Profit / Interest Revenue', 'Revenue', 'Jeddah North', 210000, 194000, 0, 194000, 0],
    ['4103', 'Microfinance Profit / Interest Revenue', 'Revenue', 'Dammam East', 180000, 186000, 0, 186000, 0],
    ['5101', 'Branch Operating Expenses', 'Expense', 'Riyadh Central', 110000, 142000, 142000, 0, 0],
    ['5102', 'Branch Operating Expenses', 'Expense', 'Jeddah North', 105000, 119000, 119000, 0, 0],
    ['5103', 'Branch Operating Expenses', 'Expense', 'Dammam East', 95000, 101000, 101000, 0, 0],
    ['5201', 'Staff Payroll Expense', 'Expense', 'Head Office', 175000, 182000, 182000, 0, 0],
  ].map((a) => ({
    internalId: `BATCH-ACC-202612-${a[0]}-${a[3]}`,
    accountCode: a[0] as string,
    accountName: a[1] as string,
    accountType: a[2] as string,
    branch: a[3] as string,
    budgetAmount: a[4] as number,
    actualAmount: a[5] as number,
    debitAmount: a[6] as number,
    creditAmount: a[7] as number,
    cashBalance: a[8] as number,
    reportingDate: '2026-12-31',
    rawOriginal: { Account_Code: a[0], Account_Name: a[1], Type: a[2], Branch: a[3], Budget: a[4], Actual: a[5] },
    lineage: {
      sourceSystem: 'MeerSon Accounting (Excel Import)',
      sourceRecordId: a[0] as string,
      importBatchId: 'BATCH-ACC-202612',
      reportingPeriod: '2026-12',
      importedAt: '2026-12-20T08:05:00.000Z',
      dataVersion: 1,
      validationStatus: 'valid',
      layer: 'normalized_internal',
    },
  }));

  const importBatches: ImportBatch[] = [
    {
      id: 'BATCH-LN-202610',
      sourceApplication: 'External Loan Management',
      category: 'loans',
      subType: 'loan_portfolio',
      originalFileName: 'Loan_Portfolio_Oct2026.xlsx',
      fileType: 'XLSX',
      sheetName: 'Loan_Book_Oct',
      uploadDate: '2026-10-31T16:10:00.000Z',
      reportingPeriod: '2026-10',
      uploadedBy: 'Amira Al-Rashid',
      totalRecords: 14,
      successfulRecords: 14,
      rejectedRecords: 0,
      duplicateRecords: 0,
      updatedRecords: 0,
      duplicatePolicy: 'update_existing',
      status: 'Completed',
      version: 1,
      columnMapping: { loanId: 'Loan_No', borrowerName: 'Client_Name', branch: 'Branch', loanOfficer: 'Credit_Officer', disbursedAmount: 'Disbursed', outstandingPrincipal: 'Outstanding', daysPastDue: 'DPD' },
      validationErrors: [],
      summaryTotals: { outstandingPrincipal: 576200 },
    },
    {
      id: 'BATCH-LN-202611',
      sourceApplication: 'External Loan Management',
      category: 'loans',
      subType: 'loan_portfolio',
      originalFileName: 'Loan_Portfolio_Nov2026.xlsx',
      fileType: 'XLSX',
      sheetName: 'Loan_Book_Nov',
      uploadDate: '2026-11-30T15:40:00.000Z',
      reportingPeriod: '2026-11',
      uploadedBy: 'Amira Al-Rashid',
      totalRecords: 14,
      successfulRecords: 14,
      rejectedRecords: 0,
      duplicateRecords: 0,
      updatedRecords: 0,
      duplicatePolicy: 'update_existing',
      status: 'Completed',
      version: 2,
      columnMapping: { loanId: 'Loan_No', borrowerName: 'Client_Name', branch: 'Branch', loanOfficer: 'Credit_Officer', disbursedAmount: 'Disbursed', outstandingPrincipal: 'Outstanding', daysPastDue: 'DPD' },
      validationErrors: [],
      summaryTotals: { outstandingPrincipal: 554655 },
    },
    {
      id: 'BATCH-LN-202612',
      sourceApplication: 'External Loan Management',
      category: 'loans',
      subType: 'loan_portfolio',
      originalFileName: 'Loan_Portfolio_Dec2026.xlsx',
      fileType: 'XLSX',
      sheetName: 'Active_Loan_Book',
      uploadDate: '2026-12-20T09:15:00.000Z',
      reportingPeriod: '2026-12',
      uploadedBy: 'Amira Al-Rashid',
      totalRecords: 15,
      successfulRecords: 14,
      rejectedRecords: 0,
      duplicateRecords: 1,
      updatedRecords: 0,
      duplicatePolicy: 'reject_duplicates',
      status: 'Completed with Warnings',
      version: 3,
      columnMapping: { loanId: 'Loan_No', borrowerName: 'Client_Name', branch: 'Branch', loanOfficer: 'Credit_Officer', disbursedAmount: 'Disbursed', outstandingPrincipal: 'Outstanding', daysPastDue: 'DPD' },
      validationErrors: [{ row: 11, field: 'loanId', value: 'LN-1009', reason: 'Duplicate record identifier detected inside uploaded file.' }],
      summaryTotals: { outstandingPrincipal: 538500 },
    },
    {
      id: 'BATCH-HR-202612',
      sourceApplication: 'MeerSon HRIS',
      category: 'hris',
      subType: 'employees',
      originalFileName: 'MeerSon_HRIS_Dec2026.xlsx',
      fileType: 'XLSX',
      sheetName: 'Employees',
      uploadDate: '2026-12-19T14:20:00.000Z',
      reportingPeriod: '2026-12',
      uploadedBy: 'Reem Al-Ghamdi',
      totalRecords: 13,
      successfulRecords: 13,
      rejectedRecords: 0,
      duplicateRecords: 0,
      updatedRecords: 0,
      duplicatePolicy: 'update_existing',
      status: 'Completed',
      version: 1,
      columnMapping: { employeeId: 'Emp_ID', fullName: 'Name', department: 'Dept', branch: 'Branch', employmentStatus: 'Status', monthlySalary: 'Salary' },
      validationErrors: [],
      summaryTotals: { monthlySalary: 147700 },
    },
    {
      id: 'BATCH-ACC-202612',
      sourceApplication: 'MeerSon Accounting',
      category: 'accounting',
      subType: 'trial_balance',
      originalFileName: 'MeerSon_TrialBalance_Dec2026.xlsx',
      fileType: 'XLSX',
      sheetName: 'Trial_Balance',
      uploadDate: '2026-12-20T08:05:00.000Z',
      reportingPeriod: '2026-12',
      uploadedBy: 'Noura Al-Fahad',
      totalRecords: 12,
      successfulRecords: 12,
      rejectedRecords: 0,
      duplicateRecords: 0,
      updatedRecords: 0,
      duplicatePolicy: 'update_existing',
      status: 'Completed',
      version: 1,
      columnMapping: { accountCode: 'Account_Code', accountName: 'Account_Name', accountType: 'Type', branch: 'Branch', budgetAmount: 'Budget', actualAmount: 'Actual' },
      validationErrors: [],
      summaryTotals: { actualAmount: 3256000 },
    },
  ];

  const importTemplates: ImportTemplate[] = [
    {
      id: 'TPL-LN-STD',
      name: 'Monthly Loan Portfolio (Standard)',
      category: 'loans',
      subType: 'loan_portfolio',
      sourceApplication: 'External Loan Management',
      sheetNameHint: 'Active_Loan_Book',
      columnMapping: {
        loanId: 'Loan_No',
        borrowerId: 'Client_ID',
        borrowerName: 'Client_Name',
        branch: 'Branch_Name',
        sector: 'Product_Sector',
        loanOfficer: 'Credit_Officer',
        disbursedAmount: 'Loan_Amount',
        outstandingPrincipal: 'Principal_Balance',
        overdueAmount: 'Arrears_Amount',
        daysPastDue: 'Days_Overdue',
        installmentDue: 'Scheduled_Payment',
        installmentPaid: 'Collected_Amount',
      },
      duplicatePolicy: 'update_existing',
      createdAt: '2026-10-31',
      createdBy: 'Amira Al-Rashid',
      usageCount: 3,
    },
    {
      id: 'TPL-HR-AR',
      name: 'MeerSon HRIS Arabic Headers',
      category: 'hris',
      subType: 'employees',
      sourceApplication: 'MeerSon HRIS',
      sheetNameHint: 'HRIS_Staff_Export',
      columnMapping: {
        employeeId: 'رقم الموظف',
        fullName: 'الاسم الكامل',
        jobTitle: 'المسمى الوظيفي',
        department: 'القسم',
        branch: 'الفرع',
        employmentStatus: 'الحالة الوظيفية',
        monthlySalary: 'الراتب الشهري',
      },
      duplicatePolicy: 'update_existing',
      createdAt: '2026-11-15',
      createdBy: 'Reem Al-Ghamdi',
      usageCount: 1,
    },
  ];

  const dataSources: DataSourceConfig[] = [
    {
      id: 'SRC-HRIS',
      categoryKey: 'hris',
      subType: 'employees',
      displayName: 'MeerSon HRIS (Employees, Attendance, Payroll)',
      displayNameAr: 'نظام الموارد البشرية ميرسون',
      currentSource: 'Excel Import (.xlsx / .csv)',
      sourceApplication: 'MeerSon HRIS',
      importMethod: 'Excel Import',
      excelEnabled: true,
      apiEnabled: false,
      dbEnabled: false,
      dbConfig: {
        engine: 'mysql',
        host: '127.0.0.1',
        port: 3306,
        database: 'vitas_hris',
        username: 'root',
        timeoutMs: 6000,
      },
      apiBaseUrl: 'https://hris.internal.meerson.org/api/v1',
      apiVersion: 'v1',
      apiStatus: 'Ready (Awaiting API)',
      importFrequency: 'Monthly',
      lastImportDate: '2026-12-19T14:20:00.000Z',
      lastSyncDate: null,
      currentPeriod: '2026-12',
      status: 'Active',
      recordCount: 13,
      activeTemplateId: 'TPL-HR-AR',
      fieldMapping: { employeeId: 'Emp_ID', fullName: 'Name', department: 'Dept', branch: 'Branch', employmentStatus: 'Status' },
      syncLogs: [
        { id: 'SL-1', timestamp: '2026-12-19T14:20:00.000Z', method: 'Excel Import', status: 'Success', recordsProcessed: 13, message: 'Imported MeerSon_HRIS_Dec2026.xlsx cleanly.' },
      ],
    },
    {
      id: 'SRC-ACC',
      categoryKey: 'accounting',
      subType: 'trial_balance',
      displayName: 'MeerSon Accounting (GL, Trial Balance, Budgets)',
      displayNameAr: 'نظام المحاسبة والمالية ميرسون',
      currentSource: 'Excel Import (.xlsx / .csv)',
      sourceApplication: 'MeerSon Accounting',
      importMethod: 'Excel Import',
      excelEnabled: true,
      apiEnabled: false,
      dbEnabled: false,
      dbConfig: {
        engine: 'mysql',
        host: '127.0.0.1',
        port: 3306,
        database: 'meerson_accounting',
        username: 'root',
        timeoutMs: 6000,
      },
      apiBaseUrl: 'https://accounting.internal.meerson.org/api/v1',
      apiVersion: 'v1',
      apiStatus: 'Ready (Awaiting API)',
      importFrequency: 'Monthly',
      lastImportDate: '2026-12-20T08:05:00.000Z',
      lastSyncDate: null,
      currentPeriod: '2026-12',
      status: 'Active',
      recordCount: 12,
      fieldMapping: { accountCode: 'Account_Code', accountName: 'Account_Name', accountType: 'Type', branch: 'Branch', actualAmount: 'Actual' },
      syncLogs: [
        { id: 'SL-2', timestamp: '2026-12-20T08:05:00.000Z', method: 'Excel Import', status: 'Success', recordsProcessed: 12, message: 'Imported MeerSon_TrialBalance_Dec2026.xlsx.' },
      ],
    },
    {
      id: 'SRC-LOANS',
      categoryKey: 'loans',
      subType: 'loan_portfolio',
      displayName: 'Loan Management Portfolio & Repayments',
      displayNameAr: 'محفظة القروض والتحصيل',
      currentSource: 'Excel Import (.xlsx / .csv)',
      sourceApplication: 'External Loan Management',
      importMethod: 'Excel Import',
      excelEnabled: true,
      apiEnabled: false,
      dbEnabled: false,
      dbConfig: {
        engine: 'mssql',
        host: '127.0.0.1',
        port: 1433,
        database: 'LoanPortfolioDB',
        username: 'risk_readonly',
        authMethod: 'sql',
        encrypt: false,
        trustServerCertificate: true,
        timeoutMs: 8000,
      },
      apiBaseUrl: 'https://lms.internal.meerson.org/api/v1',
      apiVersion: 'v1',
      apiStatus: 'Ready (Awaiting API)',
      importFrequency: 'Monthly',
      lastImportDate: '2026-12-20T09:15:00.000Z',
      lastSyncDate: null,
      currentPeriod: '2026-12',
      status: 'Warning',
      recordCount: 42,
      activeTemplateId: 'TPL-LN-STD',
      fieldMapping: { loanId: 'Loan_No', borrowerName: 'Client_Name', outstandingPrincipal: 'Principal_Balance', daysPastDue: 'Days_Overdue' },
      syncLogs: [
        { id: 'SL-3', timestamp: '2026-12-20T09:15:00.000Z', method: 'Excel Import', status: 'Success', recordsProcessed: 14, message: 'BATCH-LN-202612 imported with 1 duplicate skipped.' },
      ],
    },
  ];

  // Compute deterministic KRIs from actual seeded data
  const latestLoans = loans.filter((l) => l.lineage.reportingPeriod === '2026-12');
  const cm = calculateCreditMetrics(latestLoans, '2026-12', settings);
  const fm = calculateFinancialMetrics(accounting, '2026-12');
  const hm = calculateHrMetrics(employees, '2026-12');
  const maxSectorShare = Math.max(...cm.sectorBreakdown.map((s) => s.sharePct), 0);

  const kris: KriDefinition[] = [
    {
      id: 'KRI-PAR30', code: 'KRI-CR-01', name: 'Portfolio at Risk > 30 Days (PAR 30)', nameAr: 'المحفظة المعرضة للخطر +30 يوم',
      description: 'Percentage of active portfolio with installments past due 30+ days.', category: 'Credit',
      formula: 'SUM(Principal where DPD >= 30) / Total Exposure × 100', dataSource: 'Loan Portfolio Import',
      frequency: 'Monthly', unit: '%', direction: 'lower_better', greenThreshold: 3, amberThreshold: 4, redThreshold: 6,
      responsibleDepartment: 'Credit Operations', responsibleEmployee: 'Amira Al-Rashid',
      currentValue: cm.par30.ratio, status: evaluateKriStatus(cm.par30.ratio, 3, 4, 'lower_better'), trend: 'Worsening',
      history: [{ period: '2026-10', value: 11.4, status: 'Red' }, { period: '2026-11', value: 21.3, status: 'Red' }, { period: '2026-12', value: cm.par30.ratio, status: 'Red' }],
      calculatedByEngine: true,
    },
    {
      id: 'KRI-COLL', code: 'KRI-CR-02', name: 'Monthly Collection Rate', nameAr: 'نسبة التحصيل الشهرية',
      description: 'Collected installments divided by scheduled installments due.', category: 'Credit',
      formula: 'SUM(Paid) / SUM(Due) × 100', dataSource: 'Loan Portfolio Import',
      frequency: 'Monthly', unit: '%', direction: 'higher_better', greenThreshold: 92, amberThreshold: 85, redThreshold: 80,
      responsibleDepartment: 'Credit Operations', responsibleEmployee: 'Amira Al-Rashid',
      currentValue: cm.collectionRate, status: evaluateKriStatus(cm.collectionRate, 92, 85, 'higher_better'), trend: 'Worsening',
      history: [{ period: '2026-10', value: 89.2, status: 'Amber' }, { period: '2026-11', value: 80.5, status: 'Red' }, { period: '2026-12', value: cm.collectionRate, status: 'Red' }],
      calculatedByEngine: true,
    },
    {
      id: 'KRI-CONC', code: 'KRI-CR-03', name: 'Highest Sector Concentration', nameAr: 'أعلى تركز قطاعي',
      description: 'Share of largest economic sector in active loan portfolio.', category: 'Credit',
      formula: 'MAX(Sector Exposure) / Total Exposure × 100', dataSource: 'Loan Portfolio Import',
      frequency: 'Monthly', unit: '%', direction: 'lower_better', greenThreshold: 30, amberThreshold: 35, redThreshold: 42,
      responsibleDepartment: 'Credit Operations', responsibleEmployee: 'Amira Al-Rashid',
      currentValue: maxSectorShare, status: evaluateKriStatus(maxSectorShare, 30, 35, 'lower_better'), trend: 'Stable',
      history: [{ period: '2026-10', value: 33.4, status: 'Amber' }, { period: '2026-11', value: 33.7, status: 'Amber' }, { period: '2026-12', value: maxSectorShare, status: evaluateKriStatus(maxSectorShare, 30, 35, 'lower_better') }],
      calculatedByEngine: true,
    },
    {
      id: 'KRI-BUD', code: 'KRI-FIN-01', name: 'Financial Budget Variance %', nameAr: 'انحراف الموازنة المالية %',
      description: 'Overall deviation of actual accounting amounts against approved budget.', category: 'Financial',
      formula: '(Actual - Budget) / Budget × 100', dataSource: 'MeerSon Accounting Import',
      frequency: 'Monthly', unit: '%', direction: 'lower_better', greenThreshold: 5, amberThreshold: 10, redThreshold: 15,
      responsibleDepartment: 'Finance & Accounting', responsibleEmployee: 'Noura Al-Fahad',
      currentValue: Math.abs(fm.budgetVariancePct), status: evaluateKriStatus(Math.abs(fm.budgetVariancePct), 5, 10, 'lower_better'), trend: 'Stable',
      history: [{ period: '2026-10', value: 3.1, status: 'Green' }, { period: '2026-11', value: 4.8, status: 'Green' }, { period: '2026-12', value: Math.abs(fm.budgetVariancePct), status: evaluateKriStatus(Math.abs(fm.budgetVariancePct), 5, 10, 'lower_better') }],
      calculatedByEngine: true,
    },
    {
      id: 'KRI-TURN', code: 'KRI-HR-01', name: 'Staff Inactive / Turnover Ratio', nameAr: 'معدل دوران الموظفين',
      description: 'Proportion of non-active employee records in HRIS snapshot.', category: 'Human Resources',
      formula: 'Inactive Employees / Total Employees × 100', dataSource: 'MeerSon HRIS Import',
      frequency: 'Monthly', unit: '%', direction: 'lower_better', greenThreshold: 8, amberThreshold: 12, redThreshold: 18,
      responsibleDepartment: 'Human Resources', responsibleEmployee: 'Reem Al-Ghamdi',
      currentValue: hm.turnoverRatePct, status: evaluateKriStatus(hm.turnoverRatePct, 8, 12, 'lower_better'), trend: 'Worsening',
      history: [{ period: '2026-10', value: 7.7, status: 'Green' }, { period: '2026-11', value: 11.5, status: 'Amber' }, { period: '2026-12', value: hm.turnoverRatePct, status: evaluateKriStatus(hm.turnoverRatePct, 8, 12, 'lower_better') }],
      calculatedByEngine: true,
    },
    {
      id: 'KRI-INC', code: 'KRI-OP-01', name: 'Open Operational Incidents', nameAr: 'الحوادث التشغيلية المفتوحة',
      description: 'Total unresolved operational and IT incidents registered.', category: 'Operational',
      formula: 'COUNT(Incidents where Status != Closed)', dataSource: 'Incident Register',
      frequency: 'Weekly', unit: 'count', direction: 'lower_better', greenThreshold: 2, amberThreshold: 3, redThreshold: 5,
      responsibleDepartment: 'Branch Operations', responsibleEmployee: 'Salim Al-Badr',
      currentValue: incidents.filter((i) => i.status !== 'Closed').length, status: 'Amber', trend: 'Stable',
      history: [{ period: '2026-10', value: 2, status: 'Green' }, { period: '2026-11', value: 3, status: 'Amber' }, { period: '2026-12', value: 4, status: 'Amber' }],
      calculatedByEngine: true,
    },
  ];

  const auditLogs: AuditLogEntry[] = [
    { id: 'LOG-1001', timestamp: '2026-12-19T14:20:00.000Z', actor: 'Reem Al-Ghamdi', role: 'HR Manager', action: 'IMPORT_BATCH', module: 'External Import', targetId: 'BATCH-HR-202612', details: 'Imported 13 employee records from MeerSon_HRIS_Dec2026.xlsx.' },
    { id: 'LOG-1002', timestamp: '2026-12-20T08:05:00.000Z', actor: 'Noura Al-Fahad', role: 'CFO', action: 'IMPORT_BATCH', module: 'External Import', targetId: 'BATCH-ACC-202612', details: 'Imported 12 trial balance records from MeerSon_TrialBalance_Dec2026.xlsx.' },
    { id: 'LOG-1003', timestamp: '2026-12-20T09:15:00.000Z', actor: 'Amira Al-Rashid', role: 'Head of Credit', action: 'IMPORT_BATCH', module: 'External Import', targetId: 'BATCH-LN-202612', details: 'Imported 14 valid loan records (1 duplicate rejected).' },
    { id: 'LOG-1004', timestamp: '2026-12-20T09:30:00.000Z', actor: 'Dr. Hassan Al-Malki', role: 'Chief Risk Officer', action: 'RISK_ASSESS', module: 'Risk Register', targetId: 'RSK-2026-001', details: 'Updated inherent score from 16 to 20 following Dec portfolio arrears.' },
  ];

  const notifications: NotificationItem[] = [
    { id: 'NTF-01', type: 'kri', severity: 'critical', title: 'PAR 30 Exceeded Red Threshold', message: `Calculated PAR 30 reached ${cm.par30.ratio}% against ${settings.parThresholds.par30Max}% threshold.`, date: '2026-12-20', read: false },
    { id: 'NTF-02', type: 'action', severity: 'warning', title: '2 Overdue Mitigation Actions', message: 'ACT-001 and ACT-005 have passed their target completion dates.', date: '2026-12-21', read: false },
    { id: 'NTF-03', type: 'import', severity: 'warning', title: 'Duplicate Detected in Loan Import', message: 'BATCH-LN-202612 flagged 1 duplicate loan ID (LN-1009).', date: '2026-12-20', read: false },
    { id: 'NTF-04', type: 'audit', severity: 'critical', title: 'Overdue Critical Audit Finding', message: 'AUD-F02 (Dammam East vault sign-off) requires remediation.', date: '2026-12-22', read: false },
  ];

  return {
    settings,
    branches,
    departments,
    roles,
    users,
    risks,
    incidents,
    kris,
    actions,
    controls,
    compliance,
    auditFindings,
    continuityPlans,
    dataSources,
    importTemplates,
    importBatches,
    employees,
    accounting,
    loans,
    aiHistory: [],
    faqItems: createDefaultFaqItems(),
    aiConversations: [],
    ...createDefaultAiState(),
    auditLogs,
    notifications,
  };
}

class PersistentStore {
  private state: DatabaseState;

  constructor() {
    this.state = this.load();
  }

  private load(): DatabaseState {
    try {
      if (fs.existsSync(DB_PATH)) {
        const raw = fs.readFileSync(DB_PATH, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<DatabaseState>;
        // Safe backward-compatible migration for existing DB files
        let needsSave = false;
        const aiDefaults = createDefaultAiState();
        const migrated = {
          ...parsed,
          faqItems: parsed.faqItems && parsed.faqItems.length > 0 ? parsed.faqItems : createDefaultFaqItems(),
          aiConversations: parsed.aiConversations || [],
          aiSubscription: parsed.aiSubscription || aiDefaults.aiSubscription,
          aiProviders: parsed.aiProviders || aiDefaults.aiProviders,
          aiUsage: parsed.aiUsage || aiDefaults.aiUsage,
          aiUsageHistory: parsed.aiUsageHistory || aiDefaults.aiUsageHistory,
          aiAuditLogs: parsed.aiAuditLogs || aiDefaults.aiAuditLogs,
        } as DatabaseState;

        if (!parsed.faqItems || !parsed.aiConversations || !parsed.aiSubscription || !parsed.aiProviders || !parsed.aiUsage) {
          needsSave = true;
        }
        // Migrate legacy SAR currency defaults to IQD & USD
        if (migrated.settings && (migrated.settings.currency === 'SAR' || !migrated.settings.usdToIqdRate)) {
          migrated.settings.currency = 'IQD';
          migrated.settings.secondaryCurrency = 'USD';
          migrated.settings.usdToIqdRate = migrated.settings.usdToIqdRate || 1310;
          if (migrated.settings.country === 'Saudi Arabia') migrated.settings.country = 'Iraq';
          if (migrated.settings.timeZone === 'Asia/Riyadh') migrated.settings.timeZone = 'Asia/Baghdad';
          needsSave = true;
        }
        if (migrated.incidents) {
          for (const inc of migrated.incidents) {
            if (inc.title.includes('SAR 4,200')) {
              inc.title = 'End-of-day vault cash shortage (USD 4,200 / IQD 5,502,000)';
              needsSave = true;
            }
          }
        }
        if (migrated.actions) {
          for (const act of migrated.actions) {
            if (act.preventiveMeasures.includes('SAR 100')) {
              act.preventiveMeasures = 'Automatic variance flag above USD 100 (IQD 131,000).';
              needsSave = true;
            }
          }
        }
        if (needsSave) {
          this.persist(migrated);
        }
        return migrated;
      }
    } catch (err) {
      console.error('Failed to read DB file, recreating seed state:', err);
    }
    const seed = createSeedState();
    this.persist(seed);
    return seed;
  }

  private persist(data: DatabaseState) {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmp, DB_PATH);
  }

  async init(): Promise<void> {
    const loadedFromMysql = await initMysqlDatabase(this.state);
    if (loadedFromMysql) {
      this.state = loadedFromMysql;
    }
    this.ensureDeveloperSuperAdmin();
    this.ensureDataSourceDefaults();
    this.persist(this.state);
    scheduleMysqlSync(this.state);
  }

  ensureDataSourceDefaults() {
    for (const ds of this.state.dataSources) {
      if (!ds.dbConfig) {
        if (ds.categoryKey === 'hris') {
          ds.dbConfig = { engine: 'mysql', host: '127.0.0.1', port: 3306, database: 'vitasiraq_hris_db', username: 'root', timeoutMs: 6000 };
        } else if (ds.categoryKey === 'accounting') {
          ds.dbConfig = { engine: 'mysql', host: '127.0.0.1', port: 3306, database: 'meerson_accounting', username: 'root', timeoutMs: 6000 };
        } else {
          ds.dbConfig = { engine: 'mssql', host: '127.0.0.1', port: 1433, database: 'LoanPortfolioDB', username: 'risk_readonly', authMethod: 'sql', encrypt: false, trustServerCertificate: true, timeoutMs: 8000 };
        }
      } else if (ds.categoryKey === 'hris' && ds.dbConfig.database === 'vitas_hris') {
        ds.dbConfig.database = 'vitasiraq_hris_db';
      }
    }
  }

  ensureDeveloperSuperAdmin() {
    const existing = this.state.users.find((u) => u.id === 'U-DEV' || u.isDeveloperSuperAdmin);
    if (!existing) {
      this.state.users.unshift({
        id: 'U-DEV',
        username: 'superadmin',
        password: 'dev@meerson2026',
        name: 'Developer Super Admin',
        email: 'dev.superadmin@meerson.org',
        roleId: 'R-SUPER',
        roleName: 'Super Administrator',
        branchScope: 'ALL',
        active: true,
        isDeveloperSuperAdmin: true,
      });
    } else {
      existing.isDeveloperSuperAdmin = true;
      existing.active = true;
      existing.roleId = 'R-SUPER';
      existing.roleName = 'Super Administrator';
      existing.branchScope = 'ALL';
      if (!existing.username) existing.username = 'superadmin';
      if (!existing.password) existing.password = 'dev@meerson2026';
    }
  }

  getState(): DatabaseState {
    return this.state;
  }

  save() {
    this.persist(this.state);
    scheduleMysqlSync(this.state);
  }

  addAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>) {
    this.state.auditLogs.unshift({
      id: `LOG-${Date.now()}-${Math.floor(Math.random() * 100)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    });
    if (this.state.auditLogs.length > 500) {
      this.state.auditLogs = this.state.auditLogs.slice(0, 500);
    }
    this.save();
  }

  addAiAuditLog(entry: Omit<AiAuditLogEntry, 'id' | 'timestamp'>) {
    this.state.aiAuditLogs.unshift({
      id: `AIAUD-${Date.now()}-${Math.floor(Math.random() * 100)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    });
    if (this.state.aiAuditLogs.length > 300) {
      this.state.aiAuditLogs = this.state.aiAuditLogs.slice(0, 300);
    }
    this.save();
  }

  recomputeCalculatedKris() {
    const periods = Array.from(new Set(this.state.loans.map((l) => l.lineage.reportingPeriod))).sort();
    const latestPeriod = periods[periods.length - 1] || '2026-12';
    const latestLoans = this.state.loans.filter((l) => l.lineage.reportingPeriod === latestPeriod);
    const cm = calculateCreditMetrics(latestLoans, latestPeriod, this.state.settings);
    const fm = calculateFinancialMetrics(this.state.accounting, latestPeriod);
    const hm = calculateHrMetrics(this.state.employees, latestPeriod);
    const maxSectorShare = Math.max(...cm.sectorBreakdown.map((s) => s.sharePct), 0);

    for (const k of this.state.kris) {
      if (k.id === 'KRI-PAR30') {
        k.currentValue = cm.par30.ratio;
      } else if (k.id === 'KRI-COLL') {
        k.currentValue = cm.collectionRate;
      } else if (k.id === 'KRI-CONC') {
        k.currentValue = maxSectorShare;
      } else if (k.id === 'KRI-BUD') {
        k.currentValue = Math.abs(fm.budgetVariancePct);
      } else if (k.id === 'KRI-TURN') {
        k.currentValue = hm.turnoverRatePct;
      } else if (k.id === 'KRI-INC') {
        k.currentValue = this.state.incidents.filter((i) => i.status !== 'Closed').length;
      } else {
        continue;
      }
      k.status = evaluateKriStatus(k.currentValue, k.greenThreshold, k.amberThreshold, k.direction);
    }
  }
}

export const db = new PersistentStore();
