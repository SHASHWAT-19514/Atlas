import { useEffect, useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { buildClusterPricingTrends } from '../engine/pricingTrends';
import { CanonicalProductCluster } from '../engine/types';

interface PricingTrendsSectionProps {
  cluster: CanonicalProductCluster;
}

const CHART_WIDTH = 760;
const CHART_HEIGHT = 220;
const PAD_LEFT = 62;
const PAD_RIGHT = 18;
const PAD_TOP = 16;
const PAD_BOTTOM = 30;
const PLOT_W = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_H = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

export function PricingTrendsSection({ cluster }: PricingTrendsSectionProps) {
  const trends = useMemo(() => buildClusterPricingTrends(cluster), [cluster]);
  const [hiddenOfferIds, setHiddenOfferIds] = useState<Set<string>>(new Set());
  const [activeDayIndex, setActiveDayIndex] = useState<number>(29);

  // Reset toggled visibility & day focus when switching clusters
  useEffect(() => {
    setHiddenOfferIds(new Set());
    setActiveDayIndex(29);
  }, [cluster.id]);

  const visibleSeries = useMemo(
    () => trends.series.filter((s) => !hiddenOfferIds.has(s.offerId)),
    [trends.series, hiddenOfferIds]
  );

  const { yMin, yMax, yTicks } = useMemo(() => {
    const activeSeries = visibleSeries.length > 0 ? visibleSeries : trends.series;
    const allValues = activeSeries.flatMap((s) => s.points.map((p) => p.priceInr));
    const rawMin = allValues.length > 0 ? Math.min(...allValues) : 0;
    const rawMax = allValues.length > 0 ? Math.max(...allValues) : 1000;
    const span = Math.max(200, rawMax - rawMin);
    const pad = Math.round(span * 0.14);
    const min = Math.max(0, Math.floor((rawMin - pad) / 50) * 50);
    const max = Math.ceil((rawMax + pad) / 50) * 50;
    const step = Math.max(50, Math.round((max - min) / 3 / 50) * 50);
    const ticks = [min, min + step, min + step * 2, max];
    return { yMin: min, yMax: max, yTicks: ticks };
  }, [visibleSeries, trends.series]);

  const xForIndex = (idx: number) =>
    PAD_LEFT + (idx / Math.max(1, trends.dates.length - 1)) * PLOT_W;

  const yForPrice = (price: number) => {
    const range = Math.max(1, yMax - yMin);
    const ratio = (price - yMin) / range;
    return PAD_TOP + PLOT_H - ratio * PLOT_H;
  };

  const toggleSeries = (offerId: string) => {
    setHiddenOfferIds((prev) => {
      const next = new Set(prev);
      if (next.has(offerId)) {
        next.delete(offerId);
      } else if (trends.series.length - next.size > 1) {
        // Keep at least one series visible
        next.add(offerId);
      }
      return next;
    });
  };

  const xTickIndices = [0, 7, 14, 21, 29].filter((i) => i < trends.dates.length);
  const clampedDay = Math.max(0, Math.min(trends.dates.length - 1, activeDayIndex));
  const activeDateLabel = trends.dates[clampedDay]?.dateLabel ?? '';

  return (
    <section
      aria-labelledby="pricing-trends-heading"
      className="p-6 border-t border-slate-200 bg-white space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-teal-700 shrink-0" />
            <h3 id="pricing-trends-heading" className="text-sm font-semibold text-slate-900">
              Pricing Trends
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 ml-6">
            30-day supplier price fluctuations across {trends.series.length} resolved offers
          </p>
        </div>

        {/* 3-Metric 30-Day Range Readout */}
        <div className="flex items-center divide-x divide-slate-200 text-xs ml-6 sm:ml-0 shrink-0">
          <div className="pr-3 whitespace-nowrap">
            <span className="text-slate-500">30d Low </span>
            <span className="font-mono font-semibold tabular-nums text-emerald-700">
              ₹{trends.clusterMin30dInr.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="px-3 whitespace-nowrap">
            <span className="text-slate-500">30d Avg </span>
            <span className="font-mono font-semibold tabular-nums text-slate-800">
              ₹{trends.clusterAvg30dInr.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="pl-3 whitespace-nowrap">
            <span className="text-slate-500">30d High </span>
            <span className="font-mono font-semibold tabular-nums text-slate-700">
              ₹{trends.clusterMax30dInr.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Supplier Series Toggles */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Toggle supplier price lines">
        {trends.series.map((s) => {
          const hidden = hiddenOfferIds.has(s.offerId);
          return (
            <button
              key={s.offerId}
              type="button"
              onClick={() => toggleSeries(s.offerId)}
              aria-pressed={!hidden}
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs rounded-lg border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                hidden
                  ? 'bg-slate-50 border-slate-200 text-slate-400'
                  : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
              }`}
            >
              <span
                aria-hidden="true"
                className="w-3 h-0.5 rounded-full shrink-0"
                style={{ backgroundColor: hidden ? '#cbd5e1' : s.color }}
              />
              <span className="font-medium">{s.supplierName}</span>
              <span className="text-slate-400 font-mono">{s.supplierShortCode}</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                ₹{s.currentPriceInr.toLocaleString('en-IN')}
              </span>
              <span
                className={`font-mono tabular-nums text-[11px] ${
                  s.delta30dPct <= 0 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {s.delta30dPct > 0 ? `+${s.delta30dPct}%` : `${s.delta30dPct}%`}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Day Price Readout Bar */}
      <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/40">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-200 text-xs">
          <div className="font-medium text-slate-700">
            Snapshot Date:{' '}
            <span className="font-mono font-semibold text-slate-900">{activeDateLabel}</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {visibleSeries.map((s) => {
              const point = s.points[clampedDay];
              return (
                <span key={s.offerId} className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="text-slate-600 font-sans">{s.supplierShortCode}:</span>
                  <span className="font-semibold text-slate-900">
                    ₹{(point?.priceInr ?? s.currentPriceInr).toLocaleString('en-IN')}
                  </span>
                </span>
              );
            })}
          </div>
        </div>

        {/* SVG Line Chart */}
        <div className="w-full overflow-hidden">
          <svg
            data-testid="pricing-trends-chart"
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
            className="w-full h-auto select-none"
            role="img"
            aria-label={`30-day supplier price line chart for ${cluster.canonicalTitle}`}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const svgX = ((e.clientX - rect.left) / rect.width) * CHART_WIDTH;
              const ratio = (svgX - PAD_LEFT) / PLOT_W;
              const idx = Math.round(ratio * (trends.dates.length - 1));
              setActiveDayIndex(Math.max(0, Math.min(trends.dates.length - 1, idx)));
            }}
            onMouseLeave={() => setActiveDayIndex(29)}
          >
            {/* Horizontal Gridlines & Y-Axis Labels */}
            {yTicks.map((tick) => {
              const y = yForPrice(tick);
              return (
                <g key={tick}>
                  <line
                    x1={PAD_LEFT}
                    y1={y}
                    x2={CHART_WIDTH - PAD_RIGHT}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />
                  <text
                    x={PAD_LEFT - 10}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-500 text-[11px] font-mono tabular-nums"
                  >
                    ₹{tick.toLocaleString('en-IN')}
                  </text>
                </g>
              );
            })}

            {/* X-Axis Date Labels */}
            {xTickIndices.map((idx) => {
              const x = xForIndex(idx);
              const label = trends.dates[idx]?.dateLabel ?? '';
              return (
                <text
                  key={idx}
                  x={x}
                  y={CHART_HEIGHT - 8}
                  textAnchor={idx === 0 ? 'start' : idx === 29 ? 'end' : 'middle'}
                  className="fill-slate-500 text-[11px] font-mono"
                >
                  {label}
                </text>
              );
            })}

            {/* Vertical Active Day Crosshair */}
            <line
              x1={xForIndex(clampedDay)}
              y1={PAD_TOP}
              x2={xForIndex(clampedDay)}
              y2={PAD_TOP + PLOT_H}
              stroke="#94a3b8"
              strokeWidth="1"
              strokeDasharray="3 3"
            />

            {/* Supplier Price Lines */}
            {visibleSeries.map((s) => {
              const pathD = s.points
                .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xForIndex(i).toFixed(1)} ${yForPrice(pt.priceInr).toFixed(1)}`)
                .join(' ');
              const activePt = s.points[clampedDay];

              return (
                <g key={s.offerId}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={s.isBestInCluster ? 2.5 : 1.75}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {activePt && (
                    <circle
                      cx={xForIndex(clampedDay)}
                      cy={yForPrice(activePt.priceInr)}
                      r={s.isBestInCluster ? 4.5 : 3.5}
                      fill="#ffffff"
                      stroke={s.color}
                      strokeWidth="2"
                    />
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Keyboard-accessible 30-day scrubber */}
        <div className="mt-2 flex items-center gap-3">
          <label htmlFor="pricing-day-scrubber" className="text-[11px] text-slate-500 whitespace-nowrap">
            Inspect Day
          </label>
          <input
            id="pricing-day-scrubber"
            type="range"
            min={0}
            max={Math.max(0, trends.dates.length - 1)}
            value={clampedDay}
            onChange={(e) => setActiveDayIndex(Number(e.target.value))}
            className="w-full accent-teal-700 cursor-pointer h-1 bg-slate-200 rounded-lg"
          />
        </div>
      </div>
    </section>
  );
}
