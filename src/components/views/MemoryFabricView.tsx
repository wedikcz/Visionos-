/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - 7-Tier Cognitive Memory Fabric Inspection Panel
 * Connected live to localStorage stores, real gemini-embedding-2 (3072-dim) cosine search,
 * VLM/OCR/Schema memory captures, and portable JSON export/import bundles.
 */

import React, { useMemo, useRef, useState } from 'react';
import {
  Database,
  Search,
  X,
  Plus,
  Trash2,
  FileDown,
  FileUp,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { useMemoryStore } from '../../store/memoryStore';
import { useVisionOSStore } from '../../store/visionosStore';
import { useVlmStore } from '../../store/vlmStore';
import {
  buildMemoryExportBundle,
  parseMemoryImportBundle,
  rankMemories,
} from '../../utils/memoryHelpers';
import type { MemoryRecord, MemorySourceType } from '../../utils/memoryHelpers';

const SOURCE_BADGES: Record<MemorySourceType, string> = {
  system_seed: 'bg-slate-800 text-slate-300 border-slate-700',
  ocr: 'bg-cyan-950/60 text-cyan-300 border-cyan-700/60',
  schema: 'bg-emerald-950/60 text-emerald-300 border-emerald-700/60',
  manual: 'bg-indigo-950/60 text-indigo-300 border-indigo-700/60',
  swarm_task: 'bg-amber-950/60 text-amber-300 border-amber-700/60',
};

export const MemoryFabricView: React.FC = () => {
  const records = useMemoryStore((s) => s.records);
  const addMemory = useMemoryStore((s) => s.addMemory);
  const updateMemoryEmbedding = useMemoryStore((s) => s.updateMemoryEmbedding);
  const deleteMemory = useMemoryStore((s) => s.deleteMemory);
  const importMemories = useMemoryStore((s) => s.importMemories);

  const executionMode = useVisionOSStore((s) => s.executionMode);
  const tasks = useVisionOSStore((s) => s.tasks);
  const auditLogs = useVisionOSStore((s) => s.auditLogs);
  const telemetryHistory = useVisionOSStore((s) => s.telemetryHistory);
  const graphSnapshot = useVisionOSStore((s) => s.graphSnapshot);
  const vlmSessions = useVlmStore((s) => s.sessions);

  const [searchQuery, setSearchQuery] = useState('');
  const [queryEmbedding, setQueryEmbedding] = useState<number[] | undefined>(undefined);
  const [lastQueryDims, setLastQueryDims] = useState<number | null>(null);
  const [lastSearchMode, setLastSearchMode] = useState<'vector' | 'lexical' | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isBackfilling, setIsBackfilling] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<'all' | MemorySourceType>('all');
  const [selectedTierDetail, setSelectedTierDetail] = useState<{
    tierId: string;
    title: string;
    tech: string;
    desc: string;
    recordsCount: number;
    details: Record<string, unknown>;
  } | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteTags, setNoteTags] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);

  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const flashNotice = (kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => setNotice(null), 3500);
  };

  const embeddedCount = useMemo(
    () => records.filter((r) => Array.isArray(r.embedding) && r.embedding.length > 0).length,
    [records]
  );

  const filteredRecords = useMemo(() => {
    return sourceFilter === 'all' ? records : records.filter((r) => r.source === sourceFilter);
  }, [records, sourceFilter]);

  const rankedResults = useMemo(
    () => rankMemories(filteredRecords, searchQuery, queryEmbedding),
    [filteredRecords, searchQuery, queryEmbedding]
  );

  const tiers = useMemo(
    () => [
      {
        tierId: 'TIER_1_WORKING',
        title: 'Tier 1: Working Memory',
        tech: 'Zustand In-Memory + localStorage',
        desc: 'Active session context, draft prompts, and generation controls.',
        recordsCount: vlmSessions.length,
        details: {
          storage: 'Browser localStorage (visionos-vlm-sessions-v1)',
          activeSessions: vlmSessions.map((s) => s.title).slice(0, 6),
        },
      },
      {
        tierId: 'TIER_2_SENSORY',
        title: 'Tier 2: Sensory Telemetry',
        tech: 'WebSocket Live Hub (Express ws)',
        desc: 'Real-time Node.js CPU load, RSS memory, and task lifecycle events.',
        recordsCount: telemetryHistory.length,
        details: {
          endpoint: '/api/v1/realtime/ws/executive',
          bufferedSamples: telemetryHistory.length,
          latestSample: telemetryHistory[telemetryHistory.length - 1] ?? null,
        },
      },
      {
        tierId: 'TIER_3_EPISODIC',
        title: 'Tier 3: Episodic Memory',
        tech: 'Persisted Task & VLM History',
        desc: 'Task execution packets, VLM chat turns, and OCR transcripts.',
        recordsCount: tasks.length + vlmSessions.reduce((acc, s) => acc + s.messages.length, 0),
        details: {
          tasksPersisted: tasks.length,
          vlmTurnsPersisted: vlmSessions.reduce((acc, s) => acc + s.messages.length, 0),
        },
      },
      {
        tierId: 'TIER_4_SEMANTIC',
        title: 'Tier 4: Semantic Vector',
        tech: 'gemini-embedding-2 (3072-dim)',
        desc: 'Real cosine similarity search with Ebbinghaus decay weighting.',
        recordsCount: records.length,
        details: {
          model: 'gemini-embedding-2',
          dimensions: lastQueryDims ?? 3072,
          embeddedRecords: embeddedCount,
          unembeddedRecords: records.length - embeddedCount,
        },
      },
      {
        tierId: 'TIER_5_PROCEDURAL',
        title: 'Tier 5: Procedural Memory',
        tech: 'JSON Schema Contracts & Presets',
        desc: 'Reusable extraction schemas (Summary, Invoice, UI Audit, custom).',
        recordsCount: 3 + records.filter((r) => r.source === 'schema').length,
        details: {
          presets: ['Summary', 'Invoice', 'UI Audit'],
          savedSchemaExtractions: records.filter((r) => r.source === 'schema').length,
        },
      },
      {
        tierId: 'TIER_6_RELATIONAL',
        title: 'Tier 6: Relational Graph',
        tech: 'Cytoscape.js Topology Graph',
        desc: 'Interactive agent, task, and concept dependency relationships.',
        recordsCount: graphSnapshot.nodes.length + graphSnapshot.edges.length,
        details: {
          nodes: graphSnapshot.nodes.length,
          edges: graphSnapshot.edges.length,
        },
      },
      {
        tierId: 'TIER_7_COLD',
        title: 'Tier 7: Audit & Archive',
        tech: 'SHA-256 Ledger + JSON Bundles',
        desc: 'Tamper-evident SHA-256 sealed approvals and portable JSON exports.',
        recordsCount: auditLogs.length,
        details: {
          sealedAuditEntries: auditLogs.length,
          exportFormat: 'visionos-prime-memory-fabric v1',
        },
      },
    ],
    [auditLogs.length, embeddedCount, graphSnapshot.edges.length, graphSnapshot.nodes.length, lastQueryDims, records, tasks.length, telemetryHistory, vlmSessions]
  );

  const ensureEmbeddings = async (targets: MemoryRecord[]): Promise<number> => {
    let indexed = 0;
    for (const rec of targets) {
      if (Array.isArray(rec.embedding) && rec.embedding.length > 0) continue;
      const res = await apiClient.generateEmbedding(`${rec.title}\n${rec.content}`);
      updateMemoryEmbedding(rec.id, res.embedding, res.model);
      indexed += 1;
    }
    return indexed;
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setQueryEmbedding(undefined);
      setLastSearchMode(null);
      return;
    }

    if (executionMode === 'simulation') {
      setQueryEmbedding(undefined);
      setLastSearchMode('lexical');
      flashNotice('ok', 'SIM mode active — ranked with lexical keyword overlap + Ebbinghaus decay.');
      return;
    }

    setIsSearching(true);
    try {
      const missing = records.filter((r) => !Array.isArray(r.embedding) || r.embedding.length === 0);
      if (missing.length > 0 && missing.length <= 12) {
        await ensureEmbeddings(missing);
      }
      const queryRes = await apiClient.generateEmbedding(q);
      setQueryEmbedding(queryRes.embedding);
      setLastQueryDims(queryRes.dimensions);
      setLastSearchMode('vector');
      flashNotice(
        'ok',
        `Semantic cosine search completed via ${queryRes.model} (${queryRes.dimensions} dims).`
      );
    } catch (err) {
      setQueryEmbedding(undefined);
      setLastSearchMode('lexical');
      flashNotice(
        'err',
        err instanceof Error
          ? `Embedding search failed (${err.message}). Showing lexical fallback.`
          : 'Embedding search unavailable. Showing lexical fallback.'
      );
    } finally {
      setIsSearching(false);
    }
  };

  const handleBackfillAll = async () => {
    if (executionMode === 'simulation') {
      flashNotice('err', 'Switch header toggle to LIVE to compute gemini-embedding-2 vectors.');
      return;
    }
    const missing = records.filter((r) => !Array.isArray(r.embedding) || r.embedding.length === 0);
    if (missing.length === 0) {
      flashNotice('ok', 'All stored memories already have embeddings.');
      return;
    }
    setIsBackfilling(true);
    try {
      const count = await ensureEmbeddings(missing);
      flashNotice('ok', `Indexed ${count} memory record(s) with gemini-embedding-2.`);
    } catch (err) {
      flashNotice('err', err instanceof Error ? err.message : 'Batch embedding failed.');
    } finally {
      setIsBackfilling(false);
    }
  };

  const handleAddMemoryNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    setIsSavingNote(true);
    try {
      let embedding: number[] | undefined;
      let embeddingModel: string | undefined;
      if (executionMode === 'live') {
        try {
          const emb = await apiClient.generateEmbedding(`${noteTitle}\n${noteContent}`);
          embedding = emb.embedding;
          embeddingModel = emb.model;
          setLastQueryDims(emb.dimensions);
        } catch {
          // Save note even if embedding endpoint is temporarily unreachable
        }
      }
      addMemory({
        title: noteTitle || noteContent.slice(0, 44),
        content: noteContent,
        source: 'manual',
        tags: noteTags.split(',').map((t) => t.trim()).filter(Boolean),
        embedding,
        embeddingModel,
      });
      setNoteTitle('');
      setNoteTags('');
      setNoteContent('');
      setShowAddForm(false);
      flashNotice(
        'ok',
        embedding ? 'Memory note saved and embedded via gemini-embedding-2.' : 'Memory note saved locally.'
      );
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleExportJson = () => {
    const bundle = buildMemoryExportBundle(records);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `visionos-memory-fabric-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    flashNotice('ok', `Exported ${records.length} memory record(s) to JSON.`);
  };

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = parseMemoryImportBundle(await file.text());
      if (!parsed.valid) {
        flashNotice('err', parsed.error);
        return;
      }
      importMemories(parsed.records);
      flashNotice('ok', `Imported ${parsed.records.length} memory record(s) into localStorage.`);
    } catch (err) {
      flashNotice('err', err instanceof Error ? err.message : 'Failed to import memory bundle.');
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto overflow-y-auto font-mono text-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h1 className="text-lg font-bold text-white uppercase tracking-wider flex items-center space-x-2">
            <Database className="w-5 h-5 text-indigo-400" />
            <span>7-Tier Cognitive Memory Fabric</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1 font-sans">
            Live localStorage memory synced with real <code className="text-cyan-300">gemini-embedding-2</code> cosine search, OCR/Schema captures, and JSON export/import.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              handleImportJson(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold flex items-center space-x-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Note</span>
          </button>
          <button
            type="button"
            onClick={handleBackfillAll}
            disabled={isBackfilling}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-indigo-300 font-bold flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isBackfilling ? 'animate-spin' : ''}`} />
            <span>Embed ({embeddedCount}/{records.length})</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-emerald-400 cursor-pointer"
            title="Export Memory Fabric JSON"
          >
            <FileDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-indigo-400 cursor-pointer"
            title="Import Memory Fabric JSON"
          >
            <FileUp className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Notice */}
      {notice && (
        <div
          className={`px-3 py-2 rounded-lg border text-[11px] flex items-center space-x-2 ${
            notice.kind === 'ok'
              ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-200'
              : 'bg-rose-950/40 border-rose-700/60 text-rose-200'
          }`}
        >
          {notice.kind === 'ok' ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Add Memory Note Inline Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddMemoryNote}
          className="p-4 rounded-xl bg-slate-900/70 border border-cyan-800/60 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-cyan-300 uppercase">Store New Memory Record</span>
            <button type="button" onClick={() => setShowAddForm(false)} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Title (e.g. Q4 Vendor Contract Summary)"
              className="px-3 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
            />
            <input
              type="text"
              value={noteTags}
              onChange={(e) => setNoteTags(e.target.value)}
              placeholder="Tags (comma-separated, e.g. invoice, ocr, q4)"
              className="px-3 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
            />
          </div>
          <textarea
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            rows={3}
            required
            placeholder="Paste facts, decisions, OCR snippets, or operational rules to embed..."
            className="w-full px-3 py-2 rounded bg-slate-950 border border-slate-700 text-xs text-slate-200 font-sans focus:outline-none focus:border-cyan-500"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSavingNote}
              className="px-4 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {isSavingNote ? 'Embedding & Saving...' : 'Save & Embed'}
            </button>
          </div>
        </form>
      )}

      {/* 7 Tiers Live Architecture Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {tiers.map((t, idx) => (
          <div
            key={t.tierId}
            onClick={() => setSelectedTierDetail(t)}
            className="p-4 rounded-xl bg-slate-900/40 border border-slate-800 hover:border-cyan-500/60 backdrop-blur-sm flex flex-col justify-between cursor-pointer transition-all shadow-md group"
          >
            <div>
              <div className="flex items-center justify-between text-[10px] text-cyan-400 font-bold mb-1">
                <span>{`LEVEL 0${idx + 1}`}</span>
                <span className="text-emerald-400 group-hover:underline">Inspect →</span>
              </div>
              <h3 className="text-xs font-bold text-white mb-1">{t.title}</h3>
              <p className="text-[11px] text-slate-400 mb-2">{t.tech}</p>
              <p className="text-[10px] text-slate-500 mb-3 font-sans">{t.desc}</p>
            </div>
            <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-400 font-bold">
              <span>Live Items:</span>
              <span className="text-cyan-400">{t.recordsCount.toLocaleString()}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Interactive Semantic Search Console (Real gemini-embedding-2 cosine search) */}
      <div className="p-5 rounded-xl bg-slate-900/40 border border-slate-800 backdrop-blur-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              <span>Tier 4: Semantic Vector Search (gemini-embedding-2)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 font-sans">
              Real cosine similarity ranking weighted with Ebbinghaus retention decay across saved notes, OCR text, and JSON Schema extractions.
            </p>
          </div>
          <span className="text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300">
            {lastSearchMode === 'vector'
              ? `VECTOR (${lastQueryDims ?? 3072}-DIM)`
              : lastSearchMode === 'lexical'
                ? 'LEXICAL FALLBACK'
                : `${embeddedCount}/${records.length} EMBEDDED`}
          </span>
        </div>

        <form onSubmit={handleSearch} className="flex flex-wrap gap-2 mb-4">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search memories semantically (e.g. 'failover routing', 'invoice total', 'SHA-256')..."
            className="flex-1 min-w-[220px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-cyan-500 font-sans"
          />
          <button
            type="submit"
            disabled={isSearching}
            className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{isSearching ? 'EMBEDDING...' : 'SEMANTIC SEARCH'}</span>
          </button>
        </form>

        {/* Source Filters */}
        <div className="flex flex-wrap items-center gap-1.5 mb-4 text-[10px]">
          {(['all', 'ocr', 'schema', 'manual', 'swarm_task', 'system_seed'] as const).map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={`px-2.5 py-1 rounded uppercase font-bold cursor-pointer border ${
                sourceFilter === src
                  ? 'bg-indigo-600 text-white border-indigo-500'
                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              {src === 'all' ? `All (${records.length})` : src.replace('_', ' ')}
            </button>
          ))}
        </div>

        {/* Ranked Results */}
        <div className="space-y-3">
          {rankedResults.length === 0 ? (
            <div className="p-6 text-center text-slate-500 border border-dashed border-slate-800 rounded-xl">
              No memory records match this filter. Save an OCR/Schema extraction or add a note above.
            </div>
          ) : (
            rankedResults.map(({ record, similarity, decayScore, combinedScore, matchMethod }) => (
              <div
                key={record.id}
                className="p-4 rounded-lg bg-slate-950 border border-slate-800/80 hover:border-slate-700 transition-colors space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center space-x-2 min-w-0">
                    <span className={`px-1.5 py-0.5 rounded border text-[9px] uppercase font-bold ${SOURCE_BADGES[record.source]}`}>
                      {record.source.replace('_', ' ')}
                    </span>
                    <span className="text-white font-bold truncate">{record.title}</span>
                  </div>
                  <div className="flex items-center space-x-3 shrink-0">
                    <span className="text-slate-400">
                      {matchMethod === 'vector' ? 'Cosine' : 'Match'}:{' '}
                      <strong className="text-emerald-400">{(similarity * 100).toFixed(1)}%</strong>
                    </span>
                    <span className="text-slate-400">
                      Decay: <strong className="text-indigo-400">{decayScore.toFixed(2)}</strong>
                    </span>
                    <span className="text-slate-400">
                      Score: <strong className="text-cyan-300">{(combinedScore * 100).toFixed(1)}%</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteMemory(record.id)}
                      className="text-slate-500 hover:text-rose-400 cursor-pointer"
                      title="Delete memory record"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-300 font-sans whitespace-pre-wrap break-words max-h-36 overflow-y-auto leading-relaxed">
                  {record.content}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-1">
                    {record.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-1.5 py-0.5 rounded bg-slate-900 text-[9px] text-slate-400 border border-slate-800"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                  {Array.isArray(record.embedding) && record.embedding.length > 0 ? (
                    <div className="flex items-center gap-1 overflow-x-auto text-[9px] text-cyan-300">
                      <span className="text-slate-500">{record.embeddingModel ?? 'vec'} ({record.embedding.length}d):</span>
                      {record.embedding.slice(0, 6).map((v, i) => (
                        <span key={i} className="px-1 rounded bg-slate-900 border border-slate-800">
                          {v.toFixed(3)}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[9px] text-slate-500">Not embedded yet</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Tier Detail Drill-Down Modal */}
      {selectedTierDetail && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl bg-slate-900 border border-cyan-500/50 shadow-2xl overflow-hidden font-mono text-xs">
            <div className="bg-gradient-to-r from-cyan-950/80 to-slate-900 px-6 py-4 border-b border-cyan-700/40 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <Database className="w-5 h-5 text-cyan-400" />
                <div>
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">{selectedTierDetail.title}</h3>
                  <p className="text-[11px] text-cyan-300">{selectedTierDetail.tech}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTierDetail(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Live Summary</span>
                <p className="text-xs text-slate-300 font-sans">{selectedTierDetail.desc}</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Live Count</span>
                <div className="text-lg font-bold text-cyan-400">{selectedTierDetail.recordsCount.toLocaleString()} items</div>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Storage & Runtime Snapshot</span>
                <pre className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-300 overflow-x-auto max-h-48">
                  {JSON.stringify(selectedTierDetail.details, null, 2)}
                </pre>
              </div>
            </div>

            <div className="p-4 bg-slate-950 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedTierDetail(null)}
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer"
              >
                CLOSE INSPECTOR
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
