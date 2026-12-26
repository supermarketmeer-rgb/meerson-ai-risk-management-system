// AI Risk Assistant — Secure FAQ, RBAC Context Retrieval & Interactive Answer Engine
// Enforces branch/role data scoping, zero unrestricted DB queries, honest missing-data reporting,
// deterministic offline FAQ guidance (zero API calls), and optional structured AI enrichment.

import type {
  AiConversationMessage,
  AiFeatureKey,
  AiProviderConfig,
  AiSubscriptionSettings,
  AiUsageCounters,
  AppUser,
  FaqCategoryId,
  FaqItem,
  Language,
  RiskLevel,
  StructuredAiAnswer,
  SupportingRecordRow,
  UserRoleDef,
} from '../src/types.ts';
import type { DatabaseState } from './store.ts';
import {
  calculateCreditMetrics,
  calculateFinancialMetrics,
  calculateHrMetrics,
} from './riskEngine.ts';
import {
  applyPrivacyMasking,
  calculateEstimatedCostUsd,
  hydrateProviderStatus,
  invokeProviderAdapter,
} from './aiProviders.ts';

export const FAQ_CATEGORIES: Array<{
  id: FaqCategoryId;
  labelEn: string;
  labelAr: string;
  featureKey: AiFeatureKey;
}> = [
  { id: 'general', labelEn: 'General Risk Management', labelAr: 'إدارة المخاطر العامة', featureKey: 'risk_assistant' },
  { id: 'credit', labelEn: 'Credit Risk', labelAr: 'مخاطر الائتمان', featureKey: 'credit_risk' },
  { id: 'operational', labelEn: 'Operational Risk', labelAr: 'المخاطر التشغيلية', featureKey: 'operational_risk' },
  { id: 'financial', labelEn: 'Financial Risk', labelAr: 'المخاطر المالية', featureKey: 'financial_risk' },
  { id: 'compliance', labelEn: 'Compliance Risk', labelAr: 'مخاطر الالتزام', featureKey: 'compliance' },
  { id: 'hr', labelEn: 'HR Risk', labelAr: 'مخاطر الموارد البشرية', featureKey: 'hr_risk' },
  { id: 'it', labelEn: 'IT Risk', labelAr: 'مخاطر تقنية المعلومات', featureKey: 'it_risk' },
  { id: 'treatment_audit', labelEn: 'Risk Treatment & Internal Audit', labelAr: 'معالجة المخاطر والتدقيق الداخلي', featureKey: 'risk_register' },
];

export function categoryToFeatureKey(category: FaqCategoryId): AiFeatureKey {
  return FAQ_CATEGORIES.find((c) => c.id === category)?.featureKey || 'risk_assistant';
}

export function createDefaultFaqItems(): FaqItem[] {
  const now = new Date().toISOString();
  const seed: Array<{ category: FaqCategoryId; en: string; ar: string }> = [
    // A. General Risk Management
    { category: 'general', en: 'What is the overall risk level of the institution?', ar: 'ما هو مستوى المخاطر الإجمالي للمؤسسة؟' },
    { category: 'general', en: "What are the institution's most critical risks?", ar: 'ما هي أخطر المخاطر التي تواجه المؤسسة حالياً؟' },
    { category: 'general', en: 'Which risks require immediate attention?', ar: 'ما هي المخاطر التي تتطلب اهتماماً فورياً؟' },
    { category: 'general', en: 'What is the current distribution of risks by severity?', ar: 'ما هو التوزيع الحالي للمخاطر حسب درجة الخطورة؟' },
    { category: 'general', en: 'What are the most significant changes in risk exposure?', ar: 'ما هي أبرز التغيرات في التعرض للمخاطر؟' },

    // B. Credit Risk
    { category: 'credit', en: 'What is the current PAR 30 ratio?', ar: 'ما هي نسبة المحفظة المعرضة للخطر PAR 30 الحالية؟' },
    { category: 'credit', en: 'What is the current PAR 90 ratio?', ar: 'ما هي نسبة المحفظة المعرضة للخطر PAR 90 الحالية؟' },
    { category: 'credit', en: 'Which branches have the highest credit risk?', ar: 'ما هي الفروع ذات أعلى مخاطر ائتمانية؟' },
    { category: 'credit', en: 'Which loan portfolios show increasing delinquency?', ar: 'أي محافظ قروض تُظهر ارتفاعاً في التعثر؟' },
    { category: 'credit', en: 'What are the main credit risk indicators exceeding their thresholds?', ar: 'ما هي مؤشرات مخاطر الائتمان التي تجاوزت حدودها؟' },
    { category: 'credit', en: 'How has the loan portfolio performed compared with previous periods?', ar: 'كيف كان أداء محفظة القروض مقارنة بالفترات السابقة؟' },

    // C. Operational Risk
    { category: 'operational', en: 'What are the most frequently reported operational incidents?', ar: 'ما هي الحوادث التشغيلية الأكثر تكراراً في التقارير؟' },
    { category: 'operational', en: 'Which branches have the highest operational risk?', ar: 'ما هي الفروع ذات أعلى مخاطر تشغيلية؟' },
    { category: 'operational', en: 'Which operational risks remain unresolved?', ar: 'ما هي المخاطر التشغيلية التي لا تزال دون معالجة؟' },
    { category: 'operational', en: 'Are there recurring operational control failures?', ar: 'هل توجد إخفاقات متكررة في الضوابط التشغيلية؟' },
    { category: 'operational', en: 'Which processes require improvement?', ar: 'ما هي العمليات التي تتطلب تحسيناً؟' },

    // D. Financial Risk
    { category: 'financial', en: 'What is the current liquidity risk level?', ar: 'ما هو مستوى مخاطر السيولة الحالي؟' },
    { category: 'financial', en: 'Are there significant budget variances?', ar: 'هل توجد انحرافات جوهرية في الموازنة؟' },
    { category: 'financial', en: 'What financial indicators have deteriorated?', ar: 'ما هي المؤشرات المالية التي تدهورت؟' },
    { category: 'financial', en: 'Which branches have unusual financial performance?', ar: 'ما هي الفروع ذات الأداء المالي غير المعتاد؟' },
    { category: 'financial', en: 'What are the major financial risks identified in the latest reporting period?', ar: 'ما هي أبرز المخاطر المالية المحددة في آخر فترة تقارير؟' },

    // E. Compliance Risk
    { category: 'compliance', en: 'Which compliance requirements are overdue?', ar: 'ما هي متطلبات الالتزام المتأخرة؟' },
    { category: 'compliance', en: 'Are there unresolved compliance issues?', ar: 'هل توجد قضايا التزام لم تُحل بعد؟' },
    { category: 'compliance', en: 'Which branches have outstanding compliance findings?', ar: 'ما هي الفروع التي لديها ملاحظات التزام قائمة؟' },
    { category: 'compliance', en: 'What compliance risks require management attention?', ar: 'ما هي مخاطر الالتزام التي تتطلب اهتمام الإدارة؟' },

    // F. HR Risk
    { category: 'hr', en: 'Are there significant employee turnover risks?', ar: 'هل توجد مخاطر جوهرية لدوران الموظفين؟' },
    { category: 'hr', en: 'Which departments have critical staffing gaps?', ar: 'ما هي الإدارات التي تعاني من فجوات توظيف حرجة؟' },
    { category: 'hr', en: 'Are there unusual absenteeism trends?', ar: 'هل توجد اتجاهات غير معتادة في الغياب؟' },
    { category: 'hr', en: 'What HR-related risks require attention?', ar: 'ما هي المخاطر المتعلقة بالموارد البشرية التي تتطلب اهتماماً؟' },

    // G. IT Risk
    { category: 'it', en: 'Are there unresolved IT incidents?', ar: 'هل توجد حوادث تقنية معلومات لم تُحل؟' },
    { category: 'it', en: 'What are the major technology-related risks?', ar: 'ما هي أبرز المخاطر المرتبطة بالتقنية؟' },
    { category: 'it', en: 'Are there recurring system availability issues?', ar: 'هل توجد مشكلات متكررة في توفر الأنظمة؟' },
    { category: 'it', en: 'Which IT controls require attention?', ar: 'ما هي ضوابط تقنية المعلومات التي تتطلب اهتماماً؟' },

    // H. Risk Treatment and Internal Audit
    { category: 'treatment_audit', en: 'Which corrective actions are overdue?', ar: 'ما هي الإجراءات التصحيحية المتأخرة؟' },
    { category: 'treatment_audit', en: 'Which critical risks have no treatment plan?', ar: 'ما هي المخاطر الحرجة التي ليس لها خطة معالجة؟' },
    { category: 'treatment_audit', en: 'Which controls have failed their latest assessment?', ar: 'ما هي الضوابط التي فشلت في أحدث تقييم لها؟' },
    { category: 'treatment_audit', en: 'What internal audit findings remain unresolved?', ar: 'ما هي ملاحظات التدقيق الداخلي التي لا تزال دون حل؟' },
  ];

  const orderByCat: Record<string, number> = {};
  return seed.map((item, idx) => {
    orderByCat[item.category] = (orderByCat[item.category] || 0) + 1;
    return {
      id: `FAQ-${item.category.toUpperCase()}-${String(orderByCat[item.category]).padStart(2, '0')}`,
      category: item.category,
      questionEn: item.en,
      questionAr: item.ar,
      featureKey: categoryToFeatureKey(item.category),
      active: true,
      displayOrder: idx + 1,
      isSystemDefault: true,
      createdAt: now,
      updatedAt: now,
      updatedBy: 'System',
    };
  });
}

// ---------- Question Classification (Never lets AI emit unrestricted queries) ----------
export function classifyQuestionModule(query: string, hintCategory?: FaqCategoryId): FaqCategoryId {
  if (hintCategory && FAQ_CATEGORIES.some((c) => c.id === hintCategory)) {
    // Allow explicit override if user writes a clearly domain-specific question
    const q = query.toLowerCase();
    const specificMatches: Array<[FaqCategoryId, RegExp]> = [
      ['credit', /\b(par ?1|par ?7|par ?30|par ?60|par ?90|loan|delinquen|overdue loan|borrower|portfolio|collection|repayment|credit)\b|ائتمان|قروض|قرض|تعثر|تحصيل|محفظة|سداد/i],
      ['compliance', /\b(kyc|aml|compliance|regulat|violation|policy|sanction|cft|gdpr|privacy law)\b|التزام|تنظيم|مخالف|غسل أموال|اعرف عميلك|لوائح/i],
      ['hr', /\b(turnover|staff|employee|hr|hris|payroll|absent|leave|hiring|retention)\b|موظف|موارد بشرية|دوران|غياب|رواتب|توظيف|إجاز/i],
      ['it', /\b(it risk|server|backup|lan|outage|network|cyber|ransomware|ups|downtime|system availability)\b|تقنية|خادم|نسخ احتياطي|شبكة|انقطاع|سيبراني|أنظمة/i],
      ['financial', /\b(liquidit|budget|variance|expense|revenue|cash|trial balance|debit|credit balance|surplus|financial)\b|سيولة|موازنة|انحراف|مصروف|إيراد|مالي|نقدية|ميزان/i],
      ['treatment_audit', /\b(audit finding|corrective action|treatment plan|control fail|failed control|remediation|internal audit|overdue action)\b|تدقيق|ملاحظات تدقيق|إجراء تصحيحي|خطة معالجة|فشل ضابط|ضوابط/i],
      ['operational', /\b(incident|vault|cash handling|voucher|operational|branch risk|process)\b|تشغيل|حادث|حوادث|خزينة|عمليات|صندوق/i],
    ];
    for (const [cat, re] of specificMatches) {
      if (re.test(q) && hintCategory === 'general') return cat;
    }
    return hintCategory;
  }

  const q = query.toLowerCase();
  if (/\b(par ?1|par ?7|par ?30|par ?60|par ?90|loan|delinquen|borrower|portfolio|collection|credit|repayment|restructur)\b|ائتمان|قروض|قرض|تعثر|تحصيل|محفظة|سداد/.test(q)) return 'credit';
  if (/\b(kyc|aml|compliance|regulat|violation|sanction)\b|التزام|تنظيم|مخالف|غسل أموال|اعرف عميلك/.test(q)) return 'compliance';
  if (/\b(turnover|staff|employee|hr|hris|payroll|absent|leave|hiring)\b|موظف|موارد بشرية|دوران|غياب|رواتب|توظيف/.test(q)) return 'hr';
  if (/\b(it |server|backup|lan|outage|network|cyber|ransomware|ups|downtime|availability|technology)\b|تقنية|خادم|نسخ احتياطي|شبكة|انقطاع|أنظمة|سيبراني/.test(q)) return 'it';
  if (/\b(liquidit|budget|variance|expense|revenue|cash balance|trial balance|financial|surplus)\b|سيولة|موازنة|انحراف|مصروف|إيراد|مالي|نقدية/.test(q)) return 'financial';
  if (/\b(audit|corrective|treatment|remediation|failed control|control assessment)\b|تدقيق|تصحيحية|معالجة|ضوابط/.test(q)) return 'treatment_audit';
  if (/\b(incident|vault|operational|voucher|cash handling|process)\b|تشغيل|حادث|حوادث|خزينة|عمليات/.test(q)) return 'operational';
  return 'general';
}

// Detect questions requesting data NOT tracked by the MeerSon platform
function detectUntrackedDataRequests(query: string, language: Language): string[] {
  const q = query.toLowerCase();
  const missing: string[] = [];
  if (/credit bureau|simah|fico|external credit score|سمة|التقرير الائتماني الخارجي/.test(q)) {
    missing.push(language === 'ar'
      ? 'بيانات مكاتب الائتمان الخارجية (مثل سمة) غير مرتبطة بالنظام حالياً.'
      : 'External credit bureau scores (e.g., SIMAH / FICO) are not imported or connected to this platform.');
  }
  if (/competitor|market share|industry benchmark|منافس|حصة سوقية|متوسط السوق/.test(q)) {
    missing.push(language === 'ar'
      ? 'بيانات المنافسين والمؤشرات السوقية الخارجية غير متوفرة في قاعدة بيانات النظام.'
      : 'External competitor benchmarks and market-share datasets are not available in this system.');
  }
  if (/live bank|real-time bank|iban|swift|حساب بنكي مباشر/.test(q)) {
    missing.push(language === 'ar'
      ? 'التدفق البنكي اللحظي غير متصل؛ تعتمد المؤشرات المالية على آخر دفعة محاسبية مستوردة.'
      : 'Live bank feed integration is not configured; financial metrics rely on the latest imported accounting batch.');
  }
  if (/interest rate forecast|inflation|gdp|macro|تضخم|نمو اقتصادي|سعر فائدة متوقع/.test(q)) {
    missing.push(language === 'ar'
      ? 'البيانات الاقتصادية الكلية الخارجية (التضخم، أسعار الفائدة المستقبلية) غير مستوردة.'
      : 'External macroeconomic datasets (inflation, interest-rate forecasts, GDP) are not stored in the platform.');
  }
  if (/salary of |individual salary|راتب الموظف|رواتب فردية/.test(q)) {
    missing.push(language === 'ar'
      ? 'الرواتب الفردية للموظفين محجوبة بموجب سياسة حماية البيانات؛ تتوفر الإجماليات المجمعة فقط.'
      : 'Individual employee salaries are withheld under the data minimization policy; only aggregated payroll summaries are exposed.');
  }
  if (/cyber ?attack log|firewall|siem|intrusion|جدار حماية|سجلات اختراق/.test(q)) {
    missing.push(language === 'ar'
      ? 'سجلات جدار الحماية وأنظمة SIEM التقنية غير متصلة حالياً.'
      : 'Live SIEM, firewall, and intrusion-detection logs are not integrated into this platform.');
  }
  return missing;
}

export interface AuthorizedContext {
  user: AppUser;
  role: UserRoleDef;
  branchScope: string;
  branchName: string;
  reportingPeriod: string;
  previousPeriod: string | null;
  authorizedScopeSummary: string;
  dataSources: string[];
  missingInformation: string[];
  risks: DatabaseState['risks'];
  incidents: DatabaseState['incidents'];
  actions: DatabaseState['actions'];
  controls: DatabaseState['controls'];
  compliance: DatabaseState['compliance'];
  auditFindings: DatabaseState['auditFindings'];
  kris: DatabaseState['kris'];
  continuityPlans: DatabaseState['continuityPlans'];
  creditMetrics: ReturnType<typeof calculateCreditMetrics>;
  prevCreditMetrics: ReturnType<typeof calculateCreditMetrics> | null;
  financialMetrics: ReturnType<typeof calculateFinancialMetrics>;
  hrMetrics: ReturnType<typeof calculateHrMetrics>;
  canSeePayrollTotals: boolean;
}

export function retrieveAuthorizedContext(params: {
  state: DatabaseState;
  user: AppUser;
  role: UserRoleDef;
  requestedPeriod?: string;
  query: string;
  language: Language;
}): AuthorizedContext {
  const { state, user, role, requestedPeriod, query, language } = params;
  const isAllBranches = user.branchScope === 'ALL' || role.permissions.includes('ALL') || role.permissions.includes('VIEW_ALL');
  const branchObj = state.branches.find((b) => b.id === user.branchScope);
  const branchName = isAllBranches ? 'All Branches' : branchObj?.name || user.branchScope;

  const periods = Array.from(new Set(state.loans.map((l) => l.lineage.reportingPeriod))).sort();
  const reportingPeriod = requestedPeriod && periods.includes(requestedPeriod)
    ? requestedPeriod
    : periods[periods.length - 1] || '2026-12';
  const periodIdx = periods.indexOf(reportingPeriod);
  const previousPeriod = periodIdx > 0 ? periods[periodIdx - 1] : null;

  const branchMatches = (branchId?: string, branchText?: string) => {
    if (isAllBranches) return true;
    if (branchId && branchId === user.branchScope) return true;
    if (branchText && branchObj && branchText.toLowerCase() === branchObj.name.toLowerCase()) return true;
    return false;
  };

  const risks = state.risks.filter((r) => branchMatches(r.branchId));
  const incidents = state.incidents.filter((i) => branchMatches(i.branchId));
  const actions = state.actions.filter((a) => branchMatches(a.branchId));
  const auditFindings = state.auditFindings.filter((f) => branchMatches(f.branchId));
  const continuityPlans = state.continuityPlans.filter((b) => branchMatches(b.branchId));

  // Controls are linked to risks/departments; filter by linked risk if branch-restricted
  const allowedRiskIds = new Set(risks.map((r) => r.id));
  const controls = isAllBranches
    ? state.controls
    : state.controls.filter((c) => allowedRiskIds.has(c.relatedRiskId));

  // Compliance items are institution-wide policies; Branch Manager sees active read-only summary
  const compliance = state.compliance.filter((c) => c.active);

  const periodLoans = state.loans.filter((l) => l.lineage.reportingPeriod === reportingPeriod && branchMatches(undefined, l.branch));
  const prevLoans = previousPeriod
    ? state.loans.filter((l) => l.lineage.reportingPeriod === previousPeriod && branchMatches(undefined, l.branch))
    : [];

  const periodAccountingAll = state.accounting.filter((a) => a.lineage.reportingPeriod === reportingPeriod);
  const periodAccountingSource = periodAccountingAll.length > 0 ? periodAccountingAll : state.accounting;
  const periodAccounting = periodAccountingSource.filter((a) => branchMatches(undefined, a.branch));

  const periodEmployeesAll = state.employees.filter((e) => e.lineage.reportingPeriod === reportingPeriod);
  const periodEmployeesSource = periodEmployeesAll.length > 0 ? periodEmployeesAll : state.employees;
  const periodEmployees = periodEmployeesSource.filter((e) => branchMatches(undefined, e.branch));

  const creditMetrics = calculateCreditMetrics(periodLoans, reportingPeriod, state.settings);
  const prevCreditMetrics = prevLoans.length > 0 ? calculateCreditMetrics(prevLoans, previousPeriod!, state.settings) : null;
  const financialMetrics = calculateFinancialMetrics(periodAccounting, reportingPeriod);
  const hrMetrics = calculateHrMetrics(periodEmployees, reportingPeriod);

  const canSeePayrollTotals =
    role.permissions.includes('ALL') ||
    role.permissions.includes('VIEW_ALL') ||
    role.id === 'R-CRO' ||
    role.id === 'R-SUPER';

  const missingInformation = detectUntrackedDataRequests(query, language);
  if (periodLoans.length === 0) {
    missingInformation.push(
      language === 'ar'
        ? `لا توجد بيانات قروض مستوردة ضمن نطاق صلاحياتك للفترة ${reportingPeriod}.`
        : `No loan portfolio records are imported within your authorized scope for period ${reportingPeriod}.`
    );
  }
  if (periodAccounting.length === 0) {
    missingInformation.push(
      language === 'ar'
        ? `لا توجد بيانات محاسبية ضمن نطاق صلاحياتك للفترة ${reportingPeriod}.`
        : `No accounting records match your authorized branch scope (${branchName}) for period ${reportingPeriod}.`
    );
  }
  if (periodEmployees.length === 0) {
    missingInformation.push(
      language === 'ar'
        ? `لا توجد سجلات موارد بشرية ضمن نطاق صلاحياتك للفترة ${reportingPeriod}.`
        : `No HRIS employee records match your authorized branch scope (${branchName}) for period ${reportingPeriod}.`
    );
  }

  const dataSources = [
    `Risk Register (${risks.length} authorized records)`,
    `Loan Portfolio (${reportingPeriod}, ${periodLoans.length} records)`,
    `Accounting Summary (${periodAccounting.length} records)`,
    `HRIS Records (${periodEmployees.length} records)`,
    `Incidents (${incidents.length}) · Controls (${controls.length}) · Audit Findings (${auditFindings.length})`,
  ];

  const authorizedScopeSummary = isAllBranches
    ? `${role.name} · All Branches (${user.name})`
    : `${role.name} · Restricted to ${branchName} (${user.name})`;

  return {
    user,
    role,
    branchScope: isAllBranches ? 'ALL' : user.branchScope,
    branchName,
    reportingPeriod,
    previousPeriod,
    authorizedScopeSummary,
    dataSources,
    missingInformation,
    risks,
    incidents,
    actions,
    controls,
    compliance,
    auditFindings,
    kris: state.kris,
    continuityPlans,
    creditMetrics,
    prevCreditMetrics,
    financialMetrics,
    hrMetrics,
    canSeePayrollTotals,
  };
}

// ---------- Deterministic Offline FAQ & Fallback Guidance Builder (Zero API) ----------
export function buildDeterministicGuidance(params: {
  ctx: AuthorizedContext;
  category: FaqCategoryId;
  query: string;
  language: Language;
  state: DatabaseState;
}): StructuredAiAnswer {
  const { ctx, category, language, state } = params;
  const isAr = language === 'ar';
  const calcDate = new Date().toISOString().slice(0, 10);
  const currency = state.settings.currency || 'IQD';
  const rate = state.settings.usdToIqdRate || 1310;
  const fmtMoney = (baseUsd: number) => {
    const usd = `USD ${Math.round(baseUsd).toLocaleString('en-US')}`;
    const iqd = `IQD ${Math.round(baseUsd * rate).toLocaleString('en-US')}`;
    return currency === 'USD' ? `${usd} (${iqd})` : `${iqd} (${usd})`;
  };

  const verifiedFacts: string[] = [];
  const historicalComparisons: string[] = [];
  const analyticalInterpretations: string[] = [];
  const predictionsAndEstimates: string[] = [];
  const recommendedActions: string[] = [];
  const supportingRecords: SupportingRecordRow[] = [];
  let relevantIndicator = '';
  let riskSeverity: RiskLevel | 'Normal' = 'Normal';

  const branchNameById = (id: string) => state.branches.find((b) => b.id === id)?.name || id;
  const criticalRisks = ctx.risks.filter((r) => r.residualLevel === 'Critical');
  const highRisks = ctx.risks.filter((r) => r.residualLevel === 'High');
  const overdueActions = ctx.actions.filter((a) => a.status === 'Overdue');
  const failedControls = ctx.controls.filter((c) => c.testResult === 'Fail' || c.effectiveness === 'Ineffective');
  const openFindings = ctx.auditFindings.filter((f) => f.status !== 'Closed');

  if (category === 'general') {
    const modCount = ctx.risks.filter((r) => r.residualLevel === 'Moderate').length;
    const lowCount = ctx.risks.filter((r) => r.residualLevel === 'Low').length;
    const overall: RiskLevel =
      criticalRisks.length > 0 ? 'Critical' : highRisks.length > 0 ? 'High' : modCount > 0 ? 'Moderate' : 'Low';
    riskSeverity = overall;
    relevantIndicator = `Enterprise Residual Risk (${overall})`;

    verifiedFacts.push(
      isAr
        ? `إجمالي المخاطر ضمن نطاقك: ${ctx.risks.length} (حرجة: ${criticalRisks.length}، عالية: ${highRisks.length}، متوسطة: ${modCount}، منخفضة: ${lowCount}).`
        : `Authorized Risk Register total: ${ctx.risks.length} risks (Critical: ${criticalRisks.length}, High: ${highRisks.length}, Moderate: ${modCount}, Low: ${lowCount}).`,
      isAr
        ? `إجراءات المعالجة المتأخرة: ${overdueActions.length} · الحوادث المفتوحة: ${ctx.incidents.filter((i) => i.status !== 'Closed').length} · ملاحظات التدقيق المفتوحة: ${openFindings.length}.`
        : `Overdue corrective actions: ${overdueActions.length} · Open incidents: ${ctx.incidents.filter((i) => i.status !== 'Closed').length} · Open audit findings: ${openFindings.length}.`,
      isAr
        ? `نسبة PAR 30 المحسوبة للفترة ${ctx.reportingPeriod}: ${ctx.creditMetrics.par30.ratio}% (الحد الأقصى ${state.settings.parThresholds.par30Max}%).`
        : `Calculated PAR 30 for ${ctx.reportingPeriod}: ${ctx.creditMetrics.par30.ratio}% (policy threshold: ${state.settings.parThresholds.par30Max}%).`
    );

    if (ctx.prevCreditMetrics) {
      const diff = Number((ctx.creditMetrics.par30.ratio - ctx.prevCreditMetrics.par30.ratio).toFixed(2));
      historicalComparisons.push(
        isAr
          ? `تغير PAR 30 عن الفترة السابقة (${ctx.previousPeriod}): ${diff >= 0 ? '+' : ''}${diff} نقطة مئوية (من ${ctx.prevCreditMetrics.par30.ratio}% إلى ${ctx.creditMetrics.par30.ratio}%).`
          : `PAR 30 shifted by ${diff >= 0 ? '+' : ''}${diff} pp vs ${ctx.previousPeriod} (${ctx.prevCreditMetrics.par30.ratio}% → ${ctx.creditMetrics.par30.ratio}%).`
      );
    }

    analyticalInterpretations.push(
      isAr
        ? `تتركز المخاطر المرتفعة في محفظة الائتمان وضوابط الفروع النقدية، مما يرفع مستوى المخاطر الإجمالي إلى (${overall}).`
        : `Overall exposure is classified as ${overall}, driven primarily by top residual risks in credit delinquency, vault controls, and pending remediation.`
    );
    predictionsAndEstimates.push(
      isAr
        ? `تقدير تشغيلي: في حال عدم إغلاق الإجراءات المتأخرة (${overdueActions.length}) قد ترتفع نسبة التعثر خلال الربع القادم.`
        : `Estimate (rule-based): Unresolved overdue actions (${overdueActions.length}) increase likelihood of persistent above-appetite exposure next quarter.`
    );
    recommendedActions.push(
      isAr
        ? 'مراجعة المخاطر الحرجة والعالية فوراً في لجنة المخاطر مع تحديد مواعيد إغلاق إلزامية للإجراءات المتأخرة.'
        : 'Escalate Critical/High residual risks to the Risk Committee and lock revised deadlines for overdue treatment plans.'
    );
    [...ctx.risks]
      .sort((a, b) => b.residualScore - a.residualScore)
      .slice(0, 6)
      .forEach((r) => {
        supportingRecords.push({
          refId: r.id,
          label: `${r.title} (${branchNameById(r.branchId)})`,
          value: `Residual ${r.residualScore} (${r.residualLevel}) · ${r.status}`,
          severity: r.residualLevel,
        });
      });
  } else if (category === 'credit') {
    const cm = ctx.creditMetrics;
    const breached = cm.par30.ratio > state.settings.parThresholds.par30Max || cm.par90.ratio > state.settings.parThresholds.par90Max;
    riskSeverity = cm.par30.ratio > state.settings.parThresholds.par30Max * 1.5 ? 'Critical' : breached ? 'High' : 'Low';
    relevantIndicator = `PAR 30: ${cm.par30.ratio}% · PAR 90: ${cm.par90.ratio}%`;

    verifiedFacts.push(
      isAr
        ? `PAR 30 للفترة ${ctx.reportingPeriod}: ${cm.par30.ratio}% (${cm.par30.count} قرض، ${fmtMoney(cm.par30.amount)}). الحد الأقصى: ${state.settings.parThresholds.par30Max}%.`
        : `PAR 30 (${ctx.reportingPeriod}): ${cm.par30.ratio}% (${cm.par30.count} loans, ${fmtMoney(cm.par30.amount)}). Threshold: ${state.settings.parThresholds.par30Max}%.`,
      isAr
        ? `PAR 90: ${cm.par90.ratio}% (الحد ${state.settings.parThresholds.par90Max}%) · نسبة التحصيل: ${cm.collectionRate}% · إجمالي التعرض: ${fmtMoney(cm.totalExposure)}.`
        : `PAR 90: ${cm.par90.ratio}% (threshold ${state.settings.parThresholds.par90Max}%) · Collection Rate: ${cm.collectionRate}% · Total Exposure: ${fmtMoney(cm.totalExposure)}.`
    );

    const worstBranches = [...cm.branchBreakdown].sort((a, b) => b.par30Ratio - a.par30Ratio);
    if (worstBranches[0]) {
      verifiedFacts.push(
        isAr
          ? `أعلى فرع في مخاطر الائتمان: ${worstBranches[0].branch} بنسبة PAR 30 تبلغ ${worstBranches[0].par30Ratio}%.`
          : `Highest credit-risk branch: ${worstBranches[0].branch} at ${worstBranches[0].par30Ratio}% PAR 30.`
      );
    }

    if (ctx.prevCreditMetrics) {
      const p30Delta = Number((cm.par30.ratio - ctx.prevCreditMetrics.par30.ratio).toFixed(2));
      const p90Delta = Number((cm.par90.ratio - ctx.prevCreditMetrics.par90.ratio).toFixed(2));
      const colDelta = Number((cm.collectionRate - ctx.prevCreditMetrics.collectionRate).toFixed(2));
      historicalComparisons.push(
        isAr
          ? `مقارنة مع ${ctx.previousPeriod}: PAR 30 (${p30Delta >= 0 ? '+' : ''}${p30Delta} pp)، PAR 90 (${p90Delta >= 0 ? '+' : ''}${p90Delta} pp)، التحصيل (${colDelta >= 0 ? '+' : ''}${colDelta} pp).`
          : `vs ${ctx.previousPeriod}: PAR 30 (${p30Delta >= 0 ? '+' : ''}${p30Delta} pp), PAR 90 (${p90Delta >= 0 ? '+' : ''}${p90Delta} pp), Collection Rate (${colDelta >= 0 ? '+' : ''}${colDelta} pp).`
      );
    }

    const breachedKris = [
      cm.par1.ratio > state.settings.parThresholds.par1Max ? `PAR 1 (${cm.par1.ratio}% > ${state.settings.parThresholds.par1Max}%)` : '',
      cm.par7.ratio > state.settings.parThresholds.par7Max ? `PAR 7 (${cm.par7.ratio}% > ${state.settings.parThresholds.par7Max}%)` : '',
      cm.par30.ratio > state.settings.parThresholds.par30Max ? `PAR 30 (${cm.par30.ratio}% > ${state.settings.parThresholds.par30Max}%)` : '',
      cm.par60.ratio > state.settings.parThresholds.par60Max ? `PAR 60 (${cm.par60.ratio}% > ${state.settings.parThresholds.par60Max}%)` : '',
      cm.par90.ratio > state.settings.parThresholds.par90Max ? `PAR 90 (${cm.par90.ratio}% > ${state.settings.parThresholds.par90Max}%)` : '',
    ].filter(Boolean);

    analyticalInterpretations.push(
      breachedKris.length > 0
        ? isAr
          ? `تجاوزت المؤشرات التالية الحدود المعتمدة: ${breachedKris.join(' · ')}.`
          : `Threshold breaches detected in: ${breachedKris.join(' · ')}.`
        : isAr
          ? 'جميع مؤشرات PAR ضمن الحدود المعتمدة.'
          : 'All PAR indicators are currently within approved policy thresholds.'
    );
    predictionsAndEstimates.push(
      isAr
        ? `في حال استمرار وتيرة التأخير الحالية قد تنتقل القروض المتأخرة 60+ يوماً (${cm.par60.count}) إلى شريحة 90+ يوماً الشهر المقبل.`
        : `Estimate (deterministic projection): Existing 60+ DPD loans (${cm.par60.count}) may roll into PAR 90 next cycle without early restructuring or field recovery.`
    );
    recommendedActions.push(
      isAr
        ? 'تكثيف المتابعة الميدانية في الفروع الأعلى تعثراً وفرض التحقق المزدوج من الدخل قبل صرف القروض الجديدة.'
        : 'Focus field recovery on highest-PAR branches, freeze informal grace extensions, and tighten pre-disbursement cashflow checks.'
    );

    worstBranches.slice(0, 5).forEach((b) => {
      supportingRecords.push({
        label: `Branch: ${b.branch}`,
        value: `PAR 30: ${b.par30Ratio}% · Exposure: ${fmtMoney(b.outstanding)} · Coll: ${b.collectionRate}%`,
        severity: b.par30Ratio > state.settings.parThresholds.par30Max ? 'High' : 'Info',
      });
    });
  } else if (category === 'operational') {
    const opRisks = ctx.risks.filter((r) => r.category === 'Operational' || r.category === 'Business Continuity');
    const opInc = ctx.incidents.filter((i) => i.category === 'Operational');
    const openOpInc = opInc.filter((i) => i.status !== 'Closed');
    const totalLoss = opInc.reduce((acc, i) => acc + (i.financialImpact || 0), 0);
    riskSeverity = opRisks.some((r) => r.residualLevel === 'Critical') ? 'Critical' : openOpInc.length > 0 ? 'High' : 'Moderate';
    relevantIndicator = `Open Operational Incidents: ${openOpInc.length}`;

    verifiedFacts.push(
      isAr
        ? `المخاطر التشغيلية المسجلة: ${opRisks.length} · الحوادث التشغيلية المفتوحة: ${openOpInc.length} · إجمالي الأثر المالي: ${fmtMoney(totalLoss)}.`
        : `Registered operational risks: ${opRisks.length} · Open operational incidents: ${openOpInc.length} · Financial loss impact: ${fmtMoney(totalLoss)}.`
    );
    if (failedControls.length > 0) {
      verifiedFacts.push(
        isAr
          ? `الضوابط التي سجلت فشلاً أو عدم فعالية: ${failedControls.map((c) => `${c.id} (${c.name})`).join('، ')}.`
          : `Failed / ineffective controls: ${failedControls.map((c) => `${c.id} (${c.name})`).join(', ')}.`
      );
    }
    analyticalInterpretations.push(
      isAr
        ? 'تكرار فروقات النقدية وأذونات الصرف يشير إلى ضعف الرقابة الثنائية اليدوية في بعض الفروع.'
        : 'Recurring cash-handling and voucher incidents indicate reliance on manual single-custody overrides during peak periods.'
    );
    recommendedActions.push(
      isAr
        ? 'تطبيق سجل عدّ نقدي رقمي بتوقيع مزدوج وجرد مفاجئ شهرياً من المقر الرئيسي.'
        : 'Enforce tamper-evident digital dual-custody cash counts and monthly unannounced vault audits.'
    );
    opInc.forEach((i) => {
      supportingRecords.push({
        refId: i.id,
        label: `${i.title} (${branchNameById(i.branchId)})`,
        value: `${i.status} · Impact: ${fmtMoney(i.financialImpact)}`,
        severity: i.severity,
      });
    });
  } else if (category === 'financial') {
    const fm = ctx.financialMetrics;
    const highVar = Math.abs(fm.budgetVariancePct) > 10;
    riskSeverity = fm.liquidityRatio < 1.2 ? 'Critical' : highVar ? 'High' : 'Moderate';
    relevantIndicator = `Liquidity: ${fm.liquidityRatio.toFixed(2)}x · Budget Var: ${fm.budgetVariancePct}%`;

    verifiedFacts.push(
      isAr
        ? `نسبة السيولة: ${fm.liquidityRatio.toFixed(2)}x · الإيرادات: ${fmtMoney(fm.totalRevenue)} · المصروفات: ${fmtMoney(fm.totalExpenses)}.`
        : `Liquidity Ratio: ${fm.liquidityRatio.toFixed(2)}x · Revenue: ${fmtMoney(fm.totalRevenue)} · Expenses: ${fmtMoney(fm.totalExpenses)}.`,
      isAr
        ? `صافي الفائض: ${fmtMoney(fm.netSurplus)} · انحراف الموازنة: ${fm.budgetVariancePct}% (${fmtMoney(fm.budgetVarianceAmount)}).`
        : `Net Surplus: ${fmtMoney(fm.netSurplus)} · Budget Variance: ${fm.budgetVariancePct}% (${fmtMoney(fm.budgetVarianceAmount)}).`,
      isAr
        ? `فرق ميزان المراجعة: ${fmtMoney(fm.trialBalanceDifference)}.`
        : `Trial Balance Difference: ${fmtMoney(fm.trialBalanceDifference)}.`
    );
    analyticalInterpretations.push(
      highVar
        ? isAr
          ? 'انحراف الموازنة يتجاوز هامش ±10% ويحتاج مراجعة فورية لبنود المصروفات التشغيلية.'
          : 'Budget variance exceeds the ±10% governance tolerance band and requires line-item CFO review.'
        : isAr
          ? 'الوضع المالي والسيولة ضمن النطاقات المستقرة حالياً.'
          : 'Overall financial liquidity and variance metrics sit within monitored operating tolerances.'
    );
    recommendedActions.push(
      isAr
        ? 'تحديث التوقعات المالية الشهرية وفرض موافقة مسبقة لأي مصروفات رأسمالية غير مخطط لها.'
        : 'Institute rolling monthly re-forecasts and pre-commitment approval gates for discretionary branch expenses.'
    );
    fm.branchFinancials.forEach((b) => {
      supportingRecords.push({
        label: `Branch Financials: ${b.branch}`,
        value: `Rev ${fmtMoney(b.revenue)} · Exp ${fmtMoney(b.expenses)} · Var ${b.variancePct}%`,
        severity: Math.abs(b.variancePct) > 10 ? 'Warning' : 'Info',
      });
    });
  } else if (category === 'compliance') {
    const nonComp = ctx.compliance.filter((c) => c.status !== 'Compliant');
    const compRisks = ctx.risks.filter((r) => r.category === 'Compliance');
    const compFindings = ctx.auditFindings.filter((f) => f.relatedRiskId && compRisks.some((r) => r.id === f.relatedRiskId));
    riskSeverity = nonComp.some((c) => c.status === 'Non-Compliant') ? 'Critical' : nonComp.length > 0 ? 'High' : 'Low';
    relevantIndicator = `Open Compliance Gaps: ${nonComp.length}`;

    verifiedFacts.push(
      isAr
        ? `متطلبات الالتزام النشطة: ${ctx.compliance.length} · غير ممتثلة/قيد المراجعة: ${nonComp.length}.`
        : `Active compliance requirements: ${ctx.compliance.length} · Partially compliant / pending / non-compliant: ${nonComp.length}.`,
      isAr
        ? `مخاطر الالتزام المسجلة: ${compRisks.length} · ملاحظات التدقيق المرتبطة: ${compFindings.length}.`
        : `Compliance risks in scope: ${compRisks.length} · Related audit findings: ${compFindings.length}.`
    );
    analyticalInterpretations.push(
      isAr
        ? 'استكمال ملفات اعرف عميلك (KYC) وتحديث سجلات حماية البيانات يمثلان أعلى أولوية تنظيمية.'
        : 'Completing retroactive KYC/beneficial-owner attestations and annual data-protection recertification are the highest regulatory priorities.'
    );
    recommendedActions.push(
      isAr
        ? 'ربط صرف القروض الجديدة بقائمة تحقق إلزامية لمستندات KYC وتعيين مالك تنفيذي لكل مخالفة.'
        : 'Mandate pre-disbursement KYC checklist sign-off and track remediation milestones weekly until 100% closure.'
    );
    ctx.compliance.forEach((c) => {
      supportingRecords.push({
        refId: c.reference,
        label: `${c.title} (${c.framework})`,
        value: `${c.status} · Violations: ${c.violationsCount} · Due: ${c.deadline}`,
        severity: c.status === 'Non-Compliant' ? 'Critical' : c.status === 'Compliant' ? 'Info' : 'Warning',
      });
    });
  } else if (category === 'hr') {
    const hm = ctx.hrMetrics;
    const hrRisks = ctx.risks.filter((r) => r.category === 'Human Resources');
    riskSeverity = hm.turnoverRatePct > 12 ? 'High' : hrRisks.length > 0 ? 'Moderate' : 'Low';
    relevantIndicator = `Turnover: ${hm.turnoverRatePct}% · Absence: ${hm.absenceRatePct}%`;

    verifiedFacts.push(
      isAr
        ? `إجمالي الموظفين ضمن نطاقك: ${hm.totalEmployees} (نشط: ${hm.activeEmployees}، غير نشط: ${hm.inactiveEmployees}).`
        : `Employees in authorized scope: ${hm.totalEmployees} (Active: ${hm.activeEmployees}, Inactive: ${hm.inactiveEmployees}).`,
      isAr
        ? `معدل الدوران: ${hm.turnoverRatePct}% · معدل الغياب: ${hm.absenceRatePct}%.`
        : `Turnover ratio: ${hm.turnoverRatePct}% · Absence rate: ${hm.absenceRatePct}%.`
    );
    if (ctx.canSeePayrollTotals) {
      verifiedFacts.push(
        isAr
          ? `إجمالي الرواتب الشهرية المجمّعة: ${fmtMoney(hm.totalPayroll)}.`
          : `Aggregated monthly payroll total: ${fmtMoney(hm.totalPayroll)} (role-authorized aggregate only).`
      );
    } else {
      ctx.missingInformation.push(
        isAr
          ? 'إجمالي الرواتب محجوب لصلاحيات دورك الحالي (مدير فرع).'
          : 'Payroll financial totals are restricted for your current role (Branch Manager).'
      );
    }
    analyticalInterpretations.push(
      isAr
        ? 'ارتفاع دوران مسؤولي القروض يؤثر مباشرة على استمرارية متابعة المحفظة ومعدلات التحصيل.'
        : 'Loan officer turnover increases handover friction and directly correlates with rising early-stage delinquency.'
    );
    recommendedActions.push(
      isAr
        ? 'مراجعة حوافز الاستبقاء والتدريب المتقاطع للوظائف الميدانية الحرجة.'
        : 'Implement retention reviews and cross-training coverage plans for high-risk loan officer territories.'
    );
    hm.branchStaffing.forEach((b) => {
      supportingRecords.push({
        label: `Branch Staffing: ${b.branch}`,
        value: `Headcount: ${b.headcount} (${b.active} active) · Absences: ${b.absences}`,
        severity: b.absences > 5 ? 'Warning' : 'Info',
      });
    });
  } else if (category === 'it') {
    const itRisks = ctx.risks.filter((r) => r.category === 'IT');
    const itInc = ctx.incidents.filter((i) => i.category === 'IT');
    const openItInc = itInc.filter((i) => i.status !== 'Closed');
    riskSeverity = itRisks.some((r) => r.residualLevel === 'Critical') ? 'Critical' : openItInc.length > 0 ? 'Moderate' : 'Low';
    relevantIndicator = `Open IT Incidents: ${openItInc.length}`;

    verifiedFacts.push(
      isAr
        ? `مخاطر تقنية المعلومات المسجلة: ${itRisks.length} · الحوادث التقنية المفتوحة: ${openItInc.length}.`
        : `IT risks in scope: ${itRisks.length} · Open IT incidents: ${openItInc.length}.`,
      isAr
        ? `خطط استمرارية الأعمال الحرجة (BCP): ${ctx.continuityPlans.length}.`
        : `Business continuity plans tracked: ${ctx.continuityPlans.length}.`
    );
    analyticalInterpretations.push(
      isAr
        ? 'تشير نتائج تمارين التعافي من الكوارث والحوادث المسجلة إلى الحاجة لأتمتة اختبار النسخ الاحتياطي وتحديث وحدات UPS.'
        : 'Disaster-recovery drills and logged outages highlight manual backup verification and branch UPS resilience as primary IT gaps.'
    );
    recommendedActions.push(
      isAr
        ? 'جدولة اختبارات استعادة تلقائية شهرية واستبدال بطاريات UPS القديمة في الفروع.'
        : 'Automate monthly backup restore checks and prioritize UPS/failover ISP upgrades for critical branches.'
    );
    [...itInc.map((i) => ({
      refId: i.id,
      label: `IT Incident: ${i.title}`,
      value: `${i.status} · Date: ${i.date}`,
      severity: i.severity,
    })), ...itRisks.map((r) => ({
      refId: r.id,
      label: `IT Risk: ${r.title}`,
      value: `Residual ${r.residualScore} (${r.residualLevel}) · ${r.status}`,
      severity: r.residualLevel,
    }))].forEach((row) => supportingRecords.push(row));
  } else {
    // treatment_audit
    const noPlanCritical = ctx.risks.filter(
      (r) => (r.residualLevel === 'Critical' || r.residualLevel === 'High') && r.linkedActionIds.length === 0
    );
    riskSeverity = overdueActions.length > 0 || failedControls.length > 0 ? 'High' : 'Moderate';
    relevantIndicator = `Overdue Actions: ${overdueActions.length} · Failed Controls: ${failedControls.length}`;

    verifiedFacts.push(
      isAr
        ? `إجراءات تصحيحية متأخرة: ${overdueActions.length} من أصل ${ctx.actions.length}.`
        : `Overdue corrective actions: ${overdueActions.length} of ${ctx.actions.length} tracked plans.`,
      isAr
        ? `مخاطر حرجة/عالية بدون خطة معالجة مرتبطة: ${noPlanCritical.length}.`
        : `Critical/High risks lacking a linked treatment plan: ${noPlanCritical.length}.`,
      isAr
        ? `ضوابط فاشلة/غير فعالة: ${failedControls.length} · ملاحظات تدقيق مفتوحة: ${openFindings.length}.`
        : `Failed / ineffective controls: ${failedControls.length} · Open internal audit findings: ${openFindings.length}.`
    );
    analyticalInterpretations.push(
      isAr
        ? 'تراكم الإجراءات المتأخرة وملاحظات التدقيق الحرجة يُبقي المخاطر المتبقية فوق مستوى تقبّل المخاطر.'
        : 'Overdue critical actions and failed control tests leave residual exposures above the approved risk appetite.'
    );
    recommendedActions.push(
      isAr
        ? 'تصعيد الإجراءات المتأخرة والضوابط الفاشلة فوراً لمراجعة التدقيق الداخلي وتعيين خطط معالجة للمخاطر غير المغطاة.'
        : 'Escalate overdue actions and failed controls to Internal Audit verification and attach treatment plans to uncovered high risks.'
    );
    overdueActions.forEach((a) => {
      supportingRecords.push({
        refId: a.id,
        label: `Action (${a.riskId}): ${a.description}`,
        value: `Overdue (Due ${a.dueDate}) · ${a.completionPct}% complete`,
        severity: a.priority === 'Critical' ? 'Critical' : 'High',
      });
    });
    failedControls.forEach((c) => {
      supportingRecords.push({
        refId: c.id,
        label: `Failed Control: ${c.name}`,
        value: `${c.testResult} · Effectiveness: ${c.effectiveness}`,
        severity: 'High',
      });
    });
    openFindings.forEach((f) => {
      supportingRecords.push({
        refId: f.id,
        label: `Audit Finding: ${f.title}`,
        value: `${f.status} · Due: ${f.deadline}`,
        severity: f.severity,
      });
    });
  }

  return {
    verifiedFacts,
    historicalComparisons,
    analyticalInterpretations,
    predictionsAndEstimates,
    recommendedActions,
    missingInformation: ctx.missingInformation,
    supportingRecords: supportingRecords.slice(0, 12),
    dataSources: ctx.dataSources,
    reportingPeriod: ctx.reportingPeriod,
    calculationDate: calcDate,
    relevantIndicator,
    riskSeverity,
  };
}

function rolloverUsageIfNeeded(usage: AiUsageCounters) {
  const nowPeriod = new Date().toISOString().slice(0, 7);
  const nowDay = new Date().toISOString().slice(0, 10);
  if (usage.period !== nowPeriod) {
    usage.period = nowPeriod;
    usage.monthlyRequests = 0;
    usage.successfulRequests = 0;
    usage.failedRequests = 0;
    usage.inputTokens = 0;
    usage.outputTokens = 0;
    usage.estimatedCostUsd = 0;
    usage.providerReportedUsageCount = 0;
    usage.alertsTriggered = [];
  }
  if (usage.dayKey !== nowDay) {
    usage.dayKey = nowDay;
    usage.dailyRequests = 0;
  }
}

function safeParseAiJson(raw: string): Partial<StructuredAiAnswer> | null {
  try {
    const cleaned = raw.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object') return parsed as Partial<StructuredAiAnswer>;
  } catch {
    // Fallback to plain text parsing below
  }
  return null;
}

export async function runAssistantQuery(params: {
  state: DatabaseState;
  saveDb: () => void;
  addAiAudit: (entry: Omit<DatabaseState['aiAuditLogs'][0], 'id' | 'timestamp'>) => void;
  user: AppUser;
  role: UserRoleDef;
  query: string;
  language: Language;
  category?: FaqCategoryId;
  faqId?: string;
  useOfflineOnly?: boolean;
  requestedPeriod?: string;
}): Promise<AiConversationMessage> {
  const { state, saveDb, addAiAudit, user, role, query, language, faqId, useOfflineOnly, requestedPeriod } = params;
  const resolvedCategory = classifyQuestionModule(query, params.category);
  const featureKey = categoryToFeatureKey(resolvedCategory);

  const ctx = retrieveAuthorizedContext({
    state,
    user,
    role,
    requestedPeriod,
    query,
    language,
  });

  // Always compute verified deterministic baseline first (never loses accuracy or fabricates data!)
  const deterministic = buildDeterministicGuidance({
    ctx,
    category: resolvedCategory,
    query,
    language,
    state,
  });

  const makeOfflineReply = (
    mode: AiConversationMessage['mode'],
    noteText: string,
    errorMessage?: string
  ): AiConversationMessage => ({
    id: `MSG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    role: 'assistant',
    timestamp: new Date().toISOString(),
    text: noteText,
    language,
    category: resolvedCategory,
    featureKey,
    faqId,
    isOfflineGuidance: true,
    model: mode === 'offline_guidance' ? 'deterministic-engine-a' : mode,
    tokenUsageSource: 'unavailable',
    mode,
    errorMessage,
    authorizedScopeSummary: ctx.authorizedScopeSummary,
    structured: deterministic,
  });

  if (useOfflineOnly) {
    return makeOfflineReply(
      'offline_guidance',
      language === 'ar'
        ? 'إجابة فورية مستخرجة مباشرة من البيانات المحسوبة والمصرح بها (دون استدعاء واجهة الذكاء الاصطناعي الخارجية).'
        : 'Verified answer generated directly from authorized Engine A/B records (zero AI API call used).'
    );
  }

  // Gate against AI Subscription & Provider Management
  const sub: AiSubscriptionSettings = state.aiSubscription;
  const usage: AiUsageCounters = state.aiUsage;
  rolloverUsageIfNeeded(usage);

  if (!sub.aiEnabled || !state.settings.aiEnabled || sub.operatingMode === 'disabled') {
    return makeOfflineReply(
      'disabled_or_unavailable',
      language === 'ar'
        ? 'خدمة الذكاء الاصطناعي معطلة حالياً. لم يتم إرسال أي طلب مدفوع، وتم عرض الإرشادات المعتمدة على البيانات الحقيقية أدناه.'
        : 'AI services are currently disabled. No paid API request was sent. Below is verified data-backed guidance from your authorized records.'
    );
  }

  const toggle = sub.featureToggles.find((ft) => ft.key === featureKey);
  if (toggle && !toggle.enabled) {
    return makeOfflineReply(
      'disabled_or_unavailable',
      language === 'ar'
        ? `ميزة الذكاء الاصطناعي لوحدة "${toggle.moduleAr}" معطلة بقرار الإدارة. تم عرض الإرشادات الحتمية المصرح بها أدناه دون إرسال بيانات خارجياً.`
        : `AI is disabled for the ${toggle.module} module in AI Subscription & Provider Settings. Showing authorized deterministic guidance below with zero external transmission.`
    );
  }

  const isLocalMode = sub.operatingMode === 'local';
  if (!isLocalMode && (!sub.allowExternalTransmission || (toggle && !toggle.allowExternalCloud))) {
    return makeOfflineReply(
      'disabled_or_unavailable',
      language === 'ar'
        ? 'تم منع إرسال البيانات إلى مزودي الذكاء الاصطناعي السحابيين بموجب سياسة الخصوصية. تم عرض التحليل المحلي الحتمي أدناه.'
        : 'External cloud transmission is blocked by privacy policy for this module. Showing authorized deterministic guidance below without sending data externally.'
    );
  }

  if (sub.autoSuspendOnBudget && sub.maxMonthlyBudgetUsd > 0 && usage.estimatedCostUsd >= sub.maxMonthlyBudgetUsd) {
    return makeOfflineReply(
      'limit_reached',
      language === 'ar'
        ? `تم بلوغ الحد الأقصى للميزانية الشهرية ($${sub.maxMonthlyBudgetUsd.toFixed(2)}). لم يُرسل طلب مدفوع، وتم عرض البيانات المحسوبة أدناه.`
        : `Monthly AI budget limit reached ($${usage.estimatedCostUsd.toFixed(4)} / $${sub.maxMonthlyBudgetUsd.toFixed(2)}). No paid API request was sent; verified data guidance is shown below.`
    );
  }
  if (sub.maxDailyRequests > 0 && usage.dailyRequests >= sub.maxDailyRequests) {
    return makeOfflineReply(
      'limit_reached',
      language === 'ar'
        ? `تم بلوغ الحد اليومي لطلبات الذكاء الاصطناعي (${usage.dailyRequests}/${sub.maxDailyRequests}). تم عرض البيانات المحسوبة أدناه.`
        : `Daily AI request limit reached (${usage.dailyRequests}/${sub.maxDailyRequests}). Showing authorized data guidance below.`
    );
  }
  if (sub.maxMonthlyRequests > 0 && usage.monthlyRequests >= sub.maxMonthlyRequests) {
    return makeOfflineReply(
      'limit_reached',
      language === 'ar'
        ? `تم بلوغ الحد الشهري لطلبات الذكاء الاصطناعي (${usage.monthlyRequests}/${sub.maxMonthlyRequests}). تم عرض البيانات المحسوبة أدناه.`
        : `Monthly AI request limit reached (${usage.monthlyRequests}/${sub.maxMonthlyRequests}). Showing authorized data guidance below.`
    );
  }

  const hydrated = state.aiProviders.map(hydrateProviderStatus);
  const candidates: AiProviderConfig[] = [];
  if (isLocalMode) {
    const localP = hydrated.find((p) => p.kind === 'local' && p.enabled);
    if (localP) candidates.push(localP);
  } else {
    const primary = hydrated.find((p) => p.id === sub.primaryProviderId && p.enabled);
    if (primary) candidates.push(primary);
    if (sub.automaticFallbackEnabled && sub.secondaryProviderId && sub.secondaryProviderId !== sub.primaryProviderId) {
      const secondary = hydrated.find((p) => p.id === sub.secondaryProviderId && p.enabled);
      if (secondary) candidates.push(secondary);
    }
  }

  if (candidates.length === 0) {
    return makeOfflineReply(
      'disabled_or_unavailable',
      language === 'ar'
        ? 'لا يوجد مزود ذكاء اصطناعي مفعل للوضع المحدد. تم عرض التحليل المعتمد على البيانات الحقيقية أدناه.'
        : 'No enabled AI provider matches the active operating mode. Showing authorized deterministic guidance below.'
    );
  }

  // Strictly privacy-masked, RBAC-scoped summary payload (never grants raw DB query power)
  const rawPayload = {
    reportingPeriod: ctx.reportingPeriod,
    authorizedScope: ctx.branchName,
    module: resolvedCategory,
    verifiedFacts: deterministic.verifiedFacts,
    historicalComparisons: deterministic.historicalComparisons,
    supportingRecords: deterministic.supportingRecords,
    missingInformation: deterministic.missingInformation,
  };
  const { sanitized, applied: maskedFieldsApplied } = applyPrivacyMasking(rawPayload, sub);

  const systemInstruction = `You are the MeerSon AI Risk Assistant for a Microfinance Institution.
Respond in ${language === 'ar' ? 'clear, executive Arabic' : 'clear, executive English'}.
STRICT GROUNDING RULES:
1. Cite ONLY numbers explicitly present in the provided JSON context. NEVER invent figures or assume external data.
2. If data is listed in missingInformation or absent from the JSON, repeat honestly what is missing.
3. Return ONLY valid JSON with these exact keys (arrays of concise bullet strings):
{
  "summary": "2-sentence direct answer",
  "analyticalInterpretations": ["..."],
  "predictionsAndEstimates": ["..."],
  "recommendedActions": ["..."]
}`;

  const userPrompt = `User Question: ${query}\n\nAuthorized Verified Context:\n${JSON.stringify(sanitized, null, 2)}`;

  let lastError = '';
  for (let i = 0; i < candidates.length; i++) {
    const provider = candidates[i];
    const usedFallback = i > 0;
    const targetRef = state.aiProviders.find((p) => p.id === provider.id);

    usage.dailyRequests += 1;
    usage.monthlyRequests += 1;
    usage.lastRequestAt = new Date().toISOString();

    if (!provider.credentialConfigured) {
      lastError = `${provider.name} is not configured (missing server env ${provider.envKeyName}).`;
      usage.failedRequests += 1;
      continue;
    }

    try {
      const invoked = await invokeProviderAdapter(provider, {
        systemInstruction,
        userPrompt,
        maxTokens: Math.min(sub.maxTokensPerRequest || 1500, provider.maxTokens || 1500),
      });

      const cost = calculateEstimatedCostUsd(provider, invoked.inputTokens, invoked.outputTokens);
      usage.successfulRequests += 1;
      usage.inputTokens += invoked.inputTokens;
      usage.outputTokens += invoked.outputTokens;
      usage.estimatedCostUsd = Number((usage.estimatedCostUsd + cost).toFixed(6));
      if (invoked.tokenUsageSource === 'provider_reported') usage.providerReportedUsageCount += 1;

      if (targetRef) {
        targetRef.status = 'Connected';
        targetRef.lastCheckedAt = usage.lastRequestAt;
        targetRef.lastSuccessfulConnectionAt = usage.lastRequestAt;
        targetRef.lastError = null;
      }

      const parsed = safeParseAiJson(invoked.text) as (Partial<StructuredAiAnswer> & { summary?: string }) | null;
      const mergedStructured: StructuredAiAnswer = {
        ...deterministic,
        analyticalInterpretations:
          parsed?.analyticalInterpretations && Array.isArray(parsed.analyticalInterpretations) && parsed.analyticalInterpretations.length > 0
            ? parsed.analyticalInterpretations.map(String)
            : deterministic.analyticalInterpretations,
        predictionsAndEstimates:
          parsed?.predictionsAndEstimates && Array.isArray(parsed.predictionsAndEstimates) && parsed.predictionsAndEstimates.length > 0
            ? parsed.predictionsAndEstimates.map(String)
            : deterministic.predictionsAndEstimates,
        recommendedActions:
          parsed?.recommendedActions && Array.isArray(parsed.recommendedActions) && parsed.recommendedActions.length > 0
            ? parsed.recommendedActions.map(String)
            : deterministic.recommendedActions,
      };

      const summaryText =
        parsed?.summary && typeof parsed.summary === 'string'
          ? parsed.summary
          : invoked.text;

      addAiAudit({
        actor: user.name,
        role: role.name,
        action: usedFallback ? 'ASSISTANT_FALLBACK_SUCCESS' : 'ASSISTANT_QUERY_SUCCESS',
        providerId: provider.id,
        model: invoked.model,
        result: 'Success',
        details: `Module=${resolvedCategory}, scope=${ctx.branchScope}, tokens=${invoked.inputTokens + invoked.outputTokens}, masked=${maskedFieldsApplied}`,
      });
      saveDb();

      return {
        id: `MSG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        role: 'assistant',
        timestamp: usage.lastRequestAt,
        text: summaryText,
        language,
        category: resolvedCategory,
        featureKey,
        faqId,
        isOfflineGuidance: false,
        providerId: provider.id,
        providerName: provider.name,
        model: invoked.model,
        isLocal: !provider.isCloud,
        usedFallback,
        maskedFieldsApplied,
        tokenUsageSource: invoked.tokenUsageSource,
        inputTokens: invoked.inputTokens,
        outputTokens: invoked.outputTokens,
        estimatedCostUsd: cost,
        mode: provider.isCloud ? 'live_ai' : 'local_ai',
        authorizedScopeSummary: ctx.authorizedScopeSummary,
        structured: mergedStructured,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Provider invocation failed.';
      usage.failedRequests += 1;
      if (targetRef) {
        targetRef.status = 'Connection Failed';
        targetRef.lastCheckedAt = new Date().toISOString();
        targetRef.lastError = lastError;
      }
      addAiAudit({
        actor: user.name,
        role: role.name,
        action: 'ASSISTANT_PROVIDER_ERROR',
        providerId: provider.id,
        model: provider.model,
        result: 'Failed',
        details: lastError,
      });
    }
  }

  return makeOfflineReply(
    'error',
    language === 'ar'
      ? `تعذر الاتصال بمزود الذكاء الاصطناعي (${lastError}). لم يتم اختلاق أي توصيات، وتم عرض البيانات المحسوبة الموثوقة أدناه.`
      : `AI provider unavailable (${lastError}). No fabricated response was substituted. Verified data-backed guidance from your authorized records is shown below.`,
    lastError
  );
}
