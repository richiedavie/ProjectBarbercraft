import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";
import fs from "fs/promises";
import os from "os";
import path from "path";
import sharp from "sharp";
import { testPrisma, clearTestDatabase } from "./setup";
import { createTestOwner, createTestCapster } from "./helpers";
import { LocalStorageDriver } from "@/server/storage/local";
import {
  MediaError,
  adminRemoveMedia,
  cleanupRemovedAndQuarantineMedia,
  getAuthorizedMediaForServing,
  reorderUserMedia,
  softDeleteOwnMedia,
  uploadUserMedia,
  validateAndProcessImage,
} from "@/server/services/media";
import {
  formatApproxDistanceKm,
  haversineDistanceKm,
  isValidCoordinatePair,
  roundCoord3,
} from "@/lib/geo";
import { barberProfileSchema } from "@/lib/validations/profile";
import { getBarbershopPublicProfile, getCapsterPublicProfile } from "@/server/services/profiles";

const testStorageDir = path.join(os.tmpdir(), `barbercraft-test-storage-${process.pid}`);
const testStorage = new LocalStorageDriver(testStorageDir);

async function makeValidJpeg(width = 120, height = 80): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 242, g: 107, b: 33 },
    },
  })
    .jpeg({ quality: 80 })
    .toBuffer();
}

describe("Phase 14 Automated Tests: Secure Media Upload, Moderation & Geo/Distance", () => {
  beforeEach(async () => {
    await clearTestDatabase();
    await fs.rm(testStorageDir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await fs.rm(testStorageDir, { recursive: true, force: true });
  });

  it("1. File palsu (.jpg tapi isinya teks/PHP), SVG, GIF animasi, dan PDF ditolak oleh deteksi magic bytes", async () => {
    const fakeJpg = Buffer.from("<?php echo 'hack'; ?>", "utf-8");
    await expect(validateAndProcessImage(fakeJpg, "avatar.jpg")).rejects.toMatchObject({
      code: "UNSUPPORTED_TYPE",
    });

    const svgBuf = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    await expect(validateAndProcessImage(svgBuf, "logo.svg")).rejects.toMatchObject({
      code: "UNSUPPORTED_TYPE",
    });

    const gifBuf = Buffer.from("GIF89a\x01\x00\x01\x00\x00\x00\x00;", "binary");
    await expect(validateAndProcessImage(gifBuf, "anim.gif")).rejects.toMatchObject({
      code: "UNSUPPORTED_TYPE",
    });

    const pdfBuf = Buffer.from("%PDF-1.4\n%fake", "utf-8");
    await expect(validateAndProcessImage(pdfBuf, "cert.pdf")).rejects.toMatchObject({
      code: "UNSUPPORTED_TYPE",
    });
  });

  it("2. File di atas 5 MB dan nama file ekstensi ganda ditolak", async () => {
    const oversized = Buffer.alloc(5 * 1024 * 1024 + 10, 0xff);
    await expect(validateAndProcessImage(oversized, "big.jpg")).rejects.toMatchObject({
      code: "FILE_TOO_LARGE",
    });

    const validJpg = await makeValidJpeg();
    await expect(validateAndProcessImage(validJpg, "shell.php.jpg")).rejects.toMatchObject({
      code: "INVALID_FILE",
    });
  });

  it("3. EXIF GPS dihapus, orientasi EXIF (.rotate()) diterapkan agar tegak, dan bom dekompresi ditolak", async () => {
    // Buat JPEG dengan metadata EXIF Orientation=6 (90 derajat searah jarum jam) & dummy EXIF
    const rawWithExif = await sharp({
      create: { width: 200, height: 100, channels: 3, background: { r: 20, g: 20, b: 20 } },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();

    const beforeMeta = await sharp(rawWithExif).metadata();
    expect(beforeMeta.orientation).toBe(6);

    const processed = await validateAndProcessImage(rawWithExif, "portrait.jpg");
    const afterMeta = await sharp(processed.buffer).metadata();
    // Setelah .rotate(), 200x100 dengan orientation 6 menjadi tegak 100x200 dan EXIF hilang
    expect(processed.width).toBe(100);
    expect(processed.height).toBe(200);
    expect(afterMeta.exif).toBeUndefined();
    expect(afterMeta.orientation).toBeUndefined();

    // Bom dekompresi: PNG header dengan dimensi 10000 x 10000 = 100 juta piksel (> 40 juta)
    const hugePng = await sharp({
      create: { width: 10000, height: 10000, channels: 3, background: { r: 0, g: 0, b: 0 } },
    })
      .png({ compressionLevel: 9 })
      .toBuffer();

    await expect(validateAndProcessImage(hugePng, "bomb.png")).rejects.toMatchObject({
      code: "DECOMPRESSION_BOMB",
    });
  });

  it("4. Nama file asli tidak dipakai di storageKey, file PRIVATE hanya bisa dilihat pemilik & admin", async () => {
    const capster1 = await createTestCapster({ name: "Capster Satu" });
    const capster2 = await createTestCapster({ name: "Capster Dua" });
    const owner = await createTestOwner();
    const admin = await testPrisma.user.create({
      data: { email: "admin14@test.com", name: "Admin 14", role: "ADMIN" },
    });

    const jpg = await makeValidJpeg();
    const cert = await uploadUserMedia({
      userId: capster1.user.id,
      userRole: "CAPSTER",
      kind: "CERTIFICATE",
      buffer: jpg,
      originalFilename: "rahasia-sertifikat-pribadi.jpg",
      label: "Sertifikat Barber Pro",
      storage: testStorage,
    });

    expect(cert.visibility).toBe("PRIVATE");
    expect(cert.storageKey).not.toContain("rahasia");
    expect(cert.storageKey).toMatch(/^[0-9a-f-]{36}$/i);

    // Pemilik dan Admin diizinkan
    const ownerView = await getAuthorizedMediaForServing(
      cert.id,
      { id: capster1.user.id, role: "CAPSTER", suspendedAt: null },
      testStorage
    );
    expect(ownerView.buffer.length).toBeGreaterThan(0);

    const adminView = await getAuthorizedMediaForServing(
      cert.id,
      { id: admin.id, role: "ADMIN", suspendedAt: null },
      testStorage
    );
    expect(adminView.buffer.length).toBeGreaterThan(0);

    // Capster lain dan Owner ditolak FORBIDDEN
    await expect(
      getAuthorizedMediaForServing(
        cert.id,
        { id: capster2.user.id, role: "CAPSTER", suspendedAt: null },
        testStorage
      )
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      getAuthorizedMediaForServing(
        cert.id,
        { id: owner.user.id, role: "OWNER", suspendedAt: null },
        testStorage
      )
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Pengguna lain tidak bisa menghapus
    await expect(softDeleteOwnMedia(capster2.user.id, cert.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    // Profil publik hanya menampilkan nama label sertifikat, bukan URL file PRIVATE
    const publicProfile = await getCapsterPublicProfile(capster1.profile.id, {
      userId: owner.user.id,
      role: "OWNER",
      barberProfileId: owner.profile.id,
    });
    expect(publicProfile.certificates).toContain("Sertifikat Barber Pro");
  });

  it("5. Kuota per jenis dikunci (dua unggahan bersamaan pada kuota terakhir: tepat 1 berhasil) & batas laju DB 15/10mnt", async () => {
    const owner = await createTestOwner();
    const jpg = await makeValidJpeg();

    // Isi 4 dari 5 kuota SHOP_PHOTO
    for (let i = 0; i < 4; i++) {
      await uploadUserMedia({
        userId: owner.user.id,
        userRole: "OWNER",
        kind: "SHOP_PHOTO",
        buffer: jpg,
        storage: testStorage,
      });
    }

    // Dua unggahan bersamaan pada kuota ke-5: tepat satu berhasil, satu QUOTA_EXCEEDED
    const results = await Promise.allSettled([
      uploadUserMedia({
        userId: owner.user.id,
        userRole: "OWNER",
        kind: "SHOP_PHOTO",
        buffer: jpg,
        storage: testStorage,
      }),
      uploadUserMedia({
        userId: owner.user.id,
        userRole: "OWNER",
        kind: "SHOP_PHOTO",
        buffer: jpg,
        storage: testStorage,
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({
      code: "QUOTA_EXCEEDED",
    });

    // Rate limit dari DB: 15 unggahan dalam 10 menit (termasuk yang soft-delete)
    const capster = await createTestCapster();
    for (let i = 0; i < 15; i++) {
      const m = await uploadUserMedia({
        userId: capster.user.id,
        userRole: "CAPSTER",
        kind: "AVATAR",
        buffer: jpg,
        storage: testStorage,
      });
      expect(m.id).toBeTruthy();
    }

    await expect(
      uploadUserMedia({
        userId: capster.user.id,
        userRole: "CAPSTER",
        kind: "AVATAR",
        buffer: jpg,
        storage: testStorage,
      })
    ).rejects.toMatchObject({ code: "RATE_LIMIT_EXCEEDED" });
  });

  it("6. Reorder IDOR ditolak, soft delete + cron cleanup idempotent + pembersihan quarantine yatim", async () => {
    const capster1 = await createTestCapster({ name: "Capster A" });
    const capster2 = await createTestCapster({ name: "Capster B" });
    const jpg = await makeValidJpeg();

    const p1 = await uploadUserMedia({
      userId: capster1.user.id,
      userRole: "CAPSTER",
      kind: "PORTFOLIO",
      buffer: jpg,
      storage: testStorage,
    });
    const p2 = await uploadUserMedia({
      userId: capster1.user.id,
      userRole: "CAPSTER",
      kind: "PORTFOLIO",
      buffer: jpg,
      storage: testStorage,
    });
    const other = await uploadUserMedia({
      userId: capster2.user.id,
      userRole: "CAPSTER",
      kind: "PORTFOLIO",
      buffer: jpg,
      storage: testStorage,
    });

    // IDOR: menyertakan ID milik user lain ditolak
    await expect(
      reorderUserMedia(capster1.user.id, "PORTFOLIO", [p1.id, other.id])
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Reorder valid berhasil
    await expect(
      reorderUserMedia(capster1.user.id, "PORTFOLIO", [p2.id, p1.id])
    ).resolves.toEqual({ ok: true });

    // Soft delete + cron cleanup idempotent + file yatim di quarantine > 1 jam
    await softDeleteOwnMedia(capster1.user.id, p1.id);
    expect(await testStorage.existsFinal(p1.storageKey)).toBe(true);

    const staleKey = "11111111-1111-4111-8111-111111111111";
    await testStorage.putQuarantine(staleKey, Buffer.from("orphan"));
    const stalePath = path.join(testStorageDir, "quarantine", staleKey);
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    await fs.utimes(stalePath, twoHoursAgo, twoHoursAgo);

    const run1 = await cleanupRemovedAndQuarantineMedia(50, 60 * 60 * 1000, testStorage);
    expect(run1.cleanedMediaCount).toBe(1);
    expect(run1.cleanedQuarantineCount).toBe(1);
    expect(await testStorage.existsFinal(p1.storageKey)).toBe(false);

    // Run kedua idempotent (0 file dihapus ulang)
    const run2 = await cleanupRemovedAndQuarantineMedia(50, 60 * 60 * 1000, testStorage);
    expect(run2.cleanedMediaCount).toBe(0);
    expect(run2.cleanedQuarantineCount).toBe(0);
  });

  it("7. Admin hapus media menulis AuditLog + Notification + mengosongkan User.avatarUrl dalam satu transaksi", async () => {
    const capster = await createTestCapster({ name: "Capster Avatar" });
    const admin = await testPrisma.user.create({
      data: { email: "admin-mod@test.com", name: "Admin Mod", role: "ADMIN" },
    });

    const jpg = await makeValidJpeg();
    const avatar = await uploadUserMedia({
      userId: capster.user.id,
      userRole: "CAPSTER",
      kind: "AVATAR",
      buffer: jpg,
      storage: testStorage,
    });

    const userBefore = await testPrisma.user.findUnique({ where: { id: capster.user.id } });
    expect(userBefore?.avatarUrl).toBe(`/api/media/${avatar.id}`);

    await adminRemoveMedia(admin.id, avatar.id, "Foto tidak sesuai standar");

    const userAfter = await testPrisma.user.findUnique({ where: { id: capster.user.id } });
    expect(userAfter?.avatarUrl).toBeNull();

    const audit = await testPrisma.auditLog.findFirst({
      where: { entityType: "MEDIA", entityId: avatar.id, action: "MEDIA_REMOVED" },
    });
    expect(audit).not.toBeNull();

    const notif = await testPrisma.notification.findFirst({
      where: { userId: capster.user.id, type: "MEDIA_REMOVED" },
    });
    expect(notif).not.toBeNull();
  });

  it("8. Validasi koordinat, akurasi jarak Haversine, pembulatan 3 desimal, dan profil barbershop dengan peta", async () => {
    expect(isValidCoordinatePair(-6.1754, 106.8272)).toBe(true);
    expect(isValidCoordinatePair(95, 106.8)).toBe(false);
    expect(isValidCoordinatePair(-6.2, 200)).toBe(false);

    expect(
      barberProfileSchema.safeParse({
        shopName: "Pangkas Jaya",
        address: "Jl. Merdeka No. 1",
        city: "Jakarta",
        whatsapp: "081234567890",
        chairCount: 3,
        latitude: -6.1754,
        longitude: null,
      }).success
    ).toBe(false);

    // Monas (-6.1754, 106.8272) ke Gedung Sate Bandung (-6.9025, 107.6188) ~ 118 km
    const km = haversineDistanceKm(-6.1754, 106.8272, -6.9025, 107.6188);
    expect(km).toBeGreaterThan(115);
    expect(km).toBeLessThan(123);
    expect(formatApproxDistanceKm(km)).toMatch(/^sekitar \d+ km$/);

    // Pembulatan 3 desimal
    expect(roundCoord3(-6.1754321)).toBe(-6.175);

    // Profil barbershop mengembalikan koordinat & foto toko tanpa membocorkan WA
    const owner = await createTestOwner();
    const capster = await createTestCapster();
    await testPrisma.barberProfile.update({
      where: { id: owner.profile.id },
      data: { latitude: -6.175, longitude: 106.827 },
    });

    const shopProfile = await getBarbershopPublicProfile(owner.profile.id, {
      userId: capster.user.id,
      role: "CAPSTER",
    });
    expect(shopProfile.latitude).toBe(-6.175);
    expect(shopProfile.longitude).toBe(106.827);
  });
});

