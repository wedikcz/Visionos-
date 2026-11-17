/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - Live Agent Telemetry Console
 * High-resolution streaming terminal, token velocity telemetry,
 * latency percentiles, and circuit breaker trip/reset overrides.
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Terminal,
  Activity,
  Zap,
  Cpu,
  AlertTriangle,
  Play,
  Square,
  ShieldAlert,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { useVisionOSStore } from '../../store/visionosStore';

interface TelemetryLogEntry {
  id: string;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'SECURITY' | 'METRIC' | 'DELEGATION';
  agent: string;
  message: string;
  data?: Record<string, unknown>;
}

export const LiveTelemetryConsole: React.FC = () => {
  const { latestTelemetry, telemetryHistory, agents } = useVisionOSStore();

  const [filterLevel, setFilterLevel] = useState<string>('ALL');
  const [circuitTripped, setCircuitTripped] = useState<boolean>(false);
  const [logs, setLogs] = useState<TelemetryLogEntry[]>([
    {
      id: 'log-1',
      timestamp: '20:25:01',
      level: 'INFO',
      agent: 'EXECUTIVE_ORCHESTRATOR',
      message: 'LangGraph StateGraph initialized with memory checkpointer.',
    },
    {
      id: 'log-2',
      timestamp: '20:25:04',
      level: 'METRIC',
      agent: 'DEVOPS_ENGINEER',
      message: 'Redis stream visionos:stream:telemetry:sensory depth: 142 items.',
    },
    {
      id: 'log-3',
      timestamp: '20:25:08',
      level: 'SECURITY',
      agent: 'LEAD_SECURITY_OFFICER',
      message: 'Zero-trust verification check passed for tool execution request.',
    },
    {
      id: 'log-4',
      timestamp: '20:25:12',
      level: 'DELEGATION',
      agent: 'CHIEF_SYSTEMS_ARCHITECT',
      message: 'Task task-sec-401 delegated with clearance SOVEREIGN_TOP_SECRET.',
    },
  ]);

  const logContainerRef = useRef<HTMLDivElement>(null);

  // Simulate incoming live telemetry stream events
  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date().toLocaleTimeString();
      const randomAgent = agents[Math.floor(Math.random() * agents.length)];
      const levels: TelemetryLogEntry['level'][] = ['INFO', 'METRIC', 'DELEGATION', 'SECURITY'];
      const randomLevel = levels[Math.floor(Math.random() * levels.length)];

      const messages = [
        `Context window allocated: ${Math.floor(Math.random() * 500 + 100)} tokens.`,
        `Tool 'semantic_vector_search' completed in ${Math.floor(Math.random() * 40 + 8)}ms.`,
        `Sensory telemetry tick broadcast to room 'telemetry'.`,
        `Audit hash verified: 0x${Math.random().toString(16).slice(2, 10)}...`,
        `Ebbinghaus retention decay computed for active memories.`,
      ];

      const newEntry: TelemetryLogEntry = {
        id: `log-${Date.now().toString().slice(-5)}`,
        timestamp: now,
        level: randomLevel,
        agent: randomAgent ? randomAgent.role : 'SYSTEM',
        message: messages[Math.floor(Math.random() * messages.length)],
      };

      setLogs((prev) => [...prev.slice(-49), newEntry]);
    }, 2500);

    return () => clearInterval(interval);
  }, [agents]);

  // Auto-scroll terminal
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);

  const toggleCircuitBreaker = () => {
    setCircuitTripped((prev) => !prev);
  };

  const clearLogs = () => {
    setLogs([]);
  };

  const filteredLogs = logs.filter(
    (l) => filterLevel === 'ALL' || l.level === filterLevel
  );

  const getLevelColor = (level: TelemetryLogEntry['level']) => {
    switch (level) {
      case 'SECURITY':
        return 'text-amber-400 font-bold';
      case 'WARN':
        return 'text-rose-400 font-bold';
      case 'METRIC':
        return 'text-emerald-400';
      case 'DELEGATION':
        return 'text-cyan-400';
      default:
        return 'text-slate-300';
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto overflow-y-auto font-mono">
      {/* Console Header */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-800">
        <div>
          <h1 className="text-lg font-bold text-white uppercase tracking-wider flex items-center space-x-2">
            <Terminal className="w-5 h-5 text-cyan-400" />
            <span>Live Agent Telemetry Console</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1 font-sans">
            Real-time sensory event stream, token velocity telemetry, and circuit breaker governance.
          </p>
        </div>

        {/* Circuit Breaker Manual Override */}
        <div className="flex items-center space-x-3">
          <button
            onClick={toggleCircuitBreaker}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer ${
              circuitTripped
                ? 'bg-rose-600 hover:bg-rose-500 text-white animate-pulse shadow-lg shadow-rose-600/30'
                : 'bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-slate-700'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{circuitTripped ? 'OVERRIDE: LOCAL OLLAMA FORCED' : 'TRIP CIRCUIT BREAKER'}</span>
          </button>
        </div>
      </div>

      {/* Latency Percentile Benchmarks */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800">
          <span className="text-[10px] text-slate-500 uppercase block mb-1">Latency P50</span>
          <div className="text-2xl font-black text-white">42.5 <span className="text-xs text-slate-400">ms</span></div>
          <span className="text-[10px] text-emerald-400">Optimal Sub-50ms</span>
        </div>
        <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800">
          <span className="text-[10px] text-slate-500 uppercase block mb-1">Latency P90</span>
          <div className="text-2xl font-black text-white">88.2 <span className="text-xs text-slate-400">ms</span></div>
          <span className="text-[10px] text-emerald-400">Within Threshold</span>
        </div>
        <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800">
          <span className="text-[10px] text-slate-500 uppercase block mb-1">Latency P99</span>
          <div className="text-2xl font-black text-white">142.0 <span className="text-xs text-slate-400">ms</span></div>
          <span className="text-[10px] text-cyan-400">&lt; 150ms SLA Guarantee</span>
        </div>
        <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800">
          <span className="text-[10px] text-slate-500 uppercase block mb-1">Current Token Burn</span>
          <div className="text-2xl font-black text-amber-400">{latestTelemetry.inFlightTokens} <span className="text-xs text-slate-400">t/s</span></div>
          <span className="text-[10px] text-slate-400">LiteLLM Hybrid Gateway</span>
        </div>
      </div>

      {/* Streaming Terminal */}
      <div className="rounded-xl bg-slate-950 border border-slate-800 overflow-hidden shadow-2xl flex flex-col h-[460px]">
        {/* Terminal Header */}
        <div className="px-4 py-2.5 bg-slate-900/80 border-b border-slate-800 flex items-center justify-between text-xs">
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
            <span className="text-slate-400 ml-2">visionos://telemetry/stream</span>
          </div>

          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-1.5 text-[11px]">
              <span className="text-slate-500">LEVEL:</span>
              <select
                value={filterLevel}
                onChange={(e) => setFilterLevel(e.target.value)}
                className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300 focus:outline-none"
              >
                <option value="ALL">ALL LEVELS</option>
                <option value="INFO">INFO</option>
                <option value="METRIC">METRIC</option>
                <option value="SECURITY">SECURITY</option>
                <option value="DELEGATION">DELEGATION</option>
              </select>
            </div>

            <button
              onClick={clearLogs}
              className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              title="Clear Terminal Output"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Terminal Output Body */}
        <div
          ref={logContainerRef}
          className="p-4 flex-1 overflow-y-auto space-y-1.5 text-xs text-slate-300 font-mono select-text"
        >
          {filteredLogs.map((log) => (
            <div key={log.id} className="flex items-start space-x-3 leading-relaxed hover:bg-slate-900/40 px-1 py-0.5 rounded">
              <span className="text-slate-500 shrink-0 select-none">[{log.timestamp}]</span>
              <span className={`shrink-0 w-24 uppercase font-bold ${getLevelColor(log.level)}`}>
                [{log.level}]
              </span>
              <span className="text-cyan-400 shrink-0 font-medium">
                {log.agent}:
              </span>
              <span className="text-slate-200">{log.message}</span>
            </div>
          ))}
        </div>

        {/* Terminal Footer Prompt */}
        <div className="px-4 py-2 bg-slate-900/60 border-t border-slate-800 text-[11px] text-slate-500 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>STREAMING (Redis Streams Consumer grp_telemetry_aggregator active)</span>
          </div>
          <span>Buffer: {logs.length} / 50 records</span>
        </div>
      </div>
    </div>
  );
};
