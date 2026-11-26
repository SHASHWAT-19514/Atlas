import { CanonicalProductCluster } from './types';

export function buildCatalogContextSummary(
  clusters: CanonicalProductCluster[],
  focusedCluster?: CanonicalProductCluster | null
): string {
  const lines: string[] = [];
  if (focusedCluster) {
    lines.push(`Focused Product: ${focusedCluster.canonicalTitle} (${focusedCluster.category}, ${focusedCluster.city}, ${focusedCluster.country})`);
  }

  for (const c of clusters) {
    const groupsSummary = c.equivalenceGroups
      .map(
        (g) =>
          `  - ${g.label} (from ₹${g.lowestPriceInr}, ${g.offers.length} offer(s): ${g.offers
            .map(
              (o) =>
                `${o.supplier.name} ₹${o.listing.priceInr} [${o.listing.cancellationPolicy}, ${Math.round(o.supplier.confirmationRate * 100)}% confirm, score ${o.scoreBreakdown.totalScore}]`
            )
            .join('; ')})`
      )
      .join('\n');

    lines.push(
      `Product: ${c.canonicalTitle} (${c.category}, ${c.city}) | Rank Score: ${c.clusterRankScore} | Best Offer: ${c.bestOffer.supplier.name} at ₹${c.bestOffer.listing.priceInr}\n${groupsSummary}`
    );
  }

  return lines.join('\n\n');
}
