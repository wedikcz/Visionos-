/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Shared Qwen-VLM Helpers & Contracts
 * Pure functions used by both Express server proxy and React Vision Studio.
 */

export type VlmMode = 'chat' | 'grounding' | 'ocr' | 'schema' | 'compare' | 'video';
export type VlmEngine = 'cloud' | 'ollama' | 'openai_compat';
export type VlmThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

export interface VlmGenerationConfig {
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  thinkingLevel?: VlmThinkingLevel;
}

export interface VlmImageInput {
  base64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  label?: string;
}

export interface GroundingObject {
  label: string;
  box_2d: [number, number, number, number]; // [ymin, xmin, ymax, xmax] normalized 0..1000
  confidence?: number;
  category?: string;
  notes?: string;
}

export interface OcrTextBlock {
  text: string;
  box_2d: [number, number, number, number]; // [ymin, xmin, ymax, xmax] normalized 0..1000
  confidence?: number;
  blockType?: 'heading' | 'line' | 'code' | 'table' | 'label' | 'text';
}

export interface OcrTable {
  title?: string;
  headers: string[];
  rows: string[][];
}

export interface OcrResult {
  fullText: string;
  language?: string;
  tables: OcrTable[];
  blocks?: OcrTextBlock[];
}

export interface VlmChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  mode: VlmMode;
  engine: VlmEngine | 'simulation';
  modelUsed?: string;
  thinkingLevel?: VlmThinkingLevel;
  thoughtSummary?: string;
  groundingObjects?: GroundingObject[];
  ocrResult?: OcrResult;
  schemaOutput?: unknown;
  imageLabels?: string[];
}

export interface VlmSession {
  id: string;
  title: string;
  mode: VlmMode;
  createdAt: string;
  updatedAt: string;
  thumbnailDataUrl?: string;
  imageCount: number;
  messages: VlmChatMessage[];
  lastGrounding?: GroundingObject[];
  lastOcr?: OcrResult;
  lastSchemaOutput?: unknown;
}

export interface VlmAnalyzeRequest {
  engine: VlmEngine;
  mode: VlmMode;
  prompt: string;
  images: VlmImageInput[];
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  ollamaUrl?: string;
  ollamaModel?: string;
  openAiCompatUrl?: string;
  openAiCompatModel?: string;
  generation?: VlmGenerationConfig;
  customSchema?: Record<string, unknown>;
  simulate?: boolean;
}

export interface VlmAnalyzeResponse {
  text: string;
  mode: VlmMode;
  engine: VlmEngine | 'simulation';
  modelUsed: string;
  latencyMs: number;
  thinkingLevel?: VlmThinkingLevel;
  thoughtSummary?: string;
  groundingObjects?: GroundingObject[];
  ocrResult?: OcrResult;
  schemaOutput?: unknown;
}

export interface NormalizedCssBox {
  top: string;
  left: string;
  width: string;
  height: string;
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
}

export function normalizeBoundingBox(box: number[]): NormalizedCssBox | null {
  if (!Array.isArray(box) || box.length !== 4) return null;
  const nums = box.map((n) => Number(n));
  if (nums.some((n) => !Number.isFinite(n))) return null;

  // Auto-detect 0..1 normalized floats vs 0..1000 integer scale
  const maxVal = Math.max(...nums.map((n) => Math.abs(n)));
  const scale = maxVal > 0 && maxVal <= 1.0 ? 1000 : 1;

  const clamp = (v: number) => Math.max(0, Math.min(1000, Math.round(v * scale)));
  const ymin = clamp(nums[0]);
  const xmin = clamp(nums[1]);
  const ymax = clamp(nums[2]);
  const xmax = clamp(nums[3]);

  if (ymax <= ymin || xmax <= xmin) return null;

  return {
    top: `${(ymin / 10).toFixed(2)}%`,
    left: `${(xmin / 10).toFixed(2)}%`,
    width: `${((xmax - xmin) / 10).toFixed(2)}%`,
    height: `${((ymax - ymin) / 10).toFixed(2)}%`,
    ymin,
    xmin,
    ymax,
    xmax,
  };
}

export function parseVlmJsonOutput(rawText: string): unknown | null {
  if (!rawText || typeof rawText !== 'string') return null;
  let cleaned = rawText.trim();
  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.slice(7);
  } else if (cleaned.startsWith('```')) {
    cleaned = cleaned.slice(3);
  }
  if (cleaned.endsWith('```')) {
    cleaned = cleaned.slice(0, -3);
  }
  cleaned = cleaned.trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    // Attempt extracting the first JSON object or array span
    const objStart = cleaned.indexOf('{');
    const objEnd = cleaned.lastIndexOf('}');
    if (objStart !== -1 && objEnd > objStart) {
      try {
        return JSON.parse(cleaned.slice(objStart, objEnd + 1));
      } catch {
        // Fall through
      }
    }
    const arrStart = cleaned.indexOf('[');
    const arrEnd = cleaned.lastIndexOf(']');
    if (arrStart !== -1 && arrEnd > arrStart) {
      try {
        return JSON.parse(cleaned.slice(arrStart, arrEnd + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function sanitizeGroundingObjects(raw: unknown): GroundingObject[] {
  const candidates = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { objects?: unknown }).objects)
      ? (raw as { objects: unknown[] }).objects
      : [];

  const result: GroundingObject[] = [];
  for (const item of candidates) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawBox = rec.box_2d ?? rec.bounding_box ?? rec.bbox;
    if (!Array.isArray(rawBox) || rawBox.length !== 4) continue;
    const normalized = normalizeBoundingBox(rawBox.map(Number));
    if (!normalized) continue;

    result.push({
      label: typeof rec.label === 'string'
        ? rec.label
        : typeof rec.name === 'string'
          ? rec.name
          : 'object',
      box_2d: [normalized.ymin, normalized.xmin, normalized.ymax, normalized.xmax],
      confidence: typeof rec.confidence === 'number' ? Math.max(0, Math.min(1, rec.confidence)) : undefined,
      category: typeof rec.category === 'string' ? rec.category : undefined,
      notes: typeof rec.notes === 'string' ? rec.notes : undefined,
    });
  }
  return result;
}

export function sanitizeOcrResult(raw: unknown, fallbackText: string): OcrResult {
  if (!raw || typeof raw !== 'object') {
    return { fullText: fallbackText, tables: [], blocks: [] };
  }
  const rec = raw as Record<string, unknown>;
  const fullText =
    typeof rec.full_text === 'string'
      ? rec.full_text
      : typeof rec.fullText === 'string'
        ? rec.fullText
        : fallbackText;
  const language = typeof rec.language === 'string' ? rec.language : undefined;
  const rawTables = Array.isArray(rec.tables) ? rec.tables : [];

  const tables: OcrTable[] = rawTables
    .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
    .map((t) => ({
      title: typeof t.title === 'string' ? t.title : undefined,
      headers: Array.isArray(t.headers) ? t.headers.map((h) => String(h ?? '')) : [],
      rows: Array.isArray(t.rows)
        ? t.rows
            .filter(Array.isArray)
            .map((row) => row.map((cell) => String(cell ?? '')))
        : [],
    }))
    .filter((t) => t.headers.length > 0 || t.rows.length > 0);

  const validBlockTypes = new Set(['heading', 'line', 'code', 'table', 'label', 'text']);
  const rawBlocks = Array.isArray(rec.blocks) ? rec.blocks : [];
  const blocks: OcrTextBlock[] = [];
  for (const item of rawBlocks) {
    if (!item || typeof item !== 'object') continue;
    const b = item as Record<string, unknown>;
    const text = typeof b.text === 'string' ? b.text.trim() : '';
    const rawBox = b.box_2d ?? b.bounding_box ?? b.bbox;
    if (!text || !Array.isArray(rawBox) || rawBox.length !== 4) continue;
    const norm = normalizeBoundingBox(rawBox.map(Number));
    if (!norm) continue;
    const rawType = typeof b.block_type === 'string' ? b.block_type : typeof b.blockType === 'string' ? b.blockType : 'text';
    blocks.push({
      text,
      box_2d: [norm.ymin, norm.xmin, norm.ymax, norm.xmax],
      confidence: typeof b.confidence === 'number' ? Math.max(0, Math.min(1, b.confidence)) : undefined,
      blockType: validBlockTypes.has(rawType) ? (rawType as OcrTextBlock['blockType']) : 'text',
    });
  }

  return { fullText, language, tables, blocks };
}

export interface OcrExtractedEntities {
  urls: string[];
  emails: string[];
  dates: string[];
  amounts: string[];
  codes: string[];
}

export function extractOcrEntities(text: string): OcrExtractedEntities {
  if (!text) {
    return { urls: [], emails: [], dates: [], amounts: [], codes: [] };
  }
  const dedupe = (items: string[] | null) =>
    Array.from(new Set((items ?? []).map((s) => s.trim()).filter(Boolean))).slice(0, 20);

  const urls = dedupe(text.match(/https?:\/\/[^\s)>"']+/gi));
  const emails = dedupe(text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g));
  const dates = dedupe(
    text.match(/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/.]\d{1,2}[/.]\d{2,4})\b/g)
  );
  const amounts = dedupe(
    text.match(/(?:[$€£¥]\s?\d[\d,.]*|\b\d[\d,.]*\s?(?:USD|EUR|GBP|CZK)\b)/gi)
  );
  const codes = dedupe(
    text.match(/\b(?:[A-Z]{2,}-\d{2,}[A-Z0-9-]*|\d+\.\d+\s?(?:m|cm|mm|ms|GB|MB|kB|Hz|GHz|%))\b/g)
  );

  return { urls, emails, dates, amounts, codes };
}

export function formatOcrText(
  text: string,
  mode: 'preserve' | 'clean' | 'single_line'
): string {
  if (!text) return '';
  if (mode === 'preserve') return text;
  if (mode === 'single_line') {
    return text.replace(/\s+/g, ' ').trim();
  }
  // 'clean': normalize trailing whitespace and collapse excessive blank lines
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function buildOcrMarkdownExport(ocrResult: OcrResult): string {
  const sections: string[] = [];
  const langSuffix = ocrResult.language ? ` (${ocrResult.language})` : '';
  sections.push(`## Extracted Text${langSuffix}\n\n${ocrResult.fullText.trim()}`);
  for (const table of ocrResult.tables) {
    sections.push(convertTableToMarkdown(table));
  }
  return sections.join('\n\n---\n\n');
}

export function convertTableToMarkdown(table: OcrTable): string {
  const escapePipe = (cell: string) => cell.replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const headers = table.headers.length > 0
    ? table.headers
    : (table.rows[0] ?? []).map((_, idx) => `Col ${idx + 1}`);
  const headerLine = `| ${headers.map(escapePipe).join(' | ')} |`;
  const sepLine = `| ${headers.map(() => '---').join(' | ')} |`;
  const bodyLines = table.rows.map((row) => {
    const padded = headers.map((_, idx) => escapePipe(row[idx] ?? ''));
    return `| ${padded.join(' | ')} |`;
  });
  const titlePrefix = table.title ? `### ${table.title}\n\n` : '';
  return `${titlePrefix}${[headerLine, sepLine, ...bodyLines].join('\n')}`;
}

export function convertTableToCsv(table: OcrTable): string {
  const quoteCell = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const lines: string[] = [];
  if (table.headers.length > 0) {
    lines.push(table.headers.map(quoteCell).join(','));
  }
  for (const row of table.rows) {
    lines.push(row.map(quoteCell).join(','));
  }
  return lines.join('\n');
}

export function validateOllamaBaseUrl(
  rawUrl: string,
  allowedEnvOrigin?: string
): { valid: true; normalizedUrl: string } | { valid: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Ollama base URL is required.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid Ollama URL format.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only http:// and https:// URLs are allowed for Ollama.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Embedded credentials in Ollama URL are not allowed.' };
  }

  const host = parsed.hostname.toLowerCase();
  // Explicitly block cloud metadata endpoints and link-local ranges
  if (
    host === '169.254.169.254' ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host.startsWith('169.254.') ||
    host.startsWith('fe80:')
  ) {
    return { valid: false, error: 'Link-local and cloud metadata hosts are blocked.' };
  }

  const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  let matchesEnvOrigin = false;
  if (allowedEnvOrigin) {
    try {
      const envParsed = new URL(allowedEnvOrigin);
      matchesEnvOrigin = envParsed.origin === parsed.origin;
    } catch {
      matchesEnvOrigin = false;
    }
  }

  if (!isLoopback && !matchesEnvOrigin) {
    return {
      valid: false,
      error:
        'For security, only localhost/127.0.0.1 or the configured OLLAMA_BASE_URL origin is permitted.',
    };
  }

  return { valid: true, normalizedUrl: parsed.origin };
}

const ALLOWED_OPENAI_COMPAT_HOSTS = new Set([
  'openrouter.ai',
  'api.openai.com',
  'api.groq.com',
  'api.together.xyz',
  'api.fireworks.ai',
  'api.deepinfra.com',
  'api.mistral.ai',
  'dashscope-intl.aliyuncs.com',
  'dashscope.aliyuncs.com',
]);

export function validateOpenAICompatBaseUrl(
  rawUrl: string,
  allowedEnvOrigin?: string
): { valid: true; normalizedBaseUrl: string } | { valid: false; error: string } {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { valid: false, error: 'OpenAI-compatible endpoint URL is required.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid endpoint URL format.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only http:// and https:// URLs are allowed.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Embedded credentials in endpoint URL are not allowed.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === '169.254.169.254' ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host.startsWith('169.254.') ||
    host.startsWith('fe80:')
  ) {
    return { valid: false, error: 'Link-local and cloud metadata hosts are blocked.' };
  }

  const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  const isAllowlisted = parsed.protocol === 'https:' && ALLOWED_OPENAI_COMPAT_HOSTS.has(host);

  let matchesEnvOrigin = false;
  if (allowedEnvOrigin) {
    try {
      const envParsed = new URL(allowedEnvOrigin);
      matchesEnvOrigin = envParsed.origin === parsed.origin;
    } catch {
      matchesEnvOrigin = false;
    }
  }

  if (!isLoopback && !isAllowlisted && !matchesEnvOrigin) {
    return {
      valid: false,
      error:
        'Only loopback (vLLM / LM Studio / llama.cpp), known HTTPS inference gateways (OpenRouter, OpenAI, Groq, Together, Fireworks, DeepInfra, Mistral, DashScope), or OPENAI_COMPAT_BASE_URL are permitted.',
    };
  }

  // Strip trailing /v1 so callers cleanly append /v1/chat/completions or /v1/models
  const cleanPath = parsed.pathname.replace(/\/+$/, '').replace(/\/v1$/, '');
  return { valid: true, normalizedBaseUrl: `${parsed.origin}${cleanPath}` };
}

export function validateCustomJsonSchema(
  rawText: string
): { valid: true; schema: Record<string, unknown> } | { valid: false; error: string } {
  if (!rawText || !rawText.trim()) {
    return { valid: false, error: 'JSON Schema definition cannot be empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? `Invalid JSON syntax: ${err.message}` : 'Invalid JSON syntax.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valid: false, error: 'JSON Schema root must be a JSON object.' };
  }

  const rec = parsed as Record<string, unknown>;
  const rootType = rec.type;
  if (
    rootType !== 'object' &&
    rootType !== 'array' &&
    rootType !== 'string' &&
    rootType !== 'number' &&
    rootType !== 'integer' &&
    rootType !== 'boolean'
  ) {
    return {
      valid: false,
      error: 'Schema root "type" must be a lowercase JSON Schema type (object, array, string, number, integer, boolean).',
    };
  }

  if (rootType === 'object') {
    const props = rec.properties;
    if (!props || typeof props !== 'object' || Array.isArray(props) || Object.keys(props).length === 0) {
      return {
        valid: false,
        error: 'An "object" schema must define a non-empty "properties" object.',
      };
    }
  }

  return { valid: true, schema: rec };
}

export interface VlmSessionExportBundle {
  format: 'visionos-prime-vlm-sessions';
  version: 1;
  exportedAt: string;
  sessions: VlmSession[];
}

export function buildSessionExportBundle(sessions: VlmSession[]): VlmSessionExportBundle {
  return {
    format: 'visionos-prime-vlm-sessions',
    version: 1,
    exportedAt: new Date().toISOString(),
    sessions,
  };
}

export function parseSessionImportBundle(
  rawJson: string
): { valid: true; sessions: VlmSession[] } | { valid: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { valid: false, error: 'Import file is not valid JSON.' };
  }

  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { sessions?: unknown }).sessions)
      ? (parsed as { sessions: unknown[] }).sessions
      : null;

  if (!rawList || rawList.length === 0) {
    return { valid: false, error: 'No vision sessions found in JSON bundle.' };
  }

  const validModes = new Set<string>(['chat', 'grounding', 'ocr', 'schema', 'compare', 'video']);
  const sessions: VlmSession[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.id !== 'string' || typeof rec.title !== 'string') continue;
    const mode = typeof rec.mode === 'string' && validModes.has(rec.mode) ? (rec.mode as VlmMode) : 'chat';
    sessions.push({
      id: rec.id,
      title: rec.title,
      mode,
      createdAt: typeof rec.createdAt === 'string' ? rec.createdAt : new Date().toISOString(),
      updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : new Date().toISOString(),
      imageCount: typeof rec.imageCount === 'number' ? rec.imageCount : 0,
      messages: Array.isArray(rec.messages) ? (rec.messages as VlmChatMessage[]) : [],
      thumbnailDataUrl: typeof rec.thumbnailDataUrl === 'string' ? rec.thumbnailDataUrl : undefined,
      lastGrounding: Array.isArray(rec.lastGrounding) ? (rec.lastGrounding as GroundingObject[]) : undefined,
      lastOcr: rec.lastOcr && typeof rec.lastOcr === 'object' ? (rec.lastOcr as OcrResult) : undefined,
      lastSchemaOutput: rec.lastSchemaOutput,
    });
  }

  if (sessions.length === 0) {
    return { valid: false, error: 'No valid session objects matched the VisionOS Prime format.' };
  }

  return { valid: true, sessions };
}

export function buildSimulationVlmResult(
  mode: VlmMode,
  prompt: string,
  imageCount: number,
  customSchema?: Record<string, unknown>
): VlmAnalyzeResponse {
  const safeCount = Math.max(1, imageCount);
  if (mode === 'grounding') {
    const objects: GroundingObject[] = [
      {
        label: 'Primary Subject',
        box_2d: [140, 110, 760, 620],
        confidence: 0.96,
        category: 'foreground',
        notes: 'Simulated bounding box region',
      },
      {
        label: 'Control Interface',
        box_2d: [220, 650, 610, 910],
        confidence: 0.89,
        category: 'ui_element',
        notes: 'Secondary simulated target',
      },
      {
        label: 'Status Banner',
        box_2d: [780, 180, 910, 820],
        confidence: 0.84,
        category: 'text_region',
        notes: 'Bottom telemetry bar simulation',
      },
    ];
    return {
      text: `[SIMULATION] Grounded ${objects.length} interactive regions for prompt: "${prompt || 'Detect all objects'}". Switch to LIVE mode for real Gemini / Ollama / OpenAI-compat vision inference.`,
      mode,
      engine: 'simulation',
      modelUsed: 'visionos-local-sim',
      latencyMs: 18,
      groundingObjects: objects,
    };
  }

  if (mode === 'ocr') {
    const ocrResult: OcrResult = {
      fullText:
        '[SIMULATION OCR]\nVISIONOS PRIME — SAMPLE EXTRACTION\nDocument ID: VP-2026-Q4\nContact: ops@visionos.local | https://visionos.local/docs\nTotal: $1,420.50 | Date: 2026-12-22',
      language: 'en',
      blocks: [
        { text: 'VISIONOS PRIME — SAMPLE EXTRACTION', box_2d: [120, 90, 210, 740], confidence: 0.99, blockType: 'heading' },
        { text: 'Document ID: VP-2026-Q4', box_2d: [250, 90, 320, 480], confidence: 0.97, blockType: 'label' },
        { text: 'Total: $1,420.50', box_2d: [350, 90, 420, 410], confidence: 0.95, blockType: 'line' },
      ],
      tables: [
        {
          title: 'Simulated Metrics Table',
          headers: ['Subsystem', 'Latency (ms)', 'Status'],
          rows: [
            ['Vision Grounding', '142', 'SIMULATED'],
            ['OCR Table Parser', '198', 'SIMULATED'],
            ['Hybrid Gateway', '—', 'READY'],
          ],
        },
      ],
    };
    return {
      text: ocrResult.fullText,
      mode,
      engine: 'simulation',
      modelUsed: 'visionos-local-sim',
      latencyMs: 22,
      ocrResult,
    };
  }

  if (mode === 'schema') {
    const props =
      customSchema && typeof customSchema.properties === 'object' && customSchema.properties
        ? (customSchema.properties as Record<string, { type?: string }>)
        : {};
    const sampleObj: Record<string, unknown> = {};
    for (const [key, def] of Object.entries(props)) {
      if (def?.type === 'array') sampleObj[key] = ['simulated_item_1', 'simulated_item_2'];
      else if (def?.type === 'number' || def?.type === 'integer') sampleObj[key] = 42;
      else if (def?.type === 'boolean') sampleObj[key] = true;
      else sampleObj[key] = `[SIMULATED ${key}]`;
    }
    const output = Object.keys(sampleObj).length > 0 ? sampleObj : { simulated: true, prompt };
    return {
      text: JSON.stringify(output, null, 2),
      mode,
      engine: 'simulation',
      modelUsed: 'visionos-local-sim',
      latencyMs: 20,
      schemaOutput: output,
    };
  }

  if (mode === 'compare') {
    return {
      text: `[SIMULATION] Compared ${safeCount} image(s) for: "${prompt || 'Compare key differences'}".\n\n- **Alignment**: Simulated comparison summary ready.\n- **Note**: Switch header mode to **LIVE** to run real multi-image reasoning via \`gemini-helium\`, Ollama, or an OpenAI-compatible VLM.`,
      mode,
      engine: 'simulation',
      modelUsed: 'visionos-local-sim',
      latencyMs: 24,
    };
  }

  if (mode === 'video') {
    return {
      text: `[SIMULATION] Analyzed ${safeCount} sampled video frame(s) chronologically for: "${prompt || 'Summarize key events across the frames'}".\n\n1. **Frame 1**: Scene initialized.\n2. **Midpoint**: Key transition observed.\n3. **Final Frame**: Steady terminal state.\n\nSwitch to **LIVE** mode for real temporal reasoning.`,
      mode,
      engine: 'simulation',
      modelUsed: 'visionos-local-sim',
      latencyMs: 26,
    };
  }

  return {
    text: `[SIMULATION] Processed ${safeCount} image(s) for prompt: "${prompt}". This is an explicit local preview response — switch the header toggle to **LIVE** for real inference.`,
    mode,
    engine: 'simulation',
    modelUsed: 'visionos-local-sim',
    latencyMs: 16,
  };
}
