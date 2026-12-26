import React, { useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  KeyRound,
  Lock,
  Plus,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { api, type BootstrapPayload } from '../api';
import type { AppUser, Language, PermissionAccess } from '../types';

interface Props {
  data: BootstrapPayload;
  language: Language;
  currentUserId: string;
  onRefresh: () => void;
}

const MODULE_DEFINITIONS: Array<{ id: string; labelEn: string; labelAr: string }> = [
  { id: 'dashboard', labelEn: 'Executive Dashboard', labelAr: 'لوحة الإدارة التنفيذية' },
  { id: 'risks', labelEn: 'Risk Register', labelAr: 'سجل المخاطر' },
  { id: 'heatmap', labelEn: 'Risk Heat Map', labelAr: 'خريطة الحرارة' },
  { id: 'credit', labelEn: 'Credit Risk & PAR', labelAr: 'مخاطر الائتمان و PAR' },
  { id: 'external-import', labelEn: 'External Data Import', labelAr: 'استيراد البيانات الخارجية' },
  { id: 'operations', labelEn: 'Incidents, KRI & Actions', labelAr: 'الحوادث والمؤشرات والإجراءات' },
  { id: 'governance', labelEn: 'Controls, Compliance & Audit', labelAr: 'الضوابط والالتزام والتدقيق' },
  { id: 'ai', labelEn: 'AI Risk Assistant', labelAr: 'المساعد الذكي للمخاطر' },
  { id: 'ai-subscription', labelEn: 'AI Subscription & Providers', labelAr: 'إدارة مزودي الذكاء الاصطناعي' },
  { id: 'reports', labelEn: 'Reports & Excel Export', labelAr: 'التقارير والتصدير' },
  { id: 'settings', labelEn: 'Settings & User Management', labelAr: 'الإعدادات وإدارة المستخدمين' },
];

function buildDefaultPerms(access: PermissionAccess): Record<string, PermissionAccess> {
  const map: Record<string, PermissionAccess> = {};
  MODULE_DEFINITIONS.forEach((m) => {
    map[m.id] = access;
  });
  return map;
}

export const UserManagementPanel: React.FC<Props> = ({ data, language, currentUserId, onRefresh }) => {
  const isAr = language === 'ar';
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState('R-BM');
  const [branchScope, setBranchScope] = useState('ALL');
  const [active, setActive] = useState(true);
  const [modulePermissions, setModulePermissions] = useState<Record<string, PermissionAccess>>(() =>
    buildDefaultPerms('read')
  );
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const openCreateModal = () => {
    setEditingUser(null);
    setName('');
    setUsername('');
    setEmail('');
    setPassword('');
    setRoleId('R-BM');
    setBranchScope('ALL');
    setActive(true);
    setModulePermissions(buildDefaultPerms('read'));
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (u: AppUser) => {
    setEditingUser(u);
    setName(u.name);
    setUsername(u.username || '');
    setEmail(u.email);
    setPassword('');
    setRoleId(u.roleId);
    setBranchScope(u.branchScope || 'ALL');
    setActive(u.active);
    setModulePermissions(
      u.modulePermissions ? { ...buildDefaultPerms('none'), ...u.modulePermissions } : buildDefaultPerms('write')
    );
    setErrorMsg(null);
    setModalOpen(true);
  };

  const applyPreset = (preset: 'full' | 'readonly' | 'credit_only' | 'ops_only') => {
    if (preset === 'full') {
      setModulePermissions(buildDefaultPerms('write'));
    } else if (preset === 'readonly') {
      const next = buildDefaultPerms('read');
      next['settings'] = 'none';
      next['ai-subscription'] = 'none';
      setModulePermissions(next);
    } else if (preset === 'credit_only') {
      const next = buildDefaultPerms('none');
      next['dashboard'] = 'read';
      next['credit'] = 'write';
      next['external-import'] = 'write';
      next['reports'] = 'read';
      setModulePermissions(next);
    } else {
      const next = buildDefaultPerms('none');
      next['dashboard'] = 'read';
      next['risks'] = 'write';
      next['heatmap'] = 'read';
      next['operations'] = 'write';
      next['governance'] = 'read';
      next['reports'] = 'read';
      setModulePermissions(next);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      if (editingUser) {
        await api.updateUser(editingUser.id, {
          name,
          username,
          email,
          password: password.trim() || undefined,
          roleId,
          branchScope,
          active,
          modulePermissions,
        });
        setSuccessMsg(t(`تم تحديث بيانات وصلاحيات ${name} بنجاح.`, `Updated user ${name} successfully.`));
      } else {
        await api.createUser({
          name,
          username,
          email,
          password,
          roleId,
          branchScope,
          active,
          modulePermissions,
        });
        setSuccessMsg(t(`تمت إضافة المستخدم ${name} بنجاح.`, `Created user ${name} successfully.`));
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Operation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (u: AppUser) => {
    if (u.isDeveloperSuperAdmin || u.id === 'U-DEV') return;
    const confirmed = window.confirm(
      t(`هل أنت متأكد من حذف المستخدم "${u.name}"؟`, `Are you sure you want to delete "${u.name}"?`)
    );
    if (!confirmed) return;

    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await api.deleteUser(u.id);
      setSuccessMsg(t(`تم حذف المستخدم ${u.name}.`, `Deleted user ${u.name}.`));
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const activeCount = data.users.filter((u) => u.active).length;

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500">{t('إجمالي المستخدمين', 'Total Users')}</div>
            <div className="text-2xl font-bold mt-1 tabular-nums">{data.users.length}</div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">
            <Users className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500">{t('الحسابات النشطة', 'Active Accounts')}</div>
            <div className="text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-400 tabular-nums">
              {activeCount}
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white dark:bg-[#0F172A] border border-amber-200 dark:border-amber-900/60 rounded-lg p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-amber-700 dark:text-amber-300 font-medium">
              {t('حساب السوبر آدمن (للمطور)', 'Developer Super Admin')}
            </div>
            <div className="text-xs font-mono text-slate-700 dark:text-slate-200 mt-1">
              superadmin · {t('محمي ضد الحذف', 'Undeletable')}
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-100 dark:bg-amber-950/50 flex items-center justify-center text-amber-700 dark:text-amber-300">
            <ShieldAlert className="w-5 h-5" />
          </div>
        </div>
      </div>

      {successMsg && (
        <div className="p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Users Table */}
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">
              {t('إدارة المستخدمين والصلاحيات الديناميكية', 'Users & Dynamic Module Permissions')}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                'إضافة وتعديل وحذف المستخدمين وتخصيص صلاحية كل شاشة (حساب السوبر آدمن للمطور محمي تماماً).',
                'Create, edit, delete users and assign per-module permissions. Developer Super Admin is protected.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="h-9 px-3.5 rounded-md bg-slate-900 dark:bg-sky-600 text-white text-xs font-medium inline-flex items-center gap-1.5 hover:opacity-95"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('إضافة مستخدم جديد', 'Add New User')}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
              <tr>
                <th className="text-start font-medium px-4 py-3">{t('الاسم', 'Name')}</th>
                <th className="text-start font-medium px-3 py-3">{t('اسم المستخدم', 'Username')}</th>
                <th className="text-start font-medium px-3 py-3">{t('الدور الوظيفي', 'Role')}</th>
                <th className="text-start font-medium px-3 py-3">{t('نطاق الفرع', 'Branch Scope')}</th>
                <th className="text-start font-medium px-3 py-3">{t('الصلاحيات', 'Permissions')}</th>
                <th className="text-start font-medium px-3 py-3">{t('الحالة', 'Status')}</th>
                <th className="text-end font-medium px-4 py-3">{t('الإجراءات', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.users.map((u) => {
                const isDev = Boolean(u.isDeveloperSuperAdmin || u.id === 'U-DEV');
                const isSelf = u.id === currentUserId;
                const branchLabel =
                  u.branchScope === 'ALL'
                    ? t('جميع الفروع', 'All Branches')
                    : data.branches.find((b) => b.id === u.branchScope)?.name || u.branchScope;
                const customCount = u.modulePermissions
                  ? Object.values(u.modulePermissions).filter((v) => v !== 'none').length
                  : MODULE_DEFINITIONS.length;

                return (
                  <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <span>{u.name}</span>
                        {isDev && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                            <Lock className="w-2.5 h-2.5" />
                            {t('سوبر آدمن المطور', 'Dev Super Admin')}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">{u.email}</div>
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-700 dark:text-slate-300">
                      {u.username || u.email.split('@')[0]}
                    </td>
                    <td className="px-3 py-3">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium">
                        <Shield className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                        {u.roleName}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{branchLabel}</td>
                    <td className="px-3 py-3 font-mono text-[11px] text-slate-500">
                      {isDev || u.roleId === 'R-SUPER'
                        ? t('كاملة (11/11)', 'Full (11/11)')
                        : `${customCount}/${MODULE_DEFINITIONS.length}`}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          u.active
                            ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {u.active ? t('نشط', 'Active') : t('معطل', 'Inactive')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-end">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          disabled={isDev && currentUserId !== u.id}
                          title={
                            isDev && currentUserId !== u.id
                              ? t('حساب المطور محمي', 'Protected Developer Account')
                              : t('تعديل المستخدم والصلاحيات', 'Edit user & permissions')
                          }
                          className="h-7 px-2.5 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>{t('تعديل', 'Edit')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(u)}
                          disabled={isDev || isSelf}
                          title={
                            isDev
                              ? t('حساب السوبر آدمن للمطور غير قابل للحذف', 'Developer Super Admin cannot be deleted')
                              : isSelf
                              ? t('لا يمكنك حذف حسابك النشط', 'Cannot delete active self')
                              : t('حذف المستخدم', 'Delete user')
                          }
                          className="h-7 px-2 rounded border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit User Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <h3 className="text-sm font-semibold">
                  {editingUser
                    ? t(`تعديل المستخدم: ${editingUser.name}`, `Edit User: ${editingUser.name}`)
                    : t('إضافة مستخدم جديد وتحديد الصلاحيات', 'Create User & Assign Dynamic Permissions')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-8 w-8 rounded-md border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">{t('الاسم الكامل *', 'Full Name *')}</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">{t('اسم المستخدم *', 'Username *')}</label>
                  <input
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">{t('البريد الإلكتروني', 'Email')}</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">
                    {editingUser
                      ? t('كلمة مرور جديدة (اتركها فارغة للإبقاء)', 'New Password (leave blank to keep)')
                      : t('كلمة المرور *', 'Password *')}
                  </label>
                  <input
                    type="password"
                    required={!editingUser}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-9 px-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">{t('الدور الوظيفي', 'Role')}</label>
                  <select
                    value={roleId}
                    disabled={Boolean(editingUser?.isDeveloperSuperAdmin)}
                    onChange={(e) => setRoleId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-50"
                  >
                    {data.roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {isAr ? r.nameAr : r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">{t('نطاق الفرع', 'Branch Scope')}</label>
                  <select
                    value={branchScope}
                    disabled={Boolean(editingUser?.isDeveloperSuperAdmin)}
                    onChange={(e) => setBranchScope(e.target.value)}
                    className="w-full h-9 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-50"
                  >
                    <option value="ALL">{t('جميع الفروع (ALL)', 'All Branches (ALL)')}</option>
                    {data.branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {isAr ? b.nameAr : b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  disabled={Boolean(editingUser?.isDeveloperSuperAdmin)}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 accent-sky-600"
                />
                <span className="font-medium">{t('الحساب نشط ومسموح له بالدخول', 'Account Active')}</span>
              </label>

              {/* Dynamic Permissions Matrix */}
              {!editingUser?.isDeveloperSuperAdmin && (
                <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      {t('مصفوفة الصلاحيات الديناميكية للشاشات', 'Dynamic Screen Permissions Matrix')}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyPreset('full')}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px]"
                      >
                        {t('صلاحية كاملة', 'Full Write')}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('readonly')}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px]"
                      >
                        {t('قراءة فقط', 'Read Only')}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('credit_only')}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px]"
                      >
                        {t('الائتمان والاستيراد', 'Credit & Import')}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('ops_only')}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px]"
                      >
                        {t('المخاطر والعمليات', 'Risk & Ops')}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {MODULE_DEFINITIONS.map((m) => {
                      const val = modulePermissions[m.id] || 'none';
                      return (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40"
                        >
                          <span className="font-medium truncate">{isAr ? m.labelAr : m.labelEn}</span>
                          <select
                            value={val}
                            onChange={(e) =>
                              setModulePermissions((prev) => ({
                                ...prev,
                                [m.id]: e.target.value as PermissionAccess,
                              }))
                            }
                            className="h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                          >
                            <option value="none">{t('مخفي (None)', 'None')}</option>
                            <option value="read">{t('قراءة (Read)', 'Read')}</option>
                            <option value="write">{t('كامل (Write)', 'Write')}</option>
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9 px-4 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  {t('إلغاء', 'Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 px-4 rounded-md bg-slate-900 dark:bg-sky-600 text-white text-xs font-medium disabled:opacity-50"
                >
                  {busy ? t('جاري الحفظ...', 'Saving...') : t('حفظ المستخدم', 'Save User')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
