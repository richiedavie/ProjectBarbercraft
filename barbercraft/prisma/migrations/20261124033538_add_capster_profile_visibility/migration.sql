-- AlterTable
ALTER TABLE "CapsterProfile" ADD COLUMN "isProfileVisible" BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE INDEX "CapsterProfile_isProfileVisible_idx" ON "CapsterProfile"("isProfileVisible");
