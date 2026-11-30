/**
 * In-memory `FileStorage` for tests and local development. Same contract as the
 * Supabase Storage adapter; reading a missing path throws, like the real one.
 */
import type { FileStorage, StoredFile } from '../../ports.ts';

interface Entry extends StoredFile {
  storedAt: Date;
}

export interface MemoryFileStorage extends FileStorage {
  /** Test helper: the paths currently stored. */
  paths(): string[];
}

export function createMemoryStorage(): MemoryFileStorage {
  const files = new Map<string, Entry>();
  return {
    async upload(path, bytes, contentType) {
      files.set(path, { bytes: new Uint8Array(bytes), contentType, storedAt: new Date() });
    },
    async read(path) {
      const entry = files.get(path);
      if (!entry) throw new Error(`Storage object not found: ${path}`);
      return { bytes: new Uint8Array(entry.bytes), contentType: entry.contentType };
    },
    async delete(paths) {
      for (const path of paths) files.delete(path);
    },
    async list(prefix) {
      return [...files.keys()].filter((path) => path.startsWith(prefix));
    },
    async listOlderThan(before) {
      return [...files.entries()].filter(([, entry]) => entry.storedAt < before).map(([path]) => path);
    },
    paths() {
      return [...files.keys()];
    },
  };
}
