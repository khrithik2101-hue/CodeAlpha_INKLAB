export type PageId =
  | 'overview'
  | 'dataset'
  | 'preprocessing'
  | 'training'
  | 'evaluation'
  | 'playground'
  | 'history'
  | 'settings';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}

export interface PreprocessingConfig {
  innerSize: number;
  noiseThreshold: number;
  centerByMass: boolean;
  autoInvert: boolean;
  boostThinStrokes: boolean;
}

export interface DatasetDistributionRow {
  digit: string;
  trainCount: number;
  testCount: number;
  totalCount: number;
  sharePct: number;
}

export interface DatasetStatus {
  datasetName: string;
  source: string;
  sourceUrl: string;
  status: 'not_downloaded' | 'downloading' | 'validating' | 'ready' | 'error';
  progress: number;
  storagePath: string;
  fileExists: boolean;
  downloadedBytes: number;
  totalBytes: number;
  sizeMB: number;
  totalSamples: number;
  trainSamples: number;
  testSamples: number;
  imageDimensions: string;
  colorMode: string;
  classCount: number;
  integrityValid: boolean;
  loadedFromCache: boolean;
  lastCheckedAt: string | null;
  validationDetails: {
    trainShape?: number[];
    testShape?: number[];
    dtype?: string;
    pixelMin?: number;
    pixelMax?: number;
    classes?: number[];
    sha256?: string;
  };
  distribution: {
    perClass: DatasetDistributionRow[];
    minClassDigit: number;
    minClassCount: number;
    maxClassDigit: number;
    maxClassCount: number;
    imbalanceRatio: number;
    stdDev: number;
  } | null;
  error: string | null;
}

export interface MnistSampleSummary {
  id: string;
  index: number;
  split: 'train' | 'test';
  label: number;
  dimensions: string;
  meanIntensity: number;
  maxIntensity: number;
  image: string;
}

export interface MnistSampleDetail {
  id: string;
  index: number;
  split: 'train' | 'test';
  label: number;
  dimensions: string;
  width: number;
  height: number;
  image: string;
  pixelMatrix: number[][];
  stats: {
    min: number;
    max: number;
    mean: number;
    std: number;
    activePixels: number;
    sparsityPct: number;
  };
}

export interface PreprocessingStage {
  step: number;
  name: string;
  dimensions: string;
  description: string;
  image: string;
}

export interface PreprocessingResult {
  valid: boolean;
  error: string | null;
  pixelMatrix?: number[][];
  normalizedMatrix?: number[][];
  stages: PreprocessingStage[];
  metadata?: {
    originalDimensions: string;
    croppedDimensions: string;
    resizedDimensions: string;
    finalShape: string;
    dtype: string;
    polarityInverted: boolean;
    aspectRatio: number;
    centerOfMass: { x: number; y: number };
    activePixels28x28: number;
    meanIntensity: number;
    maxIntensity: number;
    tensorVerified: boolean;
  };
  validationStats?: {
    fgPixels: number;
    fgRatio: number;
    components: number;
  };
}

export interface EpochRecord {
  epoch: number;
  trainLoss: number;
  valLoss: number;
  trainAccuracy: number;
  valAccuracy: number;
}

export interface TrainingStatus {
  status: 'idle' | 'running' | 'paused' | 'stopped' | 'completed' | 'error';
  architecture: 'mlp' | 'cnn';
  currentEpoch: number;
  totalEpochs: number;
  currentBatch: number;
  totalBatches: number;
  progress: number;
  elapsedSeconds: number;
  estimatedRemainingSeconds: number | null;
  bestValAccuracy: number | null;
  liveLoss: number | null;
  liveAccuracy: number | null;
  history: EpochRecord[];
  logs: string[];
  config: {
    architecture: string;
    epochs: number;
    batchSize: number;
    learningRate: number;
    optimizer: string;
    validationSplit: number;
  } | null;
  savedModelId: string | null;
  error: string | null;
}

export interface PerClassMetric {
  digit: number;
  precision: number;
  recall: number;
  f1Score: number;
  accuracy: number;
  support: number;
  errors: number;
}

export interface ModelEvaluationData {
  testSamples: number;
  correctCount: number;
  errorCount: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  inferenceLatencyMs: number;
  batchEvalMs: number;
  confusionMatrix: number[][];
  perClass: PerClassMetric[];
  topConfusedPairs: {
    actual: number;
    predicted: number;
    count: number;
    ratePct: number;
  }[];
  misclassifiedSamples: {
    index: number;
    trueDigit: number;
    predictedDigit: number;
    confidence: number;
    image: string;
  }[];
  confidenceDistribution: { range: string; count: number }[];
  evaluatedAt: string;
}

export interface SavedModelInfo {
  id: string;
  version: string;
  name: string;
  architecture: 'mlp' | 'cnn';
  architectureLabel: string;
  createdAt: string;
  dataset: string;
  parameterCount: number;
  trainingDurationSeconds: number;
  fileSizeKB: number;
  isActive?: boolean;
  isLoaded?: boolean;
  config: {
    architecture: string;
    epochs: number;
    batchSize: number;
    learningRate: number;
    optimizer: string;
    validationSplit: number;
  };
  history: EpochRecord[];
  evaluation?: ModelEvaluationData;
}

export interface PredictionExplainability {
  saliencyImage: string;
  saliencyMatrix: number[][];
  saliencyMethod: string;
  featureMapsAvailable: boolean;
  featureMaps: {
    layerName: string;
    shape: number[];
    filters: {
      filterIndex: number;
      meanActivation: number;
      image: string;
    }[];
  }[];
  modelId: string;
  modelName: string;
  architecture: 'mlp' | 'cnn';
}

export interface PredictionOutput {
  predictedDigit: number;
  confidence: number;
  top3: { digit: number; confidence: number }[];
  probabilities: { digit: string; probability: number }[];
  inferenceTimeMs: number;
  uncertainty: {
    isUncertain: boolean;
    level: 'low' | 'moderate' | 'high';
    marginOverSecond: number;
    normalizedEntropy: number;
    message: string;
  };
  explainability: PredictionExplainability;
}

export interface PredictApiResponse {
  valid: boolean;
  error: string | null;
  prediction?: PredictionOutput;
  preprocessing: PreprocessingResult;
  savedRecord?: PredictionHistoryItem | null;
}

export interface PredictionHistoryItem {
  id: string;
  timestamp: string;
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
  feedback: 'unmarked' | 'correct' | 'incorrect';
  actualDigit?: number;
  uncertainty?: PredictionOutput['uncertainty'];
}

export interface BenchmarkEntry {
  id: string;
  timestamp: string;
  actualDigit: number;
  predictedDigit: number;
  correct: boolean;
  confidence: number;
  inferenceTimeMs: number;
  styleTag: string;
  originalImage: string;
  preprocessedImage: string;
  modelName?: string;
}

export interface BenchmarkSummary {
  totalTests: number;
  correctCount: number;
  incorrectCount: number;
  handwritingAccuracy: number | null;
  averageConfidence: number | null;
  styleBreakdown: {
    style: string;
    total: number;
    correct: number;
    accuracy: number;
  }[];
  perDigit: {
    digit: string;
    total: number;
    correct: number;
    accuracy: number | null;
  }[];
  entries: BenchmarkEntry[];
}

export interface OverviewResponse {
  dataset: DatasetStatus;
  activeModel: SavedModelInfo | null;
  modelsCount: number;
  training: TrainingStatus;
  predictions: {
    totalPredictions: number;
    averageConfidence: number | null;
    averageLatencyMs: number | null;
    markedCorrect: number;
    markedIncorrect: number;
    recentActivity: PredictionHistoryItem[];
  };
  handwritingBenchmark: {
    totalTests: number;
    handwritingAccuracy: number | null;
    averageConfidence: number | null;
  };
}
