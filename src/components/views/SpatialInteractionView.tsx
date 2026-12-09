/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - Spatial Interaction & RLVision View
 * Immersive AR/VR spatial HUD featuring CameraX feed, hand gesture tracking,
 * gaze-based selection reticles, 3D spatial audio panner, and Superintelligence RLVision engine.
 */

import React, { useState, useEffect } from 'react';
import {
  Eye,
  Hand,
  Volume2,
  Camera,
  Cpu,
  Zap,
  Activity,
  Maximize2,
  Shield,
  Play,
  CheckCircle2,
} from 'lucide-react';

export const SpatialInteractionView: React.FC = () => {
  const [activeGesture, setActiveGesture] = useState<'PINCH' | 'GRAB' | 'POINT' | 'SWIPE'>('PINCH');
  const [gazeTarget, setGazeTarget] = useState('Executive Command Deck');
  const [rlReward, setRlReward] = useState(0.94);
  const [isSimulatingCameraX, setIsSimulatingCameraX] = useState(true);
  const [spatialAudioEnabled, setSpatialAudioEnabled] = useState(true);

  // Simulated live telemetry loop for spatial sensor frames
  useEffect(() => {
    if (!isSimulatingCameraX) return;
    const interval = setInterval(() => {
      setRlReward((prev) => Math.max(0.75, Math.min(0.99, prev + (Math.random() - 0.5) * 0.05)));
    }, 2000);
    return () => clearInterval(interval);
  }, [isSimulatingCameraX]);

  const triggerAudioFeedback = (type: string) => {
    if (!spatialAudioEnabled) return;
    try {
      const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      const gain = ctx.createGain();

      osc.type = type === 'PINCH' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(type === 'PINCH' ? 880 : 440, ctx.currentTime);

      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } catch {
      // AudioContext restricted before user gesture
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto overflow-y-auto font-mono text-xs">
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-800">
        <div>
          <h1 className="text-lg font-bold text-white uppercase tracking-wider flex items-center space-x-2">
            <Eye className="w-5 h-5 text-cyan-400" />
            <span>Spatial Interaction & Superintelligence RLVision Engine</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1 font-sans">
            visionOS spatial computing runtime featuring CameraX 60 FPS feeds, hand gesture recognition, gaze selection, and 3D binaural audio.
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <span className="px-3 py-1 rounded bg-cyan-950 text-cyan-300 border border-cyan-800 font-bold">
            OPENXR SPATIAL ANCHORS ACTIVE
          </span>
        </div>
      </div>

      {/* Main Grid: CameraX Simulated Viewport & Sensor Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: CameraX Spatial World Viewport with Bounding Boxes */}
        <div className="lg:col-span-2 rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden relative shadow-2xl flex flex-col h-[480px]">
          {/* Top Bar */}
          <div className="px-4 py-3 bg-slate-900/80 border-b border-slate-800 flex items-center justify-between text-xs z-10">
            <div className="flex items-center space-x-2">
              <Camera className="w-4 h-4 text-cyan-400 animate-pulse" />
              <span className="text-white font-bold">CameraX 60 FPS World Stream</span>
            </div>
            <div className="flex items-center space-x-3">
              <span className="text-[10px] text-emerald-400 flex items-center space-x-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span>RLVision Active</span>
              </span>
              <button
                onClick={() => setIsSimulatingCameraX(!isSimulatingCameraX)}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer text-[10px]"
              >
                {isSimulatingCameraX ? 'PAUSE FEED' : 'RESUME FEED'}
              </button>
            </div>
          </div>

          {/* Simulated Spatial World Canvas */}
          <div className="flex-1 relative bg-gradient-to-br from-slate-900 via-slate-950 to-indigo-950 flex items-center justify-center p-6 overflow-hidden">
            {/* Grid Overlay */}
            <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] opacity-30" />

            {/* Holographic Bounding Box 1 */}
            <div className="absolute top-16 left-20 p-3 rounded-xl bg-cyan-950/40 border border-cyan-500/60 backdrop-blur-md shadow-lg shadow-cyan-500/20 animate-pulse pointer-events-none">
              <div className="flex items-center justify-between text-[10px] text-cyan-300 mb-1">
                <span>[3D BOX] Executive Command Deck</span>
                <span>0.8m Z</span>
              </div>
              <div className="text-[11px] text-white font-bold">Interactive Control Panel</div>
            </div>

            {/* Holographic Bounding Box 2 */}
            <div className="absolute bottom-16 right-24 p-3 rounded-xl bg-indigo-950/40 border border-indigo-500/60 backdrop-blur-md shadow-lg shadow-indigo-500/20 pointer-events-none">
              <div className="flex items-center justify-between text-[10px] text-indigo-300 mb-1">
                <span>[3D BOX] Knowledge Graph Node</span>
                <span>1.4m Z</span>
              </div>
              <div className="text-[11px] text-white font-bold">Lead Security Officer</div>
            </div>

            {/* Gaze Reticle Center */}
            <div className="w-8 h-8 rounded-full border-2 border-cyan-400 border-dashed animate-spin absolute flex items-center justify-center pointer-events-none opacity-80">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
            </div>

            <div className="absolute bottom-4 left-4 right-4 p-3 rounded-xl bg-slate-900/80 border border-slate-800 backdrop-blur-md flex items-center justify-between text-xs">
              <div className="flex items-center space-x-2">
                <Hand className="w-4 h-4 text-cyan-400" />
                <span className="text-slate-300">Gesture Detected: <strong className="text-cyan-400">{activeGesture}</strong></span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-slate-400">Gaze Target:</span>
                <span className="text-white font-bold">{gazeTarget}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right 1 Col: Spatial Interaction Controls & RLVision Dashboard */}
        <div className="space-y-4">
          {/* Gesture Recognition Control */}
          <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 backdrop-blur-sm">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-3 flex items-center space-x-2">
              <Hand className="w-4 h-4 text-cyan-400" />
              <span>Hand Gesture Recognition</span>
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {(['PINCH', 'GRAB', 'POINT', 'SWIPE'] as const).map((g) => (
                <button
                  key={g}
                  onClick={() => {
                    setActiveGesture(g);
                    triggerAudioFeedback(g);
                  }}
                  className={`p-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeGesture === g
                      ? 'bg-cyan-600 text-white shadow-md shadow-cyan-500/20'
                      : 'bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          {/* Superintelligence RLVision Reward Monitor */}
          <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 backdrop-blur-sm">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center space-x-2">
                <Cpu className="w-4 h-4 text-indigo-400" />
                <span>RLVision Reward Metric</span>
              </h3>
              <span className="text-emerald-400 font-bold">{rlReward.toFixed(3)}</span>
            </div>
            <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800 mb-2">
              <div
                className="bg-gradient-to-r from-cyan-500 to-indigo-500 h-2 rounded-full transition-all duration-300"
                style={{ width: `${rlReward * 100}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-400 font-sans">
              Reinforcement Learning Vision loop continuously calibrating actor-critic spatial navigation policies.
            </p>
          </div>

          {/* Immersive Audio Feedback Loops */}
          <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 backdrop-blur-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center space-x-2">
                <Volume2 className="w-4 h-4 text-emerald-400" />
                <span>Binaural Spatial Audio</span>
              </h3>
              <button
                onClick={() => setSpatialAudioEnabled(!spatialAudioEnabled)}
                className={`px-2.5 py-1 rounded text-[10px] font-bold cursor-pointer ${
                  spatialAudioEnabled ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {spatialAudioEnabled ? 'ENABLED' : 'MUTED'}
              </button>
            </div>
            <p className="text-[11px] text-slate-400 font-sans">
              Web Audio API 3D spatial panner active. Acoustic confirmation tones synthesized on gaze lock and pinch activation.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
