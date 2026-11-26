import { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, ChevronDown } from 'lucide-react';
import { RawSupplierListing, SupplierProfile } from '../engine/types';

interface SupplierFilterDropdownProps {
  suppliers: Record<string, SupplierProfile>;
  rawListings: RawSupplierListing[];
  selectedSupplierIds: string[];
  onChangeSelected: (nextIds: string[]) => void;
}

export function SupplierFilterDropdown({
  suppliers,
  rawListings,
  selectedSupplierIds,
  onChangeSelected,
}: SupplierFilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const supplierList = useMemo(() => Object.values(suppliers), [suppliers]);
  const allSupplierIds = useMemo(
    () => supplierList.map((supplier) => supplier.id),
    [supplierList]
  );

  const selectedSet = useMemo(
    () => new Set(selectedSupplierIds),
    [selectedSupplierIds]
  );

  const listingCountBySupplier = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const supplier of supplierList) {
      counts[supplier.id] = 0;
    }
    for (const listing of rawListings) {
      counts[listing.supplierId] = (counts[listing.supplierId] ?? 0) + 1;
    }
    return counts;
  }, [rawListings, supplierList]);

  const visibleOfferCount = useMemo(
    () =>
      rawListings.reduce(
        (sum, listing) => (selectedSet.has(listing.supplierId) ? sum + 1 : sum),
        0
      ),
    [rawListings, selectedSet]
  );

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const toggleSupplier = (supplierId: string) => {
    if (selectedSet.has(supplierId)) {
      onChangeSelected(selectedSupplierIds.filter((id) => id !== supplierId));
    } else {
      const next = allSupplierIds.filter(
        (id) => id === supplierId || selectedSet.has(id)
      );
      onChangeSelected(next);
    }
  };

  const isFiltered = selectedSupplierIds.length < supplierList.length;

  return (
    <div ref={containerRef} className="relative self-start md:self-auto">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label="Filter offers by supplier provider"
        className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
          isFiltered
            ? 'bg-teal-50/70 border-teal-600 text-teal-900 hover:bg-teal-50'
            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
        }`}
      >
        <Building2
          className={`w-3.5 h-3.5 shrink-0 ${
            isFiltered ? 'text-teal-700' : 'text-slate-500'
          }`}
        />
        <span className="tabular-nums">
          Suppliers ({selectedSupplierIds.length}/{supplierList.length})
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-500 transition-transform shrink-0 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="region"
          aria-label="Supplier provider visibility filter"
          className="absolute left-0 md:left-auto md:right-0 mt-2 w-72 sm:w-80 bg-white border border-slate-200 rounded-xl shadow-lg z-30 overflow-hidden"
        >
          <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800">
              Supplier Providers
            </span>
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => onChangeSelected(allSupplierIds)}
                disabled={selectedSupplierIds.length === supplierList.length}
                className="font-medium text-teal-700 hover:text-teal-800 disabled:text-slate-400 disabled:cursor-not-allowed whitespace-nowrap"
              >
                Select all
              </button>
              <button
                type="button"
                onClick={() => onChangeSelected([])}
                disabled={selectedSupplierIds.length === 0}
                className="font-medium text-slate-600 hover:text-slate-900 disabled:text-slate-400 disabled:cursor-not-allowed whitespace-nowrap"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {supplierList.map((supplier) => {
              const checked = selectedSet.has(supplier.id);
              const count = listingCountBySupplier[supplier.id] ?? 0;
              return (
                <label
                  key={supplier.id}
                  className="min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 transition-colors select-none"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSupplier(supplier.id)}
                      className="w-4 h-4 rounded border-slate-300 accent-teal-700 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 truncate">
                        {supplier.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {supplier.shortCode} · {supplier.tierLabel}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                    {count} {count === 1 ? 'offer' : 'offers'}
                  </span>
                </label>
              );
            })}
          </div>

          <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Visible supplier feeds</span>
            <span className="font-mono tabular-nums text-slate-700 font-medium">
              {visibleOfferCount} of {rawListings.length} offers
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
