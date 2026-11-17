import test from 'node:test';
import assert from 'node:assert/strict';
import { useVisionOSStore } from './visionosStore';
import { TaskPriority, TaskStatus, SecurityClearance } from '../types/domain';

test('VisionOS store initializes with valid default agents', () => {
  const state = useVisionOSStore.getState();
  assert.ok(state.agents.length >= 5);
  const execAgent = state.agents.find((a) => a.role === 'EXECUTIVE_ORCHESTRATOR');
  assert.ok(execAgent);
  assert.equal(execAgent.modelAssigned, 'gemini-2.5-pro');
});

test('VisionOS store allows adding and updating tasks', () => {
  const store = useVisionOSStore.getState();
  const testTaskId = 'task-test-999';

  store.addTask({
    id: testTaskId,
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

  const updatedState = useVisionOSStore.getState();
  const addedTask = updatedState.tasks.find((t) => t.id === testTaskId);
  assert.ok(addedTask);
  assert.equal(addedTask.status, TaskStatus.PENDING);

  // Update status
  useVisionOSStore.getState().updateTaskStatus(testTaskId, TaskStatus.COMPLETED);
  const finalState = useVisionOSStore.getState();
  const completedTask = finalState.tasks.find((t) => t.id === testTaskId);
  assert.equal(completedTask?.status, TaskStatus.COMPLETED);
});

test('VisionOS store handles sovereign approval resolution', () => {
  const store = useVisionOSStore.getState();
  const approvalId = 'appr-test-123';

  store.addApprovalRequest({
    id: approvalId,
    taskId: 'task-test-999',
    taskTitle: 'Test Sovereign Task',
    actionType: 'CIRCUIT_OVERRIDE',
    impactAssessment: 'Test impact',
    payload: { override: true },
    requiredClearance: SecurityClearance.SOVEREIGN_TOP_SECRET,
    requestedAt: new Date().toISOString(),
    status: 'PENDING',
  });

  store.resolveApproval(approvalId, 'APPROVED');
  const approval = useVisionOSStore.getState().pendingApprovals.find((a) => a.id === approvalId);
  assert.equal(approval?.status, 'APPROVED');
});
