/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - Audit Ledger & HITL View
 * Tamper-evident cryptographic ledger, SHA-256 hash validation, and sovereign approvals.
 */

import React, { useState } from 'react';
import { ShieldCheck, Lock, Hash, ShieldAlert, CheckCircle, XCircle } from 'lucide-react';
import { useVisionOSStore } from '../../store/visionosStore';

export const AuditLedgerView: React.FC = () => {
  const { auditLogs, pendingApprovals, resolveApproval } = useVisionOSStore();
  const [filterClearance, setFilterClearance] = useState<string>('ALL');

  const filteredLogs = auditLogs.filter(
    (log) => filterClearance === 'ALL' || log.clearanceUsed === filterClearance
  );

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

      {/* Pending Sovereign Approvals Section */}
      {pendingApprovals.length > 0 && (
        <div className="p-5 rounded-xl bg-amber-950/20 border border-amber-600/40 backdrop-blur-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center space-x-2">
              <ShieldAlert className="w-4 h-4 text-amber-400 animate-pulse" />
              <h2 className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                Pending Sovereign Decision Gates ({pendingApprovals.length})
              </h2>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded bg-amber-900 text-amber-200">
              ACTION REQUIRED
            </span>
          </div>

          <div className="space-y-3">
            {pendingApprovals.map((appr) => (
              <div
                key={appr.id}
                className="p-4 rounded-lg bg-slate-950 border border-amber-700/50 flex items-center justify-between"
              >
                <div>
                  <div className="flex items-center space-x-2 text-xs">
                    <span className="text-amber-400 font-bold">{appr.id}</span>
                    <span className="text-slate-400">|</span>
                    <span className="text-white">{appr.taskTitle}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 font-sans">{appr.impactAssessment}</p>
                </div>
                {appr.status === 'PENDING' ? (
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => resolveApproval(appr.id, 'REJECTED')}
                      className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-rose-300 text-xs font-bold cursor-pointer"
                    >
                      DENY
                    </button>
                    <button
                      onClick={() => resolveApproval(appr.id, 'APPROVED')}
                      className="px-4 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer shadow-md shadow-amber-500/20"
                    >
                      AUTHORIZE
                    </button>
                  </div>
                ) : (
                  <span
                    className={`text-xs px-2.5 py-1 rounded font-bold uppercase ${
                      appr.status === 'APPROVED' ? 'text-emerald-400 bg-emerald-950' : 'text-rose-400 bg-rose-950'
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
                    <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800 font-bold">
                      {log.status}
                    </span>
                  </td>
                  <td className="py-3 text-[10px] text-slate-500 font-mono tracking-tighter truncate max-w-xs">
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
