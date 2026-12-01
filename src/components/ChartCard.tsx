import React from 'react';

interface ChartCardProps {
  title: string;
  subtitle?: string;
  badge?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const ChartCard: React.FC<ChartCardProps> = ({
  title,
  subtitle,
  badge,
  action,
  children,
  className = '',
}) => {
  return (
    <section className={`inklab-card p-5 flex flex-col ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-sm font-semibold text-[#252922] tracking-tight">{title}</h3>
            {badge && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#EAE5D9] text-[#252922] border border-[#DDD8CC]">
                {badge}
              </span>
            )}
          </div>
          {subtitle && <p className="text-xs text-[#77766E] mt-1">{subtitle}</p>}
        </div>
        {action && <div>{action}</div>}
      </div>

      <div className="flex-1 w-full min-h-[220px]">{children}</div>
    </section>
  );
};
