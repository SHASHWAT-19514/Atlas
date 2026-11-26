import {
  CanonicalProductCluster,
  CancellationPolicy,
  OfferSortMode,
  OptimizationWeights,
  PaymentTerms,
  ProductCategory,
  RawSupplierListing,
  ResolvedOffer,
  ScoreBreakdown,
  SupplierProfile,
} from './types';

export const DEFAULT_WEIGHTS: OptimizationWeights = {
  price: 35,
  reliability: 30,
  flexibility: 20,
  valueQuality: 15,
};

export const WEIGHT_PRESETS: Record<
  string,
  { label: string; description: string; weights: OptimizationWeights }
> = {
  balanced: {
    label: 'Balanced Value',
    description: 'Balances competitive pricing with supplier reliability and flexible terms',
    weights: { price: 35, reliability: 30, flexibility: 20, valueQuality: 15 },
  },
  reliability: {
    label: 'Max Reliability',
    description: 'Prioritizes highest booking confirmation and zero supplier cancellations',
    weights: { price: 15, reliability: 55, flexibility: 15, valueQuality: 15 },
  },
  lowest_price: {
    label: 'Price First',
    description: 'Surfaces lowest available rate while guarding against poor reliability',
    weights: { price: 70, reliability: 15, flexibility: 10, valueQuality: 5 },
  },
  flexible: {
    label: 'Flexible & Rich',
    description: 'Rewards free cancellation, pay-at-property, and richer inclusions',
    weights: { price: 15, reliability: 20, flexibility: 40, valueQuality: 25 },
  },
};

export const CANCELLATION_SCORES: Record<CancellationPolicy, number> = {
  free_7d: 100,
  free_48h: 92,
  free_24h: 82,
  partial_refund: 45,
  non_refundable: 12,
};

export const PAYMENT_SCORES: Record<PaymentTerms, number> = {
  pay_at_property: 100,
  reserve_now_pay_later: 85,
  instant_prepay: 55,
};

const QUERY_SYNONYMS: Record<string, string> = {
  dlx: 'deluxe',
  delux: 'deluxe',
  dbl: 'double',
  rm: 'room',
  ste: 'suite',
  exec: 'executive',
  prem: 'premium',
  std: 'standard',
  tkt: 'ticket',
  tkts: 'ticket',
  bfast: 'breakfast',
  bkfst: 'breakfast',
  trf: 'transfer',
  xfer: 'transfer',
  londres: 'london',
  htl: 'hotel',
};

function normalizeSearchTerms(query: string): string[] {
  const cleaned = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];
  return cleaned.split(' ').map((term) => QUERY_SYNONYMS[term] ?? term);
}

export function formatCancellationLabel(policy: CancellationPolicy): string {
  switch (policy) {
    case 'free_7d':
      return 'Free cancellation (7d)';
    case 'free_48h':
      return 'Free cancellation (48h)';
    case 'free_24h':
      return 'Free cancellation (24h)';
    case 'partial_refund':
      return 'Partial refund (50%)';
    case 'non_refundable':
      return 'Non-refundable';
  }
}

export function formatPaymentLabel(terms: PaymentTerms): string {
  switch (terms) {
    case 'pay_at_property':
      return 'Pay at property';
    case 'reserve_now_pay_later':
      return 'Reserve now, pay later';
    case 'instant_prepay':
      return 'Instant prepay';
  }
}

export function scoreOffer(
  listing: RawSupplierListing,
  clusterListings: RawSupplierListing[],
  supplier: SupplierProfile,
  weights: OptimizationWeights
): ScoreBreakdown {
  const prices = clusterListings.map((l) => l.priceInr);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);

  let priceScore = 88;
  if (maxPrice > minPrice) {
    // 100 at min price, scaling down to 25 at max price so ultra-cheap doesn't completely erase quality
    const normalized = (maxPrice - listing.priceInr) / (maxPrice - minPrice);
    priceScore = Math.round(25 + normalized * 75);
  }

  // Supplier reliability: confirmation rate + low supplier cancel + availability confidence
  const availConfidence = Math.min(1, listing.availabilityCount / 6);
  const reliabilityRaw =
    supplier.confirmationRate * 0.62 +
    (1 - supplier.cancellationBySupplierRate) * 0.25 +
    availConfidence * 0.13;
  const reliabilityScore = Math.round(Math.max(0, Math.min(100, reliabilityRaw * 100)));

  // Policy flexibility
  const cancelScore = CANCELLATION_SCORES[listing.cancellationPolicy] ?? 50;
  const payScore = PAYMENT_SCORES[listing.paymentTerms] ?? 60;
  const flexibilityScore = Math.round(cancelScore * 0.72 + payScore * 0.28);

  // Value & package quality
  let richnessRatio = 0.5;
  if (listing.category === 'sightseeing') {
    const incCount = listing.inclusions?.length ?? 1;
    richnessRatio = Math.min(1, incCount / 5);
  } else {
    const facCount = listing.facilities?.length ?? 2;
    const breakfastBoost = listing.breakfastIncluded ? 0.25 : 0;
    const tierBoost =
      listing.roomTier === 'executive' || listing.roomTier === 'suite'
        ? 0.25
        : listing.roomTier === 'premium'
          ? 0.15
          : 0.05;
    richnessRatio = Math.min(1, (facCount / 7) * 0.55 + breakfastBoost + tierBoost);
  }
  const ratingNorm = Math.max(0, Math.min(1, (listing.rating - 3.2) / 1.8));
  const valueQualityScore = Math.round((richnessRatio * 0.65 + ratingNorm * 0.35) * 100);

  const totalWeight =
    weights.price + weights.reliability + weights.flexibility + weights.valueQuality;
  const safeWeight = totalWeight > 0 ? totalWeight : 1;

  const weighted =
    (priceScore * weights.price +
      reliabilityScore * weights.reliability +
      flexibilityScore * weights.flexibility +
      valueQualityScore * weights.valueQuality) /
    safeWeight;

  return {
    priceScore,
    reliabilityScore,
    flexibilityScore,
    valueQualityScore,
    totalScore: Number(weighted.toFixed(1)),
  };
}

export function computeClusterRankScore(
  cluster: CanonicalProductCluster,
  weights: OptimizationWeights
): number {
  const bestScore = cluster.bestOffer?.scoreBreakdown.totalScore ?? 50;
  const ratingComponent = Math.min(100, (cluster.rating / 5) * 100);
  const completenessComponent = cluster.canonicalCompletenessPct;
  const multiSupplierConfidence = Math.min(100, 60 + cluster.allOffers.length * 10);
  const conversionSignal = cluster.rankingDrivers?.conversionReadinessScore ?? bestScore;

  // Respect user's preference weights via bestOffer score as primary signal (60%),
  // blended with guest rating (13%), inventory completeness (10%), supplier depth (9%),
  // and conversion readiness (8%)
  const weightSum =
    weights.price + weights.reliability + weights.flexibility + weights.valueQuality;
  const bonus = weightSum > 0 ? 0 : 0;

  return Number(
    (
      bestScore * 0.6 +
      ratingComponent * 0.13 +
      completenessComponent * 0.1 +
      multiSupplierConfidence * 0.09 +
      conversionSignal * 0.08 +
      bonus
    ).toFixed(1)
  );
}

export function sortOffersInGroup(
  offers: ResolvedOffer[],
  mode: OfferSortMode
): ResolvedOffer[] {
  const copy = [...offers];
  switch (mode) {
    case 'lowest_price':
      return copy.sort(
        (a, b) =>
          a.listing.priceInr - b.listing.priceInr ||
          b.scoreBreakdown.totalScore - a.scoreBreakdown.totalScore
      );
    case 'highest_availability':
      return copy.sort(
        (a, b) =>
          b.listing.availabilityCount - a.listing.availabilityCount ||
          b.scoreBreakdown.totalScore - a.scoreBreakdown.totalScore
      );
    case 'highest_reliability':
      return copy.sort(
        (a, b) =>
          b.supplier.confirmationRate - a.supplier.confirmationRate ||
          b.scoreBreakdown.totalScore - a.scoreBreakdown.totalScore
      );
    case 'most_flexible':
      return copy.sort(
        (a, b) =>
          b.scoreBreakdown.flexibilityScore - a.scoreBreakdown.flexibilityScore ||
          a.listing.priceInr - b.listing.priceInr
      );
    case 'recommended':
    default:
      return copy.sort(
        (a, b) => b.scoreBreakdown.totalScore - a.scoreBreakdown.totalScore
      );
  }
}

export function filterAndRankClusters(
  clusters: CanonicalProductCluster[],
  query: string,
  categoryFilter: 'all' | ProductCategory
): CanonicalProductCluster[] {
  const rawTerms = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const normalizedTerms = normalizeSearchTerms(query);

  const matched = clusters
    .map((cluster) => {
      if (categoryFilter !== 'all' && cluster.category !== categoryFilter) {
        return null;
      }
      if (rawTerms.length === 0) {
        return { cluster, relevanceBoost: 0 };
      }

      const titleLower = cluster.canonicalTitle.toLowerCase();
      const cityLower = cluster.city.toLowerCase();
      const haystack = [
        cluster.canonicalTitle,
        cluster.city,
        cluster.country,
        cluster.addressOrDistrict,
        ...cluster.discoverabilityTags,
        ...cluster.allOffers.map(
          (o) =>
            `${o.listing.rawTitle} ${o.listing.rawRoomName ?? ''} ${o.equivalenceLabel} ${o.supplier.name}`
        ),
        ...cluster.mergedHighlights,
      ]
        .join(' ')
        .toLowerCase();

      const matchesRaw = rawTerms.every((term) => haystack.includes(term));
      const matchesNormalized =
        normalizedTerms.length > 0 &&
        normalizedTerms.every((term) => haystack.includes(term));

      if (!matchesRaw && !matchesNormalized) {
        return null;
      }

      let relevanceBoost = 0;
      for (const term of normalizedTerms) {
        if (titleLower.includes(term)) relevanceBoost += 12;
        if (cityLower.includes(term)) relevanceBoost += 8;
      }

      return { cluster, relevanceBoost };
    })
    .filter((entry): entry is { cluster: CanonicalProductCluster; relevanceBoost: number } =>
      entry !== null
    );

  return matched
    .sort(
      (a, b) =>
        b.relevanceBoost +
        b.cluster.clusterRankScore -
        (a.relevanceBoost + a.cluster.clusterRankScore)
    )
    .map((entry) => entry.cluster);
}

export function filterListingsBySuppliers(
  listings: RawSupplierListing[],
  selectedSupplierIds: string[]
): RawSupplierListing[] {
  const allowed = new Set(selectedSupplierIds);
  if (allowed.size === 0) return [];
  return listings.filter((listing) => allowed.has(listing.supplierId));
}
