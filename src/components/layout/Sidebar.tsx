/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - Sidebar Navigation
 * Cybernetic sidebar with view switcher, active agent monitoring, and system metrics.
 */

import React from 'react';
import {
  LayoutDashboard,
  Network,
  Users,
  Database,
  ShieldCheck,
  Activity,
  Terminal,
  CircleDot,
  Eye,
} from 'lucide-react';
import {
  useVisionOSStore,
  ActiveView,
  selectPendingApprovalsCount,
} from '../../store/visionosStore';
import { AgentStatus } from '../../types/domain';

interface NavItem {
  id: ActiveView;
  label: string;
  icon: React.ElementType;
  badge?: string;
}

export const Sidebar: React.FC = () => {
  const activeView = useVisionOSStore((s) => s.activeView);
  const setActiveView = useVisionOSStore((s) => s.setActiveView);
  const agents = useVisionOSStore((s) => s.agents);
  const pendingCount = useVisionOSStore(selectPendingApprovalsCount);

  const navItems: NavItem[] = [
    { id: 'command_deck', label: 'Command Deck', icon: LayoutDashboard },
    { id: 'graph_explorer', label: 'Graph Explorer', icon: Network },
    { id: 'agent_swarms', label: 'Swarm Matrix', icon: Users, badge: `${agents.length}` },
    { id: 'memory_fabric', label: '7-Tier Memory', icon: Database },
    {
      id: 'audit_ledger',
      label: 'Audit & HITL',
      icon: ShieldCheck,
      badge: pendingCount > 0 ? `${pendingCount}` : undefined,
    },
    { id: 'system_health', label: 'Live Telemetry', icon: Activity },
    { id: 'spatial_vision', label: 'Spatial RLVision', icon: Eye, badge: 'AR/VR' },
  ];

  const getStatusColor = (status: AgentStatus) => {
    switch (status) {
      case AgentStatus.EXECUTING:
        return 'bg-emerald-400 animate-pulse';
      case AgentStatus.PLANNING:
        return 'bg-cyan-400';
      case AgentStatus.DELEGATING:
        return 'bg-indigo-400';
      case AgentStatus.AWAITING_APPROVAL:
        return 'bg-amber-400 animate-pulse';
      case AgentStatus.ERROR:
        return 'bg-rose-500';
      default:
        return 'bg-slate-500';
    }
  };

  return (
    <aside className="w-64 border-r border-slate-800 bg-slate-950 flex flex-col justify-between shrink-0 select-none">
      {/* Navigation Links */}
      <div className="p-4 space-y-6">
        <div>
          <div className="px-3 mb-2 text-[10px] font-mono uppercase tracking-wider text-slate-500 font-bold">
            Executive Operations
          </div>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveView(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-cyan-950/60 to-indigo-950/60 text-cyan-300 border border-cyan-800/50 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
                  }`}
                >
                  <div className="flex items-center space-x-2.5">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-cyan-400' : 'text-slate-500'}`} />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                        item.id === 'audit_ledger' && pendingCount > 0
                          ? 'bg-amber-500 text-slate-950 animate-pulse'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Live Swarm Monitor Quick Widget */}
        <div>
          <div className="px-3 mb-2 text-[10px] font-mono uppercase tracking-wider text-slate-500 font-bold flex items-center justify-between">
            <span>Swarm Roster</span>
            <span className="text-[9px] text-emerald-400 flex items-center space-x-1">
              <CircleDot className="w-2.5 h-2.5 animate-ping" />
              <span>ACTIVE</span>
            </span>
          </div>
          <div className="space-y-1.5 px-1">
            {agents.map((agent) => (
              <div
                key={agent.id}
                className="p-2 rounded bg-slate-900/40 border border-slate-800/60 hover:border-slate-700 transition-colors"
              >
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <div className="flex items-center space-x-1.5 truncate max-w-[130px]">
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${getStatusColor(agent.status)}`} />
                    <span className="text-slate-200 truncate">{agent.name}</span>
                  </div>
                  <span className="text-[9px] uppercase px-1 rounded bg-slate-800 text-slate-400">
                    {agent.status}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[9px] text-slate-500 font-mono">
                  <span>{agent.modelAssigned.split('-')[0]}</span>
                  <span>{Math.round(agent.tokensProcessedTotal / 1000)}k tok</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer Info */}
      <div className="p-4 border-t border-slate-900 bg-slate-950/60 font-mono text-[10px] text-slate-500 space-y-1">
        <div className="flex items-center justify-between">
          <span>HOST RUNTIME:</span>
          <span className="text-slate-400">EXPRESS + TS + WS</span>
        </div>
        <div className="flex items-center justify-between">
          <span>GATEWAY:</span>
          <span className="text-cyan-400">GEMINI / OLLAMA</span>
        </div>
        <div className="flex items-center justify-between text-[9px] text-slate-600 pt-1">
          <span>PERSISTENCE</span>
          <span className="text-emerald-500 font-bold">LOCAL + JSON SYNC</span>
        </div>
      </div>
    </aside>
  );
};
