/**
 * NFR1: every text key the web app and the API use exists in the single Romanian
 * resource. Dynamic keys (e.g. `category.${value}`) are checked by the type system;
 * this test covers every literal `t('...')` call in the source.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isMessageKey, ro } from '../../shared/i18n/ro.ts';

const ROOT = join(import.meta.dirname, '..', '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|mts)$/.test(name) ? [path] : [];
  });
}

function usedKeys(): Map<string, string> {
  const keys = new Map<string, string>();
  const pattern = /\bt\(\s*'([^'`$]+)'/g;
  for (const dir of ['web/src', 'server', 'shared', 'netlify/functions']) {
    for (const file of sourceFiles(join(ROOT, dir))) {
      for (const match of readFileSync(file, 'utf8').matchAll(pattern)) keys.set(match[1]!, file);
    }
  }
  return keys;
}

describe('Romanian resource (NFR1)', () => {
  it('contains every literal key used in the source, each with non-empty text', () => {
    const keys = usedKeys();
    expect(keys.size).toBeGreaterThan(50);

    const missing = [...keys].filter(([key]) => !isMessageKey(key)).map(([key, file]) => `${key} (${file})`);
    expect(missing).toEqual([]);
    expect(Object.entries(ro).filter(([, text]) => text.trim() === '')).toEqual([]);
  });
});
