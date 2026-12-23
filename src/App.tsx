/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - Main Application Shell (React 19 + TypeScript + Tailwind CSS v4)
 * Orchestrates executive command deck, real-time telemetry stream,
 * knowledge graph explorer, and sovereign authorization gates.
 */

import React from 'react';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { CommandDeck } from './components/deck/CommandDeck';
import { GraphExplorerView } from './components/views/GraphExplorerView';
import { SwarmMatrixView } from './components/views/SwarmMatrixView';
import { MemoryFabricView } from './components/views/MemoryFabricView';
import { AuditLedgerView } from './components/views/AuditLedgerView';
import { SystemHealthView } from './components/views/SystemHealthView';
import { SpatialInteractionView } from './components/views/SpatialInteractionView';
import { SovereignApprovalModal } from './components/modals/SovereignApprovalModal';
import { GlobalSearchModal } from './components/modals/GlobalSearchModal';
import { useVisionOSStore } from './store/visionosStore';
import { RealtimeProvider } from './context/RealtimeContext';

export default function App() {
  const activeView = useVisionOSStore((s) => s.activeView);

  return (
    <RealtimeProvider>
      <div className="flex flex-col h-screen w-screen bg-slate-950 text-slate-100 overflow-hidden font-sans selection:bg-cyan-500/30 selection:text-cyan-200">
        {/* Executive Command Header */}
        <Header />

        {/* Main Workspace Frame */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left Control Sidebar */}
          <Sidebar />

          {/* Dynamic Viewport Surface */}
          <main className="flex-1 overflow-y-auto bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(14,24,48,0.6),rgba(9,13,22,1))]">
            {activeView === 'command_deck' && <CommandDeck />}
            {activeView === 'graph_explorer' && <GraphExplorerView />}
            {activeView === 'agent_swarms' && <SwarmMatrixView />}
            {activeView === 'memory_fabric' && <MemoryFabricView />}
            {activeView === 'audit_ledger' && <AuditLedgerView />}
            {activeView === 'system_health' && <SystemHealthView />}
            {activeView === 'spatial_vision' && <SpatialInteractionView />}
          </main>
        </div>

        {/* Sovereign Human-in-the-Loop Decision Modal */}
        <SovereignApprovalModal />

        {/* Global Omnisearch Modal (Ctrl+K) */}
        <GlobalSearchModal />
      </div>
    </RealtimeProvider>
  );
}
