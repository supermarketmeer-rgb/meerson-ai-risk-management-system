import type {
  AccountingRecord,
  ActionPlanItem,
  AiAnalysisRecord,
  AiAuditLogEntry,
  AiConversation,
  AiConversationMessage,
  AiFeatureKey,
  AiMonthlyUsageSnapshot,
  AiProviderConfig,
  AiServiceStatusBadge,
  AiSubscriptionSettings,
  AiUsageCounters,
  AnalyticsReport,
  AppUser,
  AuditFindingItem,
  AuditLogEntry,
  FaqCategoryId,
  FaqItem,
  Branch,
  ComplianceItem,
  ContinuityPlanItem,
  CreditMetrics,
  DataSourceCategory,
  DataSourceConfig,
  Department,
  DuplicatePolicy,
  EmployeeRecord,
  FieldSchema,
  FinancialMetrics,
  HrMetrics,
  ImportBatch,
  ImportTemplate,
  IncidentItem,
  InternalControlItem,
  KriDefinition,
  Language,
  LoanRecord,
  NotificationItem,
  OrganizationSettings,
  ReconciliationResult,
  RiskItem,
  UserRoleDef,
} from './types';

export interface BootstrapPayload {
  period: string;
  periods: string[];
  settings: OrganizationSettings;
  aiServerConfigured: boolean;
  aiStatusBadge: AiServiceStatusBadge;
  aiSubscription: AiSubscriptionSettings;
  aiProviders: AiProviderConfig[];
  aiUsage: AiUsageCounters;
  aiUsageHistory: AiMonthlyUsageSnapshot[];
  aiAuditLogs: AiAuditLogEntry[];
  faqCategories: Array<{ id: FaqCategoryId; labelEn: string; labelAr: string; featureKey: AiFeatureKey }>;
  faqItems: FaqItem[];
  aiConversations: AiConversation[];
  activeActor: {
    id: string;
    name: string;
    roleId: string;
    roleName: string;
    branchScope: string;
    isAdmin: boolean;
  };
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
  aiHistory: AiAnalysisRecord[];
  auditLogs: AuditLogEntry[];
  notifications: NotificationItem[];
  creditMetrics: CreditMetrics;
  financialMetrics: FinancialMetrics;
  hrMetrics: HrMetrics;
  analytics: AnalyticsReport;
  schemas: Record<DataSourceCategory, FieldSchema[]>;
  formulas: Array<{ id: string; name: string; formula: string; description: string }>;
  recordCounts: { employees: number; accounting: number; loans: number };
}

let currentActorUserId = '';
export function setApiActorUserId(userId: string) {
  currentActorUserId = userId;
}
export function getApiActorUserId(): string {
  return currentActorUserId;
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options?.headers as Record<string, string> | undefined),
  };
  if (currentActorUserId) {
    headers['x-meerson-user-id'] = currentActorUserId;
  }
  const res = await fetch(url, {
    ...options,
    headers,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  bootstrap: (period?: string) =>
    request<BootstrapPayload>(period ? `/api/bootstrap?period=${encodeURIComponent(period)}` : '/api/bootstrap'),

  selfTestEngines: () =>
    request<{ passed: number; failed: number; cases: Array<{ name: string; expected: string; actual: string; ok: boolean }> }>(
      '/api/engines/self-test'
    ),

  createRisk: (payload: Partial<RiskItem>) =>
    request<RiskItem>('/api/risks', { method: 'POST', body: JSON.stringify(payload) }),

  updateRisk: (id: string, payload: Partial<RiskItem>) =>
    request<RiskItem>(`/api/risks/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  createIncident: (payload: Partial<IncidentItem>) =>
    request<IncidentItem>('/api/incidents', { method: 'POST', body: JSON.stringify(payload) }),

  updateIncident: (id: string, payload: Partial<IncidentItem>) =>
    request<IncidentItem>(`/api/incidents/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  createAction: (payload: Partial<ActionPlanItem>) =>
    request<ActionPlanItem>('/api/actions', { method: 'POST', body: JSON.stringify(payload) }),

  updateAction: (id: string, payload: Partial<ActionPlanItem>) =>
    request<ActionPlanItem>(`/api/actions/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  updateKri: (id: string, payload: Partial<KriDefinition>) =>
    request<KriDefinition>(`/api/kris/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  createControl: (payload: Partial<InternalControlItem>) =>
    request<InternalControlItem>('/api/controls', { method: 'POST', body: JSON.stringify(payload) }),

  createCompliance: (payload: Partial<ComplianceItem>) =>
    request<ComplianceItem>('/api/compliance', { method: 'POST', body: JSON.stringify(payload) }),

  updateAuditFinding: (id: string, payload: Partial<AuditFindingItem>) =>
    request<AuditFindingItem>(`/api/audit-findings/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  inspectImportFile: (payload: {
    fileName: string;
    base64Data: string;
    category: DataSourceCategory;
    sheetName?: string;
  }) =>
    request<{
      fileName: string;
      category: DataSourceCategory;
      sheets: string[];
      selectedSheet: string;
      headers: string[];
      previewRows: Record<string, unknown>[];
      totalRows: number;
      suggestedMapping: Record<string, string>;
      schema: FieldSchema[];
    }>('/api/import/inspect', { method: 'POST', body: JSON.stringify(payload) }),

  validateImport: (payload: {
    base64Data: string;
    category: DataSourceCategory;
    sheetName: string;
    columnMapping: Record<string, string>;
    reportingPeriod: string;
  }) =>
    request<{
      totalRows: number;
      validCount: number;
      rejectedCount: number;
      duplicateCount: number;
      inconsistentCount: number;
      errors: Array<{ row: number; field: string; value: string; reason: string }>;
      summaryTotals: Record<string, number>;
      sampleValidRows: Record<string, unknown>[];
    }>('/api/import/validate', { method: 'POST', body: JSON.stringify(payload) }),

  commitImport: (payload: {
    fileName: string;
    base64Data: string;
    category: DataSourceCategory;
    sheetName: string;
    columnMapping: Record<string, string>;
    reportingPeriod: string;
    sourceApplication: string;
    duplicatePolicy: DuplicatePolicy;
    uploadedBy?: string;
    saveTemplateName?: string;
  }) =>
    request<{
      batch: ImportBatch;
      inserted: number;
      updated: number;
      skippedDuplicates: number;
      rejectedRecords: number;
    }>('/api/import/commit', { method: 'POST', body: JSON.stringify(payload) }),

  deleteTemplate: (id: string) =>
    request<{ ok: boolean }>(`/api/import/templates/${id}`, { method: 'DELETE' }),

  getExternalRecords: (category: DataSourceCategory, period?: string) =>
    request<Array<EmployeeRecord | AccountingRecord | LoanRecord>>(
      `/api/external-records/${category}${period ? `?period=${encodeURIComponent(period)}` : ''}`
    ),

  updateDataSource: (id: string, payload: Partial<DataSourceConfig>) =>
    request<DataSourceConfig>(`/api/data-sources/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  testDataSourceApi: (id: string) =>
    request<{ connected: boolean; adapterReady: boolean; message: string; dataSource: DataSourceConfig }>(
      `/api/data-sources/${id}/test-api`,
      { method: 'POST' }
    ),

  reconcile: (payload: {
    category: DataSourceCategory;
    leftPeriod: string;
    rightPeriod: string;
    hrControlHeadcount?: number;
  }) => request<ReconciliationResult>('/api/reconcile', { method: 'POST', body: JSON.stringify(payload) }),

  updateSettings: (payload: Partial<OrganizationSettings>) =>
    request<OrganizationSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),

  updateAiSubscription: (payload: Partial<AiSubscriptionSettings>) =>
    request<{ statusBadge: AiServiceStatusBadge; subscription: AiSubscriptionSettings; providers: AiProviderConfig[] }>(
      '/api/ai/management',
      { method: 'PUT', body: JSON.stringify(payload) }
    ),

  updateAiProvider: (id: string, payload: Partial<AiProviderConfig>) =>
    request<AiProviderConfig>(`/api/ai/providers/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  testAiProvider: (id: string) =>
    request<{ ok: boolean; status: AiProviderConfig['status']; message: string; latencyMs: number; modelsDetected?: string[]; provider: AiProviderConfig }>(
      `/api/ai/providers/${id}/test`,
      { method: 'POST' }
    ),

  resetAiUsage: () =>
    request<AiUsageCounters>('/api/ai/usage/reset', { method: 'POST' }),

  runAiAnalysis: (query: string, language: Language, featureKey?: AiFeatureKey) =>
    request<AiAnalysisRecord>('/api/ai/analyze', { method: 'POST', body: JSON.stringify({ query, language, featureKey }) }),

  getFaqs: (includeInactive = false, category?: string) =>
    request<{
      categories: Array<{ id: FaqCategoryId; labelEn: string; labelAr: string; featureKey: AiFeatureKey }>;
      items: FaqItem[];
    }>(`/api/ai/faqs?includeInactive=${includeInactive}${category ? `&category=${encodeURIComponent(category)}` : ''}`),

  createFaq: (payload: Partial<FaqItem>) =>
    request<FaqItem>('/api/ai/faqs', { method: 'POST', body: JSON.stringify(payload) }),

  updateFaq: (id: string, payload: Partial<FaqItem>) =>
    request<FaqItem>(`/api/ai/faqs/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  deleteFaq: (id: string) =>
    request<{ ok: boolean; id: string }>(`/api/ai/faqs/${id}`, { method: 'DELETE' }),

  getConversations: () => request<AiConversation[]>('/api/ai/conversations'),

  createConversation: (payload: { title?: string; category?: FaqCategoryId; language?: Language }) =>
    request<AiConversation>('/api/ai/conversations', { method: 'POST', body: JSON.stringify(payload) }),

  deleteConversation: (id: string) =>
    request<{ ok: boolean; id: string }>(`/api/ai/conversations/${id}`, { method: 'DELETE' }),

  askAssistant: (payload: {
    conversationId?: string;
    query: string;
    language: Language;
    category?: FaqCategoryId;
    faqId?: string;
    useOfflineOnly?: boolean;
    period?: string;
  }) =>
    request<{ conversation: AiConversation; message: AiConversationMessage }>('/api/ai/ask', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  exportAssistantExcel: async (conversationId: string, messageId: string) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (currentActorUserId) headers['x-meerson-user-id'] = currentActorUserId;
    const res = await fetch('/api/ai/export/excel', {
      method: 'POST',
      headers,
      body: JSON.stringify({ conversationId, messageId }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(body.error || 'Export failed');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MeerSon_AI_Answer_${conversationId}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  createUser: (payload: Partial<AppUser>) =>
    request<AppUser>('/api/users', { method: 'POST', body: JSON.stringify(payload) }),

  updateUser: (id: string, payload: Partial<AppUser>) =>
    request<AppUser>(`/api/users/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  deleteUser: (id: string) =>
    request<{ success: boolean; deletedId: string }>(`/api/users/${id}`, { method: 'DELETE' }),

  createDesktopShortcut: (payload: { appName: string; appUrl: string; iconPngBase64?: string }) =>
    request<{ success: boolean; shortcutPath: string; iconPath: string }>('/api/desktop-shortcut', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  configureDirectDb: (
    sourceId: string,
    payload: {
      engine?: 'mysql' | 'mssql';
      host?: string;
      port?: number;
      database?: string;
      username?: string;
      password?: string;
      clearPassword?: boolean;
      encrypt?: boolean;
      trustServerCertificate?: boolean;
      timeoutMs?: number;
      dbEnabled?: boolean;
      excelEnabled?: boolean;
      apiEnabled?: boolean;
      selectedTable?: string;
      columnMapping?: Record<string, string>;
    }
  ) =>
    request<DataSourceConfig>(`/api/integrations/db/configure/${sourceId}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  testDirectDb: (sourceId: string) =>
    request<{
      result: {
        ok: boolean;
        engine: 'mysql' | 'mssql';
        host: string;
        port: number;
        database: string;
        latencyMs: number;
        serverVersion?: string;
        tableCount?: number;
        error?: string;
      };
      dataSource: DataSourceConfig;
    }>(`/api/integrations/db/test/${sourceId}`, { method: 'POST' }),

  discoverDirectDbSchema: (sourceId: string) =>
    request<{
      tables: Array<{
        schema: string;
        name: string;
        fullName: string;
        type: 'TABLE' | 'VIEW';
        columns: Array<{ name: string; dataType: string; nullable: boolean }>;
      }>;
    }>(`/api/integrations/db/schema/${sourceId}`, { method: 'POST' }),

  previewDirectDbTable: (sourceId: string, tableName: string, limit = 10) =>
    request<{
      headers: string[];
      rows: Record<string, unknown>[];
      suggestedMapping: Record<string, string>;
    }>(`/api/integrations/db/preview/${sourceId}`, {
      method: 'POST',
      body: JSON.stringify({ tableName, limit }),
    }),

  syncDirectDb: (
    sourceId: string,
    payload: {
      tableName: string;
      columnMapping: Record<string, string>;
      reportingPeriod: string;
      duplicatePolicy?: DuplicatePolicy;
    }
  ) =>
    request<{
      batchId: string;
      retrieved: number;
      inserted: number;
      updated: number;
      skippedDuplicates: number;
      rejectedRecords: number;
      errors: Array<{ row: number; field: string; value: string; reason: string }>;
      dataSource: DataSourceConfig;
    }>(`/api/integrations/db/sync/${sourceId}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  migrateMssqlToMysql: (payload: {
    sourceId?: string;
    selectedTables: string[];
    targetHost: string;
    targetPort: number;
    targetDatabase: string;
    targetUser: string;
    targetPassword?: string;
  }) =>
    request<import('./types').MigrationReport>('/api/integrations/migrate/mssql-to-mysql', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createBranch: (payload: Partial<Branch>) =>
    request<Branch>('/api/branches', { method: 'POST', body: JSON.stringify(payload) }),

  updateBranch: (id: string, payload: Partial<Branch>) =>
    request<Branch>(`/api/branches/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  configureApiIntegration: (
    sourceId: string,
    payload: {
      apiBaseUrl?: string;
      apiVersion?: string;
      apiEnabled?: boolean;
      authMethod?: 'none' | 'bearer' | 'api_key' | 'oauth2_client';
      apiKeyHeader?: string;
      apiKey?: string;
      clientId?: string;
      clientSecret?: string;
      timeoutMs?: number;
      scheduleFrequency?: import('./types').SyncScheduleFrequency;
      autoSyncEnabled?: boolean;
      authoritativePriority?: 'Excel' | 'API' | 'Database';
      conflictPolicy?: 'authoritative_wins' | 'latest_wins' | 'require_confirmation';
    }
  ) =>
    request<DataSourceConfig>(`/api/integrations/api/configure/${sourceId}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  syncApiSource: (sourceId: string, reportingPeriod?: string) =>
    request<{
      batchId: string;
      retrieved: number;
      valid: number;
      rejected: number;
      durationMs: number;
      attempts: number;
      dataSource: DataSourceConfig;
    }>(`/api/integrations/api/sync/${sourceId}`, {
      method: 'POST',
      body: JSON.stringify({ reportingPeriod }),
    }),
};
