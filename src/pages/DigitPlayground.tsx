import React, { useRef, useState } from 'react';
import {
  PenTool,
  Upload,
  Image as ImageIcon,
  Sparkles,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { inklabApi } from '../api/client';
import { DrawingCanvas } from '../components/DrawingCanvas';
import { PredictionCard } from '../components/PredictionCard';
import type {
  DatasetStatus,
  PageId,
  PredictApiResponse,
  PreprocessingConfig,
  SavedModelInfo,
} from '../types/inklab';

interface DigitPlaygroundProps {
  activeModel: SavedModelInfo | null;
  datasetStatus: DatasetStatus | null;
  preprocessingConfig: PreprocessingConfig;
  onNavigate: (page: PageId) => void;
  onInspectPreprocessing: (imageDataUrl: string) => void;
  onSavedHistory: () => void;
  onNotify: (type: 'success' | 'error' | 'info' | 'warning', title: string, message?: string) => void;
}

export const DigitPlayground: React.FC<DigitPlaygroundProps> = ({
  activeModel,
  datasetStatus,
  preprocessingConfig,
  onNavigate,
  onInspectPreprocessing,
  onSavedHistory,
  onNotify,
}) => {
  const [tab, setTab] = useState<'canvas' | 'upload'>('canvas');
  const [busy, setBusy] = useState<boolean>(false);
  const [response, setResponse] = useState<PredictApiResponse | null>(null);
  const [lastInputType, setLastInputType] = useState<'canvas' | 'upload'>('canvas');
  const [savedId, setSavedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<'unmarked' | 'correct' | 'incorrect'>('unmarked');

  // Upload state
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<boolean>(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleCanvasRecognize = async (dataUrl: string) => {
    if (!activeModel) {
      onNotify('warning', 'No Trained Model Active', 'Train or load a model in Training Studio first.');
      return;
    }
    setBusy(true);
    setSavedId(null);
    setFeedback('unmarked');
    setLastInputType('canvas');
    try {
      const res = await inklabApi.predictCanvas(dataUrl, preprocessingConfig, {
        inputType: 'canvas',
        saveToHistory: false,
      });
      setResponse(res);
      if (!res.valid) {
        onNotify('warning', 'Input Rejected', res.error || 'Invalid drawing input.');
      }
    } catch (err) {
      onNotify('error', 'Inference failed', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleLoadRandomMnist = async (drawFn: (base64Png: string) => void) => {
    if (datasetStatus?.status !== 'ready') {
      onNotify('warning', 'MNIST Not Ready', 'Wait for dataset download/caching to finish.');
      return;
    }
    try {
      const res = await inklabApi.getRandomSamples({ split: 'test', count: 1 });
      const sample = res.items[0];
      if (sample) {
        drawFn(sample.image);
        onNotify('info', `Loaded MNIST Test #${sample.index}`, `True label: ${sample.label}`);
      }
    } catch (err) {
      onNotify('error', 'Could not load MNIST sample', (err as Error).message);
    }
  };

  const handleSelectFile = (file: File) => {
    const valid = ['image/png', 'image/jpeg', 'image/jpg'];
    const name = file.name.toLowerCase();
    if (!valid.includes(file.type) && !name.endsWith('.png') && !name.endsWith('.jpg') && !name.endsWith('.jpeg')) {
      onNotify('error', 'Unsupported Format', 'Please upload a PNG, JPG, or JPEG image.');
      return;
    }
    setUploadedFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePredictUpload = async () => {
    if (!uploadedFile) return;
    if (!activeModel) {
      onNotify('warning', 'No Trained Model Active', 'Train or load a model in Training Studio first.');
      return;
    }
    setBusy(true);
    setSavedId(null);
    setFeedback('unmarked');
    setLastInputType('upload');
    try {
      const res = await inklabApi.predictUpload(uploadedFile, preprocessingConfig, false);
      setResponse(res);
      if (!res.valid) {
        onNotify('warning', 'Uploaded Image Rejected', res.error || 'Could not isolate a single digit.');
      }
    } catch (err) {
      onNotify('error', 'Upload prediction failed', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const ensureSavedAndGetId = async (): Promise<string | null> => {
    if (savedId) return savedId;
    if (!response?.valid || !response.prediction) return null;
    const orig = response.preprocessing.stages[0]?.image || '';
    const prep28 = response.preprocessing.stages[response.preprocessing.stages.length - 1]?.image || '';
    const saved = await inklabApi.saveHistoryItem({
      predictedDigit: response.prediction.predictedDigit,
      confidence: response.prediction.confidence,
      top3: response.prediction.top3,
      probabilities: response.prediction.probabilities,
      processingTimeMs: response.prediction.inferenceTimeMs,
      inputType: lastInputType,
      originalImage: orig,
      preprocessedImage: prep28,
      modelId: response.prediction.explainability.modelId,
      modelName: response.prediction.explainability.modelName,
      uncertainty: response.prediction.uncertainty,
    });
    setSavedId(saved.id);
    onSavedHistory();
    return saved.id;
  };

  const handleSavePrediction = async () => {
    try {
      const id = await ensureSavedAndGetId();
      if (id) {
        onNotify('success', 'Prediction Saved', 'Added to persistent prediction history.');
      }
    } catch (err) {
      onNotify('error', 'Failed to save prediction', (err as Error).message);
    }
  };

  const handleFeedback = async (nextFeedback: 'correct' | 'incorrect') => {
    try {
      const id = await ensureSavedAndGetId();
      if (!id) return;
      await inklabApi.updateHistoryFeedback(id, nextFeedback);
      setFeedback(nextFeedback);
      onSavedHistory();
      onNotify('success', `Marked as ${nextFeedback}`);
    } catch (err) {
      onNotify('error', 'Could not update feedback', (err as Error).message);
    }
  };

  return (
    <div className="space-y-6 inklab-page-enter">
      {!activeModel && (
        <div className="inklab-card p-4 border-[#D97745]/45 bg-[#D97745]/8 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-[#252922]">
            <AlertTriangle className="w-4 h-4 text-[#B8572A] shrink-0" />
            <span>
              <strong>No Trained Model Loaded:</strong> INKLAB only runs predictions from an actual
              trained Neural Network or CNN. Train a model first to enable live inference.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('training')}
            className="px-3.5 py-1.5 rounded-lg bg-[#173F35] text-[#FFFEFA] font-semibold cursor-pointer"
          >
            Train a Model
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Input Surface */}
        <section className="inklab-card p-5 lg:col-span-5 space-y-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#EAE5D9] border border-[#DDD8CC]">
            <button
              type="button"
              onClick={() => setTab('canvas')}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'canvas'
                  ? 'bg-[#173F35] text-[#FFFEFA]'
                  : 'text-[#252922] hover:bg-[#FFFEFA]/50'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>Draw Digit</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('upload')}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'upload'
                  ? 'bg-[#173F35] text-[#FFFEFA]'
                  : 'text-[#252922] hover:bg-[#FFFEFA]/50'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Image</span>
            </button>
          </div>

          {tab === 'canvas' ? (
            <DrawingCanvas
              onRecognize={handleCanvasRecognize}
              onLoadRandomMnist={handleLoadRandomMnist}
              isBusy={busy}
            />
          ) : (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleSelectFile(f);
                }}
                onClick={() => fileRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileRef.current?.click();
                  }
                }}
                className={`rounded-2xl border-2 border-dashed p-7 text-center cursor-pointer transition-colors ${
                  dragOver
                    ? 'border-[#173F35] bg-[#173F35]/8'
                    : 'border-[#DDD8CC] bg-[#F5F1E8] hover:border-[#173F35]/50'
                }`}
              >
                <input
                  ref={fileRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleSelectFile(f);
                  }}
                  className="hidden"
                />
                <div className="w-11 h-11 mx-auto rounded-xl bg-[#EAE5D9] flex items-center justify-center text-[#173F35] mb-3">
                  <ImageIcon className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-[#252922]">
                  Click to browse or drag &amp; drop a digit image
                </p>
                <p className="text-[11px] text-[#77766E] mt-1">
                  PNG, JPG, JPEG · Light or dark backgrounds auto-corrected
                </p>
              </div>

              {uploadedPreview && uploadedFile && (
                <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#252922] truncate">
                        {uploadedFile.name}
                      </p>
                      <p className="text-[11px] font-mono-num text-[#77766E]">
                        {(uploadedFile.size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadedFile(null);
                        setUploadedPreview(null);
                        if (fileRef.current) fileRef.current.value = '';
                      }}
                      className="p-1.5 rounded-lg text-[#77766E] hover:text-[#B84A39] hover:bg-[#EAE5D9]"
                      aria-label="Remove image"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex justify-center rounded-xl bg-[#FFFEFA] border border-[#DDD8CC] p-3">
                    <img
                      src={uploadedPreview}
                      alt="Uploaded digit preview"
                      className="max-h-48 object-contain rounded"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handlePredictUpload}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#173F35] hover:bg-[#1E5043] text-[#FFFEFA] disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{busy ? 'Running Inference...' : 'Recognize Uploaded Image'}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right: Prediction & Explainability */}
        <div className="lg:col-span-7">
          <PredictionCard
            response={response}
            onSavePrediction={handleSavePrediction}
            isSaved={Boolean(savedId)}
            feedback={feedback}
            onMarkFeedback={handleFeedback}
            onInspectPreprocessing={
              response?.preprocessing.stages[0]?.image
                ? () => onInspectPreprocessing(response.preprocessing.stages[0].image)
                : undefined
            }
          />
        </div>
      </div>
    </div>
  );
};
