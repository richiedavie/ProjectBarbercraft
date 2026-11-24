import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { calculatePlatformFee, getPaymentDriver } from "@/server/payments";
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

  const shiftAmount = booking.shift.payAmount;
  const platformFee = calculatePlatformFee(shiftAmount);
  const totalAmount = shiftAmount + platformFee;
  const isSandbox = getPaymentDriver().providerName === "sandbox";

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

