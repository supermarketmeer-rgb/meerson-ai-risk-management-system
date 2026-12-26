import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, AlertTriangle } from 'lucide-react';
import type { BootstrapPayload } from '../api';
import type { AssistantContextPreset, CurrencyCode, Language } from '../types';
import { TRANSLATIONS, formatCurrency, formatDualCurrency, formatNumber, type NavSection } from '../i18n';
import { AskAiButton } from './AskAiButton';

interface Props {
  data: BootstrapPayload;
  language: Language;
  onNavigate: (section: NavSection) => void;
  onAskAi?: (preset: AssistantContextPreset) => void;
  displayCurrency?: CurrencyCode;
}

export const ExecutiveDashboard: React.FC<Props> = ({ data, language, onNavigate, onAskAi, displayCurrency }) => {
  const cur = displayCurrency || (data.settings.currency === 'USD' ? 'USD' : 'IQD');
  const rate = data.settings.usdToIqdRate || 1310;
  const t = TRANSLATIONS[language];
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const filteredRisks = useMemo(() => {
    return data.risks.filter((r) => {
      if (r.status === 'Archived') return false;
      if (branchFilter !== 'ALL' && r.branchId !== branchFilter) return false;
      if (categoryFilter !== 'ALL' && r.category !== categoryFilter) return false;
      return true;
    });
  }, [data.risks, branchFilter, categoryFilter]);

  const criticalCount = filteredRisks.filter((r) => r.residualLevel === 'Critical').length;
  const highCount = filteredRisks.filter((r) => r.residualLevel === 'High').length;
  const openIncidents = data.incidents.filter((i) => i.status !== 'Closed').length;
  const overdueActions = data.actions.filter((a) => a.status === 'Overdue').length;
  const openFindings = data.auditFindings.filter((f) => f.status !== 'Closed').length;
  const failedControls = data.controls.filter((c) => c.testResult === 'Fail').length;
  const redKris = data.kris.filter((k) => k.status === 'Red').length;

  const categories = Array.from(new Set(data.risks.map((r) => r.category)));

  const kpiCards = [
    {
      label: t.totalRisks,
      value: String(filteredRisks.length),
      sub: `${criticalCount} Critical · ${highCount} High`,
      accent: criticalCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-slate-100',
    },
    {
      label: t.portfolioExposure,
      value: formatCurrency(data.creditMetrics.totalExposure, cur, rate, true),
      sub: `${formatCurrency(data.creditMetrics.totalExposure, cur === 'IQD' ? 'USD' : 'IQD', rate, true)} · ${data.creditMetrics.activeLoans} loans`,
      accent: 'text-slate-900 dark:text-slate-100',
    },
    {
      label: t.par30,
      value: `${formatNumber(data.creditMetrics.par30.ratio, 2)}%`,
      sub: `Threshold <= ${data.settings.parThresholds.par30Max}% · PAR 90: ${formatNumber(data.creditMetrics.par90.ratio, 2)}%`,
      accent:
        data.creditMetrics.par30.ratio > data.settings.parThresholds.par30Max
          ? 'text-red-600 dark:text-red-400'
          : 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: t.collectionRate,
      value: `${formatNumber(data.creditMetrics.collectionRate, 1)}%`,
      sub: `Default Rate: ${formatNumber(data.creditMetrics.defaultRate, 2)}%`,
      accent:
        data.creditMetrics.collectionRate < 85
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: t.budgetVariance,
      value: `${data.financialMetrics.budgetVariancePct > 0 ? '+' : ''}${formatNumber(data.financialMetrics.budgetVariancePct, 1)}%`,
      sub: `Liquidity Ratio: ${formatNumber(data.financialMetrics.liquidityRatio, 2)}x`,
      accent: 'text-slate-900 dark:text-slate-100',
    },
    {
      label: t.dataQuality,
      value: `${formatNumber(data.analytics.dataQuality.overallScorePct, 1)}%`,
      sub: `${data.importBatches.length} batches · ${redKris} Red KRIs`,
      accent: 'text-sky-600 dark:text-sky-400',
    },
  ];

  // Risk distribution by category
  const categoryChartData = useMemo(() => {
    const map = new Map<string, { category: string; criticalHigh: number; modLow: number }>();
    for (const r of filteredRisks) {
      const curr = map.get(r.category) || { category: r.category, criticalHigh: 0, modLow: 0 };
      if (r.residualLevel === 'Critical' || r.residualLevel === 'High') curr.criticalHigh++;
      else curr.modLow++;
      map.set(r.category, curr);
    }
    return Array.from(map.values());
  }, [filteredRisks]);

  // Quick 5x5 residual count matrix
  const matrixCounts = useMemo(() => {
    const grid: number[][] = Array.from({ length: 5 }, () => Array(5).fill(0));
    for (const r of filteredRisks) {
      const row = 5 - Math.max(1, Math.min(5, r.likelihood));
      const col = Math.max(1, Math.min(5, r.impact)) - 1;
      grid[row][col]++;
    }
    return grid;
  }, [filteredRisks]);

  const cellBg = (score: number) => {
    if (score > data.settings.riskMatrixThresholds.highMax) return 'bg-red-100 dark:bg-red-950/60 text-red-900 dark:text-red-200';
    if (score > data.settings.riskMatrixThresholds.moderateMax) return 'bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200';
    if (score > data.settings.riskMatrixThresholds.lowMax) return 'bg-yellow-50 dark:bg-yellow-950/40 text-yellow-900 dark:text-yellow-200';
    return 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
  };

  return (
    <div className="space-y-6">
      {/* Header & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.layerCalculated} · {data.settings.aiEnabled ? t.aiActive : t.aiOff} · {data.period}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AskAiButton category="general" language={language} onAskAi={onAskAi} />
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
          >
            <option value="ALL">{t.allBranches}</option>
            {data.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {language === 'ar' ? b.nameAr : b.name}
              </option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
          >
            <option value="ALL">{t.allCategories}</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            onClick={() => onNavigate('external-import')}
            className="h-9 px-3.5 rounded-md bg-slate-900 dark:bg-sky-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors whitespace-nowrap"
          >
            {t.navExternalImport}
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</div>
            <div className={`text-2xl font-semibold font-mono tabular-nums mt-2 ${card.accent}`}>
              {card.value}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-mono tabular-nums">
              {card.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Operational & Governance Counters Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">{t.openIncidents}</div>
          <div className="text-xl font-semibold font-mono tabular-nums mt-1">{openIncidents}</div>
          <button
            onClick={() => onNavigate('operations')}
            className="text-xs text-sky-600 dark:text-sky-400 hover:underline mt-1 inline-flex items-center gap-0.5"
          >
            Inspect <ArrowUpRight className="w-3 h-3" />
          </button>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">{t.overdueActions}</div>
          <div className={`text-xl font-semibold font-mono tabular-nums mt-1 ${overdueActions > 0 ? 'text-amber-600 dark:text-amber-400' : ''}`}>
            {overdueActions}
          </div>
          <button
            onClick={() => onNavigate('operations')}
            className="text-xs text-sky-600 dark:text-sky-400 hover:underline mt-1 inline-flex items-center gap-0.5"
          >
            View plans <ArrowUpRight className="w-3 h-3" />
          </button>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">{t.auditFindings}</div>
          <div className="text-xl font-semibold font-mono tabular-nums mt-1">{openFindings}</div>
          <button
            onClick={() => onNavigate('governance')}
            className="text-xs text-sky-600 dark:text-sky-400 hover:underline mt-1 inline-flex items-center gap-0.5"
          >
            Follow up <ArrowUpRight className="w-3 h-3" />
          </button>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Failed Controls</div>
          <div className={`text-xl font-semibold font-mono tabular-nums mt-1 ${failedControls > 0 ? 'text-red-600 dark:text-red-400' : ''}`}>
            {failedControls}
          </div>
          <button
            onClick={() => onNavigate('governance')}
            className="text-xs text-sky-600 dark:text-sky-400 hover:underline mt-1 inline-flex items-center gap-0.5"
          >
            Remediation <ArrowUpRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Charts Row: Credit Trend + Category Risk Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Historical Delinquency & Collection Trend
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Engine B · {data.analytics.historicalCreditTrends.length} stored periods
              </p>
            </div>
            <button
              onClick={() => onNavigate('credit')}
              className="text-xs text-sky-600 dark:text-sky-400 hover:underline"
            >
              Details
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.analytics.historicalCreditTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
                <Line type="monotone" dataKey="par30Ratio" name="PAR 30 (%)" stroke="#dc2626" strokeWidth={2} />
                <Line type="monotone" dataKey="par90Ratio" name="PAR 90 (%)" stroke="#d97706" strokeWidth={2} />
                <Line type="monotone" dataKey="collectionRate" name="Collection (%)" stroke="#0284c7" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Residual Risk Distribution by Category
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Active Risk Register · {filteredRisks.length} records
              </p>
            </div>
            <button
              onClick={() => onNavigate('risks')}
              className="text-xs text-sky-600 dark:text-sky-400 hover:underline"
            >
              Register
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="category" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
                <Bar dataKey="criticalHigh" name="Critical / High" stackId="a" fill="#dc2626" radius={[0, 0, 0, 0]} />
                <Bar dataKey="modLow" name="Moderate / Low" stackId="a" fill="#0284c7" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Split: Compact Heat Map + Rule-Based Anomaly Detection */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">5×5 Risk Heat Map (Inherent)</h3>
            <button
              onClick={() => onNavigate('heatmap')}
              className="text-xs text-sky-600 dark:text-sky-400 hover:underline"
            >
              Interactive View
            </button>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {matrixCounts.map((rowArr, rIdx) => {
              const likelihood = 5 - rIdx;
              return rowArr.map((count, cIdx) => {
                const impact = cIdx + 1;
                const score = likelihood * impact;
                return (
                  <button
                    key={`${rIdx}-${cIdx}`}
                    onClick={() => onNavigate('heatmap')}
                    className={`h-11 rounded flex flex-col items-center justify-center font-mono tabular-nums text-xs transition-opacity hover:opacity-80 ${cellBg(score)}`}
                    title={`L${likelihood} × I${impact} = ${score} (${count} risks)`}
                  >
                    <span className="font-semibold">{count > 0 ? count : '·'}</span>
                  </button>
                );
              });
            })}
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-2">
            <span>Impact → (1 to 5)</span>
            <span>Likelihood ↑ (1 to 5)</span>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Rule-Based Anomalies (Engine B · Zero AI)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Deterministic threshold monitoring across Credit, Accounting, HRIS, and Incidents
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {data.analytics.anomalies.length} flags
            </span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
            {data.analytics.anomalies.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">No threshold anomalies detected.</div>
            ) : (
              data.analytics.anomalies.map((a) => (
                <div key={a.id} className="py-2.5 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        a.severity === 'Critical' ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100">{a.title}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {a.domain} · {a.severity} · Rule: <span className="font-mono">{a.rule}</span>
                      </div>
                    </div>
                  </div>
                  <div className="text-end shrink-0 font-mono tabular-nums">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{a.observedValue}</div>
                    <div className="text-[11px] text-slate-400">{a.thresholdValue}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Branch Composite Risk Table */}
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Branch Risk Comparison (Consolidated View)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="text-start font-medium px-5 py-3">Branch</th>
                <th className="text-end font-medium px-4 py-3">Open Risks</th>
                <th className="text-end font-medium px-4 py-3">Critical/High</th>
                <th className="text-end font-medium px-4 py-3">Incidents</th>
                <th className="text-end font-medium px-4 py-3">Incident Loss</th>
                <th className="text-end font-medium px-4 py-3">PAR 30</th>
                <th className="text-end font-medium px-4 py-3">HR Staff</th>
                <th className="text-end font-medium px-5 py-3">Composite Index</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
              {data.analytics.branchComparison.map((row) => (
                <tr key={row.branch} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="px-5 py-3 font-sans font-medium text-slate-900 dark:text-slate-100">{row.branch}</td>
                  <td className="px-4 py-3 text-end">{row.openRisks}</td>
                  <td className="px-4 py-3 text-end text-red-600 dark:text-red-400">{row.criticalHighRisks}</td>
                  <td className="px-4 py-3 text-end">{row.incidents}</td>
                  <td className="px-4 py-3 text-end font-mono tabular-nums whitespace-nowrap" title={formatDualCurrency(row.incidentLoss, cur, rate)}>
                    {formatCurrency(row.incidentLoss, cur, rate, true)}
                  </td>
                  <td className="px-4 py-3 text-end">{formatNumber(row.par30Ratio, 2)}%</td>
                  <td className="px-4 py-3 text-end">{row.headcount}</td>
                  <td className="px-5 py-3 text-end font-semibold">{formatNumber(row.compositeRiskIndex, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
