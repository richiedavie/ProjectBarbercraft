import crypto from "crypto";
import { testPrisma } from "./setup";

let counter = Date.now();

export async function createTestOwner(custom?: { name?: string; email?: string; shopName?: string }) {
  const c = counter++;
  const user = await testPrisma.user.create({
    data: {
      name: custom?.name || `Owner Test ${c}`,
      email: custom?.email || `owner${c}@barbershop.test`,
      phone: `62812${String(c).padStart(7, "0")}`,
      role: "OWNER",
      barberProfile: {
        create: {
          shopName: custom?.shopName || `Barbershop Test ${c}`,
          address: "Jl. Test No. 1",
          city: "Jakarta",
          whatsapp: `62812${String(c).padStart(7, "0")}`,
          chairCount: 2,
        },
      },
    },
    include: { barberProfile: true },
  });
  return { user, profile: user.barberProfile! };
}

export async function createTestCapster(custom?: { name?: string; email?: string }) {
  const c = counter++;
  const user = await testPrisma.user.create({
    data: {
      name: custom?.name || `Capster Test ${c}`,
      email: custom?.email || `capster${c}@capster.test`,
      phone: `62857${String(c).padStart(7, "0")}`,
      role: "CAPSTER",
      capsterProfile: {
        create: {
          experienceYears: 2,
          skills: ["Classic Cut", "Skin Fade"],
          dailyRate: 200000,
          whatsapp: `62857${String(c).padStart(7, "0")}`,
        },
      },
    },
    include: { capsterProfile: true },
  });
  return { user, profile: user.capsterProfile! };
}

export async function createTestShift(params: {
  shopId: string;
  capsterCount?: number;
  startAt?: Date;
  endAt?: Date;
  payAmount?: number;
  checkInPin?: string;
  status?: "OPEN" | "BOOKED" | "COMPLETED" | "CANCELLED";
}) {
  const c = counter++;
  const now = new Date();
  const startAt = params.startAt || new Date(now.getTime() + 24 * 3600 * 1000);
  const endAt = params.endAt || new Date(now.getTime() + 32 * 3600 * 1000);
  const checkInPin = params.checkInPin || crypto.randomInt(1000, 10000).toString();

  return await testPrisma.shift.create({
    data: {
      shopId: params.shopId,
      title: `Shift Test ${c}`,
      date: startAt,
      startTime: "10.00",
      endTime: "18.00",
      startAt,
      endAt,
      payAmount: params.payAmount ?? 250000,
      checkInPin,
      capsterCount: params.capsterCount ?? 1,
      requiredSkills: ["Classic Cut"],
      status: params.status ?? "OPEN",
    },
  });
}

export async function createTestBooking(params: {
  shiftId: string;
  capsterId?: string;
  capsterProfileId?: string;
  status?: "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";
  cancelledBy?: "OWNER" | "CAPSTER" | "SYSTEM";
  cancelReason?: string;
}) {
  const capsterId = params.capsterId || params.capsterProfileId;
  if (!capsterId) {
    throw new Error("capsterId or capsterProfileId is required");
  }
  return await testPrisma.booking.create({
    data: {
      shiftId: params.shiftId,
      capsterId,
      status: params.status ?? "PENDING",
      cancelledBy: params.cancelledBy,
      cancelReason: params.cancelReason,
      cancelledAt: params.cancelledBy ? new Date() : null,
    },
  });
}

