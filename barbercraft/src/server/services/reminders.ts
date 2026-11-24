import { prisma } from "@/lib/prisma";
import { createNotification } from "./notifications";

function formatWibTime(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(date)
    .replace(":", ".");
}

export async function processShiftReminders(now = new Date()) {
  const in22h = new Date(now.getTime() + 22 * 60 * 60 * 1000);
  const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const in3h = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  const ago2h = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const ago14d = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  let sent24h = 0;
  let sent3h = 0;
  let sentReview = 0;

  // 1. Pengingat H-24 Jam (jendela 22–24 jam ke depan)
  const candidates24h = await prisma.booking.findMany({
    where: {
      status: "ACCEPTED",
      reminder24hSentAt: null,
      capster: { user: { suspendedAt: null } },
      shift: {
        status: { in: ["OPEN", "BOOKED"] },
        startAt: { gte: in22h, lte: in24h },
        shop: { user: { suspendedAt: null } },
      },
    },
    include: {
      capster: { select: { userId: true } },
      shift: {
        select: {
          id: true,
          title: true,
          startAt: true,
          shop: { select: { shopName: true } },
        },
      },
    },
  });

  for (const b of candidates24h) {
    await prisma.$transaction(async (tx) => {
      const updated = await tx.booking.updateMany({
        where: { id: b.id, reminder24hSentAt: null },
        data: { reminder24hSentAt: now },
      });
      if (updated.count === 0) return;

      await createNotification(tx, {
        userId: b.capster.userId,
        type: "SHIFT_REMINDER_24H",
        data: {
          shiftId: b.shift.id,
          bookingId: b.id,
          shiftTitle: b.shift.title,
          shopName: b.shift.shop.shopName,
          startTimeWib: formatWibTime(b.shift.startAt),
        },
      });
      sent24h++;
    });
  }

  // 2. Pengingat H-3 Jam (untuk Capster & Owner)
  const candidates3h = await prisma.booking.findMany({
    where: {
      status: "ACCEPTED",
      reminder3hSentAt: null,
      capster: { user: { suspendedAt: null } },
      shift: {
        status: { in: ["OPEN", "BOOKED"] },
        startAt: { gte: now, lte: in3h },
        shop: { user: { suspendedAt: null } },
      },
    },
    include: {
      capster: {
        select: {
          userId: true,
          user: { select: { name: true } },
        },
      },
      shift: {
        select: {
          id: true,
          title: true,
          startAt: true,
          shop: { select: { userId: true, shopName: true } },
        },
      },
    },
  });

  for (const b of candidates3h) {
    await prisma.$transaction(async (tx) => {
      const updated = await tx.booking.updateMany({
        where: { id: b.id, reminder3hSentAt: null },
        data: { reminder3hSentAt: now },
      });
      if (updated.count === 0) return;

      const wibTime = formatWibTime(b.shift.startAt);

      await createNotification(tx, {
        userId: b.capster.userId,
        type: "SHIFT_REMINDER_3H",
        data: {
          shiftId: b.shift.id,
          bookingId: b.id,
          shiftTitle: b.shift.title,
          shopName: b.shift.shop.shopName,
          startTimeWib: wibTime,
        },
      });

      await createNotification(tx, {
        userId: b.shift.shop.userId,
        type: "OWNER_SHIFT_REMINDER_3H",
        data: {
          shiftId: b.shift.id,
          bookingId: b.id,
          shiftTitle: b.shift.title,
          actorName: b.capster.user.name,
          startTimeWib: wibTime,
        },
      });
      sent3h++;
    });
  }

  // 3. Pengingat Ulasan H+2 Jam (untuk pihak yang belum memberi review)
  const candidatesReview = await prisma.booking.findMany({
    where: {
      status: "COMPLETED",
      reviewReminderSentAt: null,
      shift: {
        endAt: { gte: ago14d, lte: ago2h },
      },
    },
    include: {
      capster: {
        select: {
          userId: true,
          user: { select: { suspendedAt: true } },
        },
      },
      shift: {
        select: {
          id: true,
          title: true,
          shop: {
            select: {
              userId: true,
              user: { select: { suspendedAt: true } },
            },
          },
        },
      },
      reviews: {
        select: { reviewerId: true },
      },
    },
  });

  for (const b of candidatesReview) {
    await prisma.$transaction(async (tx) => {
      const updated = await tx.booking.updateMany({
        where: { id: b.id, reviewReminderSentAt: null },
        data: { reviewReminderSentAt: now },
      });
      if (updated.count === 0) return;

      const reviewerIds = new Set(b.reviews.map((r) => r.reviewerId));
      let sentForBooking = false;

      if (!b.capster.user.suspendedAt && !reviewerIds.has(b.capster.userId)) {
        await createNotification(tx, {
          userId: b.capster.userId,
          type: "REVIEW_REMINDER",
          data: {
            shiftId: b.shift.id,
            bookingId: b.id,
            shiftTitle: b.shift.title,
          },
        });
        sentForBooking = true;
      }

      if (!b.shift.shop.user.suspendedAt && !reviewerIds.has(b.shift.shop.userId)) {
        await createNotification(tx, {
          userId: b.shift.shop.userId,
          type: "REVIEW_REMINDER",
          data: {
            shiftId: b.shift.id,
            bookingId: b.id,
            shiftTitle: b.shift.title,
          },
        });
        sentForBooking = true;
      }

      if (sentForBooking) sentReview++;
    });
  }

  return { sent24h, sent3h, sentReview };
}

