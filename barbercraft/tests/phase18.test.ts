import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import manifest from "@/app/manifest";
import nextConfig from "../next.config";
import { copy } from "@/lib/copy";

describe("Phase 18 Automated Tests: PWA Ringkas (Manifest, Icons, SW & Offline)", () => {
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

  it("2. public/sw.js mengecualikan /api/, rute terautentikasi, dan _rsc dari cache, serta mengarahkan error navigasi ke /offline", () => {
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
  });

  it("3. next.config.ts menyetel Cache-Control no-cache/no-store untuk /sw.js dan copy.pwa.offlineTitle tersedia", async () => {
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
  });
});

