// Shared Domain Types for MeerSon AI Risk Management System

export type Language = 'en' | 'ar';
export type ThemeMode = 'light' | 'dark';

export type RiskCategory =
  | 'Credit'
  | 'Operational'
  | 'Financial'
  | 'Compliance'
  | 'Human Resources'
  | 'IT'
  | 'Strategic'
  | 'Business Continuity';

export type RiskLevel = 'Low' | 'Moderate' | 'High' | 'Critical';
export type RiskStatus = 'Open' | 'Under Treatment' | 'Pending Approval' | 'Accepted' | 'Closed' | 'Archived';
export type TreatmentStrategy = 'Avoid' | 'Reduce' | 'Transfer' | 'Accept';
export type DataLayerType = 'original_imported' | 'normalized_internal' | 'calculated_indicator' | 'ai_recommendation';

export interface DataLineage {
  sourceSystem: string;
  sourceRecordId?: string;
  importBatchId: string;
  reportingPeriod: string;
  importedAt: string;
  dataVersion: number;
  validationStatus: 'valid' | 'warning' | 'error';
  layer: DataLayerType;
}

export type CurrencyCode = 'IQD' | 'USD';

export interface OrganizationSettings {
  name: string;
  nameAr: string;
  logoDataUrl?: string;
  currency: CurrencyCode | string;
  secondaryCurrency?: CurrencyCode;
  usdToIqdRate?: number;
  country: string;
  defaultLanguage: Language;
  timeZone: string;
  dateFormat: string;
  aiEnabled: boolean;
  aiModel: string;
  aiDataPrivacyMode: 'aggregated_only' | 'authorized_details';
  parMethodology: 'outstanding_principal' | 'gross_exposure' | 'principal_plus_interest';
  parThresholds: {
    par1Max: number;
    par7Max: number;
    par30Max: number;
    par60Max: number;
    par90Max: number;
  };
  concentrationLimits: {
    maxBranchSharePct: number;
    maxSectorSharePct: number;
    maxSingleBorrowerPct: number;
  };
  riskMatrixThresholds: {
    lowMax: number;
    moderateMax: number;
    highMax: number;
  };
  controlEffectivenessWeights: {
    effective: number; // e.g., 0.50 reduction
    partiallyEffective: number; // e.g., 0.25 reduction
    ineffective: number; // e.g., 0.00 reduction
  };
  likelihoodLabels: string[];
  impactLabels: string[];
}

export interface Branch {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  region: string;
  address?: string;
  manager: string;
  isHeadOffice: boolean;
  active: boolean;
  sourceSystem?: string;
  externalMappings?: {
    hris?: string;
    loans?: string;
    accounting?: string;
  };
}

export interface MigrationTableResult {
  tableName: string;
  sourceCount: number;
  targetCount: number;
  insertedOrUpdated: number;
  matched: boolean;
  errors: string[];
}

export interface MigrationReport {
  id: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  sourceServer: string;
  sourceDatabase: string;
  targetDatabase: string;
  tables: MigrationTableResult[];
  status: 'Completed' | 'Completed with Warnings' | 'Failed';
}

export interface Department {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  head: string;
}

export interface RiskItem {
  id: string;
  title: string;
  titleAr?: string;
  description: string;
  category: RiskCategory;
  subcategory: string;
  branchId: string;
  departmentId: string;
  businessProcess: string;
  owner: string;
  source: string;
  identificationDate: string;
  rootCause: string;
  consequences: string;
  existingControls: string;
  likelihood: number; // 1-5
  impact: number; // 1-5
  impactDimensions?: {
    financial: number;
    operational: number;
    regulatory: number;
    customer: number;
    reputational: number;
  };
  inherentScore: number;
  controlEffectiveness: 'Effective' | 'Partially Effective' | 'Ineffective';
  residualScore: number;
  riskLevel: RiskLevel;
  residualLevel: RiskLevel;
  appetiteStatus: 'Within Appetite' | 'Near Tolerance' | 'Above Appetite';
  treatmentStrategy: TreatmentStrategy;
  responsibleManager: string;
  status: RiskStatus;
  nextReviewDate: string;
  linkedIncidentIds: string[];
  linkedControlIds: string[];
  linkedActionIds: string[];
  linkedKriIds: string[];
  linkedFindingIds: string[];
  history: Array<{
    date: string;
    actor: string;
    note: string;
    inherentScore: number;
    residualScore: number;
  }>;
  createdBy: string;
  updatedBy: string;
  updatedAt: string;
}

export interface IncidentItem {
  id: string;
  title: string;
  description: string;
  category: RiskCategory;
  branchId: string;
  departmentId: string;
  date: string;
  severity: RiskLevel;
  financialImpact: number;
  operationalImpact: string;
  rootCause: string;
  immediateAction: string;
  correctiveAction: string;
  responsiblePerson: string;
  relatedRiskId?: string;
  status: 'Registered' | 'Under Review' | 'Investigation' | 'Root Cause Analysis' | 'Corrective Action' | 'Verification' | 'Closed';
  resolutionDate?: string;
}

export interface KriDefinition {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  description: string;
  category: RiskCategory;
  formula: string;
  dataSource: string;
  frequency: 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly';
  unit: '%' | 'count' | 'currency' | 'days' | 'ratio';
  direction: 'lower_better' | 'higher_better';
  greenThreshold: number;
  amberThreshold: number;
  redThreshold: number;
  responsibleDepartment: string;
  responsibleEmployee: string;
  currentValue: number;
  status: 'Green' | 'Amber' | 'Red';
  trend: 'Improving' | 'Stable' | 'Worsening';
  history: Array<{ period: string; value: number; status: 'Green' | 'Amber' | 'Red' }>;
  calculatedByEngine: boolean;
}

export interface ActionPlanItem {
  id: string;
  riskId: string;
  description: string;
  preventiveMeasures: string;
  correctiveMeasures: string;
  strategy: TreatmentStrategy;
  branchId: string;
  departmentId: string;
  responsibleEmployee: string;
  assignedManager: string;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  startDate: string;
  dueDate: string;
  completionPct: number;
  expectedResults: string;
  status: 'Not Started' | 'In Progress' | 'Overdue' | 'Pending Verification' | 'Completed';
}

export interface InternalControlItem {
  id: string;
  name: string;
  description: string;
  objective: string;
  relatedRiskId: string;
  type: 'Preventive' | 'Detective' | 'Corrective' | 'Manual' | 'Automated';
  frequency: 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly' | 'Ad-hoc';
  departmentId: string;
  owner: string;
  testingMethod: string;
  lastTestDate: string;
  testResult: 'Pass' | 'Pass with Exceptions' | 'Fail' | 'Not Tested';
  effectiveness: 'Effective' | 'Partially Effective' | 'Ineffective';
  deficiencies: string;
  remediationPlan: string;
}

export interface ComplianceItem {
  id: string;
  reference: string;
  title: string;
  framework: string;
  category: string;
  owner: string;
  deadline: string;
  status: 'Compliant' | 'Partially Compliant' | 'Non-Compliant' | 'Pending Review';
  violationsCount: number;
  correctiveAction: string;
  active: boolean;
}

export interface AuditFindingItem {
  id: string;
  auditRef: string;
  title: string;
  branchId: string;
  departmentId: string;
  relatedRiskId: string;
  relatedControlId: string;
  severity: RiskLevel;
  recommendation: string;
  responsibleEmployee: string;
  deadline: string;
  status: 'Open' | 'In Progress' | 'Overdue' | 'Closed';
}

export interface ContinuityPlanItem {
  id: string;
  processName: string;
  branchId: string;
  departmentId: string;
  criticality: 'Mission Critical' | 'Essential' | 'Standard';
  rtoHours: number;
  rpoHours: number;
  owner: string;
  emergencyContact: string;
  lastTestDate: string;
  lastTestResult: 'Successful' | 'Partial' | 'Failed' | 'Scheduled';
  correctiveAction: string;
}

// ---------- External Data Import & Management Types ----------

export type DataSourceCategory = 'hris' | 'accounting' | 'loans';
export type SourceSubType =
  | 'employees'
  | 'attendance'
  | 'payroll'
  | 'chart_of_accounts'
  | 'trial_balance'
  | 'income_statement'
  | 'branch_financials'
  | 'loan_portfolio'
  | 'repayments';

export type ImportMethodType = 'Manual Entry' | 'Excel Import' | 'CSV Import' | 'REST API' | 'Scheduled Synchronization';
export type DuplicatePolicy = 'add_new' | 'update_existing' | 'replace_period' | 'reject_duplicates';

export interface FieldSchema {
  key: string;
  label: string;
  labelAr: string;
  required: boolean;
  type: 'string' | 'number' | 'date' | 'enum';
  aliases: string[];
  enumValues?: string[];
  description: string;
}

export interface ImportTemplate {
  id: string;
  name: string;
  category: DataSourceCategory;
  subType: SourceSubType;
  sourceApplication: string;
  sheetNameHint?: string;
  columnMapping: Record<string, string>; // targetFieldKey -> sourceHeaderName
  duplicatePolicy: DuplicatePolicy;
  createdAt: string;
  createdBy: string;
  usageCount: number;
}

export interface ImportBatch {
  id: string;
  sourceApplication: string;
  category: DataSourceCategory;
  subType: SourceSubType;
  originalFileName: string;
  fileType: 'XLSX' | 'XLS' | 'CSV' | 'API' | 'DB';
  sheetName: string;
  uploadDate: string;
  reportingPeriod: string; // e.g., "2026-12"
  uploadedBy: string;
  totalRecords: number;
  successfulRecords: number;
  rejectedRecords: number;
  duplicateRecords: number;
  updatedRecords: number;
  duplicatePolicy: DuplicatePolicy;
  status: 'Completed' | 'Completed with Warnings' | 'Failed' | 'Reverted';
  version: number;
  columnMapping: Record<string, string>;
  validationErrors: Array<{ row: number; field: string; value: string; reason: string }>;
  summaryTotals: Record<string, number>;
}

export type SyncScheduleFrequency =
  | 'Manual'
  | 'Every 15 Minutes'
  | 'Every 30 Minutes'
  | 'Hourly'
  | 'Daily'
  | 'Weekly'
  | 'Monthly';

export interface ApiIntegrationConfig {
  authMethod: 'none' | 'bearer' | 'api_key' | 'oauth2_client';
  apiKeyHeader?: string;
  encryptedApiKey?: string;
  hasApiKey?: boolean;
  clientId?: string;
  encryptedClientSecret?: string;
  hasClientSecret?: boolean;
  timeoutMs?: number;
  scheduleFrequency: SyncScheduleFrequency;
  autoSyncEnabled: boolean;
  lastSuccessSync?: string;
  lastFailedSync?: string;
  nextScheduledSync?: string;
  lastDurationMs?: number;
}

export interface DirectDbConfig {
  engine: 'mysql' | 'mssql';
  host: string;
  port: number;
  database: string;
  username: string;
  encryptedPassword?: string;
  hasPassword?: boolean;
  authMethod?: 'sql' | 'windows';
  encrypt?: boolean;
  trustServerCertificate?: boolean;
  timeoutMs?: number;
  selectedTable?: string;
  columnMapping?: Record<string, string>;
  lastTestedAt?: string;
  lastTestOk?: boolean;
  lastTestError?: string;
  lastSyncAt?: string;
  lastSyncCount?: number;
}

export interface DataSourceConfig {
  id: string;
  categoryKey: DataSourceCategory;
  subType: SourceSubType;
  displayName: string;
  displayNameAr: string;
  currentSource: string;
  sourceApplication: string;
  importMethod: ImportMethodType;
  excelEnabled?: boolean;
  apiEnabled?: boolean;
  dbEnabled?: boolean;
  dbConfig?: DirectDbConfig;
  apiConfig?: ApiIntegrationConfig;
  authoritativePriority?: 'Excel' | 'API' | 'Database';
  conflictPolicy?: 'authoritative_wins' | 'latest_wins' | 'require_confirmation';
  apiBaseUrl: string;
  apiVersion: string;
  apiStatus: 'Not Configured' | 'Ready (Awaiting API)' | 'Connected' | 'Mock Mode';
  importFrequency: 'On Demand' | 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly';
  lastImportDate: string | null;
  lastSyncDate: string | null;
  currentPeriod: string;
  status: 'Active' | 'Pending Data' | 'Warning' | 'Disabled';
  recordCount: number;
  activeTemplateId?: string;
  fieldMapping: Record<string, string>;
  syncLogs: Array<{
    id: string;
    timestamp: string;
    method: string;
    status: 'Success' | 'Failed' | 'Skipped';
    recordsProcessed: number;
    message: string;
  }>;
}

// Normalized Internal External Records (preserving original data + lineage!)
export interface EmployeeRecord {
  internalId: string;
  employeeId: string;
  fullName: string;
  jobTitle: string;
  department: string;
  branch: string;
  supervisor: string;
  employmentStatus: string;
  hireDate: string;
  monthlySalary: number;
  absencesDays: number;
  leaveDays: number;
  rawOriginal: Record<string, unknown>;
  lineage: DataLineage;
}

export interface AccountingRecord {
  internalId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  branch: string;
  budgetAmount: number;
  actualAmount: number;
  debitAmount: number;
  creditAmount: number;
  cashBalance: number;
  reportingDate: string;
  rawOriginal: Record<string, unknown>;
  lineage: DataLineage;
}

export interface LoanRecord {
  internalId: string;
  loanId: string;
  borrowerId: string;
  borrowerName: string;
  branch: string;
  sector: string;
  loanOfficer: string;
  disbursedAmount: number;
  outstandingPrincipal: number;
  overdueAmount: number;
  accruedInterest: number;
  daysPastDue: number;
  installmentDue: number;
  installmentPaid: number;
  restructured: boolean;
  writtenOff: boolean;
  status: string;
  disbursementDate: string;
  rawOriginal: Record<string, unknown>;
  lineage: DataLineage;
}

export interface ReconciliationResult {
  id: string;
  category: DataSourceCategory;
  leftBatchId: string;
  leftLabel: string;
  rightBatchId: string;
  rightLabel: string;
  generatedAt: string;
  summary: {
    leftCount: number;
    rightCount: number;
    missingInRight: number;
    addedInRight: number;
    changedRecords: number;
    duplicatesDetected: number;
    unmatchedKeys: number;
    financialDifference: number;
    leftTotalAmount: number;
    rightTotalAmount: number;
    hrControlHeadcount?: number;
    hrCountVariance?: number;
  };
  discrepancies: Array<{
    key: string;
    type: 'missing' | 'added' | 'changed' | 'duplicate' | 'validation_error';
    field?: string;
    leftValue?: string | number;
    rightValue?: string | number;
    difference?: number;
    detail: string;
  }>;
}

// ---------- Deterministic Calculated Outputs ----------

export interface CreditMetrics {
  reportingPeriod: string;
  methodology: string;
  totalLoans: number;
  activeLoans: number;
  totalDisbursed: number;
  totalOutstandingPrincipal: number;
  totalExposure: number;
  totalOverdueAmount: number;
  delinquentLoansCount: number;
  par1: { amount: number; count: number; ratio: number };
  par7: { amount: number; count: number; ratio: number };
  par30: { amount: number; count: number; ratio: number };
  par60: { amount: number; count: number; ratio: number };
  par90: { amount: number; count: number; ratio: number };
  defaultRate: number;
  collectionRate: number;
  repaymentRate: number;
  writeOffRate: number;
  restructuredRatio: number;
  branchBreakdown: Array<{
    branch: string;
    loans: number;
    outstanding: number;
    overdue: number;
    par30Ratio: number;
    collectionRate: number;
    sharePct: number;
  }>;
  sectorBreakdown: Array<{
    sector: string;
    loans: number;
    outstanding: number;
    sharePct: number;
    par30Ratio: number;
  }>;
  officerBreakdown: Array<{
    officer: string;
    branch: string;
    loans: number;
    outstanding: number;
    overdue: number;
    par30Ratio: number;
    collectionRate: number;
  }>;
  borrowerConcentrationTop5Pct: number;
  layer: 'calculated_indicator';
}

export interface FinancialMetrics {
  reportingPeriod: string;
  totalRevenue: number;
  totalExpenses: number;
  netSurplus: number;
  totalBudget: number;
  totalActual: number;
  budgetVarianceAmount: number;
  budgetVariancePct: number;
  cashAndLiquidity: number;
  currentLiabilities: number;
  liquidityRatio: number;
  expenseToRevenueRatio: number;
  totalDebits: number;
  totalCredits: number;
  trialBalanceDifference: number;
  branchFinancials: Array<{
    branch: string;
    revenue: number;
    expenses: number;
    budget: number;
    actual: number;
    variancePct: number;
    cashBalance: number;
  }>;
  layer: 'calculated_indicator';
}

export interface HrMetrics {
  reportingPeriod: string;
  totalEmployees: number;
  activeEmployees: number;
  inactiveEmployees: number;
  turnoverRatePct: number;
  absenceRatePct: number;
  totalPayroll: number;
  branchStaffing: Array<{
    branch: string;
    headcount: number;
    active: number;
    absences: number;
    payroll: number;
  }>;
  departmentStaffing: Array<{
    department: string;
    headcount: number;
    payroll: number;
  }>;
  layer: 'calculated_indicator';
}

export interface AnalyticsReport {
  generatedAt: string;
  engine: 'Data Analytics Engine (Rule-Based, Zero AI)';
  historicalCreditTrends: Array<{
    period: string;
    outstanding: number;
    par30Ratio: number;
    par90Ratio: number;
    collectionRate: number;
    loanCount: number;
  }>;
  branchComparison: Array<{
    branch: string;
    openRisks: number;
    criticalHighRisks: number;
    incidents: number;
    incidentLoss: number;
    par30Ratio: number;
    headcount: number;
    compositeRiskIndex: number;
  }>;
  departmentComparison: Array<{
    department: string;
    risks: number;
    avgResidualScore: number;
    openActions: number;
    incidents: number;
  }>;
  anomalies: Array<{
    id: string;
    domain: 'Credit' | 'Financial' | 'HR' | 'Operational';
    severity: 'Warning' | 'Critical';
    title: string;
    metric: string;
    observedValue: string;
    thresholdValue: string;
    rule: string;
    sourcePeriod: string;
  }>;
  dataQuality: {
    overallScorePct: number;
    loanCompletenessPct: number;
    accountingCompletenessPct: number;
    hrCompletenessPct: number;
    duplicateRatePct: number;
    rejectedRatePct: number;
    issues: string[];
  };
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  module: string;
  targetId?: string;
  details: string;
}

export interface AiAnalysisRecord {
  id: string;
  timestamp: string;
  query: string;
  language: Language;
  providerId?: string;
  providerName?: string;
  isLocal?: boolean;
  usedFallback?: boolean;
  featureKey?: AiFeatureKey;
  model: string;
  response: string;
  dataSourcesUsed: string[];
  reportingPeriod: string;
  inputTokens?: number;
  outputTokens?: number;
  estimatedCostUsd?: number;
  tokenUsageSource?: 'provider_reported' | 'estimated_local' | 'unavailable';
  maskedFieldsApplied?: boolean;
  mode: 'live_ai' | 'local_ai' | 'disabled_or_unavailable' | 'limit_reached' | 'error';
  errorMessage?: string;
}

// ---------- AI Provider Subscription & Configuration Management Types ----------

export type AiProviderKind = 'gemini' | 'openai' | 'anthropic' | 'custom' | 'local';
export type AiOperatingMode = 'cloud' | 'local' | 'disabled';
export type AiConnectionStatus =
  | 'Not Configured'
  | 'Connected'
  | 'Ready'
  | 'Connection Failed'
  | 'Unavailable'
  | 'Disabled';

export type AiServiceStatusBadge =
  | 'AI Not Configured'
  | 'AI Enabled'
  | 'AI Disabled'
  | 'Connection Failed'
  | 'Provider Unavailable'
  | 'Usage Limit Reached'
  | 'Budget Limit Reached'
  | 'Local AI Connected';

export type AiFeatureKey =
  | 'credit_risk'
  | 'operational_risk'
  | 'financial_risk'
  | 'compliance'
  | 'hr_risk'
  | 'it_risk'
  | 'risk_register'
  | 'risk_dashboard'
  | 'reporting'
  | 'executive_dashboard'
  | 'risk_assistant';

export interface AiProviderConfig {
  id: string;
  kind: AiProviderKind;
  name: string;
  isCloud: boolean;
  enabled: boolean;
  baseUrl: string;
  model: string;
  availableModels: string[];
  organizationId: string;
  timeoutMs: number;
  maxTokens: number;
  envKeyName: string; // Name of server env variable (never exposes the key itself!)
  credentialConfigured: boolean; // Computed server-side only
  credentialStatusLabel: string; // e.g. "Managed via Server Env (Masked)" or "Not Set"
  inputCostPer1kUsd: number;
  outputCostPer1kUsd: number;
  status: AiConnectionStatus;
  lastCheckedAt: string | null;
  lastSuccessfulConnectionAt: string | null;
  lastError: string | null;
}

export interface AiFeatureToggle {
  key: AiFeatureKey;
  module: string;
  moduleAr: string;
  featureName: string;
  featureNameAr: string;
  enabled: boolean;
  allowExternalCloud: boolean;
}

export interface AiUsageCounters {
  period: string; // YYYY-MM
  dayKey: string; // YYYY-MM-DD
  dailyRequests: number;
  monthlyRequests: number;
  successfulRequests: number;
  failedRequests: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  providerReportedUsageCount: number;
  lastRequestAt: string | null;
  alertsTriggered: number[]; // e.g. [70, 85, 100]
}

export interface AiMonthlyUsageSnapshot {
  period: string;
  providerId: string;
  requests: number;
  successful: number;
  failed: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
}

export interface AiSubscriptionSettings {
  aiEnabled: boolean;
  operatingMode: AiOperatingMode;
  primaryProviderId: string;
  secondaryProviderId: string;
  automaticFallbackEnabled: boolean;
  automaticRequestsEnabled: boolean;
  allowExternalTransmission: boolean;
  maskSensitiveFields: boolean;
  excludePersonalData: boolean;
  recordHistoryRetentionDays: number;
  maxMonthlyBudgetUsd: number;
  maxDailyRequests: number;
  maxMonthlyRequests: number;
  maxTokensPerRequest: number;
  warningThresholdsPct: number[]; // [70, 85, 100]
  autoSuspendOnBudget: boolean;
  featureToggles: AiFeatureToggle[];
}

export interface AiAuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  previousValue?: string;
  newValue?: string;
  providerId?: string;
  model?: string;
  result?: 'Success' | 'Failed' | 'Info';
  details: string;
}

export interface UserRoleDef {
  id: string;
  name: string;
  nameAr: string;
  permissions: string[];
  userCount: number;
}

export type PermissionAccess = 'none' | 'read' | 'write';

export interface AppUser {
  id: string;
  username?: string;
  password?: string;
  name: string;
  email: string;
  roleId: string;
  roleName: string;
  branchScope: string; // 'ALL' or branch id
  active: boolean;
  isDeveloperSuperAdmin?: boolean;
  modulePermissions?: Record<string, PermissionAccess>;
}

export interface NotificationItem {
  id: string;
  type: 'kri' | 'risk' | 'action' | 'import' | 'audit' | 'compliance' | 'ai';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  date: string;
  read: boolean;
}

// ---------- AI Risk Assistant: FAQ Library & Interactive Conversations ----------

export type FaqCategoryId =
  | 'general'
  | 'credit'
  | 'operational'
  | 'financial'
  | 'compliance'
  | 'hr'
  | 'it'
  | 'treatment_audit';

export interface FaqItem {
  id: string;
  category: FaqCategoryId;
  questionEn: string;
  questionAr: string;
  featureKey: AiFeatureKey;
  active: boolean;
  displayOrder: number;
  isSystemDefault?: boolean;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export interface SupportingRecordRow {
  label: string;
  value: string;
  refId?: string;
  severity?: RiskLevel | 'Info' | 'Warning';
}

export interface StructuredAiAnswer {
  verifiedFacts: string[];
  historicalComparisons: string[];
  analyticalInterpretations: string[];
  predictionsAndEstimates: string[];
  recommendedActions: string[];
  missingInformation: string[];
  supportingRecords: SupportingRecordRow[];
  dataSources: string[];
  reportingPeriod: string;
  calculationDate: string;
  relevantIndicator?: string;
  riskSeverity?: RiskLevel | 'Normal';
}

export interface AiConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  timestamp: string;
  text: string;
  language: Language;
  category: FaqCategoryId;
  featureKey: AiFeatureKey;
  faqId?: string;
  isOfflineGuidance?: boolean;
  providerId?: string;
  providerName?: string;
  model?: string;
  isLocal?: boolean;
  usedFallback?: boolean;
  maskedFieldsApplied?: boolean;
  tokenUsageSource?: 'provider_reported' | 'estimated_local' | 'unavailable';
  inputTokens?: number;
  outputTokens?: number;
  estimatedCostUsd?: number;
  mode?: 'live_ai' | 'local_ai' | 'offline_guidance' | 'disabled_or_unavailable' | 'limit_reached' | 'error';
  errorMessage?: string;
  authorizedScopeSummary: string;
  structured?: StructuredAiAnswer;
}

export interface AiConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  createdByUserId: string;
  createdByName: string;
  createdByRole: string;
  branchScope: string;
  category: FaqCategoryId;
  featureKey: AiFeatureKey;
  retentionDays: number;
  messages: AiConversationMessage[];
}

export interface AssistantContextPreset {
  category: FaqCategoryId;
  featureKey: AiFeatureKey;
  sourceLabelEn: string;
  sourceLabelAr: string;
}

