import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  HelpCircle,
  Info,
  Lock,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { AlertLevel } from '../types/resilink';
import { useResilink } from '../context/ResilinkContext';
import { MunicipalityDropdown } from './MunicipalityDropdown';

export { MunicipalityDropdown };

export const AlertBadge: React.FC<{ level: AlertLevel | string }> = ({ level }) => {
  const styles: Record<string, { bg: string; icon: React.ReactNode }> = {
    Severe: {
      bg: 'bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 border-[#E11D48]/30',
      icon: <ShieldAlert className="w-3.5 h-3.5" />,
    },
    Closed: {
      bg: 'bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 border-[#E11D48]/30',
      icon: <ShieldAlert className="w-3.5 h-3.5" />,
    },
    Warning: {
      bg: 'bg-orange-500/15 text-orange-800 dark:text-orange-300 border-orange-500/30',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    Watch: {
      bg: 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    Restricted: {
      bg: 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    Advisory: {
      bg: 'bg-sky-500/12 text-sky-800 dark:text-sky-300 border-sky-500/30',
      icon: <Info className="w-3.5 h-3.5" />,
    },
    Moderate: {
      bg: 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    Open: {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    Safe: {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    Resolved: {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    Approved: {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    Published: {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    Cleared: {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    Delivered: {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    Completed: {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    'Verified & Completed': {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    'Awaiting Head Verification': {
      bg: 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    'Active Duty': {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    Active: {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    'Approved intake': {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    'Approved — Dispatched to DMAD': {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    'Approved · DMAD': {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    'Approved · DMAD / Assigned': {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    'Approved · Executive': {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    Assigned: {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    'Pending DMAD Intake': {
      bg: 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    'Pending Intake Approval': {
      bg: 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    'Queued Locally (Waiting for Signal)': {
      bg: 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    'Queued Locally (Pending Sync)': {
      bg: 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    'Rejected Intake': {
      bg: 'bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 border-[#E11D48]/30',
      icon: <ShieldAlert className="w-3.5 h-3.5" />,
    },
    'Field Deployed': {
      bg: 'bg-sky-500/12 text-sky-800 dark:text-sky-300 border-sky-500/30',
      icon: <Info className="w-3.5 h-3.5" />,
    },
    'In Progress': {
      bg: 'bg-sky-500/12 text-sky-800 dark:text-sky-300 border-sky-500/30',
      icon: <Info className="w-3.5 h-3.5" />,
    },
    Standby: {
      bg: 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    'On Standby': {
      bg: 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    Draft: {
      bg: 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    Pending: {
      bg: 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    'Pending Head Review': {
      bg: 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    'Pending Head Approval': {
      bg: 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    'Under Review': {
      bg: 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    Unread: {
      bg: 'bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 border-[#E11D48]/30',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    Read: {
      bg: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    'Pending Approval': {
      bg: 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    Declined: {
      bg: 'bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 border-[#E11D48]/30',
      icon: <ShieldAlert className="w-3.5 h-3.5" />,
    },
    Rejected: {
      bg: 'bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 border-[#E11D48]/30',
      icon: <ShieldAlert className="w-3.5 h-3.5" />,
    },
    Cancelled: {
      bg: 'bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 border-[#E11D48]/30',
      icon: <ShieldAlert className="w-3.5 h-3.5" />,
    },
    'On Leave': {
      bg: 'bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 border-[#E11D48]/30',
      icon: <ShieldAlert className="w-3.5 h-3.5" />,
    },
  };

  const chosen = styles[level] || {
    bg: 'bg-slate-200/70 dark:bg-slate-700/70 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600',
    icon: <Info className="w-3.5 h-3.5" />,
  };

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded-md border whitespace-nowrap ${chosen.bg}`}
    >
      {chosen.icon}
      <span>{level}</span>
    </span>
  );
};

interface WorkflowBannerProps {
  title: string;
  steps: string[];
  whereItGoes: string;
}

export const WorkflowGuideBanner: React.FC<WorkflowBannerProps> = ({
  title,
  steps,
  whereItGoes,
}) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-4 px-4 py-2.5 text-left hover:bg-slate-200/40 dark:hover:bg-slate-800/60 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <HelpCircle className="w-4 h-4 text-[#F59E0B] shrink-0" />
          <span className="text-xs font-semibold text-[#0F172A] dark:text-slate-100 truncate">
            Before you start · {title}
          </span>
          <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400">
            Steps &amp; where it goes
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0">
          {open ? 'Hide guide' : 'Show guide'}
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      {open && (
        <div className="px-4 pb-3.5 pt-2 border-t border-[#CBD5E1] dark:border-slate-700 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="md:col-span-2 space-y-1.5">
            <div className="font-semibold text-[#0F172A] dark:text-slate-200">
              Recommended workflow steps
            </div>
            <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-300">
              {steps.map((s, idx) => (
                <li key={idx}>{s}</li>
              ))}
            </ol>
          </div>
          <div className="rounded-lg bg-white/80 dark:bg-slate-900/60 border border-[#CBD5E1] dark:border-slate-700 p-3">
            <div className="font-semibold text-[#0F172A] dark:text-slate-200 mb-1">
              Where this data goes
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{whereItGoes}</p>
          </div>
        </div>
      )}
    </div>
  );
};

export interface TableFilterState {
  municipality: string;
  dateFrom: string;
  dateTo: string;
  search: string;
  statusFilter: string;
}

export function useTableFilters(initialStatus = 'All') {
  const [filters, setFilters] = useState<TableFilterState>({
    municipality: 'All Batangas',
    dateFrom: '',
    dateTo: '',
    search: '',
    statusFilter: initialStatus,
  });

  const resetFilters = () =>
    setFilters({
      municipality: 'All Batangas',
      dateFrom: '',
      dateTo: '',
      search: '',
      statusFilter: initialStatus,
    });

  const matchesCommon = (
    municipality: string | undefined,
    dateIso: string | undefined,
    searchableFields: (string | number | undefined)[],
    statusValue?: string
  ) => {
    if (
      filters.municipality !== 'All Batangas' &&
      municipality &&
      municipality !== filters.municipality &&
      municipality !== 'All Batangas'
    ) {
      return false;
    }
    if (filters.statusFilter !== 'All' && statusValue && statusValue !== filters.statusFilter) {
      return false;
    }
    if (dateIso) {
      const datePart = dateIso.slice(0, 10);
      if (filters.dateFrom && datePart < filters.dateFrom) return false;
      if (filters.dateTo && datePart > filters.dateTo) return false;
    }
    if (filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      const hay = searchableFields.filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  return { filters, setFilters, resetFilters, matchesCommon };
}

interface ModuleHeaderBarProps {
  title: string;
  subtitle: string;
  addLabel?: string;
  canWrite?: boolean;
  canAdd?: boolean;
  viewOnly?: boolean;
  lockReason?: string;
  onAdd?: () => void;
  onExportCsv?: () => void;
  extraActions?: React.ReactNode;
}

export const ModuleHeaderBar: React.FC<ModuleHeaderBarProps> = ({
  title,
  subtitle,
  addLabel,
  canWrite = false,
  canAdd,
  viewOnly = false,
  lockReason,
  onAdd,
  onExportCsv,
  extraActions,
}) => {
  const { activeUser } = useResilink();
  const allowAdd = canAdd ?? canWrite;
  const lockLabel =
    lockReason ||
    (viewOnly
      ? 'View Only'
      : activeUser.role === 'Department Staff'
      ? 'Department Head required'
      : 'Read-only oversight');

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100">
            {title}
          </h1>
          {viewOnly && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-md border border-amber-500/40 bg-amber-500/12 text-amber-900 dark:text-amber-200 whitespace-nowrap">
              <Lock className="w-3 h-3 text-[#D97706] dark:text-[#F59E0B]" />
              View Only
            </span>
          )}
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">{subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        {extraActions}
        {onExportCsv && (
          <button
            type="button"
            onClick={onExportCsv}
            className="tactile inline-flex items-center gap-2 px-3.5 min-h-[44px] py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] text-[#0F172A] dark:text-slate-100 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        )}
        {addLabel && onAdd && (
          allowAdd ? (
            <button
              type="button"
              onClick={onAdd}
              className="tactile inline-flex items-center gap-1.5 px-4 min-h-[44px] py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400 shadow-sm whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {addLabel}
            </button>
          ) : (
            <span
              title={lockLabel}
              className="inline-flex items-center gap-1.5 px-3 min-h-[44px] py-2 text-xs font-semibold rounded-lg border border-amber-500/40 bg-amber-500/12 text-amber-900 dark:text-amber-200 whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5 text-[#D97706] dark:text-[#F59E0B] shrink-0" />
              <span>{lockLabel}</span>
            </span>
          )
        )}
      </div>
    </div>
  );
};

interface FilterToolbarProps {
  filters: TableFilterState;
  setFilters: React.Dispatch<React.SetStateAction<TableFilterState>>;
  statusOptions: string[];
  statusLabel?: string;
  searchPlaceholder?: string;
}

export const FilterToolbar: React.FC<FilterToolbarProps> = ({
  filters,
  setFilters,
  statusOptions,
  statusLabel = 'All statuses',
  searchPlaceholder = 'Search records...',
}) => (
  <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
    <div className="lg:col-span-3">
      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
        City / municipality
      </label>
      <MunicipalityDropdown
        includeAllBatangas
        value={filters.municipality}
        onChange={(next) => setFilters((f) => ({ ...f, municipality: next }))}
        ariaLabel="Filter by city or municipality"
      />
    </div>

    <div className="lg:col-span-2">
      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
        From date
      </label>
      <input
        type="date"
        max="2026-12-31"
        value={filters.dateFrom}
        onChange={(e) => {
          const val = e.target.value > '2026-12-31' ? '2026-12-31' : e.target.value;
          setFilters((f) => ({ ...f, dateFrom: val }));
        }}
        className="w-full h-10 px-3 max-sm:text-base sm:text-sm font-sans antialiased rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100"
      />
    </div>

    <div className="lg:col-span-2">
      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
        To date
      </label>
      <input
        type="date"
        max="2026-12-31"
        value={filters.dateTo}
        onChange={(e) => {
          const val = e.target.value > '2026-12-31' ? '2026-12-31' : e.target.value;
          setFilters((f) => ({ ...f, dateTo: val }));
        }}
        className="w-full h-10 px-3 max-sm:text-base sm:text-sm font-sans antialiased rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100"
      />
    </div>

    <div className="lg:col-span-2">
      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
        Filter
      </label>
      <select
        value={filters.statusFilter}
        onChange={(e) => setFilters((f) => ({ ...f, statusFilter: e.target.value }))}
        className="w-full h-10 px-3 max-sm:text-base sm:text-sm font-sans antialiased rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100"
      >
        <option value="All">{statusLabel}</option>
        {statusOptions.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    </div>

    <div className="lg:col-span-3">
      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
        Search
      </label>
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
          placeholder={searchPlaceholder}
          className="w-full h-10 pl-8 pr-3 max-sm:text-base sm:text-sm font-sans antialiased rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100"
        />
      </div>
    </div>
  </div>
);

export const RowActions: React.FC<{
  onView: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  canWrite?: boolean;
  canUpdate?: boolean;
  canDelete?: boolean;
  extraAction?: React.ReactNode;
}> = ({ onView, onEdit, onDelete, canWrite = false, canUpdate, canDelete, extraAction }) => {
  const allowEdit = canUpdate ?? canWrite;
  const allowDelete = canDelete ?? canWrite;

  return (
    <div className="flex items-center justify-end gap-1.5">
      {extraAction}
      <button
        type="button"
        onClick={onView}
        title="View details"
        aria-label="View details"
        className="tactile min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#F59E0B]"
      >
        <Eye className="w-3.5 h-3.5" />
      </button>
      {allowEdit && onEdit && (
        <button
          type="button"
          onClick={onEdit}
          title="Edit record"
          aria-label="Edit record"
          className="tactile min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#F59E0B]"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      )}
      {allowDelete && onDelete && (
        <button
          type="button"
          onClick={onDelete}
          title="Delete record"
          aria-label="Delete record"
          className="tactile min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#E11D48] hover:border-[#E11D48]"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

export const ModalShell: React.FC<{
  open: boolean;
  onClose: () => void;
  onBack?: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}> = ({
  open,
  onClose,
  onBack,
  title,
  subtitle,
  maxWidthClass = 'max-w-2xl',
  footer,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-6 bg-slate-950/60 backdrop-blur-[2px] font-sans antialiased text-slate-900 dark:text-slate-100"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`mobile-sheet-enter relative w-full sm:w-[calc(100vw-1.5rem)] ${maxWidthClass} max-h-[92dvh] sm:max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] shadow-2xl overflow-hidden`}
      >
        <div className="sm:hidden shrink-0 pt-2.5 pb-1 flex justify-center bg-white/80 dark:bg-slate-900/60">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
        </div>
        <div className="shrink-0 flex items-start justify-between gap-2.5 px-4 sm:px-5 pt-2 pb-3.5 sm:py-4 border-b border-[#CBD5E1] dark:border-slate-700 bg-white/80 dark:bg-slate-900/60">
          <div className="flex items-start gap-2.5 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back"
                className="tactile min-h-[44px] px-2.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-[#0F172A] dark:text-slate-100 inline-flex items-center gap-1 shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Back</span>
              </button>
            )}
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-slate-100 leading-snug">
                {title}
              </h3>
              {subtitle && (
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-[#F59E0B] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain app-scroll p-4 sm:p-5 space-y-4">
          {children}
        </div>
        {footer && (
          <div className="shrink-0 px-4 sm:px-5 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] sm:py-3 border-t border-[#CBD5E1] dark:border-slate-700 bg-white/85 dark:bg-slate-900/70">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};

export const DetailViewModal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  fields: { label: string; value: React.ReactNode }[];
  extra?: React.ReactNode;
}> = ({ open, onClose, title, fields, extra }) => (
  <ModalShell open={open} onClose={onClose} title={title} subtitle="Full record inspection">
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {fields.map((f, i) => (
        <div
          key={i}
          className="rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3"
        >
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {f.label}
          </div>
          <div className="text-xs font-medium text-[#0F172A] dark:text-slate-100 mt-1 break-words">
            {f.value ?? '—'}
          </div>
        </div>
      ))}
    </div>
    {extra}
    <div className="flex justify-end pt-2">
      <button
        type="button"
        onClick={onClose}
        className="tactile px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1220] dark:bg-slate-700 text-white"
      >
        Close
      </button>
    </div>
  </ModalShell>
);

export const DeleteConfirmModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  itemName: string;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  reasonValue?: string;
  onReasonChange?: (value: string) => void;
  archiveNotice?: string;
}> = ({
  open,
  onClose,
  onConfirm,
  itemName,
  reasonLabel,
  reasonPlaceholder,
  reasonValue,
  onReasonChange,
  archiveNotice,
}) => (
  <ModalShell
    open={open}
    onClose={onClose}
    title="Confirm deletion"
    subtitle="This action removes the record and records an entry in the Activity log."
    maxWidthClass="max-w-md"
  >
    <p className="text-sm text-[#0F172A] dark:text-slate-200">
      Are you sure you want to delete <span className="font-bold">{itemName}</span>?
    </p>
    {archiveNotice && (
      <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
        {archiveNotice}
      </div>
    )}
    {onReasonChange && (
      <div>
        <label className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1">
          {reasonLabel || 'Deletion reason (optional)'}
        </label>
        <textarea
          rows={2}
          value={reasonValue ?? ''}
          onChange={(e) => onReasonChange(e.target.value)}
          placeholder={reasonPlaceholder || 'Optional audit note (e.g., Duplicate report, Test entry)...'}
          className={FieldTextareaClass}
        />
      </div>
    )}
    <div className="flex items-center justify-end gap-2 pt-2">
      <button
        type="button"
        onClick={onClose}
        className="tactile px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={() => {
          onConfirm();
          onClose();
        }}
        className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#E11D48] text-white hover:bg-rose-700"
      >
        Delete record
      </button>
    </div>
  </ModalShell>
);

export const ReadOnlyNotice: React.FC<{
  moduleName: string;
  role: string;
  reason?: string;
}> = ({ moduleName, role, reason }) => (
  <div className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-2.5 text-xs text-amber-950 dark:text-amber-200 flex items-center gap-2">
    <Lock className="w-4 h-4 text-[#D97706] dark:text-[#F59E0B] shrink-0" />
    <span>
      {reason ? (
        <>
          <span className="font-bold">{role}</span> —{' '}
          <span className="font-semibold">{moduleName}</span>: {reason}
        </>
      ) : role === 'Executive Director' ? (
        <>
          <span className="font-bold">Executive Director · Cross-Department Oversight</span> —{' '}
          <span className="font-semibold">{moduleName}</span> is View Only for executive monitoring and CSV exports.
        </>
      ) : (
        <>
          <span className="font-bold">Department Staff Permissions</span> —{' '}
          <span className="font-semibold">{moduleName}</span> restricts Deletion and Final Head Approval to your Department Head.
        </>
      )}
    </span>
  </div>
);

export const FieldInputClass =
  'w-full min-h-[44px] sm:min-h-[40px] sm:h-10 px-3 max-sm:text-base sm:text-sm font-sans antialiased rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/50';

export const FieldTextareaClass =
  'w-full p-3 max-sm:text-base sm:text-sm font-sans antialiased rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/50';
