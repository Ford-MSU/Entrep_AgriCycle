import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { MapPin, ArrowRight, Send, Layers, Info } from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import {
  formatAvailabilityWindow,
  formatDateShort,
  formatPHP,
  formatQuantity,
  getRecordPricePerKg,
} from '../../lib/format';
import type { BiomassRecord } from '../../types/agricycle';

interface BiomassMapProps {
  records: BiomassRecord[];
  initialSelectedId?: string | null;
  onViewDetails: (record: BiomassRecord) => void;
  onSendInquiry: (record: BiomassRecord) => void;
}

export function BiomassMap({
  records,
  initialSelectedId,
  onViewDetails,
  onSendInquiry,
}: BiomassMapProps) {
  const [selectedType, setSelectedType] = useState('ALL');
  const [selectedBarangay, setSelectedBarangay] = useState('ALL');
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(
    initialSelectedId ?? records[0]?.id ?? null
  );

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const biomassTypes = useMemo(() => {
    const s = new Set(records.map((r) => r.biomassType));
    return ['ALL', ...Array.from(s).sort()];
  }, [records]);

  const barangays = useMemo(() => {
    const s = new Set(records.map((r) => r.barangay));
    return ['ALL', ...Array.from(s).sort()];
  }, [records]);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (selectedType !== 'ALL' && r.biomassType !== selectedType) return false;
      if (selectedBarangay !== 'ALL' && r.barangay !== selectedBarangay) return false;
      return true;
    });
  }, [records, selectedType, selectedBarangay]);

  const selectedRecord =
    filteredRecords.find((r) => r.id === selectedRecordId) ?? filteredRecords[0] ?? null;

  // Initialize Leaflet map once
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

  // Update markers whenever filteredRecords or selectedRecordId changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    filteredRecords.forEach((rec) => {
      const isSelected = selectedRecord?.id === rec.id;
      const fillColor = rec.isAggregationGroup ? '#1D4ED8' : '#245D43';

      const marker = L.circleMarker([rec.coordinates.lat, rec.coordinates.lng], {
        radius: isSelected ? 12 : 9,
        color: '#FFFFFF',
        weight: isSelected ? 3 : 2,
        fillColor,
        fillOpacity: 0.95,
      });

      marker.bindTooltip(
        `<div style="font-size:12px;font-weight:600;">${rec.biomassType}</div>
         <div style="font-size:11px;color:#4B5563;">${rec.sourceName} · ${formatQuantity(
           rec.availableQuantity,
           rec.unit
         )}</div>`,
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
      {/* Compact Filter Bar + Legend */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 max-w-xl">
          <div>
            <label htmlFor="map-type-filter" className="block text-xs font-semibold text-[#647067] mb-1">
              Biomass Type
            </label>
            <select
              id="map-type-filter"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25] focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
            >
              {biomassTypes.map((type) => (
                <option key={type} value={type}>
                  {type === 'ALL' ? 'All Biomass Types' : type}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="map-barangay-filter" className="block text-xs font-semibold text-[#647067] mb-1">
              Barangay / Area
            </label>
            <select
              id="map-barangay-filter"
              value={selectedBarangay}
              onChange={(e) => setSelectedBarangay(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25] focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
            >
              {barangays.map((b) => (
                <option key={b} value={b}>
                  {b === 'ALL' ? 'All Butuan Locations' : b}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Readable Legend */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-[#202B25]">
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded-full bg-[#245D43] border-2 border-white shadow-xs inline-block" />
            <span>Verified Source</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded-full bg-blue-700 border-2 border-white shadow-xs inline-block" />
            <span>Hub Aggregation Group</span>
          </div>
        </div>
      </section>

      {/* Main Map + Selected Source Info Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden flex flex-col">
          <div
            ref={mapContainerRef}
            className="w-full h-[420px] lg:h-[540px] bg-[#EFF5EF]"
            aria-label="Interactive GIS map of verified biomass sources in Butuan City"
          />
          <div className="px-4 py-2.5 border-t border-[#E1E8E2] bg-[#F7F8F5] flex items-center gap-2 text-xs text-[#647067]">
            <Info className="w-3.5 h-3.5 text-[#245D43] shrink-0" />
            <span>
              Map markers indicate verified biomass source areas for discovery only; availability is subject to cooperative confirmation.
            </span>
          </div>
        </div>

        {/* Selected Source Details & Quick Selector */}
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
                  <p className="text-xs text-[#647067]">{selectedRecord.sourceName}</p>
                </div>
                <StatusBadge status={selectedRecord.status} />
              </div>

              <div className="rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] p-3.5">
                <span className="text-xs font-semibold text-[#245D43] block">
                  Available Quantity
                </span>
                <span className="text-xl font-bold text-[#245D43] font-mono-num">
                  {formatQuantity(selectedRecord.availableQuantity, selectedRecord.unit)}
                </span>
                <span className="block text-xs text-[#647067] font-mono-num mt-0.5">
                  Reported total: {formatQuantity(selectedRecord.reportedQuantity, selectedRecord.unit)}
                </span>
              </div>

              <dl className="space-y-2.5 text-xs">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
                  <div>
                    <dt className="text-[#647067]">General Location</dt>
                    <dd className="font-semibold text-[#202B25]">
                      {selectedRecord.barangay}, {selectedRecord.city}
                    </dd>
                    <dd className="text-[#647067] font-mono-num">
                      {selectedRecord.coordinates.lat.toFixed(4)},{' '}
                      {selectedRecord.coordinates.lng.toFixed(4)}
                    </dd>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E1E8E2]">
                  <div>
                    <dt className="text-[#647067]">Condition</dt>
                    <dd className="font-medium text-[#202B25]">{selectedRecord.condition}</dd>
                  </div>
                  <div>
                    <dt className="text-[#647067]">Last Updated</dt>
                    <dd className="font-medium text-[#202B25]">
                      {formatDateShort(selectedRecord.lastUpdatedAt)}
                    </dd>
                  </div>
                </div>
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
                  <dt className="text-[#647067]">Price per kg</dt>
                  <dd className="font-mono-num font-bold text-[#202B25]">
                    {formatPHP(getRecordPricePerKg(selectedRecord))}/kg
                  </dd>
                </div>
              </dl>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => onViewDetails(selectedRecord)}
                  className="h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] text-xs font-semibold text-[#202B25] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Details</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onSendInquiry(selectedRecord)}
                  className="h-10 px-3 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Inquiry</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-[#E1E8E2] rounded-2xl p-6 text-center text-sm text-[#647067]">
              No validated biomass locations match your filter selection.
            </div>
          )}

          {/* Compact Matching Locations List */}
          <div className="bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden flex-1 flex flex-col">
            <div className="px-4 py-3 border-b border-[#E1E8E2] flex items-center justify-between">
              <span className="text-xs font-bold text-[#202B25]">
                Visible Biomass Locations ({filteredRecords.length})
              </span>
            </div>
            <div className="divide-y divide-[#E1E8E2] max-h-[220px] overflow-y-auto">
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
                        {rec.isAggregationGroup && <Layers className="w-3 h-3 text-blue-700 shrink-0" />}
                        <span>{rec.biomassType}</span>
                      </p>
                      <p className="text-[#647067] truncate">
                        {rec.sourceName} · {rec.barangay}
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
