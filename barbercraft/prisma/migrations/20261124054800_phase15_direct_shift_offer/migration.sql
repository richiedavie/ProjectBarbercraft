-- AlterEnum
ALTER TYPE "BookingStatus" ADD VALUE 'INVITED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'SHIFT_INVITATION';
ALTER TYPE "NotificationType" ADD VALUE 'SHIFT_INVITATION_ACCEPTED';
ALTER TYPE "NotificationType" ADD VALUE 'SHIFT_INVITATION_REJECTED';
ALTER TYPE "NotificationType" ADD VALUE 'SHIFT_INVITATION_CANCELLED';
