/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - 7-Tier Cognitive Memory Fabric Inspection Panel
 * Deep inspection of volatile scratchpads, pgvector semantic search,
 * Redis telemetry streams, episodic logs, and synaptic weights.
 */

import React, { useState } from 'react';
import { Database, Search, Layers, HardDrive, Key, FileText, CheckCircle2, Sliders, Cpu, Eye, X } from 'lucide-react';
import { MemoryTier } from '../../types/domain';

export const MemoryFabricView: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('failover circuit breaker');
  const [selectedTierDetail, setSelectedTierDetail] = useState<any | null>(null);

  const [searchResults, setSearchResults] = useState([
    {
      id: 'mem-vec-019',
      content: 'Standard Operating Procedure for automatic cloud-to-local failover when upstream LLMs experience consecutive 429 or 503 HTTP errors.',
      similarity: 0.942,
      tier: 'TIER_4_SEMANTIC_VECTOR',
      decayScore: 0.915,
      embeddingSample: [0.0245, -0.1182, 0.4521, 0.8912, -0.3341, 0.1205, -0.0042, 0.6711],
    },
    {
      id: 'mem-vec-024',
      content: 'Neo4j Cypher APOC subgraph neighborhood extraction pattern for active task dependency graphs.',
      similarity: 0.812,
      tier: 'TIER_4_SEMANTIC_VECTOR',
      decayScore: 0.784,
      embeddingSample: [-0.1422, 0.3321, 0.1204, 0.5411, -0.6721, 0.4412, 0.1025, -0.2311],
    },
  ]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearchResults([
      {
        id: `mem-vec-${Date.now().toString().slice(-3)}`,
        content: `Semantic match retrieved for: "${searchQuery}" utilizing Google text-embedding-004 HNSW index in PostgreSQL.`,
        similarity: 0.925,
        tier: 'TIER_4_SEMANTIC_VECTOR',
        decayScore: 0.898,
        embeddingSample: [0.1244, -0.0521, 0.3312, 0.7412, -0.2104, 0.5521, -0.1102, 0.4122],
      },
      ...searchResults,
    ]);
  };

  const tiers = [
    {
      tierId: 'TIER_1_WORKING',
      title: 'Tier 1: Working Memory',
      tech: 'Redis Hash (TTL 7200s)',
      desc: 'Volatile scratchpad & active hypothesis buffers.',
      recordsCount: 42,
      details: { storage: 'Redis Fast KV', ttl: '7200s rolling', keys: ['visionos:agent:exec-001:working_memory', 'visionos:session:root:state'] },
    },
    {
      tierId: 'TIER_2_SENSORY',
      title: 'Tier 2: Sensory Telemetry',
      tech: 'Redis Streams (MAXLEN 50k)',
      desc: 'High-frequency metric events and agent heartbeats.',
      recordsCount: 14820,
      details: { storage: 'Redis Streams', maxLen: 50000, consumerGroup: 'grp_telemetry_aggregator' },
    },
    {
      tierId: 'TIER_3_EPISODIC',
      title: 'Tier 3: Episodic Memory',
      tech: 'PostgreSQL Relational',
      desc: 'Turn-by-turn prompts, tool calls, results, and tokens.',
      recordsCount: 3410,
      details: { table: 'agent_executions', columns: ['task_id', 'agent_id', 'turn_number', 'prompt_tokens', 'completion_tokens', 'latency_ms'] },
    },
    {
      tierId: 'TIER_4_SEMANTIC',
      title: 'Tier 4: Semantic Vector',
      tech: 'PostgreSQL pgvector (HNSW)',
      desc: '768-dim embeddings with Ebbinghaus decay ranking.',
      recordsCount: 890,
      details: { indexType: 'HNSW (m=16, ef_construction=64)', distanceMetric: 'Cosine Similarity (<=>)', dimensions: 768 },
    },
    {
      tierId: 'TIER_5_PROCEDURAL',
      title: 'Tier 5: Procedural Memory',
      tech: 'PostgreSQL JSONB SOPs',
      desc: 'Versioned executable workflows & validation schemas.',
      recordsCount: 18,
      details: { table: 'procedural_sops', activeVersions: ['SOP-SYS-FAILOVER-01', 'SOP-SEC-ZERO-TRUST-02'] },
    },
    {
      tierId: 'TIER_6_GRAPH',
      title: 'Tier 6: Relational Graph',
      tech: 'Neo4j Property Graph',
      desc: 'Topological dependency links & APOC subgraphs.',
      recordsCount: 156,
      details: { nodes: ['Agent', 'Task', 'Concept', 'Entity'], relationships: ['SUPERVISES', 'DELEGATES_TO', 'DEPENDS_ON', 'MODIFIES'] },
    },
    {
      tierId: 'TIER_7_COLD',
      title: 'Tier 7: Cold Long-Term',
      tech: 'Immutable S3/Parquet',
      desc: 'Cryptographically sealed multi-year audit logs.',
      recordsCount: 124500,
      details: { format: 'Parquet ZSTD', hashing: 'SHA-256 Tamper-Evident Manifests', retention: '7 Years Regulatory' },
    },
  ];

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto overflow-y-auto font-mono text-xs">
      <div className="flex items-center justify-between pb-4 border-b border-slate-800">
        <div>
          <h1 className="text-lg font-bold text-white uppercase tracking-wider flex items-center space-x-2">
            <Database className="w-5 h-5 text-indigo-400" />
            <span>7-Tier Cognitive Memory Fabric Inspection Panel</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1 font-sans">
            Seamless memory hierarchy bridging sub-millisecond Redis state to pgvector embeddings, episodic logs, and synaptic weights.
          </p>
        </div>
        <span className="text-xs px-3 py-1 rounded bg-slate-900 border border-slate-800 text-cyan-300">
          PGVECTOR HNSW INDEX ACTIVE
        </span>
      </div>

      {/* 7 Tiers Architecture Grid with Drill-Down */}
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
              <p className="text-[10px] text-slate-500 mb-3">{t.desc}</p>
            </div>
            <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-400 font-bold">
              <span>Records:</span>
              <span className="text-cyan-400">{t.recordsCount.toLocaleString()}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Interactive Semantic Search Console (Tier 4 pgvector) */}
      <div className="p-5 rounded-xl bg-slate-900/40 border border-slate-800 backdrop-blur-sm">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center space-x-2">
              <Search className="w-4 h-4 text-cyan-400" />
              <span>Tier 4: pgvector Semantic Search & Cognitive Decay Query</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 font-sans">
              Cosine similarity with Ebbinghaus memory retention score weighting.
            </p>
          </div>
          <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-400">
            COSINE DISTANCE (&lt;=&gt;)
          </span>
        </div>

        <form onSubmit={handleSearch} className="flex gap-3 mb-4">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search cognitive memory with semantic embedding similarity..."
            className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span>QUERY PGVECTOR</span>
          </button>
        </form>

        <div className="space-y-3">
          {searchResults.map((res) => (
            <div
              key={res.id}
              className="p-4 rounded-lg bg-slate-950 border border-slate-800/80 hover:border-slate-700 transition-colors space-y-2"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-cyan-400 font-bold">{res.id}</span>
                <div className="flex items-center space-x-4">
                  <span className="text-slate-400">
                    Similarity: <strong className="text-emerald-400">{res.similarity}</strong>
                  </span>
                  <span className="text-slate-400">
                    Decay-Weighted: <strong className="text-indigo-400">{res.decayScore}</strong>
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate-300 font-sans leading-relaxed">{res.content}</p>
              <div>
                <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Vector Embedding Sample (768-dim preview)</span>
                <div className="flex gap-1 overflow-x-auto py-1">
                  {res.embeddingSample.map((val, i) => (
                    <span key={i} className="px-1.5 py-0.5 rounded bg-slate-900 text-[10px] text-cyan-300 border border-slate-800">
                      {val.toFixed(3)}
                    </span>
                  ))}
                  <span className="text-[10px] text-slate-500 self-center">... [760 dimensions]</span>
                </div>
              </div>
            </div>
          ))}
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
                onClick={() => setSelectedTierDetail(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Architecture Overview</span>
                <p className="text-xs text-slate-300 font-sans">{selectedTierDetail.desc}</p>
              </div>

              <div>
                <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Live Records Tally</span>
                <div className="text-lg font-bold text-cyan-400">{selectedTierDetail.recordsCount.toLocaleString()} items indexed</div>
              </div>

              <div>
                <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Synaptic & Storage Schema Details</span>
                <pre className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-300 overflow-x-auto max-h-48">
                  {JSON.stringify(selectedTierDetail.details, null, 2)}
                </pre>
              </div>
            </div>

            <div className="p-4 bg-slate-950 border-t border-slate-800 flex justify-end">
              <button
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
