import { describe, it, expect, beforeEach, vi } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
  createTestBooking,
} from "./helpers";
import {
  getCapsterPublicProfile,
  getBarbershopPublicProfile,
  getCapsterDirectory,
  toggleCapsterProfileVisibility,
} from "@/server/services/profiles";
import { hideReview } from "@/server/services/admin";
import { createReport } from "@/server/services/reports";
import { reverseNoShowToCompleted } from "@/server/services/admin";
import { DomainError } from "@/server/errors";

describe("Phase 13b Automated Tests: Profiles, Privacy & Capster Directory", () => {
  beforeEach(async () => {
    await clearTestDatabase();
    vi.restoreAllMocks();
  });

  it("1. Otorisasi profil capster: hanya OWNER/ADMIN (dan diri sendiri) yang diizinkan; capster lain dan anonim ditolak", async () => {
    const owner = await createTestOwner();
    const capster1 = await createTestCapster({ name: "Capster Satu" });
    const capster2 = await createTestCapster({ name: "Capster Dua" });
    const admin = await testPrisma.user.create({
      data: { email: "admin13b@test.com", name: "Admin 13b", role: "ADMIN" },
    });

    // Anonim ditolak
    await expect(
      getCapsterPublicProfile(capster1.profile.id, { userId: "", role: "OWNER" })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });

    // Capster lain ditolak
    await expect(
      getCapsterPublicProfile(capster1.profile.id, { userId: capster2.user.id, role: "CAPSTER" })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Capster melihat profilnya sendiri diizinkan
    const selfView = await getCapsterPublicProfile(capster1.profile.id, {
      userId: capster1.user.id,
      role: "CAPSTER",
    });
    expect(selfView.name).toBe("Capster Satu");

    // Owner dan Admin diizinkan
    const ownerView = await getCapsterPublicProfile(capster1.profile.id, {
      userId: owner.user.id,
      role: "OWNER",
      barberProfileId: owner.profile.id,
    });
    expect(ownerView.id).toBe(capster1.profile.id);

    const adminView = await getCapsterPublicProfile(capster1.profile.id, {
      userId: admin.id,
      role: "ADMIN",
    });
    expect(adminView.id).toBe(capster1.profile.id);

    // Owner tidak bisa melihat profil barbershop milik owner lain
    const otherOwner = await createTestOwner();
    await expect(
      getBarbershopPublicProfile(otherOwner.profile.id, {
        userId: owner.user.id,
        role: "OWNER",
        barberProfileId: owner.profile.id,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("2. WhatsApp tidak ada di respons kecuali ada booking ACCEPTED (PENDING dan COMPLETED tetap null)", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    const shiftPending = await createTestShift({ shopId: owner.profile.id });
    await createTestBooking({ shiftId: shiftPending.id, capsterProfileId: capster.profile.id, status: "PENDING" });

    // Status PENDING -> whatsapp MUST be null
    const viewWithPending = await getCapsterPublicProfile(capster.profile.id, {
      userId: owner.user.id,
      role: "OWNER",
      barberProfileId: owner.profile.id,
    });
    expect(viewWithPending.whatsapp).toBeNull();

    const shopViewPending = await getBarbershopPublicProfile(owner.profile.id, {
      userId: capster.user.id,
      role: "CAPSTER",
    });
    expect(shopViewPending.whatsapp).toBeNull();

    // Status COMPLETED saja (tanpa ACCEPTED) -> whatsapp MUST be null
    const shiftDone = await createTestShift({ shopId: owner.profile.id, status: "COMPLETED" });
    await createTestBooking({ shiftId: shiftDone.id, capsterProfileId: capster.profile.id, status: "COMPLETED" });

    const viewWithCompleted = await getCapsterPublicProfile(capster.profile.id, {
      userId: owner.user.id,
      role: "OWNER",
      barberProfileId: owner.profile.id,
    });
    expect(viewWithCompleted.whatsapp).toBeNull();

    const shopViewCompleted = await getBarbershopPublicProfile(owner.profile.id, {
      userId: capster.user.id,
      role: "CAPSTER",
    });
    expect(shopViewCompleted.whatsapp).toBeNull();

    // Status ACCEPTED -> whatsapp muncul
    const shiftAccepted = await createTestShift({ shopId: owner.profile.id, status: "BOOKED" });
    await createTestBooking({ shiftId: shiftAccepted.id, capsterProfileId: capster.profile.id, status: "ACCEPTED" });

    const viewWithAccepted = await getCapsterPublicProfile(capster.profile.id, {
      userId: owner.user.id,
      role: "OWNER",
      barberProfileId: owner.profile.id,
    });
    expect(viewWithAccepted.whatsapp).toBe(capster.profile.whatsapp);

    const shopViewAccepted = await getBarbershopPublicProfile(owner.profile.id, {
      userId: capster.user.id,
      role: "CAPSTER",
    });
    expect(shopViewAccepted.whatsapp).toBe(owner.profile.whatsapp);
  });

  it("3. Profil tersembunyi (isProfileVisible = false) tidak muncul di direktori, tapi tetap terlihat oleh owner dengan booking PENDING/ACCEPTED/COMPLETED", async () => {
    const ownerRel = await createTestOwner();
    const ownerStranger = await createTestOwner();
    const capster = await createTestCapster({ name: "Capster Rahasia" });

    await toggleCapsterProfileVisibility(capster.user.id, false);

    // Tidak muncul di direktori
    const dir = await getCapsterDirectory({
      userId: ownerStranger.user.id,
      role: "OWNER",
      barberProfileId: ownerStranger.profile.id,
    });
    expect(dir.items.find((i) => i.id === capster.profile.id)).toBeUndefined();

    // Owner asing ditolak (NOT_FOUND)
    await expect(
      getCapsterPublicProfile(capster.profile.id, {
        userId: ownerStranger.user.id,
        role: "OWNER",
        barberProfileId: ownerStranger.profile.id,
      })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    // Owner dengan booking PENDING tetap boleh melihat
    const s = await createTestShift({ shopId: ownerRel.profile.id });
    await createTestBooking({ shiftId: s.id, capsterProfileId: capster.profile.id, status: "PENDING" });

    const relView = await getCapsterPublicProfile(capster.profile.id, {
      userId: ownerRel.user.id,
      role: "OWNER",
      barberProfileId: ownerRel.profile.id,
    });
    expect(relView.id).toBe(capster.profile.id);
    expect(relView.whatsapp).toBeNull();
  });

  it("4. Rating mengecualikan ulasan tersembunyi, memisahkan ulasan owner vs capster, dan direktori memakai ambang >= 3 ulasan", async () => {
    const admin = await testPrisma.user.create({
      data: { email: "admin-rate@test.com", name: "Admin", role: "ADMIN" },
    });
    const owner = await createTestOwner({ shopName: "Barber Keren" });
    const capster = await createTestCapster({ name: "Budi Santoso" });

    // Buat 3 shift selesai dan 3 ulasan dari owner + 1 ulasan balik dari capster (tidak boleh tercampur)
    const reviewIds: string[] = [];
    for (const ratingVal of [5, 4, 3]) {
      const s = await createTestShift({ shopId: owner.profile.id, status: "COMPLETED" });
      const b = await createTestBooking({ shiftId: s.id, capsterProfileId: capster.profile.id, status: "COMPLETED" });
      const rOwner = await testPrisma.review.create({
        data: {
          bookingId: b.id,
          reviewerId: owner.user.id,
          revieweeId: capster.user.id,
          rating: ratingVal,
          comment: `Ulasan ${ratingVal}`,
        },
      });
      reviewIds.push(rOwner.id);

      // Ulasan dari capster ke barbershop (rating 1) tidak boleh masuk ke rating capster
      await testPrisma.review.create({
        data: {
          bookingId: b.id,
          reviewerId: capster.user.id,
          revieweeId: owner.user.id,
          rating: 1,
          comment: "Ulasan untuk toko",
        },
      });
    }

    // Awal: 3 ulasan (5, 4, 3) -> rata-rata 4.0 di profil DAN direktori
    const dirBefore = await getCapsterDirectory({ userId: owner.user.id, role: "OWNER", barberProfileId: owner.profile.id });
    expect(dirBefore.items[0].averageRating).toBe(4.0);
    expect(dirBefore.items[0].totalReviews).toBe(3);

    const shopView = await getBarbershopPublicProfile(owner.profile.id, { userId: capster.user.id, role: "CAPSTER" });
    expect(shopView.averageRating).toBe(1.0);
    expect(shopView.totalReviews).toBe(3);
    expect(shopView.reviews[0].capsterFirstName).toBe("Budi");
    expect(JSON.stringify(shopView.reviews)).not.toContain("Santoso");

    // Sembunyikan 1 ulasan (rating 3) -> sisa 2 ulasan (5, 4) -> profil 4.5, direktori < 3 jadi null ("Belum ada ulasan")
    await hideReview({ adminUserId: admin.id, reviewId: reviewIds[2], reason: "Tidak sesuai pedoman" });

    const profAfter = await getCapsterPublicProfile(capster.profile.id, {
      userId: owner.user.id,
      role: "OWNER",
      barberProfileId: owner.profile.id,
    });
    expect(profAfter.averageRating).toBe(4.5);
    expect(profAfter.totalReviews).toBe(2);
    // Hanya nama barbershop pengulas yang tampil, bukan nama pribadi owner
    expect(profAfter.reviews[0].shopName).toBe("Barber Keren");
    expect(JSON.stringify(profAfter.reviews)).not.toContain(owner.user.name);

    const dirAfter = await getCapsterDirectory({ userId: owner.user.id, role: "OWNER", barberProfileId: owner.profile.id });
    expect(dirAfter.items[0].averageRating).toBeNull();
    expect(dirAfter.items[0].totalReviews).toBe(2);
  });

  it("5. Ambang 5 shift untuk persentase kehadiran dan NO_SHOW yang dibalik tidak dihitung sebagai ketidakhadiran", async () => {
    const admin = await testPrisma.user.create({
      data: { email: "admin-att@test.com", name: "Admin", role: "ADMIN" },
    });
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    // 4 shift COMPLETED (< 5) -> attendanceRate null ("Belum cukup data")
    for (let i = 0; i < 4; i++) {
      const s = await createTestShift({ shopId: owner.profile.id, status: "COMPLETED" });
      await createTestBooking({ shiftId: s.id, capsterProfileId: capster.profile.id, status: "COMPLETED" });
    }
    const underThreshold = await getCapsterPublicProfile(capster.profile.id, {
      userId: owner.user.id,
      role: "OWNER",
      barberProfileId: owner.profile.id,
    });
    expect(underThreshold.attendanceRate).toBeNull();

    // Tambah 1 booking NO_SHOW -> total 5 (4 COMPLETED, 1 NO_SHOW) -> 80%
    const past = new Date(Date.now() - 24 * 3600 * 1000);
    const nsShift = await createTestShift({ shopId: owner.profile.id, startAt: past, endAt: past, status: "COMPLETED" });
    const nsBooking = await testPrisma.booking.create({
      data: { shiftId: nsShift.id, capsterId: capster.profile.id, status: "NO_SHOW", noShowAt: past },
    });

    const atThreshold = await getCapsterPublicProfile(capster.profile.id, {
      userId: owner.user.id,
      role: "OWNER",
      barberProfileId: owner.profile.id,
    });
    expect(atThreshold.attendanceRate).toBe(80);
    expect("noShowCount" in atThreshold).toBe(false);

    // Balikkan NO_SHOW menjadi COMPLETED lewat sengketa -> sekarang 5 COMPLETED, 0 NO_SHOW -> 100%
    const report = await createReport({
      reporterUserId: capster.user.id,
      type: "NO_SHOW_DISPUTE",
      bookingId: nsBooking.id,
      message: "Saya hadir pada shift ini sesuai jadwal.",
    });
    await reverseNoShowToCompleted({
      reportId: report.id,
      adminUserId: admin.id,
      resolutionNote: "Bukti kehadiran terverifikasi.",
    });

    const afterReverse = await getCapsterPublicProfile(capster.profile.id, {
      userId: owner.user.id,
      role: "OWNER",
      barberProfileId: owner.profile.id,
    });
    expect(afterReverse.attendanceRate).toBe(100);
    expect(afterReverse.completedShiftsCount).toBe(5);
  });

  it("6. Direktori: filter, paginasi 20 per halaman, akun tersuspend dikecualikan, dan jumlah query konstan (5 vs 20 capster)", async () => {
    const owner = await createTestOwner();

    // Buat 5 capster terlebih dahulu lalu ukur jumlah panggilan query
    for (let i = 0; i < 5; i++) {
      const c = await createTestCapster({ name: `Capster BatchA ${i}` });
      await testPrisma.capsterProfile.update({
        where: { id: c.profile.id },
        data: { experienceYears: i + 1, skills: i === 0 ? ["Hair Tattoo"] : ["Skin Fade"] },
      });
    }

    const findSpy = vi.spyOn(testPrisma.capsterProfile, "findMany");
    const groupSpy = vi.spyOn(testPrisma.review, "groupBy");

    const dir5 = await getCapsterDirectory({ userId: owner.user.id, role: "OWNER", barberProfileId: owner.profile.id });
    expect(dir5.items.length).toBe(5);
    const queriesFor5 = findSpy.mock.calls.length + groupSpy.mock.calls.length;
    expect(queriesFor5).toBe(2);

    // Tambah 17 capster lagi (total 22 aktif) + 1 capster tersuspend
    for (let i = 0; i < 17; i++) {
      await createTestCapster({ name: `Capster BatchB ${i}` });
    }
    const suspendedCapster = await createTestCapster({ name: "Capster Tersuspend" });
    await testPrisma.user.update({
      where: { id: suspendedCapster.user.id },
      data: { suspendedAt: new Date(), suspendedReason: "Ditangguhkan" },
    });

    findSpy.mockClear();
    groupSpy.mockClear();

    const page1 = await getCapsterDirectory(
      { userId: owner.user.id, role: "OWNER", barberProfileId: owner.profile.id },
      { page: 1 }
    );
    const queriesFor22 = findSpy.mock.calls.length + groupSpy.mock.calls.length;
    expect(queriesFor22).toBe(queriesFor5); // Tetap 2 query, tidak bertambah!
    expect(page1.total).toBe(22);
    expect(page1.items.length).toBe(20);
    expect(page1.totalPages).toBe(2);

    const page2 = await getCapsterDirectory(
      { userId: owner.user.id, role: "OWNER", barberProfileId: owner.profile.id },
      { page: 2 }
    );
    expect(page2.items.length).toBe(2);

    // Akun tersuspend tidak ada di direktori dan dilempar NOT_FOUND di profil
    expect(page1.items.concat(page2.items).find((c) => c.id === suspendedCapster.profile.id)).toBeUndefined();
    await expect(
      getCapsterPublicProfile(suspendedCapster.profile.id, {
        userId: owner.user.id,
        role: "OWNER",
        barberProfileId: owner.profile.id,
      })
    ).rejects.toBeInstanceOf(DomainError);

    // Filter skill + minExperience
    const filtered = await getCapsterDirectory(
      { userId: owner.user.id, role: "OWNER", barberProfileId: owner.profile.id },
      { skills: ["Hair Tattoo"], minExperience: 1 }
    );
    expect(filtered.items.length).toBe(1);
    expect(filtered.items[0].name).toBe("Capster BatchA 0");
  });

  it("7. Tidak ada data pendapatan, rekening, atau cancelReason di respons profil maupun direktori", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();
    const shift = await createTestShift({ shopId: owner.profile.id, status: "COMPLETED" });
    const booking = await createTestBooking({ shiftId: shift.id, capsterProfileId: capster.profile.id, status: "COMPLETED" });
    await testPrisma.transaction.create({
      data: { userId: capster.user.id, bookingId: booking.id, type: "EARNING", amount: 250000, status: "COMPLETED" },
    });

    const profJson = JSON.stringify(
      await getCapsterPublicProfile(capster.profile.id, {
        userId: owner.user.id,
        role: "OWNER",
        barberProfileId: owner.profile.id,
      })
    );
    const shopJson = JSON.stringify(
      await getBarbershopPublicProfile(owner.profile.id, {
        userId: capster.user.id,
        role: "CAPSTER",
      })
    );
    const dirJson = JSON.stringify(
      await getCapsterDirectory({
        userId: owner.user.id,
        role: "OWNER",
        barberProfileId: owner.profile.id,
      })
    );

    for (const payload of [profJson, shopJson, dirJson]) {
      expect(payload).not.toContain("dailyRate");
      expect(payload).not.toContain("transactions");
      expect(payload).not.toContain("cancelReason");
      expect(payload).not.toContain("accountNumber");
      expect(payload).not.toContain("bankName");
      expect(payload).not.toContain("noShowCount");
    }
    expect(dirJson).not.toContain("whatsapp");
  });

  it("8. Filter minRating di direktori konsisten dengan ambang 3 ulasan dan urutan rating tertinggi", async () => {
    const owner = await createTestOwner();
    const capsterHigh = await createTestCapster({ name: "Capster Tinggi" });
    const capsterLow = await createTestCapster({ name: "Capster Rendah" });
    const capsterFew = await createTestCapster({ name: "Capster Sedikit" });

    const giveOwnerReviews = async (capsterProfileId: string, capsterUserId: string, ratings: number[]) => {
      for (const r of ratings) {
        const s = await createTestShift({ shopId: owner.profile.id, status: "COMPLETED" });
        const b = await createTestBooking({ shiftId: s.id, capsterProfileId, status: "COMPLETED" });
        await testPrisma.review.create({
          data: { bookingId: b.id, reviewerId: owner.user.id, revieweeId: capsterUserId, rating: r },
        });
      }
    };

    // High: 3 ulasan rata-rata 4.7; Low: 3 ulasan rata-rata 3.0; Few: 2 ulasan rata-rata 5.0 (< 3 -> null)
    await giveOwnerReviews(capsterHigh.profile.id, capsterHigh.user.id, [5, 5, 4]);
    await giveOwnerReviews(capsterLow.profile.id, capsterLow.user.id, [3, 3, 3]);
    await giveOwnerReviews(capsterFew.profile.id, capsterFew.user.id, [5, 5]);

    const filtered = await getCapsterDirectory(
      { userId: owner.user.id, role: "OWNER", barberProfileId: owner.profile.id },
      { minRating: 4, sort: "rating" }
    );
    expect(filtered.items.map((i) => i.id)).toEqual([capsterHigh.profile.id]);
    expect(filtered.items[0].averageRating).toBe(4.7);

    const allSorted = await getCapsterDirectory(
      { userId: owner.user.id, role: "OWNER", barberProfileId: owner.profile.id },
      { sort: "rating" }
    );
    expect(allSorted.items.map((i) => i.id)).toEqual([
      capsterHigh.profile.id,
      capsterLow.profile.id,
      capsterFew.profile.id,
    ]);
    expect(allSorted.items[2].averageRating).toBeNull();
  });
});

