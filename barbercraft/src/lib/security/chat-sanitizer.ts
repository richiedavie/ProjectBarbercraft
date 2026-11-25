import type { BookingStatus } from "@prisma/client";

export const CHAT_MASK_PLACEHOLDER = "[kontak disembunyikan sebelum booking aktif]";

const FULL_URL_REGEX = /https?:\/\/\S+/gi;
const SOCIAL_DOMAIN_REGEX =
  /(?:www\.)?(?:wa\.me|api\.whatsapp\.com|t\.me|telegram\.me|instagram\.com|instagr\.am|line\.me|fb\.com|facebook\.com|tiktok\.com|bit\.ly|tinyurl\.com)(?:\/\S*)?/gi;
const GENERAL_DOMAIN_REGEX =
  /\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:co\.id|com|id|net|org|me|io|xyz)\b(?:\/\S*)?/gi;
const SOCIAL_HANDLE_REGEX =
  /\b(?:ig|insta|instagram|tele|telegram|line|wa|whatsapp|tiktok)\s*(?:[:=]\s*@?|@)[a-z0-9._-]+/gi;
const ID_PHONE_REGEX =
  /(?:\+?\s*6\s*2|0\s*8)(?:[\s.\-()]*\d){6,15}/g;
const LONG_DIGIT_SEQUENCE_REGEX =
  /(?<!\d)\d(?:[\s.\-()]*\d){7,}(?!\d)/g;

/**
 * Mesin Auto-Masking Anti-Bypass untuk pesan diskusi shift:
 * - Jika bookingStatus === "ACCEPTED", teks asli dilewatkan apa adanya.
 * - Jika booking belum aktif (INVITED, PENDING, AWAITING_PAYMENT, dll.),
 *   nomor telepon/WA (termasuk dengan pemisah -, ., spasi), tautan eksternal,
 *   dan handle media sosial disensor otomatis.
 */
export function sanitizeBookingMessage(
  rawBody: string,
  bookingStatus: BookingStatus
): { body: string; isMasked: boolean } {
  if (bookingStatus === "ACCEPTED") {
    return { body: rawBody, isMasked: false };
  }

  let sanitized = rawBody;
  sanitized = sanitized.replace(FULL_URL_REGEX, CHAT_MASK_PLACEHOLDER);
  sanitized = sanitized.replace(SOCIAL_DOMAIN_REGEX, CHAT_MASK_PLACEHOLDER);
  sanitized = sanitized.replace(GENERAL_DOMAIN_REGEX, CHAT_MASK_PLACEHOLDER);
  sanitized = sanitized.replace(SOCIAL_HANDLE_REGEX, CHAT_MASK_PLACEHOLDER);
  sanitized = sanitized.replace(ID_PHONE_REGEX, CHAT_MASK_PLACEHOLDER);
  sanitized = sanitized.replace(LONG_DIGIT_SEQUENCE_REGEX, CHAT_MASK_PLACEHOLDER);

  return {
    body: sanitized,
    isMasked: sanitized !== rawBody,
  };
}

