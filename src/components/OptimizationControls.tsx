import { SlidersHorizontal } from 'lucide-react';
import { WEIGHT_PRESETS } from '../engine/optimizer';
import { OptimizationWeights } from '../engine/types';

interface OptimizationControlsProps {
  weights: OptimizationWeights;
  activePreset: string | null;
  onSelectPreset: (presetKey: string) => void;
  onChangeWeight: (key: keyof OptimizationWeights, value: number) => void;
  expanded: boolean;
  onToggleExpanded: () => void;
}

const SLIDER_META: Array<{
  key: keyof OptimizationWeights;
  label: string;
}> = [
  { key: 'price', label: 'Price Competitiveness' },
  { key: 'reliability', label: 'Supplier Reliability' },
  { key: 'flexibility', label: 'Cancellation & Payment' },
  { key: 'valueQuality', label: 'Inclusions & Quality' },
];

export function OptimizationControls({
  weights,
  activePreset,
  onSelectPreset,
  onChangeWeight,
  expanded,
  onToggleExpanded,
}: OptimizationControlsProps) {
  const total =
    weights.price + weights.reliability + weights.flexibility + weights.valueQuality;
  const pct = (val: number) => (total > 0 ? Math.round((val / total) * 100) : 25);

  return (
    <section
      aria-label="Ranking weight controls"
      className="bg-white border border-slate-200 rounded-xl p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 mr-1">
            Ranking Objective:
          </span>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {Object.entries(WEIGHT_PRESETS).map(([key, preset]) => {
              const isActive = activePreset === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSelectPreset(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
          <span>{expanded ? 'Hide Weights' : 'Tune Weights'}</span>
        </button>
      </div>

      {expanded && (
        <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {SLIDER_META.map(({ key, label }) => {
            const inputId = `weight-slider-${key}`;
            return (
              <div key={key} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor={inputId} className="font-medium text-slate-700">
                    {label}
                  </label>
                  <span className="font-mono tabular-nums text-slate-900 font-medium">
                    {pct(weights[key])}%
                  </span>
                </div>
                <input
                  id={inputId}
                  type="range"
                  min={0}
                  max={100}
                  value={weights[key]}
                  onChange={(e) => onChangeWeight(key, Number(e.target.value))}
                  className="w-full accent-teal-700 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
                />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
