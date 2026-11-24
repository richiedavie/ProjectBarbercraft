import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import { createTestOwner, createTestCapster, createTestShift } from "./helpers";
import {
  cancelShiftOffer,
  inviteCapsterToShift,
  respondToShiftOffer,
} from "@/server/services/offers";
import { inviteCapsterSchema } from "@/lib/validations/offer";
import { expireUnfilledShifts } from "@/server/services/shifts";
import {
  getBarbershopPublicProfile,
  getCapsterPublicProfile,
} from "@/server/services/profiles";

describe("Phase 15 Automated Tests: Direct Shift Offer (Penawaran Kerja Langsung)", () => {
  beforeEach(async () => {
    await clearTestDatabase();
  });

  it("1. Alur sukses: Owner mengirim tawaran INVITED, notifikasi masuk, Capster menerima ACCEPTED, dan WA terbuka", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster({ name: "Capster Tawaran" });
    const shift = await createTestShift({
      shopId: owner.profile.id,
      capsterCount: 1,
    });

    const booking = await inviteCapsterToShift({
      ownerUserId: owner.user.id,
      barberProfileId: owner.profile.id,
      shiftId: shift.id,
      capsterProfileId: capster.profile.id,
      notes: "Bawa gunting pribadi ya.",
    });

    expect(booking.status).toBe("INVITED");

    const notif = await testPrisma.notification.findFirst({
      where: { userId: capster.user.id, type: "SHIFT_INVITATION" },
    });
    expect(notif).not.toBeNull();

    // Sebelum ACCEPTED, WhatsApp masih terkunci
    const beforeCapsterView = await getBarbershopPublicProfile(owner.profile.id, {
      userId: capster.user.id,
      role: "CAPSTER",
    });
    expect(beforeCapsterView.whatsapp).toBeNull();

    // Capster menerima tawaran
    const accepted = await respondToShiftOffer({
      capsterUserId: capster.user.id,
      capsterProfileId: capster.profile.id,
      bookingId: booking.id,
      action: "ACCEPT",
    });
    expect(accepted.status).toBe("ACCEPTED");

    // Setelah ACCEPTED, WhatsApp terbuka untuk kedua pihak
    const afterCapsterView = await getBarbershopPublicProfile(owner.profile.id, {
      userId: capster.user.id,
      role: "CAPSTER",
    });
    expect(afterCapsterView.whatsapp).toBe(owner.profile.whatsapp);

    const afterOwnerView = await getCapsterPublicProfile(capster.profile.id, {
      userId: owner.user.id,
      role: "OWNER",
      barberProfileId: owner.profile.id,
    });
    expect(afterOwnerView.whatsapp).toBe(capster.profile.whatsapp);
  });

  it("2. Validasi keamanan: blokir tawaran duplikat, profil tersembunyi/tersuspend, dan nomor WA di catatan", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();
    const hiddenCapster = await createTestCapster({ name: "Capster Sembunyi" });
    await testPrisma.capsterProfile.update({
      where: { id: hiddenCapster.profile.id },
      data: { isProfileVisible: false },
    });
    const suspendedCapster = await createTestCapster({ name: "Capster Suspend" });
    await testPrisma.user.update({
      where: { id: suspendedCapster.user.id },
      data: { suspendedAt: new Date() },
    });

    const shift = await createTestShift({ shopId: owner.profile.id, capsterCount: 2 });

    // Blokir nomor HP/WA di notes
    expect(
      inviteCapsterSchema.safeParse({
        shiftId: shift.id,
        capsterProfileId: capster.profile.id,
        notes: "Hubungi saya di 081234567890",
      }).success
    ).toBe(false);
    expect(
      inviteCapsterSchema.safeParse({
        shiftId: shift.id,
        capsterProfileId: capster.profile.id,
        notes: "Chat wa.me/628123456789",
      }).success
    ).toBe(false);

    // Blokir capster tersembunyi & tersuspend
    await expect(
      inviteCapsterToShift({
        ownerUserId: owner.user.id,
        barberProfileId: owner.profile.id,
        shiftId: shift.id,
        capsterProfileId: hiddenCapster.profile.id,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      inviteCapsterToShift({
        ownerUserId: owner.user.id,
        barberProfileId: owner.profile.id,
        shiftId: shift.id,
        capsterProfileId: suspendedCapster.profile.id,
      })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    // Blokir tawaran duplikat
    await inviteCapsterToShift({
      ownerUserId: owner.user.id,
      barberProfileId: owner.profile.id,
      shiftId: shift.id,
      capsterProfileId: capster.profile.id,
    });
    await expect(
      inviteCapsterToShift({
        ownerUserId: owner.user.id,
        barberProfileId: owner.profile.id,
        shiftId: shift.id,
        capsterProfileId: capster.profile.id,
      })
    ).rejects.toMatchObject({ code: "INVALID_STATUS" });
  });

  it("3. Kuota penuh (First-Come, First-Served): 2 tawaran INVITED pada capsterCount=1, capster ke-1 terima -> shift BOOKED & tawaran ke-2 CANCELLED", async () => {
    const owner = await createTestOwner();
    const capster1 = await createTestCapster({ name: "Capster 1" });
    const capster2 = await createTestCapster({ name: "Capster 2" });
    const shift = await createTestShift({ shopId: owner.profile.id, capsterCount: 1 });

    const b1 = await inviteCapsterToShift({
      ownerUserId: owner.user.id,
      barberProfileId: owner.profile.id,
      shiftId: shift.id,
      capsterProfileId: capster1.profile.id,
    });
    const b2 = await inviteCapsterToShift({
      ownerUserId: owner.user.id,
      barberProfileId: owner.profile.id,
      shiftId: shift.id,
      capsterProfileId: capster2.profile.id,
    });

    await respondToShiftOffer({
      capsterUserId: capster1.user.id,
      capsterProfileId: capster1.profile.id,
      bookingId: b1.id,
      action: "ACCEPT",
    });

    const updatedShift = await testPrisma.shift.findUnique({ where: { id: shift.id } });
    const updatedB2 = await testPrisma.booking.findUnique({ where: { id: b2.id } });

    expect(updatedShift?.status).toBe("BOOKED");
    expect(updatedB2?.status).toBe("CANCELLED");

    const cancelNotif = await testPrisma.notification.findFirst({
      where: { userId: capster2.user.id, type: "SHIFT_INVITATION_CANCELLED" },
    });
    expect(cancelNotif).not.toBeNull();
  });

  it("4. Anti-bentrok jadwal saat capster menerima tawaran yang jamnya bertabrakan dengan shift ACCEPTED lain", async () => {
    const owner1 = await createTestOwner({ email: "o1@test.com" });
    const owner2 = await createTestOwner({ email: "o2@test.com" });
    const capster = await createTestCapster();

    const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 4 * 60 * 60 * 1000);

    const shift1 = await createTestShift({ shopId: owner1.profile.id, startAt: start, endAt: end });
    const shift2 = await createTestShift({ shopId: owner2.profile.id, startAt: start, endAt: end });

    const b1 = await inviteCapsterToShift({
      ownerUserId: owner1.user.id,
      barberProfileId: owner1.profile.id,
      shiftId: shift1.id,
      capsterProfileId: capster.profile.id,
    });
    const b2 = await inviteCapsterToShift({
      ownerUserId: owner2.user.id,
      barberProfileId: owner2.profile.id,
      shiftId: shift2.id,
      capsterProfileId: capster.profile.id,
    });

    await respondToShiftOffer({
      capsterUserId: capster.user.id,
      capsterProfileId: capster.profile.id,
      bookingId: b1.id,
      action: "ACCEPT",
    });

    await expect(
      respondToShiftOffer({
        capsterUserId: capster.user.id,
        capsterProfileId: capster.profile.id,
        bookingId: b2.id,
        action: "ACCEPT",
      })
    ).rejects.toMatchObject({ code: "INVALID_STATUS" });
  });

  it("5. Penolakan tawaran oleh capster (REJECTED) dan pembatalan tawaran oleh owner (CANCELLED)", async () => {
    const owner = await createTestOwner();
    const capster1 = await createTestCapster();
    const capster2 = await createTestCapster();
    const shift = await createTestShift({ shopId: owner.profile.id, capsterCount: 2 });

    const b1 = await inviteCapsterToShift({
      ownerUserId: owner.user.id,
      barberProfileId: owner.profile.id,
      shiftId: shift.id,
      capsterProfileId: capster1.profile.id,
    });
    const b2 = await inviteCapsterToShift({
      ownerUserId: owner.user.id,
      barberProfileId: owner.profile.id,
      shiftId: shift.id,
      capsterProfileId: capster2.profile.id,
    });

    const rejected = await respondToShiftOffer({
      capsterUserId: capster1.user.id,
      capsterProfileId: capster1.profile.id,
      bookingId: b1.id,
      action: "REJECT",
    });
    expect(rejected.status).toBe("REJECTED");

    const cancelled = await cancelShiftOffer({
      ownerUserId: owner.user.id,
      barberProfileId: owner.profile.id,
      bookingId: b2.id,
    });
    expect(cancelled.status).toBe("CANCELLED");
  });

  it("6. Cron expireUnfilledShifts membatalkan tawaran INVITED yang melewati startAt", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();
    const shift = await createTestShift({ shopId: owner.profile.id });

    const booking = await inviteCapsterToShift({
      ownerUserId: owner.user.id,
      barberProfileId: owner.profile.id,
      shiftId: shift.id,
      capsterProfileId: capster.profile.id,
    });

    // Simulasikan waktu mulai shift sudah lewat
    await testPrisma.shift.update({
      where: { id: shift.id },
      data: { startAt: new Date(Date.now() - 60 * 60 * 1000) },
    });

    await expireUnfilledShifts();

    const updated = await testPrisma.booking.findUnique({ where: { id: booking.id } });
    expect(updated?.status).toBe("CANCELLED");
  });
});

