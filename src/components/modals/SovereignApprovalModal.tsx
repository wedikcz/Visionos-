/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Sovereign Human-in-the-Loop Approval Modal
 * Signs authorization payloads with real Web Crypto SHA-256 and dispatches over WebSocket in live mode.
 */

import React, { useState } from 'react';
import { ShieldAlert, Check, X, Key, AlertTriangle } from 'lucide-react';
import { useVisionOSStore, SovereignApprovalRequest } from '../../store/visionosStore';
import { useRealtime } from '../../context/RealtimeContext';
import { computeSha256Hex } from '../../utils/crypto';

export const SovereignApprovalModal: React.FC = () => {
  const pendingApprovals = useVisionOSStore((s) => s.pendingApprovals);
  const executionMode = useVisionOSStore((s) => s.executionMode);
  const resolveApproval = useVisionOSStore((s) => s.resolveApproval);
  const addAuditLog = useVisionOSStore((s) => s.addAuditLog);
  const { sendCommand } = useRealtime();

  const [isSigning, setIsSigning] = useState(false);
  const [signingError, setSigningError] = useState<string | null>(null);

  const currentApproval: SovereignApprovalRequest | undefined = pendingApprovals.find(
    (a) => a.status === 'PENDING'
  );

  if (!currentApproval) return null;

  const handleDecision = async (decision: 'APPROVED' | 'REJECTED') => {
    setIsSigning(true);
    setSigningError(null);
    const decidedAt = new Date().toISOString();

    try {
      const signatureSha256 = await computeSha256Hex({
        approval_id: currentApproval.id,
        task_id: currentApproval.taskId,
        action_type: currentApproval.actionType,
        payload: currentApproval.payload,
        decision,
        decided_at: decidedAt,
      });

      const dispatchedOverWs =
        executionMode === 'live'
          ? sendCommand('APPROVE_SOVEREIGN', {
              approval_id: currentApproval.id,
              decision,
              signature_sha256: signatureSha256,
              decided_at: decidedAt,
            })
          : false;

      resolveApproval(currentApproval.id, decision, signatureSha256, decidedAt);

      addAuditLog({
        id: `audit-hitl-${Date.now()}`,
        timestamp: decidedAt,
        operatorId: 'EXECUTIVE_CONSOLE_USER',
        action: `SOVEREIGN_HITL_${decision}`,
        resourceId: currentApproval.taskId,
        clearanceUsed: currentApproval.requiredClearance,
        payloadHashSha256: signatureSha256,
        status: decision === 'APPROVED' ? 'GRANTED' : 'DENIED',
        metadata: {
          approval_id: currentApproval.id,
          action_type: currentApproval.actionType,
          mode: executionMode,
          dispatched_over_ws: dispatchedOverWs,
        },
      });
    } catch (err) {
      setSigningError(err instanceof Error ? err.message : 'SHA-256 signing failed.');
    } finally {
      setIsSigning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl bg-slate-900 border border-amber-500/50 shadow-2xl shadow-amber-500/10 overflow-hidden font-mono">
        {/* Banner */}
        <div className="bg-gradient-to-r from-amber-950/80 to-slate-900 px-6 py-4 border-b border-amber-600/40 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Sovereign Authorization Required
              </h3>
              <p className="text-xs text-amber-300/80">Clearance: {currentApproval.requiredClearance}</p>
            </div>
          </div>
          <span className="text-[10px] px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700">
            HITL GATE
          </span>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 text-xs">
          <div>
            <span className="text-slate-400 uppercase text-[10px] font-bold block mb-1">Target Task</span>
            <div className="text-sm text-white font-medium">{currentApproval.taskTitle}</div>
          </div>

          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800">
            <span className="text-slate-400 uppercase text-[10px] font-bold block mb-1">Action Type</span>
            <span className="text-cyan-400 font-bold">{currentApproval.actionType}</span>
          </div>

          <div>
            <span className="text-slate-400 uppercase text-[10px] font-bold block mb-1">Impact Assessment</span>
            <div className="p-3 rounded-lg bg-amber-950/20 border border-amber-700/30 text-amber-200 text-xs leading-relaxed">
              {currentApproval.impactAssessment}
            </div>
          </div>

          <div>
            <span className="text-slate-400 uppercase text-[10px] font-bold block mb-1">Payload To Authorize</span>
            <pre className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-300 overflow-x-auto max-h-36">
              {JSON.stringify(currentApproval.payload, null, 2)}
            </pre>
          </div>

          {signingError && (
            <div className="p-3 rounded-lg bg-rose-950/40 border border-rose-700/60 text-rose-200 flex items-start space-x-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{signingError}</span>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="p-4 bg-slate-950/80 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center space-x-1.5 text-[11px] text-slate-500 whitespace-nowrap">
            <Key className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>SHA-256 signature sealed</span>
          </div>

          <div className="flex items-center justify-end space-x-2.5 shrink-0 whitespace-nowrap">
            <button
              type="button"
              disabled={isSigning}
              onClick={() => handleDecision('REJECTED')}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-300 text-xs font-mono font-bold flex items-center space-x-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="w-3.5 h-3.5" />
              <span>{isSigning ? 'SIGNING...' : 'DENY ACTION'}</span>
            </button>
            <button
              type="button"
              disabled={isSigning}
              onClick={() => handleDecision('APPROVED')}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-amber-600 to-emerald-600 hover:from-amber-500 hover:to-emerald-500 text-white text-xs font-mono font-bold shadow-lg shadow-amber-500/20 flex items-center space-x-1.5 transition-all cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{isSigning ? 'SIGNING...' : 'AUTHORIZE DECISION'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
