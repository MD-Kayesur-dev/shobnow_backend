export const NOTIFICATIONS_QUEUE = 'notifications';
export const OTP_EMAIL_JOB = 'send-otp-email';

export interface OtpEmailJobData {
  otpId: string;
  isResend: boolean;
  encryptedCode: string;
  iv: string;
  authTag: string;
}
