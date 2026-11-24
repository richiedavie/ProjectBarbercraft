import { describe, it, expect, beforeEach, vi } from "vitest";
import fs from "fs";
import path from "path";
import manifest from "@/app/manifest";
import nextConfig from "../next.config";
import { copy } from "@/lib/copy";
import { testPrisma, clearTestDatabase } from "./setup";
import { createTestCapster } from "./helpers";
import {
  pushTransport,
  savePushSubscription,
  removePushSubscription,
  sendWebPushToUser,
} from "@/server/services/push";
import { suspendUser } from "@/server/services/admin";
import {
  POST as subscribePost,
} from "@/app/api/push/subscribe/route";
import {
  DELETE as unsubscribeDelete,
} from "@/app/api/push/unsubscribe/route";

describe("Phase 18 Automated Tests: PWA Ringkas & Native Web Push Notifications (VAPID)", () => {
  beforeEach(async () => {
    await clearTestDatabase();
    vi.restoreAllMocks();
  });

  it("1. manifest() mengembalikan konfigurasi standalone yang valid dan semua ikon PNG tersedia non-kosong", () => {
    const m = manifest();
    expect(m.name).toBe("BarberCraft — Platform Shift Barbershop");
    expect(m.short_name).toBe("BarberCraft");
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/login");
    expect(m.background_color).toBe("#FFF9F0");
    expect(m.theme_color).toBe("#FFF9F0");
    expect(Array.isArray(m.icons)).toBe(true);
    expect(m.icons).toHaveLength(3);

    const iconFiles = [
      "icon-192.png",
      "icon-512.png",
      "icon-maskable-512.png",
      "apple-touch-icon.png",
    ];
    for (const file of iconFiles) {
      const fullPath = path.join(process.cwd(), "public", "icons", file);
      expect(fs.existsSync(fullPath)).toBe(true);
      const stat = fs.statSync(fullPath);
      expect(stat.size).toBeGreaterThan(500);
    }
  });

  it("2. public/sw.js mengecualikan /api/, rute terautentikasi, dan _rsc dari cache, mengarahkan offline ke /offline, serta menangani event push & notificationclick", () => {
    const swPath = path.join(process.cwd(), "public", "sw.js");
    const swContent = fs.readFileSync(swPath, "utf-8");

    expect(swContent).toContain("url.origin !== self.location.origin");
    expect(swContent).toContain('request.method !== "GET"');
    expect(swContent).toContain('url.searchParams.has("_rsc")');
    expect(swContent).toContain('"/api/"');
    expect(swContent).toContain('"/owner/"');
    expect(swContent).toContain('"/capster/"');
    expect(swContent).toContain('"/admin/"');
    expect(swContent).toContain('caches.match("/offline")');
    expect(swContent).toContain('addEventListener("push"');
    expect(swContent).toContain('addEventListener("notificationclick"');
  });

  it("3. next.config.ts menyetel Cache-Control no-cache/no-store untuk /sw.js dan copy PWA/WebPush tersedia", async () => {
    expect(typeof nextConfig.headers).toBe("function");
    const headersList = await nextConfig.headers!();
    const swRule = headersList.find((h) => h.source === "/sw.js");
    expect(swRule).toBeDefined();
    expect(swRule?.headers).toContainEqual({
      key: "Cache-Control",
      value: "no-cache, no-store, must-revalidate",
    });

    expect(copy.pwa.offlineTitle).toBe("Koneksi Internet Terputus");
    expect(copy.pwa.retryBtn).toBe("Coba Lagi");
    expect(copy.webPush.cardTitle).toBe("Notifikasi Push Perangkat Ini");
  });

  it("4. Endpoint /api/push/subscribe dan /unsubscribe menolak permintaan tidak terautentikasi (401) serta isolasi kepemilikan subscription", async () => {
    const reqSub = new Request("http://localhost:3000/api/push/subscribe", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3000",
        Host: "localhost:3000",
      },
      body: JSON.stringify({
        endpoint: "https://fcm.googleapis.com/fcm/send/unauth-test",
        keys: { p256dh: "BEl62iUYgUivxIkv69yViEuiBIa-Ib9", auth: "tBHItJI5svbpez7KI4CCXg" },
      }),
    });
    const resSub = await subscribePost(reqSub);
    expect(resSub.status).toBe(401);

    const reqUnsub = new Request("http://localhost:3000/api/push/unsubscribe", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3000",
        Host: "localhost:3000",
      },
      body: JSON.stringify({
        endpoint: "https://fcm.googleapis.com/fcm/send/unauth-test",
      }),
    });
    const resUnsub = await unsubscribeDelete(reqUnsub);
    expect(resUnsub.status).toBe(401);

    // Uji isolasi IDOR pada removePushSubscription
    const userA = await createTestCapster();
    const userB = await createTestCapster();
    const endpointA = "https://fcm.googleapis.com/fcm/send/device-a-token";

    await savePushSubscription({
      userId: userA.user.id,
      input: {
        endpoint: endpointA,
        keys: {
          p256dh: "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-DeviceA",
          auth: "tBHItJI5svbpez7KI4CCXg",
        },
      },
    });

    // User B mencoba menghapus subscription milik User A -> 0 terhapus
    const idorAttempt = await removePushSubscription({
      userId: userB.user.id,
      endpoint: endpointA,
    });
    expect(idorAttempt.deletedCount).toBe(0);

    // Subscription User A masih ada
    expect(
      await testPrisma.pushSubscription.count({ where: { userId: userA.user.id } })
    ).toBe(1);
  });

  it("5. sendWebPushToUser mengirim notifikasi VAPID, menyaring nomor WA, otomatis menghapus token 410, dan bersih saat akun di-suspend Admin", async () => {
    const admin = await testPrisma.user.create({
      data: { email: "admin_push@test.com", name: "Admin Push", role: "ADMIN" },
    });
    const capster = await createTestCapster();

    const activeEndpoint = "https://fcm.googleapis.com/fcm/send/active-token-1";
    const expiredEndpoint = "https://fcm.googleapis.com/fcm/send/expired-token-410";

    await savePushSubscription({
      userId: capster.user.id,
      input: {
        endpoint: activeEndpoint,
        keys: {
          p256dh: "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-Active1",
          auth: "tBHItJI5svbpez7KI4CCXg",
        },
      },
    });

    await savePushSubscription({
      userId: capster.user.id,
      input: {
        endpoint: expiredEndpoint,
        keys: {
          p256dh: "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-Expired410",
          auth: "tBHItJI5svbpez7KI4CCXg",
        },
      },
    });

    const sentPayloads: string[] = [];
    vi.spyOn(pushTransport, "setVapidDetails").mockImplementation(() => {});
    vi.spyOn(pushTransport, "sendNotification").mockImplementation(async (sub, payload) => {
      if (sub.endpoint === expiredEndpoint) {
        const err = Object.assign(new Error("Gone"), { statusCode: 410 });
        throw err;
      }
      sentPayloads.push(String(payload ?? ""));
      return { statusCode: 201, headers: {}, body: "" };
    });

    const result = await sendWebPushToUser({
      userId: capster.user.id,
      title: "Pengingat Shift",
      body: "Shift segera dimulai, jangan hubungi 081234567890 langsung.",
      url: "/capster/lamaran",
    });

    expect(result.sent).toBe(1);
    expect(result.removed).toBe(1);

    // Payload push tidak boleh membocorkan nomor telepon/WA
    expect(sentPayloads).toHaveLength(1);
    expect(sentPayloads[0]).not.toContain("081234567890");
    expect(sentPayloads[0]).toContain("[nomor disembunyikan]");

    // Token 410 harus sudah terhapus otomatis dari DB, tinggal activeEndpoint
    const remainingSubs = await testPrisma.pushSubscription.findMany({
      where: { userId: capster.user.id },
    });
    expect(remainingSubs).toHaveLength(1);
    expect(remainingSubs[0].endpoint).toBe(activeEndpoint);

    // Saat akun di-suspend Admin, semua PushSubscription milik pengguna ikut dihapus
    await suspendUser({
      adminUserId: admin.id,
      targetUserId: capster.user.id,
      reason: "Pelanggaran berulang aturan platform.",
    });

    expect(
      await testPrisma.pushSubscription.count({ where: { userId: capster.user.id } })
    ).toBe(0);
  });
});
