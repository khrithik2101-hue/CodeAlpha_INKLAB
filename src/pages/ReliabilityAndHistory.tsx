import React, { useEffect, useState } from 'react';
import {
  FlaskConical,
  History,
  Trash2,
  Download,
  Search,
  ThumbsUp,
  ThumbsDown,
  AlertTriangle,
  CheckCircle2,
  XCircle,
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
import { DrawingCanvas } from '../components/DrawingCanvas';
import { ChartCard } from '../components/ChartCard';
import { MetricCard } from '../components/MetricCard';
import type {
  BenchmarkSummary,
  PredictionHistoryItem,
  PreprocessingConfig,
  SavedModelInfo,
} from '../types/inklab';

interface ReliabilityAndHistoryProps {
  activeModel: SavedModelInfo | null;
  preprocessingConfig: PreprocessingConfig;
  onNotify: (type: 'success' | 'error' | 'info' | 'warning', title: string, message?: string) => void;
}

const STYLE_TAGS = [
  { id: 'standard', label: 'Standard Handwriting' },
  { id: 'thin-stroke', label: 'Thin Stroke' },
  { id: 'thick-stroke', label: 'Thick Stroke' },
  { id: 'slanted', label: 'Slanted / Cursive' },
  { id: 'small', label: 'Small Digit' },
  { id: 'large', label: 'Large Digit' },
  { id: 'off-center', label: 'Off-Center' },
  { id: 'fast-stroke', label: 'Fast Stroke' },
  { id: 'difficult-pair', label: 'Difficult Pair (4/9, 3/5, 7/2)' },
];

export const ReliabilityAndHistory: React.FC<ReliabilityAndHistoryProps> = ({
  activeModel,
  preprocessingConfig,
  onNotify,
}) => {
  const [tab, setTab] = useState<'benchmark' | 'history'>('benchmark');

  // Benchmark state
  const [targetDigit, setTargetDigit] = useState<number>(4);
  const [styleTag, setStyleTag] = useState<string>('standard');
  const [benchmark, setBenchmark] = useState<BenchmarkSummary | null>(null);
  const [testingBusy, setTestingBusy] = useState<boolean>(false);

  // History state
  const [historyItems, setHistoryItems] = useState<PredictionHistoryItem[]>([]);
  const [digitFilter, setDigitFilter] = useState<string>('all');
  const [feedbackFilter, setFeedbackFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('newest');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedHistory, setSelectedHistory] = useState<PredictionHistoryItem | null>(null);

  const loadBenchmark = async () => {
    try {
      const data = await inklabApi.getBenchmark();
      setBenchmark(data);
    } catch {
      // Offline handled cleanly
    }
  };

  const loadHistory = async () => {
    try {
      const res = await inklabApi.getHistory({
        digit: digitFilter === 'all' ? null : Number(digitFilter),
        feedback: feedbackFilter,
        sortBy,
        search: searchQuery || undefined,
      });
      setHistoryItems(res.items);
    } catch {
      // Offline handled cleanly
    }
  };

  useEffect(() => {
    loadBenchmark();
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [digitFilter, feedbackFilter, sortBy]);

  const handleBenchmarkTest = async (dataUrl: string) => {
    if (!activeModel) {
      onNotify('warning', 'No Trained Model Active', 'Train a model before running handwriting benchmarks.');
      return;
    }
    setTestingBusy(true);
    try {
      const res = await inklabApi.submitBenchmarkTest({
        imageDataUrl: dataUrl,
        actualDigit: targetDigit,
        styleTag,
        ...preprocessingConfig,
      });
      if (!res.valid) {
        onNotify('warning', 'Benchmark Input Rejected', res.error || 'Draw a clearer digit.');
      } else if (res.entry && res.benchmark) {
        setBenchmark(res.benchmark);
        onNotify(
          res.entry.correct ? 'success' : 'warning',
          res.entry.correct
            ? `Correct (${res.entry.predictedDigit})`
            : `Misclassified: True ${res.entry.actualDigit} → Pred ${res.entry.predictedDigit}`,
          `Confidence: ${res.entry.confidence.toFixed(1)}% · Style: ${res.entry.styleTag}`
        );
      }
    } catch (err) {
      onNotify('error', 'Benchmark failed', (err as Error).message);
    } finally {
      setTestingBusy(false);
    }
  };

  const handleExportHistory = (format: 'json' | 'csv') => {
    if (historyItems.length === 0) return;
    let content = '';
    let mime = 'application/json';
    if (format === 'json') {
      content = JSON.stringify(historyItems, null, 2);
    } else {
      mime = 'text/csv';
      const header = 'id,timestamp,predictedDigit,confidence,processingTimeMs,inputType,feedback,modelName\n';
      const rows = historyItems
        .map(
          (r) =>
            `${r.id},"${r.timestamp}",${r.predictedDigit},${r.confidence},${r.processingTimeMs},${r.inputType},${r.feedback},"${r.modelName || ''}"`
        )
        .join('\n');
      content = header + rows;
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inklab-predictions.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const mnistAcc = activeModel?.evaluation?.accuracy;

  return (
    <div className="space-y-6 inklab-page-enter">
      {/* Sub-tab switcher */}
      <div className="inline-flex p-1 rounded-xl bg-[#EAE5D9] border border-[#DDD8CC]">
        <button
          type="button"
          onClick={() => setTab('benchmark')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            tab === 'benchmark' ? 'bg-[#173F35] text-[#FFFEFA]' : 'text-[#252922]'
          }`}
        >
          <FlaskConical className="w-3.5 h-3.5" />
          <span>Handwriting Reliability Testing</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            tab === 'history' ? 'bg-[#173F35] text-[#FFFEFA]' : 'text-[#252922]'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Persistent Prediction History ({historyItems.length})</span>
        </button>
      </div>

      {tab === 'benchmark' ? (
        <div className="space-y-6">
          {/* Handwriting vs MNIST KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label="Real-World Handwriting Acc"
              value={
                benchmark && benchmark.handwritingAccuracy !== null
                  ? `${benchmark.handwritingAccuracy}%`
                  : '—'
              }
              sublabel={`${benchmark?.correctCount ?? 0} / ${benchmark?.totalTests ?? 0} manual drawings`}
              badge="LIVE BENCHMARK"
              icon={FlaskConical}
              accent="orange"
              compact
            />
            <MetricCard
              label="MNIST Test Accuracy"
              value={mnistAcc !== undefined ? `${mnistAcc.toFixed(2)}%` : '—'}
              sublabel="Measured on official 10k MNIST"
              badge="DATASET"
              icon={CheckCircle2}
              accent="forest"
              compact
            />
            <MetricCard
              label="Generalization Gap"
              value={
                mnistAcc !== undefined &&
                benchmark &&
                benchmark.handwritingAccuracy !== null
                  ? `${(benchmark.handwritingAccuracy - mnistAcc).toFixed(1)}%`
                  : '—'
              }
              sublabel="Handwriting minus MNIST acc"
              icon={AlertTriangle}
              accent="ink"
              compact
            />
            <MetricCard
              label="Avg Benchmark Confidence"
              value={
                benchmark && benchmark.averageConfidence !== null
                  ? `${benchmark.averageConfidence}%`
                  : '—'
              }
              sublabel="Across manual style tests"
              icon={History}
              accent="sage"
              compact
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Benchmark Test Pad */}
            <section className="inklab-card p-5 xl:col-span-5 space-y-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#252922]">
                  Manual Handwriting Probe
                </h2>
                <p className="text-xs text-[#77766E]">
                  Specify the true digit &amp; style variation, draw it, and record genuine
                  out-of-distribution handwriting reliability.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-[#252922] mb-1">
                    Actual Digit Label (0–9)
                  </label>
                  <select
                    value={targetDigit}
                    onChange={(e) => setTargetDigit(Number(e.target.value))}
                    className="w-full rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] px-3 py-2 font-mono-num text-[#252922]"
                  >
                    {Array.from({ length: 10 }, (_, d) => (
                      <option key={d} value={d}>
                        Digit {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-[#252922] mb-1">
                    Handwriting Style Condition
                  </label>
                  <select
                    value={styleTag}
                    onChange={(e) => setStyleTag(e.target.value)}
                    className="w-full rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] px-3 py-2 text-[#252922]"
                  >
                    {STYLE_TAGS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <DrawingCanvas
                compact
                isBusy={testingBusy}
                recognizeLabel="Run & Record Test"
                onRecognize={handleBenchmarkTest}
              />
            </section>

            {/* Style Breakdown & Recorded Cases */}
            <div className="xl:col-span-7 space-y-5">
              <ChartCard
                title="Accuracy by Handwriting Style"
                subtitle="Real measured reliability across stroke thicknesses, slants, and sizes"
                badge={`${benchmark?.totalTests ?? 0} trials`}
              >
                {benchmark && benchmark.styleBreakdown.length > 0 ? (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={benchmark.styleBreakdown}
                        margin={{ top: 8, right: 12, left: -14, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#EAE5D9" vertical={false} />
                        <XAxis
                          dataKey="style"
                          stroke="#77766E"
                          tick={{ fill: '#252922', fontSize: 11 }}
                        />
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
                          formatter={(v: number) => [`${v}%`, 'Handwriting Acc']}
                        />
                        <Bar dataKey="accuracy" fill="#D97745" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="h-56 flex items-center justify-center text-xs text-[#77766E] border border-dashed border-[#DDD8CC] rounded-xl">
                    Submit manual handwriting tests on the left to build your reliability benchmark.
                  </div>
                )}
              </ChartCard>

              <section className="inklab-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#252922]">
                    Recorded Benchmark Trials
                  </h3>
                  {benchmark && benchmark.totalTests > 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        await inklabApi.clearBenchmark();
                        loadBenchmark();
                      }}
                      className="text-xs text-[#B84A39] hover:underline cursor-pointer"
                    >
                      Clear Trials
                    </button>
                  )}
                </div>

                {!benchmark || benchmark.entries.length === 0 ? (
                  <p className="text-xs text-[#77766E]">No handwriting benchmark trials recorded yet.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-72 overflow-y-auto pr-1">
                    {benchmark.entries.map((entry) => (
                      <div
                        key={entry.id}
                        className={`rounded-xl p-3 border flex items-center gap-3 ${
                          entry.correct
                            ? 'bg-[#F5F1E8] border-[#DDD8CC]'
                            : 'bg-[#D97745]/8 border-[#D97745]/35'
                        }`}
                      >
                        <img
                          src={entry.preprocessedImage}
                          alt={`Benchmark ${entry.actualDigit}`}
                          className="w-12 h-12 rounded-lg bg-[#252922] object-contain shrink-0"
                        />
                        <div className="flex-1 min-w-0 text-xs">
                          <div className="flex items-center gap-1.5">
                            {entry.correct ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#173F35]" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 text-[#B8572A]" />
                            )}
                            <span className="font-mono-num font-semibold text-[#252922]">
                              True {entry.actualDigit} · Pred {entry.predictedDigit}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#77766E] mt-0.5">
                            {entry.styleTag} · {entry.confidence.toFixed(1)}%
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await inklabApi.deleteBenchmarkEntry(entry.id);
                            loadBenchmark();
                          }}
                          className="p-1 text-[#77766E] hover:text-[#B84A39] cursor-pointer"
                          aria-label="Delete trial"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      ) : (
        /* Persistent Prediction History Tab */
        <section className="inklab-card p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#252922]">
                Persistent Prediction History
              </h2>
              <p className="text-xs text-[#77766E]">
                Stored on disk with original input, 28×28 preprocessed tensor preview, latency, and
                user feedback
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleExportHistory('json')}
                disabled={historyItems.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#EAE5D9] hover:bg-[#DDD8CC] text-[#252922] disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>JSON</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportHistory('csv')}
                disabled={historyItems.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#EAE5D9] hover:bg-[#DDD8CC] text-[#252922] disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
              {historyItems.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await inklabApi.clearHistory();
                    loadHistory();
                    onNotify('info', 'Prediction history cleared');
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-[#B84A39] bg-[#B84A39]/10 hover:bg-[#B84A39]/20 cursor-pointer"
                >
                  Clear All
                </button>
              )}
            </div>
          </div>

          {/* Search / Filter / Sort Controls */}
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadHistory();
              }}
              className="flex items-center rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] px-3 py-1.5"
            >
              <Search className="w-3.5 h-3.5 text-[#77766E] mr-2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search digit, model, ID..."
                className="bg-transparent text-[#252922] focus:outline-none w-44"
              />
            </form>

            <select
              value={digitFilter}
              onChange={(e) => setDigitFilter(e.target.value)}
              className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] px-3 py-1.5 text-[#252922]"
            >
              <option value="all">All Digits</option>
              {Array.from({ length: 10 }, (_, d) => (
                <option key={d} value={String(d)}>
                  Predicted {d}
                </option>
              ))}
            </select>

            <select
              value={feedbackFilter}
              onChange={(e) => setFeedbackFilter(e.target.value)}
              className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] px-3 py-1.5 text-[#252922]"
            >
              <option value="all">All Feedback</option>
              <option value="correct">Marked Correct</option>
              <option value="incorrect">Marked Incorrect</option>
              <option value="unmarked">Unmarked</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] px-3 py-1.5 text-[#252922]"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="confidence_desc">Highest Confidence</option>
              <option value="confidence_asc">Lowest Confidence</option>
            </select>
          </div>

          {historyItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DDD8CC] bg-[#F5F1E8]/60 p-10 text-center text-xs text-[#77766E]">
              No prediction history entries match the current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F5F1E8] border-b border-[#DDD8CC] text-[11px] uppercase tracking-wider text-[#77766E]">
                    <th className="py-3 px-4 font-semibold">Inputs</th>
                    <th className="py-3 px-4 font-semibold">Predicted</th>
                    <th className="py-3 px-4 font-semibold">Confidence</th>
                    <th className="py-3 px-4 font-semibold">Latency</th>
                    <th className="py-3 px-4 font-semibold">Timestamp</th>
                    <th className="py-3 px-4 font-semibold">Feedback</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE5D9]">
                  {historyItems.map((item) => (
                    <tr key={item.id} className="hover:bg-[#F5F1E8]/60">
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2">
                          <img
                            src={item.originalImage}
                            alt="Original"
                            className="w-9 h-9 rounded bg-[#FFFEFA] border border-[#DDD8CC] object-contain"
                          />
                          <img
                            src={item.preprocessedImage}
                            alt="28x28"
                            className="w-9 h-9 rounded bg-[#252922] border border-[#DDD8CC] object-contain"
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#173F35] text-[#FFFEFA] font-mono-num font-bold">
                          {item.predictedDigit}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono-num font-semibold text-[#173F35]">
                        {item.confidence.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-4 font-mono-num text-[#77766E]">
                        {item.processingTimeMs.toFixed(2)} ms
                      </td>
                      <td className="py-2.5 px-4 font-mono-num text-[#77766E]">
                        {item.timestamp}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await inklabApi.updateHistoryFeedback(item.id, 'correct');
                              loadHistory();
                            }}
                            className={`p-1.5 rounded-lg cursor-pointer ${
                              item.feedback === 'correct'
                                ? 'bg-[#173F35] text-[#FFFEFA]'
                                : 'bg-[#EAE5D9] text-[#77766E] hover:text-[#252922]'
                            }`}
                            title="Mark correct"
                          >
                            <ThumbsUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await inklabApi.updateHistoryFeedback(item.id, 'incorrect');
                              loadHistory();
                            }}
                            className={`p-1.5 rounded-lg cursor-pointer ${
                              item.feedback === 'incorrect'
                                ? 'bg-[#D97745] text-[#FFFEFA]'
                                : 'bg-[#EAE5D9] text-[#77766E] hover:text-[#252922]'
                            }`}
                            title="Mark incorrect"
                          >
                            <ThumbsDown className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => setSelectedHistory(item)}
                          className="text-[#173F35] font-semibold hover:underline cursor-pointer"
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await inklabApi.deleteHistoryItem(item.id);
                            loadHistory();
                          }}
                          className="text-[#77766E] hover:text-[#B84A39] cursor-pointer"
                          aria-label="Delete prediction"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {selectedHistory && (
            <div
              className="fixed inset-0 z-50 bg-[#252922]/45 flex items-center justify-center p-4"
              onClick={() => setSelectedHistory(null)}
            >
              <div
                className="w-full max-w-md rounded-2xl bg-[#FFFEFA] border border-[#DDD8CC] p-6 space-y-4 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between">
                  <h4 className="font-display text-lg font-semibold text-[#252922]">
                    Prediction {selectedHistory.id}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setSelectedHistory(null)}
                    className="text-xs text-[#77766E] hover:text-[#252922]"
                  >
                    Close
                  </button>
                </div>
                <div className="flex items-center justify-around bg-[#F5F1E8] rounded-xl p-4 border border-[#DDD8CC]">
                  <div className="text-center">
                    <img
                      src={selectedHistory.originalImage}
                      alt="Original"
                      className="w-24 h-24 rounded-lg bg-[#FFFEFA] border border-[#DDD8CC] object-contain"
                    />
                    <span className="block text-[11px] text-[#77766E] mt-1">Original</span>
                  </div>
                  <div className="text-center">
                    <img
                      src={selectedHistory.preprocessedImage}
                      alt="Preprocessed"
                      className="w-24 h-24 rounded-lg bg-[#252922] border border-[#DDD8CC] object-contain"
                    />
                    <span className="block text-[11px] text-[#77766E] mt-1">28×28 Input</span>
                  </div>
                </div>
                <div className="text-xs space-y-1.5 font-mono-num">
                  <p>
                    Predicted: <strong>{selectedHistory.predictedDigit}</strong> (
                    {selectedHistory.confidence.toFixed(2)}%)
                  </p>
                  <p>
                    Top 3:{' '}
                    {selectedHistory.top3
                      .map((t) => `${t.digit} (${t.confidence.toFixed(1)}%)`)
                      .join(' · ')}
                  </p>
                  <p>Model: {selectedHistory.modelName || 'N/A'}</p>
                  <p>Latency: {selectedHistory.processingTimeMs.toFixed(2)} ms</p>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
