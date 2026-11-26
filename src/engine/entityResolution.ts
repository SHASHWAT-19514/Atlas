import {
  AccessType,
  BedType,
  CanonicalProductCluster,
  EnrichedMediaItem,
  EquivalenceGroup,
  MatchVerdict,
  MediaFeedAuditRow,
  OptimizationWeights,
  PairwiseMatchResult,
  RankingDrivers,
  RawSupplierListing,
  ResolvedOffer,
  RoomSignature,
  RoomTier,
  SimilarityBreakdown,
  SupplierProfile,
  VariantComparisonFacets,
} from './types';
import {
  CANCELLATION_SCORES,
  PAYMENT_SCORES,
  computeClusterRankScore,
  formatCancellationLabel,
  formatPaymentLabel,
  scoreOffer,
} from './optimizer';

const SYNONYM_MAP: Record<string, string> = {
  dlx: 'deluxe',
  delux: 'deluxe',
  dbl: 'double',
  rm: 'room',
  rms: 'rooms',
  ste: 'suite',
  exec: 'executive',
  prem: 'premium',
  std: 'standard',
  guided: 'guide',
  tkt: 'ticket',
  tkts: 'tickets',
  tickets: 'ticket',
  tours: 'tour',
  incl: 'included',
  w: 'with',
  bkfst: 'breakfast',
  bfast: 'breakfast',
  trf: 'transfer',
  xfer: 'transfer',
  cent: 'central',
  ctrl: 'central',
  htl: 'hotel',
  londres: 'london',
};

const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'in',
  'at',
  'of',
  'and',
  'or',
  'for',
  'to',
  'by',
  'with',
  'best',
  'top',
  'official',
  'experience',
  'special',
  '2025',
  '2026',
  '2027',
  'new',
  'free',
  'cancellation',
  'getyourguide',
  'viator',
  'hotels',
  'com',
]);

export function normalizeText(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/w\//g, ' with ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  const tokens = cleaned
    .split(' ')
    .map((token) => SYNONYM_MAP[token] ?? token)
    .filter((token) => token.length > 0 && !STOP_WORDS.has(token));

  return tokens.join(' ');
}

export function tokenize(input: string): string[] {
  const normalized = normalizeText(input);
  if (!normalized) return [];
  return Array.from(new Set(normalized.split(' ')));
}

export function tokenJaccard(a: string, b: string): number {
  const setA = new Set(tokenize(a));
  const setB = new Set(tokenize(b));
  if (setA.size === 0 && setB.size === 0) return 1;
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function bigramDice(a: string, b: string): number {
  const s1 = normalizeText(a).replace(/\s+/g, '');
  const s2 = normalizeText(b).replace(/\s+/g, '');
  if (s1 === s2) return 1;
  if (s1.length < 2 || s2.length < 2) return 0;

  const bigrams1 = new Map<string, number>();
  for (let i = 0; i < s1.length - 1; i++) {
    const bg = s1.slice(i, i + 2);
    bigrams1.set(bg, (bigrams1.get(bg) ?? 0) + 1);
  }

  let matches = 0;
  const totalBigrams = s1.length - 1 + (s2.length - 1);
  for (let i = 0; i < s2.length - 1; i++) {
    const bg = s2.slice(i, i + 2);
    const count = bigrams1.get(bg) ?? 0;
    if (count > 0) {
      matches++;
      bigrams1.set(bg, count - 1);
    }
  }

  return totalBigrams === 0 ? 0 : (2 * matches) / totalBigrams;
}

export function levenshteinSimilarity(a: string, b: string): number {
  const s1 = normalizeText(a);
  const s2 = normalizeText(b);
  if (s1 === s2) return 1;
  if (!s1.length || !s2.length) return 0;

  const len1 = s1.length;
  const len2 = s2.length;
  const prev = Array.from({ length: len2 + 1 }, (_, i) => i);
  const curr = new Array<number>(len2 + 1);

  for (let i = 1; i <= len1; i++) {
    curr[0] = i;
    for (let j = 1; j <= len2; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= len2; j++) {
      prev[j] = curr[j];
    }
  }

  const maxLen = Math.max(len1, len2);
  return maxLen === 0 ? 1 : 1 - prev[len2] / maxLen;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function normalizeRoomSignature(
  rawRoomName: string,
  explicitBed?: BedType,
  explicitTier?: RoomTier,
  breakfastIncluded = false
): RoomSignature {
  const normalized = normalizeText(rawRoomName);
  const tokens = new Set(normalized.split(' ').filter(Boolean));

  let tier: RoomTier = explicitTier ?? 'standard';
  if (tokens.has('executive') || tokens.has('club')) tier = 'executive';
  else if (tokens.has('suite') || tokens.has('junior')) tier = 'suite';
  else if (tokens.has('premium') || tokens.has('superior')) tier = 'premium';
  else if (tokens.has('deluxe')) tier = 'deluxe';
  else if (tokens.has('standard') || tokens.has('classic')) tier = 'standard';

  let bed: BedType = explicitBed ?? 'double';
  if (tokens.has('king')) bed = 'king';
  else if (tokens.has('queen')) bed = 'queen';
  else if (tokens.has('twin')) bed = 'twin';
  else if (tokens.has('suite')) bed = 'suite';
  else if (tokens.has('double')) bed = 'double';

  let viewHint: string | null = null;
  if (tokens.has('sea') || tokens.has('ocean')) viewHint = 'Sea View';
  else if (tokens.has('city') || tokens.has('skyline')) viewHint = 'City View';
  else if (tokens.has('garden')) viewHint = 'Garden View';

  const resolvedBreakfast = breakfastIncluded || tokens.has('breakfast');

  const isSuite = tokens.has('suite') || tier === 'suite';
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const parts = [
    cap(tier),
    bed === 'suite' ? '' : cap(bed),
    isSuite ? 'Suite' : 'Room',
  ].filter(Boolean);
  if (viewHint) parts.push(`(${viewHint})`);
  if (resolvedBreakfast) parts.push('· Breakfast');

  return {
    canonicalLabel: parts.join(' '),
    tier,
    bed,
    breakfastIncluded: resolvedBreakfast,
    viewHint,
  };
}

export function formatAttributeLabel(attr: string): string {
  return attr
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function formatAccessTypeLabel(accessType?: AccessType): string {
  switch (accessType) {
    case 'skip_the_line':
      return 'Skip-the-Line';
    case 'timed_entry':
      return 'Timed Entry';
    case 'vip_priority':
      return 'VIP Priority';
    case 'summit_access':
      return 'Summit Access';
    case 'marina_boarding':
      return 'Marina Boarding';
    case 'standard_entry':
    default:
      return 'Standard Entry';
  }
}

export function inferSightseeingAccessType(listing: RawSupplierListing): AccessType {
  if (listing.accessType) return listing.accessType;
  const inc = new Set(listing.inclusions ?? []);
  if (inc.has('skip_the_line') || inc.has('skip_line')) return 'skip_the_line';
  if (inc.has('summit_access')) return 'summit_access';
  if (inc.has('vip_access')) return 'vip_priority';
  if (inc.has('boat_ride')) return 'marina_boarding';
  return 'standard_entry';
}

function setOverlap(a: string[], b: string[]): number {
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size === 0 && setB.size === 0) return 1;
  if (setA.size === 0 || setB.size === 0) return 0;
  let common = 0;
  for (const item of setA) {
    if (setB.has(item)) common++;
  }
  const union = setA.size + setB.size - common;
  return union === 0 ? 0 : common / union;
}

function computeSetDiffs(a: string[], b: string[], labelA = 'Listing A', labelB = 'Listing B'): string[] {
  const setA = new Set(a);
  const setB = new Set(b);
  const onlyA = a.filter((x) => !setB.has(x));
  const onlyB = b.filter((x) => !setA.has(x));
  const diffs: string[] = [];
  if (onlyA.length > 0) {
    diffs.push(`${labelA} includes ${onlyA.map(formatAttributeLabel).join(', ')}`);
  }
  if (onlyB.length > 0) {
    diffs.push(`${labelB} includes ${onlyB.map(formatAttributeLabel).join(', ')}`);
  }
  return diffs;
}

export function compareListingsPair(
  a: RawSupplierListing,
  b: RawSupplierListing
): PairwiseMatchResult {
  if (a.category !== b.category) {
    const distanceKm = haversineDistanceKm(a.lat, a.lng, b.lat, b.lng);
    return {
      verdict: 'separate_product',
      verdictLabel: 'Different Category',
      confidencePct: 99,
      shouldMergeOfferGroup: false,
      shouldGroupUnderSameParent: false,
      explanation: `Cannot match a ${a.category} listing with a ${b.category} listing.`,
      breakdown: {
        overallScore: 0,
        entityAnchorSimilarity: 0,
        titleTokenJaccard: 0,
        bigramDice: 0,
        levenshteinSim: 0,
        geoProximityScore: distanceKm <= 1.5 ? 1 : 0,
        distanceKm,
        attributeOverlap: 0,
        sharedTokens: [],
        meaningfulDifferences: ['Category mismatch'],
      },
    };
  }

  const anchorA = a.category === 'hotel' ? (a.hotelBrandAnchor || a.rawTitle) : (a.attractionAnchor || a.rawTitle);
  const anchorB = b.category === 'hotel' ? (b.hotelBrandAnchor || b.rawTitle) : (b.attractionAnchor || b.rawTitle);

  const anchorJaccard = tokenJaccard(anchorA, anchorB);
  const anchorDice = bigramDice(anchorA, anchorB);
  const titleJaccard = tokenJaccard(a.rawTitle, b.rawTitle);
  const titleDice = bigramDice(a.rawTitle, b.rawTitle);
  const levSim = levenshteinSimilarity(anchorA, anchorB);

  const distanceKm = haversineDistanceKm(a.lat, a.lng, b.lat, b.lng);
  const geoProximityScore = Math.max(0, Math.min(1, 1 - distanceKm / 10));

  const tokensA = new Set(tokenize(`${anchorA} ${a.rawTitle}`));
  const tokensB = new Set(tokenize(`${anchorB} ${b.rawTitle}`));
  const sharedTokens = Array.from(tokensA).filter((t) => tokensB.has(t));

  const entityAnchorSimilarity =
    0.4 * Math.max(anchorJaccard, titleJaccard) +
    0.35 * Math.max(anchorDice, titleDice) +
    0.25 * levSim;

  const sameCity = normalizeText(a.city) === normalizeText(b.city);
  const samePhysicalEntity =
    (sameCity && entityAnchorSimilarity >= 0.48 && distanceKm <= 3.5) ||
    (distanceKm <= 0.35 && entityAnchorSimilarity >= 0.35);

  if (!samePhysicalEntity) {
    const overallScore = Number((entityAnchorSimilarity * 0.65 + geoProximityScore * 0.35).toFixed(2));
    return {
      verdict: 'separate_product',
      verdictLabel: 'Separate Physical Entity',
      confidencePct: Math.round((1 - overallScore) * 35 + 62),
      shouldMergeOfferGroup: false,
      shouldGroupUnderSameParent: false,
      explanation: sameCity
        ? 'Insufficient title and anchor overlap to verify the same attraction or property.'
        : `Located in different cities (${a.city} vs ${b.city}, ${Math.round(distanceKm)} km apart).`,
      breakdown: {
        overallScore,
        entityAnchorSimilarity,
        titleTokenJaccard: titleJaccard,
        bigramDice: titleDice,
        levenshteinSim: levSim,
        geoProximityScore,
        distanceKm,
        attributeOverlap: 0,
        sharedTokens,
        meaningfulDifferences: sameCity
          ? ['Different core entity name/brand anchor']
          : [`Different city (${a.city} vs ${b.city})`],
      },
    };
  }

  if (a.category === 'sightseeing') {
    const incA = a.inclusions ?? [];
    const incB = b.inclusions ?? [];
    const attrOverlap = setOverlap(incA, incB);
    const diffs = computeSetDiffs(incA, incB, 'Listing A', 'Listing B');

    const durA = a.durationHours ?? 3;
    const durB = b.durationHours ?? 3;
    if (Math.abs(durA - durB) >= 1.5) {
      diffs.push(`Duration differs (${durA}h vs ${durB}h)`);
    }
    if ((a.groupType ?? 'shared') !== (b.groupType ?? 'shared')) {
      diffs.push(`Group format differs (${a.groupType ?? 'shared'} vs ${b.groupType ?? 'shared'})`);
    }
    const accessA = inferSightseeingAccessType(a);
    const accessB = inferSightseeingAccessType(b);
    if (accessA !== accessB) {
      diffs.push(
        `Access type differs (${formatAccessTypeLabel(accessA)} vs ${formatAccessTypeLabel(accessB)})`
      );
    }

    const overallScore = Number(
      (entityAnchorSimilarity * 0.45 + geoProximityScore * 0.2 + attrOverlap * 0.35).toFixed(2)
    );

    const exactDuplicate =
      attrOverlap >= 0.99 &&
      Math.abs(durA - durB) < 1.5 &&
      (a.groupType ?? 'shared') === (b.groupType ?? 'shared') &&
      accessA === accessB;

    const verdict: MatchVerdict = exactDuplicate ? 'exact_duplicate' : 'package_variant';

    return {
      verdict,
      verdictLabel: exactDuplicate ? 'Exact Package Duplicate' : 'Same Attraction · Different Package',
      confidencePct: Math.min(99, Math.round(74 + overallScore * 25)),
      shouldMergeOfferGroup: exactDuplicate,
      shouldGroupUnderSameParent: true,
      explanation: exactDuplicate
        ? 'Both suppliers sell the same sightseeing attraction with identical inclusions, access type, and duration. Safe to merge into one bookable comparison group.'
        : 'Both listings visit the same attraction, but inclusions, access type, or duration differ meaningfully. Grouped under the same attraction while preserving distinct package tiers.',
      breakdown: {
        overallScore,
        entityAnchorSimilarity,
        titleTokenJaccard: titleJaccard,
        bigramDice: titleDice,
        levenshteinSim: levSim,
        geoProximityScore,
        distanceKm,
        attributeOverlap: attrOverlap,
        sharedTokens,
        meaningfulDifferences: diffs,
      },
    };
  }

  // Hotel comparison
  const sigA = normalizeRoomSignature(
    a.rawRoomName || a.rawTitle,
    a.bedType,
    a.roomTier,
    Boolean(a.breakfastIncluded)
  );
  const sigB = normalizeRoomSignature(
    b.rawRoomName || b.rawTitle,
    b.bedType,
    b.roomTier,
    Boolean(b.breakfastIncluded)
  );

  const roomTokensOverlap = tokenJaccard(a.rawRoomName || '', b.rawRoomName || '');
  const sameTier = sigA.tier === sigB.tier;
  const sameBed = sigA.bed === sigB.bed;
  const sameBreakfast = sigA.breakfastIncluded === sigB.breakfastIncluded;
  const sameView = sigA.viewHint === sigB.viewHint;
  const equivalentRoom = sameTier && sameBed && sameBreakfast && sameView;

  const diffs: string[] = [];
  if (!sameTier) diffs.push(`Room tier differs (${sigA.tier} vs ${sigB.tier})`);
  if (!sameBed) diffs.push(`Bed type differs (${sigA.bed} vs ${sigB.bed})`);
  if (!sameBreakfast) {
    diffs.push(
      sigA.breakfastIncluded ? 'Listing A includes breakfast' : 'Listing B includes breakfast'
    );
  }
  if (!sameView) {
    diffs.push(`View differs (${sigA.viewHint ?? 'Standard'} vs ${sigB.viewHint ?? 'Standard'})`);
  }

  const attrOverlap =
    (sameTier ? 0.45 : 0) +
    (sameBed ? 0.35 : 0) +
    (sameBreakfast ? 0.1 : 0) +
    (sameView ? 0.1 : 0);

  const overallScore = Number(
    (
      entityAnchorSimilarity * 0.4 +
      geoProximityScore * 0.2 +
      Math.max(attrOverlap, roomTokensOverlap * 0.5) * 0.4
    ).toFixed(2)
  );

  const verdict: MatchVerdict = equivalentRoom ? 'equivalent_room' : 'distinct_room_tier';

  return {
    verdict,
    verdictLabel: equivalentRoom ? 'Equivalent Room Match' : 'Same Hotel · Distinct Room Tier',
    confidencePct: Math.min(99, Math.round(76 + overallScore * 22)),
    shouldMergeOfferGroup: equivalentRoom,
    shouldGroupUnderSameParent: true,
    explanation: equivalentRoom
      ? `Same physical hotel and equivalent normalized room signature ("${sigA.canonicalLabel}"). Offers can be compared directly on price, availability, reliability, and cancellation terms.`
      : `Same physical hotel, but room tier or bedding is NOT equivalent ("${sigA.canonicalLabel}" vs "${sigB.canonicalLabel}"). Kept separate to prevent misleading price comparisons.`,
    breakdown: {
      overallScore,
      entityAnchorSimilarity,
      titleTokenJaccard: titleJaccard,
      bigramDice: titleDice,
      levenshteinSim: levSim,
      geoProximityScore,
      distanceKm,
      attributeOverlap: attrOverlap,
      sharedTokens,
      meaningfulDifferences: diffs,
    },
  };
}

function computeListingCompleteness(listing: RawSupplierListing): number {
  let points = 0;
  const maxPoints = 6;
  if (listing.rawTitle.trim().length > 8) points++;
  if (listing.rawDescription.trim().length >= 85) points++;
  if (listing.imageUrl || (listing.imageUrls && listing.imageUrls.length > 0)) points++;
  if (listing.rating > 0 && listing.reviewCount > 0) points++;
  if (listing.category === 'sightseeing') {
    if ((listing.inclusions?.length ?? 0) >= 2) points++;
    if (listing.durationHours && listing.durationHours > 0) points++;
  } else {
    if ((listing.facilities?.length ?? 0) >= 3) points++;
    if (listing.address && listing.roomSizeSqm) points++;
  }
  return Math.round((points / maxPoints) * 100);
}

function buildEnrichedDescription(
  listings: RawSupplierListing[],
  canonicalTitle: string,
  highlights: string[]
): string {
  const sortedByLength = [...listings].sort(
    (a, b) => b.rawDescription.length - a.rawDescription.length
  );
  const primary = sortedByLength[0]?.rawDescription.trim() ?? '';
  const topHighlights = highlights.slice(0, 5).map(formatAttributeLabel).join(', ');
  const city = listings[0]?.city ?? '';

  if (!primary) {
    return `${canonicalTitle} in ${city}, consolidated across ${listings.length} verified supplier feeds with ${topHighlights}.`;
  }

  const hasHighlightsMentioned = topHighlights.length > 0;
  const suffix = hasHighlightsMentioned
    ? ` Verified across ${listings.length} supplier feeds with consolidated highlights: ${topHighlights}.`
    : '';

  return primary.endsWith('.') ? `${primary}${suffix}` : `${primary}.${suffix}`;
}

function deriveCanonicalClusterTitle(listings: RawSupplierListing[]): string {
  const first = listings[0];
  if (first.category === 'hotel') {
    return first.hotelBrandAnchor || first.rawTitle;
  }
  const anchor = first.attractionAnchor;
  if (anchor) return anchor;
  return first.rawTitle;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : sorted[mid];
}

function buildGroupComparisonFacets(
  category: 'sightseeing' | 'hotel',
  listings: RawSupplierListing[],
  offers: ResolvedOffer[],
  roomSig?: RoomSignature
): VariantComparisonFacets {
  const totalAvailability = listings.reduce((sum, l) => sum + l.availabilityCount, 0);
  const bestFlexOffer = [...offers].sort(
    (a, b) =>
      (CANCELLATION_SCORES[b.listing.cancellationPolicy] ?? 0) -
      (CANCELLATION_SCORES[a.listing.cancellationPolicy] ?? 0)
  )[0];
  const bestPaymentOffer = [...offers].sort(
    (a, b) =>
      (PAYMENT_SCORES[b.listing.paymentTerms] ?? 0) -
      (PAYMENT_SCORES[a.listing.paymentTerms] ?? 0)
  )[0];

  const bestCancellation = bestFlexOffer
    ? formatCancellationLabel(bestFlexOffer.listing.cancellationPolicy)
    : 'Standard policy';
  const paymentTerms = bestPaymentOffer
    ? formatPaymentLabel(bestPaymentOffer.listing.paymentTerms)
    : 'Standard prepay';

  if (category === 'sightseeing') {
    const allInc = new Set(listings.flatMap((l) => l.inclusions ?? []));
    const hasTransfer = Array.from(allInc).some(
      (i) => i.includes('transfer') || i.includes('transport') || i.includes('shuttle')
    );
    const mealItems = Array.from(allInc).filter(
      (i) =>
        i.includes('lunch') ||
        i.includes('dinner') ||
        i.includes('breakfast') ||
        i.includes('tea') ||
        i.includes('meal')
    );
    const accessType = inferSightseeingAccessType(listings[0]);
    const activityOption =
      listings.find((l) => Boolean(l.activityOption))?.activityOption ??
      `${formatAttributeLabel(listings[0].groupType ?? 'shared')} Experience`;
    const durationHours = listings[0].durationHours ?? 3;

    return {
      transfers: hasTransfer ? 'Hotel Pickup / Transfer' : 'Meet at Venue',
      meals: mealItems.length > 0 ? mealItems.map(formatAttributeLabel).join(', ') : 'None included',
      accessOrView: formatAccessTypeLabel(accessType),
      activityOrBed: activityOption,
      durationOrSize: `${durationHours}h · ${formatAttributeLabel(listings[0].groupType ?? 'shared')}`,
      bestCancellation,
      paymentTerms,
      totalAvailability,
    };
  }

  const allFacilities = new Set(listings.flatMap((l) => l.facilities ?? []));
  const hasShuttle = Array.from(allFacilities).some(
    (f) => f.includes('transfer') || f.includes('shuttle')
  );
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const bedLabel = roomSig ? `${cap(roomSig.tier)} · ${cap(roomSig.bed)} Bed` : 'Double Bed';
  const size = listings.find((l) => l.roomSizeSqm)?.roomSizeSqm;

  return {
    transfers: hasShuttle ? 'Airport Transfer / Shuttle' : 'Self-transfer',
    meals: roomSig?.breakfastIncluded ? 'Breakfast Included' : 'Room Only',
    accessOrView: roomSig?.viewHint ?? 'City / Courtyard',
    activityOrBed: bedLabel,
    durationOrSize: size ? `${size} m²` : 'Standard size',
    bestCancellation,
    paymentTerms,
    totalAvailability,
  };
}

function consolidateClusterMedia(
  listings: RawSupplierListing[],
  suppliers: Record<string, SupplierProfile>,
  canonicalTitle: string
): {
  mergedImages: EnrichedMediaItem[];
  rawMediaCoveragePct: number;
  canonicalMediaCoveragePct: number;
  mediaFeedAudit: MediaFeedAuditRow[];
} {
  const imageMap = new Map<string, Set<string>>();
  const imageOccurrenceCount = new Map<string, number>();
  const mediaFeedAudit: MediaFeedAuditRow[] = [];
  let feedsWithMedia = 0;

  for (const listing of listings) {
    const supplierName = suppliers[listing.supplierId]?.name ?? listing.supplierId;
    const urls = Array.from(
      new Set([
        ...(listing.imageUrl ? [listing.imageUrl] : []),
        ...(listing.imageUrls ?? []),
      ].filter(Boolean))
    );

    if (urls.length === 0) {
      mediaFeedAudit.push({
        listingId: listing.id,
        supplierId: listing.supplierId,
        supplierName,
        rawTitle: listing.rawTitle,
        rawImageCount: 0,
        status: 'missing_media',
      });
      continue;
    }

    feedsWithMedia++;
    let hasNewPrimary = false;
    for (const url of urls) {
      const existingSuppliers = imageMap.get(url);
      if (!existingSuppliers) {
        imageMap.set(url, new Set([supplierName]));
        imageOccurrenceCount.set(url, 1);
        hasNewPrimary = true;
      } else {
        existingSuppliers.add(supplierName);
        imageOccurrenceCount.set(url, (imageOccurrenceCount.get(url) ?? 1) + 1);
      }
    }

    mediaFeedAudit.push({
      listingId: listing.id,
      supplierId: listing.supplierId,
      supplierName,
      rawTitle: listing.rawTitle,
      rawImageCount: urls.length,
      status: hasNewPrimary ? 'primary_source' : 'deduplicated_copy',
    });
  }

  const mergedImages: EnrichedMediaItem[] = Array.from(imageMap.entries()).map(
    ([url, contributorSet], index) => {
      const contributors = Array.from(contributorSet);
      const totalOccurrences = imageOccurrenceCount.get(url) ?? 1;
      return {
        url,
        caption:
          index === 0
            ? `${canonicalTitle} — Primary Verified View`
            : `${canonicalTitle} — Gallery Angle ${index + 1}`,
        contributedBySuppliers: contributors,
        deduplicatedCount: Math.max(0, totalOccurrences - 1),
      };
    }
  );

  const rawMediaCoveragePct =
    listings.length > 0 ? Math.round((feedsWithMedia / listings.length) * 100) : 0;
  const canonicalMediaCoveragePct = mergedImages.length > 0 ? 100 : 0;

  return {
    mergedImages,
    rawMediaCoveragePct,
    canonicalMediaCoveragePct,
    mediaFeedAudit,
  };
}

export function resolveCatalog(
  listings: RawSupplierListing[],
  suppliers: Record<string, SupplierProfile>,
  weights: OptimizationWeights
): CanonicalProductCluster[] {
  // Step 1: Cluster raw listings into physical product entities (Parent Clusters)
  const rawClusters: RawSupplierListing[][] = [];

  for (const listing of listings) {
    let matchedCluster: RawSupplierListing[] | null = null;
    for (const group of rawClusters) {
      const representative = group[0];
      const pairResult = compareListingsPair(representative, listing);
      if (pairResult.shouldGroupUnderSameParent) {
        matchedCluster = group;
        break;
      }
    }
    if (matchedCluster) {
      matchedCluster.push(listing);
    } else {
      rawClusters.push([listing]);
    }
  }

  // Step 2: Within each parent cluster, partition into equivalence groups & score offers
  const canonicalClusters: CanonicalProductCluster[] = rawClusters.map((groupListings, idx) => {
    const category = groupListings[0].category;
    const canonicalTitle = deriveCanonicalClusterTitle(groupListings);
    const city = groupListings[0].city;
    const country = groupListings[0].country;
    const lat =
      groupListings.reduce((acc, l) => acc + l.lat, 0) / groupListings.length;
    const lng =
      groupListings.reduce((acc, l) => acc + l.lng, 0) / groupListings.length;

    const eqBuckets = new Map<
      string,
      {
        label: string;
        signatureSummary: string;
        attributes: string[];
        listings: RawSupplierListing[];
        roomSig?: RoomSignature;
      }
    >();

    for (const item of groupListings) {
      if (category === 'sightseeing') {
        const sortedInc = [...(item.inclusions ?? [])].sort();
        const durBucket = item.durationHours
          ? `${Math.round(item.durationHours * 2) / 2}h`
          : 'standard';
        const groupType = item.groupType ?? 'shared';
        const accessType = inferSightseeingAccessType(item);
        const key = `${sortedInc.join('|')}__${groupType}__${durBucket}__${accessType}`;
        const existing = eqBuckets.get(key);
        if (existing) {
          existing.listings.push(item);
        } else {
          const formattedInclusions = sortedInc.map(formatAttributeLabel);
          const label =
            formattedInclusions.length > 0
              ? formattedInclusions.join(' + ')
              : 'Standard Admission';
          eqBuckets.set(key, {
            label,
            signatureSummary: `${durBucket} · ${formatAttributeLabel(groupType)} · ${formatAccessTypeLabel(accessType)}`,
            attributes: sortedInc,
            listings: [item],
          });
        }
      } else {
        const sig = normalizeRoomSignature(
          item.rawRoomName || item.rawTitle,
          item.bedType,
          item.roomTier,
          Boolean(item.breakfastIncluded)
        );
        const key = `${sig.tier}__${sig.bed}__${sig.breakfastIncluded ? 'bf' : 'ro'}__${sig.viewHint ?? 'std'}`;
        const existing = eqBuckets.get(key);
        if (existing) {
          existing.listings.push(item);
        } else {
          const attrs = [
            `${sig.tier}_tier`,
            `${sig.bed}_bed`,
            ...(sig.breakfastIncluded ? ['breakfast_included'] : []),
            ...(sig.viewHint ? [sig.viewHint.toLowerCase().replace(' ', '_')] : []),
          ];
          eqBuckets.set(key, {
            label: sig.canonicalLabel,
            signatureSummary: item.roomSizeSqm
              ? `${item.roomSizeSqm} m² · ${sig.breakfastIncluded ? 'Breakfast Included' : 'Room Only'}`
              : sig.breakfastIncluded
                ? 'Breakfast Included'
                : 'Room Only',
            attributes: attrs,
            listings: [item],
            roomSig: sig,
          });
        }
      }
    }

    const clusterMedianPrice = median(groupListings.map((l) => l.priceInr));
    const mergedHighlights = Array.from(
      new Set(
        groupListings.flatMap((l) =>
          category === 'sightseeing' ? (l.inclusions ?? []) : (l.facilities ?? [])
        )
      )
    );

    const equivalenceGroups: EquivalenceGroup[] = [];
    const allScoredOffers: ResolvedOffer[] = [];

    for (const [key, bucket] of eqBuckets.entries()) {
      const bucketMedian = median(bucket.listings.map((l) => l.priceInr));
      const scoredInBucket: ResolvedOffer[] = bucket.listings.map((listing) => {
        const supplier = suppliers[listing.supplierId] ?? {
          id: listing.supplierId,
          name: listing.supplierId,
          shortCode: listing.supplierId.slice(0, 4).toUpperCase(),
          confirmationRate: 0.92,
          cancellationBySupplierRate: 0.03,
          disputeRate: 0.02,
          avgResponseMs: 650,
          instantConfirmRatio: 0.85,
          tierLabel: 'Partner',
        };
        const breakdown = scoreOffer(listing, groupListings, supplier, weights);
        return {
          listing,
          supplier,
          normalizedTitle: normalizeText(listing.rawTitle),
          equivalenceKey: key,
          equivalenceLabel: bucket.label,
          roomSignature: bucket.roomSig,
          scoreBreakdown: breakdown,
          isRecommendedInGroup: false,
          isBestInCluster: false,
          savingsVsMedianInr: Math.max(0, bucketMedian - listing.priceInr),
          recommendationReason: '',
        };
      });

      scoredInBucket.sort(
        (a, b) => b.scoreBreakdown.totalScore - a.scoreBreakdown.totalScore
      );

      if (scoredInBucket.length > 0) {
        const top = scoredInBucket[0];
        top.isRecommendedInGroup = true;
        top.recommendationReason = buildOfferReason(top, scoredInBucket, clusterMedianPrice);
      }

      allScoredOffers.push(...scoredInBucket);

      const lowestPriceInr = Math.min(...scoredInBucket.map((o) => o.listing.priceInr));
      const comparisonFacets = buildGroupComparisonFacets(
        category,
        bucket.listings,
        scoredInBucket,
        bucket.roomSig
      );
      const stableSlug = `${category}-${normalizeText(canonicalTitle).replace(/\s+/g, '-')}-${normalizeText(city).replace(/\s+/g, '-')}`;

      equivalenceGroups.push({
        id: `${stableSlug}-${key}`,
        label: bucket.label,
        category,
        signatureSummary: bucket.signatureSummary,
        inclusionsOrFacilities: bucket.attributes,
        distinctiveAttributes: bucket.attributes.map(formatAttributeLabel),
        comparisonFacets,
        offers: scoredInBucket,
        bestOffer: scoredInBucket[0],
        lowestPriceInr,
        medianPriceInr: bucketMedian,
        duplicateCount: Math.max(0, scoredInBucket.length - 1),
      });
    }

    // Sort equivalence groups by bestOffer score descending
    equivalenceGroups.sort(
      (a, b) => b.bestOffer.scoreBreakdown.totalScore - a.bestOffer.scoreBreakdown.totalScore
    );

    allScoredOffers.sort(
      (a, b) => b.scoreBreakdown.totalScore - a.scoreBreakdown.totalScore
    );
    const bestOffer = allScoredOffers[0];
    if (bestOffer) {
      bestOffer.isBestInCluster = true;
      if (!bestOffer.recommendationReason) {
        bestOffer.recommendationReason = buildOfferReason(
          bestOffer,
          allScoredOffers,
          clusterMedianPrice
        );
      }
    }

    const totalReviews = groupListings.reduce((acc, l) => acc + l.reviewCount, 0);
    const weightedRating =
      totalReviews > 0
        ? Number(
            (
              groupListings.reduce((acc, l) => acc + l.rating * l.reviewCount, 0) /
              totalReviews
            ).toFixed(2)
          )
        : Number(
            (
              groupListings.reduce((acc, l) => acc + l.rating, 0) /
              groupListings.length
            ).toFixed(2)
          );

    const mediaSummary = consolidateClusterMedia(
      groupListings,
      suppliers,
      canonicalTitle
    );
    const imageUrl = mediaSummary.mergedImages[0]?.url ?? '';
    const addressOrDistrict =
      groupListings.find((l) => Boolean(l.address))?.address ?? `${city}, ${country}`;
    const starRating = groupListings.find((l) => l.starRating)?.starRating;

    const rawCompletenessAvgPct = Math.round(
      groupListings.reduce((acc, l) => acc + computeListingCompleteness(l), 0) /
        groupListings.length
    );
    const canonicalCompletenessPct = Math.min(
      100,
      Math.max(
        rawCompletenessAvgPct,
        Math.round(
          (imageUrl ? 20 : 0) +
            (mergedHighlights.length >= 3 ? 25 : mergedHighlights.length * 8) +
            (totalReviews > 0 ? 20 : 0) +
            (addressOrDistrict ? 15 : 0) +
            20
        )
      )
    );

    const lowestPriceInr = Math.min(...groupListings.map((l) => l.priceInr));
    const highestPriceInr = Math.max(...groupListings.map((l) => l.priceInr));
    const priceSpreadPct =
      highestPriceInr > 0
        ? Math.round(((highestPriceInr - lowestPriceInr) / highestPriceInr) * 100)
        : 0;

    const duplicateCount = equivalenceGroups.reduce(
      (acc, g) => acc + g.duplicateCount,
      0
    );

    const discoverabilityTags = Array.from(
      new Set([
        ...tokenize(canonicalTitle).map(formatAttributeLabel),
        ...tokenize(addressOrDistrict).map(formatAttributeLabel),
        ...mergedHighlights.map(formatAttributeLabel),
        ...equivalenceGroups.map((g) => g.label),
        ...groupListings.map((l) =>
          l.category === 'sightseeing'
            ? formatAccessTypeLabel(inferSightseeingAccessType(l))
            : l.breakfastIncluded
              ? 'Breakfast Included'
              : 'Room Only'
        ),
        ...(groupListings.some((l) => l.cancellationPolicy.startsWith('free'))
          ? ['Free Cancellation']
          : []),
        ...(groupListings.some((l) => l.paymentTerms === 'pay_at_property')
          ? ['Pay At Property']
          : []),
      ])
    );

    const priceCompetitivenessScore = bestOffer
      ? bestOffer.scoreBreakdown.priceScore
      : 80;
    const reliabilityScore = bestOffer
      ? bestOffer.scoreBreakdown.reliabilityScore
      : 85;
    const flexScore = bestOffer
      ? bestOffer.scoreBreakdown.flexibilityScore
      : 75;
    const instantRatio = bestOffer
      ? Math.round(bestOffer.supplier.instantConfirmRatio * 100)
      : 85;
    const conversionReadinessScore = Math.min(
      99,
      Math.round(
        flexScore * 0.35 +
          priceCompetitivenessScore * 0.25 +
          canonicalCompletenessPct * 0.2 +
          instantRatio * 0.2
      )
    );
    const discoverabilityScore = Math.min(
      100,
      Math.round(
        canonicalCompletenessPct * 0.55 +
          (imageUrl ? 20 : 0) +
          Math.min(25, discoverabilityTags.length * 2)
      )
    );
    const estimatedConversionUpliftPct = Math.max(
      4,
      Math.round(
        (conversionReadinessScore - 60) * 0.35 +
          Math.max(0, canonicalCompletenessPct - rawCompletenessAvgPct) * 0.35 +
          priceSpreadPct * 0.15
      )
    );

    const rankingDrivers: RankingDrivers = {
      priceCompetitivenessScore,
      conversionReadinessScore,
      discoverabilityScore,
      reliabilityScore,
      contentQualityScore: canonicalCompletenessPct,
      estimatedConversionUpliftPct,
    };

    const stableClusterId = `cluster-${category}-${normalizeText(canonicalTitle).replace(/\s+/g, '-')}-${normalizeText(city).replace(/\s+/g, '-')}`;

    const clusterBase: CanonicalProductCluster = {
      id: stableClusterId,
      category,
      canonicalTitle,
      city,
      country,
      lat,
      lng,
      addressOrDistrict,
      imageUrl,
      mergedImages: mediaSummary.mergedImages,
      rawMediaCoveragePct: mediaSummary.rawMediaCoveragePct,
      canonicalMediaCoveragePct: mediaSummary.canonicalMediaCoveragePct,
      mediaFeedAudit: mediaSummary.mediaFeedAudit,
      rating: weightedRating,
      totalReviews,
      starRating,
      enrichedDescription: buildEnrichedDescription(
        groupListings,
        canonicalTitle,
        mergedHighlights
      ),
      mergedHighlights,
      discoverabilityTags,
      rawCompletenessAvgPct,
      canonicalCompletenessPct,
      completenessGainPct: Math.max(0, canonicalCompletenessPct - rawCompletenessAvgPct),
      equivalenceGroups,
      allOffers: allScoredOffers,
      bestOffer,
      clusterRankScore: 0,
      rankingDrivers,
      duplicateCount,
      variantCount: equivalenceGroups.length,
      lowestPriceInr,
      highestPriceInr,
      priceSpreadPct,
    };

    clusterBase.clusterRankScore = computeClusterRankScore(clusterBase, weights);
    return clusterBase;
  });

  canonicalClusters.sort((a, b) => b.clusterRankScore - a.clusterRankScore);
  return canonicalClusters;
}

function buildOfferReason(
  winner: ResolvedOffer,
  peers: ResolvedOffer[],
  clusterMedianPrice: number
): string {
  const parts: string[] = [];
  const cheapest = Math.min(...peers.map((p) => p.listing.priceInr));
  if (winner.listing.priceInr <= cheapest) {
    parts.push(`Lowest price in group (₹${winner.listing.priceInr.toLocaleString('en-IN')})`);
  } else if (winner.listing.priceInr <= clusterMedianPrice) {
    parts.push(`Competitive rate (₹${winner.listing.priceInr.toLocaleString('en-IN')})`);
  } else {
    parts.push(`Higher value option (₹${winner.listing.priceInr.toLocaleString('en-IN')})`);
  }

  parts.push(`${Math.round(winner.supplier.confirmationRate * 100)}% confirmation rate`);

  if (
    winner.listing.cancellationPolicy === 'free_48h' ||
    winner.listing.cancellationPolicy === 'free_7d' ||
    winner.listing.cancellationPolicy === 'free_24h'
  ) {
    parts.push('free cancellation');
  }

  if (winner.listing.paymentTerms === 'pay_at_property') {
    parts.push('pay at property');
  }

  return parts.join(' · ');
}
