-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'EXPORT_CSV';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'SHIFT_REMINDER_24H';
ALTER TYPE "NotificationType" ADD VALUE 'SHIFT_REMINDER_3H';
ALTER TYPE "NotificationType" ADD VALUE 'OWNER_SHIFT_REMINDER_3H';
ALTER TYPE "NotificationType" ADD VALUE 'REVIEW_REMINDER';

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "reminder24hSentAt" TIMESTAMP(3),
ADD COLUMN     "reminder3hSentAt" TIMESTAMP(3),
ADD COLUMN     "reviewReminderSentAt" TIMESTAMP(3);
