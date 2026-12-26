import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import type { BootstrapPayload } from '../api';
import type { AssistantContextPreset, CurrencyCode, Language } from '../types';
import { TRANSLATIONS, formatCurrency, formatDualCurrency, formatNumber } from '../i18n';
import { AskAiButton } from './AskAiButton';

interface Props {
  data: BootstrapPayload;
  language: Language;
  onAskAi?: (preset: AssistantContextPreset) => void;
  displayCurrency?: CurrencyCode;
}

export const CreditRiskView: React.FC<Props> = ({ data, language, onAskAi, displayCurrency }) => {
  const t = TRANSLATIONS[language];
  const cm = data.creditMetrics;
  const cur = displayCurrency || (data.settings.currency === 'USD' ? 'USD' : 'IQD');
  const altCur = cur === 'IQD' ? 'USD' : 'IQD';
  const rate = data.settings.usdToIqdRate || 1310;

  const parBuckets = [
    { name: 'PAR 1', ...cm.par1, threshold: data.settings.parThresholds.par1Max },
    { name: 'PAR 7', ...cm.par7, threshold: data.settings.parThresholds.par7Max },
    { name: 'PAR 30', ...cm.par30, threshold: data.settings.parThresholds.par30Max },
    { name: 'PAR 60', ...cm.par60, threshold: data.settings.parThresholds.par60Max },
    { name: 'PAR 90', ...cm.par90, threshold: data.settings.parThresholds.par90Max },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Engine A Deterministic Output · Period {cm.reportingPeriod} · Methodology: {cm.methodology.replace(/_/g, ' ')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AskAiButton category="credit" language={language} onAskAi={onAskAi} />
          <a
            href="/api/export/loans"
            className="h-9 px-3.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Loan Portfolio
          </a>
        </div>
      </div>

      {/* Key Portfolio Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Exposure', val: formatCurrency(cm.totalExposure, cur, rate, true), sub: `${formatCurrency(cm.totalExposure, altCur, rate, true)} · ${cm.activeLoans} active` },
          { label: 'Total Overdue', val: formatCurrency(cm.totalOverdueAmount, cur, rate, true), sub: `${formatCurrency(cm.totalOverdueAmount, altCur, rate, true)} · ${cm.delinquentLoansCount} delinquent` },
          { label: 'Collection Ratio', val: `${formatNumber(cm.collectionRate, 2)}%`, sub: `Repayment Rate: ${formatNumber(cm.repaymentRate, 2)}%` },
          { label: 'Top 5 Concentration', val: `${formatNumber(cm.borrowerConcentrationTop5Pct, 2)}%`, sub: `Restructured: ${formatNumber(cm.restructuredRatio, 2)}%` },
        ].map((c) => (
          <div key={c.label} className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5">
            <div className="text-xs text-slate-500 dark:text-slate-400">{c.label}</div>
            <div className="text-xl font-semibold font-mono tabular-nums mt-2">{c.val}</div>
            <div className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">{c.sub}</div>
          </div>
        ))}
      </div>

      {/* PAR Buckets Table */}
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Portfolio at Risk (PAR) Aging Buckets</h3>
          <span className="text-xs text-slate-500">Advisory analytics only · No automated loan approvals</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
              <tr>
                <th className="text-start font-medium px-5 py-3">Indicator</th>
                <th className="text-end font-medium px-4 py-3">Loans</th>
                <th className="text-end font-medium px-4 py-3">At-Risk Exposure</th>
                <th className="text-end font-medium px-4 py-3">Calculated Ratio</th>
                <th className="text-end font-medium px-4 py-3">Configured Limit</th>
                <th className="text-start font-medium px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
              {parBuckets.map((b) => {
                const breached = b.ratio > b.threshold;
                return (
                  <tr key={b.name}>
                    <td className="px-5 py-3 font-sans font-medium">{b.name}</td>
                    <td className="px-4 py-3 text-end">{b.count}</td>
                    <td className="px-4 py-3 text-end" title={formatDualCurrency(b.amount, cur, rate)}>
                      {formatCurrency(b.amount, cur, rate, true)}
                    </td>
                    <td className={`px-4 py-3 text-end font-semibold ${breached ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                      {formatNumber(b.ratio, 2)}%
                    </td>
                    <td className="px-4 py-3 text-end text-slate-500">&lt;= {b.threshold}%</td>
                    <td className={`px-5 py-3 font-sans ${breached ? 'text-red-600 dark:text-red-400 font-medium' : 'text-emerald-600 dark:text-emerald-400'}`}>
                      {breached ? 'Threshold Breached' : 'Within Limit'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts: Branch PAR & Sector Concentration */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <h3 className="text-sm font-semibold mb-4">Branch PAR 30% Comparison</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cm.branchBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="branch" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', fontSize: '12px', color: '#fff' }} />
                <Bar dataKey="par30Ratio" name="PAR 30 (%)" fill="#dc2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <h3 className="text-sm font-semibold mb-4">Economic Sector Concentration (%)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cm.sectorBreakdown} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis type="category" dataKey="sector" width={95} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', fontSize: '12px', color: '#fff' }} />
                <Bar dataKey="sharePct" name="Share (%)" fill="#0284c7" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Loan Officer Performance Ranking */}
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold">Loan Officer Portfolio Risk Ranking</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
              <tr>
                <th className="text-start font-medium px-5 py-3">Officer</th>
                <th className="text-start font-medium px-4 py-3">Branch</th>
                <th className="text-end font-medium px-4 py-3">Loans</th>
                <th className="text-end font-medium px-4 py-3">Exposure</th>
                <th className="text-end font-medium px-4 py-3">Overdue</th>
                <th className="text-end font-medium px-4 py-3">PAR 30</th>
                <th className="text-end font-medium px-5 py-3">Collection Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
              {cm.officerBreakdown.map((o) => (
                <tr key={o.officer}>
                  <td className="px-5 py-3 font-sans font-medium">{o.officer}</td>
                  <td className="px-4 py-3 font-sans text-slate-500">{o.branch}</td>
                  <td className="px-4 py-3 text-end">{o.loans}</td>
                  <td className="px-4 py-3 text-end" title={formatDualCurrency(o.outstanding, cur, rate)}>
                    {formatCurrency(o.outstanding, cur, rate, true)}
                  </td>
                  <td className="px-4 py-3 text-end" title={formatDualCurrency(o.overdue, cur, rate)}>
                    {formatCurrency(o.overdue, cur, rate, true)}
                  </td>
                  <td className={`px-4 py-3 text-end font-semibold ${o.par30Ratio > data.settings.parThresholds.par30Max ? 'text-red-600 dark:text-red-400' : ''}`}>
                    {formatNumber(o.par30Ratio, 2)}%
                  </td>
                  <td className="px-5 py-3 text-end">{formatNumber(o.collectionRate, 1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
