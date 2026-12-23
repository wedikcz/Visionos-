/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - Interactive Cytoscape.js Knowledge Graph Explorer
 * High-performance graph canvas rendering agents, tasks, concepts, and relationships
 * with COSE physics layout, dynamic category filtering, and neighborhood inspection.
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import cytoscape, { Core, EventObject } from 'cytoscape';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  RefreshCw,
  Search,
  Filter,
  Layers,
  Info,
  Shield,
  Activity,
  Plus,
} from 'lucide-react';
import { useVisionOSStore } from '../../store/visionosStore';
import { KnowledgeGraphNode, KnowledgeGraphEdge } from '../../types/domain';

export const CytoscapeGraphExplorer: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);

  const { graphSnapshot, setGraphSnapshot } = useVisionOSStore();

  const [selectedNode, setSelectedNode] = useState<KnowledgeGraphNode | null>(null);
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentLayout, setCurrentLayout] = useState<'cose' | 'circle' | 'breadthfirst' | 'grid'>('cose');

  // Convert Snapshot to Cytoscape Elements
  const getElements = useCallback(() => {
    const nodes = graphSnapshot.nodes
      .filter((n) => filterCategory === 'ALL' || n.category === filterCategory)
      .filter((n) => !searchQuery || n.label.toLowerCase().includes(searchQuery.toLowerCase()))
      .map((n) => ({
        data: {
          id: n.id,
          label: n.label,
          category: n.category,
          properties: n.properties,
        },
      }));

    const nodeIds = new Set(nodes.map((n) => n.data.id));

    const edges = graphSnapshot.edges
      .filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target))
      .map((e) => ({
        data: {
          id: e.id,
          source: e.source,
          target: e.target,
          label: e.relationship,
          weight: e.weight,
        },
      }));

    return [...nodes, ...edges];
  }, [graphSnapshot, filterCategory, searchQuery]);

  // Initialize Cytoscape Canvas
  useEffect(() => {
    if (!containerRef.current) return;

    const cy = cytoscape({
      container: containerRef.current,
      elements: getElements(),
      style: [
        {
          selector: 'node',
          style: {
            label: 'data(label)',
            color: '#f8fafc',
            'font-family': 'monospace',
            'font-size': '11px',
            'text-valign': 'bottom',
            'text-margin-y': 6,
            'background-color': '#0ea5e9',
            'border-width': 2,
            'border-color': '#38bdf8',
            width: 44,
            height: 44,
          },
        },
        {
          selector: 'node[category = "AGENT"]',
          style: {
            'background-color': '#0284c7',
            'border-color': '#38bdf8',
            'border-width': 3,
            shape: 'hexagon',
            width: 52,
            height: 52,
          },
        },
        {
          selector: 'node[category = "TASK"]',
          style: {
            'background-color': '#d97706',
            'border-color': '#fbbf24',
            shape: 'round-rectangle',
            width: 48,
            height: 40,
          },
        },
        {
          selector: 'node[category = "CONCEPT"]',
          style: {
            'background-color': '#7c3aed',
            'border-color': '#a78bfa',
            shape: 'ellipse',
            width: 42,
            height: 42,
          },
        },
        {
          selector: 'node[category = "ENTITY"]',
          style: {
            'background-color': '#059669',
            'border-color': '#34d399',
            shape: 'diamond',
            width: 46,
            height: 46,
          },
        },
        {
          selector: 'edge',
          style: {
            width: 2,
            'line-color': '#334155',
            'target-arrow-color': '#64748b',
            'target-arrow-shape': 'triangle',
            'curve-style': 'bezier',
            label: 'data(label)',
            'font-size': '9px',
            'font-family': 'monospace',
            color: '#94a3b8',
            'text-rotation': 'autorotate',
            'text-margin-y': -8,
          },
        },
        {
          selector: 'node:selected',
          style: {
            'border-color': '#22d3ee',
            'border-width': 4,
            'background-color': '#06b6d4',
          },
        },
      ],
      layout: {
        name: currentLayout,
        animate: true,
        animationDuration: 500,
        padding: 40,
      },
    });

    cy.on('tap', 'node', (evt: EventObject) => {
      const node = evt.target;
      const data = node.data();
      setSelectedNode({
        id: data.id,
        label: data.label,
        category: data.category,
        properties: data.properties || {},
      });
    });

    cy.on('tap', (evt: EventObject) => {
      if (evt.target === cy) {
        setSelectedNode(null);
      }
    });

    cyRef.current = cy;

    return () => {
      cy.destroy();
    };
  }, [currentLayout, getElements]);

  // Layout runner
  const applyLayout = (name: 'cose' | 'circle' | 'breadthfirst' | 'grid') => {
    setCurrentLayout(name);
    if (cyRef.current) {
      const layout = cyRef.current.layout({
        name,
        animate: true,
        animationDuration: 500,
        padding: 40,
      });
      layout.run();
    }
  };

  const handleZoomIn = () => cyRef.current?.zoom(cyRef.current.zoom() * 1.25);
  const handleZoomOut = () => cyRef.current?.zoom(cyRef.current.zoom() * 0.8);
  const handleFit = () => cyRef.current?.fit(undefined, 40);

  // Quick Inject Node for Interactive Simulation
  const handleAddSimulatedNode = () => {
    const id = `task-${Date.now().toString().slice(-4)}`;
    const newNode: KnowledgeGraphNode = {
      id,
      label: `Task ${id.slice(-4)}`,
      category: 'TASK',
      properties: { priority: 'HIGH', status: 'IN_PROGRESS' },
    };
    const newEdge: KnowledgeGraphEdge = {
      id: `edge-${Date.now().toString().slice(-4)}`,
      source: 'agent-exec-001',
      target: id,
      relationship: 'DELEGATES_TO',
      weight: 1.0,
    };

    setGraphSnapshot({
      nodes: [...graphSnapshot.nodes, newNode],
      edges: [...graphSnapshot.edges, newEdge],
      timestamp: new Date().toISOString(),
    });
  };

  return (
    <div className="flex flex-col h-full w-full font-mono">
      {/* Graph Toolbar */}
      <div className="p-4 bg-slate-900/60 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        {/* Search & Category Filter */}
        <div className="flex items-center space-x-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search topology nodes..."
              className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-cyan-500 w-52"
            />
          </div>

          <div className="flex items-center space-x-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300 focus:outline-none focus:border-cyan-500"
            >
              <option value="ALL">ALL CATEGORIES</option>
              <option value="AGENT">AGENTS ONLY</option>
              <option value="TASK">TASKS ONLY</option>
              <option value="CONCEPT">CONCEPTS</option>
              <option value="ENTITY">ENTITIES</option>
            </select>
          </div>
        </div>

        {/* Layout & Physics Engine Switchers */}
        <div className="flex items-center space-x-2">
          <span className="text-[10px] text-slate-500">LAYOUT:</span>
          {(['cose', 'circle', 'breadthfirst', 'grid'] as const).map((l) => (
            <button
              key={l}
              onClick={() => applyLayout(l)}
              className={`px-2.5 py-1 rounded text-[11px] uppercase cursor-pointer transition-colors ${
                currentLayout === l
                  ? 'bg-cyan-600 text-white font-bold'
                  : 'bg-slate-950 hover:bg-slate-800 text-slate-400 border border-slate-800'
              }`}
            >
              {l}
            </button>
          ))}
        </div>

        {/* View Controls & Action */}
        <div className="flex items-center space-x-2">
          <button
            onClick={handleAddSimulatedNode}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold flex items-center space-x-1.5 cursor-pointer shadow-md shadow-indigo-500/20"
            title="Inject Simulated Node"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>INJECT NODE</span>
          </button>
          <button
            onClick={handleZoomIn}
            className="p-1.5 rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={handleZoomOut}
            className="p-1.5 rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            onClick={handleFit}
            className="p-1.5 rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
            title="Fit View"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Graph Surface & Inspector */}
      <div className="flex flex-1 relative overflow-hidden bg-slate-950">
        <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Node Inspector Drawer */}
        {selectedNode && (
          <div className="absolute right-4 top-4 bottom-4 w-80 rounded-xl bg-slate-900/90 border border-slate-700/80 backdrop-blur-md p-4 shadow-2xl flex flex-col justify-between z-20 overflow-y-auto">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center space-x-2">
                  <Info className="w-4 h-4 text-cyan-400" />
                  <span className="text-xs font-bold text-white uppercase tracking-wider">
                    Node Inspector
                  </span>
                </div>
                <button
                  onClick={() => setSelectedNode(null)}
                  className="text-slate-400 hover:text-white text-xs cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="mt-3 space-y-3 text-xs">
                <div>
                  <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">
                    Label & Category
                  </span>
                  <div className="text-sm font-bold text-white">{selectedNode.label}</div>
                  <span className="inline-block mt-1 text-[10px] px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800 font-bold">
                    {selectedNode.category}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">
                    Unique ID
                  </span>
                  <div className="p-2 rounded bg-slate-950 border border-slate-800 text-slate-300 text-[11px] truncate">
                    {selectedNode.id}
                  </div>
                </div>

                <div>
                  <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">
                    Node Properties
                  </span>
                  <pre className="p-2.5 rounded bg-slate-950 border border-slate-800 text-[11px] text-slate-300 overflow-x-auto max-h-48">
                    {JSON.stringify(selectedNode.properties, null, 2)}
                  </pre>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 text-[10px] text-slate-500 flex items-center justify-between">
              <span>Cytoscape Live Graph</span>
              <span className="text-emerald-400">SYNCHRONIZED</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
