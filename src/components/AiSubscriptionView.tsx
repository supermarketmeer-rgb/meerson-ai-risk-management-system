import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Globe,
  RotateCcw,
  Shield,
  Wifi,
} from 'lucide-react';
import { api, type BootstrapPayload } from '../api';
import type { AiOperatingMode, AiProviderConfig, AiSubscriptionSettings, Language } from '../types';
import { TRANSLATIONS, formatNumber } from '../i18n';

interface Props {
  data: BootstrapPayload;
  language: Language;
  onRefresh: () => void;
}

type TabKey = 'providers' | 'usage' | 'features' | 'audit';

export const AiSubscriptionView: React.FC<Props> = ({ data, language, onRefresh }) => {
  const t = TRANSLATIONS[language];
  const [tab, setTab] = useState<TabKey>('providers');
  const [sub, setSub] = useState<AiSubscriptionSettings>(data.aiSubscription);
  const [providers, setProviders] = useState<AiProviderConfig[]>(data.aiProviders);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string; latencyMs: number }>>({});

  const budgetPct =
    sub.maxMonthlyBudgetUsd > 0
      ? Math.min(100, (data.aiUsage.estimatedCostUsd / sub.maxMonthlyBudgetUsd) * 100)
      : 0;
  const remainingBudget = Math.max(0, sub.maxMonthlyBudgetUsd - data.aiUsage.estimatedCostUsd);

  const saveSubscription = async (patch?: Partial<AiSubscriptionSettings>) => {
    const next = patch ? { ...sub, ...patch } : sub;
    setSub(next);
    setSaving(true);
    setFeedback(null);
    try {
      await api.updateAiSubscription(next);
      setFeedback('AI Subscription & Provider settings saved and recorded in AI Audit Log.');
      onRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const saveProvider = async (p: AiProviderConfig) => {
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await api.updateAiProvider(p.id, {
        enabled: p.enabled,
        baseUrl: p.baseUrl,
        model: p.model,
        organizationId: p.organizationId,
        timeoutMs: p.timeoutMs,
        maxTokens: p.maxTokens,
      });
      setProviders((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
      setFeedback(`Updated adapter configuration for ${p.name}.`);
      onRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Provider update failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestProvider = async (p: AiProviderConfig) => {
    setTestingId(p.id);
    try {
      const res = await api.testAiProvider(p.id);
      setTestResults((prev) => ({
        ...prev,
        [p.id]: { ok: res.ok, message: res.message, latencyMs: res.latencyMs },
      }));
      setProviders((prev) => prev.map((x) => (x.id === p.id ? res.provider : x)));
      onRefresh();
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [p.id]: { ok: false, message: err instanceof Error ? err.message : 'Test error', latencyMs: 0 },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleResetUsage = async () => {
    setSaving(true);
    try {
      await api.resetAiUsage();
      setFeedback('Monthly AI usage and budget counters have been reset.');
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const toggleFeature = (key: string, field: 'enabled' | 'allowExternalCloud', val: boolean) => {
    const nextToggles = sub.featureToggles.map((ft) =>
      ft.key === key ? { ...ft, [field]: val } : ft
    );
    setSub({ ...sub, featureToggles: nextToggles });
  };

  const statusTone = (status: string) => {
    if (status === 'AI Enabled' || status === 'Local AI Connected' || status === 'Connected') {
      return 'text-emerald-700 dark:text-emerald-400';
    }
    if (status.includes('Failed') || status.includes('Limit Reached') || status === 'Unavailable') {
      return 'text-red-700 dark:text-red-400';
    }
    return 'text-amber-700 dark:text-amber-400';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500">
            Optional Multi-Provider Architecture · Status:{' '}
            <span className={`font-semibold ${statusTone(data.aiStatusBadge)}`}>{data.aiStatusBadge}</span>
          </p>
        </div>
        <button
          onClick={() => saveSubscription()}
          disabled={saving}
          className="h-9 px-4 rounded-md bg-slate-900 dark:bg-sky-600 text-white text-xs font-medium disabled:opacity-50"
        >
          {saving ? 'Saving...' : t.save}
        </button>
      </div>

      {/* Zero-Key Architecture Banner */}
      <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
        <Shield className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
        <div>
          <strong>Server-Side Credential Protection & Optional Operation:</strong> Provider API keys are never stored in the browser or frontend code. Manage provider credentials strictly via backend server environment variables (e.g. <span className="font-mono">GEMINI_API_KEY</span>, <span className="font-mono">OPENAI_API_KEY</span>, <span className="font-mono">ANTHROPIC_API_KEY</span>, <span className="font-mono">CUSTOM_AI_API_KEY</span>) or connect to a key-free Local AI server (Ollama). Engines A & B always run independently without AI.
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-md bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900 text-xs text-sky-800 dark:text-sky-200">
          {feedback}
        </div>
      )}

      {/* Sub Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-lg">
        {([
          ['providers', 'Providers & Mode'],
          ['usage', 'Usage & Budget Limits'],
          ['features', 'Module Feature Controls & Privacy'],
          ['audit', `AI Audit Log (${data.aiAuditLogs.length})`],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === key
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ==================== TAB 1: PROVIDERS & MODE ==================== */}
      {tab === 'providers' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4 text-xs">
            <h3 className="text-sm font-semibold">Operating Mode & Routing Policy</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-slate-500 mb-1">Global AI Master Switch</label>
                <select
                  value={sub.aiEnabled ? 'enabled' : 'disabled'}
                  onChange={(e) => setSub({ ...sub, aiEnabled: e.target.value === 'enabled' })}
                  className="w-full h-9 px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                >
                  <option value="enabled">AI Enabled (Optional)</option>
                  <option value="disabled">AI Disabled (Zero External Calls)</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">AI Operating Mode</label>
                <select
                  value={sub.operatingMode}
                  onChange={(e) => setSub({ ...sub, operatingMode: e.target.value as AiOperatingMode })}
                  className="w-full h-9 px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                >
                  <option value="cloud">Cloud AI API</option>
                  <option value="local">Local AI (On-Premise)</option>
                  <option value="disabled">AI Disabled</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Primary Provider</label>
                <select
                  value={sub.primaryProviderId}
                  onChange={(e) => setSub({ ...sub, primaryProviderId: e.target.value })}
                  className="w-full h-9 px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                >
                  {providers.filter((p) => p.isCloud).map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Secondary / Alternative Provider</label>
                <select
                  value={sub.secondaryProviderId}
                  onChange={(e) => setSub({ ...sub, secondaryProviderId: e.target.value })}
                  className="w-full h-9 px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                >
                  <option value="">None (No Fallback)</option>
                  {providers.filter((p) => p.id !== sub.primaryProviderId).map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <label className="flex items-center justify-between p-3 rounded border border-slate-200 dark:border-slate-800 cursor-pointer">
                <span>
                  <span className="font-medium block">Explicit Automatic Fallback</span>
                  <span className="text-[11px] text-slate-500">Only switches to Secondary Provider when Primary fails and this toggle is enabled.</span>
                </span>
                <input
                  type="checkbox"
                  checked={sub.automaticFallbackEnabled}
                  onChange={(e) => setSub({ ...sub, automaticFallbackEnabled: e.target.checked })}
                  className="w-4 h-4 accent-sky-600"
                />
              </label>
              <label className="flex items-center justify-between p-3 rounded border border-slate-200 dark:border-slate-800 cursor-pointer">
                <span>
                  <span className="font-medium block">Allow Automatic Background AI Requests</span>
                  <span className="text-[11px] text-slate-500">When off, AI runs only on explicit administrator/user click.</span>
                </span>
                <input
                  type="checkbox"
                  checked={sub.automaticRequestsEnabled}
                  onChange={(e) => setSub({ ...sub, automaticRequestsEnabled: e.target.checked })}
                  className="w-4 h-4 accent-sky-600"
                />
              </label>
            </div>
          </div>

          {/* Provider Adapter Cards */}
          <div className="grid grid-cols-1 gap-4">
            {providers.map((p) => {
              const testRes = testResults[p.id];
              const isPrimary = sub.primaryProviderId === p.id && sub.operatingMode === 'cloud';
              const isLocalActive = !p.isCloud && sub.operatingMode === 'local';
              return (
                <div
                  key={p.id}
                  className={`bg-white dark:bg-[#0F172A] border rounded-lg p-5 space-y-4 text-xs ${
                    isPrimary || isLocalActive
                      ? 'border-sky-500 dark:border-sky-500'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div className="flex items-center gap-2.5">
                      {p.isCloud ? <Globe className="w-4 h-4 text-sky-600" /> : <Cpu className="w-4 h-4 text-emerald-600" />}
                      <div>
                        <h4 className="text-sm font-semibold">
                          {p.name}{' '}
                          <span className="text-[11px] font-normal text-slate-500">
                            · {p.isCloud ? 'Cloud Provider' : 'Local On-Premise'}
                            {isPrimary ? ' · Active Primary' : ''}
                            {isLocalActive ? ' · Active Local Mode' : ''}
                          </span>
                        </h4>
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                          Status: <span className={statusTone(p.status)}>{p.status}</span> · {p.credentialStatusLabel}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <label className="inline-flex items-center gap-1.5 text-xs me-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={p.enabled}
                          onChange={(e) =>
                            setProviders((prev) => prev.map((x) => (x.id === p.id ? { ...x, enabled: e.target.checked } : x)))
                          }
                          className="accent-sky-600"
                        />
                        Enabled
                      </label>
                      <button
                        onClick={() => saveProvider(p)}
                        className="h-8 px-3 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Save Adapter
                      </button>
                      <button
                        onClick={() => handleTestProvider(p)}
                        disabled={testingId === p.id}
                        className="h-8 px-3 rounded bg-slate-900 dark:bg-sky-600 text-white inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Wifi className="w-3.5 h-3.5" />
                        {testingId === p.id ? 'Testing...' : 'Test Connection'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-slate-500 mb-1">Model Name</label>
                      <input
                        value={p.model}
                        onChange={(e) =>
                          setProviders((prev) => prev.map((x) => (x.id === p.id ? { ...x, model: e.target.value } : x)))
                        }
                        className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-slate-500 mb-1">API Base URL / Local Endpoint</label>
                      <input
                        value={p.baseUrl}
                        onChange={(e) =>
                          setProviders((prev) => prev.map((x) => (x.id === p.id ? { ...x, baseUrl: e.target.value } : x)))
                        }
                        className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-slate-500 mb-1">Timeout (ms)</label>
                        <input
                          type="number"
                          value={p.timeoutMs}
                          onChange={(e) =>
                            setProviders((prev) => prev.map((x) => (x.id === p.id ? { ...x, timeoutMs: Number(e.target.value) } : x)))
                          }
                          className="w-full h-9 px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 mb-1">Max Tokens</label>
                        <input
                          type="number"
                          value={p.maxTokens}
                          onChange={(e) =>
                            setProviders((prev) => prev.map((x) => (x.id === p.id ? { ...x, maxTokens: Number(e.target.value) } : x)))
                          }
                          className="w-full h-9 px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  {p.lastSuccessfulConnectionAt && (
                    <div className="text-[11px] font-mono text-slate-400">
                      Last Successful Connection: {p.lastSuccessfulConnectionAt.slice(0, 19).replace('T', ' ')}
                    </div>
                  )}

                  {testRes && (
                    <div
                      className={`p-3 rounded border text-xs flex items-start gap-2 ${
                        testRes.ok
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                          : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200'
                      }`}
                    >
                      {testRes.ok ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
                      <div>
                        <span>{testRes.message}</span>
                        <span className="font-mono text-[11px] ms-2">({testRes.latencyMs}ms)</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: USAGE & BUDGET LIMITS ==================== */}
      {tab === 'usage' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5">
              <div className="text-xs text-slate-500">Monthly Requests (Local Log)</div>
              <div className="text-2xl font-semibold font-mono tabular-nums mt-2">{data.aiUsage.monthlyRequests}</div>
              <div className="text-[11px] text-slate-500 mt-1 font-mono">
                OK: {data.aiUsage.successfulRequests} · Failed: {data.aiUsage.failedRequests}
              </div>
            </div>
            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5">
              <div className="text-xs text-slate-500">Tokens Recorded</div>
              <div className="text-2xl font-semibold font-mono tabular-nums mt-2">
                {formatNumber(data.aiUsage.inputTokens + data.aiUsage.outputTokens)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 font-mono">
                In: {data.aiUsage.inputTokens} · Out: {data.aiUsage.outputTokens}
              </div>
            </div>
            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5">
              <div className="text-xs text-slate-500">Estimated Cost (USD)</div>
              <div className="text-2xl font-semibold font-mono tabular-nums mt-2">
                ${data.aiUsage.estimatedCostUsd.toFixed(4)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">Local estimate · Not live billing balance</div>
            </div>
            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5">
              <div className="text-xs text-slate-500">Remaining Configured Budget</div>
              <div className="text-2xl font-semibold font-mono tabular-nums mt-2">${remainingBudget.toFixed(2)}</div>
              <div className="text-[11px] text-slate-500 mt-1 font-mono">
                of ${sub.maxMonthlyBudgetUsd.toFixed(2)} ({budgetPct.toFixed(1)}% used)
              </div>
            </div>
          </div>

          {/* Budget Progress Bar */}
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">Monthly Budget Consumption & Warning Thresholds (70% / 85% / 100%)</span>
              <button
                onClick={handleResetUsage}
                className="h-8 px-3 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Period Counters
              </button>
            </div>
            <div className="h-3 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  budgetPct >= 100 ? 'bg-red-600' : budgetPct >= 85 ? 'bg-amber-500' : 'bg-sky-600'
                }`}
                style={{ width: `${Math.max(2, budgetPct)}%` }}
              />
            </div>
            <div className="text-[11px] text-slate-500">
              Provider-reported token records: <span className="font-mono">{data.aiUsage.providerReportedUsageCount}</span>. External remaining account balance is only available when directly exposed by a provider API.
            </div>
          </div>

          {/* Limits Form */}
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4 text-xs">
            <h3 className="text-sm font-semibold">Usage Limits & Cost Protection</h3>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-slate-500 mb-1">Max Monthly Budget (USD)</label>
                <input
                  type="number"
                  value={sub.maxMonthlyBudgetUsd}
                  onChange={(e) => setSub({ ...sub, maxMonthlyBudgetUsd: Number(e.target.value) })}
                  className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Max Daily Requests</label>
                <input
                  type="number"
                  value={sub.maxDailyRequests}
                  onChange={(e) => setSub({ ...sub, maxDailyRequests: Number(e.target.value) })}
                  className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Max Monthly Requests</label>
                <input
                  type="number"
                  value={sub.maxMonthlyRequests}
                  onChange={(e) => setSub({ ...sub, maxMonthlyRequests: Number(e.target.value) })}
                  className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Max Tokens / Request</label>
                <input
                  type="number"
                  value={sub.maxTokensPerRequest}
                  onChange={(e) => setSub({ ...sub, maxTokensPerRequest: Number(e.target.value) })}
                  className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={sub.autoSuspendOnBudget}
                onChange={(e) => setSub({ ...sub, autoSuspendOnBudget: e.target.checked })}
                className="accent-sky-600"
              />
              Automatically suspend additional paid AI requests when monthly budget limit is reached.
            </label>
          </div>

          {/* Monthly Usage Chart */}
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5">
            <h3 className="text-sm font-semibold mb-4">Monthly AI Request History</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.aiUsageHistory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', fontSize: '12px', color: '#fff' }} />
                  <Bar dataKey="successful" name="Successful" fill="#0284c7" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="failed" name="Failed" fill="#dc2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: FEATURE GATES & PRIVACY ==================== */}
      {tab === 'features' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3 text-xs">
            <h3 className="text-sm font-semibold">Global Privacy & Data Minimization</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="flex items-start gap-2.5 p-3 rounded border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sub.allowExternalTransmission}
                  onChange={(e) => setSub({ ...sub, allowExternalTransmission: e.target.checked })}
                  className="mt-0.5 accent-sky-600"
                />
                <span>
                  <span className="font-medium block">Allow External Cloud Transmission</span>
                  <span className="text-[11px] text-slate-500">Uncheck to strictly block all cloud API calls (Local AI stays available).</span>
                </span>
              </label>
              <label className="flex items-start gap-2.5 p-3 rounded border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sub.maskSensitiveFields}
                  onChange={(e) => setSub({ ...sub, maskSensitiveFields: e.target.checked })}
                  className="mt-0.5 accent-sky-600"
                />
                <span>
                  <span className="font-medium block">Mask Officers & Account Refs</span>
                  <span className="text-[11px] text-slate-500">Replaces officer names and owners with [MASKED] before outbound calls.</span>
                </span>
              </label>
              <label className="flex items-start gap-2.5 p-3 rounded border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sub.excludePersonalData}
                  onChange={(e) => setSub({ ...sub, excludePersonalData: e.target.checked })}
                  className="mt-0.5 accent-sky-600"
                />
                <span>
                  <span className="font-medium block">Exclude Personal / Borrower IDs</span>
                  <span className="text-[11px] text-slate-500">Prevents employee or borrower identities from leaving the server.</span>
                </span>
              </label>
            </div>
          </div>

          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold">Module-Level AI Feature Controls</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
                  <tr>
                    <th className="text-start font-medium px-5 py-3">Module</th>
                    <th className="text-start font-medium px-4 py-3">AI Feature</th>
                    <th className="text-center font-medium px-4 py-3">AI Enabled</th>
                    <th className="text-center font-medium px-5 py-3">Allow External Cloud</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sub.featureToggles.map((ft) => (
                    <tr key={ft.key}>
                      <td className="px-5 py-3 font-medium">{language === 'ar' ? ft.moduleAr : ft.module}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {language === 'ar' ? ft.featureNameAr : ft.featureName}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={ft.enabled}
                          onChange={(e) => toggleFeature(ft.key, 'enabled', e.target.checked)}
                          className="w-4 h-4 accent-sky-600 cursor-pointer"
                        />
                      </td>
                      <td className="px-5 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={ft.allowExternalCloud}
                          onChange={(e) => toggleFeature(ft.key, 'allowExternalCloud', e.target.checked)}
                          className="w-4 h-4 accent-sky-600 cursor-pointer"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: AI AUDIT LOG ==================== */}
      {tab === 'audit' && (
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold">AI Configuration & Connection Audit Log</h3>
          </div>
          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {data.aiAuditLogs.map((log) => (
              <div key={log.id} className="px-5 py-3 flex items-start justify-between gap-4">
                <div>
                  <span className="font-mono text-[11px] text-slate-400 me-2">{log.action}</span>
                  <span className="font-medium">{log.actor}</span>
                  <span className="text-slate-500"> · {log.details}</span>
                </div>
                <span className="font-mono text-[11px] text-slate-400 shrink-0">
                  {log.timestamp.slice(0, 19).replace('T', ' ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
