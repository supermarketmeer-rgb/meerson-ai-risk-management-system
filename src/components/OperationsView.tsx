import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { api, type BootstrapPayload } from '../api';
import type { AssistantContextPreset, CurrencyCode, Language, RiskCategory, RiskLevel } from '../types';
import { TRANSLATIONS, formatCurrency, formatDualCurrency, formatNumber } from '../i18n';
import { AskAiButton } from './AskAiButton';

interface Props {
  data: BootstrapPayload;
  language: Language;
  onRefresh: () => void;
  onAskAi?: (preset: AssistantContextPreset) => void;
  displayCurrency?: CurrencyCode;
}

export const OperationsView: React.FC<Props> = ({ data, language, onRefresh, onAskAi, displayCurrency }) => {
  const cur = displayCurrency || (data.settings.currency === 'USD' ? 'USD' : 'IQD');
  const rate = data.settings.usdToIqdRate || 1310;
  const t = TRANSLATIONS[language];
  const [tab, setTab] = useState<'kris' | 'incidents' | 'actions'>('kris');
  const [showIncModal, setShowIncModal] = useState(false);
  const [incForm, setIncForm] = useState({
    title: '',
    category: 'Operational' as RiskCategory,
    branchId: data.branches[1]?.id || 'BR-HO',
    departmentId: data.departments[1]?.id || 'DEP-OP',
    severity: 'Moderate' as RiskLevel,
    financialImpact: 0,
    rootCause: '',
    immediateAction: '',
    responsiblePerson: 'Branch Manager',
  });

  const handleLogIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createIncident(incForm);
    setShowIncModal(false);
    setIncForm({ ...incForm, title: '', rootCause: '', immediateAction: '', financialImpact: 0 });
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500">Key Risk Indicators · Operational Incident Workflow · Mitigation Action Plans</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AskAiButton
            category={tab === 'actions' ? 'treatment_audit' : 'operational'}
            language={language}
            labelEn={tab === 'actions' ? 'Ask AI about Corrective Actions' : 'Ask AI about Operational Risk'}
            labelAr={tab === 'actions' ? 'اسأل AI عن الإجراءات التصحيحية' : 'اسأل AI عن المخاطر التشغيلية'}
            onAskAi={onAskAi}
          />
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            {([
              ['kris', `KRI (${data.kris.length})`],
              ['incidents', `Incidents (${data.incidents.length})`],
              ['actions', `Action Plans (${data.actions.length})`],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                  tab === key ? 'bg-white dark:bg-slate-900 shadow-sm text-slate-900 dark:text-slate-100' : 'text-slate-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {tab === 'kris' && (
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
                <tr>
                  <th className="text-start font-medium px-5 py-3">Code</th>
                  <th className="text-start font-medium px-4 py-3">Indicator & Formula</th>
                  <th className="text-start font-medium px-3 py-3">Source</th>
                  <th className="text-end font-medium px-3 py-3">Current</th>
                  <th className="text-end font-medium px-3 py-3">G / A / R</th>
                  <th className="text-start font-medium px-5 py-3">Status & Trend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.kris.map((k) => {
                  const statusCls =
                    k.status === 'Red'
                      ? 'text-red-600 dark:text-red-400 font-semibold'
                      : k.status === 'Amber'
                      ? 'text-amber-600 dark:text-amber-400 font-semibold'
                      : 'text-emerald-600 dark:text-emerald-400 font-semibold';
                  return (
                    <tr key={k.id}>
                      <td className="px-5 py-3 font-mono text-slate-500 whitespace-nowrap">{k.code}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {language === 'ar' ? k.nameAr : k.name}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono mt-0.5">{k.formula}</div>
                      </td>
                      <td className="px-3 py-3 text-slate-500 whitespace-nowrap">{k.dataSource}</td>
                      <td className="px-3 py-3 text-end font-mono tabular-nums font-semibold">
                        {formatNumber(k.currentValue, k.unit === 'count' ? 0 : 2)}{k.unit === '%' ? '%' : ''}
                      </td>
                      <td className="px-3 py-3 text-end font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {k.greenThreshold} / {k.amberThreshold} / {k.redThreshold}
                      </td>
                      <td className={`px-5 py-3 whitespace-nowrap ${statusCls}`}>
                        {k.status} · <span className="font-normal text-slate-500">{k.trend}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'incidents' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={() => setShowIncModal(true)}
              className="h-9 px-3.5 rounded-md bg-slate-900 dark:bg-sky-600 text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Report Incident
            </button>
          </div>
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
                  <tr>
                    <th className="text-start font-medium px-4 py-3">ID</th>
                    <th className="text-start font-medium px-4 py-3">Incident & Root Cause</th>
                    <th className="text-start font-medium px-3 py-3">Branch</th>
                    <th className="text-end font-medium px-3 py-3">Loss Impact</th>
                    <th className="text-start font-medium px-3 py-3">Severity</th>
                    <th className="text-start font-medium px-4 py-3">Workflow Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.incidents.map((inc) => (
                    <tr key={inc.id}>
                      <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">{inc.id}</td>
                      <td className="px-4 py-3 max-w-md">
                        <div className="font-medium text-slate-900 dark:text-slate-100">{inc.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{inc.category} · {inc.date} · {inc.rootCause}</div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">{data.branches.find((b) => b.id === inc.branchId)?.code || inc.branchId}</td>
                      <td className="px-3 py-3 text-end font-mono tabular-nums whitespace-nowrap">
                        <span title={formatDualCurrency(inc.financialImpact, cur, rate)}>
                          {formatCurrency(inc.financialImpact, cur, rate, true)}
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">{inc.severity}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <select
                          value={inc.status}
                          onChange={async (e) => {
                            await api.updateIncident(inc.id, { status: e.target.value as typeof inc.status });
                            onRefresh();
                          }}
                          className="h-8 px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                        >
                          {['Registered', 'Under Review', 'Investigation', 'Root Cause Analysis', 'Corrective Action', 'Verification', 'Closed'].map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'actions' && (
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
                <tr>
                  <th className="text-start font-medium px-4 py-3">Action / Risk</th>
                  <th className="text-start font-medium px-3 py-3">Strategy</th>
                  <th className="text-start font-medium px-3 py-3">Owner</th>
                  <th className="text-start font-medium px-3 py-3">Due Date</th>
                  <th className="text-end font-medium px-3 py-3">Progress</th>
                  <th className="text-start font-medium px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.actions.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 max-w-md">
                      <div className="font-mono text-[11px] text-slate-400">{a.id} → {a.riskId}</div>
                      <div className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">{a.description}</div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">{a.strategy}</td>
                    <td className="px-3 py-3 whitespace-nowrap text-slate-500">{a.responsibleEmployee}</td>
                    <td className="px-3 py-3 font-mono whitespace-nowrap">{a.dueDate}</td>
                    <td className="px-3 py-3 text-end font-mono tabular-nums whitespace-nowrap">{a.completionPct}%</td>
                    <td className={`px-4 py-3 whitespace-nowrap ${a.status === 'Overdue' ? 'text-red-600 dark:text-red-400 font-semibold' : ''}`}>
                      <select
                        value={a.status}
                        onChange={async (e) => {
                          const st = e.target.value as typeof a.status;
                          await api.updateAction(a.id, { status: st, completionPct: st === 'Completed' ? 100 : a.completionPct });
                          onRefresh();
                        }}
                        className="h-8 px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                      >
                        {['Not Started', 'In Progress', 'Overdue', 'Pending Verification', 'Completed'].map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showIncModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form onSubmit={handleLogIncident} className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-semibold">Report Operational Incident</h3>
              <button type="button" onClick={() => setShowIncModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <input required placeholder="Incident Title" value={incForm.title} onChange={(e) => setIncForm({ ...incForm, title: e.target.value })} className="w-full h-9 px-3 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900" />
            <div className="grid grid-cols-2 gap-3">
              <select value={incForm.branchId} onChange={(e) => setIncForm({ ...incForm, branchId: e.target.value })} className="h-9 px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900">
                {data.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <input type="number" placeholder="Financial Impact" value={incForm.financialImpact} onChange={(e) => setIncForm({ ...incForm, financialImpact: Number(e.target.value) })} className="h-9 px-3 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono" />
            </div>
            <input placeholder="Root Cause" value={incForm.rootCause} onChange={(e) => setIncForm({ ...incForm, rootCause: e.target.value })} className="w-full h-9 px-3 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900" />
            <input placeholder="Immediate Action Taken" value={incForm.immediateAction} onChange={(e) => setIncForm({ ...incForm, immediateAction: e.target.value })} className="w-full h-9 px-3 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowIncModal(false)} className="h-9 px-4 text-xs border border-slate-200 dark:border-slate-700 rounded">{t.cancel}</button>
              <button type="submit" className="h-9 px-4 text-xs bg-slate-900 dark:bg-sky-600 text-white rounded font-medium">Submit Incident</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
