import React, { useState } from 'react';
import { CheckCircle2, ImagePlus, Monitor, Play, Settings, Trash2, Users } from 'lucide-react';
import { api, type BootstrapPayload } from '../api';
import type { AssistantContextPreset, Language, OrganizationSettings } from '../types';
import { TRANSLATIONS } from '../i18n';
import { AskAiButton } from './AskAiButton';
import { UserManagementPanel } from './UserManagementPanel';

interface Props {
  data: BootstrapPayload;
  language: Language;
  currentUserId?: string;
  onRefresh: () => void;
  onAskAi?: (preset: AssistantContextPreset) => void;
}

export const SettingsView: React.FC<Props> = ({ data, language, currentUserId, onRefresh, onAskAi }) => {
  const t = TRANSLATIONS[language];
  const isAr = language === 'ar';
  const [activeTab, setActiveTab] = useState<'general' | 'users'>('general');
  const [form, setForm] = useState<OrganizationSettings>(data.settings);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    passed: number;
    failed: number;
    cases: Array<{ name: string; expected: string; actual: string; ok: boolean }>;
  } | null>(null);

  const handleSave = async () => {
    setSavedMsg(null);
    await api.updateSettings(form);
    setSavedMsg('Settings saved. All risk scores and KRIs have been deterministically recalculated.');
    onRefresh();
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      setSavedMsg(isAr ? 'حجم الشعار كبير جداً (الحد الأقصى 1.5 ميجابايت).' : 'Logo file is too large (max 1.5 MB).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, logoDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const [shortcutBusy, setShortcutBusy] = useState(false);

  const imageUrlToPng256Base64 = (src: string): Promise<string> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.clearRect(0, 0, 256, 256);
        const scale = Math.min(256 / img.width, 256 / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (256 - w) / 2, (256 - h) / 2, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Failed to load logo image'));
      img.src = src;
    });

  const handleCreateDesktopShortcut = async () => {
    setShortcutBusy(true);
    setSavedMsg(null);
    try {
      let iconPngBase64: string | undefined;
      if (form.logoDataUrl) {
        iconPngBase64 = await imageUrlToPng256Base64(form.logoDataUrl);
      }
      const res = await api.createDesktopShortcut({
        appName: form.name || 'MeerSon Risk',
        appUrl: window.location.origin,
        iconPngBase64,
      });
      setSavedMsg(
        isAr
          ? `تم إنشاء اختصار سطح المكتب بنجاح مع الشعار: ${res.shortcutPath}`
          : `Desktop shortcut created with organization logo: ${res.shortcutPath}`
      );
    } catch (err) {
      setSavedMsg(err instanceof Error ? err.message : 'Failed to create desktop shortcut');
    } finally {
      setShortcutBusy(false);
    }
  };

  const runSelfTest = async () => {
    const res = await api.selfTestEngines();
    setTestResult(res);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500">
            Configurable Methodology · Three Independent Processing Engines · RBAC · Audit Log
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AskAiButton category="general" language={language} labelEn="Ask AI" labelAr="اسأل المساعد" onAskAi={onAskAi} />
          {activeTab === 'general' && (
            <button
              onClick={handleSave}
              className="h-9 px-4 rounded-md bg-slate-900 dark:bg-sky-600 text-white text-xs font-medium"
            >
              {t.save}
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs: General Settings vs User Management */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('general')}
          className={`h-9 px-3.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
            activeTab === 'general'
              ? 'bg-slate-900 dark:bg-sky-600 text-white'
              : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          {isAr ? 'الإعدادات العامة والمنهجية' : 'General & Methodology'}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`h-9 px-3.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
            activeTab === 'users'
              ? 'bg-slate-900 dark:bg-sky-600 text-white'
              : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          {isAr ? 'إدارة المستخدمين والصلاحيات' : 'Users & Dynamic Permissions'}
        </button>
      </div>

      {activeTab === 'users' ? (
        <UserManagementPanel
          data={data}
          language={language}
          currentUserId={currentUserId || data.activeActor.id}
          onRefresh={onRefresh}
        />
      ) : (
        <>

      {savedMsg && (
        <div className="p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300">
          {savedMsg}
        </div>
      )}

      {/* General & Risk Methodology Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4 text-xs">
          <h3 className="text-sm font-semibold">Organization & AI Operation</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-500 mb-1">{language === 'ar' ? 'اسم المؤسسة' : 'Organization Name'}</label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900" />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">{language === 'ar' ? 'العملة الأساسية' : 'Primary Currency'}</label>
              <select
                value={form.currency === 'USD' ? 'USD' : 'IQD'}
                onChange={(e) => {
                  const next = e.target.value as 'IQD' | 'USD';
                  setForm({
                    ...form,
                    currency: next,
                    secondaryCurrency: next === 'IQD' ? 'USD' : 'IQD',
                  });
                }}
                className="w-full h-9 px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono"
              >
                <option value="IQD">IQD — دينار عراقي</option>
                <option value="USD">USD — دولار أمريكي</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">{language === 'ar' ? 'سعر الصرف (1 USD = IQD)' : 'Exchange Rate (1 USD = IQD)'}</label>
              <input
                type="number"
                min={1}
                step={1}
                value={form.usdToIqdRate || 1310}
                onChange={(e) => setForm({ ...form, usdToIqdRate: Math.max(1, Number(e.target.value) || 1310) })}
                className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono tabular-nums"
              />
            </div>
          </div>

          {/* Organization Logo Upload */}
          <div className="p-3 rounded border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
                {form.logoDataUrl ? (
                  <img src={form.logoDataUrl} alt="Organization Logo" className="w-full h-full object-contain" />
                ) : (
                  <ImagePlus className="w-5 h-5 text-slate-400" />
                )}
              </div>
              <div>
                <div className="font-medium">{isAr ? 'شعار المؤسسة (أعلى التطبيق)' : 'Organization Logo (Top Header)'}</div>
                <div className="text-[11px] text-slate-500">
                  {isAr ? 'ارفع صورة PNG أو JPG من الحاسوب ثم اضغط حفظ.' : 'Upload PNG/JPG from your computer, then click Save.'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="h-8 px-3 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{isAr ? 'رفع شعار' : 'Upload Logo'}</span>
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
              </label>
              {form.logoDataUrl && (
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, logoDataUrl: undefined }))}
                  className="h-8 px-2.5 rounded border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 text-xs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إزالة' : 'Remove'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Create Desktop Shortcut with Organization Logo */}
          <div className="p-3 rounded border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-medium">
                {isAr ? 'اختصار سطح المكتب (وضع التطبيق المكتبي Full Screen)' : 'Desktop Shortcut (Full Screen App Mode)'}
              </div>
              <div className="text-[11px] text-slate-500">
                {isAr
                  ? 'ينشئ أيقونة اختصار على سطح المكتب بشعار المؤسسة تفتح التطبيق بملء الشاشة تلقائياً.'
                  : 'Creates a Windows Desktop shortcut with your organization logo that opens in Full Screen.'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCreateDesktopShortcut}
              disabled={shortcutBusy}
              className="h-8 px-3 rounded bg-slate-900 dark:bg-sky-600 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>
                {shortcutBusy
                  ? isAr
                    ? 'جاري الإنشاء...'
                    : 'Creating...'
                  : isAr
                  ? 'إضافة اختصار سطح المكتب'
                  : 'Create Desktop Shortcut'}
              </span>
            </button>
          </div>
          <label className="flex items-center justify-between p-3 rounded border border-slate-200 dark:border-slate-800 cursor-pointer">
            <div>
              <div className="font-medium">Enable Optional AI Intelligence Engine (Engine C)</div>
              <div className="text-[11px] text-slate-500">Turn off to run the entire platform in strict offline / deterministic-only mode.</div>
            </div>
            <input
              type="checkbox"
              checked={form.aiEnabled}
              onChange={(e) => setForm({ ...form, aiEnabled: e.target.checked })}
              className="w-4 h-4 accent-sky-600"
            />
          </label>
        </div>

        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4 text-xs">
          <h3 className="text-sm font-semibold">Microfinance PAR & Risk Matrix Rules</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-500 mb-1">PAR Exposure Methodology</label>
              <select
                value={form.parMethodology}
                onChange={(e) => setForm({ ...form, parMethodology: e.target.value as OrganizationSettings['parMethodology'] })}
                className="w-full h-9 px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              >
                <option value="outstanding_principal">Outstanding Principal</option>
                <option value="principal_plus_interest">Principal + Accrued Interest</option>
                <option value="gross_exposure">Gross Disbursed Exposure</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">PAR 30 Max Threshold (%)</label>
              <input
                type="number"
                step="0.5"
                value={form.parThresholds.par30Max}
                onChange={(e) => setForm({ ...form, parThresholds: { ...form.parThresholds, par30Max: Number(e.target.value) } })}
                className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Max Branch Concentration (%)</label>
              <input
                type="number"
                value={form.concentrationLimits.maxBranchSharePct}
                onChange={(e) => setForm({ ...form, concentrationLimits: { ...form.concentrationLimits, maxBranchSharePct: Number(e.target.value) } })}
                className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Max Sector Concentration (%)</label>
              <input
                type="number"
                value={form.concentrationLimits.maxSectorSharePct}
                onChange={(e) => setForm({ ...form, concentrationLimits: { ...form.concentrationLimits, maxSectorSharePct: Number(e.target.value) } })}
                className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Independent Deterministic Engine A Documentation & Self-Test */}
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">Engine A: Documented Deterministic Formulas & Self-Test</h3>
            <p className="text-xs text-slate-500">All calculations run purely mathematically without any AI dependency.</p>
          </div>
          <button
            onClick={runSelfTest}
            className="h-9 px-3.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Play className="w-3.5 h-3.5" /> Run Formula Verification
          </button>
        </div>

        {testResult && (
          <div className="p-4 rounded-md bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-2 text-xs">
            <div className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Self-Test Complete: {testResult.passed} passed, {testResult.failed} failed
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-mono text-[11px]">
              {testResult.cases.map((c) => (
                <div key={c.name} className="flex justify-between gap-2 border-b border-emerald-200/50 pb-1">
                  <span>{c.name}</span>
                  <span>{c.actual} {c.ok ? 'PASS' : 'FAIL'}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {data.formulas.map((f) => (
            <div key={f.id} className="p-3 rounded border border-slate-200 dark:border-slate-800">
              <div className="font-medium">{f.name}</div>
              <div className="font-mono text-[11px] text-sky-700 dark:text-sky-400 mt-1">{f.formula}</div>
              <div className="text-[11px] text-slate-500 mt-1">{f.description}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Immutable Audit Trail */}
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold">Immutable System Audit Trail ({data.auditLogs.length} events)</h3>
        </div>
        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {data.auditLogs.map((l) => (
            <div key={l.id} className="px-5 py-2.5 flex items-start justify-between gap-4">
              <div>
                <span className="font-mono text-[11px] text-slate-400 me-2">{l.action}</span>
                <span className="font-medium">{l.actor}</span>
                <span className="text-slate-500"> · {l.details}</span>
              </div>
              <span className="font-mono text-[11px] text-slate-400 shrink-0">{l.timestamp.slice(0, 16).replace('T', ' ')}</span>
            </div>
          ))}
        </div>
      </div>
        </>
      )}
    </div>
  );
};
