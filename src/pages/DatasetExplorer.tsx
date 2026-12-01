import React, { useEffect, useState } from 'react';
import {
  Download,
  RefreshCw,
  ShieldCheck,
  Eye,
  Shuffle,
  ChevronLeft,
  ChevronRight,
  Search,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { inklabApi } from '../api/client';
import { ChartCard } from '../components/ChartCard';
import { PixelMatrixGrid } from '../components/PixelMatrixGrid';
import { SkeletonBlock } from '../components/Skeleton';
import type {
  DatasetStatus,
  MnistSampleDetail,
  MnistSampleSummary,
} from '../types/inklab';

interface DatasetExplorerProps {
  datasetStatus: DatasetStatus | null;
  onRefreshStatus: () => void;
  onNotify: (type: 'success' | 'error' | 'info' | 'warning', title: string, message?: string) => void;
}

export const DatasetExplorer: React.FC<DatasetExplorerProps> = ({
  datasetStatus,
  onRefreshStatus,
  onNotify,
}) => {
  const [split, setSplit] = useState<'train' | 'test'>('train');
  const [digitFilter, setDigitFilter] = useState<string>('all');
  const [searchIndexInput, setSearchIndexInput] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalMatching, setTotalMatching] = useState<number>(0);
  const [samples, setSamples] = useState<MnistSampleSummary[]>([]);
  const [loadingSamples, setLoadingSamples] = useState<boolean>(false);
  const [isRandomMode, setIsRandomMode] = useState<boolean>(false);

  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<MnistSampleDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);

  const isReady = datasetStatus?.status === 'ready';

  const fetchPaginatedSamples = async (
    targetPage = page,
    targetSplit = split,
    targetDigit = digitFilter,
    targetSearch = searchIndexInput
  ) => {
    if (!isReady) return;
    setLoadingSamples(true);
    setIsRandomMode(false);
    try {
      const parsedSearch =
        targetSearch.trim() !== '' && !Number.isNaN(Number(targetSearch.trim()))
          ? Number(targetSearch.trim())
          : null;
      const res = await inklabApi.getDatasetSamples({
        split: targetSplit,
        digit: targetDigit === 'all' ? null : Number(targetDigit),
        page: targetPage,
        pageSize: 24,
        searchIndex: parsedSearch,
      });
      setSamples(res.items);
      setTotalPages(res.totalPages);
      setTotalMatching(res.totalMatching);
    } catch (err) {
      onNotify('error', 'Failed to load MNIST samples', (err as Error).message);
    } finally {
      setLoadingSamples(false);
    }
  };

  useEffect(() => {
    if (isReady) {
      fetchPaginatedSamples(page, split, digitFilter, searchIndexInput);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, page, split, digitFilter]);

  const handleDownload = async (force = false) => {
    setActionBusy('download');
    try {
      await inklabApi.downloadDataset(force);
      onNotify(
        'info',
        force ? 'Re-downloading MNIST Dataset' : 'MNIST Download Started',
        'Downloading and validating official archive...'
      );
      onRefreshStatus();
    } catch (err) {
      onNotify('error', 'Download trigger failed', (err as Error).message);
    } finally {
      setActionBusy(null);
    }
  };

  const handleReload = async () => {
    setActionBusy('reload');
    try {
      const res = await inklabApi.reloadDataset();
      onNotify('success', 'Dataset Reloaded', `Status: ${res.status}`);
      onRefreshStatus();
    } catch (err) {
      onNotify('error', 'Reload failed', (err as Error).message);
    } finally {
      setActionBusy(null);
    }
  };

  const handleVerify = async () => {
    setActionBusy('verify');
    try {
      const res = await inklabApi.verifyDataset();
      if (res.integrityValid) {
        onNotify(
          'success',
          'Dataset Integrity Verified',
          `60,000 train + 10,000 test validated (SHA-256 confirmed).`
        );
      } else {
        onNotify('error', 'Integrity Verification Failed', res.error || 'Archive invalid.');
      }
      onRefreshStatus();
    } catch (err) {
      onNotify('error', 'Verification failed', (err as Error).message);
    } finally {
      setActionBusy(null);
    }
  };

  const handleRandomSamples = async () => {
    if (!isReady) return;
    setLoadingSamples(true);
    setIsRandomMode(true);
    try {
      const res = await inklabApi.getRandomSamples({
        split,
        digit: digitFilter === 'all' ? null : Number(digitFilter),
        count: 24,
      });
      setSamples(res.items);
    } catch (err) {
      onNotify('error', 'Failed to fetch random samples', (err as Error).message);
    } finally {
      setLoadingSamples(false);
    }
  };

  const handleInspectSample = async (item: MnistSampleSummary) => {
    setLoadingDetail(true);
    try {
      const detail = await inklabApi.getSampleDetail(item.split, item.index);
      setSelectedDetail(detail);
    } catch (err) {
      onNotify('error', 'Failed to load sample detail', (err as Error).message);
    } finally {
      setLoadingDetail(false);
    }
  };

  const dist = datasetStatus?.distribution;

  return (
    <div className="space-y-6 inklab-page-enter">
      {/* Dataset Management Card */}
      <section className="inklab-card p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-display text-lg font-semibold text-[#252922]">
                Automatic MNIST Dataset Manager
              </h2>
              {datasetStatus?.status === 'ready' ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#A8B5A0]/30 text-[#173F35] border border-[#A8B5A0]/60">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {datasetStatus.loadedFromCache ? 'Loaded from Local Cache' : 'Downloaded & Verified'}
                </span>
              ) : datasetStatus?.status === 'downloading' || datasetStatus?.status === 'validating' ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#D97745]/15 text-[#B8572A] border border-[#D97745]/30">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {datasetStatus.status === 'validating'
                    ? 'Validating Integrity...'
                    : `Downloading (${Math.round(datasetStatus.progress)}%)`}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#D97745]/15 text-[#B8572A] border border-[#D97745]/30">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {datasetStatus?.status === 'error' ? 'Download Error' : 'Not Ready'}
                </span>
              )}
            </div>
            <p className="text-xs text-[#77766E] mt-1">
              Automatically caches official TensorFlow/Keras MNIST locally and prevents redundant
              downloads.
            </p>
          </div>

          {/* Management Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleDownload(datasetStatus?.status === 'ready')}
              disabled={
                actionBusy !== null ||
                datasetStatus?.status === 'downloading' ||
                datasetStatus?.status === 'validating'
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#173F35] hover:bg-[#1E5043] text-[#FFFEFA] disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {datasetStatus?.status === 'error'
                  ? 'Retry Download'
                  : datasetStatus?.status === 'ready'
                    ? 'Re-download'
                    : 'Download Dataset'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleReload}
              disabled={actionBusy !== null}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-[#FFFEFA] hover:bg-[#EAE5D9] text-[#252922] border border-[#DDD8CC] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reload Dataset</span>
            </button>
            <button
              type="button"
              onClick={handleVerify}
              disabled={actionBusy !== null}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-[#FFFEFA] hover:bg-[#EAE5D9] text-[#252922] border border-[#DDD8CC] cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#173F35]" />
              <span>Verify Dataset</span>
            </button>
            <a
              href="#mnist-gallery"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-[#EAE5D9] hover:bg-[#DDD8CC] text-[#252922]"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>View Samples</span>
            </a>
          </div>
        </div>

        {/* Download Progress Bar */}
        {(datasetStatus?.status === 'downloading' || datasetStatus?.status === 'validating') && (
          <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#252922]">
                {datasetStatus.status === 'validating'
                  ? 'Verifying NPZ arrays & class labels...'
                  : 'Downloading official mnist.npz...'}
              </span>
              <span className="font-mono-num font-semibold text-[#173F35]">
                {Math.round(datasetStatus.progress)}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#DDD8CC] overflow-hidden">
              <div
                className="h-full bg-[#173F35] transition-all duration-300"
                style={{ width: `${datasetStatus.progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Error Banner */}
        {datasetStatus?.status === 'error' && datasetStatus.error && (
          <div className="rounded-xl bg-[#D97745]/12 border border-[#D97745]/40 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#252922]">
              <strong className="text-[#B8572A]">Dataset Error:</strong> {datasetStatus.error}
            </div>
            <button
              type="button"
              onClick={() => handleDownload(true)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#D97745] text-[#FFFEFA] cursor-pointer"
            >
              Retry Download
            </button>
          </div>
        )}

        {/* Dataset Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3">
            <span className="text-[#77766E] block">Dataset Name</span>
            <span className="font-semibold text-[#252922] mt-0.5 block">
              {datasetStatus?.datasetName ?? 'MNIST'}
            </span>
          </div>
          <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3">
            <span className="text-[#77766E] block">Source</span>
            <span className="font-semibold text-[#252922] mt-0.5 block truncate">
              {datasetStatus?.source ?? 'TensorFlow / Keras'}
            </span>
          </div>
          <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3">
            <span className="text-[#77766E] block">Samples (Train / Test)</span>
            <span className="font-mono-num font-semibold text-[#252922] mt-0.5 block">
              {isReady
                ? `${datasetStatus.trainSamples.toLocaleString()} / ${datasetStatus.testSamples.toLocaleString()}`
                : 'Not loaded'}
            </span>
          </div>
          <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3">
            <span className="text-[#77766E] block">Dimensions &amp; Classes</span>
            <span className="font-mono-num font-semibold text-[#252922] mt-0.5 block">
              28 × 28 Grayscale · 10 classes
            </span>
          </div>
          <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3">
            <span className="text-[#77766E] block">Cache Size &amp; Integrity</span>
            <span className="font-mono-num font-semibold text-[#173F35] mt-0.5 block">
              {datasetStatus?.sizeMB ? `${datasetStatus.sizeMB} MB` : '0 MB'} ·{' '}
              {datasetStatus?.integrityValid ? 'Valid' : 'Unverified'}
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-[#EAE5D9]/60 border border-[#DDD8CC] px-3.5 py-2.5 text-[11px] font-mono-num text-[#77766E] flex flex-wrap items-center justify-between gap-2">
          <span className="truncate">Storage: {datasetStatus?.storagePath}</span>
          {datasetStatus?.validationDetails?.sha256 && (
            <span>SHA-256: {datasetStatus.validationDetails.sha256.slice(0, 16)}…</span>
          )}
        </div>
      </section>

      {/* Class Distribution & Imbalance Analysis */}
      {dist && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <ChartCard
            title="Real MNIST Class Distribution (0–9)"
            subtitle="Exact sample counts computed from cached mnist.npz"
            badge="70,000 Images"
            className="xl:col-span-8"
          >
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={dist.perClass}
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
                  <Bar dataKey="trainCount" name="Train (60k)" fill="#173F35" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="testCount" name="Test (10k)" fill="#D97745" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>

          <section className="inklab-card p-5 xl:col-span-4 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#252922]">Class Imbalance Analysis</h3>
              <p className="text-xs text-[#77766E] mt-0.5">
                Measured distribution balance across classes 0–9
              </p>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3 flex items-center justify-between">
                <span className="text-[#77766E]">Most Frequent Digit</span>
                <span className="font-mono-num font-semibold text-[#173F35]">
                  Digit {dist.maxClassDigit} ({dist.maxClassCount.toLocaleString()})
                </span>
              </div>
              <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3 flex items-center justify-between">
                <span className="text-[#77766E]">Least Frequent Digit</span>
                <span className="font-mono-num font-semibold text-[#D97745]">
                  Digit {dist.minClassDigit} ({dist.minClassCount.toLocaleString()})
                </span>
              </div>
              <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3 flex items-center justify-between">
                <span className="text-[#77766E]">Max / Min Ratio</span>
                <span className="font-mono-num font-semibold text-[#252922]">
                  {dist.imbalanceRatio}×
                </span>
              </div>
              <div className="rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] p-3 flex items-center justify-between">
                <span className="text-[#77766E]">Class Count Std Dev</span>
                <span className="font-mono-num font-semibold text-[#252922]">
                  ±{dist.stdDev} samples
                </span>
              </div>
            </div>

            <p className="text-[11px] text-[#77766E] leading-relaxed">
              MNIST exhibits mild class imbalance (~{dist.imbalanceRatio}× between digit{' '}
              {dist.maxClassDigit} and digit {dist.minClassDigit}), well within normal ranges for
              multi-class classification without oversampling.
            </p>
          </section>
        </div>
      )}

      {/* Real MNIST Sample Browser */}
      <section id="mnist-gallery" className="inklab-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-[#252922]">
              MNIST Sample Explorer
            </h3>
            <p className="text-xs text-[#77766E]">
              {isReady
                ? `Browsing genuine ${split} split images (${totalMatching.toLocaleString()} matching)`
                : 'Load MNIST dataset to inspect real 28×28 handwritten images'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Split Selector */}
            <div className="inline-flex rounded-xl bg-[#EAE5D9] border border-[#DDD8CC] p-1">
              {(['train', 'test'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setSplit(s);
                    setPage(1);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                    split === s ? 'bg-[#173F35] text-[#FFFEFA]' : 'text-[#252922]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            {/* Digit Filter */}
            <select
              aria-label="Filter by digit class"
              value={digitFilter}
              onChange={(e) => {
                setDigitFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl bg-[#FFFEFA] border border-[#DDD8CC] px-3 py-1.5 text-xs text-[#252922] cursor-pointer"
            >
              <option value="all">All Classes (0–9)</option>
              {Array.from({ length: 10 }, (_, d) => (
                <option key={d} value={String(d)}>
                  Digit {d}
                </option>
              ))}
            </select>

            {/* Sample Index Search */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPage(1);
                fetchPaginatedSamples(1, split, digitFilter, searchIndexInput);
              }}
              className="flex items-center rounded-xl bg-[#FFFEFA] border border-[#DDD8CC] px-2.5 py-1"
            >
              <Search className="w-3.5 h-3.5 text-[#77766E] mr-1.5" />
              <input
                type="text"
                value={searchIndexInput}
                onChange={(e) => setSearchIndexInput(e.target.value)}
                placeholder="Index #"
                className="w-20 text-xs bg-transparent text-[#252922] focus:outline-none font-mono-num"
              />
            </form>

            <button
              type="button"
              onClick={handleRandomSamples}
              disabled={!isReady || loadingSamples}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#D97745] hover:bg-[#C36535] text-[#FFFEFA] disabled:opacity-50 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Random Samples</span>
            </button>
          </div>
        </div>

        {!isReady ? (
          <div className="rounded-xl border border-dashed border-[#DDD8CC] bg-[#F5F1E8]/70 p-10 text-center text-xs text-[#77766E]">
            MNIST dataset is not ready yet. Use the <strong>Download Dataset</strong> button above
            to fetch and validate the dataset.
          </div>
        ) : loadingSamples ? (
          <SkeletonBlock heightClass="h-80" />
        ) : samples.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DDD8CC] bg-[#F5F1E8]/70 p-10 text-center text-xs text-[#77766E]">
            No samples matched your current filter/index query.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
              {samples.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleInspectSample(item)}
                  className="group text-left rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] hover:border-[#173F35] p-3 transition-all cursor-pointer"
                >
                  <div className="rounded-lg bg-[#252922] p-2 flex items-center justify-center overflow-hidden">
                    <img
                      src={item.image}
                      alt={`MNIST digit ${item.label}`}
                      className="w-20 h-20 object-contain"
                    />
                  </div>
                  <div className="mt-2.5 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-semibold text-[#252922] font-mono-num">
                        Label: {item.label}
                      </span>
                      <span className="block text-[10px] font-mono-num text-[#77766E]">
                        {item.id}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-[#EAE5D9] text-[#252922]">
                      28×28
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {!isRandomMode && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EAE5D9] text-xs">
                <span className="font-mono-num text-[#77766E]">
                  Page {page} of {totalPages.toLocaleString()}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EAE5D9] hover:bg-[#DDD8CC] text-[#252922] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Previous</span>
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EAE5D9] hover:bg-[#DDD8CC] text-[#252922] disabled:opacity-40 cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Sample Detail Modal */}
      {(selectedDetail || loadingDetail) && (
        <div
          className="fixed inset-0 z-50 bg-[#252922]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setSelectedDetail(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-[#FFFEFA] border border-[#DDD8CC] p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            {loadingDetail || !selectedDetail ? (
              <SkeletonBlock heightClass="h-72" />
            ) : (
              <>
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#173F35]/10 text-[#173F35]">
                      MNIST Sample Inspector · {selectedDetail.split.toUpperCase()}
                    </span>
                    <h4 className="font-display text-xl font-semibold text-[#252922] mt-2">
                      {selectedDetail.id} · Label {selectedDetail.label}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDetail(null)}
                    className="p-1.5 rounded-lg text-[#77766E] hover:text-[#252922] hover:bg-[#EAE5D9]"
                    aria-label="Close modal"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                  <div className="md:col-span-4 space-y-3">
                    <div className="rounded-xl bg-[#252922] p-4 flex justify-center border border-[#DDD8CC]">
                      <img
                        src={selectedDetail.image}
                        alt={`Sample ${selectedDetail.id}`}
                        className="w-36 h-36 object-contain"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-[#F5F1E8] border border-[#DDD8CC] p-2.5">
                        <span className="text-[#77766E] block text-[10px]">Dimensions</span>
                        <span className="font-mono-num font-semibold text-[#252922]">
                          {selectedDetail.dimensions}
                        </span>
                      </div>
                      <div className="rounded-lg bg-[#F5F1E8] border border-[#DDD8CC] p-2.5">
                        <span className="text-[#77766E] block text-[10px]">Active Pixels</span>
                        <span className="font-mono-num font-semibold text-[#252922]">
                          {selectedDetail.stats.activePixels} / 784
                        </span>
                      </div>
                      <div className="rounded-lg bg-[#F5F1E8] border border-[#DDD8CC] p-2.5">
                        <span className="text-[#77766E] block text-[10px]">Mean / Max</span>
                        <span className="font-mono-num font-semibold text-[#252922]">
                          {selectedDetail.stats.mean} / {selectedDetail.stats.max}
                        </span>
                      </div>
                      <div className="rounded-lg bg-[#F5F1E8] border border-[#DDD8CC] p-2.5">
                        <span className="text-[#77766E] block text-[10px]">Sparsity</span>
                        <span className="font-mono-num font-semibold text-[#252922]">
                          {selectedDetail.stats.sparsityPct}%
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="md:col-span-8 overflow-x-auto">
                    <PixelMatrixGrid
                      matrix={selectedDetail.pixelMatrix}
                      title="28 × 28 Grayscale Pixel Matrix (0–255)"
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
