/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - Global Omnisearch Modal (Ctrl+K / Cmd+K)
 * Universal search query interface spanning 7-tier memory fabric,
 * cryptographic audit records, tasks, agents, and system telemetry.
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  Database,
  ShieldCheck,
  Cpu,
  Layers,
  ArrowRight,
  Activity,
  FileCode,
  X,
} from 'lucide-react';
import { useVisionOSStore, ActiveView } from '../../store/visionosStore';

interface SearchResultItem {
  id: string;
  category: 'MEMORY' | 'AUDIT' | 'AGENT' | 'TASK' | 'TELEMETRY';
  title: string;
  subtitle: string;
  targetView: ActiveView;
  badge?: string;
}

export const GlobalSearchModal: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const {
    agents,
    tasks,
    auditLogs,
    latestTelemetry,
    setActiveView,
  } = useVisionOSStore();

  // Listen for Ctrl+K or Cmd+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      } else if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  // Aggregate results across Memory, Audit, Agents, Tasks, Telemetry
  const results = useMemo((): SearchResultItem[] => {
    if (!query.trim()) return [];

    const q = query.toLowerCase();
    const items: SearchResultItem[] = [];

    // 1. Swarm Agents
    agents.forEach((agent) => {
      if (
        agent.name.toLowerCase().includes(q) ||
        agent.role.toLowerCase().includes(q) ||
        agent.modelAssigned.toLowerCase().includes(q)
      ) {
        items.push({
          id: agent.id,
          category: 'AGENT',
          title: agent.name,
          subtitle: `Model: ${agent.modelAssigned} | Status: ${agent.status} | Latency: ${agent.latencyP99Ms}ms`,
          targetView: 'agent_swarms',
          badge: agent.role,
        });
      }
    });

    // 2. Tasks
    tasks.forEach((task) => {
      if (
        task.title.toLowerCase().includes(q) ||
        task.objective.toLowerCase().includes(q) ||
        task.id.toLowerCase().includes(q)
      ) {
        items.push({
          id: task.id,
          category: 'TASK',
          title: task.title,
          subtitle: `Priority: ${task.priority} | Status: ${task.status} | Assignee: ${task.targetAgentId}`,
          targetView: 'command_deck',
          badge: task.priority,
        });
      }
    });

    // 3. Audit Logs
    auditLogs.forEach((log) => {
      if (
        log.action.toLowerCase().includes(q) ||
        log.operatorId.toLowerCase().includes(q) ||
        log.payloadHashSha256.toLowerCase().includes(q)
      ) {
        items.push({
          id: log.id,
          category: 'AUDIT',
          title: log.action,
          subtitle: `Operator: ${log.operatorId} | Clearance: ${log.clearanceUsed} | SHA-256: ${log.payloadHashSha256.slice(0, 16)}...`,
          targetView: 'audit_ledger',
          badge: log.status,
        });
      }
    });

    // 4. Memory Fabric Entries
    const memoryKeywords = [
      { key: 'vector', title: 'Tier 4: gemini-embedding-2 Vector Search', sub: 'Real 3072-dim cosine similarity with Ebbinghaus decay' },
      { key: 'failover', title: 'Tier 5: JSON Schema Contracts', sub: 'Reusable Summary, Invoice, UI Audit, and custom extraction schemas' },
      { key: 'local', title: 'Tier 1: Working Memory (localStorage)', sub: 'Persisted VLM studio sessions and prompt drafts' },
      { key: 'graph', title: 'Tier 6: Cytoscape Topology Graph', sub: 'Interactive agent, task, and dependency traversal' },
      { key: 'cold', title: 'Tier 7: SHA-256 Audit & JSON Sync', sub: 'Tamper-evident audit ledger and portable JSON bundles' },
    ];

    memoryKeywords.forEach((m, idx) => {
      if (m.key.includes(q) || m.title.toLowerCase().includes(q) || m.sub.toLowerCase().includes(q)) {
        items.push({
          id: `mem-${idx}`,
          category: 'MEMORY',
          title: m.title,
          subtitle: m.sub,
          targetView: 'memory_fabric',
          badge: 'MEMORY FABRIC',
        });
      }
    });

    // 5. System Telemetry
    if (
      q.includes('cpu') ||
      q.includes('ram') ||
      q.includes('memory') ||
      q.includes('latency') ||
      q.includes('token')
    ) {
      items.push({
        id: 'telemetry-live',
        category: 'TELEMETRY',
        title: 'Current Sensory Telemetry Metrics',
        subtitle: `CPU: ${latestTelemetry.cpuPercent.toFixed(1)}% | In-Flight: ${latestTelemetry.inFlightTokens} tok/s | Threads: ${latestTelemetry.activeThreads}`,
        targetView: 'system_health',
        badge: 'LIVE METRICS',
      });
    }

    return items;
  }, [query, agents, tasks, auditLogs, latestTelemetry]);

  const handleSelect = (item: SearchResultItem) => {
    setActiveView(item.targetView);
    setIsOpen(false);
  };

  const getCategoryIcon = (category: SearchResultItem['category']) => {
    switch (category) {
      case 'AGENT':
        return <Cpu className="w-4 h-4 text-cyan-400" />;
      case 'TASK':
        return <FileCode className="w-4 h-4 text-amber-400" />;
      case 'AUDIT':
        return <ShieldCheck className="w-4 h-4 text-emerald-400" />;
      case 'MEMORY':
        return <Database className="w-4 h-4 text-indigo-400" />;
      case 'TELEMETRY':
        return <Activity className="w-4 h-4 text-purple-400" />;
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-start justify-center pt-20 p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden font-mono text-xs">
        {/* Input Bar */}
        <div className="p-4 border-b border-slate-800 flex items-center space-x-3 bg-slate-950/60">
          <Search className="w-4 h-4 text-cyan-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Memory Fabric, Audit Logs, Swarm Agents, Tasks, Telemetry... (Press Esc to close)"
            className="flex-1 bg-transparent text-slate-100 placeholder-slate-500 focus:outline-none text-xs"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
            ESC
          </span>
        </div>

        {/* Results List */}
        <div className="max-h-96 overflow-y-auto divide-y divide-slate-800/60">
          {query.trim() === '' ? (
            <div className="p-6 text-center text-slate-500 text-xs">
              Type to search across the entire VisionOS Prime sovereign cognitive runtime.
              <div className="mt-3 flex justify-center space-x-3 text-[10px] text-slate-400">
                <span className="px-2 py-1 rounded bg-slate-950 border border-slate-800">vector search</span>
                <span className="px-2 py-1 rounded bg-slate-950 border border-slate-800">failover</span>
                <span className="px-2 py-1 rounded bg-slate-950 border border-slate-800">security</span>
                <span className="px-2 py-1 rounded bg-slate-950 border border-slate-800">latency</span>
              </div>
            </div>
          ) : results.length === 0 ? (
            <div className="p-6 text-center text-slate-500 text-xs">
              No matching records found for "{query}".
            </div>
          ) : (
            results.map((item) => (
              <div
                key={`${item.category}-${item.id}`}
                onClick={() => handleSelect(item)}
                className="p-3.5 hover:bg-slate-800/60 cursor-pointer flex items-center justify-between transition-colors group"
              >
                <div className="flex items-start space-x-3">
                  <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 shrink-0 mt-0.5">
                    {getCategoryIcon(item.category)}
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-white group-hover:text-cyan-300 transition-colors">
                        {item.title}
                      </span>
                      {item.badge && (
                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 border border-slate-700 font-bold uppercase">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5 font-sans">
                      {item.subtitle}
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-1 text-[11px] text-slate-500 group-hover:text-cyan-400 transition-colors">
                  <span>Open</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-950 border-t border-slate-800 text-[10px] text-slate-500 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span>Navigation:</span>
            <kbd className="px-1 rounded bg-slate-800 border border-slate-700 text-slate-300">Enter</kbd>
            <span>select</span>
            <kbd className="px-1 rounded bg-slate-800 border border-slate-700 text-slate-300">Esc</kbd>
            <span>close</span>
          </div>
          <span>Omnisearch v2.0-SOVEREIGN</span>
        </div>
      </div>
    </div>
  );
};
