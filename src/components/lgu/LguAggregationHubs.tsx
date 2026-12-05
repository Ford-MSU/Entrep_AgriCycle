import { useMemo, useState } from 'react';
import { ArrowLeft, Info, Layers, MapPin, Eye } from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { formatDateShort, formatQuantity } from '../../lib/format';
import type { BiomassRecord } from '../../types/agricycle';

interface LguAggregationHubsProps {
  records: BiomassRecord[];
  onViewOnMap: (recordId: string) => void;
}

export function LguAggregationHubs({
  records,
  onViewOnMap,
}: LguAggregationHubsProps) {
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);

  const groups = useMemo(() => records.filter((r) => r.isAggregationGroup), [records]);
  const activeGroup = groups.find((g) => g.id === selectedGroupId) ?? null;

  if (activeGroup) {
    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={() => setSelectedGroupId(null)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#245D43] hover:underline mb-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Aggregation Hubs</span>
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-2xl font-bold text-[#202B25]">{activeGroup.sourceName}</h2>
              <StatusBadge status={activeGroup.status} />
            </div>
            <p className="text-sm text-[#647067] mt-0.5">
              <span className="font-mono-num">{activeGroup.id}</span> ·{' '}
              {activeGroup.hubName || 'Butuan Central Biomass Hub'} · {activeGroup.barangay}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onViewOnMap(activeGroup.id)}
            className="h-10 px-4 rounded-xl border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] text-sm font-semibold text-[#202B25] inline-flex items-center gap-2 cursor-pointer self-start"
          >
            <MapPin className="w-4 h-4 text-[#245D43]" />
            <span>View on GIS Map</span>
          </button>
        </div>

        <div className="bg-[#EFF5EF] border border-[#C5DBC8] rounded-xl p-4 flex items-start gap-3">
          <Info className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-[#202B25]">
            <strong>Information-Level Aggregation:</strong> This hub grouping consolidates verified records created by the Cooperative Hub for planning visibility. It does not indicate that physical biomass has already been collected, hauled, or stored in a central warehouse.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 bg-[#245D43] text-white rounded-2xl p-6 space-y-4">
            <div>
              <span className="text-xs text-white/80 block">
                Eligible Available Supply Represented
              </span>
              <span className="text-3xl font-bold font-mono-num">
                {formatQuantity(activeGroup.availableQuantity, activeGroup.unit)}
              </span>
              <span className="block text-xs text-white/80 font-mono-num mt-1">
                Total Grouped Reported: {formatQuantity(activeGroup.reportedQuantity, activeGroup.unit)}
              </span>
            </div>
            <dl className="space-y-2 pt-3 border-t border-white/15 text-sm">
              <div className="flex justify-between">
                <dt className="text-white/80">Biomass Type</dt>
                <dd className="font-semibold">{activeGroup.biomassType}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-white/80">Contributing Sources</dt>
                <dd className="font-semibold font-mono-num">
                  {activeGroup.memberSources?.length ?? 0}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-white/80">Last Updated</dt>
                <dd className="font-semibold">{formatDateShort(activeGroup.lastUpdatedAt)}</dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-8 bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-[#202B25]">
              Grouped Member Records (Read-Only View)
            </h3>
            <div className="divide-y divide-[#E1E8E2] border border-[#E1E8E2] rounded-xl overflow-hidden">
              {(activeGroup.memberSources ?? []).map((m, idx) => (
                <div
                  key={idx}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white"
                >
                  <div>
                    <p className="font-semibold text-[#202B25] text-sm">
                      {m.sourceName}{' '}
                      {m.recordId && (
                        <span className="font-mono-num text-xs text-[#647067]">({m.recordId})</span>
                      )}
                    </p>
                    <p className="text-xs text-[#647067]">
                      Brgy. {m.barangay} · Window: {m.availabilityWindow}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num text-sm font-bold text-[#245D43]">
                      {formatQuantity(m.availableQuantity, m.unit)}
                    </span>
                    <StatusBadge status={m.status} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#202B25]">Aggregation Hubs</h2>
          <p className="text-sm text-[#647067] mt-0.5">
            Read-only overview of consolidated biomass supply groupings managed by the Cooperative Hub.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] text-xs font-semibold text-[#245D43] shrink-0">
          <Eye className="w-3.5 h-3.5" />
          <span>Information Viewing Only</span>
        </span>
      </div>

      <div className="bg-[#EFF5EF] border border-[#C5DBC8] rounded-xl px-4 py-3 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm text-[#202B25]">
          <strong>Information-Level Aggregation:</strong> Aggregation Hubs display grouped availability from verified contributor records. They do not imply physical biomass has already been hauled or stored at a warehouse. Only the Cooperative Coordinator creates or updates hub groups.
        </p>
      </div>

      {groups.length === 0 ? (
        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-10 text-center text-sm text-[#647067]">
          No aggregation hub groups have been published by the cooperative yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {groups.map((grp) => (
            <article
              key={grp.id}
              className="bg-white border border-[#E1E8E2] rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num text-xs font-bold text-[#245D43] inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" />
                    {grp.id}
                  </span>
                  <StatusBadge status={grp.status} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[#202B25]">{grp.sourceName}</h3>
                  <p className="text-xs text-[#647067] mt-0.5">
                    {grp.biomassType} · {grp.hubName || 'Butuan Central Hub'} · {grp.barangay}
                  </p>
                </div>
                <dl className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E1E8E2] text-xs">
                  <div>
                    <dt className="text-[#647067]">Contributing Sources</dt>
                    <dd className="font-semibold text-[#202B25] font-mono-num">
                      {grp.memberSources?.length ?? 0} verified
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#647067]">Grouped Reported</dt>
                    <dd className="font-semibold text-[#202B25] font-mono-num">
                      {formatQuantity(grp.reportedQuantity, grp.unit)}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[#647067]">Available Quantity Represented</dt>
                    <dd className="text-base font-bold text-[#245D43] font-mono-num">
                      {formatQuantity(grp.availableQuantity, grp.unit)}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E1E8E2]">
                <span className="text-xs text-[#647067]">
                  Updated {formatDateShort(grp.lastUpdatedAt)}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onViewOnMap(grp.id)}
                    className="px-3 py-1.5 rounded-lg border border-[#E1E8E2] hover:bg-[#F7F8F5] text-xs font-semibold text-[#202B25] cursor-pointer"
                  >
                    Map
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedGroupId(grp.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#245D43] hover:bg-[#1D4C37] text-white text-xs font-semibold cursor-pointer"
                  >
                    Inspect Members
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
