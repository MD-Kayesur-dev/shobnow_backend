import { baseEmailTemplate } from './base-email.template';

type OtpEmailCopy = {
  subject: string;
  heading: string;
  welcome?: string;
  intro: string;
  ignore: string;
};

const OTP_COPY: Record<string, OtpEmailCopy> = {
  ACCOUNT_VERIFY: {
    subject: 'Verify your Shop Now email address',
    heading: 'Verify your email address',
    welcome: 'Welcome to Shop Now!',
    intro:
      'Thanks for creating your account. Enter the verification code below to confirm your email address and finish setting up your account.',
    ignore: "If you didn’t create a Shop Now account, you can safely ignore this email.",
  },
  LOGIN: {
    subject: 'Your Shop Now sign-in code',
    heading: 'Confirm your sign-in',
    intro:
      'Enter the verification code below to securely sign in to your Shop Now account.',
    ignore: "If you didn’t try to sign in, you can safely ignore this email.",
  },
  PASSWORD_RESET: {
    subject: 'Your Shop Now password reset code',
    heading: 'Reset your password',
    intro:
      'Use the verification code below to continue resetting your Shop Now password.',
    ignore: "If you didn’t request a password reset, you can safely ignore this email.",
  },
  EMAIL_CHANGE: {
    subject: 'Verify your new Shop Now email address',
    heading: 'Verify your new email address',
    intro:
      'Enter the verification code below to confirm the new email address for your Shop Now account.',
    ignore: "If you didn’t request this change, you can safely ignore this email.",
  },
};

export const OTP_EMAIL_SUBJECT = OTP_COPY.ACCOUNT_VERIFY.subject;

export const getOtpEmailContent = (
  otpCode: string,
  type: string = 'ACCOUNT_VERIFY',
  _isResend: boolean = false,
): { subject: string; html: string; text: string } => {
  const safeCode = otpCode.replace(/[^0-9]/g, '').slice(0, 6);
  const copy = OTP_COPY[type] ?? OTP_COPY.ACCOUNT_VERIFY;
  const welcome = copy.welcome
    ? `<h2 style="margin:0 0 14px;color:#e72c7e;font-family:Arial,Helvetica,sans-serif;font-size:24px;line-height:32px;font-weight:700;text-align:center;">${copy.welcome}</h2>`
    : '';

  const content = `
    ${welcome}
    <p style="margin:0 auto 28px;max-width:520px;color:#23365c;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:26px;text-align:center;">${copy.intro}</p>
    <table role="presentation" align="center" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto 24px;border-collapse:separate;">
      <tr><td class="otp-code-cell" align="center" style="padding:18px 28px;border:2px solid #f487c5;border-radius:18px;background-color:#fff5fb;color:#e72c7e;font-family:Arial,Helvetica,sans-serif;font-size:48px;line-height:58px;font-weight:700;letter-spacing:12px;white-space:nowrap;">${safeCode}</td></tr>
    </table>
    <p style="margin:0 0 8px;color:#23365c;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;text-align:center;">This code is valid for <strong>10 minutes</strong>.</p>
    <p style="margin:0 0 24px;color:#23365c;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;text-align:center;"><strong style="color:#e72c7e;">For your security,</strong> never share this code with anyone.</p>
    <p style="margin:0 auto 24px;max-width:520px;color:#23365c;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;text-align:center;">${copy.ignore}</p>
    <p style="margin:0;color:#23365c;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;text-align:center;">Thank you,<br><strong style="color:#e72c7e;">Shop Now Team</strong></p>
  `;

  const text = `${copy.heading}\n\n${copy.welcome ? `${copy.welcome}\n\n` : ''}${copy.intro}\n\n${safeCode}\n\nThis code is valid for 10 minutes.\nFor your security, never share this code with anyone.\n\n${copy.ignore}\n\nThank you,\nShop Now Team`;

  return {
    subject: copy.subject,
    html: baseEmailTemplate(copy.heading, content),
    text,
  };
};
