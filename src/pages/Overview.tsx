import React from 'react';
import {
  Database,
  Layers,
  FlaskConical,
  Cpu,
  Target,
  Activity,
  Clock,
  Sparkles,
  PenTool,
  Play,
  SlidersHorizontal,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { MetricCard } from '../components/MetricCard';
import { ChartCard } from '../components/ChartCard';
import { SkeletonCard, SkeletonBlock } from '../components/Skeleton';
import type { OverviewResponse, PageId } from '../types/inklab';

interface OverviewProps {
  overview: OverviewResponse | null;
  loading: boolean;
  backendOnline: boolean;
  onRefresh: () => void;
  onNavigate: (page: PageId) => void;
  compactMode: boolean;
}

export const Overview: React.FC<OverviewProps> = ({
  overview,
  loading,
  backendOnline,
  onRefresh,
  onNavigate,
  compactMode,
}) => {
  if (!backendOnline) {
    return (
      <div className="inklab-card p-8 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-[#D97745]/15 text-[#B8572A] flex items-center justify-center">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="font-display text-xl font-semibold text-[#252922]">
          INKLAB ML Backend Is Offline
        </h2>
        <p className="text-xs sm:text-sm text-[#77766E] max-w-lg mx-auto leading-relaxed">
          Start the FastAPI backend server to enable automatic MNIST dataset management, real
          TensorFlow model training, preprocessing visualization, and live handwriting recognition.
        </p>
        <div className="max-w-md mx-auto rounded-xl bg-[#EAE5D9] border border-[#DDD8CC] p-3 text-left font-mono-num text-xs text-[#252922]">
          cd backend
          <br />
          .\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[#173F35] text-[#FFFEFA] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry Connection</span>
        </button>
      </div>
    );
  }

  if (loading && !overview) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <SkeletonBlock />
          <SkeletonBlock />
        </div>
      </div>
    );
  }

  const ds = overview?.dataset;
  const activeModel = overview?.activeModel;
  const training = overview?.training;
  const preds = overview?.predictions;
  const bench = overview?.handwritingBenchmark;

  const dsReady = ds?.status === 'ready';
  const modelEval = activeModel?.evaluation;
  const trainingHistory =
    training && training.history.length > 0
      ? training.history
      : activeModel?.history ?? [];

  const predictionActivityData = preds?.recentActivity
    ? [...preds.recentActivity].reverse().map((p, idx) => ({
        label: `#${idx + 1} (${p.predictedDigit})`,
        confidence: p.confidence,
        latency: p.processingTimeMs,
      }))
    : [];

  return (
    <div className="space-y-6 inklab-page-enter">
      {/* Quick Actions Bar */}
      <section className="inklab-card-sand p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#252922]">Laboratory Quick Actions</p>
          <p className="text-[11px] text-[#77766E]">
            All statistics below reflect live backend state — no fabricated metrics.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('dataset')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#FFFEFA] hover:bg-[#F5F1E8] text-[#252922] border border-[#DDD8CC] cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-[#173F35]" />
            <span>Explore MNIST</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('training')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#FFFEFA] hover:bg-[#F5F1E8] text-[#252922] border border-[#DDD8CC] cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 text-[#D97745]" />
            <span>Train Model</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('preprocessing')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#FFFEFA] hover:bg-[#F5F1E8] text-[#252922] border border-[#DDD8CC] cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#173F35]" />
            <span>Preprocessing Studio</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('playground')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#173F35] hover:bg-[#1E5043] text-[#FFFEFA] cursor-pointer"
          >
            <PenTool className="w-3.5 h-3.5" />
            <span>Recognize Digit</span>
          </button>
        </div>
      </section>

      {/* Dataset KPIs */}
      <div>
        <h2 className="text-[11px] font-semibold uppercase tracking-widest text-[#77766E] mb-3">
          Dataset Status &amp; Dimensions
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <MetricCard
            label="Dataset Status"
            value={
              dsReady
                ? 'Ready'
                : ds?.status === 'downloading'
                  ? `${Math.round(ds.progress)}%`
                  : ds?.status === 'error'
                    ? 'Error'
                    : 'Pending'
            }
            sublabel={
              ds?.loadedFromCache
                ? 'Loaded from local cache'
                : dsReady
                  ? 'Downloaded & verified'
                  : ds?.error || 'Initializing MNIST'
            }
            badge={dsReady ? 'REAL MNIST' : 'STATUS'}
            icon={Database}
            accent={dsReady ? 'forest' : 'orange'}
            compact={compactMode}
          />
          <MetricCard
            label="Dataset Size"
            value={dsReady ? ds.totalSamples.toLocaleString() : '—'}
            sublabel={dsReady ? `${ds.sizeMB} MB · 28 × 28 grayscale` : 'Awaiting dataset load'}
            badge="10 Classes"
            icon={Layers}
            accent="sage"
            compact={compactMode}
          />
          <MetricCard
            label="Training Samples"
            value={dsReady ? ds.trainSamples.toLocaleString() : '—'}
            sublabel="85.7% official train split"
            badge="Train"
            icon={Sparkles}
            accent="forest"
            compact={compactMode}
          />
          <MetricCard
            label="Testing Samples"
            value={dsReady ? ds.testSamples.toLocaleString() : '—'}
            sublabel="14.3% official holdout split"
            badge="Test"
            icon={FlaskConical}
            accent="ink"
            compact={compactMode}
          />
        </div>
      </div>

      {/* Model & Prediction KPIs */}
      <div>
        <h2 className="text-[11px] font-semibold uppercase tracking-widest text-[#77766E] mb-3">
          Active Model &amp; Inference Telemetry
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <MetricCard
            label="Current Model"
            value={activeModel ? activeModel.architecture.toUpperCase() : 'None'}
            sublabel={
              activeModel
                ? `${activeModel.version} · ${activeModel.parameterCount.toLocaleString()} params`
                : 'No trained model saved yet'
            }
            badge={activeModel ? 'LOADED' : 'UNTRAINED'}
            icon={Cpu}
            accent={activeModel ? 'forest' : 'orange'}
            compact={compactMode}
          />
          <MetricCard
            label="MNIST Test Accuracy"
            value={modelEval ? `${modelEval.accuracy.toFixed(2)}%` : '—'}
            sublabel={
              modelEval
                ? `${modelEval.correctCount.toLocaleString()} / ${modelEval.testSamples.toLocaleString()} correct`
                : 'Train a model to measure'
            }
            badge={training?.status === 'running' ? 'TRAINING' : 'MEASURED'}
            icon={Target}
            accent="forest"
            compact={compactMode}
          />
          <MetricCard
            label="Predictions & Confidence"
            value={preds ? String(preds.totalPredictions) : '0'}
            sublabel={
              preds?.averageConfidence !== null && preds?.averageConfidence !== undefined
                ? `Avg confidence: ${preds.averageConfidence}%`
                : 'No saved predictions yet'
            }
            badge={
              bench && bench.handwritingAccuracy !== null
                ? `HW Acc ${bench.handwritingAccuracy}%`
                : 'HISTORY'
            }
            icon={Activity}
            accent="sage"
            compact={compactMode}
          />
          <MetricCard
            label="Model Inference Time"
            value={modelEval ? `${modelEval.inferenceLatencyMs.toFixed(2)} ms` : '—'}
            sublabel={
              training?.status
                ? `Latest training: ${training.status}`
                : 'Single-sample latency'
            }
            badge="LATENCY"
            icon={Clock}
            accent="ink"
            compact={compactMode}
          />
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <ChartCard
          title="MNIST Distribution Across Digits 0–9"
          subtitle="Actual class counts from loaded train (60k) and test (10k) splits"
          badge={dsReady ? 'Measured' : 'Pending'}
        >
          {ds?.distribution ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={ds.distribution.perClass}
                  margin={{ top: 8, right: 12, left: -10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#EAE5D9" vertical={false} />
                  <XAxis dataKey="digit" stroke="#77766E" tick={{ fill: '#252922', fontSize: 12 }} />
                  <YAxis stroke="#77766E" tick={{ fill: '#77766E', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFEFA',
                      borderColor: '#DDD8CC',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="trainCount" name="Train" stackId="a" fill="#173F35" />
                  <Bar
                    dataKey="testCount"
                    name="Test"
                    stackId="a"
                    fill="#D97745"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-xs text-[#77766E] border border-dashed border-[#DDD8CC] rounded-xl">
              Waiting for MNIST dataset to finish downloading/loading...
            </div>
          )}
        </ChartCard>

        <ChartCard
          title="Training History (Real Epochs)"
          subtitle={
            activeModel
              ? `Measured progression for ${activeModel.name}`
              : 'Train a Neural Network or CNN to populate real epoch curves'
          }
          badge={trainingHistory.length > 0 ? 'Measured' : 'Empty'}
        >
          {trainingHistory.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={trainingHistory}
                  margin={{ top: 8, right: 12, left: -14, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#EAE5D9" />
                  <XAxis
                    dataKey="epoch"
                    stroke="#77766E"
                    tick={{ fill: '#252922', fontSize: 11 }}
                    tickFormatter={(v) => `E${v}`}
                  />
                  <YAxis
                    domain={['auto', 100]}
                    stroke="#77766E"
                    tick={{ fill: '#77766E', fontSize: 11 }}
                    unit="%"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFEFA',
                      borderColor: '#DDD8CC',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                    }}
                    formatter={(v: number) => [`${v.toFixed(2)}%`]}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line
                    type="monotone"
                    dataKey="trainAccuracy"
                    name="Train Acc"
                    stroke="#173F35"
                    strokeWidth={2.2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="valAccuracy"
                    name="Val Acc"
                    stroke="#D97745"
                    strokeWidth={2.2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center gap-3 text-xs text-[#77766E] border border-dashed border-[#DDD8CC] rounded-xl">
              <p>No training run has been recorded yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('training')}
                className="px-3 py-1.5 rounded-lg bg-[#173F35] text-[#FFFEFA] font-semibold cursor-pointer"
              >
                Go to Training Studio
              </button>
            </div>
          )}
        </ChartCard>
      </div>

      {/* Prediction Activity & Model Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <ChartCard
          title="Prediction Activity & Confidence"
          subtitle="Recent saved inferences from Playground & Uploads"
          badge={`${preds?.totalPredictions ?? 0} saved`}
          className="xl:col-span-7"
        >
          {predictionActivityData.length > 0 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={predictionActivityData}
                  margin={{ top: 8, right: 12, left: -14, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#EAE5D9" />
                  <XAxis dataKey="label" stroke="#77766E" tick={{ fill: '#252922', fontSize: 11 }} />
                  <YAxis
                    domain={[0, 100]}
                    stroke="#77766E"
                    tick={{ fill: '#77766E', fontSize: 11 }}
                    unit="%"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFEFA',
                      borderColor: '#DDD8CC',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                    }}
                    formatter={(v: number) => [`${v.toFixed(1)}%`, 'Confidence']}
                  />
                  <Area
                    type="monotone"
                    dataKey="confidence"
                    stroke="#173F35"
                    fill="#A8B5A0"
                    fillOpacity={0.35}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-60 flex flex-col items-center justify-center gap-3 text-xs text-[#77766E] border border-dashed border-[#DDD8CC] rounded-xl">
              <p>Save predictions in the Digit Playground to track confidence over time.</p>
              <button
                type="button"
                onClick={() => onNavigate('playground')}
                className="px-3 py-1.5 rounded-lg bg-[#173F35] text-[#FFFEFA] font-semibold cursor-pointer"
              >
                Open Digit Playground
              </button>
            </div>
          )}
        </ChartCard>

        {/* Model Performance Summary */}
        <section className="inklab-card p-5 xl:col-span-5 flex flex-col justify-between space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#252922]">Model Performance Summary</h3>
            <p className="text-xs text-[#77766E] mt-0.5">
              {activeModel ? activeModel.name : 'No active trained model'}
            </p>
          </div>

          {modelEval ? (
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3">
                <span className="text-[#77766E] block">Test Accuracy</span>
                <span className="font-mono-num text-lg font-semibold text-[#173F35]">
                  {modelEval.accuracy.toFixed(2)}%
                </span>
              </div>
              <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3">
                <span className="text-[#77766E] block">Macro F1-Score</span>
                <span className="font-mono-num text-lg font-semibold text-[#252922]">
                  {modelEval.f1Score.toFixed(2)}%
                </span>
              </div>
              <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3">
                <span className="text-[#77766E] block">Precision / Recall</span>
                <span className="font-mono-num text-sm font-semibold text-[#252922]">
                  {modelEval.precision.toFixed(1)}% / {modelEval.recall.toFixed(1)}%
                </span>
              </div>
              <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3">
                <span className="text-[#77766E] block">Handwriting Benchmark</span>
                <span className="font-mono-num text-sm font-semibold text-[#D97745]">
                  {bench && bench.handwritingAccuracy !== null
                    ? `${bench.handwritingAccuracy}% (${bench.totalTests})`
                    : 'Not tested yet'}
                </span>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[#F5F1E8] border border-dashed border-[#DDD8CC] p-6 text-center text-xs text-[#77766E]">
              Train either the Neural Network (MLP) or Convolutional Neural Network (CNN) to
              measure test accuracy, precision, recall, F1-score, and inference latency.
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-[#EAE5D9] text-xs">
            <span className="text-[#77766E]">
              Saved models: <strong className="font-mono-num text-[#252922]">{overview?.modelsCount ?? 0}</strong>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('evaluation')}
              className="font-semibold text-[#173F35] hover:underline cursor-pointer"
            >
              View Evaluation &amp; Comparison →
            </button>
          </div>
        </section>
      </div>

      {/* Recent Prediction Gallery */}
      <section className="inklab-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#252922]">Recent Prediction Gallery</h3>
            <p className="text-xs text-[#77766E]">
              Real inputs paired with their preprocessed 28×28 representations
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs font-semibold text-[#173F35] hover:underline cursor-pointer"
          >
            Open Full History &amp; Benchmark →
          </button>
        </div>

        {preds && preds.recentActivity.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {preds.recentActivity.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <img
                    src={item.originalImage}
                    alt={`Input ${item.predictedDigit}`}
                    className="w-12 h-12 rounded-lg object-contain bg-[#FFFEFA] border border-[#DDD8CC]"
                  />
                  <img
                    src={item.preprocessedImage}
                    alt={`28x28 ${item.predictedDigit}`}
                    className="w-12 h-12 rounded-lg object-contain bg-[#252922] border border-[#DDD8CC]"
                  />
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono-num font-bold text-[#173F35]">
                    Pred: {item.predictedDigit}
                  </span>
                  <span className="font-mono-num text-[#252922]">
                    {item.confidence.toFixed(1)}%
                  </span>
                </div>
                <p className="text-[10px] text-[#77766E] truncate">{item.timestamp}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[#DDD8CC] bg-[#F5F1E8]/60 p-8 text-center text-xs text-[#77766E]">
            No predictions have been saved yet. Test a drawing or uploaded image in the Digit
            Playground and click <strong>Save Prediction</strong>.
          </div>
        )}
      </section>
    </div>
  );
};
