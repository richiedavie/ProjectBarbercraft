/*
  Warnings:

  - You are about to drop the column `experience` on the `CapsterProfile` table. All the data in the column will be lost.
  - You are about to drop the column `capsterId` on the `Transaction` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "Transaction" DROP CONSTRAINT "Transaction_bookingId_fkey";

-- DropForeignKey
ALTER TABLE "Transaction" DROP CONSTRAINT "Transaction_capsterId_fkey";

-- AlterTable
ALTER TABLE "CapsterProfile" DROP COLUMN "experience",
ALTER COLUMN "experienceYears" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Transaction" DROP COLUMN "capsterId",
ALTER COLUMN "status" SET DEFAULT 'PENDING';

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;
