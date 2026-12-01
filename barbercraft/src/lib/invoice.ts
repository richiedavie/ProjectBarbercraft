import crypto from "crypto";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

function getWibYearMonth(dateUtc: Date): string {
  const wib = new Date(dateUtc.getTime() + WIB_OFFSET_MS);
  const year = wib.getUTCFullYear();
  const month = String(wib.getUTCMonth() + 1).padStart(2, "0");
  return `${year}${month}`;
}

/**
 * Menghasilkan nomor invoice resmi persisten berformat INV/BC/YYYYMM/XXXXXX
 * menggunakan bulan zona waktu WIB (Asia/Jakarta).
 */
export function generatePersistentInvoiceNumber(
  bookingId: string,
  paidAtUtc: Date = new Date()
): string {
  const ym = getWibYearMonth(paidAtUtc);
  const suffix = crypto
    .createHash("sha256")
    .update(bookingId)
    .digest("hex")
    .slice(0, 6)
    .toUpperCase();
  return `INV/BC/${ym}/${suffix}`;
}

/**
 * Menghasilkan nomor kuitansi transaksi manual/non-escrow berformat KWT/BC/YYYYMM/XXXXXX
 * menggunakan bulan zona waktu WIB (Asia/Jakarta).
 */
export function generatePersistentReceiptNumber(
  transactionId: string,
  paidAtUtc: Date = new Date()
): string {
  const ym = getWibYearMonth(paidAtUtc);
  const suffix = crypto
    .createHash("sha256")
    .update(transactionId)
    .digest("hex")
    .slice(0, 6)
    .toUpperCase();
  return `KWT/BC/${ym}/${suffix}`;
}

/**
 * Menghasilkan nomor slip pembayaran resmi persisten berformat SLP/RPD/YYYYMM/XXXXXX
 * menggunakan bulan zona waktu WIB (Asia/Jakarta).
 */
export function generatePersistentSlipNumber(
  transactionId: string,
  paidAtUtc: Date = new Date()
): string {
  const ym = getWibYearMonth(paidAtUtc);
  const suffix = crypto
    .createHash("sha256")
    .update(`slip:${transactionId}`)
    .digest("hex")
    .slice(0, 6)
    .toUpperCase();
  return `SLP/RPD/${ym}/${suffix}`;
}
