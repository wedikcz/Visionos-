/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - Swarm Matrix View
 * Complete roster of autonomous agents, assigned models, clearance levels,
 * active context windows, and operational telemetry.
 */

import React from 'react';
import { Users, Cpu, Shield, Zap, Thermometer, Terminal, CheckCircle2 } from 'lucide-react';
import { useVisionOSStore } from '../../store/visionosStore';
import { AgentStatus } from '../../types/domain';

export const SwarmMatrixView: React.FC = () => {
  const { agents } = useVisionOSStore();

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto overflow-y-auto">
      <div className="flex items-center justify-between pb-4 border-b border-slate-800">
        <div>
          <h1 className="text-lg font-mono font-bold text-white uppercase tracking-wider flex items-center space-x-2">
            <Users className="w-5 h-5 text-cyan-400" />
            <span>Autonomous Swarm Matrix</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Specialized multi-agent nodes operating under sovereign decentralized governance.
          </p>
        </div>
        <span className="text-xs font-mono px-3 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300">
          5 ACTIVE AGENT CONTRACTS
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {agents.map((agent) => (
          <div
            key={agent.id}
            className="p-5 rounded-xl bg-slate-900/40 border border-slate-800 backdrop-blur-sm flex flex-col justify-between hover:border-slate-700 transition-all font-mono"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] text-cyan-400 font-bold uppercase tracking-wider">
                  {agent.role}
                </span>
                <span
                  className={`text-[9px] px-2 py-0.5 rounded font-bold uppercase ${
                    agent.status === AgentStatus.EXECUTING
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800 animate-pulse'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {agent.status}
                </span>
              </div>

              <h3 className="text-sm font-bold text-white mb-1">{agent.name}</h3>
              <p className="text-[11px] text-slate-400 mb-4">{agent.id}</p>

              <div className="space-y-2 p-3 rounded-lg bg-slate-950/80 border border-slate-800/80 text-xs mb-4">
                <div className="flex items-center justify-between text-slate-400 text-[11px]">
                  <span>Model Engine:</span>
                  <span className="text-white font-bold">{agent.modelAssigned}</span>
                </div>
                <div className="flex items-center justify-between text-slate-400 text-[11px]">
                  <span>Provider:</span>
                  <span className="text-cyan-400 font-bold">{agent.provider}</span>
                </div>
                <div className="flex items-center justify-between text-slate-400 text-[11px]">
                  <span>P99 Latency:</span>
                  <span className="text-emerald-400">{agent.latencyP99Ms} ms</span>
                </div>
                <div className="flex items-center justify-between text-slate-400 text-[11px]">
                  <span>Total Tokens:</span>
                  <span className="text-amber-400">{agent.tokensProcessedTotal.toLocaleString()}</span>
                </div>
              </div>

              {/* Capabilities */}
              <div>
                <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1.5">
                  Core Capabilities
                </span>
                <div className="space-y-1">
                  {agent.capabilities.map((cap) => (
                    <div
                      key={cap.name}
                      className="p-1.5 rounded bg-slate-950 border border-slate-800 text-[11px] flex items-center justify-between"
                    >
                      <span className="text-slate-300">{cap.name}</span>
                      <span className="text-[9px] text-indigo-400 uppercase">{cap.clearanceRequired}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-500">
              <span>Uptime: {Math.floor(agent.uptimeSeconds / 3600)}h</span>
              <span className="text-emerald-400 flex items-center space-x-1">
                <CheckCircle2 className="w-3 h-3" />
                <span>STANDBY READY</span>
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
