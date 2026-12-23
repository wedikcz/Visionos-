/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Frontier Qwen-VLM Vision Studio & Spatial RLVision
 * Multi-engine multimodal workspace:
 *  - Server-side Gemini Interactions API (gemini-helium with thinking_level & structured JSON schemas)
 *  - Local Ollama proxy (validated loopback / OLLAMA_BASE_URL)
 *  - OpenAI-compatible proxy (OpenRouter, vLLM, LM Studio, llama.cpp; server-side env auth only)
 *  - Interactive Zoom, Pan & Crop-to-Inspect viewport + Bounding Box Overlays
 *  - Custom JSON Schema extraction builder, OCR/Tables, Compare, Video sampling, Live CameraX
 *  - Persistent localStorage sessions with JSON Export / Import
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Eye,
  Upload,
  Camera,
  Video,
  Scan,
  FileText,
  Layers,
  MessageSquare,
  Send,
  Plus,
  Trash2,
  Download,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Server,
  Cloud,
  Volume2,
  Hand,
  X,
  EyeOff,
  Copy,
  Check,
  Sparkles,
  Braces,
  SlidersHorizontal,
  Brain,
  Globe,
  FileUp,
  FileDown,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { useMemoryStore } from '../../store/memoryStore';
import { useVisionOSStore } from '../../store/visionosStore';
import { useVlmStore } from '../../store/vlmStore';
import {
  buildSpatialCanvasSampleFrame,
  cropFrameFromNormalizedBox,
  exportAnnotatedImage,
  loadImageFile,
  loadPdfPages,
  resizeCanvasToFrame,
  sampleVideoFrames,
} from '../../utils/mediaUtils';
import type { LoadedMediaFrame } from '../../utils/mediaUtils';
import {
  buildSessionExportBundle,
  parseSessionImportBundle,
  validateCustomJsonSchema,
} from '../../utils/vlmHelpers';
import type { VlmMode, VlmThinkingLevel } from '../../utils/vlmHelpers';
import { OcrResultsPanel } from '../vlm/OcrResultsPanel';
import { SchemaBuilderPanel } from '../vlm/SchemaBuilderPanel';
import { ZoomCropViewport } from '../vlm/ZoomCropViewport';

type StudioTab = VlmMode | 'camera';

const STUDIO_TABS: Array<{ id: StudioTab; label: string; icon: React.ElementType }> = [
  { id: 'chat', label: 'Visual Chat', icon: MessageSquare },
  { id: 'grounding', label: 'Grounding', icon: Scan },
  { id: 'ocr', label: 'OCR & Tables', icon: FileText },
  { id: 'schema', label: 'Schema', icon: Braces },
  { id: 'compare', label: 'Compare', icon: Layers },
  { id: 'video', label: 'Video Frames', icon: Video },
  { id: 'camera', label: 'Live CameraX', icon: Camera },
];

const THINKING_LEVELS: VlmThinkingLevel[] = ['minimal', 'low', 'medium', 'high'];

const QUICK_PROMPTS: Record<StudioTab, string[]> = {
  chat: [
    'Describe everything visible in detail.',
    'Explain any diagrams, charts, or UI elements.',
    'Identify defects, risks, or anomalies.',
  ],
  grounding: [
    'Detect all interactive UI elements and buttons.',
    'Locate every person, device, and text region.',
    'Find main objects with tight bounding boxes.',
  ],
  ocr: [
    'Transcribe all text verbatim and extract every table.',
    'Extract invoice fields, dates, totals, and line items.',
    'Read code snippets and labels without skipping lines.',
    'Translate all visible text to English.',
    'Fix OCR typos and format as clean Markdown.',
    'Extract key-value pairs as JSON.',
  ],
  schema: [
    'Extract all matching fields strictly per the schema.',
    'Populate missing optional fields carefully without guessing.',
  ],
  compare: [
    'Compare these images and list every visual difference.',
    'Which image shows higher quality or layout regression?',
    'Summarize changes from Image 1 to the latest image.',
  ],
  video: [
    'Summarize the sequence of events across these frames.',
    'Describe key motion, actions, and state transitions.',
    'Spot any unexpected visual change or anomaly.',
  ],
  camera: [
    'Analyze the live scene and detect interactive targets.',
    'Identify hand gesture and recommended spatial action.',
    'Read any visible screens, signs, or documents.',
  ],
};

export const SpatialInteractionView: React.FC = () => {
  const executionMode = useVisionOSStore((s) => s.executionMode);

  const sessions = useVlmStore((s) => s.sessions);
  const activeSessionId = useVlmStore((s) => s.activeSessionId);
  const activeMode = useVlmStore((s) => s.activeMode);
  const activeEngine = useVlmStore((s) => s.activeEngine);
  const ollamaUrl = useVlmStore((s) => s.ollamaUrl);
  const ollamaModel = useVlmStore((s) => s.ollamaModel);
  const openAiCompatUrl = useVlmStore((s) => s.openAiCompatUrl);
  const openAiCompatModel = useVlmStore((s) => s.openAiCompatModel);
  const systemPrompt = useVlmStore((s) => s.systemPrompt);
  const temperature = useVlmStore((s) => s.temperature);
  const maxTokens = useVlmStore((s) => s.maxTokens);
  const thinkingLevel = useVlmStore((s) => s.thinkingLevel);
  const customSchemaText = useVlmStore((s) => s.customSchemaText);
  const showBoxes = useVlmStore((s) => s.showBoxes);
  const selectedBoxIndex = useVlmStore((s) => s.selectedBoxIndex);

  const setActiveMode = useVlmStore((s) => s.setActiveMode);
  const setActiveEngine = useVlmStore((s) => s.setActiveEngine);
  const setOllamaConfig = useVlmStore((s) => s.setOllamaConfig);
  const setOpenAiCompatConfig = useVlmStore((s) => s.setOpenAiCompatConfig);
  const setGenerationControls = useVlmStore((s) => s.setGenerationControls);
  const setCustomSchemaText = useVlmStore((s) => s.setCustomSchemaText);
  const setShowBoxes = useVlmStore((s) => s.setShowBoxes);
  const setSelectedBoxIndex = useVlmStore((s) => s.setSelectedBoxIndex);
  const createSession = useVlmStore((s) => s.createSession);
  const selectSession = useVlmStore((s) => s.selectSession);
  const deleteSession = useVlmStore((s) => s.deleteSession);
  const importSessions = useVlmStore((s) => s.importSessions);
  const appendMessage = useVlmStore((s) => s.appendMessage);
  const updateLastOcrText = useVlmStore((s) => s.updateLastOcrText);
  const addMemory = useMemoryStore((s) => s.addMemory);

  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? sessions[0];

  const [activeTab, setActiveTab] = useState<StudioTab>(activeMode);
  const [frames, setFrames] = useState<LoadedMediaFrame[]>([]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [isPdfMode, setIsPdfMode] = useState(false);
  const [isBatchOcrRunning, setIsBatchOcrRunning] = useState(false);
  const [originalFrame, setOriginalFrame] = useState<LoadedMediaFrame | null>(null);
  const [videoFrameCount, setVideoFrameCount] = useState(4);
  const [prompt, setPrompt] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const [showGenSettings, setShowGenSettings] = useState(false);
  const [activeOcrBlockIndex, setActiveOcrBlockIndex] = useState<number | null>(null);

  // Hybrid backend status
  const [cloudStatus, setCloudStatus] = useState<{
    ready: boolean;
    model: string;
    openAiKeyConfigured: boolean;
  } | null>(null);

  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [ollamaProbeState, setOllamaProbeState] = useState<'idle' | 'probing' | 'ok' | 'error'>('idle');
  const [ollamaProbeMsg, setOllamaProbeMsg] = useState<string | null>(null);

  const [openAiModels, setOpenAiModels] = useState<string[]>([]);
  const [openAiProbeState, setOpenAiProbeState] = useState<'idle' | 'probing' | 'ok' | 'error'>('idle');
  const [openAiProbeMsg, setOpenAiProbeMsg] = useState<string | null>(null);

  // Refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const consoleScrollRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [activeGesture, setActiveGesture] = useState<'PINCH' | 'GRAB' | 'POINT' | 'SWIPE'>('PINCH');
  const [spatialAudioEnabled, setSpatialAudioEnabled] = useState(true);

  const currentMode: VlmMode = activeTab === 'camera' ? 'grounding' : activeTab;

  // Check server-side Gemini & OpenAI-compat key presence (boolean only, never key values)
  useEffect(() => {
    let cancelled = false;
    apiClient
      .getVlmStatus()
      .then((status) => {
        if (!cancelled) {
          setCloudStatus({
            ready: status.cloud_ready,
            model: status.cloud_model,
            openAiKeyConfigured: status.openai_compat_key_configured,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCloudStatus({ ready: false, model: 'gemini-helium', openAiKeyConfigured: false });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep structured cards cleanly visible at the top; scroll chat thread only on narrative tabs
  useEffect(() => {
    if (
      activeTab === 'grounding' ||
      activeTab === 'ocr' ||
      activeTab === 'schema' ||
      activeTab === 'camera'
    ) {
      if (consoleScrollRef.current) {
        consoleScrollRef.current.scrollTop = 0;
      }
      return;
    }
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeSession?.messages.length, activeTab]);

  // Clean up camera stream when leaving Live CameraX tab or unmounting
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (activeTab !== 'camera') {
      stopCamera();
    }
    return () => stopCamera();
  }, [activeTab, stopCamera]);

  const flashNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => setStatusNotice(null), 2600);
  };

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser camera API (getUserMedia) is unavailable in this environment.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Camera access denied or unavailable: ${err.message}. Use "Sample HUD" or upload an image.`
          : 'Camera access denied.'
      );
    }
  };

  const captureCameraFrame = (): LoadedMediaFrame | null => {
    const video = videoRef.current;
    if (!video || !cameraActive || video.videoWidth === 0) return null;
    const frame = resizeCanvasToFrame(
      video,
      video.videoWidth,
      video.videoHeight,
      `CameraX ${new Date().toLocaleTimeString()}`
    );
    setFrames([frame]);
    setOriginalFrame(null);
    return frame;
  };

  const triggerAudioFeedback = (type: string) => {
    if (!spatialAudioEnabled) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      const gain = ctx.createGain();
      osc.type = type === 'PINCH' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(type === 'PINCH' ? 880 : 440, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
      osc.connect(gain);
      if (panner) {
        panner.pan.value = type === 'SWIPE' ? 0.3 : -0.15;
        gain.connect(panner);
        panner.connect(ctx.destination);
      } else {
        gain.connect(ctx.destination);
      }
      osc.start();
      osc.stop(ctx.currentTime + 0.14);
    } catch {
      // Restricted before user interaction
    }
  };

  const handleTabChange = (tab: StudioTab) => {
    setActiveTab(tab);
    setErrorMsg(null);
    setSelectedBoxIndex(null);
    setActiveOcrBlockIndex(null);
    if (tab !== 'camera') {
      setActiveMode(tab);
    }
  };

  const handleImageFiles = useCallback(async (fileList: FileList | File[]) => {
    setErrorMsg(null);
    const allFiles = Array.from(fileList);
    const pdfFile = allFiles.find((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));

    if (pdfFile) {
      try {
        flashNotice(`Rendering PDF pages from ${pdfFile.name}...`);
        const { frames: pdfPages, totalPages } = await loadPdfPages(pdfFile, 10);
        setFrames(pdfPages);
        setActivePageIndex(0);
        setIsPdfMode(true);
        setOriginalFrame(null);
        setSelectedBoxIndex(null);
        setActiveOcrBlockIndex(null);
        flashNotice(
          `Loaded ${pdfPages.length} of ${totalPages} PDF page(s) — click Run or Batch OCR All.`
        );
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to render PDF document.');
      }
      return;
    }

    const files = allFiles.filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      setErrorMsg('Please select valid image (PNG, JPEG, WebP) or PDF files.');
      return;
    }

    try {
      const maxToTake = activeTab === 'compare' ? 4 : 1;
      const loaded = await Promise.all(files.slice(0, maxToTake).map(loadImageFile));
      setFrames((prev) =>
        activeTab === 'compare' ? [...prev, ...loaded].slice(-4) : loaded.slice(0, 1)
      );
      setActivePageIndex(0);
      setIsPdfMode(false);
      setOriginalFrame(null);
      setSelectedBoxIndex(null);
      setActiveOcrBlockIndex(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to decode uploaded image.');
    }
  }, [activeTab, setSelectedBoxIndex]);

  // Clipboard Paste (Ctrl+V / Cmd+V) image loader
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            const named = new File([blob], `clipboard-${Date.now().toString(36)}.png`, {
              type: blob.type || 'image/png',
            });
            imageFiles.push(named);
          }
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        handleImageFiles(imageFiles);
        flashNotice('Pasted image from clipboard into Vision Studio.');
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handleImageFiles]);

  const handleVideoFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    if (!file.type.startsWith('video/')) {
      setErrorMsg('Please select a valid video file (MP4, WebM, MOV).');
      return;
    }
    try {
      const sampled = await sampleVideoFrames(file, videoFrameCount);
      setFrames(sampled);
      setOriginalFrame(null);
      setActiveTab('video');
      setActiveMode('video');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to sample frames from video.');
    }
  };

  const handleLoadSampleFrame = () => {
    setErrorMsg(null);
    const sample = buildSpatialCanvasSampleFrame(activeGesture, 'Executive Command Deck');
    setFrames([sample]);
    setActivePageIndex(0);
    setIsPdfMode(false);
    setOriginalFrame(null);
    setSelectedBoxIndex(null);
    setActiveOcrBlockIndex(null);
  };

  const handleSaveToMemory = async (
    source: 'ocr' | 'schema',
    title: string,
    content: string,
    tags: string[],
    metadata?: Record<string, unknown>
  ) => {
    let embedding: number[] | undefined;
    let embeddingModel: string | undefined;
    if (executionMode === 'live') {
      try {
        const res = await apiClient.generateEmbedding(`${title}\n${content.slice(0, 4000)}`);
        embedding = res.embedding;
        embeddingModel = res.model;
      } catch {
        // Persist memory locally even if embeddings are temporarily unreachable
      }
    }
    addMemory({ title, content, source, tags, embedding, embeddingModel, metadata });
    flashNotice(
      embedding
        ? `Saved ${source.toUpperCase()} result to Memory Fabric & embedded via ${embeddingModel}.`
        : `Saved ${source.toUpperCase()} result to Memory Fabric (local).`
    );
  };

  const handleTranslateOcrText = async (text: string, targetLang: string) => {
    if (!text.trim()) return;
    if (executionMode === 'simulation') {
      updateLastOcrText(activeSession.id, `[SIM TRANSLATION → ${targetLang}]\n${text}`);
      flashNotice(`SIM preview translation generated (${targetLang}).`);
      return;
    }
    setErrorMsg(null);
    try {
      const res = await apiClient.executeCompletion([
        {
          role: 'system',
          content: `Translate the user's OCR text accurately into ${targetLang}. Preserve line breaks, numbers, codes, and structure. Return ONLY the translated text.`,
        },
        { role: 'user', content: text },
      ]);
      updateLastOcrText(activeSession.id, res.content.trim());
      flashNotice(`Translated OCR text to ${targetLang} (${res.latency_ms}ms).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OCR translation failed.');
    }
  };

  const handleBatchOcrAllPages = async () => {
    if (!isPdfMode || frames.length === 0 || isBatchOcrRunning) return;
    setErrorMsg(null);
    setIsBatchOcrRunning(true);
    const mergedTextParts: string[] = [];
    const mergedTables: Array<{ title?: string; headers: string[]; rows: string[][] }> = [];
    const start = Date.now();
    try {
      for (let i = 0; i < frames.length; i++) {
        const pageFrame = frames[i];
        setActivePageIndex(i);
        flashNotice(`Batch OCR page ${i + 1}/${frames.length}...`);
        const res = await apiClient.analyzeVlm({
          engine: activeEngine,
          mode: 'ocr',
          prompt: `Transcribe all text verbatim and extract every table from page ${i + 1}.`,
          images: [{ base64: pageFrame.base64, mimeType: pageFrame.mimeType, label: pageFrame.label }],
          ollamaUrl: activeEngine === 'ollama' ? ollamaUrl : undefined,
          ollamaModel: activeEngine === 'ollama' ? ollamaModel : undefined,
          openAiCompatUrl: activeEngine === 'openai_compat' ? openAiCompatUrl : undefined,
          openAiCompatModel: activeEngine === 'openai_compat' ? openAiCompatModel : undefined,
          generation: {
            systemPrompt: systemPrompt.trim() || undefined,
            temperature,
            maxTokens,
            thinkingLevel,
          },
          simulate: executionMode === 'simulation',
        });
        const pageText = res.ocrResult?.fullText ?? res.text;
        mergedTextParts.push(`--- PAGE ${i + 1} ---\n${pageText}`);
        if (res.ocrResult?.tables) {
          for (const tbl of res.ocrResult.tables) {
            mergedTables.push({ ...tbl, title: `P${i + 1}: ${tbl.title || 'Table'}` });
          }
        }
      }
      const combinedOcr = {
        fullText: mergedTextParts.join('\n\n'),
        language: 'multi',
        tables: mergedTables,
        blocks: [],
      };
      setLastLatencyMs(Date.now() - start);
      appendMessage(
        activeSession.id,
        {
          id: `vlm-pdf-${Date.now()}`,
          role: 'assistant',
          text: combinedOcr.fullText,
          timestamp: new Date().toISOString(),
          mode: 'ocr',
          engine: executionMode === 'simulation' ? 'simulation' : activeEngine,
          modelUsed: executionMode === 'simulation' ? 'visionos-local-sim' : activeEngine,
          ocrResult: combinedOcr,
        },
        { ocrResult: combinedOcr, imageCount: frames.length }
      );
      flashNotice(`Completed batch OCR across ${frames.length} PDF page(s).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Batch PDF OCR failed.');
    } finally {
      setIsBatchOcrRunning(false);
    }
  };

  const handleApplyCrop = async (box: [number, number, number, number]) => {
    const baseFrame = frames[activePageIndex] ?? frames[0];
    if (!baseFrame) return;
    setErrorMsg(null);
    try {
      const cropped = await cropFrameFromNormalizedBox(baseFrame, box, `Crop (${baseFrame.label || 'Frame'})`);
      if (!originalFrame) setOriginalFrame(baseFrame);
      setFrames([cropped]);
      setActivePageIndex(0);
      setIsPdfMode(false);
      setSelectedBoxIndex(null);
      flashNotice(`Cropped ${cropped.width}×${cropped.height}px region — click Run to inspect closely.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to crop image region.');
    }
  };

  const handleRestoreOriginal = () => {
    if (!originalFrame) return;
    setFrames([originalFrame]);
    setOriginalFrame(null);
    setSelectedBoxIndex(null);
  };

  const handleProbeOllama = async () => {
    setOllamaProbeState('probing');
    setOllamaProbeMsg(null);
    try {
      const res = await apiClient.listOllamaModels(ollamaUrl);
      const names = res.models.map((m) => m.name);
      setOllamaModels(names);
      if (names.length > 0 && !names.includes(ollamaModel)) {
        setOllamaConfig(ollamaUrl, names[0]);
      }
      setOllamaProbeState('ok');
      setOllamaProbeMsg(
        names.length > 0
          ? `Connected (${names.length} model${names.length > 1 ? 's' : ''})`
          : 'Connected, no models pulled yet.'
      );
    } catch (err) {
      setOllamaProbeState('error');
      setOllamaProbeMsg(err instanceof Error ? err.message : 'Ollama unreachable.');
    }
  };

  const handleProbeOpenAiCompat = async () => {
    setOpenAiProbeState('probing');
    setOpenAiProbeMsg(null);
    try {
      const res = await apiClient.listOpenAiCompatModels(openAiCompatUrl);
      const ids = res.models.map((m) => m.id);
      setOpenAiModels(ids);
      if (ids.length > 0 && !ids.includes(openAiCompatModel)) {
        setOpenAiCompatConfig(openAiCompatUrl, ids[0]);
      }
      setOpenAiProbeState('ok');
      setOpenAiProbeMsg(
        ids.length > 0
          ? `Connected (${ids.length} model${ids.length > 1 ? 's' : ''})`
          : 'Connected, empty model list.'
      );
    } catch (err) {
      setOpenAiProbeState('error');
      setOpenAiProbeMsg(err instanceof Error ? err.message : 'Endpoint unreachable.');
    }
  };

  const handleExportSessionsJson = () => {
    const bundle = buildSessionExportBundle(sessions);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `visionos-vlm-sessions-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    flashNotice(`Exported ${sessions.length} session(s) as JSON.`);
  };

  const handleImportSessionsJson = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    try {
      const raw = await file.text();
      const parsed = parseSessionImportBundle(raw);
      if (!parsed.valid) {
        setErrorMsg(parsed.error);
        return;
      }
      importSessions(parsed.sessions);
      flashNotice(`Imported ${parsed.sessions.length} session(s) into localStorage.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to read import file.');
    }
  };

  const handleAnalyze = async (overridePrompt?: string) => {
    const effectivePrompt = (overridePrompt ?? prompt).trim() || QUICK_PROMPTS[activeTab][0];
    setErrorMsg(null);

    let customSchema: Record<string, unknown> | undefined;
    if (currentMode === 'schema') {
      const check = validateCustomJsonSchema(customSchemaText);
      if (!check.valid) {
        setErrorMsg(`Fix JSON Schema before running: ${check.error}`);
        return;
      }
      customSchema = check.schema;
    }

    let framesToSend = frames;
    if (isPdfMode && frames[activePageIndex]) {
      framesToSend = [frames[activePageIndex]];
    }
    if (activeTab === 'camera' && cameraActive) {
      const captured = captureCameraFrame();
      if (captured) framesToSend = [captured];
    }

    if (framesToSend.length === 0) {
      if (executionMode === 'simulation') {
        const sample = buildSpatialCanvasSampleFrame(activeGesture, 'Executive Command Deck');
        setFrames([sample]);
        framesToSend = [sample];
      } else {
        setErrorMsg('Upload an image/video, capture a CameraX frame, or click "Sample HUD" first.');
        return;
      }
    }

    setIsAnalyzing(true);
    const nowIso = new Date().toISOString();
    const userMsgId = `vlm-u-${Date.now()}`;

    appendMessage(
      activeSession.id,
      {
        id: userMsgId,
        role: 'user',
        text: effectivePrompt,
        timestamp: nowIso,
        mode: currentMode,
        engine: executionMode === 'simulation' ? 'simulation' : activeEngine,
        thinkingLevel: activeEngine === 'cloud' ? thinkingLevel : undefined,
        imageLabels: framesToSend.map((f) => f.label || 'Frame'),
      },
      {
        thumbnailDataUrl: framesToSend[0]?.thumbnailDataUrl,
        imageCount: framesToSend.length,
      }
    );

    if (!overridePrompt) setPrompt('');

    try {
      const response = await apiClient.analyzeVlm({
        engine: activeEngine,
        mode: currentMode,
        prompt: effectivePrompt,
        images: framesToSend.map((f) => ({
          base64: f.base64,
          mimeType: f.mimeType,
          label: f.label,
        })),
        history:
          currentMode === 'chat'
            ? activeSession.messages.slice(-6).map((m) => ({ role: m.role, text: m.text }))
            : undefined,
        ollamaUrl: activeEngine === 'ollama' ? ollamaUrl : undefined,
        ollamaModel: activeEngine === 'ollama' ? ollamaModel : undefined,
        openAiCompatUrl: activeEngine === 'openai_compat' ? openAiCompatUrl : undefined,
        openAiCompatModel: activeEngine === 'openai_compat' ? openAiCompatModel : undefined,
        generation: {
          systemPrompt: systemPrompt.trim() || undefined,
          temperature,
          maxTokens,
          thinkingLevel,
        },
        customSchema,
        simulate: executionMode === 'simulation',
      });

      setLastLatencyMs(response.latencyMs);
      setSelectedBoxIndex(null);
      setActiveOcrBlockIndex(null);

      appendMessage(
        activeSession.id,
        {
          id: `vlm-a-${Date.now()}`,
          role: 'assistant',
          text: response.text,
          timestamp: new Date().toISOString(),
          mode: response.mode,
          engine: response.engine,
          modelUsed: response.modelUsed,
          thinkingLevel: response.thinkingLevel,
          thoughtSummary: response.thoughtSummary,
          groundingObjects: response.groundingObjects,
          ocrResult: response.ocrResult,
          schemaOutput: response.schemaOutput,
        },
        {
          groundingObjects: response.groundingObjects,
          ocrResult: response.ocrResult,
          schemaOutput: response.schemaOutput,
        }
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Vision analysis request failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleExportAnnotated = async () => {
    const primary = frames[0];
    const boxes = activeSession.lastGrounding ?? [];
    if (!primary || boxes.length === 0) return;
    try {
      const dataUrl = await exportAnnotatedImage(primary, boxes);
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `visionos-grounded-${Date.now()}.png`;
      link.click();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to export annotated PNG.');
    }
  };

  const handleCopyGroundingJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(activeSession.lastGrounding ?? [], null, 2));
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const groundingObjects = activeSession.lastGrounding ?? [];
  const primaryFrame = frames[activePageIndex] ?? frames[0];
  const activeModelPlaceholder =
    activeEngine === 'ollama'
      ? ollamaModel
      : activeEngine === 'openai_compat'
        ? openAiCompatModel
        : cloudStatus?.model ?? 'gemini-helium';

  return (
    <div className="p-5 space-y-4 max-w-[1600px] mx-auto font-mono text-xs">
      {/* Studio Header & 3-Engine Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div>
          <h1 className="text-base sm:text-lg font-bold text-white uppercase tracking-wider flex items-center space-x-2">
            <Eye className="w-5 h-5 text-cyan-400 shrink-0" />
            <span>Qwen-VLM Frontier Vision Studio & Spatial RLVision</span>
          </h1>
          <p className="text-[11px] text-slate-400 mt-0.5 font-sans">
            Hybrid routing (Gemini, Ollama, OpenAI-compatible vLLM/OpenRouter), reasoning depth, zoom/pan/crop inspection, custom JSON Schema extraction, and portable sessions.
          </p>
        </div>

        {/* Engine Controls (NO API key UI fields) */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg bg-slate-900 border border-slate-800 p-0.5">
            <button
              type="button"
              onClick={() => setActiveEngine('cloud')}
              className={`px-2.5 py-1 rounded flex items-center space-x-1.5 cursor-pointer font-bold transition-colors whitespace-nowrap ${
                activeEngine === 'cloud'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Cloud ({cloudStatus?.model ?? 'gemini-helium'})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveEngine('ollama')}
              className={`px-2.5 py-1 rounded flex items-center space-x-1.5 cursor-pointer font-bold transition-colors whitespace-nowrap ${
                activeEngine === 'ollama'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Server className="w-3.5 h-3.5" />
              <span>Ollama</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveEngine('openai_compat')}
              className={`px-2.5 py-1 rounded flex items-center space-x-1.5 cursor-pointer font-bold transition-colors whitespace-nowrap ${
                activeEngine === 'openai_compat'
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>OpenAI-Compat</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowGenSettings((prev) => !prev)}
            className={`px-2.5 py-1 rounded border text-[10px] font-bold flex items-center space-x-1 cursor-pointer whitespace-nowrap ${
              showGenSettings
                ? 'bg-cyan-950/60 text-cyan-300 border-cyan-600'
                : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
            }`}
            title="System prompt, temperature, and max tokens"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Params</span>
          </button>

          <span
            className={`px-2.5 py-1 rounded border text-[10px] font-bold whitespace-nowrap ${
              executionMode === 'simulation'
                ? 'bg-amber-950/50 text-amber-300 border-amber-700'
                : activeEngine === 'cloud'
                  ? cloudStatus?.ready
                    ? 'bg-emerald-950/50 text-emerald-300 border-emerald-700'
                    : 'bg-slate-900 text-slate-400 border-slate-700'
                  : activeEngine === 'ollama'
                    ? ollamaProbeState === 'ok'
                      ? 'bg-emerald-950/50 text-emerald-300 border-emerald-700'
                      : 'bg-slate-900 text-slate-300 border-slate-700'
                    : openAiProbeState === 'ok'
                      ? 'bg-emerald-950/50 text-emerald-300 border-emerald-700'
                      : 'bg-slate-900 text-violet-300 border-violet-700/60'
            }`}
          >
            {executionMode === 'simulation'
              ? 'SIM PREVIEW'
              : activeEngine === 'cloud'
                ? cloudStatus?.ready
                  ? 'CLOUD READY'
                  : 'SERVER KEY UNSET'
                : activeEngine === 'ollama'
                  ? ollamaProbeState === 'ok'
                    ? 'OLLAMA ONLINE'
                    : 'OLLAMA LOCAL'
                  : openAiProbeState === 'ok'
                    ? 'GATEWAY ONLINE'
                    : cloudStatus?.openAiKeyConfigured
                      ? 'ENV KEY SET'
                      : 'COMPAT PROXY'}
          </span>
        </div>
      </div>

      {/* Collapsible Generation Parameters Drawer */}
      {showGenSettings && (
        <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          <div className="lg:col-span-6 space-y-1.5">
            <label className="text-[10px] text-cyan-300 uppercase font-bold block">
              Custom System Prompt (All Engines)
            </label>
            <textarea
              value={systemPrompt}
              onChange={(e) => setGenerationControls({ systemPrompt: e.target.value })}
              rows={2}
              placeholder="e.g. Always cite exact pixel details, prefer concise bullet lists, and flag uncertainty..."
              className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-200 text-xs font-sans focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="lg:col-span-3 space-y-1.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-slate-300 uppercase font-bold">Temperature</span>
              <span className="text-cyan-300 font-bold">{temperature.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={temperature}
              onChange={(e) => setGenerationControls({ temperature: Number(e.target.value) })}
              className="w-full accent-cyan-500"
            />
            <p className="text-[10px] text-slate-500 font-sans">
              Applied to Ollama & OpenAI-compat (Gemini uses Thinking Depth).
            </p>
          </div>

          <div className="lg:col-span-3 space-y-1.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-slate-300 uppercase font-bold">Max Tokens</span>
              <span className="text-cyan-300 font-bold">{maxTokens}</span>
            </div>
            <input
              type="range"
              min={256}
              max={8192}
              step={128}
              value={maxTokens}
              onChange={(e) => setGenerationControls({ maxTokens: Number(e.target.value) })}
              className="w-full accent-indigo-500"
            />
            <p className="text-[10px] text-slate-500 font-sans">
              Output budget for Ollama & OpenAI-compatible runtimes.
            </p>
          </div>
        </div>
      )}

      {/* Optional Local Ollama Configuration Bar */}
      {activeEngine === 'ollama' && (
        <div className="p-3 rounded-xl bg-indigo-950/20 border border-indigo-800/50 flex flex-wrap items-center gap-2.5">
          <div className="flex items-center space-x-1.5 flex-1 min-w-[210px]">
            <label className="text-[10px] text-indigo-300 uppercase shrink-0">URL</label>
            <input
              type="url"
              value={ollamaUrl}
              onChange={(e) => setOllamaConfig(e.target.value, ollamaModel)}
              placeholder="http://localhost:11434"
              className="w-full px-2.5 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 text-xs focus:outline-none focus:border-indigo-400"
            />
          </div>

          <div className="flex items-center space-x-1.5 min-w-[180px]">
            <label className="text-[10px] text-indigo-300 uppercase shrink-0">Model</label>
            {ollamaModels.length > 0 ? (
              <select
                value={ollamaModel}
                onChange={(e) => setOllamaConfig(ollamaUrl, e.target.value)}
                className="px-2.5 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 text-xs focus:outline-none focus:border-indigo-400"
              >
                {ollamaModels.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={ollamaModel}
                onChange={(e) => setOllamaConfig(ollamaUrl, e.target.value)}
                placeholder="qwen2.5vl:7b"
                className="w-40 px-2.5 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 text-xs focus:outline-none focus:border-indigo-400"
              />
            )}
          </div>

          <button
            type="button"
            onClick={handleProbeOllama}
            disabled={ollamaProbeState === 'probing'}
            className="px-3 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${ollamaProbeState === 'probing' ? 'animate-spin' : ''}`} />
            <span>Check Models</span>
          </button>

          {ollamaProbeMsg && (
            <span className={`text-[11px] ${ollamaProbeState === 'ok' ? 'text-emerald-300' : 'text-rose-300'}`}>
              {ollamaProbeMsg}
            </span>
          )}
        </div>
      )}

      {/* Optional OpenAI-Compatible Proxy Configuration Bar (vLLM / OpenRouter / LM Studio) */}
      {activeEngine === 'openai_compat' && (
        <div className="p-3 rounded-xl bg-violet-950/20 border border-violet-800/50 flex flex-wrap items-center gap-2.5">
          <div className="flex items-center space-x-1.5 flex-1 min-w-[240px]">
            <label className="text-[10px] text-violet-300 uppercase shrink-0">Endpoint</label>
            <input
              type="url"
              value={openAiCompatUrl}
              onChange={(e) => setOpenAiCompatConfig(e.target.value, openAiCompatModel)}
              placeholder="https://openrouter.ai/api or http://localhost:8000"
              className="w-full px-2.5 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 text-xs focus:outline-none focus:border-violet-400"
            />
          </div>

          <div className="flex items-center space-x-1.5 min-w-[210px]">
            <label className="text-[10px] text-violet-300 uppercase shrink-0">Model</label>
            {openAiModels.length > 0 ? (
              <select
                value={openAiCompatModel}
                onChange={(e) => setOpenAiCompatConfig(openAiCompatUrl, e.target.value)}
                className="max-w-[240px] px-2.5 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 text-xs focus:outline-none focus:border-violet-400"
              >
                {openAiModels.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={openAiCompatModel}
                onChange={(e) => setOpenAiCompatConfig(openAiCompatUrl, e.target.value)}
                placeholder="qwen/qwen2.5-vl-72b-instruct"
                className="w-56 px-2.5 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 text-xs focus:outline-none focus:border-violet-400"
              />
            )}
          </div>

          <button
            type="button"
            onClick={handleProbeOpenAiCompat}
            disabled={openAiProbeState === 'probing'}
            className="px-3 py-1 rounded bg-violet-600 hover:bg-violet-500 text-white font-bold flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${openAiProbeState === 'probing' ? 'animate-spin' : ''}`} />
            <span>Check Models</span>
          </button>

          <span className="text-[10px] text-slate-400 font-sans">
            Auth uses server <code className="text-violet-300">OPENAI_COMPAT_API_KEY</code> (optional for local vLLM/LM Studio).
          </span>

          {openAiProbeMsg && (
            <span className={`text-[11px] ${openAiProbeState === 'ok' ? 'text-emerald-300' : 'text-rose-300'}`}>
              {openAiProbeMsg}
            </span>
          )}
        </div>
      )}

      {/* Capability Mode Tabs + Session Export/Import Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {STUDIO_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`px-3 py-1.5 rounded-lg flex items-center space-x-1.5 font-bold cursor-pointer transition-all whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-md shadow-cyan-500/20'
                    : 'bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Saved Sessions Switcher + Export/Import JSON */}
        <div className="flex items-center space-x-1.5">
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              handleImportSessionsJson(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <select
            value={activeSession.id}
            onChange={(e) => selectSession(e.target.value)}
            className="max-w-[190px] px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 text-[11px] focus:outline-none focus:border-cyan-500"
            aria-label="Saved Vision Sessions"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} ({s.messages.length})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              createSession(currentMode);
              setFrames([]);
              setOriginalFrame(null);
              setErrorMsg(null);
            }}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-cyan-400 cursor-pointer"
            title="New Vision Session"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleExportSessionsJson}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-emerald-400 cursor-pointer"
            title="Export all sessions as JSON"
          >
            <FileDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-indigo-400 cursor-pointer"
            title="Import sessions JSON bundle"
          >
            <FileUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => deleteSession(activeSession.id)}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/60 border border-slate-800 text-slate-400 hover:text-rose-300 cursor-pointer"
            title="Delete Current Session"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Transient status notice */}
      {statusNotice && (
        <div className="px-3 py-2 rounded-lg bg-emerald-950/40 border border-emerald-700/60 text-emerald-200 text-[11px] flex items-center space-x-2">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT STAGE: Media Viewport + Zoom/Pan/Crop + Overlays */}
        <div className="xl:col-span-7 space-y-3">
          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf,.pdf"
                multiple={activeTab === 'compare'}
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) handleImageFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => {
                  handleVideoFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />

              {activeTab !== 'video' && activeTab !== 'camera' && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{activeTab === 'compare' ? 'Add Images' : 'Upload Image / PDF'}</span>
                </button>
              )}

              {activeTab === 'video' && (
                <>
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Upload Video</span>
                  </button>
                  <label className="flex items-center space-x-2 text-[11px] text-slate-400 px-2">
                    <span>Frames: {videoFrameCount}</span>
                    <input
                      type="range"
                      min={2}
                      max={8}
                      value={videoFrameCount}
                      onChange={(e) => setVideoFrameCount(Number(e.target.value))}
                      className="w-20 accent-cyan-500"
                    />
                  </label>
                </>
              )}

              {activeTab === 'camera' && (
                <>
                  <button
                    type="button"
                    onClick={cameraActive ? stopCamera : startCamera}
                    className={`px-3 py-1.5 rounded-lg font-bold flex items-center space-x-1.5 cursor-pointer ${
                      cameraActive
                        ? 'bg-rose-600 hover:bg-rose-500 text-white'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{cameraActive ? 'Stop Camera' : 'Start Camera'}</span>
                  </button>
                  {cameraActive && (
                    <button
                      type="button"
                      onClick={() => {
                        captureCameraFrame();
                        triggerAudioFeedback(activeGesture);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer"
                    >
                      Capture Frame
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={handleLoadSampleFrame}
                className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-cyan-300 font-bold flex items-center space-x-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Sample HUD</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {primaryFrame &&
                activeTab !== 'compare' &&
                activeTab !== 'video' &&
                ((currentMode === 'ocr' && (activeSession.lastOcr?.blocks?.length ?? 0) > 0) ||
                  (currentMode !== 'ocr' && groundingObjects.length > 0)) && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowBoxes(!showBoxes)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 flex items-center space-x-1 cursor-pointer"
                    >
                      {showBoxes ? <Eye className="w-3.5 h-3.5 text-cyan-400" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>
                        {showBoxes
                          ? currentMode === 'ocr'
                            ? 'Hide OCR'
                            : 'Hide Boxes'
                          : currentMode === 'ocr'
                            ? 'Show OCR'
                            : 'Show Boxes'}
                      </span>
                    </button>
                    {currentMode !== 'ocr' && groundingObjects.length > 0 && (
                      <button
                        type="button"
                        onClick={handleExportAnnotated}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-emerald-300 flex items-center space-x-1 cursor-pointer"
                        title="Download PNG with bounding boxes"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>PNG</span>
                      </button>
                    )}
                  </>
                )}

              {frames.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFrames([]);
                    setOriginalFrame(null);
                    setSelectedBoxIndex(null);
                  }}
                  className="p-1.5 rounded-lg bg-slate-950 hover:bg-rose-950/60 border border-slate-800 text-slate-400 hover:text-rose-300 cursor-pointer"
                  title="Clear Frames"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Interactive Stage Canvas */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (activeTab === 'video' && e.dataTransfer.files[0]?.type.startsWith('video/')) {
                handleVideoFile(e.dataTransfer.files[0]);
              } else {
                handleImageFiles(e.dataTransfer.files);
              }
            }}
            className={`relative min-h-[420px] rounded-2xl bg-slate-950 border overflow-hidden flex items-center justify-center transition-colors ${
              isDragging ? 'border-cyan-400 bg-cyan-950/20' : 'border-slate-800'
            }`}
          >
            {activeTab === 'camera' && cameraActive ? (
              <div className="relative w-full">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full max-h-[520px] object-contain bg-black"
                />
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="w-8 h-8 rounded-full border-2 border-cyan-400/80 border-dashed animate-spin" />
                </div>
              </div>
            ) : activeTab === 'compare' && frames.length > 0 ? (
              <div className="w-full p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {frames.map((frame, idx) => (
                  <div key={frame.id} className="relative rounded-xl overflow-hidden border border-slate-800 bg-slate-900">
                    <img src={frame.dataUrl} alt={frame.label || `Image ${idx + 1}`} className="w-full h-52 object-contain bg-black" />
                    <div className="px-2.5 py-1.5 bg-slate-950/90 flex items-center justify-between text-[10px]">
                      <span className="text-cyan-300 font-bold truncate">#{idx + 1} {frame.label}</span>
                      <button
                        type="button"
                        onClick={() => setFrames((prev) => prev.filter((f) => f.id !== frame.id))}
                        className="text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : activeTab === 'video' && frames.length > 0 ? (
              <div className="w-full p-3 grid grid-cols-2 md:grid-cols-4 gap-2.5">
                {frames.map((frame, idx) => (
                  <div key={frame.id} className="rounded-lg overflow-hidden border border-slate-800 bg-slate-900">
                    <img src={frame.dataUrl} alt={frame.label || `Frame ${idx + 1}`} className="w-full h-32 object-cover bg-black" />
                    <div className="px-2 py-1 bg-slate-950/90 text-[10px] text-cyan-300 truncate">
                      {frame.label}
                    </div>
                  </div>
                ))}
              </div>
            ) : primaryFrame ? (
              <ZoomCropViewport
                frame={primaryFrame}
                groundingObjects={groundingObjects}
                showBoxes={showBoxes && currentMode !== 'ocr'}
                selectedBoxIndex={selectedBoxIndex}
                onSelectBoxIndex={setSelectedBoxIndex}
                onApplyCrop={handleApplyCrop}
                onRestoreOriginal={handleRestoreOriginal}
                canRestoreOriginal={Boolean(originalFrame)}
                ocrBlocks={activeSession.lastOcr?.blocks}
                showOcrOverlay={currentMode === 'ocr' && showBoxes}
                activeOcrBlockIndex={activeOcrBlockIndex}
                onHoverOcrBlockIndex={setActiveOcrBlockIndex}
                onCopyOcrBlock={(text) => flashNotice(`Copied OCR block: "${text.slice(0, 42)}"`)}
              />
            ) : (
              <div className="text-center p-8 space-y-3 max-w-md">
                <div className="w-12 h-12 mx-auto rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center">
                  {activeTab === 'video' ? (
                    <Video className="w-6 h-6 text-cyan-400" />
                  ) : activeTab === 'camera' ? (
                    <Camera className="w-6 h-6 text-cyan-400" />
                  ) : (
                    <Upload className="w-6 h-6 text-cyan-400" />
                  )}
                </div>
                <div className="text-sm text-white font-bold">
                  {activeTab === 'video'
                    ? 'Drop a video to sample chronological frames'
                    : activeTab === 'camera'
                      ? 'Start live CameraX stream or load Sample HUD'
                      : 'Drop an image here or click Upload Image'}
                </div>
                <p className="text-[11px] text-slate-400 font-sans">
                  Supports PNG, JPEG, WebP, multi-page PDF OCR, Ctrl+V clipboard paste, up to 4 images in Compare mode, and MP4/WebM video sampling.
                </p>
                {cameraError && (
                  <div className="p-2.5 rounded-lg bg-rose-950/40 border border-rose-700/60 text-rose-200 text-[11px] text-left">
                    {cameraError}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Multi-Page PDF Switcher & Batch OCR Strip */}
          {isPdfMode && frames.length > 0 && (
            <div className="p-2.5 rounded-xl bg-slate-900/70 border border-indigo-800/50 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center space-x-2">
                  <span className="text-indigo-300 font-bold uppercase">
                    PDF Page {activePageIndex + 1} / {frames.length}
                  </span>
                  <button
                    type="button"
                    disabled={activePageIndex === 0}
                    onClick={() => setActivePageIndex((p) => Math.max(0, p - 1))}
                    className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-slate-300 cursor-pointer disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={activePageIndex >= frames.length - 1}
                    onClick={() => setActivePageIndex((p) => Math.min(frames.length - 1, p + 1))}
                    className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-slate-300 cursor-pointer disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
                <button
                  type="button"
                  disabled={isBatchOcrRunning || isAnalyzing}
                  onClick={handleBatchOcrAllPages}
                  className="px-3 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {isBatchOcrRunning ? 'Running Batch OCR...' : `Batch OCR All (${frames.length} pages)`}
                </button>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {frames.map((pg, idx) => (
                  <button
                    key={pg.id}
                    type="button"
                    onClick={() => setActivePageIndex(idx)}
                    className={`shrink-0 rounded-lg overflow-hidden border-2 cursor-pointer transition-all ${
                      idx === activePageIndex ? 'border-cyan-400' : 'border-slate-800 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={pg.thumbnailDataUrl} alt={`PDF page ${idx + 1}`} className="h-14 w-11 object-cover bg-white" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Spatial Gesture & Binaural Audio Strip (in CameraX tab) */}
          {activeTab === 'camera' && (
            <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center space-x-2">
                <Hand className="w-4 h-4 text-cyan-400" />
                <span className="text-[11px] text-slate-400">Gesture:</span>
                {(['PINCH', 'GRAB', 'POINT', 'SWIPE'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setActiveGesture(g);
                      triggerAudioFeedback(g);
                    }}
                    className={`px-2.5 py-1 rounded text-[10px] font-bold cursor-pointer ${
                      activeGesture === g
                        ? 'bg-cyan-600 text-white'
                        : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setSpatialAudioEnabled(!spatialAudioEnabled)}
                className={`px-2.5 py-1 rounded text-[10px] font-bold flex items-center space-x-1 cursor-pointer ${
                  spatialAudioEnabled
                    ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                    : 'bg-slate-900 text-slate-400 border border-slate-700'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{spatialAudioEnabled ? 'AUDIO ON' : 'MUTED'}</span>
              </button>
            </div>
          )}
        </div>

        {/* RIGHT PANEL: Results, Schema Builder, Grounding Chips & Chat */}
        <div className="xl:col-span-5 flex flex-col rounded-2xl bg-slate-900/60 border border-slate-800 overflow-hidden h-[660px]">
          {/* Panel Header */}
          <div className="px-4 py-3 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="font-bold text-white uppercase tracking-wider">
                {STUDIO_TABS.find((t) => t.id === activeTab)?.label} Console
              </span>
              {lastLatencyMs !== null && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-emerald-400">
                  {lastLatencyMs}ms
                </span>
              )}
            </div>
            <span className="text-[10px] text-slate-500">
              {activeSession.messages.length} turns • localStorage
            </span>
          </div>

          {/* Scrollable Intelligence Area */}
          <div ref={consoleScrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
            {errorMsg && (
              <div className="shrink-0 p-3 rounded-xl bg-rose-950/40 border border-rose-700/60 text-rose-200 flex items-start space-x-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span className="text-[11px] leading-relaxed">{errorMsg}</span>
              </div>
            )}

            {/* Custom JSON Schema Builder */}
            {currentMode === 'schema' && (
              <SchemaBuilderPanel
                schemaText={customSchemaText}
                onChangeSchemaText={setCustomSchemaText}
                lastSchemaOutput={activeSession.lastSchemaOutput}
                onSaveToMemory={(outputJson) =>
                  handleSaveToMemory(
                    'schema',
                    `Schema: ${primaryFrame?.label || activeSession.title}`,
                    outputJson,
                    ['schema', 'vlm', currentMode],
                    { sessionId: activeSession.id }
                  )
                }
              />
            )}

            {/* Interactive Grounding Object List */}
            {groundingObjects.length > 0 && (currentMode === 'grounding' || activeTab === 'camera') && (
              <div className="shrink-0 p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-cyan-300 uppercase">
                    Grounded Objects ({groundingObjects.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyGroundingJson}
                    className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-300 flex items-center space-x-1 cursor-pointer"
                  >
                    {copiedJson ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedJson ? 'Copied' : 'JSON'}</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-1.5 max-h-44 overflow-y-auto">
                  {groundingObjects.map((obj, idx) => {
                    const isSelected = selectedBoxIndex === idx;
                    return (
                      <button
                        key={`${obj.label}-${idx}`}
                        type="button"
                        onClick={() => setSelectedBoxIndex(isSelected ? null : idx)}
                        className={`w-full p-2 rounded-lg border text-left flex items-center justify-between cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-cyan-950/40 border-cyan-500 text-white'
                            : 'bg-slate-900/70 border-slate-800 hover:border-slate-600 text-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[11px] truncate">{obj.label}</div>
                          <div className="text-[10px] text-slate-400">
                            [{obj.box_2d.join(', ')}]
                            {obj.category ? ` • ${obj.category}` : ''}
                          </div>
                        </div>
                        {obj.confidence !== undefined && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800 shrink-0">
                            {(obj.confidence * 100).toFixed(0)}%
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* OCR & Extracted Tables */}
            {activeSession.lastOcr && currentMode === 'ocr' && (
              <div className="shrink-0">
                <OcrResultsPanel
                  ocrResult={activeSession.lastOcr}
                  activeBlockIndex={activeOcrBlockIndex}
                  onHoverBlockIndex={setActiveOcrBlockIndex}
                  onUpdateText={(nextText) => updateLastOcrText(activeSession.id, nextText)}
                  onTranslateText={handleTranslateOcrText}
                  onSaveToMemory={(text, meta) =>
                    handleSaveToMemory(
                      'ocr',
                      `OCR: ${primaryFrame?.label || activeSession.title}`,
                      text,
                      ['ocr', meta.language || 'text'],
                      { sessionId: activeSession.id, blockCount: meta.blockCount, entities: meta.entities }
                    )
                  }
                />
              </div>
            )}

            {/* Multi-Turn Thread */}
            {activeSession.messages.length === 0 ? (
              <div className="p-5 rounded-xl bg-slate-950/60 border border-dashed border-slate-800 text-center space-y-2">
                <p className="text-slate-300 font-bold">Ready for frontier multimodal inference</p>
                <p className="text-[11px] text-slate-500 font-sans">
                  Load an image, video, or Sample HUD, pick your thinking depth, then run a prompt or custom JSON schema extraction.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeSession.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-3 rounded-xl border text-[11px] leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-indigo-950/40 border-indigo-800/60 text-indigo-100 ml-6'
                        : 'bg-slate-950 border-slate-800 text-slate-200 mr-2'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1 text-[10px] text-slate-400">
                      <span className="font-bold uppercase flex items-center space-x-1.5">
                        <span>{msg.role === 'user' ? 'You' : msg.modelUsed || 'VisionOS VLM'}</span>
                        {msg.thinkingLevel && (
                          <span className="px-1.5 py-0.2 rounded bg-cyan-950/70 text-cyan-300 border border-cyan-800/60 font-normal">
                            {msg.thinkingLevel}
                          </span>
                        )}
                      </span>
                      <span className="flex items-center space-x-1.5">
                        {msg.engine === 'simulation' && (
                          <span className="px-1.5 py-0.2 rounded bg-amber-950 text-amber-300 border border-amber-800">
                            SIM
                          </span>
                        )}
                        {msg.role === 'assistant' && msg.engine !== 'simulation' && (
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                        )}
                        <span>{msg.timestamp.slice(11, 19)}</span>
                      </span>
                    </div>

                    {msg.thoughtSummary && (
                      <details className="mb-2 rounded-lg bg-slate-900/70 border border-slate-800 p-2 text-[10px]">
                        <summary className="cursor-pointer text-cyan-300 font-bold flex items-center space-x-1">
                          <Brain className="w-3 h-3" />
                          <span>Reasoning Summary</span>
                        </summary>
                        <p className="mt-1.5 text-slate-400 whitespace-pre-wrap font-sans">
                          {msg.thoughtSummary}
                        </p>
                      </details>
                    )}

                    <div className="whitespace-pre-wrap break-words font-sans text-xs">
                      {msg.text}
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
            )}
          </div>

          {/* Thinking Depth + Quick Prompt Chips + Composer */}
          <div className="p-3 bg-slate-950/90 border-t border-slate-800 space-y-2.5">
            {activeEngine === 'cloud' && (
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="flex items-center space-x-1 text-slate-400 uppercase font-bold">
                  <Brain className="w-3 h-3 text-cyan-400" />
                  <span>Thinking</span>
                </span>
                <div className="flex items-center space-x-1">
                  {THINKING_LEVELS.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setGenerationControls({ thinkingLevel: lvl })}
                      className={`px-2 py-0.5 rounded uppercase font-bold cursor-pointer transition-colors ${
                        thinkingLevel === lvl
                          ? 'bg-cyan-600 text-white'
                          : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {QUICK_PROMPTS[activeTab].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => handleAnalyze(chip)}
                  className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10px] text-slate-300 hover:text-cyan-300 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {chip}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAnalyze();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={`Ask ${activeModelPlaceholder} about the visual input...`}
                className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-500 font-sans"
              />
              <button
                type="submit"
                disabled={isAnalyzing}
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-bold flex items-center space-x-1.5 cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isAnalyzing ? 'Running...' : 'Run'}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
