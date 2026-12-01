"use server";

import { headers } from "next/headers";
import { runAction } from "@/server/action-helper";
import { DomainError } from "@/server/errors";
import { registerCapster } from "@/server/services/auth";
import type { ActionResult } from "@/server/types";

export interface RegisterBarberInput {
  fullName: string;
  email: string;
  password?: string;
  experienceYears?: number;
  whatsapp: string;
  skills: string[];
  expectedRate?: number;
}

export async function registerBarberAction(input: RegisterBarberInput): Promise<ActionResult> {
  return runAction(async () => {
    const email = input.email.trim().toLowerCase();
    const name = input.fullName.trim();
    const cleanPhone = input.whatsapp.replace(/\D/g, "");
    const whatsapp = cleanPhone.startsWith("0")
      ? "62" + cleanPhone.slice(1)
      : cleanPhone.startsWith("62")
      ? cleanPhone
      : "62" + cleanPhone;

    const h = await headers();
    await registerCapster({
      email,
      name,
      password: input.password,
      whatsapp,
      experienceYears: input.experienceYears,
      skills: input.skills,
      expectedRate: input.expectedRate,
      requestHeaders: h,
    });
  });
}

export interface RegisterOwnerInput {
  shopName: string;
  email: string;
  password?: string;
  address: string;
  city: string;
  whatsapp: string;
  chairCount: number;
}

export async function registerOwnerAction(): Promise<ActionResult> {
  return runAction(async () => {
    throw new DomainError(
      "FORBIDDEN",
      "Pendaftaran akun pengelola cabang hanya tersedia melalui panel Admin Raapid Barbershop."
    );
  });
}
