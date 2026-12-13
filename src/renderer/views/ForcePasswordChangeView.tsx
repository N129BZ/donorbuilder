import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { api } from '../api';
import type { AppUser } from '../../shared/types';

export const ForcePasswordChangeView: React.FC<{
  user: AppUser;
  onPasswordChanged: () => void;
  onLogout: () => Promise<void>;
}> = ({ user, onPasswordChanged, onLogout }) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fieldNonce = useMemo(() => Math.random().toString(36).slice(2, 10), []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanCurr = currentPassword.trim();
    const cleanNew = newPassword.trim();
    const cleanConfirm = confirmPassword.trim();

    if (cleanNew.length < 4) {
      setError('New password must be at least 4 characters long.');
      return;
    }
    if (cleanNew === 'password' || cleanNew === cleanCurr) {
      setError('Please choose a new password different from your temporary password.');
      return;
    }
    if (cleanNew !== cleanConfirm) {
      setError('New password and confirmation do not match.');
      return;
    }

    setBusy(true);
    try {
      await api.changeOwnPassword(cleanCurr, cleanNew);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onPasswordChanged();
    } catch (err) {
      setError((err as Error).message || 'Failed to update password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-lg p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <img
              src="./images/donorbuilder-icon.svg"
              alt="DonorBuilder"
              className="w-11 h-11 rounded-xl shadow-sm shrink-0"
            />
            <div>
              <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                Change Your Password
              </h1>
              <p className="text-xs text-slate-500">
                Signed in as <strong>{user.display_name}</strong> (@{user.username})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-600 hover:bg-slate-50 shrink-0"
            title="Sign Out"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>

        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-3 text-xs text-amber-950 flex items-start gap-2.5 leading-relaxed">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <strong>First-time sign-in requirement:</strong> You must replace your temporary
            password before accessing DonorBuilder.
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4"
          autoComplete="off"
          data-form-type="other"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Current Temporary Password
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              name={`fpc_curr_${fieldNonce}`}
              required
              autoFocus
              autoComplete="new-password"
              data-lpignore="true"
              data-1p-ignore="true"
              placeholder="Enter current temporary password..."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              New Password
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              name={`fpc_new_${fieldNonce}`}
              required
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
              name={`fpc_confirm_${fieldNonce}`}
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
            {busy ? 'Updating Password...' : 'Set New Password & Continue'}
          </button>
        </form>
      </div>
    </div>
  );
};
