import React, { useMemo, useState } from 'react';
import {
  Archive,
  ChevronDown,
  ChevronUp,
  Clock,
  FileJson,
  FileSpreadsheet,
  MapPin,
  Search,
  ShieldCheck,
  User,
} from 'lucide-react';
import { formatShortDateTime, useResilink } from '../context/ResilinkContext';
import { DeletedIncidentRecord, IncidentCategory } from '../types/resilink';
import { AlertBadge, FieldInputClass, ModalShell, MunicipalityDropdown } from './ModuleChrome';
import { canViewReporterDetails } from '../utils/permissions';
import { downloadCsvFile } from '../utils/csvExport';

interface DeletedIncidentsBackupModalProps {
  open: boolean;
  onClose: () => void;
}

const CATEGORIES: IncidentCategory[] = [
  'Flood',
  'Fire',
  'Earthquake',
  'Landslide',
  'Typhoon',
  'Volcanic',
  'Infrastructure',
];

function getTodayDateSlug(): string {
  return new Date().toISOString().slice(0, 10);
}

export const DeletedIncidentsBackupModal: React.FC<DeletedIncidentsBackupModalProps> = ({
  open,
  onClose,
}) => {
  const { state, activeUser, recordAudit, showToast } = useResilink();
  const allowReporterDetails = canViewReporterDetails(activeUser);

  const [search, setSearch] = useState('');
  const [municipality, setMunicipality] = useState('All Batangas');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const deletedRecords = state.deletedIncidents;

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deletedRecords.filter((rec) => {
      if (municipality !== 'All Batangas' && rec.municipality !== municipality) {
        return false;
      }
      if (categoryFilter !== 'All' && rec.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const hay = [
        rec.title,
        rec.trackingCode,
        rec.receiptCode,
        rec.originalIncidentId,
        rec.areaName,
        rec.municipality,
        rec.category,
        rec.status,
        rec.intakeStage,
        rec.deletedBy,
        rec.deletionReason,
        rec.assignedTeam,
        allowReporterDetails ? rec.reporterName : '',
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [deletedRecords, municipality, categoryFilter, search, allowReporterDetails]);

  const handleDownloadJson = () => {
    const dateSlug = getTodayDateSlug();
    const filename = `agapay-deleted-incidents-backup-${dateSlug}.json`;
    const payload = {
      exportedAt: new Date().toISOString(),
      exportedBy: `${activeUser.fullName} (${activeUser.department} · ${activeUser.role})`,
      sourceCollection: 'deleted_incidents',
      totalRecords: deletedRecords.length,
      records: deletedRecords,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    recordAudit({
      module: 'Disaster incidents',
      action: 'Exported CSV',
      recordTitle: filename,
      summary: `Downloaded JSON backup of ${deletedRecords.length} deleted incident record(s).`,
    });
    showToast(`Downloaded JSON backup (${deletedRecords.length} record${deletedRecords.length === 1 ? '' : 's'})`);
  };

  const handleDownloadCsv = () => {
    const dateSlug = getTodayDateSlug();
    const filename = `agapay-deleted-incidents-backup-${dateSlug}.csv`;
    const headers = [
      'Archive ID',
      'Original Incident ID',
      'Tracking Code',
      'Title',
      'Category',
      'Alert Level',
      'Municipality',
      'Area / Barangay',
      'Original Status',
      'DMAD Intake Status',
      'DMAD Intake Stage',
      'DMAD Verified',
      'DMAD Reviewed By',
      'Executive Approved',
      'Executive Approved By',
      'Assigned Team',
      'Source',
      'Reporter Name',
      'Deleted At',
      'Deleted By',
      'Deletion Reason',
      'Source View',
      'Original Created At',
      'Original Updated At',
    ];

    const rows = deletedRecords.map((rec: DeletedIncidentRecord) => [
      rec.id,
      rec.originalIncidentId,
      rec.trackingCode || rec.receiptCode || '',
      rec.title,
      rec.category,
      rec.alertLevel,
      rec.municipality,
      rec.areaName,
      rec.status,
      rec.intakeStatus || (rec.verifiedByStaff ? 'Approved' : 'Pending'),
      rec.intakeStage || '',
      rec.verifiedByStaff ? 'Yes' : 'No',
      rec.snapshot?.intakeReviewedBy || '',
      rec.executiveSignedOff || rec.executiveSignedOffBy ? 'Yes' : 'No',
      rec.executiveSignedOffBy || '',
      rec.assignedTeam,
      rec.source || rec.snapshot?.source || 'citizen',
      allowReporterDetails ? rec.reporterName || rec.snapshot?.reporterName || '' : 'Restricted',
      rec.deletedAt,
      rec.deletedBy,
      rec.deletionReason || '',
      rec.sourceView || 'disaster_incidents_queue',
      rec.snapshot?.createdAt || '',
      rec.snapshot?.updatedAt || '',
    ]);

    downloadCsvFile(filename, headers, rows);
    recordAudit({
      module: 'Disaster incidents',
      action: 'Exported CSV',
      recordTitle: filename,
      summary: `Downloaded CSV backup of ${deletedRecords.length} deleted incident record(s).`,
    });
    showToast(`Downloaded CSV backup (${deletedRecords.length} record${deletedRecords.length === 1 ? '' : 's'})`);
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Deleted Incidents Archive & Backup"
      subtitle="Audit-ready recovery store for incidents removed from Active Incidents and the Incident Queue."
      maxWidthClass="max-w-5xl"
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-[11px] text-slate-600 dark:text-slate-400">
            Showing <span className="font-bold text-[#0F172A] dark:text-slate-200">{filteredRecords.length}</span> of{' '}
            <span className="font-bold text-[#0F172A] dark:text-slate-200">{deletedRecords.length}</span> archived record(s)
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={deletedRecords.length === 0}
              onClick={handleDownloadJson}
              className="tactile inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-bold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <FileJson className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>Download JSON Backup</span>
            </button>
            <button
              type="button"
              disabled={deletedRecords.length === 0}
              onClick={handleDownloadCsv}
              className="tactile inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Download CSV Backup</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="tactile min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1220] dark:bg-slate-700 text-white"
            >
              Close
            </button>
          </div>
        </div>
      }
    >
      {/* Preservation Notice Banner */}
      <div className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3.5 flex items-start gap-3 text-xs text-amber-950 dark:text-amber-200">
        <Archive className="w-4 h-4 text-[#D97706] dark:text-[#F59E0B] shrink-0 mt-0.5" />
        <div className="space-y-1 leading-relaxed">
          <div className="font-bold">Preserved Backup Guarantee</div>
          <p>
            Deleted records remain preserved in the <span className="font-mono font-semibold">deleted_incidents</span> backup archive and downloadable JSON/CSV exports even after removal from Active Incidents and the Incident Queue. They will never reappear in active operational views.
          </p>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3">
        <div className="sm:col-span-5">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
            Search archive
          </label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Title, tracking code, area, deleted by, reason..."
              className={`${FieldInputClass} pl-8`}
            />
          </div>
        </div>

        <div className="sm:col-span-4">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
            City / municipality
          </label>
          <MunicipalityDropdown
            includeAllBatangas
            value={municipality}
            onChange={setMunicipality}
            ariaLabel="Filter deleted incidents by municipality"
          />
        </div>

        <div className="sm:col-span-3">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
            Category
          </label>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className={FieldInputClass}
          >
            <option value="All">All categories</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Archive List */}
      {filteredRecords.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/40 px-4 py-12 text-center space-y-2">
          <Archive className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="text-sm font-bold text-[#0F172A] dark:text-slate-200">
            {deletedRecords.length === 0
              ? 'No deleted incidents archived yet'
              : 'No archived records match your current search or filters'}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {deletedRecords.length === 0
              ? 'Whenever an authorized staff member deletes an incident from Disaster Incidents, a complete snapshot and audit trail will appear here.'
              : 'Try clearing the search query or switching back to All Batangas.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredRecords.map((rec) => {
            const isExpanded = expandedId === rec.id;
            const intakeLabel =
              rec.intakeStage ||
              (rec.intakeStatus === 'Rejected'
                ? 'Rejected Intake'
                : rec.intakeStatus === 'Approved' || rec.verifiedByStaff
                ? 'Approved · DMAD'
                : 'Pending Intake Approval');

            return (
              <div
                key={rec.id}
                className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/70 overflow-hidden"
              >
                <div className="p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-[#0B1220] text-[#F59E0B]">
                          {rec.trackingCode || rec.receiptCode || rec.originalIncidentId}
                        </span>
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-800 text-[#0F172A] dark:text-slate-200">
                          {rec.category}
                        </span>
                        <AlertBadge level={rec.alertLevel} />
                        <AlertBadge level={rec.status} />
                        <AlertBadge level={intakeLabel} />
                        {(rec.executiveSignedOff || rec.executiveSignedOffBy) && (
                          <AlertBadge level="Approved · Executive" />
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-[#0F172A] dark:text-slate-100 leading-snug">
                        {rec.title}
                      </h4>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : rec.id)}
                      className="tactile inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-800 text-[#0F172A] dark:text-slate-200 hover:border-[#F59E0B] shrink-0"
                    >
                      <span>{isExpanded ? 'Hide snapshot' : 'Inspect snapshot'}</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs">
                    <div className="flex items-start gap-1.5 text-slate-600 dark:text-slate-300">
                      <MapPin className="w-3.5 h-3.5 text-[#F59E0B] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Location
                        </div>
                        <div className="font-medium text-[#0F172A] dark:text-slate-100 truncate">
                          {rec.areaName || 'Unspecified area'}, {rec.municipality}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start gap-1.5 text-slate-600 dark:text-slate-300">
                      <Clock className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Deleted At
                        </div>
                        <div
                          className="font-mono text-[11px] font-semibold text-[#0F172A] dark:text-slate-100"
                          title={rec.deletedAt}
                        >
                          {formatShortDateTime(rec.deletedAt)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start gap-1.5 text-slate-600 dark:text-slate-300">
                      <User className="w-3.5 h-3.5 text-sky-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Deleted By
                        </div>
                        <div className="font-medium text-[#0F172A] dark:text-slate-100 truncate">
                          {rec.deletedBy}
                        </div>
                      </div>
                    </div>
                  </div>

                  {rec.deletionReason && (
                    <div className="rounded-lg border border-rose-500/25 bg-rose-500/8 px-3 py-1.5 text-xs text-rose-900 dark:text-rose-200">
                      <span className="font-bold">Deletion reason:</span> {rec.deletionReason}
                    </div>
                  )}
                </div>

                {isExpanded && (
                  <div className="border-t border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-950/60 p-3.5 space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      <div className="rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5">
                        <div className="text-[10px] font-bold uppercase text-slate-500">
                          Original IDs &amp; Source
                        </div>
                        <div className="font-mono text-[11px] mt-1 text-[#0F172A] dark:text-slate-200 break-all">
                          ID: {rec.originalIncidentId}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                          Source: {rec.source || rec.snapshot?.source || 'citizen'} · View: {rec.sourceView}
                        </div>
                      </div>

                      <div className="rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5">
                        <div className="text-[10px] font-bold uppercase text-slate-500">
                          Assigned Team &amp; Coordinates
                        </div>
                        <div className="font-semibold mt-1 text-[#0F172A] dark:text-slate-200">
                          {rec.assignedTeam || 'Unassigned'}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {Number(rec.snapshot?.lat ?? 14.045).toFixed(4)},{' '}
                          {Number(rec.snapshot?.lng ?? 121.158).toFixed(4)}
                        </div>
                      </div>

                      <div className="rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5">
                        <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3 text-emerald-500" />
                          <span>Approval Context</span>
                        </div>
                        <div className="mt-1 text-[11px] text-[#0F172A] dark:text-slate-200">
                          DMAD: {rec.snapshot?.intakeReviewedBy || (rec.verifiedByStaff ? 'Verified' : 'Unverified')}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                          Executive: {rec.executiveSignedOffBy || 'None'}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-1.5">
                      <div className="text-[10px] font-bold uppercase text-slate-500">
                        Preserved Incident Narrative
                      </div>
                      <p className="text-xs text-[#0F172A] dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {rec.snapshot?.description || 'No detailed narrative recorded.'}
                      </p>
                      {allowReporterDetails && (
                        <div className="pt-1.5 border-t border-[#CBD5E1]/70 dark:border-slate-700/70 text-[11px] text-slate-600 dark:text-slate-300">
                          <span className="font-semibold">Reporter:</span>{' '}
                          {rec.reporterName || rec.snapshot?.reporterName || 'Community Reporter'}{' '}
                          {rec.snapshot?.reporterPhone ? `· ${rec.snapshot.reporterPhone}` : ''}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </ModalShell>
  );
};
