import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bot,
  Download,
  FileSpreadsheet,
  FileText,
  Grid,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Maximize2,
  Minimize2,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sun,
  UploadCloud,
  Menu,
  X,
} from 'lucide-react';
import type { AiServiceStatusBadge, Language, PermissionAccess, ThemeMode } from '../types';
import { TRANSLATIONS, type NavSection } from '../i18n';
import { UserManualModal } from './UserManualModal';

interface LayoutProps {
  activeSection: NavSection;
  onSelectSection: (s: NavSection) => void;
  language: Language;
  onToggleLanguage: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  period: string;
  periods: string[];
  onChangePeriod: (p: string) => void;
  aiEnabled: boolean;
  aiStatusBadge: AiServiceStatusBadge;
  onRefresh: () => void;
  organizationName: string;
  organizationLogo?: string;
  displayCurrency: 'IQD' | 'USD';
  onToggleCurrency: () => void;
  currentUserName?: string;
  onLogout?: () => void;
  modulePermissions?: Record<string, PermissionAccess>;
  isSuperAdmin?: boolean;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  activeSection,
  onSelectSection,
  language,
  onToggleLanguage,
  theme,
  onToggleTheme,
  period,
  periods,
  onChangePeriod,
  aiEnabled,
  aiStatusBadge,
  onRefresh,
  organizationName,
  organizationLogo,
  displayCurrency,
  onToggleCurrency,
  currentUserName,
  onLogout,
  modulePermissions,
  isSuperAdmin,
  children,
}) => {
  const t = TRANSLATIONS[language];
  const [mobileOpen, setMobileOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('meerson_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [isFullscreen, setIsFullscreen] = useState(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  const [installPrompt, setInstallPrompt] = useState<
    (Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }) | null
  >(null);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(
        e as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
      );
    };
    const onAppInstalled = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem('meerson_sidebar_collapsed', sidebarCollapsed ? '1' : '0');
    } catch {}
  }, [sidebarCollapsed]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);

    // If Chrome exited fullscreen during login form transition, re-enter on first click inside app
    const onFirstPointer = () => {
      try {
        if (sessionStorage.getItem('meerson_auto_fs') === '1') {
          sessionStorage.removeItem('meerson_auto_fs');
          if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(() => {});
          }
        }
      } catch {}
      window.removeEventListener('pointerdown', onFirstPointer);
    };
    window.addEventListener('pointerdown', onFirstPointer);

    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('pointerdown', onFirstPointer);
    };
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {}
  };

  const navGroups: Array<{ label: string; items: Array<{ id: NavSection; label: string; icon: React.ReactNode }> }> = [
    {
      label: t.groupOverview,
      items: [
        { id: 'dashboard', label: t.navDashboard, icon: <LayoutDashboard className="w-4 h-4 shrink-0" /> },
        { id: 'risks', label: t.navRisks, icon: <ShieldAlert className="w-4 h-4 shrink-0" /> },
        { id: 'heatmap', label: t.navHeatmap, icon: <Grid className="w-4 h-4 shrink-0" /> },
      ],
    },
    {
      label: t.groupData,
      items: [
        { id: 'credit', label: t.navCredit, icon: <BarChart3 className="w-4 h-4 shrink-0" /> },
        { id: 'external-import', label: t.navExternalImport, icon: <UploadCloud className="w-4 h-4 shrink-0" /> },
      ],
    },
    {
      label: t.groupGovernance,
      items: [
        { id: 'operations', label: t.navOperations, icon: <Activity className="w-4 h-4 shrink-0" /> },
        { id: 'governance', label: t.navGovernance, icon: <ShieldCheck className="w-4 h-4 shrink-0" /> },
      ],
    },
    {
      label: t.groupSystem,
      items: [
        { id: 'ai', label: t.navAi, icon: <Bot className="w-4 h-4 shrink-0" /> },
        { id: 'ai-subscription', label: t.navAiSub, icon: <Sliders className="w-4 h-4 shrink-0" /> },
        { id: 'reports', label: t.navReports, icon: <FileText className="w-4 h-4 shrink-0" /> },
        { id: 'settings', label: t.navSettings, icon: <Settings className="w-4 h-4 shrink-0" /> },
      ],
    },
  ];

  const activeTitle =
    navGroups.flatMap((g) => g.items).find((i) => i.id === activeSection)?.label || t.navDashboard;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0F172A] border-e border-slate-200 dark:border-slate-800">
      <div className="px-4 h-16 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-sky-600 text-white flex items-center justify-center shrink-0 overflow-hidden">
            {organizationLogo ? (
              <img src={organizationLogo} alt={organizationName} className="w-full h-full object-contain bg-white" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" />
            )}
          </div>
          <span className="font-semibold text-sm tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
            {organizationName}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setSidebarCollapsed(true)}
          title={language === 'ar' ? 'إخفاء القائمة الجانبية' : 'Hide Sidebar'}
          aria-label="Hide Sidebar"
          className="hidden lg:inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
        {navGroups
          .map((group) => ({
            ...group,
            items: group.items.filter((item) => {
              if (isSuperAdmin || !modulePermissions) return true;
              const access = modulePermissions[item.id];
              return access !== 'none';
            }),
          }))
          .filter((group) => group.items.length > 0)
          .map((group) => (
          <div key={group.label}>
            <div className="px-3 mb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onSelectSection(item.id);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors text-start whitespace-nowrap ${
                      isActive
                        ? 'bg-slate-900 text-white dark:bg-sky-600 dark:text-white font-medium'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 shrink-0">
        <div className="font-medium text-slate-700 dark:text-slate-300 truncate">{organizationName}</div>
        <button
          onClick={() => {
            onSelectSection('ai-subscription');
            setMobileOpen(false);
          }}
          className="mt-0.5 hover:underline text-start"
          title={aiEnabled ? t.aiActive : t.aiOff}
        >
          {aiStatusBadge}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar (collapsible) */}
      {!sidebarCollapsed && (
        <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen transition-all">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full shadow-xl">{sidebarContent}</div>
          <div className="flex-1 bg-slate-950/40" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ms-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            {sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                title={language === 'ar' ? 'إظهار القائمة الجانبية' : 'Show Sidebar'}
                aria-label="Show Sidebar"
                className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">{activeTitle}</h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={period}
              onChange={(e) => onChangePeriod(e.target.value)}
              aria-label={t.periodLabel}
              className="h-9 px-2.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            >
              {periods.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <button
              onClick={onRefresh}
              title={t.refresh}
              className="h-9 w-9 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={onToggleCurrency}
              title={language === 'ar' ? 'تبديل العملة (دينار عراقي / دولار أمريكي)' : 'Switch Currency (IQD / USD)'}
              className="h-9 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-mono font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {displayCurrency === 'IQD' ? (language === 'ar' ? 'د.ع · IQD' : 'IQD') : (language === 'ar' ? '$ · USD' : 'USD')}
            </button>

            <button
              onClick={onToggleLanguage}
              className="h-9 px-3 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {language === 'en' ? 'العربية' : 'English'}
            </button>

            <button
              onClick={onToggleTheme}
              title={t.toggleTheme}
              className="h-9 w-9 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>

            {installPrompt && (
              <button
                type="button"
                onClick={handleInstallApp}
                title={language === 'ar' ? 'تثبيت التطبيق على الحاسوب (Install App)' : 'Install App on Desktop'}
                className="h-9 px-2.5 rounded-md border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 transition-colors text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{language === 'ar' ? 'تثبيت التطبيق' : 'Install App'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              title={
                isFullscreen
                  ? language === 'ar'
                    ? 'إنهاء وضع ملء الشاشة (F11)'
                    : 'Exit Fullscreen (F11)'
                  : language === 'ar'
                  ? 'وضع التطبيق المكتبي / ملء الشاشة (F11)'
                  : 'Desktop Fullscreen Mode (F11)'
              }
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              className="h-9 w-9 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>

            <button
              onClick={() => setManualOpen(true)}
              title={language === 'ar' ? 'كتيب استخدام التطبيق (؟)' : 'User Manual (?)'}
              aria-label={language === 'ar' ? 'كتيب استخدام التطبيق' : 'Open User Manual'}
              className="h-9 w-9 inline-flex items-center justify-center rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors font-semibold"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            {onLogout && (
              <button
                onClick={onLogout}
                title={
                  language === 'ar'
                    ? `تسجيل الخروج (${currentUserName || ''})`
                    : `Logout (${currentUserName || ''})`
                }
                aria-label={language === 'ar' ? 'تسجيل الخروج' : 'Logout'}
                className="h-9 px-2.5 inline-flex items-center justify-center gap-1.5 rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors text-xs font-medium"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{language === 'ar' ? 'خروج' : 'Logout'}</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>

      <UserManualModal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        language={language}
        activeSection={activeSection}
        onNavigate={(sec) => {
          onSelectSection(sec);
          setMobileOpen(false);
        }}
      />
    </div>
  );
};
