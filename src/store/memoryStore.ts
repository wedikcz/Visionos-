/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Persistent 7-Tier Memory Fabric Store
 * Stores semantic memory records, OCR captures, Schema extractions, and swarm outputs
 * in localStorage with optional real gemini-embedding-2 vectors for cosine search.
 */

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { MemoryRecord, MemorySourceType } from '../utils/memoryHelpers';

const MAX_MEMORY_RECORDS = 150;

const INITIAL_MEMORIES: MemoryRecord[] = [
  {
    id: 'mem-seed-001',
    title: 'Hybrid VLM Failover Policy',
    content:
      'VisionOS Prime routes multimodal tasks across server-side Gemini (gemini-helium), local Ollama (qwen2.5vl), and allowlisted OpenAI-compatible gateways (OpenRouter, vLLM, LM Studio) with server-only environment credentials.',
    source: 'system_seed',
    tags: ['routing', 'vlm', 'security'],
    createdAt: '2026-12-22T08:00:00.000Z',
  },
  {
    id: 'mem-seed-002',
    title: 'SHA-256 Sovereign HITL Gate',
    content:
      'All high-impact agent actions and directive dispatches produce canonical JSON SHA-256 cryptographic hashes before execution or audit ledger persistence.',
    source: 'system_seed',
    tags: ['hitl', 'sha256', 'audit'],
    createdAt: '2026-12-22T08:15:00.000Z',
  },
  {
    id: 'mem-seed-003',
    title: 'Real-Time WebSocket Hub Protocol',
    content:
      'The Express backend serves a live WebSocket hub on /api/v1/realtime/ws/executive broadcasting server CPU load, RSS memory telemetry, HITL approvals, and live task lifecycle transitions.',
    source: 'system_seed',
    tags: ['websocket', 'telemetry', 'backend'],
    createdAt: '2026-12-22T08:30:00.000Z',
  },
];

interface AddMemoryInput {
  title: string;
  content: string;
  source: MemorySourceType;
  tags?: string[];
  embedding?: number[];
  embeddingModel?: string;
  metadata?: Record<string, unknown>;
}

interface MemoryStoreState {
  records: MemoryRecord[];
  addMemory: (input: AddMemoryInput) => MemoryRecord;
  updateMemoryEmbedding: (id: string, embedding: number[], embeddingModel: string) => void;
  deleteMemory: (id: string) => void;
  importMemories: (incoming: MemoryRecord[]) => void;
  clearNonSeedMemories: () => void;
}

const createSafeStorage = () => {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  const map = new Map<string, string>();
  return {
    getItem: (name: string) => map.get(name) ?? null,
    setItem: (name: string, value: string) => {
      map.set(name, value);
    },
    removeItem: (name: string) => {
      map.delete(name);
    },
  };
};

export const useMemoryStore = create<MemoryStoreState>()(
  persist(
    (set) => ({
      records: INITIAL_MEMORIES,

      addMemory: (input) => {
        const record: MemoryRecord = {
          id: `mem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          title: input.title.trim() || input.content.trim().slice(0, 48) || 'Untitled Memory',
          content: input.content.trim(),
          source: input.source,
          tags: (input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
          createdAt: new Date().toISOString(),
          embedding: input.embedding,
          embeddingModel: input.embeddingModel,
          metadata: input.metadata,
        };
        set((state) => ({
          records: [record, ...state.records].slice(0, MAX_MEMORY_RECORDS),
        }));
        return record;
      },

      updateMemoryEmbedding: (id, embedding, embeddingModel) =>
        set((state) => ({
          records: state.records.map((rec) =>
            rec.id === id ? { ...rec, embedding, embeddingModel } : rec
          ),
        })),

      deleteMemory: (id) =>
        set((state) => ({
          records: state.records.filter((rec) => rec.id !== id),
        })),

      importMemories: (incoming) => {
        if (!Array.isArray(incoming) || incoming.length === 0) return;
        set((state) => {
          const map = new Map<string, MemoryRecord>();
          for (const rec of [...incoming, ...state.records]) {
            if (rec && typeof rec.id === 'string' && !map.has(rec.id)) {
              map.set(rec.id, rec);
            }
          }
          return {
            records: Array.from(map.values()).slice(0, MAX_MEMORY_RECORDS),
          };
        });
      },

      clearNonSeedMemories: () =>
        set((state) => ({
          records: state.records.filter((r) => r.source === 'system_seed'),
        })),
    }),
    {
      name: 'visionos-memory-fabric-v1',
      storage: createJSONStorage(createSafeStorage),
      partialize: (state) => ({ records: state.records }),
    }
  )
);
