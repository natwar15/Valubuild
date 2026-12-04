import React, { useEffect, useState, useCallback } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
} from '@vis.gl/react-google-maps';
import { MapPin, Compass, ExternalLink, Search, AlertCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatGbp } from '../utils/valuationEngine';
import type { Cell, ListingsSummary } from '../shared/marketStats';

// Pins sit near the middle of each region (not on one city), so neighbouring
// regions such as Wales and the South West no longer sit on top of each other.
const REGION_CENTROIDS: Record<string, { lat: number; lng: number }> = {
  'London & South East': { lat: 51.3, lng: -0.4 },
  Midlands: { lat: 52.65, lng: -1.75 },
  'North West': { lat: 53.85, lng: -2.65 },
  'Yorkshire & Humber': { lat: 53.95, lng: -1.2 },
  'South West': { lat: 50.85, lng: -3.4 },
  'East of England': { lat: 52.35, lng: 0.7 },
  Scotland: { lat: 56.4, lng: -4.0 },
  Wales: { lat: 52.3, lng: -3.75 },
  'North East': { lat: 54.85, lng: -1.75 },
};

// Frames the whole of Great Britain whatever the size of the screen.
const GB_BOUNDS = { north: 58.8, south: 49.9, west: -6.4, east: 1.9 };

const SHORT_NAMES: Record<string, string> = {
  'London & South East': 'London & SE',
  'Yorkshire & Humber': 'Yorkshire',
  'East of England': 'East',
};

interface GroundedPlace {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets: Array<{ text?: string; uri?: string }>;
}

interface UkDentalMapProps {
  defaultRegion?: string;
}

export const UkDentalMap: React.FC<UkDentalMapProps> = ({
  defaultRegion = 'Yorkshire & Humber',
}) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  // One pin per region, built from public listing aggregates (never individual practices).
  const [regionCells, setRegionCells] = useState<Cell[]>([]);
  const [selectedPin, setSelectedPin] = useState<(Cell & { position: { lat: number; lng: number } }) | null>(null);

  // Google Maps Grounding local catchment intelligence state
  const [catchmentRegion, setCatchmentRegion] = useState<string>(defaultRegion);
  const [customTown, setCustomTown] = useState<string>('');
  const [loadingCatchment, setLoadingCatchment] = useState(false);
  const [catchmentMarkdown, setCatchmentMarkdown] = useState<string>('');
  const [groundedPlaces, setGroundedPlaces] = useState<GroundedPlace[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [regionsLoading, setRegionsLoading] = useState(true);
  const [regionsError, setRegionsError] = useState<string | null>(null);

  const loadRegions = useCallback(async () => {
    setRegionsLoading(true);
    setRegionsError(null);
    try {
      const res = await apiFetch<{ summary: ListingsSummary }>('/api/market/summary');
      setRegionCells(res.summary.byRegion || []);
    } catch (err) {
      setRegionsError(err instanceof Error ? err.message : 'Unable to load regional prices.');
    } finally {
      setRegionsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRegions();
  }, [loadRegions]);

  const mappedPins = regionCells
    .filter((c) => !c.suppressed && REGION_CENTROIDS[c.key])
    .map((c) => ({ ...c, position: REGION_CENTROIDS[c.key] }));

  // Same regions as a table, highest goodwill first: readable on a phone and
  // still useful if the map itself can't load.
  const tableRows = [...mappedPins].sort(
    (a, b) => (b.goodwillPctFees?.median ?? -1) - (a.goodwillPctFees?.median ?? -1),
  );
  const hiddenRegions = regionCells.filter((c) => c.suppressed).map((c) => c.key);

  const selectRegion = (pin: (typeof mappedPins)[number]) => {
    setSelectedPin(pin);
    setCatchmentRegion(pin.key);
  };

  const handleRunCatchmentAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoadingCatchment(true);
    setError(null);

    const coords = REGION_CENTROIDS[catchmentRegion] || { lat: 53.96, lng: -1.35 };
    const locationQuery = customTown.trim()
      ? `${customTown.trim()}, ${catchmentRegion}, UK`
      : `${catchmentRegion}, UK`;

    try {
      const res = await apiFetch<{
        analysisMarkdown: string;
        places: GroundedPlace[];
      }>('/api/ai/catchment-intelligence', {
        method: 'POST',
        body: JSON.stringify({
          region: catchmentRegion,
          locationQuery,
          latitude: coords.lat,
          longitude: coords.lng,
        }),
      });

      setCatchmentMarkdown(res.analysisMarkdown || '');
      setGroundedPlaces(res.places || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run local catchment analysis.');
    } finally {
      setLoadingCatchment(false);
    }
  };

  return (
    <div className="space-y-8 text-left">
      {/* Interactive UK Anonymised Dental Valuation Map */}
      <div className="bg-white border rounded-[6px] p-6 sm:p-8 space-y-5" style={{ borderColor: 'var(--color-border)' }}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b" style={{ borderColor: 'var(--color-border)' }}>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#FAF5EE] text-[#A6521C] border border-[#D6BC9E]">
              UK Regional Valuation Map
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold mt-2 text-[#26231E]" style={{ fontFamily: 'var(--font-heading)' }}>
              Practice prices across Great Britain
            </h2>
            <p className="text-sm text-[#6B6459] mt-1">
              One pin per region, summarising public broker listings. Each pin shows goodwill as a share of fees, the fairest way to compare regions because practices differ in size. Click a pin or a row for the median asking price. Regions with fewer than 5 listings are not shown.
            </p>
          </div>

        </div>

        {regionsError && (
          <div className="p-3.5 rounded-[6px] bg-red-50 border border-red-200 text-xs text-red-800 flex items-start justify-between gap-2">
            <span className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>Regional prices could not be loaded: {regionsError}</span>
            </span>
            <button type="button" onClick={loadRegions} className="font-bold underline flex-shrink-0">
              Try again
            </button>
          </div>
        )}

        {!apiKey ? (
          <div className="h-[360px] rounded-[6px] border bg-[#FAF8F4] flex flex-col items-center justify-center p-6 text-center" style={{ borderColor: 'var(--color-border)' }}>
            <MapPin className="w-8 h-8 text-[#A6521C] mb-2" />
            <p className="text-sm font-bold text-[#26231E]">The map is not available right now</p>
            <p className="text-xs text-[#6B6459] max-w-md mt-1">
              The regional prices are listed in the table below.
            </p>
          </div>
        ) : (
          <div className="relative w-full h-[420px] sm:h-[560px] rounded-[6px] overflow-hidden border" style={{ borderColor: 'var(--color-border)' }}>
            {regionsLoading && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 px-3 py-1.5 rounded-full bg-white/95 border text-xs text-[#6B6459] shadow-sm" style={{ borderColor: 'var(--color-border)' }}>
                Loading regional prices…
              </div>
            )}
            <APIProvider apiKey={apiKey} language="en-GB" region="GB">
              <GoogleMap
                defaultBounds={GB_BOUNDS}
                mapId="DEMO_MAP_ID"
                // "cooperative" lets people scroll the page past the map on a
                // phone (one finger scrolls the page, two fingers move the map).
                gestureHandling="cooperative"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                className="w-full h-full"
              >
                {mappedPins.map((pin) => (
                  <AdvancedMarker
                    key={pin.key}
                    position={pin.position}
                    title={`${pin.key}: click for prices`}
                    onClick={() => selectRegion(pin)}
                    zIndex={selectedPin?.key === pin.key ? 10 : 1}
                  >
                    <div className="flex flex-col items-center cursor-pointer select-none">
                      <div
                        className={`px-2 py-1 rounded-[4px] text-[11px] leading-tight font-bold shadow-md border whitespace-nowrap ${
                          selectedPin?.key === pin.key
                            ? 'bg-[#26231E] text-white border-[#26231E]'
                            : 'bg-[#A6521C] text-white border-white'
                        }`}
                      >
                        {SHORT_NAMES[pin.key] || pin.key}
                        {pin.goodwillPctFees?.median != null && (
                          <span className="ml-1 font-normal opacity-90">{Math.round(pin.goodwillPctFees.median)}%</span>
                        )}
                      </div>
                      <div className="w-0 h-0 border-l-[6px] border-r-[6px] border-t-[7px] border-l-transparent border-r-transparent border-t-[#A6521C]" />
                    </div>
                  </AdvancedMarker>
                ))}

                {selectedPin && (
                  <InfoWindow
                    position={selectedPin.position}
                    pixelOffset={[0, -34]}
                    onCloseClick={() => setSelectedPin(null)}
                  >
                    <div className="p-1 min-w-[210px] text-left text-[#26231E]">
                      <p className="text-xs font-bold">{selectedPin.key}</p>
                      <p className="text-[11px] text-[#6B6459]">{selectedPin.n} listings</p>
                      <div className="mt-2 pt-2 border-t border-gray-200 flex justify-between text-xs">
                        <span>Median asking:</span>
                        <strong>{selectedPin.askingGbp?.median != null ? formatGbp(selectedPin.askingGbp.median) : '–'}</strong>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span>Goodwill % of fees:</span>
                        <strong className="text-[#A6521C]">
                          {selectedPin.goodwillPctFees?.median != null ? `${Math.round(selectedPin.goodwillPctFees.median)}%` : '–'}
                        </strong>
                      </div>
                    </div>
                  </InfoWindow>
                )}
              </GoogleMap>
            </APIProvider>
          </div>
        )}

        {tableRows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left text-[#26231E]">
              <thead>
                <tr className="border-b text-[11px] uppercase tracking-wider text-[#6B6459]" style={{ borderColor: 'var(--color-border)' }}>
                  <th className="py-2 pr-3 font-bold">Region</th>
                  <th className="py-2 pr-3 font-bold text-right">Goodwill % of fees</th>
                  <th className="py-2 pr-3 font-bold text-right">Median asking</th>
                  <th className="py-2 font-bold text-right">Listings</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((row) => (
                  <tr
                    key={row.key}
                    onClick={() => selectRegion(row)}
                    className={`border-b cursor-pointer hover:bg-[#FAF5EE] ${selectedPin?.key === row.key ? 'bg-[#FAF5EE]' : ''}`}
                    style={{ borderColor: 'var(--color-border)' }}
                  >
                    <td className="py-2 pr-3 font-bold">{row.key}</td>
                    <td className="py-2 pr-3 text-right font-bold text-[#A6521C]">
                      {row.goodwillPctFees?.median != null ? `${Math.round(row.goodwillPctFees.median)}%` : '–'}
                    </td>
                    <td className="py-2 pr-3 text-right">
                      {row.askingGbp?.median != null ? formatGbp(row.askingGbp.median) : '–'}
                    </td>
                    <td className="py-2 text-right text-[#6B6459]">{row.n}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {hiddenRegions.length > 0 && (
              <p className="text-[11px] text-[#6B6459] mt-2">
                Not enough listings to show: {hiddenRegions.join(', ')}.
              </p>
            )}
          </div>
        )}
      </div>

      {/* GOOGLE MAPS GROUNDING: LOCAL CATCHMENT & COMPETITOR INTELLIGENCE */}
      <div className="bg-white border rounded-[6px] p-6 sm:p-8 space-y-6" style={{ borderColor: 'var(--color-border)' }}>
        <div className="pb-4 border-b" style={{ borderColor: 'var(--color-border)' }}>
          <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
            Maps-Grounded Local Catchment Intelligence
          </span>
          <h3 className="text-xl sm:text-2xl font-bold mt-2 text-[#26231E] flex items-center gap-2" style={{ fontFamily: 'var(--font-heading)' }}>
            <Compass className="w-5 h-5 text-[#A6521C]" />
            Assess Local Dental Competitors &amp; Buyer Demand
          </h3>
          <p className="text-xs sm:text-sm text-[#6B6459] mt-1">
            Query live Google Maps clinic data around any UK town or region to evaluate local competitor density, private vs NHS positioning, and corporate acquisition appeal.
          </p>
        </div>

        <form onSubmit={handleRunCatchmentAnalysis} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label className="block text-[11px] font-bold uppercase text-[#6B6459] mb-1">
              UK Region
            </label>
            <select
              value={catchmentRegion}
              onChange={(e) => setCatchmentRegion(e.target.value)}
              className="w-full px-3 py-2.5 text-xs rounded-[4px] border bg-white text-[#26231E]"
              style={{ borderColor: 'var(--color-border)' }}
            >
              {Object.keys(REGION_CENTROIDS).map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5">
            <label className="block text-[11px] font-bold uppercase text-[#6B6459] mb-1">
              Town or Outward Area (Optional)
            </label>
            <input
              type="text"
              value={customTown}
              onChange={(e) => setCustomTown(e.target.value)}
              placeholder="e.g., Leeds, Guildford, Bristol, Solihull"
              className="w-full px-3 py-2.5 text-xs rounded-[4px] border bg-white text-[#26231E]"
              style={{ borderColor: 'var(--color-border)' }}
            />
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={loadingCatchment}
              className="btn-primary w-full !py-2.5 !px-4 text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Search className="w-3.5 h-3.5" />
              {loadingCatchment ? 'Scanning Catchment...' : 'Analyse Local Catchment'}
            </button>
          </div>
          <div className="md:col-span-12 -mt-1">
            <p className="text-[11px] text-[#6B6459]">
              {loadingCatchment
                ? 'Searching Google Maps and writing the report. This usually takes 30 to 60 seconds, please keep this page open.'
                : 'Needs you to be signed in. The report usually takes 30 to 60 seconds.'}
            </p>
          </div>
        </form>

        {error && (
          <div className="p-3.5 rounded-[6px] bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {catchmentMarkdown && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
            <div className="lg:col-span-7 p-5 rounded-[6px] border bg-[#FAF8F4] text-sm text-[#26231E] whitespace-pre-wrap leading-relaxed" style={{ borderColor: 'var(--color-border)' }}>
              {catchmentMarkdown}
            </div>

            <div className="lg:col-span-5 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B6459]">
                Verified Google Maps Places &amp; Reviews ({groundedPlaces.length})
              </h4>
              {groundedPlaces.length === 0 ? (
                <p className="text-xs text-[#6B6459]">No specific place links returned for this query.</p>
              ) : (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {groundedPlaces.map((place, idx) => (
                    <div
                      key={place.placeId || idx}
                      className="p-3.5 rounded-[6px] border bg-[#FAF8F4] space-y-1.5"
                      style={{ borderColor: 'var(--color-border)' }}
                    >
                      <a
                        href={place.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-bold text-[#A6521C] hover:underline flex items-center justify-between gap-2"
                      >
                        <span>{place.title}</span>
                        <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" />
                      </a>
                      {place.reviewSnippets.map((snip, sIdx) => (
                        <div key={sIdx} className="text-[11px] text-[#6B6459] italic">
                          {snip.text && <p>“{snip.text}”</p>}
                          {snip.uri && (
                            <a
                              href={snip.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#A6521C] underline not-italic"
                            >
                              View review on Google Maps
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
