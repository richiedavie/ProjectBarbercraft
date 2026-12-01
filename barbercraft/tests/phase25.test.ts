import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
  createTestBooking,
} from "./helpers";
import { isUrgentShift } from "@/lib/urgent";
import { getCapsterFeedShifts } from "@/lib/queries/capster";
import { createShift } from "@/server/services/shifts";
import { broadcastUrgentShiftStandalone } from "@/server/services/urgent";
import { getWibDateString } from "@/lib/format";

describe("Phase 25 Automated Tests: SOS Urgent Shift", () => {
  beforeEach(async () => {
    await clearTestDatabase();
  });

  it("1. Deteksi isUrgentShift (<= 6 jam vs > 6 jam) dan pengurutan teratas di feed Capster", async () => {
    const now = new Date();
    const in2Hours = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    const in6Hours = new Date(now.getTime() + 6 * 60 * 60 * 1000);
    const in8Hours = new Date(now.getTime() + 8 * 60 * 60 * 1000);
    const past1Hour = new Date(now.getTime() - 1 * 60 * 60 * 1000);

    expect(isUrgentShift(in2Hours, now, "OPEN")).toBe(true);
    expect(isUrgentShift(in6Hours, now, "OPEN")).toBe(true);
    expect(isUrgentShift(in8Hours, now, "OPEN")).toBe(false);
    expect(isUrgentShift(past1Hour, now, "OPEN")).toBe(false);
    expect(isUrgentShift(in2Hours, now, "BOOKED")).toBe(false);

    const owner = await createTestOwner();
    const capster = await createTestCapster();

    const normalShift = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      endAt: new Date(now.getTime() + 30 * 60 * 60 * 1000),
    });
    const urgentShift = await createTestShift({
      shopId: owner.profile.id,
      startAt: in2Hours,
      endAt: new Date(now.getTime() + 6 * 60 * 60 * 1000),
    });

    const feed = await getCapsterFeedShifts(capster.profile.id);
    expect(feed).toHaveLength(2);
    expect(feed[0].id).toBe(urgentShift.id);
    expect(feed[0].isUrgent).toBe(true);
    expect(feed[1].id).toBe(normalShift.id);
    expect(feed[1].isUrgent).toBe(false);
  });

  it("2. Broadcast SOS terarah hanya ke capster tersedia dalam radius <= 15 km dan idempotent", async () => {
    const owner = await createTestOwner({ shopName: "Roots Kemang" });
    // Set koordinat barbershop di Kemang, Jakarta Selatan
    await testPrisma.barberProfile.update({
      where: { id: owner.profile.id },
      data: { latitude: -6.2607, longitude: 106.8133, city: "Jakarta Selatan" },
    });

    const capNear = await createTestCapster({ name: "Capster Dekat" });
    const capFar = await createTestCapster({ name: "Capster Jauh" });
    const capBlackout = await createTestCapster({ name: "Capster Libur" });
    const capBusy = await createTestCapster({ name: "Capster Sibuk" });
    const capHidden = await createTestCapster({ name: "Capster Tersembunyi" });

    const now = new Date();
    const startAt = new Date(now.getTime() + 3 * 60 * 60 * 1000);
    const endAt = new Date(now.getTime() + 7 * 60 * 60 * 1000);
    const ymdWib = getWibDateString(startAt);

    // ~2 km dari Kemang
    await testPrisma.capsterProfile.update({
      where: { id: capNear.profile.id },
      data: { latitude: -6.25, longitude: 106.82 },
    });
    // ~50 km (Bogor) -> harus dikecualikan
    await testPrisma.capsterProfile.update({
      where: { id: capFar.profile.id },
      data: { latitude: -6.5971, longitude: 106.806 },
    });
    // Dekat tapi blackout pada tanggal shift
    await testPrisma.capsterProfile.update({
      where: { id: capBlackout.profile.id },
      data: { latitude: -6.255, longitude: 106.815, blackoutDates: [ymdWib] },
    });
    // Dekat tapi punya booking ACCEPTED yang bertabrakan
    await testPrisma.capsterProfile.update({
      where: { id: capBusy.profile.id },
      data: { latitude: -6.255, longitude: 106.815 },
    });
    const otherOwner = await createTestOwner();
    const conflictShift = await createTestShift({
      shopId: otherOwner.profile.id,
      startAt,
      endAt,
    });
    await createTestBooking({
      shiftId: conflictShift.id,
      capsterId: capBusy.profile.id,
      status: "ACCEPTED",
    });
    // Dekat tapi isProfileVisible = false
    await testPrisma.capsterProfile.update({
      where: { id: capHidden.profile.id },
      data: { latitude: -6.255, longitude: 106.815, isProfileVisible: false },
    });

    // Buat shift mendesak secara langsung via testPrisma untuk menguji broadcastUrgentShiftStandalone
    const urgentShift = await testPrisma.shift.create({
      data: {
        shopId: owner.profile.id,
        title: "Shift SOS Kemang",
        date: startAt,
        startTime: "14.00",
        endTime: "18.00",
        startAt,
        endAt,
        payAmount: 300000,
        checkInPin: "4321",
        capsterCount: 1,
        status: "OPEN",
      },
    });

    const firstRun = await broadcastUrgentShiftStandalone(urgentShift.id, now);
    expect(firstRun.skipped).toBe(false);
    expect(firstRun.sentCount).toBe(1);

    const notifs = await testPrisma.notification.findMany({
      where: { type: "URGENT_SHIFT_BROADCAST" },
    });
    expect(notifs).toHaveLength(1);
    expect(notifs[0].userId).toBe(capNear.user.id);

    // Panggilan kedua harus idempotent (skipped = true, 0 notifikasi tambahan)
    const secondRun = await broadcastUrgentShiftStandalone(urgentShift.id, now);
    expect(secondRun.skipped).toBe(true);
    expect(secondRun.sentCount).toBe(0);

    // Juga uji trigger otomatis via createShift untuk shift <= 6 jam dengan fallback kota
    await testPrisma.barberProfile.update({
      where: { id: otherOwner.profile.id },
      data: { latitude: null, longitude: null, city: "Bandung" },
    });
    const capBandung = await createTestCapster({ name: "Capster Bandung" });
    await testPrisma.capsterProfile.update({
      where: { id: capBandung.profile.id },
      data: { city: "Bandung" },
    });

    // Gunakan tanggal hari ini/besok WIB yang < 6 jam dari fixedNow
    const fixedNow = new Date("2026-12-01T03:00:00.000Z"); // 10:00 WIB
    const createdAuto = await createShift({
      shopId: otherOwner.profile.id,
      data: {
        title: "Shift SOS Bandung",
        date: "2026-12-01",
        startTime: "13.00", // 13:00 WIB -> 3 jam dari 10:00 WIB
        endTime: "17.00",
        payAmount: 250000,
        capsterCount: 1,
        requiredSkills: ["Classic Cut"],
        notifyFavorites: false,
      },
      now: fixedNow,
    });
    expect(createdAuto.urgentBroadcastSentAt).not.toBeNull();
    const bandungNotifs = await testPrisma.notification.findMany({
      where: {
        userId: capBandung.user.id,
        type: "URGENT_SHIFT_BROADCAST",
      },
    });
    expect(bandungNotifs).toHaveLength(1);
  });
});

