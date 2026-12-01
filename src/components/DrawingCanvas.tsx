import React, { useEffect, useRef, useState } from 'react';
import {
  Eraser,
  PenTool,
  Undo2,
  Redo2,
  Trash2,
  RotateCcw,
  Grid,
  Sparkles,
  Shuffle,
} from 'lucide-react';

interface DrawingCanvasProps {
  onRecognize?: (dataUrl: string) => void;
  onCanvasChange?: (dataUrl: string, hasStrokes: boolean) => void;
  onLoadRandomMnist?: (drawImageOntoCanvas: (base64Png: string) => void) => void;
  recognizeLabel?: string;
  isBusy?: boolean;
  compact?: boolean;
}

export const DrawingCanvas: React.FC<DrawingCanvasProps> = ({
  onRecognize,
  onCanvasChange,
  onLoadRandomMnist,
  recognizeLabel = 'Recognize Digit',
  isBusy = false,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [tool, setTool] = useState<'pen' | 'eraser'>('pen');
  const [brushSize, setBrushSize] = useState<number>(18);
  const [smoothing, setSmoothing] = useState<number>(65);
  const [showGuide, setShowGuide] = useState<boolean>(true);
  const [undoCount, setUndoCount] = useState<number>(0);
  const [redoCount, setRedoCount] = useState<number>(0);

  const undoStackRef = useRef<ImageData[]>([]);
  const redoStackRef = useRef<ImageData[]>([]);
  const pointsRef = useRef<{ x: number; y: number }[]>([]);

  const SIZE = 320;
  const PAPER_BG = '#FFFEFA';
  const INK_COLOR = '#252922';

  const syncCounts = () => {
    setUndoCount(undoStackRef.current.length);
    setRedoCount(redoStackRef.current.length);
  };

  const emitChange = () => {
    const canvas = canvasRef.current;
    if (!canvas || !onCanvasChange) return;
    onCanvasChange(canvas.toDataURL('image/png'), undoStackRef.current.length > 0);
  };

  const resetBlankPaper = (clearHistory = true) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = PAPER_BG;
    ctx.fillRect(0, 0, SIZE, SIZE);
    if (clearHistory) {
      undoStackRef.current = [];
      redoStackRef.current = [];
      syncCounts();
    }
    emitChange();
  };

  useEffect(() => {
    resetBlankPaper(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pushSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    undoStackRef.current.push(ctx.getImageData(0, 0, SIZE, SIZE));
    if (undoStackRef.current.length > 30) {
      undoStackRef.current.shift();
    }
    redoStackRef.current = [];
    syncCounts();
  };

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * SIZE,
      y: ((e.clientY - rect.top) / rect.height) * SIZE,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    pushSnapshot();
    canvas.setPointerCapture(e.pointerId);

    const pt = getPoint(e);
    pointsRef.current = [pt];
    setIsDrawing(true);

    const strokeColor = tool === 'eraser' ? PAPER_BG : INK_COLOR;
    const width = tool === 'eraser' ? brushSize * 1.45 : brushSize;
    ctx.fillStyle = strokeColor;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, width / 2, 0, Math.PI * 2);
    ctx.fill();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pt = getPoint(e);
    const pts = pointsRef.current;
    pts.push(pt);

    const strokeColor = tool === 'eraser' ? PAPER_BG : INK_COLOR;
    const width = tool === 'eraser' ? brushSize * 1.45 : brushSize;

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (smoothing > 15 && pts.length >= 3) {
      const p0 = pts[pts.length - 3];
      const p1 = pts[pts.length - 2];
      const p2 = pts[pts.length - 1];
      const mid1 = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
      const mid2 = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      ctx.beginPath();
      ctx.moveTo(mid1.x, mid1.y);
      ctx.quadraticCurveTo(p1.x, p1.y, mid2.x, mid2.y);
      ctx.stroke();
    } else if (pts.length >= 2) {
      const prev = pts[pts.length - 2];
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    setIsDrawing(false);
    pointsRef.current = [];
    emitChange();
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || undoStackRef.current.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    redoStackRef.current.push(ctx.getImageData(0, 0, SIZE, SIZE));
    const prev = undoStackRef.current.pop()!;
    ctx.putImageData(prev, 0, 0);
    syncCounts();
    emitChange();
  };

  const handleRedo = () => {
    const canvas = canvasRef.current;
    if (!canvas || redoStackRef.current.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    undoStackRef.current.push(ctx.getImageData(0, 0, SIZE, SIZE));
    const next = redoStackRef.current.pop()!;
    ctx.putImageData(next, 0, 0);
    syncCounts();
    emitChange();
  };

  const handleClear = () => {
    pushSnapshot();
    resetBlankPaper(false);
  };

  const handleFullReset = () => {
    setTool('pen');
    setBrushSize(18);
    setSmoothing(65);
    resetBlankPaper(true);
  };

  const drawMnistOntoCanvas = (base64Png: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      pushSnapshot();
      // Draw MNIST sample (white-on-black) inverted onto paper-white canvas for natural inspection
      const temp = document.createElement('canvas');
      temp.width = SIZE;
      temp.height = SIZE;
      const tctx = temp.getContext('2d')!;
      tctx.imageSmoothingEnabled = true;
      tctx.drawImage(img, 36, 36, SIZE - 72, SIZE - 72);
      const data = tctx.getImageData(0, 0, SIZE, SIZE);
      const px = data.data;
      for (let i = 0; i < px.length; i += 4) {
        const lum = px[i];
        // Map black background (0) -> PAPER_BG (#FFFEFA), white ink (255) -> INK_COLOR (#252922)
        const t = lum / 255;
        px[i] = Math.round(255 * (1 - t) + 37 * t);
        px[i + 1] = Math.round(254 * (1 - t) + 41 * t);
        px[i + 2] = Math.round(250 * (1 - t) + 34 * t);
        px[i + 3] = 255;
      }
      ctx.putImageData(data, 0, 0);
      emitChange();
    };
    img.src = base64Png;
  };

  return (
    <div className="space-y-4">
      {/* Tool & Slider Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-xl bg-[#EAE5D9] border border-[#DDD8CC]">
          <button
            type="button"
            onClick={() => setTool('pen')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              tool === 'pen'
                ? 'bg-[#173F35] text-[#FFFEFA]'
                : 'text-[#252922] hover:bg-[#FFFEFA]/60'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
            <span>Ink Pen</span>
          </button>
          <button
            type="button"
            onClick={() => setTool('eraser')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              tool === 'eraser'
                ? 'bg-[#D97745] text-[#FFFEFA]'
                : 'text-[#252922] hover:bg-[#FFFEFA]/60'
            }`}
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Eraser</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="flex items-center gap-2 text-[#77766E]">
            <span>Thickness</span>
            <input
              type="range"
              min={6}
              max={34}
              step={2}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-20 accent-[#173F35] cursor-pointer"
            />
            <span className="font-mono-num text-[#252922] w-8">{brushSize}px</span>
          </label>

          {!compact && (
            <label className="flex items-center gap-2 text-[#77766E]">
              <span>Smoothing</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={smoothing}
                onChange={(e) => setSmoothing(Number(e.target.value))}
                className="w-20 accent-[#173F35] cursor-pointer"
              />
              <span className="font-mono-num text-[#252922] w-8">{smoothing}%</span>
            </label>
          )}
        </div>
      </div>

      {/* Drawing Surface */}
      <div
        className={`relative mx-auto w-full ${
          compact ? 'max-w-[260px]' : 'max-w-[336px]'
        } aspect-square rounded-2xl border-2 border-[#DDD8CC] bg-[#FFFEFA] overflow-hidden shadow-inner`}
      >
        <canvas
          ref={canvasRef}
          width={SIZE}
          height={SIZE}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-full cursor-crosshair touch-none block"
        />

        {showGuide && (
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-[#DDD8CC]" />
            <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-[#DDD8CC]" />
            <div className="absolute inset-7 rounded-xl border border-dashed border-[#DDD8CC]/80" />
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoCount === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#EAE5D9] hover:bg-[#DDD8CC] text-[#252922] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            title="Undo stroke"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Undo</span>
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoCount === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#EAE5D9] hover:bg-[#DDD8CC] text-[#252922] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            title="Redo stroke"
          >
            <Redo2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Redo</span>
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#EAE5D9] hover:bg-[#DDD8CC] text-[#252922] cursor-pointer"
            title="Clear canvas"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
          <button
            type="button"
            onClick={handleFullReset}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#EAE5D9] hover:bg-[#DDD8CC] text-[#252922] cursor-pointer"
            title="Reset tools and canvas"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowGuide((g) => !g)}
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              showGuide
                ? 'bg-[#173F35]/10 text-[#173F35] border-[#173F35]/30'
                : 'bg-[#EAE5D9] text-[#77766E] border-[#DDD8CC]'
            }`}
            title="Toggle center guide"
            aria-label="Toggle center guide"
          >
            <Grid className="w-3.5 h-3.5" />
          </button>
          {onLoadRandomMnist && (
            <button
              type="button"
              onClick={() => onLoadRandomMnist(drawMnistOntoCanvas)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#A8B5A0]/30 hover:bg-[#A8B5A0]/45 text-[#173F35] border border-[#A8B5A0]/50 cursor-pointer"
              title="Load a real random MNIST test sample onto canvas"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>MNIST Sample</span>
            </button>
          )}
        </div>

        {onRecognize && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              const canvas = canvasRef.current;
              if (canvas) onRecognize(canvas.toDataURL('image/png'));
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[#173F35] hover:bg-[#1E5043] text-[#FFFEFA] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isBusy ? 'Running Inference...' : recognizeLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
};
