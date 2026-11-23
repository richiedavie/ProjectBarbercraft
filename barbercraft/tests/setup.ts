import dotenv from "dotenv";
import path from "path";
import { PrismaClient } from "@prisma/client";

// Muat environment khusus test dari .env.test
dotenv.config({ path: path.resolve(process.cwd(), ".env.test"), override: true });

const dbUrl = process.env.DATABASE_URL || "";

// === KODE PENGAMAN DATABASE TEST ===
function assertTestDatabase(url: string) {
  // Parse nama database sebelum query params (misal ?schema=public)
  const cleanUrl = url.split("?")[0];
  const dbName = cleanUrl.split("/").pop() || "";

  if (!dbName.endsWith("_test")) {
    const errorMsg = `FATAL: Database URL "${url}" tidak berakhiran "_test"! Pengujian DIBATALKAN untuk mencegah modifikasi pada database non-test (${dbName}).`;
    console.error(errorMsg);
    throw new Error(errorMsg);
  }
}

assertTestDatabase(dbUrl);

// Gunakan client yang sama dengan service (@/lib/prisma)
import { prisma } from "@/lib/prisma";
export const testPrisma = prisma;

let isDbVerified = false;

export async function verifyActualDatabase() {
  const result = await testPrisma.$queryRaw<{ current_database: string }[]>`
    SELECT current_database();
  `;
  const dbName = result[0]?.current_database || "";
  console.log(`[TEST DB VERIFIED] Connected to database: "${dbName}"`);
  if (!dbName.endsWith("_test")) {
    throw new Error(
      `FATAL: Query "SELECT current_database()" mengembalikan "${dbName}", yang TIDAK berakhiran "_test"! Tes dibatalkan.`
    );
  }
  isDbVerified = true;
}

export async function clearTestDatabase() {
  assertTestDatabase(process.env.DATABASE_URL || "");
  if (!isDbVerified) {
    await verifyActualDatabase();
  }

  // Bersihkan tabel dengan urutan aman relasi foreign key
  await testPrisma.notification.deleteMany();
  await testPrisma.review.deleteMany();
  await testPrisma.transaction.deleteMany();
  await testPrisma.booking.deleteMany();
  await testPrisma.shift.deleteMany();
  await testPrisma.barberProfile.deleteMany();
  await testPrisma.capsterProfile.deleteMany();
  await testPrisma.session.deleteMany();
  await testPrisma.account.deleteMany();
  await testPrisma.user.deleteMany();
}

