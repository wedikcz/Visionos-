/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Interactive OCR Text Blocks Overlay
 * Highlights detected OCR regions directly on the image for click-to-copy text selection.
 */

import React, { useState } from 'react';
import { normalizeBoundingBox } from '../../utils/vlmHelpers';
import type { OcrTextBlock } from '../../utils/vlmHelpers';

interface OcrBlocksOverlayProps {
  blocks: OcrTextBlock[];
  activeIndex: number | null;
  onHoverIndex: (idx: number | null) => void;
  onCopyBlockText?: (text: string, idx: number) => void;
}

export const OcrBlocksOverlay: React.FC<OcrBlocksOverlayProps> = ({
  blocks,
  activeIndex,
  onHoverIndex,
  onCopyBlockText,
}) => {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const handleClickBlock = async (e: React.MouseEvent, block: OcrTextBlock, idx: number) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(block.text);
    } catch {
      // Clipboard API unavailable
    }
    setCopiedIdx(idx);
    onCopyBlockText?.(block.text, idx);
    window.setTimeout(() => setCopiedIdx((prev) => (prev === idx ? null : prev)), 1300);
  };

  return (
    <div className="absolute inset-0 pointer-events-none">
      {blocks.map((block, idx) => {
        const norm = normalizeBoundingBox(block.box_2d);
        if (!norm) return null;
        const isActive = activeIndex === idx;
        const isCopied = copiedIdx === idx;

        return (
          <button
            key={`${block.text.slice(0, 18)}-${idx}`}
            type="button"
            onClick={(e) => handleClickBlock(e, block, idx)}
            onMouseEnter={() => onHoverIndex(idx)}
            onMouseLeave={() => onHoverIndex(null)}
            style={{
              top: norm.top,
              left: norm.left,
              width: norm.width,
              height: norm.height,
            }}
            className={`absolute rounded-sm pointer-events-auto cursor-pointer transition-all focus:outline-none ${
              isCopied
                ? 'border-2 border-emerald-400 bg-emerald-400/25 z-30'
                : isActive
                  ? 'border-2 border-amber-300 bg-amber-300/20 ring-1 ring-white/80 z-20'
                  : 'border border-cyan-300/70 bg-cyan-400/10 hover:bg-cyan-400/25 hover:border-cyan-200 z-10'
            }`}
            title={`Click to copy: ${block.text}`}
          >
            {(isActive || isCopied) && (
              <span
                className={`absolute -top-4 left-0 px-1 py-0 text-[9px] leading-tight font-mono font-bold rounded-t-sm whitespace-nowrap shadow ${
                  isCopied ? 'bg-emerald-400 text-slate-950' : 'bg-amber-300 text-slate-950'
                }`}
              >
                {isCopied ? 'Copied!' : 'Click to copy'}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
