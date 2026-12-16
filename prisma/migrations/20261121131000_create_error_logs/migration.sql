CREATE TABLE "error_logs" (
    "id" TEXT NOT NULL,
    "requestId" VARCHAR(64) NOT NULL,
    "level" VARCHAR(10) NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "errorCode" VARCHAR(100) NOT NULL,
    "errorType" VARCHAR(150) NOT NULL,
    "message" VARCHAR(2000) NOT NULL,
    "path" VARCHAR(1000) NOT NULL,
    "method" VARCHAR(10) NOT NULL,
    "userId" TEXT,
    "ipAddress" VARCHAR(64),
    "userAgent" VARCHAR(500),
    "stack" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "error_logs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "error_logs_requestId_key" ON "error_logs"("requestId");
CREATE INDEX "error_logs_createdAt_idx" ON "error_logs"("createdAt");
CREATE INDEX "error_logs_statusCode_createdAt_idx" ON "error_logs"("statusCode", "createdAt");
CREATE INDEX "error_logs_level_createdAt_idx" ON "error_logs"("level", "createdAt");
CREATE INDEX "error_logs_method_createdAt_idx" ON "error_logs"("method", "createdAt");

ALTER TABLE "error_logs"
ADD CONSTRAINT "error_logs_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
