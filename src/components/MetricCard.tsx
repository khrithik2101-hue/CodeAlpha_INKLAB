import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  label: string;
  value: string;
  sublabel?: string;
  badge?: string;
  icon: LucideIcon;
  accent?: 'forest' | 'orange' | 'sage' | 'ink';
  compact?: boolean;
}

const ACCENT_MAP = {
  forest: {
    iconBg: 'bg-[#173F35]/10 text-[#173F35] border-[#173F35]/20',
    badge: 'bg-[#173F35]/10 text-[#173F35] border-[#173F35]/20',
  },
  orange: {
    iconBg: 'bg-[#D97745]/12 text-[#B8572A] border-[#D97745]/25',
    badge: 'bg-[#D97745]/12 text-[#B8572A] border-[#D97745]/25',
  },
  sage: {
    iconBg: 'bg-[#A8B5A0]/25 text-[#173F35] border-[#A8B5A0]/50',
    badge: 'bg-[#A8B5A0]/25 text-[#252922] border-[#A8B5A0]/50',
  },
  ink: {
    iconBg: 'bg-[#EAE5D9] text-[#252922] border-[#DDD8CC]',
    badge: 'bg-[#EAE5D9] text-[#77766E] border-[#DDD8CC]',
  },
};

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  sublabel,
  badge,
  icon: Icon,
  accent = 'forest',
  compact = false,
}) => {
  const styles = ACCENT_MAP[accent];

  return (
    <div
      className={`inklab-card hover:border-[#C9C2B2] transition-colors ${
        compact ? 'p-4' : 'p-5'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className={`p-2 rounded-lg border ${styles.iconBg}`}>
          <Icon className="w-4 h-4" />
        </div>
        {badge && (
          <span
            className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${styles.badge}`}
          >
            {badge}
          </span>
        )}
      </div>

      <div className="mt-3.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#77766E]">
          {label}
        </p>
        <p className="mt-1 text-2xl font-semibold text-[#252922] font-mono-num tracking-tight">
          {value}
        </p>
        {sublabel && <p className="mt-1 text-xs text-[#77766E]">{sublabel}</p>}
      </div>
    </div>
  );
};
