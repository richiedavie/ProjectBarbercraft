import { describe, it, expect, beforeEach, vi } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
  createTestBooking,
} from "./helpers";
import {
  createShift,
  createBulkShifts,
  autoCompleteOverdueBookings,
} from "@/server/services/shifts";
import { checkInBooking } from "@/server/services/checkin";
import { markBookingNoShow } from "@/server/services/bookings";
import { createReport } from "@/server/services/reports";
import { reverseNoShowToCompleted } from "@/server/services/admin";
import { getAdminReports } from "@/lib/queries/admin";
import { getUserNotifications } from "@/server/services/notifications";
import { NotificationDataSchema } from "@/lib/validations/notification";
import { DomainError } from "@/server/errors";

describe("Phase 19 Automated Tests: Shift Attendance Verification (Geo-Check-In & PIN)", () => {
  beforeEach(async () => {
    await clearTestDatabase();
    vi.restoreAllMocks();
  });

  it("1. createShift dan createBulkShifts selalu otomatis men-generate checkInPin 4 digit angka", async () => {
    const { profile: shop } = await createTestOwner();

    const singleShift = await createShift({
      shopId: shop.id,
      data: {
        title: "Shift Single PIN",
        date: "2027-05-10",
        startTime: "10.00",
        endTime: "18.00",
        payAmount: 250000,
        capsterCount: 1,
        requiredSkills: ["Classic Cut"],
      },
    });
    expect(singleShift.checkInPin).toMatch(/^\d{4}$/);

    const bulkShifts = await createBulkShifts({
      shopId: shop.id,
      now: new Date("2027-05-01T08:00:00+07:00"),
      data: {
        title: "Shift Bulk PIN",
        dates: ["2027-05-11", "2027-05-12", "2027-05-13"],
        startTime: "09.00",
        endTime: "17.00",
        payAmount: 260000,
        capsterCount: 1,
        requiredSkills: ["Skin Fade"],
      },
    });
    expect(bulkShifts).toHaveLength(3);
    for (const s of bulkShifts) {
      expect(s.checkInPin).toMatch(/^\d{4}$/);
    }
  });

  it("2. Menolak check-in di luar jendela waktu (> 30 menit sebelum startAt atau setelah endAt lewat)", async () => {
    const { profile: shop } = await createTestOwner();
    const { profile: capster } = await createTestCapster();

    const startAt = new Date("2027-06-01T10:00:00+07:00");
    const endAt = new Date("2027-06-01T18:00:00+07:00");

    const shift = await createTestShift({
      shopId: shop.id,
      startAt,
      endAt,
      checkInPin: "4829",
    });
    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.id,
      status: "ACCEPTED",
    });

    // Terlalu awal: 31 menit sebelum startAt
    await expect(
      checkInBooking({
        capsterProfileId: capster.id,
        now: new Date(startAt.getTime() - 31 * 60 * 1000),
        input: {
          bookingId: booking.id,
          method: "PIN",
          pin: "4829",
        },
      })
    ).rejects.toThrow(/30 menit sebelum/i);

    // Terlambat: 1 menit setelah endAt lewat
    await expect(
      checkInBooking({
        capsterProfileId: capster.id,
        now: new Date(endAt.getTime() + 60 * 1000),
        input: {
          bookingId: booking.id,
          method: "PIN",
          pin: "4829",
        },
      })
    ).rejects.toThrow(/berakhir/i);

    // Tepat di batas H-30 menit harus diizinkan
    const okBooking = await checkInBooking({
      capsterProfileId: capster.id,
      now: new Date(startAt.getTime() - 30 * 60 * 1000),
      input: {
        bookingId: booking.id,
        method: "PIN",
        pin: "4829",
      },
    });
    expect(okBooking.checkedInAt).not.toBeNull();
    expect(okBooking.checkInMethod).toBe("PIN");
  });

  it("3. Check-in GEO: sukses jika jarak <= 150m, ditolak jika > 150m, dan koordinat capster tidak pernah disimpan atau di-log", async () => {
    const logSpy = vi.spyOn(console, "log");
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    // Set koordinat barbershop (Kemang, Jakarta Selatan)
    const shopLat = -6.2607;
    const shopLng = 106.8133;
    await testPrisma.barberProfile.update({
      where: { id: owner.profile.id },
      data: { latitude: shopLat, longitude: shopLng },
    });

    const startAt = new Date("2027-06-05T10:00:00+07:00");
    const endAt = new Date("2027-06-05T18:00:00+07:00");
    const shift = await createTestShift({
      shopId: owner.profile.id,
      startAt,
      endAt,
    });
    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    // 1. Jarak jauh (~550m dari gerai) -> harus ditolak
    const farLat = -6.2657;
    const farLng = 106.8133;
    await expect(
      checkInBooking({
        capsterProfileId: capster.profile.id,
        now: new Date("2027-06-05T09:45:00+07:00"),
        input: {
          bookingId: booking.id,
          method: "GEO",
          latitude: farLat,
          longitude: farLng,
        },
      })
    ).rejects.toThrow(/maksimal 150 meter/i);

    // 2. Jarak dekat (~55m dari gerai) -> harus sukses
    const nearLat = -6.2612;
    const nearLng = 106.8133;
    const updated = await checkInBooking({
      capsterProfileId: capster.profile.id,
      now: new Date("2027-06-05T09:50:00+07:00"),
      input: {
        bookingId: booking.id,
        method: "GEO",
        latitude: nearLat,
        longitude: nearLng,
      },
    });

    expect(updated.checkedInAt).toEqual(new Date("2027-06-05T09:50:00+07:00"));
    expect(updated.checkInMethod).toBe("GEO");

    // Pastikan Owner mendapat notifikasi SHIFT_CHECKED_IN dan tidak ada koordinat / nomor WA tersimpan
    const ownerNotifs = await getUserNotifications(owner.user.id);
    const checkInNotif = ownerNotifs.find((n) => n.type === "SHIFT_CHECKED_IN");
    expect(checkInNotif).toBeDefined();
    const serializedNotif = JSON.stringify(checkInNotif?.data ?? {});
    expect(serializedNotif).not.toContain(String(nearLat));
    expect(serializedNotif).not.toContain(String(nearLng));
    expect(serializedNotif).not.toContain(capster.profile.whatsapp);

    // Pastikan console.log tidak pernah mencetak koordinat capster
    const allLogs = logSpy.mock.calls.map((args) => JSON.stringify(args)).join(" ");
    expect(allLogs).not.toContain(String(nearLat));
    expect(allLogs).not.toContain(String(farLat));

    // Pastikan NotificationDataSchema menolak nomor WA/HP
    expect(() =>
      NotificationDataSchema.parse({
        shiftTitle: "Shift Hubungi 081234567890",
      })
    ).toThrow();
  });

  it("4. Check-in PIN: sukses dengan PIN benar, salah menaikkan pinAttempts atomik, dan terkunci otomatis setelah 5 gagal", async () => {
    const owner = await createTestOwner();
    const capster1 = await createTestCapster();
    const capster2 = await createTestCapster();

    const startAt = new Date("2027-06-10T10:00:00+07:00");
    const endAt = new Date("2027-06-10T18:00:00+07:00");
    const shift = await createTestShift({
      shopId: owner.profile.id,
      capsterCount: 2,
      startAt,
      endAt,
      checkInPin: "7391",
    });

    const b1 = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster1.profile.id,
      status: "ACCEPTED",
    });
    const b2 = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster2.profile.id,
      status: "ACCEPTED",
    });

    const checkTime = new Date("2027-06-10T09:55:00+07:00");

    // 5 kali salah berturut-turut pada b1
    for (let i = 1; i <= 5; i++) {
      await expect(
        checkInBooking({
          capsterProfileId: capster1.profile.id,
          now: checkTime,
          input: {
            bookingId: b1.id,
            method: "PIN",
            pin: "0000",
          },
        })
      ).rejects.toThrow(DomainError);
    }

    const lockedBooking = await testPrisma.booking.findUniqueOrThrow({
      where: { id: b1.id },
    });
    expect(lockedBooking.pinAttempts).toBe(5);
    expect(lockedBooking.checkedInAt).toBeNull();

    // Percobaan ke-6 dengan PIN BENAR harus tetap ditolak karena sudah terkunci (>= 5)
    await expect(
      checkInBooking({
        capsterProfileId: capster1.profile.id,
        now: checkTime,
        input: {
          bookingId: b1.id,
          method: "PIN",
          pin: "7391",
        },
      })
    ).rejects.toThrow(/terkunci|dikunci/i);

    // Sementara capster2 dengan PIN benar langsung berhasil
    const ok2 = await checkInBooking({
      capsterProfileId: capster2.profile.id,
      now: checkTime,
      input: {
        bookingId: b2.id,
        method: "PIN",
        pin: "7391",
      },
    });
    expect(ok2.checkedInAt).toEqual(checkTime);
    expect(ok2.checkInMethod).toBe("PIN");
  });

  it("5. Cron complete-shifts (SHIFT_CHECKIN_MISSING idempotent) serta bukti kehadiran & ADMIN_OVERRIDE pada sengketa Admin", async () => {
    const admin = await testPrisma.user.create({
      data: { email: "admin_p19@test.com", name: "Admin P19", role: "ADMIN" },
    });
    const owner = await createTestOwner();
    const capsterMissing = await createTestCapster();
    const capsterChecked = await createTestCapster();

    // A. Shift baru berakhir 1 jam lalu tanpa check-in -> kirim SHIFT_CHECKIN_MISSING sekali ke Owner
    const shiftEnded = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 9 * 3600 * 1000),
      endAt: new Date(Date.now() - 1 * 3600 * 1000),
    });
    const bMissing = await createTestBooking({
      shiftId: shiftEnded.id,
      capsterId: capsterMissing.profile.id,
      status: "ACCEPTED",
    });

    const cronRun1 = await autoCompleteOverdueBookings(50);
    expect(cronRun1.missingCheckInNotified).toBe(1);

    // Panggilan kedua tidak mengirim duplikat
    const cronRun2 = await autoCompleteOverdueBookings(50);
    expect(cronRun2.missingCheckInNotified).toBe(0);

    const ownerNotifs = await getUserNotifications(owner.user.id);
    expect(ownerNotifs.filter((n) => n.type === "SHIFT_CHECKIN_MISSING")).toHaveLength(1);

    // B. Owner menandai bMissing (tanpa check-in) sebagai NO_SHOW, lalu Capster menyanggah & Admin menyetujui -> ADMIN_OVERRIDE
    await markBookingNoShow({
      bookingId: bMissing.id,
      ownerUserId: owner.user.id,
      reason: "Capster tidak terlihat di gerai saat jam tutup.",
    });

    const disputeMissing = await createReport({
      reporterUserId: capsterMissing.user.id,
      type: "NO_SHOW_DISPUTE",
      bookingId: bMissing.id,
      message: "HP saya mati tetapi saya hadir penuh dan melayani pelanggan.",
    });

    // Cek getAdminReports menampilkan checkedInAt null sebelum override
    const reportsBefore = await getAdminReports({ status: "OPEN", type: "NO_SHOW_DISPUTE" });
    const foundBefore = reportsBefore.reports.find((r) => r.id === disputeMissing.id);
    expect(foundBefore?.booking?.checkedInAt).toBeNull();
    expect(foundBefore?.booking?.checkInMethod).toBeNull();

    // Admin membalikkan NO_SHOW -> COMPLETED: harus otomatis set ADMIN_OVERRIDE
    const reversed = await reverseNoShowToCompleted({
      reportId: disputeMissing.id,
      adminUserId: admin.id,
      resolutionNote: "Dikonfirmasi hadir melalui CCTV barbershop.",
    });
    expect(reversed.booking.status).toBe("COMPLETED");
    expect(reversed.booking.checkedInAt).toBeInstanceOf(Date);
    expect(reversed.booking.checkInMethod).toBe("ADMIN_OVERRIDE");

    // C. Jika booking SUDAH check-in PIN sebelumnya lalu disengketakan, bukti PIN tampil di Admin & tetap PIN setelah dibalikkan
    const shiftEnded2 = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 8 * 3600 * 1000),
      endAt: new Date(Date.now() - 1 * 3600 * 1000),
      checkInPin: "5588",
    });
    const pinCheckTime = new Date(Date.now() - 8 * 3600 * 1000);
    const bChecked = await testPrisma.booking.create({
      data: {
        shiftId: shiftEnded2.id,
        capsterId: capsterChecked.profile.id,
        status: "NO_SHOW",
        noShowAt: new Date(Date.now() - 30 * 60 * 1000),
        noShowReason: "Salah klik tidak hadir",
        checkedInAt: pinCheckTime,
        checkInMethod: "PIN",
      },
    });

    const disputeChecked = await createReport({
      reporterUserId: capsterChecked.user.id,
      type: "NO_SHOW_DISPUTE",
      bookingId: bChecked.id,
      message: "Saya sudah absen menggunakan PIN gerai.",
    });

    const reportsChecked = await getAdminReports({ status: "OPEN", type: "NO_SHOW_DISPUTE" });
    const foundChecked = reportsChecked.reports.find((r) => r.id === disputeChecked.id);
    expect(foundChecked?.booking?.checkedInAt).toEqual(pinCheckTime);
    expect(foundChecked?.booking?.checkInMethod).toBe("PIN");

    const reversedChecked = await reverseNoShowToCompleted({
      reportId: disputeChecked.id,
      adminUserId: admin.id,
      resolutionNote: "Bukti check-in PIN valid.",
    });
    expect(reversedChecked.booking.checkInMethod).toBe("PIN");
    expect(reversedChecked.booking.checkedInAt).toEqual(pinCheckTime);
  });
});

