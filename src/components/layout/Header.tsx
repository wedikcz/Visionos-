/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - Header Component
 * Cybernetic executive command banner with live telemetry status and sovereign clearance.
 */

import React, { useState } from 'react';
import {
  ShieldAlert,
  Activity,
  Cpu,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Radio,
  PowerOff,
  Search,
} from 'lucide-react';
import {
  useVisionOSStore,
  selectPendingApprovalsCount,
} from '../../store/visionosStore';

export const Header: React.FC = () => {
  const connectionState = useVisionOSStore((s) => s.connectionState);
  const executionMode = useVisionOSStore((s) => s.executionMode);
  const setExecutionMode = useVisionOSStore((s) => s.setExecutionMode);
  const pendingCount = useVisionOSStore(selectPendingApprovalsCount);
  const setActiveView = useVisionOSStore((s) => s.setActiveView);

  const [emergencyHalted, setEmergencyHalted] = useState(false);

  const toggleEmergencyHalt = () => {
    setEmergencyHalted((prev) => !prev);
  };

  const streamLabel =
    executionMode === 'simulation'
      ? 'SIMULATION MODE'
      : connectionState === 'connected'
        ? 'STREAM LINKED'
        : connectionState === 'connecting'
          ? 'CONNECTING WS...'
          : 'BACKEND OFFLINE';

  const streamIconColor =
    executionMode === 'simulation'
      ? 'text-amber-400'
      : connectionState === 'connected'
        ? 'text-emerald-400 animate-pulse'
        : connectionState === 'connecting'
          ? 'text-cyan-400 animate-pulse'
          : 'text-rose-400';

  return (
    <header className="h-16 border-b border-slate-800 bg-slate-950/80 backdrop-blur-md px-5 flex items-center justify-between gap-4 sticky top-0 z-40 select-none overflow-hidden">
      {/* Brand & Crest */}
      <div className="flex items-center space-x-3 shrink-0 min-w-0">
        <div className="flex items-center space-x-2.5 shrink-0">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-cyan-500 via-indigo-600 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/20 ring-1 ring-white/20 shrink-0">
            <Cpu className="w-5 h-5 text-white" />
          </div>
          <div className="shrink-0">
            <div className="flex items-center space-x-2 whitespace-nowrap">
              <span className="font-extrabold tracking-wider text-white text-base font-mono">
                VISIONOS <span className="text-cyan-400">PRIME</span>
              </span>
              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-indigo-950/80 text-indigo-300 border border-indigo-800/80 whitespace-nowrap shrink-0">
                v2.0-SOVEREIGN
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-sans whitespace-nowrap">Autonomous AI Executive Operating System</p>
          </div>
        </div>

        {/* Real-time Link Pulse */}
        <div className="hidden md:flex items-center space-x-2 px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800 whitespace-nowrap shrink-0">
          <Radio className={`w-3.5 h-3.5 shrink-0 ${streamIconColor}`} />
          <span className="text-[11px] font-mono uppercase text-slate-300">
            {streamLabel}
          </span>
        </div>

        {/* Dual Inference Mode Toggle */}
        <div
          className="hidden sm:flex items-center rounded-lg bg-slate-900 border border-slate-800 p-0.5 font-mono text-[10px] shrink-0 whitespace-nowrap"
          role="group"
          aria-label="Execution Mode Toggle"
        >
          <button
            type="button"
            onClick={() => setExecutionMode('live')}
            className={`px-2 py-1 rounded cursor-pointer font-bold transition-colors ${
              executionMode === 'live'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Use live Express / WebSocket backend"
          >
            LIVE
          </button>
          <button
            type="button"
            onClick={() => setExecutionMode('simulation')}
            className={`px-2 py-1 rounded cursor-pointer font-bold transition-colors ${
              executionMode === 'simulation'
                ? 'bg-amber-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Use explicit local simulation mode"
          >
            SIM
          </button>
        </div>
      </div>

      {/* Persistence & Gateway Health Pills */}
      <div className="hidden 2xl:flex items-center space-x-2 text-xs font-mono whitespace-nowrap shrink-0">
        <div className="flex items-center space-x-1.5 px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
          <span className={`w-1.5 h-1.5 rounded-full ${connectionState === 'connected' ? 'bg-emerald-400' : 'bg-slate-500'}`}></span>
          <span>EMBED-2</span>
        </div>
        <div className="flex items-center space-x-1.5 px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
          <span className={`w-1.5 h-1.5 rounded-full ${connectionState === 'connected' ? 'bg-emerald-400' : 'bg-slate-500'}`}></span>
          <span>WS HUB</span>
        </div>
        <div className="flex items-center space-x-1.5 px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
          <span>LOCAL SYNC</span>
        </div>
        <div className="flex items-center space-x-1.5 px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-cyan-300">
          <span className={`w-1.5 h-1.5 rounded-full ${executionMode === 'simulation' ? 'bg-amber-400' : connectionState === 'connected' ? 'bg-cyan-400' : 'bg-slate-500'}`}></span>
          <span>HYBRID VLM</span>
        </div>
      </div>

      {/* Sovereign Clearance Badge & Emergency Controls */}
      <div className="flex items-center space-x-2.5 shrink-0 whitespace-nowrap">
        {/* Quick Search Shortcut Trigger */}
        <button
          onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))}
          className="hidden sm:flex items-center space-x-2 px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-mono cursor-pointer transition-colors shrink-0 whitespace-nowrap"
          title="Global Omnisearch (Ctrl+K / Cmd+K)"
        >
          <Search className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>Omnisearch</span>
          <kbd className="px-1 py-0.2 rounded bg-slate-950 border border-slate-700 text-[10px] text-slate-400">Ctrl+K</kbd>
        </button>

        {/* Pending HITL Indicator */}
        {pendingCount > 0 && (
          <button
            onClick={() => setActiveView('audit_ledger')}
            className="flex items-center space-x-1.5 px-2.5 py-1 rounded bg-amber-500/10 border border-amber-500/40 text-amber-300 text-xs font-mono animate-bounce cursor-pointer shrink-0 whitespace-nowrap"
            title="Sovereign Approval Required"
          >
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{pendingCount} HITL PENDING</span>
          </button>
        )}

        {/* Clearance Level */}
        <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded bg-indigo-950/60 border border-indigo-700/50 text-indigo-300 text-xs font-mono shrink-0 whitespace-nowrap">
          <Lock className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
          <span className="hidden lg:inline">CLEARANCE:</span>
          <span className="font-bold text-white">SOVEREIGN</span>
        </div>

        {/* Sovereign Emergency Halt */}
        <button
          onClick={toggleEmergencyHalt}
          className={`px-3 py-1 rounded text-xs font-mono font-bold flex items-center space-x-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
            emergencyHalted
              ? 'bg-rose-600 text-white animate-pulse border border-rose-400'
              : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700'
          }`}
          title="Emergency Stop: Sovereign Swarm Halt"
        >
          <PowerOff className="w-3.5 h-3.5 shrink-0" />
          <span>{emergencyHalted ? 'SWARM HALTED' : 'SOVEREIGN HALT'}</span>
        </button>
      </div>
    </header>
  );
};
