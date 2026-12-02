import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from "vitest";
import fs from "fs/promises";
import os from "os";
import path from "path";
import sharp from "sharp";
import { testPrisma, clearTestDatabase } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
  createTestBooking,
} from "./helpers";
import { registerOwnerAction } from "@/app/actions/register";
import { registerCapster } from "@/server/services/auth";
import { LocalStorageDriver } from "@/server/storage/local";
import {
  getAuthorizedMediaForServing,
  uploadUserMedia,
} from "@/server/services/media";
import {
  autoConfirmOverduePayouts,
  confirmPayoutReceived,
  disputePayout,
  markTransactionPaid,
  recordEarning,
} from "@/server/services/wallet";
import { applyShift } from "@/server/services/bookings";
import { inviteCapsterToShift, respondToShiftOffer } from "@/server/services/offers";
import { createBranchOwnerByAdmin } from "@/server/services/admin";
import { sendBookingMessage, getBookingMessages } from "@/server/services/chat";
import { resolveOwnerBranchContext } from "@/server/auth";
import { deleteCapsterAccount } from "@/server/services/account-status";
import { DomainError } from "@/server/errors";

const testStorageDir = path.join(os.tmpdir(), `barbercraft-phase30-${process.pid}`);
const testStorage = new LocalStorageDriver(testStorageDir);

async function makeValidJpeg(): Promise<Buffer> {
  return sharp({
    create: {
      width: 240,
      height: 160,
      channels: 3,
      background: { r: 242, g: 107, b: 33 },
    },
  })
    .jpeg({ quality: 80 })
    .withMetadata({ orientation: 1 })
    .toBuffer();
}

describe("Phase 30 Automated Tests: Raapid Barbershop Single-Company & Direct Payroll 2-Way Confirmation", () => {
  const prevAllowCounterOffer = process.env.ALLOW_COUNTER_OFFER;

  beforeEach(async () => {
    await clearTestDatabase();
    await fs.rm(testStorageDir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (prevAllowCounterOffer === undefined) {
      delete process.env.ALLOW_COUNTER_OFFER;
    } else {
      process.env.ALLOW_COUNTER_OFFER = prevAllowCounterOffer;
    }
  });

  afterAll(async () => {
    await fs.rm(testStorageDir, { recursive: true, force: true });
  });

  it("1. Registrasi publik mengunci role hanya ke CAPSTER dan registerOwnerAction ditolak", async () => {
    const ownerRes = await registerOwnerAction();

    expect(ownerRes.ok).toBe(false);
    if (!ownerRes.ok) {
      expect(ownerRes.error).toContain("Admin Raapid Barbershop");
    }

    const ownerUser = await testPrisma.user.findUnique({
      where: { email: "kompetitor@test.com" },
    });
    expect(ownerUser).toBeNull();

    const createdCapster = await registerCapster({
      email: "capster-raapid@test.com",
      name: "Capster Raapid",
      password: "Password123!",
      whatsapp: "6281234567891",
      experienceYears: 3,
      skills: ["Skin Fade", "Classic Cut"],
      expectedRate: 250000,
    });

    const dbUser = await testPrisma.user.findUniqueOrThrow({
      where: { id: createdCapster.id },
      include: { capsterProfile: true, barberProfile: true },
    });
    expect(dbUser.role).toBe("CAPSTER");
    expect(dbUser.capsterProfile).not.toBeNull();
    expect(dbUser.barberProfile).toBeNull();
  });

  it("2. markTransactionPaid: tolak TRANSFER tanpa bukti, tolak CASH tanpa catatan, simpan PAYMENT_PROOF PRIVATE & ubah ke AWAITING_CONFIRMATION", async () => {
    const owner = await createTestOwner();
    const otherOwner = await createTestOwner();
    const capster = await createTestCapster();

    const shift = await createTestShift({
      shopId: owner.profile.id,
      payAmount: 250000,
    });
    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.profile.id,
      status: "COMPLETED",
    });

    const trx = await testPrisma.$transaction(async (tx) => {
      return await recordEarning(tx, {
        bookingId: booking.id,
        shiftId: shift.id,
        capsterUserId: capster.user.id,
        payAmount: 250000,
      });
    });

    // TRANSFER tanpa proofMediaId -> ditolak
    await expect(
      markTransactionPaid({
        transactionId: trx.id,
        ownerUserId: owner.user.id,
        payoutMethod: "TRANSFER",
      })
    ).rejects.toThrow(DomainError);

    // CASH tanpa catatan -> ditolak
    await expect(
      markTransactionPaid({
        transactionId: trx.id,
        ownerUserId: owner.user.id,
        payoutMethod: "CASH",
        payoutNote: " ",
      })
    ).rejects.toThrow(DomainError);

    // Upload bukti transfer sebagai PAYMENT_PROOF (PRIVATE, EXIF stripped)
    const jpg = await makeValidJpeg();
    const proofMedia = await uploadUserMedia({
      userId: owner.user.id,
      userRole: "OWNER",
      kind: "PAYMENT_PROOF",
      buffer: jpg,
      originalFilename: "bukti-transfer.jpg",
      storage: testStorage,
    });
    expect(proofMedia.kind).toBe("PAYMENT_PROOF");
    expect(proofMedia.visibility).toBe("PRIVATE");

    // IDOR: Owner lain tidak bisa pakai media milik owner ini, dan owner tidak bisa pakai media milik owner lain
    const foreignProof = await uploadUserMedia({
      userId: otherOwner.user.id,
      userRole: "OWNER",
      kind: "PAYMENT_PROOF",
      buffer: jpg,
      storage: testStorage,
    });
    await expect(
      markTransactionPaid({
        transactionId: trx.id,
        ownerUserId: owner.user.id,
        payoutMethod: "TRANSFER",
        proofMediaId: foreignProof.id,
      })
    ).rejects.toThrow(DomainError);

    // Mark paid valid -> AWAITING_CONFIRMATION + notifikasi PAYOUT_MARKED_PAID
    const updated = await markTransactionPaid({
      transactionId: trx.id,
      ownerUserId: owner.user.id,
      payoutMethod: "TRANSFER",
      proofMediaId: proofMedia.id,
      payoutNote: "Transfer BCA ke rekening capster",
    });

    expect(updated.status).toBe("AWAITING_CONFIRMATION");
    expect(updated.payoutMethod).toBe("TRANSFER");
    expect(updated.proofMediaId).toBe(proofMedia.id);
    expect(updated.markedPaidAt).toBeInstanceOf(Date);

    const notif = await testPrisma.notification.findFirst({
      where: { userId: capster.user.id, type: "PAYOUT_MARKED_PAID" },
    });
    expect(notif).not.toBeNull();
  });

  it("3. Kontrol akses PAYMENT_PROOF pada getAuthorizedMediaForServing: tolak pihak luar/IDOR, izinkan Owner, Capster terkait, dan Admin", async () => {
    const owner = await createTestOwner();
    const otherOwner = await createTestOwner();
    const capster = await createTestCapster();
    const otherCapster = await createTestCapster();
    const admin = await testPrisma.user.create({
      data: { email: "admin-proof@test.com", name: "Admin Proof", role: "ADMIN" },
    });

    const shift = await createTestShift({ shopId: owner.profile.id, payAmount: 200000 });
    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.profile.id,
      status: "COMPLETED",
    });
    const trx = await testPrisma.$transaction((tx) =>
      recordEarning(tx, {
        bookingId: booking.id,
        shiftId: shift.id,
        capsterUserId: capster.user.id,
        payAmount: 200000,
      })
    );

    const jpg = await makeValidJpeg();
    const proof = await uploadUserMedia({
      userId: owner.user.id,
      userRole: "OWNER",
      kind: "PAYMENT_PROOF",
      buffer: jpg,
      storage: testStorage,
    });

    await markTransactionPaid({
      transactionId: trx.id,
      ownerUserId: owner.user.id,
      payoutMethod: "TRANSFER",
      proofMediaId: proof.id,
    });

    // Anonim ditolak
    await expect(
      getAuthorizedMediaForServing(proof.id, null, testStorage)
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Capster lain ditolak
    await expect(
      getAuthorizedMediaForServing(
        proof.id,
        { id: otherCapster.user.id, role: "CAPSTER", suspendedAt: null },
        testStorage
      )
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Owner lain ditolak
    await expect(
      getAuthorizedMediaForServing(
        proof.id,
        { id: otherOwner.user.id, role: "OWNER", suspendedAt: null },
        testStorage
      )
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Owner terkait, Capster penerima, dan Admin diizinkan
    const ownerView = await getAuthorizedMediaForServing(
      proof.id,
      { id: owner.user.id, role: "OWNER", suspendedAt: null },
      testStorage
    );
    expect(ownerView.buffer.length).toBeGreaterThan(0);

    const capsterView = await getAuthorizedMediaForServing(
      proof.id,
      { id: capster.user.id, role: "CAPSTER", suspendedAt: null },
      testStorage
    );
    expect(capsterView.buffer.length).toBeGreaterThan(0);

    const adminView = await getAuthorizedMediaForServing(
      proof.id,
      { id: admin.id, role: "ADMIN", suspendedAt: null },
      testStorage
    );
    expect(adminView.buffer.length).toBeGreaterThan(0);
  });

  it("4. Konfirmasi 2 arah: confirmPayoutReceived menerbitkan SLP/RPD, disputePayout buka tiket Admin, & cron 48 jam auto-konfirmasi", async () => {
    const owner = await createTestOwner();
    const cap1 = await createTestCapster({ name: "Capster Confirm" });
    const cap2 = await createTestCapster({ name: "Capster Dispute" });
    const cap3 = await createTestCapster({ name: "Capster Auto48h" });
    const admin = await testPrisma.user.create({
      data: { email: "admin-cron@test.com", name: "Admin Cron", role: "ADMIN" },
    });

    const shift = await createTestShift({
      shopId: owner.profile.id,
      payAmount: 220000,
      capsterCount: 3,
    });

    const b1 = await createTestBooking({ shiftId: shift.id, capsterId: cap1.profile.id, status: "COMPLETED" });
    const b2 = await createTestBooking({ shiftId: shift.id, capsterId: cap2.profile.id, status: "COMPLETED" });
    const b3 = await createTestBooking({ shiftId: shift.id, capsterId: cap3.profile.id, status: "COMPLETED" });

    const [t1, t2, t3] = await testPrisma.$transaction(async (tx) => {
      return [
        await recordEarning(tx, { bookingId: b1.id, shiftId: shift.id, capsterUserId: cap1.user.id, payAmount: 220000 }),
        await recordEarning(tx, { bookingId: b2.id, shiftId: shift.id, capsterUserId: cap2.user.id, payAmount: 220000 }),
        await recordEarning(tx, { bookingId: b3.id, shiftId: shift.id, capsterUserId: cap3.user.id, payAmount: 220000 }),
      ];
    });

    await markTransactionPaid({
      transactionId: t1.id,
      ownerUserId: owner.user.id,
      payoutMethod: "CASH",
      payoutNote: "Tunai kasir cabang utama",
    });
    await markTransactionPaid({
      transactionId: t2.id,
      ownerUserId: owner.user.id,
      payoutMethod: "CASH",
      payoutNote: "Tunai cabang utama",
    });
    await markTransactionPaid({
      transactionId: t3.id,
      ownerUserId: owner.user.id,
      payoutMethod: "CASH",
      payoutNote: "Tunai 49 jam lalu",
    });

    // A. Capster 1 konfirmasi dana diterima -> COMPLETED + SLP/RPD/...
    const confirmed = await confirmPayoutReceived({
      transactionId: t1.id,
      capsterUserId: cap1.user.id,
    });
    expect(confirmed.status).toBe("COMPLETED");
    expect(confirmed.confirmedByCapsterAt).toBeInstanceOf(Date);
    expect(confirmed.receiptNumber).toMatch(/^SLP\/RPD\/\d{6}\/[A-F0-9]{6}$/);

    const confirmedNotif = await testPrisma.notification.findFirst({
      where: { userId: owner.user.id, type: "PAYOUT_CONFIRMED_BY_CAPSTER" },
    });
    expect(confirmedNotif).not.toBeNull();

    // B. Capster 2 menyanggah -> buat Report OPEN + notifikasi PAYOUT_DISPUTED ke Owner & Admin
    const disputed = await disputePayout({
      transactionId: t2.id,
      capsterUserId: cap2.user.id,
      disputeReason: "Dana belum saya terima di rekening maupun tunai sampai sore ini.",
    });
    expect(disputed.disputeReason).toContain("Dana belum saya terima");

    const report = await testPrisma.report.findFirst({
      where: { transactionId: t2.id, type: "PAYMENT_NOT_RECEIVED", status: "OPEN" },
    });
    expect(report).not.toBeNull();

    const adminDisputeNotif = await testPrisma.notification.findFirst({
      where: { userId: admin.id, type: "PAYOUT_DISPUTED" },
    });
    expect(adminDisputeNotif).not.toBeNull();

    // C. Set markedPaidAt t2 dan t3 menjadi 49 jam yang lalu; hanya t3 (tanpa sanggahan) yang auto-confirm
    const fortyNineHoursAgo = new Date(Date.now() - 49 * 60 * 60 * 1000);
    await testPrisma.transaction.updateMany({
      where: { id: { in: [t2.id, t3.id] } },
      data: { markedPaidAt: fortyNineHoursAgo },
    });

    const cronRes = await autoConfirmOverduePayouts({ now: new Date(), limit: 50 });
    expect(cronRes.autoConfirmedCount).toBe(1);

    const t3After = await testPrisma.transaction.findUniqueOrThrow({ where: { id: t3.id } });
    expect(t3After.status).toBe("COMPLETED");
    expect(t3After.receiptNumber).toMatch(/^SLP\/RPD\/\d{6}\/[A-F0-9]{6}$/);

    const t2After = await testPrisma.transaction.findUniqueOrThrow({ where: { id: t2.id } });
    expect(t2After.status).toBe("AWAITING_CONFIRMATION");
  });

  it("5. ALLOW_COUNTER_OFFER='false' menolak pengajuan negosiasi tarif", async () => {
    process.env.ALLOW_COUNTER_OFFER = "false";

    const owner = await createTestOwner();
    const cap1 = await createTestCapster({ name: "Capster Fixed 1" });
    const cap2 = await createTestCapster({ name: "Capster Fixed 2" });
    const shift = await createTestShift({
      shopId: owner.profile.id,
      payAmount: 200000,
      capsterCount: 2,
    });

    await expect(
      applyShift({
        shiftId: shift.id,
        capsterProfileId: cap1.profile.id,
        proposedPayAmount: 250000,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Lamar tanpa negosiasi tetap berhasil
    const okBooking = await applyShift({
      shiftId: shift.id,
      capsterProfileId: cap1.profile.id,
    });
    expect(okBooking.status).toBe("PENDING");

    // Respon tawaran dengan counter-offer juga ditolak saat ALLOW_COUNTER_OFFER=false
    const offer = await inviteCapsterToShift({
      ownerUserId: owner.user.id,
      barberProfileId: owner.profile.id,
      shiftId: shift.id,
      capsterProfileId: cap2.profile.id,
    });

    await expect(
      respondToShiftOffer({
        capsterUserId: cap2.user.id,
        capsterProfileId: cap2.profile.id,
        bookingId: offer.id,
        action: "ACCEPT",
        proposedPayAmount: 240000,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("6. Admin dapat membuat akun Pengelola Cabang (OWNER) beserta AuditLog BRANCH_OWNER_CREATED, dan non-Admin ditolak", async () => {
    const admin = await testPrisma.user.create({
      data: { email: "admin_creator@raapid.id", name: "Super Admin", role: "ADMIN" },
    });
    const capster = await createTestCapster({ name: "Bukan Admin" });

    // Non-admin ditolak FORBIDDEN
    await expect(
      createBranchOwnerByAdmin({
        adminUserId: capster.user.id,
        managerName: "Budi Cabang",
        shopName: "Raapid Barbershop Kemang",
        email: "kemang@raapid.id",
        password: "PasswordAman123",
        whatsapp: "081234567890",
        city: "Jakarta Selatan",
        address: "Jl. Kemang Raya No. 12",
        chairCount: 4,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Admin berhasil membuat akun OWNER + BarberProfile
    const created = await createBranchOwnerByAdmin({
      adminUserId: admin.id,
      managerName: "Budi Cabang",
      shopName: "Raapid Barbershop Kemang",
      email: "Kemang@Raapid.id",
      password: "PasswordAman123",
      whatsapp: "081234567890",
      city: "Jakarta Selatan",
      address: "Jl. Kemang Raya No. 12",
      chairCount: 4,
    });

    expect(created.shopName).toBe("Raapid Barbershop Kemang");

    const ownerUser = await testPrisma.user.findUniqueOrThrow({
      where: { id: created.userId },
      include: { barberProfile: true },
    });
    expect(ownerUser.email).toBe("kemang@raapid.id");
    expect(ownerUser.role).toBe("OWNER");
    expect(ownerUser.phone).toBe("6281234567890");
    expect(ownerUser.barberProfile?.chairCount).toBe(4);
    expect(ownerUser.barberProfile?.city).toBe("Jakarta Selatan");

    // AuditLog tercatat
    const audit = await testPrisma.auditLog.findFirst({
      where: {
        actorId: admin.id,
        action: "BRANCH_OWNER_CREATED",
        entityId: created.userId,
      },
    });
    expect(audit).not.toBeNull();

    // Email duplikat ditolak ALREADY_PROCESSED
    await expect(
      createBranchOwnerByAdmin({
        adminUserId: admin.id,
        managerName: "Duplikat",
        shopName: "Raapid Cabang 2",
        email: "kemang@raapid.id",
        password: "PasswordAman123",
        whatsapp: "081299998888",
        city: "Jakarta Selatan",
        address: "Jl. Antasari No. 9",
        chairCount: 2,
      })
    ).rejects.toMatchObject({ code: "ALREADY_PROCESSED" });
  });

  it("7. Admin dapat mengelola cabang aktif (/owner/*) dan berdiskusi di booking chat tanpa membuat akun OWNER terpisah", async () => {
    const admin = await testPrisma.user.create({
      data: { email: "admin_branch@raapid.id", name: "Admin Pusat", role: "ADMIN" },
    });
    const owner = await createTestOwner({ shopName: "Raapid Barbershop Pusat" });
    const capster = await createTestCapster({ name: "Capster Chat" });

    // Admin tanpa barberProfile sendiri tetap me-resolve cabang aktif Raapid Barbershop
    const resolvedBranch = await resolveOwnerBranchContext({
      id: admin.id,
      role: "ADMIN",
      barberProfile: null,
    });
    expect(resolvedBranch?.id).toBe(owner.profile.id);
    expect(resolvedBranch?.userId).toBe(owner.user.id);

    // Capster tidak boleh resolveOwnerBranchContext
    const resolvedForCapster = await resolveOwnerBranchContext({
      id: capster.user.id,
      role: "CAPSTER",
      barberProfile: null,
    });
    expect(resolvedForCapster).toBeNull();

    // Admin dapat membaca dan membalas chat booking cabang
    const shift = await createTestShift({ shopId: owner.profile.id, payAmount: 200000 });
    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    const msg = await sendBookingMessage({
      bookingId: booking.id,
      senderId: admin.id,
      rawBody: "Halo, silakan langsung ke meja resepsionis ya.",
    });
    expect(msg.body).toContain("meja resepsionis");

    const thread = await getBookingMessages({
      bookingId: booking.id,
      userId: admin.id,
    });
    expect(thread.messages).toHaveLength(1);
  });

  it("8. deleteCapsterAccount: tolak email salah, tolak booking ACCEPTED / honor AWAITING_CONFIRMATION, dan hard-delete akun bersih beserta media", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster({
      email: "capster.hapus@raapid.id",
      name: "Capster Hapus",
    });

    // 1. Email salah -> VALIDATION_ERROR
    await expect(
      deleteCapsterAccount(capster.user.id, "salah@raapid.id", testStorage)
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    // 2. Booking ACCEPTED aktif -> INVALID_STATUS
    const shift = await createTestShift({ shopId: owner.profile.id, payAmount: 200000 });
    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });
    await expect(
      deleteCapsterAccount(capster.user.id, "CAPSTER.HAPUS@RAAPID.ID", testStorage)
    ).rejects.toMatchObject({ code: "INVALID_STATUS" });

    // Ubah booking ke CANCELLED agar tidak aktif lagi, lalu uji transaksi AWAITING_CONFIRMATION
    await testPrisma.booking.update({
      where: { id: booking.id },
      data: { status: "CANCELLED" },
    });
    const trx = await testPrisma.$transaction((tx) =>
      recordEarning(tx, {
        bookingId: booking.id,
        shiftId: shift.id,
        capsterUserId: capster.user.id,
        payAmount: 200000,
      })
    );
    await markTransactionPaid({
      transactionId: trx.id,
      ownerUserId: owner.user.id,
      payoutMethod: "CASH",
      payoutNote: "Tunai kasir",
    });

    await expect(
      deleteCapsterAccount(capster.user.id, capster.user.email, testStorage)
    ).rejects.toMatchObject({ code: "INVALID_STATUS" });

    // Uji hard-delete pada capster bersih dengan media AVATAR
    const cleanCapster = await createTestCapster({
      email: "clean.capster@raapid.id",
      name: "Clean Capster",
    });
    const jpg = await makeValidJpeg();
    const avatar = await uploadUserMedia({
      userId: cleanCapster.user.id,
      userRole: "CAPSTER",
      kind: "AVATAR",
      buffer: jpg,
      storage: testStorage,
    });

    const res = await deleteCapsterAccount(
      cleanCapster.user.id,
      "  CLEAN.CAPSTER@raapid.id  ",
      testStorage
    );
    expect(res.mode).toBe("HARD_DELETED");

    const deletedUser = await testPrisma.user.findUnique({
      where: { id: cleanCapster.user.id },
    });
    expect(deletedUser).toBeNull();

    const deletedMedia = await testPrisma.media.findUnique({
      where: { id: avatar.id },
    });
    expect(deletedMedia).toBeNull();
  });

  it("9. deleteCapsterAccount: menganonimkan akun & membebaskan email jika capster memiliki riwayat AuditLog/Transaction", async () => {
    const capster = await createTestCapster({
      email: "riwayat@raapid.id",
      name: "Capster Riwayat",
    });

    await testPrisma.auditLog.create({
      data: {
        actorId: capster.user.id,
        action: "EXPORT_CSV",
        entityType: "USER",
        entityId: capster.user.id,
        metadata: {},
      },
    });

    const res = await deleteCapsterAccount(
      capster.user.id,
      "riwayat@raapid.id",
      testStorage
    );
    expect(res.mode).toBe("ANONYMIZED");

    const updated = await testPrisma.user.findUniqueOrThrow({
      where: { id: capster.user.id },
      include: { capsterProfile: true },
    });
    expect(updated.email).toBe(`deleted-${capster.user.id}@deleted.raapid.local`);
    expect(updated.name).toBe("Akun Dihapus");
    expect(updated.role).toBe("UNASSIGNED");
    expect(updated.suspendedAt).toBeInstanceOf(Date);
    expect(updated.suspendedReason).toBe("ACCOUNT_DELETED");
    expect(updated.capsterProfile?.isProfileVisible).toBe(false);
    expect(updated.capsterProfile?.isAvailable).toBe(false);
  });
});
