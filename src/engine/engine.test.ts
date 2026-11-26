import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareListingsPair,
  normalizeRoomSignature,
  normalizeText,
  resolveCatalog,
} from './entityResolution';
import {
  DEFAULT_WEIGHTS,
  WEIGHT_PRESETS,
  filterAndRankClusters,
  filterListingsBySuppliers,
  sortOffersInGroup,
} from './optimizer';
import {
  buildClusterPricingTrends,
  generateDeterministicPriceHistory,
} from './pricingTrends';
import { buildCatalogContextSummary } from './chatContext';
import {
  buildChatSystemInstruction,
  sanitizeChatHistory,
  selectChatModel,
} from '../../server/geminiChat';
import { INITIAL_RAW_LISTINGS, SUPPLIERS } from './seedData';

test('normalizeText expands abbreviations and removes marketing noise', () => {
  const cleaned = normalizeText(
    'The BEST Paris Tours 2025 - Eiffel & Seine FREE Cancellation'
  );
  assert.equal(cleaned, 'paris tour eiffel seine');

  assert.equal(normalizeText('Dlx Double Rm'), 'deluxe double room');
  assert.equal(normalizeText('Double Deluxe'), 'double deluxe');
});

test('normalizeRoomSignature equates Deluxe Double Room and Double Deluxe while separating Premium King Room', () => {
  const sigA = normalizeRoomSignature('Deluxe Double Room', 'double', 'deluxe', false);
  const sigB = normalizeRoomSignature('Double Deluxe', 'double', 'deluxe', false);
  const sigD = normalizeRoomSignature('Dlx Double Rm');
  const sigC = normalizeRoomSignature('Premium King Room', 'king', 'premium', true);

  assert.equal(sigA.canonicalLabel, sigB.canonicalLabel);
  assert.equal(sigA.canonicalLabel, sigD.canonicalLabel);
  assert.notEqual(sigA.canonicalLabel, sigC.canonicalLabel);
  assert.equal(sigC.tier, 'premium');
  assert.equal(sigC.bed, 'king');
});

test('resolveCatalog merges exact sightseeing duplicates while preserving inclusion differences', () => {
  const clusters = resolveCatalog(INITIAL_RAW_LISTINGS, SUPPLIERS, DEFAULT_WEIGHTS);
  const tajCluster = clusters.find((c) =>
    c.canonicalTitle.toLowerCase().includes('taj mahal')
  );
  assert.ok(tajCluster, 'Taj Mahal cluster must exist');

  // 4 raw offers: 2 exact duplicates (Entry+Guide), 1 with Lunch, 1 with Hotel Transfer + Skip Line -> 3 variants, 1 duplicate merged
  assert.equal(tajCluster.allOffers.length, 4);
  assert.equal(tajCluster.variantCount, 3);
  assert.equal(tajCluster.duplicateCount, 1);

  const entryGuideGroup = tajCluster.equivalenceGroups.find(
    (g) => g.offers.length === 2
  );
  assert.ok(entryGuideGroup, 'Entry + Guide duplicates should be grouped together');
});

test('resolveCatalog groups equivalent hotel rooms and separates distinct room tiers', () => {
  const clusters = resolveCatalog(INITIAL_RAW_LISTINGS, SUPPLIERS, DEFAULT_WEIGHTS);
  const londonCluster = clusters.find((c) =>
    c.canonicalTitle.toLowerCase().includes('travelodge london')
  );
  assert.ok(londonCluster, 'Travelodge London cluster must exist');

  // 4 raw offers: 3 Deluxe Double (A, B, D) + 1 Premium King (C) -> 2 room tier groups, 2 duplicates
  assert.equal(londonCluster.allOffers.length, 4);
  assert.equal(londonCluster.variantCount, 2);
  assert.equal(londonCluster.duplicateCount, 2);

  const deluxeGroup = londonCluster.equivalenceGroups.find((g) =>
    g.label.includes('Deluxe Double')
  );
  assert.ok(deluxeGroup);
  assert.equal(deluxeGroup.offers.length, 3);

  // Under Balanced weights, Supplier B (₹3,800 + 97.8% reliability + free 48h cancel + pay at property) beats A (₹4,000 non-refundable)
  assert.equal(deluxeGroup.bestOffer.supplier.id, 'SUP-B');
});

test('optimization weights dynamically shift recommended offer in Taj Mahal Entry+Guide group', () => {
  const lowestPriceClusters = resolveCatalog(
    INITIAL_RAW_LISTINGS,
    SUPPLIERS,
    WEIGHT_PRESETS.lowest_price.weights
  );
  const tajPriceFirst = lowestPriceClusters.find((c) =>
    c.canonicalTitle.toLowerCase().includes('taj mahal')
  )!;
  const entryGroupPriceFirst = tajPriceFirst.equivalenceGroups.find(
    (g) => g.offers.length === 2
  )!;
  assert.equal(entryGroupPriceFirst.bestOffer.supplier.id, 'SUP-A'); // ₹1,000 cheapest wins under price-first

  const reliableClusters = resolveCatalog(
    INITIAL_RAW_LISTINGS,
    SUPPLIERS,
    WEIGHT_PRESETS.reliability.weights
  );
  const tajReliable = reliableClusters.find((c) =>
    c.canonicalTitle.toLowerCase().includes('taj mahal')
  )!;
  const entryGroupReliable = tajReliable.equivalenceGroups.find(
    (g) => g.offers.length === 2
  )!;
  assert.equal(entryGroupReliable.bestOffer.supplier.id, 'SUP-D'); // ₹1,080 with 95.4% reliability & free 24h wins over ₹1,000 partial refund
});

test('compareListingsPair accurately distinguishes exact duplicate, package variant, equivalent room, and distinct room tier', () => {
  const byId = Object.fromEntries(INITIAL_RAW_LISTINGS.map((l) => [l.id, l]));

  const exactTour = compareListingsPair(byId['TM-A'], byId['TM-D']);
  assert.equal(exactTour.verdict, 'exact_duplicate');
  assert.equal(exactTour.shouldMergeOfferGroup, true);

  const variantTour = compareListingsPair(byId['TM-A'], byId['TM-B']);
  assert.equal(variantTour.verdict, 'package_variant');
  assert.equal(variantTour.shouldGroupUnderSameParent, true);
  assert.equal(variantTour.shouldMergeOfferGroup, false);

  const equivRoom = compareListingsPair(byId['LDN-A'], byId['LDN-B']);
  assert.equal(equivRoom.verdict, 'equivalent_room');
  assert.equal(equivRoom.shouldMergeOfferGroup, true);

  const diffRoom = compareListingsPair(byId['LDN-A'], byId['LDN-C']);
  assert.equal(diffRoom.verdict, 'distinct_room_tier');
  assert.equal(diffRoom.shouldGroupUnderSameParent, true);
  assert.equal(diffRoom.shouldMergeOfferGroup, false);

  const diffProduct = compareListingsPair(byId['TM-A'], byId['PAR-B']);
  assert.equal(diffProduct.verdict, 'separate_product');
  assert.equal(diffProduct.shouldGroupUnderSameParent, false);
});

test('inventory enrichment improves canonical completeness over raw supplier average', () => {
  const clusters = resolveCatalog(INITIAL_RAW_LISTINGS, SUPPLIERS, DEFAULT_WEIGHTS);
  for (const cluster of clusters) {
    assert.ok(
      cluster.canonicalCompletenessPct >= cluster.rawCompletenessAvgPct,
      `${cluster.canonicalTitle} canonical completeness should be >= raw average`
    );
  }
});

test('filterAndRankClusters filters by search query and category', () => {
  const clusters = resolveCatalog(INITIAL_RAW_LISTINGS, SUPPLIERS, DEFAULT_WEIGHTS);
  const hotelsOnly = filterAndRankClusters(clusters, '', 'hotel');
  assert.equal(hotelsOnly.every((c) => c.category === 'hotel'), true);
  assert.equal(hotelsOnly.length, 2);

  const londonSearch = filterAndRankClusters(clusters, 'Tower Bridge', 'all');
  assert.equal(londonSearch.length, 1);
  assert.ok(londonSearch[0].canonicalTitle.includes('Travelodge'));
});

test('buildClusterPricingTrends produces 30-day series anchored to current offer prices', () => {
  const clusters = resolveCatalog(INITIAL_RAW_LISTINGS, SUPPLIERS, DEFAULT_WEIGHTS);
  const tajCluster = clusters.find((c) =>
    c.canonicalTitle.toLowerCase().includes('taj mahal')
  )!;

  const trends = buildClusterPricingTrends(tajCluster);
  assert.equal(trends.dates.length, 30);
  assert.equal(trends.series.length, tajCluster.allOffers.length);

  for (const s of trends.series) {
    assert.equal(s.points.length, 30);
    assert.equal(s.points[29].priceInr, s.currentPriceInr);
    assert.ok(s.min30dInr <= s.avg30dInr && s.avg30dInr <= s.max30dInr);
  }

  assert.ok(trends.clusterMin30dInr <= trends.clusterAvg30dInr);
  assert.ok(trends.clusterAvg30dInr <= trends.clusterMax30dInr);
});

test('generateDeterministicPriceHistory is deterministic and ends at exact target price', () => {
  const hist1 = generateDeterministicPriceHistory('test-offer-1', 3650);
  const hist2 = generateDeterministicPriceHistory('test-offer-1', 3650);

  assert.equal(hist1.length, 30);
  assert.deepEqual(hist1, hist2);
  assert.equal(hist1[29].priceInr, 3650);
});

test('selectChatModel, buildChatSystemInstruction, and sanitizeChatHistory work accurately', () => {
  assert.equal(selectChatModel('standard'), 'gemini-4-hydrogen');
  assert.equal(selectChatModel('fast'), 'gemini-3.1-flash-lite');

  const clusters = resolveCatalog(INITIAL_RAW_LISTINGS, SUPPLIERS, DEFAULT_WEIGHTS);
  const context = buildCatalogContextSummary(clusters, clusters[0]);
  assert.ok(context.includes('Focused Product:'));

  const instruction = buildChatSystemInstruction('pricing_strategist', context);
  assert.ok(instruction.includes('Pricing & Conversion Strategist'));
  assert.ok(instruction.includes('Focused Product:'));

  const sanitized = sanitizeChatHistory([
    { role: 'user', text: '  Hello  ' },
    { role: 'model', text: '' },
    { role: 'model', text: 'Hi there!' },
  ]);
  assert.equal(sanitized.length, 2);
  assert.equal(sanitized[0].role, 'user');
  assert.equal(sanitized[0].parts?.[0]?.text, 'Hello');
  assert.equal(sanitized[1].role, 'model');
});

test('filterListingsBySuppliers toggles supplier visibility and updates resolved cluster offers', () => {
  const withoutMeridian = filterListingsBySuppliers(INITIAL_RAW_LISTINGS, [
    'SUP-A',
    'SUP-C',
    'SUP-D',
  ]);
  assert.equal(
    withoutMeridian.some((l) => l.supplierId === 'SUP-B'),
    false
  );
  assert.ok(withoutMeridian.length < INITIAL_RAW_LISTINGS.length);

  const filteredClusters = resolveCatalog(withoutMeridian, SUPPLIERS, DEFAULT_WEIGHTS);
  const londonCluster = filteredClusters.find((c) =>
    c.canonicalTitle.toLowerCase().includes('travelodge london')
  )!;
  assert.equal(londonCluster.allOffers.length, 3);
  assert.equal(
    londonCluster.allOffers.some((o) => o.supplier.id === 'SUP-B'),
    false
  );
  // Without Meridian (SUP-B), Deluxe Double group shrinks from 3 to 2 offers and SUP-D becomes bestOffer
  const deluxeGroup = londonCluster.equivalenceGroups.find((g) =>
    g.label.includes('Deluxe Double')
  )!;
  assert.equal(deluxeGroup.offers.length, 2);
  assert.equal(deluxeGroup.bestOffer.supplier.id, 'SUP-D');

  const noneSelected = filterListingsBySuppliers(INITIAL_RAW_LISTINGS, []);
  assert.equal(noneSelected.length, 0);
});

test('sightseeing listings with different accessType are not falsely merged as exact duplicates', () => {
  const byId = Object.fromEntries(INITIAL_RAW_LISTINGS.map((l) => [l.id, l]));
  const base = byId['TM-A'];
  const skipLineClone = {
    ...base,
    id: 'TM-A-SKIP',
    supplierId: 'SUP-C',
    accessType: 'skip_the_line' as const,
  };

  const pair = compareListingsPair(base, skipLineClone);
  assert.equal(pair.verdict, 'package_variant');
  assert.equal(pair.shouldMergeOfferGroup, false);
  assert.equal(pair.shouldGroupUnderSameParent, true);
  assert.ok(pair.breakdown.meaningfulDifferences.some((d) => d.includes('Access type differs')));
});

test('resolveCatalog consolidates media across suppliers, fills missing images, and computes rankingDrivers', () => {
  const clusters = resolveCatalog(INITIAL_RAW_LISTINGS, SUPPLIERS, DEFAULT_WEIGHTS);
  const taj = clusters.find((c) => c.canonicalTitle.toLowerCase().includes('taj mahal'))!;

  assert.ok(taj.rawMediaCoveragePct < 100);
  assert.equal(taj.canonicalMediaCoveragePct, 100);
  assert.equal(taj.mergedImages.length, 1);
  assert.ok(taj.mergedImages[0].deduplicatedCount >= 1);
  assert.ok(taj.mediaFeedAudit.some((r) => r.status === 'missing_media'));
  assert.ok(taj.rankingDrivers.conversionReadinessScore > 50);
  assert.ok(taj.rankingDrivers.discoverabilityScore > 50);
  assert.ok(taj.rankingDrivers.estimatedConversionUpliftPct >= 4);

  const transferGroup = taj.equivalenceGroups.find((g) =>
    g.comparisonFacets.transfers.includes('Hotel Pickup')
  );
  assert.ok(transferGroup);
  assert.equal(transferGroup.comparisonFacets.accessOrView, 'Skip-the-Line');
});

test('discoverability synonym search and sortOffersInGroup work across price, availability, reliability, and flexibility', () => {
  const clusters = resolveCatalog(INITIAL_RAW_LISTINGS, SUPPLIERS, DEFAULT_WEIGHTS);

  // Synonym query "dlx dbl" should discover London Deluxe Double Room
  const dlxMatches = filterAndRankClusters(clusters, 'dlx dbl', 'hotel');
  assert.ok(dlxMatches.some((c) => c.canonicalTitle.includes('Travelodge')));

  const london = clusters.find((c) => c.canonicalTitle.includes('Travelodge'))!;
  const deluxeOffers = london.equivalenceGroups.find((g) =>
    g.label.includes('Deluxe Double')
  )!.offers;

  const byPrice = sortOffersInGroup(deluxeOffers, 'lowest_price');
  assert.ok(byPrice[0].listing.priceInr <= byPrice[1].listing.priceInr);

  const byAvail = sortOffersInGroup(deluxeOffers, 'highest_availability');
  assert.ok(byAvail[0].listing.availabilityCount >= byAvail[1].listing.availabilityCount);

  const byRel = sortOffersInGroup(deluxeOffers, 'highest_reliability');
  assert.ok(byRel[0].supplier.confirmationRate >= byRel[1].supplier.confirmationRate);

  const byFlex = sortOffersInGroup(deluxeOffers, 'most_flexible');
  assert.ok(byFlex[0].scoreBreakdown.flexibilityScore >= byFlex[1].scoreBreakdown.flexibilityScore);
});

test('cluster IDs remain stable across supplier filtering and room signature detects breakfast and Londres alias', () => {
  assert.equal(normalizeText('Travelodge Londres'), 'travelodge london');

  const sigWithBreakfast = normalizeRoomSignature('Deluxe Double Room with Breakfast');
  assert.equal(sigWithBreakfast.breakfastIncluded, true);
  assert.ok(sigWithBreakfast.canonicalLabel.includes('Breakfast'));

  const fullClusters = resolveCatalog(INITIAL_RAW_LISTINGS, SUPPLIERS, DEFAULT_WEIGHTS);
  const fullLondon = fullClusters.find((c) => c.canonicalTitle.includes('Travelodge'))!;

  const filteredClusters = resolveCatalog(
    filterListingsBySuppliers(INITIAL_RAW_LISTINGS, ['SUP-B', 'SUP-C', 'SUP-D']),
    SUPPLIERS,
    DEFAULT_WEIGHTS
  );
  const filteredLondon = filteredClusters.find((c) => c.canonicalTitle.includes('Travelodge'))!;
  assert.equal(filteredLondon.id, fullLondon.id);
});



