import test from 'node:test';
import assert from 'node:assert/strict';
import { useVlmStore } from './vlmStore';

test('vlmStore manages session lifecycle and persists messages/grounding/OCR', () => {
  const store = useVlmStore.getState();
  store.clearAllSessions();

  const newId = store.createSession('grounding', 'UI Audit');
  assert.equal(useVlmStore.getState().activeSessionId, newId);
  assert.equal(useVlmStore.getState().activeMode, 'grounding');

  store.appendMessage(newId, {
    id: 'msg-1',
    role: 'user',
    text: 'Detect buttons in viewport',
    timestamp: '2026-12-22T09:30:00Z',
    mode: 'grounding',
    engine: 'cloud',
  });

  store.appendMessage(
    newId,
    {
      id: 'msg-2',
      role: 'assistant',
      text: 'Found 1 button',
      timestamp: '2026-12-22T09:30:01Z',
      mode: 'grounding',
      engine: 'cloud',
      modelUsed: 'gemini-helium',
    },
    {
      groundingObjects: [{ label: 'Submit', box_2d: [100, 100, 200, 300], confidence: 0.95 }],
      imageCount: 1,
    }
  );

  const updated = useVlmStore.getState().sessions.find((s) => s.id === newId);
  assert.ok(updated);
  assert.equal(updated.messages.length, 2);
  assert.equal(updated.title, 'Detect buttons in viewport');
  assert.equal(updated.lastGrounding?.[0].label, 'Submit');

  store.setOllamaConfig('http://127.0.0.1:11434', 'qwen2.5vl:3b');
  assert.equal(useVlmStore.getState().ollamaModel, 'qwen2.5vl:3b');

  store.setOpenAiCompatConfig('https://openrouter.ai/api', 'qwen/qwen2.5-vl-7b-instruct');
  assert.equal(useVlmStore.getState().openAiCompatModel, 'qwen/qwen2.5-vl-7b-instruct');

  store.setGenerationControls({
    systemPrompt: 'Cite exact text',
    temperature: 0.4,
    maxTokens: 1024,
    thinkingLevel: 'high',
  });
  assert.equal(useVlmStore.getState().thinkingLevel, 'high');
  assert.equal(useVlmStore.getState().maxTokens, 1024);

  store.importSessions([
    {
      id: 'imported-1',
      title: 'Imported Schema Audit',
      mode: 'schema',
      createdAt: '2026-12-22T09:00:00Z',
      updatedAt: '2026-12-22T09:01:00Z',
      imageCount: 1,
      messages: [],
      lastSchemaOutput: { vendor: 'Acme' },
    },
  ]);
  assert.equal(useVlmStore.getState().activeSessionId, 'imported-1');
  assert.deepEqual(useVlmStore.getState().sessions[0].lastSchemaOutput, { vendor: 'Acme' });

  store.deleteSession(newId);
  assert.equal(useVlmStore.getState().sessions.find((s) => s.id === newId), undefined);
  assert.ok(useVlmStore.getState().sessions.length >= 1);
});
