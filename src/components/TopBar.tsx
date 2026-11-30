import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  ChevronRight,
  LogOut,
  Moon,
  Settings,
  Sun,
  UserCheck,
} from 'lucide-react';
import {
  isAdminApp,
  useResilink,
  formatShortDateTime,
  getStandalonePublicPortalUrl,
} from '../context/ResilinkContext';
import { MODULE_LABELS } from './Sidebar';
import {
  canManageSecurity,
  getDepartmentBadgeLightClasses,
  getModulePermissions,
  getNotificationDeptBadgeClasses,
  getRoleShortLabel,
  getScopedNotifications,
  isExecutiveUser,
  isPendingIntakeIncident,
} from '../utils/permissions';
import { StaffNotification } from '../types/resilink';
import { ConnectivityControls } from './ConnectivityControls';
import { PWAInstallButton } from './PWAInstallButton';
import { NotificationDetailsModal } from './NotificationDetailsModal';
import { ResilinkLogoMark } from './ResilinkEmblem';

export const TopBar: React.FC = () => {
  const {
    state,
    activeModule,
    setActiveModule,
    canGoBack,
    goBackModule,
    activeUser,
    switchActiveStaff,
    logout,
    setTheme,
    markNotificationRead,
    markAllNotificationsRead,
  } = useResilink();

  const [bellOpen, setBellOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [bellDeptFilter, setBellDeptFilter] = useState<'ALL' | 'DMAD' | 'EORMD' | 'CAID' | 'ISAD' | 'EXEC'>('ALL');
  const [selectedNotification, setSelectedNotification] = useState<StaffNotification | null>(null);
  const standalonePublicUrl = getStandalonePublicPortalUrl();

  const isExec = isExecutiveUser(activeUser);
  const scopedNotifications = getScopedNotifications(state.notifications, activeUser);
  const visibleBellNotifications =
    isExec && bellDeptFilter !== 'ALL'
      ? scopedNotifications.filter((n) => n.targetDepartment === bellDeptFilter)
      : scopedNotifications;
  const unreadNotifications = scopedNotifications.filter((n) => n.status === 'Unread');
  const initials = activeUser.fullName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const canViewNotifications = getModulePermissions(activeUser, 'private_notifications').visible;
  const canViewDisasterIncidents = getModulePermissions(activeUser, 'disaster_incidents').visible;
  const isDmadOutsideIncidents =
    activeUser.department === 'DMAD' &&
    activeModule !== 'disaster_incidents' &&
    canViewDisasterIncidents;
  const dmadOpenCount = isDmadOutsideIncidents
    ? state.departmentTasks.filter(
        (t) =>
          t.department === 'DMAD' &&
          t.status !== 'Verified & Completed' &&
          t.status !== 'Completed' &&
          (activeUser.role === 'Department Head' || t.assignedToId === activeUser.id)
      ).length +
      (activeUser.role === 'Department Head'
        ? state.incidents.filter((i) => isPendingIntakeIncident(i)).length
        : 0)
    : 0;
  const canSwitchDemo =
    activeUser.role === 'Executive Director' || canManageSecurity(activeUser);
  const roleShort = getRoleShortLabel(activeUser.role);

  return (
    <header className="relative shrink-0 z-30 h-14 px-3 md:px-5 flex items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0B1220] text-white select-none">
      {/* Left: Mobile AGAPAY Logo (<768px) | Clean Screen Title + Subtle Back Button (>=768px) */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="md:hidden flex items-center gap-2 shrink-0">
          <ResilinkLogoMark size={26} />
          <span className="text-sm tracking-tight text-white whitespace-nowrap">
            <strong className="font-extrabold tracking-tight">AGAP</strong>
            <span className="font-normal text-[#F59E0B]">AY</span>
          </span>
        </div>

        <h1 className="max-md:hidden text-sm font-semibold text-white truncate max-w-[260px]">
          {MODULE_LABELS[activeModule]}
        </h1>

        <button
          type="button"
          onClick={goBackModule}
          disabled={!canGoBack}
          title={canGoBack ? 'Return to previous module' : 'At Overview'}
          aria-label="Back to previous module"
          className={`max-md:hidden w-8 h-8 rounded-lg bg-[#162033] hover:bg-[#1E293B] border border-slate-700 flex items-center justify-center transition shrink-0 outline-none focus:outline-none ${
            canGoBack
              ? 'text-slate-200 hover:text-white active:scale-95 cursor-pointer'
              : 'text-slate-400 opacity-50 cursor-not-allowed'
          }`}
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        {isDmadOutsideIncidents && (
          <button
            type="button"
            onClick={() => setActiveModule('disaster_incidents')}
            title="Jump straight to DMAD Task Queue & Pending Approvals in Disaster incidents"
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 border border-[#F59E0B]/35 text-[#F59E0B] text-xs font-semibold whitespace-nowrap shrink-0 transition"
          >
            <span>DMAD Tasks</span>
            {dmadOpenCount > 0 && (
              <span className="px-1.5 py-0.5 leading-none rounded-full bg-[#F59E0B] text-[#0B1220] text-[10px] font-bold font-mono tabular-nums">
                {dmadOpenCount}
              </span>
            )}
            <ArrowRight className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* Unified Telemetry Status Pill + Divider */}
        <ConnectivityControls compact darkSurface />
        <div className="max-md:hidden shrink-0">
          <PWAInstallButton compact darkSurface />
        </div>

        {/* Standalone Guest Portal Link (new tab, desktop) */}
        {!isAdminApp && (
          <a
            href={standalonePublicUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Open standalone Public Citizen App in a new window (?portal=public)"
            className="max-md:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#162033] hover:bg-[#1E293B] border border-slate-700 text-xs font-semibold text-slate-100 hover:text-white transition-all active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <span className="hidden xl:inline">Guest Portal</span>
            <span className="xl:hidden">Guest</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#F59E0B]" />
          </a>
        )}

        {/* Quick Light / Dark mode toggle (desktop) */}
        <button
          type="button"
          onClick={() => setTheme(state.theme === 'dark' ? 'light' : 'dark')}
          title={state.theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
          aria-label="Toggle color theme"
          className="max-md:hidden w-8 h-8 flex items-center justify-center rounded-lg bg-[#162033] hover:bg-[#1E293B] border border-slate-700 text-slate-200 hover:text-white transition-all active:scale-95 outline-none focus:outline-none cursor-pointer"
        >
          {state.theme === 'dark' ? (
            <Sun className="w-4 h-4 text-[#F59E0B]" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>

        {/* Notification bell with live unread count badge */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setBellOpen((o) => !o);
              setUserMenuOpen(false);
            }}
            aria-label="Staff notifications"
            className="tactile relative min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:border-[#F59E0B]"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifications.length > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E11D48] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadNotifications.length}
              </span>
            )}
          </button>

          {bellOpen && (
            <div className="absolute right-0 mt-2 w-[calc(100vw-1.5rem)] max-w-80 sm:w-96 sm:max-w-none rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] shadow-xl overflow-hidden z-50">
              <div className="px-3.5 py-2.5 border-b border-[#CBD5E1] dark:border-slate-700 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100 block truncate">
                    Staff notifications ({unreadNotifications.length} unread)
                  </span>
                  {!isExec && (
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      Scoped to {activeUser.department} &amp; Org-Wide
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {unreadNotifications.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        markAllNotificationsRead(isExec ? bellDeptFilter : undefined)
                      }
                      className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                    >
                      Mark all read
                    </button>
                  )}
                  {canViewNotifications && (
                    <button
                      type="button"
                      onClick={() => {
                        setBellOpen(false);
                        setActiveModule('private_notifications');
                      }}
                      className="text-[11px] font-semibold text-[#D97706] dark:text-[#F59E0B] hover:underline whitespace-nowrap"
                    >
                      View all
                    </button>
                  )}
                </div>
              </div>

              {isExec && (
                <div className="px-3 py-2 border-b border-[#CBD5E1]/80 dark:border-slate-700/80 bg-white/60 dark:bg-slate-900/40 flex flex-wrap gap-1">
                  {(['ALL', 'DMAD', 'EORMD', 'CAID', 'ISAD', 'EXEC'] as const).map((tab) => {
                    const count =
                      tab === 'ALL'
                        ? unreadNotifications.length
                        : scopedNotifications.filter(
                            (n) => n.status === 'Unread' && n.targetDepartment === tab
                          ).length;
                    const activeTab = bellDeptFilter === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setBellDeptFilter(tab)}
                        className={`px-2 py-0.5 text-[10px] font-bold rounded-md border transition-colors ${
                          activeTab
                            ? 'bg-[#F59E0B] text-[#0B1220] border-[#F59E0B]'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-[#CBD5E1] dark:border-slate-700 hover:border-[#F59E0B]'
                        }`}
                      >
                        {tab === 'ALL' ? 'All' : tab}
                        {count > 0 ? ` (${count})` : ''}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="max-h-80 overflow-y-auto divide-y divide-[#CBD5E1]/60 dark:divide-slate-700">
                {visibleBellNotifications.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    No notifications in this scope.
                  </div>
                ) : (
                  visibleBellNotifications.slice(0, 8).map((n) => {
                    const matchedCode =
                      n.trackingCode || n.message.match(/RSL-2026-[A-Z0-9-]+/i)?.[0];
                    const linkedIncident = matchedCode
                      ? state.incidents.find(
                          (inc) =>
                            inc.trackingCode.toLowerCase() === matchedCode.toLowerCase()
                        )
                      : n.incidentId
                      ? state.incidents.find((inc) => inc.id === n.incidentId)
                      : undefined;
                    const linkedIntake = linkedIncident
                      ? linkedIncident.intakeStatus ??
                        (linkedIncident.verifiedByStaff ? 'Approved' : 'Pending')
                      : n.message.includes('Pending Intake Approval') ||
                        n.message.includes('Pending DMAD Intake')
                      ? 'Pending'
                      : undefined;

                    return (
                      <div
                        key={n.id}
                        onClick={() => {
                          if (n.status === 'Unread') {
                            markNotificationRead(n.id);
                          }
                          setBellOpen(false);
                          setSelectedNotification(n);
                        }}
                        className={`p-3 cursor-pointer hover:bg-white/80 dark:hover:bg-slate-800/80 ${
                          n.status === 'Unread' ? 'bg-amber-50/70 dark:bg-amber-950/20' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[11px] font-bold text-[#0F172A] dark:text-slate-100 line-clamp-1">
                            {n.title}
                          </span>
                          <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                            {linkedIntake === 'Pending' && (
                              <span className="px-1.5 py-0.5 text-[9px] font-bold rounded border border-[#F59E0B]/50 bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 whitespace-nowrap">
                                Pending DMAD Intake
                              </span>
                            )}
                            {linkedIntake === 'Approved' && (
                              <span className="px-1.5 py-0.5 text-[9px] font-bold rounded border border-emerald-600/35 bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 whitespace-nowrap">
                                Approved · DMAD
                              </span>
                            )}
                            <span
                              className={`px-1.5 py-0.5 text-[9px] font-mono font-bold rounded border ${getNotificationDeptBadgeClasses(
                                n.targetDepartment
                              )}`}
                            >
                              {n.targetDepartment}
                            </span>
                            {n.status === 'Unread' && (
                              <span className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-[#E11D48] text-white">
                                New
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2">
                          {n.message}
                        </p>
                        <div className="flex items-center justify-between gap-2 mt-1.5">
                          <span className="text-[10px] font-mono text-slate-400">
                            {formatShortDateTime(n.lastUpdate)}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {n.municipality}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Avatar + Department Badge + Role */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setUserMenuOpen((o) => !o);
              setBellOpen(false);
            }}
            title={`${activeUser.fullName} · ${activeUser.department} ${activeUser.role}`}
            className="tactile min-w-[34px] min-h-[34px] flex items-center justify-center gap-2 px-1 sm:pl-1.5 sm:pr-2.5 py-0.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-[#F59E0B] text-white"
          >
            <span className="w-6 h-6 rounded-md bg-[#F59E0B] text-[#0B1220] text-[11px] font-extrabold flex items-center justify-center shrink-0">
              {initials}
            </span>
            <span className="hidden md:block text-left leading-tight">
              <span className="block text-[11px] font-bold text-white">
                {activeUser.fullName}
              </span>
              <span className="flex items-center gap-1">
                <span className="text-[10px] font-mono font-bold text-[#F59E0B]">
                  {activeUser.department}
                </span>
                <span className="text-[10px] text-slate-300 font-medium">
                  · {roleShort}
                </span>
              </span>
            </span>
          </button>

          {userMenuOpen && (
            <div className="absolute right-0 mt-2 w-[calc(100vw-1.5rem)] max-w-80 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] shadow-xl overflow-hidden z-50">
              <div className="px-3.5 py-2.5 border-b border-[#CBD5E1] dark:border-slate-700">
                <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[#F59E0B]" />
                  {activeUser.fullName}
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span
                    className={`px-1.5 py-0.5 text-[9px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                      activeUser.department
                    )}`}
                  >
                    {activeUser.department}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    @{activeUser.username} · {activeUser.role}
                  </span>
                </div>
              </div>

              <div className="p-2 border-b border-[#CBD5E1] dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    setActiveModule('settings');
                  }}
                  className="tactile w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-slate-800/80 border border-[#CBD5E1] dark:border-slate-700 hover:border-[#F59E0B] text-xs font-semibold text-[#0F172A] dark:text-slate-100"
                >
                  <span className="inline-flex items-center gap-2">
                    <Settings className="w-3.5 h-3.5 text-[#F59E0B]" />
                    My Account &amp; Security
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                </button>
              </div>

              {canSwitchDemo && (
                <div className="p-2 border-b border-[#CBD5E1] dark:border-slate-700 space-y-1 max-h-64 overflow-y-auto">
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Quick Division Account Switch
                  </div>
                  {state.staffMembers.map((staff) => (
                    <button
                      key={staff.id}
                      type="button"
                      disabled={!staff.enabled}
                      onClick={() => {
                        switchActiveStaff(staff.id);
                        setUserMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs ${
                        staff.id === activeUser.id
                          ? 'bg-[#F59E0B] text-[#0B1220] font-bold'
                          : staff.enabled
                          ? 'hover:bg-slate-200/70 dark:hover:bg-slate-800 text-[#0F172A] dark:text-slate-200'
                          : 'opacity-45 cursor-not-allowed text-slate-400'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{staff.fullName}</div>
                        <div className="text-[10px] opacity-80 truncate">
                          {staff.department} · {staff.role}
                        </div>
                      </div>
                      {staff.id === activeUser.id && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#0B1220] text-[#F59E0B] shrink-0">
                          Active
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              <div className="p-2">
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    logout();
                  }}
                  className="tactile w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#E11D48]/10 hover:bg-[#E11D48] text-[#BE123C] dark:text-rose-300 hover:text-white border border-[#E11D48]/30 text-xs font-bold transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Log out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <NotificationDetailsModal
        notification={selectedNotification}
        onClose={() => setSelectedNotification(null)}
      />
    </header>
  );
};
