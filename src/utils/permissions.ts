import { DepartmentId, ModuleId, StaffMember, StaffNotification } from '../types/resilink';

export interface ModulePermission {
  visible: boolean;
  canView: boolean;
  canAdd: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canApprove: boolean;
  canGenerate: boolean;
  canVerify: boolean;
  viewOnly: boolean;
  reason?: string;
}

const NO_ACCESS: ModulePermission = {
  visible: false,
  canView: false,
  canAdd: false,
  canUpdate: false,
  canDelete: false,
  canApprove: false,
  canGenerate: false,
  canVerify: false,
  viewOnly: false,
  reason: 'Restricted to authorized division',
};

function makeViewOnly(reason = 'View Only'): ModulePermission {
  return {
    visible: true,
    canView: true,
    canAdd: false,
    canUpdate: false,
    canDelete: false,
    canApprove: false,
    canGenerate: false,
    canVerify: false,
    viewOnly: true,
    reason,
  };
}

function makeFullAccess(opts?: {
  canApprove?: boolean;
  canGenerate?: boolean;
  canVerify?: boolean;
}): ModulePermission {
  return {
    visible: true,
    canView: true,
    canAdd: true,
    canUpdate: true,
    canDelete: true,
    canApprove: opts?.canApprove ?? false,
    canGenerate: opts?.canGenerate ?? false,
    canVerify: opts?.canVerify ?? false,
    viewOnly: false,
  };
}

export function getModulePermissions(user: StaffMember, moduleId: ModuleId): ModulePermission {
  if (!user.enabled) return NO_ACCESS;

  // Settings & personal Account Management available to all authenticated users
  if (moduleId === 'settings') {
    return makeFullAccess();
  }

  // Division 5: Executive Director — full unrestricted cross-department command access
  if (user.role === 'Executive Director' || user.department === 'EXEC') {
    return makeFullAccess({ canApprove: true, canGenerate: true, canVerify: true });
  }

  const isHead = user.role === 'Department Head';
  const dept = user.department;

  // Common Dashboard & Map visibility
  if (moduleId === 'overview' || moduleId === 'situation_map') {
    if (dept === 'ISAD' && !isHead) {
      return makeViewOnly('ISAD Staff · View Only Operational Dashboard');
    }
    return {
      visible: true,
      canView: true,
      canAdd: false,
      canUpdate: isHead,
      canDelete: false,
      canApprove: isHead,
      canGenerate: false,
      canVerify: isHead,
      viewOnly: dept === 'ISAD' && !isHead,
    };
  }

  // Executive Approval Center: Staff = Hidden, Dept Head = Recommend/Escalate only, Executive = Final Approve/Reject/Return
  if (moduleId === 'executive_approvals') {
    if (!isHead) return NO_ACCESS;
    return {
      visible: true,
      canView: true,
      canAdd: true, // Submit Major Request / Recommend
      canUpdate: true, // Revise & resubmit own returned requests
      canDelete: false,
      canApprove: false, // Final approval reserved strictly for Executive Director
      canGenerate: false,
      canVerify: false,
      viewOnly: false,
      reason: 'Department Head: Recommend & escalate major requests (Final decision requires Executive Director)',
    };
  }

  // Cross-department Monitoring: Department Heads have Limited read-only cross-dept visibility; Staff hidden
  if (moduleId === 'department_monitoring') {
    if (!isHead) return NO_ACCESS;
    return makeViewOnly('Department Head · Limited Read-Only Cross-Department Visibility (Editing restricted to own dept)');
  }

  // Staff Directory: Limited read-only directory across Staff & Dept Heads
  if (moduleId === 'staff_directory') {
    if (dept === 'CAID' && isHead) return makeFullAccess();
    return makeViewOnly('Read-Only Directory · Cross-department viewing only');
  }

  // Manage Departments (Organizational Management): Staff = Hidden, Dept Head = Hidden, Executive Director = Full
  if (moduleId === 'department_management') {
    return NO_ACCESS;
  }

  // Scoped Staff Notifications: All divisions can view & acknowledge their own dept + ORG-WIDE alerts;
  // Non-ISAD depts can send within their own dept; ISAD Head & EXEC can target any division or ORG-WIDE.
  if (moduleId === 'private_notifications') {
    if (dept === 'ISAD' && isHead) {
      return makeFullAccess();
    }
    if (dept === 'ISAD') {
      return {
        visible: true,
        canView: true,
        canAdd: true,
        canUpdate: true,
        canDelete: false,
        canApprove: false,
        canGenerate: false,
        canVerify: false,
        viewOnly: false,
        reason: 'ISAD Staff: View ISAD/Org-Wide alerts & dispatch internal alerts (Delete locked)',
      };
    }
    return {
      visible: true,
      canView: true,
      canAdd: true,
      canUpdate: true,
      canDelete: false,
      canApprove: false,
      canGenerate: false,
      canVerify: false,
      viewOnly: false,
      reason: `${dept} Scoped Alerts: Sees ${dept} + Org-Wide alerts only; sending restricted to ${dept}`,
    };
  }

  // Division 1: DMAD
  if (dept === 'DMAD') {
    switch (moduleId) {
      case 'disaster_incidents':
        return isHead
          ? makeFullAccess({ canVerify: true, canApprove: true })
          : {
              visible: true,
              canView: true,
              canAdd: true,
              canUpdate: true,
              canDelete: false,
              canApprove: false,
              canGenerate: false,
              canVerify: false,
              viewOnly: false,
              reason: 'DMAD Staff: Add & Update only (Delete & Verification require DMAD Head)',
            };
      case 'affected_areas':
      case 'flood_monitoring':
      case 'roadblocks_roads':
        return isHead
          ? makeFullAccess()
          : {
              visible: true,
              canView: true,
              canAdd: false,
              canUpdate: true,
              canDelete: false,
              canApprove: false,
              canGenerate: false,
              canVerify: false,
              viewOnly: false,
              reason: 'DMAD Staff: View & Update only (Add/Delete require DMAD Head)',
            };
      case 'reports_exports':
        return isHead
          ? {
              visible: true,
              canView: true,
              canAdd: false,
              canUpdate: false,
              canDelete: false,
              canApprove: true,
              canGenerate: true,
              canVerify: true,
              viewOnly: false,
              reason: 'Limited to DMAD department reports only (Organization-wide consolidated reports require Executive Director)',
            }
          : {
              visible: true,
              canView: true,
              canAdd: false,
              canUpdate: false,
              canDelete: false,
              canApprove: false,
              canGenerate: true,
              canVerify: false,
              viewOnly: false,
              reason: 'DMAD Staff: Submit own department reports (Organization-wide reports restricted)',
            };
      default:
        return NO_ACCESS;
    }
  }

  // Division 2: EORMD
  if (dept === 'EORMD') {
    switch (moduleId) {
      case 'evacuation_centers':
      case 'households':
      case 'residents':
      case 'relief_inventory':
      case 'incoming_supplies':
        return isHead
          ? makeFullAccess()
          : {
              visible: true,
              canView: true,
              canAdd: false,
              canUpdate: true,
              canDelete: false,
              canApprove: false,
              canGenerate: false,
              canVerify: false,
              viewOnly: false,
              reason: 'EORMD Staff: View & Update only (Add/Delete require EORMD Head)',
            };
      case 'evacuees':
        return isHead
          ? makeFullAccess()
          : {
              visible: true,
              canView: true,
              canAdd: true,
              canUpdate: true,
              canDelete: false,
              canApprove: false,
              canGenerate: false,
              canVerify: false,
              viewOnly: false,
              reason: 'EORMD Staff: Add, View & Update (Delete requires EORMD Head)',
            };
      case 'relief_distribution':
        return isHead
          ? makeFullAccess({ canApprove: true })
          : {
              visible: true,
              canView: true,
              canAdd: true,
              canUpdate: true,
              canDelete: false,
              canApprove: false,
              canGenerate: false,
              canVerify: false,
              viewOnly: false,
              reason: 'EORMD Staff: Dispatches require EORMD Head approval (Delete locked)',
            };
      case 'reports_exports':
        return isHead
          ? {
              visible: true,
              canView: true,
              canAdd: false,
              canUpdate: false,
              canDelete: false,
              canApprove: true,
              canGenerate: true,
              canVerify: true,
              viewOnly: false,
              reason: 'Limited to EORMD department reports only (Organization-wide consolidated reports require Executive Director)',
            }
          : {
              visible: true,
              canView: true,
              canAdd: false,
              canUpdate: false,
              canDelete: false,
              canApprove: false,
              canGenerate: true,
              canVerify: false,
              viewOnly: false,
              reason: 'EORMD Staff: Submit own department reports (Organization-wide reports restricted)',
            };
      default:
        return NO_ACCESS;
    }
  }

  // Division 3: CAID
  if (dept === 'CAID') {
    switch (moduleId) {
      case 'registration_review':
        return isHead
          ? makeFullAccess({ canApprove: true, canVerify: true })
          : {
              visible: true,
              canView: true,
              canAdd: true,
              canUpdate: true,
              canDelete: false,
              canApprove: false,
              canGenerate: false,
              canVerify: false,
              viewOnly: false,
              reason: 'CAID Staff: Intake & Edit only (Final verification requires CAID Head)',
            };
      case 'public_alerts':
      case 'community_updates':
        return isHead
          ? makeFullAccess({ canApprove: true })
          : {
              visible: true,
              canView: true,
              canAdd: true,
              canUpdate: true,
              canDelete: false,
              canApprove: false,
              canGenerate: false,
              canVerify: false,
              viewOnly: false,
              reason: 'CAID Staff: Saved as Draft / Pending Head Review until CAID Head approves publishing',
            };
      case 'hotlines':
      case 'personnel_records':
        return isHead
          ? makeFullAccess()
          : {
              visible: true,
              canView: true,
              canAdd: false,
              canUpdate: true,
              canDelete: false,
              canApprove: false,
              canGenerate: false,
              canVerify: false,
              viewOnly: false,
              reason: 'CAID Staff: View & Update only (Add/Delete require CAID Head)',
            };
      case 'reports_exports':
        return isHead
          ? {
              visible: true,
              canView: true,
              canAdd: false,
              canUpdate: false,
              canDelete: false,
              canApprove: true,
              canGenerate: true,
              canVerify: true,
              viewOnly: false,
              reason: 'Limited to CAID department reports only (Organization-wide consolidated reports require Executive Director)',
            }
          : {
              visible: true,
              canView: true,
              canAdd: false,
              canUpdate: false,
              canDelete: false,
              canApprove: false,
              canGenerate: true,
              canVerify: false,
              viewOnly: false,
              reason: 'CAID Staff: Submit own department reports (Organization-wide reports restricted)',
            };
      default:
        return NO_ACCESS;
    }
  }

  // Division 4: ISAD
  if (dept === 'ISAD') {
    switch (moduleId) {
      case 'security_access':
        return isHead
          ? makeFullAccess({ canApprove: true })
          : makeViewOnly('ISAD Staff · View Only User & Staff Directory');
      case 'access_control':
        return isHead ? makeFullAccess({ canApprove: true }) : NO_ACCESS;
      case 'activity_log':
        return isHead
          ? makeFullAccess()
          : makeViewOnly('ISAD Staff · View Only System Activity Logs');
      case 'reports_exports':
        return isHead
          ? {
              visible: true,
              canView: true,
              canAdd: false,
              canUpdate: false,
              canDelete: false,
              canApprove: true,
              canGenerate: true,
              canVerify: true,
              viewOnly: false,
              reason: 'Limited to ISAD department reports only (Organization-wide consolidated reports require Executive Director)',
            }
          : {
              visible: true,
              canView: true,
              canAdd: false,
              canUpdate: false,
              canDelete: false,
              canApprove: false,
              canGenerate: true,
              canVerify: false,
              viewOnly: false,
              reason: 'ISAD Staff: Submit own department reports (Organization-wide reports restricted)',
            };
      default:
        return NO_ACCESS;
    }
  }

  // Custom created departments follow standard Staff / Head scoped rules on overview/reports/map
  if (moduleId === 'reports_exports') {
    return isHead
      ? {
          visible: true,
          canView: true,
          canAdd: false,
          canUpdate: false,
          canDelete: false,
          canApprove: true,
          canGenerate: true,
          canVerify: true,
          viewOnly: false,
        }
      : {
          visible: true,
          canView: true,
          canAdd: false,
          canUpdate: false,
          canDelete: false,
          canApprove: false,
          canGenerate: true,
          canVerify: false,
          viewOnly: false,
        };
  }

  return NO_ACCESS;
}

export interface TierComparisonRow {
  capability: string;
  staff: { state: 'allowed' | 'hidden' | 'limited' | 'recommend'; label: string };
  departmentHead: { state: 'allowed' | 'hidden' | 'limited' | 'recommend'; label: string };
  executiveDirector: { state: 'allowed' | 'hidden' | 'limited' | 'recommend'; label: string };
}

export const TIER_ACCESS_MATRIX: TierComparisonRow[] = [
  {
    capability: 'View Department Dashboard',
    staff: { state: 'allowed', label: '✓ (own dept)' },
    departmentHead: { state: 'allowed', label: '✓ (own dept)' },
    executiveDirector: { state: 'allowed', label: '✓ (all depts)' },
  },
  {
    capability: 'Access Assigned Modules',
    staff: { state: 'allowed', label: '✓' },
    departmentHead: { state: 'allowed', label: '✓' },
    executiveDirector: { state: 'allowed', label: '✓' },
  },
  {
    capability: 'Add and Update Records',
    staff: { state: 'allowed', label: '✓ (assigned module rules)' },
    departmentHead: { state: 'allowed', label: '✓' },
    executiveDirector: { state: 'allowed', label: '✓' },
  },
  {
    capability: 'Submit Reports',
    staff: { state: 'allowed', label: '✓' },
    departmentHead: { state: 'allowed', label: '✓' },
    executiveDirector: { state: 'allowed', label: '✓' },
  },
  {
    capability: 'Assign Tasks',
    staff: { state: 'hidden', label: '✗ (hidden)' },
    departmentHead: { state: 'allowed', label: '✓ (within own dept)' },
    executiveDirector: { state: 'allowed', label: '✓ (organization-wide)' },
  },
  {
    capability: 'Monitor Staff Tasks',
    staff: { state: 'hidden', label: '✗ (hidden)' },
    departmentHead: { state: 'allowed', label: '✓ (own dept)' },
    executiveDirector: { state: 'allowed', label: '✓ (all depts)' },
  },
  {
    capability: 'Approve Staff Submissions',
    staff: { state: 'hidden', label: '✗ (hidden)' },
    departmentHead: { state: 'allowed', label: '✓ (own dept)' },
    executiveDirector: { state: 'allowed', label: '✓ (all depts)' },
  },
  {
    capability: 'View Other Departments',
    staff: { state: 'limited', label: 'Limited (read-only directory/map only; other dept modules locked)' },
    departmentHead: { state: 'limited', label: 'Limited (read-only cross-dept visibility; editing restricted to own dept)' },
    executiveDirector: { state: 'allowed', label: '✓ (full cross-department monitoring)' },
  },
  {
    capability: 'Approve Major Requests',
    staff: { state: 'hidden', label: '✗ (hidden)' },
    departmentHead: { state: 'recommend', label: 'Recommend (endorse/escalate to Executive Director)' },
    executiveDirector: { state: 'allowed', label: '✓ (final Approve / Reject / Return for Revision)' },
  },
  {
    capability: 'View Organization-wide Reports',
    staff: { state: 'hidden', label: '✗ (hidden)' },
    departmentHead: { state: 'limited', label: 'Limited (own department reports only)' },
    executiveDirector: { state: 'allowed', label: '✓ (all consolidated reports)' },
  },
  {
    capability: 'Manage Departments',
    staff: { state: 'hidden', label: '✗ (hidden)' },
    departmentHead: { state: 'hidden', label: '✗ (hidden)' },
    executiveDirector: { state: 'allowed', label: '✓ (create/edit departments & assign/change Heads)' },
  },
];

export function canWriteModule(user: StaffMember, moduleId: ModuleId): boolean {
  const perms = getModulePermissions(user, moduleId);
  return perms.canAdd || perms.canUpdate || perms.canDelete || perms.canApprove;
}

export function canManageSecurity(user: StaffMember): boolean {
  return (
    user.enabled &&
    (user.role === 'Executive Director' ||
      user.department === 'EXEC' ||
      (user.department === 'ISAD' && user.role === 'Department Head'))
  );
}

export function canManageDepartmentTasks(user: StaffMember, dept: DepartmentId): boolean {
  return (
    user.enabled &&
    (user.role === 'Executive Director' ||
      user.department === 'EXEC' ||
      (user.role === 'Department Head' && user.department === dept))
  );
}

export function getDepartmentBadgeClasses(dept: DepartmentId): string {
  switch (dept) {
    case 'EXEC':
      return 'bg-[#F59E0B]/20 text-[#F59E0B] border-[#F59E0B]/50';
    case 'DMAD':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/40';
    case 'EORMD':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40';
    case 'CAID':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/40';
    case 'ISAD':
      return 'bg-violet-500/15 text-violet-300 border-violet-500/40';
    default:
      return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40';
  }
}

export function getDepartmentBadgeLightClasses(dept: DepartmentId): string {
  switch (dept) {
    case 'EXEC':
      return 'bg-[#F59E0B]/15 text-amber-900 dark:text-[#F59E0B] border-[#F59E0B]/40';
    case 'DMAD':
      return 'bg-rose-500/12 text-rose-800 dark:text-rose-300 border-rose-500/35';
    case 'EORMD':
      return 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border-emerald-500/35';
    case 'CAID':
      return 'bg-sky-500/12 text-sky-800 dark:text-sky-300 border-sky-500/35';
    case 'ISAD':
      return 'bg-violet-500/12 text-violet-800 dark:text-violet-300 border-violet-500/35';
    default:
      return 'bg-cyan-500/12 text-cyan-800 dark:text-cyan-300 border-cyan-500/35';
  }
}

export function getRoleShortLabel(role: StaffMember['role']): string {
  if (role === 'Executive Director') return 'EXEC DIRECTOR';
  if (role === 'Department Head') return 'DEPT HEAD';
  return 'DEPT STAFF';
}

export function isExecutiveUser(user: StaffMember): boolean {
  return user.role === 'Executive Director' || user.department === 'EXEC';
}

export function canSendCrossDepartmentNotification(user: StaffMember): boolean {
  return (
    user.enabled &&
    (isExecutiveUser(user) || (user.department === 'ISAD' && user.role === 'Department Head'))
  );
}

export function canViewReporterDetails(user: StaffMember | null | undefined): boolean {
  if (!user || !user.enabled) return false;
  return (
    user.role === 'Executive Director' ||
    user.department === 'EXEC' ||
    user.department === 'DMAD' ||
    user.department === 'CAID'
  );
}

export function isNotificationVisibleToUser(
  notification: StaffNotification,
  user: StaffMember
): boolean {
  if (!user.enabled) return false;
  if (isExecutiveUser(user)) return true;
  if (
    Array.isArray(notification.visibleDepartments) &&
    notification.visibleDepartments.includes(user.department)
  ) {
    return true;
  }
  const target = notification.targetDepartment || notification.department || 'ISAD';
  if (
    target === 'DMAD' &&
    user.department === 'CAID' &&
    (notification.category === 'Disaster incidents' ||
      notification.title.startsWith('New citizen incident report:'))
  ) {
    return true;
  }
  return target === user.department || target === 'ORG-WIDE';
}

export function getScopedNotifications(
  notifications: StaffNotification[],
  user: StaffMember
): StaffNotification[] {
  return notifications.filter((n) => isNotificationVisibleToUser(n, user));
}

export function getNotificationDeptBadgeClasses(dept: string): string {
  if (dept === 'ORG-WIDE') {
    return 'bg-slate-700/15 text-slate-800 dark:bg-slate-600/30 dark:text-slate-200 border-slate-500/40';
  }
  return getDepartmentBadgeLightClasses(dept as DepartmentId);
}

export function isPendingIntakeIncident(inc: {
  status?: string;
  intakeStatus?: string;
  intakeStage?: string;
  verifiedByStaff?: boolean;
}): boolean {
  if (inc.intakeStatus === 'Rejected' || inc.status === 'Rejected' || inc.intakeStage === 'Rejected Intake') {
    return false;
  }
  if (
    inc.intakeStatus === 'Approved' ||
    inc.intakeStage === 'Approved · DMAD' ||
    (inc.verifiedByStaff && inc.status !== 'Under Review' && inc.intakeStage !== 'Pending Intake Approval')
  ) {
    return false;
  }
  return (
    inc.status === 'Under Review' ||
    inc.intakeStage === 'Pending Intake Approval' ||
    inc.intakeStatus === 'Pending' ||
    !inc.verifiedByStaff
  );
}

export function sortIncidentsPendingNewestFirst<
  T extends {
    status?: string;
    intakeStatus?: string;
    intakeStage?: string;
    verifiedByStaff?: boolean;
    createdAt?: string;
    updatedAt?: string;
  }
>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const aPending = isPendingIntakeIncident(a) ? 1 : 0;
    const bPending = isPendingIntakeIncident(b) ? 1 : 0;
    if (aPending !== bPending) return bPending - aPending;
    const aTime = Date.parse(a.createdAt || a.updatedAt || '') || 0;
    const bTime = Date.parse(b.createdAt || b.updatedAt || '') || 0;
    return bTime - aTime;
  });
}

