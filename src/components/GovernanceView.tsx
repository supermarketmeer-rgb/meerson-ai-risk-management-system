import React, { useState } from 'react';
import { api, type BootstrapPayload } from '../api';
import type { AssistantContextPreset, Language } from '../types';
import { TRANSLATIONS } from '../i18n';
import { AskAiButton } from './AskAiButton';

interface Props {
  data: BootstrapPayload;
  language: Language;
  onRefresh: () => void;
  onAskAi?: (preset: AssistantContextPreset) => void;
}

export const GovernanceView: React.FC<Props> = ({ data, language, onRefresh, onAskAi }) => {
  const t = TRANSLATIONS[language];
  const [tab, setTab] = useState<'controls' | 'compliance' | 'audit' | 'bcp'>('controls');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500">Internal Controls · Regulatory Compliance · Internal Audit · Business Continuity</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AskAiButton
            category={tab === 'compliance' ? 'compliance' : tab === 'bcp' ? 'it' : 'treatment_audit'}
            language={language}
            labelEn={
              tab === 'compliance'
                ? 'Ask AI about Compliance'
                : tab === 'bcp'
                  ? 'Ask AI about IT Risk'
                  : 'Ask AI about Controls & Audit'
            }
            labelAr={
              tab === 'compliance'
                ? 'اسأل AI عن الالتزام'
                : tab === 'bcp'
                  ? 'اسأل AI عن مخاطر التقنية'
                  : 'اسأل AI عن الضوابط والتدقيق'
            }
            onAskAi={onAskAi}
          />
          <div className="flex flex-wrap items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            {([
              ['controls', `Controls (${data.controls.length})`],
              ['compliance', `Compliance (${data.compliance.length})`],
              ['audit', `Audit (${data.auditFindings.length})`],
              ['bcp', `Continuity (${data.continuityPlans.length})`],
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

      {tab === 'controls' && (
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
                <tr>
                  <th className="text-start font-medium px-4 py-3">Control</th>
                  <th className="text-start font-medium px-3 py-3">Type / Freq</th>
                  <th className="text-start font-medium px-3 py-3">Related Risk</th>
                  <th className="text-start font-medium px-3 py-3">Last Test</th>
                  <th className="text-start font-medium px-3 py-3">Test Result</th>
                  <th className="text-start font-medium px-4 py-3">Effectiveness</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.controls.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 max-w-sm">
                      <div className="font-mono text-[11px] text-slate-400">{c.id}</div>
                      <div className="font-medium mt-0.5">{c.name}</div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-slate-500">{c.type} · {c.frequency}</td>
                    <td className="px-3 py-3 font-mono whitespace-nowrap">{c.relatedRiskId}</td>
                    <td className="px-3 py-3 font-mono whitespace-nowrap text-slate-500">{c.lastTestDate}</td>
                    <td className={`px-3 py-3 whitespace-nowrap ${c.testResult === 'Fail' ? 'text-red-600 dark:text-red-400 font-semibold' : ''}`}>{c.testResult}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{c.effectiveness}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'compliance' && (
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
                <tr>
                  <th className="text-start font-medium px-4 py-3">Ref</th>
                  <th className="text-start font-medium px-4 py-3">Regulatory Requirement</th>
                  <th className="text-start font-medium px-3 py-3">Owner</th>
                  <th className="text-start font-medium px-3 py-3">Deadline</th>
                  <th className="text-end font-medium px-3 py-3">Violations</th>
                  <th className="text-start font-medium px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.compliance.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">{c.reference}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{c.title}</div>
                      <div className="text-[11px] text-slate-500">{c.framework} · {c.category}</div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">{c.owner}</td>
                    <td className="px-3 py-3 font-mono whitespace-nowrap">{c.deadline}</td>
                    <td className="px-3 py-3 text-end font-mono tabular-nums">{c.violationsCount}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{c.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
                <tr>
                  <th className="text-start font-medium px-4 py-3">Finding ID</th>
                  <th className="text-start font-medium px-4 py-3">Description & Recommendation</th>
                  <th className="text-start font-medium px-3 py-3">Links</th>
                  <th className="text-start font-medium px-3 py-3">Deadline</th>
                  <th className="text-start font-medium px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.auditFindings.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-3 font-mono whitespace-nowrap">{f.id}<div className="text-[10px] text-slate-400">{f.auditRef}</div></td>
                    <td className="px-4 py-3 max-w-md">
                      <div className="font-medium">{f.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{f.recommendation}</div>
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] whitespace-nowrap">{f.relatedRiskId} · {f.relatedControlId}</td>
                    <td className="px-3 py-3 font-mono whitespace-nowrap">{f.deadline}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <select
                        value={f.status}
                        onChange={async (e) => {
                          await api.updateAuditFinding(f.id, { status: e.target.value as typeof f.status });
                          onRefresh();
                        }}
                        className="h-8 px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                      >
                        {['Open', 'In Progress', 'Overdue', 'Closed'].map((s) => (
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

      {tab === 'bcp' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {data.continuityPlans.map((p) => (
            <div key={p.id} className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-2 text-xs">
              <div className="font-mono text-[11px] text-slate-400">{p.id} · {p.criticality}</div>
              <h3 className="text-sm font-semibold">{p.processName}</h3>
              <div className="font-mono text-slate-600 dark:text-slate-300 pt-1">RTO: {p.rtoHours}h · RPO: {p.rpoHours}h</div>
              <div className="text-slate-500">Owner: {p.owner} ({p.emergencyContact})</div>
              <div className="text-slate-500 pt-1 border-t border-slate-100 dark:border-slate-800">
                Last Test: {p.lastTestDate} · {p.lastTestResult}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
