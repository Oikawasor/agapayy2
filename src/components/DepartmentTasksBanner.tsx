import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FileCheck2,
  Link2,
  Paperclip,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { formatShortDateTime, useResilink } from '../context/ResilinkContext';
import { DepartmentId, DepartmentTask, DisasterIncident } from '../types/resilink';
import {
  canManageDepartmentTasks,
  canViewReporterDetails,
  getDepartmentBadgeLightClasses,
  isPendingIntakeIncident,
  sortIncidentsPendingNewestFirst,
} from '../utils/permissions';
import { AlertBadge, FieldInputClass, FieldTextareaClass, ModalShell } from './ModuleChrome';
import { ApprovalInspectionModal, InspectableQueueItem } from './ApprovalInspectionModal';
import {
  ExecutiveApprovalTableSection,
  ExecutiveLiveIncidentQueues,
  SubmitMajorRequestModal,
} from '../modules/ExecutiveModules';

function isTaskCompleted(task: DepartmentTask): boolean {
  return task.status === 'Verified & Completed' || task.status === 'Completed';
}

export const DepartmentTasksBanner: React.FC<{
  department?: DepartmentId;
}> = ({ department }) => {
  const {
    state,
    activeUser,
    activeModule,
    setActiveModule,
    saveDepartmentTask,
    updateDepartmentTaskStatus,
    submitTaskForVerification,
    verifyAndCompleteTask,
    returnTaskForCorrection,
    deleteDepartmentTask,
    approveIncidentIntake,
    rejectIncidentIntake,
    approvePublicAlert,
    deletePublicAlert,
    approveCommunityUpdate,
    saveCommunityUpdate,
    approveReliefDistribution,
    saveReliefDistribution,
    approveGeneratedReport,
    rejectGeneratedReport,
    saveRegistration,
  } = useResilink();

  const targetDept =
    department ||
    (activeUser.department !== 'EXEC' ? activeUser.department : undefined);

  const [expanded, setExpanded] = useState(true);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [escalateModalOpen, setEscalateModalOpen] = useState(false);
  const [inspectingItem, setInspectingItem] = useState<InspectableQueueItem | null>(null);
  const [rejectingIncident, setRejectingIncident] = useState<DisasterIncident | null>(null);
  const [rejectionPreset, setRejectionPreset] = useState<string>('Duplicate report');
  const [rejectionNote, setRejectionNote] = useState<string>('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskAssigneeId, setTaskAssigneeId] = useState('');
  const [taskPriority, setTaskPriority] = useState<'Normal' | 'High'>('High');

  // Task Verification Submission Modal (Staff)
  const [submittingTask, setSubmittingTask] = useState<DepartmentTask | null>(null);
  const [verificationNotes, setVerificationNotes] = useState('');
  const [linkedRecordValue, setLinkedRecordValue] = useState('');
  const [proofFileName, setProofFileName] = useState('');
  const [proofFileUrl, setProofFileUrl] = useState('');

  // View Proof Modal (Staff, Head, Executive)
  const [viewingProofTask, setViewingProofTask] = useState<DepartmentTask | null>(null);

  // Return Task Modal (Department Head)
  const [returningTask, setReturningTask] = useState<DepartmentTask | null>(null);
  const [returnReason, setReturnReason] = useState('');

  if (!targetDept) return null;

  const isHead = canManageDepartmentTasks(activeUser, targetDept);
  const isDeptHead =
    activeUser.role === 'Department Head' && activeUser.department === targetDept;
  const isExecutive =
    activeUser.role === 'Executive Director' || activeUser.department === 'EXEC';
  const allowReporterDetails = canViewReporterDetails(activeUser);

  const deptMeta = state.departments.find((d) => d.id === targetDept);
  const deptTasks = state.departmentTasks.filter((t) => t.department === targetDept);
  const myTasks = deptTasks.filter((t) => t.assignedToId === activeUser.id);
  const openTasks = deptTasks.filter((t) => !isTaskCompleted(t));
  const completedTasksCount = deptTasks.filter(isTaskCompleted).length;
  const completionPct =
    deptTasks.length > 0 ? Math.round((completedTasksCount / deptTasks.length) * 100) : 100;
  const pendingVerificationTasks = deptTasks.filter(
    (t) => t.status === 'Awaiting Head Verification'
  );
  const deptStaff = state.staffMembers.filter(
    (s) => s.department === targetDept && s.enabled
  );

  const linkedRecordOptions: { id: string; label: string }[] = (() => {
    if (targetDept === 'EORMD') {
      return [
        ...state.evacuationCenters.slice(0, 40).map((c) => ({
          id: `ec:${c.id}`,
          label: `Evacuation Center: ${c.centerName} (${c.municipality})`,
        })),
        ...state.reliefDistributions.map((d) => ({
          id: `dist:${d.id}`,
          label: `Relief Distribution: ${d.quantity} ${d.reliefItemName} · ${d.municipality}`,
        })),
      ];
    }
    if (targetDept === 'DMAD') {
      return [
        ...state.incidents
          .filter(
            (i) => (i.intakeStatus ?? (i.verifiedByStaff ? 'Approved' : 'Pending')) === 'Approved'
          )
          .map((i) => ({
            id: `inc:${i.id}`,
            label: `Disaster Incident: ${i.trackingCode} · ${i.title}`,
          })),
        ...state.floodStations.map((f) => ({
          id: `flood:${f.id}`,
          label: `Flood Monitoring: ${f.stationName} (${f.waterLevelFt} ft · ${f.alertLevel})`,
        })),
        ...state.roads.map((r) => ({
          id: `road:${r.id}`,
          label: `Roadblock / Road: ${r.roadName} (${r.roadStatus})`,
        })),
      ];
    }
    if (targetDept === 'CAID') {
      return [
        ...state.registrations.map((r) => ({
          id: `reg:${r.id}`,
          label: `Resident Registration: ${r.fullName} (${r.municipality})`,
        })),
        ...state.publicAlerts.map((a) => ({
          id: `alert:${a.id}`,
          label: `Public Alert: ${a.alertTitle} (${a.municipality})`,
        })),
      ];
    }
    if (targetDept === 'ISAD') {
      return [
        ...state.staffMembers.map((s) => ({
          id: `staff:${s.id}`,
          label: `User Account: ${s.fullName} (${s.department} · ${s.role})`,
        })),
        ...state.activityLogs.slice(0, 20).map((l) => ({
          id: `log:${l.id}`,
          label: `System Log: ${l.module} · ${l.action} (${l.recordTitle})`,
        })),
      ];
    }
    return [];
  })();

  // Pending approvals strictly scoped to this division (sorted newest-first)
  const pendingIncidents =
    targetDept === 'DMAD'
      ? sortIncidentsPendingNewestFirst(
          state.incidents.filter((i) => isPendingIntakeIncident(i))
        )
      : [];
  const pendingDmadReports =
    targetDept === 'DMAD'
      ? state.generatedReports.filter(
          (r) => r.department === 'DMAD' && r.approvalStatus === 'Pending Approval'
        )
      : [];

  const pendingDistributions =
    targetDept === 'EORMD'
      ? state.reliefDistributions.filter(
          (d) => d.approvalStatus === 'Pending Head Approval' && d.status !== 'Cancelled'
        )
      : [];
  const pendingEormdReports =
    targetDept === 'EORMD'
      ? state.generatedReports.filter(
          (r) => r.department === 'EORMD' && r.approvalStatus === 'Pending Approval'
        )
      : [];

  const pendingRegs =
    targetDept === 'CAID'
      ? state.registrations.filter((r) => r.reviewStatus === 'Pending')
      : [];
  const pendingAlerts =
    targetDept === 'CAID'
      ? state.publicAlerts.filter((a) => a.approvalStatus === 'Pending Head Review')
      : [];
  const pendingPosts =
    targetDept === 'CAID'
      ? state.communityUpdates.filter((p) => p.approvalStatus === 'Pending Head Review')
      : [];

  const pendingCount =
    pendingVerificationTasks.length +
    pendingIncidents.length +
    pendingDmadReports.length +
    pendingDistributions.length +
    pendingEormdReports.length +
    pendingRegs.length +
    pendingAlerts.length +
    pendingPosts.length;

  const openAssignModal = () => {
    const defaultStaff =
      deptStaff.find((s) => s.role === 'Department Staff') || deptStaff[0];
    setTaskTitle('');
    setTaskDesc('');
    setTaskAssigneeId(defaultStaff?.id || '');
    setTaskPriority('High');
    setAssignModalOpen(true);
  };

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !taskAssigneeId) return;
    saveDepartmentTask({
      department: targetDept,
      title: taskTitle.trim(),
      description: taskDesc.trim(),
      assignedToId: taskAssigneeId,
      priority: taskPriority,
      status: 'Pending',
    });
    setAssignModalOpen(false);
  };

  const openVerificationModal = (task: DepartmentTask) => {
    setSubmittingTask(task);
    setVerificationNotes(task.verificationNotes || '');
    setLinkedRecordValue(task.linkedRecordId || '');
    setProofFileName(task.proofAttachmentName || '');
    setProofFileUrl(task.proofAttachmentUrl || '');
  };

  const handleVerificationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!submittingTask || !verificationNotes.trim()) return;
    const matchedRecord = linkedRecordOptions.find((o) => o.id === linkedRecordValue);
    submitTaskForVerification(submittingTask.id, {
      verificationNotes: verificationNotes.trim(),
      linkedRecordId: linkedRecordValue || undefined,
      linkedRecordLabel: matchedRecord?.label,
      proofAttachmentName: proofFileName.trim() || undefined,
      proofAttachmentUrl: proofFileUrl || undefined,
    });
    setSubmittingTask(null);
  };

  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProofFileName(file.name);
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setProofFileUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    } else {
      setProofFileUrl('');
    }
  };

  const openReturnModal = (task: DepartmentTask) => {
    setReturningTask(task);
    setReturnReason('');
  };

  const handleConfirmReturnTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!returningTask || !returnReason.trim()) return;
    returnTaskForCorrection(returningTask.id, returnReason.trim());
    setReturningTask(null);
  };

  const openRejectModal = (inc: DisasterIncident) => {
    setRejectingIncident(inc);
    setRejectionPreset('Duplicate report');
    setRejectionNote('');
  };

  const handleConfirmReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingIncident) return;
    const finalReason =
      rejectionPreset === 'Custom'
        ? rejectionNote.trim() || 'Rejected during DMAD intake review'
        : rejectionNote.trim()
        ? `${rejectionPreset} — ${rejectionNote.trim()}`
        : rejectionPreset;
    rejectIncidentIntake(rejectingIncident.id, finalReason);
    setRejectingIncident(null);
    setInspectingItem(null);
  };

  // Staff tier: Monitor Staff Tasks, Assign Tasks, Approve Submissions are hidden per 3-Tier Matrix.
  // Staff sees their own tasks in [DEPARTMENT] · TASK QUEUE with explicit 3-option select + Submit Task Verification modal.
  if (!isHead) {
    return (
      <>
        <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#CBD5E1] dark:border-slate-700 bg-white/70 dark:bg-slate-900/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <span
                className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                  targetDept
                )}`}
              >
                {targetDept}
              </span>
              <h2 className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-slate-100">
                {targetDept} · Task Queue ({myTasks.filter((t) => !isTaskCompleted(t)).length} open)
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {targetDept === 'DMAD' && activeModule !== 'disaster_incidents' && (
                <button
                  type="button"
                  onClick={() => setActiveModule('disaster_incidents')}
                  className="tactile inline-flex items-center gap-1 text-xs font-semibold text-[#D97706] dark:text-[#F59E0B] hover:underline whitespace-nowrap"
                >
                  <span>View DMAD Tasks</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Assigned by {targetDept} Head · Staff Execution View
              </span>
            </div>
          </div>
          <div className="p-4">
            {myTasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-slate-700 p-4 text-xs text-slate-500 text-center">
                No personal tasks currently assigned to {activeUser.fullName}.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {myTasks.map((task) => {
                  const isAwaiting = task.status === 'Awaiting Head Verification';
                  const isDone = isTaskCompleted(task);
                  const isLocked = isAwaiting || isDone;
                  const selectValue = isAwaiting ? 'Submit for Verification' : task.status;

                  return (
                    <div
                      key={task.id}
                      className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2.5">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                              {task.title}
                            </span>
                            <AlertBadge level={isDone ? 'Verified & Completed' : task.status} />
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            By {task.assignedByName}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setInspectingItem({ kind: 'task', item: task })}
                            className="tactile inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#F59E0B] text-[#0F172A] dark:text-slate-100 whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View
                          </button>
                          {isDone ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Locked
                            </span>
                          ) : (
                            <select
                              aria-label={`Status for ${task.title}`}
                              disabled={isLocked}
                              value={selectValue}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === 'Submit for Verification') {
                                  openVerificationModal(task);
                                } else if (val === 'Pending' || val === 'In Progress') {
                                  updateDepartmentTaskStatus(task.id, val);
                                }
                              }}
                              className={`h-8 px-2.5 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/50 ${
                                isLocked ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer hover:border-[#F59E0B]'
                              }`}
                            >
                              <option value="Pending">Pending</option>
                              <option value="In Progress">In Progress</option>
                              <option value="Submit for Verification">Submit for Verification</option>
                            </select>
                          )}

                          {(isAwaiting || isDone) && task.verificationNotes && (
                            <button
                              type="button"
                              onClick={() => setViewingProofTask(task)}
                              className="tactile inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#F59E0B] text-[#0F172A] dark:text-slate-100"
                            >
                              <FileCheck2 className="w-3.5 h-3.5 text-[#F59E0B]" />
                              View Proof
                            </button>
                          )}
                        </div>
                      </div>

                      {task.headReturnReason && task.status === 'In Progress' && (
                        <div className="rounded-lg border border-[#E11D48]/35 bg-[#E11D48]/10 px-2.5 py-1.5 text-[11px] text-[#BE123C] dark:text-rose-200 flex items-start gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>
                            <span className="font-bold">
                              Returned by {task.returnedByName || `${targetDept} Head`}:
                            </span>{' '}
                            {task.headReturnReason}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Submit Task Verification Modal */}
        <ModalShell
          open={!!submittingTask}
          onClose={() => setSubmittingTask(null)}
          title="Submit Task Verification"
          subtitle={
            submittingTask ? `${submittingTask.department} · ${submittingTask.title}` : undefined
          }
          maxWidthClass="max-w-lg"
        >
          {submittingTask && (
            <form onSubmit={handleVerificationSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Verification Notes / Findings *
                </label>
                <textarea
                  required
                  rows={3}
                  value={verificationNotes}
                  onChange={(e) => setVerificationNotes(e.target.value)}
                  placeholder="e.g., Verified Sto. Tomas & Malvar dispatch manifests and vehicle departure"
                  className={FieldTextareaClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Linked Department Record (Optional)
                </label>
                <select
                  value={linkedRecordValue}
                  onChange={(e) => setLinkedRecordValue(e.target.value)}
                  className={FieldInputClass}
                >
                  <option value="">None / General operational task</option>
                  {linkedRecordOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold">
                  Field Proof / Photo Attachment (Optional)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="tactile flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-dashed border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-900 cursor-pointer hover:border-[#F59E0B] text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    <Paperclip className="w-3.5 h-3.5 text-[#F59E0B]" />
                    <span className="truncate">
                      {proofFileName ? proofFileName : 'Upload photo or file'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,.pdf,.doc,.docx"
                      onChange={handleProofFileChange}
                      className="hidden"
                    />
                  </label>
                  <input
                    value={proofFileName}
                    onChange={(e) => {
                      setProofFileName(e.target.value);
                      if (!e.target.value) setProofFileUrl('');
                    }}
                    placeholder="Or enter proof filename / ref"
                    className={FieldInputClass}
                  />
                </div>
                {proofFileName && (
                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold">
                    <Paperclip className="w-3 h-3" />
                    <span>Proof attached: {proofFileName}</span>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmittingTask(null)}
                  className="tactile px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#10B981] text-white hover:bg-emerald-600"
                >
                  Submit for Head Verification
                </button>
              </div>
            </form>
          )}
        </ModalShell>

        {/* View Proof Modal */}
        <ModalShell
          open={!!viewingProofTask}
          onClose={() => setViewingProofTask(null)}
          title="Task Verification Proof"
          subtitle={
            viewingProofTask
              ? `${viewingProofTask.department} · ${viewingProofTask.title}`
              : undefined
          }
          maxWidthClass="max-w-lg"
        >
          {viewingProofTask && (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <AlertBadge
                  level={
                    isTaskCompleted(viewingProofTask)
                      ? 'Verified & Completed'
                      : viewingProofTask.status
                  }
                />
                {viewingProofTask.submittedForVerificationAt && (
                  <span className="font-mono text-[11px] text-slate-500">
                    Submitted {formatShortDateTime(viewingProofTask.submittedForVerificationAt)}
                  </span>
                )}
              </div>
              <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3.5 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Verification Notes / Findings
                </div>
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                  {viewingProofTask.verificationNotes || 'No notes provided.'}
                </p>
              </div>
              {viewingProofTask.linkedRecordLabel && (
                <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3 flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  <div>
                    <div className="text-[10px] text-slate-500">Linked Department Record</div>
                    <div className="font-semibold text-[#0F172A] dark:text-slate-100">
                      {viewingProofTask.linkedRecordLabel}
                    </div>
                  </div>
                </div>
              )}
              {viewingProofTask.proofAttachmentName && (
                <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3 space-y-2">
                  <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300">
                    <Paperclip className="w-4 h-4" />
                    <span>{viewingProofTask.proofAttachmentName}</span>
                  </div>
                  {viewingProofTask.proofAttachmentUrl && (
                    <img
                      src={viewingProofTask.proofAttachmentUrl}
                      alt={viewingProofTask.proofAttachmentName}
                      className="max-h-56 rounded-lg border border-[#CBD5E1] dark:border-slate-700 object-contain"
                    />
                  )}
                </div>
              )}
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setViewingProofTask(null)}
                  className="tactile px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </ModalShell>
      </>
    );
  }

  return (
    <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
      {/* Header strip */}
      <div className="px-4 py-3 border-b border-[#CBD5E1] dark:border-slate-700 bg-white/70 dark:bg-slate-900/40 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span
            className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
              targetDept
            )}`}
          >
            {targetDept}
          </span>
          <h2 className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate">
            Department Tasks &amp; Pending Approvals
          </h2>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {openTasks.length} active tasks · {completedTasksCount}/{deptTasks.length} verified ({completionPct}%) · {pendingCount} pending approvals
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {targetDept === 'DMAD' && activeModule !== 'disaster_incidents' && (
            <button
              type="button"
              onClick={() => setActiveModule('disaster_incidents')}
              className="tactile inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-[#F59E0B] hover:bg-amber-500/20 whitespace-nowrap"
            >
              <span>View DMAD Tasks</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          {activeUser.role === 'Department Head' && (
            <button
              type="button"
              onClick={() => setEscalateModalOpen(true)}
              className="tactile inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-[#0B1220] dark:bg-slate-700 text-[#F59E0B] hover:opacity-90 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              Submit Major Request / Recommend
            </button>
          )}
          {isDeptHead && (
            <button
              type="button"
              onClick={openAssignModal}
              className="tactile inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Assign task
            </button>
          )}
          {activeUser.role === 'Department Head' && (
            <button
              type="button"
              onClick={() => setActiveModule('department_monitoring')}
              className="tactile inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5 text-[#F59E0B]" />
              Cross-Dept View
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="tactile px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            {expanded ? 'Collapse' : 'Expand'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Task queue — Read-only statuses for Head & Executive (NO cyclic buttons or progress dropdowns) */}
          <div className="lg:col-span-7 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <ClipboardCheck className="w-3.5 h-3.5 text-[#F59E0B]" />
                {deptMeta?.name} · Task Queue
              </span>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {completedTasksCount}/{deptTasks.length} verified ({completionPct}%)
              </span>
            </div>

            {deptTasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-slate-700 p-4 text-xs text-slate-500 text-center">
                No tasks assigned in {targetDept} yet.
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {deptTasks.map((task) => {
                  const displayStatus = isTaskCompleted(task)
                    ? 'Verified & Completed'
                    : task.status;

                  return (
                    <div
                      key={task.id}
                      className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3 flex flex-wrap items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                            {task.title}
                          </span>
                          {task.priority === 'High' && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 border border-[#E11D48]/30">
                              High
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Assigned to <span className="font-semibold">{task.assignedToName}</span> ·
                          By {task.assignedByName}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <AlertBadge level={displayStatus} />
                        <button
                          type="button"
                          onClick={() => setInspectingItem({ kind: 'task', item: task })}
                          className="tactile inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#F59E0B] text-[#0F172A] dark:text-slate-100 whitespace-nowrap"
                        >
                          <Eye className="w-3 h-3" />
                          View
                        </button>
                        {(task.verificationNotes || task.proofAttachmentName) && (
                          <button
                            type="button"
                            onClick={() => setViewingProofTask(task)}
                            className="tactile inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-800 hover:border-[#F59E0B] text-[#0F172A] dark:text-slate-100 whitespace-nowrap"
                          >
                            <FileCheck2 className="w-3 h-3 text-[#F59E0B]" />
                            View Proof
                          </button>
                        )}
                        {isDeptHead && (
                          <button
                            type="button"
                            onClick={() => deleteDepartmentTask(task.id)}
                            title="Remove task"
                            className="tactile p-1.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 text-[#E11D48] hover:border-[#E11D48]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pending Approvals Queue */}
          <div className="lg:col-span-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#E11D48]" />
                {isDeptHead
                  ? 'Action Required · Head Approval'
                  : isExecutive
                  ? `Department Head Approval Queue · ${targetDept} (Read-Only)`
                  : `Awaiting ${targetDept} Head Approval`}
              </span>
            </div>

            {pendingCount === 0 && targetDept !== 'ISAD' ? (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-4 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>All {targetDept} items and reports are verified and approved.</span>
              </div>
            ) : (
              <div className={`space-y-2 ${pendingIncidents.length > 0 ? 'max-h-96' : 'max-h-56'} overflow-y-auto overscroll-contain pr-1`}>
                {/* Submitted Staff Tasks awaiting Department Head Verification (All 4 Departments) */}
                {pendingVerificationTasks.map((task) => (
                  <div
                    key={task.id}
                    className="rounded-xl border border-amber-500/35 bg-white dark:bg-slate-900/60 p-2.5 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-[#0F172A] dark:text-slate-100 truncate">
                          {task.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Task Verification · by {task.submittedByName || task.assignedToName}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setInspectingItem({ kind: 'task', item: task })}
                          className="tactile inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B] whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </button>
                        {isDeptHead ? (
                          <>
                            <button
                              type="button"
                              onClick={() => verifyAndCompleteTask(task.id)}
                              className="tactile px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#10B981] text-white hover:bg-emerald-600 whitespace-nowrap"
                            >
                              Verify &amp; Complete
                            </button>
                            <button
                              type="button"
                              onClick={() => openReturnModal(task)}
                              className="tactile px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#E11D48] text-white hover:bg-rose-700 whitespace-nowrap"
                            >
                              Return
                            </button>
                          </>
                        ) : (
                          <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                            Pending {targetDept} Head
                          </span>
                        )}
                      </div>
                    </div>

                    {task.verificationNotes && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-[#F6F8FA] dark:bg-slate-800/70 rounded-lg px-2.5 py-1.5 border border-[#CBD5E1]/70 dark:border-slate-700/70">
                        {task.verificationNotes}
                      </div>
                    )}

                    {(task.linkedRecordLabel || task.proofAttachmentName) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {task.linkedRecordLabel && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#CBD5E1] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[10px] font-medium text-slate-700 dark:text-slate-300">
                            <Link2 className="w-3 h-3 text-[#F59E0B]" />
                            {task.linkedRecordLabel}
                          </span>
                        )}
                        {task.proofAttachmentName && (
                          <button
                            type="button"
                            onClick={() => setViewingProofTask(task)}
                            className="tactile inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-[10px] font-semibold"
                          >
                            <Paperclip className="w-3 h-3" />
                            {task.proofAttachmentName}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}

                {targetDept === 'ISAD' && (
                  <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3.5 space-y-2 text-xs">
                    <div className="font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#F59E0B]" />
                      Systems &amp; RBAC Oversight
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">
                      {state.staffMembers.filter((s) => s.enabled).length} enabled accounts across 5
                      divisions ·{' '}
                      {
                        state.notifications.filter(
                          (n) =>
                            n.status === 'Unread' &&
                            (n.targetDepartment === 'ISAD' || n.targetDepartment === 'ORG-WIDE')
                        ).length
                      }{' '}
                      unread internal alerts.
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {isHead && (
                        <button
                          type="button"
                          onClick={() => setActiveModule('access_control')}
                          className="tactile px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220]"
                        >
                          Open Access Control
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveModule('security_access')}
                        className="tactile px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700"
                      >
                        User &amp; Staff Directory
                      </button>
                    </div>
                  </div>
                )}
                {pendingIncidents.map((inc) => {
                  const fullReporterName =
                    [inc.reporterFirstName, inc.reporterMiddleName, inc.reporterLastName]
                      .filter(Boolean)
                      .join(' ') || inc.reporterName;

                  return (
                    <div
                      key={inc.id}
                      className="rounded-xl border border-amber-500/45 bg-white dark:bg-slate-900/60 p-3 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-left text-[#0F172A] dark:text-slate-100">
                              {inc.title}
                            </span>
                            <AlertBadge level={inc.alertLevel} />
                            <AlertBadge level="Pending Intake Approval" />
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {inc.trackingCode} · {inc.category} · {formatShortDateTime(inc.createdAt)}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setInspectingItem({ kind: 'incident', item: inc })}
                            className="tactile min-h-[36px] sm:min-h-[28px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B] whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View
                          </button>
                          {isHead ? (
                            <>
                              <button
                                type="button"
                                onClick={() => approveIncidentIntake(inc.id)}
                                title="Approve intake & assign to response team"
                                className="tactile min-h-[36px] sm:min-h-[28px] px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#10B981] text-white hover:bg-emerald-600 whitespace-nowrap"
                              >
                                Approve Report
                              </button>
                              <button
                                type="button"
                                onClick={() => openRejectModal(inc)}
                                className="tactile min-h-[36px] sm:min-h-[28px] px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#E11D48] text-white hover:bg-rose-700 whitespace-nowrap"
                              >
                                Reject
                              </button>
                            </>
                          ) : (
                            <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                              Needs DMAD Head
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="rounded-lg border border-[#CBD5E1]/70 dark:border-slate-700/70 bg-[#F6F8FA] dark:bg-slate-800/60 p-2 grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                        {allowReporterDetails && (
                          <>
                            <div className="truncate">
                              <span className="text-slate-500 dark:text-slate-400">Reporter: </span>
                              <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                                {fullReporterName}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500 dark:text-slate-400">Gender: </span>
                              <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                                {inc.reporterGender || 'Not specified'}
                              </span>
                            </div>
                            <div className="truncate">
                              <span className="text-slate-500 dark:text-slate-400">Email: </span>
                              <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                                {inc.reporterEmail || 'Not provided'}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500 dark:text-slate-400">Phone: </span>
                              <span className="font-semibold font-mono text-[#0F172A] dark:text-slate-100">
                                {inc.reporterPhone || 'N/A'}
                              </span>
                            </div>
                          </>
                        )}
                        <div className="sm:col-span-2 truncate">
                          <span className="text-slate-500 dark:text-slate-400">Location: </span>
                          <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                            {inc.areaName} ({inc.municipality}) · {inc.lat.toFixed(4)}, {inc.lng.toFixed(4)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {pendingDmadReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="rounded-xl border border-amber-500/35 bg-white dark:bg-slate-900/60 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[#0F172A] dark:text-slate-100 truncate">
                        {rep.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {rep.reportType} · by {rep.generatedByName}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setInspectingItem({ kind: 'generated_report', item: rep })}
                        className="tactile inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B] whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                      {isHead ? (
                        <>
                          <button
                            type="button"
                            onClick={() => approveGeneratedReport(rep.id)}
                            className="tactile px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#10B981] text-white hover:bg-emerald-600 whitespace-nowrap"
                          >
                            Approve Report
                          </button>
                          <button
                            type="button"
                            onClick={() => rejectGeneratedReport(rep.id)}
                            className="tactile px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#E11D48] text-white hover:bg-rose-700 whitespace-nowrap"
                          >
                            Reject
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                          Pending Head
                        </span>
                      )}
                    </div>
                  </div>
                ))}

                {pendingDistributions.map((dist) => (
                  <div
                    key={dist.id}
                    className="rounded-xl border border-amber-500/35 bg-white dark:bg-slate-900/60 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[#0F172A] dark:text-slate-100 truncate">
                        {dist.quantity} {dist.reliefItemName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        To {dist.evacuationCenterName || dist.householdLabel}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setInspectingItem({ kind: 'distribution', item: dist })}
                        className="tactile inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B] whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                      {isHead ? (
                        <button
                          type="button"
                          onClick={() => approveReliefDistribution(dist.id, true)}
                          className="tactile px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#10B981] text-white hover:bg-emerald-600 shrink-0 whitespace-nowrap"
                        >
                          Approve &amp; Dispatch
                        </button>
                      ) : (
                        <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                          Pending Head
                        </span>
                      )}
                    </div>
                  </div>
                ))}

                {pendingEormdReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="rounded-xl border border-amber-500/35 bg-white dark:bg-slate-900/60 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[#0F172A] dark:text-slate-100 truncate">
                        {rep.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {rep.reportType} · by {rep.generatedByName}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setInspectingItem({ kind: 'generated_report', item: rep })}
                        className="tactile inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B] whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                      {isHead ? (
                        <>
                          <button
                            type="button"
                            onClick={() => approveGeneratedReport(rep.id)}
                            className="tactile px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#10B981] text-white hover:bg-emerald-600 whitespace-nowrap"
                          >
                            Approve Report
                          </button>
                          <button
                            type="button"
                            onClick={() => rejectGeneratedReport(rep.id)}
                            className="tactile px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#E11D48] text-white hover:bg-rose-700 whitespace-nowrap"
                          >
                            Reject
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                          Pending Head
                        </span>
                      )}
                    </div>
                  </div>
                ))}

                {pendingRegs.map((reg) => (
                  <div
                    key={reg.id}
                    className="rounded-xl border border-amber-500/35 bg-white dark:bg-slate-900/60 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[#0F172A] dark:text-slate-100 truncate">
                        {reg.fullName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Pending Registration · {reg.municipality}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setInspectingItem({ kind: 'registration', item: reg })}
                        className="tactile inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B] whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                      {isHead ? (
                        <button
                          type="button"
                          onClick={() => saveRegistration({ ...reg, reviewStatus: 'Approved' })}
                          className="tactile px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#10B981] text-white hover:bg-emerald-600 shrink-0 whitespace-nowrap"
                        >
                          Approve
                        </button>
                      ) : (
                        <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                          Pending Head
                        </span>
                      )}
                    </div>
                  </div>
                ))}

                {pendingAlerts.map((al) => (
                  <div
                    key={al.id}
                    className="rounded-xl border border-amber-500/35 bg-white dark:bg-slate-900/60 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[#0F172A] dark:text-slate-100 truncate">
                        {al.alertTitle}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Public Alert Draft · {al.municipality}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setInspectingItem({ kind: 'public_alert', item: al })}
                        className="tactile inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B] whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                      {isHead ? (
                        <button
                          type="button"
                          onClick={() => approvePublicAlert(al.id)}
                          className="tactile px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#10B981] text-white hover:bg-emerald-600 shrink-0 whitespace-nowrap"
                        >
                          Approve &amp; Publish
                        </button>
                      ) : (
                        <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                          Pending Head
                        </span>
                      )}
                    </div>
                  </div>
                ))}

                {pendingPosts.map((post) => (
                  <div
                    key={post.id}
                    className="rounded-xl border border-amber-500/35 bg-white dark:bg-slate-900/60 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[#0F172A] dark:text-slate-100 truncate">
                        {post.postTitle}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Community Update Draft · {post.municipality}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setInspectingItem({ kind: 'community_update', item: post })}
                        className="tactile inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B] whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                      {isHead ? (
                        <button
                          type="button"
                          onClick={() => approveCommunityUpdate(post.id)}
                          className="tactile px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#10B981] text-white hover:bg-emerald-600 shrink-0 whitespace-nowrap"
                        >
                          Approve &amp; Publish
                        </button>
                      ) : (
                        <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                          Pending Head
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Head-only Assign Task Modal */}
      <ModalShell
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title={`Assign ${targetDept} Task`}
        subtitle={`Assign operational work to ${deptMeta?.name} personnel.`}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleAssignSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Task title *</label>
            <input
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder={`e.g. Inspect ${targetDept} priority sector`}
              className={FieldInputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Assign to *</label>
              <select
                required
                value={taskAssigneeId}
                onChange={(e) => setTaskAssigneeId(e.target.value)}
                className={FieldInputClass}
              >
                {deptStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Priority</label>
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as 'Normal' | 'High')}
                className={FieldInputClass}
              >
                <option value="High">High</option>
                <option value="Normal">Normal</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Task instructions</label>
            <textarea
              rows={2}
              value={taskDesc}
              onChange={(e) => setTaskDesc(e.target.value)}
              placeholder="Specify field zone, reporting deadline, or verification steps..."
              className={FieldTextareaClass}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAssignModalOpen(false)}
              className="tactile px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220]"
            >
              Assign task
            </button>
          </div>
        </form>
      </ModalShell>

      <SubmitMajorRequestModal
        open={escalateModalOpen}
        onClose={() => setEscalateModalOpen(false)}
        defaultDepartment={targetDept}
      />

      {/* Unified Complete Approval & Report Inspection Modal (z-[9999]) */}
      <ApprovalInspectionModal
        target={inspectingItem}
        onClose={() => setInspectingItem(null)}
        canApprove={
          inspectingItem
            ? inspectingItem.kind === 'task'
              ? isDeptHead && inspectingItem.item.status === 'Awaiting Head Verification'
              : isHead
            : false
        }
        readOnlyReason={
          inspectingItem?.kind === 'task'
            ? `Read-Only View — Task verification restricted to ${targetDept} Head`
            : `Read-Only View — Approval restricted to ${targetDept} Head`
        }
        approveLabel={
          inspectingItem?.kind === 'task'
            ? 'Verify & Complete'
            : inspectingItem?.kind === 'distribution'
            ? 'Approve & Dispatch'
            : inspectingItem?.kind === 'public_alert' ||
              inspectingItem?.kind === 'community_update'
            ? 'Approve & Publish'
            : 'Approve Report'
        }
        rejectLabel={inspectingItem?.kind === 'task' ? 'Return' : 'Reject'}
        onApprove={() => {
          if (!inspectingItem) return;
          if (inspectingItem.kind === 'generated_report') {
            approveGeneratedReport(inspectingItem.item.id);
          } else if (inspectingItem.kind === 'incident') {
            approveIncidentIntake(inspectingItem.item.id);
          } else if (inspectingItem.kind === 'task') {
            verifyAndCompleteTask(inspectingItem.item.id);
          } else if (inspectingItem.kind === 'distribution') {
            approveReliefDistribution(inspectingItem.item.id, true);
          } else if (inspectingItem.kind === 'registration') {
            saveRegistration({ ...inspectingItem.item, reviewStatus: 'Approved' });
          } else if (inspectingItem.kind === 'public_alert') {
            approvePublicAlert(inspectingItem.item.id);
          } else if (inspectingItem.kind === 'community_update') {
            approveCommunityUpdate(inspectingItem.item.id);
          }
        }}
        onReject={(reason) => {
          if (!inspectingItem) return;
          if (inspectingItem.kind === 'generated_report') {
            rejectGeneratedReport(inspectingItem.item.id);
          } else if (inspectingItem.kind === 'incident') {
            rejectIncidentIntake(
              inspectingItem.item.id,
              reason || 'Rejected during DMAD intake review'
            );
          } else if (inspectingItem.kind === 'task') {
            returnTaskForCorrection(
              inspectingItem.item.id,
              reason || 'Please revise verification findings and resubmit.'
            );
          } else if (inspectingItem.kind === 'distribution') {
            saveReliefDistribution({ ...inspectingItem.item, status: 'Cancelled' });
          } else if (inspectingItem.kind === 'registration') {
            saveRegistration({ ...inspectingItem.item, reviewStatus: 'Declined' });
          } else if (inspectingItem.kind === 'public_alert') {
            deletePublicAlert(inspectingItem.item.id);
          } else if (inspectingItem.kind === 'community_update') {
            saveCommunityUpdate({ ...inspectingItem.item, publicationStatus: 'Archived' });
          }
        }}
      />

      {/* DMAD Rejection Reason Prompt Modal */}
      <ModalShell
        open={!!rejectingIncident}
        onClose={() => setRejectingIncident(null)}
        title="Reject Citizen Incident Intake"
        subtitle={
          rejectingIncident
            ? `${rejectingIncident.trackingCode} · ${rejectingIncident.title}`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        {rejectingIncident && (
          <form onSubmit={handleConfirmReject} className="space-y-3.5 text-xs">
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Select or enter a brief rejection reason. Rejected reports will not appear in active Disaster incidents or on the Situation map and will be archived under Rejected Intake for audit visibility.
            </p>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold">Quick-select reason *</label>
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
                    onClick={() => setRejectionPreset(opt)}
                    className={`tactile px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold ${
                      rejectionPreset === opt
                        ? 'border-[#E11D48] bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 font-bold'
                        : 'border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {opt === 'Custom' ? 'Custom note' : opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                {rejectionPreset === 'Custom' ? 'Rejection reason *' : 'Additional note (optional)'}
              </label>
              <textarea
                rows={2}
                required={rejectionPreset === 'Custom'}
                value={rejectionNote}
                onChange={(e) => setRejectionNote(e.target.value)}
                placeholder="Provide clear context visible to the citizen in Track my report..."
                className={FieldTextareaClass}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectingIncident(null)}
                className="tactile px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#E11D48] text-white hover:bg-rose-700"
              >
                Confirm Reject
              </button>
            </div>
          </form>
        )}
      </ModalShell>

      {/* View Proof Modal (Head & Executive) */}
      <ModalShell
        open={!!viewingProofTask}
        onClose={() => setViewingProofTask(null)}
        title="Task Verification Proof"
        subtitle={
          viewingProofTask
            ? `${viewingProofTask.department} · ${viewingProofTask.title}`
            : undefined
        }
        maxWidthClass="max-w-lg"
      >
        {viewingProofTask && (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <AlertBadge
                level={
                  isTaskCompleted(viewingProofTask)
                    ? 'Verified & Completed'
                    : viewingProofTask.status
                }
              />
              {viewingProofTask.submittedForVerificationAt && (
                <span className="font-mono text-[11px] text-slate-500">
                  Submitted {formatShortDateTime(viewingProofTask.submittedForVerificationAt)}
                </span>
              )}
            </div>
            <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3.5 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Verification Notes / Findings ({viewingProofTask.submittedByName || viewingProofTask.assignedToName})
              </div>
              <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                {viewingProofTask.verificationNotes || 'No verification notes provided.'}
              </p>
            </div>
            {viewingProofTask.linkedRecordLabel && (
              <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3 flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#F59E0B] shrink-0" />
                <div>
                  <div className="text-[10px] text-slate-500">Linked Department Record</div>
                  <div className="font-semibold text-[#0F172A] dark:text-slate-100">
                    {viewingProofTask.linkedRecordLabel}
                  </div>
                </div>
              </div>
            )}
            {viewingProofTask.proofAttachmentName && (
              <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300">
                  <Paperclip className="w-4 h-4" />
                  <span>{viewingProofTask.proofAttachmentName}</span>
                </div>
                {viewingProofTask.proofAttachmentUrl && (
                  <img
                    src={viewingProofTask.proofAttachmentUrl}
                    alt={viewingProofTask.proofAttachmentName}
                    className="max-h-56 rounded-lg border border-[#CBD5E1] dark:border-slate-700 object-contain"
                  />
                )}
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setViewingProofTask(null)}
                className="tactile px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
              >
                Close
              </button>
              {isDeptHead && viewingProofTask.status === 'Awaiting Head Verification' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewingProofTask;
                      setViewingProofTask(null);
                      openReturnModal(target);
                    }}
                    className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#E11D48] text-white hover:bg-rose-700"
                  >
                    Return
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      verifyAndCompleteTask(viewingProofTask.id);
                      setViewingProofTask(null);
                    }}
                    className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#10B981] text-white hover:bg-emerald-600"
                  >
                    Verify &amp; Complete
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </ModalShell>

      {/* Department Head Return Task Correction Modal */}
      <ModalShell
        open={!!returningTask}
        onClose={() => setReturningTask(null)}
        title="Return Task for Correction"
        subtitle={
          returningTask
            ? `${returningTask.department} · ${returningTask.title} (${returningTask.assignedToName})`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        {returningTask && (
          <form onSubmit={handleConfirmReturnTask} className="space-y-3.5 text-xs">
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Enter a brief correction note. The task will return to <span className="font-semibold">In Progress</span> with your feedback displayed on the staff member&apos;s task card and their status dropdown re-enabled.
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">Correction note *</label>
              <textarea
                required
                rows={3}
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="e.g., Please attach updated bed count log or confirm vehicle dispatch plate number."
                className={FieldTextareaClass}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReturningTask(null)}
                className="tactile px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#E11D48] text-white hover:bg-rose-700"
              >
                Return to In Progress
              </button>
            </div>
          </form>
        )}
      </ModalShell>
    </div>
  );
};

export const ExecutiveOversightSummary: React.FC = () => {
  const { state, setActiveModule, saveDepartmentTask } = useResilink();
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [taskDept, setTaskDept] = useState<DepartmentId>('DMAD');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskAssigneeId, setTaskAssigneeId] = useState('');
  const [taskPriority, setTaskPriority] = useState<'Normal' | 'High'>('High');

  const operationalDepts = state.departments.filter((d) => d.id !== 'EXEC');

  const getPendingForDept = (dept: DepartmentId): number => {
    const pendingTasks = state.departmentTasks.filter(
      (t) => t.department === dept && t.status === 'Awaiting Head Verification'
    ).length;
    if (dept === 'DMAD') {
      return (
        pendingTasks +
        state.incidents.filter((i) => isPendingIntakeIncident(i)).length +
        state.generatedReports.filter(
          (r) => r.department === 'DMAD' && r.approvalStatus === 'Pending Approval'
        ).length
      );
    }
    if (dept === 'EORMD') {
      return (
        pendingTasks +
        state.reliefDistributions.filter((d) => d.approvalStatus === 'Pending Head Approval').length +
        state.generatedReports.filter(
          (r) => r.department === 'EORMD' && r.approvalStatus === 'Pending Approval'
        ).length
      );
    }
    if (dept === 'CAID') {
      return (
        pendingTasks +
        state.registrations.filter((r) => r.reviewStatus === 'Pending').length +
        state.publicAlerts.filter((a) => a.approvalStatus === 'Pending Head Review').length +
        state.communityUpdates.filter((p) => p.approvalStatus === 'Pending Head Review').length
      );
    }
    if (dept === 'ISAD') {
      return (
        pendingTasks +
        state.notifications.filter(
          (n) =>
            n.status === 'Unread' &&
            (n.targetDepartment === 'ISAD' || n.targetDepartment === 'ORG-WIDE')
        ).length
      );
    }
    return (
      pendingTasks +
      state.generatedReports.filter(
        (r) => r.department === dept && r.approvalStatus === 'Pending Approval'
      ).length
    );
  };

  const getActiveAlertsForDept = (dept: DepartmentId): string => {
    if (dept === 'DMAD') {
      const activeInc = state.incidents.filter(
        (i) =>
          (i.intakeStatus ?? (i.verifiedByStaff ? 'Approved' : 'Pending')) === 'Approved' &&
          i.status !== 'Resolved'
      ).length;
      const floodAlerts = state.floodStations.filter((f) => f.alertLevel !== 'Advisory').length;
      return `${activeInc} active incidents · ${floodAlerts} flood alerts`;
    }
    if (dept === 'EORMD') {
      const lowStock = state.reliefInventory.filter(
        (i) => i.unitsInStock <= i.lowStockThreshold
      ).length;
      return `${state.evacuationCenters.filter((c) => c.status === 'Open').length} shelters open · ${lowStock} low stock`;
    }
    if (dept === 'CAID') {
      const liveAlerts = state.publicAlerts.filter((a) => a.publishToPublicDashboard).length;
      return `${liveAlerts} live alerts · ${state.registrations.filter((r) => r.reviewStatus === 'Pending').length} pending intake`;
    }
    if (dept === 'ISAD') {
      return `${
        state.notifications.filter(
          (n) =>
            n.status === 'Unread' &&
            (n.targetDepartment === 'ISAD' || n.targetDepartment === 'ORG-WIDE')
        ).length
      } unread system alerts`;
    }
    return `${state.departmentTasks.filter((t) => t.department === dept && !isTaskCompleted(t)).length} active tasks`;
  };

  const deptMembersForModal = state.staffMembers.filter(
    (s) => s.department === taskDept && s.enabled
  );

  const openOrgAssignModal = () => {
    const firstDept = operationalDepts[0]?.id || 'DMAD';
    const firstStaff = state.staffMembers.find(
      (s) => s.department === firstDept && s.enabled
    );
    setTaskDept(firstDept);
    setTaskAssigneeId(firstStaff?.id || state.staffMembers[0]?.id || '');
    setTaskTitle('');
    setTaskDesc('');
    setTaskPriority('High');
    setAssignModalOpen(true);
  };

  const handleOrgAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !taskAssigneeId) return;
    saveDepartmentTask({
      department: taskDept,
      title: taskTitle.trim(),
      description: taskDesc.trim(),
      assignedToId: taskAssigneeId,
      priority: taskPriority,
      status: 'Pending',
    });
    setAssignModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded border bg-[#F59E0B]/15 text-amber-900 dark:text-[#F59E0B] border-[#F59E0B]/40">
              DIVISION 5 · EXECUTIVE COMMAND
            </span>
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
              Organization-Wide Department Performance Summaries
            </h2>
          </div>
          <button
            type="button"
            onClick={openOrgAssignModal}
            className="tactile inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400"
          >
            <Plus className="w-3.5 h-3.5" />
            Assign Org Task
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {operationalDepts.map((dept) => {
            const head = state.staffMembers.find(
              (s) => s.department === dept.id && s.role === 'Department Head'
            );
            const rosterCount = state.staffMembers.filter((s) => s.department === dept.id).length;
            const deptTasks = state.departmentTasks.filter((t) => t.department === dept.id);
            const completedTasks = deptTasks.filter(isTaskCompleted).length;
            const pendingApprovals = getPendingForDept(dept.id);
            const pct =
              deptTasks.length > 0 ? Math.round((completedTasks / deptTasks.length) * 100) : 100;

            const jumpModule =
              dept.id === 'DMAD'
                ? 'disaster_incidents'
                : dept.id === 'EORMD'
                ? 'evacuation_centers'
                : dept.id === 'CAID'
                ? 'registration_review'
                : dept.id === 'ISAD'
                ? 'security_access'
                : 'department_monitoring';

            return (
              <button
                key={dept.id}
                type="button"
                onClick={() => setActiveModule(jumpModule)}
                className="tactile text-left rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                      dept.id
                    )}`}
                  >
                    Div {dept.divisionNumber} · {dept.code}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">{rosterCount} staff</span>
                </div>

                <div>
                  <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100 line-clamp-1">
                    {dept.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    Head: {head?.fullName || 'Unassigned'}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-600 dark:text-slate-400">
                      Tasks: {completedTasks}/{deptTasks.length} completed
                    </span>
                    <span className="font-mono font-bold">{pct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full bg-[#F59E0B] rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {getActiveAlertsForDept(dept.id)}
                </div>

                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#CBD5E1]/60 dark:border-slate-800">
                  <span
                    className={`font-semibold ${
                      pendingApprovals > 0
                        ? 'text-[#BE123C] dark:text-rose-300'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {pendingApprovals}{' '}
                    {dept.id === 'ISAD' ? 'unread alerts' : 'pending Head approvals'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Citizen Incident Intake & DMAD-Verified Executive Sign-Off Queues */}
      <ExecutiveLiveIncidentQueues compact />

      {/* Executive Approval Center Featured Prominently on Executive Dashboard */}
      <ExecutiveApprovalTableSection
        compact
        onOpenFullCenter={() => setActiveModule('executive_approvals')}
      />

      {/* Executive Organization-Wide Task Assignment Modal */}
      <ModalShell
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title="Assign Organization-Wide Task"
        subtitle="Executive Director command — assign operational tasks to any division or personnel."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleOrgAssignSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Target department *</label>
            <select
              value={taskDept}
              onChange={(e) => {
                const next = e.target.value as DepartmentId;
                setTaskDept(next);
                const first = state.staffMembers.find(
                  (s) => s.department === next && s.enabled
                );
                setTaskAssigneeId(first?.id || '');
              }}
              className={FieldInputClass}
            >
              {operationalDepts.map((d) => (
                <option key={d.id} value={d.id}>
                  Div {d.divisionNumber} · {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Task title *</label>
            <input
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="e.g. Deploy mobile water filtration unit to Malvar center"
              className={FieldInputClass}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Assign to *</label>
              <select
                required
                value={taskAssigneeId}
                onChange={(e) => setTaskAssigneeId(e.target.value)}
                className={FieldInputClass}
              >
                {(deptMembersForModal.length > 0 ? deptMembersForModal : state.staffMembers).map(
                  (s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.role})
                    </option>
                  )
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Priority</label>
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as 'Normal' | 'High')}
                className={FieldInputClass}
              >
                <option value="High">High</option>
                <option value="Normal">Normal</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Executive instructions</label>
            <textarea
              rows={2}
              value={taskDesc}
              onChange={(e) => setTaskDesc(e.target.value)}
              placeholder="Specify operational objective, deadline, and reporting channel..."
              className={FieldTextareaClass}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAssignModalOpen(false)}
              className="tactile px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220]"
            >
              Assign task
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
};
