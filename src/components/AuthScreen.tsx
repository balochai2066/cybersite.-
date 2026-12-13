import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  FolderLock,
  KeyRound,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { CyberSiteLogo } from './CyberSiteLogo';
import type { UserProfile } from '../types/storage';

type AuthMode = 'login' | 'register' | 'forgot';

interface AuthScreenProps {
  onAuthenticated: (token: string, user: UserProfile) => void;
  api: {
    login: (payload: { email: string; password: string }) => Promise<{ token: string; user: UserProfile }>;
    register: (payload: {
      fullName: string;
      email: string;
      password: string;
    }) => Promise<{ token: string; user: UserProfile }>;
    forgotPassword: (email: string) => Promise<{ message: string; sandboxCode?: string }>;
    resetPassword: (payload: {
      email: string;
      code: string;
      newPassword: string;
    }) => Promise<{ message: string }>;
  };
}

export function AuthScreen({ onAuthenticated, api }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Forgot / Reset flow state
  const [resetStage, setResetStage] = useState<'request' | 'confirm'>('request');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [sandboxCodeNotice, setSandboxCodeNotice] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setNotice(null);
    setResetStage('request');
    setSandboxCodeNotice(null);
  };

  const handleFillDemo = () => {
    setMode('login');
    setEmail('alex.mercer@cybersite.app');
    setPassword('CyberVault!2026');
    setError(null);
    setNotice('Demo credentials filled. Click Sign In to enter the vault.');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    try {
      setLoading(true);
      if (mode === 'login') {
        const res = await api.login({ email, password });
        onAuthenticated(res.token, res.user);
      } else if (mode === 'register') {
        const res = await api.register({ fullName, email, password });
        onAuthenticated(res.token, res.user);
      } else if (mode === 'forgot') {
        if (resetStage === 'request') {
          const res = await api.forgotPassword(email);
          setNotice(res.message);
          if (res.sandboxCode) {
            setSandboxCodeNotice(res.sandboxCode);
          }
          setResetStage('confirm');
        } else {
          const res = await api.resetPassword({
            email,
            code: resetCode,
            newPassword,
          });
          setMode('login');
          setResetStage('request');
          setResetCode('');
          setNewPassword('');
          setSandboxCodeNotice(null);
          setNotice(res.message);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#04070f] text-slate-100 flex items-stretch">
      <div className="w-full grid grid-cols-1 lg:grid-cols-12 min-h-screen">
        {/* Left architectural vault panel */}
        <div className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between p-12 overflow-hidden border-r border-slate-800/80 bg-[#070d1c]">
          <img
            src="/src/assets/images/cybersite_vault_backdrop_1797190800662.jpg"
            alt="CyberSite private digital vault architecture"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#04070f] via-[#04070f]/75 to-[#060d1f]/85"
            aria-hidden="true"
          />

          <div className="relative z-10">
            <CyberSiteLogo size="lg" showTagline />
          </div>

          <div className="relative z-10 max-w-xl space-y-8">
            <div className="space-y-4">
              <h1
                className="font-display text-4xl xl:text-5xl font-bold tracking-tight text-white leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                Your personal files, organized in a private cloud vault.
              </h1>
              <p className="text-base text-slate-300 leading-relaxed max-w-lg">
                Store documents, PDFs, high-resolution pictures, and videos inside an isolated
                workspace built for speed, clarity, and strict account ownership.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-slate-700/60">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                  <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>Private Access</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Every account is isolated with verified file access and type checks.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                  <Layers className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>Sorted Sections</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Automatic classification across Documents, PDFs, Pictures, and Videos.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                  <FolderLock className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>Instant Preview</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Inspect PDFs, photos, video streams, and text files directly in-app.
                </p>
              </div>
            </div>
          </div>

          <div className="relative z-10 text-xs text-slate-400 flex items-center gap-3">
            <span>CyberSite</span>
            <span aria-hidden="true">·</span>
            <span>Your Personal Digital Storage</span>
          </div>
        </div>

        {/* Right authentication form panel */}
        <main className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-14 bg-[#04070f]">
          <div className="w-full max-w-md mx-auto space-y-8">
            <div className="lg:hidden">
              <CyberSiteLogo size="md" showTagline />
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {mode === 'login' && 'Sign in to CyberSite'}
                {mode === 'register' && 'Create your CyberSite account'}
                {mode === 'forgot' && 'Recover account access'}
              </h2>
              <p className="text-sm text-slate-400">
                {mode === 'login' && 'Enter your credentials to open your personal digital storage.'}
                {mode === 'register' && 'Set up a private cloud workspace for your files and folders.'}
                {mode === 'forgot' &&
                  (resetStage === 'request'
                    ? 'Enter your account email to generate a 6-digit recovery code.'
                    : 'Enter the 6-digit recovery code and choose a new password.')}
              </p>
            </div>

            {/* Segmented Mode Switcher */}
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-3 gap-1 p-1 bg-[#0a1224] border border-slate-800 rounded-lg"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Register
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'forgot'}
                onClick={() => switchMode('forgot')}
                className={`py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'forgot'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Forgot Password
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="px-4 py-3 rounded-lg bg-red-950/60 border border-red-800/70 text-sm text-red-200"
              >
                {error}
              </div>
            )}

            {notice && (
              <div
                role="status"
                className="px-4 py-3 rounded-lg bg-blue-950/60 border border-blue-800/70 text-sm text-blue-100 space-y-1.5"
              >
                <p>{notice}</p>
                {sandboxCodeNotice && (
                  <p className="font-mono text-xs text-blue-300">
                    Recovery verification code: <strong className="text-white">{sandboxCodeNotice}</strong>
                  </p>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-fullname" className="block text-xs font-medium text-slate-300">
                    Full Name
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Elena Vance"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#091122] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  autoComplete="email"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#091122] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>

              {(mode === 'login' || mode === 'register') && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300">
                      Password
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        mode === 'register'
                          ? 'At least 8 chars with letters & numbers'
                          : 'Enter your password'
                      }
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      className="w-full px-3.5 py-2.5 pr-11 text-sm bg-[#091122] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-200 rounded-md"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {mode === 'forgot' && resetStage === 'confirm' && (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="reset-code" className="block text-xs font-medium text-slate-300">
                      6-Digit Verification Code
                    </label>
                    <input
                      id="reset-code"
                      type="text"
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="123456"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#091122] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="reset-new-pw" className="block text-xs font-medium text-slate-300">
                      New Password
                    </label>
                    <input
                      id="reset-new-pw"
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 8 chars with letters & numbers"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#091122] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                {loading ? (
                  <span>Please wait...</span>
                ) : (
                  <>
                    <span>
                      {mode === 'login' && 'Sign In'}
                      {mode === 'register' && 'Create Account'}
                      {mode === 'forgot' &&
                        (resetStage === 'request' ? 'Send Recovery Code' : 'Reset Password')}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            {mode === 'login' && (
              <div className="pt-4 border-t border-slate-800/80 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-300">Demo Vault Account</p>
                  <p className="text-xs text-slate-500 truncate">alex.mercer@cybersite.app</p>
                </div>
                <button
                  type="button"
                  onClick={handleFillDemo}
                  className="px-3.5 py-2 text-xs font-medium text-blue-300 bg-[#0b152a] hover:bg-[#11203d] border border-slate-700/80 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Use Demo Account</span>
                </button>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
