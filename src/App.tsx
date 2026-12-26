/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { api, setApiActorUserId, type BootstrapPayload } from './api';
import { TRANSLATIONS, type NavSection } from './i18n';
import type { AssistantContextPreset, CurrencyCode, Language, ThemeMode } from './types';
import { SplashScreen } from './components/splash/SplashScreen';
import { LoginScreen, type AuthUser } from './components/LoginScreen';
import { Layout } from './components/Layout';
import { ExecutiveDashboard } from './components/ExecutiveDashboard';
import { RiskRegisterView } from './components/RiskRegisterView';
import { HeatMapView } from './components/HeatMapView';
import { CreditRiskView } from './components/CreditRiskView';
import { ExternalImportView } from './components/ExternalImportView';
import { OperationsView } from './components/OperationsView';
import { GovernanceView } from './components/GovernanceView';
import { AiAssistantView } from './components/AiAssistantView';
import { AiSubscriptionView } from './components/AiSubscriptionView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => {
    try {
      const raw = localStorage.getItem('meerson_risk_auth');
      if (raw) {
        const parsed = JSON.parse(raw) as AuthUser;
        if (parsed?.id) {
          setApiActorUserId(parsed.id);
          return parsed;
        }
      }
    } catch {}
    return null;
  });
  const [section, setSection] = useState<NavSection>('dashboard');
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem('meerson_lang');
    return saved === 'ar' ? 'ar' : 'en';
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('meerson_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [displayCurrency, setDisplayCurrency] = useState<CurrencyCode>(() => {
    const saved = localStorage.getItem('meerson_currency');
    return saved === 'USD' ? 'USD' : 'IQD';
  });
  const [period, setPeriod] = useState<string | undefined>(undefined);
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assistantPreset, setAssistantPreset] = useState<AssistantContextPreset | null>(null);

  const openAssistantWithContext = useCallback((preset: AssistantContextPreset) => {
    setAssistantPreset(preset);
    setSection('ai');
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem('meerson_lang', language);
  }, [language]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('meerson_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('meerson_currency', displayCurrency);
  }, [displayCurrency]);

  const loadData = useCallback(async (targetPeriod?: string) => {
    setError(null);
    try {
      const payload = await api.bootstrap(targetPeriod);
      setData(payload);
      setPeriod(payload.period);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach backend API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authUser) {
      loadData();
    }
  }, [authUser, loadData]);

  const handleLoginSuccess = useCallback((user: AuthUser) => {
    setApiActorUserId(user.id);
    localStorage.setItem('meerson_risk_auth', JSON.stringify(user));
    setAuthUser(user);
    setLoading(true);
  }, []);

  const handleLogout = useCallback(() => {
    localStorage.removeItem('meerson_risk_auth');
    setApiActorUserId('');
    setAuthUser(null);
    setData(null);
  }, []);

  const t = TRANSLATIONS[language];

  if (showSplash) {
    return <SplashScreen onFinish={() => setShowSplash(false)} />;
  }

  if (!authUser) {
    return (
      <LoginScreen
        language={language}
        dark={theme === 'dark'}
        onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'ar' : 'en'))}
        onToggleTheme={() => setTheme((m) => (m === 'light' ? 'dark' : 'light'))}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120] text-slate-600 dark:text-slate-300 text-sm">
        {t.loading}
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#F8FAFC] dark:bg-[#0B1120] p-6 text-center">
        <p className="text-sm text-red-600 dark:text-red-400">{error || 'Unable to load workspace data.'}</p>
        <button
          onClick={() => {
            setLoading(true);
            loadData(period);
          }}
          className="h-9 px-4 rounded-md bg-slate-900 dark:bg-sky-600 text-white text-xs font-medium"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <Layout
      activeSection={section}
      onSelectSection={setSection}
      language={language}
      onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'ar' : 'en'))}
      theme={theme}
      onToggleTheme={() => setTheme((m) => (m === 'light' ? 'dark' : 'light'))}
      period={data.period}
      periods={data.periods}
      onChangePeriod={(p) => loadData(p)}
      aiEnabled={data.aiSubscription.aiEnabled && data.aiSubscription.operatingMode !== 'disabled'}
      aiStatusBadge={data.aiStatusBadge}
      onRefresh={() => loadData(period)}
      organizationName={data.settings.name || (language === 'ar' ? data.settings.nameAr : data.settings.name)}
      organizationLogo={data.settings.logoDataUrl}
      displayCurrency={displayCurrency}
      onToggleCurrency={() => setDisplayCurrency((c) => (c === 'IQD' ? 'USD' : 'IQD'))}
      currentUserName={authUser.name}
      onLogout={handleLogout}
      modulePermissions={authUser.modulePermissions}
      isSuperAdmin={Boolean(authUser.isDeveloperSuperAdmin || authUser.roleId === 'R-SUPER')}
    >
      {section === 'dashboard' && <ExecutiveDashboard data={data} language={language} onNavigate={setSection} onAskAi={openAssistantWithContext} displayCurrency={displayCurrency} />}
      {section === 'risks' && <RiskRegisterView data={data} language={language} onRefresh={() => loadData(period)} onAskAi={openAssistantWithContext} />}
      {section === 'heatmap' && <HeatMapView data={data} language={language} onAskAi={openAssistantWithContext} />}
      {section === 'credit' && <CreditRiskView data={data} language={language} onAskAi={openAssistantWithContext} displayCurrency={displayCurrency} />}
      {section === 'external-import' && <ExternalImportView data={data} language={language} onRefresh={() => loadData(period)} onAskAi={openAssistantWithContext} />}
      {section === 'operations' && <OperationsView data={data} language={language} onRefresh={() => loadData(period)} onAskAi={openAssistantWithContext} displayCurrency={displayCurrency} />}
      {section === 'governance' && <GovernanceView data={data} language={language} onRefresh={() => loadData(period)} onAskAi={openAssistantWithContext} />}
      {section === 'ai' && (
        <AiAssistantView
          data={data}
          language={language}
          onRefresh={() => loadData(period)}
          onNavigate={setSection}
          contextPreset={assistantPreset}
          onClearPreset={() => setAssistantPreset(null)}
        />
      )}
      {section === 'ai-subscription' && <AiSubscriptionView data={data} language={language} onRefresh={() => loadData(period)} />}
      {section === 'reports' && <ReportsView data={data} language={language} onAskAi={openAssistantWithContext} displayCurrency={displayCurrency} />}
      {section === 'settings' && <SettingsView data={data} language={language} currentUserId={authUser.id} onRefresh={() => loadData(period)} onAskAi={openAssistantWithContext} />}
    </Layout>
  );
}
