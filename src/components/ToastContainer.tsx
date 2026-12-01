import React from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import type { ToastItem } from '../types/inklab';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const STYLES: Record<
  ToastItem['type'],
  { border: string; iconColor: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  success: {
    border: 'border-[#173F35]/30 bg-[#FFFEFA]',
    iconColor: 'text-[#173F35]',
    Icon: CheckCircle2,
  },
  error: {
    border: 'border-[#B84A39]/35 bg-[#FFFEFA]',
    iconColor: 'text-[#B84A39]',
    Icon: AlertCircle,
  },
  warning: {
    border: 'border-[#D97745]/40 bg-[#FFFEFA]',
    iconColor: 'text-[#D97745]',
    Icon: AlertTriangle,
  },
  info: {
    border: 'border-[#DDD8CC] bg-[#FFFEFA]',
    iconColor: 'text-[#173F35]',
    Icon: Info,
  },
};

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const cfg = STYLES[toast.type];
        const Icon = cfg.Icon;
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-xl border ${cfg.border} px-4 py-3 shadow-lg flex items-start gap-3 inklab-page-enter`}
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${cfg.iconColor}`} />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-[#252922]">{toast.title}</p>
              {toast.message && (
                <p className="text-xs text-[#77766E] mt-0.5 leading-relaxed">{toast.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="p-1 rounded-md text-[#77766E] hover:text-[#252922] hover:bg-[#EAE5D9]"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
