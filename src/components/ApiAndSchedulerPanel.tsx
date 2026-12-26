import React, { useState } from 'react';
import { Clock, Globe, KeyRound, Play, PlugZap, Save, Shield } from 'lucide-react';
import { api, type BootstrapPayload } from '../api';
import type { DataSourceConfig, Language, SyncScheduleFrequency } from '../types';

interface Props {
  data: BootstrapPayload;
  language: Language;
  onRefresh: () => void;
}

const FREQUENCIES: SyncScheduleFrequency[] = [
  'Manual',
  'Every 15 Minutes',
  'Every 30 Minutes',
  'Hourly',
  'Daily',
  'Weekly',
  'Monthly',
];

export const ApiAndSchedulerPanel: React.FC<Props> = ({ data, language, onRefresh }) => {
  const isAr = language === 'ar';
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const [selectedId, setSelectedId] = useState(data.dataSources[0]?.id || 'SRC-HRIS');
  const ds: DataSourceConfig | undefined =
    data.dataSources.find((d) => d.id === selectedId) || data.dataSources[0];

  const [apiBaseUrl, setApiBaseUrl] = useState(ds?.apiBaseUrl || '');
  const [apiVersion, setApiVersion] = useState(ds?.apiVersion || 'v1');
  const [authMethod, setAuthMethod] = useState<'none' | 'bearer' | 'api_key' | 'oauth2_client'>(
    ds?.apiConfig?.authMethod || 'bearer'
  );
  const [apiKeyHeader, setApiKeyHeader] = useState(ds?.apiConfig?.apiKeyHeader || 'X-API-Key');
  const [apiKey, setApiKey] = useState('');
  const [clientId, setClientId] = useState(ds?.apiConfig?.clientId || '');
  const [clientSecret, setClientSecret] = useState('');
  const [timeoutMs, setTimeoutMs] = useState(String(ds?.apiConfig?.timeoutMs || 6000));
  const [scheduleFrequency, setScheduleFrequency] = useState<SyncScheduleFrequency>(
    ds?.apiConfig?.scheduleFrequency || 'Manual'
  );
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(Boolean(ds?.apiConfig?.autoSyncEnabled));
  const [priority, setPriority] = useState<'Excel' | 'API' | 'Database'>(
    ds?.authoritativePriority || 'Database'
  );
  const [conflictPolicy, setConflictPolicy] = useState<'authoritative_wins' | 'latest_wins' | 'require_confirmation'>(
    ds?.conflictPolicy || 'authoritative_wins'
  );
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const switchSource = (next: DataSourceConfig) => {
    setSelectedId(next.id);
    setApiBaseUrl(next.apiBaseUrl || '');
    setApiVersion(next.apiVersion || 'v1');
    setAuthMethod(next.apiConfig?.authMethod || 'bearer');
    setApiKeyHeader(next.apiConfig?.apiKeyHeader || 'X-API-Key');
    setApiKey('');
    setClientId(next.apiConfig?.clientId || '');
    setClientSecret('');
    setTimeoutMs(String(next.apiConfig?.timeoutMs || 6000));
    setScheduleFrequency(next.apiConfig?.scheduleFrequency || 'Manual');
    setAutoSyncEnabled(Boolean(next.apiConfig?.autoSyncEnabled));
    setPriority(next.authoritativePriority || 'Database');
    setConflictPolicy(next.conflictPolicy || 'authoritative_wins');
    setMsg(null);
  };

  const handleSave = async () => {
    if (!ds) return;
    setBusy(true);
    setMsg(null);
    try {
      await api.configureApiIntegration(ds.id, {
        apiBaseUrl,
        apiVersion,
        authMethod,
        apiKeyHeader,
        apiKey: apiKey || undefined,
        clientId,
        clientSecret: clientSecret || undefined,
        timeoutMs: Number(timeoutMs) || 6000,
        scheduleFrequency,
        autoSyncEnabled,
        authoritativePriority: priority,
        conflictPolicy,
      });
      setApiKey('');
      setClientSecret('');
      setMsg({ ok: true, text: t('تم حفظ إعدادات API والأولوية والمجدول بتشفير الخادم.', 'Saved encrypted API, priority & schedule config.') });
      onRefresh();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleTestApi = async () => {
    if (!ds) return;
    setBusy(true);
    setMsg(null);
    try {
      await handleSave();
      const res = await api.testDataSourceApi(ds.id);
      setMsg({ ok: Boolean(res.connected), text: res.message });
      onRefresh();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'API test failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleRunSync = async () => {
    if (!ds) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await api.syncApiSource(ds.id, data.period);
      setMsg({
        ok: true,
        text: t(
          `اكتملت مزامنة API (${res.batchId}): جلب ${res.retrieved} · صالح ${res.valid} · مرفوض ${res.rejected} (${res.durationMs}ms).`,
          `API sync complete (${res.batchId}): retrieved ${res.retrieved} · valid ${res.valid} · rejected ${res.rejected} (${res.durationMs}ms).`
        ),
      });
      onRefresh();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'API sync failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 text-xs">
      {/* Source Selector */}
      <div className="flex flex-wrap gap-2">
        {data.dataSources.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => switchSource(s)}
            className={`h-9 px-3.5 rounded-md border font-medium transition-colors ${
              s.id === selectedId
                ? 'bg-slate-900 dark:bg-sky-600 text-white border-transparent'
                : 'bg-white dark:bg-[#0F172A] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {isAr ? s.displayNameAr : s.sourceApplication}
          </button>
        ))}
      </div>

      {msg && (
        <div
          className={`p-3 rounded border ${
            msg.ok
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
          }`}
        >
          {msg.text}
        </div>
      )}

      {ds && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* REST API Credentials & Connection */}
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Globe className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                {t('تكامل REST API المباشر (تشفير الخادم)', 'Direct REST API Integration (Encrypted)')}
              </h3>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                {ds.apiStatus}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-slate-500 mb-1">API Base URL</label>
                <input value={apiBaseUrl} onChange={(e) => setApiBaseUrl(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">API Version</label>
                <input value={apiVersion} onChange={(e) => setApiVersion(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-500 mb-1">{t('طريقة المصادقة', 'Authentication Method')}</label>
                <select value={authMethod} onChange={(e) => setAuthMethod(e.target.value as typeof authMethod)} className="w-full h-9 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                  <option value="none">None</option>
                  <option value="bearer">Bearer Token</option>
                  <option value="api_key">API Key Header</option>
                  <option value="oauth2_client">Client ID & Secret</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Timeout (ms)</label>
                <input type="number" value={timeoutMs} onChange={(e) => setTimeoutMs(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
              </div>
            </div>

            {(authMethod === 'bearer' || authMethod === 'api_key') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {authMethod === 'api_key' && (
                  <div>
                    <label className="block text-slate-500 mb-1">API Key Header</label>
                    <input value={apiKeyHeader} onChange={(e) => setApiKeyHeader(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
                  </div>
                )}
                <div className={authMethod === 'bearer' ? 'sm:col-span-2' : ''}>
                  <label className="block text-slate-500 mb-1 flex items-center gap-1">
                    <KeyRound className="w-3 h-3" /> {t('مفتاح API / Token (مشفر)', 'API Key / Access Token (Encrypted)')}
                  </label>
                  <input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={ds.apiConfig?.hasApiKey ? '•••••••• (Saved encrypted)' : 'Enter token or API key'}
                    className="w-full h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>
            )}

            {authMethod === 'oauth2_client' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Client ID</label>
                  <input value={clientId} onChange={(e) => setClientId(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Client Secret (Encrypted)</label>
                  <input
                    type="password"
                    value={clientSecret}
                    onChange={(e) => setClientSecret(e.target.value)}
                    placeholder={ds.apiConfig?.hasClientSecret ? '•••••••• (Saved encrypted)' : 'Enter client secret'}
                    className="w-full h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              <button type="button" onClick={handleSave} disabled={busy} className="h-9 px-3.5 rounded border border-slate-200 dark:border-slate-700 font-medium inline-flex items-center gap-1.5">
                <Save className="w-3.5 h-3.5" /> {t('حفظ', 'Save')}
              </button>
              <button type="button" onClick={handleTestApi} disabled={busy} className="h-9 px-3.5 rounded bg-slate-900 dark:bg-sky-600 text-white font-medium inline-flex items-center gap-1.5">
                <PlugZap className="w-3.5 h-3.5" /> {t('اختبار اتصال API الفعلي', 'Test Live API')}
              </button>
              <button type="button" onClick={handleRunSync} disabled={busy} className="h-9 px-3.5 rounded bg-emerald-600 text-white font-medium inline-flex items-center gap-1.5">
                <Play className="w-3.5 h-3.5" /> {t('مزامنة الآن', 'Sync Now')}
              </button>
            </div>
          </div>

          {/* Source Priority & Synchronization Scheduler */}
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Clock className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                {t('أولوية المصادر ومجدول المزامنة', 'Source Priority, Conflict Policy & Scheduler')}
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-500 mb-1 flex items-center gap-1">
                  <Shield className="w-3 h-3" /> {t('المصدر المعتمد (الأولوية)', 'Authoritative Source Priority')}
                </label>
                <select value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)} className="w-full h-9 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                  <option value="Database">Direct Database (MySQL / SQL Server)</option>
                  <option value="API">Application REST API</option>
                  <option value="Excel">Excel / CSV Import</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">{t('سياسة حل التعارض', 'Conflict Resolution Policy')}</label>
                <select value={conflictPolicy} onChange={(e) => setConflictPolicy(e.target.value as typeof conflictPolicy)} className="w-full h-9 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                  <option value="authoritative_wins">Authoritative Source Wins</option>
                  <option value="latest_wins">Latest Timestamp Wins</option>
                  <option value="require_confirmation">Require Admin Confirmation</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-slate-500 mb-1">{t('جدول المزامنة', 'Sync Schedule')}</label>
                <select value={scheduleFrequency} onChange={(e) => setScheduleFrequency(e.target.value as SyncScheduleFrequency)} className="w-full h-9 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                  {FREQUENCIES.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 h-9 cursor-pointer">
                <input type="checkbox" checked={autoSyncEnabled} onChange={(e) => setAutoSyncEnabled(e.target.checked)} className="w-4 h-4 accent-sky-600" />
                <span className="font-medium">{t('تفعيل المزامنة المجدولة التلقائية', 'Enable Scheduled Auto-Sync')}</span>
              </label>
            </div>

            <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 space-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-300">
              <div>Last Success Sync: {ds.apiConfig?.lastSuccessSync || '—'}</div>
              <div>Last Failed Sync: {ds.apiConfig?.lastFailedSync || '—'}</div>
              <div>Next Scheduled Sync: {ds.apiConfig?.nextScheduledSync || 'Manual Only'}</div>
              <div>Last Duration: {ds.apiConfig?.lastDurationMs ? `${ds.apiConfig.lastDurationMs}ms` : '—'}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
