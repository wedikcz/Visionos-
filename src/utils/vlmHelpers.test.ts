import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeBoundingBox,
  parseVlmJsonOutput,
  sanitizeGroundingObjects,
  sanitizeOcrResult,
  extractOcrEntities,
  formatOcrText,
  buildOcrMarkdownExport,
  convertTableToMarkdown,
  convertTableToCsv,
  validateOllamaBaseUrl,
  validateOpenAICompatBaseUrl,
  validateCustomJsonSchema,
  buildSessionExportBundle,
  parseSessionImportBundle,
  buildSimulationVlmResult,
} from './vlmHelpers';

test('normalizeBoundingBox scales 0..1000 and 0..1 coordinates accurately', () => {
  const scaled = normalizeBoundingBox([100, 200, 600, 800]);
  assert.ok(scaled);
  assert.equal(scaled.top, '10.00%');
  assert.equal(scaled.left, '20.00%');
  assert.equal(scaled.width, '60.00%');
  assert.equal(scaled.height, '50.00%');

  const unit = normalizeBoundingBox([0.1, 0.25, 0.5, 0.75]);
  assert.ok(unit);
  assert.equal(unit.ymin, 100);
  assert.equal(unit.xmin, 250);
  assert.equal(unit.ymax, 500);
  assert.equal(unit.xmax, 750);

  assert.equal(normalizeBoundingBox([500, 100, 200, 800]), null);
  assert.equal(normalizeBoundingBox([1, 2, 3]), null);
});

test('parseVlmJsonOutput strips code fences and extracts embedded JSON', () => {
  const fenced = '```json\n{"summary":"ok","objects":[{"label":"cat","box_2d":[10,20,300,400]}]}\n```';
  const parsed = parseVlmJsonOutput(fenced) as { summary: string; objects: unknown[] };
  assert.equal(parsed.summary, 'ok');
  const objects = sanitizeGroundingObjects(parsed);
  assert.equal(objects.length, 1);
  assert.equal(objects[0].label, 'cat');
  assert.deepEqual(objects[0].box_2d, [10, 20, 300, 400]);

  assert.equal(parseVlmJsonOutput('not json at all'), null);
});

test('sanitizeOcrResult and table exporters produce clean Markdown and CSV', () => {
  const ocr = sanitizeOcrResult(
    {
      full_text: 'Invoice #42',
      language: 'en',
      tables: [
        {
          title: 'Line Items',
          headers: ['Item', 'Qty'],
          rows: [
            ['GPU "Node"', '2'],
            ['SSD | NVMe', '4'],
          ],
        },
      ],
    },
    'fallback'
  );
  assert.equal(ocr.fullText, 'Invoice #42');
  assert.equal(ocr.tables.length, 1);

  const md = convertTableToMarkdown(ocr.tables[0]);
  assert.match(md, /### Line Items/);
  assert.match(md, /SSD \\\| NVMe/);

  const csv = convertTableToCsv(ocr.tables[0]);
  assert.match(csv, /"GPU ""Node"""/);
});

test('validateOllamaBaseUrl allows loopback/env origin and blocks unsafe or metadata targets', () => {
  assert.equal(validateOllamaBaseUrl('http://localhost:11434').valid, true);
  assert.equal(validateOllamaBaseUrl('http://127.0.0.1:11434/api/chat').valid, true);
  assert.equal(
    validateOllamaBaseUrl('http://ollama.internal:11434', 'http://ollama.internal:11434').valid,
    true
  );

  assert.equal(validateOllamaBaseUrl('http://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateOllamaBaseUrl('http://metadata.google.internal').valid, false);
  assert.equal(validateOllamaBaseUrl('file:///etc/passwd').valid, false);
  assert.equal(validateOllamaBaseUrl('http://user:pass@localhost:11434').valid, false);
  assert.equal(validateOllamaBaseUrl('http://example.com:11434').valid, false);
});

test('validateOpenAICompatBaseUrl allowlists known HTTPS gateways and loopback vLLM/LM Studio', () => {
  const openrouter = validateOpenAICompatBaseUrl('https://openrouter.ai/api/v1');
  assert.equal(openrouter.valid, true);
  if (openrouter.valid) {
    assert.equal(openrouter.normalizedBaseUrl, 'https://openrouter.ai/api');
  }

  const localVllm = validateOpenAICompatBaseUrl('http://localhost:8000/v1');
  assert.equal(localVllm.valid, true);
  if (localVllm.valid) {
    assert.equal(localVllm.normalizedBaseUrl, 'http://localhost:8000');
  }

  assert.equal(validateOpenAICompatBaseUrl('http://openrouter.ai/api').valid, false);
  assert.equal(validateOpenAICompatBaseUrl('http://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateOpenAICompatBaseUrl('https://evil.example.com/v1').valid, false);
  assert.equal(validateOpenAICompatBaseUrl('https://user:pass@api.openai.com').valid, false);
});

test('validateCustomJsonSchema enforces root type and non-empty object properties', () => {
  const validObj = validateCustomJsonSchema(
    JSON.stringify({ type: 'object', properties: { name: { type: 'string' } } })
  );
  assert.equal(validObj.valid, true);

  assert.equal(validateCustomJsonSchema('{bad json').valid, false);
  assert.equal(validateCustomJsonSchema(JSON.stringify({ type: 'OBJECT', properties: { a: {} } })).valid, false);
  assert.equal(validateCustomJsonSchema(JSON.stringify({ type: 'object', properties: {} })).valid, false);
});

test('buildSessionExportBundle and parseSessionImportBundle round-trip sessions safely', () => {
  const bundle = buildSessionExportBundle([
    {
      id: 'sess-1',
      title: 'Diagram Audit',
      mode: 'schema',
      createdAt: '2026-12-22T09:00:00Z',
      updatedAt: '2026-12-22T09:01:00Z',
      imageCount: 1,
      messages: [],
      lastSchemaOutput: { ok: true },
    },
  ]);

  const parsed = parseSessionImportBundle(JSON.stringify(bundle));
  assert.equal(parsed.valid, true);
  if (parsed.valid) {
    assert.equal(parsed.sessions.length, 1);
    assert.equal(parsed.sessions[0].mode, 'schema');
    assert.deepEqual(parsed.sessions[0].lastSchemaOutput, { ok: true });
  }

  assert.equal(parseSessionImportBundle('invalid').valid, false);
  assert.equal(parseSessionImportBundle(JSON.stringify({ sessions: [] })).valid, false);
});

test('buildSimulationVlmResult returns explicit simulation structures for each mode', () => {
  const grounding = buildSimulationVlmResult('grounding', 'find ui', 1);
  assert.equal(grounding.engine, 'simulation');
  assert.ok((grounding.groundingObjects ?? []).length >= 2);

  const ocr = buildSimulationVlmResult('ocr', 'read', 1);
  assert.equal(ocr.engine, 'simulation');
  assert.ok((ocr.ocrResult?.tables ?? []).length >= 1);

  const schema = buildSimulationVlmResult('schema', 'extract', 1, {
    type: 'object',
    properties: { total: { type: 'number' }, tags: { type: 'array' } },
  });
  assert.equal(schema.engine, 'simulation');
  assert.deepEqual(schema.schemaOutput, { total: 42, tags: ['simulated_item_1', 'simulated_item_2'] });
});

test('sanitizeOcrResult parses localized blocks and clamps confidence', () => {
  const ocr = sanitizeOcrResult(
    {
      full_text: 'VISIONOS HEADER\nTotal: $99.50',
      language: 'en',
      blocks: [
        { text: '  VISIONOS HEADER  ', box_2d: [0.1, 0.2, 0.2, 0.8], confidence: 1.4, block_type: 'heading' },
        { text: 'Invalid box', box_2d: [500, 100, 200, 400], block_type: 'line' },
        { text: '   ', box_2d: [10, 10, 50, 50] },
        { text: 'Total: $99.50', box_2d: [300, 100, 380, 420], confidence: 0.91, block_type: 'unknown' },
      ],
      tables: [],
    },
    ''
  );
  assert.equal(ocr.blocks?.length, 2);
  assert.equal(ocr.blocks?.[0].text, 'VISIONOS HEADER');
  assert.deepEqual(ocr.blocks?.[0].box_2d, [100, 200, 200, 800]);
  assert.equal(ocr.blocks?.[0].confidence, 1);
  assert.equal(ocr.blocks?.[0].blockType, 'heading');
  assert.equal(ocr.blocks?.[1].blockType, 'text');
  assert.equal(ocr.blocks?.[1].confidence, 0.91);
});

test('extractOcrEntities pulls URLs, emails, dates, amounts, and codes with deduplication', () => {
  const sample = `
    Docs: https://visionos.local/docs and https://visionos.local/docs
    Contact: ops@visionos.local
    Issued: 2026-12-22 | Due: 01/15/2027
    Total: $1,420.50 | Fee: 250 EUR
    Ref: VP-2026-Q4 | Latency: 12.4ms
  `;
  const entities = extractOcrEntities(sample);
  assert.deepEqual(entities.urls, ['https://visionos.local/docs']);
  assert.deepEqual(entities.emails, ['ops@visionos.local']);
  assert.ok(entities.dates.includes('2026-12-22'));
  assert.ok(entities.dates.includes('01/15/2027'));
  assert.ok(entities.amounts.includes('$1,420.50'));
  assert.ok(entities.amounts.includes('250 EUR'));
  assert.ok(entities.codes.includes('VP-2026-Q4'));
  assert.ok(entities.codes.includes('12.4ms'));
});

test('formatOcrText and buildOcrMarkdownExport format OCR content cleanly', () => {
  const raw = '  Line   One  \n\n\n\n  Line\tTwo  \n';
  assert.equal(formatOcrText(raw, 'preserve'), raw);
  assert.equal(formatOcrText(raw, 'clean'), 'Line One\n\nLine Two');
  assert.equal(formatOcrText(raw, 'single_line'), 'Line One Line Two');

  const md = buildOcrMarkdownExport({
    fullText: 'Receipt Summary',
    language: 'en',
    tables: [{ title: 'Items', headers: ['Name', 'Cost'], rows: [['GPU', '$100']] }],
  });
  assert.match(md, /## Extracted Text \(en\)/);
  assert.match(md, /Receipt Summary/);
  assert.match(md, /### Items/);
  assert.match(md, /\| GPU \| \$100 \|/);
});

