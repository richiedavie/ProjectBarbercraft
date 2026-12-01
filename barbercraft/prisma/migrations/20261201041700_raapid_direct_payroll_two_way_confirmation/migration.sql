-- AlterEnum
ALTER TYPE "MediaKind" ADD VALUE 'PAYMENT_PROOF';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'PAYOUT_MARKED_PAID';
ALTER TYPE "NotificationType" ADD VALUE 'PAYOUT_CONFIRMED_BY_CAPSTER';
ALTER TYPE "NotificationType" ADD VALUE 'PAYOUT_DISPUTED';

-- AlterEnum
ALTER TYPE "TransactionStatus" ADD VALUE 'AWAITING_CONFIRMATION';

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "confirmedByCapsterAt" TIMESTAMP(3),
ADD COLUMN     "disputeReason" TEXT,
ADD COLUMN     "markedPaidAt" TIMESTAMP(3),
ADD COLUMN     "payoutMethod" TEXT,
ADD COLUMN     "payoutNote" TEXT,
ADD COLUMN     "proofMediaId" TEXT;

-- CreateIndex
CREATE INDEX "Transaction_proofMediaId_idx" ON "Transaction"("proofMediaId");

-- CreateIndex
CREATE INDEX "Transaction_status_markedPaidAt_idx" ON "Transaction"("status", "markedPaidAt");

