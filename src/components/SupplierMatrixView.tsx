import { CanonicalProductCluster, SupplierProfile } from '../engine/types';

interface SupplierMatrixViewProps {
  suppliers: Record<string, SupplierProfile>;
  clusters: CanonicalProductCluster[];
}

export function SupplierMatrixView({ suppliers, clusters }: SupplierMatrixViewProps) {
  const allOffers = clusters.flatMap((c) => c.allOffers);

  const rows = Object.values(suppliers).map((sup) => {
    const offers = allOffers.filter((o) => o.supplier.id === sup.id);
    const recommendedWins = offers.filter((o) => o.isRecommendedInGroup).length;
    const avgScore =
      offers.length > 0
        ? offers.reduce((acc, o) => acc + o.scoreBreakdown.totalScore, 0) / offers.length
        : 0;
    const avgPrice =
      offers.length > 0
        ? Math.round(offers.reduce((acc, o) => acc + o.listing.priceInr, 0) / offers.length)
        : 0;

    return {
      supplier: sup,
      activeListings: offers.length,
      recommendedWins,
      avgScore,
      avgPrice,
    };
  });

  rows.sort((a, b) => b.recommendedWins - a.recommendedWins || b.avgScore - a.avgScore);

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="p-6 border-b border-slate-200">
        <h2 className="text-lg font-semibold text-slate-900">
          Supplier Reliability & Conversion Matrix
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Historical confirmation SLA, supplier cancellation risk, and recommendation win rate under active optimization weights.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-500">
              <th className="py-3 px-6">Supplier Partner</th>
              <th className="py-3 px-4 text-right">Confirmation Rate</th>
              <th className="py-3 px-4 text-right">Supplier Cancel Risk</th>
              <th className="py-3 px-4 text-right">Avg API Latency</th>
              <th className="py-3 px-4 text-right">Active Listings</th>
              <th className="py-3 px-4 text-right">Avg Price</th>
              <th className="py-3 px-4 text-right">Avg Opt. Score</th>
              <th className="py-3 px-6 text-right">Recommended Wins</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.map(({ supplier, activeListings, recommendedWins, avgScore, avgPrice }) => (
              <tr key={supplier.id} className="hover:bg-slate-50/70 transition-colors">
                <td className="py-4 px-6">
                  <div className="font-semibold text-slate-900 text-sm">{supplier.name}</div>
                  <div className="text-slate-500 mt-0.5">
                    {supplier.shortCode} · {supplier.tierLabel}
                  </div>
                </td>
                <td className="py-4 px-4 text-right font-mono tabular-nums font-medium text-emerald-700">
                  {(supplier.confirmationRate * 100).toFixed(1)}%
                </td>
                <td className="py-4 px-4 text-right font-mono tabular-nums text-slate-700">
                  {(supplier.cancellationBySupplierRate * 100).toFixed(1)}%
                </td>
                <td className="py-4 px-4 text-right font-mono tabular-nums text-slate-700">
                  {supplier.avgResponseMs} ms
                </td>
                <td className="py-4 px-4 text-right font-mono tabular-nums text-slate-900">
                  {activeListings}
                </td>
                <td className="py-4 px-4 text-right font-mono tabular-nums text-slate-900">
                  {activeListings > 0 ? `₹${avgPrice.toLocaleString('en-IN')}` : '—'}
                </td>
                <td className="py-4 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                  {avgScore.toFixed(1)}
                </td>
                <td className="py-4 px-6 text-right font-mono tabular-nums font-semibold text-teal-800">
                  {recommendedWins}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
