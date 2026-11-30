import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FileCheck2,
  FileText,
  Lock,
  Megaphone,
  Package,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import { formatShortDateTime, useResilink } from '../context/ResilinkContext';
import {
  DepartmentId,
  DisasterIncident,
  ExecutiveRequest,
  ExecutiveRequestCategory,
  ExecutiveRequestPriority,
  ExecutiveRequestStatus,
  SupportingDocumentRef,
} from '../types/resilink';
import {
  TIER_ACCESS_MATRIX,
  canViewReporterDetails,
  getDepartmentBadgeLightClasses,
  getModulePermissions,
  isPendingIntakeIncident,
} from '../utils/permissions';
import {
  AlertBadge,
  FieldInputClass,
  FieldTextareaClass,
  ModalShell,
} from '../components/ModuleChrome';
import {
  ApprovalInspectionModal,
  InspectableQueueItem,
} from '../components/ApprovalInspectionModal';

export const PriorityBadge: React.FC<{ priority: ExecutiveRequestPriority }> = ({ priority }) => {
  const cls =
    priority === 'Critical'
      ? 'bg-[#E11D48]/15 text-[#BE123C] dark:text-rose-300 border-[#E11D48]/35'
      : priority === 'High'
      ? 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40'
      : 'bg-sky-500/12 text-sky-800 dark:text-sky-300 border-sky-500/30';

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-md border whitespace-nowrap ${cls}`}
    >
      {priority === 'Critical' ? (
        <ShieldAlert className="w-3 h-3" />
      ) : priority === 'High' ? (
        <AlertTriangle className="w-3 h-3" />
      ) : (
        <Clock className="w-3 h-3" />
      )}
      <span>{priority}</span>
    </span>
  );
};

export const ExecutiveStatusBadge: React.FC<{ status: ExecutiveRequestStatus }> = ({ status }) => {
  const cls =
    status === 'Approved'
      ? 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30'
      : status === 'Rejected'
      ? 'bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 border-[#E11D48]/30'
      : status === 'Returned for Revision'
      ? 'bg-orange-500/15 text-orange-800 dark:text-orange-300 border-orange-500/35'
      : 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40';

  const icon =
    status === 'Approved' ? (
      <CheckCircle2 className="w-3 h-3" />
    ) : status === 'Rejected' ? (
      <XCircle className="w-3 h-3" />
    ) : status === 'Returned for Revision' ? (
      <RotateCcw className="w-3 h-3" />
    ) : (
      <Clock className="w-3 h-3" />
    );

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md border whitespace-nowrap ${cls}`}
    >
      {icon}
      <span>{status}</span>
    </span>
  );
};

// Reusable Modal for Department Heads / Executive to Submit Major Request / Recommend
export const SubmitMajorRequestModal: React.FC<{
  open: boolean;
  onClose: () => void;
  defaultDepartment?: DepartmentId;
}> = ({ open, onClose, defaultDepartment }) => {
  const { state, activeUser, submitExecutiveRequest, showToast } = useResilink();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExecutiveRequestCategory>('Major Resource Allocation');
  const [department, setDepartment] = useState<DepartmentId>(
    defaultDepartment || activeUser.department
  );
  const [priority, setPriority] = useState<ExecutiveRequestPriority>('High');
  const [description, setDescription] = useState('');
  const [reasonForApproval, setReasonForApproval] = useState('');
  const [recommendation, setRecommendation] = useState('');
  const [attachmentTitle, setAttachmentTitle] = useState('');

  React.useEffect(() => {
    if (open) {
      setTitle('');
      setCategory('Major Resource Allocation');
      setDepartment(
        defaultDepartment ||
          (activeUser.department === 'EXEC' ? 'DMAD' : activeUser.department)
      );
      setPriority('High');
      setDescription('');
      setReasonForApproval('');
      setRecommendation('');
      setAttachmentTitle('');
    }
  }, [open, defaultDepartment, activeUser.department]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const docs: SupportingDocumentRef[] = attachmentTitle.trim()
      ? [
          {
            id: `doc-${Date.now()}`,
            title: attachmentTitle.trim(),
            docType: category === 'Critical Public Advisory' ? 'Alert' : 'Report',
            summary: description.trim(),
            referenceMeta: `${department} Head Endorsement · Attached`,
          },
        ]
      : [];

    const res = submitExecutiveRequest({
      title,
      category,
      department,
      priority,
      description,
      reasonForApproval,
      departmentHeadRecommendation: recommendation,
      supportingDocuments: docs,
    });
    if (!res.ok) {
      showToast(res.error || 'Could not submit major request', 'error');
      return;
    }
    onClose();
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Submit Major Request & Recommendation"
      subtitle="Escalate major disaster response plans, resource allocations, or critical advisories to the Executive Director."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-xs font-semibold mb-1">Request title *</label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Provincial Relief Convoy Mobilization for Taal Lakeshore"
            className={FieldInputClass}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Requesting department *</label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value as DepartmentId)}
              disabled={activeUser.role === 'Department Head'}
              className={FieldInputClass}
            >
              {state.departments
                .filter((d) => d.id !== 'EXEC')
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Request category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExecutiveRequestCategory)}
              className={FieldInputClass}
            >
              <option value="Major Disaster Response">Major Disaster Response</option>
              <option value="Major Resource Allocation">Major Resource Allocation</option>
              <option value="Critical Public Advisory">Critical Public Advisory</option>
              <option value="Interdepartmental Request">Interdepartmental Request</option>
              <option value="Major Operational Plan">Major Operational Plan</option>
              <option value="Consolidated Organizational Report">
                Consolidated Organizational Report
              </option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Priority *</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as ExecutiveRequestPriority)}
              className={FieldInputClass}
            >
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Normal">Normal</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Request description *</label>
          <textarea
            required
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe operational scope, municipalities covered, and resource impact..."
            className={FieldTextareaClass}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Reason for executive approval *</label>
            <textarea
              required
              rows={2}
              value={reasonForApproval}
              onChange={(e) => setReasonForApproval(e.target.value)}
              placeholder="Explain why Executive Director authorization is required..."
              className={FieldTextareaClass}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">
              Department Head&apos;s recommendation *
            </label>
            <textarea
              required
              rows={2}
              value={recommendation}
              onChange={(e) => setRecommendation(e.target.value)}
              placeholder="State your endorsement, readiness check, and proposed action..."
              className={FieldTextareaClass}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">
            Supporting report or document title (optional)
          </label>
          <input
            value={attachmentTitle}
            onChange={(e) => setAttachmentTitle(e.target.value)}
            placeholder="e.g. Malvar Flood Gauge Summary & Warehouse Inventory Sheet"
            className={FieldInputClass}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="tactile px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="tactile inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400"
          >
            <Send className="w-3.5 h-3.5" />
            Submit to Executive Approval Center
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

// Reusable Executive Approval Center Table + Review Modal
export const ExecutiveApprovalTableSection: React.FC<{
  compact?: boolean;
  onOpenFullCenter?: () => void;
}> = ({ compact = false, onOpenFullCenter }) => {
  const {
    state,
    activeUser,
    reviewExecutiveRequest,
    resubmitExecutiveRequest,
    showToast,
  } = useResilink();

  const isExecutive =
    activeUser.role === 'Executive Director' || activeUser.department === 'EXEC';
  const isDeptHead = activeUser.role === 'Department Head';

  const [statusFilter, setStatusFilter] = useState<'All' | ExecutiveRequestStatus>('All');
  const [priorityFilter, setPriorityFilter] = useState<'All' | ExecutiveRequestPriority>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [submitModalOpen, setSubmitModalOpen] = useState(false);

  const [reviewing, setReviewing] = useState<ExecutiveRequest | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<SupportingDocumentRef | null>(null);
  const [decisionPrompt, setDecisionPrompt] = useState<'Reject' | 'Return' | null>(null);
  const [decisionNotes, setDecisionNotes] = useState('');

  // Department Head revision state
  const [reviseDesc, setReviseDesc] = useState('');
  const [reviseReason, setReviseReason] = useState('');
  const [reviseRec, setReviseRec] = useState('');

  const filteredRequests = useMemo(() => {
    return state.executiveRequests.filter((req) => {
      if (statusFilter !== 'All' && req.status !== statusFilter) return false;
      if (priorityFilter !== 'All' && req.priority !== priorityFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${req.title} ${req.department} ${req.submittedByName} ${req.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.executiveRequests, statusFilter, priorityFilter, searchQuery]);

  const displayedRequests = compact ? filteredRequests.slice(0, 6) : filteredRequests;

  const pendingCount = state.executiveRequests.filter(
    (r) => r.status === 'Pending Executive Review'
  ).length;
  const criticalCount = state.executiveRequests.filter(
    (r) => r.status === 'Pending Executive Review' && r.priority === 'Critical'
  ).length;

  const openReview = (req: ExecutiveRequest) => {
    setReviewing(req);
    setSelectedDoc(req.supportingDocuments[0] || null);
    setDecisionPrompt(null);
    setDecisionNotes('');
    setReviseDesc(req.description);
    setReviseReason(req.reasonForApproval);
    setReviseRec(req.departmentHeadRecommendation);
  };

  const handleApprove = () => {
    if (!reviewing) return;
    const res = reviewExecutiveRequest(reviewing.id, 'Approved');
    if (res.ok) {
      setReviewing(null);
    } else {
      showToast(res.error || 'Could not approve request', 'error');
    }
  };

  const handleSubmitDecisionNotes = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewing || !decisionPrompt) return;
    const decision = decisionPrompt === 'Reject' ? 'Rejected' : 'Returned for Revision';
    const res = reviewExecutiveRequest(reviewing.id, decision, decisionNotes);
    if (!res.ok) {
      showToast(res.error || 'Please enter required notes', 'error');
      return;
    }
    setReviewing(null);
  };

  const handleResubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewing) return;
    const res = resubmitExecutiveRequest(reviewing.id, {
      description: reviseDesc,
      reasonForApproval: reviseReason,
      departmentHeadRecommendation: reviseRec,
    });
    if (res.ok) setReviewing(null);
  };

  return (
    <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#CBD5E1] dark:border-slate-700 bg-white/70 dark:bg-slate-900/40 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-[#F59E0B]" />
            <h2 className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-slate-100">
              Executive Approval Center
            </h2>
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded bg-[#F59E0B]/15 text-amber-900 dark:text-[#F59E0B] border border-[#F59E0B]/40 tabular-nums">
              {pendingCount} pending review
            </span>
            {criticalCount > 0 && (
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded bg-[#E11D48]/15 text-[#BE123C] dark:text-rose-300 border border-[#E11D48]/30 tabular-nums">
                {criticalCount} critical
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            {isExecutive
              ? 'Review major disaster response plans, resource allocations, critical public advisories, and consolidated reports.'
              : 'Department Head escalation queue — submit major requests with your recommendation for Executive Director decision.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(isExecutive || isDeptHead) && (
            <button
              type="button"
              onClick={() => setSubmitModalOpen(true)}
              className="tactile inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Submit Major Request / Recommend
            </button>
          )}
          {compact && onOpenFullCenter && (
            <button
              type="button"
              onClick={onOpenFullCenter}
              className="tactile inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B]"
            >
              Open Full Queue
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar (shown in full view or when filtering) */}
      {!compact && (
        <div className="px-4 py-3 border-b border-[#CBD5E1]/70 dark:border-slate-700/70 flex flex-wrap items-center gap-2.5">
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search request title, department, or submitter..."
            className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | ExecutiveRequestStatus)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100"
          >
            <option value="All">All Statuses</option>
            <option value="Pending Executive Review">Pending Executive Review</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="Returned for Revision">Returned for Revision</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'All' | ExecutiveRequestPriority)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100"
          >
            <option value="All">All Priorities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Normal">Normal</option>
          </select>
        </div>
      )}

      {/* Pending Approvals Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
            <tr>
              <th className="px-4 py-2.5">Request</th>
              <th className="px-4 py-2.5">Department</th>
              <th className="px-4 py-2.5">Submitted By</th>
              <th className="px-4 py-2.5">Priority</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
            {displayedRequests.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  No executive approval requests match the current filter.
                </td>
              </tr>
            ) : (
              displayedRequests.map((req) => (
                <tr key={req.id}>
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#0F172A] dark:text-slate-100">
                      {req.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                      {req.category} · {req.supportingDocuments.length} supporting doc(s)
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex px-2 py-0.5 text-[10px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                        req.department
                      )}`}
                    >
                      {req.department}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#0F172A] dark:text-slate-200">
                      {req.submittedByName}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500">
                      {formatShortDateTime(req.createdAt)}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <PriorityBadge priority={req.priority} />
                  </td>
                  <td className="px-4 py-3 space-y-0.5">
                    <ExecutiveStatusBadge status={req.status} />
                    {req.decisionByName && (
                      <div className="text-[10px] text-slate-500">
                        By {req.decisionByName}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openReview(req)}
                        className="tactile inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B] whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                      {isExecutive && req.status === 'Pending Executive Review' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              const res = reviewExecutiveRequest(req.id, 'Approved');
                              if (!res.ok) {
                                showToast(res.error || 'Could not approve request', 'error');
                              }
                            }}
                            className="tactile px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-[#10B981] text-white hover:bg-emerald-600 whitespace-nowrap"
                          >
                            Approve Report
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              openReview(req);
                              setDecisionPrompt('Reject');
                              setDecisionNotes('');
                            }}
                            className="tactile px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-[#E11D48] text-white hover:bg-rose-700 whitespace-nowrap"
                          >
                            Reject
                          </button>
                        </>
                      ) : req.status === 'Returned for Revision' &&
                        isDeptHead &&
                        req.department === activeUser.department ? (
                        <button
                          type="button"
                          onClick={() => openReview(req)}
                          className="tactile inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400 whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Revise / Review
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Detailed Executive Review Modal */}
      <ModalShell
        open={!!reviewing}
        onClose={() => setReviewing(null)}
        onBack={() => setReviewing(null)}
        title={reviewing?.title || 'Executive Request Review'}
        subtitle={
          reviewing
            ? `Ref: ${reviewing.id} · ${reviewing.category} · ${reviewing.department} · Submitted ${formatShortDateTime(
                reviewing.createdAt
              )}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
        footer={
          reviewing ? (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {!isExecutive ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/12 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                  <Lock className="w-3.5 h-3.5 text-[#D97706] dark:text-[#F59E0B] shrink-0" />
                  <span>
                    Read-Only View — Final executive decision requires Executive Director approval.
                  </span>
                </span>
              ) : reviewing.status !== 'Pending Executive Review' &&
                reviewing.status !== 'Returned for Revision' ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  Decision recorded: {reviewing.status}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <Eye className="w-3.5 h-3.5 text-[#F59E0B]" />
                  Executive Director Approval Controls
                </span>
              )}

              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setReviewing(null)}
                  className="tactile min-h-[36px] px-4 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
                >
                  Close
                </button>
                {isExecutive &&
                  !decisionPrompt &&
                  (reviewing.status === 'Pending Executive Review' ||
                    reviewing.status === 'Returned for Revision') && (
                    <button
                      type="button"
                      onClick={() => {
                        setDecisionPrompt('Return');
                        setDecisionNotes('');
                      }}
                      className="tactile min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-orange-600 text-white hover:bg-orange-700"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Return for Revision
                    </button>
                  )}
                {!decisionPrompt && (
                  <>
                    <button
                      type="button"
                      disabled={
                        !isExecutive ||
                        (reviewing.status !== 'Pending Executive Review' &&
                          reviewing.status !== 'Returned for Revision')
                      }
                      onClick={() => {
                        setDecisionPrompt('Reject');
                        setDecisionNotes('');
                      }}
                      className={`tactile min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap ${
                        !isExecutive ||
                        (reviewing.status !== 'Pending Executive Review' &&
                          reviewing.status !== 'Returned for Revision')
                          ? 'bg-[#E11D48]/35 text-white/80 cursor-not-allowed opacity-60'
                          : 'bg-[#E11D48] text-white hover:bg-rose-700'
                      }`}
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={
                        !isExecutive ||
                        (reviewing.status !== 'Pending Executive Review' &&
                          reviewing.status !== 'Returned for Revision')
                      }
                      onClick={handleApprove}
                      className={`tactile min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap ${
                        !isExecutive ||
                        (reviewing.status !== 'Pending Executive Review' &&
                          reviewing.status !== 'Returned for Revision')
                          ? 'bg-[#10B981]/35 text-white/80 cursor-not-allowed opacity-60'
                          : 'bg-[#10B981] text-white hover:bg-emerald-600'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve Report
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : undefined
        }
      >
        {reviewing && (
          <div className="space-y-4 text-xs">
            {/* Key Metadata Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Requesting department
                </div>
                <div className="mt-1">
                  <span
                    className={`inline-flex px-2 py-0.5 text-[11px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                      reviewing.department
                    )}`}
                  >
                    {reviewing.department}
                  </span>
                </div>
              </div>
              <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Submitted by
                </div>
                <div className="font-bold text-[#0F172A] dark:text-slate-100 mt-1">
                  {reviewing.submittedByName}
                </div>
              </div>
              <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Date submitted
                </div>
                <div className="font-mono font-semibold text-[#0F172A] dark:text-slate-100 mt-1">
                  {formatShortDateTime(reviewing.createdAt)}
                </div>
              </div>
              <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Priority &amp; status
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <PriorityBadge priority={reviewing.priority} />
                  <ExecutiveStatusBadge status={reviewing.status} />
                </div>
              </div>
            </div>

            {/* Request Description */}
            <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3.5 space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Request description
              </div>
              <p className="text-xs text-[#0F172A] dark:text-slate-200 leading-relaxed">
                {reviewing.description}
              </p>
            </div>

            {/* Reason for Approval & Department Head's Recommendation */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3.5 space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Reason for approval
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {reviewing.reasonForApproval}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/5 dark:bg-emerald-950/20 p-3.5 space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                  Department Head&apos;s recommendation
                </div>
                <p className="text-xs text-[#0F172A] dark:text-slate-200 leading-relaxed">
                  {reviewing.departmentHeadRecommendation}
                </p>
              </div>
            </div>

            {/* Supporting Reports or Documents (Clickable Preview Badges) */}
            <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Supporting reports &amp; documents (click badge to preview)
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  {reviewing.supportingDocuments.length} attached
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {reviewing.supportingDocuments.map((doc) => {
                  const active = selectedDoc?.id === doc.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setSelectedDoc(doc)}
                      className={`tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#0B1220] text-[#F59E0B] border-[#0B1220] dark:bg-[#F59E0B] dark:text-[#0B1220] dark:border-[#F59E0B]'
                          : 'bg-[#F6F8FA] dark:bg-slate-800 border-[#CBD5E1] dark:border-slate-700 text-[#0F172A] dark:text-slate-200 hover:border-[#F59E0B]'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span>{doc.title}</span>
                    </button>
                  );
                })}
              </div>

              {selectedDoc && (
                <div className="rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-800/80 p-3 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#0F172A] dark:text-slate-100">
                      {selectedDoc.title}
                    </span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                      {selectedDoc.docType}
                      {selectedDoc.referenceMeta ? ` · ${selectedDoc.referenceMeta}` : ''}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {selectedDoc.summary}
                  </p>
                </div>
              )}
            </div>

            {/* Existing Decision Outcome / Notes */}
            {reviewing.decisionNotes && (
              <div
                className={`rounded-xl border p-3.5 space-y-1 ${
                  reviewing.status === 'Rejected'
                    ? 'border-[#E11D48]/35 bg-[#E11D48]/8'
                    : 'border-orange-500/35 bg-orange-500/8'
                }`}
              >
                <div className="font-bold text-[#0F172A] dark:text-slate-100">
                  {reviewing.status === 'Rejected'
                    ? 'Executive Rejection Reason'
                    : 'Executive Revision / Correction Notes'}{' '}
                  ({reviewing.decisionByName})
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200">
                  {reviewing.decisionNotes}
                </p>
              </div>
            )}

            {/* Executive Reject / Return for Revision Input Form */}
            {isExecutive && decisionPrompt && (
              <form
                onSubmit={handleSubmitDecisionNotes}
                className="rounded-xl border border-[#F59E0B]/50 bg-[#F59E0B]/8 p-3.5 space-y-2.5"
              >
                <label className="block text-xs font-bold text-[#0F172A] dark:text-slate-100">
                  {decisionPrompt === 'Reject'
                    ? 'Required Rejection Reason *'
                    : 'Revision / Correction Notes for Department Head *'}
                </label>
                <textarea
                  required
                  rows={2}
                  value={decisionNotes}
                  onChange={(e) => setDecisionNotes(e.target.value)}
                  placeholder={
                    decisionPrompt === 'Reject'
                      ? 'Specify why this request is rejected (logged in Activity Log & sent to Department Head)...'
                      : 'Specify required corrections or supplemental figures before resubmission...'
                  }
                  className={FieldTextareaClass}
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDecisionPrompt(null);
                      setDecisionNotes('');
                    }}
                    className="tactile px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    className={`tactile px-3.5 py-1.5 text-xs font-bold rounded-lg text-white ${
                      decisionPrompt === 'Reject'
                        ? 'bg-[#E11D48] hover:bg-rose-700'
                        : 'bg-orange-600 hover:bg-orange-700'
                    }`}
                  >
                    {decisionPrompt === 'Reject'
                      ? 'Confirm Rejection'
                      : 'Send Back for Revision'}
                  </button>
                </div>
              </form>
            )}

            {/* Department Head Revision & Resubmission Form when Returned for Revision */}
            {!isExecutive &&
              isDeptHead &&
              reviewing.status === 'Returned for Revision' &&
              reviewing.department === activeUser.department && (
                <form
                  onSubmit={handleResubmit}
                  className="rounded-xl border border-orange-500/40 bg-orange-500/8 p-3.5 space-y-2.5"
                >
                  <div className="font-bold text-orange-900 dark:text-orange-200">
                    Revise &amp; Resubmit to Executive Director
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">
                      Updated description
                    </label>
                    <textarea
                      rows={2}
                      value={reviseDesc}
                      onChange={(e) => setReviseDesc(e.target.value)}
                      className={FieldTextareaClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">
                      Updated Department Head recommendation
                    </label>
                    <textarea
                      rows={2}
                      value={reviseRec}
                      onChange={(e) => setReviseRec(e.target.value)}
                      className={FieldTextareaClass}
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220]"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Resubmit for Executive Review
                    </button>
                  </div>
                </form>
              )}

            {/* Existing footer controls rendered via ModalShell footer prop */}
          </div>
        )}
      </ModalShell>

      <SubmitMajorRequestModal
        open={submitModalOpen}
        onClose={() => setSubmitModalOpen(false)}
      />
    </div>
  );
};

// Live Firestore Incident Queues for Executive Approval Center
export const ExecutiveLiveIncidentQueues: React.FC<{
  compact?: boolean;
}> = ({ compact = false }) => {
  const {
    state,
    activeUser,
    approveIncidentIntake,
    rejectIncidentIntake,
    signOffIncidentExecutive,
    setActiveModule,
  } = useResilink();

  const isExecutive =
    activeUser.role === 'Executive Director' || activeUser.department === 'EXEC';
  const allowReporterDetails = canViewReporterDetails(activeUser);

  const [inspecting, setInspecting] = useState<DisasterIncident | null>(null);
  const [rejecting, setRejecting] = useState<DisasterIncident | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const incomingPublicReports = useMemo(() => {
    return state.incidents
      .filter(
        (inc) =>
          inc.status !== 'Rejected' &&
          inc.intakeStatus !== 'Rejected' &&
          inc.intakeStage !== 'Rejected Intake' &&
          (inc.intakeStage === 'Pending Intake Approval' || isPendingIntakeIncident(inc))
      )
      .sort((a, b) => {
        const ta = Date.parse(a.createdAt || a.updatedAt || '') || 0;
        const tb = Date.parse(b.createdAt || b.updatedAt || '') || 0;
        return tb - ta;
      });
  }, [state.incidents]);

  const dmadVerifiedIncidents = useMemo(() => {
    return state.incidents
      .filter(
        (inc) =>
          inc.status !== 'Rejected' &&
          inc.intakeStatus !== 'Rejected' &&
          inc.intakeStage !== 'Rejected Intake' &&
          !isPendingIntakeIncident(inc) &&
          (inc.intakeStage === 'Approved · DMAD' || inc.intakeStatus === 'Approved')
      )
      .sort((a, b) => {
        const aSigned = a.executiveSignedOff ? 1 : 0;
        const bSigned = b.executiveSignedOff ? 1 : 0;
        if (aSigned !== bSigned) return aSigned - bSigned;
        const ta = Date.parse(a.updatedAt || a.createdAt || '') || 0;
        const tb = Date.parse(b.updatedAt || b.createdAt || '') || 0;
        return tb - ta;
      });
  }, [state.incidents]);

  const visiblePending = compact
    ? incomingPublicReports.slice(0, 4)
    : incomingPublicReports;
  const visibleVerified = compact
    ? dmadVerifiedIncidents.slice(0, 4)
    : dmadVerifiedIncidents;
  const awaitingExecSignOffCount = dmadVerifiedIncidents.filter(
    (inc) => !inc.executiveSignedOff
  ).length;

  const formatReporterFullName = (inc: DisasterIncident) =>
    [inc.reporterFirstName, inc.reporterMiddleName, inc.reporterLastName]
      .map((s) => (s || '').trim())
      .filter(Boolean)
      .join(' ') || inc.reporterName;

  const handleRejectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejecting) return;
    rejectIncidentIntake(rejecting.id, rejectReason.trim() || 'Unconfirmed report');
    setRejecting(null);
    setRejectReason('');
    if (inspecting?.id === rejecting.id) {
      setInspecting(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* (a) Incoming Public Reports (Awaiting DMAD Verification) */}
      <div className="rounded-2xl border border-[#F59E0B]/45 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#CBD5E1] dark:border-slate-700 bg-amber-500/8 dark:bg-amber-950/25 flex flex-wrap items-center justify-between gap-2.5">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#D97706] dark:text-[#F59E0B]" />
              <h2 className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-slate-100">
                Incoming Public Reports (Awaiting DMAD Verification)
              </h2>
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded bg-[#F59E0B]/20 text-amber-950 dark:text-[#F59E0B] border border-[#F59E0B]/45 tabular-nums">
                {incomingPublicReports.length} awaiting DMAD
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Live citizen reports from the Public Portal (`Under Review` · `Pending Intake Approval`) — transitions automatically to DMAD-Verified once DMAD approves intake.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveModule('disaster_incidents')}
              className="tactile inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B]"
            >
              <span>DMAD Intake Queue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {visiblePending.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            All incoming public reports have been verified by DMAD.
          </div>
        ) : (
          <div className="p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3">
            {visiblePending.map((inc) => {
              const fullReporterName = formatReporterFullName(inc);
              return (
                <div
                  key={inc.id}
                  className="rounded-xl border border-amber-500/40 bg-white dark:bg-slate-900/70 p-3.5 space-y-2.5 text-xs"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-[#0F172A] dark:text-slate-100">
                            {inc.title}
                          </span>
                          <AlertBadge level={inc.alertLevel} />
                          <AlertBadge level={inc.status} />
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {inc.trackingCode} · {inc.category} · {inc.municipality} ·{' '}
                          {formatShortDateTime(inc.createdAt)}
                        </div>
                      </div>
                    </div>

                    {allowReporterDetails && (
                      <div className="rounded-lg border border-[#CBD5E1]/80 dark:border-slate-700/80 bg-[#F6F8FA] dark:bg-slate-800/60 p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                        <div className="truncate">
                          <span className="text-slate-500">Reporter: </span>
                          <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                            {fullReporterName}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500">Gender: </span>
                          <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                            {inc.reporterGender || 'Not specified'}
                          </span>
                        </div>
                        <div className="truncate">
                          <span className="text-slate-500">Email: </span>
                          <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                            {inc.reporterEmail || 'Not provided'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500">Phone: </span>
                          <span className="font-semibold font-mono text-[#0F172A] dark:text-slate-100">
                            {inc.reporterPhone || 'N/A'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setInspecting(inc)}
                      className="tactile inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B] whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      View
                    </button>
                    {isExecutive && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => approveIncidentIntake(inc.id)}
                          className="tactile px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#10B981] text-white hover:bg-emerald-600 whitespace-nowrap"
                        >
                          Approve Report
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejecting(inc);
                            setRejectReason('');
                          }}
                          className="tactile px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#E11D48] text-white hover:bg-rose-700 whitespace-nowrap"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* (b) DMAD-Verified Incidents for Executive Approval */}
      <div className="rounded-2xl border border-emerald-500/40 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#CBD5E1] dark:border-slate-700 bg-emerald-500/8 dark:bg-emerald-950/20 flex flex-wrap items-center justify-between gap-2.5">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-slate-100">
                DMAD-Verified Incidents for Executive Approval
              </h2>
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 border border-emerald-600/35 tabular-nums">
                {dmadVerifiedIncidents.length} verified · {awaitingExecSignOffCount} awaiting approval
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Incidents verified by DMAD (&apos;Approved · DMAD&apos;) ready for Executive Director approval and live citizen tracking updates.
            </p>
          </div>
        </div>

        {visibleVerified.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No DMAD-verified incidents are currently queued.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
                <tr>
                  <th className="px-4 py-2.5">Incident &amp; Reporter</th>
                  <th className="px-4 py-2.5">Municipality</th>
                  <th className="px-4 py-2.5">DMAD Intake</th>
                  <th className="px-4 py-2.5">Executive Approval</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
                {visibleVerified.map((inc) => {
                  const fullReporterName = formatReporterFullName(inc);
                  return (
                    <tr key={inc.id}>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-[#0F172A] dark:text-slate-100">
                            {inc.title}
                          </span>
                          <AlertBadge level={inc.alertLevel} />
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5 tabular-nums">
                          {inc.trackingCode} · {inc.category} · {inc.assignedTeam}
                        </div>
                        {allowReporterDetails && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                            Reporter: <span className="font-semibold">{fullReporterName}</span>
                            {inc.reporterGender ? ` · ${inc.reporterGender}` : ''}
                            {inc.reporterEmail ? ` · ${inc.reporterEmail}` : ''}
                            {inc.reporterPhone ? ` · ${inc.reporterPhone}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#0F172A] dark:text-slate-200">
                          {inc.municipality}
                        </div>
                        <div className="text-[11px] text-slate-500">{inc.areaName}</div>
                      </td>
                      <td className="px-4 py-3 space-y-1">
                        <AlertBadge level={inc.intakeStage || 'Approved · DMAD'} />
                        {inc.intakeReviewedBy && (
                          <div className="text-[10px] text-slate-500">
                            By {inc.intakeReviewedBy}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {inc.executiveSignedOff ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-md border border-emerald-600/35 bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 whitespace-nowrap">
                              <CheckCircle2 className="w-3 h-3" />
                              Approved · Executive
                            </span>
                            {inc.executiveSignedOffBy && (
                              <div className="text-[10px] text-slate-500">
                                Approved by {inc.executiveSignedOffBy}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md border border-[#F59E0B]/40 bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 whitespace-nowrap">
                            <Clock className="w-3 h-3" />
                            Awaiting Approval
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspecting(inc)}
                            className="tactile inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B] whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View
                          </button>
                          {isExecutive && !inc.executiveSignedOff && (
                            <button
                              type="button"
                              onClick={() => signOffIncidentExecutive(inc.id)}
                              className="tactile inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220] hover:opacity-90 whitespace-nowrap"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Executive Approve
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Unified Complete Incident Report Inspection Modal (z-[9999]) */}
      <ApprovalInspectionModal
        target={inspecting ? { kind: 'incident', item: inspecting } : null}
        onClose={() => setInspecting(null)}
        canApprove={
          !!inspecting &&
          isExecutive &&
          (isPendingIntakeIncident(inspecting) || !inspecting.executiveSignedOff)
        }
        allowExecutiveSignOff={
          !!inspecting &&
          !isPendingIntakeIncident(inspecting) &&
          !inspecting.executiveSignedOff
        }
        readOnlyReason="Read-Only View — Approval restricted to Executive Director / DMAD Head"
        approveLabel={
          inspecting && isPendingIntakeIncident(inspecting)
            ? 'Approve Report'
            : 'Executive Approve'
        }
        rejectLabel="Reject"
        onApprove={() => {
          if (!inspecting) return;
          if (isPendingIntakeIncident(inspecting)) {
            approveIncidentIntake(inspecting.id);
          } else if (!inspecting.executiveSignedOff) {
            signOffIncidentExecutive(inspecting.id);
          }
        }}
        onReject={(reason) => {
          if (!inspecting) return;
          rejectIncidentIntake(
            inspecting.id,
            reason || 'Rejected during Executive review'
          );
        }}
      />

      {/* Reject Reason Modal */}
      <ModalShell
        open={!!rejecting}
        onClose={() => setRejecting(null)}
        title="Reject Incoming Report"
        subtitle={
          rejecting
            ? `${rejecting.trackingCode} · ${rejecting.title}`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleRejectSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Rejection reason *</label>
            <textarea
              required
              rows={2}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Specify reason (archived under Rejected Intake for audit visibility)..."
              className={FieldTextareaClass}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejecting(null)}
              className="tactile px-3.5 py-1.5 font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="tactile px-3.5 py-1.5 font-bold rounded-lg bg-[#E11D48] text-white"
            >
              Confirm Rejection
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
};

// Dedicated Sidebar Module: Executive Approval Center
export const ExecutiveApprovalCenterView: React.FC = () => {
  const { activeUser, setActiveModule } = useResilink();
  const perms = getModulePermissions(activeUser, 'executive_approvals');

  if (!perms.visible) {
    return (
      <div className="max-w-2xl rounded-2xl border border-[#E11D48]/35 bg-[#F6F8FA] dark:bg-[#1E293B] p-6 sm:p-8 space-y-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#E11D48]/12 border border-[#E11D48]/30 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5 text-[#E11D48]" />
          </div>
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#E11D48]/12 border border-[#E11D48]/30 text-[#BE123C] dark:text-rose-300 text-[11px] font-bold">
              <Lock className="w-3 h-3" />
              Restricted to Leadership
            </div>
            <h2 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
              Executive Approval Center is restricted for Department Staff
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Under the 3-tier access matrix, major organizational requests are recommended by
              Department Heads and approved exclusively by the Executive Director.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setActiveModule('overview')}
          className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220]"
        >
          Return to Overview
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100">
          Executive approval center
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Live citizen incident intake tracking, DMAD-verified executive approval queue, and province-wide major departmental requests.
        </p>
      </div>

      <ExecutiveLiveIncidentQueues />

      <ExecutiveApprovalTableSection />
    </div>
  );
};

// Dedicated Sidebar Module: Cross-Department Monitoring
export const DepartmentMonitoringView: React.FC = () => {
  const { state, activeUser, setActiveModule, approveIncidentIntake, rejectIncidentIntake } =
    useResilink();
  const perms = getModulePermissions(activeUser, 'department_monitoring');
  const [selectedDept, setSelectedDept] = useState<'DMAD' | 'EORMD' | 'CAID' | 'ISAD'>('DMAD');
  const [dmadIntakeFilter, setDmadIntakeFilter] = useState<'All' | 'Pending Intake' | 'Approved / Assigned'>('All');
  const [inspectingMonitoring, setInspectingMonitoring] = useState<InspectableQueueItem | null>(null);

  const isExecutive =
    activeUser.role === 'Executive Director' || activeUser.department === 'EXEC';

  if (!perms.visible) {
    return (
      <div className="max-w-2xl rounded-2xl border border-[#E11D48]/35 bg-[#F6F8FA] dark:bg-[#1E293B] p-6 sm:p-8 space-y-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#E11D48]/12 border border-[#E11D48]/30 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5 text-[#E11D48]" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
              Cross-Department Monitoring is restricted
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Cross-department monitoring is reserved for the Executive Director (full monitoring)
              and Department Heads (read-only cross-division visibility).
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setActiveModule('overview')}
          className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220]"
        >
          Return to Overview
        </button>
      </div>
    );
  }

  const jumpToModule = (mod: Parameters<typeof setActiveModule>[0]) => {
    if (getModulePermissions(activeUser, mod).visible) {
      setActiveModule(mod);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100">
            Department monitoring
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Direct cross-department visibility across DMAD incidents, EORMD evacuation &amp; relief operations, CAID community intake &amp; alerts, and ISAD system security.
          </p>
        </div>
        {!isExecutive && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold rounded-lg border border-amber-500/40 bg-amber-500/12 text-amber-900 dark:text-amber-200">
            <Lock className="w-3.5 h-3.5 text-[#D97706] dark:text-[#F59E0B]" />
            Read-only cross-dept visibility (editing restricted to {activeUser.department})
          </span>
        )}
      </div>

      {/* Division Switcher Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {(['DMAD', 'EORMD', 'CAID', 'ISAD'] as const).map((code) => {
          const dept = state.departments.find((d) => d.id === code);
          const head = state.staffMembers.find(
            (s) => s.department === code && s.role === 'Department Head'
          );
          const tasks = state.departmentTasks.filter((t) => t.department === code);
          const done = tasks.filter(
            (t) => t.status === 'Verified & Completed' || t.status === 'Completed'
          ).length;
          const active = selectedDept === code;

          return (
            <button
              key={code}
              type="button"
              onClick={() => setSelectedDept(code)}
              className={`tactile transition-all duration-200 ease-out nav-transition text-left rounded-xl border p-4 space-y-2 ${
                active
                  ? 'border-[#F59E0B] bg-white dark:bg-slate-800 ring-2 ring-[#F59E0B]/30'
                  : 'border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                    code
                  )}`}
                >
                  {code}
                </span>
                <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                  {done}/{tasks.length} tasks done
                </span>
              </div>
              <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100 line-clamp-1">
                {dept?.name}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Head: {head?.fullName || 'Unassigned'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Division Live Operational Feed */}
      {selectedDept === 'DMAD' && (
        <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#E11D48]" />
                DMAD Activities &amp; Incident Reports
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {
                  state.incidents.filter(
                    (i) =>
                      (i.intakeStatus ?? (i.verifiedByStaff ? 'Approved' : 'Pending')) ===
                      'Approved'
                  ).length
                }{' '}
                approved disaster incidents ·{' '}
                {
                  state.incidents.filter(
                    (i) =>
                      (i.intakeStatus ?? (i.verifiedByStaff ? 'Approved' : 'Pending')) === 'Pending'
                  ).length
                }{' '}
                pending intake · {state.floodStations.length} flood gauges ·{' '}
                {state.roads.filter((r) => r.roadStatus !== 'Open').length} restricted/closed roads
              </p>
            </div>
            {isExecutive && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
                  {(['All', 'Pending Intake', 'Approved / Assigned'] as const).map((filterOption) => {
                    const active = dmadIntakeFilter === filterOption;
                    return (
                      <button
                        key={filterOption}
                        type="button"
                        onClick={() => setDmadIntakeFilter(filterOption)}
                        className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-all duration-200 ease-out nav-transition ${
                          active
                            ? 'bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220]'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {filterOption}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => jumpToModule('disaster_incidents')}
                  className="tactile px-3 py-1.5 text-xs font-bold rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220]"
                >
                  Manage Incidents
                </button>
                <button
                  type="button"
                  onClick={() => jumpToModule('flood_monitoring')}
                  className="tactile px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
                >
                  Flood Monitoring
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {state.incidents
              .filter((inc) => {
                const intake = inc.intakeStatus ?? (inc.verifiedByStaff ? 'Approved' : 'Pending');
                if (!isExecutive) {
                  return intake === 'Approved';
                }
                if (dmadIntakeFilter === 'Pending Intake') return intake === 'Pending';
                if (dmadIntakeFilter === 'Approved / Assigned') return intake === 'Approved';
                return intake !== 'Rejected';
              })
              .sort((a, b) => {
                const aPending =
                  (a.intakeStatus ?? (a.verifiedByStaff ? 'Approved' : 'Pending')) === 'Pending'
                    ? 0
                    : 1;
                const bPending =
                  (b.intakeStatus ?? (b.verifiedByStaff ? 'Approved' : 'Pending')) === 'Pending'
                    ? 0
                    : 1;
                return aPending - bPending;
              })
              .slice(0, 8)
              .map((inc) => {
                const intake = inc.intakeStatus ?? (inc.verifiedByStaff ? 'Approved' : 'Pending');
                const isPending = intake === 'Pending';
                return (
                  <div
                    key={inc.id}
                    className={`rounded-xl border p-3.5 space-y-2 ${
                      isPending
                        ? 'border-amber-500/45 bg-amber-500/5 dark:bg-amber-950/20'
                        : 'border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold text-xs text-[#0F172A] dark:text-slate-100">
                          {inc.title}
                        </div>
                        <AlertBadge level={inc.alertLevel} />
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {inc.municipality} · {inc.category} ·{' '}
                        <span className="font-mono">{inc.trackingCode}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <AlertBadge level={inc.status} />
                        <AlertBadge level={isPending ? 'Pending DMAD Intake' : 'Approved · DMAD'} />
                        {!isPending && (inc.executiveSignedOff || inc.executiveSignedOffBy) && (
                          <AlertBadge level="Approved · Executive" />
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setInspectingMonitoring({ kind: 'incident', item: inc })}
                        className="tactile inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B] whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {selectedDept === 'EORMD' && (
        <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-2">
                <Package className="w-4 h-4 text-emerald-600" />
                EORMD Evacuation &amp; Relief Operations
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {state.evacuationCenters.length} evacuation centers ·{' '}
                {state.evacuees.filter((e) => e.status === 'Checked in').length} checked-in evacuees ·{' '}
                {state.reliefInventory.reduce((a, i) => a + i.unitsInStock, 0).toLocaleString()} relief units in stock
              </p>
            </div>
            {isExecutive && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => jumpToModule('evacuation_centers')}
                  className="tactile px-3 py-1.5 text-xs font-bold rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220]"
                >
                  Evacuation Centers
                </button>
                <button
                  type="button"
                  onClick={() => jumpToModule('relief_distribution')}
                  className="tactile px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
                >
                  Relief Distribution
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {state.evacuationCenters.slice(0, 4).map((c) => {
              const pct = c.capacity > 0 ? Math.min(100, Math.round((c.checkedIn / c.capacity) * 100)) : 0;
              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-xs text-[#0F172A] dark:text-slate-100">
                        {c.centerName}
                      </div>
                      <div className="text-[11px] text-slate-500">{c.municipality}</div>
                    </div>
                    <AlertBadge level={c.status} />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono tabular-nums">
                      <span>
                        {c.checkedIn} / {c.capacity} spaces occupied
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {selectedDept === 'CAID' && (
        <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-sky-600" />
                CAID Resident Registrations &amp; Public Announcements
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {state.registrations.filter((r) => r.reviewStatus === 'Pending').length} pending registrations ·{' '}
                {state.publicAlerts.length} public alerts · {state.communityUpdates.length} community updates
              </p>
            </div>
            {isExecutive && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => jumpToModule('registration_review')}
                  className="tactile px-3 py-1.5 text-xs font-bold rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220]"
                >
                  Registration Review
                </button>
                <button
                  type="button"
                  onClick={() => jumpToModule('public_alerts')}
                  className="tactile px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
                >
                  Public Alerts
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {state.publicAlerts.slice(0, 4).map((a) => (
              <div
                key={a.id}
                className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3.5 space-y-2"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-xs text-[#0F172A] dark:text-slate-100">
                      {a.alertTitle}
                    </div>
                    <AlertBadge level={a.alertLevel} />
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {a.municipality} · {a.publishToPublicDashboard ? 'Live on Community Portal' : 'Draft'}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                    {a.publicMessage}
                  </p>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setInspectingMonitoring({ kind: 'public_alert', item: a })}
                    className="tactile inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B] whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {selectedDept === 'ISAD' && (
        <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-2">
                <Activity className="w-4 h-4 text-violet-600" />
                ISAD System &amp; Administrative Activities
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {state.activityLogs.length} audit log events ·{' '}
                {
                  state.notifications.filter(
                    (n) =>
                      n.status === 'Unread' &&
                      (n.targetDepartment === 'ISAD' || n.targetDepartment === 'ORG-WIDE')
                  ).length
                }{' '}
                unread ISAD notifications ·{' '}
                {state.staffMembers.filter((s) => s.enabled).length}/{state.staffMembers.length} enabled accounts
              </p>
            </div>
            {isExecutive && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => jumpToModule('activity_log')}
                  className="tactile px-3 py-1.5 text-xs font-bold rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220]"
                >
                  System Monitoring
                </button>
                <button
                  type="button"
                  onClick={() => jumpToModule('security_access')}
                  className="tactile px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
                >
                  User &amp; Staff Management
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2">
            {state.activityLogs.slice(0, 6).map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-bold text-[#0F172A] dark:text-slate-100">
                    {log.actorName}
                  </span>{' '}
                  <span className="text-slate-500">· {log.action} · {log.module}</span>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                    {log.summary}
                  </div>
                </div>
                <span className="text-[11px] font-mono text-slate-500 shrink-0">
                  {formatShortDateTime(log.timestamp)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      <ApprovalInspectionModal
        target={inspectingMonitoring}
        onClose={() => setInspectingMonitoring(null)}
        canApprove={isExecutive && inspectingMonitoring?.kind === 'incident'}
        readOnlyReason={`Read-Only View — Cross-department monitoring (editing restricted to ${activeUser.department})`}
        approveLabel="Approve Report"
        rejectLabel="Reject"
        onApprove={() => {
          if (inspectingMonitoring?.kind === 'incident') {
            approveIncidentIntake(inspectingMonitoring.item.id);
          }
        }}
        onReject={(reason) => {
          if (inspectingMonitoring?.kind === 'incident') {
            rejectIncidentIntake(
              inspectingMonitoring.item.id,
              reason || 'Rejected during Executive review'
            );
          }
        }}
      />
    </div>
  );
};

// Reusable 3-Tier Final Access Comparison Matrix Tab/Panel
export const TierAccessMatrixPanel: React.FC = () => {
  const renderCellBadge = (cell: {
    state: 'allowed' | 'hidden' | 'limited' | 'recommend';
    label: string;
  }) => {
    const cls =
      cell.state === 'allowed'
        ? 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30'
        : cell.state === 'hidden'
        ? 'bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 border-[#E11D48]/30'
        : cell.state === 'recommend'
        ? 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40'
        : 'bg-sky-500/12 text-sky-800 dark:text-sky-300 border-sky-500/30';

    return (
      <span
        className={`inline-flex items-center px-2.5 py-1 rounded-md border text-[11px] font-semibold leading-snug ${cls}`}
      >
        {cell.label}
      </span>
    );
  };

  return (
    <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
      <div className="px-4 py-3 border-b border-[#CBD5E1] dark:border-slate-700 bg-white/70 dark:bg-slate-900/40 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#0F172A] dark:text-slate-100">
          <ShieldCheck className="w-4 h-4 text-[#F59E0B]" />
          3-Tier Final Access Comparison Matrix
        </div>
        <span className="text-[11px] font-mono text-slate-500">
          Staff · Department Head · Executive Director
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
            <tr>
              <th className="px-4 py-3">Capability / Permission</th>
              <th className="px-4 py-3">Staff</th>
              <th className="px-4 py-3">Department Head</th>
              <th className="px-4 py-3">Executive Director</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
            {TIER_ACCESS_MATRIX.map((row) => (
              <tr key={row.capability} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                <td className="px-4 py-3 font-bold text-[#0F172A] dark:text-slate-100 whitespace-nowrap">
                  {row.capability}
                </td>
                <td className="px-4 py-3">{renderCellBadge(row.staff)}</td>
                <td className="px-4 py-3">{renderCellBadge(row.departmentHead)}</td>
                <td className="px-4 py-3">{renderCellBadge(row.executiveDirector)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
