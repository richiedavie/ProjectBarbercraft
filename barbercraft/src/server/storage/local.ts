import fs from "fs/promises";
import path from "path";
import type { StorageDriver } from "./types";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class LocalStorageDriver implements StorageDriver {
  private readonly baseDir: string;
  private readonly quarantineDir: string;
  private readonly finalDir: string;

  constructor(baseDir?: string) {
    this.baseDir = path.resolve(baseDir ?? path.join(process.cwd(), "storage"));
    this.quarantineDir = path.join(this.baseDir, "quarantine");
    this.finalDir = path.join(this.baseDir, "media");
  }

  private assertSafeKey(key: string): void {
    if (!UUID_REGEX.test(key)) {
      throw new Error(`Invalid storage key format: ${key}`);
    }
  }

  private resolveSafe(dir: string, key: string): string {
    this.assertSafeKey(key);
    const resolved = path.resolve(dir, key);
    if (!resolved.startsWith(dir + path.sep)) {
      throw new Error("Path traversal detected");
    }
    return resolved;
  }

  private async ensureDirs(): Promise<void> {
    await fs.mkdir(this.quarantineDir, { recursive: true });
    await fs.mkdir(this.finalDir, { recursive: true });
  }

  async putQuarantine(key: string, buffer: Buffer): Promise<void> {
    await this.ensureDirs();
    const target = this.resolveSafe(this.quarantineDir, key);
    await fs.writeFile(target, buffer, { mode: 0o640 });
  }

  async promoteToFinal(quarantineKey: string, finalKey: string): Promise<void> {
    await this.ensureDirs();
    const src = this.resolveSafe(this.quarantineDir, quarantineKey);
    const dest = this.resolveSafe(this.finalDir, finalKey);
    try {
      await fs.rename(src, dest);
    } catch {
      await fs.copyFile(src, dest);
      await fs.unlink(src).catch(() => undefined);
    }
  }

  async deleteQuarantine(key: string): Promise<void> {
    const target = this.resolveSafe(this.quarantineDir, key);
    await fs.unlink(target).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== "ENOENT") throw err;
    });
  }

  async deleteFinal(key: string): Promise<void> {
    const target = this.resolveSafe(this.finalDir, key);
    await fs.unlink(target).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== "ENOENT") throw err;
    });
  }

  async readFinal(key: string): Promise<Buffer> {
    const target = this.resolveSafe(this.finalDir, key);
    return fs.readFile(target);
  }

  async existsFinal(key: string): Promise<boolean> {
    const target = this.resolveSafe(this.finalDir, key);
    try {
      await fs.access(target);
      return true;
    } catch {
      return false;
    }
  }

  async listStaleQuarantine(olderThanMs: number, limit: number): Promise<string[]> {
    await this.ensureDirs();
    const entries = await fs.readdir(this.quarantineDir, { withFileTypes: true });
    const cutoff = Date.now() - olderThanMs;
    const stale: string[] = [];

    for (const entry of entries) {
      if (stale.length >= limit) break;
      if (!entry.isFile() || !UUID_REGEX.test(entry.name)) continue;
      const fullPath = path.join(this.quarantineDir, entry.name);
      try {
        const stat = await fs.stat(fullPath);
        if (stat.mtimeMs < cutoff) {
          stale.push(entry.name);
        }
      } catch {
        // Ignore race condition if already deleted
      }
    }
    return stale;
  }
}

export const defaultStorageDriver: StorageDriver = new LocalStorageDriver();

