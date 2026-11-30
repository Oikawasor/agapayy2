import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  Lock,
  Mail,
  MapPin,
  Maximize2,
  Megaphone,
  Pencil,
  Phone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { formatShortDateTime, isPublicApp, useResilink } from '../context/ResilinkContext';
import {
  AlertLevel,
  DepartmentId,
  DisasterIncident,
  FloodStation,
  IncidentCategory,
  IncidentStatus,
  Municipality,
} from '../types/resilink';
import {
  MUNICIPALITY_COORDS,
  MapLayerChip,
  MapPinPicker,
  SituationLeafletMap,
  UnifiedMapPoint,
  useUnifiedMapPoints,
} from '../components/LeafletMap';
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
import { DepartmentTasksBanner } from '../components/DepartmentTasksBanner';
import { ApprovalInspectionModal } from '../components/ApprovalInspectionModal';
import { DeletedIncidentsBackupModal } from '../components/DeletedIncidentsBackupModal';
import { NAFieldInput, NATextareaField, isNAValue } from '../components/ValidatedFormFields';
import {
  canViewReporterDetails,
  getDepartmentBadgeLightClasses,
  getModulePermissions,
  isPendingIntakeIncident,
  sortIncidentsPendingNewestFirst,
} from '../utils/permissions';
import { downloadCsvFile } from '../utils/csvExport';

const LAYER_CHIPS: MapLayerChip[] = [
  'All',
  'Posts',
  'Alerts',
  'Incidents',
  'Floods',
  'Fire',
  'Earthquake',
  'Roads',
  'Centers',
  'Hotlines',
];

function filterMapPoints(points: UnifiedMapPoint[], chip: MapLayerChip): UnifiedMapPoint[] {
  if (chip === 'All') return points;
  return points.filter((p) => p.chipCategory === chip || p.secondaryCategory === chip);
}

// 1. OVERVIEW MODULE
export const OverviewView: React.FC = () => {
  const {
    state,
    activeUser,
    setActiveModule,
    showToast,
    lastSyncedAt,
  } = useResilink();
  const [mapScope, setMapScope] = useState<'incidents_shelters' | 'all'>('incidents_shelters');
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const greetingName = activeUser.fullName.startsWith('Engr.')
    ? activeUser.fullName.split(' ').slice(0, 2).join(' ')
    : activeUser.fullName.split(' ')[0] || 'DAVE';
  const overviewPerms = getModulePermissions(activeUser, 'overview');
  const canMonitorDepts = getModulePermissions(activeUser, 'department_monitoring').visible;

  const allPoints = useUnifiedMapPoints({ includePendingIncidents: true });
  const incidentPoints = useMemo(
    () => allPoints.filter((p) => p.chipCategory === 'Incidents'),
    [allPoints]
  );
  const shelterPoints = useMemo(
    () => allPoints.filter((p) => p.chipCategory === 'Centers'),
    [allPoints]
  );
  const overviewMapPoints = useMemo(
    () =>
      mapScope === 'incidents_shelters'
        ? allPoints.filter((p) => p.chipCategory === 'Incidents' || p.chipCategory === 'Centers')
        : allPoints,
    [allPoints, mapScope]
  );

  const navigateIfAllowed = (mod: Parameters<typeof setActiveModule>[0]) => {
    if (getModulePermissions(activeUser, mod).visible) {
      setActiveModule(mod);
    } else {
      showToast('Module restricted to its assigned division', 'info');
    }
  };

  // Live Command KPIs
  const nonRejectedIncidents = state.incidents.filter(
    (i) =>
      i.intakeStatus !== 'Rejected' &&
      i.status !== 'Rejected' &&
      i.intakeStage !== 'Rejected Intake'
  );
  const pendingIntakeIncidents = nonRejectedIncidents.filter((i) => isPendingIntakeIncident(i));
  const verifiedActiveIncidents = nonRejectedIncidents.filter(
    (i) => !isPendingIntakeIncident(i) && i.status !== 'Resolved'
  );
  const activeIncidentsTotal = verifiedActiveIncidents.length + pendingIntakeIncidents.length;

  const dmadApprovedAwaitingExec = nonRejectedIncidents.filter(
    (i) => !isPendingIntakeIncident(i) && !i.executiveSignedOff
  ).length;
  const pendingExecRequests = state.executiveRequests.filter(
    (r) => r.status === 'Pending Executive Review'
  ).length;
  const execPendingCount = pendingExecRequests + dmadApprovedAwaitingExec;

  const headPendingCount =
    pendingIntakeIncidents.length +
    state.reliefDistributions.filter((d) => d.approvalStatus === 'Pending Head Approval').length +
    state.publicAlerts.filter((a) => a.approvalStatus === 'Pending Head Review').length +
    state.communityUpdates.filter((p) => p.approvalStatus === 'Pending Head Review').length +
    state.registrations.filter((r) => r.reviewStatus === 'Pending').length +
    state.generatedReports.filter((r) => r.approvalStatus === 'Pending Approval').length +
    state.departmentTasks.filter((t) => t.status === 'Awaiting Head Verification').length;

  const pendingApprovalsTotal = execPendingCount + headPendingCount;

  const openCentersCount = state.evacuationCenters.filter((c) => c.status === 'Open').length;
  const availableSpacesCount = state.evacuationCenters
    .filter((c) => c.status !== 'Closed')
    .reduce((acc, c) => acc + Math.max(0, c.capacity - c.checkedIn), 0);

  const publishedAdvisories = state.publicAlerts.filter((a) => a.publishToPublicDashboard);
  const severeOrWarnAdvisories = publishedAdvisories.filter(
    (a) => a.alertLevel === 'Severe' || a.alertLevel === 'Warning'
  ).length;

  // Provincial Alert Posture
  const hasSevere =
    verifiedActiveIncidents.some((i) => i.alertLevel === 'Severe') ||
    pendingIntakeIncidents.some((i) => i.alertLevel === 'Severe') ||
    state.floodStations.some((f) => f.alertLevel === 'Severe') ||
    publishedAdvisories.some((a) => a.alertLevel === 'Severe');
  const hasWarning =
    verifiedActiveIncidents.some((i) => i.alertLevel === 'Warning') ||
    pendingIntakeIncidents.some((i) => i.alertLevel === 'Warning') ||
    state.floodStations.some((f) => f.alertLevel === 'Warning') ||
    publishedAdvisories.some((a) => a.alertLevel === 'Warning');
  const hasWatch =
    verifiedActiveIncidents.some((i) => i.alertLevel === 'Watch') ||
    pendingIntakeIncidents.some((i) => i.alertLevel === 'Watch') ||
    state.floodStations.some((f) => f.alertLevel === 'Watch') ||
    publishedAdvisories.some((a) => a.alertLevel === 'Watch');

  const alertPosture = hasSevere
    ? {
        label: 'Severe Alert Posture',
        classes: 'border-[#E11D48]/50 bg-[#E11D48]/20 text-rose-200',
        icon: <ShieldAlert className="w-3.5 h-3.5 text-rose-300 shrink-0" />,
      }
    : hasWarning
    ? {
        label: 'Warning Posture',
        classes: 'border-orange-500/50 bg-orange-500/20 text-orange-200',
        icon: <AlertTriangle className="w-3.5 h-3.5 text-orange-300 shrink-0" />,
      }
    : hasWatch
    ? {
        label: 'Watch Posture',
        classes: 'border-[#F59E0B]/50 bg-[#F59E0B]/20 text-amber-200',
        icon: <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />,
      }
    : {
        label: 'Advisory / Normal',
        classes: 'border-emerald-500/45 bg-emerald-500/20 text-emerald-200',
        icon: <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />,
      };

  const deployedTeamsSet = new Set<string>();
  for (const inc of verifiedActiveIncidents) {
    const team = (inc.assignedTeam || '').trim();
    if (!team || /^(unassigned|pending|none|n\/a|tba|tbd)/i.test(team)) {
      continue;
    }
    deployedTeamsSet.add(team.toLowerCase());
  }
  const deployedResponseTeamsCount = deployedTeamsSet.size;
  const deployedTeamsLabel =
    deployedResponseTeamsCount === 0
      ? '0 Teams Active'
      : deployedResponseTeamsCount === 1
      ? '1 DRRMO Team Active'
      : `${deployedResponseTeamsCount} DRRMO Teams Active`;

  const handleRefreshTelemetry = () => {
    setIsRefreshing(true);
    showToast('Command posture and metrics refreshed from live state', 'info');
    window.setTimeout(() => setIsRefreshing(false), 450);
  };

  // Compact Division Readiness Snapshot (Div 1 - Div 4)
  const divisionOrder: DepartmentId[] = ['DMAD', 'EORMD', 'CAID', 'ISAD'];
  const getPendingForDept = (dept: DepartmentId): number => {
    const pendingTasks = state.departmentTasks.filter(
      (t) => t.department === dept && t.status === 'Awaiting Head Verification'
    ).length;
    if (dept === 'DMAD') {
      return (
        pendingTasks +
        pendingIntakeIncidents.length +
        state.generatedReports.filter(
          (r) => r.department === 'DMAD' && r.approvalStatus === 'Pending Approval'
        ).length
      );
    }
    if (dept === 'EORMD') {
      return (
        pendingTasks +
        state.reliefDistributions.filter((d) => d.approvalStatus === 'Pending Head Approval')
          .length +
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
    return (
      pendingTasks +
      state.notifications.filter(
        (n) =>
          n.status === 'Unread' &&
          (n.targetDepartment === 'ISAD' || n.targetDepartment === 'ORG-WIDE')
      ).length
    );
  };

  const navigateToDeptQueue = (dept: DepartmentId) => {
    const preferred: Parameters<typeof setActiveModule>[0] =
      dept === 'DMAD'
        ? 'disaster_incidents'
        : dept === 'EORMD'
        ? state.reliefDistributions.some((d) => d.approvalStatus === 'Pending Head Approval')
          ? 'relief_distribution'
          : 'evacuation_centers'
        : dept === 'CAID'
        ? state.registrations.some((r) => r.reviewStatus === 'Pending')
          ? 'registration_review'
          : 'public_alerts'
        : state.notifications.some(
            (n) =>
              n.status === 'Unread' &&
              (n.targetDepartment === 'ISAD' || n.targetDepartment === 'ORG-WIDE')
          )
        ? 'private_notifications'
        : 'security_access';

    if (getModulePermissions(activeUser, preferred).visible) {
      setActiveModule(preferred);
    } else if (getModulePermissions(activeUser, 'department_monitoring').visible) {
      setActiveModule('department_monitoring');
    } else {
      showToast(`${dept} queue is restricted to ${dept} & Executive roles`, 'info');
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Dark-Navy Command Briefing Hero Card */}
      <section className="rounded-2xl bg-[#0B1220] text-white p-6 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center border border-slate-800 shadow-lg">
        {/* Left Column */}
        <div className="lg:col-span-7 space-y-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold tracking-widest text-[#F59E0B] uppercase">
              BATANGAS PDRRMC · COMMAND OVERVIEW
            </span>
            {overviewPerms.viewOnly && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded border border-amber-500/40 bg-amber-500/15 text-amber-200 whitespace-nowrap">
                <Lock className="w-3 h-3 text-[#F59E0B]" />
                View Only
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight text-white">
            Welcome back, {greetingName}.
          </h1>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
            <span className="font-semibold text-white">{activeUser.fullName}</span>{' '}
            <span className="text-slate-400">
              ({activeUser.department} · {activeUser.role})
            </span>{' '}
            — Live provincial disaster posture, incident intake readiness, and division coordination across Batangas.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => navigateIfAllowed('executive_approvals')}
              className="tactile min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400 whitespace-nowrap shrink-0"
            >
              <FileCheck2 className="w-4 h-4 shrink-0" />
              <span>Open Approval Center</span>
              <span className="px-1.5 py-0.5 text-[10px] font-mono font-extrabold rounded bg-[#0B1220]/15 text-[#0B1220] tabular-nums">
                {pendingApprovalsTotal}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveModule('situation_map')}
              className="tactile min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-slate-900 text-white hover:border-[#F59E0B] whitespace-nowrap shrink-0"
            >
              <MapPin className="w-4 h-4 text-[#F59E0B] shrink-0" />
              <span>Open Situation Map</span>
            </button>
          </div>
        </div>

        {/* Right Column: Command Posture & Field Deployment */}
        <div className="lg:col-span-5 rounded-xl border border-slate-700/80 bg-white/[0.04] p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold tracking-wide text-slate-200 uppercase">
              Command Posture &amp; Field Deployment
            </span>
            <button
              type="button"
              onClick={handleRefreshTelemetry}
              title="Refresh live command metrics"
              aria-label="Refresh live command metrics"
              className="tactile w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 text-slate-300 hover:text-white hover:border-[#F59E0B] shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#F59E0B]' : ''}`}
              />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-slate-800 bg-[#0F172A]/90 px-3 py-2.5 space-y-1.5">
              <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                Deployed Response Teams
              </div>
              <div>
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                    deployedResponseTeamsCount > 0
                      ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-700 bg-slate-800/80 text-slate-300'
                  }`}
                >
                  <Users
                    className={`w-3.5 h-3.5 shrink-0 ${
                      deployedResponseTeamsCount > 0 ? 'text-cyan-300' : 'text-slate-400'
                    }`}
                  />
                  {deployedTeamsLabel}
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0F172A]/90 px-3 py-2.5 space-y-1.5">
              <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                Provincial Alert
              </div>
              <div>
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${alertPosture.classes}`}
                >
                  {alertPosture.icon}
                  {alertPosture.label}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              Last updated
            </span>
            <span className="font-mono font-semibold text-slate-200 tabular-nums">
              {lastSyncedAt ? formatShortDateTime(lastSyncedAt) : 'Live stream active'}
            </span>
          </div>
        </div>
      </section>

      {/* 2. Four Scannable Command KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Active Incidents',
            value: activeIncidentsTotal,
            sub: `${verifiedActiveIncidents.length} verified · ${pendingIntakeIncidents.length} awaiting intake`,
            module: 'disaster_incidents' as const,
            accent: 'text-[#E11D48]',
            icon: <AlertTriangle className="w-4 h-4 text-[#E11D48]" />,
          },
          {
            label: 'Pending Approvals',
            value: pendingApprovalsTotal,
            sub: `${execPendingCount} executive · ${headPendingCount} dept head`,
            module: 'executive_approvals' as const,
            accent: 'text-[#D97706] dark:text-[#F59E0B]',
            icon: <FileCheck2 className="w-4 h-4 text-[#F59E0B]" />,
          },
          {
            label: 'Open Evacuation Centers',
            value: openCentersCount,
            sub: `${availableSpacesCount.toLocaleString()} available spaces`,
            module: 'evacuation_centers' as const,
            accent: 'text-[#10B981] dark:text-emerald-400',
            icon: <Building2 className="w-4 h-4 text-[#10B981]" />,
          },
          {
            label: 'Active Public Advisories',
            value: publishedAdvisories.length,
            sub: `${severeOrWarnAdvisories} severe/warning · Published CAID`,
            module: 'public_alerts' as const,
            accent: 'text-[#0B1220] dark:text-white',
            icon: <Megaphone className="w-4 h-4 text-[#0B1220] dark:text-slate-300" />,
          },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => navigateIfAllowed(kpi.module)}
            className="tactile min-h-[44px] text-left rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#FFFFFF] dark:bg-[#1E293B] hover:border-[#F59E0B] p-4 sm:p-5 transition-colors flex flex-col justify-between gap-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {kpi.label}
              </span>
              <span className="shrink-0">{kpi.icon}</span>
            </div>
            <div className={`text-3xl font-extrabold font-mono tabular-nums tracking-tight ${kpi.accent}`}>
              {kpi.value.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
              <span className="truncate">{kpi.sub}</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
            </div>
          </button>
        ))}
      </section>

      {/* 3. Asymmetric 2-Column Operational Snapshot (Map + Compact Division Readiness) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left (7 cols): Live Provincial Situation Map Preview */}
        <div className="lg:col-span-7 rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#FFFFFF] dark:bg-[#1E293B] p-4 sm:p-5 flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-slate-100">
                Live Provincial Situation Map
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {incidentPoints.length} active incidents · {shelterPoints.length} evacuation shelters · Batangas Province
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900 p-0.5">
                <button
                  type="button"
                  onClick={() => setMapScope('incidents_shelters')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap transition-all duration-200 ease-out nav-transition ${
                    mapScope === 'incidents_shelters'
                      ? 'bg-[#FFFFFF] dark:bg-slate-800 text-[#0F172A] dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  Incidents &amp; Shelters
                </button>
                <button
                  type="button"
                  onClick={() => setMapScope('all')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap transition-all duration-200 ease-out nav-transition ${
                    mapScope === 'all'
                      ? 'bg-[#FFFFFF] dark:bg-slate-800 text-[#0F172A] dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  All Layers
                </button>
              </div>

              <button
                type="button"
                onClick={() => setActiveModule('situation_map')}
                className="tactile min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-[#0B1220] text-[#F59E0B] hover:bg-slate-900 dark:bg-[#F59E0B] dark:text-[#0B1220] whitespace-nowrap shrink-0"
              >
                <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                <span>Expand Full Map</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-[340px]">
            <SituationLeafletMap
              points={overviewMapPoints}
              heightClass="h-[360px] lg:h-[420px] w-full"
              invalidateKey={`staff-overview-${mapScope}`}
              selectedId={selectedPointId}
              onSelectPoint={(pt) => setSelectedPointId(pt.id)}
              overlayTitle={`${incidentPoints.length} active incidents · ${shelterPoints.length} evacuation shelters`}
              overlaySubtitle="Batangas · CALABARZON (Region IV-A)"
            />
          </div>
        </div>

        {/* Right (5 cols): Division Readiness Snapshot */}
        <div className="lg:col-span-5 rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#FFFFFF] dark:bg-[#1E293B] p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-slate-100">
                Division Readiness Snapshot
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Operational tasks &amp; pending queues across Div 1 – Div 4
              </p>
            </div>
            {canMonitorDepts && (
              <button
                type="button"
                onClick={() => setActiveModule('department_monitoring')}
                className="text-xs font-semibold text-[#D97706] dark:text-[#F59E0B] hover:underline whitespace-nowrap shrink-0"
              >
                Monitor all →
              </button>
            )}
          </div>

          <div className="space-y-3 flex-1">
            {divisionOrder.map((code) => {
              const dept = state.departments.find((d) => d.id === code);
              const head = state.staffMembers.find(
                (s) => s.department === code && s.role === 'Department Head'
              );
              const deptTasks = state.departmentTasks.filter((t) => t.department === code);
              const completedTasks = deptTasks.filter(
                (t) => t.status === 'Verified & Completed' || t.status === 'Completed'
              ).length;
              const pct =
                deptTasks.length > 0 ? Math.round((completedTasks / deptTasks.length) * 100) : 100;
              const pendingCount = getPendingForDept(code);
              const divNum = dept?.divisionNumber ?? (divisionOrder.indexOf(code) + 1);

              return (
                <div
                  key={code}
                  className="rounded-xl border border-[#CBD5E1]/80 dark:border-slate-700/80 bg-[#F6F8FA] dark:bg-slate-900/50 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded border whitespace-nowrap ${getDepartmentBadgeLightClasses(
                        code
                      )}`}
                    >
                      Div {divNum} · {dept?.code || code}
                    </span>

                    <button
                      type="button"
                      onClick={() => navigateToDeptQueue(code)}
                      className={`tactile inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold font-mono tabular-nums whitespace-nowrap transition-colors ${
                        pendingCount > 0
                          ? 'border-[#F59E0B]/50 bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 hover:bg-[#F59E0B]/25'
                          : 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-600/20'
                      }`}
                    >
                      <span>{pendingCount > 0 ? `${pendingCount} pending` : 'Clear'}</span>
                      <ArrowRight className="w-3 h-3 shrink-0" />
                    </button>
                  </div>

                  <div>
                    <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100 truncate">
                      {dept?.name || code}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      Head: {head?.fullName || 'Unassigned'}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          pct === 100 ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap shrink-0">
                      {completedTasks}/{deptTasks.length} · {pct}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};

// 2. DISASTER INCIDENTS MODULE
export const DisasterIncidentsView: React.FC = () => {
  const {
    state,
    activeUser,
    saveIncident,
    deleteIncident,
    approveIncidentIntake,
    rejectIncidentIntake,
    recordAudit,
    showToast,
    setActiveModule,
    setFocusedMapLocation,
    focusedIncidentTarget,
    setFocusedIncidentTarget,
  } = useResilink();
  const perms = getModulePermissions(activeUser, 'disaster_incidents');
  const mapPerms = getModulePermissions(activeUser, 'situation_map');
  const { filters, setFilters, matchesCommon } = useTableFilters('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DisasterIncident | null>(null);
  const [viewing, setViewing] = useState<DisasterIncident | null>(null);
  const [deleting, setDeleting] = useState<DisasterIncident | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [inlineRejectOpen, setInlineRejectOpen] = useState(false);
  const [inlineRejectPreset, setInlineRejectPreset] = useState('Duplicate report');
  const [inlineRejectReason, setInlineRejectReason] = useState('');
  const [highlightState, setHighlightState] = useState<{ id: string; nonce: number } | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const canViewDeletedBackup = !isPublicApp && perms.visible;

  const highlightedIncidentId = highlightState?.id ?? null;

  useEffect(() => {
    if (!focusedIncidentTarget) return;
    const targetCode = focusedIncidentTarget.trackingCode?.trim().toLowerCase();
    const match = state.incidents.find((inc) => {
      if (focusedIncidentTarget.id && inc.id === focusedIncidentTarget.id) return true;
      if (targetCode) {
        return (
          inc.trackingCode?.toLowerCase() === targetCode ||
          inc.receiptCode?.toLowerCase() === targetCode
        );
      }
      return false;
    });
    setFocusedIncidentTarget(null);
    if (!match) return;

    const intakeState = match.intakeStatus ?? (match.verifiedByStaff ? 'Approved' : 'Pending');
    const isRejected = intakeState === 'Rejected' || match.status === 'Rejected';
    setFilters({
      municipality: 'All Batangas',
      dateFrom: '',
      dateTo: '',
      search: '',
      statusFilter: isRejected ? 'Rejected Intake' : 'All',
    });
    setHighlightState({ id: match.id, nonce: Date.now() });
    setSelectedIncidentId(match.id);
    setInlineRejectOpen(false);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setViewing(match);
    }
  }, [focusedIncidentTarget, state.incidents, setFilters, setFocusedIncidentTarget]);

  useEffect(() => {
    if (!highlightState) return;
    const targetId = highlightState.id;
    const scrollTimer = window.setTimeout(() => {
      rowRefs.current[targetId]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
    const clearTimer = window.setTimeout(() => {
      setHighlightState((curr) => (curr && curr.nonce === highlightState.nonce ? null : curr));
    }, 4500);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [highlightState]);

  const [form, setForm] = useState({
    title: '',
    areaId: '',
    municipality: '' as Municipality | '',
    category: 'Flood' as IncidentCategory,
    alertLevel: 'Watch' as AlertLevel,
    status: 'Reported' as IncidentStatus,
    verifiedByStaff: false,
    assignedTeam: '',
    updateSharedWithReporter: '',
    description: '',
    lat: 14.0452,
    lng: 121.1583,
  });
  const [staffIncNA, setStaffIncNA] = useState({
    assignedTeam: false,
    updateSharedWithReporter: false,
  });

  const openCreate = () => {
    setEditing(null);
    setStaffIncNA({ assignedTeam: false, updateSharedWithReporter: false });
    setForm({
      title: '',
      areaId: '',
      municipality: '',
      category: 'Flood',
      alertLevel: 'Watch',
      status: 'Reported',
      verifiedByStaff: perms.canVerify,
      assignedTeam: 'MDRRMO Duty Team',
      updateSharedWithReporter: perms.canVerify
        ? 'Report verified by DMAD Head and assigned for field check.'
        : 'Report logged by DMAD Staff; queued for DMAD Head verification.',
      description: '',
      lat: 13.95,
      lng: 121.08,
    });
    setModalOpen(true);
  };

  const openEdit = (inc: DisasterIncident) => {
    setEditing(inc);
    setStaffIncNA({
      assignedTeam: isNAValue(inc.assignedTeam),
      updateSharedWithReporter: isNAValue(inc.updateSharedWithReporter),
    });
    setForm({
      title: inc.title,
      areaId: inc.areaId,
      municipality: inc.municipality,
      category: inc.category,
      alertLevel: inc.alertLevel,
      status: inc.status,
      verifiedByStaff: inc.verifiedByStaff,
      assignedTeam: inc.assignedTeam,
      updateSharedWithReporter: inc.updateSharedWithReporter,
      description: inc.description,
      lat: inc.lat,
      lng: inc.lng,
    });
    setModalOpen(true);
  };

  const allowReporterDetails = canViewReporterDetails(activeUser);
  const isViewingRejectedArchive = filters.statusFilter === 'Rejected Intake';

  const filtered = useMemo(() => {
    const matched = state.incidents.filter((i) => {
      const intakeState = i.intakeStatus ?? (i.verifiedByStaff ? 'Approved' : 'Pending');
      const fullReporterName = [i.reporterFirstName, i.reporterMiddleName, i.reporterLastName]
        .filter(Boolean)
        .join(' ');
      const reporterSearchFields = allowReporterDetails
        ? [i.reporterName, fullReporterName, i.reporterEmail || '', i.reporterPhone || '']
        : [];
      if (isViewingRejectedArchive) {
        if (intakeState !== 'Rejected' && i.status !== 'Rejected') return false;
        return matchesCommon(
          i.municipality,
          i.updatedAt,
          [
            i.title,
            i.areaName,
            i.trackingCode,
            i.assignedTeam,
            i.category,
            ...reporterSearchFields,
            i.rejectionReason || '',
          ],
          undefined
        );
      }
      if (intakeState === 'Rejected' || i.status === 'Rejected') return false;
      return matchesCommon(
        i.municipality,
        i.updatedAt,
        [
          i.title,
          i.areaName,
          i.trackingCode,
          i.assignedTeam,
          i.category,
          ...reporterSearchFields,
        ],
        i.status
      );
    });
    return sortIncidentsPendingNewestFirst(matched);
  }, [state.incidents, filters, isViewingRejectedArchive, allowReporterDetails]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      showToast('Incident title is required', 'error');
      return;
    }
    if (!form.municipality) {
      showToast('Please choose a city / municipality', 'error');
      return;
    }
    saveIncident({
      id: editing?.id,
      ...form,
      assignedTeam: staffIncNA.assignedTeam ? 'N/A' : form.assignedTeam.trim(),
      updateSharedWithReporter: staffIncNA.updateSharedWithReporter
        ? 'N/A'
        : form.updateSharedWithReporter.trim(),
      municipality: form.municipality as Municipality,
    });
    setStaffIncNA({ assignedTeam: false, updateSharedWithReporter: false });
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-disaster-incidents.csv',
      ['Tracking Code', 'Incident Title', 'Area', 'Municipality', 'Category', 'Alert Level', 'Status', 'Verified By Staff', 'Assigned Team', 'Reporter Update', 'Updated'],
      filtered.map((i) => [
        i.trackingCode,
        i.title,
        i.areaName,
        i.municipality,
        i.category,
        i.alertLevel,
        i.status,
        i.verifiedByStaff ? 'Yes' : 'No',
        i.assignedTeam,
        i.updateSharedWithReporter,
        i.updatedAt,
      ])
    );
    recordAudit({
      module: 'Disaster incidents',
      action: 'Exported CSV',
      recordTitle: 'resilink-disaster-incidents.csv',
      summary: `Exported ${filtered.length} incident records to CSV.`,
    });
    showToast('Exported disaster incidents CSV');
  };

  const selectedIncident = useMemo(() => {
    if (filtered.length === 0) return null;
    if (selectedIncidentId) {
      const found = filtered.find((i) => i.id === selectedIncidentId);
      if (found) return found;
    }
    return filtered[0];
  }, [filtered, selectedIncidentId]);

  const selectedPending = selectedIncident ? isPendingIntakeIncident(selectedIncident) : false;
  const selectedIntakeState = selectedIncident
    ? selectedIncident.intakeStatus ?? (selectedIncident.verifiedByStaff ? 'Approved' : 'Pending')
    : 'Pending';
  const selectedFullReporterName = selectedIncident
    ? [
        selectedIncident.reporterFirstName,
        selectedIncident.reporterMiddleName,
        selectedIncident.reporterLastName,
      ]
        .map((s) => (s || '').trim())
        .filter(Boolean)
        .join(' ') || selectedIncident.reporterName
    : '';

  const handleConfirmInlineReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident) return;
    const finalReason =
      inlineRejectPreset === 'Custom'
        ? inlineRejectReason.trim()
        : inlineRejectReason.trim()
        ? `${inlineRejectPreset} — ${inlineRejectReason.trim()}`
        : inlineRejectPreset;
    rejectIncidentIntake(selectedIncident.id, finalReason || 'Rejected during DMAD review');
    setInlineRejectOpen(false);
    setInlineRejectReason('');
  };

  useEffect(() => {
    if (selectedIncidentId && !filtered.some((i) => i.id === selectedIncidentId)) {
      setSelectedIncidentId(filtered[0]?.id ?? null);
      setInlineRejectOpen(false);
    }
    if (viewing && !state.incidents.some((i) => i.id === viewing.id)) {
      setViewing(null);
    }
    if (deleting && !state.incidents.some((i) => i.id === deleting.id)) {
      setDeleting(null);
      setDeleteReason('');
    }
  }, [filtered, selectedIncidentId, viewing, deleting, state.incidents]);

  const handleConfirmDeleteIncident = () => {
    if (!deleting) return;
    const targetId = deleting.id;
    const idx = filtered.findIndex((i) => i.id === targetId);
    const remaining = filtered.filter((i) => i.id !== targetId);
    const nextCandidate =
      remaining.length === 0
        ? null
        : idx >= 0 && idx < remaining.length
        ? remaining[idx]
        : remaining[remaining.length - 1];

    deleteIncident(targetId, {
      deletionReason: deleteReason,
      sourceView: 'disaster_incidents_queue',
    });

    setSelectedIncidentId(nextCandidate?.id ?? null);
    if (viewing?.id === targetId) {
      setViewing(null);
    }
    setInlineRejectOpen(false);
    setDeleteReason('');
    setDeleting(null);
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Disaster incidents"
        subtitle="Manage citizen and staff incident reports, verification status, and public tracking updates."
        addLabel="Add incident"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
        extraActions={
          canViewDeletedBackup ? (
            <button
              type="button"
              onClick={() => setBackupModalOpen(true)}
              className="tactile inline-flex items-center gap-2 px-3.5 min-h-[44px] py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B] whitespace-nowrap"
            >
              <Archive className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>Deleted Backup</span>
              <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-[#0B1220] text-[#F59E0B] dark:bg-slate-900">
                {state.deletedIncidents.length}
              </span>
            </button>
          ) : undefined
        }
      />

      {(activeUser.department === 'DMAD' ||
        activeUser.role === 'Executive Director' ||
        activeUser.department === 'EXEC') && <DepartmentTasksBanner department="DMAD" />}

      {(perms.viewOnly || !perms.canDelete || !perms.canVerify) && (
        <ReadOnlyNotice
          moduleName="Disaster incidents"
          role={activeUser.role}
          reason={perms.reason}
        />
      )}

      <WorkflowGuideBanner
        title="DMAD intake gatekeeper & public tracking"
        steps={[
          'Incoming citizen reports wait in DMAD Pending Intake Approval before entering Disaster incidents or the live Situation map.',
          'Approve moves the report here as Active with an Approved intake badge and plots it on Situation map.',
          'Reject prompts for a rejection reason and archives the report under the Rejected Intake filter for audit visibility only.',
        ]}
        whereItGoes="Only Approved incidents appear in this active list and on the Admin/Public Situation map; Track my report stays updated for every receipt code."
      />

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Active', 'Reported', 'Under Review', 'Assigned', 'Resolved', 'Rejected Intake']}
        statusLabel="All active statuses"
        searchPlaceholder="Search title, area, tracking code..."
      />

      {/* Master-Detail Split-Pane Workspace (Left 40% List, Right 60% Live Inspector on >=1024px) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Master List (40% width -> 5 of 12 cols) */}
        <div className="lg:col-span-5 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden flex flex-col lg:h-[calc(100vh-19.5rem)] lg:min-h-[460px]">
          <div className="shrink-0 px-4 py-2.5 border-b border-[#CBD5E1] dark:border-slate-700 bg-slate-200/60 dark:bg-slate-800/80 flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#0F172A] dark:text-slate-100">
              Incident Queue ({filtered.length})
            </span>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {filtered.filter((i) => isPendingIntakeIncident(i)).length} pending intake
            </span>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain app-scroll divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
            {filtered.length === 0 ? (
              <div className="px-4 py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                No disaster incidents match your current filters.
              </div>
            ) : (
              filtered.map((inc) => {
                const isPending = isPendingIntakeIncident(inc);
                const intakeState =
                  inc.intakeStatus ?? (inc.verifiedByStaff ? 'Approved' : 'Pending');
                const isHighlighted = highlightedIncidentId === inc.id;
                const isSelected = selectedIncident?.id === inc.id;
                return (
                  <div
                    key={inc.id}
                    ref={(el) => {
                      rowRefs.current[inc.id] = el;
                    }}
                    data-incident-id={inc.id}
                    onClick={() => {
                      setSelectedIncidentId(inc.id);
                      setInlineRejectOpen(false);
                      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                        setViewing(inc);
                      }
                    }}
                    className={`p-3.5 cursor-pointer transition-colors ${
                      isHighlighted
                        ? 'ring-2 ring-inset ring-[#F59E0B] bg-amber-500/15 dark:bg-amber-500/20'
                        : isSelected
                        ? 'lg:bg-white lg:dark:bg-slate-800/90 lg:border-l-4 lg:border-l-[#F59E0B]'
                        : isPending
                        ? 'bg-amber-50/50 dark:bg-amber-950/15 hover:bg-white/80 dark:hover:bg-slate-800/50'
                        : 'hover:bg-white/80 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="font-bold text-xs text-[#0F172A] dark:text-slate-100 leading-snug">
                          {inc.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <AlertBadge level={inc.alertLevel} />
                          <AlertBadge level={inc.status} />
                          {isPending && <AlertBadge level="Pending Intake Approval" />}
                          {!isPending && intakeState === 'Approved' && (
                            <>
                              <AlertBadge level={inc.intakeStage || 'Approved · DMAD'} />
                              {(inc.executiveSignedOff || inc.executiveSignedOffBy) && (
                                <AlertBadge level="Approved · Executive" />
                              )}
                            </>
                          )}
                          {intakeState === 'Rejected' && (
                            <AlertBadge level="Rejected Intake" />
                          )}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="truncate font-medium text-[#0F172A] dark:text-slate-300">
                            {inc.areaName}, {inc.municipality}
                          </span>
                          <span className="font-mono text-[10px] shrink-0">
                            {inc.trackingCode}
                          </span>
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-1 shrink-0 lg:hidden"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isPending && perms.canVerify && (
                          <button
                            type="button"
                            onClick={() => approveIncidentIntake(inc.id)}
                            className="tactile min-h-[36px] px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#10B981] text-white"
                          >
                            Approve
                          </button>
                        )}
                        <RowActions
                          canUpdate={perms.canUpdate && intakeState !== 'Rejected'}
                          canDelete={perms.canDelete}
                          onView={() => setViewing(inc)}
                          onEdit={() => openEdit(inc)}
                          onDelete={() => setDeleting(inc)}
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
        <div className="hidden lg:flex lg:col-span-7 flex-col rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-[#1E293B] overflow-hidden lg:h-[calc(100vh-19.5rem)] lg:min-h-[460px]">
          {!selectedIncident ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500 dark:text-slate-400 space-y-2">
              <ShieldAlert className="w-8 h-8 text-slate-400" />
              <div className="text-sm font-bold text-[#0F172A] dark:text-slate-200">
                Select an incident report to inspect
              </div>
              <p className="text-xs max-w-sm">
                Click any report in the left queue to review full details, citizen PII (if authorized), verification timeline, and take immediate action.
              </p>
            </div>
          ) : (
            <>
              {/* Pinned Inspector Header */}
              <div className="shrink-0 px-5 py-3.5 border-b border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/60 flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-[#0B1220] text-[#F59E0B]">
                      {selectedIncident.receiptCode || selectedIncident.trackingCode}
                    </span>
                    <AlertBadge level={selectedIncident.alertLevel} />
                    <AlertBadge level={selectedIncident.status} />
                    {selectedPending && <AlertBadge level="Pending Intake Approval" />}
                    {!selectedPending && selectedIntakeState === 'Approved' && (
                      <>
                        <AlertBadge level={selectedIncident.intakeStage || 'Approved · DMAD'} />
                        {(selectedIncident.executiveSignedOff || selectedIncident.executiveSignedOffBy) && (
                          <AlertBadge level="Approved · Executive" />
                        )}
                      </>
                    )}
                    {selectedIntakeState === 'Rejected' && (
                      <AlertBadge level="Rejected Intake" />
                    )}
                  </div>
                  <h3 className="text-base font-extrabold text-[#0F172A] dark:text-white leading-snug">
                    {selectedIncident.title}
                  </h3>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {mapPerms.visible && (
                    <button
                      type="button"
                      onClick={() => {
                        setFocusedMapLocation({
                          lat: selectedIncident.lat,
                          lng: selectedIncident.lng,
                          title: selectedIncident.title,
                        });
                        setActiveModule('situation_map');
                      }}
                      title="Locate on Situation Map"
                      className="tactile inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B]"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#F59E0B]" />
                      <span>Map</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewing(selectedIncident)}
                    title="Open inspection modal"
                    className="tactile inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Pop-out</span>
                  </button>
                  {perms.canUpdate && selectedIntakeState !== 'Rejected' && (
                    <button
                      type="button"
                      onClick={() => openEdit(selectedIncident)}
                      title="Edit incident"
                      className="tactile inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  )}
                  {perms.canDelete && (
                    <button
                      type="button"
                      onClick={() => setDeleting(selectedIncident)}
                      title="Delete incident"
                      aria-label="Delete incident"
                      className="tactile p-1.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#E11D48] hover:border-[#E11D48]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Scrollable Inspector Body */}
              <div className="flex-1 overflow-y-auto overscroll-contain app-scroll p-5 space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/50 p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Location &amp; Coordinates
                    </div>
                    <div className="font-bold text-[#0F172A] dark:text-slate-100 mt-1">
                      {selectedIncident.areaName} ({selectedIncident.municipality})
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                      {selectedIncident.lat.toFixed(4)}, {selectedIncident.lng.toFixed(4)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/50 p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Category &amp; Assigned Team
                    </div>
                    <div className="font-bold text-[#0F172A] dark:text-slate-100 mt-1">
                      {selectedIncident.category} · {selectedIncident.assignedTeam || 'Unassigned'}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                      Updated {formatShortDateTime(selectedIncident.updatedAt)}
                    </div>
                  </div>
                </div>

                {/* Narrative & Public Update */}
                <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/50 p-3.5 space-y-2.5">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Incident Narrative
                    </div>
                    <p className="text-xs text-[#0F172A] dark:text-slate-200 leading-relaxed mt-1 whitespace-pre-wrap">
                      {selectedIncident.description || 'No detailed narrative recorded.'}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-[#CBD5E1]/70 dark:border-slate-700/70">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Public Tracking Timeline Update
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">
                      {selectedIncident.updateSharedWithReporter || 'Queued for DMAD review.'}
                    </p>
                  </div>
                </div>

                {/* Verification & Executive Sign-off Summary */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/50 p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      DMAD Intake Verification
                    </div>
                    <div className="mt-1 font-semibold text-[#0F172A] dark:text-slate-100">
                      {selectedPending
                        ? 'Pending Intake Approval'
                        : selectedIntakeState === 'Rejected'
                        ? `Rejected (${selectedIncident.intakeReviewedBy || 'DMAD Head'})`
                        : `Approved (${selectedIncident.intakeReviewedBy || 'DMAD Staff'})`}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/50 p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Executive Approval
                    </div>
                    <div className="mt-1 font-semibold text-[#0F172A] dark:text-slate-100">
                      {selectedIncident.executiveSignedOff || selectedIncident.executiveSignedOffBy
                        ? `Approved by ${selectedIncident.executiveSignedOffBy || 'Executive Director'}`
                        : 'Pending Executive Approval'}
                    </div>
                  </div>
                </div>

                {selectedIntakeState === 'Rejected' && selectedIncident.rejectionReason && (
                  <div className="rounded-xl border border-[#E11D48]/35 bg-[#E11D48]/10 p-3 text-xs text-[#BE123C] dark:text-rose-300">
                    <span className="font-bold">Rejection Reason:</span> {selectedIncident.rejectionReason}
                  </div>
                )}

                {/* Staff-Only Reporter PII */}
                {allowReporterDetails && (
                  <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/50 p-3.5 space-y-2.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Private Reporter Details (Staff Only)
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="flex items-start gap-2">
                        <User className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                        <div>
                          <div className="text-[10px] text-slate-500">Full Name</div>
                          <div className="font-semibold text-[#0F172A] dark:text-slate-100">
                            {selectedFullReporterName || 'Anonymous'}
                          </div>
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">Gender</div>
                        <div className="font-semibold text-[#0F172A] dark:text-slate-100">
                          {selectedIncident.reporterGender || 'Not specified'}
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Mail className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[10px] text-slate-500">Email</div>
                          <div className="font-semibold text-[#0F172A] dark:text-slate-100 break-all">
                            {selectedIncident.reporterEmail || 'Not provided'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Phone className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                        <div>
                          <div className="text-[10px] text-slate-500">Phone</div>
                          <div className="font-semibold font-mono text-[#0F172A] dark:text-slate-100">
                            {selectedIncident.reporterPhone || 'N/A'}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Timeline */}
                {selectedIncident.timeline && selectedIncident.timeline.length > 0 && (
                  <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/50 p-3.5 space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Status &amp; Verification Timeline
                    </div>
                    <div className="space-y-1.5">
                      {selectedIncident.timeline.map((entry, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-[#CBD5E1]/70 dark:border-slate-700/70 bg-white dark:bg-slate-800/60 px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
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

                {/* Inline Rejection Form */}
                {inlineRejectOpen && perms.canVerify && selectedPending && (
                  <form
                    onSubmit={handleConfirmInlineReject}
                    className="rounded-xl border border-[#E11D48]/45 bg-[#E11D48]/8 p-3.5 space-y-3"
                  >
                    <div className="flex items-center gap-2 font-bold text-[#BE123C] dark:text-rose-300">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Specify Rejection Reason</span>
                    </div>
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
                          onClick={() => setInlineRejectPreset(opt)}
                          className={`tactile px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                            inlineRejectPreset === opt
                              ? 'border-[#E11D48] bg-[#E11D48]/15 text-[#BE123C] dark:text-rose-200 font-bold'
                              : 'border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {opt === 'Custom' ? 'Custom note' : opt}
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={2}
                      required={inlineRejectPreset === 'Custom'}
                      value={inlineRejectReason}
                      onChange={(e) => setInlineRejectReason(e.target.value)}
                      placeholder="Optional note visible in Track my report..."
                      className={FieldTextareaClass}
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setInlineRejectOpen(false)}
                        className="tactile px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="tactile px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[#E11D48] text-white hover:bg-rose-700"
                      >
                        Confirm Reject
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Pinned Inspector Footer Actions */}
              {selectedPending && selectedIntakeState !== 'Rejected' && (
                <div className="shrink-0 px-5 py-3 border-t border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/60 flex items-center justify-between gap-2">
                  {perms.canVerify ? (
                    <>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        DMAD Intake Gatekeeper Review
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setInlineRejectOpen((o) => !o)}
                          className="tactile px-3.5 py-2 text-xs font-bold rounded-lg border border-[#E11D48]/40 bg-[#E11D48]/10 text-[#BE123C] dark:text-rose-300 hover:bg-[#E11D48] hover:text-white"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => approveIncidentIntake(selectedIncident.id)}
                          className="tactile inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-[#10B981] hover:bg-emerald-600 text-white"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve Report</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <span className="text-[11px] text-amber-800 dark:text-amber-300 font-medium flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" />
                      Read-Only View — Incident intake approval restricted to DMAD Head or Executive Director
                    </span>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Add / Edit Modal */}
      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onBack={() => setModalOpen(false)}
        title={editing ? 'Edit disaster incident' : 'Add disaster incident'}
        subtitle="Updates shared with the reporter immediately sync to the public Track my report timeline."
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="tactile w-full sm:w-auto min-h-[44px] px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="staff-incident-form"
              className="tactile w-full sm:w-auto min-h-[44px] px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220]"
            >
              {editing ? 'Save changes' : 'Create incident'}
            </button>
          </div>
        }
      >
        <form id="staff-incident-form" onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Incident title *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g. Knee-deep runoff flooding along JP Laurel shoulder"
              className={FieldInputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Area (Affected area)</label>
              <select
                value={form.areaId}
                onChange={(e) => {
                  const area = state.affectedAreas.find((a) => a.id === e.target.value);
                  setForm((f) => ({
                    ...f,
                    areaId: e.target.value,
                    municipality: area?.municipality || f.municipality,
                    lat: area?.lat || f.lat,
                    lng: area?.lng || f.lng,
                  }));
                }}
                className={FieldInputClass}
              >
                <option value="">General / Unlinked area</option>
                {state.affectedAreas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.areaName} ({a.municipality})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">City / municipality *</label>
              <MunicipalityDropdown
                value={form.municipality}
                onChange={(next) => {
                  const coords = MUNICIPALITY_COORDS[next];
                  setForm((f) => ({
                    ...f,
                    municipality: next as Municipality,
                    lat: !editing && coords ? coords[0] : f.lat,
                    lng: !editing && coords ? coords[1] : f.lng,
                  }));
                }}
                placeholder="Choose city / municipality"
                ariaLabel="Choose city or municipality"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Category *</label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm((f) => ({ ...f, category: e.target.value as IncidentCategory }))
                }
                className={FieldInputClass}
              >
                {['Flood', 'Fire', 'Earthquake', 'Landslide', 'Typhoon', 'Volcanic', 'Infrastructure'].map(
                  (c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Alert level *</label>
              <select
                value={form.alertLevel}
                onChange={(e) =>
                  setForm((f) => ({ ...f, alertLevel: e.target.value as AlertLevel }))
                }
                className={FieldInputClass}
              >
                {['Advisory', 'Watch', 'Warning', 'Severe'].map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Status *</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({ ...f, status: e.target.value as IncidentStatus }))
                }
                className={FieldInputClass}
              >
                {['Active', 'Reported', 'Under Review', 'Assigned', 'Resolved'].map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <NAFieldInput
              label="Assigned team"
              value={form.assignedTeam}
              onChange={(next) => setForm((f) => ({ ...f, assignedTeam: next }))}
              isNA={staffIncNA.assignedTeam}
              onToggleNA={(checked) =>
                setStaffIncNA((n) => ({ ...n, assignedTeam: checked }))
              }
              placeholder="e.g. Malvar MDRRMO Rescue Team A"
              labelClassName="text-xs font-semibold"
            />

            <label
              className={`flex items-center gap-2 text-xs font-semibold pt-4 ${
                perms.canVerify ? 'cursor-pointer' : 'opacity-70 cursor-not-allowed'
              }`}
            >
              <input
                type="checkbox"
                disabled={!perms.canVerify}
                checked={form.verifiedByStaff}
                onChange={(e) =>
                  setForm((f) => ({ ...f, verifiedByStaff: e.target.checked }))
                }
                className="w-4 h-4 rounded accent-[#F59E0B]"
              />
              <span>
                Verified by staff *
                {!perms.canVerify && (
                  <span className="ml-1 text-[11px] text-amber-700 dark:text-amber-300 font-normal">
                    (Requires DMAD Head verification)
                  </span>
                )}
              </span>
            </label>
          </div>

          <NATextareaField
            label="Update shared with reporter (public tracking timeline)"
            rows={2}
            value={form.updateSharedWithReporter}
            onChange={(next) =>
              setForm((f) => ({ ...f, updateSharedWithReporter: next }))
            }
            isNA={staffIncNA.updateSharedWithReporter}
            onToggleNA={(checked) =>
              setStaffIncNA((n) => ({ ...n, updateSharedWithReporter: checked }))
            }
            placeholder="Write a clear status update visible via the citizen's private receipt code..."
            labelClassName="text-xs font-semibold"
          />

          <MapPinPicker
            lat={form.lat}
            lng={form.lng}
            municipality={form.municipality}
            onChange={(lat, lng) => setForm((f) => ({ ...f, lat, lng }))}
          />
        </form>
      </ModalShell>

      {/* Complete Incident Report Inspection Modal (z-[9999]) */}
      <ApprovalInspectionModal
        target={viewing ? { kind: 'incident', item: viewing } : null}
        onClose={() => setViewing(null)}
        canApprove={perms.canVerify}
        readOnlyReason={
          !perms.canVerify
            ? 'Read-Only View — Incident intake approval restricted to DMAD Head or Executive Director'
            : undefined
        }
        approveLabel="Approve Report"
        rejectLabel="Reject"
        onApprove={() => {
          if (viewing) approveIncidentIntake(viewing.id);
        }}
        onReject={(reason) => {
          if (viewing) rejectIncidentIntake(viewing.id, reason || 'Rejected during DMAD review');
        }}
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => {
          setDeleting(null);
          setDeleteReason('');
        }}
        onConfirm={handleConfirmDeleteIncident}
        itemName={deleting?.title || ''}
        reasonLabel="Deletion reason (optional)"
        reasonPlaceholder="e.g., Duplicate submission, resolved test report, false alarm..."
        reasonValue={deleteReason}
        onReasonChange={setDeleteReason}
        archiveNotice="This incident will be removed from both Active Incidents and the Incident Queue, and a full snapshot will be preserved in Deleted Backup."
      />

      {canViewDeletedBackup && (
        <DeletedIncidentsBackupModal
          open={backupModalOpen}
          onClose={() => setBackupModalOpen(false)}
        />
      )}
    </div>
  );
};

// 3. SITUATION MAP MODULE
export const SituationMapView: React.FC = () => {
  const { activeUser, focusedMapLocation } = useResilink();
  const mapPerms = getModulePermissions(activeUser, 'situation_map');
  const allowReporterDetails = canViewReporterDetails(activeUser);
  const isExecutive =
    activeUser.role === 'Executive Director' || activeUser.department === 'EXEC';
  const [chip, setChip] = useState<MapLayerChip>('All');
  const [execIntakeFilter, setExecIntakeFilter] = useState<
    'All' | 'Pending Intake' | 'Approved / Assigned'
  >('All');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [highlightNonce, setHighlightNonce] = useState(0);
  const staffMapWrapRef = React.useRef<HTMLDivElement | null>(null);
  const allPoints = useUnifiedMapPoints({ includePendingIncidents: true });
  const visiblePoints = useMemo(() => filterMapPoints(allPoints, chip), [allPoints, chip]);
  const panelPoints = useMemo(() => {
    if (execIntakeFilter === 'All') return visiblePoints;
    if (execIntakeFilter === 'Pending Intake') {
      return visiblePoints.filter(
        (pt) => pt.chipCategory === 'Incidents' && pt.intakeStatus === 'Pending'
      );
    }
    return visiblePoints.filter(
      (pt) => pt.chipCategory === 'Incidents' && pt.intakeStatus === 'Approved'
    );
  }, [execIntakeFilter, visiblePoints]);

  const pendingIntakeMapCount = useMemo(
    () =>
      visiblePoints.filter(
        (pt) => pt.chipCategory === 'Incidents' && pt.intakeStatus === 'Pending'
      ).length,
    [visiblePoints]
  );
  const approvedIntakeMapCount = useMemo(
    () =>
      visiblePoints.filter(
        (pt) => pt.chipCategory === 'Incidents' && pt.intakeStatus === 'Approved'
      ).length,
    [visiblePoints]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100">
              Situation map
            </h1>
            {mapPerms.viewOnly && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-md border border-amber-500/40 bg-amber-500/12 text-amber-900 dark:text-amber-200 whitespace-nowrap">
                <Lock className="w-3 h-3 text-[#D97706] dark:text-[#F59E0B]" />
                View Only
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Interactive OpenStreetMap across Batangas, CALABARZON (Region IV-A), and the Philippines · Click markers to inspect photo popups.
          </p>
        </div>
        <div className="font-mono text-xs font-semibold px-3 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] tabular-nums">
          {visiblePoints.length} mapped points
        </div>
      </div>

      {/* Layer filter chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        {LAYER_CHIPS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setChip(c)}
            className={`tactile transition-all duration-200 ease-out nav-transition min-h-[44px] sm:min-h-[32px] px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap ${
              chip === c
                ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0B1220]'
                : 'bg-[#F6F8FA] dark:bg-[#1E293B] border-[#CBD5E1] dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div ref={staffMapWrapRef} className="w-full min-w-0 lg:col-span-8">
          <SituationLeafletMap
            points={panelPoints}
            heightClass="h-[340px] lg:h-[520px] w-full"
            invalidateKey={`staff-map-${chip}-${execIntakeFilter}`}
            selectedId={selectedId}
            highlightNonce={highlightNonce}
            onSelectPoint={(pt) => setSelectedId(pt.id)}
            focusCoords={focusedMapLocation}
          />
        </div>

        <div className="w-full min-w-0 lg:col-span-4 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] flex flex-col max-h-[480px] lg:max-h-[520px] lg:h-[520px] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#CBD5E1] dark:border-slate-700 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                  Reports &amp; locations
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  {chip} · {panelPoints.length} entries
                </div>
              </div>
              {pendingIntakeMapCount > 0 && (
                <AlertBadge level="Pending Intake Approval" />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'All', label: `All (${visiblePoints.length})` },
                  { key: 'Pending Intake', label: `Pending Intake (${pendingIntakeMapCount})` },
                  {
                    key: 'Approved / Assigned',
                    label: `Approved / Assigned (${approvedIntakeMapCount})`,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setExecIntakeFilter(opt.key)}
                  className={`tactile transition-all duration-200 ease-out nav-transition min-h-[36px] sm:min-h-[28px] px-2.5 py-1 text-[11px] font-semibold rounded-lg border whitespace-nowrap ${
                    execIntakeFilter === opt.key
                      ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0B1220] font-bold'
                      : 'bg-white dark:bg-slate-800 border-[#CBD5E1] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
            {panelPoints.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No reports match the selected status filter.
              </div>
            ) : (
              panelPoints.map((pt) => {
                const isPendingIntake = pt.intakeStatus === 'Pending';
                return (
                  <div
                    key={pt.id}
                    className={`p-3.5 space-y-1.5 transition-colors ${
                      selectedId === pt.id ? 'bg-[#F59E0B]/10' : 'hover:bg-white/70 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {pt.chipCategory}
                        {pt.trackingCode ? ` · ${pt.trackingCode}` : ''}
                      </span>
                      <AlertBadge
                        level={
                          isPendingIntake
                            ? 'Pending Intake Approval'
                            : pt.statusLabel.split(' · ')[0]
                        }
                      />
                    </div>
                    <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                      {pt.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span>
                        {pt.municipality} · {formatShortDateTime(pt.timestamp)}
                      </span>
                    </div>
                    {allowReporterDetails && pt.reporterName && (
                      <div className="rounded-lg border border-[#CBD5E1]/70 dark:border-slate-700/70 bg-white/80 dark:bg-slate-900/50 px-2.5 py-1.5 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                        <div className="truncate">
                          <span className="text-slate-400">Reporter: </span>
                          <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                            {pt.reporterName}
                          </span>
                          {pt.reporterGender ? ` · ${pt.reporterGender}` : ''}
                        </div>
                        {(pt.reporterEmail || pt.reporterPhone) && (
                          <div className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            {pt.reporterEmail || 'No email'} · {pt.reporterPhone || 'N/A'}
                          </div>
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(pt.id);
                        setHighlightNonce((n) => n + 1);
                        staffMapWrapRef.current?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'nearest',
                        });
                      }}
                      className="tactile min-h-[44px] sm:min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 text-xs sm:text-[11px] font-semibold rounded-md bg-amber-500/15 text-amber-900 dark:text-amber-300 border border-[#F59E0B]/30"
                    >
                      Highlight location
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// 4. FLOOD MONITORING MODULE
export const FloodMonitoringView: React.FC = () => {
  const { state, activeUser, saveFloodStation, deleteFloodStation, recordAudit, showToast } =
    useResilink();
  const perms = getModulePermissions(activeUser, 'flood_monitoring');
  const { filters, setFilters, matchesCommon } = useTableFilters('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FloodStation | null>(null);
  const [viewing, setViewing] = useState<FloodStation | null>(null);
  const [deleting, setDeleting] = useState<FloodStation | null>(null);

  const [form, setForm] = useState({
    stationName: '',
    areaId: '',
    municipality: '' as Municipality | '',
    waterLevelFt: 1.5,
    watchThresholdFt: 1.5,
    warningThresholdFt: 3.0,
    severeThresholdFt: 4.5,
    readingSource: 'Sensor' as FloodStation['readingSource'],
    measurementType: 'Surface depth' as FloodStation['measurementType'],
    installationVerified: true,
    observationTime: new Date().toISOString().slice(0, 16),
    lat: 13.7605,
    lng: 121.0585,
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      stationName: '',
      areaId: '',
      municipality: '',
      waterLevelFt: 1.0,
      watchThresholdFt: 1.5,
      warningThresholdFt: 3.0,
      severeThresholdFt: 4.5,
      readingSource: 'Sensor',
      measurementType: 'Surface depth',
      installationVerified: true,
      observationTime: new Date().toISOString().slice(0, 16),
      lat: 13.95,
      lng: 121.08,
    });
    setModalOpen(true);
  };

  const openEdit = (st: FloodStation) => {
    setEditing(st);
    setForm({
      stationName: st.stationName,
      areaId: st.areaId,
      municipality: st.municipality,
      waterLevelFt: st.waterLevelFt,
      watchThresholdFt: st.watchThresholdFt,
      warningThresholdFt: st.warningThresholdFt,
      severeThresholdFt: st.severeThresholdFt,
      readingSource: st.readingSource,
      measurementType: st.measurementType,
      installationVerified: st.installationVerified,
      observationTime: st.observationTime.slice(0, 16),
      lat: st.lat,
      lng: st.lng,
    });
    setModalOpen(true);
  };

  const filtered = useMemo(
    () =>
      state.floodStations.filter((s) =>
        matchesCommon(
          s.municipality,
          s.observationTime,
          [s.stationName, s.areaName, s.readingSource, s.measurementType],
          s.alertLevel
        )
      ),
    [state.floodStations, filters]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.stationName.trim()) {
      showToast('Station name is required', 'error');
      return;
    }
    if (!form.municipality) {
      showToast('Please choose a city / municipality', 'error');
      return;
    }
    saveFloodStation({
      id: editing?.id,
      ...form,
      municipality: form.municipality as Municipality,
      observationTime: form.observationTime
        ? new Date(form.observationTime).toISOString()
        : new Date().toISOString(),
    });
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-flood-stations.csv',
      ['Station Name', 'Area', 'Municipality', 'Water Level (ft)', 'Alert Level', 'Reading Source', 'Measurement Type', 'Verified', 'Observation Time'],
      filtered.map((s) => [
        s.stationName,
        s.areaName,
        s.municipality,
        s.waterLevelFt,
        s.alertLevel,
        s.readingSource,
        s.measurementType,
        s.installationVerified ? 'Yes' : 'No',
        s.observationTime,
      ])
    );
    recordAudit({
      module: 'Flood monitoring',
      action: 'Exported CSV',
      recordTitle: 'resilink-flood-stations.csv',
      summary: `Exported ${filtered.length} flood station readings to CSV.`,
    });
    showToast('Exported flood monitoring CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Flood monitoring"
        subtitle="Track surface-depth sensors, creek gauges, and threshold crossings across Batangas."
        addLabel="Add monitoring station"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
      />

      {(perms.viewOnly || !perms.canAdd || !perms.canDelete) && (
        <ReadOnlyNotice
          moduleName="Flood monitoring"
          role={activeUser.role}
          reason={perms.reason}
        />
      )}

      <WorkflowGuideBanner
        title="Surface-depth & river gauge monitoring"
        steps={[
          'Register a new sensor or manual gauge station and drop its exact pin on the Batangas map.',
          'Configure Watch, Warning, and Severe thresholds in feet (ft).',
          'Update readings to automatically recalculate alert levels on Overview and Situation map.',
        ]}
        whereItGoes="Readings populate the Overview water-level widget and Floods layer on the Situation map."
      />

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Advisory', 'Watch', 'Warning', 'Severe']}
        statusLabel="All alert levels"
        searchPlaceholder="Search station, area, source..."
      />

      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Station name</th>
                <th className="px-4 py-3">Area</th>
                <th className="px-4 py-3 text-right">Water level (ft)</th>
                <th className="px-4 py-3">Alert level</th>
                <th className="px-4 py-3">Reading source</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    No monitoring stations match your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((st) => (
                  <tr key={st.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#0F172A] dark:text-slate-100">
                        {st.stationName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {st.measurementType} · {formatShortDateTime(st.observationTime)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{st.areaName}</div>
                      <div className="text-[11px] text-slate-500">{st.municipality}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                      {st.waterLevelFt.toFixed(2)} ft
                    </td>
                    <td className="px-4 py-3">
                      <AlertBadge level={st.alertLevel} />
                    </td>
                    <td className="px-4 py-3 font-medium">{st.readingSource}</td>
                    <td className="px-4 py-3">
                      <RowActions
                        canUpdate={perms.canUpdate}
                        canDelete={perms.canDelete}
                        onView={() => setViewing(st)}
                        onEdit={() => openEdit(st)}
                        onDelete={() => setDeleting(st)}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Station Modal */}
      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit monitoring station' : 'Add monitoring station'}
        subtitle="Set water depth thresholds and pick the exact sensor location on the map."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Station name *</label>
              <input
                required
                value={form.stationName}
                onChange={(e) => setForm((f) => ({ ...f, stationName: e.target.value }))}
                placeholder="e.g. Riverside Monitoring Station"
                className={FieldInputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">City / municipality *</label>
              <MunicipalityDropdown
                value={form.municipality}
                onChange={(next) => {
                  const coords = MUNICIPALITY_COORDS[next];
                  setForm((f) => ({
                    ...f,
                    municipality: next as Municipality,
                    lat: !editing && coords ? coords[0] : f.lat,
                    lng: !editing && coords ? coords[1] : f.lng,
                  }));
                }}
                placeholder="Choose city / municipality"
                ariaLabel="Choose city or municipality"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Area (Affected area)</label>
              <select
                value={form.areaId}
                onChange={(e) => {
                  const area = state.affectedAreas.find((a) => a.id === e.target.value);
                  setForm((f) => ({
                    ...f,
                    areaId: e.target.value,
                    municipality: area?.municipality || f.municipality,
                    lat: area?.lat || f.lat,
                    lng: area?.lng || f.lng,
                  }));
                }}
                className={FieldInputClass}
              >
                <option value="">General / Unlinked area</option>
                {state.affectedAreas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.areaName} ({a.municipality})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Water level (ft) *</label>
              <input
                type="number"
                step="0.1"
                required
                value={form.waterLevelFt}
                onChange={(e) =>
                  setForm((f) => ({ ...f, waterLevelFt: Number(e.target.value) }))
                }
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Watch (ft) *</label>
              <input
                type="number"
                step="0.1"
                required
                value={form.watchThresholdFt}
                onChange={(e) =>
                  setForm((f) => ({ ...f, watchThresholdFt: Number(e.target.value) }))
                }
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Warning (ft) *</label>
              <input
                type="number"
                step="0.1"
                required
                value={form.warningThresholdFt}
                onChange={(e) =>
                  setForm((f) => ({ ...f, warningThresholdFt: Number(e.target.value) }))
                }
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Severe (ft) *</label>
              <input
                type="number"
                step="0.1"
                required
                value={form.severeThresholdFt}
                onChange={(e) =>
                  setForm((f) => ({ ...f, severeThresholdFt: Number(e.target.value) }))
                }
                className={FieldInputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Reading source *</label>
              <select
                value={form.readingSource}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    readingSource: e.target.value as FloodStation['readingSource'],
                  }))
                }
                className={FieldInputClass}
              >
                <option value="Sensor">Sensor</option>
                <option value="Manual">Manual</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Measurement type *</label>
              <select
                value={form.measurementType}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    measurementType: e.target.value as FloodStation['measurementType'],
                  }))
                }
                className={FieldInputClass}
              >
                <option value="Surface depth">Surface depth</option>
                <option value="River gauge">River gauge</option>
                <option value="Creek level">Creek level</option>
                <option value="Drainage sensor">Drainage sensor</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Observation time</label>
              <input
                type="datetime-local"
                value={form.observationTime}
                onChange={(e) => setForm((f) => ({ ...f, observationTime: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={form.installationVerified}
              onChange={(e) =>
                setForm((f) => ({ ...f, installationVerified: e.target.checked }))
              }
              className="w-4 h-4 rounded accent-[#F59E0B]"
            />
            Installation verified
          </label>

          <MapPinPicker
            lat={form.lat}
            lng={form.lng}
            municipality={form.municipality}
            onChange={(lat, lng) => setForm((f) => ({ ...f, lat, lng }))}
            label="Map location *"
          />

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
              {editing ? 'Save station' : 'Add station'}
            </button>
          </div>
        </form>
      </ModalShell>

      <DetailViewModal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.stationName || 'Station details'}
        fields={
          viewing
            ? [
                { label: 'Area', value: `${viewing.areaName} (${viewing.municipality})` },
                { label: 'Water level', value: <span className="font-mono">{viewing.waterLevelFt.toFixed(2)} ft</span> },
                { label: 'Alert level', value: <AlertBadge level={viewing.alertLevel} /> },
                { label: 'Reading source', value: viewing.readingSource },
                { label: 'Measurement type', value: viewing.measurementType },
                { label: 'Thresholds (W/Wa/S)', value: `${viewing.watchThresholdFt} / ${viewing.warningThresholdFt} / ${viewing.severeThresholdFt} ft` },
                { label: 'Installation verified', value: viewing.installationVerified ? 'Yes' : 'No' },
                { label: 'Coordinates', value: <span className="font-mono">{viewing.lat.toFixed(4)}, {viewing.lng.toFixed(4)}</span> },
              ]
            : []
        }
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteFloodStation(deleting.id)}
        itemName={deleting?.stationName || ''}
      />
    </div>
  );
};
