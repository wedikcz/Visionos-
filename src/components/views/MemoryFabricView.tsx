/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - 7-Tier Cognitive Memory Fabric View
 * Live inspection of volatile scratchpads, pgvector semantic search,
 * Redis telemetry streams, and immutable cold storage manifests.
 */

import React, { useState } from 'react';
import { Database, Search, Layers, HardDrive, Key, FileText, CheckCircle2 } from 'lucide-react';
import { MemoryTier } from '../../types/domain';

export const MemoryFabricView: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('failover circuit breaker');
  const [searchResults, setSearchResults] = useState([
    {
      id: 'mem-vec-019',
      content: 'Standard Operating Procedure for automatic cloud-to-local failover when upstream LLMs experience consecutive 429 or 503 HTTP errors.',
      similarity: 0.942,
      tier: 'TIER_4_SEMANTIC_VECTOR',
      decayScore: 0.915,
    },
    {
      id: 'mem-vec-024',
      content: 'Neo4j Cypher APOC subgraph neighborhood extraction pattern for active task dependency graphs.',
      similarity: 0.812,
      tier: 'TIER_4_SEMANTIC_VECTOR',
      decayScore: 0.784,
    },
  ]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    // Simulated pgvector search with decay weighting
    setSearchResults([
      {
        id: `mem-vec-${Date.now().toString().slice(-3)}`,
        content: `Semantic match retrieved for: "${searchQuery}" utilizing Google text-embedding-004 HNSW index in PostgreSQL.`,
        similarity: 0.925,
        tier: 'TIER_4_SEMANTIC_VECTOR',
        decayScore: 0.898,
      },
      ...searchResults,
    ]);
  };

  const tiers = [
    { tier: 'Tier 1: Working Memory', tech: 'Redis Hash (TTL 7200s)', desc: 'Volatile scratchpad & active hypothesis buffers.' },
    { tier: 'Tier 2: Sensory Telemetry', tech: 'Redis Streams (MAXLEN 50k)', desc: 'High-frequency metric events and agent heartbeats.' },
    { tier: 'Tier 3: Episodic Memory', tech: 'PostgreSQL Relational', desc: 'Turn-by-turn prompts, tool calls, results, and tokens.' },
    { tier: 'Tier 4: Semantic Vector', tech: 'PostgreSQL pgvector (HNSW)', desc: '768-dim embeddings with Ebbinghaus decay ranking.' },
    { tier: 'Tier 5: Procedural Memory', tech: 'PostgreSQL JSONB SOPs', desc: 'Versioned executable workflows & validation schemas.' },
    { tier: 'Tier 6: Relational Graph', tech: 'Neo4j Property Graph', desc: 'Topological dependency links & APOC subgraphs.' },
    { tier: 'Tier 7: Cold Long-Term', tech: 'Immutable S3/Parquet', desc: 'Cryptographically sealed multi-year audit logs.' },
  ];

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto overflow-y-auto font-mono">
      <div className="flex items-center justify-between pb-4 border-b border-slate-800">
        <div>
          <h1 className="text-lg font-bold text-white uppercase tracking-wider flex items-center space-x-2">
            <Database className="w-5 h-5 text-indigo-400" />
            <span>7-Tier Cognitive Memory Fabric</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1 font-sans">
            Seamless memory hierarchy bridging sub-millisecond Redis state to pgvector embeddings and cold archives.
          </p>
        </div>
        <span className="text-xs px-3 py-1 rounded bg-slate-900 border border-slate-800 text-cyan-300">
          PGVECTOR HNSW INDEX ACTIVE
        </span>
      </div>

      {/* 7 Tiers Architecture Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {tiers.map((t, idx) => (
          <div
            key={t.tier}
            className="p-4 rounded-xl bg-slate-900/40 border border-slate-800 backdrop-blur-sm flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between text-[10px] text-cyan-400 font-bold mb-1">
                <span>{`LEVEL 0${idx + 1}`}</span>
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
              </div>
              <h3 className="text-xs font-bold text-white mb-1">{t.tier}</h3>
              <p className="text-[11px] text-slate-400 mb-2">{t.tech}</p>
              <p className="text-[10px] text-slate-500">{t.desc}</p>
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
              className="p-3.5 rounded-lg bg-slate-950 border border-slate-800/80 hover:border-slate-700 transition-colors"
            >
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="text-cyan-400 font-bold">{res.id}</span>
                <div className="flex items-center space-x-3">
                  <span className="text-slate-400">
                    Similarity: <strong className="text-emerald-400">{res.similarity}</strong>
                  </span>
                  <span className="text-slate-400">
                    Decay-Weighted: <strong className="text-indigo-400">{res.decayScore}</strong>
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate-300 font-sans leading-relaxed">{res.content}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
