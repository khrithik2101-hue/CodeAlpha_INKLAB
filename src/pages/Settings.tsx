import React from 'react';
import { Sliders, Server, Database, Cpu, RotateCcw, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { DatasetStatus, PageId, PreprocessingConfig, SavedModelInfo } from '../types/inklab';

interface SettingsProps {
  compactMode: boolean;
  defaultPage: PageId;
  preprocessingConfig: PreprocessingConfig;
  backendOnline: boolean;
  datasetStatus: DatasetStatus | null;
  activeModel: SavedModelInfo | null;
  onChangeCompact: (val: boolean) => void;
  onChangeDefaultPage: (page: PageId) => void;
  onUpdatePreprocessing: (partial: Partial<PreprocessingConfig>) => void;
  onResetAll: () => void;
}

export const Settings: React.FC<SettingsProps> = ({
  compactMode,
  defaultPage,
  preprocessingConfig,
  backendOnline,
  datasetStatus,
  activeModel,
  onChangeCompact,
  onChangeDefaultPage,
  onUpdatePreprocessing,
  onResetAll,
}) => {
  return (
    <div className="space-y-6 max-w-5xl inklab-page-enter">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Dashboard Preferences */}
        <section className="inklab-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#173F35]" />
            <h2 className="font-display text-lg font-semibold text-[#252922]">
              Dashboard Preferences
            </h2>
          </div>

          <div>
            <label htmlFor="pref-page" className="block text-xs font-semibold text-[#252922] mb-1.5">
              Default Landing Page
            </label>
            <select
              id="pref-page"
              value={defaultPage}
              onChange={(e) => onChangeDefaultPage(e.target.value as PageId)}
              className="w-full rounded-xl bg-[#F5F1E8] border border-[#DDD8CC] px-3 py-2 text-xs text-[#252922]"
            >
              <option value="overview">Overview</option>
              <option value="dataset">Dataset &amp; Explorer</option>
              <option value="preprocessing">Preprocessing Studio</option>
              <option value="training">Training &amp; Models</option>
              <option value="evaluation">Evaluation &amp; Comparison</option>
              <option value="playground">Digit Playground</option>
              <option value="history">Reliability &amp; History</option>
            </select>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[#EAE5D9]">
            <div>
              <p className="text-xs font-semibold text-[#252922]">Compact Metric Cards</p>
              <p className="text-[11px] text-[#77766E]">
                Tighter padding across Overview and Evaluation KPI cards
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={compactMode}
              onClick={() => onChangeCompact(!compactMode)}
              className={`w-10 h-5.5 rounded-full p-0.5 transition-colors cursor-pointer ${
                compactMode ? 'bg-[#173F35]' : 'bg-[#C5BFB2]'
              }`}
            >
              <span
                className={`block w-4.5 h-4.5 rounded-full bg-[#FFFEFA] transition-transform ${
                  compactMode ? 'translate-x-4.5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[#EAE5D9]">
            <span className="text-[11px] text-[#77766E]">
              Restore default INKLAB preprocessing &amp; UI settings
            </span>
            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#EAE5D9] hover:bg-[#DDD8CC] text-[#252922] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Defaults</span>
            </button>
          </div>
        </section>

        {/* Preprocessing Defaults */}
        <section className="inklab-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#D97745]" />
            <h2 className="font-display text-lg font-semibold text-[#252922]">
              Default Handwriting Preprocessing
            </h2>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <span className="font-semibold text-[#252922]">Inner Bounding Box</span>
                <span className="font-mono-num text-[#173F35] font-semibold">
                  {preprocessingConfig.innerSize} × {preprocessingConfig.innerSize}
                </span>
              </div>
              <input
                type="range"
                min={14}
                max={24}
                value={preprocessingConfig.innerSize}
                onChange={(e) => onUpdatePreprocessing({ innerSize: Number(e.target.value) })}
                className="w-full accent-[#173F35] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="font-semibold text-[#252922]">Noise Suppression Threshold</span>
                <span className="font-mono-num text-[#173F35] font-semibold">
                  {preprocessingConfig.noiseThreshold}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={70}
                step={2}
                value={preprocessingConfig.noiseThreshold}
                onChange={(e) => onUpdatePreprocessing({ noiseThreshold: Number(e.target.value) })}
                className="w-full accent-[#173F35] cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              {[
                { key: 'centerByMass' as const, label: 'Center-of-Mass' },
                { key: 'autoInvert' as const, label: 'Auto Polarity' },
                { key: 'boostThinStrokes' as const, label: 'Boost Thin Strokes' },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    onUpdatePreprocessing({ [item.key]: !preprocessingConfig[item.key] })
                  }
                  className={`px-3 py-2 rounded-xl border text-left font-medium cursor-pointer ${
                    preprocessingConfig[item.key]
                      ? 'bg-[#173F35]/10 border-[#173F35] text-[#173F35]'
                      : 'bg-[#F5F1E8] border-[#DDD8CC] text-[#77766E]'
                  }`}
                >
                  {item.label}: {preprocessingConfig[item.key] ? 'On' : 'Off'}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* System Diagnostics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <section className="inklab-card p-5 space-y-2.5 text-xs">
          <div className="flex items-center gap-2 text-[#252922]">
            <Server className="w-4 h-4 text-[#173F35]" />
            <h3 className="font-semibold">Backend Health</h3>
          </div>
          <p className="inline-flex items-center gap-1.5 font-semibold">
            {backendOnline ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-[#173F35]" />
                <span className="text-[#173F35]">FastAPI Online (Port 8000)</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-4 h-4 text-[#B8572A]" />
                <span className="text-[#B8572A]">Backend Unreachable</span>
              </>
            )}
          </p>
          <p className="text-[#77766E]">
            API requests proxy cleanly through `/api` to `http://127.0.0.1:8000`.
          </p>
        </section>

        <section className="inklab-card p-5 space-y-2.5 text-xs">
          <div className="flex items-center gap-2 text-[#252922]">
            <Database className="w-4 h-4 text-[#173F35]" />
            <h3 className="font-semibold">MNIST Storage</h3>
          </div>
          <p className="font-mono-num text-[#252922]">
            Status: <strong>{datasetStatus?.status ?? 'Unknown'}</strong>
          </p>
          <p className="text-[#77766E] break-all font-mono-num text-[11px]">
            {datasetStatus?.storagePath ?? 'backend/storage/mnist/mnist.npz'}
          </p>
        </section>

        <section className="inklab-card p-5 space-y-2.5 text-xs">
          <div className="flex items-center gap-2 text-[#252922]">
            <Cpu className="w-4 h-4 text-[#D97745]" />
            <h3 className="font-semibold">Active ML Engine</h3>
          </div>
          <p className="text-[#252922] font-semibold">
            {activeModel ? activeModel.name : 'No model loaded yet'}
          </p>
          <p className="text-[#77766E]">
            TensorFlow/Keras MLP &amp; Conv2D architectures with GradientTape saliency.
          </p>
        </section>
      </div>
    </div>
  );
};
