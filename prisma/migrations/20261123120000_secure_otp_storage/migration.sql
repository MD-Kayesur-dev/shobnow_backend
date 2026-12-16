-- Existing OTP values were stored in plaintext and cannot be safely migrated
-- into a keyed hash without access to the application's secret. Invalidate them.
DELETE FROM "otps";

ALTER TABLE "otps" DROP COLUMN "code";
ALTER TABLE "otps" ADD COLUMN "codeHash" CHAR(64) NOT NULL;

ALTER TYPE "OtpType" ADD VALUE 'LOGIN';
