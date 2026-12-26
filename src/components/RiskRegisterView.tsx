import React, { useMemo, useState } from 'react';
import { Download, Plus, Search, X } from 'lucide-react';
import { api, type BootstrapPayload } from '../api';
import type { AssistantContextPreset, Language, RiskCategory, RiskItem, RiskStatus, TreatmentStrategy } from '../types';
import { TRANSLATIONS } from '../i18n';
import { AskAiButton } from './AskAiButton';

interface Props {
  data: BootstrapPayload;
  language: Language;
  onRefresh: () => void;
  onAskAi?: (preset: AssistantContextPreset) => void;
}

const CATEGORIES: RiskCategory[] = [
  'Credit',
  'Operational',
  'Financial',
  'Compliance',
  'Human Resources',
  'IT',
  'Strategic',
  'Business Continuity',
];

const STATUSES: RiskStatus[] = ['Open', 'Under Treatment', 'Pending Approval', 'Accepted', 'Closed', 'Archived'];

export const RiskRegisterView: React.FC<Props> = ({ data, language, onRefresh, onAskAi }) => {
  const t = TRANSLATIONS[language];
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [levelFilter, setLevelFilter] = useState('ALL');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [selectedRisk, setSelectedRisk] = useState<RiskItem | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'Credit' as RiskCategory,
    subcategory: 'Delinquency Risk',
    branchId: data.branches[1]?.id || data.branches[0]?.id || 'BR-HO',
    departmentId: data.departments[0]?.id || 'DEP-CR',
    owner: 'Amira Al-Rashid',
    rootCause: '',
    consequences: '',
    existingControls: '',
    likelihood: 3,
    impact: 4,
    controlEffectiveness: 'Partially Effective' as 'Effective' | 'Partially Effective' | 'Ineffective',
    treatmentStrategy: 'Reduce' as TreatmentStrategy,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.risks.filter((r) => {
      if (catFilter !== 'ALL' && r.category !== catFilter) return false;
      if (levelFilter !== 'ALL' && r.residualLevel !== levelFilter) return false;
      if (branchFilter !== 'ALL' && r.branchId !== branchFilter) return false;
      if (q && !`${r.id} ${r.title} ${r.owner} ${r.category} ${r.subcategory}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.risks, search, catFilter, levelFilter, branchFilter]);

  const levelColor = (level: string) => {
    if (level === 'Critical') return 'text-red-700 dark:text-red-400 font-semibold';
    if (level === 'High') return 'text-amber-700 dark:text-amber-400 font-semibold';
    if (level === 'Moderate') return 'text-sky-700 dark:text-sky-400';
    return 'text-emerald-700 dark:text-emerald-400';
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.createRisk(form);
      setShowCreate(false);
      setForm({ ...form, title: '', description: '', rootCause: '', consequences: '', existingControls: '' });
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save risk.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (risk: RiskItem, status: RiskStatus) => {
    try {
      const updated = await api.updateRisk(risk.id, { status });
      setSelectedRisk(updated);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {data.risks.length} total records · Deterministic scoring via Engine A
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <AskAiButton
            category="general"
            language={language}
            labelEn="Ask AI about Registered Risks"
            labelAr="اسأل AI عن المخاطر المسجلة"
            onAskAi={onAskAi}
          />
          <a
            href="/api/export/risks"
            className="h-9 px-3.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {t.exportExcel}
          </a>
          <button
            onClick={() => setShowCreate(true)}
            className="h-9 px-3.5 rounded-md bg-slate-900 dark:bg-sky-600 text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-800 dark:hover:bg-sky-500 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {t.addRisk}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute top-2.5 start-3" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.search}
            className="w-full h-9 ps-9 pe-3 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
          />
        </div>
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="h-9 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md">
          <option value="ALL">{t.allCategories}</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)} className="h-9 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md">
          <option value="ALL">{t.allLevels}</option>
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Moderate">Moderate</option>
          <option value="Low">Low</option>
        </select>
        <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="h-9 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md">
          <option value="ALL">{t.allBranches}</option>
          {data.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>

      {/* Dense Enterprise Risk Table */}
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="text-start font-medium px-4 py-3">Risk ID</th>
                <th className="text-start font-medium px-4 py-3">Title & Category</th>
                <th className="text-start font-medium px-3 py-3">Branch</th>
                <th className="text-end font-medium px-3 py-3">L × I</th>
                <th className="text-end font-medium px-3 py-3">Inherent</th>
                <th className="text-start font-medium px-3 py-3">Control</th>
                <th className="text-end font-medium px-3 py-3">Residual</th>
                <th className="text-start font-medium px-3 py-3">Status</th>
                <th className="text-start font-medium px-4 py-3">Owner</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-500">{t.noData}</td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setSelectedRisk(r)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">{r.id}</td>
                    <td className="px-4 py-3 max-w-[300px]">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {language === 'ar' && r.titleAr ? r.titleAr : r.title}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {r.category} · {r.subcategory}
                      </div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {data.branches.find((b) => b.id === r.branchId)?.code || r.branchId}
                    </td>
                    <td className="px-3 py-3 text-end font-mono tabular-nums whitespace-nowrap">
                      {r.likelihood}×{r.impact}
                    </td>
                    <td className="px-3 py-3 text-end font-mono tabular-nums">
                      {r.inherentScore}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {r.controlEffectiveness}
                    </td>
                    <td className={`px-3 py-3 text-end font-mono tabular-nums whitespace-nowrap ${levelColor(r.residualLevel)}`}>
                      {r.residualScore} · {r.residualLevel}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-slate-700 dark:text-slate-300">{r.status}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">{r.owner}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Risk Detail Modal */}
      {selectedRisk && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <div className="text-xs font-mono text-slate-500">{selectedRisk.id} · {selectedRisk.category} · {selectedRisk.source}</div>
                <h3 className="text-lg font-semibold mt-1">{selectedRisk.title}</h3>
              </div>
              <button onClick={() => setSelectedRisk(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300">{selectedRisk.description}</p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-slate-200 dark:border-slate-800 font-mono tabular-nums text-xs">
              <div>
                <div className="text-slate-400 font-sans">Inherent</div>
                <div className="text-base font-semibold mt-0.5">{selectedRisk.inherentScore} ({selectedRisk.riskLevel})</div>
              </div>
              <div>
                <div className="text-slate-400 font-sans">Control</div>
                <div className="font-sans font-medium mt-0.5">{selectedRisk.controlEffectiveness}</div>
              </div>
              <div>
                <div className="text-slate-400 font-sans">Residual</div>
                <div className={`text-base font-semibold mt-0.5 ${levelColor(selectedRisk.residualLevel)}`}>
                  {selectedRisk.residualScore} ({selectedRisk.residualLevel})
                </div>
              </div>
              <div>
                <div className="text-slate-400 font-sans">Appetite</div>
                <div className="font-sans font-medium mt-0.5">{selectedRisk.appetiteStatus}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">Root Cause</div>
                <p className="text-slate-600 dark:text-slate-400">{selectedRisk.rootCause || '—'}</p>
              </div>
              <div>
                <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">Existing Controls</div>
                <p className="text-slate-600 dark:text-slate-400">{selectedRisk.existingControls || '—'}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <span className="text-xs font-medium text-slate-500">Update Status:</span>
              {STATUSES.map((st) => (
                <button
                  key={st}
                  onClick={() => handleStatusChange(selectedRisk, st)}
                  className={`px-2.5 py-1 text-xs rounded border transition-colors ${
                    selectedRisk.status === st
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-sky-600 dark:border-sky-600'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="pt-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">Assessment History</div>
              <div className="space-y-1.5 text-xs">
                {selectedRisk.history.map((h, i) => (
                  <div key={i} className="flex items-center justify-between text-slate-500 font-mono tabular-nums border-b border-slate-100 dark:border-slate-800 pb-1">
                    <span className="font-sans">{h.date} · {h.actor} — {h.note}</span>
                    <span>Inh {h.inherentScore} → Res {h.residualScore}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Risk Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg max-w-xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-semibold">{t.addRisk}</h3>
              <button type="button" onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Risk Title</label>
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full h-9 px-3 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Category</label>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as RiskCategory })} className="w-full h-9 px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900">
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Branch</label>
                <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} className="w-full h-9 px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900">
                  {data.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Likelihood (1–5)</label>
                <input type="number" min={1} max={5} value={form.likelihood} onChange={(e) => setForm({ ...form, likelihood: Number(e.target.value) })} className="w-full h-9 px-3 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Impact (1–5)</label>
                <input type="number" min={1} max={5} value={form.impact} onChange={(e) => setForm({ ...form, impact: Number(e.target.value) })} className="w-full h-9 px-3 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Controls</label>
                <select value={form.controlEffectiveness} onChange={(e) => setForm({ ...form, controlEffectiveness: e.target.value as 'Effective' | 'Partially Effective' | 'Ineffective' })} className="w-full h-9 px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900">
                  <option>Effective</option>
                  <option>Partially Effective</option>
                  <option>Ineffective</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Description</label>
              <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full p-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Root Cause</label>
              <input value={form.rootCause} onChange={(e) => setForm({ ...form, rootCause: e.target.value })} className="w-full h-9 px-3 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="h-9 px-4 text-xs border border-slate-200 dark:border-slate-700 rounded">{t.cancel}</button>
              <button type="submit" disabled={saving} className="h-9 px-4 text-xs bg-slate-900 dark:bg-sky-600 text-white rounded font-medium">
                {saving ? 'Saving...' : t.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
