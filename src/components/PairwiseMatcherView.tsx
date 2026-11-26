import { useMemo, useState } from 'react';
import { ArrowLeftRight, CheckCircle2, GitCompare, ShieldAlert } from 'lucide-react';
import { compareListingsPair } from '../engine/entityResolution';
import { RawSupplierListing, SupplierProfile } from '../engine/types';

interface PairwiseMatcherViewProps {
  listings: RawSupplierListing[];
  suppliers: Record<string, SupplierProfile>;
}

export function PairwiseMatcherView({ listings, suppliers }: PairwiseMatcherViewProps) {
  const [leftId, setLeftId] = useState<string>(listings[0]?.id ?? '');
  const [rightId, setRightId] = useState<string>(listings[1]?.id ?? '');
  const [customMode, setCustomMode] = useState(false);

  const [customTitleA, setCustomTitleA] = useState('Travelodge London Central Tower Bridge');
  const [customRoomA, setCustomRoomA] = useState('Deluxe Double Room');
  const [customTitleB, setCustomTitleB] = useState('Travelodge Tower Bridge Londres');
  const [customRoomB, setCustomRoomB] = useState('Double Deluxe');

  const listingA = listings.find((l) => l.id === leftId) ?? listings[0];
  const listingB = listings.find((l) => l.id === rightId) ?? listings[1] ?? listings[0];

  const effectiveA: RawSupplierListing | null = useMemo(() => {
    if (!listingA) return null;
    if (!customMode) return listingA;
    return {
      ...listingA,
      category: 'hotel',
      city: 'London',
      country: 'United Kingdom',
      lat: 51.5112,
      lng: -0.0772,
      rawTitle: customTitleA,
      hotelBrandAnchor: customTitleA,
      rawRoomName: customRoomA,
      bedType: undefined,
      roomTier: undefined,
      breakfastIncluded: false,
    };
  }, [customMode, listingA, customTitleA, customRoomA]);

  const effectiveB: RawSupplierListing | null = useMemo(() => {
    if (!listingB) return null;
    if (!customMode) return listingB;
    return {
      ...listingB,
      category: 'hotel',
      city: 'London',
      country: 'United Kingdom',
      lat: 51.5112,
      lng: -0.0772,
      rawTitle: customTitleB,
      hotelBrandAnchor: customTitleB,
      rawRoomName: customRoomB,
      bedType: undefined,
      roomTier: undefined,
      breakfastIncluded: false,
    };
  }, [customMode, listingB, customTitleB, customRoomB]);

  const result = useMemo(
    () => (effectiveA && effectiveB ? compareListingsPair(effectiveA, effectiveB) : null),
    [effectiveA, effectiveB]
  );

  if (!result) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
        No supplier listings available to compare.
      </div>
    );
  }

  const quickPresets = [
    {
      label: 'Taj Mahal Duplicates (Entry + Guide)',
      a: 'TM-A',
      b: 'TM-D',
    },
    {
      label: 'Taj Mahal Package Difference (Guide vs +Lunch)',
      a: 'TM-A',
      b: 'TM-B',
    },
    {
      label: 'London Equivalent Room (Deluxe Double vs Double Deluxe)',
      a: 'LDN-A',
      b: 'LDN-B',
    },
    {
      label: 'London Distinct Tier (Deluxe Double vs Premium King)',
      a: 'LDN-A',
      b: 'LDN-C',
    },
  ];

  const metrics = [
    {
      label: 'Entity Anchor Similarity',
      val: Math.round(result.breakdown.entityAnchorSimilarity * 100),
    },
    {
      label: 'Title Token Jaccard',
      val: Math.round(result.breakdown.titleTokenJaccard * 100),
    },
    {
      label: 'Character Bigram Dice',
      val: Math.round(result.breakdown.bigramDice * 100),
    },
    {
      label: 'Attribute / Package Overlap',
      val: Math.round(result.breakdown.attributeOverlap * 100),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Pairwise Entity Resolution & Equivalence Inspector
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Inspect how the matching engine separates exact duplicates from meaningful package or room differences.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setCustomMode(false)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                !customMode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Catalog Pairs
            </button>
            <button
              type="button"
              onClick={() => setCustomMode(true)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                customMode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Custom Room Sandbox
            </button>
          </div>
        </div>

        {!customMode ? (
          <>
            <div className="mt-4 flex flex-wrap gap-2">
              {quickPresets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setLeftId(preset.a);
                    setRightId(preset.b);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label
                  htmlFor="matcher-left-select"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Supplier Listing A
                </label>
                <select
                  id="matcher-left-select"
                  value={leftId}
                  onChange={(e) => setLeftId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  {listings.map((item) => (
                    <option key={item.id} value={item.id}>
                      [{suppliers[item.supplierId]?.shortCode ?? item.supplierId}] {item.rawTitle}
                      {item.rawRoomName ? ` — ${item.rawRoomName}` : ''} (₹{item.priceInr})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="matcher-right-select"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Supplier Listing B
                </label>
                <select
                  id="matcher-right-select"
                  value={rightId}
                  onChange={(e) => setRightId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  {listings.map((item) => (
                    <option key={item.id} value={item.id}>
                      [{suppliers[item.supplierId]?.shortCode ?? item.supplierId}] {item.rawTitle}
                      {item.rawRoomName ? ` — ${item.rawRoomName}` : ''} (₹{item.priceInr})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </>
        ) : (
          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-3">
              <div>
                <label htmlFor="custom-hotel-a" className="block text-xs font-medium text-slate-700 mb-1">
                  Property Name A
                </label>
                <input
                  id="custom-hotel-a"
                  type="text"
                  value={customTitleA}
                  onChange={(e) => setCustomTitleA(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="custom-room-a" className="block text-xs font-medium text-slate-700 mb-1">
                  Room Label A
                </label>
                <input
                  id="custom-room-a"
                  type="text"
                  value={customRoomA}
                  onChange={(e) => setCustomRoomA(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="custom-hotel-b" className="block text-xs font-medium text-slate-700 mb-1">
                  Property Name B
                </label>
                <input
                  id="custom-hotel-b"
                  type="text"
                  value={customTitleB}
                  onChange={(e) => setCustomTitleB(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="custom-room-b" className="block text-xs font-medium text-slate-700 mb-1">
                  Room Label B
                </label>
                <input
                  id="custom-room-b"
                  type="text"
                  value={customRoomB}
                  onChange={(e) => setCustomRoomB(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Verdict & Similarity Breakdown */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div className="flex items-start gap-3">
            {result.shouldMergeOfferGroup ? (
              <CheckCircle2 className="w-5 h-5 text-teal-700 mt-0.5 shrink-0" />
            ) : result.shouldGroupUnderSameParent ? (
              <GitCompare className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-slate-500 mt-0.5 shrink-0" />
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-slate-900">
                  {result.verdictLabel}
                </h3>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  · Confidence {result.confidencePct}%
                </span>
              </div>
              <p className="text-sm text-slate-600 mt-1">{result.explanation}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600 shrink-0 font-mono tabular-nums">
            <ArrowLeftRight className="w-4 h-4 text-slate-400" />
            <span>Distance: {result.breakdown.distanceKm.toFixed(2)} km</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {metrics.map((m) => (
            <div key={m.label}>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-600">{m.label}</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {m.val}%
                </span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-teal-700 rounded-full transition-all duration-200"
                  style={{ width: `${m.val}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-200 text-xs">
          <div>
            <div className="font-semibold text-slate-900 mb-1.5">Shared Normalized Tokens</div>
            <p className="font-mono text-slate-600 leading-relaxed">
              {result.breakdown.sharedTokens.length > 0
                ? result.breakdown.sharedTokens.join(' · ')
                : 'No shared normalized entity tokens'}
            </p>
          </div>
          <div>
            <div className="font-semibold text-slate-900 mb-1.5">
              Preserved Meaningful Differences
            </div>
            {result.breakdown.meaningfulDifferences.length > 0 ? (
              <ul className="space-y-1 text-slate-700">
                {result.breakdown.meaningfulDifferences.map((diff) => (
                  <li key={diff}>— {diff}</li>
                ))}
              </ul>
            ) : (
              <p className="text-emerald-700">
                None detected — package inclusions, room tier, and bedding match.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
