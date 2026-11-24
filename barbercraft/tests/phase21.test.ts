import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
  createTestBooking,
} from "./helpers";
import {
  computeReliabilityScore,
  computeCapsterMatchScore,
  computeShiftMatchScore,
} from "@/lib/matchmaking";
import { recalculateCapsterReliability } from "@/server/services/reliability";
import {
  completeBooking,
  markBookingNoShow,
  cancelBookingByCapster,
} from "@/server/services/bookings";
import { inviteCapsterToShift, respondToShiftOffer } from "@/server/services/offers";
import { createReport } from "@/server/services/reports";
import { reverseNoShowToCompleted } from "@/server/services/admin";
import { getCapsterDirectory, getCapsterPublicProfile } from "@/server/services/profiles";

describe("Phase 21 Automated Tests: Reliability Score & Smart Matchmaking", () => {
  beforeEach(async () => {
    await clearTestDatabase();
  });

  it("1. Formula skor keandalan: penalti NO_SHOW (-15), batal mendadak (-8), bonus selesai (+2), bonus respons cepat (<=60m +3), clamp 0..100, dan status Mitra Baru (<3 shift)", () => {
    // Cold-start (< 3 shift) -> isNewPartner = true
    const newPartner = computeReliabilityScore({
      completedShiftsCount: 2,
      noShowCount: 0,
      lateCancelCount: 0,
      avgResponseMinutes: null,
    });
    expect(newPartner.isNewPartner).toBe(true);
    expect(newPartner.totalHistory).toBe(2);
    expect(newPartner.reliabilityScore).toBe(100); // clamped 100

    // 3 selesai + 1 no-show + 1 late cancel + respons 30 menit:
    // 100 - 15 - 8 + (3 * 2) + 3 = 86
    const mixed = computeReliabilityScore({
      completedShiftsCount: 3,
      noShowCount: 1,
      lateCancelCount: 1,
      avgResponseMinutes: 30,
    });
    expect(mixed.isNewPartner).toBe(false);
    expect(mixed.totalHistory).toBe(5);
    expect(mixed.reliabilityScore).toBe(86);

    // Respons lambat (> 60 menit) tidak mendapat bonus +3:
    // 100 - 15 - 8 + 6 = 83
    const slowResp = computeReliabilityScore({
      completedShiftsCount: 3,
      noShowCount: 1,
      lateCancelCount: 1,
      avgResponseMinutes: 90,
    });
    expect(slowResp.reliabilityScore).toBe(83);

    // Clamp batas bawah 0
    const floorCase = computeReliabilityScore({
      completedShiftsCount: 0,
      noShowCount: 8,
      lateCancelCount: 2,
      avgResponseMinutes: null,
    });
    expect(floorCase.reliabilityScore).toBe(0);
  });

  it("2. recalculateCapsterReliability terpicu otomatis pada COMPLETED, NO_SHOW, batal mendadak (<6 jam), respons tawaran, dan pemulihan saat Admin membalikkan NO_SHOW", async () => {
    const admin = await testPrisma.user.create({
      data: { email: "admin_p21@test.com", name: "Admin P21", role: "ADMIN" },
    });
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    // 1. Shift selesai #1 (lewat completeBooking) -> 1 completed (masih Mitra Baru)
    const s1 = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 8 * 3600 * 1000),
      endAt: new Date(Date.now() - 1 * 3600 * 1000),
    });
    const b1 = await createTestBooking({
      shiftId: s1.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });
    await completeBooking({ bookingId: b1.id, ownerUserId: owner.user.id });

    let profile = await testPrisma.capsterProfile.findUniqueOrThrow({
      where: { id: capster.profile.id },
    });
    expect(profile.completedShiftsCount).toBe(1);
    expect(profile.reliabilityScore).toBe(100);

    // Cek public profile masih isNewPartner = true (< 3 riwayat)
    const pubNew = await getCapsterPublicProfile(capster.profile.id, {
      userId: owner.user.id,
      role: "OWNER",
      barberProfileId: owner.profile.id,
    });
    expect(pubNew.isNewPartner).toBe(true);

    // 2. Batal mendadak oleh capster (< 6 jam sebelum startAt, misal 2 jam lagi) -> lateCancelCount = 1 (-8)
    const sLate = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() + 2 * 3600 * 1000),
      endAt: new Date(Date.now() + 10 * 3600 * 1000),
    });
    const bLate = await createTestBooking({
      shiftId: sLate.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });
    await cancelBookingByCapster({
      bookingId: bLate.id,
      capsterProfileId: capster.profile.id,
      reason: "Mendadak ada kendala kendaraan di jalan.",
    });

    // 3. Batal jauh-jauh hari (>= 6 jam, misal 48 jam lagi) -> TIDAK dihitung lateCancel
    const sEarly = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() + 48 * 3600 * 1000),
      endAt: new Date(Date.now() + 56 * 3600 * 1000),
    });
    const bEarly = await createTestBooking({
      shiftId: sEarly.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });
    await cancelBookingByCapster({
      bookingId: bEarly.id,
      capsterProfileId: capster.profile.id,
      reason: "Ada keperluan keluarga dua hari lagi.",
    });

    // 4. NO_SHOW -> noShowCount = 1 (-15)
    const sNoShow = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 10 * 3600 * 1000),
      endAt: new Date(Date.now() - 2 * 3600 * 1000),
    });
    const bNoShow = await createTestBooking({
      shiftId: sNoShow.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });
    await markBookingNoShow({
      bookingId: bNoShow.id,
      ownerUserId: owner.user.id,
      reason: "Tidak hadir tanpa informasi ke toko.",
    });

    // Sekarang: completed=1, lateCancel=1, noShow=1 (totalHistory=3, bukan Mitra Baru lagi)
    // Skor: 100 - 15 - 8 + 2 = 79
    profile = await testPrisma.capsterProfile.findUniqueOrThrow({
      where: { id: capster.profile.id },
    });
    expect(profile.completedShiftsCount).toBe(1);
    expect(profile.lateCancelCount).toBe(1);
    expect(profile.noShowCount).toBe(1);
    expect(profile.reliabilityScore).toBe(79);

    const pubVeteran = await getCapsterPublicProfile(capster.profile.id, {
      userId: owner.user.id,
      role: "OWNER",
      barberProfileId: owner.profile.id,
    });
    expect(pubVeteran.isNewPartner).toBe(false);
    expect(pubVeteran.reliabilityScore).toBe(79);

    // 5. Respon tawaran langsung dalam < 60 menit -> avgResponseMinutes <= 60 (+3) => 82
    const sOffer = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() + 72 * 3600 * 1000),
      endAt: new Date(Date.now() + 80 * 3600 * 1000),
    });
    const invite = await inviteCapsterToShift({
      ownerUserId: owner.user.id,
      barberProfileId: owner.profile.id,
      shiftId: sOffer.id,
      capsterProfileId: capster.profile.id,
    });
    await respondToShiftOffer({
      capsterUserId: capster.user.id,
      capsterProfileId: capster.profile.id,
      bookingId: invite.id,
      action: "ACCEPT",
    });

    profile = await testPrisma.capsterProfile.findUniqueOrThrow({
      where: { id: capster.profile.id },
    });
    expect(profile.avgResponseMinutes).not.toBeNull();
    expect(profile.avgResponseMinutes!).toBeLessThanOrEqual(60);
    expect(profile.reliabilityScore).toBe(82); // 79 + 3

    // 6. Admin membalikkan NO_SHOW -> COMPLETED: noShowCount=0, completedShiftsCount=2
    // Skor pulih: 100 - 8 + 4 + 3 = 99
    const report = await createReport({
      reporterUserId: capster.user.id,
      type: "NO_SHOW_DISPUTE",
      bookingId: bNoShow.id,
      message: "Saya sebenarnya hadir penuh pada shift tersebut.",
    });
    await reverseNoShowToCompleted({
      reportId: report.id,
      adminUserId: admin.id,
      resolutionNote: "Bukti kehadiran valid setelah verifikasi.",
    });

    profile = await testPrisma.capsterProfile.findUniqueOrThrow({
      where: { id: capster.profile.id },
    });
    expect(profile.noShowCount).toBe(0);
    expect(profile.completedShiftsCount).toBe(2);
    expect(profile.reliabilityScore).toBe(99);
  });

  it("3. Smart Matchmaking 'Paling Cocok' mengurutkan direktori Capster dan feed Shift berdasarkan bobot skill (40%), keandalan/rating (35%), dan jarak (25%)", async () => {
    const owner = await createTestOwner();

    // Capster A: skill cocok 100% (Skin Fade + Beard Trim), reliability 98
    const capA = await createTestCapster({ name: "Capster A Top Match" });
    await testPrisma.capsterProfile.update({
      where: { id: capA.profile.id },
      data: {
        skills: ["Skin Fade", "Beard Trim", "Classic Cut"],
        reliabilityScore: 98,
        completedShiftsCount: 5,
      },
    });

    // Capster B: skill cocok 50% (hanya Skin Fade), reliability 65
    const capB = await createTestCapster({ name: "Capster B Low Match" });
    await testPrisma.capsterProfile.update({
      where: { id: capB.profile.id },
      data: {
        skills: ["Skin Fade"],
        reliabilityScore: 65,
        completedShiftsCount: 3,
        noShowCount: 2,
      },
    });

    const dirBestMatch = await getCapsterDirectory(
      {
        userId: owner.user.id,
        role: "OWNER",
        barberProfileId: owner.profile.id,
      },
      {
        skills: ["Skin Fade", "Beard Trim"],
        sort: "best_match",
      }
    );

    expect(dirBestMatch.items).toHaveLength(2);
    expect(dirBestMatch.items[0].id).toBe(capA.profile.id);
    expect(dirBestMatch.items[1].id).toBe(capB.profile.id);
    expect(dirBestMatch.items[0].matchScore!).toBeGreaterThan(
      dirBestMatch.items[1].matchScore!
    );

    // Uji kalkulasi Smart Matchmaking pada feed Shift Capster (jarak + skill + rating)
    const highMatchShiftScore = computeShiftMatchScore({
      capsterSkills: ["Skin Fade", "Beard Trim"],
      shiftRequiredSkills: ["Skin Fade", "Beard Trim"],
      shopRating: 4.9,
      capsterReliabilityScore: 98,
      distanceKm: 2,
    });
    const lowMatchShiftScore = computeShiftMatchScore({
      capsterSkills: ["Skin Fade", "Beard Trim"],
      shiftRequiredSkills: ["Coloring", "Hair Tattoo"],
      shopRating: 3.5,
      capsterReliabilityScore: 98,
      distanceKm: 20,
    });
    expect(highMatchShiftScore).toBeGreaterThan(lowMatchShiftScore);

    // Uji helper computeCapsterMatchScore dengan kedekatan jarak
    const nearScore = computeCapsterMatchScore({
      capsterSkills: ["Skin Fade"],
      targetSkills: ["Skin Fade"],
      reliabilityScore: 90,
      averageRating: 4.8,
      distanceKm: 1,
    });
    const farScore = computeCapsterMatchScore({
      capsterSkills: ["Skin Fade"],
      targetSkills: ["Skin Fade"],
      reliabilityScore: 90,
      averageRating: 4.8,
      distanceKm: 22,
    });
    expect(nearScore).toBeGreaterThan(farScore);

    // Pastikan recalculateCapsterReliability langsung jalan bersih tanpa error
    const recalc = await recalculateCapsterReliability(capA.profile.id);
    expect(recalc.reliabilityScore).toBe(100);
  });
});

