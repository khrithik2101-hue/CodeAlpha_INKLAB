import React from 'react';

export const SkeletonCard: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`inklab-card p-5 animate-pulse ${className}`}>
    <div className="flex items-center justify-between">
      <div className="w-8 h-8 rounded-lg bg-[#EAE5D9]" />
      <div className="w-16 h-5 rounded-full bg-[#EAE5D9]" />
    </div>
    <div className="mt-4 space-y-2">
      <div className="w-24 h-3 rounded bg-[#EAE5D9]" />
      <div className="w-32 h-7 rounded bg-[#DDD8CC]" />
      <div className="w-36 h-3 rounded bg-[#EAE5D9]" />
    </div>
  </div>
);

export const SkeletonBlock: React.FC<{ heightClass?: string }> = ({
  heightClass = 'h-64',
}) => (
  <div className={`w-full ${heightClass} rounded-xl bg-[#EAE5D9]/60 animate-pulse`} />
);
