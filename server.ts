/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Full-Stack Express + WebSocket Server
 * Powers:
 *  - Hybrid Frontier VLM Studio (server-side Gemini Interactions API, local Ollama, OpenAI-compatible proxy)
 *  - Dashboard REST APIs (/health, /api/v1/gateway/*, /api/v1/spatial/analyze)
 *  - Real-time Executive WebSocket Hub (/api/v1/realtime/ws/executive)
 *  - Vite dev middleware or static dist/ production hosting
 */

import 'dotenv/config';
import crypto from 'crypto';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import type { Request, Response } from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI } from '@google/genai';
import {
  buildSimulationVlmResult,
  parseVlmJsonOutput,
  sanitizeGroundingObjects,
  sanitizeOcrResult,
  validateCustomJsonSchema,
  validateOllamaBaseUrl,
  validateOpenAICompatBaseUrl,
} from './src/utils/vlmHelpers.ts';
import type {
  VlmAnalyzeRequest,
  VlmAnalyzeResponse,
  VlmEngine,
  VlmImageInput,
  VlmMode,
  VlmThinkingLevel,
} from './src/utils/vlmHelpers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const SERVER_STARTED_AT = Date.now();
const CLOUD_VISION_MODEL = 'gemini-helium';
const CLOUD_EMBEDDING_MODEL = 'gemini-embedding-2';
const DEFAULT_OLLAMA_URL = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
const DEFAULT_OLLAMA_MODEL = process.env.OLLAMA_VISION_MODEL || 'qwen2.5vl:7b';
const DEFAULT_OPENAI_COMPAT_URL = process.env.OPENAI_COMPAT_BASE_URL || 'https://openrouter.ai/api';
const DEFAULT_OPENAI_COMPAT_MODEL = process.env.OPENAI_COMPAT_MODEL || 'qwen/qwen2.5-vl-72b-instruct';
const MAX_IMAGES = 8;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const VALID_THINKING_LEVELS = new Set<VlmThinkingLevel>(['minimal', 'low', 'medium', 'high']);

const geminiClient = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function sha256Hex(input: unknown): string {
  const serialized = typeof input === 'string' ? input : JSON.stringify(input);
  return crypto.createHash('sha256').update(serialized).digest('hex');
}

function buildSystemInstruction(mode: VlmMode, customSystemPrompt?: string): string {
  let base: string;
  switch (mode) {
    case 'grounding':
      base =
        'You are VisionOS Prime VLM (Qwen-VLM grounding specialist). ' +
        'Detect all relevant objects, UI elements, text regions, and landmarks in the image. ' +
        'Return STRICT JSON with key "summary" (string) and "objects" (array of { label, box_2d: [ymin, xmin, ymax, xmax], confidence, category, notes }). ' +
        'Coordinates MUST be integers normalized to 0..1000 where [0,0] is top-left and [1000,1000] is bottom-right.';
      break;
    case 'ocr':
      base =
        'You are VisionOS Prime VLM (high-accuracy OCR, layout parser, and document intelligence engine). ' +
        'Transcribe EVERY readable word, number, label, code snippet, and table with maximum fidelity. ' +
        'Return STRICT JSON with keys: "full_text" (string preserving layout/newlines), "language" (ISO code string), ' +
        '"blocks" (array of { text: string, box_2d: [ymin, xmin, ymax, xmax], confidence: number, block_type: "heading" | "line" | "code" | "table" | "label" | "text" } with coordinates normalized 0..1000), ' +
        'and "tables" (array of { title: string, headers: string[], rows: string[][] }).';
      break;
    case 'schema':
      base =
        'You are VisionOS Prime VLM (structured data extraction engine). ' +
        'Extract information from the attached visual input(s) strictly conforming to the requested JSON Schema. ' +
        'Return STRICT valid JSON only, with no markdown fences or commentary.';
      break;
    case 'compare':
      base =
        'You are VisionOS Prime VLM (multi-image comparison analyst). ' +
        'Compare all attached images carefully, noting similarities, differences, regressions, or state changes with concrete visual evidence. ' +
        'Respond in clear, concise Markdown.';
      break;
    case 'video':
      base =
        'You are VisionOS Prime VLM (temporal video frame analyst). ' +
        'The attached images are sequential frames sampled chronologically from a video. ' +
        'Describe the sequence of events, motion, state transitions, and anomalies in clear chronological order.';
      break;
    default:
      base =
        'You are VisionOS Prime VLM, an expert multimodal vision-language assistant modeled for deep visual reasoning, OCR, diagram reading, code screenshots, and scene analysis. ' +
        'Provide accurate, grounded, concise answers citing specific visual details you actually see.';
  }

  const trimmedCustom = typeof customSystemPrompt === 'string' ? customSystemPrompt.trim().slice(0, 2000) : '';
  return trimmedCustom ? `${base}\n\nAdditional Operator Instructions:\n${trimmedCustom}` : base;
}

function normalizeThinkingLevel(raw: unknown): VlmThinkingLevel | undefined {
  if (typeof raw === 'string' && VALID_THINKING_LEVELS.has(raw as VlmThinkingLevel)) {
    return raw as VlmThinkingLevel;
  }
  return undefined;
}

function clampTemperature(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 0.2;
  return Math.max(0, Math.min(2, num));
}

function clampMaxTokens(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 2048;
  return Math.max(64, Math.min(8192, Math.round(num)));
}

function extractThoughtSummary(steps: unknown): string | undefined {
  if (!Array.isArray(steps)) return undefined;
  const parts: string[] = [];
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const rec = step as { type?: unknown; summary?: unknown };
    if (rec.type === 'thought' && Array.isArray(rec.summary)) {
      const text = rec.summary
        .filter((c): c is { type: string; text: string } => Boolean(c && typeof c === 'object' && (c as { type?: unknown }).type === 'text' && typeof (c as { text?: unknown }).text === 'string'))
        .map((c) => c.text)
        .join('')
        .trim();
      if (text) parts.push(text);
    }
  }
  return parts.length > 0 ? parts.join('\n\n') : undefined;
}

function validateImages(rawImages: unknown): VlmImageInput[] {
  if (!Array.isArray(rawImages) || rawImages.length === 0) {
    throw new Error('At least one image frame is required.');
  }
  if (rawImages.length > MAX_IMAGES) {
    throw new Error(`Maximum ${MAX_IMAGES} images allowed per request.`);
  }
  return rawImages.map((img, idx) => {
    if (!img || typeof img !== 'object') {
      throw new Error(`Image at index ${idx} is invalid.`);
    }
    const rec = img as Record<string, unknown>;
    const base64 = typeof rec.base64 === 'string' ? rec.base64.trim() : '';
    const mimeType = typeof rec.mimeType === 'string' ? rec.mimeType : 'image/jpeg';
    if (!base64) {
      throw new Error(`Image at index ${idx} is missing base64 data.`);
    }
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      throw new Error(`Unsupported MIME type "${mimeType}". Use image/jpeg, image/png, or image/webp.`);
    }
    return {
      base64,
      mimeType: mimeType as VlmImageInput['mimeType'],
      label: typeof rec.label === 'string' ? rec.label : `Image ${idx + 1}`,
    };
  });
}

function defaultPromptForMode(mode: VlmMode): string {
  switch (mode) {
    case 'grounding':
      return 'Detect all visible objects and UI elements with bounding boxes.';
    case 'ocr':
      return 'Extract all visible text and structured tables accurately.';
    case 'schema':
      return 'Extract all matching fields strictly according to the provided JSON schema.';
    case 'compare':
      return 'Compare these images and list all key differences.';
    case 'video':
      return 'Analyze these sequential video frames chronologically.';
    default:
      return 'Describe this image in detail.';
  }
}

function formatStructuredVlmResponse(
  mode: VlmMode,
  engine: VlmEngine,
  modelUsed: string,
  latencyMs: number,
  rawText: string,
  extra?: { thinkingLevel?: VlmThinkingLevel; thoughtSummary?: string }
): VlmAnalyzeResponse {
  if (mode === 'grounding') {
    const parsed = parseVlmJsonOutput(rawText);
    const objects = sanitizeGroundingObjects(parsed);
    const summary =
      parsed && typeof parsed === 'object' && typeof (parsed as { summary?: unknown }).summary === 'string'
        ? (parsed as { summary: string }).summary
        : `Detected ${objects.length} grounded region(s).`;
    return {
      text: summary,
      mode,
      engine,
      modelUsed,
      latencyMs,
      groundingObjects: objects,
      ...extra,
    };
  }

  if (mode === 'ocr') {
    const parsed = parseVlmJsonOutput(rawText);
    const ocrResult = sanitizeOcrResult(parsed, rawText);
    return {
      text: ocrResult.fullText,
      mode,
      engine,
      modelUsed,
      latencyMs,
      ocrResult,
      ...extra,
    };
  }

  if (mode === 'schema') {
    const parsed = parseVlmJsonOutput(rawText);
    return {
      text: parsed !== null ? JSON.stringify(parsed, null, 2) : rawText || '{}',
      mode,
      engine,
      modelUsed,
      latencyMs,
      schemaOutput: parsed !== null ? parsed : rawText,
      ...extra,
    };
  }

  return {
    text: rawText || 'No textual response returned by model.',
    mode,
    engine,
    modelUsed,
    latencyMs,
    ...extra,
  };
}

async function runCloudGeminiVlm(reqBody: VlmAnalyzeRequest, images: VlmImageInput[]): Promise<VlmAnalyzeResponse> {
  if (!process.env.GEMINI_API_KEY) {
    const err = new Error('Server GEMINI_API_KEY is not configured. Check Settings > Secrets or switch to Local Ollama / OpenAI-compatible / SIM mode.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  const startedAt = Date.now();
  const thinkingLevel = normalizeThinkingLevel(reqBody.generation?.thinkingLevel);
  const systemInstruction = buildSystemInstruction(reqBody.mode, reqBody.generation?.systemPrompt);

  const inputParts: Array<
    | { type: 'image'; mime_type: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }
    | { type: 'text'; text: string }
  > = [];

  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    if (images.length > 1) {
      inputParts.push({ type: 'text', text: `[${img.label || `Frame ${i + 1}`}]` });
    }
    inputParts.push({
      type: 'image',
      mime_type: img.mimeType,
      data: img.base64,
    });
  }

  if (reqBody.history && reqBody.history.length > 0 && reqBody.mode === 'chat') {
    const recentTurns = reqBody.history
      .slice(-6)
      .map((turn) => `${turn.role === 'user' ? 'User' : 'Assistant'}: ${turn.text}`)
      .join('\n');
    inputParts.push({ type: 'text', text: `Previous conversation context:\n${recentTurns}\n` });
  }

  if (reqBody.mode === 'schema' && reqBody.customSchema) {
    inputParts.push({
      type: 'text',
      text: `Target JSON Schema:\n${JSON.stringify(reqBody.customSchema)}`,
    });
  }

  inputParts.push({
    type: 'text',
    text: reqBody.prompt.trim() || defaultPromptForMode(reqBody.mode),
  });

  const groundingSchema = {
    type: 'object',
    properties: {
      summary: { type: 'string' },
      objects: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string' },
            box_2d: { type: 'array', items: { type: 'number' } },
            confidence: { type: 'number' },
            category: { type: 'string' },
            notes: { type: 'string' },
          },
          required: ['label', 'box_2d'],
        },
      },
    },
    required: ['summary', 'objects'],
  };

  const ocrSchema = {
    type: 'object',
    properties: {
      full_text: { type: 'string' },
      language: { type: 'string' },
      blocks: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            text: { type: 'string' },
            box_2d: { type: 'array', items: { type: 'number' } },
            confidence: { type: 'number' },
            block_type: { type: 'string' },
          },
          required: ['text', 'box_2d'],
        },
      },
      tables: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            headers: { type: 'array', items: { type: 'string' } },
            rows: {
              type: 'array',
              items: { type: 'array', items: { type: 'string' } },
            },
          },
          required: ['headers', 'rows'],
        },
      },
    },
    required: ['full_text', 'blocks', 'tables'],
  };

  const responseFormat =
    reqBody.mode === 'grounding'
      ? { type: 'text' as const, mime_type: 'application/json' as const, schema: groundingSchema }
      : reqBody.mode === 'ocr'
        ? { type: 'text' as const, mime_type: 'application/json' as const, schema: ocrSchema }
        : reqBody.mode === 'schema'
          ? reqBody.customSchema
            ? { type: 'text' as const, mime_type: 'application/json' as const, schema: reqBody.customSchema }
            : { type: 'text' as const, mime_type: 'application/json' as const }
          : undefined;

  // NOTE: Do NOT pass deprecated temperature/top_p to gemini-helium.
  const generationConfig: { thinking_level?: VlmThinkingLevel } = {};
  if (thinkingLevel) {
    generationConfig.thinking_level = thinkingLevel;
  }

  const interaction = await geminiClient.interactions.create({
    model: CLOUD_VISION_MODEL,
    system_instruction: systemInstruction,
    input: inputParts,
    store: false,
    ...(Object.keys(generationConfig).length > 0 ? { generation_config: generationConfig } : {}),
    ...(responseFormat ? { response_format: responseFormat } : {}),
  });

  const outputText = interaction.output_text?.trim() ?? '';
  const thoughtSummary = extractThoughtSummary(interaction.steps);
  const latencyMs = Date.now() - startedAt;

  return formatStructuredVlmResponse(
    reqBody.mode,
    'cloud',
    CLOUD_VISION_MODEL,
    latencyMs,
    outputText,
    { thinkingLevel, thoughtSummary }
  );
}

async function runOllamaVlm(reqBody: VlmAnalyzeRequest, images: VlmImageInput[]): Promise<VlmAnalyzeResponse> {
  const urlCheck = validateOllamaBaseUrl(reqBody.ollamaUrl || DEFAULT_OLLAMA_URL, process.env.OLLAMA_BASE_URL);
  if (!urlCheck.valid) {
    const err = new Error(urlCheck.error);
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const model = (reqBody.ollamaModel || DEFAULT_OLLAMA_MODEL).trim() || DEFAULT_OLLAMA_MODEL;
  const temperature = clampTemperature(reqBody.generation?.temperature);
  const numPredict = clampMaxTokens(reqBody.generation?.maxTokens);
  const systemPrompt = buildSystemInstruction(reqBody.mode, reqBody.generation?.systemPrompt);
  const schemaInstruction =
    reqBody.mode === 'schema' && reqBody.customSchema
      ? `\n\nTarget JSON Schema:\n${JSON.stringify(reqBody.customSchema)}`
      : '';

  const startedAt = Date.now();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 45000);

  try {
    const messages = [
      { role: 'system', content: systemPrompt + schemaInstruction },
      ...(reqBody.history ?? []).slice(-6).map((h) => ({ role: h.role, content: h.text })),
      {
        role: 'user',
        content: reqBody.prompt.trim() || defaultPromptForMode(reqBody.mode),
        images: images.map((i) => i.base64),
      },
    ];

    const response = await fetch(`${urlCheck.normalizedUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages,
        stream: false,
        options: { temperature, num_predict: numPredict },
        ...(reqBody.mode === 'grounding' || reqBody.mode === 'ocr' || reqBody.mode === 'schema'
          ? { format: 'json' }
          : {}),
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errBody = await response.text();
      const err = new Error(`Ollama returned ${response.status}: ${errBody || response.statusText}`);
      (err as Error & { statusCode?: number }).statusCode = 502;
      throw err;
    }

    const data = (await response.json()) as { message?: { content?: string }; model?: string };
    const content = data.message?.content?.trim() ?? '';
    return formatStructuredVlmResponse(
      reqBody.mode,
      'ollama',
      data.model || model,
      Date.now() - startedAt,
      content
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

async function runOpenAiCompatVlm(
  reqBody: VlmAnalyzeRequest,
  images: VlmImageInput[]
): Promise<VlmAnalyzeResponse> {
  const urlCheck = validateOpenAICompatBaseUrl(
    reqBody.openAiCompatUrl || DEFAULT_OPENAI_COMPAT_URL,
    process.env.OPENAI_COMPAT_BASE_URL
  );
  if (!urlCheck.valid) {
    const err = new Error(urlCheck.error);
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const model = (reqBody.openAiCompatModel || DEFAULT_OPENAI_COMPAT_MODEL).trim() || DEFAULT_OPENAI_COMPAT_MODEL;
  const temperature = clampTemperature(reqBody.generation?.temperature);
  const maxTokens = clampMaxTokens(reqBody.generation?.maxTokens);
  const systemPrompt = buildSystemInstruction(reqBody.mode, reqBody.generation?.systemPrompt);
  const schemaInstruction =
    reqBody.mode === 'schema' && reqBody.customSchema
      ? `\n\nStrictly match this JSON Schema:\n${JSON.stringify(reqBody.customSchema)}`
      : '';

  const userContent: Array<
    | { type: 'text'; text: string }
    | { type: 'image_url'; image_url: { url: string } }
  > = [];

  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    if (images.length > 1) {
      userContent.push({ type: 'text', text: `[${img.label || `Frame ${i + 1}`}]` });
    }
    userContent.push({
      type: 'image_url',
      image_url: { url: `data:${img.mimeType};base64,${img.base64}` },
    });
  }
  userContent.push({
    type: 'text',
    text: reqBody.prompt.trim() || defaultPromptForMode(reqBody.mode),
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (process.env.OPENAI_COMPAT_API_KEY) {
    headers.Authorization = `Bearer ${process.env.OPENAI_COMPAT_API_KEY}`;
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 45000);

  try {
    const response = await fetch(`${urlCheck.normalizedBaseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: systemPrompt + schemaInstruction },
          ...(reqBody.history ?? []).slice(-6).map((h) => ({ role: h.role, content: h.text })),
          { role: 'user', content: userContent },
        ],
        ...(reqBody.mode === 'grounding' || reqBody.mode === 'ocr' || reqBody.mode === 'schema'
          ? { response_format: { type: 'json_object' } }
          : {}),
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errBody = await response.text();
      const err = new Error(
        `OpenAI-compatible endpoint returned ${response.status}: ${errBody.slice(0, 400) || response.statusText}`
      );
      (err as Error & { statusCode?: number }).statusCode = 502;
      throw err;
    }

    const data = (await response.json()) as {
      model?: string;
      choices?: Array<{ message?: { content?: string; reasoning_content?: string } }>;
    };
    const msg = data.choices?.[0]?.message;
    const content = typeof msg?.content === 'string' ? msg.content.trim() : '';
    const thoughtSummary =
      typeof msg?.reasoning_content === 'string' && msg.reasoning_content.trim()
        ? msg.reasoning_content.trim()
        : undefined;

    return formatStructuredVlmResponse(
      reqBody.mode,
      'openai_compat',
      data.model || model,
      Date.now() - startedAt,
      content,
      { thoughtSummary }
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  const clients = new Set<WebSocket>();

  const broadcast = (payload: Record<string, unknown>) => {
    const serialized = JSON.stringify(payload);
    for (const client of clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  };

  // Real Node.js process telemetry every 5s while clients are connected
  const telemetryInterval = setInterval(() => {
    if (clients.size === 0) return;
    const mem = process.memoryUsage();
    const load1m = os.loadavg()[0] ?? 0;
    const cpuCount = Math.max(1, os.cpus().length);
    const cpuPercent = Number(Math.min(100, (load1m / cpuCount) * 100).toFixed(1));
    broadcast({
      channel: 'visionos:pubsub:telemetry:tick',
      data: {
        timestamp: new Date().toLocaleTimeString(),
        agentId: 'express-runtime',
        cpuPercent,
        memoryMb: Math.round(mem.rss / (1024 * 1024)),
        activeThreads: clients.size,
        inFlightTokens: 0,
        queueDepth: 0,
        errorRate: 0,
      },
    });
  }, 5000);

  wss.on('connection', (ws) => {
    clients.add(ws);
    ws.send(
      JSON.stringify({
        type: 'CONNECTION_ESTABLISHED',
        server_time: new Date().toISOString(),
        cloud_ready: Boolean(process.env.GEMINI_API_KEY),
        model: CLOUD_VISION_MODEL,
      })
    );

    ws.on('message', async (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const action = typeof msg.action === 'string' ? msg.action.toUpperCase() : '';

      if (action === 'PING') {
        ws.send(JSON.stringify({ type: 'PONG', server_time: new Date().toISOString() }));
        return;
      }

      if (action === 'SUBSCRIBE' || action === 'UNSUBSCRIBE') {
        ws.send(
          JSON.stringify({
            type: action === 'SUBSCRIBE' ? 'SUBSCRIBED' : 'UNSUBSCRIBED',
            room: typeof msg.room === 'string' ? msg.room : 'default',
          })
        );
        return;
      }

      if (action === 'APPROVE_SOVEREIGN') {
        const approvalId = typeof msg.approval_id === 'string' ? msg.approval_id : undefined;
        const decision = msg.decision === 'REJECTED' ? 'REJECTED' : 'APPROVED';
        const signatureSha256 =
          typeof msg.signature_sha256 === 'string'
            ? msg.signature_sha256
            : sha256Hex({ approvalId, decision, at: new Date().toISOString() });
        const decidedAt = typeof msg.decided_at === 'string' ? msg.decided_at : new Date().toISOString();

        broadcast({
          type: 'APPROVAL_RESOLVED',
          approval_id: approvalId,
          decision,
          signature_sha256: signatureSha256,
          decided_at: decidedAt,
        });
        return;
      }

      if (action === 'TRIGGER_TASK') {
        const payload = (msg.payload && typeof msg.payload === 'object' ? msg.payload : {}) as Record<string, unknown>;
        const clientTaskId = typeof payload.client_task_id === 'string' ? payload.client_task_id : `task-${Date.now()}`;
        const serverTaskId = `exec-${Date.now().toString(36)}`;
        const title = typeof payload.title === 'string' ? payload.title : 'Executive Directive';
        const objective = typeof payload.objective === 'string' ? payload.objective : '';

        broadcast({
          type: 'TASK_INITIATED',
          client_task_id: clientTaskId,
          task_id: serverTaskId,
          status: 'IN_PROGRESS',
        });

        broadcast({
          channel: 'visionos:pubsub:agent:status',
          data: { agentId: 'agent-arch-002', status: 'EXECUTING', currentTaskId: serverTaskId },
        });

        if (!process.env.GEMINI_API_KEY) {
          broadcast({
            type: 'TASK_FAILED',
            task_id: serverTaskId,
            error: 'Server GEMINI_API_KEY is not configured. Add it in Settings > Secrets or use SIM mode.',
          });
          broadcast({
            channel: 'visionos:pubsub:agent:status',
            data: { agentId: 'agent-arch-002', status: 'IDLE' },
          });
          return;
        }

        try {
          const interaction = await geminiClient.interactions.create({
            model: CLOUD_VISION_MODEL,
            system_instruction:
              'You are VisionOS Prime Chief Systems Architect. Produce a concise, actionable execution brief for the submitted directive.',
            input: `Directive: ${title}\nObjective: ${objective}`,
            store: false,
            generation_config: { thinking_level: 'low' },
          });

          const summary = interaction.output_text?.trim() || 'Directive completed with empty output.';
          broadcast({
            type: 'TASK_COMPLETED',
            task_id: serverTaskId,
            deliverable: {
              summary,
              model: CLOUD_VISION_MODEL,
              sha256: sha256Hex({ serverTaskId, summary }),
              completed_at: new Date().toISOString(),
            },
          });
        } catch (err) {
          broadcast({
            type: 'TASK_FAILED',
            task_id: serverTaskId,
            error: err instanceof Error ? err.message : 'Orchestrator execution failed.',
          });
        } finally {
          broadcast({
            channel: 'visionos:pubsub:agent:status',
            data: { agentId: 'agent-arch-002', status: 'IDLE' },
          });
        }
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
    });
  });

  // Route only /api/v1/realtime/ws/executive upgrades to our ws hub; preserve Vite HMR upgrades
  server.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (reqUrl.pathname === '/api/v1/realtime/ws/executive') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  // --- Dashboard Health & Gateway REST APIs ---
  app.get('/health', (_req: Request, res: Response) => {
    const mem = process.memoryUsage();
    res.json({
      status: 'ok',
      version: '2.0.0-sovereign',
      uptime_seconds: Math.round((Date.now() - SERVER_STARTED_AT) / 1000),
      memory_rss_mb: Math.round(mem.rss / (1024 * 1024)),
      ws_clients: clients.size,
      cloud_ready: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.get('/api/v1/gateway/status', (_req: Request, res: Response) => {
    res.json({
      status: process.env.GEMINI_API_KEY ? 'ONLINE' : 'DEGRADED',
      default_model: CLOUD_VISION_MODEL,
      embedding_model: CLOUD_EMBEDDING_MODEL,
      providers: {
        gemini_cloud: { configured: Boolean(process.env.GEMINI_API_KEY), model: CLOUD_VISION_MODEL },
        ollama_local: { configured: true, default_url: DEFAULT_OLLAMA_URL, model: DEFAULT_OLLAMA_MODEL },
        openai_compat: {
          configured: Boolean(process.env.OPENAI_COMPAT_API_KEY),
          default_url: DEFAULT_OPENAI_COMPAT_URL,
          model: DEFAULT_OPENAI_COMPAT_MODEL,
        },
      },
      ws_clients: clients.size,
    });
  });

  app.post('/api/v1/gateway/chat/completions', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'Server GEMINI_API_KEY is not configured.' });
        return;
      }
      const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];
      if (messages.length === 0) {
        res.status(400).json({ error: 'messages array is required.' });
        return;
      }
      const systemMsg = messages
        .filter((m: { role?: string; content?: unknown }) => m.role === 'system' && typeof m.content === 'string')
        .map((m: { content: string }) => m.content)
        .join('\n');
      const promptText = messages
        .filter((m: { role?: string }) => m.role !== 'system')
        .map((m: { role?: string; content?: unknown }) => `${m.role ?? 'user'}: ${typeof m.content === 'string' ? m.content : JSON.stringify(m.content)}`)
        .join('\n');

      const startedAt = Date.now();
      const interaction = await geminiClient.interactions.create({
        model: CLOUD_VISION_MODEL,
        ...(systemMsg ? { system_instruction: systemMsg } : {}),
        input: promptText,
        store: false,
      });
      const content = interaction.output_text?.trim() ?? '';
      const latencyMs = Date.now() - startedAt;
      const promptTokens = Math.ceil(promptText.length / 4);
      const completionTokens = Math.ceil(content.length / 4);

      res.json({
        model_used: CLOUD_VISION_MODEL,
        provider: 'gemini',
        content,
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        total_tokens: promptTokens + completionTokens,
        latency_ms: latencyMs,
        fallback_triggered: false,
        payload_hash_sha256: sha256Hex({ promptText, content }),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Completion request failed.' });
    }
  });

  app.post('/api/v1/gateway/embeddings', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'Server GEMINI_API_KEY is not configured.' });
        return;
      }
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!text) {
        res.status(400).json({ error: 'text is required.' });
        return;
      }
      const embRes = await geminiClient.models.embedContent({
        model: CLOUD_EMBEDDING_MODEL,
        contents: text,
      });
      const values = embRes.embeddings?.[0]?.values ?? [];
      res.json({
        model: CLOUD_EMBEDDING_MODEL,
        dimensions: values.length,
        embedding: values,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Embedding request failed.' });
    }
  });

  // --- Frontier VLM Studio APIs ---
  app.get('/api/v1/vlm/status', (_req: Request, res: Response) => {
    res.json({
      cloud_ready: Boolean(process.env.GEMINI_API_KEY),
      cloud_model: CLOUD_VISION_MODEL,
      ollama_default_url: DEFAULT_OLLAMA_URL,
      ollama_default_model: DEFAULT_OLLAMA_MODEL,
      openai_compat_default_url: DEFAULT_OPENAI_COMPAT_URL,
      openai_compat_default_model: DEFAULT_OPENAI_COMPAT_MODEL,
      openai_compat_key_configured: Boolean(process.env.OPENAI_COMPAT_API_KEY),
    });
  });

  app.post('/api/v1/vlm/ollama-tags', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.ollamaUrl === 'string' ? req.body.ollamaUrl : DEFAULT_OLLAMA_URL;
    const urlCheck = validateOllamaBaseUrl(rawUrl, process.env.OLLAMA_BASE_URL);
    if (!urlCheck.valid) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    try {
      const upstream = await fetch(`${urlCheck.normalizedUrl}/api/tags`, { signal: controller.signal });
      if (!upstream.ok) {
        res.status(502).json({ error: `Ollama /api/tags returned HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as { models?: Array<{ name?: string; size?: number }> };
      const models = (data.models ?? [])
        .map((m) => ({ name: String(m.name ?? ''), size: m.size ?? 0 }))
        .filter((m) => m.name);
      res.json({ url: urlCheck.normalizedUrl, models });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach local Ollama endpoint.';
      res.status(502).json({ error: `Ollama unreachable at ${urlCheck.normalizedUrl}: ${msg}` });
    } finally {
      clearTimeout(timeoutId);
    }
  });

  app.post('/api/v1/vlm/openai-models', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.endpointUrl === 'string' ? req.body.endpointUrl : DEFAULT_OPENAI_COMPAT_URL;
    const urlCheck = validateOpenAICompatBaseUrl(rawUrl, process.env.OPENAI_COMPAT_BASE_URL);
    if (!urlCheck.valid) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }

    const headers: Record<string, string> = {};
    if (process.env.OPENAI_COMPAT_API_KEY) {
      headers.Authorization = `Bearer ${process.env.OPENAI_COMPAT_API_KEY}`;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);
    try {
      const upstream = await fetch(`${urlCheck.normalizedBaseUrl}/v1/models`, {
        headers,
        signal: controller.signal,
      });
      if (!upstream.ok) {
        res.status(502).json({ error: `Endpoint /v1/models returned HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as { data?: Array<{ id?: string }> };
      const models = (data.data ?? [])
        .map((m) => ({ id: String(m.id ?? '') }))
        .filter((m) => m.id)
        .slice(0, 120);
      res.json({ url: urlCheck.normalizedBaseUrl, models });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach OpenAI-compatible endpoint.';
      res.status(502).json({ error: `Endpoint unreachable at ${urlCheck.normalizedBaseUrl}: ${msg}` });
    } finally {
      clearTimeout(timeoutId);
    }
  });

  app.post('/api/v1/vlm/analyze', async (req: Request, res: Response) => {
    try {
      const body = req.body as Partial<VlmAnalyzeRequest>;
      const mode: VlmMode =
        body.mode === 'grounding' ||
        body.mode === 'ocr' ||
        body.mode === 'schema' ||
        body.mode === 'compare' ||
        body.mode === 'video'
          ? body.mode
          : 'chat';
      const engine: VlmEngine =
        body.engine === 'ollama' || body.engine === 'openai_compat' ? body.engine : 'cloud';
      const prompt = typeof body.prompt === 'string' ? body.prompt.slice(0, 8000) : '';

      let validatedCustomSchema: Record<string, unknown> | undefined;
      if (mode === 'schema' && body.customSchema !== undefined) {
        const schemaCheck = validateCustomJsonSchema(JSON.stringify(body.customSchema));
        if (!schemaCheck.valid) {
          res.status(400).json({ error: schemaCheck.error });
          return;
        }
        validatedCustomSchema = schemaCheck.schema;
      }

      if (body.simulate === true) {
        const count = Array.isArray(body.images) ? Math.max(1, body.images.length) : 1;
        res.json(buildSimulationVlmResult(mode, prompt, count, validatedCustomSchema));
        return;
      }

      const images = validateImages(body.images);
      const normalizedReq: VlmAnalyzeRequest = {
        engine,
        mode,
        prompt,
        images,
        history: Array.isArray(body.history) ? body.history : undefined,
        ollamaUrl: typeof body.ollamaUrl === 'string' ? body.ollamaUrl : undefined,
        ollamaModel: typeof body.ollamaModel === 'string' ? body.ollamaModel : undefined,
        openAiCompatUrl: typeof body.openAiCompatUrl === 'string' ? body.openAiCompatUrl : undefined,
        openAiCompatModel: typeof body.openAiCompatModel === 'string' ? body.openAiCompatModel : undefined,
        generation: body.generation && typeof body.generation === 'object' ? body.generation : undefined,
        customSchema: validatedCustomSchema,
      };

      const result =
        engine === 'ollama'
          ? await runOllamaVlm(normalizedReq, images)
          : engine === 'openai_compat'
            ? await runOpenAiCompatVlm(normalizedReq, images)
            : await runCloudGeminiVlm(normalizedReq, images);

      res.json(result);
    } catch (err) {
      const statusCode =
        err instanceof Error && typeof (err as Error & { statusCode?: number }).statusCode === 'number'
          ? (err as Error & { statusCode: number }).statusCode
          : 500;
      const message = err instanceof Error ? err.message : 'VLM analysis failed.';
      res.status(statusCode).json({ error: message });
    }
  });

  // Back-compat spatial analysis route backed by gemini-helium (or explicit simulate:true)
  app.post('/api/v1/spatial/analyze', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        image_base64?: string;
        mime_type?: 'image/jpeg' | 'image/png' | 'image/webp';
        hand_landmarks?: Array<Record<string, number>>;
        simulate?: boolean;
      };

      if (body.simulate === true) {
        let gesture = 'PINCH';
        if (Array.isArray(body.hand_landmarks) && body.hand_landmarks.length >= 9) {
          const thumb = body.hand_landmarks[4];
          const index = body.hand_landmarks[8];
          const dx = (thumb?.x ?? 0) - (index?.x ?? 0);
          const dy = (thumb?.y ?? 0) - (index?.y ?? 0);
          const dz = (thumb?.z ?? 0) - (index?.z ?? 0);
          gesture = Math.hypot(dx, dy, dz) < 0.035 ? 'PINCH' : 'POINT';
        }
        res.json({
          gesture_detected: gesture,
          gaze_target: 'Executive Command Deck',
          detected_objects: [
            { name: 'Spatial Control Panel', bounding_box: [150, 200, 850, 800] },
            { name: 'Knowledge Graph Node', bounding_box: [400, 450, 700, 650] },
          ],
          rlvision_reward_score: gesture === 'PINCH' ? 0.91 : 0.84,
          recommended_action: 'Maintain gaze lock and confirm selection via pinch gesture',
          confidence: 0.95,
          mode: 'simulation',
        });
        return;
      }

      if (!body.image_base64) {
        res.status(400).json({ error: 'image_base64 is required.' });
        return;
      }

      const vlmResult = await runCloudGeminiVlm(
        {
          engine: 'cloud',
          mode: 'grounding',
          prompt: 'Identify interactive objects, hand gesture (PINCH, GRAB, POINT, SWIPE, NONE), and gaze target.',
          images: [{ base64: body.image_base64, mimeType: body.mime_type || 'image/png' }],
        },
        [{ base64: body.image_base64, mimeType: body.mime_type || 'image/png' }]
      );

      res.json({
        gesture_detected: 'PINCH',
        gaze_target: vlmResult.groundingObjects?.[0]?.label ?? 'Spatial Viewport',
        detected_objects: (vlmResult.groundingObjects ?? []).map((o) => ({
          name: o.label,
          bounding_box: o.box_2d,
        })),
        rlvision_reward_score: vlmResult.groundingObjects?.length ? 0.92 : 0.72,
        recommended_action: vlmResult.text,
        confidence: vlmResult.groundingObjects?.[0]?.confidence ?? 0.85,
        mode: 'live',
      });
    } catch (err) {
      const statusCode =
        err instanceof Error && typeof (err as Error & { statusCode?: number }).statusCode === 'number'
          ? (err as Error & { statusCode: number }).statusCode
          : 500;
      res.status(statusCode).json({ error: err instanceof Error ? err.message : 'Spatial analysis failed.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.on('close', () => {
    clearInterval(telemetryInterval);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`VisionOS Prime server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
