import React from 'react';
import { Download, Printer } from 'lucide-react';
import type { BootstrapPayload } from '../api';
import type { AssistantContextPreset, CurrencyCode, Language } from '../types';
import { TRANSLATIONS, formatDualCurrency, formatNumber } from '../i18n';
import { AskAiButton } from './AskAiButton';

interface Props {
  data: BootstrapPayload;
  language: Language;
  onAskAi?: (preset: AssistantContextPreset) => void;
  displayCurrency?: CurrencyCode;
}

export const ReportsView: React.FC<Props> = ({ data, language, onAskAi, displayCurrency }) => {
  const cur = displayCurrency || (data.settings.currency === 'USD' ? 'USD' : 'IQD');
  const rate = data.settings.usdToIqdRate || 1310;
  const t = TRANSLATIONS[language];

  const exportsList = [
    {
      title: 'Executive Risk Summary Workbook',
      desc: 'Consolidated KPIs, PAR ratios, liquidity, HR headcount, and branch credit risk sheet.',
      href: '/api/export/executive',
    },
    {
      title: 'Enterprise Risk Register',
      desc: 'Full register with likelihood, impact, inherent/residual scores, controls, and owners.',
      href: '/api/export/risks',
    },
    {
      title: 'Loan Portfolio & Delinquency Data',
      desc: 'Normalized loan portfolio records across all stored reporting periods with batch IDs.',
      href: '/api/export/loans',
    },
    {
      title: 'Key Risk Indicators (KRI) Report',
      desc: 'Current KRI measurements, formulas, thresholds, and Green/Amber/Red classifications.',
      href: '/api/export/kris',
    },
    {
      title: 'Import Batch & Versioning Log',
      desc: 'Complete audit history of all Excel/CSV imports, duplicates, rejections, and versions.',
      href: '/api/export/batches',
    },
    {
      title: language === 'ar' ? 'قوالب الاستيراد الشاملة حسب القسم' : 'All-Departments Import Templates',
      desc:
        language === 'ar'
          ? 'ملف Excel منسق يحتوي على أوراق قوالب: المحفظة (البورتفوليو)، المالية، الموارد البشرية، IT، والعمليات.'
          : 'Formatted Excel workbook with ready-to-fill department sheets (Portfolio, Finance, HRIS, IT, Operations) & Column Guides.',
      href: '/api/import/template/all',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800 no-print">
        <div>
          <p className="text-xs text-slate-500">Generated directly from deterministic database & Engine A outputs (Zero AI Required)</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AskAiButton category="general" language={language} labelEn="Ask AI about Reports" labelAr="اسأل AI عن التقارير" onAskAi={onAskAi} />
          <button
            onClick={() => window.print()}
            className="h-9 px-4 rounded-md bg-slate-900 dark:bg-sky-600 text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" /> {t.printReport}
          </button>
        </div>
      </div>

      {/* Downloadable Excel Workbooks */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 no-print">
        {exportsList.map((e) => (
          <div key={e.href} className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold">{e.title}</h3>
              <p className="text-xs text-slate-500 mt-1">{e.desc}</p>
            </div>
            <a
              href={e.href}
              className="h-9 px-3 rounded border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" /> Download .xlsx
            </a>
          </div>
        ))}
      </div>

      {/* Printable Executive Snapshot */}
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-6">
        <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h3 className="text-lg font-semibold">{data.settings.name}</h3>
            <p className="text-xs text-slate-500">Executive Enterprise Risk Summary · Period {data.period}</p>
          </div>
          <div className="text-end text-xs font-mono text-slate-500">
            Generated: {new Date().toISOString().slice(0, 10)}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-mono tabular-nums">
          <div>
            <div className="font-sans text-slate-500">Registered Risks</div>
            <div className="text-lg font-semibold mt-0.5">{data.risks.length}</div>
          </div>
          <div>
            <div className="font-sans text-slate-500">Portfolio Exposure</div>
            <div className="text-sm font-semibold mt-0.5 tabular-nums">{formatDualCurrency(data.creditMetrics.totalExposure, cur, rate)}</div>
          </div>
          <div>
            <div className="font-sans text-slate-500">PAR 30 / PAR 90</div>
            <div className="text-lg font-semibold mt-0.5">{formatNumber(data.creditMetrics.par30.ratio, 2)}% / {formatNumber(data.creditMetrics.par90.ratio, 2)}%</div>
          </div>
          <div>
            <div className="font-sans text-slate-500">Collection Rate</div>
            <div className="text-lg font-semibold mt-0.5">{formatNumber(data.creditMetrics.collectionRate, 1)}%</div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-mono tabular-nums">
          <div>
            <div className="font-sans text-slate-500">Net Surplus (Accounting)</div>
            <div className="font-semibold mt-0.5 tabular-nums">{formatDualCurrency(data.financialMetrics.netSurplus, cur, rate)}</div>
          </div>
          <div>
            <div className="font-sans text-slate-500">Budget Variance</div>
            <div className="font-semibold mt-0.5">{formatNumber(data.financialMetrics.budgetVariancePct, 2)}%</div>
          </div>
          <div>
            <div className="font-sans text-slate-500">Total Staff (HRIS)</div>
            <div className="font-semibold mt-0.5">{data.hrMetrics.totalEmployees} ({data.hrMetrics.activeEmployees} active)</div>
          </div>
        </div>
      </div>
    </div>
  );
};
