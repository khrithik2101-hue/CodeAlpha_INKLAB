import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import {
  AlertTriangle,
  Bookmark,
  Check,
  Clock,
  Eye,
  Info,
  Layers,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import type { PredictApiResponse } from '../types/inklab';
import { PixelMatrixGrid } from './PixelMatrixGrid';

interface PredictionCardProps {
  response: PredictApiResponse | null;
  onSavePrediction?: () => void;
  isSaved?: boolean;
  feedback?: 'unmarked' | 'correct' | 'incorrect';
  onMarkFeedback?: (feedback: 'correct' | 'incorrect') => void;
  onInspectPreprocessing?: () => void;
}

export const PredictionCard: React.FC<PredictionCardProps> = ({
  response,
  onSavePrediction,
  isSaved = false,
  feedback = 'unmarked',
  onMarkFeedback,
  onInspectPreprocessing,
}) => {
  const [showMatrix, setShowMatrix] = useState(false);

  if (!response) {
    return (
      <div className="inklab-card p-8 flex flex-col items-center justify-center text-center min-h-[440px]">
        <div className="w-12 h-12 rounded-2xl bg-[#EAE5D9] border border-[#DDD8CC] flex items-center justify-center text-[#173F35] mb-3">
          <Eye className="w-5 h-5" />
        </div>
        <h3 className="font-display text-lg font-semibold text-[#252922]">
          Awaiting Handwriting Input
        </h3>
        <p className="text-xs text-[#77766E] max-w-sm mt-1.5 leading-relaxed">
          Draw a digit on the paper canvas, upload an image, or load a real MNIST sample, then
          click <strong>Recognize Digit</strong> to run preprocessing and live model inference.
        </p>
      </div>
    );
  }

  if (!response.valid || !response.prediction) {
    return (
      <div className="inklab-card p-6 border-[#D97745]/50 space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-[#D97745]/15 text-[#B8572A]">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#252922]">
              Input Rejected by Preprocessing Validator
            </h3>
            <p className="text-xs text-[#77766E] mt-1 leading-relaxed">{response.error}</p>
          </div>
        </div>

        {response.preprocessing?.stages?.length > 0 && (
          <div className="grid grid-cols-3 gap-3 pt-2">
            {response.preprocessing.stages.map((st) => (
              <div
                key={st.step}
                className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-2.5 text-center"
              >
                <img
                  src={st.image}
                  alt={st.name}
                  className="w-20 h-20 mx-auto rounded-lg object-contain bg-[#FFFEFA] border border-[#DDD8CC]"
                />
                <p className="text-[11px] font-medium text-[#252922] mt-2">{st.name}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const pred = response.prediction;
  const prep = response.preprocessing;
  const originalThumb = prep.stages[0]?.image;
  const processed28Thumb = prep.stages[prep.stages.length - 1]?.image;

  return (
    <div className="space-y-5">
      <div className="inklab-card p-5 space-y-5">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#173F35]/10 text-[#173F35] border border-[#173F35]/20">
              Real Model Inference
            </span>
            <span className="text-[11px] font-mono-num text-[#77766E]">
              {pred.explainability.modelName}
            </span>
          </div>

          <span className="inline-flex items-center gap-1 text-[11px] font-mono-num text-[#77766E]">
            <Clock className="w-3 h-3" />
            {pred.inferenceTimeMs.toFixed(2)} ms
          </span>
        </div>

        {/* Uncertainty Alert */}
        {pred.uncertainty.isUncertain ? (
          <div className="rounded-xl bg-[#D97745]/12 border border-[#D97745]/35 px-4 py-3 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#B8572A] mt-0.5 shrink-0" />
            <div className="text-xs text-[#252922]">
              <strong className="font-semibold text-[#B8572A]">
                Uncertain Prediction ({pred.uncertainty.level} uncertainty):
              </strong>{' '}
              {pred.uncertainty.message}
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-[#A8B5A0]/20 border border-[#A8B5A0]/50 px-4 py-2.5 flex items-center gap-2 text-xs text-[#252922]">
            <Info className="w-3.5 h-3.5 text-[#173F35] shrink-0" />
            <span>
              Margin over 2nd class:{' '}
              <strong className="font-mono-num">{pred.uncertainty.marginOverSecond}%</strong> ·
              Confidence indicates softmax probability, not a guarantee of correctness.
            </span>
          </div>
        )}

        {/* Predicted Digit + Confidence + Top 3 */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-wider font-semibold text-[#77766E]">
                Predicted
              </p>
              <p className="text-[11px] text-[#77766E] mt-0.5">Argmax class</p>
            </div>
            <div className="w-14 h-14 rounded-xl bg-[#173F35] text-[#FFFEFA] flex items-center justify-center font-mono-num text-3xl font-bold">
              {pred.predictedDigit}
            </div>
          </div>

          <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-4 flex flex-col justify-center">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-[#77766E]">
              Confidence
            </p>
            <p className="text-2xl font-bold font-mono-num text-[#173F35] mt-0.5">
              {pred.confidence.toFixed(1)}%
            </p>
            <div className="mt-2 h-1.5 rounded-full bg-[#DDD8CC] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#173F35]"
                style={{ width: `${Math.min(100, pred.confidence)}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-4">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-[#77766E] mb-2">
              Top 3 Candidates
            </p>
            <div className="space-y-1">
              {pred.top3.map((item, idx) => (
                <div
                  key={item.digit}
                  className="flex items-center justify-between text-xs font-mono-num"
                >
                  <span className={idx === 0 ? 'font-bold text-[#173F35]' : 'text-[#252922]'}>
                    #{idx + 1} Digit {item.digit}
                  </span>
                  <span className={idx === 0 ? 'font-bold text-[#173F35]' : 'text-[#77766E]'}>
                    {item.confidence.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Probability Distribution Bar Chart */}
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#77766E] mb-2">
            Class Probability Distribution (0–9)
          </h4>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={pred.probabilities}
                margin={{ top: 6, right: 8, left: -20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#EAE5D9" vertical={false} />
                <XAxis
                  dataKey="digit"
                  stroke="#77766E"
                  tick={{ fill: '#252922', fontSize: 12 }}
                />
                <YAxis
                  domain={[0, 100]}
                  stroke="#77766E"
                  tick={{ fill: '#77766E', fontSize: 11 }}
                  unit="%"
                />
                <Tooltip
                  cursor={{ fill: 'rgba(23, 63, 53, 0.06)' }}
                  contentStyle={{
                    backgroundColor: '#FFFEFA',
                    borderColor: '#DDD8CC',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                    color: '#252922',
                  }}
                  formatter={(v: number) => [`${v.toFixed(2)}%`, 'Probability']}
                  labelFormatter={(l) => `Digit ${l}`}
                />
                <Bar dataKey="probability" radius={[5, 5, 0, 0]}>
                  {pred.probabilities.map((entry) => (
                    <Cell
                      key={entry.digit}
                      fill={
                        Number(entry.digit) === pred.predictedDigit ? '#173F35' : '#A8B5A0'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Save & Feedback Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EAE5D9]">
          <div className="flex items-center gap-2">
            {onSavePrediction && (
              <button
                type="button"
                onClick={onSavePrediction}
                disabled={isSaved}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  isSaved
                    ? 'bg-[#A8B5A0]/30 text-[#173F35] border-[#A8B5A0]'
                    : 'bg-[#FFFEFA] hover:bg-[#EAE5D9] text-[#252922] border-[#DDD8CC]'
                }`}
              >
                {isSaved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                <span>{isSaved ? 'Saved to History' : 'Save Prediction'}</span>
              </button>
            )}
            {onInspectPreprocessing && (
              <button
                type="button"
                onClick={onInspectPreprocessing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#EAE5D9] hover:bg-[#DDD8CC] text-[#252922] cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Inspect 10 Stages</span>
              </button>
            )}
          </div>

          {onMarkFeedback && (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-[#77766E] mr-1">Was it right?</span>
              <button
                type="button"
                onClick={() => onMarkFeedback('correct')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                  feedback === 'correct'
                    ? 'bg-[#173F35] text-[#FFFEFA] border-[#173F35]'
                    : 'bg-[#FFFEFA] text-[#252922] border-[#DDD8CC] hover:bg-[#EAE5D9]'
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" />
                <span>Correct</span>
              </button>
              <button
                type="button"
                onClick={() => onMarkFeedback('incorrect')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                  feedback === 'incorrect'
                    ? 'bg-[#D97745] text-[#FFFEFA] border-[#D97745]'
                    : 'bg-[#FFFEFA] text-[#252922] border-[#DDD8CC] hover:bg-[#EAE5D9]'
                }`}
              >
                <ThumbsDown className="w-3.5 h-3.5" />
                <span>Incorrect</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* HOW THE AI SEES — Explainability Panel */}
      <section className="inklab-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-display text-base font-semibold text-[#252922]">
              How the AI Sees
            </h4>
            <p className="text-xs text-[#77766E]">
              Real preprocessed 28×28 input, TensorFlow GradientTape saliency, and layer internals
            </p>
          </div>
          {prep.pixelMatrix && (
            <button
              type="button"
              onClick={() => setShowMatrix((m) => !m)}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[#EAE5D9] hover:bg-[#DDD8CC] text-[#252922] cursor-pointer"
            >
              {showMatrix ? 'Hide 28×28 Matrix' : 'Show 28×28 Matrix'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3 text-center">
            <img
              src={originalThumb}
              alt="Original drawing"
              className="w-28 h-28 mx-auto rounded-lg object-contain bg-[#FFFEFA] border border-[#DDD8CC]"
            />
            <p className="text-xs font-semibold text-[#252922] mt-2">1. Original Input</p>
            <p className="text-[11px] text-[#77766E]">{prep.metadata?.originalDimensions}</p>
          </div>

          <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3 text-center">
            <img
              src={processed28Thumb}
              alt="Preprocessed 28x28 model input"
              className="w-28 h-28 mx-auto rounded-lg object-contain bg-[#252922] border border-[#DDD8CC]"
            />
            <p className="text-xs font-semibold text-[#252922] mt-2">2. Final 28 × 28 Input</p>
            <p className="text-[11px] text-[#77766E]">
              CoM ({prep.metadata?.centerOfMass.x}, {prep.metadata?.centerOfMass.y})
            </p>
          </div>

          <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3 text-center">
            <img
              src={pred.explainability.saliencyImage}
              alt="Gradient saliency map"
              className="w-28 h-28 mx-auto rounded-lg object-contain border border-[#DDD8CC]"
            />
            <p className="text-xs font-semibold text-[#252922] mt-2">3. Gradient Saliency</p>
            <p className="text-[11px] text-[#77766E]">Real |∂score/∂pixel| map</p>
          </div>
        </div>

        {/* Genuine CNN Feature Maps */}
        {pred.explainability.featureMapsAvailable ? (
          <div className="space-y-3 pt-2 border-t border-[#EAE5D9]">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#252922]">
                Actual CNN Conv2D Activations (Top Active Filters)
              </p>
              <span className="text-[11px] font-mono-num text-[#173F35]">
                Extracted from {pred.explainability.modelName}
              </span>
            </div>
            <div className="space-y-3">
              {pred.explainability.featureMaps.map((layer) => (
                <div
                  key={layer.layerName}
                  className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3"
                >
                  <p className="text-[11px] font-mono-num font-semibold text-[#252922] mb-2">
                    Layer {layer.layerName} · output {layer.shape.join('×')}
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                    {layer.filters.map((f) => (
                      <div key={f.filterIndex} className="text-center">
                        <img
                          src={f.image}
                          alt={`Filter ${f.filterIndex}`}
                          className="w-14 h-14 mx-auto rounded-md border border-[#DDD8CC]"
                        />
                        <span className="block text-[10px] font-mono-num text-[#77766E] mt-1">
                          F{f.filterIndex} ({f.meanActivation.toFixed(2)})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-[#EAE5D9]/60 border border-[#DDD8CC] px-3.5 py-2.5 text-xs text-[#77766E]">
            2D convolutional feature maps are unavailable because the active model is a dense{' '}
            <strong>Neural Network (MLP)</strong>. Train or load a <strong>CNN</strong> model to
            inspect spatial Conv2D filter activations.
          </div>
        )}

        {showMatrix && prep.pixelMatrix && (
          <div className="pt-2 border-t border-[#EAE5D9] overflow-x-auto">
            <PixelMatrixGrid matrix={prep.pixelMatrix} title="Final 28 × 28 Grayscale Matrix" />
          </div>
        )}
      </section>
    </div>
  );
};
