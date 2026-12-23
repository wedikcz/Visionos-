/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Real-Time Telemetry & Socket Hook
 * Single-instance WebSocket bridge with jittered exponential backoff,
 * Redis Pub/Sub envelope decoding, and explicit dual-mode simulation gating.
 */

import { useEffect, useRef, useCallback } from 'react';
import {
  useVisionOSStore,
  ConnectionState,
  SovereignApprovalRequest,
} from '../store/visionosStore';
import {
  AgentStatus,
  SecurityClearance,
  TaskStatus,
  TelemetryMetricPoint,
} from '../types/domain';

const CHANNEL_TELEMETRY = 'visionos:pubsub:telemetry:tick';
const CHANNEL_AGENT_STATUS = 'visionos:pubsub:agent:status';
const CHANNEL_TASK_UPDATES = 'visionos:pubsub:tasks:updates';
const CHANNEL_APPROVAL_REQUESTS = 'visionos:pubsub:approvals:requests';
const CHANNEL_SECURITY_ALERTS = 'visionos:pubsub:security:alerts';

const BASE_RECONNECT_MS = 1000;
const MAX_RECONNECT_MS = 30000;

export interface RealtimeHandle {
  sendCommand: (action: string, payload?: Record<string, unknown>) => boolean;
  connectionState: ConnectionState;
}

function normalizeTaskStatus(raw: unknown): TaskStatus {
  const value = typeof raw === 'string' ? raw.toUpperCase() : '';
  switch (value) {
    case 'COMPLETED':
      return TaskStatus.COMPLETED;
    case 'FAILED':
      return TaskStatus.FAILED;
    case 'BLOCKED':
      return TaskStatus.BLOCKED;
    case 'PLANNING':
    case 'IN_PROGRESS':
    case 'EXECUTING':
      return TaskStatus.IN_PROGRESS;
    default:
      return TaskStatus.PENDING;
  }
}

function normalizeAgentStatus(raw: unknown): AgentStatus | null {
  const value = typeof raw === 'string' ? raw.toUpperCase() : '';
  switch (value) {
    case 'IDLE':
      return AgentStatus.IDLE;
    case 'PLANNING':
      return AgentStatus.PLANNING;
    case 'EXECUTING':
      return AgentStatus.EXECUTING;
    case 'DELEGATING':
      return AgentStatus.DELEGATING;
    case 'AWAITING_APPROVAL':
      return AgentStatus.AWAITING_APPROVAL;
    case 'ERROR':
      return AgentStatus.ERROR;
    default:
      return null;
  }
}

function normalizeTelemetry(data: Record<string, unknown>): TelemetryMetricPoint {
  return {
    timestamp: String(data.timestamp ?? new Date().toISOString()),
    agentId: String(data.agentId ?? data.agent_id ?? 'cluster'),
    cpuPercent: Number(data.cpuPercent ?? data.cpu_usage_pct ?? data.cpu_percent ?? 0),
    memoryMb: Number(data.memoryMb ?? data.memory_mb ?? 0),
    activeThreads: Number(data.activeThreads ?? data.active_threads ?? 0),
    inFlightTokens: Number(
      data.inFlightTokens ?? data.token_velocity_per_sec ?? data.in_flight_tokens ?? 0
    ),
    queueDepth: Number(data.queueDepth ?? data.queue_depth ?? 0),
    errorRate: Number(data.errorRate ?? data.error_rate ?? 0),
  };
}

export function useRealtimeStream(): RealtimeHandle {
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef(0);
  const unmountedRef = useRef(false);

  const executionMode = useVisionOSStore((s) => s.executionMode);
  const connectionState = useVisionOSStore((s) => s.connectionState);
  const setConnectionState = useVisionOSStore((s) => s.setConnectionState);
  const updateHeartbeat = useVisionOSStore((s) => s.updateHeartbeat);
  const pushTelemetryPoint = useVisionOSStore((s) => s.pushTelemetryPoint);
  const updateAgentStatus = useVisionOSStore((s) => s.updateAgentStatus);
  const reconcileTaskId = useVisionOSStore((s) => s.reconcileTaskId);
  const updateTaskStatus = useVisionOSStore((s) => s.updateTaskStatus);
  const addApprovalRequest = useVisionOSStore((s) => s.addApprovalRequest);
  const resolveApproval = useVisionOSStore((s) => s.resolveApproval);
  const addAuditLog = useVisionOSStore((s) => s.addAuditLog);

  const handleMessage = useCallback(
    (rawEventData: string) => {
      updateHeartbeat();
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawEventData) as Record<string, unknown>;
      } catch {
        return;
      }

      const channel = typeof msg.channel === 'string' ? msg.channel : undefined;
      const type = typeof msg.type === 'string' ? msg.type : undefined;
      const data =
        msg.data && typeof msg.data === 'object' ? (msg.data as Record<string, unknown>) : undefined;

      // Redis Pub/Sub wrapped envelopes
      if (channel === CHANNEL_TELEMETRY && data) {
        pushTelemetryPoint(normalizeTelemetry(data));
        return;
      }

      if (channel === CHANNEL_AGENT_STATUS && data) {
        const agentId = typeof data.agentId === 'string' ? data.agentId : (data.agent_id as string | undefined);
        const status = normalizeAgentStatus(data.status);
        const currentTaskId =
          typeof data.currentTaskId === 'string'
            ? data.currentTaskId
            : (data.current_task_id as string | undefined);
        if (agentId && status) {
          updateAgentStatus(agentId, status, currentTaskId);
        }
        return;
      }

      if (channel === CHANNEL_TASK_UPDATES && data) {
        const taskId = typeof data.taskId === 'string' ? data.taskId : (data.task_id as string | undefined);
        if (taskId) {
          const deliverable =
            data.deliverable && typeof data.deliverable === 'object'
              ? (data.deliverable as Record<string, unknown>)
              : undefined;
          updateTaskStatus(taskId, normalizeTaskStatus(data.status), deliverable);
        }
        return;
      }

      if (channel === CHANNEL_APPROVAL_REQUESTS && data) {
        if (typeof data.id === 'string' && typeof data.taskId === 'string') {
          addApprovalRequest(data as unknown as SovereignApprovalRequest);
        }
        return;
      }

      if (channel === CHANNEL_SECURITY_ALERTS && data) {
        addAuditLog({
          id: typeof data.id === 'string' ? data.id : `alert-${Date.now()}`,
          timestamp: typeof data.timestamp === 'string' ? data.timestamp : new Date().toISOString(),
          operatorId: typeof data.operatorId === 'string' ? data.operatorId : 'SECURITY_SENTINEL',
          action: typeof data.action === 'string' ? data.action : 'SECURITY_ALERT',
          resourceId: typeof data.resourceId === 'string' ? data.resourceId : 'system',
          clearanceUsed: SecurityClearance.SOVEREIGN_TOP_SECRET,
          payloadHashSha256:
            typeof data.payloadHashSha256 === 'string' ? data.payloadHashSha256 : 'unsigned-alert',
          status: 'DENIED',
          metadata: data,
        });
        return;
      }

      // Direct WebSocket control & orchestrator events
      switch (type) {
        case 'CONNECTION_ESTABLISHED':
        case 'PONG':
        case 'SUBSCRIBED':
        case 'UNSUBSCRIBED':
          setConnectionState('connected');
          return;

        case 'TASK_INITIATED': {
          const serverTaskId = typeof msg.task_id === 'string' ? msg.task_id : undefined;
          const clientTaskId = typeof msg.client_task_id === 'string' ? msg.client_task_id : undefined;
          if (serverTaskId && clientTaskId && serverTaskId !== clientTaskId) {
            reconcileTaskId(clientTaskId, serverTaskId);
          }
          if (serverTaskId) {
            updateTaskStatus(serverTaskId, TaskStatus.IN_PROGRESS);
          }
          return;
        }

        case 'TASK_PROGRESS': {
          const taskId = typeof msg.task_id === 'string' ? msg.task_id : undefined;
          if (taskId) {
            updateTaskStatus(taskId, normalizeTaskStatus(msg.status));
          }
          return;
        }

        case 'TASK_COMPLETED': {
          const taskId = typeof msg.task_id === 'string' ? msg.task_id : undefined;
          const deliverable =
            msg.deliverable && typeof msg.deliverable === 'object'
              ? (msg.deliverable as Record<string, unknown>)
              : undefined;
          if (taskId) {
            updateTaskStatus(taskId, TaskStatus.COMPLETED, deliverable);
          }
          return;
        }

        case 'TASK_FAILED': {
          const taskId = typeof msg.task_id === 'string' ? msg.task_id : undefined;
          if (taskId) {
            updateTaskStatus(taskId, TaskStatus.FAILED, {
              error: typeof msg.error === 'string' ? msg.error : 'Execution failed',
            });
          }
          return;
        }

        case 'APPROVAL_REQUEST':
          if (data && typeof data.id === 'string') {
            addApprovalRequest(data as unknown as SovereignApprovalRequest);
          }
          return;

        case 'APPROVAL_RESOLVED': {
          const approvalId = typeof msg.approval_id === 'string' ? msg.approval_id : undefined;
          const decision = msg.decision === 'REJECTED' ? 'REJECTED' : 'APPROVED';
          const signatureSha256 =
            typeof msg.signature_sha256 === 'string' ? msg.signature_sha256 : undefined;
          const decidedAt =
            typeof msg.decided_at === 'string' ? msg.decided_at : new Date().toISOString();

          if (approvalId) {
            resolveApproval(approvalId, decision, signatureSha256, decidedAt);
            if (signatureSha256) {
              const approval = useVisionOSStore
                .getState()
                .pendingApprovals.find((item) => item.id === approvalId);
              addAuditLog({
                id: `audit-ws-${approvalId}-${decision}`,
                timestamp: decidedAt,
                operatorId: 'BACKEND_WS_BROADCAST',
                action: `SOVEREIGN_HITL_${decision}_SEALED`,
                resourceId: approval?.taskId ?? approvalId,
                clearanceUsed: approval?.requiredClearance ?? SecurityClearance.SOVEREIGN_TOP_SECRET,
                payloadHashSha256: signatureSha256,
                status: decision === 'APPROVED' ? 'GRANTED' : 'DENIED',
                metadata: { approval_id: approvalId, source: 'websocket_broadcast' },
              });
            }
          }
          return;
        }

        default:
          return;
      }
    },
    [
      addApprovalRequest,
      addAuditLog,
      pushTelemetryPoint,
      reconcileTaskId,
      resolveApproval,
      setConnectionState,
      updateAgentStatus,
      updateHeartbeat,
      updateTaskStatus,
    ]
  );

  // Live WebSocket lifecycle (active only when executionMode === 'live')
  useEffect(() => {
    unmountedRef.current = false;

    const cleanupSocket = () => {
      if (reconnectTimeoutRef.current !== null) {
        window.clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      if (socketRef.current) {
        const ws = socketRef.current;
        socketRef.current = null;
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        ws.close();
      }
    };

    if (executionMode === 'simulation') {
      cleanupSocket();
      reconnectAttemptRef.current = 0;
      setConnectionState('offline');
      return cleanupSocket;
    }

    const scheduleReconnect = () => {
      if (unmountedRef.current || useVisionOSStore.getState().executionMode !== 'live') {
        return;
      }
      const attempt = reconnectAttemptRef.current;
      const delayMs =
        Math.min(MAX_RECONNECT_MS, BASE_RECONNECT_MS * 2 ** attempt) + Math.random() * 500;
      reconnectAttemptRef.current = attempt + 1;
      reconnectTimeoutRef.current = window.setTimeout(connectSocket, delayMs);
    };

    const connectSocket = () => {
      if (unmountedRef.current || useVisionOSStore.getState().executionMode !== 'live') {
        return;
      }

      setConnectionState('connecting');
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/api/v1/realtime/ws/executive`;

      try {
        const ws = new WebSocket(wsUrl);
        socketRef.current = ws;

        ws.onopen = () => {
          reconnectAttemptRef.current = 0;
          setConnectionState('connected');
          updateHeartbeat();
          ws.send(JSON.stringify({ action: 'SUBSCRIBE', room: 'telemetry' }));
          ws.send(JSON.stringify({ action: 'SUBSCRIBE', room: 'agents' }));
          ws.send(JSON.stringify({ action: 'SUBSCRIBE', room: 'tasks' }));
          ws.send(JSON.stringify({ action: 'SUBSCRIBE', room: 'approvals' }));
        };

        ws.onmessage = (event) => {
          handleMessage(String(event.data));
        };

        ws.onclose = () => {
          socketRef.current = null;
          if (!unmountedRef.current) {
            setConnectionState('offline');
            scheduleReconnect();
          }
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        setConnectionState('offline');
        scheduleReconnect();
      }
    };

    connectSocket();

    return () => {
      unmountedRef.current = true;
      cleanupSocket();
    };
  }, [executionMode, handleMessage, setConnectionState, updateHeartbeat]);

  // Explicit simulation telemetry ticker — NEVER runs in live mode or when WS is open
  useEffect(() => {
    if (executionMode !== 'simulation') {
      return;
    }

    const ticker = window.setInterval(() => {
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        return;
      }
      const jitter = (Math.random() - 0.5) * 4;
      pushTelemetryPoint({
        timestamp: new Date().toLocaleTimeString(),
        agentId: 'cluster-sim',
        cpuPercent: Math.max(8.0, Math.min(65.0, 18.0 + jitter)),
        memoryMb: Math.max(480, Math.min(850, 612.0 + jitter * 8)),
        activeThreads: Math.floor(Math.random() * 3) + 4,
        inFlightTokens: Math.floor(380 + Math.random() * 120),
        queueDepth: Math.floor(Math.random() * 2),
        errorRate: 0.0,
      });
      updateHeartbeat();
    }, 3000);

    return () => window.clearInterval(ticker);
  }, [executionMode, pushTelemetryPoint, updateHeartbeat]);

  const sendCommand = useCallback(
    (action: string, payload: Record<string, unknown> = {}): boolean => {
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({ action, ...payload }));
        return true;
      }
      return false;
    },
    []
  );

  return { sendCommand, connectionState };
}
