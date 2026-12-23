import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCosineSimilarity,
  computeLexicalOverlap,
  computeDecayScore,
  rankMemories,
  buildMemoryExportBundle,
  parseMemoryImportBundle,
  cleanupOcrArtifacts,
} from './memoryHelpers';

test('computeCosineSimilarity handles aligned, orthogonal, and invalid vectors', () => {
  assert.equal(computeCosineSimilarity([1, 0, 0], [1, 0, 0]), 1);
  assert.equal(computeCosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(computeCosineSimilarity([1, 0], [-1, 0]), -1);
  assert.equal(computeCosineSimilarity([1, 2], [1]), 0);
  assert.equal(computeCosineSimilarity([0, 0], [1, 2]), 0);
});

test('rankMemories prefers real vector cosine similarity when embeddings exist', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');
  const records = [
    {
      id: 'm1',
      title: 'Unrelated Alpha',
      content: 'Completely different words',
      source: 'ocr' as const,
      tags: ['alpha'],
      createdAt: '2026-12-22T11:00:00Z',
      embedding: [0, 1, 0],
    },
    {
      id: 'm2',
      title: 'Vector Match Beta',
      content: 'Semantic hit',
      source: 'schema' as const,
      tags: ['beta'],
      createdAt: '2026-12-22T11:00:00Z',
      embedding: [0.98, 0.05, 0],
    },
  ];
  const ranked = rankMemories(records, 'alpha', [1, 0, 0], now);
  assert.equal(ranked[0].record.id, 'm2');
  assert.equal(ranked[0].matchMethod, 'vector');
  assert.ok(ranked[0].similarity > 0.99);
});

test('computeLexicalOverlap and computeDecayScore fall back cleanly', () => {
  const overlap = computeLexicalOverlap('invoice total usd', 'Vendor invoice total 420 USD');
  assert.equal(overlap, 1);

  const now = Date.parse('2026-12-22T12:00:00Z');
  const fresh = computeDecayScore('2026-12-22T12:00:00Z', now);
  const old = computeDecayScore('2026-09-01T12:00:00Z', now);
  assert.ok(fresh > old);
  assert.ok(old >= 0.35);
});

test('memory export/import bundle round-trips safely', () => {
  const bundle = buildMemoryExportBundle([
    {
      id: 'mem-1',
      title: 'Saved Invoice',
      content: 'Total $99.50',
      source: 'ocr',
      tags: ['invoice'],
      createdAt: '2026-12-22T12:00:00Z',
      embedding: [0.1, 0.2, 0.3],
      embeddingModel: 'gemini-embedding-2',
    },
  ]);
  const parsed = parseMemoryImportBundle(JSON.stringify(bundle));
  assert.equal(parsed.valid, true);
  if (parsed.valid) {
    assert.equal(parsed.records.length, 1);
    assert.equal(parsed.records[0].embeddingModel, 'gemini-embedding-2');
  }
  assert.equal(parseMemoryImportBundle('{broken').valid, false);
});

test('cleanupOcrArtifacts rejoins hyphenated wraps and normalizes spacing', () => {
  const raw = '  multi-\nline   “quoted”\u00a0text  \n\n\n\nsecond\t\tline  ';
  assert.equal(cleanupOcrArtifacts(raw), 'multiline "quoted" text\n\nsecond line');
});
