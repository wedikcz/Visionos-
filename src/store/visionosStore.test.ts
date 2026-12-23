import test from 'node:test';
import assert from 'node:assert/strict';
import {
  useVisionOSStore,
  selectPendingApprovalsCount,
  selectPendingApprovals,
} from './visionosStore';
import { TaskPriority, TaskStatus, SecurityClearance } from '../types/domain';

test('VisionOS store initializes with valid default agents and live mode', () => {
  const state = useVisionOSStore.getState();
  assert.ok(state.agents.length >= 5);
  const execAgent = state.agents.find((a) => a.role === 'EXECUTIVE_ORCHESTRATOR');
  assert.ok(execAgent);
  assert.equal(execAgent.modelAssigned, 'gemini-helium');
  assert.equal(state.executionMode, 'live');
});

test('VisionOS store allows adding, reconciling, and updating tasks', () => {
  const store = useVisionOSStore.getState();
  const clientTaskId = 'task-client-999';
  const serverTaskId = 'task-server-999';

  store.addTask({
    id: clientTaskId,
    originAgentId: 'agent-exec-001',
    targetAgentId: 'agent-sec-003',
    title: 'Test Sovereign Security Probe',
    objective: 'Validate zero-trust clearance verification',
    priority: TaskPriority.CRITICAL,
    status: TaskStatus.PENDING,
    clearanceLevel: SecurityClearance.SOVEREIGN_TOP_SECRET,
    inputPayload: { test: true },
    verificationCriteria: ['Strict compliance confirmed'],
    retryCount: 0,
    maxRetries: 3,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  store.setActiveTaskId(clientTaskId);

  store.reconcileTaskId(clientTaskId, serverTaskId);
  const reconciledState = useVisionOSStore.getState();
  assert.equal(reconciledState.activeTaskId, serverTaskId);
  assert.equal(reconciledState.tasks.find((t) => t.id === clientTaskId), undefined);
  assert.ok(reconciledState.tasks.find((t) => t.id === serverTaskId));

  reconciledState.updateTaskStatus(serverTaskId, TaskStatus.COMPLETED, { ok: true });
  const completedTask = useVisionOSStore.getState().tasks.find((t) => t.id === serverTaskId);
  assert.equal(completedTask?.status, TaskStatus.COMPLETED);
  assert.deepEqual(completedTask?.outputResult, { ok: true });
});

test('VisionOS store resolves sovereign approvals with signature and filters PENDING count', () => {
  const store = useVisionOSStore.getState();
  const beforePending = selectPendingApprovalsCount(store);
  const approvalId = 'appr-test-123';
  const sig = 'a'.repeat(64);
  const decidedAt = '2026-12-22T09:00:00Z';

  store.addApprovalRequest({
    id: approvalId,
    taskId: 'task-server-999',
    taskTitle: 'Test Sovereign Task',
    actionType: 'CIRCUIT_OVERRIDE',
    impactAssessment: 'Test impact',
    payload: { override: true },
    requiredClearance: SecurityClearance.SOVEREIGN_TOP_SECRET,
    requestedAt: new Date().toISOString(),
    status: 'PENDING',
  });

  assert.equal(selectPendingApprovalsCount(useVisionOSStore.getState()), beforePending + 1);

  store.resolveApproval(approvalId, 'APPROVED', sig, decidedAt);
  const afterState = useVisionOSStore.getState();
  const approval = afterState.pendingApprovals.find((a) => a.id === approvalId);
  assert.equal(approval?.status, 'APPROVED');
  assert.equal(approval?.signatureSha256, sig);
  assert.equal(approval?.decidedAt, decidedAt);
  assert.equal(selectPendingApprovalsCount(afterState), beforePending);
  assert.equal(
    selectPendingApprovals(afterState).find((a) => a.id === approvalId),
    undefined
  );
});

test('VisionOS store switches cleanly between live and simulation modes', () => {
  const store = useVisionOSStore.getState();
  store.setExecutionMode('simulation');
  assert.equal(useVisionOSStore.getState().executionMode, 'simulation');
  store.setExecutionMode('live');
  assert.equal(useVisionOSStore.getState().executionMode, 'live');
});
