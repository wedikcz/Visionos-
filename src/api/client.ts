/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - API Client
 * Strongly-typed HTTP client for backend gateways, agent swarms, and sovereign controls.
 */

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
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

export class VisionOSApiClient {
  private baseUrl: string;

  constructor(baseUrl: string = '') {
    this.baseUrl = baseUrl;
  }

  async getHealth() {
    const res = await fetch(`${this.baseUrl}/health`);
    if (!res.ok) throw new Error(`Health check failed: ${res.statusText}`);
    return res.json();
  }

  async getGatewayStatus() {
    const res = await fetch(`${this.baseUrl}/api/v1/gateway/status`);
    if (!res.ok) throw new Error(`Gateway status failed: ${res.statusText}`);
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
      const err = await res.text();
      throw new Error(`Completion error (${res.status}): ${err}`);
    }
    return res.json();
  }

  async generateEmbedding(text: string): Promise<{ model: string; dimensions: number; embedding: number[] }> {
    const res = await fetch(`${this.baseUrl}/api/v1/gateway/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) throw new Error(`Embedding generation error: ${res.statusText}`);
    return res.json();
  }
}

export const apiClient = new VisionOSApiClient();
