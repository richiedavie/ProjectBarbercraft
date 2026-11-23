-- AlterEnum: Tambahkan nilai NO_SHOW ke BookingStatus
ALTER TYPE "BookingStatus" ADD VALUE 'NO_SHOW';

-- AlterTable: Tambahkan field completedAt, noShowReason, noShowAt pada Booking
ALTER TABLE "Booking" ADD COLUMN "completedAt" TIMESTAMP(3),
ADD COLUMN "noShowReason" TEXT,
ADD COLUMN "noShowAt" TIMESTAMP(3);

-- AlterTable: Tambahkan revieweeId (nullable sementara untuk backfill data yang sudah ada)
ALTER TABLE "Review" ADD COLUMN "revieweeId" TEXT;

-- Backfill revieweeId untuk review yang sudah ada (jika ada):
-- Jika reviewer adalah owner shop, maka reviewee adalah user capster.
-- Jika reviewer adalah capster, maka reviewee adalah user owner.
UPDATE "Review" r
SET "revieweeId" = CASE
  WHEN r."reviewerId" = bp."userId" THEN cp."userId"
  ELSE bp."userId"
END
FROM "Booking" b
JOIN "Shift" s ON b."shiftId" = s.id
JOIN "BarberProfile" bp ON s."shopId" = bp.id
JOIN "CapsterProfile" cp ON b."capsterId" = cp.id
WHERE r."bookingId" = b.id;

-- Ubah revieweeId menjadi NOT NULL setelah data terisi
ALTER TABLE "Review" ALTER COLUMN "revieweeId" SET NOT NULL;

-- Tambahkan CHECK constraint untuk rating 1-5
ALTER TABLE "Review" ADD CONSTRAINT "Review_rating_check" CHECK (rating >= 1 AND rating <= 5);

-- Tambahkan CHECK constraint reviewerId <> revieweeId
ALTER TABLE "Review" ADD CONSTRAINT "Review_not_self_review_check" CHECK ("reviewerId" <> "revieweeId");

-- CreateIndex: Tambahkan indeks pada revieweeId
CREATE INDEX "Review_revieweeId_idx" ON "Review"("revieweeId");

-- CreateIndex: Tambahkan indeks pada Shift [status, endAt] untuk kebutuhan cron
CREATE INDEX "Shift_status_endAt_idx" ON "Shift"("status", "endAt");

-- AddForeignKey: Relasi revieweeId ke tabel User
ALTER TABLE "Review" ADD CONSTRAINT "Review_revieweeId_fkey" FOREIGN KEY ("revieweeId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
