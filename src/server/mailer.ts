import nodemailer from 'nodemailer';
import type { SmtpSettings } from '../shared/types';

export type SmtpTransportConfig = SmtpSettings & {
  smtp_pass: string;
};

export interface OutboundMailMessage {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

export type MailSenderFn = (
  config: SmtpTransportConfig,
  message: OutboundMailMessage
) => Promise<void>;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatFromHeader(config: SmtpTransportConfig, fallbackName: string): string {
  const displayName = (config.smtp_from_name || fallbackName || 'DonorBuilder').trim();
  if (!displayName) {
    return config.smtp_from_email;
  }
  const safeName = displayName.replace(/"/g, '\\"');
  return `"${safeName}" <${config.smtp_from_email}>`;
}

const defaultMailSender: MailSenderFn = async (config, message) => {
  if (!config.smtp_host || !config.smtp_from_email) {
    throw new Error('SMTP host and From Email Address must be configured before sending email.');
  }

  const transporter = nodemailer.createTransport({
    host: config.smtp_host,
    port: config.smtp_port,
    secure: config.smtp_secure,
    auth: config.smtp_user
      ? {
          user: config.smtp_user,
          pass: config.smtp_pass,
        }
      : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

  await transporter.sendMail({
    from: message.from,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
};

let activeMailSender: MailSenderFn = defaultMailSender;

export function setMailSenderForTests(customSender: MailSenderFn | null): void {
  activeMailSender = customSender ?? defaultMailSender;
}

export async function sendPasswordResetEmail(params: {
  config: SmtpTransportConfig;
  toEmail: string;
  username: string;
  displayName: string;
  orgName: string;
  resetUrl: string;
  expiresMinutes: number;
}): Promise<void> {
  const appTitle = params.orgName.trim()
    ? `${params.orgName.trim()} — DonorBuilder`
    : 'DonorBuilder';
  const from = formatFromHeader(params.config, params.orgName.trim() || 'DonorBuilder');
  const greetingName = params.displayName.trim() || params.username;

  const subject = `Password Reset Request — ${appTitle}`;
  const text = [
    `Hello ${greetingName},`,
    '',
    `We received a request to reset the password for your DonorBuilder account.`,
    '',
    `Username: ${params.username}`,
    `Reset Link (valid for ${params.expiresMinutes} minutes):`,
    params.resetUrl,
    '',
    `If you did not request a password reset, you can safely ignore this email and your password will remain unchanged.`,
  ].join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a; line-height: 1.55;">
      <h2 style="margin: 0 0 12px; font-size: 18px; color: #0f172a;">Reset Your DonorBuilder Password</h2>
      <p style="margin: 0 0 16px; font-size: 14px; color: #334155;">
        Hello <strong>${escapeHtml(greetingName)}</strong>,
      </p>
      <p style="margin: 0 0 16px; font-size: 14px; color: #334155;">
        We received a request to reset the password for your <strong>${escapeHtml(appTitle)}</strong> account
        (username: <code style="background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-weight: 600;">${escapeHtml(params.username)}</code>).
      </p>
      <p style="margin: 20px 0;">
        <a href="${escapeHtml(params.resetUrl)}" style="display: inline-block; background: #059669; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 10px 18px; border-radius: 8px;">
          Reset Password
        </a>
      </p>
      <p style="margin: 0 0 12px; font-size: 12px; color: #64748b;">
        This single-use link expires in ${params.expiresMinutes} minutes. If the button above doesn't open, copy and paste this URL into your browser:
      </p>
      <p style="margin: 0 0 20px; font-size: 12px; word-break: break-all; color: #0f766e;">
        ${escapeHtml(params.resetUrl)}
      </p>
      <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
      <p style="margin: 0; font-size: 12px; color: #64748b;">
        If you did not request a password reset, you can safely ignore this email.
      </p>
    </div>
  `.trim();

  await activeMailSender(params.config, {
    from,
    to: params.toEmail,
    subject,
    text,
    html,
  });
}

export async function sendTestSmtpEmail(params: {
  config: SmtpTransportConfig;
  toEmail: string;
  orgName: string;
  triggeredBy: string;
}): Promise<void> {
  const appTitle = params.orgName.trim()
    ? `${params.orgName.trim()} — DonorBuilder`
    : 'DonorBuilder';
  const from = formatFromHeader(params.config, params.orgName.trim() || 'DonorBuilder');
  const subject = `Test Email — ${appTitle}`;
  const text = [
    `This is a test email from ${appTitle}.`,
    '',
    `Outbound SMTP delivery is configured and working properly!`,
    `SMTP Host: ${params.config.smtp_host}:${params.config.smtp_port} (${params.config.smtp_secure ? 'SSL/TLS' : 'STARTTLS'})`,
    `Triggered by: @${params.triggeredBy}`,
  ].join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a; line-height: 1.55;">
      <h2 style="margin: 0 0 12px; font-size: 18px; color: #059669;">DonorBuilder Outbound Email Verified</h2>
      <p style="margin: 0 0 14px; font-size: 14px; color: #334155;">
        Your SMTP configuration for <strong>${escapeHtml(appTitle)}</strong> is working properly. Password reset links can now be delivered to users with an email address on their account.
      </p>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; font-size: 12px; color: #475569;">
        <div><strong>SMTP Server:</strong> ${escapeHtml(params.config.smtp_host)}:${params.config.smtp_port} (${params.config.smtp_secure ? 'SSL/TLS' : 'STARTTLS'})</div>
        <div><strong>From Address:</strong> ${escapeHtml(params.config.smtp_from_email)}</div>
        <div><strong>Triggered By:</strong> @${escapeHtml(params.triggeredBy)}</div>
      </div>
    </div>
  `.trim();

  await activeMailSender(params.config, {
    from,
    to: params.toEmail,
    subject,
    text,
    html,
  });
}

