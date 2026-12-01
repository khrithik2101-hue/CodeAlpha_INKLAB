import React from 'react';
import {
  LayoutDashboard,
  Database,
  SlidersHorizontal,
  Cpu,
  BarChart3,
  PenTool,
  History,
  Settings,
  Feather,
  X,
} from 'lucide-react';
import type { DatasetStatus, PageId, SavedModelInfo } from '../types/inklab';

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  isOpen: boolean;
  onClose: () => void;
  backendOnline: boolean;
  datasetStatus: DatasetStatus | null;
  activeModel: SavedModelInfo | null;
}

const NAV_GROUPS: {
  heading: string;
  items: { id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }[];
}[] = [
  {
    heading: 'Overview & Data',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'dataset', label: 'Dataset & Explorer', icon: Database },
      { id: 'preprocessing', label: 'Preprocessing Studio', icon: SlidersHorizontal },
    ],
  },
  {
    heading: 'Models & Evaluation',
    items: [
      { id: 'training', label: 'Training & Models', icon: Cpu },
      { id: 'evaluation', label: 'Evaluation & Compare', icon: BarChart3 },
    ],
  },
  {
    heading: 'Recognition Lab',
    items: [
      { id: 'playground', label: 'Digit Playground', icon: PenTool },
      { id: 'history', label: 'Reliability & History', icon: History },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onNavigate,
  isOpen,
  onClose,
  backendOnline,
  datasetStatus,
  activeModel,
}) => {
  const handleSelect = (page: PageId) => {
    onNavigate(page);
    onClose();
  };

  const dsLabel =
    datasetStatus?.status === 'ready'
      ? 'MNIST Cached'
      : datasetStatus?.status === 'downloading'
        ? `Downloading ${Math.round(datasetStatus.progress)}%`
        : datasetStatus?.status === 'error'
          ? 'Dataset Error'
          : 'Checking MNIST';

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#252922]/30 backdrop-blur-[2px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-68 bg-[#EAE5D9] border-r border-[#DDD8CC] flex flex-col transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-[#DDD8CC]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#173F35] text-[#FFFEFA] flex items-center justify-center shadow-xs">
              <Feather className="w-4 h-4" />
            </div>
            <div>
              <span className="block font-display text-lg font-semibold text-[#252922] leading-none tracking-tight">
                INKLAB
              </span>
              <span className="block text-[11px] text-[#77766E] mt-1">
                Handwriting Research Lab
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#77766E] hover:text-[#252922] hover:bg-[#DDD8CC]/60 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3.5 py-4 space-y-5 overflow-y-auto" aria-label="Main navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading}>
              <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#77766E]">
                {group.heading}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[#173F35] text-[#FFFEFA] shadow-xs'
                          : 'text-[#252922]/80 hover:text-[#252922] hover:bg-[#FFFEFA]/70'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Laboratory Status Footer */}
        <div className="p-3.5 border-t border-[#DDD8CC] space-y-2.5">
          <div className="rounded-xl bg-[#FFFEFA] border border-[#DDD8CC] p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-[#77766E]">ML Backend</span>
              <span
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  backendOnline ? 'text-[#173F35]' : 'text-[#D97745]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    backendOnline ? 'bg-[#173F35]' : 'bg-[#D97745]'
                  }`}
                />
                {backendOnline ? 'Online' : 'Offline'}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-[#77766E]">Dataset</span>
              <span className="font-mono-num text-[#252922] font-medium">{dsLabel}</span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-[#77766E]">Active Model</span>
              <span className="font-mono-num text-[#252922] truncate max-w-[125px]">
                {activeModel ? activeModel.architecture.toUpperCase() : 'None trained'}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-mono-num text-[#77766E]">INKLAB v1.0</span>
            <button
              type="button"
              onClick={() => handleSelect('settings')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                activePage === 'settings'
                  ? 'bg-[#173F35] text-[#FFFEFA] border-[#173F35]'
                  : 'bg-[#FFFEFA] border-[#DDD8CC] text-[#252922] hover:border-[#C5BFB2]'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Settings</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
