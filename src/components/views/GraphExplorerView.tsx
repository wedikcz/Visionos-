/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - Graph Explorer View (Phase 8 Production Ready)
 * Interactive Neo4j knowledge topology powered by Cytoscape.js.
 */

import React from 'react';
import { CytoscapeGraphExplorer } from '../graph/CytoscapeGraphExplorer';

export const GraphExplorerView: React.FC = () => {
  return (
    <div className="h-full w-full flex flex-col overflow-hidden">
      <CytoscapeGraphExplorer />
    </div>
  );
};
