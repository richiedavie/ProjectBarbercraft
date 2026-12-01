import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
} from "./helpers";
import { applyShift } from "@/server/services/bookings";
import { decideCounterOffer } from "@/server/services/negotiation";
import { DomainError } from "@/server/errors";

describe("Phase 28 Automated Tests: Counter-Offer (Negosiasi Tarif)", () => {
  beforeEach(async () => {
    await clearTestDatabase();
  });

  it("1. Validasi batas Counter-Offer (50%..200%, kelipatan 1000) & sanitasi nomor WA", async () => {
    const owner = await createTestOwner();
    const cap1 = await createTestCapster({ name: "Capster 1" });
    const cap2 = await createTestCapster({ name: "Capster 2" });
    const shift = await createTestShift({
      shopId: owner.profile.id,
      payAmount: 200000,
    });

    // < 50% (90.000) -> ditolak
    await expect(
      applyShift({
        shiftId: shift.id,
        capsterProfileId: cap1.profile.id,
        proposedPayAmount: 90000,
      })
    ).rejects.toThrow(DomainError);

    // > 200% (450.000) -> ditolak
    await expect(
      applyShift({
        shiftId: shift.id,
        capsterProfileId: cap1.profile.id,
        proposedPayAmount: 450000,
      })
    ).rejects.toThrow(DomainError);

    // Bukan kelipatan 1.000 -> ditolak
    await expect(
      applyShift({
        shiftId: shift.id,
        capsterProfileId: cap1.profile.id,
        proposedPayAmount: 250500,
      })
    ).rejects.toThrow(DomainError);

    const booking = await applyShift({
      shiftId: shift.id,
      capsterProfileId: cap2.profile.id,
      proposedPayAmount: 250000,
      counterOfferReason: "Jarak jauh, hubungi 0812-3456-7890 ya",
    });

    expect(booking.counterOfferStatus).toBe("PENDING");
    expect(booking.proposedPayAmount).toBe(250000);
    expect(booking.counterOfferReason).not.toContain("0812");

    const notif = await testPrisma.notification.findFirst({
      where: { userId: owner.user.id, type: "COUNTER_OFFER_SUBMITTED" },
    });
    expect(notif).not.toBeNull();
  });

  it("2. Keputusan Owner pada Counter-Offer: ACCEPT langsung ACCEPTED & menetapkan agreedPayAmount tanpa ubah Shift.payAmount; REJECT kembalikan ke standar", async () => {
    const owner = await createTestOwner();
    const capA = await createTestCapster({ name: "Capster A" });
    const capB = await createTestCapster({ name: "Capster B" });
    const shift = await createTestShift({
      shopId: owner.profile.id,
      payAmount: 200000,
      capsterCount: 2,
    });

    const bA = await applyShift({
      shiftId: shift.id,
      capsterProfileId: capA.profile.id,
      proposedPayAmount: 260000,
      counterOfferReason: "Bawa alat lengkap",
    });
    const bB = await applyShift({
      shiftId: shift.id,
      capsterProfileId: capB.profile.id,
      proposedPayAmount: 240000,
    });

    const resAccept = await decideCounterOffer({
      bookingId: bA.id,
      shopId: owner.profile.id,
      decision: "ACCEPT",
    });
    expect(resAccept.status).toBe("ACCEPTED");
    expect(resAccept.agreedPayAmount).toBe(260000);

    const dbShift = await testPrisma.shift.findUniqueOrThrow({
      where: { id: shift.id },
    });
    expect(dbShift.payAmount).toBe(200000);

    // Owner tolak negosiasi bB -> counterOfferStatus = REJECTED, agreedPayAmount = null, status tetap PENDING
    const resReject = await decideCounterOffer({
      bookingId: bB.id,
      shopId: owner.profile.id,
      decision: "REJECT",
    });
    expect(resReject.counterOfferStatus).toBe("REJECTED");
    expect(resReject.agreedPayAmount).toBeNull();
    expect(resReject.status).toBe("PENDING");
  });
});
