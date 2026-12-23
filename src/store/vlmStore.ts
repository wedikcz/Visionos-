/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Persistent Qwen-VLM Session Store
 * Stores vision conversations, OCR tables, grounding boxes, and engine preferences in localStorage.
 */

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type {
  GroundingObject,
  OcrResult,
  VlmChatMessage,
  VlmEngine,
  VlmMode,
  VlmSession,
} from '../utils/vlmHelpers';

const MAX_PERSISTED_SESSIONS = 20;
const MAX_MESSAGES_PER_SESSION = 40;

export const DEFAULT_CUSTOM_SCHEMA_TEXT = JSON.stringify(
  {
    type: 'object',
    properties: {
      document_type: { type: 'string', description: 'Type of screen, chart, or document' },
      title: { type: 'string', description: 'Main visible heading or title' },
      key_entities: {
        type: 'array',
        items: { type: 'string' },
        description: 'Important names, labels, or components',
      },
      summary: { type: 'string', description: 'Concise factual summary' },
    },
    required: ['document_type', 'key_entities', 'summary'],
  },
  null,
  2
);

interface VlmStoreState {
  sessions: VlmSession[];
  activeSessionId: string;
  activeMode: VlmMode;
  activeEngine: VlmEngine;
  ollamaUrl: string;
  ollamaModel: string;
  openAiCompatUrl: string;
  openAiCompatModel: string;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  thinkingLevel: import('../utils/vlmHelpers').VlmThinkingLevel;
  customSchemaText: string;
  showBoxes: boolean;
  selectedBoxIndex: number | null;

  setActiveMode: (mode: VlmMode) => void;
  setActiveEngine: (engine: VlmEngine) => void;
  setOllamaConfig: (url: string, model: string) => void;
  setOpenAiCompatConfig: (url: string, model: string) => void;
  setGenerationControls: (partial: {
    systemPrompt?: string;
    temperature?: number;
    maxTokens?: number;
    thinkingLevel?: import('../utils/vlmHelpers').VlmThinkingLevel;
  }) => void;
  setCustomSchemaText: (text: string) => void;
  setShowBoxes: (show: boolean) => void;
  setSelectedBoxIndex: (idx: number | null) => void;

  createSession: (mode?: VlmMode, title?: string) => string;
  selectSession: (id: string) => void;
  deleteSession: (id: string) => void;
  clearAllSessions: () => void;
  importSessions: (sessions: VlmSession[]) => void;

  appendMessage: (
    sessionId: string,
    message: VlmChatMessage,
    extras?: {
      groundingObjects?: GroundingObject[];
      ocrResult?: OcrResult;
      schemaOutput?: unknown;
      thumbnailDataUrl?: string;
      imageCount?: number;
    }
  ) => void;
  updateLastOcrText: (sessionId: string, fullText: string) => void;
}

function makeDefaultSession(mode: VlmMode = 'chat', title = 'New Vision Session'): VlmSession {
  const now = new Date().toISOString();
  return {
    id: `vlm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    mode,
    createdAt: now,
    updatedAt: now,
    imageCount: 0,
    messages: [],
  };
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

const INITIAL_SESSION: VlmSession = {
  id: 'vlm-seed-001',
  title: 'Workspace VLM Studio',
  mode: 'chat',
  createdAt: '2026-12-22T09:00:00.000Z',
  updatedAt: '2026-12-22T09:00:00.000Z',
  imageCount: 0,
  messages: [],
};

export const useVlmStore = create<VlmStoreState>()(
  persist(
    (set, get) => ({
      sessions: [INITIAL_SESSION],
      activeSessionId: INITIAL_SESSION.id,
      activeMode: 'chat',
      activeEngine: 'cloud',
      ollamaUrl: 'http://localhost:11434',
      ollamaModel: 'qwen2.5vl:7b',
      openAiCompatUrl: 'https://openrouter.ai/api',
      openAiCompatModel: 'qwen/qwen2.5-vl-72b-instruct',
      systemPrompt: '',
      temperature: 0.2,
      maxTokens: 2048,
      thinkingLevel: 'medium',
      customSchemaText: DEFAULT_CUSTOM_SCHEMA_TEXT,
      showBoxes: true,
      selectedBoxIndex: null,

      setActiveMode: (activeMode) => set({ activeMode, selectedBoxIndex: null }),
      setActiveEngine: (activeEngine) => set({ activeEngine }),
      setOllamaConfig: (ollamaUrl, ollamaModel) => set({ ollamaUrl, ollamaModel }),
      setOpenAiCompatConfig: (openAiCompatUrl, openAiCompatModel) =>
        set({ openAiCompatUrl, openAiCompatModel }),
      setGenerationControls: (partial) => set((state) => ({ ...state, ...partial })),
      setCustomSchemaText: (customSchemaText) => set({ customSchemaText }),
      setShowBoxes: (showBoxes) => set({ showBoxes }),
      setSelectedBoxIndex: (selectedBoxIndex) => set({ selectedBoxIndex }),

      createSession: (mode, title) => {
        const targetMode = mode ?? get().activeMode;
        const session = makeDefaultSession(targetMode, title || `Vision ${targetMode.toUpperCase()} Session`);
        set((state) => ({
          sessions: [session, ...state.sessions].slice(0, MAX_PERSISTED_SESSIONS),
          activeSessionId: session.id,
          activeMode: targetMode,
          selectedBoxIndex: null,
        }));
        return session.id;
      },

      selectSession: (id) => {
        const target = get().sessions.find((s) => s.id === id);
        if (!target) return;
        set({
          activeSessionId: target.id,
          activeMode: target.mode,
          selectedBoxIndex: null,
        });
      },

      deleteSession: (id) => {
        set((state) => {
          const remaining = state.sessions.filter((s) => s.id !== id);
          if (remaining.length === 0) {
            const fresh = makeDefaultSession(state.activeMode);
            return {
              sessions: [fresh],
              activeSessionId: fresh.id,
              selectedBoxIndex: null,
            };
          }
          const nextActiveId =
            state.activeSessionId === id ? remaining[0].id : state.activeSessionId;
          return {
            sessions: remaining,
            activeSessionId: nextActiveId,
            selectedBoxIndex: null,
          };
        });
      },

      clearAllSessions: () => {
        const fresh = makeDefaultSession(get().activeMode);
        set({
          sessions: [fresh],
          activeSessionId: fresh.id,
          selectedBoxIndex: null,
        });
      },

      importSessions: (incoming) => {
        if (!Array.isArray(incoming) || incoming.length === 0) return;
        set((state) => {
          const merged = new Map<string, VlmSession>();
          for (const s of [...incoming, ...state.sessions]) {
            if (s && typeof s.id === 'string' && !merged.has(s.id)) {
              merged.set(s.id, {
                ...s,
                messages: Array.isArray(s.messages)
                  ? s.messages.slice(-MAX_MESSAGES_PER_SESSION)
                  : [],
              });
            }
          }
          const nextSessions = Array.from(merged.values()).slice(0, MAX_PERSISTED_SESSIONS);
          return {
            sessions: nextSessions,
            activeSessionId: nextSessions[0].id,
            activeMode: nextSessions[0].mode,
            selectedBoxIndex: null,
          };
        });
      },

      appendMessage: (sessionId, message, extras) => {
        set((state) => ({
          sessions: state.sessions.map((session) => {
            if (session.id !== sessionId) return session;
            const nextMessages = [...session.messages, message].slice(-MAX_MESSAGES_PER_SESSION);
            const isFirstUser = session.messages.length === 0 && message.role === 'user';
            const derivedTitle = isFirstUser
              ? message.text.trim().slice(0, 34) || session.title
              : session.title;

            return {
              ...session,
              title: derivedTitle,
              mode: message.mode,
              updatedAt: message.timestamp,
              messages: nextMessages,
              lastGrounding: extras?.groundingObjects ?? session.lastGrounding,
              lastOcr: extras?.ocrResult ?? session.lastOcr,
              lastSchemaOutput:
                extras?.schemaOutput !== undefined
                  ? extras.schemaOutput
                  : session.lastSchemaOutput,
              thumbnailDataUrl: extras?.thumbnailDataUrl ?? session.thumbnailDataUrl,
              imageCount: extras?.imageCount ?? session.imageCount,
            };
          }),
        }));
      },

      updateLastOcrText: (sessionId, fullText) => {
        set((state) => ({
          sessions: state.sessions.map((session) => {
            if (session.id !== sessionId || !session.lastOcr) return session;
            return {
              ...session,
              updatedAt: new Date().toISOString(),
              lastOcr: {
                ...session.lastOcr,
                fullText,
              },
            };
          }),
        }));
      },
    }),
    {
      name: 'visionos-vlm-sessions-v1',
      storage: createJSONStorage(createSafeStorage),
      partialize: (state) => ({
        sessions: state.sessions,
        activeSessionId: state.activeSessionId,
        activeMode: state.activeMode,
        activeEngine: state.activeEngine,
        ollamaUrl: state.ollamaUrl,
        ollamaModel: state.ollamaModel,
        openAiCompatUrl: state.openAiCompatUrl,
        openAiCompatModel: state.openAiCompatModel,
        systemPrompt: state.systemPrompt,
        temperature: state.temperature,
        maxTokens: state.maxTokens,
        thinkingLevel: state.thinkingLevel,
        customSchemaText: state.customSchemaText,
        showBoxes: state.showBoxes,
      }),
    }
  )
);
