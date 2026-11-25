import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
  createTestBooking,
} from "./helpers";
import {
  CHAT_MASK_PLACEHOLDER,
  sanitizeBookingMessage,
} from "@/lib/security/chat-sanitizer";
import { getBookingMessages, sendBookingMessage } from "@/server/services/chat";

describe("Phase 27 Automated Tests: In-App Chat Kontekstual per Booking (Anti-Bypass)", () => {
  beforeEach(async () => {
    await clearTestDatabase();
  });

  it("1. Mesin auto-masking menyensor nomor WA, tautan eksternal, dan handle sosmed saat PENDING/AWAITING_PAYMENT namun melewatkan teks asli saat ACCEPTED", () => {
    const waDash = sanitizeBookingMessage("Hubungi saya di 0812-3456-7890 ya", "PENDING");
    expect(waDash.isMasked).toBe(true);
    expect(waDash.body).toContain(CHAT_MASK_PLACEHOLDER);
    expect(waDash.body).not.toContain("0812");

    const waPlus62 = sanitizeBookingMessage("WA: +62 812.3456.7890", "INVITED");
    expect(waPlus62.isMasked).toBe(true);
    expect(waPlus62.body).not.toContain("812");

    const waLink = sanitizeBookingMessage("Chat ke wa.me/6281234567890 sekarang", "AWAITING_PAYMENT");
    expect(waLink.isMasked).toBe(true);
    expect(waLink.body).not.toContain("wa.me");

    const igHandle = sanitizeBookingMessage("Cek porto ig: @barber_handal ya", "PENDING");
    expect(igHandle.isMasked).toBe(true);
    expect(igHandle.body).not.toContain("@barber_handal");

    // Teks harga normal tidak boleh tersensor
    const normalPrice = sanitizeBookingMessage("Apakah tarif Rp 250.000 sudah bersih?", "PENDING");
    expect(normalPrice.isMasked).toBe(false);
    expect(normalPrice.body).toBe("Apakah tarif Rp 250.000 sudah bersih?");

    // Saat ACCEPTED, seluruh kontak dilewatkan apa adanya
    const acceptedMsg = sanitizeBookingMessage("Siap, hubungi 0812-3456-7890 atau wa.me/6281234567890", "ACCEPTED");
    expect(acceptedMsg.isMasked).toBe(false);
    expect(acceptedMsg.body).toContain("0812-3456-7890");
  });

  it("2. Proteksi anti-IDOR, read receipt, cooldown notifikasi 5 menit, dan read-only saat status terminal", async () => {
    const owner = await createTestOwner({ shopName: "Studio Kemang" });
    const otherOwner = await createTestOwner({ shopName: "Toko Lain" });
    const capster = await createTestCapster({ name: "Capster Budi" });
    const otherCapster = await createTestCapster({ name: "Capster Luar" });

    const shift = await createTestShift({ shopId: owner.profile.id });
    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.profile.id,
      status: "PENDING",
    });

    // Anti-IDOR: pihak luar ditolak FORBIDDEN saat kirim maupun baca
    await expect(
      sendBookingMessage({
        bookingId: booking.id,
        senderId: otherOwner.user.id,
        rawBody: "Halo saya nyasar",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      getBookingMessages({
        bookingId: booking.id,
        userId: otherCapster.user.id,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Capster kirim 2 pesan berturut-turut dalam 1 menit -> pesan kontak disensor & notifikasi cooldown 1x
    const t0 = new Date("2026-12-01T05:00:00.000Z");
    const m1 = await sendBookingMessage({
      bookingId: booking.id,
      senderId: capster.user.id,
      rawBody: "Boleh bawa clipper sendiri? WA saya 081234567890",
      now: t0,
    });
    expect(m1.isMasked).toBe(true);
    expect(m1.body).not.toContain("081234567890");

    await sendBookingMessage({
      bookingId: booking.id,
      senderId: capster.user.id,
      rawBody: "Mohon infonya ya pak",
      now: new Date(t0.getTime() + 10_000),
    });

    const ownerNotifs = await testPrisma.notification.findMany({
      where: { userId: owner.user.id, type: "NEW_BOOKING_MESSAGE" },
    });
    expect(ownerNotifs).toHaveLength(1);

    // Owner membaca pesan -> readAt pesan capster terisi
    const threadForOwner = await getBookingMessages({
      bookingId: booking.id,
      userId: owner.user.id,
      now: new Date(t0.getTime() + 20_000),
    });
    expect(threadForOwner.messages).toHaveLength(2);
    expect(threadForOwner.messages.every((m) => m.readAt !== null)).toBe(true);

    // Status booking berubah ke COMPLETED -> tidak bisa kirim pesan baru (INVALID_STATUS), tapi masih bisa dibaca
    await testPrisma.booking.update({
      where: { id: booking.id },
      data: { status: "COMPLETED", completedAt: new Date() },
    });

    await expect(
      sendBookingMessage({
        bookingId: booking.id,
        senderId: owner.user.id,
        rawBody: "Terima kasih kerjasamanya",
      })
    ).rejects.toMatchObject({ code: "INVALID_STATUS" });

    const completedThread = await getBookingMessages({
      bookingId: booking.id,
      userId: capster.user.id,
    });
    expect(completedThread.canSend).toBe(false);
    expect(completedThread.messages).toHaveLength(2);
  });
});

