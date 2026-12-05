import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { MapPin, ArrowRight, Info, Layers } from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { formatAvailabilityWindow, formatDateShort, formatQuantity } from '../../lib/format';
import type { BiomassRecord } from '../../types/agricycle';

interface LguBiomassMapProps {
  records: BiomassRecord[];
  initialSelectedId?: string | null;
  onViewRecord: (record: BiomassRecord) => void;
}

export function LguBiomassMap({
  records,
  initialSelectedId,
  onViewRecord,
}: LguBiomassMapProps) {
  const mappableRecords = useMemo(
    () => records.filter((r) => r.status !== 'DRAFT'),
    [records]
  );

  const [selectedType, setSelectedType] = useState('ALL');
  const [selectedBarangay, setSelectedBarangay] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedAvail, setSelectedAvail] = useState('ALL');
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(
    initialSelectedId ?? mappableRecords[0]?.id ?? null
  );

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (initialSelectedId) {
      setSelectedRecordId(initialSelectedId);
    }
  }, [initialSelectedId]);

  const biomassTypes = useMemo(() => {
    const s = new Set(mappableRecords.map((r) => r.biomassType));
    return ['ALL', ...Array.from(s).sort()];
  }, [mappableRecords]);

  const barangays = useMemo(() => {
    const s = new Set(mappableRecords.map((r) => r.barangay));
    return ['ALL', ...Array.from(s).sort()];
  }, [mappableRecords]);

  const filteredRecords = useMemo(() => {
    return mappableRecords.filter((r) => {
      if (selectedType !== 'ALL' && r.biomassType !== selectedType) return false;
      if (selectedBarangay !== 'ALL' && r.barangay !== selectedBarangay) return false;
      if (selectedAvail !== 'ALL' && r.externalAvailability !== selectedAvail) return false;
      if (selectedStatus === 'VALIDATED' && r.status !== 'VALIDATED') return false;
      if (
        selectedStatus === 'PENDING' &&
        r.status !== 'SUBMITTED' &&
        r.status !== 'UNDER_REVIEW'
      ) {
        return false;
      }
      if (
        selectedStatus === 'ATTENTION' &&
        r.status !== 'RETURNED' &&
        r.status !== 'STALE' &&
        r.status !== 'REJECTED'
      ) {
        return false;
      }
      return true;
    });
  }, [mappableRecords, selectedType, selectedBarangay, selectedStatus, selectedAvail]);

  const selectedRecord =
    filteredRecords.find((r) => r.id === selectedRecordId) ?? filteredRecords[0] ?? null;

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [8.953, 125.545],
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    markersLayerRef.current = layerGroup;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    filteredRecords.forEach((rec) => {
      const isSelected = selectedRecord?.id === rec.id;
      let fillColor = '#245D43';
      if (rec.isAggregationGroup) {
        fillColor = '#1D4ED8';
      } else if (rec.status === 'SUBMITTED' || rec.status === 'UNDER_REVIEW') {
        fillColor = '#D97706';
      } else if (
        rec.status === 'RETURNED' ||
        rec.status === 'STALE' ||
        rec.status === 'REJECTED' ||
        rec.status === 'UNAVAILABLE'
      ) {
        fillColor = '#DC2626';
      }

      const marker = L.circleMarker([rec.coordinates.lat, rec.coordinates.lng], {
        radius: isSelected ? 12 : 9,
        color: '#FFFFFF',
        weight: isSelected ? 3 : 2,
        fillColor,
        fillOpacity: 0.95,
      });

      marker.bindTooltip(
        `<div style="font-size:12px;font-weight:600;">${rec.biomassType}</div>
         <div style="font-size:11px;color:#4B5563;">Brgy. ${rec.barangay} · ${formatQuantity(
           rec.availableQuantity,
           rec.unit
         )} avail.</div>`,
        { direction: 'top', offset: [0, -8] }
      );

      marker.on('click', () => {
        setSelectedRecordId(rec.id);
      });

      marker.addTo(layer);
    });

    if (selectedRecord) {
      map.panTo([selectedRecord.coordinates.lat, selectedRecord.coordinates.lng], {
        animate: true,
      });
    }
  }, [filteredRecords, selectedRecord]);

  return (
    <div className="space-y-4">
      {/* Filter Bar & Legend */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="lgu-map-type" className="block text-xs font-semibold text-[#647067] mb-1">
              Biomass Type
            </label>
            <select
              id="lgu-map-type"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
            >
              {biomassTypes.map((t) => (
                <option key={t} value={t}>
                  {t === 'ALL' ? 'All Biomass Types' : t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="lgu-map-brgy" className="block text-xs font-semibold text-[#647067] mb-1">
              Location (Barangay)
            </label>
            <select
              id="lgu-map-brgy"
              value={selectedBarangay}
              onChange={(e) => setSelectedBarangay(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
            >
              {barangays.map((b) => (
                <option key={b} value={b}>
                  {b === 'ALL' ? 'All Butuan Locations' : b}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="lgu-map-status" className="block text-xs font-semibold text-[#647067] mb-1">
              Validation Status
            </label>
            <select
              id="lgu-map-status"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
            >
              <option value="ALL">All Statuses</option>
              <option value="VALIDATED">Verified Only</option>
              <option value="PENDING">Pending Validation</option>
              <option value="ATTENTION">Returned / Stale / Rejected</option>
            </select>
          </div>

          <div>
            <label htmlFor="lgu-map-avail" className="block text-xs font-semibold text-[#647067] mb-1">
              Availability Classification
            </label>
            <select
              id="lgu-map-avail"
              value={selectedAvail}
              onChange={(e) => setSelectedAvail(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
            >
              <option value="ALL">All Classifications</option>
              <option value="Available to Others / Market">Available to Others / Market</option>
              <option value="Not Available to Others (Internal Only)">
                Internal Use Only
              </option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E1E8E2]">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#202B25]">
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-[#245D43] border-2 border-white shadow-xs inline-block" />
              <span>Verified Record</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-blue-700 border-2 border-white shadow-xs inline-block" />
              <span>Aggregation Hub Group</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-amber-600 border-2 border-white shadow-xs inline-block" />
              <span>Pending Validation</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-red-600 border-2 border-white shadow-xs inline-block" />
              <span>Returned / Stale / Rejected</span>
            </div>
          </div>

          <span className="text-xs text-[#647067] font-mono-num">
            {filteredRecords.length} location{filteredRecords.length === 1 ? '' : 's'} plotted
          </span>
        </div>
      </section>

      {/* Main Map + Selected Location Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden flex flex-col">
          <div
            ref={mapContainerRef}
            className="w-full h-[430px] lg:h-[560px] bg-[#EFF5EF]"
            aria-label="LGU institutional GIS map of biomass sources in Butuan City"
          />
          <div className="px-4 py-2.5 border-t border-[#E1E8E2] bg-[#F7F8F5] flex items-center gap-2 text-xs text-[#647067]">
            <Info className="w-3.5 h-3.5 text-[#245D43] shrink-0" />
            <span>
              Markers display actual stored general source locations for regional agricultural &amp; environmental planning. Private contributor addresses and contacts are not exposed.
            </span>
          </div>
        </div>

        <aside className="lg:col-span-4 flex flex-col gap-4">
          {selectedRecord ? (
            <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono-num text-xs font-semibold text-[#245D43]">
                    {selectedRecord.id}
                  </span>
                  <h3 className="text-lg font-bold text-[#202B25] mt-0.5">
                    {selectedRecord.biomassType}
                  </h3>
                  <p className="text-xs text-[#647067]">
                    Category: {selectedRecord.sourceType}
                  </p>
                </div>
                <StatusBadge status={selectedRecord.status} />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] p-3">
                  <span className="text-xs text-[#647067] block">Reported Qty</span>
                  <span className="text-base font-bold text-[#202B25] font-mono-num">
                    {formatQuantity(selectedRecord.reportedQuantity, selectedRecord.unit)}
                  </span>
                </div>
                <div className="rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] p-3">
                  <span className="text-xs font-semibold text-[#245D43] block">Available Qty</span>
                  <span className="text-base font-bold text-[#245D43] font-mono-num">
                    {formatQuantity(selectedRecord.availableQuantity, selectedRecord.unit)}
                  </span>
                </div>
              </div>

              <dl className="space-y-2.5 text-xs">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
                  <div>
                    <dt className="text-[#647067]">General Location</dt>
                    <dd className="font-semibold text-[#202B25]">
                      Barangay {selectedRecord.barangay}, {selectedRecord.city}
                    </dd>
                    <dd className="text-[#647067] font-mono-num">
                      {selectedRecord.coordinates.lat.toFixed(4)},{' '}
                      {selectedRecord.coordinates.lng.toFixed(4)}
                    </dd>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E1E8E2]">
                  <div>
                    <dt className="text-[#647067]">Availability Period</dt>
                    <dd className="font-medium text-[#202B25]">
                      {formatAvailabilityWindow(
                        selectedRecord.availabilityStart,
                        selectedRecord.availabilityEnd
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#647067]">Last Updated</dt>
                    <dd className="font-medium text-[#202B25]">
                      {formatDateShort(selectedRecord.lastUpdatedAt)}
                    </dd>
                  </div>
                </div>
              </dl>

              <button
                type="button"
                onClick={() => onViewRecord(selectedRecord)}
                className="w-full h-10 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>
                  {selectedRecord.isAggregationGroup
                    ? 'View Aggregation Hub'
                    : 'View Record Details & Feedback'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="bg-white border border-[#E1E8E2] rounded-2xl p-6 text-center text-sm text-[#647067]">
              No biomass locations match your selected filters.
            </div>
          )}

          {/* Location Selector List */}
          <div className="bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden flex-1 flex flex-col">
            <div className="px-4 py-3 border-b border-[#E1E8E2]">
              <span className="text-xs font-bold text-[#202B25]">
                Biomass Locations ({filteredRecords.length})
              </span>
            </div>
            <div className="divide-y divide-[#E1E8E2] max-h-[240px] overflow-y-auto">
              {filteredRecords.map((rec) => {
                const active = selectedRecord?.id === rec.id;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => setSelectedRecordId(rec.id)}
                    className={`w-full text-left px-4 py-2.5 text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                      active ? 'bg-[#EFF5EF]' : 'hover:bg-[#F7F8F5]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#202B25] truncate inline-flex items-center gap-1.5">
                        {rec.isAggregationGroup && (
                          <Layers className="w-3 h-3 text-blue-700 shrink-0" />
                        )}
                        <span>{rec.biomassType}</span>
                        <span className="font-mono-num text-[#647067]">({rec.id})</span>
                      </p>
                      <p className="text-[#647067] truncate">
                        {rec.sourceType} · Brgy. {rec.barangay}
                      </p>
                    </div>
                    <span className="font-mono-num font-bold text-[#245D43] shrink-0">
                      {formatQuantity(rec.availableQuantity, rec.unit)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
