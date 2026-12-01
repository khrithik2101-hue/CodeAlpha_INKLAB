import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Save,
  Cpu,
  Terminal,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  FolderOpen,
  Clock,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { inklabApi } from '../api/client';
import { ChartCard } from '../components/ChartCard';
import type { DatasetStatus, SavedModelInfo, TrainingStatus } from '../types/inklab';

interface ModelTrainingProps {
  datasetStatus: DatasetStatus | null;
  trainingStatus: TrainingStatus | null;
  models: SavedModelInfo[];
  onRefreshAll: () => void;
  onNotify: (type: 'success' | 'error' | 'info' | 'warning', title: string, message?: string) => void;
}

export const ModelTraining: React.FC<ModelTrainingProps> = ({
  datasetStatus,
  trainingStatus,
  models,
  onRefreshAll,
  onNotify,
}) => {
  const [architecture, setArchitecture] = useState<'mlp' | 'cnn'>('cnn');
  const [epochs, setEpochs] = useState<number>(5);
  const [batchSize, setBatchSize] = useState<number>(64);
  const [learningRate, setLearningRate] = useState<number>(0.001);
  const [optimizer, setOptimizer] = useState<'Adam' | 'SGD'>('Adam');
  const [validationSplit, setValidationSplit] = useState<number>(0.1);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const logRef = useRef<HTMLDivElement | null>(null);

  const isRunning = trainingStatus?.status === 'running';
  const isPaused = trainingStatus?.status === 'paused';
  const isActiveJob = isRunning || isPaused;
  const dsReady = datasetStatus?.status === 'ready';

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [trainingStatus?.logs]);

  const handleStart = async () => {
    setBusyAction('start');
    try {
      await inklabApi.startTraining({
        architecture,
        epochs,
        batchSize,
        learningRate,
        optimizer,
        validationSplit,
      });
      onNotify(
        'info',
        `Started ${architecture.toUpperCase()} Training`,
        `Training on 60,000 MNIST samples for ${epochs} epochs.`
      );
      onRefreshAll();
    } catch (err) {
      onNotify('error', 'Could not start training', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handlePauseResume = async () => {
    setBusyAction('pause');
    try {
      if (isPaused) {
        await inklabApi.resumeTraining();
      } else {
        await inklabApi.pauseTraining();
      }
      onRefreshAll();
    } catch (err) {
      onNotify('error', 'Training control failed', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleStop = async () => {
    setBusyAction('stop');
    try {
      await inklabApi.stopTraining();
      onNotify('info', 'Stopping training', 'Saving best checkpoint after current batch...');
      onRefreshAll();
    } catch (err) {
      onNotify('error', 'Stop failed', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveSnapshot = async () => {
    setBusyAction('save');
    try {
      const saved = await inklabApi.saveModelSnapshot();
      onNotify('success', 'Model Snapshot Saved', saved.name);
      onRefreshAll();
    } catch (err) {
      onNotify('error', 'Save failed', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleLoadModel = async (id: string) => {
    setBusyAction(`load-${id}`);
    try {
      const res = await inklabApi.loadModel(id);
      onNotify('success', 'Model Activated', res.activeModel.name);
      onRefreshAll();
    } catch (err) {
      onNotify('error', 'Load failed', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteModel = async (id: string) => {
    setBusyAction(`del-${id}`);
    try {
      await inklabApi.deleteModel(id);
      onNotify('info', 'Saved model removed');
      onRefreshAll();
    } catch (err) {
      onNotify('error', 'Delete failed', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const history = trainingStatus?.history ?? [];

  const statusPill = {
    idle: { text: 'Idle', cls: 'bg-[#EAE5D9] text-[#252922]' },
    running: { text: 'Training Live', cls: 'bg-[#173F35] text-[#FFFEFA]' },
    paused: { text: 'Paused', cls: 'bg-[#D97745] text-[#FFFEFA]' },
    stopped: { text: 'Stopped (Checkpoint Saved)', cls: 'bg-[#D97745]/20 text-[#B8572A]' },
    completed: { text: 'Training Completed', cls: 'bg-[#A8B5A0]/35 text-[#173F35]' },
    error: { text: 'Error', cls: 'bg-[#B84A39]/15 text-[#B84A39]' },
  }[trainingStatus?.status ?? 'idle'];

  return (
    <div className="space-y-6 inklab-page-enter">
      {!dsReady && (
        <div className="inklab-card p-4 border-[#D97745]/40 bg-[#D97745]/8 flex items-center gap-3 text-xs text-[#252922]">
          <AlertTriangle className="w-4 h-4 text-[#B8572A] shrink-0" />
          <span>
            MNIST dataset is currently <strong>{datasetStatus?.status ?? 'initializing'}</strong>.
            Real model training will unlock automatically once the 60,000 training images are
            loaded.
          </span>
        </div>
      )}

      {/* Configuration + Live Monitor */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Configuration Card */}
        <section className="inklab-card p-5 xl:col-span-5 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#252922]">
                Model &amp; Hyperparameters
              </h2>
              <p className="text-xs text-[#77766E]">
                Real TensorFlow/Keras training on 60,000 MNIST digits
              </p>
            </div>
            <Cpu className="w-4 h-4 text-[#173F35]" />
          </div>

          {/* Architecture Choice */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {[
              {
                id: 'mlp' as const,
                title: 'Model A: Neural Network',
                desc: 'Flatten → Dense(256, ReLU) → Dropout → Dense(128, ReLU) → 10',
              },
              {
                id: 'cnn' as const,
                title: 'Model B: ConvNet (CNN)',
                desc: 'Conv2D(32) → Pool → Conv2D(64) → Pool → Dropout → Dense(128) → 10',
              },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                disabled={isActiveJob}
                onClick={() => setArchitecture(m.id)}
                className={`text-left rounded-xl p-3 border transition-colors cursor-pointer disabled:opacity-60 ${
                  architecture === m.id
                    ? 'bg-[#173F35]/8 border-[#173F35] text-[#252922]'
                    : 'bg-[#F5F1E8] border-[#DDD8CC] text-[#77766E] hover:border-[#252922]/40'
                }`}
              >
                <span className="block text-xs font-semibold text-[#252922]">{m.title}</span>
                <span className="block text-[11px] mt-1 leading-relaxed">{m.desc}</span>
              </button>
            ))}
          </div>

          {/* Hyperparameters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="sm:col-span-2">
              <div className="flex justify-between mb-1.5">
                <label htmlFor="train-epochs" className="font-medium text-[#252922]">
                  Epochs (1–30)
                </label>
                <span className="font-mono-num font-semibold text-[#173F35]">{epochs}</span>
              </div>
              <input
                id="train-epochs"
                type="range"
                min={1}
                max={30}
                value={epochs}
                disabled={isActiveJob}
                onChange={(e) => setEpochs(Number(e.target.value))}
                className="w-full accent-[#173F35] cursor-pointer"
              />
            </div>

            <div>
              <label htmlFor="train-batch" className="block font-medium text-[#252922] mb-1.5">
                Batch Size
              </label>
              <select
                id="train-batch"
                value={batchSize}
                disabled={isActiveJob}
                onChange={(e) => setBatchSize(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] px-3 py-2 font-mono-num text-[#252922]"
              >
                {[32, 64, 128, 256].map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="train-lr" className="block font-medium text-[#252922] mb-1.5">
                Learning Rate
              </label>
              <select
                id="train-lr"
                value={learningRate}
                disabled={isActiveJob}
                onChange={(e) => setLearningRate(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] px-3 py-2 font-mono-num text-[#252922]"
              >
                {[0.0003, 0.0005, 0.001, 0.003, 0.01].map((lr) => (
                  <option key={lr} value={lr}>
                    {lr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="train-val" className="block font-medium text-[#252922] mb-1.5">
                Validation Split
              </label>
              <select
                id="train-val"
                value={validationSplit}
                disabled={isActiveJob}
                onChange={(e) => setValidationSplit(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] px-3 py-2 font-mono-num text-[#252922]"
              >
                {[0.1, 0.15, 0.2].map((v) => (
                  <option key={v} value={v}>
                    {(v * 100).toFixed(0)}% ({Math.round(60000 * v).toLocaleString()})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block font-medium text-[#252922] mb-1.5">Optimizer</span>
              <div className="grid grid-cols-2 gap-2">
                {(['Adam', 'SGD'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    disabled={isActiveJob}
                    onClick={() => setOptimizer(opt)}
                    className={`py-2 rounded-xl font-medium border cursor-pointer ${
                      optimizer === opt
                        ? 'bg-[#173F35] text-[#FFFEFA] border-[#173F35]'
                        : 'bg-[#F5F1E8] text-[#252922] border-[#DDD8CC]'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Control Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleStart}
              disabled={!dsReady || isActiveJob || busyAction !== null}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#173F35] hover:bg-[#1E5043] text-[#FFFEFA] disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Start Training</span>
            </button>

            <button
              type="button"
              onClick={handlePauseResume}
              disabled={!isActiveJob}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-[#EAE5D9] hover:bg-[#DDD8CC] text-[#252922] disabled:opacity-40 cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>{isPaused ? 'Resume' : 'Pause'}</span>
            </button>

            <button
              type="button"
              onClick={handleStop}
              disabled={!isActiveJob}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-[#D97745] hover:bg-[#C36535] text-[#FFFEFA] disabled:opacity-40 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Stop</span>
            </button>
          </div>
        </section>

        {/* Live Training Monitor */}
        <section className="inklab-card p-5 xl:col-span-7 flex flex-col space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#252922]">
                Training Monitor
              </h2>
              <p className="text-xs text-[#77766E]">
                Real-time epoch metrics, duration, ETA, and best checkpoint tracking
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${statusPill.cls}`}>
                {statusPill.text}
              </span>
              <button
                type="button"
                onClick={handleSaveSnapshot}
                disabled={models.length === 0 || isRunning || busyAction === 'save'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#EAE5D9] hover:bg-[#DDD8CC] text-[#252922] disabled:opacity-40 cursor-pointer"
                title="Save active model snapshot"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Model</span>
              </button>
            </div>
          </div>

          {trainingStatus?.status === 'completed' && (
            <div className="rounded-xl bg-[#A8B5A0]/25 border border-[#A8B5A0] px-4 py-2.5 flex items-center gap-2 text-xs text-[#173F35]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Training finished in{' '}
                <strong className="font-mono-num">{trainingStatus.elapsedSeconds}s</strong>. Best
                checkpoint saved and activated automatically.
              </span>
            </div>
          )}

          {trainingStatus?.error && (
            <div className="rounded-xl bg-[#D97745]/12 border border-[#D97745]/40 px-4 py-2.5 text-xs text-[#B8572A]">
              <strong>Training Error:</strong> {trainingStatus.error}
            </div>
          )}

          {/* Progress & Timing */}
          <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#252922]">
                Epoch{' '}
                <strong className="font-mono-num">
                  {trainingStatus?.currentEpoch ?? 0} / {trainingStatus?.totalEpochs ?? 0}
                </strong>{' '}
                <span className="text-[#77766E]">
                  (Batch {trainingStatus?.currentBatch ?? 0}/{trainingStatus?.totalBatches ?? 0})
                </span>
              </span>
              <div className="flex items-center gap-4 font-mono-num text-[#77766E]">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  Elapsed: {trainingStatus?.elapsedSeconds ?? 0}s
                </span>
                <span>
                  ETA:{' '}
                  {trainingStatus?.estimatedRemainingSeconds !== null &&
                  trainingStatus?.estimatedRemainingSeconds !== undefined
                    ? `${trainingStatus.estimatedRemainingSeconds}s`
                    : '—'}
                </span>
                <span className="font-semibold text-[#173F35]">
                  {trainingStatus?.progress ?? 0}%
                </span>
              </div>
            </div>

            <div className="h-2.5 rounded-full bg-[#DDD8CC] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#173F35] transition-all duration-300"
                style={{ width: `${trainingStatus?.progress ?? 0}%` }}
              />
            </div>

            {history.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs">
                <div className="rounded-lg bg-[#FFFEFA] border border-[#DDD8CC] px-3 py-2">
                  <span className="text-[10px] text-[#77766E] block">Train Accuracy</span>
                  <span className="font-mono-num font-semibold text-[#173F35]">
                    {history[history.length - 1].trainAccuracy.toFixed(2)}%
                  </span>
                </div>
                <div className="rounded-lg bg-[#FFFEFA] border border-[#DDD8CC] px-3 py-2">
                  <span className="text-[10px] text-[#77766E] block">Val Accuracy</span>
                  <span className="font-mono-num font-semibold text-[#D97745]">
                    {history[history.length - 1].valAccuracy.toFixed(2)}%
                  </span>
                </div>
                <div className="rounded-lg bg-[#FFFEFA] border border-[#DDD8CC] px-3 py-2">
                  <span className="text-[10px] text-[#77766E] block">Train Loss</span>
                  <span className="font-mono-num font-semibold text-[#252922]">
                    {history[history.length - 1].trainLoss.toFixed(4)}
                  </span>
                </div>
                <div className="rounded-lg bg-[#FFFEFA] border border-[#DDD8CC] px-3 py-2">
                  <span className="text-[10px] text-[#77766E] block">Val Loss</span>
                  <span className="font-mono-num font-semibold text-[#252922]">
                    {history[history.length - 1].valLoss.toFixed(4)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Terminal Log Stream */}
          <div className="flex-1 flex flex-col min-h-[200px]">
            <div className="flex items-center justify-between px-3 py-2 rounded-t-xl bg-[#EAE5D9] border border-b-0 border-[#DDD8CC]">
              <span className="text-[11px] font-semibold text-[#252922] flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-[#173F35]" />
                Training Logs (TensorFlow Output)
              </span>
              <span className="text-[10px] font-mono-num text-[#77766E]">
                {trainingStatus?.logs.length ?? 0} lines
              </span>
            </div>
            <div
              ref={logRef}
              className="flex-1 max-h-56 overflow-y-auto rounded-b-xl bg-[#252922] text-[#F5F1E8] p-3.5 font-mono-num text-[11px] leading-relaxed space-y-1"
            >
              {(trainingStatus?.logs ?? []).map((line, idx) => (
                <div
                  key={`${idx}-${line.slice(0, 10)}`}
                  className={
                    line.includes('[DONE]')
                      ? 'text-[#A8B5A0]'
                      : line.includes('[ERROR]')
                        ? 'text-[#F0997B]'
                        : line.includes('★')
                          ? 'text-[#EAB38F]'
                          : 'text-[#F5F1E8]/90'
                  }
                >
                  {line}
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Live Accuracy & Loss Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <ChartCard
          title="Accuracy Curve (Real Epochs)"
          subtitle="Training vs validation accuracy measured per epoch"
          badge={history.length > 0 ? `${history.length} epochs` : 'Waiting'}
        >
          {history.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-[#77766E] border border-dashed border-[#DDD8CC] rounded-xl">
              Start training to observe live TensorFlow accuracy progression.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={history} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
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
                    name="Train Accuracy"
                    stroke="#173F35"
                    strokeWidth={2.2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="valAccuracy"
                    name="Val Accuracy"
                    stroke="#D97745"
                    strokeWidth={2.2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <ChartCard
          title="Loss Curve (Real Epochs)"
          subtitle="Sparse categorical cross-entropy loss per epoch"
          badge={history.length > 0 ? `${history.length} epochs` : 'Waiting'}
        >
          {history.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-[#77766E] border border-dashed border-[#DDD8CC] rounded-xl">
              Start training to observe live loss convergence.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={history} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EAE5D9" />
                  <XAxis
                    dataKey="epoch"
                    stroke="#77766E"
                    tick={{ fill: '#252922', fontSize: 11 }}
                    tickFormatter={(v) => `E${v}`}
                  />
                  <YAxis stroke="#77766E" tick={{ fill: '#77766E', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFEFA',
                      borderColor: '#DDD8CC',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                    }}
                    formatter={(v: number) => [v.toFixed(4)]}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line
                    type="monotone"
                    dataKey="trainLoss"
                    name="Train Loss"
                    stroke="#173F35"
                    strokeWidth={2.2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="valLoss"
                    name="Val Loss"
                    stroke="#D97745"
                    strokeWidth={2.2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>
      </div>

      {/* Model Persistence Manager */}
      <section className="inklab-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-[#252922]">
              Saved Models &amp; Persistence Registry
            </h3>
            <p className="text-xs text-[#77766E]">
              Saved `.keras` models persist across server restarts. Load any version as the active
              inference model.
            </p>
          </div>
          <span className="text-xs font-mono-num text-[#77766E]">
            {models.length} saved model(s)
          </span>
        </div>

        {models.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DDD8CC] bg-[#F5F1E8]/60 p-8 text-center text-xs text-[#77766E]">
            No trained models saved yet. Train Model A (MLP) or Model B (CNN) above to persist your
            first model.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DDD8CC] bg-[#F5F1E8] text-[11px] uppercase tracking-wider text-[#77766E]">
                  <th className="py-3 px-4 font-semibold">Model &amp; Version</th>
                  <th className="py-3 px-4 font-semibold">Config</th>
                  <th className="py-3 px-4 font-semibold">Test Acc</th>
                  <th className="py-3 px-4 font-semibold">Latency</th>
                  <th className="py-3 px-4 font-semibold">Size</th>
                  <th className="py-3 px-4 font-semibold">Trained</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE5D9]">
                {models.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F5F1E8]/60">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#252922]">{m.name}</span>
                        {m.isActive && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#173F35] text-[#FFFEFA]">
                            Active
                          </span>
                        )}
                      </div>
                      <span className="block text-[10px] font-mono-num text-[#77766E]">
                        {m.parameterCount.toLocaleString()} params · {m.id}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono-num text-[#77766E]">
                      {m.config.epochs}ep · bs={m.config.batchSize} · {m.config.optimizer}(
                      {m.config.learningRate})
                    </td>
                    <td className="py-3 px-4 font-mono-num font-semibold text-[#173F35]">
                      {m.evaluation ? `${m.evaluation.accuracy.toFixed(2)}%` : '—'}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-[#252922]">
                      {m.evaluation ? `${m.evaluation.inferenceLatencyMs.toFixed(2)} ms` : '—'}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-[#77766E]">{m.fileSizeKB} KB</td>
                    <td className="py-3 px-4 font-mono-num text-[#77766E]">{m.createdAt}</td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {!m.isActive && (
                          <button
                            type="button"
                            onClick={() => handleLoadModel(m.id)}
                            disabled={busyAction !== null}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#173F35] text-[#FFFEFA] font-medium cursor-pointer"
                          >
                            <FolderOpen className="w-3 h-3" />
                            <span>Activate</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteModel(m.id)}
                          disabled={busyAction !== null}
                          className="p-1.5 rounded-lg text-[#77766E] hover:text-[#B84A39] hover:bg-[#EAE5D9] cursor-pointer"
                          title="Delete saved model"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
