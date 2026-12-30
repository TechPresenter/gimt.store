import type { EmailServer, MailProvider } from '@/types/admin';

type Settings = EmailServer['settings'];

export interface ProviderInfo {
  value: MailProvider;
  name: string;
  note: string;
  /** Filled in when the provider is chosen. */
  server?: Pick<Settings, 'host' | 'port' | 'encryption'>;
  userHint: string;
  passwordLabel: string;
  steps: string[];
  link?: { href: string; label: string };
  /** Something the owner should know before choosing it. */
  tip?: string;
}

const ADDRESS = 'Your full e-mail address.';

/** Hosts and steps as the providers publish them (checked in December 2026). */
export const PROVIDERS: ProviderInfo[] = [
  {
    value: 'gmail',
    name: 'Gmail / Google Workspace',
    note: 'Needs an app password',
    server: { host: 'smtp.gmail.com', port: 587, encryption: 'tls' },
    userHint: ADDRESS,
    passwordLabel: 'App password',
    steps: ['Switch on 2-Step Verification in your Google account.', 'Open the page for app passwords and create one with the name “Store”.', 'Paste the 16 letters here. Your normal Google password does not work.'],
    link: { href: 'https://myaccount.google.com/apppasswords', label: 'Open Google app passwords' },
    tip: 'Google limits how many e-mails an account may send in a day. For newsletters choose Brevo or Amazon SES.',
  },
  {
    value: 'zoho',
    name: 'Zoho Mail',
    note: 'Indian data centre',
    server: { host: 'smtppro.zoho.in', port: 465, encryption: 'ssl' },
    userHint: ADDRESS,
    passwordLabel: 'App password',
    steps: ['In Zoho Mail open Settings, then Mail Accounts, and find the SMTP details of your address.', 'Compare the server name: accounts with an own domain use smtppro.zoho.in, free ones smtp.zoho.in.', 'With two-factor login create an app password under accounts.zoho.in, Security, and paste it here.'],
    link: { href: 'https://mail.zoho.in/', label: 'Open Zoho Mail' },
  },
  {
    value: 'hostinger',
    name: 'Hostinger',
    note: 'E-mail from your hosting plan',
    server: { host: 'smtp.hostinger.com', port: 465, encryption: 'ssl' },
    userHint: ADDRESS,
    passwordLabel: 'Password of the mailbox',
    steps: ['In hPanel open Emails and choose your domain.', 'Create a mailbox such as orders@your-domain, or pick an existing one.', 'Enter its address and the password of the mailbox here. It is not your Hostinger login.'],
    link: { href: 'https://hpanel.hostinger.com/', label: 'Open hPanel' },
  },
  {
    value: 'outlook',
    name: 'Microsoft 365',
    note: 'Must be allowed by the admin',
    server: { host: 'smtp.office365.com', port: 587, encryption: 'tls' },
    userHint: ADDRESS,
    passwordLabel: 'Password',
    steps: ['In the Microsoft 365 admin center open Users, Active users, your mailbox, Mail, Manage email apps.', 'Tick “Authenticated SMTP” and save.', 'Enter the address and password here, then press “Check connection”.'],
    link: { href: 'https://admin.microsoft.com/', label: 'Open the admin center' },
    tip: 'From the end of 2026 Microsoft switches this kind of login off unless an admin allows it, and will end it completely later. Another provider is the safer choice.',
  },
  {
    value: 'ses',
    name: 'Amazon SES',
    note: 'For many e-mails, Mumbai region',
    server: { host: 'email-smtp.ap-south-1.amazonaws.com', port: 587, encryption: 'tls' },
    userHint: 'The SMTP user name from SES. It is not an e-mail address.',
    passwordLabel: 'SMTP password',
    steps: ['In the SES console verify your domain and ask for production access. Before that SES only sends to verified addresses.', 'Open SMTP settings and choose “Create SMTP credentials”.', 'Copy the SMTP user name and password here. Your AWS access key does not work.'],
    link: { href: 'https://ap-south-1.console.aws.amazon.com/ses/home', label: 'Open Amazon SES' },
  },
  {
    value: 'brevo',
    name: 'Brevo',
    note: 'Good for newsletters',
    server: { host: 'smtp-relay.brevo.com', port: 587, encryption: 'tls' },
    userHint: 'The login shown on the SMTP page of Brevo.',
    passwordLabel: 'SMTP key',
    steps: ['In Brevo open Settings, then SMTP & API.', 'Copy the login shown there as the user name.', 'Generate an SMTP key and paste it here. An API key does not work.'],
    link: { href: 'https://app.brevo.com/settings/keys/smtp', label: 'Open SMTP & API' },
  },
  {
    value: 'custom',
    name: 'Another provider',
    note: 'Enter the server yourself',
    userHint: 'Often your full e-mail address.',
    passwordLabel: 'Password',
    steps: ['Search the help pages of your provider for “SMTP settings”.', 'Copy the server name, port and encryption.', 'Enter the user name and password of the mailbox.'],
  },
];

export const providerOf = (value: MailProvider) => PROVIDERS.find((provider) => provider.value === value) ?? PROVIDERS[PROVIDERS.length - 1]!;

/** Mailboxes whose domain belongs to somebody else, so its DNS cannot be changed. */
const FREE_MAIL = ['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'yahoo.com', 'yahoo.in', 'yahoo.co.in', 'rediffmail.com', 'icloud.com', 'zohomail.in', 'proton.me'];

export const domainOf = (email: string) => email.split('@')[1]?.toLowerCase() ?? '';
export const isFreeMail = (domain: string) => FREE_MAIL.includes(domain);
