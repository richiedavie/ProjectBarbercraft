/*
  Warnings:

  - Added the required column `checkInPin` to the `Shift` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "CheckInMethod" AS ENUM ('GEO', 'PIN', 'ADMIN_OVERRIDE');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'SHIFT_CHECKED_IN';
ALTER TYPE "NotificationType" ADD VALUE 'SHIFT_CHECKIN_MISSING';

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "checkInMethod" "CheckInMethod",
ADD COLUMN     "checkedInAt" TIMESTAMP(3),
ADD COLUMN     "pinAttempts" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "CapsterProfile" ADD COLUMN     "availableDays" INTEGER[] DEFAULT ARRAY[0, 1, 2, 3, 4, 5, 6]::INTEGER[],
ADD COLUMN     "blackoutDates" TEXT[] DEFAULT ARRAY[]::TEXT[];
UPDATE "CapsterProfile"
SET "availableDays" = COALESCE("availableDays", ARRAY[0, 1, 2, 3, 4, 5, 6]::INTEGER[]),
    "blackoutDates" = COALESCE("blackoutDates", ARRAY[]::TEXT[]);

-- AlterTable
ALTER TABLE "Shift" ADD COLUMN     "checkInPin" TEXT;
UPDATE "Shift" SET "checkInPin" = LPAD((FLOOR(RANDOM() * 9000) + 1000)::int::text, 4, '0') WHERE "checkInPin" IS NULL;
ALTER TABLE "Shift" ALTER COLUMN "checkInPin" SET NOT NULL;

-- CreateTable
CREATE TABLE "ShiftTemplate" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "capsterCount" INTEGER NOT NULL DEFAULT 1,
    "payType" "PayType" NOT NULL DEFAULT 'FLAT',
    "payAmount" INTEGER NOT NULL,
    "requiredSkills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShiftTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ShiftTemplate_shopId_idx" ON "ShiftTemplate"("shopId");

-- AddForeignKey
ALTER TABLE "ShiftTemplate" ADD CONSTRAINT "ShiftTemplate_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "BarberProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
