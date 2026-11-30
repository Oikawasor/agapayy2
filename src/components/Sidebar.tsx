import React from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  ClipboardCheck,
  Construction,
  Eye,
  FileCheck2,
  Home,
  IdCard,
  KeyRound,
  LayoutDashboard,
  Lock,
  Map as MapIcon,
  MapPin,
  Megaphone,
  Network,
  Newspaper,
  Package,
  PackagePlus,
  Phone,
  Settings,
  Shield,
  Truck,
  UserCheck,
  Users,
  Waves,
  X,
} from 'lucide-react';
import { useResilink } from '../context/ResilinkContext';
import { ModuleId } from '../types/resilink';
import {
  getModulePermissions,
  getScopedNotifications,
  isPendingIntakeIncident,
} from '../utils/permissions';
import { ResilinkLogoMark } from './ResilinkEmblem';

export const MODULE_LABELS: Record<ModuleId, string> = {
  overview: 'Operational dashboard',
  disaster_incidents: 'Disaster incidents',
  situation_map: 'Situation map',
  flood_monitoring: 'Flood monitoring',
  registration_review: 'Registration review',
  residents: 'Residents',
  households: 'Households',
  evacuees: 'Evacuees',
  evacuation_centers: 'Evacuation centers',
  affected_areas: 'Affected areas',
  roadblocks_roads: 'Roadblocks & roads',
  public_alerts: 'Public alerts',
  community_updates: 'Community updates',
  relief_inventory: 'Relief inventory',
  incoming_supplies: 'Incoming supplies',
  relief_distribution: 'Relief distribution',
  hotlines: 'Hotlines',
  personnel_records: 'Personnel records',
  staff_directory: 'Staff directory',
  reports_exports: 'Reports & exports',
  private_notifications: 'Staff notifications',
  security_access: 'User & staff management',
  access_control: 'Access control',
  department_management: 'Departments & leadership',
  activity_log: 'System monitoring',
  settings: 'Settings',
  executive_approvals: 'Executive approval center',
  department_monitoring: 'Department monitoring',
};

export interface NavGroup {
  group: string;
  items: { id: ModuleId; label: string; icon: React.ReactNode }[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    group: 'COMMAND',
    items: [
      { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
      { id: 'executive_approvals', label: 'Executive approval center', icon: <FileCheck2 className="w-4 h-4" /> },
      { id: 'department_monitoring', label: 'Department monitoring', icon: <Eye className="w-4 h-4" /> },
      { id: 'situation_map', label: 'Situation map', icon: <MapIcon className="w-4 h-4" /> },
    ],
  },
  {
    group: 'DMAD · MONITORING',
    items: [
      { id: 'disaster_incidents', label: 'Disaster incidents', icon: <AlertTriangle className="w-4 h-4" /> },
      { id: 'affected_areas', label: 'Affected areas', icon: <MapPin className="w-4 h-4" /> },
      { id: 'flood_monitoring', label: 'Flood monitoring', icon: <Waves className="w-4 h-4" /> },
      { id: 'roadblocks_roads', label: 'Roadblocks & roads', icon: <Construction className="w-4 h-4" /> },
    ],
  },
  {
    group: 'EORMD · RELIEF & SHELTERS',
    items: [
      { id: 'evacuation_centers', label: 'Evacuation centers', icon: <Building2 className="w-4 h-4" /> },
      { id: 'evacuees', label: 'Evacuees', icon: <UserCheck className="w-4 h-4" /> },
      { id: 'households', label: 'Households', icon: <Home className="w-4 h-4" /> },
      { id: 'residents', label: 'Residents', icon: <Users className="w-4 h-4" /> },
      { id: 'relief_inventory', label: 'Relief inventory', icon: <Package className="w-4 h-4" /> },
      { id: 'incoming_supplies', label: 'Incoming supplies', icon: <PackagePlus className="w-4 h-4" /> },
      { id: 'relief_distribution', label: 'Relief distribution', icon: <Truck className="w-4 h-4" /> },
    ],
  },
  {
    group: 'CAID · COMMUNITY & HR',
    items: [
      { id: 'registration_review', label: 'Registration review', icon: <ClipboardCheck className="w-4 h-4" /> },
      { id: 'public_alerts', label: 'Public alerts', icon: <Megaphone className="w-4 h-4" /> },
      { id: 'community_updates', label: 'Community updates', icon: <Newspaper className="w-4 h-4" /> },
      { id: 'hotlines', label: 'Hotlines', icon: <Phone className="w-4 h-4" /> },
      { id: 'personnel_records', label: 'Personnel records', icon: <IdCard className="w-4 h-4" /> },
      { id: 'staff_directory', label: 'Staff directory', icon: <Users className="w-4 h-4" /> },
    ],
  },
  {
    group: 'ISAD · SYSTEMS & ADMIN',
    items: [
      { id: 'security_access', label: 'User & staff management', icon: <Shield className="w-4 h-4" /> },
      { id: 'access_control', label: 'Access control', icon: <KeyRound className="w-4 h-4" /> },
      { id: 'department_management', label: 'Departments & leadership', icon: <Network className="w-4 h-4" /> },
      { id: 'private_notifications', label: 'Staff notifications', icon: <Bell className="w-4 h-4" /> },
      { id: 'activity_log', label: 'System monitoring', icon: <Activity className="w-4 h-4" /> },
    ],
  },
  {
    group: 'REPORTS & SETTINGS',
    items: [
      { id: 'reports_exports', label: 'Reports & exports', icon: <BarChart3 className="w-4 h-4" /> },
      { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
    ],
  },
];

export const Sidebar: React.FC<{
  collapsed: boolean;
  onToggleCollapse: () => void;
}> = ({ collapsed, onToggleCollapse }) => {
  const { state, activeModule, setActiveModule, activeUser } = useResilink();

  const unreadCount = getScopedNotifications(state.notifications, activeUser).filter(
    (n) => n.status === 'Unread'
  ).length;
  const pendingRegs = state.registrations.filter((r) => r.reviewStatus === 'Pending').length;
  const lowStockCount = state.reliefInventory.filter(
    (i) => i.unitsInStock <= i.lowStockThreshold
  ).length;
  const unverifiedIncidents = state.incidents.filter((i) => isPendingIntakeIncident(i)).length;
  const pendingDist = state.reliefDistributions.filter(
    (d) => d.approvalStatus === 'Pending Head Approval'
  ).length;
  const pendingExecApprovals = state.executiveRequests.filter(
    (r) => r.status === 'Pending Executive Review'
  ).length;

  const visibleGroups = NAV_GROUPS.map((grp) => ({
    ...grp,
    items: grp.items.filter((item) => getModulePermissions(activeUser, item.id).visible),
  })).filter((grp) => grp.items.length > 0);

  return (
    <aside
      className={`max-md:hidden flex shrink-0 h-full bg-[#0B1220] text-white flex-col justify-between overflow-hidden border-r border-slate-800/80 transition-[width] duration-200 select-none ${
        collapsed ? 'w-20' : 'w-64'
      }`}
    >
      <div className="flex-1 min-h-0 flex flex-col">
        {/* Top Brand Header: Gold Shield + AGAPAY + RESPONSE WORKSPACE + Collapse Toggle */}
        <div
          className={`shrink-0 py-3 border-b border-slate-800/80 flex items-center ${
            collapsed ? 'flex-col gap-2 px-2' : 'justify-between px-3.5 gap-2'
          }`}
        >
          <div className={`flex items-center gap-2.5 min-w-0 ${collapsed ? 'justify-center' : ''}`}>
            <ResilinkLogoMark size={30} />
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-sm tracking-tight text-white leading-none whitespace-nowrap">
                  <span>
                    <strong className="font-extrabold">AGAP</strong>
                    <span className="font-normal text-[#F59E0B]">AY</span>
                  </span>
                </div>
                <div className="text-[9px] font-bold tracking-widest text-slate-400 uppercase mt-1 truncate">
                  RESPONSE WORKSPACE
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? 'Expand sidebar (»)' : 'Collapse sidebar («)'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`w-8 h-8 ${
              collapsed ? 'mx-auto' : ''
            } rounded-lg bg-[#162033] hover:bg-[#1E293B] border border-slate-700/80 text-slate-300 hover:text-white flex items-center justify-center transition outline-none focus:outline-none text-xs font-bold shrink-0 cursor-pointer`}
          >
            {collapsed ? '»' : '«'}
          </button>
        </div>

        {/* Independent Scrollable Categorized Navigation */}
        <nav className="flex-1 overflow-y-auto overscroll-contain sidebar-scroll px-2.5 py-3 space-y-5 select-none">
          {visibleGroups.map((grp) => (
            <div key={grp.group}>
              {!collapsed ? (
                <div className="px-2.5 mb-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase truncate">
                  {grp.group}
                </div>
              ) : (
                <div className="mx-2 mb-2 border-t border-slate-800/80" />
              )}
              <div className="space-y-0.5">
                {grp.items.map((item) => {
                  const isActive = activeModule === item.id;
                  const perms = getModulePermissions(activeUser, item.id);
                  const badge =
                    item.id === 'private_notifications' && unreadCount > 0
                      ? unreadCount
                      : item.id === 'registration_review' && pendingRegs > 0
                      ? pendingRegs
                      : item.id === 'relief_inventory' && lowStockCount > 0
                      ? lowStockCount
                      : item.id === 'disaster_incidents' && unverifiedIncidents > 0
                      ? unverifiedIncidents
                      : item.id === 'relief_distribution' && pendingDist > 0
                      ? pendingDist
                      : item.id === 'executive_approvals' && pendingExecApprovals > 0
                      ? pendingExecApprovals
                      : null;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      onClick={() => setActiveModule(item.id)}
                      className={
                        collapsed
                          ? `relative w-10 h-10 mx-auto rounded-xl flex items-center justify-center transition-all duration-200 ease-out nav-transition outline-none focus:outline-none cursor-pointer ${
                              isActive
                                ? 'bg-[#F59E0B] text-[#0B1220] shadow-[0_0_14px_rgba(245,158,11,0.5)]'
                                : 'text-slate-300 hover:bg-[#162033] hover:text-white'
                            }`
                          : `relative w-full flex items-center justify-between gap-2 text-xs whitespace-nowrap transition-all duration-200 ease-out hover:translate-x-0.5 nav-transition outline-none focus:outline-none cursor-pointer ${
                              isActive
                                ? 'bg-[#F59E0B] text-[#0B1220] font-bold rounded-xl px-3 py-2.5 shadow-[0_2px_10px_rgba(245,158,11,0.35)]'
                                : 'font-medium text-slate-300 hover:bg-[#162033] hover:text-white rounded-xl px-3 py-2.5'
                            }`
                      }
                    >
                      <span className="flex items-center gap-2.5 min-w-0 truncate">
                        <span className="shrink-0">{item.icon}</span>
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </span>

                      {collapsed && badge !== null && (
                        <span
                          className={`absolute top-1 right-1.5 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center tabular-nums ${
                            item.id === 'private_notifications'
                              ? 'bg-[#E11D48] text-white'
                              : 'bg-[#F59E0B] text-[#0B1220]'
                          }`}
                        >
                          {badge}
                        </span>
                      )}

                      {!collapsed &&
                        (perms.viewOnly ? (
                          <span
                            title="View Only"
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-bold rounded ${
                              isActive
                                ? 'bg-[#0B1220]/15 text-[#0B1220]'
                                : 'bg-slate-800 text-slate-400 border border-slate-700'
                            }`}
                          >
                            <Lock className="w-2.5 h-2.5" />
                            View Only
                          </span>
                        ) : (
                          badge !== null && (
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-bold rounded-md tabular-nums ${
                                isActive
                                  ? 'bg-[#0B1220] text-[#F59E0B]'
                                  : item.id === 'private_notifications'
                                  ? 'bg-[#E11D48] text-white'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {badge}
                            </span>
                          )
                        ))}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom Workspace Status Footer */}
      <div className="shrink-0 px-3 py-2.5 border-t border-slate-800/80">
        {collapsed ? (
          <div className="flex justify-center" title={`Workspace live · ${activeUser.department}`}>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400 truncate">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              Workspace live
            </span>
            <span className="font-mono text-[10px] font-bold text-[#F59E0B] shrink-0">
              {activeUser.department}
            </span>
          </div>
        )}
      </div>
    </aside>
  );
};

export const StaffMobileDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const { state, activeModule, setActiveModule, activeUser } = useResilink();

  const unreadCount = getScopedNotifications(state.notifications, activeUser).filter(
    (n) => n.status === 'Unread'
  ).length;
  const pendingRegs = state.registrations.filter((r) => r.reviewStatus === 'Pending').length;
  const lowStockCount = state.reliefInventory.filter(
    (i) => i.unitsInStock <= i.lowStockThreshold
  ).length;
  const unverifiedIncidents = state.incidents.filter((i) => isPendingIntakeIncident(i)).length;
  const pendingDist = state.reliefDistributions.filter(
    (d) => d.approvalStatus === 'Pending Head Approval'
  ).length;
  const pendingExecApprovals = state.executiveRequests.filter(
    (r) => r.status === 'Pending Executive Review'
  ).length;

  const visibleGroups = NAV_GROUPS.map((grp) => ({
    ...grp,
    items: grp.items.filter((item) => getModulePermissions(activeUser, item.id).visible),
  })).filter((grp) => grp.items.length > 0);

  let staggerIndex = 0;

  return (
    <div
      className={`fixed inset-0 z-[9995] md:hidden flex ${
        open ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      role="dialog"
      aria-modal={open ? 'true' : undefined}
      aria-hidden={!open}
      aria-label="Staff Response Navigation Drawer"
    >
      <div
        className={`fixed inset-0 bg-[#0B1220]/70 backdrop-blur-sm transition-opacity duration-300 ease-out ${
          open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
      />
      <aside
        className={`relative z-10 w-72 max-w-[85vw] h-full bg-[#0B1220] text-white border-r border-slate-800 flex flex-col justify-between shadow-2xl select-none transform-gpu transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open ? 'translate-x-0 pointer-events-auto' : '-translate-x-full pointer-events-none'
        }`}
      >
        <div className="shrink-0 px-4 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <ResilinkLogoMark size={28} />
            <div className="min-w-0">
              <div className="text-sm tracking-tight text-white leading-none">
                <span>
                  <strong className="font-extrabold">AGAP</strong>
                  <span className="font-normal text-[#F59E0B]">AY</span>
                </span>
              </div>
              <div className="text-[9px] font-bold tracking-widest text-slate-400 uppercase mt-1 truncate">
                RESPONSE WORKSPACE
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            tabIndex={open ? 0 : -1}
            aria-label="Close navigation menu"
            className="w-9 h-9 rounded-lg border border-slate-700 bg-slate-900 flex items-center justify-center text-slate-300 hover:text-white transition-transform duration-200 active:scale-90 cursor-pointer"
          >
            <X
              className={`w-4 h-4 transition-transform duration-200 ${
                open ? 'rotate-0 scale-100' : '-rotate-90 scale-75'
              }`}
            />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto overscroll-contain sidebar-scroll px-3 py-3 space-y-5">
          {visibleGroups.map((grp) => (
            <div key={grp.group}>
              <div className="px-2.5 mb-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase truncate">
                {grp.group}
              </div>
              <div className="space-y-0.5">
                {grp.items.map((item) => {
                  const currentDelay = open ? `${staggerIndex * 50}ms` : '0ms';
                  staggerIndex += 1;
                  const isActive = activeModule === item.id;
                  const badge =
                    item.id === 'private_notifications' && unreadCount > 0
                      ? unreadCount
                      : item.id === 'registration_review' && pendingRegs > 0
                      ? pendingRegs
                      : item.id === 'relief_inventory' && lowStockCount > 0
                      ? lowStockCount
                      : item.id === 'disaster_incidents' && unverifiedIncidents > 0
                      ? unverifiedIncidents
                      : item.id === 'relief_distribution' && pendingDist > 0
                      ? pendingDist
                      : item.id === 'executive_approvals' && pendingExecApprovals > 0
                      ? pendingExecApprovals
                      : null;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      tabIndex={open ? 0 : -1}
                      style={{ transitionDelay: currentDelay }}
                      onClick={() => {
                        setActiveModule(item.id);
                        onClose();
                      }}
                      className={`w-full min-h-[42px] flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs transition-all duration-300 ease-out hover:translate-x-0.5 nav-transition outline-none focus:outline-none ${
                        open ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
                      } ${
                        isActive
                          ? 'bg-[#F59E0B] text-[#0B1220] font-bold shadow-[0_2px_10px_rgba(245,158,11,0.35)]'
                          : 'font-medium text-slate-300 hover:bg-[#162033] hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0 truncate">
                        <span className="shrink-0">{item.icon}</span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      {badge !== null && (
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-bold rounded-md tabular-nums ${
                            isActive
                              ? 'bg-[#0B1220] text-[#F59E0B]'
                              : item.id === 'private_notifications'
                              ? 'bg-[#E11D48] text-white'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="shrink-0 px-4 py-3 border-t border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
          <span className="truncate font-semibold text-slate-200">{activeUser.fullName}</span>
          <span className="font-mono font-bold text-[#F59E0B]">{activeUser.department}</span>
        </div>
      </aside>
    </div>
  );
};
