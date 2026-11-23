-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('USER_SUSPENDED', 'USER_UNSUSPENDED', 'REVIEW_HIDDEN', 'REVIEW_UNHIDDEN', 'REPORT_RESOLVED', 'REPORT_REJECTED', 'NO_SHOW_REVERSED');

-- CreateEnum
CREATE TYPE "ReportType" AS ENUM ('PAYMENT_NOT_RECEIVED', 'NO_SHOW_DISPUTE', 'REVIEW_ABUSE', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'RESOLVED', 'REJECTED');

-- AlterEnum NotificationType: tambahkan nilai enum baru
ALTER TYPE "NotificationType" ADD VALUE 'REPORT_RESOLVED';
ALTER TYPE "NotificationType" ADD VALUE 'NO_SHOW_REVERSED';
ALTER TYPE "NotificationType" ADD VALUE 'REVIEW_HIDDEN';

-- AlterTable Review: tambahkan kolom moderasi
ALTER TABLE "Review" ADD COLUMN "hiddenAt" TIMESTAMP(3),
ADD COLUMN "hiddenById" TEXT,
ADD COLUMN "hiddenReason" TEXT;

-- Constraint CHECK alasan moderasi ulasan jika hiddenAt terisi
ALTER TABLE "Review" ADD CONSTRAINT "Review_hidden_reason_check" CHECK ("hiddenAt" IS NULL OR "hiddenReason" IS NOT NULL);

-- AlterTable User: tambahkan kolom suspend
ALTER TABLE "User" ADD COLUMN "suspendedAt" TIMESTAMP(3),
ADD COLUMN "suspendedReason" TEXT;

-- CreateTable AuditLog
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "metadata" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- Constraint CHECK entityType di AuditLog
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_entityType_check" CHECK ("entityType" IN ('USER', 'REVIEW', 'REPORT', 'BOOKING'));

-- CreateTable Report
CREATE TABLE "Report" (
    "id" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "type" "ReportType" NOT NULL,
    "message" TEXT NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "bookingId" TEXT,
    "transactionId" TEXT,
    "reviewId" TEXT,
    "resolutionNote" TEXT,
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- Constraint CHECK konsistensi status dan resolvedAt Report
ALTER TABLE "Report" ADD CONSTRAINT "Report_resolved_consistency_check" CHECK (("status" = 'OPEN') = ("resolvedAt" IS NULL));

-- Constraint CHECK panjang message Report (10 - 500 karakter)
ALTER TABLE "Report" ADD CONSTRAINT "Report_message_length_check" CHECK (char_length("message") >= 10 AND char_length("message") <= 500);

-- Constraint CHECK referensi wajib per ReportType
ALTER TABLE "Report" ADD CONSTRAINT "Report_type_reference_check" CHECK (
  ("type" = 'NO_SHOW_DISPUTE' AND "bookingId" IS NOT NULL) OR
  ("type" = 'PAYMENT_NOT_RECEIVED' AND "transactionId" IS NOT NULL) OR
  ("type" = 'REVIEW_ABUSE' AND "reviewId" IS NOT NULL) OR
  ("type" = 'OTHER')
);

-- Partial Unique Indexes: Hanya satu laporan OPEN per (reporterId, referensi)
CREATE UNIQUE INDEX "Report_reporterId_bookingId_open_key" ON "Report"("reporterId", "bookingId") WHERE "status" = 'OPEN' AND "bookingId" IS NOT NULL;
CREATE UNIQUE INDEX "Report_reporterId_transactionId_open_key" ON "Report"("reporterId", "transactionId") WHERE "status" = 'OPEN' AND "transactionId" IS NOT NULL;
CREATE UNIQUE INDEX "Report_reporterId_reviewId_open_key" ON "Report"("reporterId", "reviewId") WHERE "status" = 'OPEN' AND "reviewId" IS NOT NULL;

-- CreateIndex
CREATE INDEX "AuditLog_actorId_createdAt_idx" ON "AuditLog"("actorId", "createdAt");
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "Report_status_createdAt_idx" ON "Report"("status", "createdAt");
CREATE INDEX "Report_reporterId_status_idx" ON "Report"("reporterId", "status");

-- CreateIndex
CREATE INDEX "Review_hiddenAt_idx" ON "Review"("hiddenAt");

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_hiddenById_fkey" FOREIGN KEY ("hiddenById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "Review"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- -------------------------------------------------------------
-- PostgreSQL Trigger: Menolak UPDATE, DELETE, dan TRUNCATE pada AuditLog (Append-Only)
-- -------------------------------------------------------------
CREATE OR REPLACE FUNCTION reject_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog bersifat append-only: UPDATE, DELETE, dan TRUNCATE dilarang pada tabel ini.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_log_no_update_delete
BEFORE UPDATE OR DELETE ON "AuditLog"
FOR EACH ROW EXECUTE FUNCTION reject_audit_log_mutation();

CREATE TRIGGER audit_log_no_truncate
BEFORE TRUNCATE ON "AuditLog"
FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_log_mutation();
