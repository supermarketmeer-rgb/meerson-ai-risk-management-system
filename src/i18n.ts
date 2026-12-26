import type { Language } from './types';

export type NavSection =
  | 'dashboard'
  | 'risks'
  | 'heatmap'
  | 'credit'
  | 'external-import'
  | 'operations'
  | 'governance'
  | 'ai'
  | 'ai-subscription'
  | 'reports'
  | 'settings';

export const TRANSLATIONS: Record<Language, Record<string, string>> = {
  en: {
    brand: 'MeerSon Risk',
    brandSub: 'Microfinance Enterprise Risk Management',
    navDashboard: 'Executive Dashboard',
    navRisks: 'Risk Register',
    navHeatmap: 'Risk Heat Map',
    navCredit: 'Credit Risk & PAR',
    navExternalImport: 'External Data Import',
    navOperations: 'Incidents, KRI & Actions',
    navGovernance: 'Controls & Audit',
    navAi: 'AI Risk Assistant',
    navAiSub: 'AI Subscription & Providers',
    navReports: 'Reports & Export',
    navSettings: 'Settings & Engines',
    groupOverview: 'Oversight',
    groupData: 'Data & Credit',
    groupGovernance: 'Governance',
    groupSystem: 'Intelligence & System',
    periodLabel: 'Period',
    aiActive: 'AI Optional: On',
    aiOff: 'AI Off · Offline Ready',
    toggleTheme: 'Theme',
    totalRisks: 'Registered Risks',
    criticalHigh: 'Critical / High',
    overdueActions: 'Overdue Actions',
    openIncidents: 'Open Incidents',
    portfolioExposure: 'Portfolio Exposure',
    par30: 'PAR 30',
    collectionRate: 'Collection Rate',
    budgetVariance: 'Budget Variance',
    dataQuality: 'Data Quality',
    auditFindings: 'Open Audit Findings',
    search: 'Search records...',
    exportExcel: 'Export Excel',
    printReport: 'Print Report',
    addRisk: 'Register Risk',
    save: 'Save Changes',
    cancel: 'Cancel',
    allBranches: 'All Branches',
    allCategories: 'All Categories',
    allLevels: 'All Levels',
    allStatuses: 'All Statuses',
    noData: 'No matching records found.',
    layerOriginal: 'Original Imported Data',
    layerNormalized: 'Normalized Internal Data',
    layerCalculated: 'Calculated Indicator (Engine A)',
    layerAi: 'AI Recommendation (Advisory)',
    importWizardTab: 'Dynamic Excel Import',
    dataSourcesTab: 'Data Source Management',
    historyTab: 'Versions & Batch History',
    reconcileTab: 'Data Reconciliation',
    lineageTab: 'Governance & Lineage',
    templatesTab: 'Import Templates',
    loading: 'Loading MeerSon Risk Platform...',
    refresh: 'Refresh',
  },
  ar: {
    brand: 'ميرسون للمخاطر',
    brandSub: 'نظام إدارة مخاطر التمويل الأصغر',
    navDashboard: 'لوحة الإدارة التنفيذية',
    navRisks: 'سجل المخاطر',
    navHeatmap: 'خريطة المخاطر الحرارية',
    navCredit: 'مخاطر الائتمان و PAR',
    navExternalImport: 'استيراد البيانات الخارجية',
    navOperations: 'الحوادث والمؤشرات والخطط',
    navGovernance: 'الضوابط والالتزام والتدقيق',
    navAi: 'المساعد الذكي لإدارة المخاطر',
    navAiSub: 'إدارة مزودي واشتراك الذكاء الاصطناعي',
    navReports: 'التقارير والتصدير',
    navSettings: 'الإعدادات والمحركات',
    groupOverview: 'الإشراف',
    groupData: 'البيانات والائتمان',
    groupGovernance: 'الحوكمة',
    groupSystem: 'التحليل والنظام',
    periodLabel: 'الفترة',
    aiActive: 'الذكاء الاصطناعي: مفعل',
    aiOff: 'الذكاء الاصطناعي: معطل',
    toggleTheme: 'المظهر',
    totalRisks: 'إجمالي المخاطر',
    criticalHigh: 'حرجة / عالية',
    overdueActions: 'إجراءات متأخرة',
    openIncidents: 'حوادث مفتوحة',
    portfolioExposure: 'إجمالي المحفظة',
    par30: 'المحفظة المعرضة للخطر 30',
    collectionRate: 'نسبة التحصيل',
    budgetVariance: 'انحراف الموازنة',
    dataQuality: 'جودة البيانات',
    auditFindings: 'ملاحظات تدقيق مفتوحة',
    search: 'بحث في السجلات...',
    exportExcel: 'تصدير إكسل',
    printReport: 'طباعة التقرير',
    addRisk: 'تسجيل خطر',
    save: 'حفظ التغييرات',
    cancel: 'إلغاء',
    allBranches: 'جميع الفروع',
    allCategories: 'جميع الفئات',
    allLevels: 'جميع المستويات',
    allStatuses: 'جميع الحالات',
    noData: 'لا توجد سجلات مطابقة.',
    layerOriginal: 'بيانات مستوردة أصلية',
    layerNormalized: 'بيانات داخلية موحدة',
    layerCalculated: 'مؤشر محسوب (المحرك أ)',
    layerAi: 'توصية ذكاء اصطناعي (استشارية)',
    importWizardTab: 'استيراد إكسل الديناميكي',
    dataSourcesTab: 'إدارة مصادر البيانات',
    historyTab: 'الإصدارات وسجل الدفعات',
    reconcileTab: 'مطابقة البيانات',
    lineageTab: 'الحوكمة وسلسلة البيانات',
    templatesTab: 'قوالب الاستيراد',
    loading: 'جاري تحميل منصة ميرسون...',
    refresh: 'تحديث',
  },
};

export function formatNumber(value: number, decimals = 0): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number.isFinite(value) ? value : 0);
}

export function convertCurrencyAmount(
  amountInBaseUsd: number,
  targetCurrency: string,
  usdToIqdRate = 1310
): number {
  const safeVal = Number.isFinite(amountInBaseUsd) ? amountInBaseUsd : 0;
  const rate = Number.isFinite(usdToIqdRate) && usdToIqdRate > 0 ? usdToIqdRate : 1310;
  if (targetCurrency === 'IQD') return Math.round(safeVal * rate);
  return safeVal;
}

export function formatCurrency(
  value: number,
  currency = 'IQD',
  usdToIqdRate = 1310,
  convertFromUsd = false
): string {
  const displayVal = convertFromUsd ? convertCurrencyAmount(value, currency, usdToIqdRate) : value;
  const label = currency === 'USD' ? 'USD' : 'IQD';
  return `${label} ${formatNumber(displayVal, 0)}`;
}

export function formatDualCurrency(
  amountInBaseUsd: number,
  primaryCurrency = 'IQD',
  usdToIqdRate = 1310
): string {
  const rate = Number.isFinite(usdToIqdRate) && usdToIqdRate > 0 ? usdToIqdRate : 1310;
  const usdText = `USD ${formatNumber(amountInBaseUsd, 0)}`;
  const iqdText = `IQD ${formatNumber(Math.round(amountInBaseUsd * rate), 0)}`;
  return primaryCurrency === 'USD' ? `${usdText} · ${iqdText}` : `${iqdText} · ${usdText}`;
}

export function formatDateShort(iso?: string | null): string {
  if (!iso) return '—';
  return iso.slice(0, 10);
}
