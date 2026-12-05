import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Edit3,
  Lock,
  Plus,
  Power,
  Search,
  X,
  AlertCircle,
} from 'lucide-react';
import { api } from '../../lib/api';
import { formatDateShort } from '../../lib/format';
import { StatusBadge } from '../StatusBadge';
import type { ReferenceCategory, ReferenceDataItem, SafeUser } from '../../types/agricycle';

interface AdminReferenceDataProps {
  currentUser: SafeUser;
  items: ReferenceDataItem[];
  onItemCreated: (item: ReferenceDataItem) => void;
  onItemUpdated: (item: ReferenceDataItem) => void;
  onRefreshLogs: () => void;
}

const CATEGORY_TABS: Array<{ id: ReferenceCategory; label: string; helpText: string }> = [
  {
    id: 'BIOMASS_TYPE',
    label: 'Biomass Types',
    helpText: 'Standardized agricultural & forestry residue types selectable during record entry.',
  },
  {
    id: 'SOURCE_TYPE',
    label: 'Source Types',
    helpText: 'Contributor source classifications used across the Cooperative registry.',
  },
  {
    id: 'UNIT',
    label: 'Units of Measure',
    helpText: 'System-bound units used in automatic metric-ton (MT) supply calculations.',
  },
  {
    id: 'BARANGAY',
    label: 'Barangay / Locations',
    helpText: 'Butuan City barangays and geographic zones for contributor & map lookups.',
  },
  {
    id: 'CONDITION',
    label: 'Biomass Conditions',
    helpText: 'Moisture and physical state classifications (e.g., Dried, Fresh, Sun-Dried).',
  },
  {
    id: 'STORAGE_SETUP',
    label: 'Storage Setups',
    helpText: 'Standardized storage environments reported on biomass records.',
  },
  {
    id: 'AVAILABILITY_CLASS',
    label: 'Availability Classes',
    helpText: 'Core visibility rules controlling external market discovery vs. internal-only supply.',
  },
];

export function AdminReferenceData({
  currentUser,
  items,
  onItemCreated,
  onItemUpdated,
  onRefreshLogs,
}: AdminReferenceDataProps) {
  const [activeCategory, setActiveCategory] = useState<ReferenceCategory>('BIOMASS_TYPE');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Add Value Modal
  const [addOpen, setAddOpen] = useState(false);
  const [addLabel, setAddLabel] = useState('');
  const [addDesc, setAddDesc] = useState('');
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Edit Value Modal
  const [editItem, setEditItem] = useState<ReferenceDataItem | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Activate / Deactivate Modal
  const [toggleItem, setToggleItem] = useState<ReferenceDataItem | null>(null);
  const [toggleSubmitting, setToggleSubmitting] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const activeTabMeta = CATEGORY_TABS.find((t) => t.id === activeCategory) ?? CATEGORY_TABS[0];

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    items.forEach((item) => {
      map[item.category] = (map[item.category] ?? 0) + 1;
    });
    return map;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (item.category !== activeCategory) return false;
      if (statusFilter === 'ACTIVE' && !item.isActive) return false;
      if (statusFilter === 'INACTIVE' && item.isActive) return false;
      if (q) {
        const hay = `${item.label} ${item.description ?? ''} ${item.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, activeCategory, searchQuery, statusFilter]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setAddError(null);
    if (!addLabel.trim()) {
      setAddError('Reference value name is required.');
      return;
    }
    setAddSubmitting(true);
    try {
      const { item } = await api.createReferenceData({
        actorId: currentUser.id,
        category: activeCategory,
        label: addLabel.trim(),
        description: addDesc.trim() || undefined,
      });
      onItemCreated(item);
      onRefreshLogs();
      setAddOpen(false);
      setAddLabel('');
      setAddDesc('');
      setBanner({
        type: 'success',
        message: `Added "${item.label}" to ${activeTabMeta.label}. Now available in active selection dropdowns.`,
      });
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Unable to add reference value.');
    } finally {
      setAddSubmitting(false);
    }
  };

  const handleEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    setEditError(null);
    if (!editLabel.trim()) {
      setEditError('Reference label cannot be empty.');
      return;
    }
    setEditSubmitting(true);
    try {
      const { item } = await api.updateReferenceData(editItem.id, {
        actorId: currentUser.id,
        label: editItem.systemLocked ? undefined : editLabel.trim(),
        description: editDesc.trim(),
      });
      onItemUpdated(item);
      onRefreshLogs();
      setEditItem(null);
      setBanner({
        type: 'success',
        message: `Updated reference entry "${item.label}".`,
      });
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to update reference value.');
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!toggleItem) return;
    setToggleError(null);
    setToggleSubmitting(true);
    try {
      const { item } = await api.updateReferenceData(toggleItem.id, {
        actorId: currentUser.id,
        isActive: !toggleItem.isActive,
      });
      onItemUpdated(item);
      onRefreshLogs();
      setToggleItem(null);
      setBanner({
        type: 'success',
        message: item.isActive
          ? `Reactivated "${item.label}".`
          : `Deactivated "${item.label}". Existing historical records remain intact.`,
      });
    } catch (err) {
      setToggleError(err instanceof Error ? err.message : 'Unable to update status.');
    } finally {
      setToggleSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {banner && (
        <div
          className={`flex items-center justify-between gap-3 p-4 rounded-xl border text-sm ${
            banner.type === 'success'
              ? 'bg-[#EFF5EF] border-[#C5DBC8] text-[#245D43] font-medium'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-semibold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Governance Safeguard Notice */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
        <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-amber-950 space-y-0.5">
          <p className="font-bold">Cross-Module Reference Data Safeguard</p>
          <p>
            Values managed here standardize Cooperative record entry, Buyer search filters, and LGU analytics. Instead of hard-deleting values used by historical records, deactivate entries to hide them from new selections while preserving existing records. Core calculation units and buyer visibility classifications are system-locked.
          </p>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="bg-white border border-[#E1E8E2] rounded-2xl p-3 flex flex-wrap gap-2">
        {CATEGORY_TABS.map((tab) => {
          const active = tab.id === activeCategory;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveCategory(tab.id);
                setSearchQuery('');
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#245D43] text-white'
                  : 'bg-[#F7F8F5] text-[#202B25] hover:bg-[#EFF5EF]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono-num px-1.5 py-0.5 rounded-md text-[11px] ${
                  active ? 'bg-white/20 text-white' : 'bg-white text-[#647067] border border-[#E1E8E2]'
                }`}
              >
                {categoryCounts[tab.id] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* Category Controls & Table */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-[#E1E8E2] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#245D43]" />
              <h2 className="text-base sm:text-lg font-bold text-[#202B25]">{activeTabMeta.label}</h2>
            </div>
            <p className="text-xs sm:text-sm text-[#647067] mt-0.5">{activeTabMeta.helpText}</p>
          </div>

          <button
            type="button"
            onClick={() => {
              setAddError(null);
              setAddLabel('');
              setAddDesc('');
              setAddOpen(true);
            }}
            className="h-10 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Value</span>
          </button>
        </div>

        <div className="px-5 py-3.5 border-b border-[#E1E8E2] bg-[#F7F8F5] grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-8 relative">
            <Search className="w-4 h-4 text-[#647067] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${activeTabMeta.label.toLowerCase()}...`}
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
            />
          </div>
          <div className="sm:col-span-4">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
              aria-label="Filter reference values by status"
              className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
            >
              <option value="ALL">All Values</option>
              <option value="ACTIVE">Active Only</option>
              <option value="INACTIVE">Inactive Only</option>
            </select>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#647067]">
            No reference values found in this category matching your filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E1E8E2] text-xs font-semibold text-[#647067] bg-[#F7F8F5]/60">
                  <th className="py-3 px-4 w-28">Ref ID</th>
                  <th className="py-3 px-4">Standardized Value</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4 text-center">Linked Records</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Updated</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1E8E2]">
                {filteredItems.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F7F8F5]/50">
                    <td className="py-3.5 px-4 text-xs font-mono-num font-semibold text-[#647067]">
                      {item.id}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[#202B25]">{item.label}</span>
                        {item.systemLocked && (
                          <span
                            title="Protected by system calculation/visibility rules"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#245D43] bg-[#EFF5EF] px-1.5 py-0.5 rounded-md"
                          >
                            <Lock className="w-3 h-3" />
                            <span>Core Rule</span>
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#647067]">
                      {item.description || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono-num text-xs font-semibold text-[#202B25]">
                      {item.usageCount ?? 0}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={item.isActive ? 'ACTIVE' : 'INACTIVE'} />
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#647067] font-mono-num whitespace-nowrap">
                      {formatDateShort(item.updatedAt)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditItem(item);
                            setEditLabel(item.label);
                            setEditDesc(item.description ?? '');
                            setEditError(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] text-xs font-semibold text-[#202B25] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#245D43]" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(item.systemLocked && item.isActive)}
                          onClick={() => {
                            setToggleItem(item);
                            setToggleError(null);
                          }}
                          title={
                            item.systemLocked
                              ? 'Core system calculation/visibility values cannot be deactivated'
                              : item.isActive
                                ? 'Deactivate value'
                                : 'Reactivate value'
                          }
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            item.isActive
                              ? 'border-red-200 bg-red-50/70 hover:bg-red-100 text-red-700'
                              : 'border-[#C5DBC8] bg-[#EFF5EF] hover:bg-[#E1EDE2] text-[#245D43]'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{item.isActive ? 'Deactivate' : 'Activate'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add Reference Value Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <form
            onSubmit={handleCreate}
            className="bg-white border border-[#E1E8E2] rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E1E8E2] pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#202B25]">Add {activeTabMeta.label} Value</h3>
                <p className="text-xs text-[#647067]">Category: {activeCategory}</p>
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Close add reference value"
                className="p-1.5 rounded-lg text-[#647067] hover:bg-[#F7F8F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {addError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                {addError}
              </div>
            )}

            <div>
              <label htmlFor="ref-add-label" className="block text-xs font-semibold text-[#202B25] mb-1">
                Standardized Label *
              </label>
              <input
                id="ref-add-label"
                type="text"
                required
                value={addLabel}
                onChange={(e) => setAddLabel(e.target.value)}
                placeholder="Enter standardized value..."
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
              />
            </div>

            <div>
              <label htmlFor="ref-add-desc" className="block text-xs font-semibold text-[#202B25] mb-1">
                Usage Description
              </label>
              <textarea
                id="ref-add-desc"
                rows={3}
                value={addDesc}
                onChange={(e) => setAddDesc(e.target.value)}
                placeholder="Optional guidance for Cooperative encoders..."
                className="w-full p-3 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="h-10 px-4 rounded-xl border border-[#E1E8E2] text-sm font-semibold text-[#202B25] hover:bg-[#F7F8F5] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addSubmitting}
                className="h-10 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {addSubmitting ? 'Adding...' : 'Add Reference Value'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Reference Value Modal */}
      {editItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <form
            onSubmit={handleEdit}
            className="bg-white border border-[#E1E8E2] rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E1E8E2] pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#202B25]">Edit Reference Entry</h3>
                <p className="text-xs text-[#647067] font-mono-num">{editItem.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditItem(null)}
                aria-label="Close edit reference modal"
                className="p-1.5 rounded-lg text-[#647067] hover:bg-[#F7F8F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                {editError}
              </div>
            )}

            {editItem.systemLocked && (
              <div className="p-3 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] text-xs text-[#245D43]">
                This core entry is bound to system metric-ton conversions or buyer visibility rules, so its label cannot be renamed. You may still update its description.
              </div>
            )}

            <div>
              <label htmlFor="ref-edit-label" className="block text-xs font-semibold text-[#202B25] mb-1">
                Standardized Label
              </label>
              <input
                id="ref-edit-label"
                type="text"
                required
                disabled={Boolean(editItem.systemLocked)}
                value={editLabel}
                onChange={(e) => setEditLabel(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] disabled:bg-[#F7F8F5]"
              />
            </div>

            <div>
              <label htmlFor="ref-edit-desc" className="block text-xs font-semibold text-[#202B25] mb-1">
                Description
              </label>
              <textarea
                id="ref-edit-desc"
                rows={3}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="w-full p-3 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditItem(null)}
                className="h-10 px-4 rounded-xl border border-[#E1E8E2] text-sm font-semibold text-[#202B25] hover:bg-[#F7F8F5] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSubmitting}
                className="h-10 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {editSubmitting ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Activate / Deactivate Reference Confirmation */}
      {toggleItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <div className="bg-white border border-[#E1E8E2] rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#202B25]">
                {toggleItem.isActive ? 'Deactivate Reference Value?' : 'Reactivate Reference Value?'}
              </h3>
              <button
                type="button"
                onClick={() => setToggleItem(null)}
                aria-label="Close reference toggle confirmation"
                className="p-1.5 rounded-lg text-[#647067] hover:bg-[#F7F8F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {toggleError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                {toggleError}
              </div>
            )}

            <p className="text-sm text-[#647067]">
              {toggleItem.isActive ? (
                <>
                  Deactivating <strong>{toggleItem.label}</strong> hides it from future record entry forms. Currently{' '}
                  <strong className="font-mono-num text-[#202B25]">{toggleItem.usageCount ?? 0}</strong> historical record(s) reference this value and will remain fully preserved.
                </>
              ) : (
                <>
                  Reactivating <strong>{toggleItem.label}</strong> makes it selectable again in Cooperative forms and filters.
                </>
              )}
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setToggleItem(null)}
                className="h-10 px-4 rounded-xl border border-[#E1E8E2] text-sm font-semibold text-[#202B25] hover:bg-[#F7F8F5] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={toggleSubmitting}
                onClick={handleToggleStatus}
                className={`h-10 px-4 rounded-xl text-white text-sm font-semibold cursor-pointer disabled:opacity-60 ${
                  toggleItem.isActive
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-[#245D43] hover:bg-[#1D4C37]'
                }`}
              >
                {toggleSubmitting
                  ? 'Updating...'
                  : toggleItem.isActive
                    ? 'Confirm Deactivation'
                    : 'Confirm Activation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
