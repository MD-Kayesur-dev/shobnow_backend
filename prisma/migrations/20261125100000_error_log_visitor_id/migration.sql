ALTER TABLE "error_logs" ADD COLUMN "visitorId" VARCHAR(64);

CREATE INDEX "error_logs_visitorId_createdAt_idx" ON "error_logs"("visitorId", "createdAt");
