/**
 * `FileStorage` over Supabase Storage, private bucket `receipts` in the EU project
 * (NFR5). Only the server holds the service role key. Reads go through a short-lived
 * signed URL fetched by the receipt worker; no URL is ever handed to the browser.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { FileStorage, StoredFile } from '../ports.ts';

export interface SupabaseStorageConfig {
  url: string;
  serviceRoleKey: string;
  bucket?: string;
}

const SIGNED_URL_TTL_SECONDS = 60;
const PAGE_SIZE = 1000;

interface ListedObject {
  name: string;
  id: string | null;
  created_at: string | null;
}

export class SupabaseFileStorage implements FileStorage {
  private readonly client: SupabaseClient;
  private readonly bucket: string;

  constructor(config: SupabaseStorageConfig) {
    this.client = createClient(config.url, config.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    this.bucket = config.bucket ?? 'receipts';
  }

  private get store() {
    return this.client.storage.from(this.bucket);
  }

  async upload(path: string, bytes: Uint8Array, contentType: string): Promise<void> {
    const { error } = await this.store.upload(path, bytes, { contentType, upsert: false });
    if (error) throw new Error(`Storage upload failed for ${path}: ${error.message}`);
  }

  async read(path: string): Promise<StoredFile> {
    const { data, error } = await this.store.createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
    if (error || !data) throw new Error(`Storage signed URL failed for ${path}: ${error?.message ?? 'no URL'}`);
    const response = await fetch(data.signedUrl);
    if (!response.ok) throw new Error(`Storage read failed for ${path}: HTTP ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    return { bytes, contentType: response.headers.get('content-type') ?? 'application/octet-stream' };
  }

  async delete(paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    const { error } = await this.store.remove(paths);
    if (error) throw new Error(`Storage delete failed: ${error.message}`);
  }

  /** Lists one folder level, page by page. Folders have a null id. */
  private async listFolder(folder: string): Promise<ListedObject[]> {
    const all: ListedObject[] = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await this.store.list(folder, { limit: PAGE_SIZE, offset });
      if (error) throw new Error(`Storage list failed for "${folder}": ${error.message}`);
      all.push(...(data as ListedObject[]));
      if (data.length < PAGE_SIZE) return all;
    }
  }

  async list(prefix: string): Promise<string[]> {
    const folder = prefix.replace(/\/+$/, '');
    const objects = await this.listFolder(folder);
    return objects.filter((object) => object.id !== null).map((object) => `${folder}/${object.name}`);
  }

  async listOlderThan(before: Date): Promise<string[]> {
    const folders = (await this.listFolder('')).filter((entry) => entry.id === null);
    const old: string[] = [];
    for (const folder of folders) {
      const objects = await this.listFolder(folder.name);
      for (const object of objects) {
        if (object.id !== null && object.created_at && new Date(object.created_at) < before) {
          old.push(`${folder.name}/${object.name}`);
        }
      }
    }
    return old;
  }
}
