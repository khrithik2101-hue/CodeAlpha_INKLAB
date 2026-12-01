import React, { useState } from 'react';

interface PixelMatrixGridProps {
  matrix: number[][];
  isNormalized?: boolean;
  title?: string;
}

export const PixelMatrixGrid: React.FC<PixelMatrixGridProps> = ({
  matrix,
  isNormalized = false,
  title = '28 × 28 Pixel Intensity Matrix',
}) => {
  const [hovered, setHovered] = useState<{ r: number; c: number; val: number } | null>(null);

  if (!matrix || matrix.length === 0) return null;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[#252922]">{title}</span>
        <span className="font-mono-num text-[#77766E]">
          {hovered
            ? `Row ${hovered.r}, Col ${hovered.c} → ${
                isNormalized ? hovered.val.toFixed(3) : hovered.val
              }`
            : 'Hover a pixel cell to inspect intensity'}
        </span>
      </div>

      <div className="inline-block p-2 rounded-xl bg-[#EAE5D9] border border-[#DDD8CC]">
        <div
          className="grid gap-[1px]"
          style={{ gridTemplateColumns: `repeat(${matrix[0].length}, minmax(0, 1fr))` }}
        >
          {matrix.map((row, rIdx) =>
            row.map((val, cIdx) => {
              const norm = isNormalized ? Math.min(1, Math.max(0, val)) : val / 255;
              const bg = `rgba(23, 63, 53, ${0.06 + norm * 0.94})`;
              return (
                <div
                  key={`${rIdx}-${cIdx}`}
                  onMouseEnter={() => setHovered({ r: rIdx, c: cIdx, val })}
                  className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-[1px] cursor-crosshair transition-transform hover:scale-125"
                  style={{ backgroundColor: bg }}
                  title={`(${rIdx}, ${cIdx}): ${val}`}
                />
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
