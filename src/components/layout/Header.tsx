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
import { useVisionOSStore } from '../../store/visionosStore';

export const Header: React.FC = () => {
  const {
    isStreamConnected,
    systemHealth,
    pendingApprovals,
    setActiveView,
  } = useVisionOSStore();

  const [emergencyHalted, setEmergencyHalted] = useState(false);

  const toggleEmergencyHalt = () => {
    setEmergencyHalted((prev) => !prev);
  };

  return (
    <header className="h-16 border-b border-slate-800 bg-slate-950/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-40 select-none">
      {/* Brand & Crest */}
      <div className="flex items-center space-x-4">
        <div className="flex items-center space-x-2">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-cyan-500 via-indigo-600 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/20 ring-1 ring-white/20">
            <Cpu className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-extrabold tracking-wider text-white text-base font-mono">
                VISIONOS <span className="text-cyan-400">PRIME</span>
              </span>
              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-indigo-950/80 text-indigo-300 border border-indigo-800/80">
                v2.0-SOVEREIGN
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-sans">Autonomous AI Executive Operating System</p>
          </div>
        </div>

        {/* Real-time Link Pulse */}
        <div className="hidden md:flex items-center space-x-2 px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800">
          <Radio
            className={`w-3.5 h-3.5 ${
              isStreamConnected ? 'text-emerald-400 animate-pulse' : 'text-rose-400'
            }`}
          />
          <span className="text-[11px] font-mono uppercase text-slate-300">
            {isStreamConnected ? 'STREAM LINKED (150ms)' : 'STREAM DISCONNECTED'}
          </span>
        </div>
      </div>

      {/* Persistence & Gateway Health Pills */}
      <div className="hidden lg:flex items-center space-x-2 text-xs font-mono">
        <div className="flex items-center space-x-1.5 px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
          <span>PG+VECTOR</span>
        </div>
        <div className="flex items-center space-x-1.5 px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
          <span>NEO4J</span>
        </div>
        <div className="flex items-center space-x-1.5 px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
          <span>REDIS 7</span>
        </div>
        <div className="flex items-center space-x-1.5 px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-cyan-300">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
          <span>LITELLM</span>
        </div>
      </div>

      {/* Sovereign Clearance Badge & Emergency Controls */}
      <div className="flex items-center space-x-3">
        {/* Quick Search Shortcut Trigger */}
        <button
          onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))}
          className="hidden sm:flex items-center space-x-2 px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-mono cursor-pointer transition-colors"
          title="Global Omnisearch (Ctrl+K / Cmd+K)"
        >
          <Search className="w-3.5 h-3.5 text-cyan-400" />
          <span>Omnisearch</span>
          <kbd className="px-1 py-0.2 rounded bg-slate-950 border border-slate-700 text-[10px] text-slate-400">Ctrl+K</kbd>
        </button>

        {/* Pending HITL Indicator */}
        {pendingApprovals.length > 0 && (
          <button
            onClick={() => setActiveView('audit_ledger')}
            className="flex items-center space-x-1.5 px-3 py-1 rounded bg-amber-500/10 border border-amber-500/40 text-amber-300 text-xs font-mono animate-bounce cursor-pointer"
            title="Sovereign Approval Required"
          >
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <span>{pendingApprovals.length} HITL PENDING</span>
          </button>
        )}

        {/* Clearance Level */}
        <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded bg-indigo-950/60 border border-indigo-700/50 text-indigo-300 text-xs font-mono">
          <Lock className="w-3.5 h-3.5 text-indigo-400" />
          <span className="hidden sm:inline">CLEARANCE:</span>
          <span className="font-bold text-white">SOVEREIGN</span>
        </div>

        {/* Sovereign Emergency Halt */}
        <button
          onClick={toggleEmergencyHalt}
          className={`px-3 py-1 rounded text-xs font-mono font-bold flex items-center space-x-1.5 transition-colors cursor-pointer ${
            emergencyHalted
              ? 'bg-rose-600 text-white animate-pulse border border-rose-400'
              : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700'
          }`}
          title="Emergency Stop: Sovereign Swarm Halt"
        >
          <PowerOff className="w-3.5 h-3.5" />
          <span>{emergencyHalted ? 'SWARM HALTED' : 'SOVEREIGN HALT'}</span>
        </button>
      </div>
    </header>
  );
};
