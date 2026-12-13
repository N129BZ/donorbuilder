import React, { useState } from 'react';
import { KeyRound, Eye, EyeOff } from 'lucide-react';
import { api } from '../api';
import { Modal, inputCls, labelCls } from './ui';

export const ChangePasswordModal: React.FC<{
  open: boolean;
  username: string;
  onClose: () => void;
  onSuccess: () => void;
}> = ({ open, username, onClose, onSuccess }) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const resetForm = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowPasswords(false);
    setError('');
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (newPassword.trim().length < 4) {
      setError('New password must be at least 4 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      await api.changeOwnPassword(currentPassword, newPassword);
      resetForm();
      onSuccess();
    } catch (err) {
      setError((err as Error).message || 'Failed to update password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title="Change Password"
      subtitle={`Signed in as ${username}`}
      maxWidthClass="max-w-md"
      onClose={handleClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            {error}
          </div>
        )}

        <div>
          <label htmlFor="cp-current" className={labelCls}>
            Current Password
          </label>
          <input
            id="cp-current"
            type={showPasswords ? 'text' : 'password'}
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor="cp-new" className={labelCls}>
            New Password
          </label>
          <input
            id="cp-new"
            type={showPasswords ? 'text' : 'password'}
            autoComplete="new-password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="At least 6 characters"
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor="cp-confirm" className={labelCls}>
            Confirm New Password
          </label>
          <input
            id="cp-confirm"
            type={showPasswords ? 'text' : 'password'}
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className={inputCls}
          />
        </div>

        <button
          type="button"
          onClick={() => setShowPasswords((p) => !p)}
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-700"
        >
          {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          {showPasswords ? 'Hide passwords' : 'Show passwords'}
        </button>

        <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60"
          >
            <KeyRound className="w-4 h-4" />
            {busy ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
