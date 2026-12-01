import { describe, it, expect, beforeEach, vi } from "vitest";
import crypto from "crypto";
import { testPrisma, clearTestDatabase } from "./setup";
import { createTestCapster } from "./helpers";
import { GET as getHealthRoute } from "@/app/api/health/route";
import { validateProductionEnv } from "@/lib/env";
import * as authServer from "@/server/auth";
import { revokeAllSessionsAction } from "@/app/actions/auth";

describe("Phase 31 Automated Tests: Production Hardening & Coolify Deployment Readiness", () => {
  beforeEach(async () => {
    await clearTestDatabase();
    vi.restoreAllMocks();
  });

  it("1. Endpoint GET /api/health mengembalikan HTTP 200 saat DB terhubung dan HTTP 503 saat query DB gagal", async () => {
    const resOk = await getHealthRoute();
    expect(resOk.status).toBe(200);
    const bodyOk = await resOk.json();
    expect(bodyOk.status).toBe("ok");
    expect(bodyOk.db).toBe("connected");
    expect(typeof bodyOk.timestamp).toBe("string");

    // Simulasikan koneksi DB terputus
    vi.spyOn(testPrisma, "$queryRaw").mockRejectedValueOnce(
      new Error("Database connection refused")
    );

    const resErr = await getHealthRoute();
    expect(resErr.status).toBe(503);
    const bodyErr = await resErr.json();
    expect(bodyErr).toEqual({
      status: "error",
      db: "disconnected",
    });
  });

  it("2. revokeAllSessionsAction menolak akses tanpa sesi valid dan menghapus seluruh Session milik user saat terautentikasi", async () => {
    // A. Tanpa sesi -> ditolak
    vi.spyOn(authServer, "requireUser").mockRejectedValueOnce(
      new (await import("@/server/errors")).DomainError("UNAUTHORIZED")
    );
    const unauthRes = await revokeAllSessionsAction();
    expect(unauthRes.ok).toBe(false);

    // B. Terautentikasi -> hapus seluruh sesi user target, sesi user lain tetap aman
    const cap1 = await createTestCapster({ name: "User Multi Device" });
    const cap2 = await createTestCapster({ name: "User Lain" });

    const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await testPrisma.session.createMany({
      data: [
        {
          id: crypto.randomUUID(),
          userId: cap1.user.id,
          token: `tok_${crypto.randomBytes(12).toString("hex")}`,
          expiresAt: future,
        },
        {
          id: crypto.randomUUID(),
          userId: cap1.user.id,
          token: `tok_${crypto.randomBytes(12).toString("hex")}`,
          expiresAt: future,
        },
        {
          id: crypto.randomUUID(),
          userId: cap2.user.id,
          token: `tok_${crypto.randomBytes(12).toString("hex")}`,
          expiresAt: future,
        },
      ],
    });

    const fullUser1 = await testPrisma.user.findUniqueOrThrow({
      where: { id: cap1.user.id },
      include: { barberProfile: true, capsterProfile: true },
    });
    vi.spyOn(authServer, "requireUser").mockResolvedValueOnce(fullUser1);

    const okRes = await revokeAllSessionsAction();
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.data.revokedCount).toBe(2);
    }

    const remainingUser1 = await testPrisma.session.count({
      where: { userId: cap1.user.id },
    });
    const remainingUser2 = await testPrisma.session.count({
      where: { userId: cap2.user.id },
    });
    expect(remainingUser1).toBe(0);
    expect(remainingUser2).toBe(1);
  });

  it("3. Validasi env produksi mengizinkan ESCROW_ENABLED='false' tanpa key Xendit, namun mewajibkan variabel inti dan mewajibkan XENDIT_* saat ESCROW_ENABLED='true'", () => {
    const validBaseEnv = {
      DATABASE_URL: "postgresql://postgres:pass@db:5432/prod?schema=public",
      BETTER_AUTH_SECRET: "super-secret-production-token-32chars",
      BETTER_AUTH_URL: "https://barber.raapid.co.id",
      CRON_SECRET: "cron-secret-token-24chars",
      PAYOUT_ENCRYPTION_KEY: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      ESCROW_ENABLED: "false",
    };

    expect(validateProductionEnv(validBaseEnv)).toEqual({ valid: true });

    // Hilangkan masing-masing variabel wajib -> harus throw Error
    expect(() =>
      validateProductionEnv({ ...validBaseEnv, DATABASE_URL: "" })
    ).toThrow(/DATABASE_URL/);

    expect(() =>
      validateProductionEnv({ ...validBaseEnv, BETTER_AUTH_SECRET: undefined })
    ).toThrow(/BETTER_AUTH_SECRET/);

    expect(() =>
      validateProductionEnv({ ...validBaseEnv, CRON_SECRET: "   " })
    ).toThrow(/CRON_SECRET/);

    expect(() =>
      validateProductionEnv({ ...validBaseEnv, PAYOUT_ENCRYPTION_KEY: "" })
    ).toThrow(/PAYOUT_ENCRYPTION_KEY/);

    // ESCROW_ENABLED="true" tanpa XENDIT_* -> harus throw Error
    expect(() =>
      validateProductionEnv({ ...validBaseEnv, ESCROW_ENABLED: "true" })
    ).toThrow(/XENDIT_SECRET_KEY/);

    // ESCROW_ENABLED="true" dengan XENDIT_* lengkap -> valid
    expect(
      validateProductionEnv({
        ...validBaseEnv,
        ESCROW_ENABLED: "true",
        XENDIT_SECRET_KEY: "xnd_live_xxx",
        XENDIT_WEBHOOK_TOKEN: "webhook_token_xxx",
      })
    ).toEqual({ valid: true });
  });
});
