/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Audit Ledger & HITL View
 * Tamper-evident cryptographic ledger, real SHA-256 decision sealing, and sovereign approvals.
 */

import React, { useState } from 'react';
import { ShieldCheck, Hash, ShieldAlert, AlertTriangle } from 'lucide-react';
import {
  useVisionOSStore,
  SovereignApprovalRequest,
  selectPendingApprovalsCount,
} from '../../store/visionosStore';
import { useRealtime } from '../../context/RealtimeContext';
import { computeSha256Hex } from '../../utils/crypto';

export const AuditLedgerView: React.FC = () => {
  const auditLogs = useVisionOSStore((s) => s.auditLogs);
  const pendingApprovals = useVisionOSStore((s) => s.pendingApprovals);
  const pendingCount = useVisionOSStore(selectPendingApprovalsCount);
  const executionMode = useVisionOSStore((s) => s.executionMode);
  const resolveApproval = useVisionOSStore((s) => s.resolveApproval);
  const addAuditLog = useVisionOSStore((s) => s.addAuditLog);
  const { sendCommand } = useRealtime();

  const [filterClearance, setFilterClearance] = useState<string>('ALL');
  const [signingId, setSigningId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filteredLogs = auditLogs.filter(
    (log) => filterClearance === 'ALL' || log.clearanceUsed === filterClearance
  );

  const handleDecision = async (appr: SovereignApprovalRequest, decision: 'APPROVED' | 'REJECTED') => {
    setSigningId(appr.id);
    setErrorMsg(null);
    const decidedAt = new Date().toISOString();

    try {
      const signatureSha256 = await computeSha256Hex({
        approval_id: appr.id,
        task_id: appr.taskId,
        action_type: appr.actionType,
        payload: appr.payload,
        decision,
        decided_at: decidedAt,
      });

      const dispatchedOverWs =
        executionMode === 'live'
          ? sendCommand('APPROVE_SOVEREIGN', {
              approval_id: appr.id,
              decision,
              signature_sha256: signatureSha256,
              decided_at: decidedAt,
            })
          : false;

      resolveApproval(appr.id, decision, signatureSha256, decidedAt);
      addAuditLog({
        id: `audit-hitl-${Date.now()}`,
        timestamp: decidedAt,
        operatorId: 'EXECUTIVE_CONSOLE_USER',
        action: `SOVEREIGN_HITL_${decision}`,
        resourceId: appr.taskId,
        clearanceUsed: appr.requiredClearance,
        payloadHashSha256: signatureSha256,
        status: decision === 'APPROVED' ? 'GRANTED' : 'DENIED',
        metadata: {
          approval_id: appr.id,
          action_type: appr.actionType,
          mode: executionMode,
          dispatched_over_ws: dispatchedOverWs,
        },
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to compute SHA-256 signature.');
    } finally {
      setSigningId(null);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto overflow-y-auto font-mono">
      <div className="flex items-center justify-between pb-4 border-b border-slate-800">
        <div>
          <h1 className="text-lg font-bold text-white uppercase tracking-wider flex items-center space-x-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <span>Cryptographic Audit Ledger & HITL Console</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1 font-sans">
            Immutable SHA-256 audit trail verifying every tool call, decision gate, and clearance boundary.
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <span className="text-[10px] text-slate-500">CLEARANCE FILTER:</span>
          <select
            value={filterClearance}
            onChange={(e) => setFilterClearance(e.target.value)}
            className="px-2.5 py-1 rounded bg-slate-900 border border-slate-800 text-xs text-slate-300 focus:outline-none focus:border-cyan-500"
          >
            <option value="ALL">ALL CLEARANCES</option>
            <option value="INTERNAL">INTERNAL</option>
            <option value="CONFIDENTIAL">CONFIDENTIAL</option>
            <option value="RESTRICTED">RESTRICTED</option>
            <option value="SOVEREIGN_TOP_SECRET">SOVEREIGN TOP SECRET</option>
          </select>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-950/40 border border-rose-700/60 text-rose-200 text-xs flex items-center space-x-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Sovereign Decision Gates Section */}
      {pendingApprovals.length > 0 && (
        <div
          className={`p-5 rounded-xl border backdrop-blur-sm ${
            pendingCount > 0
              ? 'bg-amber-950/20 border-amber-600/40'
              : 'bg-slate-900/40 border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center space-x-2">
              <ShieldAlert
                className={`w-4 h-4 ${
                  pendingCount > 0 ? 'text-amber-400 animate-pulse' : 'text-emerald-400'
                }`}
              />
              <h2
                className={`text-xs font-bold uppercase tracking-wider ${
                  pendingCount > 0 ? 'text-amber-300' : 'text-slate-300'
                }`}
              >
                {pendingCount > 0
                  ? `Pending Sovereign Decision Gates (${pendingCount})`
                  : 'Resolved Sovereign Decision Gates'}
              </h2>
            </div>
            <span
              className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                pendingCount > 0
                  ? 'bg-amber-900 text-amber-200'
                  : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
              }`}
            >
              {pendingCount > 0 ? 'ACTION REQUIRED' : 'ALL SEALED'}
            </span>
          </div>

          <div className="space-y-3">
            {pendingApprovals.map((appr) => (
              <div
                key={appr.id}
                className={`p-4 rounded-lg bg-slate-950 border flex items-center justify-between gap-4 ${
                  appr.status === 'PENDING' ? 'border-amber-700/50' : 'border-slate-800'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center space-x-2 text-xs">
                    <span className="text-amber-400 font-bold">{appr.id}</span>
                    <span className="text-slate-400">|</span>
                    <span className="text-white truncate">{appr.taskTitle}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 font-sans">{appr.impactAssessment}</p>
                  {appr.signatureSha256 && (
                    <p className="text-[10px] text-emerald-400/80 mt-1 truncate">
                      SHA-256: {appr.signatureSha256}
                    </p>
                  )}
                </div>
                {appr.status === 'PENDING' ? (
                  <div className="flex items-center space-x-2 shrink-0">
                    <button
                      type="button"
                      disabled={signingId === appr.id}
                      onClick={() => handleDecision(appr, 'REJECTED')}
                      className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-rose-300 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      DENY
                    </button>
                    <button
                      type="button"
                      disabled={signingId === appr.id}
                      onClick={() => handleDecision(appr, 'APPROVED')}
                      className="px-4 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer shadow-md shadow-amber-500/20 disabled:opacity-50"
                    >
                      {signingId === appr.id ? 'SIGNING...' : 'AUTHORIZE'}
                    </button>
                  </div>
                ) : (
                  <span
                    className={`text-xs px-2.5 py-1 rounded font-bold uppercase shrink-0 ${
                      appr.status === 'APPROVED'
                        ? 'text-emerald-400 bg-emerald-950 border border-emerald-800'
                        : 'text-rose-400 bg-rose-950 border border-rose-800'
                    }`}
                  >
                    {appr.status}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Audit Log Table */}
      <div className="p-5 rounded-xl bg-slate-900/40 border border-slate-800 backdrop-blur-sm">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center space-x-2">
            <Hash className="w-4 h-4 text-cyan-400" />
            <span>Cryptographic Event Records</span>
          </h2>
          <span className="text-[10px] text-slate-500">{filteredLogs.length} AUDIT ENTRIES</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-500 text-[11px] uppercase">
                <th className="pb-2">Timestamp</th>
                <th className="pb-2">Operator ID</th>
                <th className="pb-2">Action</th>
                <th className="pb-2">Clearance</th>
                <th className="pb-2">Status</th>
                <th className="pb-2">Payload SHA-256 Digest</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-900/40 transition-colors">
                  <td className="py-3 text-slate-400 text-[11px]">{log.timestamp.slice(11, 19)}</td>
                  <td className="py-3 text-cyan-400 font-bold">{log.operatorId}</td>
                  <td className="py-3 text-slate-200">{log.action}</td>
                  <td className="py-3 text-[11px] text-slate-300">{log.clearanceUsed}</td>
                  <td className="py-3">
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded border font-bold ${
                        log.status === 'DENIED'
                          ? 'bg-rose-950 text-rose-300 border-rose-800'
                          : 'bg-emerald-950 text-emerald-300 border-emerald-800'
                      }`}
                    >
                      {log.status}
                    </span>
                  </td>
                  <td
                    className="py-3 text-[10px] text-slate-400 font-mono tracking-tight truncate max-w-xs"
                    title={log.payloadHashSha256}
                  >
                    {log.payloadHashSha256}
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
