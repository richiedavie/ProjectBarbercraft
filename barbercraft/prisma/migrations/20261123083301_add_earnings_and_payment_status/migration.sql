-- 1. Tambah nilai enum NotificationType EARNING_PAID
ALTER TYPE "NotificationType" ADD VALUE 'EARNING_PAID';

-- 2. Tambah kolom paidAt pada Transaction
ALTER TABLE "Transaction" ADD COLUMN "paidAt" TIMESTAMP(3);

-- 3. Update paidAt untuk EARNING COMPLETED yang kosong
UPDATE "Transaction" SET "paidAt" = "createdAt" WHERE "type" = 'EARNING' AND "status" = 'COMPLETED' AND "paidAt" IS NULL;

-- 4. Tambah constraint CHECK Transaction amount > 0
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_amount_positive_check" CHECK ("amount" > 0);

-- 5. Tambah constraint CHECK Shift payAmount > 0
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_payAmount_positive_check" CHECK ("payAmount" > 0);

-- 6. Tambah dua CREATE INDEX pada Transaction
CREATE INDEX "Transaction_userId_createdAt_idx" ON "Transaction"("userId", "createdAt");
CREATE INDEX "Transaction_userId_status_idx" ON "Transaction"("userId", "status");
