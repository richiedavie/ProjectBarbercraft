import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
  createTestBooking,
} from "./helpers";
import {
  toggleFavoriteCapster,
  rebookFavoriteCapster,
} from "@/server/services/favorites";
import { getCapsterDirectory, getCapsterPublicProfile } from "@/server/services/profiles";
import { getOwnerApplicants, getOwnerAllShifts } from "@/lib/queries/owner";
import { createShift, createBulkShifts } from "@/server/services/shifts";
import { getWibDateString, getWibDayOfWeek } from "@/lib/format";
import { renderNotificationContent } from "@/lib/notifications";
import { NotificationDataSchema } from "@/lib/validations/notification";

function futureYmdWib(daysAhead: number): string {
  return getWibDateString(new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000));
}

describe("Phase 24 Automated Tests: Capster Langganan (Favorite Roster) & 1-Click Rebook", () => {
  beforeEach(async () => {
    await clearTestDatabase();
  });

  it("1. Toggle simpan/hapus FavoriteCapster, isolasi antar barbershop, penolakan capster tersuspend/tersembunyi, filter onlyFavorites & boost Paling Cocok", async () => {
    const owner1 = await createTestOwner({ shopName: "Roots Kemang" });
    const owner2 = await createTestOwner({ shopName: "Gentlemen Tebet" });
    const capFav = await createTestCapster({ name: "Capster Langganan" });
    const capRegular = await createTestCapster({ name: "Capster Reguler" });
    const capHidden = await createTestCapster({ name: "Capster Tersembunyi" });
    const capSuspended = await createTestCapster({ name: "Capster Tersuspend" });

    // Set skor & skill seimbang agar terlihat efek boost favorite di Paling Cocok
    await testPrisma.capsterProfile.update({
      where: { id: capFav.profile.id },
      data: { skills: ["Skin Fade", "Classic Cut"], reliabilityScore: 90, completedShiftsCount: 4 },
    });
    await testPrisma.capsterProfile.update({
      where: { id: capRegular.profile.id },
      data: { skills: ["Skin Fade", "Classic Cut"], reliabilityScore: 90, completedShiftsCount: 4 },
    });
    await testPrisma.capsterProfile.update({
      where: { id: capHidden.profile.id },
      data: { isProfileVisible: false },
    });
    await testPrisma.user.update({
      where: { id: capSuspended.user.id },
      data: { suspendedAt: new Date(), suspendedReason: "Pelanggaran" },
    });

    // Tolak capster tersembunyi & tersuspend
    await expect(
      toggleFavoriteCapster({
        shopId: owner1.profile.id,
        capsterProfileId: capHidden.profile.id,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      toggleFavoriteCapster({
        shopId: owner1.profile.id,
        capsterProfileId: capSuspended.profile.id,
      })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    // Owner 1 simpan capFav
    const added = await toggleFavoriteCapster({
      shopId: owner1.profile.id,
      capsterProfileId: capFav.profile.id,
    });
    expect(added.isFavorite).toBe(true);

    // Isolasi per barbershop: di direktori Owner 2, capFav BUKAN favorit
    const dirOwner2 = await getCapsterDirectory(
      { userId: owner2.user.id, role: "OWNER", barberProfileId: owner2.profile.id },
      { onlyFavorites: true }
    );
    expect(dirOwner2.items).toHaveLength(0);

    // Di direktori Owner 1 filter onlyFavorites = true hanya muncul capFav
    const dirOwner1Favs = await getCapsterDirectory(
      { userId: owner1.user.id, role: "OWNER", barberProfileId: owner1.profile.id },
      { onlyFavorites: true }
    );
    expect(dirOwner1Favs.items).toHaveLength(1);
    expect(dirOwner1Favs.items[0].id).toBe(capFav.profile.id);
    expect(dirOwner1Favs.items[0].isFavorite).toBe(true);

    // Jika capFav kemudian menyembunyikan profil, jangan tampil di hasil pencarian aktif
    await testPrisma.capsterProfile.update({
      where: { id: capFav.profile.id },
      data: { isProfileVisible: false },
    });
    const dirWhenHidden = await getCapsterDirectory(
      { userId: owner1.user.id, role: "OWNER", barberProfileId: owner1.profile.id },
      { onlyFavorites: true }
    );
    expect(dirWhenHidden.items).toHaveLength(0);

    // Pulihkan visibilitas capFav & cek boost di mode best_match
    await testPrisma.capsterProfile.update({
      where: { id: capFav.profile.id },
      data: { isProfileVisible: true },
    });
    const dirBestMatch = await getCapsterDirectory(
      { userId: owner1.user.id, role: "OWNER", barberProfileId: owner1.profile.id },
      { skills: ["Skin Fade", "Classic Cut"], sort: "best_match" }
    );
    expect(dirBestMatch.items).toHaveLength(2);
    expect(dirBestMatch.items[0].id).toBe(capFav.profile.id);
    expect(dirBestMatch.items[0].matchScore!).toBeGreaterThan(
      dirBestMatch.items[1].matchScore!
    );

    // Public profile menampilkan isFavorite = true untuk Owner 1, false untuk Owner 2
    const pub1 = await getCapsterPublicProfile(capFav.profile.id, {
      userId: owner1.user.id,
      role: "OWNER",
      barberProfileId: owner1.profile.id,
    });
    const pub2 = await getCapsterPublicProfile(capFav.profile.id, {
      userId: owner2.user.id,
      role: "OWNER",
      barberProfileId: owner2.profile.id,
    });
    expect(pub1.isFavorite).toBe(true);
    expect(pub2.isFavorite).toBe(false);

    // Toggle kedua kali -> hapus dari daftar langganan
    const removed = await toggleFavoriteCapster({
      shopId: owner1.profile.id,
      capsterProfileId: capFav.profile.id,
    });
    expect(removed.isFavorite).toBe(false);
  });

  it("2. 1-Click Rebook: membuat Shift (dengan checkInPin 4 digit) + Booking INVITED atomik, menolak nomor WA di catatan, jadwal bentrok, & tanggal lampau", async () => {
    const owner = await createTestOwner({ shopName: "Barber Rebook" });
    const otherOwner = await createTestOwner({ shopName: "Barber Lain" });
    const capster = await createTestCapster({ name: "Arya Rebook" });

    const targetDate = futureYmdWib(4);
    const conflictDate = futureYmdWib(6);

    // Tolak catatan berisi nomor WhatsApp / tautan wa.me
    await expect(
      rebookFavoriteCapster({
        ownerUserId: owner.user.id,
        barberProfileId: owner.profile.id,
        input: {
          capsterProfileId: capster.profile.id,
          title: "Shift Akhir Pekan",
          date: targetDate,
          startTime: "10.00",
          endTime: "18.00",
          payAmount: 250000,
          requiredSkills: ["Skin Fade"],
          notes: "Hubungi saya di 081234567890",
        },
      })
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    // Tolak tanggal lampau
    await expect(
      rebookFavoriteCapster({
        ownerUserId: owner.user.id,
        barberProfileId: owner.profile.id,
        input: {
          capsterProfileId: capster.profile.id,
          title: "Shift Kemarin",
          date: futureYmdWib(-2),
          startTime: "10.00",
          endTime: "18.00",
          payAmount: 250000,
          requiredSkills: [],
        },
      })
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    // Tolak IDOR owner lain
    await expect(
      rebookFavoriteCapster({
        ownerUserId: otherOwner.user.id,
        barberProfileId: owner.profile.id,
        input: {
          capsterProfileId: capster.profile.id,
          title: "Shift Illegal",
          date: targetDate,
          startTime: "10.00",
          endTime: "18.00",
          payAmount: 250000,
          requiredSkills: [],
        },
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Sukses rebook atomik
    const res = await rebookFavoriteCapster({
      ownerUserId: owner.user.id,
      barberProfileId: owner.profile.id,
      input: {
        capsterProfileId: capster.profile.id,
        title: "Shift Akhir Pekan Ulang",
        date: targetDate,
        startTime: "10.00",
        endTime: "18.00",
        payAmount: 275000,
        requiredSkills: ["Skin Fade"],
        notes: "Perlengkapan sama seperti sebelumnya.",
      },
    });

    expect(res.shift.status).toBe("OPEN");
    expect(res.shift.capsterCount).toBe(1);
    expect(res.shift.checkInPin).toMatch(/^\d{4}$/);
    expect(res.booking.status).toBe("INVITED");
    expect(res.booking.capsterId).toBe(capster.profile.id);

    const inviteNotif = await testPrisma.notification.findFirst({
      where: { userId: capster.user.id, type: "SHIFT_INVITATION" },
    });
    expect(inviteNotif).not.toBeNull();

    // Buat shift ACCEPTED di conflictDate 10.00-18.00 lalu pastikan rebook di jam bentrok ditolak
    const conflictShift = await createShift({
      shopId: otherOwner.profile.id,
      data: {
        title: "Shift Bentrok",
        date: conflictDate,
        startTime: "10.00",
        endTime: "18.00",
        payAmount: 250000,
        capsterCount: 1,
        requiredSkills: [],
      },
    });
    await createTestBooking({
      shiftId: conflictShift.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    await expect(
      rebookFavoriteCapster({
        ownerUserId: owner.user.id,
        barberProfileId: owner.profile.id,
        input: {
          capsterProfileId: capster.profile.id,
          title: "Shift Tabrakan",
          date: conflictDate,
          startTime: "12.00",
          endTime: "20.00",
          payAmount: 250000,
          requiredSkills: [],
        },
      })
    ).rejects.toMatchObject({ code: "INVALID_STATUS" });
  });

  it("3. Pelamar berstatus langganan selalu tampil di posisi paling atas pada daftar pelamar & shift", async () => {
    const owner = await createTestOwner();
    const capRegularNewer = await createTestCapster({ name: "Pelamar Biasa Lebih Baru" });
    const capFavOlder = await createTestCapster({ name: "Pelamar Langganan Lebih Awal" });

    // Tandai capFavOlder sebagai langganan
    await toggleFavoriteCapster({
      shopId: owner.profile.id,
      capsterProfileId: capFavOlder.profile.id,
    });

    const shift = await createTestShift({ shopId: owner.profile.id });

    // capFavOlder melamar lebih dulu, capRegularNewer melamar belakangan
    const bFav = await createTestBooking({
      shiftId: shift.id,
      capsterId: capFavOlder.profile.id,
      status: "PENDING",
    });
    await new Promise((r) => setTimeout(r, 20));
    const bReg = await createTestBooking({
      shiftId: shift.id,
      capsterId: capRegularNewer.profile.id,
      status: "PENDING",
    });

    const applicants = await getOwnerApplicants(owner.profile.id);
    expect(applicants).toHaveLength(2);
    expect(applicants[0].id).toBe(bFav.id);
    expect(applicants[0].capster.isFavorite).toBe(true);
    expect(applicants[1].id).toBe(bReg.id);
    expect(applicants[1].capster.isFavorite).toBe(false);

    const ownerShifts = await getOwnerAllShifts(owner.profile.id);
    expect(ownerShifts).toHaveLength(1);
    expect(ownerShifts[0].bookings[0].id).toBe(bFav.id);
    expect(ownerShifts[0].favoriteCapsterIds).toContain(capFavOlder.profile.id);
  });

  it("4. Broadcast shift ke langganan: filter tanggal libur/blackout & hanya kirim maksimal 1 notifikasi ringkasan saat Bulk Shift (anti-spam)", async () => {
    const owner = await createTestOwner({ shopName: "Kemang Cuts" });
    const capReady = await createTestCapster({ name: "Capster Siap" });
    const capBlackout = await createTestCapster({ name: "Capster Libur Khusus" });
    const capDayOff = await createTestCapster({ name: "Capster Libur Rutin" });
    const capNonFav = await createTestCapster({ name: "Capster Bukan Langganan" });

    const singleDate = futureYmdWib(5);
    const singleDayOfWeek = getWibDayOfWeek(singleDate);

    // Atur ketersediaan masing-masing capster
    await testPrisma.capsterProfile.update({
      where: { id: capBlackout.profile.id },
      data: { blackoutDates: [singleDate] },
    });
    await testPrisma.capsterProfile.update({
      where: { id: capDayOff.profile.id },
      data: {
        availableDays: [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== singleDayOfWeek),
      },
    });

    await toggleFavoriteCapster({
      shopId: owner.profile.id,
      capsterProfileId: capReady.profile.id,
    });
    await toggleFavoriteCapster({
      shopId: owner.profile.id,
      capsterProfileId: capBlackout.profile.id,
    });
    await toggleFavoriteCapster({
      shopId: owner.profile.id,
      capsterProfileId: capDayOff.profile.id,
    });

    // A. Buat 1 shift dengan notifyFavorites = true
    await createShift({
      shopId: owner.profile.id,
      data: {
        title: "Shift Tunggal Kemang",
        date: singleDate,
        startTime: "10.00",
        endTime: "18.00",
        payAmount: 250000,
        capsterCount: 1,
        requiredSkills: ["Skin Fade"],
        notifyFavorites: true,
      },
    });

    const singleNotifsReady = await testPrisma.notification.findMany({
      where: { userId: capReady.user.id, type: "FAVORITE_SHOP_NEW_SHIFT" },
    });
    const singleNotifsBlackout = await testPrisma.notification.findMany({
      where: { userId: capBlackout.user.id, type: "FAVORITE_SHOP_NEW_SHIFT" },
    });
    const singleNotifsDayOff = await testPrisma.notification.findMany({
      where: { userId: capDayOff.user.id, type: "FAVORITE_SHOP_NEW_SHIFT" },
    });
    const singleNotifsNonFav = await testPrisma.notification.findMany({
      where: { userId: capNonFav.user.id, type: "FAVORITE_SHOP_NEW_SHIFT" },
    });

    expect(singleNotifsReady).toHaveLength(1);
    expect(singleNotifsBlackout).toHaveLength(0);
    expect(singleNotifsDayOff).toHaveLength(0);
    expect(singleNotifsNonFav).toHaveLength(0);

    // Hapus notifikasi lama lalu uji Bulk Shift 5 tanggal sekaligus -> wajib anti-spam (hanya 1 notifikasi ringkasan)
    await testPrisma.notification.deleteMany({});

    const bulkDates = [
      futureYmdWib(10),
      futureYmdWib(11),
      futureYmdWib(12),
      futureYmdWib(13),
      futureYmdWib(14),
    ];

    const bulkCreated = await createBulkShifts({
      shopId: owner.profile.id,
      data: {
        title: "Shift Mingguan Kemang",
        dates: bulkDates,
        startTime: "10.00",
        endTime: "18.00",
        payAmount: 260000,
        capsterCount: 1,
        requiredSkills: ["Classic Cut"],
        notifyFavorites: true,
      },
    });

    expect(bulkCreated).toHaveLength(5);

    const bulkNotifsReady = await testPrisma.notification.findMany({
      where: { userId: capReady.user.id, type: "FAVORITE_SHOP_NEW_SHIFT" },
    });
    // Anti-spam: tepat 1 notifikasi ringkasan meski 5 shift dibuat sekaligus
    expect(bulkNotifsReady).toHaveLength(1);

    const parsedPayload = NotificationDataSchema.parse(bulkNotifsReady[0].data);
    expect(parsedPayload.shiftCount).toBe(5);
    const rendered = renderNotificationContent("FAVORITE_SHOP_NEW_SHIFT", parsedPayload, "CAPSTER");
    expect(rendered.message).toContain("5 shift baru");
    expect(rendered.link).toBe("/capster");
  });
});

