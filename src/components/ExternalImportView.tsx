import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  GitCompare,
  Layers,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { api, type BootstrapPayload } from '../api';
import type {
  AccountingRecord,
  AssistantContextPreset,
  DataSourceCategory,
  DataSourceConfig,
  DuplicatePolicy,
  EmployeeRecord,
  ImportMethodType,
  Language,
  LoanRecord,
  ReconciliationResult,
} from '../types';
import { TRANSLATIONS, formatDateShort, formatNumber } from '../i18n';
import { AskAiButton } from './AskAiButton';
import { IntegrationDashboardPanel } from './IntegrationDashboardPanel';
import { BranchMappingAndMigrationPanel } from './BranchMappingAndMigrationPanel';
import { ApiAndSchedulerPanel } from './ApiAndSchedulerPanel';

interface Props {
  data: BootstrapPayload;
  language: Language;
  onRefresh: () => void;
  onAskAi?: (preset: AssistantContextPreset) => void;
}

type TabKey = 'wizard' | 'integration' | 'branches-migration' | 'api-scheduler' | 'sources' | 'history' | 'reconcile' | 'lineage' | 'templates';

const IMPORT_METHODS: ImportMethodType[] = [
  'Manual Entry',
  'Excel Import',
  'CSV Import',
  'REST API',
  'Scheduled Synchronization',
];

export const ExternalImportView: React.FC<Props> = ({ data, language, onRefresh, onAskAi }) => {
  const t = TRANSLATIONS[language];
  const [tab, setTab] = useState<TabKey>('wizard');

  // --- Wizard State (15-step dynamic import) ---
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [category, setCategory] = useState<DataSourceCategory>('loans');
  const [reportingPeriod, setReportingPeriod] = useState(data.period || '2026-12');
  const [sourceApp, setSourceApp] = useState('External Loan Management');
  const [duplicatePolicy, setDuplicatePolicy] = useState<DuplicatePolicy>('update_existing');
  const [fileName, setFileName] = useState('');
  const [base64Data, setBase64Data] = useState('');
  const [sheets, setSheets] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [previewRows, setPreviewRows] = useState<Record<string, unknown>[]>([]);
  const [totalRows, setTotalRows] = useState(0);
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  const [saveTemplateName, setSaveTemplateName] = useState('');
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const [validationRes, setValidationRes] = useState<{
    totalRows: number;
    validCount: number;
    rejectedCount: number;
    duplicateCount: number;
    inconsistentCount: number;
    errors: Array<{ row: number; field: string; value: string; reason: string }>;
    summaryTotals: Record<string, number>;
    sampleValidRows: Record<string, unknown>[];
  } | null>(null);

  const [commitRes, setCommitRes] = useState<{
    batchId: string;
    inserted: number;
    updated: number;
    skippedDuplicates: number;
    rejectedRecords: number;
    status: string;
  } | null>(null);

  // --- Data Sources State ---
  const [apiFeedback, setApiFeedback] = useState<string | null>(null);

  // --- Reconciliation State ---
  const [recCategory, setRecCategory] = useState<DataSourceCategory>('loans');
  const [leftPeriod, setLeftPeriod] = useState(data.periods[0] || '2026-11');
  const [rightPeriod, setRightPeriod] = useState(data.periods[data.periods.length - 1] || '2026-12');
  const [hrControlCount, setHrControlCount] = useState<string>('15');
  const [recResult, setRecResult] = useState<ReconciliationResult | null>(null);

  // --- Lineage Inspector State ---
  const [lineageCat, setLineageCat] = useState<DataSourceCategory>('loans');
  const [lineageRows, setLineageRows] = useState<Array<EmployeeRecord | AccountingRecord | LoanRecord>>([]);
  const [lineageLoaded, setLineageLoaded] = useState(false);
  const [selectedLineageRow, setSelectedLineageRow] = useState<EmployeeRecord | AccountingRecord | LoanRecord | null>(null);

  const handleCategoryChange = (cat: DataSourceCategory) => {
    setCategory(cat);
    setSourceApp(
      cat === 'hris' ? 'MeerSon HRIS' : cat === 'accounting' ? 'MeerSon Accounting' : 'External Loan Management'
    );
  };

  const handleFileUpload = async (file: File) => {
    setErrMsg(null);
    setCommitRes(null);
    setValidationRes(null);
    setBusy(true);
    try {
      const reader = new FileReader();
      const b64: string = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      setFileName(file.name);
      setBase64Data(b64);
      const inspected = await api.inspectImportFile({ fileName: file.name, base64Data: b64, category });
      setSheets(inspected.sheets);
      setSelectedSheet(inspected.selectedSheet);
      setHeaders(inspected.headers);
      setPreviewRows(inspected.previewRows);
      setTotalRows(inspected.totalRows);
      setColumnMapping(inspected.suggestedMapping);
      setStep(2);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to parse spreadsheet.');
    } finally {
      setBusy(false);
    }
  };

  const handleSheetChange = async (sheetName: string) => {
    if (!base64Data) return;
    setBusy(true);
    setErrMsg(null);
    try {
      const inspected = await api.inspectImportFile({ fileName, base64Data, category, sheetName });
      setSelectedSheet(inspected.selectedSheet);
      setHeaders(inspected.headers);
      setPreviewRows(inspected.previewRows);
      setTotalRows(inspected.totalRows);
      setColumnMapping(inspected.suggestedMapping);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Sheet inspection failed.');
    } finally {
      setBusy(false);
    }
  };

  const applyTemplate = (tplId: string) => {
    const tpl = data.importTemplates.find((x) => x.id === tplId);
    if (!tpl) return;
    const applied: Record<string, string> = {};
    for (const [fieldKey, srcCol] of Object.entries(tpl.columnMapping)) {
      if (headers.includes(srcCol)) applied[fieldKey] = srcCol;
    }
    setColumnMapping((prev) => ({ ...prev, ...applied }));
    setDuplicatePolicy(tpl.duplicatePolicy);
  };

  const handleValidate = async () => {
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await api.validateImport({
        base64Data,
        category,
        sheetName: selectedSheet,
        columnMapping,
        reportingPeriod,
      });
      setValidationRes(res);
      setStep(3);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Validation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = async () => {
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await api.commitImport({
        fileName,
        base64Data,
        category,
        sheetName: selectedSheet,
        columnMapping,
        reportingPeriod,
        sourceApplication: sourceApp,
        duplicatePolicy,
        saveTemplateName: saveTemplateName.trim() || undefined,
      });
      setCommitRes({
        batchId: res.batch.id,
        inserted: res.inserted,
        updated: res.updated,
        skippedDuplicates: res.skippedDuplicates,
        rejectedRecords: res.rejectedRecords,
        status: res.batch.status,
      });
      setStep(4);
      setSaveTemplateName('');
      onRefresh();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Import commit failed.');
    } finally {
      setBusy(false);
    }
  };

  const resetWizard = () => {
    setStep(1);
    setFileName('');
    setBase64Data('');
    setSheets([]);
    setHeaders([]);
    setPreviewRows([]);
    setValidationRes(null);
    setCommitRes(null);
    setErrMsg(null);
  };

  const handleUpdateSource = async (ds: DataSourceConfig, patch: Partial<DataSourceConfig>) => {
    setApiFeedback(null);
    try {
      await api.updateDataSource(ds.id, patch);
      setApiFeedback(`Saved configuration for ${ds.sourceApplication}.`);
      onRefresh();
    } catch (err) {
      setApiFeedback(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const handleTestApi = async (ds: DataSourceConfig) => {
    setApiFeedback(null);
    try {
      const res = await api.testDataSourceApi(ds.id);
      setApiFeedback(res.message);
      onRefresh();
    } catch (err) {
      setApiFeedback(err instanceof Error ? err.message : 'Connection test error.');
    }
  };

  const handleReconcile = async () => {
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await api.reconcile({
        category: recCategory,
        leftPeriod,
        rightPeriod,
        hrControlHeadcount: recCategory === 'hris' && hrControlCount ? Number(hrControlCount) : undefined,
      });
      setRecResult(res);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Reconciliation failed.');
    } finally {
      setBusy(false);
    }
  };

  const loadLineage = async (cat: DataSourceCategory) => {
    setLineageCat(cat);
    setBusy(true);
    try {
      const rows = await api.getExternalRecords(cat);
      setLineageRows(rows);
      setLineageLoaded(true);
      setSelectedLineageRow(rows[0] || null);
    } finally {
      setBusy(false);
    }
  };

  const activeSchema = data.schemas[category] || [];

  const tabs: Array<{ id: TabKey; label: string }> = [
    { id: 'wizard', label: t.importWizardTab },
    { id: 'integration', label: language === 'ar' ? 'لوحة التكامل والاتصال المباشر (DB)' : 'Integration & Direct DB' },
    { id: 'branches-migration', label: language === 'ar' ? 'ربط الفروع وترحيل SQL' : 'Branch Mapping & SQL Migration' },
    { id: 'api-scheduler', label: language === 'ar' ? 'API والأولوية والمجدول' : 'API, Priority & Scheduler' },
    { id: 'sources', label: t.dataSourcesTab },
    { id: 'history', label: t.historyTab },
    { id: 'reconcile', label: t.reconcileTab },
    { id: 'lineage', label: t.lineageTab },
    { id: 'templates', label: t.templatesTab },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            MeerSon HRIS · MeerSon Accounting · Loan Portfolio · XLSX / XLS / CSV & Future API Adapters
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-xs font-mono tabular-nums text-slate-500">
            HR: {data.recordCounts.employees} · Acc: {data.recordCounts.accounting} · Loans: {data.recordCounts.loans}
          </div>
          <AskAiButton
            category={category === 'hris' ? 'hr' : category === 'accounting' ? 'financial' : 'credit'}
            language={language}
            labelEn={
              category === 'hris'
                ? 'Ask AI about HR Risk'
                : category === 'accounting'
                  ? 'Ask AI about Financial Risk'
                  : 'Ask AI about Credit Risk'
            }
            labelAr={
              category === 'hris'
                ? 'اسأل AI عن الموارد البشرية'
                : category === 'accounting'
                  ? 'اسأل AI عن المخاطر المالية'
                  : 'اسأل AI عن مخاطر الائتمان'
            }
            onAskAi={onAskAi}
          />
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-lg">
        {tabs.map((item) => (
          <button
            key={item.id}
            onClick={() => {
              setTab(item.id);
              if (item.id === 'lineage' && !lineageLoaded) loadLineage(lineageCat);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === item.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {errMsg && (
        <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errMsg}</span>
        </div>
      )}

      {/* ==================== TAB 1: DYNAMIC EXCEL IMPORT WIZARD ==================== */}
      {tab === 'wizard' && (
        <div className="space-y-6">
          {/* Step Indicator */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {[
              { n: 1, label: '1. Upload & Source' },
              { n: 2, label: '2. Sheets & Column Mapping' },
              { n: 3, label: '3. Validation & Duplicates' },
              { n: 4, label: '4. Import Summary' },
            ].map((s) => (
              <div
                key={s.n}
                className={`px-3.5 py-2.5 rounded-md border font-medium ${
                  step === s.n
                    ? 'border-slate-900 dark:border-sky-500 bg-white dark:bg-[#0F172A] text-slate-900 dark:text-sky-400'
                    : step > s.n
                    ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400'
                    : 'border-slate-200 dark:border-slate-800 text-slate-400'
                }`}
              >
                {s.label}
              </div>
            ))}
          </div>

          {step === 1 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
                <h3 className="text-sm font-semibold">Select Target Source & Upload Spreadsheet</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-medium mb-1">Data Category</label>
                    <select
                      value={category}
                      onChange={(e) => handleCategoryChange(e.target.value as DataSourceCategory)}
                      className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                    >
                      <option value="loans">Loan Management Data (Portfolio & PAR)</option>
                      <option value="hris">MeerSon HRIS (Employees, Payroll, Attendance)</option>
                      <option value="accounting">MeerSon Accounting (GL, Trial Balance, Budgets)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Reporting Period</label>
                    <input
                      value={reportingPeriod}
                      onChange={(e) => setReportingPeriod(e.target.value)}
                      placeholder="YYYY-MM"
                      className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Source Application</label>
                    <input
                      value={sourceApp}
                      onChange={(e) => setSourceApp(e.target.value)}
                      className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Existing Period Conflict Policy</label>
                    <select
                      value={duplicatePolicy}
                      onChange={(e) => setDuplicatePolicy(e.target.value as DuplicatePolicy)}
                      className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                    >
                      <option value="update_existing">Update Existing Records</option>
                      <option value="add_new">Add New Records Only (Skip Existing)</option>
                      <option value="reject_duplicates">Reject Duplicate Records</option>
                      <option value="replace_period">Replace Period Dataset (Authorized)</option>
                    </select>
                  </div>
                </div>

                <label className="mt-4 flex flex-col items-center justify-center border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-lg p-8 cursor-pointer hover:border-sky-500 transition-colors bg-slate-50/50 dark:bg-slate-900/40">
                  <UploadCloud className="w-8 h-8 text-slate-400 mb-2" />
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    {busy ? 'Inspecting spreadsheet...' : 'Click to upload XLSX, XLS, or CSV'}
                  </span>
                  <span className="text-xs text-slate-500 mt-1">
                    Dynamic worksheet & header detection (English or Arabic column names supported)
                  </span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    disabled={busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileUpload(f);
                    }}
                  />
                </label>
              </div>

              <div className="lg:col-span-5 space-y-4">
                <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">
                      {language === 'ar' ? 'قوالب الاستيراد الرسمية حسب القسم (.xlsx)' : 'Official Department Import Templates (.xlsx)'}
                    </h3>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300">
                      Formatted Tables
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {language === 'ar'
                      ? 'قوالب جاهزة بتنسيق جدول حديث مع دليل الأعمدة والتحقق من القيم لاستيرادها دون أخطاء.'
                      : 'Ready-to-fill formatted Excel tables with required columns, validation dropdowns, and a column guide sheet for zero-error import.'}
                  </p>
                  <div className="space-y-2 pt-1">
                    {[
                      {
                        label: language === 'ar' ? 'جميع الأقسام (ملف شامل متعدد الأوراق)' : 'All Departments Master Workbook (.xlsx)',
                        href: '/api/import/template/all',
                        highlight: true,
                      },
                      {
                        label: language === 'ar' ? 'قالب قسم المحفظة والائتمان (البورتفوليو)' : 'Portfolio & Credit Department (.xlsx)',
                        href: '/api/import/template/loans',
                      },
                      {
                        label: language === 'ar' ? 'قالب قسم المالية والمحاسبة' : 'Finance & Accounting Department (.xlsx)',
                        href: '/api/import/template/accounting',
                      },
                      {
                        label: language === 'ar' ? 'قالب قسم الموارد البشرية (HRIS)' : 'HR / HRIS Department (.xlsx)',
                        href: '/api/import/template/hris',
                      },
                      {
                        label: language === 'ar' ? 'قالب قسم تقنية المعلومات (IT)' : 'IT & Cybersecurity Department (.xlsx)',
                        href: '/api/import/template/it',
                      },
                      {
                        label: language === 'ar' ? 'قالب قسم العمليات والالتزام' : 'Operations & Compliance (.xlsx)',
                        href: '/api/import/template/operations',
                      },
                    ].map((tpl) => (
                      <a
                        key={tpl.href}
                        href={tpl.href}
                        className={`flex items-center justify-between px-3.5 py-2.5 rounded-md border text-xs font-medium transition-colors ${
                          tpl.highlight
                            ? 'border-sky-300 dark:border-sky-700 bg-sky-50/70 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200 hover:bg-sky-100/70 dark:hover:bg-sky-900/40'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <FileSpreadsheet className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                          {tpl.label}
                        </span>
                        <Download className="w-3.5 h-3.5 text-slate-400" />
                      </a>
                    ))}
                  </div>
                </div>

                <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-3">
                  <h3 className="text-sm font-semibold">Download Realistic Test Excel Files</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    These sample workbooks use intentionally varied header names (including Arabic headers and an intentional HRIS duplicate ID) to test dynamic mapping and duplicate detection.
                  </p>
                  <div className="space-y-2 pt-1">
                    {[
                      { label: 'Loan Portfolio Sample (.xlsx)', href: '/api/import/sample/loans' },
                      { label: 'MeerSon Accounting Trial Balance (.xlsx)', href: '/api/import/sample/accounting' },
                      { label: 'MeerSon HRIS Employees + Duplicate (.xlsx)', href: '/api/import/sample/hris' },
                      { label: 'MeerSon HRIS Arabic Headers (.xlsx)', href: '/api/import/sample/hris?variant=alt_headers' },
                    ].map((s) => (
                      <a
                        key={s.href}
                        href={s.href}
                        className="flex items-center justify-between px-3.5 py-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        <span className="flex items-center gap-2">
                          <FileSpreadsheet className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                          {s.label}
                        </span>
                        <Download className="w-3.5 h-3.5 text-slate-400" />
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div>
                    <h3 className="text-sm font-semibold">{fileName}</h3>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono">
                      {totalRows} data rows · {headers.length} columns detected · Period {reportingPeriod}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      value={selectedSheet}
                      onChange={(e) => handleSheetChange(e.target.value)}
                      className="h-9 px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                    >
                      {sheets.map((sh) => (
                        <option key={sh} value={sh}>Sheet: {sh}</option>
                      ))}
                    </select>
                    <select
                      defaultValue=""
                      onChange={(e) => applyTemplate(e.target.value)}
                      className="h-9 px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                    >
                      <option value="">Apply Saved Template...</option>
                      {data.importTemplates
                        .filter((tpl) => tpl.category === category)
                        .map((tpl) => (
                          <option key={tpl.id} value={tpl.id}>{tpl.name}</option>
                        ))}
                    </select>
                  </div>
                </div>

                {/* Column Mapping Table */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {activeSchema.map((field) => (
                    <div key={field.key} className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/30 text-xs">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {language === 'ar' ? field.labelAr : field.label}
                          {field.required && <span className="text-red-500 ms-1">*</span>}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">{field.type}</span>
                      </div>
                      <select
                        value={columnMapping[field.key] || ''}
                        onChange={(e) =>
                          setColumnMapping((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full h-8 px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                      >
                        <option value="">— Unmapped —</option>
                        {headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <input
                      value={saveTemplateName}
                      onChange={(e) => setSaveTemplateName(e.target.value)}
                      placeholder="Optional: Save mapping as template..."
                      className="h-9 px-3 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 w-64"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={resetWizard} className="h-9 px-4 text-xs border border-slate-200 dark:border-slate-700 rounded">
                      Back
                    </button>
                    <button
                      onClick={handleValidate}
                      disabled={busy}
                      className="h-9 px-4 text-xs bg-slate-900 dark:bg-sky-600 text-white rounded font-medium"
                    >
                      {busy ? 'Validating...' : 'Validate & Preview Errors'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Raw Preview */}
              <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
                  Source File Preview (First {previewRows.length} rows · {t.layerOriginal})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px]">
                    <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
                      <tr>
                        {headers.map((h) => (
                          <th key={h} className="text-start font-medium px-3 py-2 whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                      {previewRows.map((row, idx) => (
                        <tr key={idx}>
                          {headers.map((h) => (
                            <td key={h} className="px-3 py-2 whitespace-nowrap">{String(row[h] ?? '')}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {step === 3 && validationRes && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                {[
                  { label: 'Total Rows', val: validationRes.totalRows, cls: '' },
                  { label: 'Valid Rows', val: validationRes.validCount, cls: 'text-emerald-600 dark:text-emerald-400' },
                  { label: 'Rejected', val: validationRes.rejectedCount, cls: validationRes.rejectedCount > 0 ? 'text-red-600 dark:text-red-400' : '' },
                  { label: 'Duplicates', val: validationRes.duplicateCount, cls: validationRes.duplicateCount > 0 ? 'text-amber-600 dark:text-amber-400' : '' },
                  { label: 'Inconsistencies', val: validationRes.inconsistentCount, cls: validationRes.inconsistentCount > 0 ? 'text-amber-600 dark:text-amber-400' : '' },
                ].map((c) => (
                  <div key={c.label} className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-4">
                    <div className="text-xs text-slate-500">{c.label}</div>
                    <div className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${c.cls}`}>{c.val}</div>
                  </div>
                ))}
              </div>

              {validationRes.errors.length > 0 && (
                <div className="bg-white dark:bg-[#0F172A] border border-amber-200 dark:border-amber-900 rounded-lg overflow-hidden">
                  <div className="px-5 py-3 border-b border-amber-200 dark:border-amber-900 text-xs font-semibold text-amber-800 dark:text-amber-300">
                    Validation Errors, Duplicates & Consistency Warnings ({validationRes.errors.length})
                  </div>
                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {validationRes.errors.map((e, i) => (
                      <div key={i} className="px-5 py-2.5 flex items-center justify-between gap-4">
                        <span>
                          <span className="font-mono text-slate-500 me-2">Row {e.row}</span>
                          <span className="font-medium">{e.field}:</span> {e.reason}
                        </span>
                        <span className="font-mono text-slate-400 shrink-0">{e.value || '—'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold">Computed Control Totals</h3>
                    <div className="flex flex-wrap gap-4 mt-1.5 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {Object.entries(validationRes.summaryTotals).map(([k, v]) => (
                        <span key={k}>{k}: <strong>{formatNumber(v, 2)}</strong></span>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setStep(2)} className="h-9 px-4 text-xs border border-slate-200 dark:border-slate-700 rounded">
                      Adjust Mapping
                    </button>
                    <button
                      onClick={handleCommit}
                      disabled={busy || validationRes.validCount === 0}
                      className="h-9 px-4 text-xs bg-slate-900 dark:bg-sky-600 text-white rounded font-medium disabled:opacity-50"
                    >
                      {busy ? 'Importing...' : `Confirm Import (${validationRes.validCount} valid rows)`}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 4 && commitRes && (
            <div className="bg-white dark:bg-[#0F172A] border border-emerald-200 dark:border-emerald-900 rounded-lg p-8 text-center space-y-4">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <h3 className="text-lg font-semibold">Import Batch Committed Successfully</h3>
              <p className="text-xs font-mono text-slate-500">
                Batch ID: {commitRes.batchId} · Status: {commitRes.status} · Period: {reportingPeriod}
              </p>
              <div className="flex justify-center gap-6 text-xs font-mono tabular-nums pt-2">
                <span>Inserted: <strong>{commitRes.inserted}</strong></span>
                <span>Updated: <strong>{commitRes.updated}</strong></span>
                <span>Duplicates Skipped: <strong>{commitRes.skippedDuplicates}</strong></span>
                <span>Rejected: <strong>{commitRes.rejectedRecords}</strong></span>
              </div>
              <div className="flex justify-center gap-3 pt-4">
                <button onClick={resetWizard} className="h-9 px-4 text-xs border border-slate-200 dark:border-slate-700 rounded">
                  Import Another File
                </button>
                <button onClick={() => setTab('history')} className="h-9 px-4 text-xs bg-slate-900 dark:bg-sky-600 text-white rounded font-medium">
                  View Batch History
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB: INTEGRATION DASHBOARD & DIRECT DB ==================== */}
      {tab === 'integration' && (
        <IntegrationDashboardPanel data={data} language={language} onRefresh={onRefresh} />
      )}

      {/* ==================== TAB: BRANCH MAPPING & SQL MIGRATION ==================== */}
      {tab === 'branches-migration' && (
        <BranchMappingAndMigrationPanel data={data} language={language} onRefresh={onRefresh} />
      )}

      {/* ==================== TAB: API, PRIORITY & SCHEDULER ==================== */}
      {tab === 'api-scheduler' && (
        <ApiAndSchedulerPanel data={data} language={language} onRefresh={onRefresh} />
      )}

      {/* ==================== TAB 2: DATA SOURCE MANAGEMENT ==================== */}
      {tab === 'sources' && (
        <div className="space-y-4">
          {apiFeedback && (
            <div className="p-3 rounded-md bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900 text-xs text-sky-800 dark:text-sky-200">
              {apiFeedback}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4">
            {data.dataSources.map((ds) => (
              <div key={ds.id} className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <h3 className="text-sm font-semibold">
                      {language === 'ar' ? ds.displayNameAr : ds.displayName}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono">
                      {ds.sourceApplication} · Status: {ds.status} · Records: {ds.recordCount} · Period: {ds.currentPeriod}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleTestApi(ds)}
                      className="h-8 px-3 text-xs border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Test API Adapter
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-500 mb-1">Import Method (No-Code Switch)</label>
                    <select
                      value={ds.importMethod}
                      onChange={(e) => handleUpdateSource(ds, { importMethod: e.target.value as ImportMethodType })}
                      className="w-full h-9 px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                    >
                      {IMPORT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-500 mb-1">Sync Frequency</label>
                    <select
                      value={ds.importFrequency}
                      onChange={(e) => handleUpdateSource(ds, { importFrequency: e.target.value as DataSourceConfig['importFrequency'] })}
                      className="w-full h-9 px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                    >
                      {['On Demand', 'Daily', 'Weekly', 'Monthly', 'Quarterly'].map((f) => <option key={f} value={f}>{f}</option>)}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-slate-500 mb-1">Future REST API Endpoint ({ds.apiStatus})</label>
                    <input
                      defaultValue={ds.apiBaseUrl}
                      onBlur={(e) => handleUpdateSource(ds, { apiBaseUrl: e.target.value })}
                      className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono"
                    />
                  </div>
                </div>
                <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1 font-mono">
                  <span>Last Import: {formatDateShort(ds.lastImportDate)}</span>
                  <span>Last API Sync: {formatDateShort(ds.lastSyncDate)}</span>
                  <span>Mapped Fields: {Object.keys(ds.fieldMapping).length}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== TAB 3: BATCH HISTORY & VERSIONING ==================== */}
      {tab === 'history' && (
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Immutable Import Batch History & Versions</h3>
            <a
              href="/api/export/batches"
              className="h-8 px-3 rounded border border-slate-200 dark:border-slate-700 text-xs inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export Log
            </a>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
                <tr>
                  <th className="text-start font-medium px-4 py-3">Batch ID</th>
                  <th className="text-start font-medium px-3 py-3">Source / File</th>
                  <th className="text-start font-medium px-3 py-3">Period</th>
                  <th className="text-end font-medium px-3 py-3">Ver</th>
                  <th className="text-end font-medium px-3 py-3">Total</th>
                  <th className="text-end font-medium px-3 py-3">Valid</th>
                  <th className="text-end font-medium px-3 py-3">Dup</th>
                  <th className="text-end font-medium px-3 py-3">Rej</th>
                  <th className="text-start font-medium px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                {data.importBatches.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-3 whitespace-nowrap">{b.id}</td>
                    <td className="px-3 py-3 font-sans">
                      <div className="font-medium">{b.originalFileName}</div>
                      <div className="text-[11px] text-slate-500">{b.sourceApplication} · {b.uploadedBy} · {formatDateShort(b.uploadDate)}</div>
                    </td>
                    <td className="px-3 py-3">{b.reportingPeriod}</td>
                    <td className="px-3 py-3 text-end">v{b.version}</td>
                    <td className="px-3 py-3 text-end">{b.totalRecords}</td>
                    <td className="px-3 py-3 text-end text-emerald-600 dark:text-emerald-400">{b.successfulRecords}</td>
                    <td className="px-3 py-3 text-end text-amber-600 dark:text-amber-400">{b.duplicateRecords}</td>
                    <td className="px-3 py-3 text-end text-red-600 dark:text-red-400">{b.rejectedRecords}</td>
                    <td className="px-4 py-3 font-sans">{b.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: DATA RECONCILIATION ==================== */}
      {tab === 'reconcile' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end text-xs">
              <div>
                <label className="block font-medium mb-1">Dataset Category</label>
                <select value={recCategory} onChange={(e) => setRecCategory(e.target.value as DataSourceCategory)} className="w-full h-9 px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900">
                  <option value="loans">Loan Portfolio</option>
                  <option value="accounting">Accounting / GL</option>
                  <option value="hris">HRIS Employees</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Baseline Period</label>
                <input value={leftPeriod} onChange={(e) => setLeftPeriod(e.target.value)} className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Comparison Period</label>
                <input value={rightPeriod} onChange={(e) => setRightPeriod(e.target.value)} className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono" />
              </div>
              {recCategory === 'hris' ? (
                <div>
                  <label className="block font-medium mb-1">HR Control Headcount</label>
                  <input type="number" value={hrControlCount} onChange={(e) => setHrControlCount(e.target.value)} className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono" />
                </div>
              ) : (
                <div className="text-[11px] text-slate-500 pb-2">Compares totals & record-level values</div>
              )}
              <button
                onClick={handleReconcile}
                disabled={busy}
                className="h-9 px-4 bg-slate-900 dark:bg-sky-600 text-white rounded font-medium inline-flex items-center justify-center gap-1.5"
              >
                <GitCompare className="w-3.5 h-3.5" /> Run Reconciliation
              </button>
            </div>
          </div>

          {recResult && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                {[
                  { label: 'Unmatched Keys', val: String(recResult.summary.unmatchedKeys) },
                  { label: 'Missing in Target', val: String(recResult.summary.missingInRight) },
                  { label: 'Added in Target', val: String(recResult.summary.addedInRight) },
                  { label: 'Changed Records', val: String(recResult.summary.changedRecords) },
                  { label: 'Financial Difference', val: formatNumber(recResult.summary.financialDifference, 2) },
                ].map((c) => (
                  <div key={c.label} className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-4">
                    <div className="text-xs text-slate-500">{c.label}</div>
                    <div className="text-xl font-semibold font-mono tabular-nums mt-1">{c.val}</div>
                  </div>
                ))}
              </div>

              {recResult.summary.hrCountVariance !== undefined && (
                <div className="p-3 rounded border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-xs font-mono">
                  HR Control Headcount Check: Expected {recResult.summary.hrControlHeadcount} vs Imported {recResult.summary.rightCount} (Variance: {recResult.summary.hrCountVariance})
                </div>
              )}

              <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
                  Detected Discrepancies ({recResult.discrepancies.length})
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {recResult.discrepancies.length === 0 ? (
                    <div className="p-8 text-center text-emerald-600">Zero discrepancies detected between selected periods.</div>
                  ) : (
                    recResult.discrepancies.map((d, idx) => (
                      <div key={idx} className="px-5 py-2.5 flex items-center justify-between gap-4">
                        <div>
                          <span className="font-mono font-semibold me-2">{d.key}</span>
                          <span className="text-slate-500 me-2">[{d.type}]</span>
                          <span>{d.detail}</span>
                        </div>
                        {d.difference !== undefined && (
                          <span className="font-mono tabular-nums shrink-0 font-medium">Δ {formatNumber(d.difference, 2)}</span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 5: GOVERNANCE & DATA LINEAGE ==================== */}
      {tab === 'lineage' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            {(['loans', 'accounting', 'hris'] as DataSourceCategory[]).map((cat) => (
              <button
                key={cat}
                onClick={() => loadLineage(cat)}
                className={`h-8 px-3 text-xs rounded border ${
                  lineageCat === cat
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-sky-600 dark:border-sky-600'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {cat.toUpperCase()}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold flex items-center gap-2">
                <Layers className="w-4 h-4" /> Normalized Internal Data ({lineageRows.length} shown)
              </div>
              <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {lineageRows.slice(0, 60).map((r) => (
                  <button
                    key={r.internalId}
                    onClick={() => setSelectedLineageRow(r)}
                    className={`w-full text-start px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                      selectedLineageRow?.internalId === r.internalId ? 'bg-sky-50/70 dark:bg-sky-950/40' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono">
                      <span className="font-semibold">{r.lineage.sourceRecordId}</span>
                      <span className="text-[11px] text-slate-400">{r.lineage.importBatchId} · v{r.lineage.dataVersion}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {r.lineage.sourceSystem} · Period {r.lineage.reportingPeriod} · {r.lineage.validationStatus}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4 text-xs">
              <h3 className="text-sm font-semibold">Record Governance Inspector</h3>
              {selectedLineageRow ? (
                <>
                  <div className="space-y-1 font-mono text-[11px] text-slate-500 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>Batch: {selectedLineageRow.lineage.importBatchId}</div>
                    <div>Source: {selectedLineageRow.lineage.sourceSystem}</div>
                    <div>Period: {selectedLineageRow.lineage.reportingPeriod} · Version: v{selectedLineageRow.lineage.dataVersion}</div>
                    <div>Imported At: {selectedLineageRow.lineage.importedAt}</div>
                    <div>Validation: {selectedLineageRow.lineage.validationStatus}</div>
                  </div>
                  <div>
                    <div className="font-semibold mb-1">{t.layerOriginal} (Immutable Raw Snapshot)</div>
                    <pre className="p-3 rounded bg-slate-50 dark:bg-slate-900 text-[11px] font-mono overflow-x-auto border border-slate-200 dark:border-slate-800">
                      {JSON.stringify(selectedLineageRow.rawOriginal, null, 2)}
                    </pre>
                  </div>
                </>
              ) : (
                <p className="text-slate-500">Select a record to inspect its raw source payload and lineage.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 6: IMPORT TEMPLATES ==================== */}
      {tab === 'templates' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.importTemplates.map((tpl) => (
            <div key={tpl.id} className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3 text-xs">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-sm font-semibold">{tpl.name}</h3>
                  <p className="text-slate-500 mt-0.5 font-mono">
                    {tpl.category.toUpperCase()} · {tpl.sourceApplication} · Policy: {tpl.duplicatePolicy}
                  </p>
                </div>
                <button
                  onClick={async () => {
                    await api.deleteTemplate(tpl.id);
                    onRefresh();
                  }}
                  className="text-slate-400 hover:text-red-500 p-1"
                  title="Delete template"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                {Object.entries(tpl.columnMapping)
                  .slice(0, 6)
                  .map(([k, v]) => `${k}←${v}`)
                  .join(' · ')}
              </div>
              <div className="text-[11px] text-slate-400">
                Created {tpl.createdAt} by {tpl.createdBy} · Used {tpl.usageCount} times
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
