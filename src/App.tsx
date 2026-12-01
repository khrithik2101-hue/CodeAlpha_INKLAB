import { useCallback, useEffect, useState } from 'react';
import { inklabApi } from './api/client';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { ToastContainer } from './components/ToastContainer';
import { Overview } from './pages/Overview';
import { DatasetExplorer } from './pages/DatasetExplorer';
import { PreprocessingStudio } from './pages/PreprocessingStudio';
import { ModelTraining } from './pages/ModelTraining';
import { ModelEvaluation } from './pages/ModelEvaluation';
import { DigitPlayground } from './pages/DigitPlayground';
import { ReliabilityAndHistory } from './pages/ReliabilityAndHistory';
import { Settings } from './pages/Settings';
import type {
  DatasetStatus,
  OverviewResponse,
  PageId,
  PreprocessingConfig,
  SavedModelInfo,
  ToastItem,
  TrainingStatus,
} from './types/inklab';

const DEFAULT_PREPROCESSING: PreprocessingConfig = {
  innerSize: 20,
  noiseThreshold: 22,
  centerByMass: true,
  autoInvert: true,
  boostThinStrokes: true,
};

const PAGE_META: Record<PageId, { title: string; subtitle: string }> = {
  overview: {
    title: 'INKLAB Overview',
    subtitle: 'Handwritten digit research laboratory — dataset readiness, real training, and inference telemetry.',
  },
  dataset: {
    title: 'Dataset & MNIST Explorer',
    subtitle: 'Automatic caching, integrity validation, class distribution, and real 28×28 sample inspection.',
  },
  preprocessing: {
    title: 'Preprocessing Studio',
    subtitle: 'Inspect all 10 transformation stages from raw drawing to verified (1, 28, 28, 1) tensor.',
  },
  training: {
    title: 'Model Training & Registry',
    subtitle: 'Train real Neural Network (MLP) and CNN models on 60,000 MNIST images with live monitoring.',
  },
  evaluation: {
    title: 'Evaluation & Model Comparison',
    subtitle: 'Measure test accuracy, interactive confusion cells, error analysis, and MLP vs CNN performance.',
  },
  playground: {
    title: 'Digit Playground',
    subtitle: 'Draw or upload handwritten digits for real model inference, uncertainty checks, and saliency maps.',
  },
  history: {
    title: 'Reliability & Prediction History',
    subtitle: 'Benchmark real-world handwriting variations separately from MNIST and review saved predictions.',
  },
  settings: {
    title: 'Laboratory Settings',
    subtitle: 'Configure dashboard preferences, default preprocessing parameters, and inspect system health.',
  },
};

export function App() {
  const [defaultPage, setDefaultPage] = useState<PageId>('overview');
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [compactMode, setCompactMode] = useState<boolean>(false);
  const [preprocessingConfig, setPreprocessingConfig] =
    useState<PreprocessingConfig>(DEFAULT_PREPROCESSING);
  const [studioInspectImage, setStudioInspectImage] = useState<string | null>(null);

  const [backendOnline, setBackendOnline] = useState<boolean>(false);
  const [loadingOverview, setLoadingOverview] = useState<boolean>(true);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [datasetStatus, setDatasetStatus] = useState<DatasetStatus | null>(null);
  const [trainingStatus, setTrainingStatus] = useState<TrainingStatus | null>(null);
  const [models, setModels] = useState<SavedModelInfo[]>([]);
  const [activeModel, setActiveModel] = useState<SavedModelInfo | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback(
    (type: ToastItem['type'], title: string, message?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, type, title, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const refreshAll = useCallback(async () => {
    try {
      const [ov, modList] = await Promise.all([
        inklabApi.getOverview(),
        inklabApi.listModels(),
      ]);
      setBackendOnline(true);
      setOverview(ov);
      setDatasetStatus(ov.dataset);
      setTrainingStatus(ov.training);
      setModels(modList.models);
      setActiveModel(modList.activeModel);
    } catch {
      setBackendOnline(false);
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Poll automatically while dataset is downloading/validating OR training is active
  useEffect(() => {
    const isDownloading =
      datasetStatus?.status === 'downloading' || datasetStatus?.status === 'validating';
    const isTraining =
      trainingStatus?.status === 'running' || trainingStatus?.status === 'paused';

    const intervalMs = isTraining ? 900 : isDownloading ? 800 : 12000;
    const timer = window.setInterval(() => {
      refreshAll();
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [datasetStatus?.status, trainingStatus?.status, refreshAll]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && sidebarOpen) {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sidebarOpen]);

  const meta = PAGE_META[activePage];

  return (
    <div className="min-h-screen bg-[#F5F1E8] text-[#252922] flex">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        backendOnline={backendOnline}
        datasetStatus={datasetStatus}
        activeModel={activeModel}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          title={meta.title}
          subtitle={meta.subtitle}
          onOpenMenu={() => setSidebarOpen(true)}
          onNavigate={setActivePage}
          backendOnline={backendOnline}
          datasetStatus={datasetStatus}
          activeModel={activeModel}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {activePage === 'overview' && (
            <Overview
              overview={overview}
              loading={loadingOverview}
              backendOnline={backendOnline}
              onRefresh={refreshAll}
              onNavigate={setActivePage}
              compactMode={compactMode}
            />
          )}

          {activePage === 'dataset' && (
            <DatasetExplorer
              datasetStatus={datasetStatus}
              onRefreshStatus={refreshAll}
              onNotify={notify}
            />
          )}

          {activePage === 'preprocessing' && (
            <PreprocessingStudio
              config={preprocessingConfig}
              onUpdateConfig={(partial) =>
                setPreprocessingConfig((prev) => ({ ...prev, ...partial }))
              }
              initialImageDataUrl={studioInspectImage}
              onNotify={notify}
            />
          )}

          {activePage === 'training' && (
            <ModelTraining
              datasetStatus={datasetStatus}
              trainingStatus={trainingStatus}
              models={models}
              onRefreshAll={refreshAll}
              onNotify={notify}
            />
          )}

          {activePage === 'evaluation' && (
            <ModelEvaluation
              activeModel={activeModel}
              models={models}
              onNavigate={setActivePage}
              onNotify={notify}
            />
          )}

          {activePage === 'playground' && (
            <DigitPlayground
              activeModel={activeModel}
              datasetStatus={datasetStatus}
              preprocessingConfig={preprocessingConfig}
              onNavigate={setActivePage}
              onInspectPreprocessing={(dataUrl) => {
                setStudioInspectImage(dataUrl);
                setActivePage('preprocessing');
              }}
              onSavedHistory={refreshAll}
              onNotify={notify}
            />
          )}

          {activePage === 'history' && (
            <ReliabilityAndHistory
              activeModel={activeModel}
              preprocessingConfig={preprocessingConfig}
              onNotify={notify}
            />
          )}

          {activePage === 'settings' && (
            <Settings
              compactMode={compactMode}
              defaultPage={defaultPage}
              preprocessingConfig={preprocessingConfig}
              backendOnline={backendOnline}
              datasetStatus={datasetStatus}
              activeModel={activeModel}
              onChangeCompact={setCompactMode}
              onChangeDefaultPage={(p) => {
                setDefaultPage(p);
                setActivePage(p);
              }}
              onUpdatePreprocessing={(partial) =>
                setPreprocessingConfig((prev) => ({ ...prev, ...partial }))
              }
              onResetAll={() => {
                setCompactMode(false);
                setDefaultPage('overview');
                setPreprocessingConfig(DEFAULT_PREPROCESSING);
                notify('info', 'Preferences restored to defaults');
              }}
            />
          )}
        </main>
      </div>

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}

export default App;
