CREATE TABLE "ip_blocks" (
    "id" TEXT NOT NULL,
    "ipAddress" VARCHAR(64) NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "expiresAt" TIMESTAMP(3),
    "blockedById" VARCHAR(36),
    "blockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unblockedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ip_blocks_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ip_blocks_ipAddress_key" ON "ip_blocks"("ipAddress");
CREATE INDEX "ip_blocks_isActive_expiresAt_idx" ON "ip_blocks"("isActive", "expiresAt");

CREATE TABLE "ip_block_events" (
    "id" TEXT NOT NULL,
    "ipAddress" VARCHAR(64) NOT NULL,
    "action" VARCHAR(20) NOT NULL,
    "reason" VARCHAR(500),
    "adminUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ip_block_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ip_block_events_ipAddress_createdAt_idx" ON "ip_block_events"("ipAddress", "createdAt");
CREATE INDEX "ip_block_events_adminUserId_createdAt_idx" ON "ip_block_events"("adminUserId", "createdAt");
ALTER TABLE "ip_block_events" ADD CONSTRAINT "ip_block_events_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
