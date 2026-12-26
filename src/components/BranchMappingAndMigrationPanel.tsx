import React, { useState } from 'react';
import {
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  Database,
  Plus,
  Save,
  Server,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { api, type BootstrapPayload } from '../api';
import type { Branch, Language, MigrationReport } from '../types';

interface Props {
  data: BootstrapPayload;
  language: Language;
  onRefresh: () => void;
}

export const BranchMappingAndMigrationPanel: React.FC<Props> = ({ data, language, onRefresh }) => {
  const isAr = language === 'ar';
  const t = (ar: string, en: string) => (isAr ? ar : en);

  // --- Branch Mapping State ---
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [hrisExt, setHrisExt] = useState('');
  const [loansExt, setLoansExt] = useState('');
  const [accExt, setAccExt] = useState('');
  const [newBranchOpen, setNewBranchOpen] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newNameAr, setNewNameAr] = useState('');
  const [newRegion, setNewRegion] = useState('');
  const [newManager, setNewManager] = useState('');
  const [branchMsg, setBranchMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // --- SQL Server -> MySQL Migration State ---
  const loanSource = data.dataSources.find((d) => d.categoryKey === 'loans');
  const [mssqlTables, setMssqlTables] = useState<string[]>([]);
  const [selectedTables, setSelectedTables] = useState<string[]>([]);
  const [targetHost, setTargetHost] = useState('127.0.0.1');
  const [targetPort, setTargetPort] = useState('3306');
  const [targetDatabase, setTargetDatabase] = useState('meerson_loan_replica');
  const [targetUser, setTargetUser] = useState('root');
  const [targetPassword, setTargetPassword] = useState('');
  const [migBusy, setMigBusy] = useState(false);
  const [migError, setMigError] = useState<string | null>(null);
  const [migReport, setMigReport] = useState<MigrationReport | null>(null);

  const startEditBranch = (b: Branch) => {
    setEditingBranchId(b.id);
    setHrisExt(b.externalMappings?.hris || '');
    setLoansExt(b.externalMappings?.loans || '');
    setAccExt(b.externalMappings?.accounting || '');
    setBranchMsg(null);
  };

  const saveBranchMapping = async (b: Branch) => {
    try {
      await api.updateBranch(b.id, {
        externalMappings: {
          hris: hrisExt.trim(),
          loans: loansExt.trim(),
          accounting: accExt.trim(),
        },
      });
      setEditingBranchId(null);
      setBranchMsg({ ok: true, text: t(`تم حفظ ربط معرفات الفرع ${b.nameAr}.`, `Saved mappings for ${b.name}.`) });
      onRefresh();
    } catch (err) {
      setBranchMsg({ ok: false, text: err instanceof Error ? err.message : 'Save failed' });
    }
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBranchMsg(null);
    try {
      await api.createBranch({
        code: newCode,
        name: newName,
        nameAr: newNameAr || newName,
        region: newRegion || 'Central',
        manager: newManager || 'TBD',
        active: true,
      });
      setNewBranchOpen(false);
      setNewCode('');
      setNewName('');
      setNewNameAr('');
      setNewRegion('');
      setNewManager('');
      setBranchMsg({ ok: true, text: t('تمت إضافة الفرع الجديد بنجاح.', 'Branch added successfully.') });
      onRefresh();
    } catch (err) {
      setBranchMsg({ ok: false, text: err instanceof Error ? err.message : 'Failed to create branch' });
    }
  };

  const handleDiscoverSqlServer = async () => {
    if (!loanSource) return;
    setMigBusy(true);
    setMigError(null);
    try {
      const res = await api.discoverDirectDbSchema(loanSource.id);
      const names = res.tables.filter((tbl) => tbl.type === 'TABLE').map((tbl) => tbl.fullName);
      setMssqlTables(names);
      setSelectedTables(names.slice(0, 5));
    } catch (err) {
      setMigError(err instanceof Error ? err.message : 'Could not discover SQL Server tables.');
    } finally {
      setMigBusy(false);
    }
  };

  const handleRunMigration = async () => {
    if (selectedTables.length === 0) return;
    setMigBusy(true);
    setMigError(null);
    setMigReport(null);
    try {
      const report = await api.migrateMssqlToMysql({
        sourceId: loanSource?.id || 'SRC-LOANS',
        selectedTables,
        targetHost,
        targetPort: Number(targetPort) || 3306,
        targetDatabase,
        targetUser,
        targetPassword,
      });
      setMigReport(report);
      onRefresh();
    } catch (err) {
      setMigError(err instanceof Error ? err.message : 'Migration failed.');
    } finally {
      setMigBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Central Branch Management & Cross-System ID Mapping */}
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              {t('إدارة الفروع المركزية وربط المعرفات بين الأنظمة', 'Central Branch Directory & Cross-System ID Mapping')}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                'ربط معرف الفرع في HRIS والمحفظة والمحاسبة بمعرف فرع داخلي موحد دون إنشاء فروع مكررة.',
                'Map external Branch IDs from HRIS, Portfolio, and Accounting to one authoritative internal Branch ID.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setNewBranchOpen((v) => !v)}
            className="h-8 px-3 rounded bg-slate-900 dark:bg-sky-600 text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('إضافة فرع', 'Add Branch')}
          </button>
        </div>

        {branchMsg && (
          <div
            className={`mx-5 mt-4 p-3 rounded border text-xs ${
              branchMsg.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
            }`}
          >
            {branchMsg.text}
          </div>
        )}

        {newBranchOpen && (
          <form onSubmit={handleAddBranch} className="m-5 p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs items-end">
            <div>
              <label className="block text-slate-500 mb-1">{t('رمز الفرع *', 'Code *')}</label>
              <input required value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder="BSR" className="w-full h-8 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">{t('الاسم بالإنجليزية *', 'English Name *')}</label>
              <input required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Basra South" className="w-full h-8 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">{t('الاسم بالعربية', 'Arabic Name')}</label>
              <input value={newNameAr} onChange={(e) => setNewNameAr(e.target.value)} placeholder="جنوب البصرة" className="w-full h-8 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">{t('المحافظة / المنطقة', 'Governorate / Region')}</label>
              <input value={newRegion} onChange={(e) => setNewRegion(e.target.value)} placeholder="Basra" className="w-full h-8 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            </div>
            <button type="submit" className="h-8 px-3 rounded bg-emerald-600 text-white font-medium">
              {t('حفظ الفرع', 'Save Branch')}
            </button>
          </form>
        )}

        <div className="overflow-x-auto mt-2">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
              <tr>
                <th className="text-start font-medium px-4 py-3">Branch ID</th>
                <th className="text-start font-medium px-3 py-3">{t('الاسم', 'Name')}</th>
                <th className="text-start font-medium px-3 py-3">{t('المحافظة', 'Region')}</th>
                <th className="text-start font-medium px-3 py-3">HRIS Ext ID</th>
                <th className="text-start font-medium px-3 py-3">Portfolio Ext ID</th>
                <th className="text-start font-medium px-3 py-3">Accounting Ext ID</th>
                <th className="text-end font-medium px-4 py-3">{t('ربط', 'Mapping')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.branches.map((b) => {
                const isEd = editingBranchId === b.id;
                return (
                  <tr key={b.id}>
                    <td className="px-4 py-2.5 font-mono font-semibold">{b.id}</td>
                    <td className="px-3 py-2.5">
                      <div>{isAr ? b.nameAr : b.name}</div>
                      <div className="text-[10px] text-slate-400">{b.manager}</div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-500">{b.region}</td>
                    <td className="px-3 py-2.5 font-mono">
                      {isEd ? (
                        <input value={hrisExt} onChange={(e) => setHrisExt(e.target.value)} className="h-7 w-24 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                      ) : (
                        b.externalMappings?.hris || '—'
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono">
                      {isEd ? (
                        <input value={loansExt} onChange={(e) => setLoansExt(e.target.value)} className="h-7 w-24 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                      ) : (
                        b.externalMappings?.loans || '—'
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono">
                      {isEd ? (
                        <input value={accExt} onChange={(e) => setAccExt(e.target.value)} className="h-7 w-24 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                      ) : (
                        b.externalMappings?.accounting || '—'
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-end">
                      {isEd ? (
                        <button
                          type="button"
                          onClick={() => saveBranchMapping(b)}
                          className="h-7 px-2.5 rounded bg-emerald-600 text-white text-[11px] inline-flex items-center gap-1"
                        >
                          <Save className="w-3 h-3" /> {t('حفظ', 'Save')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEditBranch(b)}
                          className="h-7 px-2.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {t('تعديل الربط', 'Edit IDs')}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 2: Optional Non-Destructive SQL Server -> MySQL Replica Migration */}
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              {t('أداة النسخ/الترحيل الاختياري: SQL Server ← MySQL Replica', 'Optional Non-Destructive Migration: SQL Server → MySQL Replica')}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              {t(
                'قراءة فقط من SQL Server الأصلي — لا يتم تعديل أو حذف أي سجل في قاعدة بيانات المحفظة الأصلية.',
                'Strictly read-only on source SQL Server — never modifies or deletes the production Loan Portfolio database.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={handleDiscoverSqlServer}
            disabled={migBusy}
            className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Server className="w-3.5 h-3.5" />
            {t('اكتشاف جداول SQL Server', 'Discover SQL Server Tables')}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          <div>
            <label className="block text-slate-500 mb-1">Target MySQL Host</label>
            <input value={targetHost} onChange={(e) => setTargetHost(e.target.value)} className="w-full h-8 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">Port</label>
            <input value={targetPort} onChange={(e) => setTargetPort(e.target.value)} className="w-full h-8 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">Replica Database</label>
            <input value={targetDatabase} onChange={(e) => setTargetDatabase(e.target.value)} className="w-full h-8 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">MySQL User</label>
            <input value={targetUser} onChange={(e) => setTargetUser(e.target.value)} className="w-full h-8 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">MySQL Password</label>
            <input type="password" value={targetPassword} onChange={(e) => setTargetPassword(e.target.value)} className="w-full h-8 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
          </div>
        </div>

        {migError && (
          <div className="p-3 rounded border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">
            {migError}
          </div>
        )}

        {mssqlTables.length > 0 && (
          <div className="space-y-3 pt-2">
            <div className="font-medium text-slate-700 dark:text-slate-200">
              {t('اختر الجداول المراد نسخها إلى MySQL:', 'Select SQL Server tables to replicate into MySQL:')}
            </div>
            <div className="flex flex-wrap gap-2">
              {mssqlTables.map((tbl) => {
                const checked = selectedTables.includes(tbl);
                return (
                  <label
                    key={tbl}
                    className={`px-2.5 py-1.5 rounded border font-mono text-[11px] cursor-pointer inline-flex items-center gap-1.5 ${
                      checked
                        ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedTables((prev) =>
                          e.target.checked ? [...prev, tbl] : prev.filter((x) => x !== tbl)
                        )
                      }
                      className="accent-sky-600"
                    />
                    {tbl}
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleRunMigration}
                disabled={migBusy || selectedTables.length === 0}
                className="h-9 px-4 rounded bg-slate-900 dark:bg-sky-600 text-white font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Database className="w-3.5 h-3.5" />
                {migBusy ? t('جاري الترحيل...', 'Migrating...') : t('تشغيل النسخ والتحقق من الأعداد', 'Run Replica Migration & Verify Counts')}
              </button>
            </div>
          </div>
        )}

        {migReport && (
          <div className="p-4 rounded border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold">
                Migration Report {migReport.id} · {migReport.status} ({migReport.durationMs}ms)
              </div>
              <div className="font-mono text-[11px] text-slate-500">
                {migReport.sourceDatabase} → {migReport.targetDatabase}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <th className="text-start py-1.5">Table</th>
                    <th className="text-end py-1.5">SQL Server Rows</th>
                    <th className="text-end py-1.5">MySQL Rows</th>
                    <th className="text-center py-1.5">Count Match</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800">
                  {migReport.tables.map((r) => (
                    <tr key={r.tableName}>
                      <td className="py-1.5 font-mono">{r.tableName}</td>
                      <td className="py-1.5 text-end font-mono">{r.sourceCount}</td>
                      <td className="py-1.5 text-end font-mono">{r.targetCount}</td>
                      <td className="py-1.5 text-center">
                        {r.matched ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 inline" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-rose-600 inline" />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
