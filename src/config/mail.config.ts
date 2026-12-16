import { registerAs } from '@nestjs/config';

export default registerAs('mail', () => ({
  host: process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD
    ? 'smtp.gmail.com'
    : process.env.SMTP_HOST,
  port: process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD
    ? 587
    : parseInt(process.env.SMTP_PORT as string, 10),
  secure: process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD
    ? false
    : process.env.SMTP_SECURE === 'true',
  user: process.env.GMAIL_USER || process.env.SMTP_USER,
  pass: (
    process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, '') || process.env.SMTP_PASS
  )?.replace(/^["']|["']$/g, ''),
  from: process.env.NOTIFICATION_EMAIL || process.env.SMTP_FROM || process.env.GMAIL_USER,
}));
