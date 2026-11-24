"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action-helper";
import { requireOwner } from "@/server/auth";
import {
  createShift,
  createBulkShifts,
  createShiftTemplate,
  deleteShiftTemplate,
} from "@/server/services/shifts";
import {
  createShiftSchema,
  type CreateShiftInput,
  type CreateBulkShiftsInput,
  type CreateShiftTemplateInput,
} from "@/lib/validations/shift";
import { DomainError } from "@/server/errors";
import type { ActionResult } from "@/server/types";
import type { ShiftTemplate } from "@prisma/client";

export async function createShiftAction(input: CreateShiftInput): Promise<ActionResult> {
  return runAction(async () => {
    const { profile } = await requireOwner();

    const validation = createShiftSchema.safeParse(input);
    if (!validation.success) {
      const msg = validation.error.issues[0]?.message || "Data yang dimasukkan belum valid.";
      throw new DomainError("VALIDATION_ERROR", msg);
    }

    await createShift({
      shopId: profile.id,
      data: validation.data,
    });

    revalidatePath("/owner");
    revalidatePath("/owner/shift");
    revalidatePath("/capster");
  });
}

export async function createBulkShiftsAction(
  input: CreateBulkShiftsInput
): Promise<ActionResult<{ createdCount: number }>> {
  return runAction(async () => {
    const { profile } = await requireOwner();

    const created = await createBulkShifts({
      shopId: profile.id,
      data: input,
    });

    revalidatePath("/owner");
    revalidatePath("/owner/shift");
    revalidatePath("/capster");

    return { createdCount: created.length };
  });
}

export async function createShiftTemplateAction(
  input: CreateShiftTemplateInput
): Promise<ActionResult<{ template: ShiftTemplate }>> {
  return runAction(async () => {
    const { profile } = await requireOwner();

    const template = await createShiftTemplate({
      shopId: profile.id,
      data: input,
    });

    revalidatePath("/owner/shift/baru");
    return { template };
  });
}

export async function deleteShiftTemplateAction(
  templateId: string
): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const { profile } = await requireOwner();

    const res = await deleteShiftTemplate({
      shopId: profile.id,
      templateId,
    });

    revalidatePath("/owner/shift/baru");
    return res;
  });
}
