CREATE TABLE "activity_logs" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "visitorId" VARCHAR(64),
    "requestId" VARCHAR(64),
    "category" VARCHAR(40) NOT NULL,
    "action" VARCHAR(100) NOT NULL,
    "description" VARCHAR(1000),
    "resource" VARCHAR(150),
    "resourceId" VARCHAR(100),
    "method" VARCHAR(10),
    "path" VARCHAR(1000) NOT NULL,
    "statusCode" INTEGER,
    "ipAddress" VARCHAR(64),
    "userAgent" VARCHAR(500),
    "durationMs" INTEGER,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "activity_logs_userId_createdAt_idx" ON "activity_logs"("userId", "createdAt");
CREATE INDEX "activity_logs_visitorId_createdAt_idx" ON "activity_logs"("visitorId", "createdAt");
CREATE INDEX "activity_logs_requestId_idx" ON "activity_logs"("requestId");
CREATE INDEX "activity_logs_category_createdAt_idx" ON "activity_logs"("category", "createdAt");
CREATE INDEX "activity_logs_action_createdAt_idx" ON "activity_logs"("action", "createdAt");
CREATE INDEX "activity_logs_statusCode_createdAt_idx" ON "activity_logs"("statusCode", "createdAt");
CREATE INDEX "activity_logs_ipAddress_createdAt_idx" ON "activity_logs"("ipAddress", "createdAt");

ALTER TABLE "activity_logs"
ADD CONSTRAINT "activity_logs_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
