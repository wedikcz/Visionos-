/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Interactive Swarm Matrix View
 * Edit agent names, providers, models, statuses, add/remove nodes, and run live health pings
 * against the real Gemini cloud gateway, local Ollama proxy, and OpenAI-compatible endpoints.
 */

import React, { useState } from 'react';
import {
  Users,
  Plus,
  Trash2,
  Pencil,
  Check,
  X,
  Activity,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { useVisionOSStore } from '../../store/visionosStore';
import { useVlmStore } from '../../store/vlmStore';
import {
  AgentNode,
  AgentRole,
  AgentStatus,
  ModelProvider,
  SecurityClearance,
} from '../../types/domain';

type PingState = { status: 'ok' | 'err'; latencyMs: number; message: string };

export const SwarmMatrixView: React.FC = () => {
  const agents = useVisionOSStore((s) => s.agents);
  const executionMode = useVisionOSStore((s) => s.executionMode);
  const addAgent = useVisionOSStore((s) => s.addAgent);
  const updateAgent = useVisionOSStore((s) => s.updateAgent);
  const deleteAgent = useVisionOSStore((s) => s.deleteAgent);
  const ollamaUrl = useVlmStore((s) => s.ollamaUrl);
  const openAiCompatUrl = useVlmStore((s) => s.openAiCompatUrl);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    modelAssigned: string;
    provider: ModelProvider;
    status: AgentStatus;
  }>({ name: '', modelAssigned: '', provider: ModelProvider.GEMINI, status: AgentStatus.IDLE });

  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newModel, setNewModel] = useState('gemini-helium');
  const [newProvider, setNewProvider] = useState<ModelProvider>(ModelProvider.GEMINI);
  const [newRole, setNewRole] = useState<AgentRole>(AgentRole.TACTICAL_RESEARCHER);

  const [pingMap, setPingMap] = useState<Record<string, PingState>>({});
  const [pingingIds, setPingingIds] = useState<Set<string>>(new Set());

  const startEdit = (agent: AgentNode) => {
    setEditingId(agent.id);
    setEditDraft({
      name: agent.name,
      modelAssigned: agent.modelAssigned,
      provider: agent.provider,
      status: agent.status,
    });
  };

  const saveEdit = (agentId: string) => {
    updateAgent(agentId, {
      name: editDraft.name.trim() || 'Unnamed Agent',
      modelAssigned: editDraft.modelAssigned.trim() || 'gemini-helium',
      provider: editDraft.provider,
      status: editDraft.status,
    });
    setEditingId(null);
  };

  const handleAddAgent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const now = new Date().toISOString();
    addAgent({
      id: `agent-custom-${Date.now().toString(36)}`,
      name: newName.trim(),
      role: newRole,
      status: AgentStatus.IDLE,
      modelAssigned: newModel.trim() || 'gemini-helium',
      provider: newProvider,
      temperature: 0.2,
      tokensProcessedTotal: 0,
      latencyP99Ms: 0,
      activeContextTokens: 0,
      maxContextWindow: newProvider === ModelProvider.GEMINI ? 1048576 : 131072,
      uptimeSeconds: 0,
      capabilities: [
        {
          name: 'custom_execution',
          description: `Configured runtime via ${newProvider}`,
          parametersSchema: {},
          requiresApproval: false,
          clearanceRequired: SecurityClearance.INTERNAL,
        },
      ],
      createdAt: now,
      updatedAt: now,
    });
    setNewName('');
    setShowAdd(false);
  };

  const pingAgent = async (agent: AgentNode) => {
    setPingingIds((prev) => new Set(prev).add(agent.id));
    const start = performance.now();
    try {
      if (executionMode === 'simulation') {
        const latencyMs = Math.round(12 + Math.random() * 28);
        updateAgent(agent.id, { latencyP99Ms: latencyMs });
        setPingMap((prev) => ({
          ...prev,
          [agent.id]: { status: 'ok', latencyMs, message: 'SIM ping ok' },
        }));
        return;
      }

      if (agent.provider === ModelProvider.OLLAMA_LOCAL) {
        const res = await apiClient.listOllamaModels(ollamaUrl);
        const latencyMs = Math.round(performance.now() - start);
        updateAgent(agent.id, { latencyP99Ms: latencyMs });
        setPingMap((prev) => ({
          ...prev,
          [agent.id]: {
            status: 'ok',
            latencyMs,
            message: `${res.models.length} model(s)`,
          },
        }));
      } else if (agent.provider === ModelProvider.OPENAI_COMPAT || agent.provider === ModelProvider.VLLM_LOCAL) {
        const res = await apiClient.listOpenAiCompatModels(openAiCompatUrl);
        const latencyMs = Math.round(performance.now() - start);
        updateAgent(agent.id, { latencyP99Ms: latencyMs });
        setPingMap((prev) => ({
          ...prev,
          [agent.id]: {
            status: 'ok',
            latencyMs,
            message: `${res.models.length} model(s)`,
          },
        }));
      } else {
        const res = await apiClient.getGatewayStatus();
        const latencyMs = Math.round(performance.now() - start);
        updateAgent(agent.id, { latencyP99Ms: latencyMs });
        const ready = String(res.status ?? '').toUpperCase() === 'ONLINE';
        setPingMap((prev) => ({
          ...prev,
          [agent.id]: {
            status: ready ? 'ok' : 'err',
            latencyMs,
            message: ready ? 'Gateway online' : String(res.status ?? 'Offline'),
          },
        }));
      }
    } catch (err) {
      const latencyMs = Math.round(performance.now() - start);
      setPingMap((prev) => ({
        ...prev,
        [agent.id]: {
          status: 'err',
          latencyMs,
          message: err instanceof Error ? err.message.slice(0, 48) : 'Unreachable',
        },
      }));
    } finally {
      setPingingIds((prev) => {
        const next = new Set(prev);
        next.delete(agent.id);
        return next;
      });
    }
  };

  const pingAll = async () => {
    await Promise.all(agents.map((a) => pingAgent(a)));
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto overflow-y-auto font-mono">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h1 className="text-lg font-bold text-white uppercase tracking-wider flex items-center space-x-2">
            <Users className="w-5 h-5 text-cyan-400" />
            <span>Autonomous Swarm Matrix</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1 font-sans">
            Edit agent models, switch routing providers, add nodes, and run live connectivity pings persisted in localStorage.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={pingAll}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-emerald-300 font-bold flex items-center space-x-1.5 cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Ping All</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((prev) => !prev)}
            className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold flex items-center space-x-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Agent</span>
          </button>
          <span className="text-[11px] px-2.5 py-1.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
            {agents.length} NODES
          </span>
        </div>
      </div>

      {/* Add Agent Form */}
      {showAdd && (
        <form
          onSubmit={handleAddAgent}
          className="p-4 rounded-xl bg-slate-900/70 border border-cyan-800/60 grid grid-cols-1 md:grid-cols-5 gap-3 text-xs"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
            placeholder="Agent name (e.g. PDF OCR Auditor)"
            className="md:col-span-2 px-3 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-200 focus:outline-none focus:border-cyan-500"
          />
          <select
            value={newProvider}
            onChange={(e) => setNewProvider(e.target.value as ModelProvider)}
            className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-200"
          >
            <option value={ModelProvider.GEMINI}>GEMINI</option>
            <option value={ModelProvider.OPENAI_COMPAT}>OPENAI_COMPAT</option>
            <option value={ModelProvider.OLLAMA_LOCAL}>OLLAMA_LOCAL</option>
          </select>
          <input
            type="text"
            value={newModel}
            onChange={(e) => setNewModel(e.target.value)}
            placeholder="Model ID"
            className="px-3 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-200"
          />
          <div className="flex items-center space-x-2">
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as AgentRole)}
              className="hidden"
            >
              <option value={AgentRole.TACTICAL_RESEARCHER}>Researcher</option>
            </select>
            <button
              type="submit"
              className="flex-1 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="p-1.5 rounded bg-slate-800 text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {agents.map((agent) => {
          const isEditing = editingId === agent.id;
          const ping = pingMap[agent.id];
          const isPinging = pingingIds.has(agent.id);

          return (
            <div
              key={agent.id}
              className="p-5 rounded-xl bg-slate-900/40 border border-slate-800 backdrop-blur-sm flex flex-col justify-between hover:border-slate-700 transition-all"
            >
              <div>
                <div className="flex items-center justify-between mb-3 gap-2">
                  <span className="text-[10px] text-cyan-400 font-bold uppercase tracking-wider truncate">
                    {agent.role}
                  </span>
                  <div className="flex items-center space-x-1.5 shrink-0">
                    <span
                      className={`text-[9px] px-2 py-0.5 rounded font-bold uppercase ${
                        agent.status === AgentStatus.EXECUTING
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800 animate-pulse'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {agent.status}
                    </span>
                    {!isEditing && (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(agent)}
                          className="p-1 rounded bg-slate-950 border border-slate-800 text-slate-400 hover:text-cyan-300 cursor-pointer"
                          title="Edit agent"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        {agents.length > 1 && (
                          <button
                            type="button"
                            onClick={() => deleteAgent(agent.id)}
                            className="p-1 rounded bg-slate-950 border border-slate-800 text-slate-400 hover:text-rose-400 cursor-pointer"
                            title="Delete agent"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {isEditing ? (
                  <div className="space-y-2 mb-4 text-xs">
                    <input
                      type="text"
                      value={editDraft.name}
                      onChange={(e) => setEditDraft((d) => ({ ...d, name: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-cyan-600 text-white"
                      aria-label="Agent name"
                    />
                    <input
                      type="text"
                      value={editDraft.modelAssigned}
                      onChange={(e) => setEditDraft((d) => ({ ...d, modelAssigned: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-200"
                      aria-label="Assigned model"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={editDraft.provider}
                        onChange={(e) =>
                          setEditDraft((d) => ({ ...d, provider: e.target.value as ModelProvider }))
                        }
                        className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 text-[11px]"
                      >
                        <option value={ModelProvider.GEMINI}>GEMINI</option>
                        <option value={ModelProvider.OPENAI_COMPAT}>OPENAI_COMPAT</option>
                        <option value={ModelProvider.OLLAMA_LOCAL}>OLLAMA_LOCAL</option>
                        <option value={ModelProvider.VLLM_LOCAL}>VLLM_LOCAL</option>
                      </select>
                      <select
                        value={editDraft.status}
                        onChange={(e) =>
                          setEditDraft((d) => ({ ...d, status: e.target.value as AgentStatus }))
                        }
                        className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 text-[11px]"
                      >
                        {Object.values(AgentStatus).map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex justify-end space-x-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-2.5 py-1 rounded bg-slate-800 text-slate-300 text-[10px] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(agent.id)}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold text-[10px] flex items-center space-x-1 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <h3 className="text-sm font-bold text-white mb-1">{agent.name}</h3>
                    <p className="text-[11px] text-slate-400 mb-4">{agent.id}</p>

                    <div className="space-y-2 p-3 rounded-lg bg-slate-950/80 border border-slate-800/80 text-xs mb-4">
                      <div className="flex items-center justify-between text-slate-400 text-[11px]">
                        <span>Model Engine:</span>
                        <span className="text-white font-bold truncate max-w-[165px]">
                          {agent.modelAssigned}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-slate-400 text-[11px]">
                        <span>Provider:</span>
                        <span className="text-cyan-400 font-bold">{agent.provider}</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-400 text-[11px]">
                        <span>Ping Latency:</span>
                        <span className="text-emerald-400">{agent.latencyP99Ms} ms</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-400 text-[11px]">
                        <span>Total Tokens:</span>
                        <span className="text-amber-400">
                          {agent.tokensProcessedTotal.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </>
                )}

                {/* Capabilities */}
                <div>
                  <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1.5">
                    Core Capabilities
                  </span>
                  <div className="space-y-1">
                    {agent.capabilities.map((cap) => (
                      <div
                        key={cap.name}
                        className="p-1.5 rounded bg-slate-950 border border-slate-800 text-[11px] flex items-center justify-between gap-2"
                      >
                        <span className="text-slate-300 truncate">{cap.name}</span>
                        <span className="text-[9px] text-indigo-400 uppercase shrink-0">
                          {cap.clearanceRequired}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[10px]">
                <button
                  type="button"
                  disabled={isPinging}
                  onClick={() => pingAgent(agent)}
                  className="px-2.5 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 text-cyan-300 font-bold flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${isPinging ? 'animate-spin' : ''}`} />
                  <span>{isPinging ? 'Pinging...' : 'Live Ping'}</span>
                </button>

                {ping ? (
                  <span
                    className={`flex items-center space-x-1 truncate ${
                      ping.status === 'ok' ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                    title={ping.message}
                  >
                    {ping.status === 'ok' ? (
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                    )}
                    <span className="truncate">{ping.message}</span>
                  </span>
                ) : (
                  <span className="text-slate-500">Uptime: {Math.floor(agent.uptimeSeconds / 3600)}h</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
