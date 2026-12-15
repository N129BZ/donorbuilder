import type { SmtpProviderId } from './types';

export interface SmtpProviderPreset {
  id: SmtpProviderId;
  label: string;
  shortName: string;
  defaultHost: string;
  defaultPort: number;
  defaultSecure: boolean;
  defaultUsername?: string;
  usernameLabel: string;
  usernamePlaceholder: string;
  passwordLabel: string;
  passwordPlaceholder: string;
  setupTitle: string;
  setupSteps: string[];
  docsUrl?: string;
  docsLabel?: string;
}

export const SMTP_PROVIDERS: ReadonlyArray<SmtpProviderPreset> = [
  {
    id: 'google-workspace',
    label: 'Google Workspace / Gmail (App Password)',
    shortName: 'Google Workspace',
    defaultHost: 'smtp.gmail.com',
    defaultPort: 587,
    defaultSecure: false,
    usernameLabel: 'Google Account / Workspace Email Address',
    usernamePlaceholder: 'noreply@yourdomain.org',
    passwordLabel: '16-Character Google App Password',
    passwordPlaceholder: '16-character Google App Password',
    setupTitle: 'Google Workspace for Nonprofits & Gmail Quick Setup',
    setupSteps: [
      'Sign in to your Google Workspace sender mailbox (e.g. admin@yourdomain.org or noreply@yourdomain.org) and ensure 2-Step Verification is turned on.',
      'Open Google Account → Security → App passwords and generate a 16-character App Password (regular Google login passwords are blocked by Gmail SMTP).',
      'Enter that Google email address as both SMTP Username and From Email Address below, paste the 16-character App Password, and click Save & Send Test Email.',
    ],
    docsUrl: 'https://myaccount.google.com/apppasswords',
    docsLabel: 'Open Google App Passwords (myaccount.google.com/apppasswords)',
  },
  {
    id: 'google-relay',
    label: 'Google Workspace SMTP Relay',
    shortName: 'Google SMTP Relay',
    defaultHost: 'smtp-relay.gmail.com',
    defaultPort: 587,
    defaultSecure: false,
    usernameLabel: 'SMTP Username (Optional if IP-Authenticated)',
    usernamePlaceholder: 'Optional for IP allowlist relay',
    passwordLabel: 'SMTP Password (Optional if IP-Authenticated)',
    passwordPlaceholder: 'Leave blank if using IP authentication',
    setupTitle: 'Google Workspace SMTP Relay Quick Setup',
    setupSteps: [
      'In Google Admin Console, navigate to Apps → Google Workspace → Gmail → Routing → SMTP relay service.',
      'Add a rule allowing registered apps/IPs from your server public IP address (with or without SMTP Authentication) and require TLS encryption.',
      'Keep SMTP Host set to smtp-relay.gmail.com on Port 587 (STARTTLS), set From Email Address to an address on your Workspace domain, and send a test email.',
    ],
    docsUrl: 'https://admin.google.com/ac/apps/gmail/routing',
    docsLabel: 'Open Google Admin Console Gmail Routing',
  },
  {
    id: 'microsoft-365',
    label: 'Microsoft 365 / Exchange Online',
    shortName: 'Microsoft 365',
    defaultHost: 'smtp.office365.com',
    defaultPort: 587,
    defaultSecure: false,
    usernameLabel: 'Microsoft 365 Mailbox Email',
    usernamePlaceholder: 'noreply@yourdomain.org',
    passwordLabel: 'Mailbox Password or App Password',
    passwordPlaceholder: 'Microsoft 365 password or App Password',
    setupTitle: 'Microsoft 365 / Exchange Online Quick Setup',
    setupSteps: [
      'In Microsoft 365 Admin Center → Users → Active users, select the sender mailbox, open Mail → Manage email apps, and ensure Authenticated SMTP is enabled.',
      'If Multi-Factor Authentication (MFA) is enforced on that mailbox, generate an App Password in the user’s Microsoft Security Info page.',
      'Enter the Microsoft 365 email address as both SMTP Username and From Email Address on Port 587 (STARTTLS), then click Save & Send Test Email.',
    ],
    docsUrl: 'https://mysignins.microsoft.com/security-info',
    docsLabel: 'Open Microsoft Account Security Info',
  },
  {
    id: 'outlook',
    label: 'Outlook.com / Hotmail / Live',
    shortName: 'Outlook.com',
    defaultHost: 'smtp-mail.outlook.com',
    defaultPort: 587,
    defaultSecure: false,
    usernameLabel: 'Outlook.com Email Address',
    usernamePlaceholder: 'yourname@outlook.com',
    passwordLabel: 'Microsoft App Password',
    passwordPlaceholder: 'App password from Microsoft Security',
    setupTitle: 'Outlook.com / Hotmail Quick Setup',
    setupSteps: [
      'Enable Two-step verification on your personal Microsoft account and generate an App Password under Advanced security options.',
      'Use your full @outlook.com / @hotmail.com address as both SMTP Username and From Email Address on Port 587 (STARTTLS).',
      'Paste the App Password below and click Save & Send Test Email.',
    ],
    docsUrl: 'https://account.live.com/proofs/manage/additional',
    docsLabel: 'Open Microsoft Account Security Settings',
  },
  {
    id: 'sendgrid',
    label: 'Twilio SendGrid',
    shortName: 'SendGrid',
    defaultHost: 'smtp.sendgrid.net',
    defaultPort: 587,
    defaultSecure: false,
    defaultUsername: 'apikey',
    usernameLabel: 'SMTP Username (Must be "apikey")',
    usernamePlaceholder: 'apikey',
    passwordLabel: 'SendGrid API Key',
    passwordPlaceholder: 'SG.xxxxxxxxxxxxxxxxxxxx',
    setupTitle: 'Twilio SendGrid SMTP Quick Setup',
    setupSteps: [
      'In your SendGrid dashboard, verify a Single Sender or Domain under Settings → Sender Authentication.',
      'Go to Settings → API Keys and create an API Key with Mail Send permission.',
      'Keep SMTP Username set literally to "apikey", paste the SG.... API Key as the SMTP Password, set From Email Address to your verified sender, and test.',
    ],
  },
  {
    id: 'mailgun',
    label: 'Mailgun',
    shortName: 'Mailgun',
    defaultHost: 'smtp.mailgun.org',
    defaultPort: 587,
    defaultSecure: false,
    usernameLabel: 'Mailgun SMTP Login',
    usernamePlaceholder: 'postmaster@mg.yourdomain.org',
    passwordLabel: 'Mailgun SMTP Password',
    passwordPlaceholder: 'Mailgun domain SMTP password',
    setupTitle: 'Mailgun SMTP Quick Setup',
    setupSteps: [
      'In Mailgun, select Sending → Domains → your verified domain → Domain settings → SMTP credentials.',
      'Create or reset an SMTP user (e.g. postmaster@mg.yourdomain.org) and copy the generated SMTP password. (For EU domains, change SMTP Host to smtp.eu.mailgun.org.)',
      'Enter those credentials below with a From Email Address on your verified domain and click Save & Send Test Email.',
    ],
  },
  {
    id: 'amazon-ses',
    label: 'Amazon SES',
    shortName: 'Amazon SES',
    defaultHost: 'email-smtp.us-east-1.amazonaws.com',
    defaultPort: 587,
    defaultSecure: false,
    usernameLabel: 'SES IAM SMTP Username',
    usernamePlaceholder: 'AKIAIOSFODNN7EXAMPLE',
    passwordLabel: 'SES IAM SMTP Password',
    passwordPlaceholder: 'Generated SES SMTP password',
    setupTitle: 'Amazon SES Quick Setup',
    setupSteps: [
      'In AWS Console → Amazon SES, verify your domain or sender email identity and update SMTP Host below to match your AWS region (e.g. email-smtp.us-east-2.amazonaws.com).',
      'Open SMTP settings → Create SMTP credentials to generate a dedicated SES SMTP Username and SMTP Password (distinct from regular AWS IAM secret keys).',
      'Enter the SES SMTP credentials and verified From Email Address below, then click Save & Send Test Email.',
    ],
  },
  {
    id: 'postmark',
    label: 'Postmark',
    shortName: 'Postmark',
    defaultHost: 'smtp.postmarkapp.com',
    defaultPort: 587,
    defaultSecure: false,
    usernameLabel: 'Postmark Server API Token',
    usernamePlaceholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
    passwordLabel: 'Postmark Server API Token',
    passwordPlaceholder: 'Same Postmark Server API Token',
    setupTitle: 'Postmark SMTP Quick Setup',
    setupSteps: [
      'In Postmark, verify a Sender Signature or Domain and open your Transactional Message Stream → API Tokens.',
      'Postmark uses your Server API Token as BOTH the SMTP Username and the SMTP Password.',
      'Paste the Server API Token into both fields below, enter your verified From Email Address, and click Save & Send Test Email.',
    ],
  },
  {
    id: 'brevo',
    label: 'Brevo (Sendinblue)',
    shortName: 'Brevo',
    defaultHost: 'smtp-relay.brevo.com',
    defaultPort: 587,
    defaultSecure: false,
    usernameLabel: 'Brevo SMTP Login',
    usernamePlaceholder: 'xxxx@smtp-brevo.com',
    passwordLabel: 'Brevo SMTP Key',
    passwordPlaceholder: 'xsmtpsib-xxxxxxxxxxxxxxxx',
    setupTitle: 'Brevo SMTP Relay Quick Setup',
    setupSteps: [
      'In Brevo, open your profile menu → SMTP & API → SMTP tab to view your SMTP Login (e.g. xxxx@smtp-brevo.com) and generate a new SMTP Key.',
      'Verify your sender address or domain under Senders, Domains & Dedicated IPs.',
      'Enter your Brevo SMTP Login, SMTP Key, and verified From Email Address below, then click Save & Send Test Email.',
    ],
  },
  {
    id: 'zoho',
    label: 'Zoho Mail',
    shortName: 'Zoho Mail',
    defaultHost: 'smtp.zoho.com',
    defaultPort: 587,
    defaultSecure: false,
    usernameLabel: 'Zoho Email Address',
    usernamePlaceholder: 'noreply@yourdomain.org',
    passwordLabel: 'Zoho App-Specific Password',
    passwordPlaceholder: 'Zoho App-Specific Password',
    setupTitle: 'Zoho Mail SMTP Quick Setup',
    setupSteps: [
      'Sign in to Zoho My Account → Security → App Passwords and generate an Application-Specific Password (for custom organization domains you may also use smtppro.zoho.com).',
      'Zoho requires the From Email Address to match the authenticated Zoho mailbox or one of its verified aliases.',
      'Enter your Zoho email address and App-Specific Password below on Port 587 (STARTTLS), then click Save & Send Test Email.',
    ],
  },
  {
    id: 'yahoo',
    label: 'Yahoo Mail',
    shortName: 'Yahoo Mail',
    defaultHost: 'smtp.mail.yahoo.com',
    defaultPort: 465,
    defaultSecure: true,
    usernameLabel: 'Yahoo Email Address',
    usernamePlaceholder: 'yourname@yahoo.com',
    passwordLabel: 'Yahoo App Password',
    passwordPlaceholder: '16-character Yahoo App Password',
    setupTitle: 'Yahoo Mail SMTP Quick Setup',
    setupSteps: [
      'Sign in to Yahoo Account Info → Account Security and click Generate app password.',
      'Use your full @yahoo.com email address as both SMTP Username and From Email Address with Port 465 (Implicit SSL/TLS).',
      'Paste the generated Yahoo App Password below and click Save & Send Test Email.',
    ],
  },
  {
    id: 'icloud',
    label: 'Apple iCloud Mail',
    shortName: 'iCloud Mail',
    defaultHost: 'smtp.mail.me.com',
    defaultPort: 587,
    defaultSecure: false,
    usernameLabel: 'iCloud Email Address',
    usernamePlaceholder: 'yourname@icloud.com',
    passwordLabel: 'Apple App-Specific Password',
    passwordPlaceholder: 'xxxx-xxxx-xxxx-xxxx',
    setupTitle: 'Apple iCloud Mail Quick Setup',
    setupSteps: [
      'Sign in at account.apple.com → Sign-In and Security → App-Specific Passwords and generate a new password.',
      'Enter your full @icloud.com (or Custom Email Domain) address as both SMTP Username and From Email Address on Port 587 (STARTTLS).',
      'Paste the xxxx-xxxx-xxxx-xxxx App-Specific Password below and click Save & Send Test Email.',
    ],
    docsUrl: 'https://account.apple.com/account/manage',
    docsLabel: 'Open Apple Account Management',
  },
  {
    id: 'fastmail',
    label: 'Fastmail',
    shortName: 'Fastmail',
    defaultHost: 'smtp.fastmail.com',
    defaultPort: 465,
    defaultSecure: true,
    usernameLabel: 'Fastmail Email Address',
    usernamePlaceholder: 'noreply@yourdomain.org',
    passwordLabel: 'Fastmail App Password',
    passwordPlaceholder: 'Fastmail App Password (SMTP enabled)',
    setupTitle: 'Fastmail SMTP Quick Setup',
    setupSteps: [
      'In Fastmail, go to Settings → Privacy & Security → Integrations → New app password and create a password with SMTP access.',
      'Enter your Fastmail login address as SMTP Username and your desired From Email Address on Port 465 (Implicit SSL/TLS).',
      'Paste the Fastmail App Password below and click Save & Send Test Email.',
    ],
  },
  {
    id: 'custom',
    label: 'Custom / Self-Hosted SMTP Server',
    shortName: 'Custom SMTP',
    defaultHost: '',
    defaultPort: 587,
    defaultSecure: false,
    usernameLabel: 'SMTP Username (Optional for Unauthenticated Relay)',
    usernamePlaceholder: 'noreply@yourdomain.org',
    passwordLabel: 'SMTP Password',
    passwordPlaceholder: 'SMTP password',
    setupTitle: 'Custom / Self-Hosted SMTP Server Setup',
    setupSteps: [
      'Enter your mail server hostname (e.g. mail.yourdomain.org or internal Postfix/Exim relay) and port (typically 587 for STARTTLS, 465 for Implicit SSL/TLS, or 25 for internal relays).',
      'Provide an SMTP Username and Password if your server requires authentication, or leave them blank for IP-restricted internal relays.',
      'Specify your From Email Address and click Save & Send Test Email to verify connectivity.',
    ],
  },
];

const VALID_PROVIDER_IDS = new Set<string>(SMTP_PROVIDERS.map((p) => p.id));

export function isValidSmtpProviderId(value: unknown): value is SmtpProviderId {
  return typeof value === 'string' && VALID_PROVIDER_IDS.has(value);
}

export function getSmtpProviderPreset(id: SmtpProviderId): SmtpProviderPreset {
  return SMTP_PROVIDERS.find((p) => p.id === id) || SMTP_PROVIDERS[0];
}

export function inferSmtpProviderFromHost(
  host: string | undefined | null,
  storedProvider?: string | null
): SmtpProviderId {
  const cleanHost = String(host || '').trim().toLowerCase();
  if (isValidSmtpProviderId(storedProvider)) {
    return storedProvider;
  }
  if (!cleanHost) {
    return 'google-workspace';
  }
  if (cleanHost === 'smtp.gmail.com') return 'google-workspace';
  if (cleanHost === 'smtp-relay.gmail.com') return 'google-relay';
  if (cleanHost === 'smtp.office365.com') return 'microsoft-365';
  if (cleanHost === 'smtp-mail.outlook.com' || cleanHost === 'smtp.live.com') return 'outlook';
  if (cleanHost === 'smtp.sendgrid.net') return 'sendgrid';
  if (cleanHost.includes('mailgun.org')) return 'mailgun';
  if (cleanHost.includes('amazonaws.com')) return 'amazon-ses';
  if (cleanHost === 'smtp.postmarkapp.com') return 'postmark';
  if (cleanHost.includes('brevo.com') || cleanHost.includes('sendinblue.com')) return 'brevo';
  if (cleanHost.includes('zoho.')) return 'zoho';
  if (cleanHost.includes('yahoo.com')) return 'yahoo';
  if (cleanHost === 'smtp.mail.me.com') return 'icloud';
  if (cleanHost === 'smtp.fastmail.com') return 'fastmail';
  return 'custom';
}
