import React from 'react';
import { Menu, PenTool, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import type { DatasetStatus, PageId, SavedModelInfo } from '../types/inklab';

interface HeaderProps {
  title: string;
  subtitle: string;
  onOpenMenu: () => void;
  onNavigate: (page: PageId) => void;
  backendOnline: boolean;
  datasetStatus: DatasetStatus | null;
  activeModel: SavedModelInfo | null;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  subtitle,
  onOpenMenu,
  onNavigate,
  backendOnline,
  datasetStatus,
  activeModel,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-[#F5F1E8]/92 backdrop-blur-md border-b border-[#DDD8CC] px-4 sm:px-6 lg:px-8 py-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onOpenMenu}
            className="mt-1 p-2 rounded-xl bg-[#FFFEFA] border border-[#DDD8CC] text-[#252922] hover:bg-[#EAE5D9] lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#252922] tracking-tight">
                {title}
              </h1>

              {!backendOnline ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#D97745]/15 text-[#B8572A] border border-[#D97745]/30">
                  <AlertTriangle className="w-3 h-3" />
                  Backend Offline
                </span>
              ) : datasetStatus?.status === 'ready' ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#A8B5A0]/30 text-[#173F35] border border-[#A8B5A0]/60">
                  <CheckCircle2 className="w-3 h-3" />
                  MNIST Ready · 70,000 samples
                </span>
              ) : datasetStatus?.status === 'downloading' ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#D97745]/12 text-[#B8572A] border border-[#D97745]/30">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Downloading MNIST ({Math.round(datasetStatus.progress)}%)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#EAE5D9] text-[#77766E] border border-[#DDD8CC]">
                  Dataset Initializing
                </span>
              )}

              {activeModel && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono-num font-medium bg-[#173F35]/10 text-[#173F35] border border-[#173F35]/20">
                  Model: {activeModel.architecture.toUpperCase()} ({activeModel.version})
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-[#77766E] mt-0.5">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('playground')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#173F35] hover:bg-[#1E5043] text-[#FFFEFA] transition-colors cursor-pointer"
          >
            <PenTool className="w-3.5 h-3.5" />
            <span>Digit Playground</span>
          </button>
        </div>
      </div>
    </header>
  );
};
