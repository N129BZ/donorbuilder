import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { api } from '../api';

export const ResetPasswordView: React.FC<{
  token: string;
  onReturnToLogin: (prefillUsername?: string) => void;
}> = ({ token, onReturnToLogin }) => {
  const [verifying, setVerifying] = useState(true);
  const [validToken, setValidToken] = useState(false);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);

  const fieldNonce = useMemo(() => Math.random().toString(36).slice(2, 10), []);

  useEffect(() => {
    let active = true;
    setVerifying(true);
    api
      .verifyPasswordResetToken(token)
      .then((res) => {
        if (!active) return;
        setValidToken(Boolean(res.valid));
        setUsername(res.username || '');
        setDisplayName(res.display_name || res.username || '');
        setVerifying(false);
      })
      .catch(() => {
        if (!active) return;
        setValidToken(false);
        setVerifying(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanNew = newPassword.trim();
    const cleanConfirm = confirmPassword.trim();

    if (cleanNew.length < 4) {
      setError('New password must be at least 4 characters long.');
      return;
    }
    if (username !== 'admin' && cleanNew === 'password') {
      setError('Please choose a new password other than the default "password".');
      return;
    }
    if (cleanNew !== cleanConfirm) {
      setError('New password and confirmation do not match.');
      return;
    }

    setBusy(true);
    try {
      await api.resetPasswordWithToken(token, cleanNew);
      setNewPassword('');
      setConfirmPassword('');
      setCompleted(true);
    } catch (err) {
      setError((err as Error).message || 'Failed to reset password.');
    } finally {
      setBusy(false);
    }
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
              Set New Password
            </h1>
            <p className="text-xs text-slate-500">
              DonorBuilder Account Recovery
            </p>
          </div>
        </div>

        {verifying ? (
          <div className="py-6 text-center text-xs text-slate-500">
            Verifying password reset link...
          </div>
        ) : completed ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3.5 text-xs text-emerald-950 flex items-start gap-2.5 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold text-emerald-900">
                  Password updated successfully
                </div>
                <div>
                  Your password for{' '}
                  <code className="font-mono font-semibold bg-white px-1.5 py-0.5 rounded border border-emerald-200">
                    @{username}
                  </code>{' '}
                  has been reset. You can now sign in with your new password.
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onReturnToLogin(username)}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition"
            >
              Continue to Sign In
            </button>
          </div>
        ) : !validToken ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3.5 text-xs text-rose-900 flex items-start gap-2.5 leading-relaxed">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold">Reset link expired or invalid</div>
                <div>
                  This password reset link is invalid, has already been used, or has passed its
                  30-minute expiration window. Please request a new reset link from the Sign In
                  screen.
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onReturnToLogin()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              Return to Sign In
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-4"
            autoComplete="off"
            data-form-type="other"
          >
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700">
              Resetting password for <strong>{displayName}</strong> (
              <code className="font-mono font-semibold text-slate-900">@{username}</code>)
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                New Password
              </label>
              <input
                type={showPasswords ? 'text' : 'password'}
                name={`rp_new_${fieldNonce}`}
                required
                autoFocus
                minLength={4}
                autoComplete="new-password"
                data-lpignore="true"
                data-1p-ignore="true"
                placeholder="Choose a new password (min. 4 chars)..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Confirm New Password
              </label>
              <input
                type={showPasswords ? 'text' : 'password'}
                name={`rp_confirm_${fieldNonce}`}
                required
                minLength={4}
                autoComplete="new-password"
                data-lpignore="true"
                data-1p-ignore="true"
                placeholder="Re-enter your new password..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            <button
              type="button"
              onClick={() => setShowPasswords((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-700"
            >
              {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showPasswords ? 'Hide passwords' : 'Show passwords'}
            </button>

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
              <KeyRound className="w-4 h-4" />
              {busy ? 'Saving New Password...' : 'Save New Password'}
            </button>

            <button
              type="button"
              onClick={() => onReturnToLogin()}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Cancel &amp; Return to Sign In
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

