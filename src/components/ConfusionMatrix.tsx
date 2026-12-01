import React, { useState } from 'react';

interface ConfusionMatrixProps {
  matrix: number[][];
  onSelectCell?: (actual: number, predicted: number, count: number) => void;
  selectedCell?: { actual: number; predicted: number } | null;
}

export const ConfusionMatrix: React.FC<ConfusionMatrixProps> = ({
  matrix,
  onSelectCell,
  selectedCell,
}) => {
  const [hovered, setHovered] = useState<{
    actual: number;
    predicted: number;
    count: number;
    rowTotal: number;
  } | null>(null);

  const rowTotals = matrix.map((row) => row.reduce((sum, val) => sum + val, 0));

  const getCellStyle = (value: number, rowTotal: number, isDiagonal: boolean) => {
    const ratio = rowTotal > 0 ? value / rowTotal : 0;
    if (isDiagonal) {
      const alpha = 0.25 + ratio * 0.72;
      return {
        backgroundColor: `rgba(23, 63, 53, ${alpha.toFixed(2)})`,
        color: ratio > 0.45 ? '#FFFEFA' : '#252922',
      };
    }
    if (value === 0) {
      return {
        backgroundColor: '#F5F1E8',
        color: '#9A988E',
      };
    }
    const errAlpha = Math.min(0.85, 0.16 + (value / 18) * 0.69);
    return {
      backgroundColor: `rgba(217, 119, 69, ${errAlpha.toFixed(2)})`,
      color: errAlpha > 0.55 ? '#FFFEFA' : '#252922',
    };
  };

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#77766E]">
        <span>Rows: Actual Digit (0–9) · Columns: Predicted Digit (0–9)</span>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#173F35] inline-block" />
            Correct
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#D97745] inline-block" />
            Misclassified (Click to inspect)
          </span>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="min-w-[520px]">
          <div className="grid grid-cols-[44px_repeat(10,minmax(0,1fr))] gap-1 text-center text-[11px] font-mono-num">
            <div className="h-8 flex items-center justify-center text-[#77766E] font-sans">
              A \ P
            </div>
            {Array.from({ length: 10 }, (_, col) => (
              <div
                key={`col-${col}`}
                className="h-8 flex items-center justify-center font-semibold text-[#252922] bg-[#EAE5D9] rounded"
              >
                {col}
              </div>
            ))}

            {matrix.map((row, actualIdx) => (
              <React.Fragment key={`row-${actualIdx}`}>
                <div className="h-9 flex items-center justify-center font-semibold text-[#252922] bg-[#EAE5D9] rounded">
                  {actualIdx}
                </div>
                {row.map((count, predIdx) => {
                  const isDiagonal = actualIdx === predIdx;
                  const rowTotal = rowTotals[actualIdx];
                  const style = getCellStyle(count, rowTotal, isDiagonal);
                  const isSelected =
                    selectedCell?.actual === actualIdx && selectedCell?.predicted === predIdx;

                  return (
                    <button
                      key={`cell-${actualIdx}-${predIdx}`}
                      type="button"
                      onClick={() => onSelectCell?.(actualIdx, predIdx, count)}
                      onMouseEnter={() =>
                        setHovered({
                          actual: actualIdx,
                          predicted: predIdx,
                          count,
                          rowTotal,
                        })
                      }
                      style={style}
                      className={`h-9 rounded flex items-center justify-center font-medium transition-all cursor-pointer ${
                        isSelected
                          ? 'ring-2 ring-[#252922] scale-[1.03] z-10'
                          : 'hover:ring-1 hover:ring-[#252922]/50'
                      }`}
                    >
                      {count}
                    </button>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-xl bg-[#EAE5D9]/65 border border-[#DDD8CC] px-3.5 py-2.5 text-xs text-[#252922] flex flex-wrap items-center justify-between gap-2">
        {hovered ? (
          <>
            <span>
              Actual <strong className="font-mono-num">{hovered.actual}</strong> → Predicted{' '}
              <strong className="font-mono-num">{hovered.predicted}</strong>
            </span>
            <span className="font-mono-num text-[#173F35] font-semibold">
              {hovered.count} / {hovered.rowTotal} samples (
              {hovered.rowTotal > 0 ? ((hovered.count / hovered.rowTotal) * 100).toFixed(2) : '0.00'}
              %)
            </span>
          </>
        ) : (
          <span className="text-[#77766E]">
            Hover any cell for counts, or click a cell to load actual test images for that pair.
          </span>
        )}
      </div>
    </div>
  );
};
