/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Browser Media Utilities
 * Handles image loading/resizing, compressed localStorage thumbnails,
 * HTML5 video frame sampling, and annotated bounding-box PNG export.
 */

import { normalizeBoundingBox } from './vlmHelpers';
import type { GroundingObject, VlmImageInput } from './vlmHelpers';

export interface LoadedMediaFrame extends VlmImageInput {
  id: string;
  dataUrl: string;
  thumbnailDataUrl: string;
  width: number;
  height: number;
}

const MAX_UPLOAD_DIMENSION = 1280;
const THUMB_MAX_WIDTH = 320;

export function resizeCanvasToFrame(
  source: HTMLImageElement | HTMLVideoElement,
  sourceWidth: number,
  sourceHeight: number,
  label: string
): LoadedMediaFrame {
  const scale = Math.min(1, MAX_UPLOAD_DIMENSION / Math.max(sourceWidth, sourceHeight, 1));
  const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
  const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
  const base64 = dataUrl.split(',')[1] ?? '';

  // Compact thumbnail for localStorage session preview
  const thumbScale = Math.min(1, THUMB_MAX_WIDTH / Math.max(targetWidth, 1));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = Math.max(1, Math.round(targetWidth * thumbScale));
  thumbCanvas.height = Math.max(1, Math.round(targetHeight * thumbScale));
  const thumbCtx = thumbCanvas.getContext('2d');
  if (thumbCtx) {
    thumbCtx.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
  }
  const thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.55);

  return {
    id: `frame-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    label,
    mimeType: 'image/jpeg',
    base64,
    dataUrl,
    thumbnailDataUrl,
    width: targetWidth,
    height: targetHeight,
  };
}

export async function loadImageFile(file: File): Promise<LoadedMediaFrame> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error(`Unable to decode image file: ${file.name}`));
      element.src = objectUrl;
    });
    return resizeCanvasToFrame(img, img.naturalWidth, img.naturalHeight, file.name);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function sampleVideoFrames(
  file: File,
  frameCount: number
): Promise<LoadedMediaFrame[]> {
  const safeCount = Math.max(2, Math.min(8, Math.round(frameCount)));
  const objectUrl = URL.createObjectURL(file);

  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = objectUrl;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error(`Unable to load video file: ${file.name}`));
    });

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 360;
    const frames: LoadedMediaFrame[] = [];

    for (let i = 0; i < safeCount; i++) {
      const ratio = safeCount === 1 ? 0 : i / (safeCount - 1);
      const timeSec = Math.min(Math.max(0, duration - 0.05), ratio * duration);

      await new Promise<void>((resolve, reject) => {
        const handleSeeked = () => {
          video.removeEventListener('seeked', handleSeeked);
          video.removeEventListener('error', handleErr);
          resolve();
        };
        const handleErr = () => {
          video.removeEventListener('seeked', handleSeeked);
          video.removeEventListener('error', handleErr);
          reject(new Error(`Video seek failed at ${timeSec.toFixed(1)}s`));
        };
        video.addEventListener('seeked', handleSeeked);
        video.addEventListener('error', handleErr);
        video.currentTime = timeSec;
      });

      frames.push(resizeCanvasToFrame(video, width, height, `Frame ${i + 1} (${timeSec.toFixed(1)}s)`));
    }

    return frames;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function loadPdfPages(
  file: File,
  maxPages = 10
): Promise<{ frames: LoadedMediaFrame[]; totalPages: number }> {
  const pdfjsLib = await import('pdfjs-dist');
  const workerUrlMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrlMod.default;

  const bytes = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdfDoc = await loadingTask.promise;
  const totalPages = pdfDoc.numPages;
  const pagesToRender = Math.min(totalPages, Math.max(1, maxPages));
  const frames: LoadedMediaFrame[] = [];

  for (let pageNum = 1; pageNum <= pagesToRender; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(2.0, MAX_UPLOAD_DIMENSION / Math.max(baseViewport.width, baseViewport.height, 1));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable while rendering PDF.');
    }

    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const base64 = dataUrl.split(',')[1] ?? '';

    const thumbScale = Math.min(1, THUMB_MAX_WIDTH / Math.max(canvas.width, 1));
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = Math.max(1, Math.round(canvas.width * thumbScale));
    thumbCanvas.height = Math.max(1, Math.round(canvas.height * thumbScale));
    const thumbCtx = thumbCanvas.getContext('2d');
    if (thumbCtx) {
      thumbCtx.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
    }

    frames.push({
      id: `pdf-${Date.now().toString(36)}-p${pageNum}`,
      label: `${file.name} — Page ${pageNum}/${totalPages}`,
      mimeType: 'image/jpeg',
      base64,
      dataUrl,
      thumbnailDataUrl: thumbCanvas.toDataURL('image/jpeg', 0.55),
      width: canvas.width,
      height: canvas.height,
    });
  }

  return { frames, totalPages };
}

export function buildSpatialCanvasSampleFrame(gesture: string, gazeTarget: string): LoadedMediaFrame {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 640, 360);
    grad.addColorStop(0, '#0b1220');
    grad.addColorStop(1, '#111827');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 640, 360);

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 640; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 360);
      ctx.stroke();
    }
    for (let y = 0; y < 360; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(640, y);
      ctx.stroke();
    }

    // Command Deck mock box
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2;
    ctx.strokeRect(56, 62, 240, 140);
    ctx.fillStyle = 'rgba(8, 145, 178, 0.18)';
    ctx.fillRect(56, 62, 240, 140);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(gazeTarget.slice(0, 24), 72, 102);
    ctx.fillStyle = '#22d3ee';
    ctx.font = '12px monospace';
    ctx.fillText(`GESTURE: ${gesture}`, 72, 128);

    // Secondary Graph Node card
    ctx.strokeStyle = '#818cf8';
    ctx.strokeRect(360, 120, 210, 120);
    ctx.fillStyle = 'rgba(99, 102, 241, 0.16)';
    ctx.fillRect(360, 120, 210, 120);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('Lead Security Node', 376, 158);
    ctx.fillStyle = '#a5b4fc';
    ctx.font = '12px monospace';
    ctx.fillText('Z-Depth: 1.4m', 376, 182);
  }
  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  return {
    id: `sample-${Date.now().toString(36)}`,
    label: 'Spatial HUD Snapshot',
    mimeType: 'image/jpeg',
    base64: dataUrl.split(',')[1] ?? '',
    dataUrl,
    thumbnailDataUrl: dataUrl,
    width: 640,
    height: 360,
  };
}

export async function exportAnnotatedImage(
  frame: LoadedMediaFrame,
  objects: GroundingObject[]
): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('Failed to load frame for annotated export.'));
    element.src = frame.dataUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || frame.width;
  canvas.height = img.naturalHeight || frame.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const palette = ['#22d3ee', '#34d399', '#fbbf24', '#a78bfa', '#f472b6', '#fb7185'];
  objects.forEach((obj, idx) => {
    const norm = normalizeBoundingBox(obj.box_2d);
    if (!norm) return;
    const x = (norm.xmin / 1000) * canvas.width;
    const y = (norm.ymin / 1000) * canvas.height;
    const w = ((norm.xmax - norm.xmin) / 1000) * canvas.width;
    const h = ((norm.ymax - norm.ymin) / 1000) * canvas.height;
    const color = palette[idx % palette.length];

    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, Math.round(canvas.width / 320));
    ctx.strokeRect(x, y, w, h);

    const caption = obj.confidence !== undefined
      ? `${obj.label} ${(obj.confidence * 100).toFixed(0)}%`
      : obj.label;
    ctx.font = `bold ${Math.max(12, Math.round(canvas.width / 52))}px monospace`;
    const metrics = ctx.measureText(caption);
    const labelH = Math.max(20, Math.round(canvas.width / 36));
    const labelY = Math.max(0, y - labelH);
    ctx.fillStyle = color;
    ctx.fillRect(x, labelY, metrics.width + 12, labelH);
    ctx.fillStyle = '#090d16';
    ctx.fillText(caption, x + 6, labelY + labelH - 6);
  });

  return canvas.toDataURL('image/png');
}

export async function cropFrameFromNormalizedBox(
  frame: LoadedMediaFrame,
  box: [number, number, number, number],
  label = 'Cropped Region'
): Promise<LoadedMediaFrame> {
  const norm = normalizeBoundingBox(box);
  if (!norm) {
    throw new Error('Invalid crop region coordinates.');
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('Failed to load frame for cropping.'));
    element.src = frame.dataUrl;
  });

  const srcW = img.naturalWidth || frame.width;
  const srcH = img.naturalHeight || frame.height;
  const sx = Math.max(0, Math.round((norm.xmin / 1000) * srcW));
  const sy = Math.max(0, Math.round((norm.ymin / 1000) * srcH));
  const sw = Math.max(16, Math.min(srcW - sx, Math.round(((norm.xmax - norm.xmin) / 1000) * srcW)));
  const sh = Math.max(16, Math.min(srcH - sy, Math.round(((norm.ymax - norm.ymin) / 1000) * srcH)));

  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  const base64 = dataUrl.split(',')[1] ?? '';

  const thumbScale = Math.min(1, THUMB_MAX_WIDTH / Math.max(sw, 1));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = Math.max(1, Math.round(sw * thumbScale));
  thumbCanvas.height = Math.max(1, Math.round(sh * thumbScale));
  const thumbCtx = thumbCanvas.getContext('2d');
  if (thumbCtx) {
    thumbCtx.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
  }
  const thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.6);

  return {
    id: `crop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    label,
    mimeType: 'image/jpeg',
    base64,
    dataUrl,
    thumbnailDataUrl,
    width: sw,
    height: sh,
  };
}

