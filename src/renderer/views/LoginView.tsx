import React, { useState } from 'react';
import { Lock, User, Eye, EyeOff, ShieldCheck, LogIn, UserPlus } from 'lucide-react';
import type { AuthUser } from '../../shared/types';
import { api } from '../api';
import { inputCls, labelCls } from '../components/ui';

export const LoginView: React.FC<{
  needsSetup: boolean;
  onAuthenticated: (user: AuthUser) => void;
}> = ({ needsSetup, onAuthenticated }) => {
  const [username, setUsername] = useState(needsSetup ? 'admin' : '');
  const [displayName, setDisplayName] = useState(needsSetup ? 'Administrator' : '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (needsSetup) {
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setBusy(true);
    try {
      if (needsSetup) {
        const res = await api.setupInitialAdmin({
          username,
          password,
          display_name: displayName,
          email,
        });
        onAuthenticated(res.user);
      } else {
        const res = await api.login(username, password);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError((err as Error).message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-screen bg-slate-900 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-slate-900 px-7 py-6 text-white flex items-center gap-3.5 border-b border-slate-800">
          <img
            src="./images/donorbuilder-icon.svg"
            alt="DonorBuilder"
            className="w-11 h-11 rounded-xl shadow-md shrink-0"
          />
          <div>
            <h1 className="text-lg font-bold tracking-tight">DonorBuilder Web</h1>
            <p className="text-xs text-emerald-400 font-medium">
              {needsSetup
                ? 'First-Time Administrator Setup'
                : 'Non-Profit Donor & Grant Management'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-7 space-y-4">
          {needsSetup ? (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-900 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <strong>Create your first administrator account.</strong> No user accounts exist
                yet. You can add additional staff or admin accounts later from the Admin Console.
              </div>
            </div>
          ) : (
            <div className="text-sm text-slate-600">
              Sign in with your username and password to access your organization&apos;s workspace.
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              {error}
            </div>
          )}

          <div>
            <label htmlFor="login-username" className={labelCls}>
              Username
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                autoFocus
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={needsSetup ? 'e.g. admin' : 'Enter your username'}
                className={`${inputCls} pl-9`}
              />
            </div>
          </div>

          {needsSetup && (
            <>
              <div>
                <label htmlFor="setup-display-name" className={labelCls}>
                  Display Name
                </label>
                <input
                  id="setup-display-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Jane Doe"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="setup-email" className={labelCls}>
                  Email <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  id="setup-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@organization.org"
                  className={inputCls}
                />
              </div>
            </>
          )}

          <div>
            <label htmlFor="login-password" className={labelCls}>
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={needsSetup ? 'At least 6 characters' : 'Enter your password'}
                className={`${inputCls} pl-9 pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {needsSetup && (
            <div>
              <label htmlFor="setup-confirm-password" className={labelCls}>
                Confirm Password
              </label>
              <input
                id="setup-confirm-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className={inputCls}
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 transition shadow-sm cursor-pointer"
          >
            {needsSetup ? (
              <>
                <UserPlus className="w-4 h-4" />
                {busy ? 'Creating Account...' : 'Create Administrator & Sign In'}
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" />
                {busy ? 'Signing In...' : 'Sign In'}
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
