import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Mail,
  Save,
  Send,
  ShieldAlert,
} from 'lucide-react';
import type {
  AppUser,
  OrgSettings,
  SmtpProviderId,
  SmtpSettings,
} from '../../shared/types';
import {
  getSmtpProviderPreset,
  SMTP_PROVIDERS,
} from '../../shared/smtpProviders';
import { api } from '../api';
import { inputCls, labelCls } from '../components/ui';

export const SmtpConfigView: React.FC<{
  currentUser: AppUser;
  org: OrgSettings;
  initialProvider: SmtpProviderId;
  onProviderChange: (provider: SmtpProviderId) => void;
  onBackToAdmin: () => void;
  onRefreshAdminStatus: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({
  currentUser,
  org,
  initialProvider,
  onProviderChange,
  onBackToAdmin,
  onRefreshAdminStatus,
  onNotify,
}) => {
  const [provider, setProvider] = useState<SmtpProviderId>(initialProvider);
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

  const activePreset = getSmtpProviderPreset(provider);

  const applySavedConfig = (cfg: SmtpSettings, targetProvider: SmtpProviderId) => {
    const preset = getSmtpProviderPreset(targetProvider);
    const matchesSavedProvider = Boolean(cfg.smtp_host) && cfg.smtp_provider === targetProvider;

    setSmtpEnabled(cfg.enabled);
    setSmtpHasStoredPass(Boolean(cfg.has_password));
    setSmtpPass('');
    setSmtpClearPass(false);
    setSmtpFromEmail(cfg.smtp_from_email);
    setSmtpFromName(cfg.smtp_from_name);
    setSmtpAppBaseUrl(cfg.app_base_url);
    setTestEmailTo((prev) => prev || currentUser.email || cfg.smtp_from_email || '');

    if (matchesSavedProvider) {
      setSmtpHost(cfg.smtp_host);
      setSmtpPort(String(cfg.smtp_port || preset.defaultPort));
      setSmtpSecure(Boolean(cfg.smtp_secure));
      setSmtpUser(cfg.smtp_user);
    } else {
      setSmtpHost(preset.defaultHost);
      setSmtpPort(String(preset.defaultPort));
      setSmtpSecure(preset.defaultSecure);
      setSmtpUser(
        preset.defaultUsername ??
          (cfg.smtp_user === 'apikey' && targetProvider !== 'sendgrid' ? '' : cfg.smtp_user)
      );
    }
    setSmtpLoaded(true);
  };

  useEffect(() => {
    let cancelled = false;
    api
      .getSmtpSettings()
      .then((cfg) => {
        if (cancelled) return;
        applySavedConfig(cfg, initialProvider);
      })
      .catch((err) => {
        if (!cancelled) {
          onNotify('error', (err as Error).message);
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialProvider]);

  const handleSelectProvider = (nextId: SmtpProviderId) => {
    setProvider(nextId);
    onProviderChange(nextId);
    setSmtpFeedback(null);
    const nextPreset = getSmtpProviderPreset(nextId);
    if (nextId !== 'custom') {
      setSmtpHost(nextPreset.defaultHost);
      setSmtpPort(String(nextPreset.defaultPort));
      setSmtpSecure(nextPreset.defaultSecure);
    } else if (
      SMTP_PROVIDERS.some(
        (p) => p.id !== 'custom' && p.defaultHost && p.defaultHost === smtpHost.trim()
      )
    ) {
      setSmtpHost('');
    }
    if (nextPreset.defaultUsername) {
      setSmtpUser(nextPreset.defaultUsername);
    } else if (smtpUser === 'apikey' && nextId !== 'sendgrid') {
      setSmtpUser('');
    }
  };

  const buildSavePayload = () => ({
    smtp_provider: provider,
    smtp_host: smtpHost,
    smtp_port: Number(smtpPort) || activePreset.defaultPort || 587,
    smtp_secure: smtpSecure,
    smtp_user: smtpUser,
    smtp_pass: smtpPass.trim() ? smtpPass : undefined,
    clear_password: smtpClearPass,
    smtp_from_email: smtpFromEmail,
    smtp_from_name: smtpFromName,
    app_base_url: smtpAppBaseUrl,
  });

  const applyUpdatedResponse = (updated: SmtpSettings) => {
    setProvider(updated.smtp_provider);
    onProviderChange(updated.smtp_provider);
    setSmtpEnabled(updated.enabled);
    setSmtpHost(updated.smtp_host);
    setSmtpPort(String(updated.smtp_port || 587));
    setSmtpSecure(Boolean(updated.smtp_secure));
    setSmtpUser(updated.smtp_user);
    setSmtpHasStoredPass(Boolean(updated.has_password));
    setSmtpPass('');
    setSmtpClearPass(false);
    setSmtpFromEmail(updated.smtp_from_email);
    setSmtpFromName(updated.smtp_from_name);
    setSmtpAppBaseUrl(updated.app_base_url);
    setTestEmailTo((prev) => prev || currentUser.email || updated.smtp_from_email || '');
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Mail className="w-5 h-5 text-emerald-600" />
              SMTP Provider Configuration — {activePreset.shortName}
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-100 text-rose-800 border border-rose-200">
              Admin Only
            </span>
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
          <p className="text-sm text-slate-500 mt-0.5">
            Configure outbound SMTP email delivery so users with a recovery email address can
            request a 30-minute single-use password reset link from the Sign In screen.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToAdmin}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Administrator Console
        </button>
      </div>

      {/* Provider Switcher & Provider-Specific Quick Setup Guide */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex-1 min-w-[16rem] max-w-md">
            <label htmlFor="smtp-config-provider-select" className={labelCls}>
              Selected SMTP Provider
            </label>
            <select
              id="smtp-config-provider-select"
              className={inputCls}
              value={provider}
              onChange={(e) => handleSelectProvider(e.target.value as SmtpProviderId)}
            >
              {SMTP_PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          {activePreset.defaultHost && (
            <div className="text-xs text-slate-500">
              Recommended endpoint:{' '}
              <code className="font-mono font-semibold text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded">
                {activePreset.defaultHost}:{activePreset.defaultPort}
              </code>{' '}
              ({activePreset.defaultSecure ? 'Implicit SSL/TLS' : 'STARTTLS'})
            </div>
          )}
        </div>

        <div
          data-testid="smtp-provider-quick-setup"
          className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3.5 text-xs text-slate-700 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-slate-900">{activePreset.setupTitle}</div>
            {activePreset.docsUrl && (
              <a
                href={activePreset.docsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-emerald-700 underline hover:text-emerald-800"
              >
                {activePreset.docsLabel || 'Provider Account Settings'}
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
          <ol className="list-decimal list-inside space-y-1.5 leading-relaxed text-slate-600">
            {activePreset.setupSteps.map((step, idx) => (
              <li key={idx}>{step}</li>
            ))}
          </ol>
        </div>

        {/* SMTP Connection & Sender Form */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSmtpBusy(true);
            setSmtpFeedback(null);
            try {
              const updated = await api.updateSmtpSettings(buildSavePayload());
              applyUpdatedResponse(updated);
              await onRefreshAdminStatus();
              const msg = updated.enabled
                ? `Saved ${activePreset.shortName} SMTP settings`
                : 'SMTP settings saved (enter SMTP Host and From Email Address to enable password resets)';
              setSmtpFeedback({ type: 'success', message: msg });
              onNotify('success', msg);
            } catch (err) {
              const errMsg = (err as Error).message;
              setSmtpFeedback({ type: 'error', message: errMsg });
              onNotify('error', errMsg);
            } finally {
              setSmtpBusy(false);
            }
          }}
          autoComplete="off"
          className="space-y-4 pt-2"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="smtp-host-input" className={labelCls}>
                SMTP Host
              </label>
              <input
                id="smtp-host-input"
                type="text"
                className={inputCls}
                placeholder={activePreset.defaultHost || 'mail.yourdomain.org'}
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="smtp-port-input" className={labelCls}>
                SMTP Port
              </label>
              <input
                id="smtp-port-input"
                type="number"
                min={1}
                max={65535}
                className={inputCls}
                placeholder={String(activePreset.defaultPort)}
                value={smtpPort}
                onChange={(e) => setSmtpPort(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="smtp-tls-select" className={labelCls}>
                TLS / Encryption Mode
              </label>
              <select
                id="smtp-tls-select"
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
                <option value="starttls">STARTTLS — Port 587 / 2525</option>
                <option value="ssl">Implicit SSL/TLS — Port 465</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="smtp-user-input" className={labelCls}>
                {activePreset.usernameLabel}
              </label>
              <input
                id="smtp-user-input"
                type="text"
                autoComplete="off"
                spellCheck={false}
                className={inputCls}
                placeholder={activePreset.usernamePlaceholder}
                value={smtpUser}
                onChange={(e) => setSmtpUser(e.target.value)}
                onBlur={() => {
                  const cleanUser = smtpUser.trim();
                  if (!smtpFromEmail.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanUser)) {
                    setSmtpFromEmail(cleanUser);
                  }
                }}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="smtp-pass-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  {activePreset.passwordLabel}
                </label>
                {smtpHasStoredPass && !smtpClearPass && (
                  <span className="text-[11px] font-semibold text-emerald-700">
                    Password saved
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  id="smtp-pass-input"
                  type={showSmtpPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  spellCheck={false}
                  className={`${inputCls} pr-9`}
                  placeholder={
                    smtpHasStoredPass && !smtpClearPass
                      ? 'Leave blank to keep saved password'
                      : activePreset.passwordPlaceholder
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
              <label htmlFor="smtp-from-email-input" className={labelCls}>
                From Email Address
              </label>
              <input
                id="smtp-from-email-input"
                type="email"
                className={inputCls}
                placeholder="noreply@yourdomain.org"
                value={smtpFromEmail}
                onChange={(e) => setSmtpFromEmail(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="smtp-from-name-input" className={labelCls}>
                From Display Name
              </label>
              <input
                id="smtp-from-name-input"
                type="text"
                className={inputCls}
                placeholder={org.org_name ? `${org.org_name} — DonorBuilder` : 'DonorBuilder'}
                value={smtpFromName}
                onChange={(e) => setSmtpFromName(e.target.value)}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="smtp-base-url-input"
                  className="block text-xs font-semibold text-slate-700"
                >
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
                id="smtp-base-url-input"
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

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-100">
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
                    const saved = await api.updateSmtpSettings(buildSavePayload());
                    applyUpdatedResponse(saved);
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
    </div>
  );
};
