-- Phone numbers are optional contact details and may be shared by multiple users.
DROP INDEX IF EXISTS "users_phoneNumber_key";

CREATE INDEX IF NOT EXISTS "users_phoneNumber_idx" ON "users"("phoneNumber");
