import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Eye,
  FileText,
  Link2,
  Lock,
  Mail,
  MapPin,
  Paperclip,
  Phone,
  ShieldCheck,
  User,
  XCircle,
} from 'lucide-react';
import { formatShortDateTime, useResilink } from '../context/ResilinkContext';
import {
  CommunityUpdate,
  DepartmentId,
  DepartmentTask,
  DisasterIncident,
  GeneratedReport,
  PublicAlert,
  RegistrationRequest,
  ReliefDistribution,
} from '../types/resilink';
import {
  canViewReporterDetails,
  getDepartmentBadgeLightClasses,
  isPendingIntakeIncident,
} from '../utils/permissions';
import { AlertBadge, FieldTextareaClass, ModalShell } from './ModuleChrome';

export type InspectableQueueItem =
  | { kind: 'generated_report'; item: GeneratedReport }
  | { kind: 'incident'; item: DisasterIncident }
  | { kind: 'task'; item: DepartmentTask }
  | { kind: 'distribution'; item: ReliefDistribution }
  | { kind: 'registration'; item: RegistrationRequest }
  | { kind: 'public_alert'; item: PublicAlert }
  | { kind: 'community_update'; item: CommunityUpdate };

interface ApprovalInspectionModalProps {
  target: InspectableQueueItem | null;
  onClose: () => void;
  canApprove: boolean;
  allowExecutiveSignOff?: boolean;
  readOnlyReason?: string;
  approveLabel?: string;
  rejectLabel?: string;
  onApprove?: () => void;
  onReject?: (reason?: string) => void;
}

export const ApprovalInspectionModal: React.FC<ApprovalInspectionModalProps> = ({
  target,
  onClose,
  canApprove,
  allowExecutiveSignOff = false,
  readOnlyReason,
  approveLabel = 'Approve Report',
  rejectLabel = 'Reject',
  onApprove,
  onReject,
}) => {
  const { state, activeUser } = useResilink();
  const allowReporterDetails = canViewReporterDetails(activeUser);

  const [rejectFormOpen, setRejectFormOpen] = useState(false);
  const [rejectPreset, setRejectPreset] = useState('Duplicate report');
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    setRejectFormOpen(false);
    setRejectPreset('Duplicate report');
    setRejectReason('');
  }, [target]);

  if (!target) {
    return (
      <ModalShell open={false} onClose={onClose} title="Report Inspection">
        <div />
      </ModalShell>
    );
  }

  // Derive normalized fields across every inspectable queue item type
  let title = '';
  let recordId = '';
  let categoryLabel = '';
  let severityLabel: string | null = null;
  let statusLabel = '';
  let department: DepartmentId = 'DMAD';
  let timestampCreated = '';
  let timestampUpdated = '';
  let submitterName = '';
  let submitterRole = '';
  let locationAddress = '';
  let municipality = 'Batangas Province';
  let coordsText = 'Province-wide / Multi-municipality';
  let impactMetrics: { label: string; value: string }[] = [];
  let narrativeText = '';
  let extraNotes: string[] = [];
  let isAlreadyDecided = false;
  let isRejectedDecision = false;
  let lockedApprovedPills: string[] = [];
  let requiresRejectReason = false;

  if (target.kind === 'generated_report') {
    const rep = target.item;
    title = rep.title;
    recordId = rep.id;
    categoryLabel = rep.reportType;
    severityLabel = rep.department === 'DMAD' ? 'Operations' : 'Division Log';
    statusLabel = rep.approvalStatus;
    department = rep.department;
    timestampCreated = rep.createdAt;
    timestampUpdated = rep.approvedAt || rep.rejectedAt || rep.createdAt;
    submitterName = rep.generatedByName;
    submitterRole = rep.generatedByRole;
    locationAddress = `${rep.department} Provincial Coverage`;
    municipality = 'Batangas Province';
    coordsText = 'Province-wide operational scope';
    narrativeText = rep.summary;
    isRejectedDecision = rep.approvalStatus === 'Rejected';
    isAlreadyDecided = rep.approvalStatus !== 'Pending Approval';

    // Pull live operational context matching the report type
    const activeIncidentsCount = state.incidents.filter((i) => !isPendingIntakeIncident(i) && i.status !== 'Rejected').length;
    const pendingIncidentsCount = state.incidents.filter((i) => isPendingIntakeIncident(i)).length;
    const closedRoadsCount = state.roads.filter((r) => r.roadStatus !== 'Open').length;
    const openSheltersCount = state.evacuationCenters.filter((c) => c.status === 'Open').length;
    const checkedInCount = state.evacuees.filter((e) => e.status === 'Checked in').length;

    impactMetrics = [
      { label: 'Records Included', value: `${rep.rowCount} row(s)` },
      { label: 'Report Division', value: `${rep.department} · ${rep.reportType}` },
      ...(rep.reportType === 'Incident Report'
        ? [
            { label: 'Active / Pending Incidents', value: `${activeIncidentsCount} active · ${pendingIncidentsCount} pending intake` },
            { label: 'Restricted / Closed Roads', value: `${closedRoadsCount} road segment(s)` },
          ]
        : rep.reportType === 'Evacuation Report' || rep.reportType === 'Relief Distribution Report'
        ? [
            { label: 'Open Shelters', value: `${openSheltersCount} centers` },
            { label: 'Checked-In Evacuees', value: `${checkedInCount} residents` },
          ]
        : []),
    ];

    if (rep.approvedByName) {
      extraNotes.push(`Approved by ${rep.approvedByName}${rep.approvedAt ? ` on ${formatShortDateTime(rep.approvedAt)}` : ''}`);
    }
    if (rep.rejectedByName) {
      extraNotes.push(`Rejected by ${rep.rejectedByName}${rep.rejectedAt ? ` on ${formatShortDateTime(rep.rejectedAt)}` : ''}`);
    }
  } else if (target.kind === 'incident') {
    const inc = target.item;
    const isPending = isPendingIntakeIncident(inc);
    title = inc.title;
    recordId = inc.receiptCode || inc.trackingCode || inc.id;
    categoryLabel = inc.category;
    severityLabel = inc.alertLevel;
    const isRejected =
      inc.intakeStatus === 'Rejected' ||
      inc.status === 'Rejected' ||
      inc.intakeStage === 'Rejected Intake';
    const isDmadApproved =
      !isRejected &&
      (!isPending ||
        inc.intakeStatus === 'Approved' ||
        inc.intakeStage === 'Approved · DMAD' ||
        inc.status === 'Assigned');
    const isExecApproved = Boolean(inc.executiveSignedOff || inc.executiveSignedOffBy);

    statusLabel =
      inc.intakeStage ||
      (isRejected
        ? 'Rejected Intake'
        : isPending
        ? 'Pending Intake Approval'
        : 'Approved · DMAD');
    department = 'DMAD';
    timestampCreated = inc.createdAt;
    timestampUpdated = inc.updatedAt;
    submitterName =
      [inc.reporterFirstName, inc.reporterMiddleName, inc.reporterLastName]
        .map((s) => (s || '').trim())
        .filter(Boolean)
        .join(' ') || inc.reporterName;
    submitterRole = inc.source === 'citizen' ? 'Citizen Reporter (Public Portal)' : 'Field / Staff Reporter';
    locationAddress = inc.areaName;
    municipality = inc.municipality;
    coordsText = `${inc.lat.toFixed(5)}, ${inc.lng.toFixed(5)}`;
    narrativeText = inc.description || inc.details || 'No additional narrative details provided.';
    isRejectedDecision = isRejected;
    isAlreadyDecided =
      isRejected || (isDmadApproved && !(allowExecutiveSignOff && !isExecApproved));
    if (isDmadApproved && isAlreadyDecided) {
      lockedApprovedPills = ['Already Approved · DMAD'];
      if (isExecApproved) {
        lockedApprovedPills.push('Already Approved · Executive');
      }
    }
    requiresRejectReason = true;

    impactMetrics = [
      { label: 'Incident Status', value: inc.status },
      { label: 'Assigned Response Team', value: inc.assignedTeam || 'Pending Assignment' },
      { label: 'Reporter Update', value: inc.updateSharedWithReporter || 'Under verification' },
      ...(isExecApproved
        ? [{ label: 'Executive Approval', value: `Approved by ${inc.executiveSignedOffBy || 'Executive Director'}` }]
        : []),
    ];
    if (inc.rejectionReason) {
      extraNotes.push(`Rejection Reason: ${inc.rejectionReason}`);
    }
  } else if (target.kind === 'task') {
    const task = target.item;
    title = task.title;
    recordId = task.id;
    categoryLabel = 'Task Verification';
    severityLabel = task.priority;
    statusLabel = task.status;
    department = task.department;
    timestampCreated = task.createdAt;
    timestampUpdated = task.submittedForVerificationAt || task.updatedAt;
    submitterName = task.submittedByName || task.assignedToName;
    submitterRole = `Assigned by ${task.assignedByName}`;
    locationAddress = `${task.department} Division Operations`;
    municipality = 'Batangas Province';
    coordsText = task.linkedRecordLabel || 'Division Task Queue';
    narrativeText = task.verificationNotes || task.description || 'No additional verification notes provided.';
    isAlreadyDecided =
      task.status === 'Verified & Completed' || task.status === 'Completed';
    requiresRejectReason = true;

    impactMetrics = [
      { label: 'Assigned Personnel', value: task.assignedToName },
      { label: 'Assigned By', value: task.assignedByName },
      ...(task.linkedRecordLabel ? [{ label: 'Linked Record', value: task.linkedRecordLabel }] : []),
      ...(task.proofAttachmentName ? [{ label: 'Proof Attachment', value: task.proofAttachmentName }] : []),
    ];
    if (task.description && task.verificationNotes) {
      extraNotes.push(`Task Instructions: ${task.description}`);
    }
    if (task.headReturnReason) {
      extraNotes.push(`Previous Return Feedback: ${task.headReturnReason}`);
    }
  } else if (target.kind === 'distribution') {
    const dist = target.item;
    title = `${dist.quantity} ${dist.reliefItemName}`;
    recordId = dist.id;
    categoryLabel = 'Relief Distribution';
    severityLabel = dist.status;
    statusLabel = dist.approvalStatus || 'Pending Head Approval';
    department = 'EORMD';
    timestampCreated = dist.createdAt;
    timestampUpdated = dist.updatedAt;
    submitterName = 'EORMD Logistics Staff';
    submitterRole = dist.recipientType;
    locationAddress = dist.evacuationCenterName || dist.householdLabel || dist.municipality;
    municipality = dist.municipality;
    coordsText = dist.stockDeducted ? 'Inventory Deducted' : 'Pending Stock Deduction';
    narrativeText =
      dist.notes ||
      `Scheduled dispatch of ${dist.quantity} units of ${dist.reliefItemName} to ${dist.evacuationCenterName || dist.householdLabel || dist.municipality}.`;
    isRejectedDecision = dist.status === 'Cancelled';
    isAlreadyDecided = dist.approvalStatus === 'Approved' || dist.status === 'Cancelled';

    impactMetrics = [
      { label: 'Relief Item', value: dist.reliefItemName },
      { label: 'Dispatch Quantity', value: `${dist.quantity} unit(s)` },
      { label: 'Recipient Target', value: dist.evacuationCenterName || dist.householdLabel || 'Assigned Sector' },
      { label: 'Inventory Impact', value: dist.stockDeducted ? 'Deducted from stock' : 'Will deduct upon approval & dispatch' },
    ];
  } else if (target.kind === 'registration') {
    const reg = target.item;
    title = reg.fullName;
    recordId = reg.id;
    categoryLabel = 'Resident Registration';
    severityLabel = reg.supportNeeds ? 'Needs Support' : 'Standard';
    statusLabel = reg.reviewStatus;
    department = 'CAID';
    timestampCreated = reg.createdAt;
    timestampUpdated = reg.updatedAt;
    submitterName = reg.fullName;
    submitterRole = `Citizen Registrant (Age ${reg.age})`;
    locationAddress = reg.homeAddress || `Brgy. ${reg.barangay}`;
    municipality = `${reg.barangay ? `Brgy. ${reg.barangay}, ` : ''}${reg.municipality}`;
    coordsText = reg.householdLabel || 'Household Intake';
    narrativeText = `Support Needs: ${reg.supportNeeds || 'None declared'} · Medical Condition: ${reg.medicalCondition || 'None declared'}.`;
    isRejectedDecision = reg.reviewStatus === 'Declined';
    isAlreadyDecided = reg.reviewStatus !== 'Pending';

    impactMetrics = [
      { label: 'Contact Phone', value: reg.phone || 'N/A' },
      { label: 'Household Label', value: reg.householdLabel || 'New Household' },
      { label: 'Emergency Contact', value: `${reg.emergencyContactName || 'N/A'} (${reg.emergencyContactPhone || 'N/A'})` },
      { label: 'Support / Medical', value: `${reg.supportNeeds || 'None'} · ${reg.medicalCondition || 'None'}` },
    ];
  } else if (target.kind === 'public_alert') {
    const al = target.item;
    title = al.alertTitle;
    recordId = al.id;
    categoryLabel = `Public Alert · ${al.alertType}`;
    severityLabel = al.alertLevel;
    statusLabel = al.approvalStatus || 'Pending Head Review';
    department = 'CAID';
    timestampCreated = al.createdAt;
    timestampUpdated = al.updatedAt;
    submitterName = 'CAID Public Information Desk';
    submitterRole = 'Public Advisory Draft';
    locationAddress = al.areaName || al.municipality;
    municipality = al.municipality;
    coordsText = al.publishToPublicDashboard ? 'Live on Public Portal' : 'Hidden Draft (Pending Review)';
    narrativeText = al.publicMessage;
    isAlreadyDecided = al.approvalStatus === 'Approved' && al.publishToPublicDashboard;

    impactMetrics = [
      { label: 'Alert Type', value: al.alertType },
      { label: 'Target Area', value: `${al.areaName} (${al.municipality})` },
      { label: 'Public Portal Visibility', value: al.publishToPublicDashboard ? 'Published' : 'Draft Only' },
    ];
    if (al.guidance) {
      extraNotes.push(`Recommended Citizen Guidance: ${al.guidance}`);
    }
  } else if (target.kind === 'community_update') {
    const post = target.item;
    title = post.postTitle;
    recordId = post.id;
    categoryLabel = `Community Update · ${post.updateType}`;
    severityLabel = post.publicationStatus;
    statusLabel = post.approvalStatus || 'Pending Head Review';
    department = 'CAID';
    timestampCreated = post.createdAt;
    timestampUpdated = post.lastUpdate;
    submitterName = post.authorUnit || 'CAID Field Communications';
    submitterRole = 'Community Bulletin Draft';
    locationAddress = post.landmark || (post.barangay ? `Brgy. ${post.barangay}` : post.municipality);
    municipality = `${post.barangay ? `Brgy. ${post.barangay}, ` : ''}${post.municipality}`;
    coordsText =
      typeof post.lat === 'number' && typeof post.lng === 'number'
        ? `${post.lat.toFixed(5)}, ${post.lng.toFixed(5)}`
        : 'Municipality-level dispatch';
    narrativeText = post.summary;
    isAlreadyDecided = post.approvalStatus === 'Approved' && post.publicationStatus === 'Published';

    impactMetrics = [
      { label: 'Authoring Unit', value: post.authorUnit },
      { label: 'Publication Status', value: post.publicationStatus },
      { label: 'Privacy Check', value: post.photoPrivacyConfirmed ? 'Photo Privacy Confirmed' : 'Pending Privacy Confirmation' },
    ];
    if (post.photoCaption) {
      extraNotes.push(`Photo Caption: ${post.photoCaption}`);
    }
  }

  const effectiveReadOnly = !canApprove || isAlreadyDecided;
  const effectiveReadOnlyNote = isAlreadyDecided
    ? isRejectedDecision
      ? 'Rejection already recorded.'
      : 'Approval already recorded.'
    : !canApprove
    ? readOnlyReason || `Read-Only View — Approval restricted to ${department} Head`
    : undefined;

  const handleRejectClick = () => {
    if (effectiveReadOnly || !onReject) return;
    if (requiresRejectReason && !rejectFormOpen) {
      setRejectFormOpen(true);
      return;
    }
    onReject(rejectReason.trim() || undefined);
    onClose();
  };

  const handleConfirmRejectForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onReject) return;
    const finalReason =
      target.kind === 'incident'
        ? rejectPreset === 'Custom'
          ? rejectReason.trim() || 'Rejected during DMAD intake review'
          : rejectReason.trim()
          ? `${rejectPreset} — ${rejectReason.trim()}`
          : rejectPreset
        : rejectReason.trim() || 'Returned for correction by Department Head';
    onReject(finalReason);
    onClose();
  };

  return (
    <ModalShell
      open={!!target}
      onClose={onClose}
      onBack={onClose}
      title={title}
      subtitle={`${categoryLabel} · ${department} · ID: ${recordId}`}
      maxWidthClass="max-w-3xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {effectiveReadOnlyNote ? (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                isAlreadyDecided && !isRejectedDecision
                  ? 'border-emerald-600/35 bg-emerald-600/12 text-emerald-800 dark:text-emerald-300'
                  : 'border-[#F59E0B]/40 bg-[#F59E0B]/12 text-amber-900 dark:text-amber-200'
              }`}
            >
              {isAlreadyDecided && !isRejectedDecision ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-[#D97706] dark:text-[#F59E0B] shrink-0" />
              )}
              <span>{effectiveReadOnlyNote}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <Eye className="w-3.5 h-3.5 text-[#F59E0B]" />
              Review full details before recording approval decision
            </span>
          )}

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="tactile min-h-[40px] sm:min-h-[36px] px-4 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B] whitespace-nowrap"
            >
              Close
            </button>

            {isAlreadyDecided ? (
              isRejectedDecision ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border border-[#E11D48]/35 bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 whitespace-nowrap">
                  <XCircle className="w-3.5 h-3.5" />
                  <span>{statusLabel}</span>
                </span>
              ) : (
                (lockedApprovedPills.length > 0
                  ? lockedApprovedPills
                  : [`Already ${statusLabel}`]
                ).map((pill) => (
                  <span
                    key={pill}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border border-emerald-600/35 bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{pill}</span>
                  </span>
                ))
              )
            ) : (
              <>
                <button
                  type="button"
                  disabled={effectiveReadOnly || !onReject}
                  onClick={handleRejectClick}
                  title={effectiveReadOnlyNote || 'Reject this item'}
                  className={`tactile min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap ${
                    effectiveReadOnly || !onReject
                      ? 'bg-[#E11D48]/35 text-white/80 cursor-not-allowed opacity-60'
                      : 'bg-[#E11D48] text-white hover:bg-rose-700'
                  }`}
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>{rejectLabel}</span>
                </button>

                <button
                  type="button"
                  disabled={effectiveReadOnly || !onApprove}
                  onClick={() => {
                    if (effectiveReadOnly || !onApprove) return;
                    onApprove();
                    onClose();
                  }}
                  title={effectiveReadOnlyNote || 'Approve this item'}
                  className={`tactile min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap ${
                    effectiveReadOnly || !onApprove
                      ? 'bg-[#10B981]/35 text-white/80 cursor-not-allowed opacity-60'
                      : 'bg-[#10B981] text-white hover:bg-emerald-600'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{approveLabel}</span>
                </button>
              </>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {/* 1. Header Badges Strip */}
        <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/70 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                  department
                )}`}
              >
                <Building2 className="w-3 h-3" />
                {department}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-800 text-[#0F172A] dark:text-slate-200">
                <FileText className="w-3 h-3 text-[#F59E0B]" />
                {categoryLabel}
              </span>
              {severityLabel && <AlertBadge level={severityLabel} />}
              <AlertBadge level={statusLabel} />
            </div>
            <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              Ref: {recordId}
            </span>
          </div>
          <div className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-slate-100 leading-snug break-words">
            {title}
          </div>
        </div>

        {/* 2. Submission Metadata */}
        <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/70 p-3.5 space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <CalendarClock className="w-3.5 h-3.5 text-[#F59E0B]" />
            Submission Metadata
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-lg border border-[#CBD5E1]/70 dark:border-slate-700/70 bg-[#F6F8FA] dark:bg-slate-800/60 p-2.5">
              <div className="text-[10px] text-slate-500 dark:text-slate-400">Submitted Timestamp</div>
              <div className="font-mono font-semibold text-[#0F172A] dark:text-slate-100 mt-0.5 tabular-nums">
                {formatShortDateTime(timestampCreated)}
              </div>
              {timestampUpdated && timestampUpdated !== timestampCreated && (
                <div className="text-[10px] font-mono text-slate-500 mt-0.5 tabular-nums">
                  Updated: {formatShortDateTime(timestampUpdated)}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-[#CBD5E1]/70 dark:border-slate-700/70 bg-[#F6F8FA] dark:bg-slate-800/60 p-2.5">
              <div className="text-[10px] text-slate-500 dark:text-slate-400">Submitted By</div>
              <div className="font-semibold text-[#0F172A] dark:text-slate-100 mt-0.5 break-words">
                {submitterName}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{submitterRole}</div>
            </div>

            <div className="rounded-lg border border-[#CBD5E1]/70 dark:border-slate-700/70 bg-[#F6F8FA] dark:bg-slate-800/60 p-2.5">
              <div className="text-[10px] text-slate-500 dark:text-slate-400">Originating Department</div>
              <div className="font-bold text-[#0F172A] dark:text-slate-100 mt-0.5">{department}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{categoryLabel}</div>
            </div>
          </div>

          {/* Full Structured Citizen Reporter Details for Incident Reports */}
          {target.kind === 'incident' && (
            <div className="rounded-lg border border-[#CBD5E1]/80 dark:border-slate-700/80 bg-[#F6F8FA] dark:bg-slate-800/50 p-3 space-y-2">
              <div className="text-[11px] font-bold text-[#0F172A] dark:text-slate-200 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#F59E0B]" />
                Citizen Reporter Contact Details (Staff Workspace Only)
              </div>
              {allowReporterDetails ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <div className="text-[10px] text-slate-500">First Name</div>
                    <div className="font-semibold text-[#0F172A] dark:text-slate-100">
                      {target.item.reporterFirstName ||
                        target.item.reporter?.firstName ||
                        target.item.reporterName?.split(' ')[0] ||
                        'Not specified'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Middle Name</div>
                    <div className="font-semibold text-[#0F172A] dark:text-slate-100">
                      {target.item.reporterMiddleName ||
                        target.item.reporter?.middleName ||
                        '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Last Name</div>
                    <div className="font-semibold text-[#0F172A] dark:text-slate-100">
                      {target.item.reporterLastName ||
                        target.item.reporter?.lastName ||
                        target.item.reporterName?.split(' ').slice(1).join(' ') ||
                        'Not specified'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Gender</div>
                    <div className="font-semibold text-[#0F172A] dark:text-slate-100">
                      {target.item.reporterGender || target.item.reporter?.gender || 'Not specified'}
                    </div>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[10px] text-slate-500">Email</div>
                      <div className="font-semibold text-[#0F172A] dark:text-slate-100 break-all">
                        {target.item.reporterEmail || target.item.reporter?.email || 'Not provided'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-[10px] text-slate-500">Phone Number</div>
                      <div className="font-semibold font-mono text-[#0F172A] dark:text-slate-100 tabular-nums">
                        {target.item.reporterPhone || target.item.reporter?.phone || 'N/A'}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                  <span>
                    Citizen reporter contact fields are restricted to DMAD, CAID, and Executive Director roles.
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 3. Location & Impact */}
        <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/70 p-3.5 space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#F59E0B]" />
            Location &amp; Operational Impact
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-[#CBD5E1]/70 dark:border-slate-700/70 bg-[#F6F8FA] dark:bg-slate-800/60 p-2.5">
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                Location / Zone &amp; Municipality
              </div>
              <div className="font-semibold text-[#0F172A] dark:text-slate-100 mt-0.5">
                {locationAddress} · {municipality}
              </div>
            </div>
            <div className="rounded-lg border border-[#CBD5E1]/70 dark:border-slate-700/70 bg-[#F6F8FA] dark:bg-slate-800/60 p-2.5">
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                GPS Coordinates / Scope
              </div>
              <div className="font-mono font-semibold text-[#0F172A] dark:text-slate-100 mt-0.5 tabular-nums">
                {coordsText}
              </div>
            </div>
          </div>

          {impactMetrics.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {impactMetrics.map((m, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-[#CBD5E1]/60 dark:border-slate-700/60 px-2.5 py-2 flex items-center justify-between gap-2 bg-white dark:bg-slate-900/40"
                >
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">{m.label}</span>
                  <span className="text-[11px] font-semibold text-[#0F172A] dark:text-slate-100 text-right">
                    {m.value}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 4. Full Narrative & Notes */}
        <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/70 p-3.5 space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#F59E0B]" />
            Full Narrative, Observations &amp; Notes
          </div>
          <p className="text-xs text-[#0F172A] dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
            {narrativeText}
          </p>

          {extraNotes.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {extraNotes.map((note, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-[#CBD5E1]/80 dark:border-slate-700/80 bg-[#F6F8FA] dark:bg-slate-800/60 px-3 py-2 text-[11px] text-slate-700 dark:text-slate-300"
                >
                  {note}
                </div>
              ))}
            </div>
          )}

          {target.kind === 'task' && target.item.linkedRecordLabel && (
            <div className="rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-800/60 p-2.5 flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#F59E0B] shrink-0" />
              <div>
                <div className="text-[10px] text-slate-500">Linked Department Record</div>
                <div className="font-semibold text-[#0F172A] dark:text-slate-100">
                  {target.item.linkedRecordLabel}
                </div>
              </div>
            </div>
          )}

          {target.kind === 'task' && target.item.proofAttachmentName && (
            <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/8 p-2.5 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                <Paperclip className="w-3.5 h-3.5" />
                <span>{target.item.proofAttachmentName}</span>
              </div>
              {target.item.proofAttachmentUrl && (
                <img
                  src={target.item.proofAttachmentUrl}
                  alt={target.item.proofAttachmentName}
                  className="max-h-52 rounded-lg border border-[#CBD5E1] dark:border-slate-700 object-contain"
                />
              )}
            </div>
          )}

          {target.kind === 'community_update' && target.item.photoUrl && (
            <img
              src={target.item.photoUrl}
              alt={target.item.photoCaption || target.item.postTitle}
              className="max-h-56 rounded-lg border border-[#CBD5E1] dark:border-slate-700 object-contain"
            />
          )}

          {target.kind === 'incident' && target.item.timeline && target.item.timeline.length > 0 && (
            <div className="pt-2 space-y-1.5 border-t border-[#CBD5E1]/70 dark:border-slate-700/70">
              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Status &amp; Verification Timeline
              </div>
              <div className="space-y-1.5">
                {target.item.timeline.map((entry, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-[#CBD5E1]/70 dark:border-slate-700/70 bg-[#F6F8FA] dark:bg-slate-800/50 px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-[#0F172A] dark:text-slate-100">
                        {entry.status}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                        {formatShortDateTime(entry.timestamp)} · {entry.author}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                      {entry.note}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Optional Inline Rejection Reason Prompt (for Incidents & Task Returns) */}
        {rejectFormOpen && requiresRejectReason && !effectiveReadOnly && (
          <form
            onSubmit={handleConfirmRejectForm}
            className="rounded-xl border border-[#E11D48]/45 bg-[#E11D48]/8 p-3.5 space-y-3"
          >
            <div className="flex items-center gap-2 font-bold text-[#BE123C] dark:text-rose-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {target.kind === 'task'
                  ? 'Return Task for Correction'
                  : 'Specify Rejection Reason'}
              </span>
            </div>

            {target.kind === 'incident' && (
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Duplicate report',
                  'Insufficient location/details',
                  'Unconfirmed / false report',
                  'Custom',
                ].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setRejectPreset(opt)}
                    className={`tactile px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                      rejectPreset === opt
                        ? 'border-[#E11D48] bg-[#E11D48]/15 text-[#BE123C] dark:text-rose-200 font-bold'
                        : 'border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {opt === 'Custom' ? 'Custom note' : opt}
                  </button>
                ))}
              </div>
            )}

            <textarea
              rows={2}
              required={target.kind === 'task' || rejectPreset === 'Custom'}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder={
                target.kind === 'task'
                  ? 'Enter brief correction note for staff member...'
                  : 'Optional note visible in Track my report...'
              }
              className={FieldTextareaClass}
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectFormOpen(false)}
                className="tactile px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="tactile px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[#E11D48] text-white hover:bg-rose-700"
              >
                Confirm {rejectLabel}
              </button>
            </div>
          </form>
        )}
      </div>
    </ModalShell>
  );
};
