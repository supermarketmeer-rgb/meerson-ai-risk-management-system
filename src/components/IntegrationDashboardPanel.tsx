import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Eye,
  PlugZap,
  RefreshCw,
  Save,
  Server,
  Table2,
  XCircle,
} from 'lucide-react';
import { api, type BootstrapPayload } from '../api';
import type { DataSourceConfig, Language } from '../types';

interface Props {
  data: BootstrapPayload;
  language: Language;
  onRefresh: () => void;
}

interface DiscoveredTable {
  schema: string;
  name: string;
  fullName: string;
  type: 'TABLE' | 'VIEW';
  columns: Array<{ name: string; dataType: string; nullable: boolean }>;
}

export const IntegrationDashboardPanel: React.FC<Props> = ({ data, language, onRefresh }) => {
  const isAr = language === 'ar';
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const [selectedSourceId, setSelectedSourceId] = useState<string>(data.dataSources[0]?.id || 'SRC-HRIS');
  const activeDs: DataSourceConfig | undefined =
    data.dataSources.find((d) => d.id === selectedSourceId) || data.dataSources[0];

  const [host, setHost] = useState(activeDs?.dbConfig?.host || '127.0.0.1');
  const [port, setPort] = useState(String(activeDs?.dbConfig?.port || 3306));
  const [database, setDatabase] = useState(activeDs?.dbConfig?.database || '');
  const [username, setUsername] = useState(activeDs?.dbConfig?.username || 'root');
  const [password, setPassword] = useState('');
  const [engine, setEngine] = useState<'mysql' | 'mssql'>(activeDs?.dbConfig?.engine || 'mysql');
  const [encrypt, setEncrypt] = useState(Boolean(activeDs?.dbConfig?.encrypt));
  const [trustCert, setTrustCert] = useState(activeDs?.dbConfig?.trustServerCertificate !== false);
  const [period, setPeriod] = useState(data.period || '2026-12');

  const [tables, setTables] = useState<DiscoveredTable[]>([]);
  const [selectedTable, setSelectedTable] = useState(activeDs?.dbConfig?.selectedTable || '');
  const [previewHeaders, setPreviewHeaders] = useState<string[]>([]);
  const [previewRows, setPreviewRows] = useState<Record<string, unknown>[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>(activeDs?.dbConfig?.columnMapping || {});

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const selectSource = (ds: DataSourceConfig) => {
    setSelectedSourceId(ds.id);
    setEngine(ds.dbConfig?.engine || (ds.categoryKey === 'loans' ? 'mssql' : 'mysql'));
    setHost(ds.dbConfig?.host || '127.0.0.1');
    setPort(String(ds.dbConfig?.port || (ds.categoryKey === 'loans' ? 1433 : 3306)));
    setDatabase(ds.dbConfig?.database || '');
    setUsername(ds.dbConfig?.username || 'root');
    setPassword('');
    setEncrypt(Boolean(ds.dbConfig?.encrypt));
    setTrustCert(ds.dbConfig?.trustServerCertificate !== false);
    setSelectedTable(ds.dbConfig?.selectedTable || '');
    setMapping(ds.dbConfig?.columnMapping || {});
    setTables([]);
    setPreviewHeaders([]);
    setPreviewRows([]);
    setFeedback(null);
  };

  const handleSaveConfig = async () => {
    if (!activeDs) return;
    setBusy(true);
    setFeedback(null);
    try {
      await api.configureDirectDb(activeDs.id, {
        engine,
        host,
        port: Number(port) || (engine === 'mssql' ? 1433 : 3306),
        database,
        username,
        password: password || undefined,
        encrypt,
        trustServerCertificate: trustCert,
        selectedTable: selectedTable || undefined,
        columnMapping: Object.keys(mapping).length > 0 ? mapping : undefined,
      });
      setPassword('');
      setFeedback({ ok: true, text: t('تم حفظ إعدادات الاتصال المشفرة بنجاح.', 'Encrypted DB configuration saved.') });
      onRefresh();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleTestConnection = async () => {
    if (!activeDs) return;
    setBusy(true);
    setFeedback(null);
    try {
      await api.configureDirectDb(activeDs.id, {
        engine,
        host,
        port: Number(port) || (engine === 'mssql' ? 1433 : 3306),
        database,
        username,
        password: password || undefined,
        encrypt,
        trustServerCertificate: trustCert,
      });
      const res = await api.testDirectDb(activeDs.id);
      if (res.result.ok) {
        setFeedback({
          ok: true,
          text: t(
            `تم الاتصال بنجاح (${res.result.serverVersion}) خلال ${res.result.latencyMs}ms · عدد الجداول: ${res.result.tableCount}`,
            `Connected (${res.result.serverVersion}) in ${res.result.latencyMs}ms · ${res.result.tableCount} tables discovered.`
          ),
        });
      } else {
        setFeedback({ ok: false, text: `${t('فشل الاتصال:', 'Connection failed:')} ${res.result.error}` });
      }
      onRefresh();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Connection test failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleDiscoverSchema = async () => {
    if (!activeDs) return;
    setBusy(true);
    setFeedback(null);
    try {
      await api.configureDirectDb(activeDs.id, {
        engine,
        host,
        port: Number(port) || (engine === 'mssql' ? 1433 : 3306),
        database,
        username,
        password: password || undefined,
        encrypt,
        trustServerCertificate: trustCert,
      });
      const res = await api.discoverDirectDbSchema(activeDs.id);
      setTables(res.tables);
      if (res.tables.length > 0 && !selectedTable) {
        setSelectedTable(res.tables[0].fullName);
      }
      setFeedback({
        ok: true,
        text: t(`تم اكتشاف ${res.tables.length} جدولاً/عرضاً في قاعدة البيانات.`, `Discovered ${res.tables.length} tables/views.`),
      });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Schema discovery failed' });
    } finally {
      setBusy(false);
    }
  };

  const handlePreviewTable = async (tableName: string) => {
    if (!activeDs || !tableName) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.previewDirectDbTable(activeDs.id, tableName, 10);
      setPreviewHeaders(res.headers);
      setPreviewRows(res.rows);
      setMapping(res.suggestedMapping);
      setFeedback({
        ok: true,
        text: t(
          `تمت معاينة ${res.rows.length} صفوف واقتراح ربط ${Object.keys(res.suggestedMapping).length} حقلاً تلقائياً.`,
          `Previewed ${res.rows.length} rows and auto-mapped ${Object.keys(res.suggestedMapping).length} fields.`
        ),
      });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Preview failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleSyncFromDb = async () => {
    if (!activeDs || !selectedTable) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.syncDirectDb(activeDs.id, {
        tableName: selectedTable,
        columnMapping: mapping,
        reportingPeriod: period,
        duplicatePolicy: 'update_existing',
      });
      setFeedback({
        ok: true,
        text: t(
          `اكتملت المزامنة (${res.batchId}): تم جلب ${res.retrieved} سجل · إدراج ${res.inserted} · تحديث ${res.updated} · مرفوض ${res.rejectedRecords}.`,
          `Sync complete (${res.batchId}): retrieved ${res.retrieved} · inserted ${res.inserted} · updated ${res.updated} · rejected ${res.rejectedRecords}.`
        ),
      });
      onRefresh();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Sync failed' });
    } finally {
      setBusy(false);
    }
  };

  const activeCount = data.dataSources.filter((d) => d.dbConfig?.lastTestOk).length;
  const failedCount = data.dataSources.filter((d) => d.dbConfig?.lastTestOk === false).length;
  const totalErrors = data.importBatches.reduce((sum, b) => sum + b.rejectedRecords, 0);
  const schemaFields = activeDs ? data.schemas[activeDs.categoryKey] || [] : [];

  return (
    <div className="space-y-6">
      {/* Integration Dashboard Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500">{t('مصادر البيانات المسجلة', 'Configured Sources')}</div>
          <div className="text-2xl font-bold mt-1 tabular-nums">{data.dataSources.length}</div>
        </div>
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500">{t('اتصالات DB نشطة (مختبرة)', 'Verified Live DB Connections')}</div>
          <div className="text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-400 tabular-nums">{activeCount}</div>
        </div>
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500">{t('اتصالات فاشلة', 'Failed Connections')}</div>
          <div className="text-2xl font-bold mt-1 text-rose-600 dark:text-rose-400 tabular-nums">{failedCount}</div>
        </div>
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500">{t('أخطاء التحقق الإجمالية', 'Total Validation Errors')}</div>
          <div className="text-2xl font-bold mt-1 tabular-nums">{totalErrors}</div>
        </div>
      </div>

      {/* Central Integration Status Matrix (Honest Live Status Only) */}
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Activity className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            {t('لوحة حالة التكامل المركزية (الحالة الفعلية فقط)', 'Central Integration Status Matrix (Live Tested Status)')}
          </h3>
          <span className="text-[11px] text-slate-400">
            {t('لا يُعرض "متصل" إلا بعد نجاح اختبار فعلي', 'Green status shown only after real connection test')}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
              <tr>
                <th className="text-start font-medium px-4 py-3">{t('المصدر', 'Source')}</th>
                <th className="text-center font-medium px-3 py-3">Excel</th>
                <th className="text-center font-medium px-3 py-3">API</th>
                <th className="text-center font-medium px-3 py-3">{t('قاعدة البيانات', 'Database')}</th>
                <th className="text-start font-medium px-3 py-3">{t('الحالة الفعلية', 'Live DB Status')}</th>
                <th className="text-end font-medium px-4 py-3">{t('إجراء', 'Configure')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.dataSources.map((ds) => {
                const dbOk = ds.dbConfig?.lastTestOk;
                return (
                  <tr
                    key={ds.id}
                    className={
                      ds.id === selectedSourceId ? 'bg-sky-50/50 dark:bg-sky-950/20' : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/30'
                    }
                  >
                    <td className="px-4 py-3 font-medium">
                      <div>{isAr ? ds.displayNameAr : ds.sourceApplication}</div>
                      <div className="text-[11px] text-slate-400 font-mono">{ds.categoryKey.toUpperCase()}</div>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                        Available
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px]">
                        {ds.apiStatus}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center font-mono text-[11px]">
                      {ds.dbConfig?.engine === 'mssql' ? 'SQL Server' : 'MySQL'}
                    </td>
                    <td className="px-3 py-3">
                      {dbOk === true ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {t('متصل (تم التحقق)', 'Connected')}
                        </span>
                      ) : dbOk === false ? (
                        <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium">
                          <XCircle className="w-3.5 h-3.5" />
                          {t('فشل الاتصال', 'Failed')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {t('غير مختبر بعد', 'Not Tested')}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-end">
                      <button
                        type="button"
                        onClick={() => selectSource(ds)}
                        className="h-7 px-3 rounded border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {t('إدارة الاتصال', 'Manage DB')}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Direct Database Connection & Schema Discovery Panel */}
      {activeDs && (
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <h3 className="text-sm font-semibold">
                {t('الاتصال المباشر بقاعدة البيانات (قراءة فقط):', 'Direct Read-Only Database Connection:')} {activeDs.sourceApplication}
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleSaveConfig}
                disabled={busy}
                className="h-8 px-3 rounded border border-slate-200 dark:border-slate-700 font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Save className="w-3.5 h-3.5" />
                {t('حفظ الإعدادات', 'Save Config')}
              </button>
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={busy}
                className="h-8 px-3 rounded bg-slate-900 dark:bg-sky-600 text-white font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <PlugZap className="w-3.5 h-3.5" />
                {t('اختبار الاتصال الفعلي', 'Test Real Connection')}
              </button>
            </div>
          </div>

          {feedback && (
            <div
              className={`p-3 rounded border text-xs ${
                feedback.ok
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-300'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-slate-500 mb-1">{t('نوع المحرك', 'DB Engine')}</label>
              <select
                value={engine}
                onChange={(e) => {
                  const next = e.target.value as 'mysql' | 'mssql';
                  setEngine(next);
                  setPort(next === 'mssql' ? '1433' : '3306');
                }}
                className="w-full h-9 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              >
                <option value="mysql">MySQL (XAMPP / Cloud)</option>
                <option value="mssql">Microsoft SQL Server</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">{t('عنوان الخادم (Host)', 'Server / Host')}</label>
              <input
                value={host}
                onChange={(e) => setHost(e.target.value)}
                className="w-full h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">{t('المنفذ (Port)', 'Port')}</label>
              <input
                value={port}
                onChange={(e) => setPort(e.target.value)}
                className="w-full h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">{t('اسم قاعدة البيانات', 'Database Name')}</label>
              <input
                value={database}
                onChange={(e) => setDatabase(e.target.value)}
                className="w-full h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">{t('اسم المستخدم (Read-Only)', 'Username (Read-Only)')}</label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-slate-500 mb-1">
                {t('كلمة المرور (تُحفظ مشفرة)', 'Password (Encrypted Server-Side)')}
              </label>
              <div className="flex gap-1.5">
                <input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={activeDs.dbConfig?.hasPassword ? '•••••••• (Saved encrypted)' : 'Leave blank if empty'}
                  className="flex-1 h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                {activeDs.dbConfig?.hasPassword && (
                  <button
                    type="button"
                    onClick={async () => {
                      setPassword('');
                      await api.configureDirectDb(activeDs.id, { clearPassword: true });
                      onRefresh();
                      setFeedback({ ok: true, text: t('تم مسح كلمة المرور المحفوظة.', 'Cleared saved password.') });
                    }}
                    className="h-9 px-2.5 rounded border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-[11px] whitespace-nowrap hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    {t('مسح', 'Clear')}
                  </button>
                )}
              </div>
            </div>
            {engine === 'mssql' && (
              <div className="flex items-center gap-4 h-9">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={encrypt} onChange={(e) => setEncrypt(e.target.checked)} className="accent-sky-600" />
                  <span>TLS Encrypt</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={trustCert} onChange={(e) => setTrustCert(e.target.checked)} className="accent-sky-600" />
                  <span>Trust Server Cert</span>
                </label>
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleDiscoverSchema}
                disabled={busy}
                className="h-9 px-3.5 rounded border border-slate-300 dark:border-slate-700 font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Server className="w-3.5 h-3.5" />
                {t('اكتشاف الجداول والأعمدة', 'Discover Schema')}
              </button>
            </div>
          </div>

          {/* Schema Discovery & Mapping */}
          {tables.length > 0 && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[240px]">
                  <label className="block text-slate-500 mb-1">{t('اختر الجدول / العرض (Table / View)', 'Select Source Table / View')}</label>
                  <select
                    value={selectedTable}
                    onChange={(e) => setSelectedTable(e.target.value)}
                    className="w-full h-9 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  >
                    {tables.map((tbl) => (
                      <option key={tbl.fullName} value={tbl.fullName}>
                        {tbl.fullName} ({tbl.type} · {tbl.columns.length} cols)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">{t('الفترة التقريريه', 'Reporting Period')}</label>
                  <input
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                    className="h-9 w-28 px-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handlePreviewTable(selectedTable)}
                  disabled={busy || !selectedTable}
                  className="h-9 px-3.5 rounded border border-slate-200 dark:border-slate-700 font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {t('معاينة البيانات وربط الحقول', 'Preview & Auto-Map')}
                </button>
              </div>

              {previewHeaders.length > 0 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {schemaFields.map((f) => (
                      <div key={f.key} className="flex items-center justify-between gap-2 p-2 rounded border border-slate-200 dark:border-slate-800">
                        <span className="truncate font-medium">
                          {isAr ? f.labelAr : f.label} {f.required ? '*' : ''}
                        </span>
                        <select
                          value={mapping[f.key] || ''}
                          onChange={(e) => setMapping((prev) => ({ ...prev, [f.key]: e.target.value }))}
                          className="h-7 max-w-[160px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[11px]"
                        >
                          <option value="">-- Skip --</option>
                          {previewHeaders.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
                    <table className="w-full text-[11px]">
                      <thead className="bg-slate-50 dark:bg-slate-800/60">
                        <tr>
                          {previewHeaders.slice(0, 8).map((h) => (
                            <th key={h} className="text-start px-3 py-2 font-mono">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {previewRows.slice(0, 5).map((r, i) => (
                          <tr key={i}>
                            {previewHeaders.slice(0, 8).map((h) => (
                              <td key={h} className="px-3 py-1.5 truncate max-w-[160px]">
                                {String(r[h] ?? '')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSyncFromDb}
                      disabled={busy}
                      className="h-9 px-4 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-medium inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <Table2 className="w-3.5 h-3.5" />
                      {t('مزامنة البيانات من قاعدة البيانات الآن', 'Sync Data from Direct DB Now')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
