import { prisma } from "../src/lib/prisma";
import { recordEarning } from "../src/server/services/wallet";

/**
 * Script Backfill Earnings:
 * Mencari booking COMPLETED yang belum memiliki catatan Transaction (type EARNING).
 * Default: DRY-RUN (hanya menghitung & mencetak jumlah).
 * Menjalankan penulisan HANYA jika flag `--apply` diberikan.
 * Menolak berjalan jika NODE_ENV === "production" atau database target tidak diizinkan.
 */
export async function runBackfill(args: string[] = process.argv.slice(2)) {
  const isApply = args.includes("--apply");

  // Proteksi environment: tolak jika production
  if (process.env.NODE_ENV === "production") {
    console.error("DITOLAK: Script backfill dilarang dijalankan langsung pada environment production.");
    process.exit(1);
  }

  const databaseUrl = process.env.DATABASE_URL || "";
  const isAllowedDb =
    databaseUrl.includes("barbercraft_db") ||
    databaseUrl.includes("barbercraft_test") ||
    databaseUrl.includes("localhost") ||
    databaseUrl.includes("127.0.0.1");

  if (!isAllowedDb) {
    console.error("DITOLAK: Nama database target tidak diizinkan untuk script ini.");
    process.exit(1);
  }

  // Cari booking COMPLETED yang belum memiliki transaksi
  const unbackedBookings = await prisma.booking.findMany({
    where: {
      status: "COMPLETED",
      transaction: null,
    },
    include: {
      shift: { select: { id: true, payAmount: true } },
      capster: { select: { userId: true } },
    },
  });

  const totalFound = unbackedBookings.length;
  console.log(`[Backfill Earnings] Ditemukan ${totalFound} booking COMPLETED tanpa transaksi.`);

  if (!isApply) {
    console.log("[Dry-Run] Mode dry-run aktif. Tidak ada perubahan yang ditulis ke database.");
    console.log("Jalankan dengan flag `--apply` untuk menulis data.");
    return { count: totalFound, applied: false };
  }

  let createdCount = 0;

  for (const booking of unbackedBookings) {
    await prisma.$transaction(async (tx) => {
      await recordEarning(tx, {
        bookingId: booking.id,
        shiftId: booking.shift.id,
        capsterUserId: booking.capster.userId,
        payAmount: booking.shift.payAmount,
      });
      createdCount++;
    });
  }

  console.log(`[Apply] Berhasil membuat ${createdCount} transaksi EARNING (PENDING) baru.`);
  return { count: createdCount, applied: true };
}

if (require.main === module) {
  runBackfill()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[Backfill Error]:", err);
      process.exit(1);
    });
}

