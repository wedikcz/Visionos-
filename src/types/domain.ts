/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - Core Domain Models (TypeScript / React 19)
 * Aligned with Express + TypeScript backend schemas.
 */

export enum AgentRole {
  EXECUTIVE_ORCHESTRATOR = 'EXECUTIVE_ORCHESTRATOR',
  CHIEF_SYSTEMS_ARCHITECT = 'CHIEF_SYSTEMS_ARCHITECT',
  CHIEF_DATA_ARCHITECT = 'CHIEF_DATA_ARCHITECT',
  LEAD_SECURITY_OFFICER = 'LEAD_SECURITY_OFFICER',
  DEVOPS_ENGINEER = 'DEVOPS_ENGINEER',
  TACTICAL_RESEARCHER = 'TACTICAL_RESEARCHER',
  CODE_SYNTHESIZER = 'CODE_SYNTHESIZER',
  AUDIT_COMPLIANCE = 'AUDIT_COMPLIANCE',
}

export enum AgentStatus {
  IDLE = 'IDLE',
  PLANNING = 'PLANNING',
  EXECUTING = 'EXECUTING',
  DELEGATING = 'DELEGATING',
  AWAITING_APPROVAL = 'AWAITING_APPROVAL',
  ERROR = 'ERROR',
  TERMINATED = 'TERMINATED',
}

export enum TaskPriority {
  LOW = 'LOW',
  NORMAL = 'NORMAL',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
  SOVEREIGN = 'SOVEREIGN',
}

export enum TaskStatus {
  PENDING = 'PENDING',
  IN_PROGRESS = 'IN_PROGRESS',
  BLOCKED = 'BLOCKED',
  AWAITING_VERIFICATION = 'AWAITING_VERIFICATION',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  ABORTED = 'ABORTED',
}

export enum MemoryTier {
  TIER_1_WORKING = 'TIER_1_WORKING', // Active session state & scratchpad buffers
  TIER_2_SENSORY_TELEMETRY = 'TIER_2_SENSORY_TELEMETRY', // Live WebSocket stream & process metrics
  TIER_3_EPISODIC = 'TIER_3_EPISODIC', // Persisted VLM conversations & task execution logs
  TIER_4_SEMANTIC_VECTOR = 'TIER_4_SEMANTIC_VECTOR', // gemini-embedding-2 (3072-dim) cosine search
  TIER_5_PROCEDURAL = 'TIER_5_PROCEDURAL', // JSON Schema contracts & extraction presets
  TIER_6_RELATIONAL_GRAPH = 'TIER_6_RELATIONAL_GRAPH', // Cytoscape swarm & task dependency graph
  TIER_7_LONG_TERM_COLD = 'TIER_7_LONG_TERM_COLD', // SHA-256 audit ledger & JSON export bundles
}

export enum ModelProvider {
  GEMINI = 'GEMINI',
  ANTHROPIC = 'ANTHROPIC',
  OPENAI = 'OPENAI',
  OPENAI_COMPAT = 'OPENAI_COMPAT',
  OLLAMA_LOCAL = 'OLLAMA_LOCAL',
  VLLM_LOCAL = 'VLLM_LOCAL',
}

export enum SecurityClearance {
  PUBLIC = 'PUBLIC',
  INTERNAL = 'INTERNAL',
  CONFIDENTIAL = 'CONFIDENTIAL',
  RESTRICTED = 'RESTRICTED',
  SOVEREIGN_TOP_SECRET = 'SOVEREIGN_TOP_SECRET',
}

export interface VectorEmbedding {
  model: string;
  dimensions: number;
  values: number[];
}

export interface MemoryRecord {
  id: string;
  tier: MemoryTier;
  agentId?: string;
  sessionId: string;
  content: string;
  metadata: Record<string, unknown>;
  embedding?: number[];
  importanceScore: number; // 0.0 to 1.0
  decayRate: number; // half-life decay multiplier
  accessCount: number;
  lastAccessedAt: string;
  createdAt: string;
}

export interface AgentCapability {
  name: string;
  description: string;
  parametersSchema: Record<string, unknown>;
  requiresApproval: boolean;
  clearanceRequired: SecurityClearance;
}

export interface AgentNode {
  id: string;
  name: string;
  role: AgentRole;
  status: AgentStatus;
  currentTaskId?: string;
  capabilities: AgentCapability[];
  modelAssigned: string;
  provider: ModelProvider;
  temperature: number;
  tokensProcessedTotal: number;
  latencyP99Ms: number;
  activeContextTokens: number;
  maxContextWindow: number;
  uptimeSeconds: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDelegationPacket {
  id: string;
  parentTaskId?: string;
  originAgentId: string;
  targetAgentId: string;
  title: string;
  objective: string;
  priority: TaskPriority;
  status: TaskStatus;
  clearanceLevel: SecurityClearance;
  inputPayload: Record<string, unknown>;
  outputResult?: Record<string, unknown>;
  errorDetails?: string;
  verificationCriteria: string[];
  retryCount: number;
  maxRetries: number;
  deadlineIso?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TelemetryMetricPoint {
  timestamp: string;
  agentId: string;
  cpuPercent: number;
  memoryMb: number;
  activeThreads: number;
  inFlightTokens: number;
  queueDepth: number;
  errorRate: number;
}

export interface KnowledgeGraphNode {
  id: string;
  label: string;
  category: 'AGENT' | 'TASK' | 'ENTITY' | 'CONCEPT' | 'DECISION' | 'ARTIFACT';
  properties: Record<string, unknown>;
}

export interface KnowledgeGraphEdge {
  id: string;
  source: string;
  target: string;
  relationship: 'DELEGATES_TO' | 'DEPENDS_ON' | 'MODIFIES' | 'PRODUCED' | 'REFERENCES' | 'SUPERVISES';
  weight: number;
  metadata?: Record<string, unknown>;
}

export interface KnowledgeGraphSnapshot {
  nodes: KnowledgeGraphNode[];
  edges: KnowledgeGraphEdge[];
  timestamp: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  operatorId: string;
  action: string;
  resourceId: string;
  clearanceUsed: SecurityClearance;
  payloadHashSha256: string;
  status: 'GRANTED' | 'DENIED' | 'FLAGGED';
  metadata: Record<string, unknown>;
}

export interface SystemHealthState {
  version: string;
  environment: 'production' | 'staging' | 'local_dev';
  uptimeSeconds: number;
  gatewayStatus: 'ONLINE' | 'DEGRADED' | 'OFFLINE';
  postgresStatus: 'CONNECTED' | 'RECONNECTING' | 'OFFLINE';
  neo4jStatus: 'CONNECTED' | 'OFFLINE';
  redisStatus: 'CONNECTED' | 'OFFLINE';
  activeAgentsCount: number;
  tasksQueuedCount: number;
  totalTokensBurned: number;
}
