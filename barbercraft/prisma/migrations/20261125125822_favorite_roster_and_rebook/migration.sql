-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'FAVORITE_SHOP_NEW_SHIFT';

-- CreateTable
CREATE TABLE "FavoriteCapster" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "capsterId" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FavoriteCapster_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FavoriteCapster_shopId_idx" ON "FavoriteCapster"("shopId");

-- CreateIndex
CREATE INDEX "FavoriteCapster_capsterId_idx" ON "FavoriteCapster"("capsterId");

-- CreateIndex
CREATE UNIQUE INDEX "FavoriteCapster_shopId_capsterId_key" ON "FavoriteCapster"("shopId", "capsterId");

-- AddForeignKey
ALTER TABLE "FavoriteCapster" ADD CONSTRAINT "FavoriteCapster_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "BarberProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FavoriteCapster" ADD CONSTRAINT "FavoriteCapster_capsterId_fkey" FOREIGN KEY ("capsterId") REFERENCES "CapsterProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
