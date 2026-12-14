import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  Mail,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api';
import type { AdminStatus, AppUser } from '../../shared/types';

export const LoginView: React.FC<{
  adminStatus: AdminStatus;
  initialUsername?: string;
  onLoginSuccess: (user: AppUser) => void;
}> = ({ adminStatus, initialUsername = '', onLoginSuccess }) => {
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Forgot-password mode state
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccessMessage, setForgotSuccessMessage] = useState('');

  // Keep inputs readOnly during initial browser mount autofill pass so saved browser credentials are never injected
  const [inputsUnlocked, setInputsUnlocked] = useState(false);
  const fieldNonce = useMemo(() => Math.random().toString(36).slice(2, 10), []);

  useEffect(() => {
    setUsername(initialUsername);
    setPassword('');
    const timer = setTimeout(() => {
      setInputsUnlocked(true);
    }, 120);
    return () => clearTimeout(timer);
  }, [initialUsername]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await api.login(username, password);
      if (!user) {
        setError('Invalid username or password, or account is disabled.');
        return;
      }
      setUsername('');
      setPassword('');
      onLoginSuccess(user);
    } catch (err) {
      setError((err as Error).message || 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotSuccessMessage('');
    const cleanEmail = recoveryEmail.trim();
    if (!cleanEmail) {
      setForgotError('Please enter your email address.');
      return;
    }
    setForgotBusy(true);
    try {
      const res = await api.requestPasswordReset(cleanEmail);
      setForgotSuccessMessage(
        res.message ||
          'If an active account is associated with that email address, a password reset link has been sent.'
      );
    } catch (err) {
      setForgotError((err as Error).message || 'Failed to request password reset.');
    } finally {
      setForgotBusy(false);
    }
  };

  const switchToLogin = () => {
    setMode('login');
    setForgotError('');
    setForgotSuccessMessage('');
    setError('');
  };

  const switchToForgot = () => {
    setMode('forgot');
    setError('');
    setForgotError('');
    setForgotSuccessMessage('');
  };

  return (
    <div className="min-h-dvh w-full bg-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-lg p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3.5">
          <img
            src="./images/donorbuilder-icon.svg"
            alt="DonorBuilder"
            className="w-11 h-11 rounded-xl shadow-sm shrink-0"
          />
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              DonorBuilder
            </h1>
            <p className="text-xs text-slate-500">
              {mode === 'login'
                ? "Sign in to access your organization's records"
                : 'Reset your password via recovery email'}
            </p>
          </div>
        </div>

        {mode === 'login' ? (
          <>
            {adminStatus.usingDefaultPassphrase && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-950 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  Default administrator account: username{' '}
                  <code className="font-mono font-bold bg-white px-1.5 py-0.5 rounded border border-amber-300">
                    admin
                  </code>{' '}
                  / password{' '}
                  <code className="font-mono font-bold bg-white px-1.5 py-0.5 rounded border border-amber-300">
                    admin
                  </code>
                </div>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="space-y-4"
              autoComplete="off"
              data-form-type="other"
            >
              {/* Hidden decoy fields absorb aggressive browser password-manager autofill on page load */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  width: 0,
                  height: 0,
                  overflow: 'hidden',
                  opacity: 0,
                  pointerEvents: 'none',
                }}
              >
                <input type="text" name="decoy_username" tabIndex={-1} autoComplete="off" />
                <input type="password" name="decoy_password" tabIndex={-1} autoComplete="off" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  name={`db_user_${fieldNonce}`}
                  required
                  autoFocus={!initialUsername}
                  readOnly={!inputsUnlocked}
                  onMouseDown={() => setInputsUnlocked(true)}
                  onKeyDown={() => setInputsUnlocked(true)}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  placeholder="Enter username..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-600">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={switchToForgot}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name={`db_pass_${fieldNonce}`}
                    required
                    autoFocus={Boolean(initialUsername)}
                    readOnly={!inputsUnlocked}
                    onMouseDown={() => setInputsUnlocked(true)}
                    onKeyDown={() => setInputsUnlocked(true)}
                    autoComplete="new-password"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-form-type="other"
                    placeholder="Enter password..."
                    className="w-full px-3 py-2 pr-10 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-medium flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 transition"
              >
                <LogIn className="w-4 h-4" />
                {busy ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          </>
        ) : (
          <div className="space-y-4">
            {adminStatus.passwordResetEnabled === false && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-3 text-xs text-amber-950 flex items-start gap-2.5 leading-relaxed">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <strong>Email delivery not configured yet:</strong> Ask an administrator to
                  configure Outbound Email (SMTP) in the Admin Console, or reset your password
                  directly under User Accounts.
                </div>
              </div>
            )}

            {forgotSuccessMessage ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3.5 text-xs text-emerald-950 flex items-start gap-2.5 leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-semibold text-emerald-900">Check your inbox</div>
                    <div>{forgotSuccessMessage}</div>
                    <div className="text-emerald-800/80">
                      The email includes your login username and a single-use reset link valid for
                      30 minutes.
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={switchToLogin}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to Sign In
                </button>
              </div>
            ) : (
              <form onSubmit={handleForgotSubmit} className="space-y-4" autoComplete="off">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Enter the recovery email address associated with your DonorBuilder account. We&apos;ll
                  send you a single-use link to set a new password.
                </p>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      autoFocus
                      placeholder="you@yourdomain.org"
                      className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      value={recoveryEmail}
                      onChange={(e) => setRecoveryEmail(e.target.value)}
                    />
                  </div>
                </div>

                {forgotError && (
                  <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-medium flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>{forgotError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={forgotBusy || adminStatus.passwordResetEnabled === false}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 transition"
                >
                  <Send className="w-4 h-4" />
                  {forgotBusy ? 'Sending Reset Link...' : 'Send Reset Link'}
                </button>

                <button
                  type="button"
                  onClick={switchToLogin}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Sign In
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
