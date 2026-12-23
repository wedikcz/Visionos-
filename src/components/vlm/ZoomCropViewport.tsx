/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Interactive Zoom, Pan & Crop-to-Inspect Viewport
 * Supports smooth zoom (1x-4x), pointer panning, normalized bounding box overlays,
 * and drag-to-crop high-resolution sub-frame inspection.
 */

import React, { useState, useRef } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, Crop, Move, Check, X } from 'lucide-react';
import type { GroundingObject, OcrTextBlock } from '../../utils/vlmHelpers';
import type { LoadedMediaFrame } from '../../utils/mediaUtils';
import { BoundingBoxOverlay } from './BoundingBoxOverlay';
import { OcrBlocksOverlay } from './OcrBlocksOverlay';

interface ZoomCropViewportProps {
  frame: LoadedMediaFrame;
  groundingObjects: GroundingObject[];
  showBoxes: boolean;
  selectedBoxIndex: number | null;
  onSelectBoxIndex: (idx: number | null) => void;
  onApplyCrop: (box: [number, number, number, number]) => void;
  onRestoreOriginal?: () => void;
  canRestoreOriginal?: boolean;
  ocrBlocks?: OcrTextBlock[];
  showOcrOverlay?: boolean;
  activeOcrBlockIndex?: number | null;
  onHoverOcrBlockIndex?: (idx: number | null) => void;
  onCopyOcrBlock?: (text: string) => void;
}

export const ZoomCropViewport: React.FC<ZoomCropViewportProps> = ({
  frame,
  groundingObjects,
  showBoxes,
  selectedBoxIndex,
  onSelectBoxIndex,
  onApplyCrop,
  onRestoreOriginal,
  canRestoreOriginal,
  ocrBlocks,
  showOcrOverlay = false,
  activeOcrBlockIndex = null,
  onHoverOcrBlockIndex,
  onCopyOcrBlock,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [tool, setTool] = useState<'pan' | 'crop'>('pan');

  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const cropStartRef = useRef<{ x: number; y: number } | null>(null);
  const [cropRect, setCropRect] = useState<{ ymin: number; xmin: number; ymax: number; xmax: number } | null>(null);

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setCropRect(null);
  };

  const adjustZoom = (delta: number) => {
    setZoom((prev) => {
      const next = Math.max(1, Math.min(4, Number((prev + delta).toFixed(2))));
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const getNormalizedCoords = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const nx = Math.max(0, Math.min(1000, Math.round(((clientX - rect.left) / rect.width) * 1000)));
    const ny = Math.max(0, Math.min(1000, Math.round(((clientY - rect.top) / rect.height) * 1000)));
    return { x: nx, y: ny };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (tool === 'crop') {
      const pt = getNormalizedCoords(e.clientX, e.clientY);
      if (!pt) return;
      cropStartRef.current = pt;
      setCropRect({ ymin: pt.y, xmin: pt.x, ymax: pt.y, xmax: pt.x });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (zoom > 1) {
      setIsPanning(true);
      panStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (tool === 'crop' && cropStartRef.current) {
      const pt = getNormalizedCoords(e.clientX, e.clientY);
      if (!pt) return;
      const start = cropStartRef.current;
      setCropRect({
        ymin: Math.min(start.y, pt.y),
        xmin: Math.min(start.x, pt.x),
        ymax: Math.max(start.y, pt.y),
        xmax: Math.max(start.x, pt.x),
      });
      return;
    }

    if (isPanning) {
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      setPan({ x: panStartRef.current.panX + dx, y: panStartRef.current.panY + dy });
    }
  };

  const handlePointerUp = () => {
    cropStartRef.current = null;
    setIsPanning(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    adjustZoom(e.deltaY < 0 ? 0.25 : -0.25);
  };

  const hasValidCrop =
    cropRect !== null && cropRect.xmax - cropRect.xmin >= 25 && cropRect.ymax - cropRect.ymin >= 25;

  return (
    <div className="w-full flex flex-col">
      {/* Compact Floating Viewport Controls */}
      <div className="px-3 py-1.5 bg-slate-950/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[10px]">
        <div className="flex items-center space-x-1">
          <button
            type="button"
            onClick={() => {
              setTool('pan');
              setCropRect(null);
            }}
            className={`px-2 py-1 rounded flex items-center space-x-1 cursor-pointer ${
              tool === 'pan'
                ? 'bg-cyan-600 text-white font-bold'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
            title="Pan and zoom viewport"
          >
            <Move className="w-3 h-3" />
            <span>Pan</span>
          </button>
          <button
            type="button"
            onClick={() => {
              resetView();
              setTool('crop');
            }}
            className={`px-2 py-1 rounded flex items-center space-x-1 cursor-pointer ${
              tool === 'crop'
                ? 'bg-indigo-600 text-white font-bold'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
            title="Drag rectangle to crop a high-resolution region for inspection"
          >
            <Crop className="w-3 h-3" />
            <span>Crop</span>
          </button>
          {canRestoreOriginal && onRestoreOriginal && (
            <button
              type="button"
              onClick={onRestoreOriginal}
              className="px-2 py-1 rounded bg-amber-950/50 border border-amber-700/70 text-amber-200 hover:bg-amber-900/50 cursor-pointer"
            >
              Restore Full
            </button>
          )}
        </div>

        <div className="flex items-center space-x-1.5">
          {hasValidCrop && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (!cropRect) return;
                  onApplyCrop([cropRect.ymin, cropRect.xmin, cropRect.ymax, cropRect.xmax]);
                  setCropRect(null);
                  setTool('pan');
                }}
                className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center space-x-1 cursor-pointer"
              >
                <Check className="w-3 h-3" />
                <span>Inspect Crop</span>
              </button>
              <button
                type="button"
                onClick={() => setCropRect(null)}
                className="p-1 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-rose-300 cursor-pointer"
                title="Cancel crop"
              >
                <X className="w-3 h-3" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => adjustZoom(-0.5)}
            disabled={zoom <= 1}
            className="p-1 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white cursor-pointer disabled:opacity-40"
            title="Zoom out"
          >
            <ZoomOut className="w-3 h-3" />
          </button>
          <span className="w-10 text-center text-slate-300 font-bold">{zoom.toFixed(1)}×</span>
          <button
            type="button"
            onClick={() => adjustZoom(0.5)}
            disabled={zoom >= 4}
            className="p-1 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white cursor-pointer disabled:opacity-40"
            title="Zoom in"
          >
            <ZoomIn className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={resetView}
            className="p-1 rounded bg-slate-900 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
            title="Reset zoom and pan"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Stage Area */}
      <div
        className="relative flex items-center justify-center overflow-hidden min-h-[380px] p-2 bg-slate-950"
        onWheel={handleWheel}
      >
        <div
          ref={containerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
          className={`relative inline-block max-w-full transition-transform duration-75 ${
            tool === 'crop'
              ? 'cursor-crosshair'
              : zoom > 1
                ? isPanning
                  ? 'cursor-grabbing'
                  : 'cursor-grab'
                : 'cursor-default'
          }`}
        >
          <img
            src={frame.dataUrl}
            alt={frame.label || 'Uploaded visual frame'}
            draggable={false}
            className="max-h-[520px] w-auto max-w-full block select-none"
          />

          {showBoxes && groundingObjects.length > 0 && tool !== 'crop' && (
            <BoundingBoxOverlay
              objects={groundingObjects}
              selectedIndex={selectedBoxIndex}
              onSelectIndex={onSelectBoxIndex}
            />
          )}

          {showOcrOverlay && ocrBlocks && ocrBlocks.length > 0 && tool !== 'crop' && (
            <OcrBlocksOverlay
              blocks={ocrBlocks}
              activeIndex={activeOcrBlockIndex}
              onHoverIndex={(idx) => onHoverOcrBlockIndex?.(idx)}
              onCopyBlockText={(text) => onCopyOcrBlock?.(text)}
            />
          )}

          {cropRect && (
            <div
              style={{
                top: `${cropRect.ymin / 10}%`,
                left: `${cropRect.xmin / 10}%`,
                width: `${(cropRect.xmax - cropRect.xmin) / 10}%`,
                height: `${(cropRect.ymax - cropRect.ymin) / 10}%`,
              }}
              className="absolute border-2 border-dashed border-amber-400 bg-amber-400/15 pointer-events-none"
            />
          )}
        </div>
      </div>
    </div>
  );
};
