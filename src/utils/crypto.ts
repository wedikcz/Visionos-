/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Cryptographic Integrity Utilities
 * Canonical JSON serialization and real Web Crypto SHA-256 hashing.
 */

function normalizeForCanonicalJson(value: unknown): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(normalizeForCanonicalJson);
  }

  const record = value as Record<string, unknown>;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(record).sort()) {
    const entry = record[key];
    if (entry !== undefined) {
      sorted[key] = normalizeForCanonicalJson(entry);
    }
  }
  return sorted;
}

export function canonicalJsonStringify(value: unknown): string {
  return JSON.stringify(normalizeForCanonicalJson(value));
}

export async function computeSha256Hex(input: unknown): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API (crypto.subtle) is unavailable in this runtime; cannot sign payload.');
  }

  const serialized = typeof input === 'string' ? input : canonicalJsonStringify(input);
  const bytes = new TextEncoder().encode(serialized);
  const digestBuffer = await subtle.digest('SHA-256', bytes);
  const digestArray = Array.from(new Uint8Array(digestBuffer));
  return digestArray.map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
