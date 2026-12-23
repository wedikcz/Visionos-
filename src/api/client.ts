/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - API Client
 * Strongly-typed HTTP client for backend gateways, agent swarms, spatial vision, and sovereign controls.
 */

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | Array<Record<string, unknown>>;
}

export interface CompletionOptions {
  model?: string;
  temperature?: number;
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL' | 'SOVEREIGN';
}

export interface CompletionResult {
  model_used: string;
  provider: string;
  content: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  latency_ms: number;
  fallback_triggered: boolean;
  payload_hash_sha256: string;
}

export interface SpatialFramePayload {
  image_base64: string;
  mime_type?: 'image/jpeg' | 'image/png' | 'image/webp';
  hand_landmarks?: Array<Record<string, number>>;
  gaze_vector?: Record<string, number>;
  timestamp: string;
  simulate?: boolean;
}

export interface SpatialDetectedObject {
  name: string;
  bounding_box: [number, number, number, number] | number[];
}

export interface SpatialAnalysisResult {
  gesture_detected: string;
  gaze_target: string | null;
  detected_objects: SpatialDetectedObject[];
  rlvision_reward_score: number;
  recommended_action: string;
  confidence: number;
  mode: 'live' | 'simulation' | string;
}

async function extractErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return `${fallback} (${res.status})`;
    try {
      const parsed = JSON.parse(text) as { detail?: unknown; message?: unknown; error?: unknown };
      const detail = parsed.detail ?? parsed.message ?? parsed.error;
      if (typeof detail === 'string' && detail.trim()) {
        return detail;
      }
      if (detail) {
        return JSON.stringify(detail);
      }
    } catch {
      return `${fallback} (${res.status}): ${text}`;
    }
    return `${fallback} (${res.status})`;
  } catch {
    return `${fallback} (${res.status})`;
  }
}

export class VisionOSApiClient {
  private baseUrl: string;

  constructor(baseUrl: string = '') {
    this.baseUrl = baseUrl;
  }

  async getHealth(): Promise<Record<string, unknown>> {
    const res = await fetch(`${this.baseUrl}/health`);
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Health check failed'));
    }
    return res.json();
  }

  async getGatewayStatus(): Promise<Record<string, unknown>> {
    const res = await fetch(`${this.baseUrl}/api/v1/gateway/status`);
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Gateway status failed'));
    }
    return res.json();
  }

  async executeCompletion(messages: ChatMessage[], options: CompletionOptions = {}): Promise<CompletionResult> {
    const res = await fetch(`${this.baseUrl}/api/v1/gateway/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages,
        model: options.model,
        temperature: options.temperature ?? 0.2,
        priority: options.priority ?? 'NORMAL',
      }),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Completion error'));
    }
    return res.json();
  }

  async generateEmbedding(text: string): Promise<{ model: string; dimensions: number; embedding: number[] }> {
    const res = await fetch(`${this.baseUrl}/api/v1/gateway/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Embedding generation error'));
    }
    return res.json();
  }

  async analyzeSpatialFrame(payload: SpatialFramePayload): Promise<SpatialAnalysisResult> {
    const res = await fetch(`${this.baseUrl}/api/v1/spatial/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image_base64: payload.image_base64,
        mime_type: payload.mime_type ?? 'image/jpeg',
        hand_landmarks: payload.hand_landmarks,
        gaze_vector: payload.gaze_vector,
        timestamp: payload.timestamp,
        simulate: payload.simulate ?? false,
      }),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Spatial vision analysis failed'));
    }
    return res.json();
  }

  async getVlmStatus(): Promise<{
    cloud_ready: boolean;
    cloud_model: string;
    ollama_default_url: string;
    ollama_default_model: string;
    openai_compat_default_url: string;
    openai_compat_default_model: string;
    openai_compat_key_configured: boolean;
  }> {
    const res = await fetch(`${this.baseUrl}/api/v1/vlm/status`);
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'VLM status unavailable'));
    }
    return res.json();
  }

  async listOllamaModels(ollamaUrl: string): Promise<{
    url: string;
    models: Array<{ name: string; size: number }>;
  }> {
    const res = await fetch(`${this.baseUrl}/api/v1/vlm/ollama-tags`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ollamaUrl }),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'Ollama model probe failed'));
    }
    return res.json();
  }

  async listOpenAiCompatModels(endpointUrl: string): Promise<{
    url: string;
    models: Array<{ id: string }>;
  }> {
    const res = await fetch(`${this.baseUrl}/api/v1/vlm/openai-models`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpointUrl }),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'OpenAI-compatible model probe failed'));
    }
    return res.json();
  }

  async analyzeVlm(payload: import('../utils/vlmHelpers').VlmAnalyzeRequest): Promise<import('../utils/vlmHelpers').VlmAnalyzeResponse> {
    const res = await fetch(`${this.baseUrl}/api/v1/vlm/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res, 'VLM analysis failed'));
    }
    return res.json();
  }
}

export const apiClient = new VisionOSApiClient();
