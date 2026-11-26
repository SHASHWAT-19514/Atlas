import { useState } from 'react';
import {
  ArrowUpDown,
  Check,
  CheckCircle2,
  GitBranch,
  Image as ImageIcon,
  Layers,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { formatAttributeLabel } from '../engine/entityResolution';
import {
  formatCancellationLabel,
  formatPaymentLabel,
  sortOffersInGroup,
} from '../engine/optimizer';
import {
  CanonicalProductCluster,
  OfferSortMode,
  ResolvedOffer,
} from '../engine/types';
import { ImageWithFallback } from './ImageWithFallback';
import { PricingTrendsSection } from './PricingTrendsSection';

interface ClusterInspectorProps {
  cluster: CanonicalProductCluster;
  bookedOfferIds: Set<string>;
  onBookOffer: (offer: ResolvedOffer) => void;
}

type InspectorTab = 'offers' | 'enrichment' | 'feeds';

export function ClusterInspector({
  cluster,
  bookedOfferIds,
  onBookOffer,
}: ClusterInspectorProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('offers');
  const [offerSortMode, setOfferSortMode] = useState<OfferSortMode>('recommended');

  const best = cluster.bestOffer;
  const drivers = cluster.rankingDrivers;

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Canonical Header */}
      <div className="p-6 border-b border-slate-200">
        <div className="flex flex-col sm:flex-row gap-5 items-start">
          <div className="w-full sm:w-44 aspect-[4/3] rounded-lg overflow-hidden bg-slate-100 shrink-0">
            <ImageWithFallback
              src={cluster.imageUrl}
              alt={cluster.canonicalTitle}
              category={cluster.category}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5">
              <span>{cluster.category === 'hotel' ? 'Hotel Inventory' : 'Sightseeing Activity'}</span>
              <span aria-hidden="true">·</span>
              <span>
                {cluster.city}, {cluster.country}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-700 font-medium">
                {cluster.rating.toFixed(2)} ({cluster.totalReviews.toLocaleString('en-IN')} reviews)
              </span>
              {cluster.starRating ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{cluster.starRating}-star property</span>
                </>
              ) : null}
            </div>

            <h2 className="text-xl font-semibold text-slate-900 tracking-tight text-balance">
              {cluster.canonicalTitle}
            </h2>

            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              {cluster.enrichedDescription}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              <span>
                <strong className="font-semibold text-slate-900 tabular-nums">
                  {cluster.allOffers.length}
                </strong>{' '}
                raw supplier listings
              </span>
              <span aria-hidden="true" className="text-slate-300">
                /
              </span>
              <span>
                <strong className="font-semibold text-slate-900 tabular-nums">
                  {cluster.variantCount}
                </strong>{' '}
                {cluster.category === 'hotel' ? 'distinct room tiers' : 'distinct packages'}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                /
              </span>
              <span>
                <strong className="font-semibold text-teal-800 tabular-nums">
                  {cluster.duplicateCount}
                </strong>{' '}
                {cluster.category === 'hotel' ? 'equivalent rooms merged' : 'exact duplicates merged'}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                /
              </span>
              <span>
                Price spread{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {cluster.priceSpreadPct}%
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* Recommended Winner & Conversion Readiness Strip */}
        {best && (
          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-teal-800">
                <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                <span>Recommended Booking Option — {best.supplier.name}</span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                {best.equivalenceLabel} · {best.recommendationReason}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-5 shrink-0">
              <div className="text-left sm:text-right">
                <div className="text-xs text-slate-500">Conversion Readiness</div>
                <div className="text-base font-mono font-semibold tabular-nums text-emerald-700">
                  {drivers.conversionReadinessScore} / 100
                  <span className="text-xs font-normal text-slate-500 ml-1">
                    (+{drivers.estimatedConversionUpliftPct}% est.)
                  </span>
                </div>
              </div>
              <div className="text-left sm:text-right">
                <div className="text-xs text-slate-500">Top Score</div>
                <div className="text-base font-mono font-semibold tabular-nums text-slate-900">
                  {best.scoreBreakdown.totalScore.toFixed(1)} / 100
                </div>
              </div>
              <div className="text-left sm:text-right">
                <div className="text-xs text-slate-500">Optimized Rate</div>
                <div className="text-lg font-mono font-bold tabular-nums text-teal-800">
                  ₹{best.listing.priceInr.toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Inspector Tabs */}
      <div className="px-6 py-3 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between gap-4 overflow-x-auto">
        <div
          role="tablist"
          aria-label="Product inspection sections"
          className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'offers'}
            onClick={() => setActiveTab('offers')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'offers'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Equivalence & Offers ({cluster.variantCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'enrichment'}
            onClick={() => setActiveTab('enrichment')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'enrichment'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Content & Media (+{cluster.completenessGainPct}%)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'feeds'}
            onClick={() => setActiveTab('feeds')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'feeds'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Raw Supplier Feeds ({cluster.allOffers.length})
          </button>
        </div>

        <span
          title={cluster.addressOrDistrict}
          className="text-xs text-slate-500 whitespace-nowrap truncate max-w-[220px] hidden sm:inline"
        >
          {cluster.addressOrDistrict}
        </span>
      </div>

      {/* Tab Panel 1: Equivalence Groups, Side-by-Side Matrix & Bookable Offers */}
      {activeTab === 'offers' && (
        <div className="divide-y divide-slate-200">
          {/* Side-by-Side Variant / Room Tier Difference Matrix */}
          <div className="p-6 bg-slate-50/40">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  {cluster.category === 'hotel'
                    ? 'Room Tier & Bookable Terms Comparison Matrix'
                    : 'Package Inclusion & Access Difference Matrix'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {cluster.category === 'hotel'
                    ? 'Preserves distinct room tiers, bed types, views, breakfast, and shuttle perks across suppliers.'
                    : 'Distinguishes transfers, meals, activity options, duration, access types, and cancellation terms without over-merging.'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
                <label htmlFor="offer-sort-select" className="text-xs text-slate-600 whitespace-nowrap">
                  Sort offers:
                </label>
                <select
                  id="offer-sort-select"
                  value={offerSortMode}
                  onChange={(e) => setOfferSortMode(e.target.value as OfferSortMode)}
                  className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value="recommended">Recommended Score</option>
                  <option value="lowest_price">Lowest Price</option>
                  <option value="highest_availability">Highest Availability</option>
                  <option value="highest_reliability">Highest Reliability</option>
                  <option value="most_flexible">Most Flexible Policy</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg bg-white">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-500 whitespace-nowrap">
                    <th className="py-2.5 px-3.5">
                      {cluster.category === 'hotel' ? 'Normalized Room Tier' : 'Package Variant'}
                    </th>
                    <th className="py-2.5 px-3">
                      {cluster.category === 'hotel' ? 'Bed & Tier' : 'Activity Option'}
                    </th>
                    <th className="py-2.5 px-3">
                      {cluster.category === 'hotel' ? 'View' : 'Access Type'}
                    </th>
                    <th className="py-2.5 px-3">Transfers</th>
                    <th className="py-2.5 px-3">Meals</th>
                    <th className="py-2.5 px-3">
                      {cluster.category === 'hotel' ? 'Size' : 'Duration'}
                    </th>
                    <th className="py-2.5 px-3">Best Cancellation</th>
                    <th className="py-2.5 px-3 text-right">Stock</th>
                    <th className="py-2.5 px-3.5 text-right">From</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {cluster.equivalenceGroups.map((group) => (
                    <tr key={`matrix-${group.id}`} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3.5 font-medium text-slate-900">
                        {group.label}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {group.comparisonFacets.activityOrBed}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {group.comparisonFacets.accessOrView}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {group.comparisonFacets.transfers}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {group.comparisonFacets.meals}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {group.comparisonFacets.durationOrSize}
                      </td>
                      <td className="py-2.5 px-3 text-emerald-700 font-medium whitespace-nowrap">
                        {group.comparisonFacets.bestCancellation}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {group.comparisonFacets.totalAvailability}{' '}
                        {cluster.category === 'hotel' ? 'rms' : 'spots'}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold text-teal-800 whitespace-nowrap">
                        ₹{group.lowestPriceInr.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {cluster.equivalenceGroups.map((group, groupIdx) => {
            const sortedOffers = sortOffersInGroup(group.offers, offerSortMode);
            return (
              <div key={group.id} className="p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <GitBranch className="w-4 h-4 text-teal-700 shrink-0" />
                      <h3 className="text-sm font-semibold text-slate-900">
                        {cluster.category === 'hotel'
                          ? `Room Tier ${groupIdx + 1}: ${group.label}`
                          : `Package Variant ${groupIdx + 1}: ${group.label}`}
                      </h3>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 ml-6">
                      {group.signatureSummary} · {group.offers.length}{' '}
                      {group.offers.length === 1 ? 'supplier offer' : 'equivalent supplier offers'}
                      {group.duplicateCount > 0
                        ? ` (${group.duplicateCount} ${
                            cluster.category === 'hotel' ? 'equivalent room name matched' : 'duplicate merged'
                          })`
                        : ' (distinct inclusions preserved)'}
                    </p>
                  </div>

                  <div className="text-xs text-slate-600 ml-6 sm:ml-0 font-mono tabular-nums">
                    From ₹{group.lowestPriceInr.toLocaleString('en-IN')}
                  </div>
                </div>

                {/* Bookable Offers Table */}
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-500 whitespace-nowrap">
                        <th className="py-2.5 px-3.5">Supplier & Raw Listing</th>
                        <th className="py-2.5 px-3">Policy & Payment</th>
                        <th className="py-2.5 px-3 text-right">Availability</th>
                        <th className="py-2.5 px-3 text-right">Reliability</th>
                        <th className="py-2.5 px-3 text-right">Score</th>
                        <th className="py-2.5 px-3 text-right">Price</th>
                        <th className="py-2.5 px-3.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {sortedOffers.map((offer) => {
                        const isBooked = bookedOfferIds.has(offer.listing.id);
                        const isWinner = offer.isRecommendedInGroup;
                        const lowAvailability = offer.listing.availabilityCount <= 3;
                        return (
                          <tr
                            key={offer.listing.id}
                            className={
                              isWinner ? 'bg-teal-50/40' : 'hover:bg-slate-50/70 transition-colors'
                            }
                          >
                            <td className="py-3 px-3.5 align-top">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-slate-900">
                                  {offer.supplier.name}
                                </span>
                                {isWinner && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-700" />
                                    Recommended
                                  </span>
                                )}
                              </div>
                              <div className="text-slate-600 mt-0.5">
                                {offer.listing.category === 'hotel'
                                  ? `${offer.listing.rawRoomName || offer.listing.rawTitle}`
                                  : offer.listing.rawTitle}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5 font-mono">
                                {offer.supplier.shortCode} · Instant confirm{' '}
                                {Math.round(offer.supplier.instantConfirmRatio * 100)}%
                              </div>
                            </td>

                            <td className="py-3 px-3 align-top text-slate-600">
                              <div
                                className={
                                  offer.listing.cancellationPolicy === 'non_refundable'
                                    ? 'text-rose-700 font-medium'
                                    : offer.listing.cancellationPolicy === 'partial_refund'
                                      ? 'text-amber-700 font-medium'
                                      : 'text-emerald-700 font-medium'
                                }
                              >
                                {formatCancellationLabel(offer.listing.cancellationPolicy)}
                              </div>
                              <div className="text-slate-500 mt-0.5">
                                {formatPaymentLabel(offer.listing.paymentTerms)}
                              </div>
                            </td>

                            <td className="py-3 px-3 align-top text-right font-mono tabular-nums whitespace-nowrap">
                              <div
                                className={
                                  lowAvailability
                                    ? 'text-amber-700 font-semibold'
                                    : 'text-slate-800 font-medium'
                                }
                              >
                                {offer.listing.availabilityCount}{' '}
                                {cluster.category === 'hotel' ? 'rooms' : 'spots'}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {lowAvailability ? 'Low stock' : 'Confirmed pool'}
                              </div>
                            </td>

                            <td className="py-3 px-3 align-top text-right font-mono tabular-nums text-slate-700">
                              <div>{(offer.supplier.confirmationRate * 100).toFixed(1)}%</div>
                              <div className="text-[11px] text-slate-400">
                                {offer.supplier.avgResponseMs}ms SLA
                              </div>
                            </td>

                            <td className="py-3 px-3 align-top text-right font-mono tabular-nums">
                              <div className="font-semibold text-slate-900">
                                {offer.scoreBreakdown.totalScore.toFixed(1)}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                P{offer.scoreBreakdown.priceScore} · R{offer.scoreBreakdown.reliabilityScore}
                              </div>
                            </td>

                            <td className="py-3 px-3 align-top text-right font-mono tabular-nums">
                              <div className="text-sm font-semibold text-slate-900">
                                ₹{offer.listing.priceInr.toLocaleString('en-IN')}
                              </div>
                              {offer.savingsVsMedianInr > 0 && (
                                <div className="text-[11px] text-emerald-700">
                                  Save ₹{offer.savingsVsMedianInr.toLocaleString('en-IN')}
                                </div>
                              )}
                            </td>

                            <td className="py-3 px-3.5 align-top text-right">
                              <button
                                type="button"
                                onClick={() => onBookOffer(offer)}
                                aria-label={`Select offer from ${offer.supplier.name} for ${offer.equivalenceLabel}`}
                                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                                  isBooked
                                    ? 'bg-emerald-700 text-white'
                                    : isWinner
                                      ? 'bg-teal-700 text-white hover:bg-teal-800'
                                      : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                                }`}
                              >
                                {isBooked ? (
                                  <span className="inline-flex items-center gap-1">
                                    <Check className="w-3.5 h-3.5" />
                                    Booked
                                  </span>
                                ) : (
                                  'Select Offer'
                                )}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tab Panel 2: Inventory Content, Media Enrichment & Ranking Drivers */}
      {activeTab === 'enrichment' && (
        <div className="p-6 space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="p-4">
              <div className="text-xs text-slate-500">Raw Supplier Content Avg</div>
              <div className="text-2xl font-mono font-semibold tabular-nums text-slate-700 mt-1">
                {cluster.rawCompletenessAvgPct}%
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Enriched Canonical Content</div>
              <div className="text-2xl font-mono font-semibold tabular-nums text-teal-800 mt-1">
                {cluster.canonicalCompletenessPct}%
              </div>
              <div className="text-[11px] text-emerald-700 mt-0.5 font-mono tabular-nums">
                +{cluster.completenessGainPct}% quality uplift
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Media Coverage Uplift</div>
              <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
                {cluster.rawMediaCoveragePct}% → {cluster.canonicalMediaCoveragePct}%
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Missing supplier photos healed
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Discoverability Index</div>
              <div className="text-2xl font-mono font-semibold tabular-nums text-teal-800 mt-1">
                {drivers.discoverabilityScore} / 100
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                {cluster.discoverabilityTags.length} indexed search facets
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-2">
                <Layers className="w-4 h-4 text-slate-500" />
                <span>Fragmented Raw Supplier Descriptions</span>
              </div>
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                {cluster.allOffers.map((offer) => (
                  <div key={offer.listing.id} className="p-3.5 text-xs">
                    <div className="font-medium text-slate-900">
                      {offer.supplier.name} — {offer.listing.rawTitle}
                    </div>
                    <p className="text-slate-600 mt-1 leading-relaxed">
                      {offer.listing.rawDescription}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-teal-800 mb-2">
                <Sparkles className="w-4 h-4 text-teal-700" />
                <span>Canonical Enriched Record & Discoverability</span>
              </div>
              <div className="border border-slate-200 rounded-lg p-4 space-y-4">
                <div>
                  <div className="text-xs text-slate-500">Standardized Title</div>
                  <div className="text-sm font-semibold text-slate-900 mt-0.5">
                    {cluster.canonicalTitle}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Synthesized Description</div>
                  <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                    {cluster.enrichedDescription}
                  </p>
                </div>
                <div>
                  <div className="text-xs text-slate-500">
                    Consolidated {cluster.category === 'hotel' ? 'Facilities' : 'Verified Inclusions'}
                  </div>
                  <div className="text-xs text-slate-800 mt-1 leading-relaxed">
                    {cluster.mergedHighlights.map(formatAttributeLabel).join(' · ')}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Search & Synonym Discoverability Index</div>
                  <div className="text-xs text-slate-700 mt-1 leading-relaxed">
                    {cluster.discoverabilityTags.join(' · ')}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Media & Image Consolidation Audit */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2 border-t border-slate-200">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 mb-2">
                <ImageIcon className="w-4 h-4 text-teal-700" />
                <span>Consolidated Property / Experience Media</span>
              </div>
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                {cluster.mergedImages.length > 0 ? (
                  cluster.mergedImages.map((media) => (
                    <div key={media.url} className="p-3.5 flex items-center gap-3.5">
                      <div className="w-24 aspect-[4/3] rounded-md overflow-hidden bg-slate-100 shrink-0">
                        <ImageWithFallback
                          src={media.url}
                          alt={media.caption}
                          category={cluster.category}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 text-xs">
                        <div className="font-semibold text-slate-900 truncate">{media.caption}</div>
                        <div className="text-slate-600 mt-0.5">
                          Sourced from {media.contributedBySuppliers.join(', ')}
                        </div>
                        <div className="text-[11px] text-teal-800 mt-1 font-mono tabular-nums">
                          {media.deduplicatedCount > 0
                            ? `${media.deduplicatedCount} duplicate image feed(s) deduplicated`
                            : 'Unique verified media asset'}
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-4 text-xs text-slate-500">
                    Fallback illustration active — no verified supplier photo uploaded yet.
                  </div>
                )}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-800 mb-2">
                Supplier Media Audit & Listing-Page Rank Drivers
              </div>
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                {cluster.mediaFeedAudit.map((row) => (
                  <div
                    key={`media-audit-${row.listingId}`}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-slate-900">{row.supplierName}</span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-slate-600 truncate">{row.listingId}</span>
                    </div>
                    <span
                      className={`font-medium whitespace-nowrap shrink-0 ${
                        row.status === 'missing_media'
                          ? 'text-amber-700'
                          : row.status === 'primary_source'
                            ? 'text-teal-800'
                            : 'text-slate-500'
                      }`}
                    >
                      {row.status === 'missing_media'
                        ? '0 photos → Enriched from cluster'
                        : row.status === 'primary_source'
                          ? `${row.rawImageCount} photo → Primary source`
                          : `${row.rawImageCount} photo → Deduplicated`}
                    </span>
                  </div>
                ))}

                <div className="p-3.5 bg-slate-50/70 space-y-2.5 text-xs">
                  <div className="font-semibold text-slate-800">
                    Listing-Page Ranking Score Breakdown ({cluster.clusterRankScore.toFixed(1)} / 100)
                  </div>
                  <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[11px] text-slate-600">
                    <div className="flex items-center justify-between gap-2">
                      <span>Price Comp.</span>
                      <span className="font-mono tabular-nums font-medium text-slate-900">
                        {drivers.priceCompetitivenessScore}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>Conversion Ready</span>
                      <span className="font-mono tabular-nums font-medium text-slate-900">
                        {drivers.conversionReadinessScore}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>Reliability</span>
                      <span className="font-mono tabular-nums font-medium text-slate-900">
                        {drivers.reliabilityScore}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>Discoverability</span>
                      <span className="font-mono tabular-nums font-medium text-slate-900">
                        {drivers.discoverabilityScore}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>Content Quality</span>
                      <span className="font-mono tabular-nums font-medium text-slate-900">
                        {drivers.contentQualityScore}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-emerald-700 font-semibold">
                      <span>Est. Uplift</span>
                      <span className="font-mono tabular-nums">
                        +{drivers.estimatedConversionUpliftPct}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab Panel 3: Raw Feeds & Normalization */}
      {activeTab === 'feeds' && (
        <div className="p-6">
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-500">
                  <th className="py-2.5 px-3">Listing ID</th>
                  <th className="py-2.5 px-3">Supplier</th>
                  <th className="py-2.5 px-3">Raw Title / Room</th>
                  <th className="py-2.5 px-3">Normalized Tokens</th>
                  <th className="py-2.5 px-3">Equivalence Group</th>
                  <th className="py-2.5 px-3 text-right">Coordinates</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {cluster.allOffers.map((offer) => (
                  <tr key={offer.listing.id}>
                    <td className="py-2.5 px-3 font-mono text-slate-700">{offer.listing.id}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-900">{offer.supplier.name}</td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {offer.listing.rawRoomName || offer.listing.rawTitle}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-500">
                      {offer.normalizedTitle}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{offer.equivalenceLabel}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                      {offer.listing.lat.toFixed(4)}, {offer.listing.lng.toFixed(4)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 30-Day Pricing Trends Chart */}
      <PricingTrendsSection cluster={cluster} />
    </div>
  );
}
