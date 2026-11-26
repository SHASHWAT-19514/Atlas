import {
  CanonicalProductCluster,
  ClusterPricingTrends,
  PriceHistoryPoint,
  SupplierTrendSeries,
} from './types';

const SERIES_PALETTE = [
  '#0f766e', // Deep Teal (Primary / Recommended)
  '#2563eb', // Cobalt Blue
  '#d97706', // Warm Amber
  '#7c3aed', // Royal Violet
  '#e11d48', // Crimson Rose
  '#0891b2', // Cyan Slate
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function build30DayDates(anchorIsoDate = '2026-11-26'): Array<{ isoDate: string; dateLabel: string }> {
  const [y, m, d] = anchorIsoDate.split('-').map(Number);
  const anchor = new Date(Date.UTC(y, m - 1, d));
  const dates: Array<{ isoDate: string; dateLabel: string }> = [];

  for (let i = 29; i >= 0; i--) {
    const dt = new Date(anchor.getTime() - i * 86400000);
    const isoDate = dt.toISOString().slice(0, 10);
    const dateLabel = `${MONTHS[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
    dates.push({ isoDate, dateLabel });
  }
  return dates;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Generates deterministic 30-day daily price history ending at `currentPriceInr` on day 29.
 */
export function generateDeterministicPriceHistory(
  seedKey: string,
  currentPriceInr: number,
  volatilityRatio = 0.08,
  anchorIsoDate = '2026-11-26'
): PriceHistoryPoint[] {
  const dates = build30DayDates(anchorIsoDate);
  const seed = hashSeed(seedKey);
  const phase = (seed % 360) * (Math.PI / 180);
  const driftDirection = seed % 2 === 0 ? 1 : -1;
  const stepRound = currentPriceInr >= 2000 ? 10 : 5;

  return dates.map((dt, idx) => {
    if (idx === dates.length - 1) {
      return {
        dayIndex: idx,
        isoDate: dt.isoDate,
        dateLabel: dt.dateLabel,
        priceInr: currentPriceInr,
      };
    }

    const progress = idx / (dates.length - 1);
    const wave1 = Math.sin(progress * Math.PI * 3.2 + phase) * volatilityRatio * 0.65;
    const wave2 = Math.cos(progress * Math.PI * 7.5 + phase * 1.7) * volatilityRatio * 0.35;
    // Gentle weekend bump every 7 days + mild trend converging to 0 at day 29
    const weekendBump = idx % 7 === 4 || idx % 7 === 5 ? volatilityRatio * 0.32 : 0;
    const drift = driftDirection * (1 - progress) * volatilityRatio * 0.45;
    const rawMultiplier = 1 + (wave1 + wave2 + weekendBump + drift) * (1 - progress * 0.35);

    const rawPrice = currentPriceInr * Math.max(0.75, Math.min(1.35, rawMultiplier));
    const rounded = Math.max(100, Math.round(rawPrice / stepRound) * stepRound);

    return {
      dayIndex: idx,
      isoDate: dt.isoDate,
      dateLabel: dt.dateLabel,
      priceInr: rounded,
    };
  });
}

export function buildClusterPricingTrends(
  cluster: CanonicalProductCluster,
  anchorIsoDate = '2026-11-26'
): ClusterPricingTrends {
  const dates = build30DayDates(anchorIsoDate);

  // Order so the best/recommended offer appears first (with primary teal color)
  const orderedOffers = [...cluster.allOffers].sort((a, b) => {
    if (a.isBestInCluster !== b.isBestInCluster) return a.isBestInCluster ? -1 : 1;
    return b.scoreBreakdown.totalScore - a.scoreBreakdown.totalScore;
  });

  const series: SupplierTrendSeries[] = orderedOffers.map((offer, idx) => {
    const rawHistory = offer.listing.priceHistory;
    const points: PriceHistoryPoint[] =
      rawHistory && rawHistory.length === 30
        ? rawHistory
        : generateDeterministicPriceHistory(
            `${offer.listing.id}-${offer.supplier.id}`,
            offer.listing.priceInr,
            0.09,
            anchorIsoDate
          );

    const prices = points.map((p) => p.priceInr);
    const min30dInr = Math.min(...prices);
    const max30dInr = Math.max(...prices);
    const avg30dInr = Math.round(prices.reduce((acc, v) => acc + v, 0) / prices.length);
    const firstPrice = points[0]?.priceInr ?? offer.listing.priceInr;
    const lastPrice = points[points.length - 1]?.priceInr ?? offer.listing.priceInr;
    const delta30dPct =
      firstPrice > 0 ? Number((((lastPrice - firstPrice) / firstPrice) * 100).toFixed(1)) : 0;

    return {
      offerId: offer.listing.id,
      supplierId: offer.supplier.id,
      supplierName: offer.supplier.name,
      supplierShortCode: offer.supplier.shortCode,
      equivalenceLabel: offer.equivalenceLabel,
      isBestInCluster: offer.isBestInCluster,
      color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
      currentPriceInr: lastPrice,
      min30dInr,
      max30dInr,
      avg30dInr,
      delta30dPct,
      points,
    };
  });

  const allPrices = series.flatMap((s) => s.points.map((p) => p.priceInr));
  const clusterMin30dInr = allPrices.length > 0 ? Math.min(...allPrices) : cluster.lowestPriceInr;
  const clusterMax30dInr = allPrices.length > 0 ? Math.max(...allPrices) : cluster.highestPriceInr;
  const clusterAvg30dInr =
    allPrices.length > 0
      ? Math.round(allPrices.reduce((acc, v) => acc + v, 0) / allPrices.length)
      : cluster.lowestPriceInr;

  const currentBest = cluster.bestOffer?.listing.priceInr ?? clusterMin30dInr;
  const bestSavingsVs30dHighPct =
    clusterMax30dInr > 0
      ? Math.max(0, Math.round(((clusterMax30dInr - currentBest) / clusterMax30dInr) * 100))
      : 0;

  return {
    dates,
    series,
    clusterMin30dInr,
    clusterMax30dInr,
    clusterAvg30dInr,
    bestSavingsVs30dHighPct,
  };
}
