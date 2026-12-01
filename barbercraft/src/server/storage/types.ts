export interface StorageDriver {
  putQuarantine(key: string, buffer: Buffer): Promise<void>;
  promoteToFinal(quarantineKey: string, finalKey: string): Promise<void>;
  deleteQuarantine(key: string): Promise<void>;
  deleteFinal(key: string): Promise<void>;
  readFinal(key: string): Promise<Buffer>;
  existsFinal(key: string): Promise<boolean>;
  listStaleQuarantine(olderThanMs: number, limit: number): Promise<string[]>;
}

