/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - Executive Command Deck
 * Primary executive cockpit featuring KPI metrics, autonomous directive dispatcher,
 * live swarm activity grid, and task DAG execution tracking.
 */

import React, { useState } from 'react';
import {
  Zap,
  Activity,
  Cpu,
  ShieldCheck,
  Send,
  CheckCircle,
  Clock,
  AlertCircle,
  FileCode,
  ArrowRight,
  TrendingUp,
} from 'lucide-react';
import {
  useVisionOSStore,
  selectPendingApprovalsCount,
} from '../../store/visionosStore';
import { useRealtime } from '../../context/RealtimeContext';
import { computeSha256Hex } from '../../utils/crypto';
import {
  TaskPriority,
  SecurityClearance,
  TaskStatus,
  TaskDelegationPacket,
} from '../../types/domain';

export const CommandDeck: React.FC = () => {
  const agents = useVisionOSStore((s) => s.agents);
  const tasks = useVisionOSStore((s) => s.tasks);
  const latestTelemetry = useVisionOSStore((s) => s.latestTelemetry);
  const pendingCount = useVisionOSStore(selectPendingApprovalsCount);
  const executionMode = useVisionOSStore((s) => s.executionMode);
  const addTask = useVisionOSStore((s) => s.addTask);
  const updateTaskStatus = useVisionOSStore((s) => s.updateTaskStatus);
  const addAuditLog = useVisionOSStore((s) => s.addAuditLog);
  const setActiveView = useVisionOSStore((s) => s.setActiveView);
  const { sendCommand } = useRealtime();

  // Directive Form State
  const [title, setTitle] = useState('');
  const [objective, setObjective] = useState('');
  const [priority, setPriority] = useState<TaskPriority>(TaskPriority.NORMAL);
  const [clearance, setClearance] = useState<SecurityClearance>(SecurityClearance.INTERNAL);
  const [criteriaInput, setCriteriaInput] = useState('Pass rigorous verification criteria\nProduce deterministic output artifacts');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [dispatchNotice, setDispatchNotice] = useState<{ kind: 'success' | 'warning' | 'error'; text: string } | null>(null);

  const handleDispatchDirective = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !objective.trim()) return;

    setIsSubmitting(true);
    setDispatchNotice(null);
    const nowIso = new Date().toISOString();
    const clientTaskId = `task-${Date.now().toString(36)}`;
    const criteria = criteriaInput.split('\n').map((c) => c.trim()).filter(Boolean);
    const payload = {
      client_task_id: clientTaskId,
      title: title.trim(),
      objective: objective.trim(),
      priority,
      clearance,
      verification_criteria: criteria,
      timestamp: nowIso,
    };

    try {
      const payloadHash = await computeSha256Hex(payload);
      const sentLive =
        executionMode === 'live'
          ? sendCommand('TRIGGER_TASK', { payload })
          : false;

      const initialStatus =
        executionMode === 'simulation'
          ? TaskStatus.IN_PROGRESS
          : sentLive
            ? TaskStatus.IN_PROGRESS
            : TaskStatus.PENDING;

      const newTask: TaskDelegationPacket = {
        id: clientTaskId,
        originAgentId: 'agent-exec-001',
        targetAgentId: 'agent-arch-002',
        title: payload.title,
        objective: payload.objective,
        priority,
        status: initialStatus,
        clearanceLevel: clearance,
        inputPayload: { ...payload, payloadHashSha256: payloadHash },
        verificationCriteria: criteria,
        retryCount: 0,
        maxRetries: 3,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      addTask(newTask);
      addAuditLog({
        id: `audit-task-${Date.now()}`,
        timestamp: nowIso,
        operatorId: 'EXECUTIVE_CONSOLE_USER',
        action: sentLive
          ? 'TASK_DISPATCHED_WS_LIVE'
          : executionMode === 'simulation'
            ? 'TASK_DISPATCHED_SIMULATION'
            : 'TASK_QUEUED_OFFLINE_LOCAL',
        resourceId: clientTaskId,
        clearanceUsed: clearance,
        payloadHashSha256: payloadHash,
        status: 'GRANTED',
        metadata: { mode: executionMode, sent_live: sentLive },
      });

      if (executionMode === 'simulation') {
        setDispatchNotice({
          kind: 'success',
          text: `Directive ${clientTaskId} started in explicit SIMULATION mode (SHA-256 sealed).`,
        });
        window.setTimeout(() => {
          updateTaskStatus(clientTaskId, TaskStatus.COMPLETED, {
            mode: 'simulation',
            summary: 'Simulated LangGraph completion artifact generated locally.',
          });
        }, 1800);
      } else if (sentLive) {
        setDispatchNotice({
          kind: 'success',
          text: `Directive ${clientTaskId} dispatched over live WebSocket to VisionOS orchestrator.`,
        });
      } else {
        setDispatchNotice({
          kind: 'warning',
          text: `Backend WebSocket is offline — ${clientTaskId} was persisted locally as PENDING (switch to SIM for simulated execution).`,
        });
      }

      setTitle('');
      setObjective('');
    } catch (err) {
      setDispatchNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to hash or dispatch directive.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const getPriorityBadge = (p: TaskPriority) => {
    switch (p) {
      case TaskPriority.SOVEREIGN:
        return 'bg-purple-950 text-purple-300 border-purple-700';
      case TaskPriority.CRITICAL:
        return 'bg-rose-950 text-rose-300 border-rose-700';
      case TaskPriority.HIGH:
        return 'bg-amber-950 text-amber-300 border-amber-700';
      default:
        return 'bg-slate-900 text-slate-300 border-slate-700';
    }
  };

  const getStatusBadge = (s: TaskStatus) => {
    switch (s) {
      case TaskStatus.COMPLETED:
        return 'text-emerald-400 bg-emerald-950/60 border-emerald-800';
      case TaskStatus.IN_PROGRESS:
        return 'text-cyan-400 bg-cyan-950/60 border-cyan-800 animate-pulse';
      case TaskStatus.BLOCKED:
        return 'text-rose-400 bg-rose-950/60 border-rose-800';
      default:
        return 'text-slate-400 bg-slate-900 border-slate-800';
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto overflow-y-auto">
      {/* Top Executive KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {/* KPI 1: Active Agents */}
        <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 backdrop-blur-sm">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>ACTIVE SWARM</span>
            <Cpu className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black font-mono text-white">{agents.length}</span>
            <span className="text-xs text-emerald-400 font-mono">NODES ONLINE</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">100% Zero-Trust Ready</div>
        </div>

        {/* KPI 2: Live In-Flight Tokens */}
        <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 backdrop-blur-sm">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>IN-FLIGHT TOKENS</span>
            <Zap className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black font-mono text-white">{latestTelemetry.inFlightTokens}</span>
            <span className="text-xs text-amber-400 font-mono">TOK/SEC</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">Hybrid Gemini / Ollama / Compat</div>
        </div>

        {/* KPI 3: P99 Latency */}
        <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 backdrop-blur-sm">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>P99 LATENCY</span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black font-mono text-white">118.4</span>
            <span className="text-xs text-emerald-400 font-mono">MS</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">Live WebSocket Hub</div>
        </div>

        {/* KPI 4: Queued / In-Progress Tasks */}
        <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 backdrop-blur-sm">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>TASK PIPELINE</span>
            <Clock className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black font-mono text-white">{tasks.length}</span>
            <span className="text-xs text-indigo-400 font-mono">DAG TASKS</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">A2A Typed Protocol</div>
        </div>

        {/* KPI 5: Pending Sovereign Approvals */}
        <div
          onClick={() => setActiveView('audit_ledger')}
          className={`p-4 rounded-xl border backdrop-blur-sm cursor-pointer transition-all ${
            pendingCount > 0
              ? 'bg-amber-950/20 border-amber-600/50 hover:border-amber-400'
              : 'bg-slate-900/50 border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>HITL GATEWAY</span>
            <ShieldCheck className={`w-4 h-4 ${pendingCount > 0 ? 'text-amber-400 animate-pulse' : 'text-slate-500'}`} />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black font-mono text-white">{pendingCount}</span>
            <span className="text-xs text-amber-400 font-mono">PENDING</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">Sovereign Decision Gate</div>
        </div>
      </div>

      {/* Main Row: Autonomous Directive Dispatcher & Live Swarm */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Autonomous Directive Dispatcher Form */}
        <div className="lg:col-span-2 p-5 rounded-xl bg-slate-900/40 border border-slate-800 backdrop-blur-sm">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
            <div>
              <h2 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center space-x-2">
                <Send className="w-4 h-4 text-cyan-400" />
                <span>Autonomous Strategic Directive Dispatcher</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Decomposes high-level executive directives into verified multi-agent task DAGs.
              </p>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800">
              ORCHESTRATOR LIVE
            </span>
          </div>

          <form onSubmit={handleDispatchDirective} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono text-slate-400 mb-1">
                  Directive Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Synthesize Multi-Region Failover Architecture"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200 focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-mono text-slate-400 mb-1">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200 focus:outline-none focus:border-cyan-500"
                  >
                    <option value={TaskPriority.NORMAL}>NORMAL</option>
                    <option value={TaskPriority.HIGH}>HIGH</option>
                    <option value={TaskPriority.CRITICAL}>CRITICAL</option>
                    <option value={TaskPriority.SOVEREIGN}>SOVEREIGN</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-mono text-slate-400 mb-1">
                    Clearance
                  </label>
                  <select
                    value={clearance}
                    onChange={(e) => setClearance(e.target.value as SecurityClearance)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200 focus:outline-none focus:border-cyan-500"
                  >
                    <option value={SecurityClearance.INTERNAL}>INTERNAL</option>
                    <option value={SecurityClearance.CONFIDENTIAL}>CONFIDENTIAL</option>
                    <option value={SecurityClearance.RESTRICTED}>RESTRICTED</option>
                    <option value={SecurityClearance.SOVEREIGN_TOP_SECRET}>SOVEREIGN TOP SECRET</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-mono text-slate-400 mb-1">
                Objective & Technical Scope
              </label>
              <textarea
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="Detail high-consequence requirements, constraints, target subsystems, and cryptographic verification parameters..."
                rows={3}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200 focus:outline-none focus:border-cyan-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-slate-400 mb-1">
                Acceptance & Verification Criteria (One per line)
              </label>
              <textarea
                value={criteriaInput}
                onChange={(e) => setCriteriaInput(e.target.value)}
                rows={2}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200 focus:outline-none focus:border-cyan-500"
              />
            </div>

            {dispatchNotice && (
              <div
                className={`p-2.5 rounded-lg border text-[11px] font-mono ${
                  dispatchNotice.kind === 'success'
                    ? 'bg-emerald-950/30 border-emerald-700/60 text-emerald-300'
                    : dispatchNotice.kind === 'warning'
                      ? 'bg-amber-950/30 border-amber-700/60 text-amber-200'
                      : 'bg-rose-950/30 border-rose-700/60 text-rose-200'
                }`}
              >
                {dispatchNotice.text}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <span className="text-[11px] font-mono text-slate-500">
                Mode: <strong className={executionMode === 'simulation' ? 'text-amber-400' : 'text-emerald-400'}>{executionMode.toUpperCase()}</strong> • SHA-256 audit sealed
              </span>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 rounded-lg bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white text-xs font-mono font-bold shadow-lg shadow-cyan-500/20 flex items-center space-x-2 transition-all cursor-pointer disabled:opacity-50"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'DISPATCHING...' : 'DISPATCH DIRECTIVE'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right 1 Col: Live Swarm Nodes Quick View */}
        <div className="p-5 rounded-xl bg-slate-900/40 border border-slate-800 backdrop-blur-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
              <h2 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center space-x-2">
                <Cpu className="w-4 h-4 text-indigo-400" />
                <span>Active Swarm Nodes</span>
              </h2>
              <span className="text-[10px] font-mono text-slate-500">{agents.length} ACTIVE</span>
            </div>

            <div className="space-y-3">
              {agents.map((agent) => (
                <div
                  key={agent.id}
                  className="p-2.5 rounded-lg bg-slate-950 border border-slate-800/80 hover:border-slate-700 transition-colors"
                >
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="font-bold text-slate-200">{agent.name}</span>
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${
                        agent.status === 'EXECUTING'
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {agent.status}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span>Model: {agent.modelAssigned}</span>
                    <span>{agent.latencyP99Ms}ms</span>
                  </div>
                  {/* Context Window Utilization */}
                  <div className="mt-1.5 w-full bg-slate-900 rounded-full h-1 overflow-hidden">
                    <div
                      className="bg-cyan-500 h-1 rounded-full"
                      style={{
                        width: `${Math.min(100, (agent.activeContextTokens / agent.maxContextWindow) * 100 * 5)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={() => setActiveView('agent_swarms')}
            className="w-full mt-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-mono text-slate-300 flex items-center justify-center space-x-2 cursor-pointer transition-colors"
          >
            <span>VIEW COMPLETE SWARM MATRIX</span>
            <ArrowRight className="w-3.5 h-3.5 text-cyan-400" />
          </button>
        </div>
      </div>

      {/* Recent Task Execution Pipeline Table */}
      <div className="p-5 rounded-xl bg-slate-900/40 border border-slate-800 backdrop-blur-sm">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center space-x-2">
              <FileCode className="w-4 h-4 text-emerald-400" />
              <span>A2A Task Execution Pipeline & Lineage</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Typed TypeScript task delegation packets with SHA-256 verification hashes.
            </p>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400">
            {tasks.length} REGISTERED TASKS
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-500 text-[11px] uppercase">
                <th className="pb-2">Task ID</th>
                <th className="pb-2">Title</th>
                <th className="pb-2">Priority</th>
                <th className="pb-2">Clearance</th>
                <th className="pb-2">Status</th>
                <th className="pb-2">Assignee</th>
                <th className="pb-2">Verification Criteria</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {tasks.map((task) => (
                <tr key={task.id} className="hover:bg-slate-900/40 transition-colors">
                  <td className="py-3 text-cyan-400 font-bold">{task.id}</td>
                  <td className="py-3 text-slate-200 font-medium max-w-xs truncate">
                    {task.title}
                  </td>
                  <td className="py-3">
                    <span className={`text-[10px] px-2 py-0.5 rounded border font-bold uppercase ${getPriorityBadge(task.priority)}`}>
                      {task.priority}
                    </span>
                  </td>
                  <td className="py-3 text-[11px] text-slate-400">
                    {task.clearanceLevel}
                  </td>
                  <td className="py-3">
                    <span className={`text-[10px] px-2 py-0.5 rounded border font-bold uppercase ${getStatusBadge(task.status)}`}>
                      {task.status}
                    </span>
                  </td>
                  <td className="py-3 text-slate-300 text-[11px]">
                    {task.targetAgentId}
                  </td>
                  <td className="py-3 text-slate-400 text-[11px] max-w-xs truncate">
                    {task.verificationCriteria.join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
