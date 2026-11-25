import { describe, it, expect, beforeEach, afterAll } from "vitest";
import fs from "fs/promises";
import os from "os";
import path from "path";
import sharp from "sharp";
import { testPrisma, clearTestDatabase } from "./setup";
import { createTestOwner, createTestCapster } from "./helpers";
import { LocalStorageDriver } from "@/server/storage/local";
import {
  getAuthorizedMediaForServing,
  uploadUserMedia,
} from "@/server/services/media";
import { approveCapsterKyc, rejectCapsterKyc } from "@/server/services/kyc";
import { computeCapsterTier } from "@/lib/matchmaking";
import { getCapsterDirectory } from "@/server/services/profiles";

const testStorageDir = path.join(os.tmpdir(), `barbercraft-kyc-test-${process.pid}`);
const testStorage = new LocalStorageDriver(testStorageDir);

async function makeValidJpeg(): Promise<Buffer> {
  return sharp({
    create: {
      width: 240,
      height: 150,
      channels: 3,
      background: { r: 27, g: 27, b: 27 },
    },
  })
    .jpeg({ quality: 80 })
    .toBuffer();
}

describe("Phase 26 Automated Tests: KYC KTP Privat & Tier Capster Otomatis", () => {
  beforeEach(async () => {
    await clearTestDatabase();
    await fs.rm(testStorageDir, { recursive: true, force: true });
  });

  afterAll(async () => {
    await fs.rm(testStorageDir, { recursive: true, force: true });
  });

  it("1. Unggah KYC_ID bersifat PRIVATE, terkunci saat PENDING/VERIFIED, anti-IDOR, dan Admin view/approve/reject tercatat di AuditLog", async () => {
    const capster = await createTestCapster({ name: "Capster KYC" });
    const otherCapster = await createTestCapster({ name: "Capster Lain" });
    const owner = await createTestOwner();
    const admin = await testPrisma.user.create({
      data: { email: "admin_kyc@test.com", name: "Admin KYC", role: "ADMIN" },
    });

    const jpg = await makeValidJpeg();

    // Unggah KTP pertama -> status menjadi PENDING & visibilitas PRIVATE
    const kycMedia1 = await uploadUserMedia({
      userId: capster.user.id,
      userRole: "CAPSTER",
      kind: "KYC_ID",
      buffer: jpg,
      originalFilename: "ktp-asli.jpg",
      storage: testStorage,
    });
    expect(kycMedia1.visibility).toBe("PRIVATE");

    let dbProfile = await testPrisma.capsterProfile.findUniqueOrThrow({
      where: { id: capster.profile.id },
    });
    expect(dbProfile.kycStatus).toBe("PENDING");
    expect(dbProfile.kycMediaId).toBe(kycMedia1.id);
    expect(dbProfile.kycSubmittedAt).not.toBeNull();

    // Tidak boleh unggah ulang selama masih PENDING
    await expect(
      uploadUserMedia({
        userId: capster.user.id,
        userRole: "CAPSTER",
        kind: "KYC_ID",
        buffer: jpg,
        storage: testStorage,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Anti-IDOR: Owner & Capster lain ditolak melihat media KTP
    await expect(
      getAuthorizedMediaForServing(
        kycMedia1.id,
        { id: owner.user.id, role: "OWNER", suspendedAt: null },
        testStorage
      )
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      getAuthorizedMediaForServing(
        kycMedia1.id,
        { id: otherCapster.user.id, role: "CAPSTER", suspendedAt: null },
        testStorage
      )
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Pemilik & Admin diizinkan melihat; Admin melihat mencatat AuditLog KYC_VIEWED
    const selfView = await getAuthorizedMediaForServing(
      kycMedia1.id,
      { id: capster.user.id, role: "CAPSTER", suspendedAt: null },
      testStorage
    );
    expect(selfView.buffer.length).toBeGreaterThan(0);

    const adminView = await getAuthorizedMediaForServing(
      kycMedia1.id,
      { id: admin.id, role: "ADMIN", suspendedAt: null },
      testStorage
    );
    expect(adminView.buffer.length).toBeGreaterThan(0);

    const viewedLog = await testPrisma.auditLog.findFirst({
      where: { action: "KYC_VIEWED", entityId: capster.profile.id },
    });
    expect(viewedLog).not.toBeNull();

    // Admin menolak KYC dengan alasan -> REJECTED + AuditLog + notifikasi
    await rejectCapsterKyc({
      adminUserId: admin.id,
      capsterProfileId: capster.profile.id,
      reason: "Foto KTP buram dan bagian sudut terpotong",
    });

    dbProfile = await testPrisma.capsterProfile.findUniqueOrThrow({
      where: { id: capster.profile.id },
    });
    expect(dbProfile.kycStatus).toBe("REJECTED");
    expect(dbProfile.kycRejectionReason).toContain("buram");

    const rejectedLog = await testPrisma.auditLog.findFirst({
      where: { action: "KYC_REJECTED", entityId: capster.profile.id },
    });
    expect(rejectedLog).not.toBeNull();

    // Setelah REJECTED, capster boleh unggah ulang -> kembali PENDING
    const kycMedia2 = await uploadUserMedia({
      userId: capster.user.id,
      userRole: "CAPSTER",
      kind: "KYC_ID",
      buffer: jpg,
      storage: testStorage,
    });
    expect(kycMedia2.id).not.toBe(kycMedia1.id);

    // Admin menyetujui KYC -> VERIFIED + AuditLog + notifikasi
    await approveCapsterKyc({
      adminUserId: admin.id,
      capsterProfileId: capster.profile.id,
    });

    dbProfile = await testPrisma.capsterProfile.findUniqueOrThrow({
      where: { id: capster.profile.id },
    });
    expect(dbProfile.kycStatus).toBe("VERIFIED");
    expect(dbProfile.kycVerifiedAt).not.toBeNull();
    expect(dbProfile.kycRejectionReason).toBeNull();

    const approvedLog = await testPrisma.auditLog.findFirst({
      where: { action: "KYC_APPROVED", entityId: capster.profile.id },
    });
    expect(approvedLog).not.toBeNull();

    const verifiedNotif = await testPrisma.notification.findFirst({
      where: { userId: capster.user.id, type: "KYC_VERIFIED" },
    });
    expect(verifiedNotif).not.toBeNull();
  });

  it("2. Perhitungan deterministik seluruh 4 level CapsterTier (termasuk syarat kycStatus VERIFIED untuk MASTER_BARBER) & boost best_match", async () => {
    expect(
      computeCapsterTier({
        completedShiftsCount: 2,
        reliabilityScore: 100,
        averageRating: 5.0,
        kycStatus: "VERIFIED",
      })
    ).toBe("MITRA_BARU");

    expect(
      computeCapsterTier({
        completedShiftsCount: 3,
        reliabilityScore: 80,
        averageRating: 4.2,
        kycStatus: "UNVERIFIED",
      })
    ).toBe("MITRA_AKTIF");

    expect(
      computeCapsterTier({
        completedShiftsCount: 5,
        reliabilityScore: 85,
        averageRating: 4.5,
        kycStatus: "UNVERIFIED",
      })
    ).toBe("CAPSTER_TERPERCAYA");

    // Metrik tinggi tapi belum VERIFIED -> tertahan di CAPSTER_TERPERCAYA
    expect(
      computeCapsterTier({
        completedShiftsCount: 20,
        reliabilityScore: 98,
        averageRating: 4.9,
        kycStatus: "PENDING",
      })
    ).toBe("CAPSTER_TERPERCAYA");

    // Sudah VERIFIED + metrik memenuhi -> MASTER_BARBER
    expect(
      computeCapsterTier({
        completedShiftsCount: 15,
        reliabilityScore: 95,
        averageRating: 4.8,
        kycStatus: "VERIFIED",
      })
    ).toBe("MASTER_BARBER");

    // Verifikasi boost skor Paling Cocok di direktori untuk capster VERIFIED + MASTER_BARBER
    const owner = await createTestOwner();
    const capMaster = await createTestCapster({ name: "Master Barber" });
    const capUnverified = await createTestCapster({ name: "Belum KYC" });

    await testPrisma.capsterProfile.update({
      where: { id: capMaster.profile.id },
      data: {
        skills: ["Skin Fade", "Classic Cut"],
        reliabilityScore: 95,
        kycStatus: "VERIFIED",
        tier: "MASTER_BARBER",
      },
    });
    await testPrisma.capsterProfile.update({
      where: { id: capUnverified.profile.id },
      data: {
        skills: ["Skin Fade", "Classic Cut"],
        reliabilityScore: 95,
        kycStatus: "UNVERIFIED",
        tier: "MITRA_BARU",
      },
    });

    const dir = await getCapsterDirectory(
      { userId: owner.user.id, role: "OWNER", barberProfileId: owner.profile.id },
      { skills: ["Skin Fade", "Classic Cut"], sort: "best_match" }
    );
    expect(dir.items).toHaveLength(2);
    expect(dir.items[0].id).toBe(capMaster.profile.id);
    expect(dir.items[0].kycStatus).toBe("VERIFIED");
    expect(dir.items[0].tier).toBe("MASTER_BARBER");
    expect(dir.items[0].matchScore!).toBeGreaterThan(dir.items[1].matchScore!);
  });
});

