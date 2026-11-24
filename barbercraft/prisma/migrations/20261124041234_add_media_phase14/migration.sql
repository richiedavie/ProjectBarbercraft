-- CreateEnum
CREATE TYPE "MediaKind" AS ENUM ('AVATAR', 'PORTFOLIO', 'CERTIFICATE', 'SHOP_PHOTO');

-- CreateEnum
CREATE TYPE "MediaVisibility" AS ENUM ('PUBLIC_TO_LOGGED_IN', 'PRIVATE');

-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'MEDIA_REMOVED';

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'MEDIA_REMOVED';

-- CreateTable
CREATE TABLE "Media" (
    "id" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "kind" "MediaKind" NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "label" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "visibility" "MediaVisibility" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removedAt" TIMESTAMP(3),
    "removedById" TEXT,
    "removeReason" TEXT,
    "cleanedAt" TIMESTAMP(3),

    CONSTRAINT "Media_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Media_storageKey_key" ON "Media"("storageKey");

-- CreateIndex
CREATE INDEX "Media_ownerUserId_kind_removedAt_idx" ON "Media"("ownerUserId", "kind", "removedAt");

-- CreateIndex
CREATE INDEX "Media_ownerUserId_createdAt_idx" ON "Media"("ownerUserId", "createdAt");

-- CreateIndex
CREATE INDEX "Media_removedAt_cleanedAt_idx" ON "Media"("removedAt", "cleanedAt");

-- AddForeignKey
ALTER TABLE "Media" ADD CONSTRAINT "Media_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Media" ADD CONSTRAINT "Media_removedById_fkey" FOREIGN KEY ("removedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Extend AuditLog_entityType_check to allow 'MEDIA'
ALTER TABLE "AuditLog" DROP CONSTRAINT "AuditLog_entityType_check";
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_entityType_check" CHECK ("entityType" = ANY (ARRAY['USER'::text, 'REVIEW'::text, 'REPORT'::text, 'BOOKING'::text, 'MEDIA'::text]));

-- Add CHECK constraints on Media
ALTER TABLE "Media" ADD CONSTRAINT "Media_certificate_private_check" CHECK ("kind" <> 'CERTIFICATE' OR "visibility" = 'PRIVATE');
ALTER TABLE "Media" ADD CONSTRAINT "Media_certificate_label_check" CHECK ("kind" <> 'CERTIFICATE' OR "label" IS NOT NULL);
ALTER TABLE "Media" ADD CONSTRAINT "Media_sizeBytes_check" CHECK ("sizeBytes" > 0 AND "sizeBytes" <= 5242880);
ALTER TABLE "Media" ADD CONSTRAINT "Media_mimeType_check" CHECK ("mimeType" IN ('image/jpeg', 'image/png', 'image/webp'));
ALTER TABLE "Media" ADD CONSTRAINT "Media_cleanedAt_check" CHECK ("cleanedAt" IS NULL OR "removedAt" IS NOT NULL);
ALTER TABLE "Media" ADD CONSTRAINT "Media_dimensions_check" CHECK (("width" IS NULL OR "width" > 0) AND ("height" IS NULL OR "height" > 0));
