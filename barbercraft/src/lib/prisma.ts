import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient() {
  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

const existingPrisma = globalForPrisma.prisma;
const hasLatestModels =
  existingPrisma &&
  typeof (existingPrisma as unknown as { favoriteCapster?: unknown }).favoriteCapster !==
    "undefined" &&
  typeof (existingPrisma as unknown as { bookingMessage?: unknown }).bookingMessage !==
    "undefined" &&
  typeof (existingPrisma as unknown as { bookingTip?: unknown }).bookingTip !==
    "undefined";

export const prisma = hasLatestModels ? existingPrisma : createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

