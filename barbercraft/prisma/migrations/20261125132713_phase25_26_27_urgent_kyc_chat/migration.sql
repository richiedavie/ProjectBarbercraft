-- CreateEnum
CREATE TYPE "KycStatus" AS ENUM ('UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "CapsterTier" AS ENUM ('MITRA_BARU', 'MITRA_AKTIF', 'CAPSTER_TERPERCAYA', 'MASTER_BARBER');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'KYC_VIEWED';
ALTER TYPE "AuditAction" ADD VALUE 'KYC_APPROVED';
ALTER TYPE "AuditAction" ADD VALUE 'KYC_REJECTED';

-- AlterEnum
ALTER TYPE "MediaKind" ADD VALUE 'KYC_ID';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'URGENT_SHIFT_BROADCAST';
ALTER TYPE "NotificationType" ADD VALUE 'ESCROW_ROLLOVER_APPLIED';
ALTER TYPE "NotificationType" ADD VALUE 'KYC_VERIFIED';
ALTER TYPE "NotificationType" ADD VALUE 'KYC_REJECTED';
ALTER TYPE "NotificationType" ADD VALUE 'NEW_BOOKING_MESSAGE';

-- AlterTable
ALTER TABLE "CapsterProfile" ADD COLUMN     "city" TEXT,
ADD COLUMN     "kycMediaId" TEXT,
ADD COLUMN     "kycRejectionReason" TEXT,
ADD COLUMN     "kycStatus" "KycStatus" NOT NULL DEFAULT 'UNVERIFIED',
ADD COLUMN     "kycSubmittedAt" TIMESTAMP(3),
ADD COLUMN     "kycVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION,
ADD COLUMN     "tier" "CapsterTier" NOT NULL DEFAULT 'MITRA_BARU';

-- AlterTable
ALTER TABLE "Shift" ADD COLUMN     "escrowCreditAmount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "heldPaymentOrderId" TEXT,
ADD COLUMN     "urgentBroadcastSentAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "BookingMessage" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "isMasked" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BookingMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BookingMessage_bookingId_createdAt_idx" ON "BookingMessage"("bookingId", "createdAt");

-- CreateIndex
CREATE INDEX "BookingMessage_senderId_idx" ON "BookingMessage"("senderId");

-- CreateIndex
CREATE INDEX "CapsterProfile_kycStatus_idx" ON "CapsterProfile"("kycStatus");

-- CreateIndex
CREATE UNIQUE INDEX "Shift_heldPaymentOrderId_key" ON "Shift"("heldPaymentOrderId");

-- AddForeignKey
ALTER TABLE "BookingMessage" ADD CONSTRAINT "BookingMessage_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingMessage" ADD CONSTRAINT "BookingMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Extend AuditLog_entityType_check to allow 'KYC'
ALTER TABLE "AuditLog" DROP CONSTRAINT "AuditLog_entityType_check";
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_entityType_check" CHECK ("entityType" = ANY (ARRAY['USER'::text, 'REVIEW'::text, 'REPORT'::text, 'BOOKING'::text, 'MEDIA'::text, 'KYC'::text]));
