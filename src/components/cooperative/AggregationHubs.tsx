import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Edit3,
  Info,
  Layers,
  MapPin,
  Plus,
  Warehouse,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { DEFAULT_BIOMASS_HUBS } from '../../data/seedData';
import { api } from '../../lib/api';
import { formatDateShort, formatQuantity } from '../../lib/format';
import type {
  BiomassHub,
  BiomassRecord,
  HubAvailabilityStatus,
  HubOwnershipType,
  SafeUser,
} from '../../types/agricycle';

interface AggregationHubsProps {
  user: SafeUser;
  records: BiomassRecord[];
  hubs?: BiomassHub[];
  onHubCreated?: (hub: BiomassHub) => void;
  onHubUpdated?: (hub: BiomassHub) => void;
  onGroupCreated: (group: BiomassRecord) => void;
  onViewOnMap: (recordId: string) => void;
}

const BIOMASS_TYPES = [
  'Rice Husk',
  'Rice Straw',
  'Corn Cob',
  'Corn Stalk/Residue',
  'Coconut Husk',
  'Coconut Shell',
  'Wood Chips',
  'Sawdust',
];

export function AggregationHubs({
  user,
  records,
  hubs: hubsProp,
  onHubCreated,
  onHubUpdated,
  onGroupCreated,
  onViewOnMap,
}: AggregationHubsProps) {
  const hubList = useMemo(
    () => (hubsProp && hubsProp.length > 0 ? hubsProp : DEFAULT_BIOMASS_HUBS),
    [hubsProp]
  );

  const [view, setView] = useState<'list' | 'details' | 'create' | 'hub-form'>('list');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [editingHub, setEditingHub] = useState<BiomassHub | null>(null);

  // Hub form state
  const [hubFormName, setHubFormName] = useState('');
  const [hubOwnershipType, setHubOwnershipType] = useState<HubOwnershipType>('COOPERATIVE_OWNED');
  const [hubPartnerNote, setHubPartnerNote] = useState('');
  const [hubBarangay, setHubBarangay] = useState('');
  const [hubCity, setHubCity] = useState('Butuan City');
  const [hubAddress, setHubAddress] = useState('');
  const [hubServicesText, setHubServicesText] = useState(
    'Physical Aggregation & Weighing, Temporary Storage, Loading Bay'
  );
  const [hubStorageRate, setHubStorageRate] = useState('20');
  const [hubCapacityMt, setHubCapacityMt] = useState('80');
  const [hubAvailableCapacityMt, setHubAvailableCapacityMt] = useState('60');
  const [hubAvailabilityStatus, setHubAvailabilityStatus] =
    useState<HubAvailabilityStatus>('AVAILABLE');
  const [hubPickupWindow, setHubPickupWindow] = useState('Monday – Saturday, 7:30 AM – 4:30 PM');
  const [hubPickupInstructions, setHubPickupInstructions] = useState('');
  const [hubError, setHubError] = useState<string | null>(null);
  const [savingHub, setSavingHub] = useState(false);

  // Create Aggregation Group form state
  const [groupName, setGroupName] = useState('');
  const [hubName, setHubName] = useState(hubList[0]?.name || 'Butuan Central Biomass Hub');
  const [biomassType, setBiomassType] = useState('Rice Husk');
  const [coordinationNotes, setCoordinationNotes] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const groups = useMemo(() => records.filter((r) => r.isAggregationGroup), [records]);

  const alreadyGroupedIds = useMemo(() => {
    const set = new Set<string>();
    groups.forEach((g) => {
      (g.memberRecordIds ?? []).forEach((id) => set.add(id));
    });
    return set;
  }, [groups]);

  const eligibleRecords = useMemo(() => {
    return records.filter(
      (r) =>
        !r.isAggregationGroup &&
        r.status === 'VALIDATED' &&
        r.externalAvailability === 'Available to Others / Market' &&
        r.biomassType === biomassType &&
        !alreadyGroupedIds.has(r.id)
    );
  }, [records, biomassType, alreadyGroupedIds]);

  const selectedRecords = eligibleRecords.filter((r) => selectedIds.includes(r.id));
  const combinedReportedMT = selectedRecords.reduce((s, r) => s + r.reportedMetricTons, 0);
  const combinedAvailableMT = selectedRecords.reduce((s, r) => s + r.availableMetricTons, 0);

  const activeGroup = groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null;

  const toggleRecord = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const openNewHubForm = () => {
    setEditingHub(null);
    setHubFormName('');
    setHubOwnershipType('PARTNER_RENTED');
    setHubPartnerNote('');
    setHubBarangay('');
    setHubCity('Butuan City');
    setHubAddress('');
    setHubServicesText('Physical Aggregation & Handling, Temporary Storage, Loading Bay');
    setHubStorageRate('22');
    setHubCapacityMt('60');
    setHubAvailableCapacityMt('45');
    setHubAvailabilityStatus('AVAILABLE');
    setHubPickupWindow('Monday – Saturday, 8:00 AM – 4:30 PM');
    setHubPickupInstructions('');
    setHubError(null);
    setView('hub-form');
  };

  const openEditHubForm = (hub: BiomassHub) => {
    setEditingHub(hub);
    setHubFormName(hub.name);
    setHubOwnershipType(hub.ownershipType);
    setHubPartnerNote(hub.partnerOrFacilityNote || '');
    setHubBarangay(hub.barangay);
    setHubCity(hub.city);
    setHubAddress(hub.address);
    setHubServicesText(hub.availableServices.join(', '));
    setHubStorageRate(String(hub.storageRatePerMtPerDay));
    setHubCapacityMt(hub.capacityMt !== undefined ? String(hub.capacityMt) : '');
    setHubAvailableCapacityMt(
      hub.availableCapacityMt !== undefined ? String(hub.availableCapacityMt) : ''
    );
    setHubAvailabilityStatus(hub.availabilityStatus);
    setHubPickupWindow(hub.pickupScheduleWindow || '');
    setHubPickupInstructions(hub.pickupInstructions || '');
    setHubError(null);
    setView('hub-form');
  };

  const handleSaveHub = async (e: FormEvent) => {
    e.preventDefault();
    setHubError(null);
    if (!hubFormName.trim() || !hubBarangay.trim() || !hubAddress.trim()) {
      setHubError('Hub name, barangay, and complete address are required.');
      return;
    }
    const rate = Number(hubStorageRate);
    if (!Number.isFinite(rate) || rate < 0) {
      setHubError('Enter a valid customer-facing storage rate (₱/MT/day).');
      return;
    }

    const services = hubServicesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setSavingHub(true);
    try {
      const payload = {
        actorId: user.id,
        name: hubFormName.trim(),
        ownershipType: hubOwnershipType,
        partnerOrFacilityNote: hubPartnerNote.trim() || undefined,
        barangay: hubBarangay.trim(),
        city: hubCity.trim() || 'Butuan City',
        address: hubAddress.trim(),
        availableServices:
          services.length > 0 ? services : ['Physical Aggregation & Handling', 'Temporary Storage'],
        storageRatePerMtPerDay: rate,
        capacityMt: hubCapacityMt ? Number(hubCapacityMt) : undefined,
        availableCapacityMt: hubAvailableCapacityMt ? Number(hubAvailableCapacityMt) : undefined,
        availabilityStatus: hubAvailabilityStatus,
        pickupScheduleWindow: hubPickupWindow.trim() || undefined,
        pickupInstructions: hubPickupInstructions.trim() || undefined,
      };
      if (editingHub) {
        const res = await api.updateHub(editingHub.id, payload);
        onHubUpdated?.(res.hub);
      } else {
        const res = await api.createHub(payload);
        onHubCreated?.(res.hub);
      }
      setView('list');
    } catch (err) {
      setHubError(err instanceof Error ? err.message : 'Unable to save biomass hub.');
    } finally {
      setSavingHub(false);
    }
  };

  const handleCreateGroup = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!groupName.trim()) {
      setError('Please enter a group name.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Select at least one eligible verified record to include in this group.');
      return;
    }

    setSubmitting(true);
    try {
      const { group } = await api.createAggregationGroup({
        actorId: user.id,
        groupName: groupName.trim(),
        hubName: hubName.trim(),
        biomassType,
        memberRecordIds: selectedIds,
        coordinationNotes: coordinationNotes.trim() || undefined,
      });
      onGroupCreated(group);
      setGroupName('');
      setCoordinationNotes('');
      setSelectedIds([]);
      setSelectedGroupId(group.id);
      setView('details');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create aggregation group.');
    } finally {
      setSubmitting(false);
    }
  };

  if (view === 'hub-form') {
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div>
          <button
            type="button"
            onClick={() => setView('list')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#245D43] hover:underline mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Available Hubs</span>
          </button>
          <h2 className="text-2xl font-bold text-[#202B25]">
            {editingHub ? `Edit Biomass Hub (${editingHub.id})` : 'Add Available Biomass Hub'}
          </h2>
          <p className="text-sm text-[#647067] mt-1">
            Register cooperative-owned or partner/rented biomass hubs available for buyer preparation, temporary storage, and pickup.
          </p>
        </div>

        <form onSubmit={handleSaveHub} className="bg-white border border-[#E1E8E2] rounded-2xl p-6 space-y-4">
          {hubError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{hubError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#202B25] mb-1">
                Hub Name <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                value={hubFormName}
                onChange={(e) => setHubFormName(e.target.value)}
                placeholder="e.g. Libertad Covered Partner Warehouse"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202B25] mb-1">
                Facility Ownership Type
              </label>
              <select
                value={hubOwnershipType}
                onChange={(e) => setHubOwnershipType(e.target.value as HubOwnershipType)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] bg-white text-sm"
              >
                <option value="COOPERATIVE_OWNED">Cooperative Biomass Hub</option>
                <option value="PARTNER_RENTED">Partner / Rented Facility</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202B25] mb-1">
                Availability Status
              </label>
              <select
                value={hubAvailabilityStatus}
                onChange={(e) => setHubAvailabilityStatus(e.target.value as HubAvailabilityStatus)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] bg-white text-sm"
              >
                <option value="AVAILABLE">Available</option>
                <option value="LIMITED">Limited Capacity</option>
                <option value="UNAVAILABLE">Unavailable</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#202B25] mb-1">
                Partner or Facility Note (Optional)
              </label>
              <input
                type="text"
                value={hubPartnerNote}
                onChange={(e) => setHubPartnerNote(e.target.value)}
                placeholder="e.g. Partner Warehouse Facility (Agusan Agro-Logistics)"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202B25] mb-1">
                Barangay <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                value={hubBarangay}
                onChange={(e) => setHubBarangay(e.target.value)}
                placeholder="e.g. Libertad"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202B25] mb-1">
                City / Municipality
              </label>
              <input
                type="text"
                value={hubCity}
                onChange={(e) => setHubCity(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#202B25] mb-1">
                Complete Hub Address <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                value={hubAddress}
                onChange={(e) => setHubAddress(e.target.value)}
                placeholder="e.g. National Highway Km. 4, Brgy. Libertad, Butuan City"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202B25] mb-1">
                Customer Storage Rate (₱ / MT / day)
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={hubStorageRate}
                onChange={(e) => setHubStorageRate(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] font-mono-num text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#202B25] mb-1">
                  Total Capacity (MT)
                </label>
                <input
                  type="number"
                  min="0"
                  value={hubCapacityMt}
                  onChange={(e) => setHubCapacityMt(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] font-mono-num text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#202B25] mb-1">
                  Available Capacity (MT)
                </label>
                <input
                  type="number"
                  min="0"
                  value={hubAvailableCapacityMt}
                  onChange={(e) => setHubAvailableCapacityMt(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] font-mono-num text-sm"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#202B25] mb-1">
                Available Services (comma-separated)
              </label>
              <input
                type="text"
                value={hubServicesText}
                onChange={(e) => setHubServicesText(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#202B25] mb-1">
                Pickup Schedule Window
              </label>
              <input
                type="text"
                value={hubPickupWindow}
                onChange={(e) => setHubPickupWindow(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#202B25] mb-1">
                Buyer Pickup Instructions
              </label>
              <textarea
                rows={2}
                value={hubPickupInstructions}
                onChange={(e) => setHubPickupInstructions(e.target.value)}
                placeholder="Instructions for trucks arriving for Buyer Pickup..."
                className="w-full p-3 rounded-xl border border-[#E1E8E2] text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setView('list')}
              className="h-11 px-5 rounded-xl border border-[#E1E8E2] bg-white text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingHub}
              className="h-11 px-5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
            >
              {savingHub ? 'Saving...' : editingHub ? 'Save Hub Changes' : 'Add Biomass Hub'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (view === 'details' && activeGroup) {
    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={() => setView('list')}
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
            <span>View on Map</span>
          </button>
        </div>

        <div className="bg-[#EFF5EF] border border-[#C5DBC8] rounded-xl p-4 flex items-start gap-3">
          <Info className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-[#202B25]">
            <strong>Information-Level Aggregation:</strong> This group consolidates validated contributor records into one informational view. It does not mean the physical biomass has already been collected, hauled, or stored at the hub.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 bg-[#245D43] text-white rounded-2xl p-6 space-y-4">
            <div>
              <span className="text-xs text-white/80 block">Eligible Available Supply</span>
              <span className="text-3xl font-bold font-mono-num">
                {formatQuantity(activeGroup.availableQuantity, activeGroup.unit)}
              </span>
              <span className="block text-xs text-white/80 font-mono-num mt-1">
                Combined Reported: {formatQuantity(activeGroup.reportedQuantity, activeGroup.unit)}
              </span>
            </div>
            <dl className="space-y-2 pt-3 border-t border-white/15 text-sm">
              <div className="flex justify-between">
                <dt className="text-white/80">Biomass Type</dt>
                <dd className="font-semibold">{activeGroup.biomassType}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-white/80">Member Sources</dt>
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
              Grouped Member Records (Original quantities &amp; statuses preserved)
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
                      {m.barangay} · Window: {m.availabilityWindow}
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

  if (view === 'create') {
    return (
      <div className="max-w-4xl mx-auto space-y-5">
        <div>
          <button
            type="button"
            onClick={() => setView('list')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#245D43] hover:underline mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Aggregation Hubs</span>
          </button>
          <h2 className="text-2xl font-bold text-[#202B25]">Create Digital Aggregation Group</h2>
          <p className="text-sm text-[#647067] mt-1">
            Combine verified, ungrouped contributor records into a consolidated informational listing.
          </p>
        </div>

        <form onSubmit={handleCreateGroup} className="space-y-5">
          {error && (
            <div className="flex items-start gap-2.5 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-2.5">
              1. Grouping Criteria
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="grp-name" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                  Group Name <span className="text-red-600">*</span>
                </label>
                <input
                  id="grp-name"
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="e.g. Butuan Rice Husk Consolidation Batch 1"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm"
                />
              </div>
              <div>
                <label htmlFor="grp-hub" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                  Hub / Facility Reference
                </label>
                <select
                  id="grp-hub"
                  value={hubName}
                  onChange={(e) => setHubName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] bg-white text-sm"
                >
                  {hubList.map((h) => (
                    <option key={h.id} value={h.name}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="grp-type" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                  Biomass Type (Filters eligible records) <span className="text-red-600">*</span>
                </label>
                <select
                  id="grp-type"
                  value={biomassType}
                  onChange={(e) => {
                    setBiomassType(e.target.value);
                    setSelectedIds([]);
                  }}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] bg-white text-sm"
                >
                  {BIOMASS_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="grp-notes" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                  Coordination Notes (Optional)
                </label>
                <input
                  id="grp-notes"
                  type="text"
                  value={coordinationNotes}
                  onChange={(e) => setCoordinationNotes(e.target.value)}
                  placeholder="e.g. Consolidated Libertad and Antongalon verified sources"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm"
                />
              </div>
            </div>
          </section>

          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E1E8E2] pb-2.5">
              <div>
                <h3 className="text-base font-bold text-[#202B25]">
                  2. Select Eligible Verified &amp; Ungrouped Records
                </h3>
                <p className="text-xs text-[#647067]">
                  Records already included in another aggregation group are excluded to prevent double-counting.
                </p>
              </div>
              <span className="font-mono-num text-xs font-semibold text-[#245D43]">
                {eligibleRecords.length} eligible
              </span>
            </div>

            {eligibleRecords.length === 0 ? (
              <p className="text-sm text-[#647067] py-4">
                No ungrouped verified records are currently available for {biomassType}.
              </p>
            ) : (
              <div className="space-y-2.5">
                {eligibleRecords.map((rec) => {
                  const checked = selectedIds.includes(rec.id);
                  return (
                    <label
                      key={rec.id}
                      className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#EFF5EF] border-[#245D43]'
                          : 'bg-white border-[#E1E8E2] hover:bg-[#F7F8F5]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRecord(rec.id)}
                          className="accent-[#245D43] w-4 h-4"
                        />
                        <div>
                          <p className="text-sm font-semibold text-[#202B25]">
                            {rec.sourceName}{' '}
                            <span className="font-mono-num text-xs text-[#647067]">({rec.id})</span>
                          </p>
                          <p className="text-xs text-[#647067]">
                            {rec.barangay} · Reported: {formatQuantity(rec.reportedQuantity, rec.unit)}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono-num text-sm font-bold text-[#245D43]">
                        {formatQuantity(rec.availableQuantity, rec.unit)} avail.
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
              <span className="text-[#647067]">
                Calculated Informational Total ({selectedRecords.length} source
                {selectedRecords.length === 1 ? '' : 's'}):
              </span>
              <div className="font-mono-num font-bold text-[#245D43]">
                {combinedAvailableMT.toFixed(2)} MT available{' '}
                <span className="font-normal text-[#647067]">
                  ({combinedReportedMT.toFixed(2)} MT reported)
                </span>
              </div>
            </div>
          </section>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setView('list')}
              className="h-11 px-5 rounded-xl border border-[#E1E8E2] bg-white text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || selectedIds.length === 0}
              className="h-11 px-5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
            >
              {submitting ? 'Creating Group...' : 'Create Aggregation Group'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Section 1: Available Physical Biomass Hubs */}
      <div className="space-y-4">
        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#202B25]">
              Available Biomass Hubs (Cooperative &amp; Partner Facilities)
            </h2>
            <p className="text-sm text-[#647067] mt-0.5">
              Manage cooperative-owned hubs and partner/rented facilities shown to buyers during inquiry and service order preparation.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewHubForm}
            className="h-11 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Biomass Hub</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {hubList.map((hub) => (
            <article
              key={hub.id}
              className="bg-white border border-[#E1E8E2] rounded-2xl p-5 flex flex-col justify-between gap-3.5"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-num text-xs font-bold text-[#245D43] inline-flex items-center gap-1.5">
                    {hub.ownershipType === 'COOPERATIVE_OWNED' ? (
                      <Warehouse className="w-3.5 h-3.5" />
                    ) : (
                      <Building2 className="w-3.5 h-3.5" />
                    )}
                    {hub.id} ·{' '}
                    {hub.ownershipType === 'COOPERATIVE_OWNED'
                      ? 'Cooperative Hub'
                      : 'Partner / Rented Facility'}
                  </span>
                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-md border ${
                      hub.availabilityStatus === 'AVAILABLE'
                        ? 'bg-[#EAF2EC] text-[#203B34] border-[#C6DDD0]'
                        : hub.availabilityStatus === 'LIMITED'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-gray-100 text-gray-600 border-gray-200'
                    }`}
                  >
                    {hub.availabilityStatus === 'AVAILABLE'
                      ? 'Available'
                      : hub.availabilityStatus === 'LIMITED'
                        ? 'Limited Capacity'
                        : 'Unavailable'}
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-bold text-[#202B25]">{hub.name}</h3>
                  <p className="text-xs text-[#647067] mt-0.5">
                    Brgy. {hub.barangay}, {hub.city} — {hub.address}
                  </p>
                  {hub.partnerOrFacilityNote && (
                    <p className="text-xs text-[#3F805B] mt-0.5 font-medium">
                      {hub.partnerOrFacilityNote}
                    </p>
                  )}
                </div>

                <dl className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E1E8E2] text-xs">
                  <div>
                    <dt className="text-[#647067]">Customer Storage Rate</dt>
                    <dd className="font-mono-num font-bold text-[#203B34]">
                      ₱{hub.storageRatePerMtPerDay.toFixed(2)} / MT / day
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#647067]">Available Capacity</dt>
                    <dd className="font-mono-num font-semibold text-[#202B25]">
                      {hub.capacityMt !== undefined
                        ? `${hub.availableCapacityMt ?? hub.capacityMt} / ${hub.capacityMt} MT`
                        : 'Flexible'}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[#647067]">Available Services</dt>
                    <dd className="text-[#202B25] mt-0.5">{hub.availableServices.join(' · ')}</dd>
                  </div>
                </dl>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E1E8E2]">
                <span className="text-xs text-[#647067]">
                  {hub.pickupScheduleWindow || 'Standard daytime pickup window'}
                </span>
                <button
                  type="button"
                  onClick={() => openEditHubForm(hub)}
                  className="px-3 py-1.5 rounded-lg border border-[#E1E8E2] hover:bg-[#F7F8F5] text-xs font-semibold text-[#202B25] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Hub</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Section 2: Digital Information-Level Aggregation Groups */}
      <div className="space-y-4">
        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#202B25]">
              Digital Supply Aggregation Groups
            </h2>
            <p className="text-sm text-[#647067] mt-0.5">
              Information-level consolidation of compatible verified biomass records.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setView('create')}
            className="h-11 px-4 rounded-xl border border-[#245D43] text-[#245D43] hover:bg-[#EFF5EF] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Aggregation Group</span>
          </button>
        </div>

        <div className="bg-[#EFF5EF] border border-[#C5DBC8] rounded-xl px-4 py-3 flex items-start gap-3">
          <Info className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-[#202B25]">
            <strong>Digital / Information-Level Aggregation Only:</strong> Totals below combine reported and available quantities from verified contributor records into one consolidated view. Physical biomass collection, handling, or storage is coordinated through the hubs above under <strong>Biomass Service Orders</strong>.
          </p>
        </div>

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
                    <dt className="text-[#647067]">Member Sources</dt>
                    <dd className="font-semibold text-[#202B25] font-mono-num">
                      {grp.memberSources?.length ?? 0} (Verified)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#647067]">Grouped Reported</dt>
                    <dd className="font-semibold text-[#202B25] font-mono-num">
                      {formatQuantity(grp.reportedQuantity, grp.unit)}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[#647067]">Available Supply Represented</dt>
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
                    onClick={() => {
                      setSelectedGroupId(grp.id);
                      setView('details');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#245D43] hover:bg-[#1D4C37] text-white text-xs font-semibold cursor-pointer"
                  >
                    Details
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
