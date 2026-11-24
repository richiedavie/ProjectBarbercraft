import { describe, it, expect, beforeEach, vi } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
  createTestBooking,
} from "./helpers";
import { processShiftReminders } from "@/server/services/reminders";
import { GET as shiftRemindersGet } from "@/app/api/cron/shift-reminders/route";

describe("Phase 16 Automated Tests: Schedule & Review Reminders", () => {
  beforeEach(async () => {
    await clearTestDatabase();
    vi.restoreAllMocks();
  });

  it("1. Menolak akses tanpa CRON_SECRET yang valid (401)", async () => {
    process.env.CRON_SECRET = "super-secret-cron-16";
    const req = new Request("http://localhost:3000/api/cron/shift-reminders", {
      headers: { authorization: "Bearer wrong-secret" },
    });
    const res = await shiftRemindersGet(req);
    expect(res.status).toBe(401);
  });

  it("2. Pengingat H-24 terkirim hanya untuk shift di jendela 22–24 jam ke depan, bukan booking mendadak 5 jam lagi", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();
    const now = new Date();

    const shift23h = await createTestShift({
      shopId: owner.profile.id,
      status: "BOOKED",
      startAt: new Date(now.getTime() + 23 * 60 * 60 * 1000),
      endAt: new Date(now.getTime() + 27 * 60 * 60 * 1000),
    });
    await createTestBooking({
      shiftId: shift23h.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    const shift5h = await createTestShift({
      shopId: owner.profile.id,
      status: "BOOKED",
      startAt: new Date(now.getTime() + 5 * 60 * 60 * 1000),
      endAt: new Date(now.getTime() + 9 * 60 * 60 * 1000),
    });
    await createTestBooking({
      shiftId: shift5h.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    const res = await processShiftReminders(now);
    expect(res.sent24h).toBe(1);

    const notifs = await testPrisma.notification.findMany({
      where: { userId: capster.user.id, type: "SHIFT_REMINDER_24H" },
    });
    expect(notifs).toHaveLength(1);
    expect(JSON.stringify(notifs[0].data)).not.toContain(owner.profile.whatsapp);
  });

  it("3. Pengingat H-3 terkirim ke Capster maupun Owner saat startAt <= now + 3 jam", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();
    const now = new Date();

    const shift2h = await createTestShift({
      shopId: owner.profile.id,
      status: "BOOKED",
      startAt: new Date(now.getTime() + 2 * 60 * 60 * 1000),
      endAt: new Date(now.getTime() + 6 * 60 * 60 * 1000),
    });
    await createTestBooking({
      shiftId: shift2h.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    const res = await processShiftReminders(now);
    expect(res.sent3h).toBe(1);

    const capsterNotif = await testPrisma.notification.findFirst({
      where: { userId: capster.user.id, type: "SHIFT_REMINDER_3H" },
    });
    const ownerNotif = await testPrisma.notification.findFirst({
      where: { userId: owner.user.id, type: "OWNER_SHIFT_REMINDER_3H" },
    });
    expect(capsterNotif).not.toBeNull();
    expect(ownerNotif).not.toBeNull();
  });

  it("4. Pengingat ulasan terkirim hanya ke pihak yang belum memberi review setelah 2 jam shift COMPLETED", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();
    const now = new Date();

    const completedShift = await createTestShift({
      shopId: owner.profile.id,
      status: "COMPLETED",
      startAt: new Date(now.getTime() - 10 * 60 * 60 * 1000),
      endAt: new Date(now.getTime() - 3 * 60 * 60 * 1000),
    });
    const booking = await createTestBooking({
      shiftId: completedShift.id,
      capsterId: capster.profile.id,
      status: "COMPLETED",
    });

    // Owner sudah memberi review, capster belum
    await testPrisma.review.create({
      data: {
        bookingId: booking.id,
        reviewerId: owner.user.id,
        revieweeId: capster.user.id,
        rating: 5,
      },
    });

    const res = await processShiftReminders(now);
    expect(res.sentReview).toBe(1);

    const capsterReviewNotif = await testPrisma.notification.findFirst({
      where: { userId: capster.user.id, type: "REVIEW_REMINDER" },
    });
    const ownerReviewNotif = await testPrisma.notification.findFirst({
      where: { userId: owner.user.id, type: "REVIEW_REMINDER" },
    });
    expect(capsterReviewNotif).not.toBeNull();
    expect(ownerReviewNotif).toBeNull();
  });

  it("5. Uji Idempotensi: menjalankan processShiftReminders 2 kali berturut-turut tidak menghasilkan duplikat", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();
    const now = new Date();

    const shift2h = await createTestShift({
      shopId: owner.profile.id,
      status: "BOOKED",
      startAt: new Date(now.getTime() + 2 * 60 * 60 * 1000),
      endAt: new Date(now.getTime() + 6 * 60 * 60 * 1000),
    });
    await createTestBooking({
      shiftId: shift2h.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    const first = await processShiftReminders(now);
    const second = await processShiftReminders(now);

    expect(first.sent3h).toBe(1);
    expect(second.sent3h).toBe(0);

    const count = await testPrisma.notification.count({
      where: { userId: capster.user.id, type: "SHIFT_REMINDER_3H" },
    });
    expect(count).toBe(1);
  });

  it("6. Akun tersuspend tidak menerima pengingat jadwal H-24 maupun H-3", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();
    const now = new Date();

    await testPrisma.user.update({
      where: { id: capster.user.id },
      data: { suspendedAt: now },
    });

    const shift2h = await createTestShift({
      shopId: owner.profile.id,
      status: "BOOKED",
      startAt: new Date(now.getTime() + 2 * 60 * 60 * 1000),
      endAt: new Date(now.getTime() + 6 * 60 * 60 * 1000),
    });
    await createTestBooking({
      shiftId: shift2h.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    const res = await processShiftReminders(now);
    expect(res.sent3h).toBe(0);
    expect(res.sent24h).toBe(0);
  });
});

