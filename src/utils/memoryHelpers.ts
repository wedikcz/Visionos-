/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Shared Memory Fabric & OCR Cleanup Helpers
 * Pure functions for cosine similarity ranking, Ebbinghaus decay scoring,
 * Memory Fabric JSON export/import bundles, and one-click OCR artifact cleanup.
 */

export type MemorySourceType = 'system_seed' | 'ocr' | 'schema' | 'manual' | 'swarm_task';

export interface MemoryRecord {
  id: string;
  title: string;
  content: string;
  source: MemorySourceType;
  tags: string[];
  createdAt: string;
  embedding?: number[];
  embeddingModel?: string;
  metadata?: Record<string, unknown>;
}

export interface RankedMemoryResult {
  record: MemoryRecord;
  similarity: number;
  decayScore: number;
  combinedScore: number;
  matchMethod: 'vector' | 'lexical';
}

export interface MemoryExportBundle {
  format: 'visionos-prime-memory-fabric';
  version: 1;
  exportedAt: string;
  records: MemoryRecord[];
}

export function computeCosineSimilarity(a: number[], b: number[]): number {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = Number(a[i]);
    const vb = Number(b[i]);
    if (!Number.isFinite(va) || !Number.isFinite(vb)) return 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  if (normA <= 0 || normB <= 0) return 0;
  const score = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  return Math.max(-1, Math.min(1, Number(score.toFixed(4))));
}

export function computeLexicalOverlap(query: string, text: string): number {
  const tokenize = (s: string) =>
    s
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((tok) => tok.length >= 2);
  const qTokens = Array.from(new Set(tokenize(query)));
  if (qTokens.length === 0) return 0;
  const hay = new Set(tokenize(text));
  let hits = 0;
  for (const tok of qTokens) {
    if (hay.has(tok)) hits += 1;
  }
  return Number((hits / qTokens.length).toFixed(4));
}

export function computeDecayScore(createdAtIso: string, nowMs: number = Date.now()): number {
  const createdMs = Date.parse(createdAtIso);
  if (!Number.isFinite(createdMs)) return 0.75;
  const ageDays = Math.max(0, (nowMs - createdMs) / (1000 * 60 * 60 * 24));
  // Smooth Ebbinghaus-inspired decay floor at 0.35 (half-life ~14 days)
  const decay = 0.35 + 0.65 * Math.exp(-ageDays / 20);
  return Number(Math.max(0.35, Math.min(1, decay)).toFixed(4));
}

export function rankMemories(
  records: MemoryRecord[],
  query: string,
  queryEmbedding?: number[],
  nowMs: number = Date.now()
): RankedMemoryResult[] {
  const trimmedQuery = query.trim();
  const hasQueryVector = Array.isArray(queryEmbedding) && queryEmbedding.length > 0;

  return records
    .map((record) => {
      const decayScore = computeDecayScore(record.createdAt, nowMs);
      const canVector =
        hasQueryVector &&
        Array.isArray(record.embedding) &&
        record.embedding.length === queryEmbedding!.length;

      let similarity = 0;
      let matchMethod: 'vector' | 'lexical' = 'lexical';

      if (canVector) {
        similarity = Math.max(0, computeCosineSimilarity(queryEmbedding!, record.embedding!));
        matchMethod = 'vector';
      } else if (trimmedQuery) {
        similarity = computeLexicalOverlap(
          trimmedQuery,
          `${record.title} ${record.content} ${record.tags.join(' ')}`
        );
      } else {
        similarity = decayScore;
      }

      const combinedScore = Number((similarity * 0.85 + decayScore * 0.15).toFixed(4));
      return {
        record,
        similarity,
        decayScore,
        combinedScore,
        matchMethod,
      };
    })
    .sort((a, b) => b.combinedScore - a.combinedScore);
}

export function buildMemoryExportBundle(records: MemoryRecord[]): MemoryExportBundle {
  return {
    format: 'visionos-prime-memory-fabric',
    version: 1,
    exportedAt: new Date().toISOString(),
    records,
  };
}

export function parseMemoryImportBundle(
  rawJson: string
): { valid: true; records: MemoryRecord[] } | { valid: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { valid: false, error: 'Memory import file is not valid JSON.' };
  }

  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { records?: unknown }).records)
      ? (parsed as { records: unknown[] }).records
      : null;

  if (!rawList || rawList.length === 0) {
    return { valid: false, error: 'No memory records found in JSON file.' };
  }

  const validSources = new Set<string>(['system_seed', 'ocr', 'schema', 'manual', 'swarm_task']);
  const records: MemoryRecord[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.id !== 'string' || typeof rec.content !== 'string') continue;
    const src = typeof rec.source === 'string' && validSources.has(rec.source) ? (rec.source as MemorySourceType) : 'manual';
    records.push({
      id: rec.id,
      title: typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim() : rec.content.slice(0, 42),
      content: rec.content,
      source: src,
      tags: Array.isArray(rec.tags) ? rec.tags.map((t) => String(t).trim()).filter(Boolean) : [],
      createdAt: typeof rec.createdAt === 'string' ? rec.createdAt : new Date().toISOString(),
      embedding: Array.isArray(rec.embedding)
        ? rec.embedding.map(Number).filter((n) => Number.isFinite(n))
        : undefined,
      embeddingModel: typeof rec.embeddingModel === 'string' ? rec.embeddingModel : undefined,
      metadata: rec.metadata && typeof rec.metadata === 'object' ? (rec.metadata as Record<string, unknown>) : undefined,
    });
  }

  if (records.length === 0) {
    return { valid: false, error: 'No valid memory record objects matched the Memory Fabric schema.' };
  }

  return { valid: true, records };
}

/**
 * Smart local OCR cleanup: rejoins broken hyphenated line-wraps,
 * replaces smart quotes & non-breaking spaces, collapses messy spaces.
 */
export function cleanupOcrArtifacts(rawText: string): string {
  if (!rawText) return '';
  return rawText
    .replace(/\u00a0/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/([a-zA-Z])-\r?\n([a-zA-Z])/g, '$1$2')
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
