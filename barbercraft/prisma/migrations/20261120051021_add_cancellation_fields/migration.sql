-- CreateEnum
CREATE TYPE "CancelActor" AS ENUM ('OWNER', 'CAPSTER', 'SYSTEM');

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "cancelledBy" "CancelActor";

-- AlterTable
ALTER TABLE "Shift" ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "cancelledBy" "CancelActor";
