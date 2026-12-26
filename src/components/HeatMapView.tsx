import React, { useMemo, useState } from 'react';
import type { BootstrapPayload } from '../api';
import type { AssistantContextPreset, Language, RiskItem } from '../types';
import { TRANSLATIONS } from '../i18n';
import { AskAiButton } from './AskAiButton';

interface Props {
  data: BootstrapPayload;
  language: Language;
  onAskAi?: (preset: AssistantContextPreset) => void;
}

export const HeatMapView: React.FC<Props> = ({ data, language, onAskAi }) => {
  const t = TRANSLATIONS[language];
  const [mode, setMode] = useState<'inherent' | 'residual'>('inherent');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [selectedCell, setSelectedCell] = useState<{ l: number; i: number } | null>(null);

  const risks = useMemo(() => {
    return data.risks.filter((r) => {
      if (r.status === 'Archived') return false;
      if (branchFilter !== 'ALL' && r.branchId !== branchFilter) return false;
      return true;
    });
  }, [data.risks, branchFilter]);

  const getRisksForCell = (l: number, i: number): RiskItem[] => {
    return risks.filter((r) => {
      if (mode === 'inherent') {
        return r.likelihood === l && r.impact === i;
      }
      // For residual projection on 5x5 matrix, map residualScore cleanly to nearest L*I cell
      const targetScore = r.residualScore;
      const effL = Math.max(1, Math.min(5, Math.round(targetScore / Math.max(1, r.impact))));
      return effL === l && r.impact === i;
    });
  };

  const cellStyle = (score: number) => {
    if (score > data.settings.riskMatrixThresholds.highMax)
      return 'bg-red-100 hover:bg-red-200/80 dark:bg-red-950/70 dark:hover:bg-red-900/70 text-red-900 dark:text-red-200 border-red-200 dark:border-red-900';
    if (score > data.settings.riskMatrixThresholds.moderateMax)
      return 'bg-amber-100 hover:bg-amber-200/80 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-900';
    if (score > data.settings.riskMatrixThresholds.lowMax)
      return 'bg-yellow-50 hover:bg-yellow-100 dark:bg-yellow-950/40 dark:hover:bg-yellow-900/50 text-yellow-900 dark:text-yellow-200 border-yellow-200 dark:border-yellow-900';
    return 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-900';
  };

  const selectedRisks = selectedCell ? getRisksForCell(selectedCell.l, selectedCell.i) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configurable thresholds: Low 1–{data.settings.riskMatrixThresholds.lowMax} · Moderate –{data.settings.riskMatrixThresholds.moderateMax} · High –{data.settings.riskMatrixThresholds.highMax} · Critical &gt;{data.settings.riskMatrixThresholds.highMax}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AskAiButton category="general" language={language} labelEn="Ask AI about Risk Exposure" labelAr="اسأل AI عن التعرض للمخاطر" onAskAi={onAskAi} />
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            <button
              onClick={() => { setMode('inherent'); setSelectedCell(null); }}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                mode === 'inherent' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Inherent Risk
            </button>
            <button
              onClick={() => { setMode('residual'); setSelectedCell(null); }}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                mode === 'residual' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Residual Risk
            </button>
          </div>
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
          >
            <option value="ALL">{t.allBranches}</option>
            {data.branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-6">
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-1.5">
              <tbody>
                {[5, 4, 3, 2, 1].map((l) => (
                  <tr key={l}>
                    <td className="w-28 text-xs font-medium text-slate-600 dark:text-slate-400 text-end pe-3 whitespace-nowrap">
                      {l}. {data.settings.likelihoodLabels[l - 1]}
                    </td>
                    {[1, 2, 3, 4, 5].map((i) => {
                      const score = l * i;
                      const list = getRisksForCell(l, i);
                      const isSel = selectedCell?.l === l && selectedCell?.i === i;
                      return (
                        <td key={i} className="w-1/5">
                          <button
                            onClick={() => setSelectedCell({ l, i })}
                            className={`w-full h-20 rounded-md border flex flex-col items-center justify-center transition-all ${cellStyle(score)} ${
                              isSel ? 'ring-2 ring-slate-900 dark:ring-sky-400' : ''
                            }`}
                          >
                            <span className="text-xl font-bold font-mono tabular-nums">{list.length}</span>
                            <span className="text-[11px] opacity-75 font-mono">Score {score}</span>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
                <tr>
                  <td />
                  {[1, 2, 3, 4, 5].map((i) => (
                    <td key={i} className="text-center text-xs font-medium text-slate-600 dark:text-slate-400 pt-2">
                      {i}. {data.settings.impactLabels[i - 1]}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <h3 className="text-sm font-semibold mb-1">
            {selectedCell ? `Cell L${selectedCell.l} × I${selectedCell.i} (Score ${selectedCell.l * selectedCell.i})` : 'Select a Matrix Cell'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            {selectedCell ? `${selectedRisks.length} associated risk(s)` : 'Click any square to inspect matching enterprise risks.'}
          </p>
          <div className="space-y-2.5 max-h-[380px] overflow-y-auto">
            {selectedRisks.map((r) => (
              <div key={r.id} className="p-3 rounded-md border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                <div className="flex items-center justify-between font-mono text-slate-500">
                  <span>{r.id}</span>
                  <span>Inh {r.inherentScore} → Res {r.residualScore}</span>
                </div>
                <div className="font-medium text-slate-900 dark:text-slate-100">{r.title}</div>
                <div className="text-[11px] text-slate-500">{r.category} · {r.owner} · {r.status}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
