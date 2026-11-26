import { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Download,
  GitCompare,
  Layers,
  MessageSquare,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { ClusterInspector } from './components/ClusterInspector';
import { GeminiChatPanel } from './components/GeminiChatPanel';
import { ImageWithFallback } from './components/ImageWithFallback';
import { IngestListingModal } from './components/IngestListingModal';
import { OptimizationControls } from './components/OptimizationControls';
import { PairwiseMatcherView } from './components/PairwiseMatcherView';
import { SupplierFilterDropdown } from './components/SupplierFilterDropdown';
import { SupplierMatrixView } from './components/SupplierMatrixView';
import { resolveCatalog } from './engine/entityResolution';
import {
  DEFAULT_WEIGHTS,
  WEIGHT_PRESETS,
  filterAndRankClusters,
  filterListingsBySuppliers,
} from './engine/optimizer';
import { INITIAL_RAW_LISTINGS, SUPPLIERS } from './engine/seedData';
import {
  OptimizationWeights,
  ProductCategory,
  RawSupplierListing,
  ResolvedOffer,
} from './engine/types';

type WorkspaceView = 'optimizer' | 'matcher' | 'suppliers' | 'chat';

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>('optimizer');
  const [rawListings, setRawListings] = useState<RawSupplierListing[]>(INITIAL_RAW_LISTINGS);
  const [weights, setWeights] = useState<OptimizationWeights>(DEFAULT_WEIGHTS);
  const [activePreset, setActivePreset] = useState<string | null>('balanced');
  const [weightsExpanded, setWeightsExpanded] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ProductCategory>('all');
  const [selectedSupplierIds, setSelectedSupplierIds] = useState<string[]>(() =>
    Object.keys(SUPPLIERS)
  );
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null);
  const [bookedOfferIds, setBookedOfferIds] = useState<Set<string>>(new Set());
  const [lastBookingNotice, setLastBookingNotice] = useState<string | null>(null);
  const [ingestOpen, setIngestOpen] = useState(false);

  const allClusters = useMemo(
    () => resolveCatalog(rawListings, SUPPLIERS, weights),
    [rawListings, weights]
  );

  const filteredListings = useMemo(
    () => filterListingsBySuppliers(rawListings, selectedSupplierIds),
    [rawListings, selectedSupplierIds]
  );

  const optimizerClusters = useMemo(
    () => resolveCatalog(filteredListings, SUPPLIERS, weights),
    [filteredListings, weights]
  );

  const visibleClusters = useMemo(
    () => filterAndRankClusters(optimizerClusters, searchQuery, categoryFilter),
    [optimizerClusters, searchQuery, categoryFilter]
  );

  const selectedCluster = useMemo(() => {
    if (visibleClusters.length === 0) return null;
    return (
      visibleClusters.find((c) => c.id === selectedClusterId) ?? visibleClusters[0]
    );
  }, [visibleClusters, selectedClusterId]);

  const totalDuplicatesMerged = useMemo(
    () => optimizerClusters.reduce((acc, c) => acc + c.duplicateCount, 0),
    [optimizerClusters]
  );

  const avgCompletenessGain = useMemo(() => {
    if (optimizerClusters.length === 0) return 0;
    return Math.round(
      optimizerClusters.reduce((acc, c) => acc + c.completenessGainPct, 0) /
        optimizerClusters.length
    );
  }, [optimizerClusters]);

  const avgPriceSpreadPct = useMemo(() => {
    if (optimizerClusters.length === 0) return 0;
    return Math.round(
      optimizerClusters.reduce((acc, c) => acc + c.priceSpreadPct, 0) /
        optimizerClusters.length
    );
  }, [optimizerClusters]);

  const avgConversionUpliftPct = useMemo(() => {
    if (optimizerClusters.length === 0) return 0;
    return Math.round(
      optimizerClusters.reduce(
        (acc, c) => acc + c.rankingDrivers.estimatedConversionUpliftPct,
        0
      ) / optimizerClusters.length
    );
  }, [optimizerClusters]);

  const sightseeingCount = optimizerClusters.filter(
    (c) => c.category === 'sightseeing'
  ).length;
  const hotelCount = optimizerClusters.filter((c) => c.category === 'hotel').length;

  const handleSelectPreset = (presetKey: string) => {
    const preset = WEIGHT_PRESETS[presetKey];
    if (!preset) return;
    setActivePreset(presetKey);
    setWeights(preset.weights);
  };

  const handleChangeWeight = (key: keyof OptimizationWeights, value: number) => {
    setActivePreset(null);
    setWeights((prev) => ({ ...prev, [key]: value }));
  };

  const handleBookOffer = (offer: ResolvedOffer) => {
    setBookedOfferIds((prev) => {
      const next = new Set(prev);
      next.add(offer.listing.id);
      return next;
    });
    setLastBookingNotice(
      `Booking selected: ${offer.equivalenceLabel} via ${offer.supplier.name} at ₹${offer.listing.priceInr.toLocaleString('en-IN')}`
    );
  };

  const handleIngestListing = (listing: RawSupplierListing) => {
    const nextListings = [...rawListings, listing];
    const nextSelectedSuppliers = selectedSupplierIds.includes(listing.supplierId)
      ? selectedSupplierIds
      : Object.keys(SUPPLIERS).filter(
          (id) => id === listing.supplierId || selectedSupplierIds.includes(id)
        );
    setRawListings(nextListings);
    setSelectedSupplierIds(nextSelectedSuppliers);

    const updatedClusters = resolveCatalog(
      filterListingsBySuppliers(nextListings, nextSelectedSuppliers),
      SUPPLIERS,
      weights
    );
    const targetCluster = updatedClusters.find((c) =>
      c.allOffers.some((o) => o.listing.id === listing.id)
    );
    if (targetCluster) {
      setSelectedClusterId(targetCluster.id);
    }
    setActiveView('optimizer');
    setSearchQuery('');
    setCategoryFilter('all');
    setLastBookingNotice(
      `Ingested "${listing.rawTitle}" (${listing.city}) and resolved into ${
        targetCluster?.canonicalTitle ?? 'catalog'
      }.`
    );
  };

  const navItems: Array<{
    id: WorkspaceView;
    label: string;
    icon: typeof Layers;
  }> = [
    { id: 'optimizer', label: 'Inventory Optimizer', icon: Layers },
    { id: 'matcher', label: 'Entity Matcher', icon: GitCompare },
    { id: 'suppliers', label: 'Supplier Matrix', icon: BarChart3 },
    { id: 'chat', label: 'Optimization Chat', icon: MessageSquare },
  ];

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 text-slate-900">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white border-r border-slate-200">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('optimizer');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Atlas Resolve
          </a>
        </div>

        <nav aria-label="Primary workspace navigation" className="p-4 space-y-1 flex-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-teal-700' : 'text-slate-400'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-5 border-t border-slate-200 text-xs text-slate-500 space-y-1.5">
          <div className="font-medium text-slate-700">Resolution Pipeline</div>
          <p className="leading-relaxed">
            Normalizes supplier feeds, preserves package & room tier differences, and ranks offers by multi-objective value.
          </p>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <span className="lg:hidden text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              Atlas Resolve
            </span>
            <span className="hidden lg:inline text-sm text-slate-500 whitespace-nowrap truncate">
              Inventory /{' '}
              <span className="font-medium text-slate-900">
                {activeView === 'optimizer'
                  ? 'Multi-Supplier Optimization'
                  : activeView === 'matcher'
                    ? 'Pairwise Entity Matcher'
                    : activeView === 'suppliers'
                      ? 'Supplier Reliability Matrix'
                      : 'Optimization Advisor Chat'}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <a
              href="/api/export-git-bundle"
              download="atlas-resolve.bundle"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              title="Download full Git repository bundle with all branches and commits"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Git</span>
              <span className="hidden sm:inline">Export Git (.bundle)</span>
            </a>

            <button
              type="button"
              onClick={() => setIngestOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Ingest Listing</span>
            </button>
          </div>
        </header>

        {/* Mobile Nav Strip (non-sticky so <= 15% sticky cap is respected) */}
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-1 overflow-x-auto"
        >
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {/* Action Feedback Banner */}
          {lastBookingNotice && (
            <div
              role="status"
              className="flex items-center justify-between gap-4 bg-white border border-teal-200 rounded-xl px-4 py-3 text-xs text-slate-800"
            >
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                <span className="truncate font-medium">{lastBookingNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setLastBookingNotice(null)}
                aria-label="Dismiss notification"
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeView === 'optimizer' && (
            <>
              {/* 4-Column KPI Summary Strip (flat hairline dividers, no nested cards) */}
              <section
                aria-label="Optimization summary metrics"
                className="bg-slate-200 border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden"
              >
                <div className="bg-white p-4 sm:p-5">
                  <div className="text-xs text-slate-500">Raw Supplier Listings</div>
                  <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
                    {filteredListings.length}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Across {selectedSupplierIds.length} active{' '}
                    {selectedSupplierIds.length === 1 ? 'partner' : 'partners'}
                  </div>
                </div>
                <div className="bg-white p-4 sm:p-5">
                  <div className="text-xs text-slate-500">Canonical Products</div>
                  <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
                    {optimizerClusters.length}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {sightseeingCount} sightseeing · {hotelCount} hotels
                  </div>
                </div>
                <div className="bg-white p-4 sm:p-5">
                  <div className="text-xs text-slate-500">Duplicates & Rooms Resolved</div>
                  <div className="text-2xl font-mono font-semibold tabular-nums text-teal-800 mt-1">
                    {totalDuplicatesMerged}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Merged without losing variants
                  </div>
                </div>
                <div className="bg-white p-4 sm:p-5">
                  <div className="text-xs text-slate-500">Content & Conversion Uplift</div>
                  <div className="text-xl sm:text-2xl font-mono font-semibold tabular-nums text-emerald-700 mt-1 whitespace-nowrap">
                    +{avgCompletenessGain}% / +{avgConversionUpliftPct}%
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Quality uplift · {avgPriceSpreadPct}% avg price spread
                  </div>
                </div>
              </section>

              {/* Search, Supplier Filter & Category Filter Row */}
              <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                <div className="relative flex-1 max-w-xl">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <label htmlFor="catalog-search-input" className="sr-only">
                    Search hotels, attractions, cities, or inclusions
                  </label>
                  <input
                    id="catalog-search-input"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search Taj Mahal, Travelodge, Dubai, Deluxe Double..."
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <SupplierFilterDropdown
                    suppliers={SUPPLIERS}
                    rawListings={rawListings}
                    selectedSupplierIds={selectedSupplierIds}
                    onChangeSelected={setSelectedSupplierIds}
                  />

                  <div
                    role="group"
                    aria-label="Filter inventory by category"
                    className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start md:self-auto"
                  >
                    <button
                      type="button"
                      onClick={() => setCategoryFilter('all')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        categoryFilter === 'all'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      All ({optimizerClusters.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCategoryFilter('sightseeing')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        categoryFilter === 'sightseeing'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Sightseeing ({sightseeingCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCategoryFilter('hotel')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        categoryFilter === 'hotel'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Hotels ({hotelCount})
                    </button>
                  </div>
                </div>
              </div>

              {/* Dynamic Optimization Weight Controls */}
              <OptimizationControls
                weights={weights}
                activePreset={activePreset}
                onSelectPreset={handleSelectPreset}
                onChangeWeight={handleChangeWeight}
                expanded={weightsExpanded}
                onToggleExpanded={() => setWeightsExpanded((prev) => !prev)}
              />

              {/* Ranked Results Master-Detail Workspace */}
              {visibleClusters.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
                  <h2 className="text-base font-semibold text-slate-900">
                    No matching inventory clusters
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    Try adjusting your search or supplier filters, or ingesting a new supplier listing.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCategoryFilter('all');
                      setSelectedSupplierIds(Object.keys(SUPPLIERS));
                    }}
                    className="mt-4 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                  {/* Left: Ranked Canonical Product List */}
                  <div
                    aria-label="Ranked search results"
                    className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200"
                  >
                    <div className="px-4 py-3 bg-slate-50 flex items-center justify-between text-xs font-medium text-slate-600">
                      <span>Smart Search Ranking</span>
                      <span className="font-mono tabular-nums">
                        {visibleClusters.length} resolved
                      </span>
                    </div>

                    {visibleClusters.map((cluster, index) => {
                      const isSelected = selectedCluster?.id === cluster.id;
                      return (
                        <button
                          key={cluster.id}
                          type="button"
                          onClick={() => setSelectedClusterId(cluster.id)}
                          aria-pressed={isSelected}
                          className={`w-full text-left p-4 flex items-start gap-3.5 transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-teal-700 ${
                            isSelected
                              ? 'bg-teal-50/60'
                              : 'bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="w-16 aspect-[4/3] rounded-md overflow-hidden bg-slate-100 shrink-0 mt-0.5">
                            <ImageWithFallback
                              src={cluster.imageUrl}
                              alt={cluster.canonicalTitle}
                              category={cluster.category}
                              className="w-full h-full object-cover"
                            />
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                              <span className="truncate">
                                0{index + 1}. {cluster.category === 'hotel' ? 'Hotel' : 'Sightseeing'} ·{' '}
                                {cluster.city}
                              </span>
                              <span className="font-mono tabular-nums text-slate-600 shrink-0">
                                Score {cluster.clusterRankScore.toFixed(1)}
                              </span>
                            </div>

                            <div className="text-sm font-semibold text-slate-900 mt-0.5 truncate">
                              {cluster.canonicalTitle}
                            </div>

                            <div className="flex items-center justify-between gap-2 mt-1.5 text-xs">
                              <span className="text-slate-600 truncate">
                                {cluster.variantCount}{' '}
                                {cluster.category === 'hotel' ? 'tiers' : 'packages'} ·{' '}
                                {cluster.allOffers.length} offers · +
                                {cluster.rankingDrivers.estimatedConversionUpliftPct}% conv.
                              </span>
                              <span className="font-mono font-semibold tabular-nums text-teal-800 shrink-0">
                                ₹{cluster.bestOffer.listing.priceInr.toLocaleString('en-IN')}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Right: Selected Cluster Resolution & Optimization Inspector */}
                  <div className="xl:col-span-8 min-w-0">
                    {selectedCluster && (
                      <ClusterInspector
                        cluster={selectedCluster}
                        bookedOfferIds={bookedOfferIds}
                        onBookOffer={handleBookOffer}
                      />
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {activeView === 'matcher' && (
            <PairwiseMatcherView listings={rawListings} suppliers={SUPPLIERS} />
          )}

          {activeView === 'suppliers' && (
            <SupplierMatrixView suppliers={SUPPLIERS} clusters={allClusters} />
          )}

          {activeView === 'chat' && (
            <GeminiChatPanel
              clusters={allClusters}
              selectedCluster={selectedCluster}
            />
          )}
        </main>
      </div>

      <IngestListingModal
        isOpen={ingestOpen}
        onClose={() => setIngestOpen(false)}
        suppliers={SUPPLIERS}
        onIngest={handleIngestListing}
      />
    </div>
  );
}
