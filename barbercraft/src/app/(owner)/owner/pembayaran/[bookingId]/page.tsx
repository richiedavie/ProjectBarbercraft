import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { calculatePlatformFee, getPaymentDriver } from "@/server/payments";
import {
  generateQrCodeDataUrl,
  syncPaymentOrderWithGateway,
} from "@/server/services/payments";
import { OwnerPaymentView } from "@/components/owner/OwnerPaymentView";

interface PageProps {
  params: Promise<{ bookingId: string }>;
}

export default async function OwnerPaymentPage({ params }: PageProps) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.suspendedAt) redirect("/ditangguhkan");
  if (user.role !== "OWNER" || !user.barberProfile) {
    redirect("/capster");
  }

  const { bookingId } = await params;

  const initialCheck = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      status: true,
      shift: { select: { shop: { select: { userId: true } } } },
      paymentOrder: { select: { status: true } },
    },
  });

  if (!initialCheck || initialCheck.shift.shop.userId !== user.id) {
    notFound();
  }

  // Active Reconciliation saat Owner diarahkan balik / membuka halaman pembayaran
  if (
    initialCheck.status === "AWAITING_PAYMENT" &&
    initialCheck.paymentOrder?.status === "PENDING"
  ) {
    try {
      await syncPaymentOrderWithGateway(bookingId, { ownerUserId: user.id });
    } catch (err) {
      console.error("[OwnerPaymentPage] Gagal sinkronisasi aktif pembayaran:", err);
    }
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      paymentOrder: true,
      capster: {
        include: {
          user: { select: { name: true } },
        },
      },
      shift: {
        include: {
          shop: { select: { id: true, userId: true } },
        },
      },
    },
  });

  if (!booking || booking.shift.shop.userId !== user.id) {
    notFound();
  }

  const shiftAmount = booking.agreedPayAmount ?? booking.shift.payAmount;
  const platformFee = calculatePlatformFee(shiftAmount);
  const totalAmount = shiftAmount + platformFee;
  const isSandbox = getPaymentDriver().providerName === "sandbox";

  const qrDataUrl = booking.paymentOrder?.qrString
    ? await generateQrCodeDataUrl(booking.paymentOrder.qrString)
    : null;

  return (
    <OwnerPaymentView
      bookingId={booking.id}
      bookingStatus={booking.status}
      shiftTitle={booking.shift.title}
      shiftDate={booking.shift.date.toISOString()}
      shiftStartAt={booking.shift.startAt.toISOString()}
      shiftEndAt={booking.shift.endAt.toISOString()}
      capsterName={booking.capster.user.name}
      shiftAmount={shiftAmount}
      platformFee={platformFee}
      totalAmount={totalAmount}
      isSandbox={isSandbox}
      initialOrder={
        booking.paymentOrder
          ? {
              id: booking.paymentOrder.id,
              externalId: booking.paymentOrder.externalId,
              channel: booking.paymentOrder.channel,
              shiftAmount: booking.paymentOrder.shiftAmount,
              platformFee: booking.paymentOrder.platformFee,
              totalAmount: booking.paymentOrder.totalAmount,
              status: booking.paymentOrder.status,
              qrString: booking.paymentOrder.qrString,
              qrDataUrl,
              checkoutUrl: booking.paymentOrder.checkoutUrl,
              expiresAt: booking.paymentOrder.expiresAt.toISOString(),
              paidAt: booking.paymentOrder.paidAt
                ? booking.paymentOrder.paidAt.toISOString()
                : null,
            }
          : null
      }
    />
  );
}
