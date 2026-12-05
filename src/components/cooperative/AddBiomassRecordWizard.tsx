import { useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, AlertCircle, Plus, ChevronRight } from 'lucide-react';
import { api } from '../../lib/api';
import { formatQuantity, getCatalogPricePerKg } from '../../lib/format';
import type {
  BiomassRecord,
  ContributorSource,
  SafeUser,
  SourceCategory,
} from '../../types/agricycle';

interface AddBiomassRecordWizardProps {
  user: SafeUser;
  sources: ContributorSource[];
  onSourceAdded: (source: ContributorSource) => void;
  onRecordCreated: (record: BiomassRecord) => void;
  onCancel: () => void;
  onViewCreatedRecord: (recordId: string) => void;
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

const BARANGAYS = [
  'Ambago',
  'Ampayon',
  'Anticala',
  'Antongalon',
  'Baan Km. 3',
  'Bancasi',
  'Basag',
  'Bit-os',
  'Bonbon',
  'Doongan',
  'Lemon',
  'Libertad',
  'Los Angeles',
  'Lumbocan',
  'Mahogany',
  'Pangabugan',
  'San Vicente',
  'Sumilihon',
  'Taguibo',
  'Taligaman',
];

export function AddBiomassRecordWizard({
  user,
  sources,
  onSourceAdded,
  onRecordCreated,
  onCancel,
  onViewCreatedRecord,
}: AddBiomassRecordWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1: Source
  const [sourceMode, setSourceMode] = useState<'existing' | 'new'>('existing');
  const [selectedSourceId, setSelectedSourceId] = useState(sources[0]?.id ?? '');
  const [accessNotes, setAccessNotes] = useState('');

  // Inline Register New Source fields
  const [newSourceName, setNewSourceName] = useState('');
  const [newSourceType, setNewSourceType] = useState<SourceCategory>('Agricultural Coop');
  const [newSourceBarangay, setNewSourceBarangay] = useState('Libertad');
  const [newContactPerson, setNewContactPerson] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newSourceAccess, setNewSourceAccess] = useState('');
  const [creatingSource, setCreatingSource] = useState(false);

  // Step 2: Biomass Information
  const [biomassType, setBiomassType] = useState('Rice Husk');
  const [reportedQuantity, setReportedQuantity] = useState('');
  const [unit, setUnit] = useState('Metric Tons (MT)');
  const [condition, setCondition] = useState('Dry (<14% moisture)');
  const [storageSetup, setStorageSetup] = useState('Covered Warehouse');
  const [conditionNotes, setConditionNotes] = useState('');
  const [supplierPriceStatus, setSupplierPriceStatus] = useState<'AWAITING_CONFIRMATION' | 'CONFIRMED'>(
    'CONFIRMED'
  );
  const [supplierPriceAmount, setSupplierPriceAmount] = useState(() =>
    getCatalogPricePerKg('Rice Husk').toFixed(2)
  );
  const [priceCustomized, setPriceCustomized] = useState(false);
  const [supplierPriceUnit, setSupplierPriceUnit] = useState<'per kg' | 'per MT' | 'per 50kg bag'>('per kg');
  const [supplierPriceNote, setSupplierPriceNote] = useState('');

  // Step 3: Utilization & Availability
  const [internalUseQuantity, setInternalUseQuantity] = useState('0');
  const [currentUse, setCurrentUse] = useState('Available / not currently used');
  const [reservedQuantity, setReservedQuantity] = useState('0');
  const [externalAvailability, setExternalAvailability] = useState<
    'Available to Others / Market' | 'Not Available to Others (Internal Only)'
  >('Available to Others / Market');
  const [availabilityStart, setAvailabilityStart] = useState('');
  const [availabilityEnd, setAvailabilityEnd] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdRecord, setCreatedRecord] = useState<BiomassRecord | null>(null);

  const selectedSource = sources.find((s) => s.id === selectedSourceId) ?? null;

  const totalNum = Number(reportedQuantity) || 0;
  const internalNum = Number(internalUseQuantity) || 0;
  const reservedNum = Number(reservedQuantity) || 0;
  const remainingAvailable = Number((totalNum - internalNum - reservedNum).toFixed(2));

  const handleRegisterNewSource = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!newSourceName.trim()) {
      setError('Please enter a source name before saving the contributor.');
      return;
    }

    setCreatingSource(true);
    try {
      const { source } = await api.createSource({
        actorId: user.id,
        name: newSourceName.trim(),
        sourceType: newSourceType,
        barangay: newSourceBarangay,
        contactPerson: newContactPerson.trim() || undefined,
        contactPhone: newContactPhone.trim() || undefined,
        accessNotes: newSourceAccess.trim() || undefined,
      });
      onSourceAdded(source);
      setSelectedSourceId(source.id);
      setAccessNotes(source.accessNotes);
      setSourceMode('existing');
      setNewSourceName('');
      setNewContactPerson('');
      setNewContactPhone('');
      setNewSourceAccess('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register source.');
    } finally {
      setCreatingSource(false);
    }
  };

  const goNext = () => {
    setError(null);
    if (step === 1) {
      if (sourceMode === 'new') {
        setError('Please click "Save New Source" first, or switch to an existing contributor source.');
        return;
      }
      if (!selectedSourceId) {
        setError('Please select a contributor source.');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!biomassType || !reportedQuantity.trim() || totalNum <= 0) {
        setError('Please select a biomass type and enter a positive total reported quantity.');
        return;
      }
      setStep(3);
      return;
    }

    if (step === 3) {
      if (internalNum < 0 || reservedNum < 0) {
        setError('Internal use and reserved quantities cannot be negative.');
        return;
      }
      if (internalNum + reservedNum > totalNum) {
        setError(
          `Internal use (${internalNum}) + Reserved (${reservedNum}) cannot exceed Total Reported Quantity (${totalNum}).`
        );
        return;
      }
      setStep(4);
    }
  };

  const handleSubmitRecord = async (asDraft: boolean) => {
    setError(null);
    setSubmitting(true);
    try {
      const parsedPrice = supplierPriceAmount.trim() ? Number(supplierPriceAmount) : undefined;
      const effectivePrice =
        parsedPrice && parsedPrice > 0 ? parsedPrice : getCatalogPricePerKg(biomassType);
      const { record } = await api.createBiomassRecord({
        actorId: user.id,
        sourceId: selectedSourceId,
        biomassType,
        reportedQuantity: totalNum,
        unit,
        condition,
        conditionNotes: conditionNotes.trim() || undefined,
        storageSetup,
        internalUseQuantity: internalNum,
        currentUse: currentUse.trim() || 'Available / not currently used',
        reservedQuantity: reservedNum,
        externalAvailability,
        availabilityStart: availabilityStart || undefined,
        availabilityEnd: availabilityEnd || undefined,
        accessNotes: accessNotes.trim() || selectedSource?.accessNotes,
        supplierPriceStatus: 'CONFIRMED',
        supplierPriceAmount: effectivePrice,
        supplierPriceUnit: parsedPrice && parsedPrice > 0 ? supplierPriceUnit : 'per kg',
        supplierPriceNote: supplierPriceNote.trim() || undefined,
        asDraft,
      });
      onRecordCreated(record);
      setCreatedRecord(record);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create biomass record.');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdRecord) {
    return (
      <div className="max-w-3xl mx-auto bg-white border border-[#E1E8E2] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#EFF5EF] border border-[#C5DBC8] text-[#245D43] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#245D43]">
              {createdRecord.status === 'DRAFT'
                ? 'Biomass Record Saved as Draft'
                : 'Biomass Record Submitted'}
            </p>
            <h2 className="text-2xl font-bold text-[#202B25]">
              Reference Number:{' '}
              <span className="font-mono-num text-[#245D43]">{createdRecord.id}</span>
            </h2>
            <p className="text-sm text-[#647067] mt-1">
              {createdRecord.status === 'DRAFT'
                ? 'This draft is stored in Sources & Records and can be reviewed anytime.'
                : 'This record is now in SUBMITTED status awaiting verification review before becoming visible to buyers.'}
            </p>
          </div>
        </div>

        <div className="bg-[#F7F8F5] border border-[#E1E8E2] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-xs text-[#647067] block">Source / Contributor</span>
            <span className="font-semibold text-[#202B25]">
              {createdRecord.sourceName} ({createdRecord.barangay})
            </span>
          </div>
          <div>
            <span className="text-xs text-[#647067] block">Biomass Type</span>
            <span className="font-semibold text-[#202B25]">{createdRecord.biomassType}</span>
          </div>
          <div>
            <span className="text-xs text-[#647067] block">Reported Total</span>
            <span className="font-mono-num font-semibold text-[#202B25]">
              {formatQuantity(createdRecord.reportedQuantity, createdRecord.unit)}
            </span>
          </div>
          <div>
            <span className="text-xs text-[#647067] block">Calculated Remaining Available</span>
            <span className="font-mono-num font-bold text-[#245D43]">
              {formatQuantity(createdRecord.availableQuantity, createdRecord.unit)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onViewCreatedRecord(createdRecord.id)}
            className="h-11 px-5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold cursor-pointer"
          >
            Open Record &amp; Validation Review
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="h-11 px-5 rounded-xl border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] text-sm font-semibold text-[#202B25] cursor-pointer"
          >
            Return to Sources &amp; Records
          </button>
        </div>
      </div>
    );
  }

  const steps = [
    { num: 1, label: 'Source Information' },
    { num: 2, label: 'Biomass Information' },
    { num: 3, label: 'Utilization & Availability' },
    { num: 4, label: 'Review & Submit' },
  ] as const;

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#245D43] hover:underline mb-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Sources &amp; Records</span>
        </button>
        <h2 className="text-2xl font-bold text-[#202B25]">Add New Biomass Record</h2>
        <p className="text-sm text-[#647067] mt-1">
          Encode contributor supply availability in 4 guided steps. New records require verification before buyer discovery.
        </p>
      </div>

      {/* Stepper Header */}
      <div className="bg-white border border-[#E1E8E2] rounded-2xl p-3 sm:p-4 grid grid-cols-2 lg:grid-cols-4 gap-2">
        {steps.map((s) => {
          const active = step === s.num;
          const done = step > s.num;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => {
                if (s.num < step) {
                  setError(null);
                  setStep(s.num);
                }
              }}
              className={`px-3 py-2.5 rounded-xl text-left text-xs transition-colors flex items-center gap-2 ${
                active
                  ? 'bg-[#245D43] text-white font-semibold'
                  : done
                    ? 'bg-[#EFF5EF] text-[#245D43] font-semibold cursor-pointer'
                    : 'bg-[#F7F8F5] text-[#647067]'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full text-xs font-mono-num flex items-center justify-center shrink-0 ${
                  active
                    ? 'bg-white text-[#245D43]'
                    : done
                      ? 'bg-[#245D43] text-white'
                      : 'bg-white border border-[#E1E8E2] text-[#647067]'
                }`}
              >
                {s.num}
              </span>
              <span className="truncate">{s.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Step 1: Source Information */}
      {step === 1 && (
        <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E1E8E2] pb-3">
            <div>
              <h3 className="text-lg font-bold text-[#202B25]">Step 1 – Source Information</h3>
              <p className="text-xs text-[#647067]">
                Select an existing biomass contributor or register a new farm, mill, or cooperative.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F7F8F5] border border-[#E1E8E2] rounded-xl">
              <button
                type="button"
                onClick={() => setSourceMode('existing')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  sourceMode === 'existing' ? 'bg-white text-[#245D43] shadow-xs' : 'text-[#647067]'
                }`}
              >
                Choose Existing Source
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('new')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                  sourceMode === 'new' ? 'bg-white text-[#245D43] shadow-xs' : 'text-[#647067]'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Register New Source</span>
              </button>
            </div>
          </div>

          {sourceMode === 'existing' ? (
            <div className="space-y-4">
              <div>
                <label htmlFor="select-source" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                  Select Registered Biomass Source <span className="text-red-600">*</span>
                </label>
                <select
                  id="select-source"
                  value={selectedSourceId}
                  onChange={(e) => {
                    setSelectedSourceId(e.target.value);
                    const found = sources.find((s) => s.id === e.target.value);
                    if (found) setAccessNotes(found.accessNotes);
                  }}
                  className="w-full h-12 px-3.5 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
                >
                  {sources.map((src) => (
                    <option key={src.id} value={src.id}>
                      {src.name} — {src.sourceType} ({src.barangay}, {src.city})
                    </option>
                  ))}
                </select>
              </div>

              {selectedSource && (
                <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-[#647067] block">Contributor Type</span>
                    <span className="font-semibold text-[#202B25]">{selectedSource.sourceType}</span>
                  </div>
                  <div>
                    <span className="text-[#647067] block">Location</span>
                    <span className="font-semibold text-[#202B25]">
                      {selectedSource.barangay}, {selectedSource.city}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#647067] block">Contact Person</span>
                    <span className="font-semibold text-[#202B25]">
                      {selectedSource.contactPerson || 'On file'}
                      {selectedSource.contactPhone ? ` (${selectedSource.contactPhone})` : ''}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="access-notes" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                  Access &amp; Location Notes <span className="text-xs font-normal text-[#647067]">(Optional)</span>
                </label>
                <input
                  id="access-notes"
                  type="text"
                  value={accessNotes}
                  onChange={(e) => setAccessNotes(e.target.value)}
                  placeholder="e.g. Near Km 7 highway, accessible by 6-wheeler trucks"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                />
              </div>
            </div>
          ) : (
            <form onSubmit={handleRegisterNewSource} className="space-y-4 p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
              <p className="text-sm font-bold text-[#202B25]">Register New Contributor Source</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="new-src-name" className="block text-xs font-semibold text-[#202B25] mb-1">
                    Source Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="new-src-name"
                    type="text"
                    value={newSourceName}
                    onChange={(e) => setNewSourceName(e.target.value)}
                    placeholder="e.g. Green Valley Rice Mill"
                    className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="new-src-type" className="block text-xs font-semibold text-[#202B25] mb-1">
                    Contributor Type <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="new-src-type"
                    value={newSourceType}
                    onChange={(e) => setNewSourceType(e.target.value as SourceCategory)}
                    className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm"
                  >
                    <option value="Agricultural Coop">Agricultural Coop</option>
                    <option value="Industrial">Industrial (Mill / Processor)</option>
                    <option value="Farm">Farm</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="new-src-brgy" className="block text-xs font-semibold text-[#202B25] mb-1">
                    Barangay (Butuan City) <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="new-src-brgy"
                    value={newSourceBarangay}
                    onChange={(e) => setNewSourceBarangay(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm"
                  >
                    {BARANGAYS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="new-src-contact" className="block text-xs font-semibold text-[#202B25] mb-1">
                    Contact Person (Optional)
                  </label>
                  <input
                    id="new-src-contact"
                    type="text"
                    value={newContactPerson}
                    onChange={(e) => setNewContactPerson(e.target.value)}
                    placeholder="e.g. Juan dela Cruz"
                    className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="new-src-phone" className="block text-xs font-semibold text-[#202B25] mb-1">
                    Contact Number (Optional)
                  </label>
                  <input
                    id="new-src-phone"
                    type="tel"
                    value={newContactPhone}
                    onChange={(e) => setNewContactPhone(e.target.value)}
                    placeholder="+63 917 000 0000"
                    className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="new-src-access" className="block text-xs font-semibold text-[#202B25] mb-1">
                    Access Notes (Optional)
                  </label>
                  <input
                    id="new-src-access"
                    type="text"
                    value={newSourceAccess}
                    onChange={(e) => setNewSourceAccess(e.target.value)}
                    placeholder="e.g. Concrete barangay road"
                    className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSourceMode('existing')}
                  className="h-10 px-4 rounded-xl border border-[#E1E8E2] bg-white text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingSource}
                  className="h-10 px-4 rounded-xl bg-[#245D43] text-white text-xs font-semibold cursor-pointer"
                >
                  {creatingSource ? 'Saving Source...' : 'Save New Source'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Step 2: Biomass Information */}
      {step === 2 && (
        <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="border-b border-[#E1E8E2] pb-3">
            <h3 className="text-lg font-bold text-[#202B25]">Step 2 – Biomass Information</h3>
            <p className="text-xs text-[#647067]">
              Specify biomass category, total reported quantity, moisture condition, and storage setup.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="wiz-type" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                Biomass Type <span className="text-red-600">*</span>
              </label>
              <select
                id="wiz-type"
                value={biomassType}
                onChange={(e) => {
                  const nextType = e.target.value;
                  setBiomassType(nextType);
                  if (!priceCustomized) {
                    setSupplierPriceAmount(getCatalogPricePerKg(nextType).toFixed(2));
                    setSupplierPriceUnit('per kg');
                  }
                }}
                className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm"
              >
                {BIOMASS_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="wiz-qty" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                Total Reported Quantity <span className="text-red-600">*</span>
              </label>
              <input
                id="wiz-qty"
                type="number"
                min="0.1"
                step="any"
                value={reportedQuantity}
                onChange={(e) => setReportedQuantity(e.target.value)}
                placeholder="e.g. 5"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm font-mono-num"
              />
            </div>
            <div>
              <label htmlFor="wiz-unit" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                Unit of Measurement <span className="text-red-600">*</span>
              </label>
              <select
                id="wiz-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm"
              >
                <option value="Metric Tons (MT)">Metric Tons (MT)</option>
                <option value="Kilograms (kg)">Kilograms (kg)</option>
                <option value="Bags (50kg)">Bags (50kg)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="wiz-cond" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                Biomass Condition
              </label>
              <select
                id="wiz-cond"
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm"
              >
                <option>Dry (&lt;14% moisture)</option>
                <option>Semi-Dry (15–25% moisture)</option>
                <option>Wet / Fresh (&gt;25% moisture)</option>
                <option>Baled / Compacted</option>
                <option>Loose / Bulk Pile</option>
              </select>
            </div>
            <div>
              <label htmlFor="wiz-storage" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                Storage Setup
              </label>
              <select
                id="wiz-storage"
                value={storageSetup}
                onChange={(e) => setStorageSetup(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm"
              >
                <option>Covered Warehouse</option>
                <option>Open Shed (Roof only)</option>
                <option>Open Field (Tarpaulin covered)</option>
                <option>Open Air Pile</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="wiz-cond-notes" className="block text-sm font-semibold text-[#202B25] mb-1.5">
              Condition Notes <span className="text-xs font-normal text-[#647067]">(Optional)</span>
            </label>
            <input
              id="wiz-cond-notes"
              type="text"
              value={conditionNotes}
              onChange={(e) => setConditionNotes(e.target.value)}
              placeholder="e.g. Free of soil debris, stored off-ground on pallets"
              className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm"
            />
          </div>

          <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] space-y-3">
            <div>
              <p className="text-sm font-semibold text-[#202B25]">
                Biomass Selling Price <span className="text-xs font-normal text-[#647067]">(Paid to Contributor)</span>
              </p>
              <p className="text-xs text-[#647067]">
                Pre-filled with the AgriCycle standard price for {biomassType} (₱{getCatalogPricePerKg(biomassType).toFixed(2)}/kg), or enter a contributor-confirmed selling price.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="wiz-price-status" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Price Status
                </label>
                <select
                  id="wiz-price-status"
                  value={supplierPriceStatus}
                  onChange={(e) =>
                    setSupplierPriceStatus(e.target.value as 'AWAITING_CONFIRMATION' | 'CONFIRMED')
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white text-xs"
                >
                  <option value="CONFIRMED">Configured / Confirmed Price</option>
                </select>
              </div>
              <div>
                <label htmlFor="wiz-price-amt" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Selling Price (PHP)
                </label>
                <input
                  id="wiz-price-amt"
                  type="number"
                  min="0"
                  step="any"
                  value={supplierPriceAmount}
                  onChange={(e) => {
                    setPriceCustomized(true);
                    setSupplierPriceAmount(e.target.value);
                  }}
                  placeholder="e.g. 2.50"
                  className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white text-xs font-mono-num"
                />
              </div>
              <div>
                <label htmlFor="wiz-price-unit" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Price Unit
                </label>
                <select
                  id="wiz-price-unit"
                  value={supplierPriceUnit}
                  onChange={(e) =>
                    setSupplierPriceUnit(e.target.value as 'per kg' | 'per MT' | 'per 50kg bag')
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white text-xs"
                >
                  <option value="per kg">per kg</option>
                  <option value="per MT">per MT</option>
                  <option value="per 50kg bag">per 50kg bag</option>
                </select>
              </div>
            </div>
            <input
              type="text"
              value={supplierPriceNote}
              onChange={(e) => setSupplierPriceNote(e.target.value)}
              placeholder="Optional supplier price notes (e.g. ex-mill / farm-gate)"
              className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white text-xs"
            />
          </div>
        </section>
      )}

      {/* Step 3: Utilization & Availability */}
      {step === 3 && (
        <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="border-b border-[#E1E8E2] pb-3">
            <h3 className="text-lg font-bold text-[#202B25]">Step 3 – Utilization &amp; Availability</h3>
            <p className="text-xs text-[#647067]">
              Classify internal producer use and reservations to compute remaining available supply.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="wiz-int-qty" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                Quantity Currently Used (Internal Use)
              </label>
              <input
                id="wiz-int-qty"
                type="number"
                min="0"
                step="any"
                value={internalUseQuantity}
                onChange={(e) => setInternalUseQuantity(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm font-mono-num"
              />
            </div>
            <div>
              <label htmlFor="wiz-int-desc" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                Current Internal Use Description <span className="text-xs font-normal text-[#647067]">(Optional)</span>
              </label>
              <input
                id="wiz-int-desc"
                type="text"
                value={currentUse}
                onChange={(e) => setCurrentUse(e.target.value)}
                placeholder="e.g. Grain dryer fuel, soil conditioning"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm"
              />
            </div>
            <div>
              <label htmlFor="wiz-res-qty" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                Quantity Reserved / Committed
              </label>
              <input
                id="wiz-res-qty"
                type="number"
                min="0"
                step="any"
                value={reservedQuantity}
                onChange={(e) => setReservedQuantity(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm font-mono-num"
              />
            </div>
            <div>
              <label htmlFor="wiz-ext" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                External Availability
              </label>
              <select
                id="wiz-ext"
                value={externalAvailability}
                onChange={(e) =>
                  setExternalAvailability(
                    e.target.value as
                      | 'Available to Others / Market'
                      | 'Not Available to Others (Internal Only)'
                  )
                }
                className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm"
              >
                <option value="Available to Others / Market">Available to Others / Market</option>
                <option value="Not Available to Others (Internal Only)">
                  Not Available to Others (Internal Only)
                </option>
              </select>
            </div>
            <div>
              <label htmlFor="wiz-start" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                Availability Start Date <span className="text-xs font-normal text-[#647067]">(Optional)</span>
              </label>
              <input
                id="wiz-start"
                type="date"
                value={availabilityStart}
                onChange={(e) => setAvailabilityStart(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] text-sm"
              />
            </div>
            <div>
              <label htmlFor="wiz-end" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                Availability End Date <span className="text-xs font-normal text-[#647067]">(Optional)</span>
              </label>
              <input
                id="wiz-end"
                type="date"
                value={availabilityEnd}
                onChange={(e) => setAvailabilityEnd(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] text-sm"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-xs font-semibold text-[#245D43] block">
                Calculated Remaining Available Supply
              </span>
              <span className="text-xs text-[#647067] font-mono-num">
                Total ({totalNum}) − Internal Use ({internalNum}) − Reserved ({reservedNum})
              </span>
            </div>
            <span className="text-xl font-bold text-[#245D43] font-mono-num">
              {formatQuantity(Math.max(0, remainingAvailable), unit)}
            </span>
          </div>
        </section>
      )}

      {/* Step 4: Review and Submit */}
      {step === 4 && (
        <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="border-b border-[#E1E8E2] pb-3">
            <h3 className="text-lg font-bold text-[#202B25]">Step 4 – Review and Submit</h3>
            <p className="text-xs text-[#647067]">
              Confirm all details below. Submitted records enter verification review before appearing to buyers.
            </p>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] text-sm">
            <div>
              <dt className="text-xs text-[#647067]">Contributor Source</dt>
              <dd className="font-semibold text-[#202B25]">
                {selectedSource?.name} ({selectedSource?.barangay})
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#647067]">Biomass Type</dt>
              <dd className="font-semibold text-[#202B25]">{biomassType}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#647067]">Reported Total</dt>
              <dd className="font-mono-num font-semibold text-[#202B25]">
                {formatQuantity(totalNum, unit)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#647067]">Remaining Available Supply</dt>
              <dd className="font-mono-num font-bold text-[#245D43]">
                {formatQuantity(remainingAvailable, unit)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#647067]">Condition &amp; Storage</dt>
              <dd className="text-[#202B25]">
                {condition} · {storageSetup}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#647067]">External Availability</dt>
              <dd className="text-[#202B25]">{externalAvailability}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#647067]">Supplier Selling Price</dt>
              <dd className="text-[#202B25] font-semibold font-mono-num">
                ₱
                {(Number(supplierPriceAmount) > 0
                  ? Number(supplierPriceAmount)
                  : getCatalogPricePerKg(biomassType)
                ).toFixed(2)}{' '}
                {Number(supplierPriceAmount) > 0 ? supplierPriceUnit : 'per kg'}
              </dd>
            </div>
          </dl>
        </section>
      )}

      {/* Navigation Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => (step === 1 ? onCancel() : setStep((s) => (s - 1) as 1 | 2 | 3 | 4))}
          className="h-11 px-5 rounded-xl border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] text-sm font-semibold text-[#202B25] cursor-pointer"
        >
          {step === 1 ? 'Cancel' : 'Back'}
        </button>

        {step < 4 ? (
          <button
            type="button"
            onClick={goNext}
            className="h-11 px-5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Continue</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSubmitRecord(true)}
              className="h-11 px-4 rounded-xl border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] text-sm font-semibold text-[#202B25] cursor-pointer"
            >
              Save as Draft
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSubmitRecord(false)}
              className="h-11 px-5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit Biomass Record'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
