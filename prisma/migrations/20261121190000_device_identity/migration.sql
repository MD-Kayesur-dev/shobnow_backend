CREATE TABLE "device_identities" (
    "id" TEXT NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastIpAddress" VARCHAR(64),
    "lastUserAgent" VARCHAR(500),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "device_identities_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "device_identities_tokenHash_key" ON "device_identities"("tokenHash");
CREATE INDEX "device_identities_lastSeenAt_idx" ON "device_identities"("lastSeenAt");

CREATE TABLE "user_devices" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "firstLinkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLinkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "user_devices_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "user_devices_userId_deviceId_key" ON "user_devices"("userId", "deviceId");
CREATE INDEX "user_devices_userId_lastLinkedAt_idx" ON "user_devices"("userId", "lastLinkedAt");
CREATE INDEX "user_devices_deviceId_lastLinkedAt_idx" ON "user_devices"("deviceId", "lastLinkedAt");
ALTER TABLE "user_devices" ADD CONSTRAINT "user_devices_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_devices" ADD CONSTRAINT "user_devices_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "device_identities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "activity_logs" ADD COLUMN "deviceId" TEXT;
CREATE INDEX "activity_logs_deviceId_createdAt_idx" ON "activity_logs"("deviceId", "createdAt");
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "device_identities"("id") ON DELETE SET NULL ON UPDATE CASCADE;
