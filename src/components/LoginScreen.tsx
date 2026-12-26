import React, { useState } from 'react';
import { Eye, EyeOff, Lock, LogIn, User } from 'lucide-react';
import meersonLogo from '../assets/meerson_logo_transparent.png';
import vitasLogo from '../assets/VitasLogo.jpeg';
import type { Language } from '../types';

export interface AuthUser {
  id: string;
  username: string;
  name: string;
  email: string;
  roleId: string;
  roleName: string;
  branchScope: string;
  active: boolean;
  isDeveloperSuperAdmin?: boolean;
  modulePermissions?: Record<string, 'none' | 'read' | 'write'>;
}

interface LoginScreenProps {
  language: Language;
  dark: boolean;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onLoginSuccess: (user: AuthUser) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  language,
  dark,
  onToggleLanguage,
  onToggleTheme,
  onLoginSuccess,
}) => {
  const isAr = language === 'ar';
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanUser = username.trim();
    const cleanPass = password.trim();
    if (!cleanUser) {
      setError(t('يرجى إدخال اسم المستخدم', 'Please enter username'));
      return;
    }
    if (!cleanPass) {
      setError(t('يرجى إدخال كلمة المرور', 'Please enter password'));
      return;
    }

    // Request fullscreen synchronously while the form-submit user gesture is active
    try {
      sessionStorage.setItem('meerson_auto_fs', '1');
    } catch {}
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    }

    setIsLoading(true);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanUser, password: cleanPass }),
      });
      const json = (await res.json()) as { success?: boolean; user?: AuthUser; error?: string };
      if (!res.ok || !json.success || !json.user) {
        setError(
          json.error ||
            t('اسم المستخدم أو كلمة المرور غير صحيحة.', 'Incorrect username or password.')
        );
        setIsLoading(false);
        return;
      }
      onLoginSuccess(json.user);
    } catch {
      setError(
        t('تعذر الاتصال بالخادم، يرجى المحاولة مرة أخرى.', 'Unable to reach server. Please try again.')
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className={`min-h-screen flex items-center justify-center p-4 relative overflow-hidden transition-colors ${
        dark
          ? 'bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#0f172a] text-white'
          : 'bg-slate-100 text-slate-900'
      }`}
    >
      {/* Animated Orbs with MeerSon Watermarks */}
      <div className="absolute top-16 left-8 sm:left-20 w-72 h-72 sm:w-80 sm:h-80 flex items-center justify-center pointer-events-none animate-pulse select-none">
        <div className="absolute inset-0 bg-teal-500 rounded-full blur-3xl opacity-20 dark:opacity-25" />
        <img
          src={meersonLogo}
          alt="MeerSon Watermark"
          className="relative z-0 w-44 sm:w-56 object-contain opacity-35 dark:opacity-45 filter drop-shadow-[0_0_20px_rgba(20,184,166,0.35)] dark:brightness-175 dark:contrast-125 dark:drop-shadow-[0_0_25px_rgba(45,212,191,0.45)] select-none pointer-events-none"
        />
      </div>

      <div
        className="absolute bottom-12 right-8 sm:right-20 w-80 h-80 sm:w-96 sm:h-96 flex items-center justify-center pointer-events-none animate-pulse select-none"
        style={{ animationDelay: '1s' }}
      >
        <div className="absolute inset-0 bg-teal-600 rounded-full blur-3xl opacity-20 dark:opacity-25" />
        <img
          src={meersonLogo}
          alt="MeerSon Watermark"
          className="relative z-0 w-52 sm:w-64 object-contain opacity-35 dark:opacity-45 filter drop-shadow-[0_0_20px_rgba(13,148,136,0.35)] dark:brightness-175 dark:contrast-125 dark:drop-shadow-[0_0_25px_rgba(45,212,191,0.45)] select-none pointer-events-none"
        />
      </div>

      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-teal-700 rounded-full blur-3xl opacity-15 animate-pulse pointer-events-none"
        style={{ animationDelay: '2s' }}
      />

      <div className="relative z-10 w-full max-w-md">
        {/* Language & Theme Toggle */}
        <div className="flex justify-end gap-2 mb-4 items-center">
          <button
            type="button"
            onClick={onToggleLanguage}
            className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-all ${
              dark
                ? 'bg-slate-800/50 hover:bg-slate-700/50 border-slate-700 text-slate-300'
                : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
            }`}
          >
            {isAr ? 'EN' : 'AR'}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-all ${
              dark
                ? 'bg-slate-800/50 hover:bg-slate-700/50 border-slate-700 text-slate-300'
                : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
            }`}
          >
            {dark ? '☀' : '🌙'}
          </button>
        </div>

        {/* Login Card */}
        <div
          className={`backdrop-blur-xl border rounded-3xl p-6 sm:p-8 shadow-2xl w-full max-w-md mx-auto transition-all ${
            dark
              ? 'bg-[#0a0c10] border-white/10 text-white'
              : 'bg-[#e8ebef] border-slate-300 text-slate-900'
          }`}
        >
          {/* Logo */}
          <div className="text-center mb-6">
            <div className="inline-block mb-3">
              <div className="w-20 h-20 sm:w-24 sm:h-24 mx-auto rounded-full overflow-hidden shadow-2xl shadow-teal-500/40 border-4 border-teal-500/30 backdrop-blur-sm">
                <img src={vitasLogo} alt="MeerSon Logo" className="w-full h-full object-cover" />
              </div>
            </div>
            <h1 className={`text-xl sm:text-2xl font-bold mb-1.5 ${dark ? 'text-teal-400' : 'text-slate-900'}`}>
              {t('مؤسسة ميرسون للتمويل الأصغر', 'MeerSon Microfinance')}
            </h1>
            <p className={`text-xs sm:text-sm font-semibold ${dark ? 'text-teal-500/90' : 'text-teal-700'}`}>
              {t('نظام ميرسون لإدارة المخاطر بالذكاء الاصطناعي', 'MeerSon AI Risk Management System')}
            </p>
          </div>

          <style>{`
            input.login-input-dark:-webkit-autofill,
            input.login-input-dark:-webkit-autofill:hover,
            input.login-input-dark:-webkit-autofill:focus,
            input.login-input-dark:-webkit-autofill:active {
              -webkit-box-shadow: 0 0 0px 1000px #0f172a inset !important;
              -webkit-text-fill-color: #ffffff !important;
              caret-color: #ffffff !important;
              transition: background-color 5000s ease-in-out 0s;
            }
          `}</style>

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className={`block text-xs sm:text-sm font-bold mb-1.5 ${dark ? 'text-white' : 'text-slate-900'}`}>
                {t('اسم المستخدم', 'Username')}
              </label>
              <div className="relative flex items-center">
                <User
                  className={`absolute ${isAr ? 'right-3.5' : 'left-3.5'} w-4 h-4 pointer-events-none ${
                    dark ? 'text-teal-400' : 'text-slate-500'
                  }`}
                />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t('أدخل اسم المستخدم (مثلاً admin)', 'Enter username (e.g. admin)')}
                  style={{
                    backgroundColor: dark ? '#0f172a' : '#ffffff',
                    color: dark ? '#ffffff' : '#0f172a',
                    borderColor: dark ? '#334155' : '#cbd5e1',
                  }}
                  className={`w-full ${isAr ? 'pr-11 pl-4' : 'pl-11 pr-4'} py-3 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all shadow-xs ${
                    dark ? 'placeholder-slate-400 login-input-dark' : 'placeholder-slate-400'
                  }`}
                />
              </div>
            </div>

            <div>
              <label className={`block text-xs sm:text-sm font-bold mb-1.5 ${dark ? 'text-white' : 'text-slate-900'}`}>
                {t('كلمة المرور', 'Password')}
              </label>
              <div className="relative flex items-center">
                <Lock
                  className={`absolute ${isAr ? 'right-3.5' : 'left-3.5'} w-4 h-4 pointer-events-none ${
                    dark ? 'text-teal-400' : 'text-slate-500'
                  }`}
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('أدخل كلمة المرور', 'Enter password')}
                  style={{
                    backgroundColor: dark ? '#0f172a' : '#ffffff',
                    color: dark ? '#ffffff' : '#0f172a',
                    borderColor: dark ? '#334155' : '#cbd5e1',
                  }}
                  className={`w-full ${isAr ? 'pr-11 pl-11' : 'pl-11 pr-11'} py-3 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all shadow-xs ${
                    dark ? 'placeholder-slate-400 login-input-dark' : 'placeholder-slate-400'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className={`absolute ${isAr ? 'left-3' : 'right-3'} p-1 rounded-lg text-slate-400 hover:text-teal-500 transition-colors focus:outline-none flex items-center justify-center`}
                  title={showPassword ? t('إخفاء كلمة المرور', 'Hide password') : t('إظهار كلمة المرور', 'Show password')}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-sm font-bold text-center">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-500 hover:to-teal-600 text-white font-bold text-sm transition-all shadow-lg shadow-teal-600/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                  {t('جاري تسجيل الدخول...', 'Logging in...')}
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  {t('تسجيل الدخول', 'Login')}
                </>
              )}
            </button>
          </form>

          <div className={`mt-6 text-center text-xs ${dark ? 'text-teal-400' : 'text-teal-600'}`}>
            <p>© 2026 {t('مؤسسة ميرسون للتمويل الأصغر', 'MeerSon Microfinance')}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
