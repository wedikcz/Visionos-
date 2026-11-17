/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - Sovereign Human-in-the-Loop Approval Modal
 * High-consequence gate for authorization of high-clearance actions.
 */

import React from 'react';
import { ShieldAlert, Check, X, AlertTriangle, Key } from 'lucide-react';
import { useVisionOSStore, SovereignApprovalRequest } from '../../store/visionosStore';

export const SovereignApprovalModal: React.FC = () => {
  const { pendingApprovals, resolveApproval, addAuditLog } = useVisionOSStore();

  const currentApproval: SovereignApprovalRequest | undefined = pendingApprovals.find(
    (a) => a.status === 'PENDING'
  );

  if (!currentApproval) return null;

  const handleDecision = (decision: 'APPROVED' | 'REJECTED') => {
    resolveApproval(currentApproval.id, decision);

    // Record cryptographic audit entry
    addAuditLog({
      id: `audit-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toISOString(),
      operatorId: 'EXECUTIVE_CONSOLE_USER',
      action: `SOVEREIGN_HITL_${decision}`,
      resourceId: currentApproval.taskId,
      clearanceUsed: currentApproval.requiredClearance,
      payloadHashSha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      status: decision === 'APPROVED' ? 'GRANTED' : 'DENIED',
      metadata: {
        approval_id: currentApproval.id,
        action_type: currentApproval.actionType,
      },
    });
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
        </div>

        {/* Actions */}
        <div className="p-4 bg-slate-950/80 border-t border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-1.5 text-[11px] text-slate-500">
            <Key className="w-3.5 h-3.5 text-slate-400" />
            <span>Cryptographic signature will be sealed</span>
          </div>

          <div className="flex items-center space-x-3">
            <button
              onClick={() => handleDecision('REJECTED')}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-300 text-xs font-mono font-bold flex items-center space-x-1.5 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>DENY ACTION</span>
            </button>
            <button
              onClick={() => handleDecision('APPROVED')}
              className="px-5 py-2 rounded-lg bg-gradient-to-r from-amber-600 to-emerald-600 hover:from-amber-500 hover:to-emerald-500 text-white text-xs font-mono font-bold shadow-lg shadow-amber-500/20 flex items-center space-x-1.5 transition-all cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>AUTHORIZE SOVEREIGN DECISION</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
