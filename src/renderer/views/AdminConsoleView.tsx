import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldAlert,
  KeyRound,
  HardDriveDownload,
  HardDriveUpload,
  FileJson,
  Sparkles,
  RotateCcw,
  CheckCircle2,
  Eye,
  EyeOff,
  Upload,
  Download,
  Trash2,
  FileSpreadsheet,
  Building2,
  Users,
  UserPlus,
  ShieldCheck,
  Save,
  Lock,
  Mail,
  Send,
  Globe,
} from 'lucide-react';
import type {
  AdminStatus,
  AppUser,
  OrgSettings,
  SmtpSettings,
  UserRole,
} from '../../shared/types';
import type { AppInfo } from '../api';
import { api } from '../api';
import { ConfirmModal, inputCls, labelCls } from '../components/ui';

export const AdminConsoleView: React.FC<{
  currentUser: AppUser;
  adminStatus: AdminStatus;
  appInfo: AppInfo | null;
  org: OrgSettings;
  highlightZeroOut?: boolean;
  onUpdateOrg: (updated: Partial<OrgSettings>) => Promise<void>;
  onBackupDb: () => Promise<void>;
  onExportJsonArchive: () => Promise<void>;
  onImportDonorsCsv: () => Promise<void>;
  onExportDonorsCsv: () => Promise<void>;
  onImportCommunityCsv: () => Promise<void>;
  onExportCommunityCsv: () => Promise<void>;
  onOpenCsvMapper?: () => void;
  onOpenOrganizationSettings: () => void;
  onOpenAnonymousDonorCodes: () => void;
  onAfterZeroOut: () => Promise<void>;
  onAfterRestoreOrSeed: () => Promise<void>;
  onRefreshAdminStatus: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({
  currentUser,
  adminStatus,
  appInfo,
  org,
  highlightZeroOut,
  onUpdateOrg,
  onBackupDb,
  onExportJsonArchive,
  onImportDonorsCsv,
  onExportDonorsCsv,
  onImportCommunityCsv,
  onExportCommunityCsv,
  onOpenCsvMapper,
  onOpenOrganizationSettings,
  onOpenAnonymousDonorCodes,
  onAfterZeroOut,
  onAfterRestoreOrSeed,
  onRefreshAdminStatus,
  onNotify,
}) => {
    const activeCommunityTitle =
      (org.community_directory_title || '').trim() || 'Community Directory';
    const [communityTitleInput, setCommunityTitleInput] = useState<string>(activeCommunityTitle);
    const [communityTitleBusy, setCommunityTitleBusy] = useState(false);

    useEffect(() => {
      setCommunityTitleInput(activeCommunityTitle);
    }, [activeCommunityTitle]);

    const handleSaveCommunityTitle = async (nextRaw: string) => {
      const cleaned = nextRaw.trim() || 'Community Directory';
      setCommunityTitleBusy(true);
      try {
        await onUpdateOrg({ community_directory_title: cleaned });
        setCommunityTitleInput(cleaned);
        onNotify('success', `Directory title updated to "${cleaned}"`);
      } catch (err) {
        onNotify('error', (err as Error).message);
      } finally {
        setCommunityTitleBusy(false);
      }
    };
    // Zero-Out Confirmation State
    const [zeroOutConfirmText, setZeroOutConfirmText] = useState('');
    const [zeroOutPassConfirm, setZeroOutPassConfirm] = useState('');
    const [resetPassphraseToo, setResetPassphraseToo] = useState(false);
    const [zeroOutBusy, setZeroOutBusy] = useState(false);

    // Change Password State
    const [currentPassword, setCurrentPassword] = useState('');
    const [nextPassphrase, setNextPassphrase] = useState('');
    const [nextPassphraseConfirm, setNextPassphraseConfirm] = useState('');
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [passwordBusy, setPasswordBusy] = useState(false);

    // User Management State
    const [users, setUsers] = useState<AppUser[]>([]);
    const [newUsername, setNewUsername] = useState('');
    const [newDisplayName, setNewDisplayName] = useState('');
    const [newUserEmail, setNewUserEmail] = useState('');
    const [newUserPassword, setNewUserPassword] = useState('password');
    const [newUserRole, setNewUserRole] = useState<UserRole>('user');
    const [userBusy, setUserBusy] = useState(false);
    const [resetPwTarget, setResetPwTarget] = useState<string | null>(null);
    const [resetPwValue, setResetPwValue] = useState('');
    const [editEmailTarget, setEditEmailTarget] = useState<string | null>(null);
    const [editEmailValue, setEditEmailValue] = useState('');
    const [deleteUserTarget, setDeleteUserTarget] = useState<AppUser | null>(null);
    const [deleteUserBusy, setDeleteUserBusy] = useState(false);

    // Outbound Email / SMTP Settings State
    const [smtpLoaded, setSmtpLoaded] = useState(false);
    const [smtpEnabled, setSmtpEnabled] = useState(false);
    const [smtpHost, setSmtpHost] = useState('');
    const [smtpPort, setSmtpPort] = useState('587');
    const [smtpSecure, setSmtpSecure] = useState(false);
    const [smtpUser, setSmtpUser] = useState('');
    const [smtpPass, setSmtpPass] = useState('');
    const [smtpHasStoredPass, setSmtpHasStoredPass] = useState(false);
    const [smtpClearPass, setSmtpClearPass] = useState(false);
    const [showSmtpPass, setShowSmtpPass] = useState(false);
    const [smtpFromEmail, setSmtpFromEmail] = useState('');
    const [smtpFromName, setSmtpFromName] = useState('');
    const [smtpAppBaseUrl, setSmtpAppBaseUrl] = useState('');
    const [smtpBusy, setSmtpBusy] = useState(false);
    const [testEmailTo, setTestEmailTo] = useState('');
    const [testEmailBusy, setTestEmailBusy] = useState(false);
    const [smtpFeedback, setSmtpFeedback] = useState<{
      type: 'success' | 'error';
      message: string;
    } | null>(null);

    const applySmtpToForm = (cfg: SmtpSettings) => {
      setSmtpEnabled(cfg.enabled);
      setSmtpHost(cfg.smtp_host);
      setSmtpPort(String(cfg.smtp_port || 587));
      setSmtpSecure(Boolean(cfg.smtp_secure));
      setSmtpUser(cfg.smtp_user);
      setSmtpHasStoredPass(Boolean(cfg.has_password));
      setSmtpPass('');
      setSmtpClearPass(false);
      setSmtpFromEmail(cfg.smtp_from_email);
      setSmtpFromName(cfg.smtp_from_name);
      setSmtpAppBaseUrl(cfg.app_base_url);
      setTestEmailTo((prev) => prev || currentUser.email || cfg.smtp_from_email || '');
      setSmtpLoaded(true);
    };

    const refreshUsers = async () => {
      try {
        const list = await api.listUsers();
        setUsers(list);
      } catch (err) {
        onNotify('error', (err as Error).message);
      }
    };

    const refreshSmtpSettings = async () => {
      try {
        const cfg = await api.getSmtpSettings();
        applySmtpToForm(cfg);
      } catch (err) {
        onNotify('error', (err as Error).message);
      }
    };

    useEffect(() => {
      refreshUsers();
      refreshSmtpSettings();
    }, []);

    // Independent Partial Zero-Out State (Donors vs. Community)
    const [confirmPartialZeroOut, setConfirmPartialZeroOut] = useState<
      'donors' | 'community' | null
    >(null);
    const [partialZeroOutBusy, setPartialZeroOutBusy] = useState(false);

    const zeroOutSectionRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
      if (highlightZeroOut && zeroOutSectionRef.current) {
        zeroOutSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, [highlightZeroOut]);

    const handleConfirmPartialZeroOut = async () => {
      if (!confirmPartialZeroOut || partialZeroOutBusy) return;
      const target = confirmPartialZeroOut;
      setPartialZeroOutBusy(true);
      try {
        if (target === 'donors') {
          const res = await api.zeroOutDonorData('');
          setConfirmPartialZeroOut(null);
          await onAfterRestoreOrSeed();
          onNotify(
            'success',
            `Zeroed out donor data (${res.deletedDonors} donor(s) and ${res.deletedDonations} donation(s) removed).`
          );
        } else {
          const res = await api.zeroOutCommunityData('');
          setConfirmPartialZeroOut(null);
          await onAfterRestoreOrSeed();
          onNotify(
            'success',
            `Zeroed out community data (${res.deletedCommunityContacts} community contact(s) removed).`
          );
        }
      } catch (err) {
        onNotify('error', (err as Error).message);
      } finally {
        setPartialZeroOutBusy(false);
      }
    };

    const isMasterAdmin = currentUser.username === 'admin';

    const handleExecuteZeroOut = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!isMasterAdmin) {
        onNotify('error', 'Only the master admin account (@admin) can zero out the application.');
        return;
      }
      if (zeroOutConfirmText.trim().toUpperCase() !== 'ZERO OUT') {
        onNotify('error', 'Please type ZERO OUT in all caps to confirm.');
        return;
      }
      setZeroOutBusy(true);
      try {
        await api.zeroOutForNewOrganization(zeroOutPassConfirm, resetPassphraseToo);
        setZeroOutConfirmText('');
        setZeroOutPassConfirm('');
        onNotify(
          'success',
          'Database completely zeroed out. Ready for new organization setup or import.'
        );
        await onAfterZeroOut();
      } catch (err) {
        onNotify('error', (err as Error).message);
      } finally {
        setZeroOutBusy(false);
      }
    };

    const handleChangePassphrase = async (e: React.FormEvent) => {
      e.preventDefault();
      if (passwordBusy) return;
      if (nextPassphrase.trim().length < 4) {
        onNotify('error', 'New password must be at least 4 characters.');
        return;
      }
      if (nextPassphrase !== nextPassphraseConfirm) {
        onNotify('error', 'New password confirmation does not match.');
        return;
      }
      setPasswordBusy(true);
      document.body.classList.add('app-busy');
      try {
        await api.changeOwnPassword(currentPassword, nextPassphrase.trim());
        setCurrentPassword('');
        setNextPassphrase('');
        setNextPassphraseConfirm('');
        await onRefreshAdminStatus();
        onNotify('success', 'Password updated');
      } catch (err) {
        onNotify('error', (err as Error).message);
      } finally {
        setPasswordBusy(false);
        document.body.classList.remove('app-busy');
      }
    };

    return (
      <div className="max-w-4xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 text-white rounded-xl p-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-300">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold">Administrator Console</h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-500/20 text-emerald-300">
                  Admin Access
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Signed in as {currentUser.display_name} (@{currentUser.username})
              </p>
            </div>
          </div>
        </div>

        {/* Organization & Tax Receipt Settings (Admin Protected) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-600" />
              Organization &amp; Tax Receipt Settings
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Edit organization legal name, EIN, return mailing address, signatory, and IRS 501(c)(3) acknowledgment letter templates.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenOrganizationSettings}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 shadow-xs shrink-0"
          >
            <Building2 className="w-4 h-4" />
            Edit Organization Settings...
          </button>
        </div>

        {/* Custom Community Directory Title (Admin Protected) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSaveCommunityTitle(communityTitleInput);
          }}
          className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3"
        >
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-600" />
              Custom Community Directory Title
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Customize the title displayed in the left-hand menu, directory page header, and mailing/import lists (for example: <em>Chamber Directory</em>, <em>Outreach Contacts</em>, or <em>Partner Directory</em>).
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="flex-1 min-w-[14rem]">
              <label htmlFor="admin-community-dir-title" className={labelCls}>
                Directory Display Title
              </label>
              <input
                id="admin-community-dir-title"
                type="text"
                maxLength={60}
                value={communityTitleInput}
                onChange={(e) => setCommunityTitleInput(e.target.value)}
                placeholder="Community Directory"
                className={inputCls}
              />
            </div>
            <button
              type="submit"
              disabled={
                communityTitleBusy ||
                (communityTitleInput.trim() || 'Community Directory') === activeCommunityTitle
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-45 shadow-xs transition"
            >
              <Save className="w-3.5 h-3.5" />
              {communityTitleBusy ? 'Saving...' : 'Save Title'}
            </button>
            <button
              type="button"
              disabled={communityTitleBusy || activeCommunityTitle === 'Community Directory'}
              onClick={() => handleSaveCommunityTitle('Community Directory')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 disabled:opacity-45 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to Default
            </button>
          </div>
        </form>

        {/* Confidential Anonymous Donor Code Directory (Admin Protected) */}
        <div
          data-testid="admin-section-anonymous-codes"
          className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-wrap items-center justify-between gap-4"
        >
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600" />
              Confidential Anonymous Donor Code Directory (Admin Only)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Map confidential donor names, contact details, and mailing addresses to anonymous ledger codes while showing only the anonymous code in the Donors Directory.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAnonymousDonorCodes}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 shadow-xs shrink-0"
          >
            <Lock className="w-4 h-4" />
            Open Anonymous Donor Code Directory...
          </button>
        </div>

        {/* Donor & Community Data CSV Import, Export & Independent Zero-Out (Admin Protected) */}
        <div
          data-testid="admin-section-csv-import-export"
          className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-2.5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Donor Data CSV Import &amp; Export (Admin Protected)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Bulk-import (with interactive CSV-to-database field mapping), export, or independently zero out Donor Directory records or Community Directory contacts without affecting the rest of the database.
              </p>
            </div>
            {onOpenCsvMapper && (
              <button
                type="button"
                onClick={onOpenCsvMapper}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Open CSV Field Mapper...
              </button>
            )}
          </div>

          {/* Donor Data Sub-Panel */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  Donor Data
                </h3>
                <p className="text-xs text-slate-500">
                  Current:{' '}
                  {appInfo
                    ? `${appInfo.counts.donors} donor(s), ${appInfo.counts.donations} donation(s)`
                    : 'Loaded'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onImportDonorsCsv}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                >
                  <Upload className="w-4 h-4" />
                  Import Donors CSV...
                </button>
                <button
                  type="button"
                  onClick={onExportDonorsCsv}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  <Download className="w-4 h-4" />
                  Export Donors CSV...
                </button>
              </div>
              <button
                type="button"
                onClick={() => setConfirmPartialZeroOut('donors')}
                disabled={partialZeroOutBusy}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-100 disabled:opacity-40 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Zero Out Donor Data...
              </button>
            </div>
          </div>

          {/* Community Data Sub-Panel */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  {activeCommunityTitle} Data
                </h3>
                <p className="text-xs text-slate-500">
                  Current:{' '}
                  {appInfo
                    ? `${appInfo.counts.communityContacts} community contact(s)`
                    : 'Loaded'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onImportCommunityCsv}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                >
                  <Upload className="w-4 h-4" />
                  Import Community CSV...
                </button>
                <button
                  type="button"
                  onClick={onExportCommunityCsv}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  <Download className="w-4 h-4" />
                  Export Community CSV...
                </button>
              </div>
              <button
                type="button"
                onClick={() => setConfirmPartialZeroOut('community')}
                disabled={partialZeroOutBusy}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-100 disabled:opacity-40 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Zero Out Community Data...
              </button>
            </div>
          </div>
        </div>

        {/* Admin Database Overwrite & Demo Seeding */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2.5">
            Database Restore &amp; Evaluation Utilities (Admin Protected)
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await api.restoreDatabase('');
                  if (!res.canceled) {
                    await onAfterRestoreOrSeed();
                    onNotify('success', `Restored database from ${res.filePath}`);
                  }
                } catch (err) {
                  onNotify('error', (err as Error).message);
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
            >
              <HardDriveUpload className="w-4 h-4" />
              Overwrite / Restore from SQLite Backup (.sqlite)...
            </button>

            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await api.overwriteJsonArchiveDialog('');
                  if (!res.canceled) {
                    await onAfterRestoreOrSeed();
                    onNotify(
                      'success',
                      `Overwrote database from JSON (${res.donorsImported} donor(s), ${res.donationsImported} donation(s), ${res.grantsImported} grant(s))`
                    );
                  }
                } catch (err) {
                  onNotify('error', (err as Error).message);
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
            >
              <FileJson className="w-4 h-4" />
              Import &amp; Overwrite from JSON Archive (.json)...
            </button>

            <button
              type="button"
              onClick={async () => {
                try {
                  await api.seedDemoData('');
                  await onAfterRestoreOrSeed();
                  onNotify('success', 'Sample demo organization records loaded');
                } catch (err) {
                  onNotify('error', (err as Error).message);
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold hover:bg-indigo-100"
            >
              <Sparkles className="w-4 h-4" />
              Inject Sample Demo Dataset
            </button>
          </div>
        </div>

        {/* Change Password */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-slate-600" />
              {isMasterAdmin
                ? 'Change Administrator Password'
                : `Change Password (@${currentUser.username})`}
            </h2>
            {isMasterAdmin && adminStatus.usingDefaultPassphrase && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                Currently using default ("admin")
              </span>
            )}
          </div>
          <form
            onSubmit={handleChangePassphrase}
            autoComplete="off"
            className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className={labelCls}>Current Password</label>
              <input
                type="password"
                required
                autoComplete="new-password"
                className={inputCls}
                placeholder="Current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>New Password</label>
              <div className="relative">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  minLength={4}
                  required
                  autoComplete="new-password"
                  className={`${inputCls} pr-9`}
                  placeholder="Min 4 characters"
                  value={nextPassphrase}
                  onChange={(e) => setNextPassphrase(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showNewPassword ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
            <div>
              <label className={labelCls}>Confirm New Password</label>
              <input
                type={showNewPassword ? 'text' : 'password'}
                minLength={4}
                required
                autoComplete="new-password"
                className={inputCls}
                placeholder="Repeat new password"
                value={nextPassphraseConfirm}
                onChange={(e) => setNextPassphraseConfirm(e.target.value)}
              />
            </div>
            <button
              type="submit"
              disabled={passwordBusy}
              className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-white text-xs font-semibold transition ${
                passwordBusy
                  ? 'bg-emerald-800 translate-y-px shadow-inner cursor-wait opacity-80'
                  : 'bg-emerald-600 hover:bg-emerald-700 active:translate-y-px active:shadow-inner'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              {passwordBusy ? 'Saving...' : 'Save New Password'}
            </button>
          </form>
        </div>

        {/* User Accounts & Admin Rights */}
        <div
          data-testid="admin-section-users"
          className="bg-white rounded-xl border border-slate-200 p-6 space-y-5 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-700">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                User Accounts &amp; Admin Rights
              </h2>
              <p className="text-xs text-slate-500">
                Create app logins for team members, assign recovery email addresses for self-service password resets, and grant or revoke Administrator rights. New logins default to <code className="font-mono font-semibold text-slate-700">password</code> (accounts using the default <code className="font-mono font-semibold text-slate-700">password</code> are prompted to change it on sign-in).
              </p>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setUserBusy(true);
              try {
                const chosenPassword = newUserPassword.trim() || 'password';
                await api.createUser({
                  username: newUsername,
                  display_name: newDisplayName,
                  email: newUserEmail.trim() || undefined,
                  password: chosenPassword,
                  role: newUserRole,
                });
                setNewUsername('');
                setNewDisplayName('');
                setNewUserEmail('');
                setNewUserPassword('password');
                setNewUserRole('user');
                await refreshUsers();
                onNotify(
                  'success',
                  chosenPassword === 'password'
                    ? 'User account created with default password (must change on first sign-in)'
                    : 'User account created'
                );
              } catch (err) {
                onNotify('error', (err as Error).message);
              } finally {
                setUserBusy(false);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-end bg-slate-50 p-4 rounded-xl border border-slate-200"
            autoComplete="off"
          >
            <div>
              <label className={labelCls}>Username</label>
              <input
                type="text"
                required
                className={inputCls}
                placeholder="e.g. jane.doe"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Display Name</label>
              <input
                type="text"
                required
                className={inputCls}
                placeholder="e.g. Jane Doe"
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Email (Recovery)</label>
              <input
                type="email"
                className={inputCls}
                placeholder="jane@example.org"
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Initial Password</label>
              <input
                type="text"
                required
                minLength={4}
                autoComplete="off"
                spellCheck={false}
                className={inputCls}
                placeholder="password"
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Role</label>
              <select
                className={inputCls}
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value === 'admin' ? 'admin' : 'user')}
              >
                <option value="user">Standard User</option>
                <option value="admin">Administrator</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={userBusy}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-60"
            >
              <UserPlus className="w-4 h-4" />
              Add User
            </button>
          </form>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
            {users.map((u) => {
              const isSelf = u.username === currentUser.username;
              const isMasterAdminRow = u.username === 'admin';
              const isProtectedAdminRow = isMasterAdminRow && !isMasterAdmin;
              return (
                <div
                  key={u.username}
                  className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-white"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {u.display_name}
                      </span>
                      <span className="text-xs text-slate-500 font-mono">@{u.username}</span>
                      {u.role === 'admin' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                          <ShieldCheck className="w-3 h-3" />
                          Admin
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                          User
                        </span>
                      )}
                      {!u.active && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                          Disabled
                        </span>
                      )}
                      {u.must_change_password && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                          Must Change Password
                        </span>
                      )}
                      {isSelf && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                          You
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      {u.email ? (
                        <span className="text-slate-700">{u.email}</span>
                      ) : (
                        <span className="italic text-slate-400">
                          No recovery email set (cannot receive Forgot Password link)
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {editEmailTarget === u.username && !isProtectedAdminRow ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="email"
                          autoComplete="off"
                          spellCheck={false}
                          placeholder="user@yourdomain.org"
                          className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg w-48"
                          value={editEmailValue}
                          onChange={(e) => setEditEmailValue(e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.updateUser(u.username, {
                                email: editEmailValue.trim(),
                              });
                              setEditEmailTarget(null);
                              setEditEmailValue('');
                              await refreshUsers();
                              onNotify(
                                'success',
                                editEmailValue.trim()
                                  ? `Recovery email updated for @${u.username}`
                                  : `Recovery email cleared for @${u.username}`
                              );
                            } catch (err) {
                              onNotify('error', (err as Error).message);
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditEmailTarget(null);
                            setEditEmailValue('');
                          }}
                          className="px-2 py-1 rounded-lg border border-slate-300 text-xs text-slate-600 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isProtectedAdminRow}
                        onClick={() => {
                          setEditEmailTarget(u.username);
                          setEditEmailValue(u.email || '');
                          setResetPwTarget(null);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        {u.email ? 'Edit Email' : 'Set Email'}
                      </button>
                    )}

                    {resetPwTarget === u.username && !isProtectedAdminRow ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          minLength={4}
                          autoComplete="off"
                          spellCheck={false}
                          placeholder="New password..."
                          className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg"
                          value={resetPwValue}
                          onChange={(e) => setResetPwValue(e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.updateUser(u.username, {
                                password: resetPwValue,
                              });
                              setResetPwTarget(null);
                              setResetPwValue('');
                              await refreshUsers();
                              onNotify('success', `Password updated for @${u.username}`);
                            } catch (err) {
                              onNotify('error', (err as Error).message);
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetPwTarget(null);
                            setResetPwValue('');
                          }}
                          className="px-2 py-1 rounded-lg border border-slate-300 text-xs text-slate-600 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isProtectedAdminRow}
                        onClick={() => {
                          setResetPwTarget(u.username);
                          setResetPwValue(!isSelf && !isMasterAdminRow ? 'password' : '');
                          setEditEmailTarget(null);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        Reset Password
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isProtectedAdminRow || isMasterAdminRow}
                      onClick={async () => {
                        try {
                          await api.updateUser(u.username, {
                            role: u.role === 'admin' ? 'user' : 'admin',
                          });
                          await refreshUsers();
                          onNotify(
                            'success',
                            u.role === 'admin'
                              ? `Revoked admin rights from @${u.username}`
                              : `Granted admin rights to @${u.username}`
                          );
                        } catch (err) {
                          onNotify('error', (err as Error).message);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      {u.role === 'admin' ? 'Revoke Admin' : 'Make Admin'}
                    </button>

                    <button
                      type="button"
                      disabled={isSelf || isProtectedAdminRow}
                      onClick={async () => {
                        try {
                          await api.updateUser(u.username, { active: !u.active });
                          await refreshUsers();
                          onNotify(
                            'success',
                            u.active ? `Disabled @${u.username}` : `Enabled @${u.username}`
                          );
                        } catch (err) {
                          onNotify('error', (err as Error).message);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      {u.active ? 'Disable' : 'Enable'}
                    </button>

                    <button
                      type="button"
                      disabled={isSelf || isMasterAdminRow}
                      onClick={() => setDeleteUserTarget(u)}
                      className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                      title="Delete user"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* OUTBOUND EMAIL & PASSWORD RESET (SMTP) SETTINGS */}
        <div
          data-testid="admin-section-smtp-settings"
          className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 shadow-xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 shrink-0 mt-0.5">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900">
                    Outbound Email &amp; Password Reset (SMTP)
                  </h2>
                  {smtpLoaded && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        smtpEnabled
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {smtpEnabled ? 'Enabled' : 'Not Configured'}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure Google Workspace (or any SMTP server) so users with a recovery email address can request a 30-minute single-use password reset link from the Sign In screen.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSmtpHost('smtp.gmail.com');
                  setSmtpPort('587');
                  setSmtpSecure(false);
                }}
                className="px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100"
              >
                Google Workspace App Password Preset
              </button>
              <button
                type="button"
                onClick={() => {
                  setSmtpHost('smtp-relay.gmail.com');
                  setSmtpPort('587');
                  setSmtpSecure(false);
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                Google SMTP Relay Preset
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-600 space-y-1">
            <div className="font-semibold text-slate-800">
              Google Workspace for Nonprofits Quick Setup:
            </div>
            <div>
              1. Sign in to your Google Workspace sender mailbox (e.g.{' '}
              <code className="font-mono font-semibold text-slate-800">admin@yourdomain.org</code>{' '}
              or{' '}
              <code className="font-mono font-semibold text-slate-800">noreply@yourdomain.org</code>
              ), ensure <strong>2-Step Verification</strong> is turned on, and open{' '}
              <a
                href="https://myaccount.google.com/apppasswords"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-emerald-700 underline hover:text-emerald-800"
              >
                myaccount.google.com/apppasswords
              </a>{' '}
              to generate a 16-character <strong>App Password</strong> (regular Google login
              passwords are blocked by Gmail SMTP).
            </div>
            <div>
              2. Click <strong>Google Workspace App Password Preset</strong> above, enter that email as both <strong>SMTP Username</strong> and <strong>From Email Address</strong>, paste the 16-character App Password, save, and click <strong>Send Test Email</strong>.
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSmtpBusy(true);
              try {
                const updated = await api.updateSmtpSettings({
                  smtp_host: smtpHost,
                  smtp_port: Number(smtpPort) || 587,
                  smtp_secure: smtpSecure,
                  smtp_user: smtpUser,
                  smtp_pass: smtpPass.trim() ? smtpPass : undefined,
                  clear_password: smtpClearPass,
                  smtp_from_email: smtpFromEmail,
                  smtp_from_name: smtpFromName,
                  app_base_url: smtpAppBaseUrl,
                });
                applySmtpToForm(updated);
                await onRefreshAdminStatus();
                onNotify(
                  'success',
                  updated.enabled
                    ? 'Outbound email & password reset settings saved'
                    : 'SMTP settings saved (enter SMTP Host and From Email to enable password resets)'
                );
              } catch (err) {
                onNotify('error', (err as Error).message);
              } finally {
                setSmtpBusy(false);
              }
            }}
            autoComplete="off"
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>SMTP Host</label>
                <input
                  type="text"
                  className={inputCls}
                  placeholder="smtp.gmail.com"
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                />
              </div>
              <div>
                <label className={labelCls}>SMTP Port</label>
                <input
                  type="number"
                  min={1}
                  max={65535}
                  className={inputCls}
                  placeholder="587"
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(e.target.value)}
                />
              </div>
              <div>
                <label className={labelCls}>TLS / Encryption Mode</label>
                <select
                  className={inputCls}
                  value={smtpSecure ? 'ssl' : 'starttls'}
                  onChange={(e) => {
                    const useImplicitTls = e.target.value === 'ssl';
                    setSmtpSecure(useImplicitTls);
                    if (useImplicitTls && smtpPort === '587') {
                      setSmtpPort('465');
                    } else if (!useImplicitTls && smtpPort === '465') {
                      setSmtpPort('587');
                    }
                  }}
                >
                  <option value="starttls">STARTTLS — Port 587 (Recommended)</option>
                  <option value="ssl">Implicit SSL/TLS — Port 465</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>SMTP Username (Optional for IP Relay)</label>
                <input
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  className={inputCls}
                  placeholder="noreply@yourdomain.org"
                  value={smtpUser}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSmtpUser(val);
                    if (!smtpFromEmail && val.includes('@')) {
                      setSmtpFromEmail(val.trim());
                    }
                  }}
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-600">
                    SMTP Password / 16-Char App Password
                  </label>
                  {smtpHasStoredPass && !smtpClearPass && (
                    <span className="text-[11px] font-semibold text-emerald-700">
                      Password saved
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showSmtpPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    spellCheck={false}
                    className={`${inputCls} pr-9`}
                    placeholder={
                      smtpHasStoredPass && !smtpClearPass
                        ? 'Leave blank to keep saved password'
                        : '16-character Google App Password'
                    }
                    value={smtpPass}
                    onChange={(e) => {
                      setSmtpPass(e.target.value);
                      if (e.target.value) setSmtpClearPass(false);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSmtpPass(!showSmtpPass)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    title={showSmtpPass ? 'Hide password' : 'Show password'}
                  >
                    {showSmtpPass ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                {smtpHasStoredPass && (
                  <label className="inline-flex items-center gap-1.5 mt-1.5 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={smtpClearPass}
                      onChange={(e) => {
                        setSmtpClearPass(e.target.checked);
                        if (e.target.checked) setSmtpPass('');
                      }}
                    />
                    Clear saved SMTP password on save
                  </label>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>From Email Address</label>
                <input
                  type="email"
                  className={inputCls}
                  placeholder="noreply@yourdomain.org"
                  value={smtpFromEmail}
                  onChange={(e) => setSmtpFromEmail(e.target.value)}
                />
              </div>
              <div>
                <label className={labelCls}>From Display Name</label>
                <input
                  type="text"
                  className={inputCls}
                  placeholder={org.org_name ? `${org.org_name} — DonorBuilder` : 'DonorBuilder'}
                  value={smtpFromName}
                  onChange={(e) => setSmtpFromName(e.target.value)}
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-600">
                    Public Application URL
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== 'undefined') {
                        setSmtpAppBaseUrl(window.location.origin);
                      }
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
                  >
                    <Globe className="w-3 h-3" />
                    Use Current URL
                  </button>
                </div>
                <input
                  type="url"
                  className={inputCls}
                  placeholder={
                    typeof window !== 'undefined'
                      ? window.location.origin
                      : 'https://donors.yourdomain.org'
                  }
                  value={smtpAppBaseUrl}
                  onChange={(e) => setSmtpAppBaseUrl(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={smtpBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60 shadow-xs"
              >
                <Save className="w-3.5 h-3.5" />
                {smtpBusy ? 'Saving...' : 'Save Email Settings'}
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="email"
                  placeholder="Recipient for test email..."
                  className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg w-56 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                />
                <button
                  type="button"
                  disabled={testEmailBusy || smtpBusy}
                  onClick={async () => {
                    if (!testEmailTo.trim()) {
                      setSmtpFeedback({
                        type: 'error',
                        message: 'Enter a recipient email address to send a test email.',
                      });
                      onNotify('error', 'Enter a recipient email address to send a test email.');
                      return;
                    }
                    setTestEmailBusy(true);
                    setSmtpFeedback(null);
                    try {
                      // Save current SMTP inputs first so testing works in a single click
                      const saved = await api.updateSmtpSettings({
                        smtp_host: smtpHost,
                        smtp_port: Number(smtpPort) || 587,
                        smtp_secure: smtpSecure,
                        smtp_user: smtpUser,
                        smtp_pass: smtpPass.trim() ? smtpPass : undefined,
                        clear_password: smtpClearPass,
                        smtp_from_email: smtpFromEmail,
                        smtp_from_name: smtpFromName,
                        app_base_url: smtpAppBaseUrl,
                      });
                      applySmtpToForm(saved);
                      await onRefreshAdminStatus();
                      const res = await api.sendTestSmtpEmail(testEmailTo.trim());
                      const okMsg = `Test email delivered successfully to ${res.sentTo}!`;
                      setSmtpFeedback({ type: 'success', message: okMsg });
                      onNotify('success', okMsg);
                    } catch (err) {
                      const errMsg = (err as Error).message;
                      setSmtpFeedback({ type: 'error', message: errMsg });
                      onNotify('error', errMsg);
                    } finally {
                      setTestEmailBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60 shadow-xs"
                >
                  <Send className="w-3.5 h-3.5" />
                  {testEmailBusy ? 'Sending Test...' : 'Save & Send Test Email'}
                </button>
              </div>
            </div>

            {smtpFeedback && (
              <div
                className={`rounded-xl border px-4 py-3 text-xs flex items-start gap-2.5 leading-relaxed ${
                  smtpFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                {smtpFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                )}
                <div className="break-words">{smtpFeedback.message}</div>
              </div>
            )}
          </form>
        </div>

        {/* DATABASE BACKUP & JSON ARCHIVE EXPORT PANEL */}
        <div
          data-testid="admin-section-database-backup"
          className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 shrink-0 mt-0.5">
              <HardDriveDownload className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Database Backup &amp; Organization Archive Export
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Download a full SQLite database snapshot or portable JSON organization archive anytime.
              </p>
              <p className="text-xs text-slate-600 mt-1.5">
                Current records:{' '}
                <span className="font-medium text-slate-800">
                  {appInfo
                    ? `${appInfo.counts.donors} donors, ${appInfo.counts.donations} donations, ${appInfo.counts.communityContacts} community contacts, ${appInfo.counts.grantors} grantors, ${appInfo.counts.grants} grants`
                    : 'Loaded'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onBackupDb}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shadow-xs"
            >
              <HardDriveDownload className="w-3.5 h-3.5" />
              Save .sqlite Backup
            </button>
            <button
              type="button"
              onClick={onExportJsonArchive}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 shadow-xs"
            >
              <FileJson className="w-3.5 h-3.5" />
              Export .json Archive
            </button>
          </div>
        </div>

        {/* DANGER ZONE (BOTTOM OF PAGE): ZERO OUT FOR NEW ORGANIZATION */}
        <div
          ref={zeroOutSectionRef}
          data-testid="admin-section-zero-out-app"
          className={`rounded-2xl border-2 p-6 space-y-5 bg-white shadow-xs ${highlightZeroOut ? 'border-rose-500 ring-4 ring-rose-500/10' : 'border-rose-300'
            } ${!isMasterAdmin ? 'opacity-65' : ''}`}
        >
          <div className="flex items-start justify-between gap-4 border-b border-rose-100 pb-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-100 text-rose-700 shrink-0">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                  Master Admin Account Function • Factory Reset
                </span>
                <h2 className="text-lg font-bold text-slate-900">
                  Zero Out Application for a New Organization
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Permanently erases <strong>all donors, donations, thank-you records, community contacts, grantors, grant applications, grant payments, funds, receipt number counters, and organization identity settings</strong>, compacts the SQLite file (`VACUUM`), and immediately re-opens DonorBuilder at the <strong>Empty-Database Welcome &amp; Import Screen</strong>.
                </p>
              </div>
            </div>
          </div>

          {/* Confirm & Execute Zero-Out */}
          {!isMasterAdmin && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-950 font-medium">
              Disabled: Only the master <code className="font-mono font-bold">admin</code> account can zero out the application. You are signed in as <code className="font-mono font-bold">@{currentUser.username}</code>.
            </div>
          )}
          <form onSubmit={handleExecuteZeroOut} className="space-y-4" autoComplete="off">
            <fieldset disabled={!isMasterAdmin} className="space-y-4 disabled:opacity-60">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>
                  Type <code className="text-rose-700 font-bold">ZERO OUT</code> to confirm *
                </label>
                <input
                  required
                  className={inputCls}
                  placeholder="ZERO OUT"
                  value={zeroOutConfirmText}
                  onChange={(e) => setZeroOutConfirmText(e.target.value)}
                />
              </div>
              <div>
                <label className={labelCls}>Re-enter Administrator Password *</label>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  className={inputCls}
                  placeholder="Confirm Admin Password"
                  value={zeroOutPassConfirm}
                  onChange={(e) => setZeroOutPassConfirm(e.target.value)}
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={resetPassphraseToo}
                onChange={(e) => setResetPassphraseToo(e.target.checked)}
                className="rounded border-slate-300 text-rose-600"
              />
              Reset Administrator Password back to default (<code className="font-mono">admin</code>) as well
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={
                  !isMasterAdmin ||
                  zeroOutBusy ||
                  zeroOutConfirmText.trim().toUpperCase() !== 'ZERO OUT' ||
                  !zeroOutPassConfirm
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-40 shadow-xs transition"
              >
                <RotateCcw className="w-4 h-4" />
                {zeroOutBusy
                  ? 'Zeroing Out Database...'
                  : 'Zero Out App for New Organization'}
              </button>
            </div>
            </fieldset>
          </form>
        </div>

        {/* Confirmation Modal for Independent Donor or Community Zero-Out */}
        <ConfirmModal
          open={confirmPartialZeroOut !== null}
          title={
            confirmPartialZeroOut === 'donors'
              ? 'Zero Out Donor Data'
              : `Zero Out ${activeCommunityTitle} Data`
          }
          message={
            confirmPartialZeroOut === 'donors'
              ? `Permanently delete all ${appInfo?.counts.donors ?? 0} donor(s) and ${appInfo?.counts.donations ?? 0} associated donation(s)? ${activeCommunityTitle} contacts, Grantors, Grants, Funds, and Organization Settings will NOT be affected.`
              : `Permanently delete all ${appInfo?.counts.communityContacts ?? 0} ${activeCommunityTitle} contact(s)? Donors, Donations, Grantors, Grants, Funds, and Organization Settings will NOT be affected.`
          }
          confirmLabel={
            confirmPartialZeroOut === 'donors'
              ? 'Zero Out Donor Data'
              : 'Zero Out Community Data'
          }
          danger
          onCancel={() => {
            if (!partialZeroOutBusy) setConfirmPartialZeroOut(null);
          }}
          onConfirm={handleConfirmPartialZeroOut}
        />

        {/* Confirmation Modal for Deleting a User Account */}
        <ConfirmModal
          open={deleteUserTarget !== null}
          title="Delete User Account"
          message={
            deleteUserTarget
              ? `Are you sure you want to permanently delete user "${deleteUserTarget.display_name}" (@${deleteUserTarget.username})? Any active sessions for this user will be signed out immediately.`
              : ''
          }
          confirmLabel={deleteUserBusy ? 'Deleting...' : 'Delete Account'}
          danger
          onCancel={() => {
            if (!deleteUserBusy) setDeleteUserTarget(null);
          }}
          onConfirm={async () => {
            if (!deleteUserTarget || deleteUserBusy) return;
            const target = deleteUserTarget;
            setDeleteUserBusy(true);
            try {
              await api.deleteUser(target.username);
              setDeleteUserTarget(null);
              await refreshUsers();
              onNotify('success', `Deleted @${target.username}`);
            } catch (err) {
              onNotify('error', (err as Error).message);
            } finally {
              setDeleteUserBusy(false);
            }
          }}
        />
      </div>
    );
  };
