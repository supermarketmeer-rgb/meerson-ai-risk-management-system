// ENGINE C: Optional AI Intelligence Engine
// Routes through the modular AI Provider Adapter Registry with strict cost protection,
// budget/usage enforcement, privacy masking, per-module feature gates, explicit fallback only,
// and clear failure handling. NEVER fabricates AI results or replaces Engine A/B calculations.

import type {
  AiAnalysisRecord,
  AiFeatureKey,
  AiMonthlyUsageSnapshot,
  AiProviderConfig,
  AiSubscriptionSettings,
  AiUsageCounters,
  AnalyticsReport,
  CreditMetrics,
  FinancialMetrics,
  HrMetrics,
  Language,
  OrganizationSettings,
  RiskItem,
} from '../src/types.ts';
import {
  applyPrivacyMasking,
  calculateEstimatedCostUsd,
  hydrateProviderStatus,
  invokeProviderAdapter,
  isProviderEnvConfigured,
} from './aiProviders.ts';
import { db } from './store.ts';

export function isAiAvailable(): boolean {
  const s = db.getState();
  return s.aiProviders.some((p) => p.enabled && isProviderEnvConfigured(p));
}

function rolloverUsagePeriodIfNeeded(usage: AiUsageCounters) {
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

function checkBudgetThresholdAlerts(sub: AiSubscriptionSettings, usage: AiUsageCounters) {
  if (!sub.maxMonthlyBudgetUsd || sub.maxMonthlyBudgetUsd <= 0) return;
  const pct = (usage.estimatedCostUsd / sub.maxMonthlyBudgetUsd) * 100;
  for (const threshold of sub.warningThresholdsPct.sort((a, b) => a - b)) {
    if (pct >= threshold && !usage.alertsTriggered.includes(threshold)) {
      usage.alertsTriggered.push(threshold);
      const s = db.getState();
      s.notifications.unshift({
        id: `NTF-AI-${Date.now()}-${threshold}`,
        type: 'ai',
        severity: threshold >= 100 ? 'critical' : 'warning',
        title: `AI Monthly Budget Reached ${threshold}%`,
        message: `Recorded estimated usage $${usage.estimatedCostUsd.toFixed(4)} / $${sub.maxMonthlyBudgetUsd.toFixed(2)}. Core risk engines remain fully operational.`,
        date: new Date().toISOString().slice(0, 10),
        read: false,
      });
      db.addAiAuditLog({
        actor: 'Usage Monitor',
        role: 'System',
        action: threshold >= 100 ? 'BUDGET_EXHAUSTED' : 'BUDGET_WARNING',
        result: threshold >= 100 ? 'Failed' : 'Info',
        details: `AI budget reached ${pct.toFixed(1)}% (threshold ${threshold}%).`,
      });
    }
  }
}

function recordMonthlySnapshot(providerId: string, ok: boolean, inTok: number, outTok: number, cost: number) {
  const s = db.getState();
  const period = s.aiUsage.period;
  let snap: AiMonthlyUsageSnapshot | undefined = s.aiUsageHistory.find(
    (h) => h.period === period && h.providerId === providerId
  );
  if (!snap) {
    snap = { period, providerId, requests: 0, successful: 0, failed: 0, inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 };
    s.aiUsageHistory.push(snap);
  }
  snap.requests += 1;
  if (ok) snap.successful += 1;
  else snap.failed += 1;
  snap.inputTokens += inTok;
  snap.outputTokens += outTok;
  snap.estimatedCostUsd = Number((snap.estimatedCostUsd + cost).toFixed(6));
}

export async function runAiRiskAnalysis(params: {
  query: string;
  language: Language;
  featureKey?: AiFeatureKey;
  settings: OrganizationSettings;
  risks: RiskItem[];
  creditMetrics: CreditMetrics;
  financialMetrics: FinancialMetrics;
  hrMetrics: HrMetrics;
  analytics: AnalyticsReport;
}): Promise<AiAnalysisRecord> {
  const {
    query,
    language,
    featureKey = 'risk_assistant',
    settings,
    risks,
    creditMetrics,
    financialMetrics,
    hrMetrics,
    analytics,
  } = params;

  const s = db.getState();
  const sub = s.aiSubscription;
  const usage = s.aiUsage;
  rolloverUsagePeriodIfNeeded(usage);

  const dataSourcesUsed = [
    `Risk Register (${risks.length} records)`,
    `Credit Portfolio Metrics (${creditMetrics.reportingPeriod}, ${creditMetrics.activeLoans} active loans)`,
    `Accounting Summary (${financialMetrics.reportingPeriod})`,
    `HRIS Summary (${hrMetrics.reportingPeriod}, ${hrMetrics.totalEmployees} employees)`,
    `Rule-Based Analytics (${analytics.anomalies.length} active anomalies)`,
  ];

  // 1. Check Global AI Enable / Operating Mode
  if (!sub.aiEnabled || !settings.aiEnabled || sub.operatingMode === 'disabled') {
    return {
      id: `AI-${Date.now()}`,
      timestamp: new Date().toISOString(),
      query,
      language,
      featureKey,
      model: 'disabled',
      response:
        language === 'ar'
          ? 'تم تعطيل خدمات الذكاء الاصطناعي من إعدادات اشتراكات ومزودي الذكاء الاصطناعي. لم يتم إرسال أي طلب خارجي. جميع المحركات الحتمية ومؤشرات المخاطر والتقارير تعمل بشكل كامل.'
          : 'AI services are currently disabled in AI Subscription & Provider Settings. No external request was sent. All deterministic risk calculations, dashboards, imports, reconciliations, and reports continue operating normally.',
      dataSourcesUsed,
      reportingPeriod: creditMetrics.reportingPeriod,
      tokenUsageSource: 'unavailable',
      mode: 'disabled_or_unavailable',
    };
  }

  // 2. Check Per-Module Feature Toggle
  const toggle = sub.featureToggles.find((ft) => ft.key === featureKey);
  if (toggle && !toggle.enabled) {
    return {
      id: `AI-${Date.now()}`,
      timestamp: new Date().toISOString(),
      query,
      language,
      featureKey,
      model: 'module-disabled',
      response:
        language === 'ar'
          ? `ميزة الذكاء الاصطناعي لوحدة "${toggle.moduleAr}" معطلة حالياً بقرار الإدارة.`
          : `The AI feature "${toggle.featureName}" is disabled for the ${toggle.module} module in AI Subscription & Provider Settings. No data was transmitted.`,
      dataSourcesUsed,
      reportingPeriod: creditMetrics.reportingPeriod,
      tokenUsageSource: 'unavailable',
      mode: 'disabled_or_unavailable',
    };
  }

  // 3. Check External Data Transmission Lock (only blocks Cloud providers; Local AI still works!)
  const isLocalMode = sub.operatingMode === 'local';
  if (!isLocalMode && (!sub.allowExternalTransmission || (toggle && !toggle.allowExternalCloud))) {
    return {
      id: `AI-${Date.now()}`,
      timestamp: new Date().toISOString(),
      query,
      language,
      featureKey,
      model: 'privacy-blocked',
      response:
        language === 'ar'
          ? 'تم منع إرسال البيانات إلى مزودي الذكاء الاصطناعي السحابيين بموجب سياسة خصوصية البيانات. يمكنك التبديل إلى نموذج محلي (Local AI) أو تحديث الإعدادات.'
          : 'External cloud AI data transmission is blocked by your data privacy policy or module setting. Switch to Local AI mode or update privacy settings to allow transmission.',
      dataSourcesUsed,
      reportingPeriod: creditMetrics.reportingPeriod,
      tokenUsageSource: 'unavailable',
      mode: 'disabled_or_unavailable',
    };
  }

  // 4. Enforce Usage Limits & Monthly Budget Cost Protection
  if (sub.autoSuspendOnBudget && sub.maxMonthlyBudgetUsd > 0 && usage.estimatedCostUsd >= sub.maxMonthlyBudgetUsd) {
    checkBudgetThresholdAlerts(sub, usage);
    return {
      id: `AI-${Date.now()}`,
      timestamp: new Date().toISOString(),
      query,
      language,
      featureKey,
      model: 'budget-suspended',
      response:
        language === 'ar'
          ? `تم الوصول إلى الحد الأقصى للميزانية الشهرية للذكاء الاصطناعي ($${sub.maxMonthlyBudgetUsd.toFixed(2)}). تم تعليق الطلبات الإضافية لحماية التكلفة بينما تستمر كافة وظائف النظام الأساسية.`
          : `Monthly AI budget limit reached ($${usage.estimatedCostUsd.toFixed(4)} / $${sub.maxMonthlyBudgetUsd.toFixed(2)}). Additional AI requests are suspended automatically for cost protection. All non-AI risk management functions remain fully operational.`,
      dataSourcesUsed,
      reportingPeriod: creditMetrics.reportingPeriod,
      tokenUsageSource: 'unavailable',
      mode: 'limit_reached',
    };
  }

  if (sub.maxDailyRequests > 0 && usage.dailyRequests >= sub.maxDailyRequests) {
    return {
      id: `AI-${Date.now()}`,
      timestamp: new Date().toISOString(),
      query,
      language,
      featureKey,
      model: 'daily-limit',
      response: `Daily AI request limit reached (${usage.dailyRequests} / ${sub.maxDailyRequests}). Core risk engines continue running normally.`,
      dataSourcesUsed,
      reportingPeriod: creditMetrics.reportingPeriod,
      tokenUsageSource: 'unavailable',
      mode: 'limit_reached',
    };
  }

  if (sub.maxMonthlyRequests > 0 && usage.monthlyRequests >= sub.maxMonthlyRequests) {
    return {
      id: `AI-${Date.now()}`,
      timestamp: new Date().toISOString(),
      query,
      language,
      featureKey,
      model: 'monthly-limit',
      response: `Monthly AI request limit reached (${usage.monthlyRequests} / ${sub.maxMonthlyRequests}). An administrator can raise the limit or reset the usage period.`,
      dataSourcesUsed,
      reportingPeriod: creditMetrics.reportingPeriod,
      tokenUsageSource: 'unavailable',
      mode: 'limit_reached',
    };
  }

  // 5. Select Candidate Providers (Respecting Operating Mode & Explicit Fallback Only)
  const hydrated = s.aiProviders.map(hydrateProviderStatus);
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
    return {
      id: `AI-${Date.now()}`,
      timestamp: new Date().toISOString(),
      query,
      language,
      featureKey,
      model: 'unconfigured',
      response:
        'No enabled AI provider matches the selected operating mode. Configure a provider in AI Subscription & Provider Settings. All deterministic Risk and Analytics engines remain fully operational.',
      dataSourcesUsed,
      reportingPeriod: creditMetrics.reportingPeriod,
      tokenUsageSource: 'unavailable',
      mode: 'disabled_or_unavailable',
    };
  }

  // 6. Build Grounded Payload & Apply Data Minimization / Masking
  const rawContext = {
    organization: settings.name,
    currencies: {
      primary: settings.currency || 'IQD',
      secondary: settings.secondaryCurrency || 'USD',
      usdToIqdRate: settings.usdToIqdRate || 1310,
      note: 'Stored base portfolio/financial figures are denominated in USD; display IQD equivalents using usdToIqdRate.',
    },
    reportingPeriod: creditMetrics.reportingPeriod,
    moduleScope: toggle?.module || 'Enterprise',
    riskSummary: {
      total: risks.length,
      critical: risks.filter((r) => r.residualLevel === 'Critical').length,
      high: risks.filter((r) => r.residualLevel === 'High').length,
      moderate: risks.filter((r) => r.residualLevel === 'Moderate').length,
      low: risks.filter((r) => r.residualLevel === 'Low').length,
      topRisks: [...risks]
        .sort((a, b) => b.residualScore - a.residualScore)
        .slice(0, 8)
        .map((r) => ({
          id: r.id,
          title: r.title,
          category: r.category,
          owner: r.owner,
          inherentScore: r.inherentScore,
          residualScore: r.residualScore,
          level: r.residualLevel,
          status: r.status,
          branchId: r.branchId,
        })),
    },
    creditMetrics: {
      methodology: creditMetrics.methodology,
      activeLoans: creditMetrics.activeLoans,
      totalExposure: creditMetrics.totalExposure,
      totalOverdue: creditMetrics.totalOverdueAmount,
      par1: creditMetrics.par1.ratio,
      par7: creditMetrics.par7.ratio,
      par30: creditMetrics.par30.ratio,
      par60: creditMetrics.par60.ratio,
      par90: creditMetrics.par90.ratio,
      collectionRate: creditMetrics.collectionRate,
      defaultRate: creditMetrics.defaultRate,
      branchBreakdown: creditMetrics.branchBreakdown,
      officerBreakdown: creditMetrics.officerBreakdown.slice(0, 5),
    },
    financialMetrics: {
      totalRevenue: financialMetrics.totalRevenue,
      totalExpenses: financialMetrics.totalExpenses,
      netSurplus: financialMetrics.netSurplus,
      budgetVariancePct: financialMetrics.budgetVariancePct,
      liquidityRatio: financialMetrics.liquidityRatio,
      trialBalanceDifference: financialMetrics.trialBalanceDifference,
    },
    hrMetrics: {
      totalEmployees: hrMetrics.totalEmployees,
      activeEmployees: hrMetrics.activeEmployees,
      turnoverRatePct: hrMetrics.turnoverRatePct,
      absenceRatePct: hrMetrics.absenceRatePct,
    },
    activeAnomalies: analytics.anomalies,
    historicalCreditTrends: analytics.historicalCreditTrends,
  };

  const { sanitized, applied: maskedFieldsApplied } = applyPrivacyMasking(rawContext, sub);

  const systemInstruction = `You are the AI Risk Intelligence Advisor for ${settings.name}, a Microfinance Institution.
Respond in ${language === 'ar' ? 'clear, professional Arabic' : 'clear, concise executive English'}.
STRICT RULES:
1. Only cite figures explicitly present in the provided JSON context. NEVER invent numbers.
2. Distinguish verified calculated facts from analytical interpretations and recommendations.
3. Reference the reporting period (${creditMetrics.reportingPeriod}) and note that recommendations require human review.
4. Format cleanly with concise headings and bullet points.`;

  const userPrompt = `User Question: ${query}\n\nVerified Deterministic System Data:\n${JSON.stringify(sanitized, null, 2)}`;

  // 7. Invoke Primary (and Secondary ONLY if explicit fallback enabled)
  let lastError = '';
  for (let i = 0; i < candidates.length; i++) {
    const provider = candidates[i];
    const usedFallback = i > 0;
    const targetRef = s.aiProviders.find((p) => p.id === provider.id);

    usage.dailyRequests += 1;
    usage.monthlyRequests += 1;
    usage.lastRequestAt = new Date().toISOString();

    if (!provider.credentialConfigured) {
      lastError = `${provider.name} is not configured (missing server environment variable ${provider.envKeyName}).`;
      usage.failedRequests += 1;
      recordMonthlySnapshot(provider.id, false, 0, 0, 0);
      continue;
    }

    try {
      const invoked = await invokeProviderAdapter(provider, {
        systemInstruction,
        userPrompt,
        maxTokens: Math.min(sub.maxTokensPerRequest || 2048, provider.maxTokens || 2048),
      });

      const cost = calculateEstimatedCostUsd(provider, invoked.inputTokens, invoked.outputTokens);
      usage.successfulRequests += 1;
      usage.inputTokens += invoked.inputTokens;
      usage.outputTokens += invoked.outputTokens;
      usage.estimatedCostUsd = Number((usage.estimatedCostUsd + cost).toFixed(6));
      if (invoked.tokenUsageSource === 'provider_reported') {
        usage.providerReportedUsageCount += 1;
      }

      if (targetRef) {
        targetRef.status = 'Connected';
        targetRef.lastCheckedAt = usage.lastRequestAt;
        targetRef.lastSuccessfulConnectionAt = usage.lastRequestAt;
        targetRef.lastError = null;
      }

      recordMonthlySnapshot(provider.id, true, invoked.inputTokens, invoked.outputTokens, cost);
      checkBudgetThresholdAlerts(sub, usage);
      db.save();

      return {
        id: `AI-${Date.now()}`,
        timestamp: usage.lastRequestAt,
        query,
        language,
        providerId: provider.id,
        providerName: provider.name,
        isLocal: !provider.isCloud,
        usedFallback,
        featureKey,
        model: invoked.model,
        response: invoked.text,
        dataSourcesUsed,
        reportingPeriod: creditMetrics.reportingPeriod,
        inputTokens: invoked.inputTokens,
        outputTokens: invoked.outputTokens,
        estimatedCostUsd: cost,
        tokenUsageSource: invoked.tokenUsageSource,
        maskedFieldsApplied,
        mode: provider.isCloud ? 'live_ai' : 'local_ai',
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Provider request failed.';
      usage.failedRequests += 1;
      if (targetRef) {
        targetRef.status = 'Connection Failed';
        targetRef.lastCheckedAt = new Date().toISOString();
        targetRef.lastError = lastError;
      }
      recordMonthlySnapshot(provider.id, false, 0, 0, 0);
      db.addAiAuditLog({
        actor: 'AI Router',
        role: 'System',
        action: usedFallback ? 'FALLBACK_FAILED' : 'PROVIDER_ERROR',
        providerId: provider.id,
        model: provider.model,
        result: 'Failed',
        details: lastError,
      });
    }
  }

  return {
    id: `AI-${Date.now()}`,
    timestamp: new Date().toISOString(),
    query,
    language,
    featureKey,
    model: 'error',
    response:
      language === 'ar'
        ? `تعذر الاتصال بمزود الذكاء الاصطناعي (${lastError}). لم يتم اختلاق أي توصيات بديلة، وتستمر كافة مؤشرات المخاطر والحسابات الحتمية في العمل بشكل طبيعي.`
        : `Unable to complete AI analysis (${lastError}). No fabricated recommendation was substituted. All deterministic risk calculations, PAR ratios, dashboards, and reports remain intact and operational.`,
    dataSourcesUsed,
    reportingPeriod: creditMetrics.reportingPeriod,
    tokenUsageSource: 'unavailable',
    mode: 'error',
    errorMessage: lastError,
  };
}
