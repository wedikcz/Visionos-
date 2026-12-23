/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Interactive Bounding Box Overlay
 * Renders normalized [ymin, xmin, ymax, xmax] grounding boxes synced with object cards.
 */

import React from 'react';
import { normalizeBoundingBox } from '../../utils/vlmHelpers';
import type { GroundingObject } from '../../utils/vlmHelpers';

const BOX_COLORS = [
  { border: 'border-cyan-400', bg: 'bg-cyan-400/15', badge: 'bg-cyan-400 text-slate-950' },
  { border: 'border-emerald-400', bg: 'bg-emerald-400/15', badge: 'bg-emerald-400 text-slate-950' },
  { border: 'border-amber-400', bg: 'bg-amber-400/15', badge: 'bg-amber-400 text-slate-950' },
  { border: 'border-violet-400', bg: 'bg-violet-400/15', badge: 'bg-violet-400 text-slate-950' },
  { border: 'border-pink-400', bg: 'bg-pink-400/15', badge: 'bg-pink-400 text-slate-950' },
  { border: 'border-rose-400', bg: 'bg-rose-400/15', badge: 'bg-rose-400 text-slate-950' },
];

interface BoundingBoxOverlayProps {
  objects: GroundingObject[];
  selectedIndex: number | null;
  onSelectIndex: (index: number | null) => void;
}

export const BoundingBoxOverlay: React.FC<BoundingBoxOverlayProps> = ({
  objects,
  selectedIndex,
  onSelectIndex,
}) => {
  return (
    <div className="absolute inset-0 pointer-events-none">
      {objects.map((obj, idx) => {
        const norm = normalizeBoundingBox(obj.box_2d);
        if (!norm) return null;
        const color = BOX_COLORS[idx % BOX_COLORS.length];
        const isSelected = selectedIndex === idx;
        const hasSelection = selectedIndex !== null;

        return (
          <button
            key={`${obj.label}-${idx}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectIndex(isSelected ? null : idx);
            }}
            onMouseEnter={() => onSelectIndex(idx)}
            style={{
              top: norm.top,
              left: norm.left,
              width: norm.width,
              height: norm.height,
            }}
            className={`absolute border-2 rounded-sm pointer-events-auto cursor-pointer transition-all text-left focus:outline-none ${color.border} ${
              isSelected
                ? `${color.bg} ring-2 ring-white/80 z-30`
                : hasSelection
                  ? 'opacity-45 hover:opacity-100 z-10'
                  : 'bg-transparent hover:bg-white/5 z-10'
            }`}
            title={`${obj.label} [${norm.ymin}, ${norm.xmin}, ${norm.ymax}, ${norm.xmax}]`}
          >
            <span
              className={`absolute -top-4 left-0 px-1 py-0 text-[9px] leading-tight font-mono font-bold rounded-t-sm whitespace-nowrap shadow ${color.badge}`}
            >
              {obj.label}
              {obj.confidence !== undefined ? ` ${(obj.confidence * 100).toFixed(0)}%` : ''}
            </span>
          </button>
        );
      })}
    </div>
  );
};
