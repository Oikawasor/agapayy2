import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  CheckCircle2,
  FileCheck2,
  Info,
  LayoutDashboard,
  Lock,
  Map as MapIcon,
  Menu,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  isAdminApp,
  isPublicApp,
  ResilinkProvider,
  useResilink,
} from './context/ResilinkContext';
import { MODULE_LABELS, Sidebar, StaffMobileDrawer } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { ResilinkLogoMark, WelcomeAnimationOverlay } from './components/ResilinkEmblem';
import { PublicPortalPreview } from './components/PublicPortalPreview';
import { StaffLoginGate } from './components/StaffLoginGate';
import { OfflineCachedBanner } from './components/ConnectivityControls';
import { NotificationDetailsModal } from './components/NotificationDetailsModal';
import {
  getModulePermissions,
  getScopedNotifications,
  isPendingIntakeIncident,
} from './utils/permissions';
import { ModuleId, StaffNotification } from './types/resilink';
import {
  DisasterIncidentsView,
  FloodMonitoringView,
  OverviewView,
  SituationMapView,
} from './modules/WorkspaceModules';
import {
  AffectedAreasView,
  EvacuationCentersView,
  EvacueesView,
  HouseholdsView,
  RegistrationReviewView,
  ResidentsView,
  RoadblocksRoadsView,
} from './modules/PeoplePlacesModules';
import {
  CommunityUpdatesView,
  HotlinesView,
  IncomingSuppliesView,
  PublicAlertsView,
  ReliefDistributionView,
  ReliefInventoryView,
  ReportsExportsView,
} from './modules/ResponseModules';
import {
  AccessControlView,
  ActivityLogView,
  DepartmentManagementView,
  PersonnelRecordsView,
  PrivateNotificationsView,
  SecurityAccessView,
  SettingsView,
  StaffDirectoryView,
} from './modules/AdminModules';
import {
  DepartmentMonitoringView,
  ExecutiveApprovalCenterView,
} from './modules/ExecutiveModules';

const WorkspaceShell: React.FC = () => {
  const {
    state,
    activeUser,
    activeModule,
    setActiveModule,
    publicPreviewMode,
    isPublicPortal,
    toastMessage,
    markNotificationRead,
  } = useResilink();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [desktopToastNotif, setDesktopToastNotif] = useState<StaffNotification | null>(null);
  const [inspectedToastNotif, setInspectedToastNotif] = useState<StaffNotification | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const toastReadyRef = useRef(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    if (isPublicApp) {
      document.title = 'AGAPAY — Batangas Citizen Disaster Portal';
    } else if (isAdminApp) {
      document.title = 'AGAPAY Command — Batangas PDRRMC Workspace';
    } else {
      document.title = 'AGAPAY — Batangas Disaster Response & Community Resilience';
    }
    const fadeTimer = window.setTimeout(() => {
      setIsFadingOut(true);
    }, 1350);
    const unmountTimer = window.setTimeout(() => {
      setShowSplash(false);
    }, 1750);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(unmountTimer);
    };
  }, []);

  const scopedNotifications = useMemo(
    () => getScopedNotifications(state.notifications, activeUser),
    [state.notifications, activeUser]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      state.notifications.forEach((n) => seenNotifIdsRef.current.add(n.id));
      toastReadyRef.current = true;
    }, 1200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!toastReadyRef.current) {
      state.notifications.forEach((n) => seenNotifIdsRef.current.add(n.id));
      return;
    }
    const newlyArrivedUnread = scopedNotifications.filter(
      (n) => !seenNotifIdsRef.current.has(n.id) && n.status === 'Unread'
    );
    state.notifications.forEach((n) => seenNotifIdsRef.current.add(n.id));
    if (
      newlyArrivedUnread.length > 0 &&
      state.isAuthenticated &&
      !isPublicPortal &&
      !publicPreviewMode
    ) {
      setDesktopToastNotif(newlyArrivedUnread[0]);
    }
  }, [
    scopedNotifications,
    state.notifications,
    state.isAuthenticated,
    isPublicPortal,
    publicPreviewMode,
  ]);

  useEffect(() => {
    if (!desktopToastNotif) return;
    const timer = window.setTimeout(() => {
      setDesktopToastNotif(null);
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [desktopToastNotif]);

  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [activeModule]);

  const unreadNotifCount = scopedNotifications.filter((n) => n.status === 'Unread').length;
  const pendingIncidentCount = state.incidents.filter((i) => isPendingIntakeIncident(i)).length;
  const pendingExecCount = state.executiveRequests.filter(
    (r) => r.status === 'Pending Executive Review'
  ).length;

  const approvalsTargetModule: ModuleId = getModulePermissions(activeUser, 'executive_approvals').visible
    ? 'executive_approvals'
    : getModulePermissions(activeUser, 'reports_exports').visible
    ? 'reports_exports'
    : 'registration_review';

  const renderModule = () => {
    const perms = getModulePermissions(activeUser, activeModule);
    if (!perms.visible && activeModule !== 'settings') {
      const moduleTitle = MODULE_LABELS[activeModule] || activeModule;
      return (
        <div className="max-w-2xl rounded-2xl border border-[#E11D48]/35 bg-[#F6F8FA] dark:bg-[#1E293B] p-6 sm:p-8 space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#E11D48]/12 border border-[#E11D48]/30 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-[#E11D48]" />
            </div>
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#E11D48]/12 border border-[#E11D48]/30 text-[#BE123C] dark:text-rose-300 text-[11px] font-bold">
                <Lock className="w-3 h-3" />
                Division Access Restricted
              </div>
              <h2 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
                {moduleTitle} is outside your division&apos;s scope
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Signed-in account <span className="font-bold">{activeUser.fullName}</span> (
                {activeUser.department} · {activeUser.role}) does not have access to this module
                under the 5-Division permission matrix.
              </p>
            </div>
          </div>
          <div>
            <button
              type="button"
              onClick={() => setActiveModule('overview')}
              className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220]"
            >
              Return to Overview
            </button>
          </div>
        </div>
      );
    }

    switch (activeModule) {
      case 'overview':
        return <OverviewView />;
      case 'executive_approvals':
        return <ExecutiveApprovalCenterView />;
      case 'department_monitoring':
        return <DepartmentMonitoringView />;
      case 'disaster_incidents':
        return <DisasterIncidentsView />;
      case 'situation_map':
        return <SituationMapView />;
      case 'flood_monitoring':
        return <FloodMonitoringView />;
      case 'registration_review':
        return <RegistrationReviewView />;
      case 'residents':
        return <ResidentsView />;
      case 'households':
        return <HouseholdsView />;
      case 'evacuees':
        return <EvacueesView />;
      case 'evacuation_centers':
        return <EvacuationCentersView />;
      case 'affected_areas':
        return <AffectedAreasView />;
      case 'roadblocks_roads':
        return <RoadblocksRoadsView />;
      case 'public_alerts':
        return <PublicAlertsView />;
      case 'community_updates':
        return <CommunityUpdatesView />;
      case 'relief_inventory':
        return <ReliefInventoryView />;
      case 'incoming_supplies':
        return <IncomingSuppliesView />;
      case 'relief_distribution':
        return <ReliefDistributionView />;
      case 'hotlines':
        return <HotlinesView />;
      case 'personnel_records':
        return <PersonnelRecordsView />;
      case 'staff_directory':
        return <StaffDirectoryView />;
      case 'reports_exports':
        return <ReportsExportsView />;
      case 'private_notifications':
        return <PrivateNotificationsView />;
      case 'security_access':
        return <SecurityAccessView />;
      case 'access_control':
        return <AccessControlView />;
      case 'department_management':
        return <DepartmentManagementView />;
      case 'activity_log':
        return <ActivityLogView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <OverviewView />;
    }
  };

  return (
    <>
      {showSplash && (
        <div
          aria-live="polite"
          aria-label="AGAPAY Launching"
          style={{
            position: 'fixed',
            inset: 0,
            width: '100vw',
            height: '100dvh',
            zIndex: 10000,
            backgroundColor: '#0B1220',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            userSelect: 'none',
            transition: 'opacity 400ms ease-out',
            opacity: isFadingOut ? 0 : 1,
            pointerEvents: isFadingOut ? 'none' : 'auto',
          }}
        >
          <style>{`
            @keyframes agapayEmblemPop {
              0% { opacity: 0; transform: scale(0.75); }
              100% { opacity: 1; transform: scale(1); }
            }
            @keyframes agapayRadarRing {
              0% { opacity: 0.65; transform: scale(0.95); }
              100% { opacity: 0; transform: scale(1.65); }
            }
            @keyframes agapayTextRise {
              0% { opacity: 0; transform: translateY(12px); }
              100% { opacity: 1; transform: translateY(0); }
            }
            @keyframes agapayBarFill {
              0% { transform: scaleX(0); }
              100% { transform: scaleX(1); }
            }
            .agapay-splash-emblem svg {
              width: 68px;
              height: 68px;
              display: block;
            }
            @media (min-width: 768px) {
              .agapay-splash-emblem svg {
                width: 78px;
                height: 78px;
              }
            }
          `}</style>

          {/* 1. Shield-Heartbeat Emblem (0ms) */}
          <div
            style={{
              backgroundColor: '#162032',
              border: '1px solid #293548',
              borderRadius: '9999px',
              padding: '18px',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              animation: 'agapayEmblemPop 500ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: '9999px',
                border: '1.5px solid rgba(245, 158, 11, 0.45)',
                animation: 'agapayRadarRing 1.3s ease-out infinite',
                pointerEvents: 'none',
              }}
            />
            <div
              className="agapay-splash-emblem"
              style={{
                color: '#F59E0B',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
                zIndex: 1,
              }}
            >
              <ResilinkLogoMark size={78} />
            </div>
          </div>

          {/* 2. Wordmark & Portal-Specific Subtitle (180ms delay) */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              animation: 'agapayTextRise 500ms ease-out 180ms both',
            }}
          >
            <div
              style={{
                fontSize: 'clamp(2rem, 5vw, 2.75rem)',
                letterSpacing: '0.04em',
                lineHeight: 1.1,
                marginTop: '20px',
                textAlign: 'center',
              }}
            >
              <span style={{ fontWeight: 800, color: '#FFFFFF' }}>AGAP</span>
              <span style={{ fontWeight: 400, color: '#F59E0B' }}>AY</span>
            </div>
            <div
              style={{
                fontSize: 'clamp(0.65rem, 2vw, 0.75rem)',
                letterSpacing: '0.2em',
                color: '#94A3B8',
                textAlign: 'center',
                marginTop: '8px',
                fontWeight: 600,
                textTransform: 'uppercase',
              }}
            >
              {isPublicPortal
                ? 'BATANGAS DISASTER RESPONSE & COMMUNITY RESILIENCE'
                : 'BATANGAS PDRRMC · COMMAND & DISPATCH WORKSPACE'}
            </div>
          </div>

          {/* 3. GPU-Accelerated Loading Bar (250ms delay) */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              animation: 'agapayTextRise 400ms ease-out 250ms both',
            }}
          >
            <div
              style={{
                width: 'min(220px, 65vw)',
                height: '4px',
                borderRadius: '9999px',
                backgroundColor: '#162032',
                overflow: 'hidden',
                marginTop: '28px',
              }}
            >
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  backgroundColor: '#F59E0B',
                  transformOrigin: 'left center',
                  animation: 'agapayBarFill 1.2s cubic-bezier(0.4, 0, 0.2, 1) 250ms both',
                }}
              />
            </div>
            <div
              style={{
                fontSize: '11px',
                color: '#64748B',
                marginTop: '10px',
                textAlign: 'center',
              }}
            >
              {isPublicPortal
                ? 'Initializing Batangas Resilience Network...'
                : 'Connecting to PDRRMC Command Telemetry...'}
            </div>
          </div>
        </div>
      )}

      {!isPublicApp && state.isAuthenticated && <WelcomeAnimationOverlay />}

      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {isPublicApp ? (
        <PublicPortalPreview />
      ) : !isAdminApp && (isPublicPortal || publicPreviewMode) ? (
        <PublicPortalPreview />
      ) : !state.isAuthenticated ? (
        <StaffLoginGate />
      ) : (
        <div className="h-[100dvh] md:h-screen w-screen overflow-hidden flex flex-col bg-[#E5E9EF] dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F1F5F9]">
          <TopBar />
          <OfflineCachedBanner />
          <StaffMobileDrawer
            open={mobileDrawerOpen}
            onClose={() => setMobileDrawerOpen(false)}
          />
          <div className="flex-1 min-h-0 flex overflow-hidden">
            <Sidebar
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            />
            <main
              ref={mainScrollRef}
              className="flex-1 min-w-0 overflow-y-auto overscroll-contain app-scroll pb-24 md:pb-0"
            >
              <div key={activeModule} className="p-3 sm:p-6 max-w-[1440px] w-full mx-auto animate-tab-enter">
                {renderModule()}
              </div>
            </main>
          </div>

          {/* Native Mobile Phone Bottom Navigation Tab Bar (< 768px) */}
          <nav
            aria-label="Mobile Staff Command Navigation"
            className="md:hidden fixed bottom-0 inset-x-0 z-[9990] bg-[#0B1220] border-t border-slate-800 text-white pb-[env(safe-area-inset-bottom)] h-[64px] flex justify-around items-center select-none"
          >
            {(
              [
                {
                  id: 'overview' as ModuleId,
                  label: 'Command',
                  icon: <LayoutDashboard className="w-5 h-5" />,
                  badge: 0,
                  badgeColor: '',
                },
                {
                  id: 'situation_map' as ModuleId,
                  label: 'Map',
                  icon: <MapIcon className="w-5 h-5" />,
                  badge: 0,
                  badgeColor: '',
                },
                {
                  id: 'disaster_incidents' as ModuleId,
                  label: 'Incidents',
                  icon: <AlertTriangle className="w-5 h-5" />,
                  badge: pendingIncidentCount,
                  badgeColor: 'bg-[#E11D48] text-white',
                },
                {
                  id: approvalsTargetModule,
                  label: 'Approvals',
                  icon: <FileCheck2 className="w-5 h-5" />,
                  badge: approvalsTargetModule === 'executive_approvals' ? pendingExecCount : 0,
                  badgeColor: 'bg-[#F59E0B] text-[#0B1220]',
                },
              ] as const
            ).map((tab) => {
              const isActive = activeModule === tab.id;
              return (
                <button
                  key={tab.label}
                  type="button"
                  onClick={() => setActiveModule(tab.id)}
                  className={`relative flex-1 h-full flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-all duration-200 ease-out nav-transition ${
                    isActive ? 'text-[#F59E0B]' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="relative">
                    {tab.icon}
                    {tab.badge > 0 && (
                      <span
                        className={`absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center tabular-nums ${tab.badgeColor}`}
                      >
                        {tab.badge > 99 ? '99+' : tab.badge}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-semibold tracking-tight leading-none">
                    {tab.label}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileDrawerOpen((prev) => !prev)}
              aria-expanded={mobileDrawerOpen}
              aria-label={mobileDrawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className={`relative flex-1 h-full flex flex-col items-center justify-center gap-0.5 transition-transform duration-200 active:scale-90 ${
                mobileDrawerOpen ? 'text-[#F59E0B]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="relative w-5 h-5 flex items-center justify-center">
                <Menu
                  className={`w-5 h-5 absolute inset-0 transition-all duration-200 ${
                    mobileDrawerOpen
                      ? 'opacity-0 rotate-90 scale-75'
                      : 'opacity-100 rotate-0 scale-100'
                  }`}
                />
                <X
                  className={`w-5 h-5 absolute inset-0 transition-all duration-200 ${
                    mobileDrawerOpen
                      ? 'opacity-100 rotate-0 scale-100'
                      : 'opacity-0 -rotate-90 scale-75'
                  }`}
                />
              </span>
              <span className="text-[10px] font-semibold tracking-tight leading-none">
                Menu
              </span>
            </button>
          </nav>

          {/* Native Floating Desktop Notification Toast */}
          {desktopToastNotif && (
            <div
              role="alert"
              className="hidden md:flex fixed bottom-5 right-5 z-[9998] bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700 shadow-2xl rounded-xl p-3 max-w-sm items-start gap-3 active:scale-95 transition-transform"
            >
              <div className="w-8 h-8 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#D97706] dark:text-[#F59E0B] flex items-center justify-center shrink-0 mt-0.5">
                <Bell className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-1.5 py-0.5 rounded bg-[#F59E0B]/18 border border-[#F59E0B]/40 text-[9px] font-bold uppercase tracking-wider text-amber-900 dark:text-[#F59E0B]">
                    Live Alert · {desktopToastNotif.targetDepartment}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDesktopToastNotif(null)}
                    aria-label="Dismiss notification"
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100 line-clamp-1">
                  {desktopToastNotif.title}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-snug">
                  {desktopToastNotif.message}
                </p>
                <div className="pt-1 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (desktopToastNotif.status === 'Unread') {
                        markNotificationRead(desktopToastNotif.id);
                      }
                      setInspectedToastNotif(desktopToastNotif);
                      setDesktopToastNotif(null);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220] text-[11px] font-bold hover:opacity-90"
                  >
                    Inspect
                  </button>
                </div>
              </div>
            </div>
          )}

          <NotificationDetailsModal
            notification={inspectedToastNotif}
            onClose={() => setInspectedToastNotif(null)}
          />
        </div>
      )}

      {/* Toast feedback */}
      {toastMessage && (
        <div
          role="status"
          className={`fixed ${
            desktopToastNotif ? 'bottom-20 md:bottom-36' : 'bottom-20 md:bottom-5'
          } right-4 left-4 sm:left-auto sm:right-5 z-[9999] flex items-center gap-2 px-4 py-2.5 rounded-xl border shadow-lg text-xs font-semibold ${
            toastMessage.tone === 'error'
              ? 'bg-[#E11D48] border-rose-700 text-white'
              : toastMessage.tone === 'info'
              ? 'bg-[#0B1220] border-slate-700 text-slate-100'
              : 'bg-emerald-700 border-emerald-800 text-white'
          }`}
        >
          {toastMessage.tone === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : toastMessage.tone === 'info' ? (
            <Info className="w-4 h-4 text-[#F59E0B] shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}
    </>
  );
};

class WorkspaceErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected workspace initialization error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#0B1220] text-slate-100">
          <div className="max-w-md w-full rounded-2xl border border-slate-700 bg-[#1E293B] p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-[#F59E0B] font-bold text-sm">
              <ShieldAlert className="w-5 h-5" />
              AGAPAY Workspace Recovery
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              The workspace encountered a client initialization issue ({this.state.message}). Resetting local browser cache restores the default Batangas session.
            </p>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.removeItem('resilink_workspace_v1');
                  localStorage.removeItem('resilink_shared_incidents_v1');
                } catch {
                  // Ignore storage errors
                }
                window.location.reload();
              }}
              className="px-4 py-2 rounded-lg bg-[#F59E0B] text-[#0B1220] text-xs font-bold"
            >
              Reset local cache &amp; reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <WorkspaceErrorBoundary>
      <ResilinkProvider>
        <WorkspaceShell />
      </ResilinkProvider>
    </WorkspaceErrorBoundary>
  );
}
