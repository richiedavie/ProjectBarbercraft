-- CreateEnum: Tambahkan enum NotificationType
CREATE TYPE "NotificationType" AS ENUM (
  'APPLICANT_NEW',
  'APPLICANT_ACCEPTED',
  'APPLICANT_REJECTED',
  'BOOKING_CANCELLED',
  'SHIFT_CANCELLED',
  'SHIFT_COMPLETED',
  'SHIFT_BOOKED',
  'SHIFT_EXPIRED',
  'NO_SHOW',
  'REVIEW_RECEIVED'
);

-- CreateTable: Buat tabel Notification
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "data" JSONB NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: Tambahkan indeks pada [userId, readAt]
CREATE INDEX "Notification_userId_readAt_idx" ON "Notification"("userId", "readAt");

-- CreateIndex: Tambahkan indeks pada [userId, createdAt]
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");

-- CreateIndex: Tambahkan indeks pada [createdAt] untuk query pembersihan 90 hari
CREATE INDEX "Notification_createdAt_idx" ON "Notification"("createdAt");

-- AddForeignKey: Relasi Notification ke User
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
