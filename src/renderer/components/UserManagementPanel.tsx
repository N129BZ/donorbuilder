import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  UserPlus,
  KeyRound,
  Trash2,
  Shield,
  UserCheck,
  UserX,
} from 'lucide-react';
import type { AuthUser, UserRole } from '../../shared/types';
import { api } from '../api';
import { ConfirmModal, Modal, inputCls, labelCls } from './ui';

export const UserManagementPanel: React.FC<{
  currentUser: AuthUser;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ currentUser, onNotify }) => {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);

  // Create User Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('staff');
  const [newPassword, setNewPassword] = useState('');
  const [createBusy, setCreateBusy] = useState(false);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<AuthUser | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  // Delete Confirm Modal
  const [deleteTarget, setDeleteTarget] = useState<AuthUser | null>(null);

  const loadUsers = useCallback(async () => {
    try {
      const list = await api.listUsers();
      setUsers(list);
    } catch (err) {
      onNotify('error', (err as Error).message || 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createBusy) return;
    setCreateBusy(true);
    try {
      const created = await api.createUser({
        username: newUsername,
        display_name: newDisplayName,
        email: newEmail,
        role: newRole,
        password: newPassword,
      });
      onNotify('success', `Created user "${created.username}".`);
      setCreateOpen(false);
      setNewUsername('');
      setNewDisplayName('');
      setNewEmail('');
      setNewRole('staff');
      setNewPassword('');
      await loadUsers();
    } catch (err) {
      onNotify('error', (err as Error).message || 'Failed to create user.');
    } finally {
      setCreateBusy(false);
    }
  };

  const handleToggleActive = async (u: AuthUser) => {
    try {
      await api.updateUser(u.id, { is_active: !u.is_active });
      onNotify(
        'success',
        `${u.username} is now ${!u.is_active ? 'active' : 'inactive'}.`
      );
      await loadUsers();
    } catch (err) {
      onNotify('error', (err as Error).message);
    }
  };

  const handleToggleRole = async (u: AuthUser) => {
    const nextRole: UserRole = u.role === 'admin' ? 'staff' : 'admin';
    try {
      await api.updateUser(u.id, { role: nextRole });
      onNotify('success', `Updated ${u.username} role to ${nextRole}.`);
      await loadUsers();
    } catch (err) {
      onNotify('error', (err as Error).message);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || resetBusy) return;
    setResetBusy(true);
    try {
      await api.resetUserPassword(resetTarget.id, resetPassword);
      onNotify('success', `Password reset for "${resetTarget.username}".`);
      setResetTarget(null);
      setResetPassword('');
    } catch (err) {
      onNotify('error', (err as Error).message);
    } finally {
      setResetBusy(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteUser(deleteTarget.id);
      onNotify('success', `Deleted user "${deleteTarget.username}".`);
      setDeleteTarget(null);
      await loadUsers();
    } catch (err) {
      onNotify('error', (err as Error).message);
    }
  };

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">User Accounts &amp; Access</h2>
            <p className="text-xs text-slate-500">
              Manage login accounts, roles, and passwords for your team.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition"
        >
          <UserPlus className="w-4 h-4" />
          Add User
        </button>
      </div>

      {loading ? (
        <div className="text-xs text-slate-500 py-4">Loading user accounts...</div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="px-3.5 py-2.5">User</th>
                <th className="px-3.5 py-2.5">Role</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5">Last Login</th>
                <th className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const isSelf = u.id === currentUser.id;
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-3.5 py-2.5">
                      <div className="font-semibold text-slate-900">
                        {u.display_name || u.username}{' '}
                        {isSelf && (
                          <span className="ml-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            You
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        @{u.username}
                        {u.email ? ` • ${u.email}` : ''}
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          u.role === 'admin'
                            ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        <Shield className="w-3 h-3" />
                        {u.role === 'admin' ? 'Admin' : 'Staff'}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          u.is_active
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {u.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-500">
                      {u.last_login_at ? u.last_login_at : 'Never'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setResetPassword('');
                          }}
                          title="Reset Password"
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                        {!isSelf && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleRole(u)}
                              title={
                                u.role === 'admin' ? 'Change to Staff' : 'Promote to Admin'
                              }
                              className="px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                            >
                              {u.role === 'admin' ? 'Make Staff' : 'Make Admin'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(u)}
                              title={u.is_active ? 'Deactivate User' : 'Activate User'}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                            >
                              {u.is_active ? (
                                <UserX className="w-3.5 h-3.5 text-amber-600" />
                              ) : (
                                <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(u)}
                              title="Delete User"
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create User Modal */}
      <Modal
        open={createOpen}
        title="Add User Account"
        subtitle="Create a login account for a team member"
        maxWidthClass="max-w-md"
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <label htmlFor="new-user-username" className={labelCls}>
              Username *
            </label>
            <input
              id="new-user-username"
              type="text"
              required
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="e.g. jsmith"
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="new-user-display" className={labelCls}>
              Display Name
            </label>
            <input
              id="new-user-display"
              type="text"
              value={newDisplayName}
              onChange={(e) => setNewDisplayName(e.target.value)}
              placeholder="e.g. Jane Smith"
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="new-user-email" className={labelCls}>
              Email
            </label>
            <input
              id="new-user-email"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="jane@organization.org"
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="new-user-role" className={labelCls}>
              Role
            </label>
            <select
              id="new-user-role"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value === 'admin' ? 'admin' : 'staff')}
              className={inputCls}
            >
              <option value="staff">Staff (Standard Access)</option>
              <option value="admin">Admin (Full + User Management)</option>
            </select>
          </div>
          <div>
            <label htmlFor="new-user-password" className={labelCls}>
              Initial Password *
            </label>
            <input
              id="new-user-password"
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 6 characters"
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createBusy}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60"
            >
              {createBusy ? 'Creating...' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        title="Reset User Password"
        subtitle={resetTarget ? `Set a new password for @${resetTarget.username}` : ''}
        maxWidthClass="max-w-md"
        onClose={() => setResetTarget(null)}
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div>
            <label htmlFor="reset-user-password" className={labelCls}>
              New Password *
            </label>
            <input
              id="reset-user-password"
              type="password"
              required
              autoFocus
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
              placeholder="At least 6 characters"
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setResetTarget(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={resetBusy}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60"
            >
              {resetBusy ? 'Resetting...' : 'Reset Password'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete User Confirmation */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete User Account"
        message={
          deleteTarget
            ? `Are you sure you want to permanently delete user "@${deleteTarget.username}"? Their active sessions will be terminated immediately.`
            : ''
        }
        confirmLabel="Delete User"
        danger
        onConfirm={handleDeleteUser}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
};
