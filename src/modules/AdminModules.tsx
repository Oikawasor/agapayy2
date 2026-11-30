import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  FileCheck2,
  IdCard,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Moon,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Shield,
  ShieldAlert,
  Sparkles,
  Sun,
  Trash2,
  User,
  UserCheck,
  UserCog,
  Users,
} from 'lucide-react';
import { formatShortDateTime, useResilink } from '../context/ResilinkContext';
import {
  DepartmentId,
  DepartmentMeta,
  ModuleId,
  Municipality,
  NotificationTargetDepartment,
  StaffMember,
  StaffNotification,
  StaffRole,
} from '../types/resilink';
import {
  AlertBadge,
  DeleteConfirmModal,
  DetailViewModal,
  FieldInputClass,
  FieldTextareaClass,
  FilterToolbar,
  ModalShell,
  ModuleHeaderBar,
  MunicipalityDropdown,
  ReadOnlyNotice,
  RowActions,
  WorkflowGuideBanner,
  useTableFilters,
} from '../components/ModuleChrome';
import {
  canManageSecurity,
  canSendCrossDepartmentNotification,
  canViewReporterDetails,
  getDepartmentBadgeLightClasses,
  getModulePermissions,
  getNotificationDeptBadgeClasses,
  getRoleShortLabel,
  getScopedNotifications,
  isExecutiveUser,
  isPendingIntakeIncident,
} from '../utils/permissions';
import { MODULE_LABELS } from '../components/Sidebar';
import { DepartmentTasksBanner } from '../components/DepartmentTasksBanner';
import { NotificationDetailsModal } from '../components/NotificationDetailsModal';
import {
  EMAIL_VALIDATION_ERROR,
  NAFieldInput,
  PHONE_VALIDATION_ERROR,
  isNAValue,
  isValidEmailOrNA,
  isValidNumericPhoneOrNA,
  sanitizePhoneDigits,
} from '../components/ValidatedFormFields';
import { TierAccessMatrixPanel } from './ExecutiveModules';
import { downloadCsvFile } from '../utils/csvExport';

const RestrictedModuleFallback: React.FC<{
  title: string;
  subtitle: string;
  requiredLabel: string;
  description: string;
}> = ({ title, subtitle, requiredLabel, description }) => {
  const { activeUser, setActiveModule } = useResilink();
  return (
    <div className="space-y-5 max-w-3xl">
      <ModuleHeaderBar title={title} subtitle={subtitle} canAdd={false} viewOnly />
      <div className="rounded-2xl border border-[#E11D48]/35 bg-[#F6F8FA] dark:bg-[#1E293B] p-6 sm:p-8 space-y-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#E11D48]/12 border border-[#E11D48]/30 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5 text-[#E11D48]" />
          </div>
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#E11D48]/12 border border-[#E11D48]/30 text-[#BE123C] dark:text-rose-300 text-[11px] font-bold">
              <Lock className="w-3 h-3" />
              Restricted Module · {requiredLabel}
            </div>
            <h2 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
              Access to {title} is restricted
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Signed-in account <span className="font-bold">{activeUser.fullName}</span> (
              {activeUser.department} · {activeUser.role}): {description}
            </p>
          </div>
        </div>
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setActiveModule('overview')}
            className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220]"
          >
            Return to Overview
          </button>
        </div>
      </div>
    </div>
  );
};

// 19. STAFF NOTIFICATIONS MODULE (ISAD)
export const PrivateNotificationsView: React.FC = () => {
  const {
    state,
    activeUser,
    saveNotification,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    approveIncidentIntake,
    setActiveModule,
    setFocusedMapLocation,
    setFocusedIncidentTarget,
    recordAudit,
    showToast,
  } = useResilink();
  const perms = getModulePermissions(activeUser, 'private_notifications');
  const incidentPerms = getModulePermissions(activeUser, 'disaster_incidents');
  const mapPerms = getModulePermissions(activeUser, 'situation_map');
  const allowReporterDetails = canViewReporterDetails(activeUser);
  const isExec = isExecutiveUser(activeUser);
  const canPickAnyDept = canSendCrossDepartmentNotification(activeUser);
  const { filters, setFilters, matchesCommon } = useTableFilters('All');

  const [deptFilter, setDeptFilter] = useState<'ALL' | NotificationTargetDepartment>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [viewing, setViewing] = useState<StaffNotification | null>(null);
  const [selectedNotifId, setSelectedNotifId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<StaffNotification | null>(null);

  const [form, setForm] = useState({
    title: '',
    message: '',
    priority: 'Normal' as StaffNotification['priority'],
    category: 'Operations',
    municipality: 'All Batangas' as StaffNotification['municipality'],
    targetDepartment: (canPickAnyDept ? 'ORG-WIDE' : activeUser.department) as NotificationTargetDepartment,
  });

  const scopedNotifications = useMemo(
    () => getScopedNotifications(state.notifications, activeUser),
    [state.notifications, activeUser]
  );

  const filtered = useMemo(
    () =>
      scopedNotifications.filter((n) => {
        if (isExec && deptFilter !== 'ALL' && n.targetDepartment !== deptFilter) {
          return false;
        }
        return matchesCommon(
          n.municipality,
          n.lastUpdate,
          [n.title, n.message, n.category, n.priority, n.targetDepartment],
          n.status
        );
      }),
    [scopedNotifications, isExec, deptFilter, filters]
  );

  if (!perms.visible) {
    return (
      <RestrictedModuleFallback
        title="Staff notifications"
        subtitle="Internal operational alerts synchronized with sidebar and header badges."
        requiredLabel="Authenticated Staff"
        description="Only enabled AGAPAY personnel can view internal staff notifications."
      />
    );
  }

  const openAddModal = () => {
    setForm({
      title: '',
      message: '',
      priority: 'Normal',
      category: 'Operations',
      municipality: 'All Batangas',
      targetDepartment: canPickAnyDept ? activeUser.department : activeUser.department,
    });
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!perms.canAdd) return;
    if (!form.title.trim()) {
      showToast('Notification title is required', 'error');
      return;
    }
    saveNotification({
      ...form,
      targetDepartment: canPickAnyDept ? form.targetDepartment : activeUser.department,
      status: 'Unread',
    });
    setModalOpen(false);
    setForm({
      title: '',
      message: '',
      priority: 'Normal',
      category: 'Operations',
      municipality: 'All Batangas',
      targetDepartment: activeUser.department,
    });
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-staff-notifications.csv',
      ['Title', 'Target Department', 'Priority', 'Status', 'Category', 'Municipality', 'Message', 'Last Update'],
      filtered.map((n) => [
        n.title,
        n.targetDepartment,
        n.priority,
        n.status,
        n.category,
        n.municipality,
        n.message,
        n.lastUpdate,
      ])
    );
    recordAudit({
      module: 'Staff notifications',
      action: 'Exported CSV',
      recordTitle: 'resilink-staff-notifications.csv',
      summary: `Exported ${filtered.length} scoped staff notifications.`,
    });
    showToast('Exported staff notifications CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Staff notifications"
        subtitle={
          isExec
            ? 'Organization-wide operational alerts across DMAD, EORMD, CAID, ISAD, and EXEC.'
            : `Department-scoped operational alerts for ${activeUser.department} and Org-Wide broadcasts.`
        }
        addLabel="Add notification"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openAddModal}
        onExportCsv={handleExport}
        extraActions={
          perms.canUpdate ? (
            <button
              type="button"
              onClick={() => markAllNotificationsRead(isExec ? deptFilter : undefined)}
              className="tactile inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B]"
            >
              <Check className="w-3.5 h-3.5 text-emerald-600" />
              Mark all read
            </button>
          ) : null
        }
      />

      {activeUser.department === 'ISAD' && <DepartmentTasksBanner department="ISAD" />}

      {(perms.viewOnly || !perms.canDelete) && (
        <ReadOnlyNotice
          moduleName="Staff notifications"
          role={activeUser.role}
          reason={perms.reason}
        />
      )}

      <WorkflowGuideBanner
        title="Department-scoped alert dispatch"
        steps={[
          'DMAD, EORMD, CAID, and ISAD personnel view notifications tagged to their own division plus Org-Wide emergency broadcasts.',
          'ISAD Head and the Executive Director can target any division or issue Org-Wide alerts across Batangas.',
        ]}
        whereItGoes="Synchronized live with the top-right notification bell counter and sidebar unread badge."
      />

      {isExec && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] px-3.5 py-2.5">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-1">
            Division filter:
          </span>
          {(['ALL', 'DMAD', 'EORMD', 'CAID', 'ISAD', 'EXEC', 'ORG-WIDE'] as const).map((tab) => {
            const unreadForTab =
              tab === 'ALL'
                ? scopedNotifications.filter((n) => n.status === 'Unread').length
                : scopedNotifications.filter(
                    (n) => n.status === 'Unread' && n.targetDepartment === tab
                  ).length;
            const activeTab = deptFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setDeptFilter(tab)}
                className={`tactile px-2.5 py-1 text-[11px] font-bold rounded-lg border transition-all duration-200 ease-out nav-transition ${
                  activeTab
                    ? 'bg-[#F59E0B] text-[#0B1220] border-[#F59E0B]'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-[#CBD5E1] dark:border-slate-700 hover:border-[#F59E0B]'
                }`}
              >
                {tab === 'ALL' ? 'All Divisions' : tab}
                {unreadForTab > 0 ? ` (${unreadForTab})` : ''}
              </button>
            );
          })}
        </div>
      )}

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Unread', 'Read']}
        statusLabel="All statuses"
        searchPlaceholder="Search notification title, department, or message..."
      />

      {/* Master-Detail Split-Pane Layout (40% list / 60% inspector on >=1024px) */}
      {(() => {
        const selectedNotif =
          filtered.length === 0
            ? null
            : (selectedNotifId && filtered.find((n) => n.id === selectedNotifId)) || filtered[0];

        const matchedCode = selectedNotif
          ? selectedNotif.receiptCode ||
            selectedNotif.trackingCode ||
            selectedNotif.message.match(/RSL-2026-[A-Z0-9-]+/i)?.[0]
          : undefined;

        const linkedIncident = selectedNotif
          ? selectedNotif.incidentId
            ? state.incidents.find((inc) => inc.id === selectedNotif.incidentId) ||
              (matchedCode
                ? state.incidents.find(
                    (inc) => inc.trackingCode.toLowerCase() === matchedCode.toLowerCase()
                  )
                : undefined)
            : matchedCode
            ? state.incidents.find(
                (inc) => inc.trackingCode.toLowerCase() === matchedCode.toLowerCase()
              )
            : undefined
          : undefined;

        const isPendingLinked = linkedIncident ? isPendingIntakeIncident(linkedIncident) : false;
        const fullReporterName = linkedIncident
          ? [
              linkedIncident.reporterFirstName,
              linkedIncident.reporterMiddleName,
              linkedIncident.reporterLastName,
            ]
              .map((s) => (s || '').trim())
              .filter(Boolean)
              .join(' ') || linkedIncident.reporterName
          : '';

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Master List (40% width -> 5 of 12 cols) */}
            <div className="lg:col-span-5 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden flex flex-col lg:h-[calc(100vh-20.5rem)] lg:min-h-[440px]">
              <div className="shrink-0 px-4 py-2.5 border-b border-[#CBD5E1] dark:border-slate-700 bg-slate-200/60 dark:bg-slate-800/80 flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#0F172A] dark:text-slate-100">
                  Notifications ({filtered.length})
                </span>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {filtered.filter((n) => n.status === 'Unread').length} unread
                </span>
              </div>

              <div className="flex-1 overflow-y-auto overscroll-contain app-scroll divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
                {filtered.length === 0 ? (
                  <div className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    No notifications match your department scope or current filters.
                  </div>
                ) : (
                  filtered.map((n) => {
                    const isSelected = selectedNotif?.id === n.id;
                    return (
                      <div
                        key={n.id}
                        onClick={() => {
                          if (perms.canUpdate && n.status === 'Unread') {
                            markNotificationRead(n.id);
                          }
                          setSelectedNotifId(n.id);
                          if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                            setViewing(n);
                          }
                        }}
                        className={`p-3.5 cursor-pointer transition-colors ${
                          isSelected
                            ? 'lg:bg-white lg:dark:bg-slate-800/90 lg:border-l-4 lg:border-l-[#F59E0B]'
                            : n.status === 'Unread'
                            ? 'bg-amber-50/60 dark:bg-amber-950/15 hover:bg-white/80 dark:hover:bg-slate-800/50'
                            : 'hover:bg-white/80 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-1.5">
                              {n.status === 'Unread' && (
                                <span className="w-2 h-2 rounded-full bg-[#E11D48] shrink-0" />
                              )}
                              <span className="font-bold text-xs text-[#0F172A] dark:text-slate-100 line-clamp-1">
                                {n.title}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-snug">
                              {n.message}
                            </p>
                            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`inline-flex px-1.5 py-0.5 text-[9px] font-mono font-bold rounded border whitespace-nowrap ${getNotificationDeptBadgeClasses(
                                    n.targetDepartment
                                  )}`}
                                >
                                  {n.targetDepartment}
                                </span>
                                <AlertBadge
                                  level={
                                    n.priority === 'High' || n.priority === 'Severe'
                                      ? 'Severe'
                                      : n.priority === 'Moderate'
                                      ? 'Moderate'
                                      : 'Advisory'
                                  }
                                />
                              </div>
                              <span className="font-mono text-[10px] text-slate-400">
                                {formatShortDateTime(n.lastUpdate)}
                              </span>
                            </div>
                          </div>

                          <div
                            className="flex items-center gap-1 shrink-0 lg:hidden"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <RowActions
                              canUpdate={false}
                              canDelete={perms.canDelete}
                              onView={() => {
                                if (perms.canUpdate && n.status === 'Unread') {
                                  markNotificationRead(n.id);
                                }
                                setViewing(n);
                              }}
                              onDelete={() => setDeleting(n)}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Detail Inspector Pane (60% width -> 7 of 12 cols on >=1024px) */}
            <div className="hidden lg:flex lg:col-span-7 flex-col rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-[#1E293B] overflow-hidden lg:h-[calc(100vh-20.5rem)] lg:min-h-[440px]">
              {!selectedNotif ? (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500 dark:text-slate-400 space-y-2">
                  <Bell className="w-8 h-8 text-slate-400" />
                  <div className="text-sm font-bold text-[#0F172A] dark:text-slate-200">
                    Select a notification to inspect
                  </div>
                  <p className="text-xs max-w-sm">
                    Click any notification on the left to view full operational context, linked incident report details, and take immediate action.
                  </p>
                </div>
              ) : (
                <>
                  <div className="shrink-0 px-5 py-3.5 border-b border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/60 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex px-2 py-0.5 text-[10px] font-mono font-bold rounded border ${getNotificationDeptBadgeClasses(
                            selectedNotif.department || selectedNotif.targetDepartment
                          )}`}
                        >
                          {selectedNotif.department || selectedNotif.targetDepartment}
                        </span>
                        <AlertBadge
                          level={
                            selectedNotif.priority === 'High' || selectedNotif.priority === 'Severe'
                              ? 'Severe'
                              : selectedNotif.priority === 'Moderate'
                              ? 'Moderate'
                              : 'Advisory'
                          }
                        />
                        <AlertBadge level={selectedNotif.status} />
                      </div>
                      <h3 className="text-base font-extrabold text-[#0F172A] dark:text-white leading-snug">
                        {selectedNotif.title}
                      </h3>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <Clock className="w-3 h-3" />
                        <span>
                          {selectedNotif.category} · {selectedNotif.municipality} ·{' '}
                          {formatShortDateTime(selectedNotif.timestamp || selectedNotif.lastUpdate)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setViewing(selectedNotif)}
                        className="tactile inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Pop-out</span>
                      </button>
                      {perms.canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeleting(selectedNotif)}
                          aria-label="Delete notification"
                          className="tactile p-1.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#E11D48] hover:border-[#E11D48]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto overscroll-contain app-scroll p-5 space-y-4 text-xs">
                    <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/50 p-3.5 space-y-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Alert Message
                      </div>
                      <p className="text-xs text-[#0F172A] dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                        {selectedNotif.message}
                      </p>
                      {matchedCode && (
                        <div className="pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          Receipt Code:{' '}
                          <span className="font-mono font-bold text-[#D97706] dark:text-[#F59E0B]">
                            {matchedCode}
                          </span>
                        </div>
                      )}
                    </div>

                    {linkedIncident && (
                      <>
                        <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/50 p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Linked Incident Report
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <AlertBadge level={linkedIncident.alertLevel} />
                              <AlertBadge level={linkedIncident.status} />
                              <AlertBadge
                                level={
                                  linkedIncident.intakeStage ||
                                  (linkedIncident.intakeStatus === 'Rejected'
                                    ? 'Rejected Intake'
                                    : isPendingLinked
                                    ? 'Pending Intake Approval'
                                    : 'Approved · DMAD')
                                }
                              />
                              {!isPendingLinked &&
                                linkedIncident.intakeStatus !== 'Rejected' &&
                                (linkedIncident.executiveSignedOff ||
                                  linkedIncident.executiveSignedOffBy) && (
                                  <AlertBadge level="Approved · Executive" />
                                )}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <div className="text-[10px] text-slate-500">Title</div>
                              <div className="font-bold text-[#0F172A] dark:text-slate-100">
                                {linkedIncident.title}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-500">Tracking Code</div>
                              <div className="font-mono font-bold text-[#D97706] dark:text-[#F59E0B]">
                                {linkedIncident.receiptCode || linkedIncident.trackingCode}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-500">Category &amp; Team</div>
                              <div className="font-semibold text-[#0F172A] dark:text-slate-100">
                                {linkedIncident.category} · {linkedIncident.assignedTeam}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-500">Location</div>
                              <div className="font-semibold text-[#0F172A] dark:text-slate-100">
                                {linkedIncident.areaName} ({linkedIncident.municipality})
                              </div>
                            </div>
                          </div>

                          <div>
                            <div className="text-[10px] text-slate-500">Narrative</div>
                            <p className="text-slate-700 dark:text-slate-300 leading-relaxed mt-0.5">
                              {linkedIncident.description || 'No additional narrative provided.'}
                            </p>
                          </div>
                        </div>

                        {allowReporterDetails && (
                          <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/50 p-3.5 space-y-2">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Private Reporter Details (Staff Only)
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                              <div className="flex items-start gap-2">
                                <User className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                                <div>
                                  <div className="text-[10px] text-slate-500">Full Name</div>
                                  <div className="font-semibold text-[#0F172A] dark:text-slate-100">
                                    {fullReporterName}
                                  </div>
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] text-slate-500">Gender</div>
                                <div className="font-semibold text-[#0F172A] dark:text-slate-100">
                                  {linkedIncident.reporterGender || 'Not specified'}
                                </div>
                              </div>
                              <div className="flex items-start gap-2">
                                <Mail className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                                <div className="min-w-0">
                                  <div className="text-[10px] text-slate-500">Email</div>
                                  <div className="font-semibold text-[#0F172A] dark:text-slate-100 break-all">
                                    {linkedIncident.reporterEmail || 'Not provided'}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-start gap-2">
                                <Phone className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                                <div>
                                  <div className="text-[10px] text-slate-500">Phone</div>
                                  <div className="font-semibold font-mono text-[#0F172A] dark:text-slate-100">
                                    {linkedIncident.reporterPhone || 'N/A'}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* Pinned Inspector Footer */}
                  <div className="shrink-0 px-5 py-3 border-t border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {perms.canUpdate && (
                        <button
                          type="button"
                          onClick={() => markNotificationRead(selectedNotif.id)}
                          className="tactile px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100"
                        >
                          {selectedNotif.status === 'Unread' ? 'Mark as Read' : 'Mark as Unread'}
                        </button>
                      )}
                      {linkedIncident && mapPerms.visible && (
                        <button
                          type="button"
                          onClick={() => {
                            setFocusedMapLocation({
                              lat: linkedIncident.lat,
                              lng: linkedIncident.lng,
                              title: linkedIncident.title,
                            });
                            setActiveModule('situation_map');
                          }}
                          className="tactile inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100"
                        >
                          <MapPin className="w-3.5 h-3.5 text-[#F59E0B]" />
                          <span>View on Map</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {linkedIncident && isPendingLinked && incidentPerms.canVerify && (
                        <button
                          type="button"
                          onClick={() => approveIncidentIntake(linkedIncident.id)}
                          className="tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[#10B981] hover:bg-emerald-600 text-white"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve Incident</span>
                        </button>
                      )}
                      {linkedIncident && incidentPerms.visible && (
                        <button
                          type="button"
                          onClick={() => {
                            setFocusedIncidentTarget({
                              id: linkedIncident.id,
                              trackingCode:
                                linkedIncident.receiptCode || linkedIncident.trackingCode,
                            });
                            setActiveModule('disaster_incidents');
                          }}
                          className="tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400"
                        >
                          <span>Open Incidents</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })()}

      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add staff notification"
        subtitle={
          canPickAnyDept
            ? 'Dispatch an unread internal alert to a specific division or Org-Wide.'
            : `Dispatch an unread internal alert scoped to ${activeUser.department}.`
        }
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Title *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className={FieldInputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Target Department *</label>
              <select
                value={canPickAnyDept ? form.targetDepartment : activeUser.department}
                disabled={!canPickAnyDept}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    targetDepartment: e.target.value as NotificationTargetDepartment,
                  }))
                }
                className={`${FieldInputClass} ${!canPickAnyDept ? 'opacity-75 cursor-not-allowed' : ''}`}
              >
                <option value="DMAD">DMAD — Disaster Monitoring &amp; Assessment</option>
                <option value="EORMD">EORMD — Emergency Operations &amp; Relief</option>
                <option value="CAID">CAID — Community Affairs &amp; Information</option>
                <option value="ISAD">ISAD — Information Systems &amp; Admin</option>
                <option value="EXEC">EXEC — Executive Director</option>
                <option value="ORG-WIDE">All Departments (Org-Wide)</option>
              </select>
              {!canPickAnyDept && (
                <p className="text-[11px] text-slate-500 mt-1">
                  Sending is scoped to {activeUser.department}. Cross-division &amp; Org-Wide alerts require ISAD Head or Executive Director.
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Priority *</label>
              <select
                value={form.priority}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    priority: e.target.value as StaffNotification['priority'],
                  }))
                }
                className={FieldInputClass}
              >
                <option value="Normal">Normal</option>
                <option value="Moderate">Moderate</option>
                <option value="High">High</option>
                <option value="Severe">Severe</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <input
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">City / municipality</label>
              <MunicipalityDropdown
                includeAllBatangas
                value={form.municipality}
                onChange={(next) =>
                  setForm((f) => ({
                    ...f,
                    municipality: next as Municipality | 'All Batangas',
                  }))
                }
                ariaLabel="Choose notification target municipality"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Message</label>
            <textarea
              rows={3}
              value={form.message}
              onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
              className={FieldTextareaClass}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="tactile px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220]"
            >
              Send notification
            </button>
          </div>
        </form>
      </ModalShell>

      <NotificationDetailsModal
        notification={viewing}
        onClose={() => setViewing(null)}
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteNotification(deleting.id)}
        itemName={deleting?.title || ''}
      />
    </div>
  );
};

// 20. USER & STAFF MANAGEMENT MODULE (ISAD: Head = Full, Staff = View Only, EXEC = View Only)
export const SecurityAccessView: React.FC = () => {
  const {
    state,
    activeUser,
    switchActiveStaff,
    saveStaffMember,
    deleteStaffMember,
    recordAudit,
    showToast,
  } = useResilink();
  const perms = getModulePermissions(activeUser, 'security_access');
  const isSecurityHead = canManageSecurity(activeUser);
  const { filters, setFilters, matchesCommon } = useTableFilters('All');
  const [deptFilter, setDeptFilter] = useState<'ALL' | DepartmentId>('ALL');
  const [activeTab, setActiveTab] = useState<'accounts' | 'matrix'>('accounts');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [viewing, setViewing] = useState<StaffMember | null>(null);
  const [deleting, setDeleting] = useState<StaffMember | null>(null);
  const [showModalPassword, setShowModalPassword] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    username: '',
    email: '',
    password: '',
    department: 'DMAD' as DepartmentId,
    role: 'Department Staff' as StaffRole,
    enabled: true,
    positionTitle: '',
    contactPhone: '',
    shiftSchedule: 'Standard Shift (08:00–17:00)',
    deploymentStatus: 'Active Duty' as NonNullable<StaffMember['deploymentStatus']>,
  });
  const [secNA, setSecNA] = useState({
    email: false,
    positionTitle: false,
  });
  const [secErrors, setSecErrors] = useState<{ email?: string }>({});

  const openCreate = () => {
    setEditing(null);
    setShowModalPassword(false);
    setSecNA({ email: false, positionTitle: false });
    setSecErrors({});
    setForm({
      fullName: '',
      username: '',
      email: '',
      password: '',
      department: 'DMAD',
      role: 'Department Staff',
      enabled: true,
      positionTitle: '',
      contactPhone: '',
      shiftSchedule: 'Standard Shift (08:00–17:00)',
      deploymentStatus: 'Active Duty',
    });
    setModalOpen(true);
  };

  const openEdit = (s: StaffMember) => {
    setEditing(s);
    setShowModalPassword(false);
    setSecNA({
      email: isNAValue(s.email),
      positionTitle: isNAValue(s.positionTitle),
    });
    setSecErrors({});
    setForm({
      fullName: s.fullName,
      username: s.username,
      email: s.email,
      password: s.password,
      department: s.department,
      role: s.role,
      enabled: s.enabled,
      positionTitle: s.positionTitle || '',
      contactPhone: isNAValue(s.contactPhone) ? 'N/A' : sanitizePhoneDigits(s.contactPhone || ''),
      shiftSchedule: s.shiftSchedule || 'Standard Shift (08:00–17:00)',
      deploymentStatus: s.deploymentStatus || 'Active Duty',
    });
    setModalOpen(true);
  };

  const filtered = useMemo(
    () =>
      state.staffMembers.filter((s) => {
        if (deptFilter !== 'ALL' && s.department !== deptFilter) return false;
        return matchesCommon(
          undefined,
          s.createdAt,
          [s.fullName, s.username, s.email, s.department, s.role, s.positionTitle],
          s.role
        );
      }),
    [state.staffMembers, deptFilter, filters]
  );

  if (!perms.visible) {
    return (
      <RestrictedModuleFallback
        title="User & staff management"
        subtitle="5-Division staff credentials, division assignments, and account activation console."
        requiredLabel="ISAD & Executive Oversight"
        description="Only Executive Director (Full Access), ISAD Head (Full Access), and ISAD Staff (View Only) can open User & staff management."
      />
    );
  }

  const handleRoleChange = (nextRole: StaffRole) => {
    setForm((f) => ({
      ...f,
      role: nextRole,
      department:
        nextRole === 'Executive Director'
          ? 'EXEC'
          : f.department === 'EXEC'
          ? 'DMAD'
          : f.department,
    }));
  };

  const handleDepartmentChange = (nextDept: DepartmentId) => {
    setForm((f) => ({
      ...f,
      department: nextDept,
      role:
        nextDept === 'EXEC'
          ? 'Executive Director'
          : f.role === 'Executive Director'
          ? 'Department Staff'
          : f.role,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!perms.canAdd && !perms.canUpdate) return;
    if (!form.fullName.trim() || !form.username.trim() || (!editing && !form.password.trim())) {
      showToast('Full name, Username / email, and Password / Passcode are required', 'error');
      return;
    }
    if (!isValidEmailOrNA(form.email, secNA.email, false)) {
      setSecErrors({ email: EMAIL_VALIDATION_ERROR });
      showToast('Please enter a valid work email or check N/A', 'error');
      return;
    }
    setSecErrors({});

    const trimmedIdentifier = form.username.trim();
    const resolvedEmail = secNA.email
      ? 'N/A'
      : trimmedIdentifier.includes('@') && !form.email.trim()
      ? trimmedIdentifier
      : form.email.trim();
    const resolvedPosition = secNA.positionTitle
      ? 'N/A'
      : form.positionTitle.trim() || `${form.department} ${form.role}`;

    saveStaffMember({
      id: editing?.id,
      fullName: form.fullName.trim(),
      username: trimmedIdentifier,
      email: resolvedEmail,
      password: form.password.trim(),
      department: form.role === 'Executive Director' ? 'EXEC' : form.department,
      role: form.role,
      enabled: form.enabled,
      positionTitle: resolvedPosition,
      contactPhone: form.contactPhone.trim(),
      shiftSchedule: form.shiftSchedule.trim(),
      deploymentStatus: form.deploymentStatus,
    });
    setSecNA({ email: false, positionTitle: false });
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-user-staff-roster.csv',
      ['Staff Member', 'Division', 'Role Tier', 'Position', 'Username', 'Email', 'Account Status', 'Duty Status'],
      filtered.map((s) => [
        s.fullName,
        s.department,
        s.role,
        s.positionTitle || '',
        s.username,
        s.email,
        s.enabled ? 'Enabled' : 'Disabled',
        s.deploymentStatus || 'Active Duty',
      ])
    );
    recordAudit({
      module: 'User & staff management',
      action: 'Exported CSV',
      recordTitle: 'resilink-user-staff-roster.csv',
      summary: `Exported ${filtered.length} division staff accounts.`,
    });
    showToast('Exported user & staff roster CSV');
  };

  return (
    <div className="space-y-5">
      <ModuleHeaderBar
        title="User & staff management"
        subtitle="5-Division account provisioning, role tier assignments, and sign-in activation."
        addLabel="Add a staff member"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
      />

      {activeUser.department === 'ISAD' && <DepartmentTasksBanner department="ISAD" />}

      {/* Tab Navigation: Accounts vs Access Permissions Matrix */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-1">
        <button
          type="button"
          onClick={() => setActiveTab('accounts')}
          className={`tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
            activeTab === 'accounts'
              ? 'bg-[#0B1220] text-[#F59E0B] dark:bg-[#F59E0B] dark:text-[#0B1220]'
              : 'text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          User &amp; Staff Accounts
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('matrix')}
          className={`tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
            activeTab === 'matrix'
              ? 'bg-[#0B1220] text-[#F59E0B] dark:bg-[#F59E0B] dark:text-[#0B1220]'
              : 'text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5" />
          Access Permissions Matrix
        </button>
      </div>

      {activeTab === 'matrix' ? (
        <TierAccessMatrixPanel />
      ) : (
        <>
          {perms.viewOnly && (
            <ReadOnlyNotice
              moduleName="User & staff management"
              role={activeUser.role}
              reason={perms.reason}
            />
          )}

          {/* ISAD Head Quick Role Switcher */}
          {isSecurityHead && (
        <div className="rounded-2xl border border-[#F59E0B]/50 bg-[#F59E0B]/10 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-[#0F172A] dark:text-amber-200 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#D97706] dark:text-[#F59E0B]" />
              Executive / ISAD Head · Quick Account Preview Switch
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300">
              Preview any of the 5 divisions and 3 role tiers instantaneously, or log out to authenticate via the Staff Sign-In Portal.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {state.staffMembers.map((staff) => (
              <button
                key={staff.id}
                type="button"
                disabled={!staff.enabled}
                onClick={() => switchActiveStaff(staff.id)}
                className={`tactile px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border ${
                  staff.id === activeUser.id
                    ? 'bg-[#0B1220] text-[#F59E0B] border-[#0B1220]'
                    : staff.enabled
                    ? 'bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 border-[#CBD5E1] dark:border-slate-700'
                    : 'opacity-45 cursor-not-allowed bg-slate-200 dark:bg-slate-900 text-slate-500'
                }`}
              >
                {staff.department} · {staff.fullName}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 3 Role Tier Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            role: 'Executive Director (Div 5)',
            filterKey: 'Executive Director',
            desc: 'Full unrestricted command access across DMAD, EORMD, CAID, and ISAD modules (Add, View, Update, Delete, Approve, Verify, and System Administration).',
            count: state.staffMembers.filter((s) => s.role === 'Executive Director').length,
          },
          {
            role: 'Department Head (Div 1–4)',
            filterKey: 'Department Head',
            desc: 'Full division authority (Add, View, Update, Delete, Approve/Verify) plus department task assignment within their assigned division.',
            count: state.staffMembers.filter((s) => s.role === 'Department Head').length,
          },
          {
            role: 'Department Staff (Div 1–4)',
            filterKey: 'Department Staff',
            desc: 'Operational execution strictly bounded by the 5-Division permission matrix; Delete and final Head Approvals remain locked.',
            count: state.staffMembers.filter((s) => s.role === 'Department Staff').length,
          },
        ].map((tier) => (
          <div
            key={tier.filterKey}
            className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4 space-y-1.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-[#F59E0B]" />
                {tier.role}
              </span>
              <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                {tier.count} accounts
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{tier.desc}</p>
          </div>
        ))}
      </div>

      {/* Division Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setDeptFilter('ALL')}
          className={`tactile px-3 py-1.5 text-xs font-semibold rounded-lg border ${
            deptFilter === 'ALL'
              ? 'bg-[#0B1220] text-[#F59E0B] border-[#0B1220] dark:bg-[#F59E0B] dark:text-[#0B1220]'
              : 'bg-[#F6F8FA] dark:bg-[#1E293B] text-slate-700 dark:text-slate-300 border-[#CBD5E1] dark:border-slate-700'
          }`}
        >
          All {state.departments.length} divisions
        </button>
        {state.departments.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => setDeptFilter(d.id)}
            className={`tactile px-3 py-1.5 text-xs font-semibold rounded-lg border ${
              deptFilter === d.id
                ? 'bg-[#0B1220] text-[#F59E0B] border-[#0B1220] dark:bg-[#F59E0B] dark:text-[#0B1220]'
                : 'bg-[#F6F8FA] dark:bg-[#1E293B] text-slate-700 dark:text-slate-300 border-[#CBD5E1] dark:border-slate-700'
            }`}
          >
            {d.code}
          </button>
        ))}
      </div>

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Executive Director', 'Department Head', 'Department Staff']}
        statusLabel="All role tiers"
        searchPlaceholder="Search staff name, division, username, title..."
      />

      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Staff member</th>
                <th className="px-4 py-3">Division</th>
                <th className="px-4 py-3">Role tier</th>
                <th className="px-4 py-3">Username / email</th>
                <th className="px-4 py-3">Account status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#0F172A] dark:text-slate-100">{s.fullName}</div>
                    <div className="text-[11px] text-slate-500">{s.positionTitle || '—'}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                        s.department
                      )}`}
                    >
                      {s.department}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-mono font-bold">
                        {getRoleShortLabel(s.role)}
                      </span>
                      <span>{s.role}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-mono">{s.username}</div>
                    <div className="text-[11px] text-slate-500">{s.email || '—'}</div>
                  </td>
                  <td className="px-4 py-3">
                    <AlertBadge level={s.enabled ? 'Open' : 'Closed'} />
                    <span className="ml-1.5 text-[11px] text-slate-500">
                      {s.enabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <RowActions
                      canUpdate={perms.canUpdate}
                      canDelete={perms.canDelete}
                      onView={() => setViewing(s)}
                      onEdit={() => openEdit(s)}
                      onDelete={() => setDeleting(s)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {/* Add / Manage Staff Member Modal */}
      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Manage staff account' : 'Add a staff member'}
        subtitle="Assign 5-Division membership, role tier (Executive Director, Department Head, Department Staff), credentials, and account status."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Full name *</label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                placeholder="e.g. Maria Dela Cruz"
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Username / email *</label>
              <input
                required
                value={form.username}
                onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                placeholder="e.g. maria.dmad"
                className={FieldInputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Password / Passcode {editing ? '(leave as-is or update)' : '*'}
              </label>
              <div className="relative">
                <input
                  required={!editing}
                  type={showModalPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  placeholder="Enter sign-in passcode"
                  className={`${FieldInputClass} pr-9`}
                />
                <button
                  type="button"
                  onClick={() => setShowModalPassword((v) => !v)}
                  aria-label={showModalPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#0F172A] dark:hover:text-slate-200"
                >
                  {showModalPassword ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
            <NAFieldInput
              label="Work email"
              kind="email"
              value={form.email}
              onChange={(next) => {
                setForm((f) => ({ ...f, email: next }));
                if (secErrors.email) setSecErrors({});
              }}
              isNA={secNA.email}
              onToggleNA={(checked) => {
                setSecNA((n) => ({ ...n, email: checked }));
                if (checked) setSecErrors({});
              }}
              placeholder="responder@batangas.gov.ph"
              error={secErrors.email}
              labelClassName="text-xs font-semibold"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Role tier *</label>
              <select
                value={form.role}
                onChange={(e) => handleRoleChange(e.target.value as StaffRole)}
                className={FieldInputClass}
              >
                <option value="Department Staff">Department Staff</option>
                <option value="Department Head">Department Head</option>
                <option value="Executive Director">Executive Director</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Division *</label>
              <select
                value={form.department}
                onChange={(e) => handleDepartmentChange(e.target.value as DepartmentId)}
                className={FieldInputClass}
              >
                {state.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    Div {d.divisionNumber} · {d.code}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Account status *</label>
              <select
                value={form.enabled ? 'Enabled' : 'Disabled'}
                onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.value === 'Enabled' }))}
                className={FieldInputClass}
              >
                <option value="Enabled">Enabled</option>
                <option value="Disabled">Disabled</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <NAFieldInput
              label="Position title"
              value={form.positionTitle}
              onChange={(next) => setForm((f) => ({ ...f, positionTitle: next }))}
              isNA={secNA.positionTitle}
              onToggleNA={(checked) => setSecNA((n) => ({ ...n, positionTitle: checked }))}
              placeholder="e.g. Field Assessment Officer"
              labelClassName="text-xs font-semibold"
            />
            <div>
              <label className="block text-xs font-semibold mb-1">Deployment status</label>
              <select
                value={form.deploymentStatus}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    deploymentStatus: e.target.value as NonNullable<StaffMember['deploymentStatus']>,
                  }))
                }
                className={FieldInputClass}
              >
                <option value="Active Duty">Active Duty</option>
                <option value="Field Deployed">Field Deployed</option>
                <option value="On Standby">On Standby</option>
                <option value="On Leave">On Leave</option>
              </select>
            </div>
          </div>

          <div className="rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3 text-[11px] text-slate-600 dark:text-slate-300">
            Permissions are automatically enforced from the{' '}
            <span className="font-bold">{form.department}</span> ·{' '}
            <span className="font-bold">{form.role}</span> matrix in{' '}
            <span className="font-semibold">Access control</span>.
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="tactile px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220]"
            >
              {editing ? 'Save account' : 'Create staff account'}
            </button>
          </div>
        </form>
      </ModalShell>

      <DetailViewModal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.fullName || 'Staff member'}
        fields={
          viewing
            ? [
                { label: 'Division', value: viewing.department },
                { label: 'Role tier', value: `${getRoleShortLabel(viewing.role)} (${viewing.role})` },
                { label: 'Position title', value: viewing.positionTitle || '—' },
                { label: 'Username', value: viewing.username },
                { label: 'Work email', value: viewing.email || '—' },
                { label: 'Account status', value: viewing.enabled ? 'Enabled' : 'Disabled' },
                { label: 'Deployment status', value: viewing.deploymentStatus || 'Active Duty' },
                { label: 'Shift schedule', value: viewing.shiftSchedule || '—' },
              ]
            : []
        }
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteStaffMember(deleting.id)}
        itemName={deleting?.fullName || ''}
      />
    </div>
  );
};

// 21. ACCESS CONTROL MODULE (ISAD Head = Full, EXEC = View Only)
const MATRIX_ROWS: { department: DepartmentId; moduleId: ModuleId }[] = [
  { department: 'DMAD', moduleId: 'disaster_incidents' },
  { department: 'DMAD', moduleId: 'affected_areas' },
  { department: 'DMAD', moduleId: 'flood_monitoring' },
  { department: 'DMAD', moduleId: 'roadblocks_roads' },
  { department: 'DMAD', moduleId: 'reports_exports' },
  { department: 'EORMD', moduleId: 'evacuation_centers' },
  { department: 'EORMD', moduleId: 'evacuees' },
  { department: 'EORMD', moduleId: 'households' },
  { department: 'EORMD', moduleId: 'residents' },
  { department: 'EORMD', moduleId: 'relief_inventory' },
  { department: 'EORMD', moduleId: 'incoming_supplies' },
  { department: 'EORMD', moduleId: 'relief_distribution' },
  { department: 'EORMD', moduleId: 'reports_exports' },
  { department: 'CAID', moduleId: 'registration_review' },
  { department: 'CAID', moduleId: 'public_alerts' },
  { department: 'CAID', moduleId: 'community_updates' },
  { department: 'CAID', moduleId: 'hotlines' },
  { department: 'CAID', moduleId: 'personnel_records' },
  { department: 'CAID', moduleId: 'staff_directory' },
  { department: 'ISAD', moduleId: 'security_access' },
  { department: 'ISAD', moduleId: 'access_control' },
  { department: 'ISAD', moduleId: 'department_management' },
  { department: 'ISAD', moduleId: 'private_notifications' },
  { department: 'ISAD', moduleId: 'activity_log' },
  { department: 'ISAD', moduleId: 'reports_exports' },
  { department: 'EXEC', moduleId: 'executive_approvals' },
  { department: 'EXEC', moduleId: 'department_monitoring' },
];

function summarizePermissionCapabilities(
  department: DepartmentId,
  role: 'Department Head' | 'Department Staff',
  moduleId: ModuleId
): string {
  const sample: StaffMember = {
    id: 'matrix-probe',
    fullName: 'Probe',
    username: 'probe',
    email: '',
    password: '',
    department: department === 'EXEC' ? 'DMAD' : department,
    role,
    enabled: true,
    createdAt: '',
  };
  const p = getModulePermissions(sample, moduleId);
  if (!p.visible) return 'No Access';
  if (p.viewOnly) return 'View Only';
  const parts: string[] = [];
  if (p.canAdd) parts.push('Add');
  if (p.canView) parts.push('View');
  if (p.canUpdate) parts.push('Update');
  if (p.canDelete) parts.push('Delete');
  if (p.canGenerate) parts.push('Generate');
  if (p.canVerify) parts.push('Verify');
  if (p.canApprove) parts.push('Approve');
  return parts.join(', ');
}

export const AccessControlView: React.FC = () => {
  const { state, activeUser, saveStaffMember, recordAudit, showToast } = useResilink();
  const perms = getModulePermissions(activeUser, 'access_control');
  const [divisionFilter, setDivisionFilter] = useState<'ALL' | DepartmentId>('ALL');
  const [policyTab, setPolicyTab] = useState<'tiers' | 'modules'>('tiers');

  const visibleRows = useMemo(
    () =>
      MATRIX_ROWS.filter(
        (row) => divisionFilter === 'ALL' || row.department === divisionFilter
      ),
    [divisionFilter]
  );

  if (!perms.visible) {
    return (
      <RestrictedModuleFallback
        title="Access control"
        subtitle="5-Division × 3-Tier RBAC policy enforcement matrix and account activation switches."
        requiredLabel="ISAD Head & Executive Oversight"
        description="Access control policy configuration is reserved exclusively for the Executive Director and the ISAD Department Head."
      />
    );
  }

  const handleExport = () => {
    downloadCsvFile(
      'resilink-rbac-permission-matrix.csv',
      ['Division', 'Module', 'Department Head', 'Department Staff', 'Executive Director'],
      visibleRows.map((row) => {
        const div = row.department as Exclude<DepartmentId, 'EXEC'>;
        return [
          div,
          MODULE_LABELS[row.moduleId],
          summarizePermissionCapabilities(div, 'Department Head', row.moduleId),
          summarizePermissionCapabilities(div, 'Department Staff', row.moduleId),
          'Full Access (All Modules)',
        ];
      })
    );
    recordAudit({
      module: 'Access control',
      action: 'Exported CSV',
      recordTitle: 'resilink-rbac-permission-matrix.csv',
      summary: `Exported ${visibleRows.length} 5-division permission matrix rules.`,
    });
    showToast('Exported RBAC permission matrix CSV');
  };

  return (
    <div className="space-y-5">
      <ModuleHeaderBar
        title="Access control"
        subtitle="Strict 5-Division × 3-Tier RBAC permission matrix and instant sign-in enforcement."
        canAdd={false}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onExportCsv={handleExport}
      />

      {activeUser.department === 'ISAD' && <DepartmentTasksBanner department="ISAD" />}

      {perms.viewOnly && (
        <ReadOnlyNotice
          moduleName="Access control"
          role={activeUser.role}
          reason={perms.reason}
        />
      )}

      {/* Policy View Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-1">
        <button
          type="button"
          onClick={() => setPolicyTab('tiers')}
          className={`tactile transition-all duration-200 ease-out nav-transition inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
            policyTab === 'tiers'
              ? 'bg-[#0B1220] text-[#F59E0B] dark:bg-[#F59E0B] dark:text-[#0B1220]'
              : 'text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
          }`}
        >
          <Shield className="w-3.5 h-3.5" />
          3-Tier Access Comparison Matrix
        </button>
        <button
          type="button"
          onClick={() => setPolicyTab('modules')}
          className={`tactile transition-all duration-200 ease-out nav-transition inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
            policyTab === 'modules'
              ? 'bg-[#0B1220] text-[#F59E0B] dark:bg-[#F59E0B] dark:text-[#0B1220]'
              : 'text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5" />
          Division Module Rules &amp; Account Enforcement
        </button>
      </div>

      {policyTab === 'tiers' ? (
        <TierAccessMatrixPanel />
      ) : (
        <>
          {/* Division Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'DMAD', 'EORMD', 'CAID', 'ISAD', 'EXEC'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setDivisionFilter(code)}
                className={`tactile transition-all duration-200 ease-out nav-transition px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                  divisionFilter === code
                    ? 'bg-[#0B1220] text-[#F59E0B] border-[#0B1220] dark:bg-[#F59E0B] dark:text-[#0B1220]'
                    : 'bg-[#F6F8FA] dark:bg-[#1E293B] text-slate-700 dark:text-slate-300 border-[#CBD5E1] dark:border-slate-700'
                }`}
              >
                {code === 'ALL' ? 'All Divisions' : code}
              </button>
            ))}
          </div>

      {/* Permission Matrix Table */}
      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#CBD5E1] dark:border-slate-700 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-slate-100">
            <KeyRound className="w-4 h-4 text-[#F59E0B]" />
            Enforced 5-Division Module Matrix
          </div>
          <span className="text-[11px] font-mono text-slate-500">
            {visibleRows.length} policy rules
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Division</th>
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">Department Head</th>
                <th className="px-4 py-3">Department Staff</th>
                <th className="px-4 py-3">Executive Director (Div 5)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {visibleRows.map((row) => {
                const div = row.department as Exclude<DepartmentId, 'EXEC'>;
                const headSummary = summarizePermissionCapabilities(div, 'Department Head', row.moduleId);
                const staffSummary = summarizePermissionCapabilities(div, 'Department Staff', row.moduleId);
                return (
                  <tr
                    key={`${row.department}-${row.moduleId}`}
                    className="hover:bg-white/70 dark:hover:bg-slate-800/50"
                  >
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex px-2 py-0.5 text-[11px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                          div
                        )}`}
                      >
                        {div}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#0F172A] dark:text-slate-100">
                      {MODULE_LABELS[row.moduleId]}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex px-2 py-0.5 rounded bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border border-emerald-600/30 font-semibold text-[11px]">
                        {headSummary}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded border font-semibold text-[11px] ${
                          staffSummary === 'No Access'
                            ? 'bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 border-[#E11D48]/30'
                            : staffSummary === 'View Only'
                            ? 'bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                            : 'bg-sky-500/12 text-sky-800 dark:text-sky-300 border-sky-500/30'
                        }`}
                      >
                        {staffSummary}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex px-2 py-0.5 rounded bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border border-emerald-600/30 font-semibold text-[11px]">
                        Full Access (All Modules)
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Account Activation Controls */}
      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#CBD5E1] dark:border-slate-700 flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
            Account Sign-In Enforcement
          </div>
          <span className="text-[11px] text-slate-500">
            Disabled accounts are blocked at the AGAPAY Sign-In Gate
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-2.5">Account</th>
                <th className="px-4 py-2.5">Division · Role</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Sign-In Access</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {state.staffMembers.map((s) => {
                const isSelf = s.id === activeUser.id;
                return (
                  <tr key={s.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-2.5">
                      <div className="font-bold text-[#0F172A] dark:text-slate-100">{s.fullName}</div>
                      <div className="font-mono text-[11px] text-slate-500">@{s.username}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-flex mr-1.5 px-1.5 py-0.5 text-[10px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                          s.department
                        )}`}
                      >
                        {s.department}
                      </span>
                      <span className="text-slate-600 dark:text-slate-300">{s.role}</span>
                    </td>
                    <td className="px-4 py-2.5">
                      <AlertBadge level={s.enabled ? 'Open' : 'Closed'} />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {!perms.viewOnly ? (
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => saveStaffMember({ id: s.id, enabled: !s.enabled })}
                          className={`tactile px-2.5 py-1 text-[11px] font-semibold rounded-lg border ${
                            isSelf
                              ? 'opacity-45 cursor-not-allowed border-slate-300 dark:border-slate-700 text-slate-400'
                              : s.enabled
                              ? 'border-[#E11D48]/40 text-[#BE123C] dark:text-rose-300 bg-white dark:bg-slate-800'
                              : 'border-emerald-600/40 text-emerald-700 dark:text-emerald-300 bg-white dark:bg-slate-800'
                          }`}
                        >
                          {isSelf ? 'Current session' : s.enabled ? 'Disable sign-in' : 'Enable sign-in'}
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-500">
                          {s.enabled ? 'Enabled' : 'Disabled'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
    </div>
  );
};

// 22. ORGANIZATIONAL MANAGEMENT MODULE (Executive Director Exclusive)
export const DepartmentManagementView: React.FC = () => {
  const {
    state,
    activeUser,
    saveStaffMember,
    saveDepartment,
    assignDepartmentHead,
    recordAudit,
    showToast,
  } = useResilink();
  const perms = getModulePermissions(activeUser, 'department_management');
  const [activeTab, setActiveTab] = useState<'departments' | 'personnel' | 'matrix'>('departments');

  const [reassignTarget, setReassignTarget] = useState<StaffMember | null>(null);
  const [nextDept, setNextDept] = useState<DepartmentId>('DMAD');
  const [nextRole, setNextRole] = useState<StaffRole>('Department Staff');

  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<DepartmentMeta | null>(null);
  const [deptForm, setDeptForm] = useState({
    code: '',
    name: '',
    divisionNumber: state.departments.length + 1,
    responsibility: '',
    headStaffId: '',
  });

  const [headModalDept, setHeadModalDept] = useState<DepartmentMeta | null>(null);
  const [selectedHeadStaffId, setSelectedHeadStaffId] = useState('');

  if (!perms.visible) {
    return (
      <RestrictedModuleFallback
        title="Departments & leadership"
        subtitle="Executive organizational structure, department creation, and Department Head assignments."
        requiredLabel="Executive Director Only"
        description="Managing departments and assigning or changing Department Heads is reserved exclusively for the Executive Director."
      />
    );
  }

  const openCreateDept = () => {
    setEditingDept(null);
    setDeptForm({
      code: '',
      name: '',
      divisionNumber: state.departments.length + 1,
      responsibility: '',
      headStaffId: '',
    });
    setDeptModalOpen(true);
  };

  const openEditDept = (dept: DepartmentMeta) => {
    const currentHead = state.staffMembers.find(
      (s) => s.department === dept.id && s.role === 'Department Head'
    );
    setEditingDept(dept);
    setDeptForm({
      code: dept.code,
      name: dept.name,
      divisionNumber: dept.divisionNumber,
      responsibility: dept.responsibility,
      headStaffId: currentHead?.id || '',
    });
    setDeptModalOpen(true);
  };

  const handleSaveDept = (e: React.FormEvent) => {
    e.preventDefault();
    const res = saveDepartment({
      id: editingDept?.id,
      code: deptForm.code,
      name: deptForm.name,
      divisionNumber: Number(deptForm.divisionNumber) || state.departments.length + 1,
      responsibility: deptForm.responsibility,
      headStaffId: deptForm.headStaffId || undefined,
    });
    if (res.ok) setDeptModalOpen(false);
  };

  const openAssignHead = (dept: DepartmentMeta) => {
    const currentHead = state.staffMembers.find(
      (s) => s.department === dept.id && s.role === 'Department Head'
    );
    setHeadModalDept(dept);
    setSelectedHeadStaffId(
      currentHead?.id ||
        state.staffMembers.find((s) => s.role !== 'Executive Director')?.id ||
        ''
    );
  };

  const handleAssignHeadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!headModalDept || !selectedHeadStaffId) return;
    const res = assignDepartmentHead(headModalDept.id, selectedHeadStaffId);
    if (res.ok) setHeadModalDept(null);
  };

  const openReassign = (s: StaffMember) => {
    setReassignTarget(s);
    setNextDept(s.department);
    setNextRole(s.role);
  };

  const handleSaveReassign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignTarget || !perms.canUpdate) return;
    saveStaffMember({
      id: reassignTarget.id,
      department: nextRole === 'Executive Director' ? 'EXEC' : nextDept,
      role: nextDept === 'EXEC' ? 'Executive Director' : nextRole,
    });
    setReassignTarget(null);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-organizational-departments.csv',
      ['Division', 'Code', 'Name', 'Department Head', 'Headcount', 'Active Tasks', 'Responsibility'],
      state.departments.map((d) => {
        const heads = state.staffMembers
          .filter(
            (s) =>
              s.department === d.id &&
              (s.role === 'Department Head' || s.role === 'Executive Director')
          )
          .map((h) => h.fullName)
          .join('; ');
        return [
          d.divisionNumber,
          d.code,
          d.name,
          heads || 'Unassigned',
          state.staffMembers.filter((s) => s.department === d.id).length,
          state.departmentTasks.filter(
            (t) =>
              t.department === d.id &&
              t.status !== 'Verified & Completed' &&
              t.status !== 'Completed'
          ).length,
          d.responsibility,
        ];
      })
    );
    recordAudit({
      module: 'Departments & leadership',
      action: 'Exported CSV',
      recordTitle: 'resilink-organizational-departments.csv',
      summary: 'Exported organizational department & leadership summary.',
    });
    showToast('Exported organizational structure CSV');
  };

  return (
    <div className="space-y-5">
      <ModuleHeaderBar
        title="Departments & leadership"
        subtitle="Executive organizational management: create departments, assign or change Department Heads, and monitor personnel allocations."
        addLabel="Create department"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreateDept}
        onExportCsv={handleExport}
      />

      {/* Sub-navigation tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-1">
        <button
          type="button"
          onClick={() => setActiveTab('departments')}
          className={`tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
            activeTab === 'departments'
              ? 'bg-[#0B1220] text-[#F59E0B] dark:bg-[#F59E0B] dark:text-[#0B1220]'
              : 'text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          Departments &amp; Heads ({state.departments.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('personnel')}
          className={`tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
            activeTab === 'personnel'
              ? 'bg-[#0B1220] text-[#F59E0B] dark:bg-[#F59E0B] dark:text-[#0B1220]'
              : 'text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          All Staff &amp; Assignments ({state.staffMembers.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('matrix')}
          className={`tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
            activeTab === 'matrix'
              ? 'bg-[#0B1220] text-[#F59E0B] dark:bg-[#F59E0B] dark:text-[#0B1220]'
              : 'text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5" />
          Access Permissions Matrix
        </button>
      </div>

      {activeTab === 'matrix' ? (
        <TierAccessMatrixPanel />
      ) : activeTab === 'personnel' ? (
        <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#CBD5E1] dark:border-slate-700 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                Organization-wide Staff &amp; Personnel Records
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Monitor departmental assignments, duty status, and shift schedules across every division.
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500 tabular-nums">
              {state.staffMembers.length} personnel
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
                <tr>
                  <th className="px-4 py-2.5">Personnel</th>
                  <th className="px-4 py-2.5">Department</th>
                  <th className="px-4 py-2.5">Role Tier</th>
                  <th className="px-4 py-2.5">Contact &amp; Shift</th>
                  <th className="px-4 py-2.5">Duty Status</th>
                  <th className="px-4 py-2.5 text-right">Assignment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
                {state.staffMembers.map((m) => (
                  <tr key={m.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-2.5">
                      <div className="font-bold text-[#0F172A] dark:text-slate-100">{m.fullName}</div>
                      <div className="text-[11px] text-slate-500">{m.positionTitle || m.role}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-flex px-2 py-0.5 text-[10px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                          m.department
                        )}`}
                      >
                        {m.department}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-semibold">{m.role}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-mono text-[11px]">{m.contactPhone || m.email || '—'}</div>
                      <div className="text-[11px] text-slate-500">{m.shiftSchedule || 'Standard Shift'}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <AlertBadge level={m.deploymentStatus || 'Active Duty'} />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => openReassign(m)}
                        className="tactile px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
                      >
                        Reassign
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {state.departments.map((dept) => {
            const members = state.staffMembers.filter((s) => s.department === dept.id);
            const openTasks = state.departmentTasks.filter(
              (t) =>
                t.department === dept.id &&
                t.status !== 'Verified & Completed' &&
                t.status !== 'Completed'
            );
            const heads = members.filter(
              (m) => m.role === 'Department Head' || m.role === 'Executive Director'
            );

            return (
              <div
                key={dept.id}
                className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 text-[11px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                          dept.id
                        )}`}
                      >
                        Division {dept.divisionNumber} · {dept.code}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {members.length} assigned
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-[#F59E0B] shrink-0" />
                      <span>{dept.name}</span>
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {dept.id !== 'EXEC' && (
                      <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        {openTasks.length} tasks
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditDept(dept)}
                      title="Edit department details"
                      className="tactile inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800 text-[11px] font-semibold"
                    >
                      <Pencil className="w-3 h-3" />
                      Edit
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {dept.responsibility}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CBD5E1]/70 dark:border-slate-700 bg-white/80 dark:bg-slate-900/50 px-3 py-2 text-[11px]">
                  <div>
                    <span className="text-slate-500">Department Head: </span>
                    <span className="font-bold text-[#0F172A] dark:text-slate-100">
                      {heads.length > 0 ? heads.map((h) => h.fullName).join(', ') : 'Unassigned'}
                    </span>
                  </div>
                  {dept.id !== 'EXEC' && (
                    <button
                      type="button"
                      onClick={() => openAssignHead(dept)}
                      className="tactile inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 text-amber-900 dark:text-amber-300 border border-[#F59E0B]/40 font-bold"
                    >
                      <UserCog className="w-3 h-3" />
                      Assign / Change Head
                    </button>
                  )}
                </div>

                <div className="space-y-2 pt-1">
                  {members.length === 0 ? (
                    <div className="text-[11px] text-slate-500 italic px-2 py-2">
                      No personnel assigned to this department yet.
                    </div>
                  ) : (
                    members.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl border border-[#CBD5E1]/80 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#0F172A] dark:text-slate-100 truncate">
                            {m.fullName}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {m.role} · {m.positionTitle || 'Responder'}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <AlertBadge level={m.deploymentStatus || 'Active Duty'} />
                          {perms.canUpdate && (
                            <button
                              type="button"
                              onClick={() => openReassign(m)}
                              className="tactile px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-[#F6F8FA] dark:bg-slate-800"
                            >
                              Reassign
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Department Modal */}
      <ModalShell
        open={deptModalOpen}
        onClose={() => setDeptModalOpen(false)}
        title={editingDept ? `Edit ${editingDept.code}` : 'Create new department'}
        subtitle="Define division code, operational mandate, and assign a Department Head."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveDept} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Code *</label>
              <input
                required
                disabled={Boolean(editingDept)}
                value={deptForm.code}
                onChange={(e) => setDeptForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="e.g. LOGS"
                className={FieldInputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Department Name *</label>
              <input
                required
                value={deptForm.name}
                onChange={(e) => setDeptForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Provincial Logistics & Fleet Department"
                className={FieldInputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Division Number</label>
              <input
                type="number"
                min={1}
                value={deptForm.divisionNumber}
                onChange={(e) =>
                  setDeptForm((f) => ({ ...f, divisionNumber: Number(e.target.value) || 1 }))
                }
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Assign Department Head</label>
              <select
                value={deptForm.headStaffId}
                onChange={(e) => setDeptForm((f) => ({ ...f, headStaffId: e.target.value }))}
                className={FieldInputClass}
              >
                <option value="">Keep / Unassigned</option>
                {state.staffMembers
                  .filter((s) => s.role !== 'Executive Director')
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.department} · {s.role})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Mandate &amp; Responsibility *</label>
            <textarea
              required
              rows={3}
              value={deptForm.responsibility}
              onChange={(e) => setDeptForm((f) => ({ ...f, responsibility: e.target.value }))}
              placeholder="Describe operational scope and core functions..."
              className={FieldTextareaClass}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDeptModalOpen(false)}
              className="tactile px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220]"
            >
              {editingDept ? 'Save department' : 'Create department'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Assign / Change Department Head Modal */}
      <ModalShell
        open={!!headModalDept}
        onClose={() => setHeadModalDept(null)}
        title={`Assign Department Head · ${headModalDept?.code || ''}`}
        subtitle="Promoting a new Department Head updates leadership immediately and transitions any previous Head in this unit to Department Staff."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAssignHeadSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Select Staff Member *</label>
            <select
              required
              value={selectedHeadStaffId}
              onChange={(e) => setSelectedHeadStaffId(e.target.value)}
              className={FieldInputClass}
            >
              {state.staffMembers
                .filter((s) => s.role !== 'Executive Director')
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} — {s.department} ({s.role})
                  </option>
                ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setHeadModalDept(null)}
              className="tactile px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220]"
            >
              Confirm Head assignment
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Reassign Staff Modal */}
      <ModalShell
        open={!!reassignTarget}
        onClose={() => setReassignTarget(null)}
        title={`Reassign ${reassignTarget?.fullName || 'staff'}`}
        subtitle="Move staff member between divisions and update their operational role tier."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveReassign} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Target Division *</label>
            <select
              value={nextDept}
              onChange={(e) => {
                const d = e.target.value as DepartmentId;
                setNextDept(d);
                if (d === 'EXEC') setNextRole('Executive Director');
                else if (nextRole === 'Executive Director') setNextRole('Department Staff');
              }}
              className={FieldInputClass}
            >
              {state.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  Div {d.divisionNumber} · {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Role Tier *</label>
            <select
              value={nextRole}
              onChange={(e) => {
                const r = e.target.value as StaffRole;
                setNextRole(r);
                if (r === 'Executive Director') setNextDept('EXEC');
                else if (nextDept === 'EXEC') setNextDept('DMAD');
              }}
              className={FieldInputClass}
            >
              <option value="Department Staff">Department Staff</option>
              <option value="Department Head">Department Head</option>
              <option value="Executive Director">Executive Director</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReassignTarget(null)}
              className="tactile px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220]"
            >
              Save assignment
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
};

// 23. PERSONNEL RECORDS MODULE (CAID HR: Head = Full, Staff = View & Update, EXEC = View Only)
export const PersonnelRecordsView: React.FC = () => {
  const { state, activeUser, saveStaffMember, deleteStaffMember, recordAudit, showToast } =
    useResilink();
  const perms = getModulePermissions(activeUser, 'personnel_records');
  const { filters, setFilters, matchesCommon } = useTableFilters('All');
  const [deptFilter, setDeptFilter] = useState<'ALL' | DepartmentId>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [viewing, setViewing] = useState<StaffMember | null>(null);
  const [deleting, setDeleting] = useState<StaffMember | null>(null);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    username: '',
    department: 'CAID' as DepartmentId,
    role: 'Department Staff' as StaffRole,
    positionTitle: '',
    contactPhone: '',
    shiftSchedule: 'Day Shift (08:00–17:00)',
    deploymentStatus: 'Active Duty' as NonNullable<StaffMember['deploymentStatus']>,
  });
  const [hrNA, setHrNA] = useState({
    positionTitle: false,
    contactPhone: false,
    email: false,
    shiftSchedule: false,
  });
  const [hrErrors, setHrErrors] = useState<{ contactPhone?: string; email?: string }>({});

  const filtered = useMemo(
    () =>
      state.staffMembers.filter((s) => {
        if (deptFilter !== 'ALL' && s.department !== deptFilter) return false;
        return matchesCommon(
          undefined,
          s.createdAt,
          [s.fullName, s.positionTitle, s.contactPhone, s.shiftSchedule, s.department, s.email],
          s.deploymentStatus || 'Active Duty'
        );
      }),
    [state.staffMembers, deptFilter, filters]
  );

  if (!perms.visible) {
    return (
      <RestrictedModuleFallback
        title="Personnel records"
        subtitle="CAID HR records, shift schedules, and field deployment statuses."
        requiredLabel="CAID & Executive Oversight"
        description="Personnel HR records are managed by the Executive Director and CAID (Head: Full Access; Staff: View & Update)."
      />
    );
  }

  const openCreate = () => {
    setEditing(null);
    setHrNA({ positionTitle: false, contactPhone: false, email: false, shiftSchedule: false });
    setHrErrors({});
    setForm({
      fullName: '',
      email: '',
      username: '',
      department: 'CAID',
      role: 'Department Staff',
      positionTitle: '',
      contactPhone: '',
      shiftSchedule: 'Day Shift (08:00–17:00)',
      deploymentStatus: 'Active Duty',
    });
    setModalOpen(true);
  };

  const openEdit = (s: StaffMember) => {
    setEditing(s);
    const phoneVal = s.contactPhone || '';
    const phoneNA = isNAValue(phoneVal);
    setHrNA({
      positionTitle: isNAValue(s.positionTitle),
      contactPhone: phoneNA,
      email: isNAValue(s.email),
      shiftSchedule: isNAValue(s.shiftSchedule),
    });
    setHrErrors({});
    setForm({
      fullName: s.fullName,
      email: s.email,
      username: s.username,
      department: s.department,
      role: s.role,
      positionTitle: s.positionTitle || '',
      contactPhone: phoneNA ? 'N/A' : sanitizePhoneDigits(phoneVal),
      shiftSchedule: s.shiftSchedule || 'Day Shift (08:00–17:00)',
      deploymentStatus: s.deploymentStatus || 'Active Duty',
    });
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editing && !perms.canUpdate) return;
    if (!editing && !perms.canAdd) return;
    if (!form.fullName.trim()) {
      showToast('Full name is required', 'error');
      return;
    }
    const nextErrors: { contactPhone?: string; email?: string } = {};
    if (!isValidNumericPhoneOrNA(form.contactPhone, hrNA.contactPhone, false)) {
      nextErrors.contactPhone = PHONE_VALIDATION_ERROR;
    }
    if (!isValidEmailOrNA(form.email, hrNA.email, false)) {
      nextErrors.email = EMAIL_VALIDATION_ERROR;
    }
    if (nextErrors.contactPhone || nextErrors.email) {
      setHrErrors(nextErrors);
      showToast('Please fix the highlighted contact fields before saving', 'error');
      return;
    }
    setHrErrors({});

    const normalizedPosition = hrNA.positionTitle ? 'N/A' : form.positionTitle.trim();
    const normalizedPhone = hrNA.contactPhone ? 'N/A' : form.contactPhone.trim();
    const normalizedEmail = hrNA.email ? 'N/A' : form.email.trim();
    const normalizedShift = hrNA.shiftSchedule ? 'N/A' : form.shiftSchedule.trim();

    if (editing) {
      saveStaffMember({
        id: editing.id,
        fullName: form.fullName.trim(),
        email: normalizedEmail,
        positionTitle: normalizedPosition,
        contactPhone: normalizedPhone,
        shiftSchedule: normalizedShift,
        deploymentStatus: form.deploymentStatus,
      });
    } else {
      const slug = form.fullName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '.')
        .replace(/^\.+|\.+$/g, '');
      saveStaffMember({
        fullName: form.fullName.trim(),
        username: form.username.trim() || `${slug}.${form.department.toLowerCase()}`,
        email: normalizedEmail,
        department: form.role === 'Executive Director' ? 'EXEC' : form.department,
        role: form.role,
        positionTitle: normalizedPosition,
        contactPhone: normalizedPhone,
        shiftSchedule: normalizedShift,
        deploymentStatus: form.deploymentStatus,
        enabled: true,
      });
    }
    setHrNA({ positionTitle: false, contactPhone: false, email: false, shiftSchedule: false });
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-personnel-records.csv',
      ['Name', 'Division', 'Role', 'Position', 'Phone', 'Email', 'Shift', 'Deployment Status'],
      filtered.map((s) => [
        s.fullName,
        s.department,
        s.role,
        s.positionTitle || '',
        s.contactPhone || '',
        s.email,
        s.shiftSchedule || '',
        s.deploymentStatus || 'Active Duty',
      ])
    );
    recordAudit({
      module: 'Personnel records',
      action: 'Exported CSV',
      recordTitle: 'resilink-personnel-records.csv',
      summary: `Exported ${filtered.length} HR personnel records.`,
    });
    showToast('Exported personnel records CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Personnel records"
        subtitle="CAID human resources profiles, responder shift schedules, and active field deployment statuses."
        addLabel="Add personnel record"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
      />

      {activeUser.department === 'CAID' && <DepartmentTasksBanner department="CAID" />}

      {(perms.viewOnly || !perms.canAdd || !perms.canDelete) && (
        <ReadOnlyNotice
          moduleName="Personnel records"
          role={activeUser.role}
          reason={perms.reason}
        />
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(['ALL', 'DMAD', 'EORMD', 'CAID', 'ISAD', 'EXEC'] as const).map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => setDeptFilter(code)}
            className={`tactile transition-all duration-200 ease-out nav-transition px-3 py-1.5 text-xs font-semibold rounded-lg border ${
              deptFilter === code
                ? 'bg-[#0B1220] text-[#F59E0B] border-[#0B1220] dark:bg-[#F59E0B] dark:text-[#0B1220]'
                : 'bg-[#F6F8FA] dark:bg-[#1E293B] text-slate-700 dark:text-slate-300 border-[#CBD5E1] dark:border-slate-700'
            }`}
          >
            {code === 'ALL' ? 'All divisions' : code}
          </button>
        ))}
      </div>

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Active Duty', 'Field Deployed', 'On Standby', 'On Leave']}
        statusLabel="All duty statuses"
        searchPlaceholder="Search personnel name, title, shift, phone..."
      />

      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Personnel name</th>
                <th className="px-4 py-3">Division</th>
                <th className="px-4 py-3">Position / Role</th>
                <th className="px-4 py-3">Contact &amp; Shift</th>
                <th className="px-4 py-3">Deployment status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-1.5">
                      <IdCard className="w-3.5 h-3.5 text-[#F59E0B]" />
                      {s.fullName}
                    </div>
                    <div className="text-[11px] text-slate-500">{s.email || '—'}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex px-2 py-0.5 text-[11px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                        s.department
                      )}`}
                    >
                      {s.department}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#0F172A] dark:text-slate-100">
                      {s.positionTitle || s.role}
                    </div>
                    <div className="text-[11px] text-slate-500">{s.role}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-mono text-[11px]">{s.contactPhone || '—'}</div>
                    <div className="text-[11px] text-slate-500">{s.shiftSchedule || 'Standard Shift'}</div>
                  </td>
                  <td className="px-4 py-3">
                    <AlertBadge level={s.deploymentStatus || 'Active Duty'} />
                  </td>
                  <td className="px-4 py-3">
                    <RowActions
                      canUpdate={perms.canUpdate}
                      canDelete={perms.canDelete}
                      onView={() => setViewing(s)}
                      onEdit={() => openEdit(s)}
                      onDelete={() => setDeleting(s)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Update personnel HR record' : 'Add personnel HR record'}
        subtitle="Maintains operational HR profiles, shift schedules, and deployment status (Security credentials remain managed by ISAD)."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Full name *</label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <NAFieldInput
              label="Position / Title"
              value={form.positionTitle}
              onChange={(next) => setForm((f) => ({ ...f, positionTitle: next }))}
              isNA={hrNA.positionTitle}
              onToggleNA={(checked) => setHrNA((n) => ({ ...n, positionTitle: checked }))}
              placeholder="e.g. Community Affairs Officer"
              labelClassName="text-xs font-semibold"
            />
          </div>

          {!editing && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Username handle</label>
                <input
                  value={form.username}
                  onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                  placeholder="auto-generated if blank"
                  className={FieldInputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Division</label>
                <select
                  value={form.department}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, department: e.target.value as DepartmentId }))
                  }
                  className={FieldInputClass}
                >
                  {state.departments
                    .filter((d) => d.id !== 'EXEC')
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Role tier</label>
                <select
                  value={form.role}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, role: e.target.value as StaffRole }))
                  }
                  className={FieldInputClass}
                >
                  <option value="Department Staff">Department Staff</option>
                  <option value="Department Head">Department Head</option>
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <NAFieldInput
              label="Contact phone"
              kind="tel"
              value={form.contactPhone}
              onChange={(next) => {
                setForm((f) => ({ ...f, contactPhone: next }));
                if (hrErrors.contactPhone) setHrErrors((errs) => ({ ...errs, contactPhone: undefined }));
              }}
              isNA={hrNA.contactPhone}
              onToggleNA={(checked) => {
                setHrNA((n) => ({ ...n, contactPhone: checked }));
                if (checked) setHrErrors((errs) => ({ ...errs, contactPhone: undefined }));
              }}
              placeholder="e.g. 09171234567"
              error={hrErrors.contactPhone}
              labelClassName="text-xs font-semibold"
            />
            <NAFieldInput
              label="Work email"
              kind="email"
              value={form.email}
              onChange={(next) => {
                setForm((f) => ({ ...f, email: next }));
                if (hrErrors.email) setHrErrors((errs) => ({ ...errs, email: undefined }));
              }}
              isNA={hrNA.email}
              onToggleNA={(checked) => {
                setHrNA((n) => ({ ...n, email: checked }));
                if (checked) setHrErrors((errs) => ({ ...errs, email: undefined }));
              }}
              placeholder="responder@batangas.gov.ph"
              error={hrErrors.email}
              labelClassName="text-xs font-semibold"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <NAFieldInput
              label="Shift schedule"
              value={form.shiftSchedule}
              onChange={(next) => setForm((f) => ({ ...f, shiftSchedule: next }))}
              isNA={hrNA.shiftSchedule}
              onToggleNA={(checked) => setHrNA((n) => ({ ...n, shiftSchedule: checked }))}
              labelClassName="text-xs font-semibold"
            />
            <div>
              <label className="block text-xs font-semibold mb-1">Deployment status</label>
              <select
                value={form.deploymentStatus}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    deploymentStatus: e.target.value as NonNullable<StaffMember['deploymentStatus']>,
                  }))
                }
                className={FieldInputClass}
              >
                <option value="Active Duty">Active Duty</option>
                <option value="Field Deployed">Field Deployed</option>
                <option value="On Standby">On Standby</option>
                <option value="On Leave">On Leave</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="tactile px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220]"
            >
              {editing ? 'Save HR record' : 'Add personnel'}
            </button>
          </div>
        </form>
      </ModalShell>

      <DetailViewModal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.fullName || 'Personnel profile'}
        fields={
          viewing
            ? [
                { label: 'Division', value: viewing.department },
                { label: 'Role tier', value: viewing.role },
                { label: 'Position title', value: viewing.positionTitle || '—' },
                { label: 'Deployment status', value: viewing.deploymentStatus || 'Active Duty' },
                { label: 'Shift schedule', value: viewing.shiftSchedule || '—' },
                { label: 'Contact phone', value: viewing.contactPhone || '—' },
                { label: 'Email', value: viewing.email || '—' },
              ]
            : []
        }
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteStaffMember(deleting.id)}
        itemName={deleting?.fullName || ''}
      />
    </div>
  );
};

// 24. STAFF DIRECTORY MODULE (CAID: Head = Full, Staff = View Only, EXEC = View Only)
export const StaffDirectoryView: React.FC = () => {
  const { state, activeUser, saveStaffMember, deleteStaffMember, recordAudit, showToast } =
    useResilink();
  const perms = getModulePermissions(activeUser, 'staff_directory');
  const { filters, setFilters, matchesCommon } = useTableFilters('All');
  const [deptFilter, setDeptFilter] = useState<'ALL' | DepartmentId>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [viewing, setViewing] = useState<StaffMember | null>(null);
  const [deleting, setDeleting] = useState<StaffMember | null>(null);

  const [form, setForm] = useState({
    fullName: '',
    department: 'CAID' as DepartmentId,
    role: 'Department Staff' as StaffRole,
    positionTitle: '',
    contactPhone: '',
    email: '',
    shiftSchedule: 'Day Shift (08:00–17:00)',
    deploymentStatus: 'Active Duty' as NonNullable<StaffMember['deploymentStatus']>,
  });
  const [dirNA, setDirNA] = useState({
    positionTitle: false,
    contactPhone: false,
    email: false,
  });
  const [dirErrors, setDirErrors] = useState<{ contactPhone?: string; email?: string }>({});

  const filtered = useMemo(
    () =>
      state.staffMembers.filter((s) => {
        if (deptFilter !== 'ALL' && s.department !== deptFilter) return false;
        return matchesCommon(
          undefined,
          s.createdAt,
          [s.fullName, s.positionTitle, s.contactPhone, s.email, s.department, s.role],
          s.deploymentStatus || 'Active Duty'
        );
      }),
    [state.staffMembers, deptFilter, filters]
  );

  if (!perms.visible) {
    return (
      <RestrictedModuleFallback
        title="Staff directory"
        subtitle="Inter-division contact roster of AGAPAY Batangas leadership and field responders."
        requiredLabel="CAID & Executive Oversight"
        description="The Staff directory is maintained by the Executive Director and CAID (Head: Full Access; Staff: View Only)."
      />
    );
  }

  const openCreate = () => {
    setEditing(null);
    setDirNA({ positionTitle: false, contactPhone: false, email: false });
    setDirErrors({});
    setForm({
      fullName: '',
      department: 'CAID',
      role: 'Department Staff',
      positionTitle: '',
      contactPhone: '',
      email: '',
      shiftSchedule: 'Day Shift (08:00–17:00)',
      deploymentStatus: 'Active Duty',
    });
    setModalOpen(true);
  };

  const openEdit = (s: StaffMember) => {
    setEditing(s);
    const phoneVal = s.contactPhone || '';
    const phoneNA = isNAValue(phoneVal);
    setDirNA({
      positionTitle: isNAValue(s.positionTitle),
      contactPhone: phoneNA,
      email: isNAValue(s.email),
    });
    setDirErrors({});
    setForm({
      fullName: s.fullName,
      department: s.department,
      role: s.role,
      positionTitle: s.positionTitle || '',
      contactPhone: phoneNA ? 'N/A' : sanitizePhoneDigits(phoneVal),
      email: s.email,
      shiftSchedule: s.shiftSchedule || 'Day Shift (08:00–17:00)',
      deploymentStatus: s.deploymentStatus || 'Active Duty',
    });
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if ((editing && !perms.canUpdate) || (!editing && !perms.canAdd)) return;
    if (!form.fullName.trim()) {
      showToast('Full name is required', 'error');
      return;
    }
    const nextErrors: { contactPhone?: string; email?: string } = {};
    if (!isValidNumericPhoneOrNA(form.contactPhone, dirNA.contactPhone, false)) {
      nextErrors.contactPhone = PHONE_VALIDATION_ERROR;
    }
    if (!isValidEmailOrNA(form.email, dirNA.email, false)) {
      nextErrors.email = EMAIL_VALIDATION_ERROR;
    }
    if (nextErrors.contactPhone || nextErrors.email) {
      setDirErrors(nextErrors);
      showToast('Please fix the highlighted contact fields before saving', 'error');
      return;
    }
    setDirErrors({});
    saveStaffMember({
      id: editing?.id,
      fullName: form.fullName.trim(),
      department: form.role === 'Executive Director' ? 'EXEC' : form.department,
      role: form.role,
      positionTitle: dirNA.positionTitle ? 'N/A' : form.positionTitle.trim(),
      contactPhone: dirNA.contactPhone ? 'N/A' : form.contactPhone.trim(),
      email: dirNA.email ? 'N/A' : form.email.trim(),
      shiftSchedule: form.shiftSchedule.trim(),
      deploymentStatus: form.deploymentStatus,
      enabled: editing?.enabled ?? true,
    });
    setDirNA({ positionTitle: false, contactPhone: false, email: false });
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-staff-directory.csv',
      ['Full Name', 'Division', 'Role Tier', 'Position', 'Phone', 'Email', 'Deployment Status'],
      filtered.map((s) => [
        s.fullName,
        s.department,
        s.role,
        s.positionTitle || '',
        s.contactPhone || '',
        s.email,
        s.deploymentStatus || 'Active Duty',
      ])
    );
    recordAudit({
      module: 'Staff directory',
      action: 'Exported CSV',
      recordTitle: 'resilink-staff-directory.csv',
      summary: `Exported ${filtered.length} staff directory contacts.`,
    });
    showToast('Exported staff directory CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Staff directory"
        subtitle="Inter-division contact roster of AGAPAY Batangas leadership, division heads, and field units."
        addLabel="Add directory entry"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
      />

      {activeUser.department === 'CAID' && <DepartmentTasksBanner department="CAID" />}

      {perms.viewOnly && (
        <ReadOnlyNotice
          moduleName="Staff directory"
          role={activeUser.role}
          reason={perms.reason}
        />
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(['ALL', 'DMAD', 'EORMD', 'CAID', 'ISAD', 'EXEC'] as const).map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => setDeptFilter(code)}
            className={`tactile transition-all duration-200 ease-out nav-transition px-3 py-1.5 text-xs font-semibold rounded-lg border ${
              deptFilter === code
                ? 'bg-[#0B1220] text-[#F59E0B] border-[#0B1220] dark:bg-[#F59E0B] dark:text-[#0B1220]'
                : 'bg-[#F6F8FA] dark:bg-[#1E293B] text-slate-700 dark:text-slate-300 border-[#CBD5E1] dark:border-slate-700'
            }`}
          >
            {code === 'ALL' ? 'All divisions' : code}
          </button>
        ))}
      </div>

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Active Duty', 'Field Deployed', 'On Standby', 'On Leave']}
        statusLabel="All duty statuses"
        searchPlaceholder="Search name, phone, email, division..."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((s) => (
          <div
            key={s.id}
            className="tactile rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4 flex flex-col justify-between gap-3"
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                        s.department
                      )}`}
                    >
                      {s.department}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500">
                      {getRoleShortLabel(s.role)}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100 mt-1 truncate">
                    {s.fullName}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                    {s.positionTitle || s.role}
                  </p>
                </div>
                <AlertBadge level={s.deploymentStatus || 'Active Duty'} />
              </div>

              <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300 pt-1 border-t border-[#CBD5E1]/70 dark:border-slate-700/70">
                <div className="flex items-center gap-2 font-mono">
                  <Phone className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                  <span>{s.contactPhone || 'No radio/mobile listed'}</span>
                </div>
                <div className="flex items-center gap-2 truncate">
                  <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{s.email || '—'}</span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{s.shiftSchedule || 'Standard Shift'}</span>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-[#CBD5E1]/60 dark:border-slate-700/60 flex items-center justify-between">
              <span className="text-[11px] font-mono text-slate-500">@{s.username}</span>
              <RowActions
                canUpdate={perms.canUpdate}
                canDelete={perms.canDelete}
                onView={() => setViewing(s)}
                onEdit={() => openEdit(s)}
                onDelete={() => setDeleting(s)}
              />
            </div>
          </div>
        ))}
      </div>

      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit directory entry' : 'Add directory entry'}
        subtitle="Update official contact details for the Batangas AGAPAY Staff Directory."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Full name *</label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <NAFieldInput
              label="Position title"
              value={form.positionTitle}
              onChange={(next) => setForm((f) => ({ ...f, positionTitle: next }))}
              isNA={dirNA.positionTitle}
              onToggleNA={(checked) => setDirNA((n) => ({ ...n, positionTitle: checked }))}
              labelClassName="text-xs font-semibold"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Division</label>
              <select
                value={form.department}
                onChange={(e) =>
                  setForm((f) => ({ ...f, department: e.target.value as DepartmentId }))
                }
                className={FieldInputClass}
              >
                {state.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Deployment status</label>
              <select
                value={form.deploymentStatus}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    deploymentStatus: e.target.value as NonNullable<StaffMember['deploymentStatus']>,
                  }))
                }
                className={FieldInputClass}
              >
                <option value="Active Duty">Active Duty</option>
                <option value="Field Deployed">Field Deployed</option>
                <option value="On Standby">On Standby</option>
                <option value="On Leave">On Leave</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <NAFieldInput
              label="Contact phone"
              kind="tel"
              value={form.contactPhone}
              onChange={(next) => {
                setForm((f) => ({ ...f, contactPhone: next }));
                if (dirErrors.contactPhone) {
                  setDirErrors((errs) => ({ ...errs, contactPhone: undefined }));
                }
              }}
              isNA={dirNA.contactPhone}
              onToggleNA={(checked) => {
                setDirNA((n) => ({ ...n, contactPhone: checked }));
                if (checked) setDirErrors((errs) => ({ ...errs, contactPhone: undefined }));
              }}
              placeholder="e.g. 09171234567"
              error={dirErrors.contactPhone}
              labelClassName="text-xs font-semibold"
            />
            <NAFieldInput
              label="Email"
              kind="email"
              value={form.email}
              onChange={(next) => {
                setForm((f) => ({ ...f, email: next }));
                if (dirErrors.email) setDirErrors((errs) => ({ ...errs, email: undefined }));
              }}
              isNA={dirNA.email}
              onToggleNA={(checked) => {
                setDirNA((n) => ({ ...n, email: checked }));
                if (checked) setDirErrors((errs) => ({ ...errs, email: undefined }));
              }}
              placeholder="responder@batangas.gov.ph"
              error={dirErrors.email}
              labelClassName="text-xs font-semibold"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="tactile px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220]"
            >
              Save contact
            </button>
          </div>
        </form>
      </ModalShell>

      <DetailViewModal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.fullName || 'Staff contact'}
        fields={
          viewing
            ? [
                { label: 'Division', value: viewing.department },
                { label: 'Role tier', value: viewing.role },
                { label: 'Position title', value: viewing.positionTitle || '—' },
                { label: 'Contact phone', value: viewing.contactPhone || '—' },
                { label: 'Email', value: viewing.email || '—' },
                { label: 'Shift schedule', value: viewing.shiftSchedule || '—' },
                { label: 'Deployment status', value: viewing.deploymentStatus || 'Active Duty' },
              ]
            : []
        }
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteStaffMember(deleting.id)}
        itemName={deleting?.fullName || ''}
      />
    </div>
  );
};

// 25. SYSTEM MONITORING / ACTIVITY LOG MODULE (ISAD: Head = Full, Staff = View Only, EXEC = View Only)
export const ActivityLogView: React.FC = () => {
  const { state, activeUser, recordAudit, showToast } = useResilink();
  const perms = getModulePermissions(activeUser, 'activity_log');
  const { filters, setFilters, matchesCommon } = useTableFilters('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      state.activityLogs.filter((l) =>
        matchesCommon(
          undefined,
          l.timestamp,
          [l.actorName, l.department, l.module, l.action, l.recordTitle, l.summary],
          l.action
        )
      ),
    [state.activityLogs, filters]
  );

  if (!perms.visible) {
    return (
      <RestrictedModuleFallback
        title="System monitoring"
        subtitle="Chronological organizational audit log across all 5 divisions."
        requiredLabel="ISAD & Executive Oversight"
        description="System monitoring logs are accessible only to ISAD personnel and the Executive Director."
      />
    );
  }

  const handleExport = () => {
    downloadCsvFile(
      'resilink-system-monitoring-log.csv',
      ['Timestamp', 'Division', 'Actor', 'Role', 'Module', 'Action', 'Record', 'Summary'],
      filtered.map((l) => [
        l.timestamp,
        l.department || '',
        l.actorName,
        l.actorRole,
        l.module,
        l.action,
        l.recordTitle,
        l.summary,
      ])
    );
    recordAudit({
      module: 'System monitoring',
      action: 'Exported CSV',
      recordTitle: 'resilink-system-monitoring-log.csv',
      summary: `Exported ${filtered.length} audit trail entries.`,
    });
    showToast('Exported system monitoring log CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="System monitoring"
        subtitle="Chronological audit trail of sign-ins, approvals, verifications, task assignments, CSV exports, and record diffs."
        canAdd={false}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onExportCsv={handleExport}
      />

      {activeUser.department === 'ISAD' && <DepartmentTasksBanner department="ISAD" />}

      {perms.viewOnly && (
        <ReadOnlyNotice
          moduleName="System monitoring"
          role={activeUser.role}
          reason={perms.reason}
        />
      )}

      <WorkflowGuideBanner
        title="Immutable operational audit trail"
        steps={[
          'Filter by action type, date range, or search by division, staff member, module, or record title.',
          'Click Previous / current on any entry to inspect before/after JSON snapshots.',
        ]}
        whereItGoes="Automatically updated on every write operation, approval, verification, task assignment, and CSV download."
      />

      {/* Departmental Activity & Pending Approvals Tracker */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {state.departments
          .filter((d) => d.id !== 'EXEC')
          .map((dept) => {
            const deptLogs = state.activityLogs.filter((l) => l.department === dept.id).length;
            const pendingExec = state.executiveRequests.filter(
              (r) => r.department === dept.id && r.status === 'Pending Executive Review'
            ).length;
            const pendingDeptItems =
              dept.id === 'DMAD'
                ? state.incidents.filter(
                    (i) =>
                      (i.intakeStatus ?? (i.verifiedByStaff ? 'Approved' : 'Pending')) === 'Pending'
                  ).length
                : dept.id === 'EORMD'
                ? state.reliefDistributions.filter(
                    (d) => d.approvalStatus === 'Pending Head Approval'
                  ).length
                : dept.id === 'CAID'
                ? state.registrations.filter((r) => r.reviewStatus === 'Pending').length +
                  state.publicAlerts.filter((a) => a.approvalStatus === 'Pending Head Review').length
                : state.notifications.filter(
                    (n) =>
                      n.status === 'Unread' &&
                      (n.targetDepartment === 'ISAD' || n.targetDepartment === 'ORG-WIDE')
                  ).length;

            return (
              <div
                key={dept.id}
                className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                      dept.id
                    )}`}
                  >
                    {dept.code}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                    {deptLogs} audit events
                  </span>
                </div>
                <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100 truncate">
                  {dept.name}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                  <span>Pending approvals: {pendingDeptItems}</span>
                  {pendingExec > 0 && (
                    <span className="font-bold text-amber-800 dark:text-amber-300">
                      {pendingExec} exec review
                    </span>
                  )}
                </div>
              </div>
            );
          })}
      </div>

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={[
          'Created',
          'Updated',
          'Deleted',
          'Approved',
          'Rejected',
          'Returned for Revision',
          'Verified',
          'Dispatched',
          'Task Assigned',
          'Generated Report',
          'Exported CSV',
          'Signed In',
          'Signed Out',
        ]}
        statusLabel="All actions"
        searchPlaceholder="Search actor, division, module, record..."
      />

      <div className="space-y-2.5">
        {filtered.map((log) => {
          const hasDiff = Boolean(log.previousValues || log.currentValues);
          const isOpen = expandedId === log.id;
          return (
            <div
              key={log.id}
              className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {log.department && (
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                          log.department
                        )}`}
                      >
                        {log.department}
                      </span>
                    )}
                    <span className="font-bold text-[#0F172A] dark:text-slate-100">
                      {log.actorName}
                    </span>
                    <span className="text-slate-500">({log.actorRole})</span>
                    <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[11px] font-semibold">
                      {log.action}
                    </span>
                    <span className="text-slate-500">· {log.module}</span>
                  </div>
                  <div className="text-xs font-semibold text-[#0F172A] dark:text-slate-200 flex items-center gap-1.5">
                    {(log.action === 'Approved' || log.action === 'Verified') && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    )}
                    <span>{log.recordTitle}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{log.summary}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {formatShortDateTime(log.timestamp)}
                  </span>
                  {hasDiff && (
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : log.id)}
                      className="tactile inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
                    >
                      <Eye className="w-3 h-3" />
                      {isOpen ? 'Hide diff' : 'Previous / current'}
                      {isOpen ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              {isOpen && hasDiff && (
                <div className="mt-3 pt-3 border-t border-[#CBD5E1] dark:border-slate-700 grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] font-mono">
                  <div className="rounded-lg bg-white dark:bg-slate-900/70 border border-[#CBD5E1] dark:border-slate-700 p-3">
                    <div className="font-bold text-slate-500 mb-1">Previous values</div>
                    <pre className="whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                      {log.previousValues ? JSON.stringify(log.previousValues, null, 2) : '— (New record)'}
                    </pre>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-slate-900/70 border border-[#CBD5E1] dark:border-slate-700 p-3">
                    <div className="font-bold text-[#D97706] dark:text-[#F59E0B] mb-1">
                      Current values
                    </div>
                    <pre className="whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                      {log.currentValues ? JSON.stringify(log.currentValues, null, 2) : '— (Deleted)'}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

// 26. SETTINGS & MY ACCOUNT & SECURITY MODULE
export const SettingsView: React.FC = () => {
  const {
    state,
    activeUser,
    setTheme,
    triggerWelcomeAnimation,
    resetDemoData,
    updateOwnProfile,
    changeOwnPassword,
    updateOwnSecurityPrefs,
    showToast,
  } = useResilink();
  const [confirmReset, setConfirmReset] = useState(false);

  const initialProfilePhone = activeUser.contactPhone || '';
  const initialProfilePhoneNA = isNAValue(initialProfilePhone);

  const [profileForm, setProfileForm] = useState({
    fullName: activeUser.fullName,
    email: activeUser.email,
    contactPhone: initialProfilePhoneNA ? 'N/A' : sanitizePhoneDigits(initialProfilePhone),
    positionTitle: activeUser.positionTitle || '',
    shiftSchedule: activeUser.shiftSchedule || 'Standard Shift (08:00–17:00)',
    deploymentStatus: activeUser.deploymentStatus || 'Active Duty',
  });
  const [profileNA, setProfileNA] = useState({
    email: isNAValue(activeUser.email),
    contactPhone: initialProfilePhoneNA,
    positionTitle: isNAValue(activeUser.positionTitle),
    shiftSchedule: isNAValue(activeUser.shiftSchedule),
  });
  const [profileErrors, setProfileErrors] = useState<{ email?: string; contactPhone?: string }>({});

  React.useEffect(() => {
    const phoneVal = activeUser.contactPhone || '';
    const phoneNA = isNAValue(phoneVal);
    setProfileForm({
      fullName: activeUser.fullName,
      email: activeUser.email,
      contactPhone: phoneNA ? 'N/A' : sanitizePhoneDigits(phoneVal),
      positionTitle: activeUser.positionTitle || '',
      shiftSchedule: activeUser.shiftSchedule || 'Standard Shift (08:00–17:00)',
      deploymentStatus: activeUser.deploymentStatus || 'Active Duty',
    });
    setProfileNA({
      email: isNAValue(activeUser.email),
      contactPhone: phoneNA,
      positionTitle: isNAValue(activeUser.positionTitle),
      shiftSchedule: isNAValue(activeUser.shiftSchedule),
    });
    setProfileErrors({});
  }, [activeUser]);

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showPw, setShowPw] = useState(false);

  const securityPrefs = activeUser.securityPrefs || {
    twoFactorEnabled: false,
    sessionTimeoutMinutes: 30,
    loginAlerts: true,
    lastPasswordChangedAt: activeUser.createdAt,
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: { email?: string; contactPhone?: string } = {};
    if (!isValidEmailOrNA(profileForm.email, profileNA.email, false)) {
      nextErrors.email = EMAIL_VALIDATION_ERROR;
    }
    if (!isValidNumericPhoneOrNA(profileForm.contactPhone, profileNA.contactPhone, false)) {
      nextErrors.contactPhone = PHONE_VALIDATION_ERROR;
    }
    if (nextErrors.email || nextErrors.contactPhone) {
      setProfileErrors(nextErrors);
      showToast('Please fix the highlighted profile fields before saving', 'error');
      return;
    }
    setProfileErrors({});
    updateOwnProfile({
      ...profileForm,
      email: profileNA.email ? 'N/A' : profileForm.email.trim(),
      contactPhone: profileNA.contactPhone ? 'N/A' : profileForm.contactPhone.trim(),
      positionTitle: profileNA.positionTitle ? 'N/A' : profileForm.positionTitle.trim(),
      shiftSchedule: profileNA.shiftSchedule ? 'N/A' : profileForm.shiftSchedule.trim(),
    });
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      showToast('New password and confirmation do not match', 'error');
      return;
    }
    const res = changeOwnPassword(pwForm.currentPassword, pwForm.newPassword);
    if (res.ok) {
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100">
          Settings &amp; My Account
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Manage your personal profile, passcode, account security preferences, and workspace theme.
        </p>
      </div>

      {/* My Account & Security Panel (Available for All Logged-In Users) */}
      <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#CBD5E1] dark:border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0B1220] text-[#F59E0B] font-bold text-sm flex items-center justify-center shrink-0">
              {activeUser.fullName
                .split(' ')
                .map((p) => p[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-2">
                My Account &amp; Security
                <span
                  className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                    activeUser.department
                  )}`}
                >
                  {activeUser.department} · {getRoleShortLabel(activeUser.role)}
                </span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                @{activeUser.username} · {activeUser.role}
              </p>
            </div>
          </div>
          {securityPrefs.lastPasswordChangedAt && (
            <span className="text-[11px] font-mono text-slate-500">
              Passcode updated: {formatShortDateTime(securityPrefs.lastPasswordChangedAt)}
            </span>
          )}
        </div>

        {/* Personal Profile Editor */}
        <form onSubmit={handleSaveProfile} className="space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Personal Profile
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Full name *</label>
              <input
                required
                value={profileForm.fullName}
                onChange={(e) => setProfileForm((f) => ({ ...f, fullName: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <NAFieldInput
              label="Work email"
              kind="email"
              value={profileForm.email}
              onChange={(next) => {
                setProfileForm((f) => ({ ...f, email: next }));
                if (profileErrors.email) setProfileErrors((errs) => ({ ...errs, email: undefined }));
              }}
              isNA={profileNA.email}
              onToggleNA={(checked) => {
                setProfileNA((n) => ({ ...n, email: checked }));
                if (checked) setProfileErrors((errs) => ({ ...errs, email: undefined }));
              }}
              error={profileErrors.email}
              labelClassName="text-xs font-semibold"
            />
            <NAFieldInput
              label="Contact phone"
              kind="tel"
              value={profileForm.contactPhone}
              onChange={(next) => {
                setProfileForm((f) => ({ ...f, contactPhone: next }));
                if (profileErrors.contactPhone) {
                  setProfileErrors((errs) => ({ ...errs, contactPhone: undefined }));
                }
              }}
              isNA={profileNA.contactPhone}
              onToggleNA={(checked) => {
                setProfileNA((n) => ({ ...n, contactPhone: checked }));
                if (checked) setProfileErrors((errs) => ({ ...errs, contactPhone: undefined }));
              }}
              placeholder="e.g. 09171234567"
              error={profileErrors.contactPhone}
              labelClassName="text-xs font-semibold"
            />
            <NAFieldInput
              label="Position title"
              value={profileForm.positionTitle}
              onChange={(next) => setProfileForm((f) => ({ ...f, positionTitle: next }))}
              isNA={profileNA.positionTitle}
              onToggleNA={(checked) => setProfileNA((n) => ({ ...n, positionTitle: checked }))}
              labelClassName="text-xs font-semibold"
            />
            <NAFieldInput
              label="Shift schedule"
              value={profileForm.shiftSchedule}
              onChange={(next) => setProfileForm((f) => ({ ...f, shiftSchedule: next }))}
              isNA={profileNA.shiftSchedule}
              onToggleNA={(checked) => setProfileNA((n) => ({ ...n, shiftSchedule: checked }))}
              labelClassName="text-xs font-semibold"
            />
            <div>
              <label className="block text-xs font-semibold mb-1">Duty status</label>
              <select
                value={profileForm.deploymentStatus}
                onChange={(e) =>
                  setProfileForm((f) => ({
                    ...f,
                    deploymentStatus: e.target.value as NonNullable<StaffMember['deploymentStatus']>,
                  }))
                }
                className={FieldInputClass}
              >
                <option value="Active Duty">Active Duty</option>
                <option value="Field Deployed">Field Deployed</option>
                <option value="On Standby">On Standby</option>
                <option value="On Leave">On Leave</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="tactile inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220]"
            >
              <Save className="w-3.5 h-3.5" />
              Save profile
            </button>
          </div>
        </form>

        {/* Change Password / Passcode */}
        <form
          onSubmit={handleChangePassword}
          className="pt-4 border-t border-[#CBD5E1] dark:border-slate-700 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Change Password / Passcode
            </div>
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              className="text-[11px] font-semibold text-slate-500 hover:text-[#0F172A] dark:hover:text-white inline-flex items-center gap-1"
            >
              {showPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showPw ? 'Hide' : 'Show'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Current passcode *</label>
              <input
                required
                type={showPw ? 'text' : 'password'}
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm((f) => ({ ...f, currentPassword: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">New passcode (min 6 chars) *</label>
              <input
                required
                minLength={6}
                type={showPw ? 'text' : 'password'}
                value={pwForm.newPassword}
                onChange={(e) => setPwForm((f) => ({ ...f, newPassword: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Confirm new passcode *</label>
              <input
                required
                minLength={6}
                type={showPw ? 'text' : 'password'}
                value={pwForm.confirmPassword}
                onChange={(e) => setPwForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="tactile inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Update passcode
            </button>
          </div>
        </form>

        {/* Account Security Settings */}
        <div className="pt-4 border-t border-[#CBD5E1] dark:border-slate-700 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Account Security Preferences
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="flex items-start justify-between gap-3 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3 cursor-pointer">
              <div>
                <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                  Two-step verification
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Require secondary verification on unrecognized devices
                </div>
              </div>
              <input
                type="checkbox"
                checked={securityPrefs.twoFactorEnabled}
                onChange={(e) =>
                  updateOwnSecurityPrefs({ twoFactorEnabled: e.target.checked })
                }
                className="mt-0.5 accent-[#F59E0B] w-4 h-4 shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-3 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3 cursor-pointer">
              <div>
                <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                  Sign-in alerts
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Notify account owner when a new command session begins
                </div>
              </div>
              <input
                type="checkbox"
                checked={securityPrefs.loginAlerts}
                onChange={(e) =>
                  updateOwnSecurityPrefs({ loginAlerts: e.target.checked })
                }
                className="mt-0.5 accent-[#F59E0B] w-4 h-4 shrink-0"
              />
            </label>

            <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3">
              <label className="block text-xs font-bold text-[#0F172A] dark:text-slate-100 mb-1">
                Session idle timeout
              </label>
              <select
                value={securityPrefs.sessionTimeoutMinutes}
                onChange={(e) =>
                  updateOwnSecurityPrefs({
                    sessionTimeoutMinutes: Number(e.target.value),
                  })
                }
                className={FieldInputClass}
              >
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={60}>60 minutes</option>
                <option value={120}>120 minutes</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Appearance Theme Selector */}
      <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
            Workspace appearance
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Switch between Low-Glare Light Mode (#E5E9EF canvas) and Night Operations Dark Mode (#0F172A canvas).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`tactile text-left rounded-xl border p-4 space-y-2 ${
              state.theme === 'light'
                ? 'border-[#F59E0B] bg-white ring-2 ring-[#F59E0B]/40'
                : 'border-[#CBD5E1] dark:border-slate-700 bg-white/60 dark:bg-slate-900/50'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-slate-100">
                <Sun className="w-4 h-4 text-[#F59E0B]" /> Light mode
              </span>
              {state.theme === 'light' && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#F59E0B] text-[#0B1220]">
                  Active
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Cool-stone canvas (#E5E9EF) with mist-ivory cards (#F6F8FA) for daytime command centers.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`tactile text-left rounded-xl border p-4 space-y-2 ${
              state.theme === 'dark'
                ? 'border-[#F59E0B] bg-slate-900 ring-2 ring-[#F59E0B]/40'
                : 'border-[#CBD5E1] dark:border-slate-700 bg-white/60 dark:bg-slate-900/50'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-slate-100">
                <Moon className="w-4 h-4 text-[#F59E0B]" /> Dark mode
              </span>
              {state.theme === 'dark' && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#F59E0B] text-[#0B1220]">
                  Active
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Midnight slate canvas (#0F172A) with elevated slate cards (#1E293B) for night shift operations.
            </p>
          </button>
        </div>
      </div>

      {/* Welcome Animation Replay */}
      <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
            AGAPAY Welcome Emblem Animation
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Replay the AGAPAY Response Workspace greeting emblem overlay.
          </p>
        </div>
        <button
          type="button"
          onClick={triggerWelcomeAnimation}
          className="tactile inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220]"
        >
          <Sparkles className="w-4 h-4" />
          Replay animation
        </button>
      </div>

      {/* Reset Demo Data */}
      <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
            Restore initial Batangas dataset
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Resets local browser storage back to the pre-populated Batangas provincial demonstration records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConfirmReset(true)}
          className="tactile inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-[#E11D48]/40 text-[#E11D48] bg-white dark:bg-slate-800"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset workspace data
        </button>
      </div>

      <ModalShell
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Restore initial dataset?"
        subtitle="Any newly created test records in this browser will be replaced with the default Batangas records."
        maxWidthClass="max-w-md"
      >
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmReset(false)}
            className="tactile px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              resetDemoData();
              setConfirmReset(false);
            }}
            className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#E11D48] text-white"
          >
            Confirm reset
          </button>
        </div>
      </ModalShell>
    </div>
  );
};
