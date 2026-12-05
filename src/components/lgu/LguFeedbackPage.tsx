import { useMemo, useState, type FormEvent } from 'react';
import {
  MessageSquarePlus,
  Send,
  Info,
  CheckCircle2,
  Eye,
  Database,
  Building2,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { api } from '../../lib/api';
import { formatDateShort, formatDateTime } from '../../lib/format';
import type {
  BiomassRecord,
  FeedbackCategory,
  InstitutionalFeedback,
  SafeUser,
} from '../../types/agricycle';

interface LguFeedbackPageProps {
  user: SafeUser;
  records: BiomassRecord[];
  feedbacks: InstitutionalFeedback[];
  onFeedbackCreated: (fb: InstitutionalFeedback) => void;
  onFeedbackUpdated: (fb: InstitutionalFeedback) => void;
  onOpenRecord: (recordId: string) => void;
}

const FEEDBACK_CATEGORIES: FeedbackCategory[] = [
  'Possible Incorrect Information',
  'Outdated Biomass Availability',
  'Missing Biomass Source',
  'Location Information Concern',
  'Other Institutional Observation',
];

export function LguFeedbackPage({
  user,
  records,
  feedbacks,
  onFeedbackCreated,
  onFeedbackUpdated,
  onOpenRecord,
}: LguFeedbackPageProps) {
  const [selectedId, setSelectedId] = useState<string | null>(feedbacks[0]?.id ?? null);
  const [showNewForm, setShowNewForm] = useState(feedbacks.length === 0);

  // New feedback form state
  const [relatedRecordId, setRelatedRecordId] = useState('');
  const [category, setCategory] = useState<FeedbackCategory>('Possible Incorrect Information');
  const [subject, setSubject] = useState('');
  const [observation, setObservation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Thread follow-up message
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);

  const linkableRecords = useMemo(
    () => records.filter((r) => !r.isAggregationGroup && r.status !== 'DRAFT'),
    [records]
  );

  const activeFeedback =
    feedbacks.find((f) => f.id === selectedId) ?? feedbacks[0] ?? null;

  const handleSubmitNew = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!subject.trim() || !observation.trim()) {
      setFormError('Please provide a subject and detailed institutional observation.');
      return;
    }

    setSubmitting(true);
    try {
      const { feedback } = await api.submitFeedback({
        actorId: user.id,
        relatedRecordId: relatedRecordId || undefined,
        category,
        subject: subject.trim(),
        observation: observation.trim(),
      });
      onFeedbackCreated(feedback);
      setSelectedId(feedback.id);
      setShowNewForm(false);
      setSubject('');
      setObservation('');
      setRelatedRecordId('');
      setFormSuccess(`Observation ${feedback.id} forwarded to the Cooperative Biomass Hub.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit feedback.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendFollowUp = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeFeedback || !replyText.trim()) return;
    setReplyError(null);
    setSendingReply(true);
    try {
      const { feedback } = await api.sendFeedbackMessage(
        activeFeedback.id,
        user.id,
        replyText.trim()
      );
      onFeedbackUpdated(feedback);
      setReplyText('');
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : 'Unable to send follow-up note.');
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Role Boundary */}
      <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#202B25]">
            Institutional Feedback &amp; Coordination
          </h2>
          <p className="text-sm text-[#647067] mt-0.5">
            Coordinate data quality observations, missing barangay sources, or field updates directly with the Cooperative Biomass Hub.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowNewForm((prev) => !prev);
            setFormSuccess(null);
            setFormError(null);
          }}
          className="h-11 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span>{showNewForm ? 'View Feedback Threads' : 'Submit New Observation'}</span>
        </button>
      </div>

      <div className="bg-[#EFF5EF] border border-[#C5DBC8] rounded-xl p-4 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm text-[#202B25]">
          <strong>Institutional Partner Channel:</strong> Submitting feedback sends an observation to the Cooperative Coordinator without modifying official records or exposing private buyer inquiry conversations.
        </p>
      </div>

      {formSuccess && (
        <div className="p-4 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] text-sm text-[#245D43] font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{formSuccess}</span>
        </div>
      )}

      {showNewForm ? (
        <form
          onSubmit={handleSubmitNew}
          className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 max-w-3xl space-y-4"
        >
          <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-3">
            Submit Institutional Observation to Cooperative
          </h3>

          {formError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="fb-cat" className="block text-xs font-semibold text-[#202B25] mb-1.5">
                Observation Category <span className="text-red-600">*</span>
              </label>
              <select
                id="fb-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
                className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
              >
                {FEEDBACK_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="fb-rec" className="block text-xs font-semibold text-[#202B25] mb-1.5">
                Related Biomass Record <span className="font-normal text-[#647067]">(Optional)</span>
              </label>
              <select
                id="fb-rec"
                value={relatedRecordId}
                onChange={(e) => setRelatedRecordId(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
              >
                <option value="">General Office / Area Coordination (No specific record)</option>
                {linkableRecords.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id} — {r.biomassType} ({r.sourceName}, {r.barangay})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="fb-subj" className="block text-xs font-semibold text-[#202B25] mb-1.5">
              Subject <span className="text-red-600">*</span>
            </label>
            <input
              id="fb-subj"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Barangay Ampayon rice straw availability window update"
              className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
            />
          </div>

          <div>
            <label htmlFor="fb-obs" className="block text-xs font-semibold text-[#202B25] mb-1.5">
              Institutional Observation / Field Note <span className="text-red-600">*</span>
            </label>
            <textarea
              id="fb-obs"
              rows={4}
              value={observation}
              onChange={(e) => setObservation(e.target.value)}
              placeholder="Share field verification observations, new agricultural association leads, or suggested record rechecks for the Cooperative Coordinator..."
              className="w-full p-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            {feedbacks.length > 0 && (
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                className="h-11 px-4 rounded-xl border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] text-sm font-semibold text-[#202B25] cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="h-11 px-5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'Submitting...' : 'Submit Feedback to Cooperative'}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Queue */}
          <section className="lg:col-span-5 bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[#E1E8E2] bg-[#F7F8F5] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#202B25]">Submitted Observations</h3>
              <span className="font-mono-num text-xs text-[#647067]">{feedbacks.length}</span>
            </div>

            {feedbacks.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#647067]">
                No institutional feedback submitted yet.
              </div>
            ) : (
              <ul className="divide-y divide-[#E1E8E2]">
                {feedbacks.map((fb) => {
                  const isActive = activeFeedback?.id === fb.id;
                  return (
                    <li key={fb.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(fb.id)}
                        className={`w-full text-left p-4 transition-colors cursor-pointer ${
                          isActive ? 'bg-[#EFF5EF]' : 'hover:bg-[#F7F8F5]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-mono-num text-xs font-bold text-[#245D43]">
                            {fb.id}
                          </span>
                          <StatusBadge status={fb.status} />
                        </div>
                        <p className="text-sm font-bold text-[#202B25] line-clamp-1">
                          {fb.subject}
                        </p>
                        <p className="text-xs text-[#647067] mt-0.5">
                          {fb.category}
                          {fb.relatedRecordId ? ` · ${fb.relatedRecordId}` : ''}
                        </p>
                        <p className="text-xs text-[#647067] mt-1 font-mono-num">
                          Updated {formatDateShort(fb.updatedAt)}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Right Thread Detail */}
          <section className="lg:col-span-7 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-5">
            {!activeFeedback ? (
              <p className="text-sm text-[#647067]">
                Select an institutional feedback item to view cooperative responses and coordination notes.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E1E8E2] pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#647067]">
                      <span className="font-mono-num font-bold text-[#245D43]">
                        {activeFeedback.id}
                      </span>
                      <span>·</span>
                      <span>{activeFeedback.category}</span>
                    </div>
                    <h3 className="text-lg font-bold text-[#202B25]">{activeFeedback.subject}</h3>
                    <p className="text-xs text-[#647067]">
                      Submitted by {activeFeedback.lguUserName} ({activeFeedback.lguOrganization})
                    </p>
                  </div>
                  <StatusBadge status={activeFeedback.status} />
                </div>

                {activeFeedback.relatedRecordId && (
                  <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-xs">
                      <Database className="w-4 h-4 text-[#245D43]" />
                      <span>
                        Linked Biomass Record:{' '}
                        <strong className="font-mono-num text-[#245D43]">
                          {activeFeedback.relatedRecordId}
                        </strong>
                        {activeFeedback.relatedBiomassType
                          ? ` (${activeFeedback.relatedBiomassType})`
                          : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenRecord(activeFeedback.relatedRecordId!)}
                      className="text-xs font-semibold text-[#245D43] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Inspect Record</span>
                    </button>
                  </div>
                )}

                {/* Conversation Thread */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-[#647067]">
                    Coordination Thread
                  </h4>
                  <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                    {activeFeedback.messages.map((msg) => {
                      const isCoop = msg.senderRole === 'COORDINATOR';
                      return (
                        <div
                          key={msg.id}
                          className={`p-3.5 rounded-xl border text-sm ${
                            isCoop
                              ? 'bg-[#EFF5EF] border-[#C5DBC8]'
                              : 'bg-[#F7F8F5] border-[#E1E8E2]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs mb-1">
                            <span className="font-bold text-[#202B25] inline-flex items-center gap-1.5">
                              <Building2 className="w-3.5 h-3.5 text-[#245D43]" />
                              {msg.senderName} ·{' '}
                              {isCoop ? 'Cooperative Biomass Hub' : 'LGU Partner'}
                            </span>
                            <span className="text-[#647067] font-mono-num">
                              {formatDateTime(msg.createdAt)}
                            </span>
                          </div>
                          <p className="text-[#202B25] leading-relaxed">{msg.body}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {activeFeedback.status !== 'CLOSED' && (
                  <form
                    onSubmit={handleSendFollowUp}
                    className="space-y-2.5 pt-3 border-t border-[#E1E8E2]"
                  >
                    {replyError && (
                      <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                        {replyError}
                      </p>
                    )}
                    <label
                      htmlFor="fb-followup"
                      className="block text-xs font-semibold text-[#202B25]"
                    >
                      Send Follow-up Note to Cooperative
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        id="fb-followup"
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Add clarification or field update..."
                        className="flex-1 h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                      />
                      <button
                        type="submit"
                        disabled={sendingReply || !replyText.trim()}
                        className="h-11 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-4 h-4" />
                        <span>{sendingReply ? 'Sending...' : 'Send Note'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
