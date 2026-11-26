export type ProductCategory = 'sightseeing' | 'hotel';

export type CancellationPolicy =
  | 'free_7d'
  | 'free_48h'
  | 'free_24h'
  | 'partial_refund'
  | 'non_refundable';

export type PaymentTerms =
  | 'pay_at_property'
  | 'reserve_now_pay_later'
  | 'instant_prepay';

export type GroupType = 'private' | 'small_group' | 'shared';

export type AccessType =
  | 'standard_entry'
  | 'timed_entry'
  | 'skip_the_line'
  | 'vip_priority'
  | 'summit_access'
  | 'marina_boarding';

export type BedType = 'double' | 'twin' | 'king' | 'queen' | 'suite';

export type RoomTier = 'standard' | 'deluxe' | 'premium' | 'executive' | 'suite';

export type OfferSortMode =
  | 'recommended'
  | 'lowest_price'
  | 'highest_availability'
  | 'highest_reliability'
  | 'most_flexible';

export interface SupplierProfile {
  id: string;
  name: string;
  shortCode: string;
  confirmationRate: number; // 0..1
  cancellationBySupplierRate: number; // 0..1
  disputeRate: number; // 0..1
  avgResponseMs: number;
  instantConfirmRatio: number; // 0..1
  tierLabel: string;
}

export interface RawSupplierListing {
  id: string;
  supplierId: string;
  category: ProductCategory;
  rawTitle: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  priceInr: number;
  availabilityCount: number;
  cancellationPolicy: CancellationPolicy;
  paymentTerms: PaymentTerms;
  rating: number;
  reviewCount: number;
  rawDescription: string;
  imageUrl?: string;
  imageUrls?: string[];
  priceHistory?: PriceHistoryPoint[];
  // Sightseeing-specific fields
  attractionAnchor?: string;
  inclusions?: string[];
  durationHours?: number;
  groupType?: GroupType;
  accessType?: AccessType;
  activityOption?: string;
  // Hotel-specific fields
  hotelBrandAnchor?: string;
  address?: string;
  starRating?: number;
  rawRoomName?: string;
  bedType?: BedType;
  roomTier?: RoomTier;
  breakfastIncluded?: boolean;
  facilities?: string[];
  roomSizeSqm?: number;
}

export interface OptimizationWeights {
  price: number;        // 0..100
  reliability: number;  // 0..100
  flexibility: number;  // 0..100
  valueQuality: number; // 0..100
}

export interface ScoreBreakdown {
  priceScore: number;        // 0..100
  reliabilityScore: number;  // 0..100
  flexibilityScore: number;  // 0..100
  valueQualityScore: number; // 0..100
  totalScore: number;        // 0..100
}

export interface RoomSignature {
  canonicalLabel: string;
  tier: RoomTier;
  bed: BedType;
  breakfastIncluded: boolean;
  viewHint: string | null;
}

export interface ResolvedOffer {
  listing: RawSupplierListing;
  supplier: SupplierProfile;
  normalizedTitle: string;
  equivalenceKey: string;
  equivalenceLabel: string;
  roomSignature?: RoomSignature;
  scoreBreakdown: ScoreBreakdown;
  isRecommendedInGroup: boolean;
  isBestInCluster: boolean;
  savingsVsMedianInr: number;
  recommendationReason: string;
}

export interface VariantComparisonFacets {
  transfers: string;
  meals: string;
  accessOrView: string;
  activityOrBed: string;
  durationOrSize: string;
  bestCancellation: string;
  paymentTerms: string;
  totalAvailability: number;
}

export interface EquivalenceGroup {
  id: string;
  label: string;
  category: ProductCategory;
  signatureSummary: string;
  inclusionsOrFacilities: string[];
  distinctiveAttributes: string[];
  comparisonFacets: VariantComparisonFacets;
  offers: ResolvedOffer[];
  bestOffer: ResolvedOffer;
  lowestPriceInr: number;
  medianPriceInr: number;
  duplicateCount: number;
}

export interface EnrichedMediaItem {
  url: string;
  caption: string;
  contributedBySuppliers: string[];
  deduplicatedCount: number;
}

export interface MediaFeedAuditRow {
  listingId: string;
  supplierId: string;
  supplierName: string;
  rawTitle: string;
  rawImageCount: number;
  status: 'missing_media' | 'primary_source' | 'deduplicated_copy';
}

export interface RankingDrivers {
  priceCompetitivenessScore: number; // 0..100
  conversionReadinessScore: number;  // 0..100
  discoverabilityScore: number;      // 0..100
  reliabilityScore: number;          // 0..100
  contentQualityScore: number;       // 0..100
  estimatedConversionUpliftPct: number;
}

export interface CanonicalProductCluster {
  id: string;
  category: ProductCategory;
  canonicalTitle: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  addressOrDistrict: string;
  imageUrl: string;
  mergedImages: EnrichedMediaItem[];
  rawMediaCoveragePct: number;
  canonicalMediaCoveragePct: number;
  mediaFeedAudit: MediaFeedAuditRow[];
  rating: number;
  totalReviews: number;
  starRating?: number;
  enrichedDescription: string;
  mergedHighlights: string[];
  discoverabilityTags: string[];
  rawCompletenessAvgPct: number;
  canonicalCompletenessPct: number;
  completenessGainPct: number;
  equivalenceGroups: EquivalenceGroup[];
  allOffers: ResolvedOffer[];
  bestOffer: ResolvedOffer;
  clusterRankScore: number;
  rankingDrivers: RankingDrivers;
  duplicateCount: number;
  variantCount: number;
  lowestPriceInr: number;
  highestPriceInr: number;
  priceSpreadPct: number;
}

export type MatchVerdict =
  | 'exact_duplicate'
  | 'equivalent_room'
  | 'package_variant'
  | 'distinct_room_tier'
  | 'separate_product';

export interface SimilarityBreakdown {
  overallScore: number; // 0..1
  entityAnchorSimilarity: number; // 0..1
  titleTokenJaccard: number; // 0..1
  bigramDice: number; // 0..1
  levenshteinSim: number; // 0..1
  geoProximityScore: number; // 0..1
  distanceKm: number;
  attributeOverlap: number; // 0..1
  sharedTokens: string[];
  meaningfulDifferences: string[];
}

export interface PairwiseMatchResult {
  verdict: MatchVerdict;
  verdictLabel: string;
  confidencePct: number;
  shouldMergeOfferGroup: boolean;
  shouldGroupUnderSameParent: boolean;
  explanation: string;
  breakdown: SimilarityBreakdown;
}

export interface PriceHistoryPoint {
  dayIndex: number; // 0..29 (0 = 29 days ago, 29 = today)
  isoDate: string;  // YYYY-MM-DD
  dateLabel: string; // e.g. "Oct 28"
  priceInr: number;
}

export interface SupplierTrendSeries {
  offerId: string;
  supplierId: string;
  supplierName: string;
  supplierShortCode: string;
  equivalenceLabel: string;
  isBestInCluster: boolean;
  color: string;
  currentPriceInr: number;
  min30dInr: number;
  max30dInr: number;
  avg30dInr: number;
  delta30dPct: number;
  points: PriceHistoryPoint[];
}

export interface ClusterPricingTrends {
  dates: Array<{ isoDate: string; dateLabel: string }>;
  series: SupplierTrendSeries[];
  clusterMin30dInr: number;
  clusterMax30dInr: number;
  clusterAvg30dInr: number;
  bestSavingsVs30dHighPct: number;
}
