"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action-helper";
import { requireOwner, requireCapster } from "@/server/auth";
import {
  updateBarberProfile,
  updateCapsterProfile,
  toggleCapsterProfileVisibility,
  updateCapsterAvailability,
} from "@/server/services/profiles";
import { updateCapsterPayoutAccount } from "@/server/services/payments";
import type { CapsterPayoutAccountInput } from "@/lib/validations/payment";
import {
  barberProfileSchema,
  capsterProfileSchema,
  capsterAvailabilitySchema,
  type BarberProfileInput,
  type CapsterProfileInput,
  type CapsterAvailabilityInput,
} from "@/lib/validations/profile";
import { DomainError } from "@/server/errors";
import type { ActionResult } from "@/server/types";

// 1. Update Profile Barbershop (Owner)
export async function updateBarberProfileAction(
  input: BarberProfileInput
): Promise<ActionResult> {
  return runAction(async () => {
    const { user } = await requireOwner();

    const validation = barberProfileSchema.safeParse(input);
    if (!validation.success) {
      throw new DomainError("VALIDATION_ERROR", "Data yang dimasukkan belum valid.");
    }

    await updateBarberProfile({
      userId: user.id,
      data: validation.data,
    });

    revalidatePath("/owner/barbershop");
    revalidatePath("/owner");
  });
}

// 2. Update Profile Capster
export async function updateCapsterProfileAction(
  input: CapsterProfileInput
): Promise<ActionResult> {
  return runAction(async () => {
    const { user } = await requireCapster();

    const validation = capsterProfileSchema.safeParse(input);
    if (!validation.success) {
      throw new DomainError("VALIDATION_ERROR", "Data yang dimasukkan belum valid.");
    }

    await updateCapsterProfile({
      userId: user.id,
      data: validation.data,
    });

    revalidatePath("/capster/profil");
    revalidatePath("/capster");
  });
}

// 3. Toggle Visibilitas Profil Capster di Direktori
export async function toggleProfileVisibilityAction(
  isProfileVisible: boolean
): Promise<ActionResult<{ isProfileVisible: boolean }>> {
  return runAction(async () => {
    const { user } = await requireCapster();
    const updated = await toggleCapsterProfileVisibility(user.id, Boolean(isProfileVisible));
    revalidatePath("/capster/profil");
    revalidatePath("/owner/capster");
    return { isProfileVisible: updated.isProfileVisible };
  });
}

// 4. Update Jadwal Ketersediaan & Tanggal Libur Capster (Phase 20)
export async function updateCapsterAvailabilityAction(
  input: CapsterAvailabilityInput
): Promise<ActionResult<{ availableDays: number[]; blackoutDates: string[] }>> {
  return runAction(async () => {
    const { user, profile } = await requireCapster();

    const validation = capsterAvailabilitySchema.safeParse(input);
    if (!validation.success) {
      const msg = validation.error.issues[0]?.message || "Data jadwal ketersediaan tidak valid.";
      throw new DomainError("VALIDATION_ERROR", msg);
    }

    const updated = await updateCapsterAvailability({
      userId: user.id,
      data: validation.data,
    });

    revalidatePath("/capster/profil");
    revalidatePath("/owner/capster");
    revalidatePath(`/owner/capster/${profile.id}`);

    return {
      availableDays: updated.availableDays,
      blackoutDates: updated.blackoutDates,
    };
  });
}

// 5. Update Akun Pencairan DANA / GoPay Capster (Phase 22)
export async function updateCapsterPayoutAccountAction(
  input: CapsterPayoutAccountInput
): Promise<
  ActionResult<{
    payoutChannel: "DANA" | "GOPAY" | null;
    payoutAccountName: string | null;
    maskedPhone: string;
  }>
> {
  return runAction(async () => {
    const { user } = await requireCapster();
    const updated = await updateCapsterPayoutAccount({
      userId: user.id,
      input,
    });

    revalidatePath("/capster/profil");
    revalidatePath("/capster/dompet");

    return {
      payoutChannel: updated.payoutChannel,
      payoutAccountName: updated.payoutAccountName,
      maskedPhone: updated.maskedPhone,
    };
  });
}
