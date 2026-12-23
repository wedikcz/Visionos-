/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - Global Zustand State Store
 * Production-ready executive state management with real-time telemetry,
 * multi-agent swarm state, and sovereign human-in-the-loop approvals.
 */

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  AgentNode,
  AgentRole,
  AgentStatus,
  ModelProvider,
  SecurityClearance,
  TaskDelegationPacket,
  TaskPriority,
  TaskStatus,
  TelemetryMetricPoint,
  KnowledgeGraphSnapshot,
  AuditLogEntry,
  SystemHealthState,
} from '../types/domain';

export type ActiveView =
  | 'command_deck'
  | 'graph_explorer'
  | 'agent_swarms'
  | 'memory_fabric'
  | 'audit_ledger'
  | 'system_health'
  | 'spatial_vision';

export type ExecutionMode = 'live' | 'simulation';
export type ConnectionState = 'connecting' | 'connected' | 'offline';

export interface SovereignApprovalRequest {
  id: string;
  taskId: string;
  taskTitle: string;
  actionType: string;
  impactAssessment: string;
  payload: Record<string, unknown>;
  requiredClearance: SecurityClearance;
  requestedAt: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  signatureSha256?: string;
  decidedAt?: string;
}

interface VisionOSState {
  // Navigation
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;

  // Dual Inference & Execution Mode
  executionMode: ExecutionMode;
  setExecutionMode: (mode: ExecutionMode) => void;

  // Real-Time Connection
  isStreamConnected: boolean;
  connectionState: ConnectionState;
  setStreamConnected: (connected: boolean) => void;
  setConnectionState: (state: ConnectionState) => void;
  lastHeartbeat: string;
  updateHeartbeat: () => void;

  // Swarm Agents
  agents: AgentNode[];
  selectedAgentId: string | null;
  setSelectedAgentId: (id: string | null) => void;
  updateAgentStatus: (agentId: string, status: AgentStatus, currentTaskId?: string) => void;
  addAgent: (agent: AgentNode) => void;
  updateAgent: (agentId: string, partial: Partial<AgentNode>) => void;
  deleteAgent: (agentId: string) => void;

  // Autonomous Tasks
  tasks: TaskDelegationPacket[];
  activeTaskId: string | null;
  setActiveTaskId: (id: string | null) => void;
  addTask: (task: TaskDelegationPacket) => void;
  reconcileTaskId: (clientTaskId: string, serverTaskId: string) => void;
  updateTaskStatus: (taskId: string, status: TaskStatus, outputResult?: Record<string, unknown>) => void;

  // Telemetry
  latestTelemetry: TelemetryMetricPoint;
  telemetryHistory: TelemetryMetricPoint[];
  pushTelemetryPoint: (point: TelemetryMetricPoint) => void;

  // Sovereign Approvals (HITL)
  pendingApprovals: SovereignApprovalRequest[];
  addApprovalRequest: (req: SovereignApprovalRequest) => void;
  resolveApproval: (
    id: string,
    decision: 'APPROVED' | 'REJECTED',
    signatureSha256?: string,
    decidedAt?: string
  ) => void;

  // Knowledge Graph Snapshot
  graphSnapshot: KnowledgeGraphSnapshot;
  setGraphSnapshot: (snapshot: KnowledgeGraphSnapshot) => void;

  // Audit Log
  auditLogs: AuditLogEntry[];
  addAuditLog: (entry: AuditLogEntry) => void;

  // System Health
  systemHealth: SystemHealthState;
  updateSystemHealth: (partial: Partial<SystemHealthState>) => void;
}

export const selectPendingApprovals = (state: Pick<VisionOSState, 'pendingApprovals'>): SovereignApprovalRequest[] =>
  state.pendingApprovals.filter((a) => a.status === 'PENDING');

export const selectPendingApprovalsCount = (state: Pick<VisionOSState, 'pendingApprovals'>): number =>
  state.pendingApprovals.reduce((count, a) => (a.status === 'PENDING' ? count + 1 : count), 0);

// Initial Default Swarm Roster
const INITIAL_AGENTS: AgentNode[] = [
  {
    id: 'agent-exec-001',
    name: 'Executive Orchestrator',
    role: AgentRole.EXECUTIVE_ORCHESTRATOR,
    status: AgentStatus.PLANNING,
    modelAssigned: 'gemini-helium',
    provider: ModelProvider.GEMINI,
    temperature: 0.1,
    tokensProcessedTotal: 245800,
    latencyP99Ms: 142.5,
    activeContextTokens: 18450,
    maxContextWindow: 1048576,
    uptimeSeconds: 84320,
    capabilities: [
      {
        name: 'strategic_planning',
        description: 'Live task dispatch & orchestration via Express + WebSocket hub',
        parametersSchema: {},
        requiresApproval: false,
        clearanceRequired: SecurityClearance.SOVEREIGN_TOP_SECRET,
      },
    ],
    createdAt: '2026-10-29T18:00:00Z',
    updatedAt: '2026-12-22T09:00:00Z',
  },
  {
    id: 'agent-arch-002',
    name: 'Chief Systems Architect',
    role: AgentRole.CHIEF_SYSTEMS_ARCHITECT,
    status: AgentStatus.EXECUTING,
    modelAssigned: 'qwen/qwen2.5-vl-72b-instruct',
    provider: ModelProvider.OPENAI_COMPAT,
    temperature: 0.2,
    tokensProcessedTotal: 512400,
    latencyP99Ms: 185.0,
    activeContextTokens: 32100,
    maxContextWindow: 131072,
    uptimeSeconds: 84320,
    capabilities: [
      {
        name: 'system_synthesis',
        description: 'OpenAI-compatible VLM routing & schema contract design',
        parametersSchema: {},
        requiresApproval: false,
        clearanceRequired: SecurityClearance.RESTRICTED,
      },
    ],
    createdAt: '2026-10-29T18:00:00Z',
    updatedAt: '2026-12-22T09:00:00Z',
  },
  {
    id: 'agent-sec-003',
    name: 'Lead Security Officer',
    role: AgentRole.LEAD_SECURITY_OFFICER,
    status: AgentStatus.IDLE,
    modelAssigned: 'gemini-helium',
    provider: ModelProvider.GEMINI,
    temperature: 0.0,
    tokensProcessedTotal: 189200,
    latencyP99Ms: 88.0,
    activeContextTokens: 8900,
    maxContextWindow: 1048576,
    uptimeSeconds: 84320,
    capabilities: [
      {
        name: 'zero_trust_guard',
        description: 'Endpoint allowlist checks & canonical SHA-256 audit sealing',
        parametersSchema: {},
        requiresApproval: false,
        clearanceRequired: SecurityClearance.SOVEREIGN_TOP_SECRET,
      },
    ],
    createdAt: '2026-10-29T18:00:00Z',
    updatedAt: '2026-12-22T09:00:00Z',
  },
  {
    id: 'agent-data-004',
    name: 'Chief Data Architect',
    role: AgentRole.CHIEF_DATA_ARCHITECT,
    status: AgentStatus.IDLE,
    modelAssigned: 'gemini-embedding-2',
    provider: ModelProvider.GEMINI,
    temperature: 0.1,
    tokensProcessedTotal: 341000,
    latencyP99Ms: 155.0,
    activeContextTokens: 24100,
    maxContextWindow: 1048576,
    uptimeSeconds: 84320,
    capabilities: [
      {
        name: 'semantic_memory_index',
        description: '3072-dim Gemini embeddings, cosine ranking & JSON sync',
        parametersSchema: {},
        requiresApproval: false,
        clearanceRequired: SecurityClearance.CONFIDENTIAL,
      },
    ],
    createdAt: '2026-10-29T18:00:00Z',
    updatedAt: '2026-12-22T09:00:00Z',
  },
  {
    id: 'agent-devops-005',
    name: 'Vision & Edge Engineer',
    role: AgentRole.DEVOPS_ENGINEER,
    status: AgentStatus.EXECUTING,
    modelAssigned: 'qwen2.5vl:7b',
    provider: ModelProvider.OLLAMA_LOCAL,
    temperature: 0.2,
    tokensProcessedTotal: 672000,
    latencyP99Ms: 112.0,
    activeContextTokens: 19800,
    maxContextWindow: 65536,
    uptimeSeconds: 84320,
    capabilities: [
      {
        name: 'local_vlm_runtime',
        description: 'Local Ollama proxy, PDF OCR pipeline & CameraX capture',
        parametersSchema: {},
        requiresApproval: true,
        clearanceRequired: SecurityClearance.RESTRICTED,
      },
    ],
    createdAt: '2026-10-29T18:00:00Z',
    updatedAt: '2026-12-22T09:00:00Z',
  },
];

// Initial Seed Tasks
const INITIAL_TASKS: TaskDelegationPacket[] = [
  {
    id: 'task-sec-401',
    originAgentId: 'agent-exec-001',
    targetAgentId: 'agent-sec-003',
    title: 'Audit Zero-Trust Clearance Policies',
    objective: 'Audit all tool definitions and ensure strict RBAC cryptographic validation across all agents.',
    priority: TaskPriority.CRITICAL,
    status: TaskStatus.IN_PROGRESS,
    clearanceLevel: SecurityClearance.SOVEREIGN_TOP_SECRET,
    inputPayload: { target_subsystem: 'tools_registry', audit_standard: 'NIST-SP-800' },
    verificationCriteria: [
      'Zero unauthenticated endpoints in v1 API',
      'All tool executions produce SHA-256 output hashes',
    ],
    retryCount: 0,
    maxRetries: 3,
    createdAt: '2026-10-29T19:30:00Z',
    updatedAt: '2026-10-29T20:00:00Z',
  },
  {
    id: 'task-data-402',
    originAgentId: 'agent-exec-001',
    targetAgentId: 'agent-data-004',
    title: 'Re-index Tier 4 Semantic Memory Vectors',
    objective: 'Execute HNSW vector index maintenance with m=16, ef_construction=64 on memory_records.',
    priority: TaskPriority.HIGH,
    status: TaskStatus.COMPLETED,
    clearanceLevel: SecurityClearance.CONFIDENTIAL,
    inputPayload: { target_table: 'memory_records', dimensions: 768 },
    outputResult: { reindexed_records: 14820, duration_seconds: 4.82, status: 'OPTIMAL' },
    verificationCriteria: ['HNSW index rebuild finished with 0 error rate'],
    retryCount: 0,
    maxRetries: 3,
    createdAt: '2026-10-29T19:00:00Z',
    updatedAt: '2026-10-29T19:25:00Z',
  },
];

// Initial Pending Approval
const INITIAL_APPROVALS: SovereignApprovalRequest[] = [
  {
    id: 'appr-sovereign-091',
    taskId: 'task-sec-401',
    taskTitle: 'Hot-Swap Fallback Provider Route to Sovereign Ollama',
    actionType: 'CIRCUIT_BREAKER_OVERRIDE',
    impactAssessment: 'Diverts 100% of LLM inference from Cloud APIs to local on-premises hardware clusters.',
    payload: { target_model: 'deepseek-r1:32b', node_pool: 'on_prem_gpu_cluster_01' },
    requiredClearance: SecurityClearance.SOVEREIGN_TOP_SECRET,
    requestedAt: '2026-10-29T20:05:00Z',
    status: 'PENDING',
  },
];

const createSafeStorage = () => {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  const memoryStorage = new Map<string, string>();
  return {
    getItem: (name: string) => memoryStorage.get(name) ?? null,
    setItem: (name: string, value: string) => {
      memoryStorage.set(name, value);
    },
    removeItem: (name: string) => {
      memoryStorage.delete(name);
    },
  };
};

export const useVisionOSStore = create<VisionOSState>()(
  persist(
    (set) => ({
      activeView: 'command_deck',
      setActiveView: (view) => set({ activeView: view }),

      executionMode: 'live',
      setExecutionMode: (mode) => set({ executionMode: mode }),

      isStreamConnected: false,
      connectionState: 'connecting',
      setStreamConnected: (connected) =>
        set({
          isStreamConnected: connected,
          connectionState: connected ? 'connected' : 'offline',
        }),
      setConnectionState: (connectionState) =>
        set({
          connectionState,
          isStreamConnected: connectionState === 'connected',
        }),
      lastHeartbeat: new Date().toISOString(),
      updateHeartbeat: () => set({ lastHeartbeat: new Date().toISOString() }),

      agents: INITIAL_AGENTS,
      selectedAgentId: 'agent-exec-001',
      setSelectedAgentId: (id) => set({ selectedAgentId: id }),
      updateAgentStatus: (agentId, status, currentTaskId) =>
        set((state) => ({
          agents: state.agents.map((a) =>
            a.id === agentId
              ? { ...a, status, currentTaskId: currentTaskId ?? a.currentTaskId, updatedAt: new Date().toISOString() }
              : a
          ),
        })),
      addAgent: (agent) =>
        set((state) => ({
          agents: [...state.agents.filter((a) => a.id !== agent.id), agent],
        })),
      updateAgent: (agentId, partial) =>
        set((state) => ({
          agents: state.agents.map((a) =>
            a.id === agentId ? { ...a, ...partial, updatedAt: new Date().toISOString() } : a
          ),
        })),
      deleteAgent: (agentId) =>
        set((state) => ({
          agents: state.agents.filter((a) => a.id !== agentId),
          selectedAgentId: state.selectedAgentId === agentId ? null : state.selectedAgentId,
        })),

      tasks: INITIAL_TASKS,
      activeTaskId: 'task-sec-401',
      setActiveTaskId: (id) => set({ activeTaskId: id }),
      addTask: (task) =>
        set((state) => ({
          tasks: [task, ...state.tasks.filter((existing) => existing.id !== task.id)],
        })),
      reconcileTaskId: (clientTaskId, serverTaskId) =>
        set((state) => ({
          activeTaskId: state.activeTaskId === clientTaskId ? serverTaskId : state.activeTaskId,
          tasks: state.tasks.map((t) =>
            t.id === clientTaskId
              ? { ...t, id: serverTaskId, updatedAt: new Date().toISOString() }
              : t
          ),
        })),
      updateTaskStatus: (taskId, status, outputResult) =>
        set((state) => ({
          tasks: state.tasks.map((t) =>
            t.id === taskId
              ? { ...t, status, outputResult: outputResult ?? t.outputResult, updatedAt: new Date().toISOString() }
              : t
          ),
        })),

      latestTelemetry: {
        timestamp: new Date().toISOString(),
        agentId: 'agent-exec-001',
        cpuPercent: 18.4,
        memoryMb: 612.0,
        activeThreads: 5,
        inFlightTokens: 420,
        queueDepth: 1,
        errorRate: 0.0,
      },
      telemetryHistory: [
        { timestamp: '20:10:00', agentId: 'cluster', cpuPercent: 12.0, memoryMb: 580, activeThreads: 4, inFlightTokens: 210, queueDepth: 0, errorRate: 0 },
        { timestamp: '20:11:00', agentId: 'cluster', cpuPercent: 16.5, memoryMb: 595, activeThreads: 5, inFlightTokens: 380, queueDepth: 1, errorRate: 0 },
        { timestamp: '20:12:00', agentId: 'cluster', cpuPercent: 22.1, memoryMb: 620, activeThreads: 6, inFlightTokens: 540, queueDepth: 2, errorRate: 0.01 },
        { timestamp: '20:13:00', agentId: 'cluster', cpuPercent: 18.4, memoryMb: 612, activeThreads: 5, inFlightTokens: 420, queueDepth: 1, errorRate: 0 },
      ],
      pushTelemetryPoint: (point) =>
        set((state) => ({
          latestTelemetry: point,
          telemetryHistory: [...state.telemetryHistory.slice(-19), point],
        })),

      pendingApprovals: INITIAL_APPROVALS,
      addApprovalRequest: (req) =>
        set((state) => ({
          pendingApprovals: [req, ...state.pendingApprovals.filter((existing) => existing.id !== req.id)],
        })),
      resolveApproval: (id, decision, signatureSha256, decidedAt) =>
        set((state) => ({
          pendingApprovals: state.pendingApprovals.map((a) =>
            a.id === id
              ? {
                  ...a,
                  status: decision,
                  signatureSha256: signatureSha256 ?? a.signatureSha256,
                  decidedAt: decidedAt ?? new Date().toISOString(),
                }
              : a
          ),
        })),

      graphSnapshot: {
        nodes: [
          { id: 'agent-exec-001', label: 'Executive Orchestrator', category: 'AGENT', properties: { role: 'EXECUTIVE_ORCHESTRATOR' } },
          { id: 'agent-arch-002', label: 'Chief Systems Architect', category: 'AGENT', properties: { role: 'CHIEF_SYSTEMS_ARCHITECT' } },
          { id: 'agent-sec-003', label: 'Lead Security Officer', category: 'AGENT', properties: { role: 'LEAD_SECURITY_OFFICER' } },
          { id: 'agent-data-004', label: 'Chief Data Architect', category: 'AGENT', properties: { role: 'CHIEF_DATA_ARCHITECT' } },
          { id: 'agent-devops-005', label: 'DevOps Engineer', category: 'AGENT', properties: { role: 'DEVOPS_ENGINEER' } },
          { id: 'task-sec-401', label: 'Zero-Trust Audit', category: 'TASK', properties: { priority: 'CRITICAL', status: 'IN_PROGRESS' } },
          { id: 'task-data-402', label: 'HNSW Re-index', category: 'TASK', properties: { priority: 'HIGH', status: 'COMPLETED' } },
          { id: 'sop-failover', label: 'SOP-SYS-FAILOVER', category: 'CONCEPT', properties: { version: 1 } },
        ],
        edges: [
          { id: 'e1', source: 'agent-exec-001', target: 'agent-arch-002', relationship: 'SUPERVISES', weight: 1.0 },
          { id: 'e2', source: 'agent-exec-001', target: 'agent-sec-003', relationship: 'SUPERVISES', weight: 1.0 },
          { id: 'e3', source: 'agent-exec-001', target: 'agent-data-004', relationship: 'SUPERVISES', weight: 1.0 },
          { id: 'e4', source: 'agent-arch-002', target: 'agent-devops-005', relationship: 'SUPERVISES', weight: 0.8 },
          { id: 'e5', source: 'agent-exec-001', target: 'task-sec-401', relationship: 'DELEGATES_TO', weight: 1.0 },
          { id: 'e6', source: 'task-sec-401', target: 'agent-sec-003', relationship: 'SUPERVISES', weight: 1.0 },
          { id: 'e7', source: 'agent-exec-001', target: 'task-data-402', relationship: 'DELEGATES_TO', weight: 1.0 },
          { id: 'e8', source: 'task-data-402', target: 'agent-data-004', relationship: 'SUPERVISES', weight: 1.0 },
          { id: 'e9', source: 'agent-devops-005', target: 'sop-failover', relationship: 'REFERENCES', weight: 0.9 },
        ],
        timestamp: '2026-10-29T20:15:00Z',
      },
      setGraphSnapshot: (snapshot) => set({ graphSnapshot: snapshot }),

      auditLogs: [
        {
          id: 'audit-001',
          timestamp: '2026-10-29T20:00:15Z',
          operatorId: 'agent-sec-003',
          action: 'CLEARANCE_VERIFY_PASS',
          resourceId: 'tools_registry:semantic_vector_search',
          clearanceUsed: SecurityClearance.INTERNAL,
          payloadHashSha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
          status: 'GRANTED',
          metadata: { latency_ms: 1.2 },
        },
        {
          id: 'audit-002',
          timestamp: '2026-10-29T20:05:22Z',
          operatorId: 'agent-exec-001',
          action: 'HITL_APPROVAL_DISPATCH',
          resourceId: 'approval:appr-sovereign-091',
          clearanceUsed: SecurityClearance.SOVEREIGN_TOP_SECRET,
          payloadHashSha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
          status: 'GRANTED',
          metadata: { target_subsystem: 'gateway' },
        },
      ],
      addAuditLog: (entry) =>
        set((state) => ({
          auditLogs: [entry, ...state.auditLogs.filter((existing) => existing.id !== entry.id)],
        })),

      systemHealth: {
        version: '2.0.0-sovereign',
        environment: 'production',
        uptimeSeconds: 84320,
        gatewayStatus: 'ONLINE',
        postgresStatus: 'CONNECTED',
        neo4jStatus: 'CONNECTED',
        redisStatus: 'CONNECTED',
        activeAgentsCount: 5,
        tasksQueuedCount: 2,
        totalTokensBurned: 1960400,
      },
      updateSystemHealth: (partial) =>
        set((state) => ({
          systemHealth: { ...state.systemHealth, ...partial },
        })),
    }),
    {
      name: 'visionos-prime-state-v1',
      storage: createJSONStorage(createSafeStorage),
      partialize: (state) => ({
        agents: state.agents,
        tasks: state.tasks,
        auditLogs: state.auditLogs,
        pendingApprovals: state.pendingApprovals,
        executionMode: state.executionMode,
        activeView: state.activeView,
      }),
    }
  )
);
