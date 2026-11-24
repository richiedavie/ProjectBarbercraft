import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function getEncryptionKey(): Buffer {
  const secret =
    process.env.PAYOUT_ENCRYPTION_KEY?.trim() ||
    process.env.BETTER_AUTH_SECRET?.trim() ||
    "barbercraft-dev-payout-key-fallback";
  return crypto.createHash("sha256").update(secret, "utf8").digest();
}

/**
 * Normalisasi nomor HP e-wallet Indonesia ke format lokal "08..." (untuk DANA / GoPay).
 */
export function normalizePayoutPhone08(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("628")) {
    return "0" + digits.slice(2);
  }
  if (digits.startsWith("8")) {
    return "0" + digits;
  }
  return digits;
}

/**
 * Menyamarkan nomor HP menjadi format "0812****7890" untuk tampilan UI yang aman.
 */
export function maskPayoutPhone(phoneOrLast4: string, last4?: string | null): string {
  const cleaned = phoneOrLast4.replace(/\D/g, "");
  if (cleaned.length >= 8) {
    return `${cleaned.slice(0, 4)}****${cleaned.slice(-4)}`;
  }
  if (last4 && /^\d{4}$/.test(last4)) {
    return `08******${last4}`;
  }
  return "08**********";
}

/**
 * Enkripsi teks sensitif (seperti nomor HP pencairan DANA/GoPay) menggunakan AES-256-GCM.
 * Output: "v1:<ivHex>:<authTagHex>:<ciphertextHex>"
 */
export function encryptPayoutPhone(plainPhone: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plainPhone, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `v1:${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Dekripsi teks sensitif di memori server sesaat sebelum memanggil PaymentDriver payout.
 */
export function decryptPayoutPhone(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Format payload enkripsi tidak valid.");
  }

  const [, ivHex, tagHex, dataHex] = parts;
  const key = getEncryptionKey();
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(tagHex, "hex");
  const ciphertext = Buffer.from(dataHex, "hex");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

