import { FormEvent, useState } from 'react';
import { X } from 'lucide-react';
import { generateDeterministicPriceHistory } from '../engine/pricingTrends';
import {
  AccessType,
  CancellationPolicy,
  PaymentTerms,
  ProductCategory,
  RawSupplierListing,
  SupplierProfile,
} from '../engine/types';

interface IngestListingModalProps {
  isOpen: boolean;
  onClose: () => void;
  suppliers: Record<string, SupplierProfile>;
  onIngest: (listing: RawSupplierListing) => void;
}

export function IngestListingModal({
  isOpen,
  onClose,
  suppliers,
  onIngest,
}: IngestListingModalProps) {
  const [category, setCategory] = useState<ProductCategory>('hotel');
  const [supplierId, setSupplierId] = useState('SUP-C');
  const [rawTitle, setRawTitle] = useState('');
  const [rawRoomName, setRawRoomName] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [priceInr, setPriceInr] = useState('');
  const [inclusionsText, setInclusionsText] = useState('entry_ticket, local_guide');
  const [accessType, setAccessType] = useState<AccessType>('standard_entry');
  const [cancellationPolicy, setCancellationPolicy] =
    useState<CancellationPolicy>('free_48h');
  const [paymentTerms, setPaymentTerms] = useState<PaymentTerms>('pay_at_property');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const loadPreset = (type: 'london_equiv' | 'taj_variant') => {
    setError(null);
    if (type === 'london_equiv') {
      setCategory('hotel');
      setSupplierId('SUP-C');
      setRawTitle('Travelodge London Central Tower Bridge');
      setRawRoomName('Double Dlx Room');
      setCity('London');
      setCountry('United Kingdom');
      setPriceInr('3650');
      setCancellationPolicy('free_48h');
      setPaymentTerms('pay_at_property');
    } else {
      setCategory('sightseeing');
      setSupplierId('SUP-B');
      setRawTitle('Taj Mahal Sunrise Tour + Heritage Tea');
      setCity('Agra');
      setCountry('India');
      setPriceInr('1350');
      setInclusionsText('entry_ticket, local_guide, high_tea');
      setAccessType('skip_the_line');
      setCancellationPolicy('free_24h');
      setPaymentTerms('reserve_now_pay_later');
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(priceInr);
    if (!rawTitle.trim() || !city.trim() || !Number.isFinite(numericPrice) || numericPrice <= 0) {
      setError('Please enter a valid listing title, city, and positive INR price.');
      return;
    }

    const normalizedCity = city.trim().toLowerCase();
    const knownCoords: Record<string, { lat: number; lng: number }> = {
      london: { lat: 51.5112, lng: -0.0772 },
      agra: { lat: 27.1751, lng: 78.0421 },
      dubai: { lat: 25.0772, lng: 55.1387 },
      paris: { lat: 48.8584, lng: 2.2945 },
      alanya: { lat: 36.6095, lng: 31.8055 },
    };
    let cityHash = 0;
    for (let i = 0; i < normalizedCity.length; i++) {
      cityHash = (cityHash * 31 + normalizedCity.charCodeAt(i)) % 10000;
    }
    const coords = knownCoords[normalizedCity] ?? {
      lat: Number((10 + (cityHash % 40) + 0.1234).toFixed(4)),
      lng: Number((-60 + ((cityHash * 7) % 140) + 0.5678).toFixed(4)),
    };

    const parsedInclusions = inclusionsText
      .split(',')
      .map((s) => s.trim().toLowerCase().replace(/\s+/g, '_'))
      .filter(Boolean);

    const listingId = `ING-${Date.now().toString().slice(-4)}`;
    const newListing: RawSupplierListing = {
      id: listingId,
      supplierId,
      category,
      rawTitle: rawTitle.trim(),
      attractionAnchor: category === 'sightseeing' ? rawTitle.trim() : undefined,
      hotelBrandAnchor: category === 'hotel' ? rawTitle.trim() : undefined,
      rawRoomName: category === 'hotel' ? (rawRoomName.trim() || 'Deluxe Double Room') : undefined,
      city: city.trim(),
      country: country.trim() || 'International',
      lat: coords.lat,
      lng: coords.lng,
      priceInr: numericPrice,
      availabilityCount: 6,
      cancellationPolicy,
      paymentTerms,
      rating: 4.7,
      reviewCount: 240,
      inclusions: category === 'sightseeing' ? parsedInclusions : undefined,
      durationHours: category === 'sightseeing' ? 3.5 : undefined,
      groupType: category === 'sightseeing' ? 'small_group' : undefined,
      accessType: category === 'sightseeing' ? accessType : undefined,
      facilities: category === 'hotel' ? ['free_wifi', 'air_conditioning'] : undefined,
      rawDescription: `Newly ingested ${category} feed from ${suppliers[supplierId]?.name ?? supplierId} in ${city.trim()}.`,
      priceHistory: generateDeterministicPriceHistory(
        `${listingId}-${supplierId}`,
        numericPrice
      ),
    };

    onIngest(newListing);
    setRawTitle('');
    setRawRoomName('');
    setCity('');
    setCountry('');
    setPriceInr('');
    setAccessType('standard_entry');
    setError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ingest-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-lg">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="ingest-modal-title" className="text-base font-semibold text-slate-900">
            Ingest New Supplier Listing
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">Quick fill:</span>
            <button
              type="button"
              onClick={() => loadPreset('london_equiv')}
              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md font-medium"
            >
              London Equivalent Room
            </button>
            <button
              type="button"
              onClick={() => loadPreset('taj_variant')}
              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md font-medium"
            >
              Taj Mahal New Variant
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="ingest-category" className="block text-xs font-medium text-slate-700 mb-1">
                Category
              </label>
              <select
                id="ingest-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ProductCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="hotel">Hotel</option>
                <option value="sightseeing">Sightseeing</option>
              </select>
            </div>
            <div>
              <label htmlFor="ingest-supplier" className="block text-xs font-medium text-slate-700 mb-1">
                Supplier Feed
              </label>
              <select
                id="ingest-supplier"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {Object.values(suppliers).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ingest-title" className="block text-xs font-medium text-slate-700 mb-1">
              {category === 'hotel' ? 'Hotel Name' : 'Tour / Attraction Title'}
            </label>
            <input
              id="ingest-title"
              type="text"
              placeholder={
                category === 'hotel'
                  ? 'e.g. Travelodge London Central Tower Bridge'
                  : 'e.g. Taj Mahal Sunrise Tour'
              }
              value={rawTitle}
              onChange={(e) => setRawTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {category === 'hotel' ? (
            <div>
              <label htmlFor="ingest-room" className="block text-xs font-medium text-slate-700 mb-1">
                Room Type Name
              </label>
              <input
                id="ingest-room"
                type="text"
                placeholder="e.g. Double Dlx Room or Executive King"
                value={rawRoomName}
                onChange={(e) => setRawRoomName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ingest-inclusions" className="block text-xs font-medium text-slate-700 mb-1">
                  Inclusions (comma-separated)
                </label>
                <input
                  id="ingest-inclusions"
                  type="text"
                  value={inclusionsText}
                  onChange={(e) => setInclusionsText(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="ingest-access" className="block text-xs font-medium text-slate-700 mb-1">
                  Access Type
                </label>
                <select
                  id="ingest-access"
                  value={accessType}
                  onChange={(e) => setAccessType(e.target.value as AccessType)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="standard_entry">Standard Entry</option>
                  <option value="timed_entry">Timed Entry</option>
                  <option value="skip_the_line">Skip-the-Line</option>
                  <option value="vip_priority">VIP Priority</option>
                  <option value="summit_access">Summit Access</option>
                  <option value="marina_boarding">Marina Boarding</option>
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="ingest-city" className="block text-xs font-medium text-slate-700 mb-1">
                City
              </label>
              <input
                id="ingest-city"
                type="text"
                placeholder="London / Agra"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ingest-country" className="block text-xs font-medium text-slate-700 mb-1">
                Country
              </label>
              <input
                id="ingest-country"
                type="text"
                placeholder="India / UK"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ingest-price" className="block text-xs font-medium text-slate-700 mb-1">
                Price (INR ₹)
              </label>
              <input
                id="ingest-price"
                type="number"
                min={1}
                placeholder="3650"
                value={priceInr}
                onChange={(e) => setPriceInr(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="ingest-cancel" className="block text-xs font-medium text-slate-700 mb-1">
                Cancellation Policy
              </label>
              <select
                id="ingest-cancel"
                value={cancellationPolicy}
                onChange={(e) => setCancellationPolicy(e.target.value as CancellationPolicy)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="free_7d">Free cancellation (7d)</option>
                <option value="free_48h">Free cancellation (48h)</option>
                <option value="free_24h">Free cancellation (24h)</option>
                <option value="partial_refund">Partial refund</option>
                <option value="non_refundable">Non-refundable</option>
              </select>
            </div>
            <div>
              <label htmlFor="ingest-payment" className="block text-xs font-medium text-slate-700 mb-1">
                Payment Terms
              </label>
              <select
                id="ingest-payment"
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value as PaymentTerms)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="pay_at_property">Pay at property</option>
                <option value="reserve_now_pay_later">Reserve now, pay later</option>
                <option value="instant_prepay">Instant prepay</option>
              </select>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-rose-700">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              Resolve & Add to Catalog
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
