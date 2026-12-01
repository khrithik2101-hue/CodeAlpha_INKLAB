import React, { useEffect, useState } from 'react';
import {
  SlidersHorizontal,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Upload,
} from 'lucide-react';
import { inklabApi } from '../api/client';
import { DrawingCanvas } from '../components/DrawingCanvas';
import { PixelMatrixGrid } from '../components/PixelMatrixGrid';
import type { PreprocessingConfig, PreprocessingResult } from '../types/inklab';

interface PreprocessingStudioProps {
  config: PreprocessingConfig;
  onUpdateConfig: (partial: Partial<PreprocessingConfig>) => void;
  initialImageDataUrl?: string | null;
  onNotify: (type: 'success' | 'error' | 'info' | 'warning', title: string, message?: string) => void;
}

export const PreprocessingStudio: React.FC<PreprocessingStudioProps> = ({
  config,
  onUpdateConfig,
  initialImageDataUrl,
  onNotify,
}) => {
  const [sourceDataUrl, setSourceDataUrl] = useState<string | null>(initialImageDataUrl ?? null);
  const [result, setResult] = useState<PreprocessingResult | null>(null);
  const [selectedStep, setSelectedStep] = useState<number>(10);
  const [showNormalizedMatrix, setShowNormalizedMatrix] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);

  const runPreview = async (dataUrl: string) => {
    setLoading(true);
    try {
      const res = await inklabApi.previewPreprocessing(dataUrl, config);
      setResult(res);
      if (res.stages.length > 0) {
        setSelectedStep(res.stages[res.stages.length - 1].step);
      }
    } catch (err) {
      onNotify('error', 'Preprocessing failed', (err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (sourceDataUrl) {
      runPreview(sourceDataUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    try {
      const res = await inklabApi.previewPreprocessingUpload(file, config);
      setResult(res);
      if (res.stages[0]?.image) {
        setSourceDataUrl(res.stages[0].image);
      }
      if (res.stages.length > 0) {
        setSelectedStep(res.stages[res.stages.length - 1].step);
      }
    } catch (err) {
      onNotify('error', 'Upload preprocessing failed', (err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const activeStage =
    result?.stages.find((s) => s.step === selectedStep) ??
    result?.stages[result.stages.length - 1];

  return (
    <div className="space-y-6 inklab-page-enter">
      {/* Top Grid: Canvas + Settings */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section className="inklab-card p-5 xl:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#252922]">
                Preprocessing Input
              </h2>
              <p className="text-xs text-[#77766E]">
                Draw or upload any digit to inspect all 10 pipeline transformations
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#EAE5D9] hover:bg-[#DDD8CC] text-[#252922] cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload</span>
              <input
                type="file"
                accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                onChange={handleUpload}
                className="hidden"
              />
            </label>
          </div>

          <DrawingCanvas
            compact
            recognizeLabel="Inspect 10 Stages"
            isBusy={loading}
            onRecognize={(dataUrl) => {
              setSourceDataUrl(dataUrl);
              runPreview(dataUrl);
            }}
          />
        </section>

        {/* Preprocessing Settings & Tensor Verification */}
        <section className="inklab-card p-5 xl:col-span-7 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#173F35]" />
              <h3 className="text-sm font-semibold text-[#252922]">
                Pipeline Parameters &amp; Validation
              </h3>
            </div>
            {result && (
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                  result.valid
                    ? 'bg-[#A8B5A0]/30 text-[#173F35]'
                    : 'bg-[#D97745]/15 text-[#B8572A]'
                }`}
              >
                {result.valid ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Tensor (1, 28, 28, 1) Verified
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Validation Rejected
                  </>
                )}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3.5 space-y-2">
              <div className="flex justify-between">
                <span className="font-medium text-[#252922]">Inner Bounding Target</span>
                <span className="font-mono-num font-semibold text-[#173F35]">
                  {config.innerSize} × {config.innerSize}
                </span>
              </div>
              <input
                type="range"
                min={14}
                max={24}
                value={config.innerSize}
                onChange={(e) => onUpdateConfig({ innerSize: Number(e.target.value) })}
                className="w-full accent-[#173F35] cursor-pointer"
              />
              <p className="text-[11px] text-[#77766E]">
                MNIST standard places cropped digit into a 20×20 box inside 28×28.
              </p>
            </div>

            <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3.5 space-y-2">
              <div className="flex justify-between">
                <span className="font-medium text-[#252922]">Noise Floor Threshold</span>
                <span className="font-mono-num font-semibold text-[#173F35]">
                  {config.noiseThreshold}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={70}
                step={2}
                value={config.noiseThreshold}
                onChange={(e) => onUpdateConfig({ noiseThreshold: Number(e.target.value) })}
                className="w-full accent-[#173F35] cursor-pointer"
              />
              <p className="text-[11px] text-[#77766E]">
                Suppresses paper texture &amp; JPEG compression artifacts before cropping.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            {[
              {
                key: 'centerByMass' as const,
                label: 'Center-of-Mass Shift',
                desc: 'Aligns intensity centroid to (13.5, 13.5)',
              },
              {
                key: 'autoInvert' as const,
                label: 'Auto Polarity Correction',
                desc: 'Detects light paper & inverts to MNIST polarity',
              },
              {
                key: 'boostThinStrokes' as const,
                label: 'Thin-Stroke Boost',
                desc: 'Thickens ultra-thin mouse/stylus lines',
              },
            ].map((toggle) => (
              <button
                key={toggle.key}
                type="button"
                onClick={() => onUpdateConfig({ [toggle.key]: !config[toggle.key] })}
                className={`text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                  config[toggle.key]
                    ? 'bg-[#173F35]/8 border-[#173F35]/35'
                    : 'bg-[#F5F1E8] border-[#DDD8CC]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#252922]">{toggle.label}</span>
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      config[toggle.key] ? 'bg-[#173F35]' : 'bg-[#C5BFB2]'
                    }`}
                  />
                </div>
                <p className="text-[11px] text-[#77766E] mt-1">{toggle.desc}</p>
              </button>
            ))}
          </div>

          {/* Before / After Comparison */}
          {result && result.valid && result.metadata && (
            <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="text-center">
                  <img
                    src={result.stages[0]?.image}
                    alt="Before preprocessing"
                    className="w-20 h-20 rounded-lg bg-[#FFFEFA] border border-[#DDD8CC] object-contain"
                  />
                  <span className="block text-[10px] text-[#77766E] mt-1">
                    Before ({result.metadata.originalDimensions})
                  </span>
                </div>
                <ArrowRight className="w-4 h-4 text-[#173F35]" />
                <div className="text-center">
                  <img
                    src={result.stages[result.stages.length - 1]?.image}
                    alt="After preprocessing"
                    className="w-20 h-20 rounded-lg bg-[#252922] border border-[#DDD8CC] object-contain"
                  />
                  <span className="block text-[10px] text-[#77766E] mt-1">
                    After (28 × 28)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs font-mono-num">
                <span className="text-[#77766E]">Cropped ROI:</span>
                <span className="text-[#252922] font-semibold">
                  {result.metadata.croppedDimensions}
                </span>
                <span className="text-[#77766E]">Polarity Inverted:</span>
                <span className="text-[#252922] font-semibold">
                  {result.metadata.polarityInverted ? 'Yes' : 'No'}
                </span>
                <span className="text-[#77766E]">Center of Mass:</span>
                <span className="text-[#173F35] font-semibold">
                  ({result.metadata.centerOfMass.x}, {result.metadata.centerOfMass.y})
                </span>
                <span className="text-[#77766E]">Tensor Shape:</span>
                <span className="text-[#173F35] font-semibold">
                  {result.metadata.finalShape} {result.metadata.dtype}
                </span>
              </div>
            </div>
          )}

          {result && !result.valid && (
            <div className="rounded-xl bg-[#D97745]/12 border border-[#D97745]/35 p-4 text-xs text-[#252922]">
              <strong className="text-[#B8572A]">Validation Error:</strong> {result.error}
            </div>
          )}
        </section>
      </div>

      {/* All 10 Stages Side-by-Side */}
      <section className="inklab-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-[#252922]">
              10-Stage Preprocessing Pipeline
            </h3>
            <p className="text-xs text-[#77766E]">
              Click any stage card to inspect its dimensions and transformation notes
            </p>
          </div>
          {activeStage && (
            <span className="text-xs font-mono-num px-2.5 py-1 rounded-full bg-[#173F35]/10 text-[#173F35]">
              Stage {activeStage.step}: {activeStage.name} ({activeStage.dimensions})
            </span>
          )}
        </div>

        {!result ? (
          <div className="rounded-xl border border-dashed border-[#DDD8CC] bg-[#F5F1E8]/60 p-10 text-center text-xs text-[#77766E]">
            Draw a digit or upload an image above and click <strong>Inspect 10 Stages</strong> to
            visualize every transformation step.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5">
            {result.stages.map((st) => {
              const isSelected = activeStage?.step === st.step;
              return (
                <button
                  key={st.step}
                  type="button"
                  onClick={() => setSelectedStep(st.step)}
                  className={`text-left rounded-xl p-3 border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#173F35]/8 border-[#173F35] ring-1 ring-[#173F35]/40'
                      : 'bg-[#F5F1E8] border-[#DDD8CC] hover:border-[#173F35]/50'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono-num text-[#77766E] mb-2">
                    <span className="font-bold text-[#173F35]">STEP {st.step}</span>
                    <span>{st.dimensions}</span>
                  </div>
                  <div className="rounded-lg bg-[#252922]/95 p-1.5 flex justify-center border border-[#DDD8CC]">
                    <img
                      src={st.image}
                      alt={st.name}
                      className="w-24 h-24 object-contain"
                    />
                  </div>
                  <p className="text-xs font-semibold text-[#252922] mt-2">{st.name}</p>
                  <p className="text-[11px] text-[#77766E] mt-0.5 line-clamp-2">
                    {st.description}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 28x28 Pixel Matrix */}
      {result?.valid && result.pixelMatrix && result.normalizedMatrix && (
        <section className="inklab-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#252922]">
                Final Model Input Matrix (28 × 28)
              </h3>
              <p className="text-xs text-[#77766E]">
                Exact numeric values fed into the Neural Network / CNN
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNormalizedMatrix((v) => !v)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#EAE5D9] hover:bg-[#DDD8CC] text-[#252922] cursor-pointer"
            >
              {showNormalizedMatrix ? 'Show 0–255 Integers' : 'Show Normalized [0.0–1.0]'}
            </button>
          </div>
          <div className="overflow-x-auto">
            <PixelMatrixGrid
              matrix={showNormalizedMatrix ? result.normalizedMatrix : result.pixelMatrix}
              isNormalized={showNormalizedMatrix}
              title={
                showNormalizedMatrix
                  ? 'Normalized Float32 Input [0.000 – 1.000]'
                  : 'Centered 28 × 28 Grayscale Values [0 – 255]'
              }
            />
          </div>
        </section>
      )}
    </div>
  );
};
