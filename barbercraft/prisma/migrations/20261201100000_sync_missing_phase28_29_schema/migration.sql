-- Sync missing schema objects from empty 20261129015310_phase28_29_negotiation_tip_invoice migration

DO $$ BEGIN
    CREATE TYPE "CounterOfferStatus" AS ENUM ('NONE', 'PENDING', 'ACCEPTED', 'REJECTED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "TipStatus" AS ENUM ('PENDING', 'PAID', 'DISBURSED', 'EXPIRED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COUNTER_OFFER_SUBMITTED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COUNTER_OFFER_DECIDED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'TIP_RECEIVED';

ALTER TABLE "Booking"
    ADD COLUMN IF NOT EXISTS "agreedPayAmount" INTEGER,
    ADD COLUMN IF NOT EXISTS "counterOfferReason" TEXT,
    ADD COLUMN IF NOT EXISTS "counterOfferStatus" "CounterOfferStatus" NOT NULL DEFAULT 'NONE',
    ADD COLUMN IF NOT EXISTS "proposedPayAmount" INTEGER;

ALTER TABLE "PaymentOrder"
    ADD COLUMN IF NOT EXISTS "invoiceNumber" TEXT;

ALTER TABLE "Transaction"
    ADD COLUMN IF NOT EXISTS "receiptNumber" TEXT;

CREATE TABLE IF NOT EXISTS "BookingTip" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "capsterId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "channel" "PaymentChannel",
    "externalOrderId" TEXT,
    "qrString" TEXT,
    "checkoutUrl" TEXT,
    "status" "TipStatus" NOT NULL DEFAULT 'PENDING',
    "payoutExternalId" TEXT,
    "paidAt" TIMESTAMP(3),
    "disbursedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BookingTip_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "BookingTip_bookingId_key" ON "BookingTip"("bookingId");
CREATE UNIQUE INDEX IF NOT EXISTS "BookingTip_externalOrderId_key" ON "BookingTip"("externalOrderId");
CREATE UNIQUE INDEX IF NOT EXISTS "BookingTip_payoutExternalId_key" ON "BookingTip"("payoutExternalId");
CREATE INDEX IF NOT EXISTS "BookingTip_ownerId_idx" ON "BookingTip"("ownerId");
CREATE INDEX IF NOT EXISTS "BookingTip_capsterId_idx" ON "BookingTip"("capsterId");
CREATE UNIQUE INDEX IF NOT EXISTS "PaymentOrder_invoiceNumber_key" ON "PaymentOrder"("invoiceNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "Transaction_receiptNumber_key" ON "Transaction"("receiptNumber");

DO $$ BEGIN
    ALTER TABLE "BookingTip"
        ADD CONSTRAINT "BookingTip_bookingId_fkey"
        FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;
