import type {
  BenchmarkSummary,
  DatasetStatus,
  MnistSampleDetail,
  MnistSampleSummary,
  ModelEvaluationData,
  OverviewResponse,
  PredictApiResponse,
  PredictionHistoryItem,
  PreprocessingConfig,
  PreprocessingResult,
  SavedModelInfo,
  TrainingStatus,
} from '../types/inklab';

const API_BASE = '/api';

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, init);
  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const payload = isJson ? await res.json() : await res.text();

  if (!res.ok) {
    const detail =
      typeof payload === 'object' && payload !== null && 'detail' in payload
        ? String((payload as { detail: unknown }).detail)
        : typeof payload === 'string' && payload
          ? payload
          : `Request failed with status ${res.status}`;
    throw new Error(detail);
  }

  return payload as T;
}

export const inklabApi = {
  health: () =>
    apiFetch<{
      status: string;
      service: string;
      datasetStatus: string;
      datasetReady: boolean;
      activeModelLoaded: boolean;
      activeModelName: string | null;
    }>('/health'),

  getOverview: () => apiFetch<OverviewResponse>('/overview'),

  // Dataset
  getDatasetStatus: () => apiFetch<DatasetStatus>('/dataset/status'),
  downloadDataset: (force = false) =>
    apiFetch<{ started: boolean; dataset: DatasetStatus }>('/dataset/download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ force }),
    }),
  reloadDataset: () =>
    apiFetch<DatasetStatus>('/dataset/reload', { method: 'POST' }),
  verifyDataset: () =>
    apiFetch<DatasetStatus>('/dataset/verify', { method: 'POST' }),

  getDatasetSamples: (params: {
    split: 'train' | 'test';
    digit?: number | null;
    page?: number;
    pageSize?: number;
    searchIndex?: number | null;
  }) => {
    const qs = new URLSearchParams({
      split: params.split,
      page: String(params.page ?? 1),
      page_size: String(params.pageSize ?? 24),
    });
    if (params.digit !== null && params.digit !== undefined) {
      qs.set('digit', String(params.digit));
    }
    if (params.searchIndex !== null && params.searchIndex !== undefined) {
      qs.set('search_index', String(params.searchIndex));
    }
    return apiFetch<{
      split: 'train' | 'test';
      digit: number | null;
      page: number;
      pageSize: number;
      totalMatching: number;
      totalPages: number;
      items: MnistSampleSummary[];
    }>(`/dataset/samples?${qs.toString()}`);
  },

  getRandomSamples: (params: {
    split: 'train' | 'test';
    digit?: number | null;
    count?: number;
  }) => {
    const qs = new URLSearchParams({
      split: params.split,
      count: String(params.count ?? 24),
    });
    if (params.digit !== null && params.digit !== undefined) {
      qs.set('digit', String(params.digit));
    }
    return apiFetch<{
      split: 'train' | 'test';
      digit: number | null;
      items: MnistSampleSummary[];
    }>(`/dataset/random?${qs.toString()}`);
  },

  getSampleDetail: (split: 'train' | 'test', index: number) =>
    apiFetch<MnistSampleDetail>(`/dataset/sample/${split}/${index}`),

  // Preprocessing
  previewPreprocessing: (imageDataUrl: string, config: PreprocessingConfig) =>
    apiFetch<PreprocessingResult>('/preprocess/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageDataUrl, ...config }),
    }),

  previewPreprocessingUpload: (file: File, config: PreprocessingConfig) => {
    const form = new FormData();
    form.append('file', file);
    form.append('innerSize', String(config.innerSize));
    form.append('noiseThreshold', String(config.noiseThreshold));
    form.append('centerByMass', String(config.centerByMass));
    form.append('autoInvert', String(config.autoInvert));
    form.append('boostThinStrokes', String(config.boostThinStrokes));
    return apiFetch<PreprocessingResult>('/preprocess/upload', {
      method: 'POST',
      body: form,
    });
  },

  // Training
  getTrainingStatus: () => apiFetch<TrainingStatus>('/training/status'),
  startTraining: (payload: {
    architecture: 'mlp' | 'cnn';
    epochs: number;
    batchSize: number;
    learningRate: number;
    optimizer: 'Adam' | 'SGD';
    validationSplit: number;
  }) =>
    apiFetch<TrainingStatus>('/training/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  pauseTraining: () => apiFetch<TrainingStatus>('/training/pause', { method: 'POST' }),
  resumeTraining: () => apiFetch<TrainingStatus>('/training/resume', { method: 'POST' }),
  stopTraining: () => apiFetch<TrainingStatus>('/training/stop', { method: 'POST' }),
  saveModelSnapshot: (name?: string) =>
    apiFetch<SavedModelInfo>('/training/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name || null }),
    }),

  // Evaluation & Comparison
  getEvaluation: (modelId?: string, force = false) => {
    const qs = new URLSearchParams();
    if (modelId) qs.set('model_id', modelId);
    if (force) qs.set('force', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<{ model: SavedModelInfo; evaluation: ModelEvaluationData }>(
      `/evaluation${suffix}`
    );
  },

  getConfusionCell: (actual: number, predicted: number) =>
    apiFetch<{
      actual: number;
      predicted: number;
      totalCount: number;
      examples: {
        index: number;
        trueDigit: number;
        predictedDigit: number;
        confidence: number;
        image: string;
      }[];
    }>(`/evaluation/confusion-cell?actual=${actual}&predicted=${predicted}`),

  compareModels: () =>
    apiFetch<{
      mlp: SavedModelInfo | null;
      cnn: SavedModelInfo | null;
      allModels: SavedModelInfo[];
      comparisonSummary: string | null;
    }>('/evaluation/compare'),

  // Prediction
  predictCanvas: (
    imageDataUrl: string,
    config: PreprocessingConfig,
    options?: { inputType?: string; saveToHistory?: boolean; modelId?: string }
  ) =>
    apiFetch<PredictApiResponse>('/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageDataUrl,
        inputType: options?.inputType ?? 'canvas',
        saveToHistory: options?.saveToHistory ?? false,
        modelId: options?.modelId ?? null,
        ...config,
      }),
    }),

  predictUpload: (file: File, config: PreprocessingConfig, saveToHistory = false) => {
    const form = new FormData();
    form.append('file', file);
    form.append('innerSize', String(config.innerSize));
    form.append('noiseThreshold', String(config.noiseThreshold));
    form.append('centerByMass', String(config.centerByMass));
    form.append('autoInvert', String(config.autoInvert));
    form.append('boostThinStrokes', String(config.boostThinStrokes));
    form.append('saveToHistory', String(saveToHistory));
    return apiFetch<PredictApiResponse>('/predict/upload', {
      method: 'POST',
      body: form,
    });
  },

  // History
  getHistory: (params?: {
    digit?: number | null;
    feedback?: string;
    inputType?: string;
    search?: string;
    sortBy?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.digit !== null && params?.digit !== undefined) {
      qs.set('digit', String(params.digit));
    }
    if (params?.feedback) qs.set('feedback', params.feedback);
    if (params?.inputType) qs.set('input_type', params.inputType);
    if (params?.search) qs.set('search', params.search);
    if (params?.sortBy) qs.set('sort_by', params.sortBy);
    return apiFetch<{
      items: PredictionHistoryItem[];
      stats: OverviewResponse['predictions'];
    }>(`/history?${qs.toString()}`);
  },

  saveHistoryItem: (payload: {
    predictedDigit: number;
    confidence: number;
    top3: { digit: number; confidence: number }[];
    probabilities: { digit: string; probability: number }[];
    processingTimeMs: number;
    inputType: string;
    originalImage: string;
    preprocessedImage: string;
    modelId?: string;
    modelName?: string;
    uncertainty?: unknown;
  }) =>
    apiFetch<PredictionHistoryItem>('/history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateHistoryFeedback: (
    predictionId: string,
    feedback: 'correct' | 'incorrect' | 'unmarked',
    actualDigit?: number
  ) =>
    apiFetch<PredictionHistoryItem>(`/history/${predictionId}/feedback`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ feedback, actualDigit }),
    }),

  deleteHistoryItem: (predictionId: string) =>
    apiFetch<{ deleted: boolean }>(`/history/${predictionId}`, { method: 'DELETE' }),

  clearHistory: () => apiFetch<{ cleared: boolean }>('/history', { method: 'DELETE' }),

  // Benchmark
  getBenchmark: () => apiFetch<BenchmarkSummary>('/benchmark'),
  submitBenchmarkTest: (payload: {
    imageDataUrl: string;
    actualDigit: number;
    styleTag: string;
  } & PreprocessingConfig) =>
    apiFetch<{
      valid: boolean;
      error?: string;
      entry?: BenchmarkSummary['entries'][number];
      benchmark?: BenchmarkSummary;
    }>('/benchmark/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteBenchmarkEntry: (id: string) =>
    apiFetch<{ deleted: boolean }>(`/benchmark/${id}`, { method: 'DELETE' }),
  clearBenchmark: () => apiFetch<{ cleared: boolean }>('/benchmark', { method: 'DELETE' }),

  // Models
  listModels: () =>
    apiFetch<{ activeModel: SavedModelInfo | null; models: SavedModelInfo[] }>('/models'),
  loadModel: (modelId: string) =>
    apiFetch<{ loaded: boolean; activeModel: SavedModelInfo }>(`/models/${modelId}/load`, {
      method: 'POST',
    }),
  deleteModel: (modelId: string) =>
    apiFetch<{ deleted: boolean }>(`/models/${modelId}`, { method: 'DELETE' }),
};
