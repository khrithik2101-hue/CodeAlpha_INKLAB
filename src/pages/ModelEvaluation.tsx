import React, { useEffect, useState } from 'react';
import {
  Target,
  Crosshair,
  Activity,
  Award,
  Clock,
  RefreshCw,
  AlertTriangle,
  GitCompare,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { inklabApi } from '../api/client';
import { MetricCard } from '../components/MetricCard';
import { ChartCard } from '../components/ChartCard';
import { ConfusionMatrix } from '../components/ConfusionMatrix';
import { SkeletonBlock } from '../components/Skeleton';
import type { ModelEvaluationData, PageId, SavedModelInfo } from '../types/inklab';

interface ModelEvaluationProps {
  activeModel: SavedModelInfo | null;
  models: SavedModelInfo[];
  onNavigate: (page: PageId) => void;
  onNotify: (type: 'success' | 'error' | 'info' | 'warning', title: string, message?: string) => void;
}

export const ModelEvaluation: React.FC<ModelEvaluationProps> = ({
  activeModel,
  models,
  onNavigate,
  onNotify,
}) => {
  const [selectedModelId, setSelectedModelId] = useState<string>(activeModel?.id ?? '');
  const [evalModel, setEvalModel] = useState<SavedModelInfo | null>(activeModel);
  const [evaluation, setEvaluation] = useState<ModelEvaluationData | null>(
    activeModel?.evaluation ?? null
  );
  const [loading, setLoading] = useState<boolean>(false);

  // Confusion cell inspection state
  const [selectedCell, setSelectedCell] = useState<{ actual: number; predicted: number } | null>(
    null
  );
  const [cellExamples, setCellExamples] = useState<{
    totalCount: number;
    examples: {
      index: number;
      trueDigit: number;
      predictedDigit: number;
      confidence: number;
      image: string;
    }[];
  } | null>(null);
  const [loadingCell, setLoadingCell] = useState<boolean>(false);

  // Model Comparison (MLP vs CNN)
  const [comparison, setComparison] = useState<{
    mlp: SavedModelInfo | null;
    cnn: SavedModelInfo | null;
    comparisonSummary: string | null;
  } | null>(null);

  const loadComparison = async () => {
    try {
      const res = await inklabApi.compareModels();
      setComparison(res);
    } catch {
      // Ignore quietly if backend offline
    }
  };

  const fetchEvaluation = async (modelId?: string, force = false) => {
    if (!modelId && !activeModel) return;
    setLoading(true);
    setSelectedCell(null);
    setCellExamples(null);
    try {
      const res = await inklabApi.getEvaluation(modelId, force);
      setEvalModel(res.model);
      setEvaluation(res.evaluation);
    } catch (err) {
      onNotify('error', 'Evaluation failed', (err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeModel?.id && !selectedModelId) {
      setSelectedModelId(activeModel.id);
    }
    if (activeModel) {
      fetchEvaluation(activeModel.id, false);
    }
    loadComparison();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeModel?.id, models.length]);

  const handleSelectCell = async (actual: number, predicted: number) => {
    setSelectedCell({ actual, predicted });
    setLoadingCell(true);
    try {
      const res = await inklabApi.getConfusionCell(actual, predicted);
      setCellExamples({ totalCount: res.totalCount, examples: res.examples });
    } catch (err) {
      onNotify('error', 'Could not load cell examples', (err as Error).message);
    } finally {
      setLoadingCell(false);
    }
  };

  if (!activeModel && models.length === 0) {
    return (
      <div className="inklab-card p-10 text-center space-y-4 inklab-page-enter">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-[#EAE5D9] flex items-center justify-center text-[#173F35]">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="font-display text-xl font-semibold text-[#252922]">
          No Trained Model Available for Evaluation
        </h2>
        <p className="text-xs sm:text-sm text-[#77766E] max-w-md mx-auto leading-relaxed">
          INKLAB never fabricates evaluation numbers. Train a Neural Network (MLP) or CNN on the
          10,000 MNIST test images to inspect real accuracy, confusion matrices, and error analysis.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('training')}
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#173F35] text-[#FFFEFA] cursor-pointer"
        >
          Go to Model Training
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 inklab-page-enter">
      {/* Header Control Bar */}
      <section className="inklab-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#252922]">
            Test Set Evaluation &amp; Error Analysis
          </h2>
          <p className="text-xs text-[#77766E]">
            Measured across all 10,000 official MNIST test images · Evaluated{' '}
            {evaluation?.evaluatedAt ?? '—'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select saved model to evaluate"
            value={selectedModelId || evalModel?.id || ''}
            onChange={(e) => {
              setSelectedModelId(e.target.value);
              fetchEvaluation(e.target.value, false);
            }}
            className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] px-3 py-2 text-xs text-[#252922]"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.evaluation ? `${m.evaluation.accuracy}%` : 'Pending'})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => fetchEvaluation(selectedModelId || evalModel?.id, true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#173F35] text-[#FFFEFA] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Re-run Evaluation</span>
          </button>
        </div>
      </section>

      {loading || !evaluation ? (
        <SkeletonBlock heightClass="h-80" />
      ) : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <MetricCard
              label="Test Accuracy"
              value={`${evaluation.accuracy.toFixed(2)}%`}
              sublabel={`${evaluation.correctCount.toLocaleString()} / ${evaluation.testSamples.toLocaleString()} correct`}
              badge="MEASURED"
              icon={Target}
              accent="forest"
              compact
            />
            <MetricCard
              label="Macro Precision"
              value={`${evaluation.precision.toFixed(2)}%`}
              sublabel="Across digits 0–9"
              icon={Crosshair}
              accent="sage"
              compact
            />
            <MetricCard
              label="Macro Recall"
              value={`${evaluation.recall.toFixed(2)}%`}
              sublabel="Across digits 0–9"
              icon={Activity}
              accent="forest"
              compact
            />
            <MetricCard
              label="Macro F1-Score"
              value={`${evaluation.f1Score.toFixed(2)}%`}
              sublabel={`${evaluation.errorCount} total errors`}
              icon={Award}
              accent="orange"
              compact
            />
            <MetricCard
              label="Inference Latency"
              value={`${evaluation.inferenceLatencyMs.toFixed(2)} ms`}
              sublabel="Single-sample avg"
              icon={Clock}
              accent="ink"
              compact
            />
          </div>

          {/* Interactive Confusion Matrix + Cell Inspector */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <ChartCard
              title="Interactive Confusion Matrix (0–9)"
              subtitle="Click any matrix cell to view actual MNIST test images for that Actual → Predicted pair"
              badge={`${evaluation.errorCount} errors`}
              className="xl:col-span-7"
            >
              <ConfusionMatrix
                matrix={evaluation.confusionMatrix}
                selectedCell={selectedCell}
                onSelectCell={(a, p) => handleSelectCell(a, p)}
              />
            </ChartCard>

            <section className="inklab-card p-5 xl:col-span-5 flex flex-col space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[#252922]">
                  Cell &amp; Misclassification Inspector
                </h3>
                <p className="text-xs text-[#77766E] mt-0.5">
                  {selectedCell
                    ? `Actual ${selectedCell.actual} → Predicted ${selectedCell.predicted} (${
                        cellExamples?.totalCount ?? 0
                      } total samples)`
                    : 'Click any cell on the left (e.g., 4 → 9) to inspect real examples.'}
                </p>
              </div>

              {loadingCell ? (
                <SkeletonBlock heightClass="h-56" />
              ) : selectedCell && cellExamples ? (
                cellExamples.examples.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center rounded-xl border border-dashed border-[#DDD8CC] bg-[#F5F1E8]/60 p-6 text-xs text-[#77766E]">
                    0 test samples fell into ({selectedCell.actual} → {selectedCell.predicted}).
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 max-h-80 overflow-y-auto pr-1">
                    {cellExamples.examples.map((ex) => (
                      <div
                        key={ex.index}
                        className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-2 text-center"
                      >
                        <img
                          src={ex.image}
                          alt={`Test #${ex.index}`}
                          className="w-14 h-14 mx-auto rounded bg-[#252922] object-contain"
                        />
                        <span className="block text-[10px] font-mono-num font-semibold text-[#252922] mt-1">
                          T:{ex.trueDigit} P:{ex.predictedDigit}
                        </span>
                        <span className="block text-[10px] font-mono-num text-[#77766E]">
                          {ex.confidence.toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#77766E]">
                    Top Confused Pairs (Error Analysis)
                  </p>
                  {evaluation.topConfusedPairs.length === 0 ? (
                    <p className="text-xs text-[#77766E]">Zero misclassifications observed!</p>
                  ) : (
                    <div className="space-y-2">
                      {evaluation.topConfusedPairs.slice(0, 6).map((pair) => (
                        <button
                          key={`${pair.actual}-${pair.predicted}`}
                          type="button"
                          onClick={() => handleSelectCell(pair.actual, pair.predicted)}
                          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#F5F1E8] hover:bg-[#EAE5D9] border border-[#DDD8CC] text-xs cursor-pointer"
                        >
                          <span className="font-mono-num font-semibold text-[#252922]">
                            Actual {pair.actual} → Predicted {pair.predicted}
                          </span>
                          <span className="font-mono-num text-[#B8572A] font-semibold">
                            {pair.count} errors ({pair.ratePct}%)
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Confidence Distribution & Misclassified Gallery */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <ChartCard
              title="Test Confidence Distribution"
              subtitle="Distribution of softmax confidence across 10,000 test predictions"
              badge="Measured"
              className="xl:col-span-5"
            >
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={evaluation.confidenceDistribution}
                    margin={{ top: 8, right: 12, left: -8, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#EAE5D9" vertical={false} />
                    <XAxis
                      dataKey="range"
                      stroke="#77766E"
                      tick={{ fill: '#252922', fontSize: 11 }}
                    />
                    <YAxis stroke="#77766E" tick={{ fill: '#77766E', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFEFA',
                        borderColor: '#DDD8CC',
                        borderRadius: '0.75rem',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" name="Test Images" fill="#173F35" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <section className="inklab-card p-5 xl:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-[#252922]">
                    High-Confidence Misclassified Test Samples
                  </h3>
                  <p className="text-xs text-[#77766E]">
                    Real MNIST test errors showing why confidence alone does not guarantee accuracy
                  </p>
                </div>
                <span className="text-xs font-mono-num text-[#B8572A]">
                  {evaluation.misclassifiedSamples.length} shown
                </span>
              </div>

              {evaluation.misclassifiedSamples.length === 0 ? (
                <p className="text-xs text-[#77766E]">No misclassified samples recorded.</p>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5 max-h-64 overflow-y-auto pr-1">
                  {evaluation.misclassifiedSamples.slice(0, 12).map((ex) => (
                    <div
                      key={ex.index}
                      className="rounded-xl bg-[#F5F1E8] border border-[#D97745]/35 p-2 text-center"
                    >
                      <img
                        src={ex.image}
                        alt={`Error #${ex.index}`}
                        className="w-12 h-12 mx-auto rounded bg-[#252922] object-contain"
                      />
                      <span className="block text-[10px] font-mono-num font-semibold text-[#B8572A] mt-1">
                        {ex.trueDigit} → {ex.predictedDigit}
                      </span>
                      <span className="block text-[10px] font-mono-num text-[#77766E]">
                        {ex.confidence.toFixed(1)}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Per-Class Classification Report */}
          <section className="inklab-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EAE5D9] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#252922]">
                  Per-Class Classification Report
                </h3>
                <p className="text-xs text-[#77766E]">
                  Precision, Recall, F1-score, Per-Class Accuracy, and Error Counts
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F5F1E8] border-b border-[#DDD8CC] text-[11px] uppercase tracking-wider text-[#77766E]">
                    <th className="py-3 px-4 font-semibold">Digit</th>
                    <th className="py-3 px-4 font-semibold">Accuracy</th>
                    <th className="py-3 px-4 font-semibold">Precision</th>
                    <th className="py-3 px-4 font-semibold">Recall</th>
                    <th className="py-3 px-4 font-semibold">F1-Score</th>
                    <th className="py-3 px-4 font-semibold">Errors</th>
                    <th className="py-3 px-4 font-semibold text-right">Support</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE5D9]">
                  {evaluation.perClass.map((row) => (
                    <tr key={row.digit} className="hover:bg-[#F5F1E8]/60">
                      <td className="py-2.5 px-4 font-mono-num font-bold text-[#173F35]">
                        {row.digit}
                      </td>
                      <td className="py-2.5 px-4 font-mono-num text-[#252922]">
                        {row.accuracy.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-4 font-mono-num text-[#252922]">
                        {row.precision.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-4 font-mono-num text-[#252922]">
                        {row.recall.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-4 font-mono-num font-semibold text-[#173F35]">
                        {row.f1Score.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-4 font-mono-num text-[#B8572A]">{row.errors}</td>
                      <td className="py-2.5 px-4 font-mono-num text-[#77766E] text-right">
                        {row.support.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Model Comparison: Neural Network (MLP) vs CNN */}
      <section className="inklab-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitCompare className="w-4 h-4 text-[#173F35]" />
            <div>
              <h3 className="font-display text-base font-semibold text-[#252922]">
                Model Comparison: Neural Network (MLP) vs CNN
              </h3>
              <p className="text-xs text-[#77766E]">
                Direct comparison using actual measured test results
              </p>
            </div>
          </div>
        </div>

        {!comparison?.mlp || !comparison?.cnn ? (
          <div className="rounded-xl border border-dashed border-[#DDD8CC] bg-[#F5F1E8]/70 p-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#77766E]">
            <div>
              <p className="font-semibold text-[#252922]">
                Both architectures must be trained for side-by-side comparison.
              </p>
              <p className="mt-1">
                MLP: {comparison?.mlp ? `Trained (${comparison.mlp.evaluation?.accuracy}%)` : 'Not trained yet'} ·
                CNN: {comparison?.cnn ? `Trained (${comparison.cnn.evaluation?.accuracy}%)` : 'Not trained yet'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('training')}
              className="px-3.5 py-2 rounded-xl bg-[#173F35] text-[#FFFEFA] font-semibold cursor-pointer"
            >
              Train Missing Architecture
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {comparison.comparisonSummary && (
              <div className="rounded-xl bg-[#A8B5A0]/25 border border-[#A8B5A0] p-4 text-xs text-[#252922] leading-relaxed">
                <strong className="text-[#173F35]">Measured Conclusion:</strong>{' '}
                {comparison.comparisonSummary}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F5F1E8] border-b border-[#DDD8CC] text-[11px] uppercase tracking-wider text-[#77766E]">
                    <th className="py-3 px-4 font-semibold">Metric</th>
                    <th className="py-3 px-4 font-semibold">Model A · Neural Network (MLP)</th>
                    <th className="py-3 px-4 font-semibold">Model B · ConvNet (CNN)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE5D9] font-mono-num">
                  <tr>
                    <td className="py-2.5 px-4 font-sans font-medium text-[#252922]">Accuracy</td>
                    <td className="py-2.5 px-4">{comparison.mlp.evaluation?.accuracy}%</td>
                    <td className="py-2.5 px-4 font-bold text-[#173F35]">
                      {comparison.cnn.evaluation?.accuracy}%
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-sans font-medium text-[#252922]">
                      Precision / Recall / F1
                    </td>
                    <td className="py-2.5 px-4">
                      {comparison.mlp.evaluation?.precision}% / {comparison.mlp.evaluation?.recall}% /{' '}
                      {comparison.mlp.evaluation?.f1Score}%
                    </td>
                    <td className="py-2.5 px-4">
                      {comparison.cnn.evaluation?.precision}% / {comparison.cnn.evaluation?.recall}% /{' '}
                      {comparison.cnn.evaluation?.f1Score}%
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-sans font-medium text-[#252922]">
                      Training Time
                    </td>
                    <td className="py-2.5 px-4">{comparison.mlp.trainingDurationSeconds}s</td>
                    <td className="py-2.5 px-4">{comparison.cnn.trainingDurationSeconds}s</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-sans font-medium text-[#252922]">
                      Single-Sample Inference
                    </td>
                    <td className="py-2.5 px-4">
                      {comparison.mlp.evaluation?.inferenceLatencyMs} ms
                    </td>
                    <td className="py-2.5 px-4">
                      {comparison.cnn.evaluation?.inferenceLatencyMs} ms
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-sans font-medium text-[#252922]">
                      Parameters / Size
                    </td>
                    <td className="py-2.5 px-4">
                      {comparison.mlp.parameterCount.toLocaleString()} ({comparison.mlp.fileSizeKB} KB)
                    </td>
                    <td className="py-2.5 px-4">
                      {comparison.cnn.parameterCount.toLocaleString()} ({comparison.cnn.fileSizeKB} KB)
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
