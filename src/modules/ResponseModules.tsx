import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import { formatShortDateTime, useResilink } from '../context/ResilinkContext';
import {
  AlertLevel,
  CommunityUpdate,
  GeneratedReport,
  Hotline,
  IncomingSupply,
  Municipality,
  PublicAlert,
  ReliefDistribution,
  ReliefItem,
} from '../types/resilink';
import { PHOTO_ASSETS } from '../data/initialData';
import { MUNICIPALITY_COORDS, MapPinPicker } from '../components/LeafletMap';
import { ApprovalInspectionModal } from '../components/ApprovalInspectionModal';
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
import { getDepartmentBadgeLightClasses, getModulePermissions } from '../utils/permissions';
import { downloadCsvFile } from '../utils/csvExport';

// 12. PUBLIC ALERTS MODULE
export const PublicAlertsView: React.FC = () => {
  const {
    state,
    activeUser,
    savePublicAlert,
    approvePublicAlert,
    deletePublicAlert,
    recordAudit,
    showToast,
  } = useResilink();
  const perms = getModulePermissions(activeUser, 'public_alerts');
  const { filters, setFilters, matchesCommon } = useTableFilters('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PublicAlert | null>(null);
  const [viewing, setViewing] = useState<PublicAlert | null>(null);
  const [deleting, setDeleting] = useState<PublicAlert | null>(null);

  const [form, setForm] = useState({
    alertTitle: '',
    areaId: '',
    municipality: '' as Municipality | '',
    alertLevel: 'Watch' as AlertLevel,
    alertType: 'Flood' as PublicAlert['alertType'],
    publicMessage: '',
    guidance: '',
    publishToPublicDashboard: false,
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      alertTitle: '',
      areaId: '',
      municipality: '',
      alertLevel: 'Watch',
      alertType: 'Flood',
      publicMessage: '',
      guidance: 'Follow verified local emergency instructions.',
      publishToPublicDashboard: perms.canApprove,
    });
    setModalOpen(true);
  };

  const openEdit = (a: PublicAlert) => {
    setEditing(a);
    setForm({
      alertTitle: a.alertTitle,
      areaId: a.areaId,
      municipality: a.municipality,
      alertLevel: a.alertLevel,
      alertType: a.alertType,
      publicMessage: a.publicMessage,
      guidance: a.guidance,
      publishToPublicDashboard: a.publishToPublicDashboard,
    });
    setModalOpen(true);
  };

  const filtered = useMemo(
    () =>
      state.publicAlerts.filter((a) =>
        matchesCommon(
          a.municipality,
          a.updatedAt,
          [a.alertTitle, a.areaName, a.publicMessage, a.alertType],
          a.alertLevel
        )
      ),
    [state.publicAlerts, filters]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.alertTitle.trim() || !form.publicMessage.trim()) {
      showToast('Alert title and public message are required', 'error');
      return;
    }
    if (!form.municipality) {
      showToast('Please choose a city / municipality', 'error');
      return;
    }
    savePublicAlert({
      id: editing?.id,
      ...form,
      municipality: form.municipality as Municipality,
    });
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-public-alerts.csv',
      ['Alert Title', 'Area', 'Municipality', 'Alert Level', 'Alert Type', 'Public Dashboard', 'Message'],
      filtered.map((a) => [
        a.alertTitle,
        a.areaName,
        a.municipality,
        a.alertLevel,
        a.alertType,
        a.publishToPublicDashboard ? 'Yes' : 'No',
        a.publicMessage,
      ])
    );
    recordAudit({
      module: 'Public alerts',
      action: 'Exported CSV',
      recordTitle: 'resilink-public-alerts.csv',
      summary: `Exported ${filtered.length} public alerts.`,
    });
    showToast('Exported public alerts CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Public alerts"
        subtitle="Publish official advisories, flood bulletins, and emergency guidance to the Community Portal."
        addLabel="Add alert"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
      />

      {(perms.viewOnly || !perms.canDelete || !perms.canApprove) && (
        <ReadOnlyNotice moduleName="Public alerts" role={activeUser.role} reason={perms.reason} />
      )}

      <WorkflowGuideBanner
        title="Official advisory broadcasting"
        steps={[
          'Compose an Alert title and link it to an Affected area.',
          'Select the Alert level and write clear citizen Guidance.',
          'Check Publish to public dashboard to display it immediately on the Public Advisories feed.',
        ]}
        whereItGoes="Published alerts appear on the Overview banner, Situation map Alerts layer, and Public Advisories view."
      />

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Advisory', 'Watch', 'Warning', 'Severe']}
        statusLabel="All alert levels"
        searchPlaceholder="Search alert title, area, message..."
      />

      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Alert title</th>
                <th className="px-4 py-3">Area</th>
                <th className="px-4 py-3">Alert level</th>
                <th className="px-4 py-3">Approval &amp; visibility</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {filtered.map((a) => {
                const approvalBadge =
                  a.approvalStatus ||
                  (a.publishToPublicDashboard ? 'Approved' : 'Pending Head Review');
                const needsApproval =
                  approvalBadge === 'Pending Head Review' || !a.publishToPublicDashboard;

                return (
                  <tr key={a.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#0F172A] dark:text-slate-100">
                        {a.alertTitle}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[300px]">
                        {a.alertType} · {a.publicMessage}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{a.areaName}</div>
                      <div className="text-[11px] text-slate-500">{a.municipality}</div>
                    </td>
                    <td className="px-4 py-3">
                      <AlertBadge level={a.alertLevel} />
                    </td>
                    <td className="px-4 py-3 space-y-1">
                      <AlertBadge level={approvalBadge} />
                      <div className="text-[11px] text-slate-500">
                        {a.publishToPublicDashboard ? 'Live on Public Portal' : 'Hidden (Draft)'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <RowActions
                        canUpdate={perms.canUpdate}
                        canDelete={perms.canDelete}
                        onView={() => setViewing(a)}
                        onEdit={() => openEdit(a)}
                        onDelete={() => setDeleting(a)}
                        extraAction={
                          perms.canApprove && needsApproval ? (
                            <button
                              type="button"
                              onClick={() => approvePublicAlert(a.id)}
                              title="Approve & publish to Community Portal (CAID Head)"
                              className="tactile inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Approve &amp; Publish
                            </button>
                          ) : null
                        }
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit public alert' : 'Add public alert'}
        subtitle="Configure alert level and public visibility."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Alert title *</label>
              <input
                required
                value={form.alertTitle}
                onChange={(e) => setForm((f) => ({ ...f, alertTitle: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">City / municipality *</label>
              <MunicipalityDropdown
                value={form.municipality}
                onChange={(next) =>
                  setForm((f) => ({ ...f, municipality: next as Municipality }))
                }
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Alert level *</label>
              <select
                value={form.alertLevel}
                onChange={(e) =>
                  setForm((f) => ({ ...f, alertLevel: e.target.value as AlertLevel }))
                }
                className={FieldInputClass}
              >
                {['Advisory', 'Watch', 'Warning', 'Severe'].map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Alert type</label>
              <select
                value={form.alertType}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    alertType: e.target.value as PublicAlert['alertType'],
                  }))
                }
                className={FieldInputClass}
              >
                {['Flood', 'Typhoon', 'Volcanic', 'Earthquake', 'Road', 'General'].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Public message *</label>
            <textarea
              rows={2}
              required
              value={form.publicMessage}
              onChange={(e) => setForm((f) => ({ ...f, publicMessage: e.target.value }))}
              className={FieldTextareaClass}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Guidance / safety instruction</label>
            <input
              value={form.guidance}
              onChange={(e) => setForm((f) => ({ ...f, guidance: e.target.value }))}
              className={FieldInputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label
              className={`flex items-center gap-2 text-xs font-semibold ${
                perms.canApprove ? 'cursor-pointer' : 'opacity-70 cursor-not-allowed'
              }`}
            >
              <input
                type="checkbox"
                disabled={!perms.canApprove}
                checked={perms.canApprove ? form.publishToPublicDashboard : false}
                onChange={(e) =>
                  setForm((f) => ({ ...f, publishToPublicDashboard: e.target.checked }))
                }
                className="w-4 h-4 rounded accent-[#F59E0B]"
              />
              Publish to public dashboard *
            </label>
            {!perms.canApprove && (
              <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-lg px-2.5 py-1.5">
                Saved as Draft / Pending Head Review — CAID Head approval required to publish publicly.
              </p>
            )}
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
              {editing ? 'Save alert' : perms.canApprove ? 'Publish alert' : 'Save Draft for Review'}
            </button>
          </div>
        </form>
      </ModalShell>

      <DetailViewModal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.alertTitle || 'Public alert'}
        fields={
          viewing
            ? [
                { label: 'Area', value: `${viewing.areaName} (${viewing.municipality})` },
                { label: 'Alert level', value: <AlertBadge level={viewing.alertLevel} /> },
                { label: 'Alert type', value: viewing.alertType },
                { label: 'Published to public', value: viewing.publishToPublicDashboard ? 'Yes' : 'No' },
                { label: 'Public message', value: viewing.publicMessage },
                { label: 'Guidance', value: viewing.guidance },
              ]
            : []
        }
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deletePublicAlert(deleting.id)}
        itemName={deleting?.alertTitle || ''}
      />
    </div>
  );
};

// 13. COMMUNITY UPDATES MODULE
export const CommunityUpdatesView: React.FC = () => {
  const {
    state,
    activeUser,
    saveCommunityUpdate,
    approveCommunityUpdate,
    deleteCommunityUpdate,
    recordAudit,
    showToast,
  } = useResilink();
  const perms = getModulePermissions(activeUser, 'community_updates');
  const { filters, setFilters, matchesCommon } = useTableFilters('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CommunityUpdate | null>(null);
  const [viewing, setViewing] = useState<CommunityUpdate | null>(null);
  const [deleting, setDeleting] = useState<CommunityUpdate | null>(null);
  const [includePin, setIncludePin] = useState(true);

  const [form, setForm] = useState({
    municipality: 'Malvar' as Municipality,
    postTitle: '',
    barangay: '',
    landmark: '',
    updateType: 'Flood' as CommunityUpdate['updateType'],
    authorUnit: 'Malvar MDRRMO Field Team',
    summary: '',
    photoCaption: '',
    photoUrl: PHOTO_ASSETS.roadMalvar,
    publicPost: false,
    publicationStatus: 'Draft' as CommunityUpdate['publicationStatus'],
    photoPrivacyConfirmed: true,
    lat: 14.0485,
    lng: 121.1585,
    linkedCenterId: '',
  });

  const openCreate = () => {
    setEditing(null);
    setIncludePin(true);
    setForm({
      municipality: 'Malvar',
      postTitle: '',
      barangay: '',
      landmark: '',
      updateType: 'Flood',
      authorUnit: 'Malvar MDRRMO Field Team',
      summary: '',
      photoCaption: '',
      photoUrl: PHOTO_ASSETS.roadMalvar,
      publicPost: perms.canApprove,
      publicationStatus: perms.canApprove ? 'Published' : 'Draft',
      photoPrivacyConfirmed: true,
      lat: 14.0485,
      lng: 121.1585,
      linkedCenterId: '',
    });
    setModalOpen(true);
  };

  const openEdit = (p: CommunityUpdate) => {
    setEditing(p);
    setIncludePin(Boolean(p.lat && p.lng));
    setForm({
      municipality: p.municipality,
      postTitle: p.postTitle,
      barangay: p.barangay,
      landmark: p.landmark,
      updateType: p.updateType,
      authorUnit: p.authorUnit,
      summary: p.summary,
      photoCaption: p.photoCaption,
      photoUrl: p.photoUrl || PHOTO_ASSETS.roadMalvar,
      publicPost: p.publicPost,
      publicationStatus: p.publicationStatus,
      photoPrivacyConfirmed: p.photoPrivacyConfirmed,
      lat: p.lat ?? 14.0485,
      lng: p.lng ?? 121.1585,
      linkedCenterId: p.linkedCenterId || '',
    });
    setModalOpen(true);
  };

  const filtered = useMemo(
    () =>
      state.communityUpdates.filter((p) =>
        matchesCommon(
          p.municipality,
          p.lastUpdate,
          [p.postTitle, p.barangay, p.landmark, p.updateType, p.summary],
          p.publicationStatus
        )
      ),
    [state.communityUpdates, filters]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.municipality) {
      showToast('Please choose a city / municipality', 'error');
      return;
    }
    if (!form.postTitle.trim() || !form.summary.trim()) {
      showToast('Post title and field summary are required', 'error');
      return;
    }
    saveCommunityUpdate({
      id: editing?.id,
      ...form,
      municipality: form.municipality as Municipality,
      lat: includePin ? form.lat : undefined,
      lng: includePin ? form.lng : undefined,
    });
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-community-updates.csv',
      ['Post Title', 'Municipality', 'Barangay', 'Landmark', 'Update Type', 'Publication Status', 'Public Post', 'Last Update'],
      filtered.map((p) => [
        p.postTitle,
        p.municipality,
        p.barangay,
        p.landmark,
        p.updateType,
        p.publicationStatus,
        p.publicPost ? 'Yes' : 'No',
        p.lastUpdate,
      ])
    );
    recordAudit({
      module: 'Community updates',
      action: 'Exported CSV',
      recordTitle: 'resilink-community-updates.csv',
      summary: `Exported ${filtered.length} community updates.`,
    });
    showToast('Exported community updates CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Community updates"
        subtitle="Publish verified field photos, landmark notes, and situational dispatches."
        addLabel="Add post"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
      />

      {(perms.viewOnly || !perms.canDelete || !perms.canApprove) && (
        <ReadOnlyNotice
          moduleName="Community updates"
          role={activeUser.role}
          reason={perms.reason}
        />
      )}

      <WorkflowGuideBanner
        title="Verified field updates & photo privacy"
        steps={[
          'Draft a post with City / municipality, Barangay, Landmark, and Disaster / update type.',
          'Confirm Photo privacy permission before attaching field imagery.',
          'Set Publication status to Published and check Public post to feature it on the Community updates feed.',
        ]}
        whereItGoes="Published posts appear in Public View -> Community updates and on the Situation map Posts layer."
      />

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Draft', 'Published', 'Archived']}
        statusLabel="All publication statuses"
        searchPlaceholder="Search post title, barangay, landmark..."
      />

      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Post title</th>
                <th className="px-4 py-3">City / municipality</th>
                <th className="px-4 py-3">Disaster / update type</th>
                <th className="px-4 py-3">Publication status</th>
                <th className="px-4 py-3">Last update</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {filtered.map((p) => {
                const approvalBadge =
                  p.approvalStatus ||
                  (p.publicationStatus === 'Published' ? 'Approved' : 'Pending Head Review');
                const needsApproval =
                  approvalBadge === 'Pending Head Review' || p.publicationStatus !== 'Published';

                return (
                  <tr key={p.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#0F172A] dark:text-slate-100">
                        {p.postTitle}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {p.barangay ? `Brgy. ${p.barangay} · ` : ''}
                        {p.landmark}
                      </div>
                    </td>
                    <td className="px-4 py-3">{p.municipality}</td>
                    <td className="px-4 py-3">{p.updateType}</td>
                    <td className="px-4 py-3 space-y-1">
                      <AlertBadge level={p.publicationStatus} />
                      {approvalBadge === 'Pending Head Review' && (
                        <div>
                          <AlertBadge level="Pending Head Review" />
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      {formatShortDateTime(p.lastUpdate)}
                    </td>
                    <td className="px-4 py-3">
                      <RowActions
                        canUpdate={perms.canUpdate}
                        canDelete={perms.canDelete}
                        onView={() => setViewing(p)}
                        onEdit={() => openEdit(p)}
                        onDelete={() => setDeleting(p)}
                        extraAction={
                          perms.canApprove && needsApproval ? (
                            <button
                              type="button"
                              onClick={() => approveCommunityUpdate(p.id)}
                              title="Approve & publish community post (CAID Head)"
                              className="tactile inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Approve &amp; Publish
                            </button>
                          ) : null
                        }
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit community update' : 'Add community update'}
        subtitle="Field photo dispatches require privacy confirmation before public release."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              <label className="block text-xs font-semibold mb-1">Disaster / update type *</label>
              <select
                value={form.updateType}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    updateType: e.target.value as CommunityUpdate['updateType'],
                  }))
                }
                className={FieldInputClass}
              >
                {['Flood', 'Shelter Update', 'Road Update', 'Relief Ops', 'Volcanic', 'Weather Advisory'].map(
                  (t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Post title *</label>
            <input
              required
              value={form.postTitle}
              onChange={(e) => setForm((f) => ({ ...f, postTitle: e.target.value }))}
              className={FieldInputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Barangay</label>
              <input
                value={form.barangay}
                onChange={(e) => setForm((f) => ({ ...f, barangay: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Specific place / landmark</label>
              <input
                value={form.landmark}
                onChange={(e) => setForm((f) => ({ ...f, landmark: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Field summary *</label>
            <textarea
              rows={3}
              required
              value={form.summary}
              onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
              className={FieldTextareaClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Field photo</label>
              <select
                value={form.photoUrl}
                onChange={(e) => setForm((f) => ({ ...f, photoUrl: e.target.value }))}
                className={FieldInputClass}
              >
                <option value={PHOTO_ASSETS.roadMalvar}>Malvar Highway Marshals Photo</option>
                <option value={PHOTO_ASSETS.evacCenter}>Evacuation Center Bay Photo</option>
                <option value={PHOTO_ASSETS.riverGauge}>River Gauge Staff Photo</option>
                <option value={PHOTO_ASSETS.taalLake}>Taal Lakeshore Perimeter Photo</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Publication status *</label>
              <select
                value={perms.canApprove ? form.publicationStatus : 'Draft'}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    publicationStatus: e.target.value as CommunityUpdate['publicationStatus'],
                  }))
                }
                className={FieldInputClass}
              >
                <option value="Draft">Draft (Pending Head Review)</option>
                <option value="Published" disabled={!perms.canApprove}>
                  Published {!perms.canApprove ? '(CAID Head only)' : ''}
                </option>
                <option value="Archived" disabled={!perms.canApprove}>
                  Archived {!perms.canApprove ? '(CAID Head only)' : ''}
                </option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Optional center link</label>
              <select
                value={form.linkedCenterId}
                onChange={(e) => setForm((f) => ({ ...f, linkedCenterId: e.target.value }))}
                className={FieldInputClass}
              >
                <option value="">None</option>
                {state.evacuationCenters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.centerName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Photo caption</label>
              <input
                value={form.photoCaption}
                onChange={(e) => setForm((f) => ({ ...f, photoCaption: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-1">
            <label
              className={`flex items-center gap-2 text-xs font-semibold ${
                perms.canApprove ? 'cursor-pointer' : 'opacity-70 cursor-not-allowed'
              }`}
            >
              <input
                type="checkbox"
                disabled={!perms.canApprove}
                checked={perms.canApprove ? form.publicPost : false}
                onChange={(e) => setForm((f) => ({ ...f, publicPost: e.target.checked }))}
                className="w-4 h-4 rounded accent-[#F59E0B]"
              />
              Public post *
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={form.photoPrivacyConfirmed}
                onChange={(e) =>
                  setForm((f) => ({ ...f, photoPrivacyConfirmed: e.target.checked }))
                }
                className="w-4 h-4 rounded accent-[#F59E0B]"
              />
              Photo privacy permission confirmed
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={includePin}
                onChange={(e) => setIncludePin(e.target.checked)}
                className="w-4 h-4 rounded accent-[#F59E0B]"
              />
              Attach map pin
            </label>
          </div>

          {!perms.canApprove && (
            <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-lg px-2.5 py-1.5">
              Saved as Draft / Pending Head Review — CAID Head approval required to publish publicly.
            </p>
          )}

          {includePin && (
            <MapPinPicker
              lat={form.lat}
              lng={form.lng}
              municipality={form.municipality}
              onChange={(lat, lng) => setForm((f) => ({ ...f, lat, lng }))}
              label="Optional map link pin"
            />
          )}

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
              {editing ? 'Save post' : 'Create post'}
            </button>
          </div>
        </form>
      </ModalShell>

      <DetailViewModal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.postTitle || 'Community update'}
        fields={
          viewing
            ? [
                { label: 'Municipality', value: viewing.municipality },
                { label: 'Barangay / Landmark', value: `${viewing.barangay || '—'} · ${viewing.landmark || '—'}` },
                { label: 'Update type', value: viewing.updateType },
                { label: 'Publication status', value: <AlertBadge level={viewing.publicationStatus} /> },
                { label: 'Summary', value: viewing.summary },
                { label: 'Author unit', value: viewing.authorUnit },
              ]
            : []
        }
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteCommunityUpdate(deleting.id)}
        itemName={deleting?.postTitle || ''}
      />
    </div>
  );
};

// 14. RELIEF INVENTORY MODULE
export const ReliefInventoryView: React.FC = () => {
  const { state, activeUser, saveReliefItem, deleteReliefItem, recordAudit, showToast } =
    useResilink();
  const perms = getModulePermissions(activeUser, 'relief_inventory');
  const { filters, setFilters, matchesCommon } = useTableFilters('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ReliefItem | null>(null);
  const [viewing, setViewing] = useState<ReliefItem | null>(null);
  const [deleting, setDeleting] = useState<ReliefItem | null>(null);

  const [form, setForm] = useState({
    itemName: '',
    category: 'Food' as ReliefItem['category'],
    unitsInStock: 100,
    unit: 'packs',
    lowStockThreshold: 50,
    storageLocation: '',
    expiryDate: '2027-06-01',
    stockCondition: 'Good' as ReliefItem['stockCondition'],
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      itemName: '',
      category: 'Food',
      unitsInStock: 100,
      unit: 'packs',
      lowStockThreshold: 50,
      storageLocation: 'Provincial Warehouse A — Batangas City',
      expiryDate: '2027-06-01',
      stockCondition: 'Good',
    });
    setModalOpen(true);
  };

  const openEdit = (item: ReliefItem) => {
    setEditing(item);
    setForm({
      itemName: item.itemName,
      category: item.category,
      unitsInStock: item.unitsInStock,
      unit: item.unit,
      lowStockThreshold: item.lowStockThreshold,
      storageLocation: item.storageLocation,
      expiryDate: item.expiryDate,
      stockCondition: item.stockCondition,
    });
    setModalOpen(true);
  };

  const filtered = useMemo(
    () =>
      state.reliefInventory.filter((i) =>
        matchesCommon(
          undefined,
          i.updatedAt,
          [i.itemName, i.category, i.storageLocation, i.stockCondition],
          i.category
        )
      ),
    [state.reliefInventory, filters]
  );

  const lowStockItems = state.reliefInventory.filter(
    (i) => i.unitsInStock <= i.lowStockThreshold
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.itemName.trim() || !form.storageLocation.trim()) {
      showToast('Item name and storage location are required', 'error');
      return;
    }
    saveReliefItem({ id: editing?.id, ...form });
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-relief-inventory.csv',
      ['Item Name', 'Category', 'Units in Stock', 'Unit', 'Low-Stock Threshold', 'Storage Location', 'Expiry Date', 'Condition'],
      filtered.map((i) => [
        i.itemName,
        i.category,
        i.unitsInStock,
        i.unit,
        i.lowStockThreshold,
        i.storageLocation,
        i.expiryDate,
        i.stockCondition,
      ])
    );
    recordAudit({
      module: 'Relief inventory',
      action: 'Exported CSV',
      recordTitle: 'resilink-relief-inventory.csv',
      summary: `Exported ${filtered.length} inventory items.`,
    });
    showToast('Exported relief inventory CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Relief inventory"
        subtitle="Track warehouse stock levels, expiry dates, and automated low-stock threshold alerts."
        addLabel="Add inventory item"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
      />

      {(perms.viewOnly || !perms.canAdd || !perms.canDelete) && (
        <ReadOnlyNotice
          moduleName="Relief inventory"
          role={activeUser.role}
          reason={perms.reason}
        />
      )}

      {lowStockItems.length > 0 && (
        <div className="rounded-xl border border-[#E11D48]/35 bg-[#E11D48]/10 px-4 py-3 text-xs text-[#BE123C] dark:text-rose-200 flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-[#E11D48] shrink-0" />
          <span>
            <span className="font-bold">Low-stock alert:</span>{' '}
            {lowStockItems.map((i) => `${i.itemName} (${i.unitsInStock}/${i.lowStockThreshold} ${i.unit})`).join(' · ')}
          </span>
        </div>
      )}

      <WorkflowGuideBanner
        title="Warehouse stock tracking"
        steps={[
          'Register supply items with a Low-stock threshold and Storage location.',
          'Log donations in Incoming supplies to automatically add to Units in stock.',
          'Dispatched allocations in Relief distribution automatically deduct from stock.',
        ]}
        whereItGoes="Stock totals feed Overview metrics and validate available quantities during Relief distribution."
      />

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Food', 'Essentials', 'Medical', 'Water']}
        statusLabel="All categories"
        searchPlaceholder="Search item name or warehouse..."
      />

      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Item name</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3 text-right">Units in stock</th>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3">Storage location</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {filtered.map((item) => {
                const isLow = item.unitsInStock <= item.lowStockThreshold;
                return (
                  <tr key={item.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#0F172A] dark:text-slate-100">
                        {item.itemName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Threshold: {item.lowStockThreshold} · {item.stockCondition}
                        {item.expiryDate ? ` · Exp: ${item.expiryDate}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3">{item.category}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                      <span className={isLow ? 'text-[#E11D48]' : ''}>
                        {item.unitsInStock.toLocaleString()}
                      </span>
                      {isLow && (
                        <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#E11D48]/15 text-[#E11D48]">
                          LOW
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">{item.unit}</td>
                    <td className="px-4 py-3">{item.storageLocation}</td>
                    <td className="px-4 py-3">
                      <RowActions
                        canUpdate={perms.canUpdate}
                        canDelete={perms.canDelete}
                        onView={() => setViewing(item)}
                        onEdit={() => openEdit(item)}
                        onDelete={() => setDeleting(item)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit inventory item' : 'Add inventory item'}
        subtitle="Set stock counts and low-stock alert thresholds."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Item name *</label>
              <input
                required
                value={form.itemName}
                onChange={(e) => setForm((f) => ({ ...f, itemName: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category *</label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm((f) => ({ ...f, category: e.target.value as ReliefItem['category'] }))
                }
                className={FieldInputClass}
              >
                <option value="Food">Food</option>
                <option value="Essentials">Essentials</option>
                <option value="Medical">Medical</option>
                <option value="Water">Water</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Units in stock *</label>
              <input
                type="number"
                required
                min={0}
                value={form.unitsInStock}
                onChange={(e) => setForm((f) => ({ ...f, unitsInStock: Number(e.target.value) }))}
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Unit *</label>
              <input
                required
                value={form.unit}
                onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                placeholder="packs, jugs, boxes..."
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Low-stock threshold *</label>
              <input
                type="number"
                required
                min={0}
                value={form.lowStockThreshold}
                onChange={(e) =>
                  setForm((f) => ({ ...f, lowStockThreshold: Number(e.target.value) }))
                }
                className={FieldInputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Storage location *</label>
              <input
                required
                value={form.storageLocation}
                onChange={(e) => setForm((f) => ({ ...f, storageLocation: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Stock condition *</label>
              <select
                value={form.stockCondition}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    stockCondition: e.target.value as ReliefItem['stockCondition'],
                  }))
                }
                className={FieldInputClass}
              >
                <option value="Good">Good</option>
                <option value="Near Expiry">Near Expiry</option>
                <option value="Damaged">Damaged</option>
                <option value="Quarantined">Quarantined</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Expiry date</label>
            <input
              type="date"
              value={form.expiryDate}
              onChange={(e) => setForm((f) => ({ ...f, expiryDate: e.target.value }))}
              className={FieldInputClass}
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
              {editing ? 'Save item' : 'Add item'}
            </button>
          </div>
        </form>
      </ModalShell>

      <DetailViewModal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.itemName || 'Inventory item'}
        fields={
          viewing
            ? [
                { label: 'Category', value: viewing.category },
                { label: 'Units in stock', value: `${viewing.unitsInStock} ${viewing.unit}` },
                { label: 'Low-stock threshold', value: `${viewing.lowStockThreshold} ${viewing.unit}` },
                { label: 'Storage location', value: viewing.storageLocation },
                { label: 'Expiry date', value: viewing.expiryDate || 'N/A' },
                { label: 'Stock condition', value: viewing.stockCondition },
              ]
            : []
        }
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteReliefItem(deleting.id)}
        itemName={deleting?.itemName || ''}
      />
    </div>
  );
};

// 15. INCOMING SUPPLIES MODULE
export const IncomingSuppliesView: React.FC = () => {
  const { state, activeUser, saveIncomingSupply, deleteIncomingSupply, recordAudit, showToast } =
    useResilink();
  const perms = getModulePermissions(activeUser, 'incoming_supplies');
  const { filters, setFilters, matchesCommon } = useTableFilters('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<IncomingSupply | null>(null);
  const [viewing, setViewing] = useState<IncomingSupply | null>(null);
  const [deleting, setDeleting] = useState<IncomingSupply | null>(null);

  const [form, setForm] = useState({
    reliefItemId: '',
    receivedQuantity: 50,
    donorSource: '',
    receivedDate: new Date().toISOString().slice(0, 10),
    receiptNotes: '',
    municipality: '' as Municipality | '',
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      reliefItemId: state.reliefInventory[0]?.id || '',
      receivedQuantity: 50,
      donorSource: '',
      receivedDate: new Date().toISOString().slice(0, 10),
      receiptNotes: '',
      municipality: '',
    });
    setModalOpen(true);
  };

  const openEdit = (s: IncomingSupply) => {
    setEditing(s);
    setForm({
      reliefItemId: s.reliefItemId,
      receivedQuantity: s.receivedQuantity,
      donorSource: s.donorSource,
      receivedDate: s.receivedDate,
      receiptNotes: s.receiptNotes,
      municipality: s.municipality,
    });
    setModalOpen(true);
  };

  const filtered = useMemo(
    () =>
      state.incomingSupplies.filter((s) =>
        matchesCommon(
          s.municipality,
          s.receivedDate,
          [s.reliefItemName, s.donorSource, s.receiptNotes],
          undefined
        )
      ),
    [state.incomingSupplies, filters]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.municipality) {
      showToast('Please choose a receiving city / municipality', 'error');
      return;
    }
    const res = saveIncomingSupply({
      id: editing?.id,
      ...form,
      municipality: form.municipality as Municipality,
    });
    if (!res.ok) {
      showToast(res.error || 'Failed to save supply receipt', 'error');
      return;
    }
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-incoming-supplies.csv',
      ['Relief Item', 'Received Quantity', 'Donor / Source', 'Received Date', 'Municipality', 'Receipt Notes'],
      filtered.map((s) => [
        s.reliefItemName,
        s.receivedQuantity,
        s.donorSource,
        s.receivedDate,
        s.municipality,
        s.receiptNotes,
      ])
    );
    recordAudit({
      module: 'Incoming supplies',
      action: 'Exported CSV',
      recordTitle: 'resilink-incoming-supplies.csv',
      summary: `Exported ${filtered.length} incoming supply receipts.`,
    });
    showToast('Exported incoming supplies CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Incoming supplies"
        subtitle="Log donations and agency augmentations — automatically increments Units in stock in Relief inventory."
        addLabel="Add supply receipt"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
      />

      {(perms.viewOnly || !perms.canAdd || !perms.canDelete) && (
        <ReadOnlyNotice
          moduleName="Incoming supplies"
          role={activeUser.role}
          reason={perms.reason}
        />
      )}

      <WorkflowGuideBanner
        title="Donation & delivery intake"
        steps={[
          'Select the matching Relief item from Relief inventory.',
          'Enter the verified Received quantity and Donor / source.',
          'Saving automatically adds the received quantity to Units in stock.',
        ]}
        whereItGoes="Immediately increments stock levels in Relief inventory and logs an audit entry."
      />

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={[]}
        statusLabel="All receipts"
        searchPlaceholder="Search item, donor, receipt notes..."
      />

      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Relief item</th>
                <th className="px-4 py-3 text-right">Received quantity</th>
                <th className="px-4 py-3">Donor / source</th>
                <th className="px-4 py-3">Received date</th>
                <th className="px-4 py-3">Receipt notes</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                  <td className="px-4 py-3 font-bold text-[#0F172A] dark:text-slate-100">
                    {s.reliefItemName}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    +{s.receivedQuantity.toLocaleString()}
                  </td>
                  <td className="px-4 py-3">{s.donorSource}</td>
                  <td className="px-4 py-3 font-mono">{s.receivedDate}</td>
                  <td className="px-4 py-3 max-w-[220px] truncate">{s.receiptNotes || '—'}</td>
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
        title={editing ? 'Edit supply receipt' : 'Add supply receipt'}
        subtitle="Automatically adds the received quantity to Relief inventory."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Relief item *</label>
            <select
              required
              value={form.reliefItemId}
              onChange={(e) => setForm((f) => ({ ...f, reliefItemId: e.target.value }))}
              className={FieldInputClass}
            >
              <option value="">Select item...</option>
              {state.reliefInventory.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.itemName} (Current: {i.unitsInStock} {i.unit})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Received quantity *</label>
              <input
                type="number"
                required
                min={1}
                value={form.receivedQuantity}
                onChange={(e) =>
                  setForm((f) => ({ ...f, receivedQuantity: Number(e.target.value) }))
                }
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Received date *</label>
              <input
                type="date"
                required
                value={form.receivedDate}
                onChange={(e) => setForm((f) => ({ ...f, receivedDate: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Receiving hub *</label>
              <MunicipalityDropdown
                value={form.municipality}
                onChange={(next) =>
                  setForm((f) => ({ ...f, municipality: next as Municipality }))
                }
                placeholder="Choose city / municipality"
                ariaLabel="Choose receiving city or municipality"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Donor / source *</label>
            <input
              required
              value={form.donorSource}
              onChange={(e) => setForm((f) => ({ ...f, donorSource: e.target.value }))}
              placeholder="e.g. DSWD Batangas Field Office"
              className={FieldInputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Receipt notes</label>
            <textarea
              rows={2}
              value={form.receiptNotes}
              onChange={(e) => setForm((f) => ({ ...f, receiptNotes: e.target.value }))}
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
              {editing ? 'Save receipt' : 'Log supply receipt'}
            </button>
          </div>
        </form>
      </ModalShell>

      <DetailViewModal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.reliefItemName || 'Supply receipt'}
        fields={
          viewing
            ? [
                { label: 'Received quantity', value: `+${viewing.receivedQuantity}` },
                { label: 'Donor / source', value: viewing.donorSource },
                { label: 'Received date', value: viewing.receivedDate },
                { label: 'Municipality', value: viewing.municipality },
                { label: 'Receipt notes', value: viewing.receiptNotes || '—' },
              ]
            : []
        }
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteIncomingSupply(deleting.id)}
        itemName={deleting?.reliefItemName || ''}
      />
    </div>
  );
};

// 16. RELIEF DISTRIBUTION MODULE
export const ReliefDistributionView: React.FC = () => {
  const {
    state,
    activeUser,
    saveReliefDistribution,
    approveReliefDistribution,
    deleteReliefDistribution,
    recordAudit,
    showToast,
  } = useResilink();
  const perms = getModulePermissions(activeUser, 'relief_distribution');
  const { filters, setFilters, matchesCommon } = useTableFilters('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ReliefDistribution | null>(null);
  const [viewing, setViewing] = useState<ReliefDistribution | null>(null);
  const [deleting, setDeleting] = useState<ReliefDistribution | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState({
    reliefItemId: '',
    quantity: 10,
    recipientType: 'Evacuation Center' as ReliefDistribution['recipientType'],
    evacuationCenterId: '',
    householdId: '',
    status: 'Pending' as ReliefDistribution['status'],
    notes: '',
  });

  const openCreate = () => {
    setEditing(null);
    setFormError(null);
    setForm({
      reliefItemId: state.reliefInventory[0]?.id || '',
      quantity: 10,
      recipientType: 'Evacuation Center',
      evacuationCenterId: state.evacuationCenters[0]?.id || '',
      householdId: state.households[0]?.id || '',
      status: 'Pending',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (d: ReliefDistribution) => {
    setEditing(d);
    setFormError(null);
    setForm({
      reliefItemId: d.reliefItemId,
      quantity: d.quantity,
      recipientType: d.recipientType,
      evacuationCenterId: d.evacuationCenterId || state.evacuationCenters[0]?.id || '',
      householdId: d.householdId || state.households[0]?.id || '',
      status: d.status,
      notes: d.notes,
    });
    setModalOpen(true);
  };

  const filtered = useMemo(
    () =>
      state.reliefDistributions.filter((d) =>
        matchesCommon(
          d.municipality,
          d.updatedAt,
          [d.reliefItemName, d.evacuationCenterName, d.householdLabel, d.notes],
          d.status
        )
      ),
    [state.reliefDistributions, filters]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const res = saveReliefDistribution({ id: editing?.id, ...form });
    if (!res.ok) {
      setFormError(res.error || 'Unable to process relief distribution.');
      return;
    }
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-relief-distributions.csv',
      ['Relief Item', 'Quantity', 'Recipient Type', 'Evacuation Center', 'Household', 'Municipality', 'Status', 'Stock Deducted'],
      filtered.map((d) => [
        d.reliefItemName,
        d.quantity,
        d.recipientType,
        d.evacuationCenterName || '',
        d.householdLabel || '',
        d.municipality,
        d.status,
        d.stockDeducted ? 'Yes' : 'No',
      ])
    );
    recordAudit({
      module: 'Relief distribution',
      action: 'Exported CSV',
      recordTitle: 'resilink-relief-distributions.csv',
      summary: `Exported ${filtered.length} distribution records.`,
    });
    showToast('Exported relief distribution CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Relief distribution"
        subtitle="Dispatch aid to evacuation centers or households with automatic once-only stock deduction and cancellation restoration."
        addLabel="Add distribution"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
      />

      {(perms.viewOnly || !perms.canDelete || !perms.canApprove) && (
        <ReadOnlyNotice
          moduleName="Relief distribution"
          role={activeUser.role}
          reason={perms.reason}
        />
      )}

      <WorkflowGuideBanner
        title="Aid dispatch & stock ledger"
        steps={[
          'Select a Relief item, Quantity, and Recipient type (Evacuation Center or Household).',
          'Save as Pending to plan, or mark Dispatched to automatically deduct stock once from Relief inventory.',
          'Changing a dispatched record to Cancelled automatically restores the units back into inventory.',
        ]}
        whereItGoes="Deducts/restores Units in stock in Relief inventory and updates Pending distributions on Overview."
      />

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Pending', 'Dispatched', 'Delivered', 'Cancelled']}
        statusLabel="All statuses"
        searchPlaceholder="Search item, center, household..."
      />

      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Relief item</th>
                <th className="px-4 py-3 text-right">Quantity</th>
                <th className="px-4 py-3">Evacuation center</th>
                <th className="px-4 py-3">Household</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {filtered.map((d) => {
                const approvalBadge = d.approvalStatus || 'Approved';
                const canHeadDispatch =
                  perms.canApprove &&
                  approvalBadge === 'Pending Head Approval' &&
                  d.status !== 'Cancelled';

                return (
                  <tr key={d.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#0F172A] dark:text-slate-100">
                        {d.reliefItemName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {d.municipality} · {d.stockDeducted ? 'Stock deducted' : 'Not deducted'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                      {d.quantity}
                    </td>
                    <td className="px-4 py-3">{d.evacuationCenterName || '—'}</td>
                    <td className="px-4 py-3">{d.householdLabel || '—'}</td>
                    <td className="px-4 py-3 space-y-1">
                      <AlertBadge level={d.status} />
                      <div>
                        <AlertBadge level={approvalBadge} />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <RowActions
                        canUpdate={perms.canUpdate}
                        canDelete={perms.canDelete}
                        onView={() => setViewing(d)}
                        onEdit={() => openEdit(d)}
                        onDelete={() => setDeleting(d)}
                        extraAction={
                          canHeadDispatch ? (
                            <button
                              type="button"
                              onClick={() => approveReliefDistribution(d.id, true)}
                              title="Approve & Dispatch (EORMD Head)"
                              className="tactile inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                              <Truck className="w-3 h-3" />
                              Approve &amp; Dispatch
                            </button>
                          ) : null
                        }
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit relief distribution' : 'Plan / Dispatch relief distribution'}
        subtitle="Stock is deducted once when Dispatched, and restored if Cancelled."
      >
        {formError && (
          <div className="rounded-lg border border-[#E11D48]/40 bg-[#E11D48]/10 px-3 py-2 text-xs text-[#BE123C] dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Relief item *</label>
              <select
                required
                value={form.reliefItemId}
                onChange={(e) => setForm((f) => ({ ...f, reliefItemId: e.target.value }))}
                className={FieldInputClass}
              >
                <option value="">Select item...</option>
                {state.reliefInventory.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.itemName} ({i.unitsInStock} {i.unit} available)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Quantity *</label>
              <input
                type="number"
                required
                min={1}
                value={form.quantity}
                onChange={(e) => setForm((f) => ({ ...f, quantity: Number(e.target.value) }))}
                className={FieldInputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Recipient type *</label>
              <select
                value={form.recipientType}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    recipientType: e.target.value as ReliefDistribution['recipientType'],
                  }))
                }
                className={FieldInputClass}
              >
                <option value="Evacuation Center">Evacuation Center</option>
                <option value="Household">Household</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Status *</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    status: e.target.value as ReliefDistribution['status'],
                  }))
                }
                className={FieldInputClass}
              >
                <option value="Pending">Pending</option>
                <option
                  value="Dispatched"
                  disabled={!perms.canApprove && editing?.approvalStatus !== 'Approved'}
                >
                  Dispatched{' '}
                  {!perms.canApprove && editing?.approvalStatus !== 'Approved'
                    ? '(EORMD Head only)'
                    : ''}
                </option>
                <option
                  value="Delivered"
                  disabled={!perms.canApprove && editing?.approvalStatus !== 'Approved'}
                >
                  Delivered{' '}
                  {!perms.canApprove && editing?.approvalStatus !== 'Approved'
                    ? '(EORMD Head only)'
                    : ''}
                </option>
                <option value="Cancelled">Cancelled</option>
              </select>
              {!perms.canApprove && editing?.approvalStatus !== 'Approved' && (
                <p className="text-[10px] text-amber-700 dark:text-amber-300 mt-1">
                  Saved as Pending Head Approval — EORMD Head must approve before stock dispatch.
                </p>
              )}
            </div>
          </div>

          {form.recipientType === 'Evacuation Center' ? (
            <div>
              <label className="block text-xs font-semibold mb-1">Evacuation center *</label>
              <select
                value={form.evacuationCenterId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, evacuationCenterId: e.target.value }))
                }
                className={FieldInputClass}
              >
                {state.evacuationCenters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.centerName} ({c.municipality})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold mb-1">Household *</label>
              <select
                value={form.householdId}
                onChange={(e) => setForm((f) => ({ ...f, householdId: e.target.value }))}
                className={FieldInputClass}
              >
                {state.households.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.householdLabel} ({h.municipality})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1">Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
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
              {editing ? 'Save distribution' : 'Create distribution'}
            </button>
          </div>
        </form>
      </ModalShell>

      <DetailViewModal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.reliefItemName || 'Distribution details'}
        fields={
          viewing
            ? [
                { label: 'Quantity', value: viewing.quantity },
                { label: 'Recipient type', value: viewing.recipientType },
                { label: 'Recipient', value: viewing.evacuationCenterName || viewing.householdLabel || '—' },
                { label: 'Municipality', value: viewing.municipality },
                { label: 'Status', value: <AlertBadge level={viewing.status} /> },
                { label: 'Stock deducted', value: viewing.stockDeducted ? 'Yes' : 'No' },
                { label: 'Notes', value: viewing.notes || '—' },
              ]
            : []
        }
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteReliefDistribution(deleting.id)}
        itemName={deleting?.reliefItemName || ''}
      />
    </div>
  );
};

// 17. HOTLINES MODULE
export const HotlinesView: React.FC = () => {
  const { state, activeUser, saveHotline, deleteHotline, recordAudit, showToast } = useResilink();
  const perms = getModulePermissions(activeUser, 'hotlines');
  const { filters, setFilters, matchesCommon } = useTableFilters('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Hotline | null>(null);
  const [viewing, setViewing] = useState<Hotline | null>(null);
  const [deleting, setDeleting] = useState<Hotline | null>(null);

  const [form, setForm] = useState({
    serviceName: '',
    serviceCoverage: '' as Hotline['serviceCoverage'] | '',
    phoneNumber: '',
    category: 'Rescue' as Hotline['category'],
    hours: '24/7 Dispatch',
    is24x7Confirmed: true,
    contactActive: true,
    officeAddress: '',
    officialSourceUrl: '',
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      serviceName: '',
      serviceCoverage: '',
      phoneNumber: '',
      category: 'Rescue',
      hours: '24/7 Dispatch',
      is24x7Confirmed: true,
      contactActive: true,
      officeAddress: '',
      officialSourceUrl: '',
    });
    setModalOpen(true);
  };

  const openEdit = (h: Hotline) => {
    setEditing(h);
    setForm({
      serviceName: h.serviceName,
      serviceCoverage: h.serviceCoverage,
      phoneNumber: h.phoneNumber,
      category: h.category,
      hours: h.hours,
      is24x7Confirmed: h.is24x7Confirmed,
      contactActive: h.contactActive,
      officeAddress: h.officeAddress,
      officialSourceUrl: h.officialSourceUrl,
    });
    setModalOpen(true);
  };

  const filtered = useMemo(
    () =>
      state.hotlines.filter((h) =>
        matchesCommon(
          h.serviceCoverage,
          h.updatedAt,
          [h.serviceName, h.phoneNumber, h.category, h.officeAddress],
          h.category
        )
      ),
    [state.hotlines, filters]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.serviceName.trim() || !form.phoneNumber.trim()) {
      showToast('Service name and phone number are required', 'error');
      return;
    }
    if (!form.serviceCoverage) {
      showToast('Please choose a city / municipality or All Batangas', 'error');
      return;
    }
    saveHotline({
      id: editing?.id,
      ...form,
      serviceCoverage: form.serviceCoverage as Hotline['serviceCoverage'],
    });
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-hotlines.csv',
      ['Service Name', 'Coverage', 'Phone Number', 'Category', 'Hours', '24/7 Confirmed', 'Active', 'Office Address'],
      filtered.map((h) => [
        h.serviceName,
        h.serviceCoverage,
        h.phoneNumber,
        h.category,
        h.hours,
        h.is24x7Confirmed ? 'Yes' : 'No',
        h.contactActive ? 'Yes' : 'No',
        h.officeAddress,
      ])
    );
    recordAudit({
      module: 'Hotlines',
      action: 'Exported CSV',
      recordTitle: 'resilink-hotlines.csv',
      summary: `Exported ${filtered.length} emergency hotlines.`,
    });
    showToast('Exported hotlines CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Hotlines"
        subtitle="Maintain verified municipal emergency contacts, rescue desks, fire stations, and medical units."
        addLabel="Add hotline"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
      />

      {(perms.viewOnly || !perms.canAdd || !perms.canDelete) && (
        <ReadOnlyNotice moduleName="Hotlines" role={activeUser.role} reason={perms.reason} />
      )}

      <WorkflowGuideBanner
        title="Emergency contact directory"
        steps={[
          'Add municipal MDRRMO, BFP, PNP, or Rural Health Unit numbers with coverage area.',
          'Confirm 24/7 service availability and mark Contact active.',
          'Include official office address and government source URL for citizen verification.',
        ]}
        whereItGoes="Active hotlines appear in the Public Emergency hotlines directory and Situation map Hotlines layer."
      />

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Emergency', 'Rescue', 'Fire', 'Police', 'Medical', 'Utility']}
        statusLabel="All categories"
        searchPlaceholder="Search service, phone, office..."
      />

      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Service name</th>
                <th className="px-4 py-3">Service coverage</th>
                <th className="px-4 py-3">Phone number</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Hours</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {filtered.map((h) => (
                <tr key={h.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#0F172A] dark:text-slate-100">
                      {h.serviceName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {h.contactActive ? 'Active' : 'Inactive'} · {h.officeAddress || 'Batangas'}
                    </div>
                  </td>
                  <td className="px-4 py-3">{h.serviceCoverage}</td>
                  <td className="px-4 py-3 font-mono font-bold text-[#D97706] dark:text-[#F59E0B]">
                    {h.phoneNumber}
                  </td>
                  <td className="px-4 py-3">{h.category}</td>
                  <td className="px-4 py-3">{h.hours}</td>
                  <td className="px-4 py-3">
                    <RowActions
                      canUpdate={perms.canUpdate}
                      canDelete={perms.canDelete}
                      onView={() => setViewing(h)}
                      onEdit={() => openEdit(h)}
                      onDelete={() => setDeleting(h)}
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
        title={editing ? 'Edit emergency hotline' : 'Add emergency hotline'}
        subtitle="Verify 24/7 response hours and official directory source."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Service name *</label>
              <input
                required
                value={form.serviceName}
                onChange={(e) => setForm((f) => ({ ...f, serviceName: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Service coverage *</label>
              <MunicipalityDropdown
                includeAllBatangas
                value={form.serviceCoverage}
                onChange={(next) =>
                  setForm((f) => ({
                    ...f,
                    serviceCoverage: next as Hotline['serviceCoverage'],
                  }))
                }
                placeholder="Choose city / municipality"
                ariaLabel="Choose service coverage area"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Phone number *</label>
              <input
                required
                value={form.phoneNumber}
                onChange={(e) => setForm((f) => ({ ...f, phoneNumber: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category *</label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm((f) => ({ ...f, category: e.target.value as Hotline['category'] }))
                }
                className={FieldInputClass}
              >
                {['Emergency', 'Rescue', 'Fire', 'Police', 'Medical', 'Utility'].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Hours *</label>
              <input
                required
                value={form.hours}
                onChange={(e) => setForm((f) => ({ ...f, hours: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Office address</label>
              <input
                value={form.officeAddress}
                onChange={(e) => setForm((f) => ({ ...f, officeAddress: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Official source URL</label>
              <input
                value={form.officialSourceUrl}
                onChange={(e) => setForm((f) => ({ ...f, officialSourceUrl: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-1">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={form.contactActive}
                onChange={(e) => setForm((f) => ({ ...f, contactActive: e.target.checked }))}
                className="w-4 h-4 rounded accent-[#F59E0B]"
              />
              Contact active
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={form.is24x7Confirmed}
                onChange={(e) => setForm((f) => ({ ...f, is24x7Confirmed: e.target.checked }))}
                className="w-4 h-4 rounded accent-[#F59E0B]"
              />
              24/7 service confirmed
            </label>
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
              {editing ? 'Save hotline' : 'Add hotline'}
            </button>
          </div>
        </form>
      </ModalShell>

      <DetailViewModal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.serviceName || 'Hotline details'}
        fields={
          viewing
            ? [
                { label: 'Phone number', value: <span className="font-mono font-bold">{viewing.phoneNumber}</span> },
                { label: 'Coverage', value: viewing.serviceCoverage },
                { label: 'Category', value: viewing.category },
                { label: 'Hours', value: viewing.hours },
                { label: '24/7 confirmed', value: viewing.is24x7Confirmed ? 'Yes' : 'No' },
                { label: 'Active', value: viewing.contactActive ? 'Yes' : 'No' },
                { label: 'Office address', value: viewing.officeAddress || '—' },
                {
                  label: 'Official source',
                  value: viewing.officialSourceUrl ? (
                    <span className="inline-flex items-center gap-1 text-[#D97706]">
                      {viewing.officialSourceUrl} <ExternalLink className="w-3 h-3" />
                    </span>
                  ) : (
                    '—'
                  ),
                },
              ]
            : []
        }
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteHotline(deleting.id)}
        itemName={deleting?.serviceName || ''}
      />
    </div>
  );
};

// 18. REPORTS & EXPORTS MODULE
export const ReportsExportsView: React.FC = () => {
  const {
    state,
    activeUser,
    setActiveModule,
    generateReportRecord,
    approveGeneratedReport,
    rejectGeneratedReport,
    recordAudit,
    showToast,
  } = useResilink();

  const perms = getModulePermissions(activeUser, 'reports_exports');
  const isExecutive =
    activeUser.role === 'Executive Director' || activeUser.department === 'EXEC';
  const ITEMS_PER_PAGE = 10;

  const [chartScale, setChartScale] = useState<'linear' | 'log'>('linear');
  const [hoveredBarKey, setHoveredBarKey] = useState<string | null>(null);
  const [inspectingReport, setInspectingReport] = useState<GeneratedReport | null>(null);
  const [reportStatusFilter, setReportStatusFilter] = useState<
    'All' | 'Approved' | 'Pending Approval' | 'Rejected'
  >('All');
  const [currentPage, setCurrentPage] = useState(1);

  const scopedGeneratedReports = useMemo(
    () =>
      state.generatedReports.filter((r) => {
        if (isExecutive) return true;
        return r.department === activeUser.department;
      }),
    [state.generatedReports, isExecutive, activeUser.department]
  );

  const filteredGeneratedReports = useMemo(
    () =>
      reportStatusFilter === 'All'
        ? scopedGeneratedReports
        : scopedGeneratedReports.filter((r) => r.approvalStatus === reportStatusFilter),
    [scopedGeneratedReports, reportStatusFilter]
  );

  const totalReports = filteredGeneratedReports.length;
  const totalPages = Math.max(1, Math.ceil(totalReports / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * ITEMS_PER_PAGE;
  const endIndex = startIndex + ITEMS_PER_PAGE;
  const paginatedReports = filteredGeneratedReports.slice(startIndex, endIndex);

  useEffect(() => {
    setCurrentPage(1);
  }, [reportStatusFilter, activeUser.department]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const totalCapacity = state.evacuationCenters.reduce((a, c) => a + c.capacity, 0);
  const totalCheckedIn = state.evacuees.filter((e) => e.status === 'Checked in').length;
  const approvedIncidents = state.incidents.filter(
    (i) => (i.intakeStatus ?? (i.verifiedByStaff ? 'Approved' : 'Pending')) === 'Approved'
  );
  const activeIncidents = approvedIncidents.filter((i) => i.status !== 'Resolved').length;
  const totalInventoryUnits = state.reliefInventory.reduce((a, i) => a + i.unitsInStock, 0);

  if (!perms.visible) {
    return (
      <div className="space-y-4 max-w-3xl">
        <div className="rounded-2xl border border-[#E11D48]/35 bg-[#F6F8FA] dark:bg-[#1E293B] p-6 sm:p-8 space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#E11D48]/12 border border-[#E11D48]/30 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-[#E11D48]" />
            </div>
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#E11D48]/12 border border-[#E11D48]/30 text-[#BE123C] dark:text-rose-300 text-[11px] font-bold">
                <Lock className="w-3 h-3" />
                Restricted Module
              </div>
              <h2 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
                Reports &amp; exports is restricted for your role/department
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Signed-in account <span className="font-bold">{activeUser.fullName}</span> (
                {activeUser.department} · {activeUser.role}) does not have access to formal
                Incident, Evacuation, or Relief Distribution reporting.
              </p>
            </div>
          </div>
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

  const allExportReports: {
    id: string;
    scope: 'DMAD' | 'EORMD' | 'CAID' | 'ISAD';
    title: string;
    description: string;
    count: number;
    run: () => void;
  }[] = [
    {
      id: 'incident-report',
      scope: 'DMAD',
      title: 'Incident report',
      description: 'Approved citizen and staff disaster incident records with tracking codes and dispatch status.',
      count: approvedIncidents.length,
      run: () => {
        downloadCsvFile(
          'resilink-incident-report.csv',
          ['Tracking Code', 'Title', 'Area', 'Municipality', 'Category', 'Alert Level', 'Status', 'Verified', 'Assigned Team'],
          approvedIncidents.map((i) => [
            i.trackingCode,
            i.title,
            i.areaName,
            i.municipality,
            i.category,
            i.alertLevel,
            i.status,
            i.verifiedByStaff ? 'Yes' : 'No',
            i.assignedTeam,
          ])
        );
      },
    },
    {
      id: 'road-condition-report',
      scope: 'DMAD',
      title: 'Road condition report',
      description: 'Highway passability, flood depth readings, and car/motorcycle access restrictions.',
      count: state.roads.length,
      run: () => {
        downloadCsvFile(
          'resilink-road-condition-report.csv',
          ['Road Name', 'Municipality', 'Road Status', 'Depth (ft)', 'Car Access', 'Motorcycle Access', 'Published', 'Advisory'],
          state.roads.map((r) => [
            r.roadName,
            r.municipality,
            r.roadStatus,
            r.reportedDepthFt,
            r.carAccess,
            r.motorcycleAccess,
            r.published ? 'Yes' : 'No',
            r.travelAdvisory,
          ])
        );
      },
    },
    {
      id: 'evacuation-report',
      scope: 'EORMD',
      title: 'Evacuation report',
      description: 'Evacuee check-ins, shelter transfers, and returned-home status log.',
      count: state.evacuees.length,
      run: () => {
        downloadCsvFile(
          'resilink-evacuation-report.csv',
          ['Resident', 'Household', 'Evacuation Center', 'Municipality', 'Status', 'Last Update'],
          state.evacuees.map((e) => [
            e.residentName,
            e.householdLabel,
            e.evacuationCenterName,
            e.municipality,
            e.status,
            e.lastUpdate,
          ])
        );
      },
    },
    {
      id: 'center-occupancy',
      scope: 'EORMD',
      title: 'Center occupancy',
      description: 'Shelter capacity, checked-in counts, available spaces, and operational status.',
      count: state.evacuationCenters.length,
      run: () => {
        downloadCsvFile(
          'resilink-center-occupancy.csv',
          ['Center Name', 'Municipality', 'Capacity', 'Checked In', 'Available', 'Status', 'Contact'],
          state.evacuationCenters.map((c) => [
            c.centerName,
            c.municipality,
            c.capacity,
            c.checkedIn,
            Math.max(0, c.capacity - c.checkedIn),
            c.status,
            c.contactPhone,
          ])
        );
      },
    },
    {
      id: 'distribution-report',
      scope: 'EORMD',
      title: 'Distribution report',
      description: 'Relief aid allocations dispatched to shelters and households.',
      count: state.reliefDistributions.length,
      run: () => {
        downloadCsvFile(
          'resilink-distribution-report.csv',
          ['Relief Item', 'Quantity', 'Recipient Type', 'Recipient', 'Municipality', 'Status', 'Approval Status', 'Updated'],
          state.reliefDistributions.map((d) => [
            d.reliefItemName,
            d.quantity,
            d.recipientType,
            d.evacuationCenterName || d.householdLabel || '',
            d.municipality,
            d.status,
            d.approvalStatus || 'Approved',
            d.updatedAt,
          ])
        );
      },
    },
    {
      id: 'inventory-report',
      scope: 'EORMD',
      title: 'Inventory report',
      description: 'Warehouse relief items, stock balances, thresholds, and expiry dates.',
      count: state.reliefInventory.length,
      run: () => {
        downloadCsvFile(
          'resilink-inventory-report.csv',
          ['Item Name', 'Category', 'Units in Stock', 'Unit', 'Low Threshold', 'Storage Location', 'Expiry', 'Condition'],
          state.reliefInventory.map((i) => [
            i.itemName,
            i.category,
            i.unitsInStock,
            i.unit,
            i.lowStockThreshold,
            i.storageLocation,
            i.expiryDate,
            i.stockCondition,
          ])
        );
      },
    },
    {
      id: 'resident-register',
      scope: 'EORMD',
      title: 'Resident register',
      description: 'Affected and assisted resident roster with household links and support needs.',
      count: state.residents.length,
      run: () => {
        downloadCsvFile(
          'resilink-resident-register.csv',
          ['Full Name', 'Household', 'Municipality', 'Age', 'Support Needs', 'Medical Condition', 'Status'],
          state.residents.map((r) => [
            r.fullName,
            r.householdLabel,
            r.municipality,
            r.age,
            r.supportNeeds,
            r.medicalCondition,
            r.status,
          ])
        );
      },
    },
    {
      id: 'registration-intake-report',
      scope: 'CAID',
      title: 'Registration intake report',
      description: 'Citizen portal registrations, review statuses, and household linking records.',
      count: state.registrations.length,
      run: () => {
        downloadCsvFile(
          'resilink-registration-intake-report.csv',
          ['Full Name', 'Municipality', 'Barangay', 'Review Status', 'Submitted'],
          state.registrations.map((r) => [
            r.fullName,
            r.municipality,
            r.barangay,
            r.reviewStatus,
            r.createdAt,
          ])
        );
      },
    },
    {
      id: 'public-alerts-report',
      scope: 'CAID',
      title: 'Public advisories report',
      description: 'Issued Batangas public alerts, approval sign-off, and publishing state.',
      count: state.publicAlerts.length,
      run: () => {
        downloadCsvFile(
          'resilink-public-alerts-report.csv',
          ['Title', 'Municipality', 'Alert Level', 'Published', 'Approval Status', 'Updated'],
          state.publicAlerts.map((a) => [
            a.alertTitle,
            a.municipality,
            a.alertLevel,
            a.publishToPublicDashboard ? 'Yes' : 'No',
            a.approvalStatus || 'Approved',
            a.updatedAt,
          ])
        );
      },
    },
    {
      id: 'system-audit-report',
      scope: 'ISAD',
      title: 'System audit log report',
      description: 'Chronological administrative actions, sign-ins, and security audit trail.',
      count: state.activityLogs.length,
      run: () => {
        downloadCsvFile(
          'resilink-system-audit-report.csv',
          ['Timestamp', 'Division', 'Actor', 'Role', 'Module', 'Action', 'Record'],
          state.activityLogs.map((l) => [
            l.timestamp,
            l.department || '',
            l.actorName,
            l.actorRole,
            l.module,
            l.action,
            l.recordTitle,
          ])
        );
      },
    },
  ];

  const scopedExportReports = allExportReports.filter((r) => {
    if (isExecutive) return true;
    return r.scope === activeUser.department;
  });

  const handleDownload = (rep: (typeof allExportReports)[number]) => {
    rep.run();
    recordAudit({
      module: 'Reports & exports',
      action: 'Exported CSV',
      recordTitle: rep.title,
      summary: `Downloaded ${rep.title} CSV (${rep.count} records).`,
    });
    showToast(`Downloaded ${rep.title} CSV`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100">
              Reports &amp; exports
            </h1>
            {perms.viewOnly && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-md border border-amber-500/40 bg-amber-500/12 text-amber-900 dark:text-amber-200 whitespace-nowrap">
                <Lock className="w-3 h-3 text-[#D97706] dark:text-[#F59E0B]" />
                View Only
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            {isExecutive
              ? 'Division 5 (EXEC) Organization-wide Reporting · View, generate, approve, and export all consolidated Batangas reports.'
              : `${activeUser.department} Departmental Reporting · Scoped strictly to ${activeUser.department} records (organization-wide reports require Executive Director).`}
          </p>
        </div>

        {/* Generate Official Report Buttons (Scoped per Department; EXEC can generate all + consolidated) */}
        {perms.canGenerate && (
          <div className="flex flex-wrap items-center gap-2">
            {isExecutive && (
              <button
                type="button"
                onClick={() =>
                  generateReportRecord(
                    'Consolidated Situation Report',
                    `Executive Provincial Situation Report (${new Date().toLocaleDateString('en-PH')})`,
                    `${activeIncidents} active incidents, ${totalCheckedIn} checked-in evacuees, ${totalInventoryUnits} relief units across ${state.departments.length} departments.`,
                    approvedIncidents.length + state.evacuees.length + state.reliefDistributions.length
                  )
                }
                className="tactile inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-[#F59E0B] dark:text-[#0B1220]"
              >
                <Plus className="w-3.5 h-3.5" />
                Generate Consolidated Report
              </button>
            )}
            {(activeUser.department === 'DMAD' || isExecutive) && (
              <button
                type="button"
                onClick={() =>
                  generateReportRecord(
                    'Incident Report',
                    `DMAD Provincial Incident Assessment (${new Date().toLocaleDateString('en-PH')})`,
                    `${approvedIncidents.length} approved disaster incidents (${activeIncidents} active) and ${state.roads.length} road conditions.`,
                    approvedIncidents.length
                  )
                }
                className="tactile inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400"
              >
                <Plus className="w-3.5 h-3.5" />
                Generate Incident Report
              </button>
            )}
            {(activeUser.department === 'EORMD' || isExecutive) && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    generateReportRecord(
                      'Evacuation Report',
                      `EORMD Shelter & Evacuee Roll (${new Date().toLocaleDateString('en-PH')})`,
                      `${totalCheckedIn} checked-in evacuees across ${state.evacuationCenters.length} evacuation centers.`,
                      state.evacuees.length
                    )
                  }
                  className="tactile inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Generate Evacuation Report
                </button>
                <button
                  type="button"
                  onClick={() =>
                    generateReportRecord(
                      'Relief Distribution Report',
                      `EORMD Relief Allocation Ledger (${new Date().toLocaleDateString('en-PH')})`,
                      `${state.reliefDistributions.length} relief dispatches tracked against ${totalInventoryUnits} inventory units.`,
                      state.reliefDistributions.length
                    )
                  }
                  className="tactile inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#0B1220] dark:bg-slate-700 text-white"
                >
                  <Plus className="w-3.5 h-3.5 text-[#F59E0B]" />
                  Generate Distribution Report
                </button>
              </>
            )}
            {(activeUser.department === 'CAID' || isExecutive) && (
              <button
                type="button"
                onClick={() =>
                  generateReportRecord(
                    'Community & Intake Report',
                    `CAID Community Intake & Advisories Report (${new Date().toLocaleDateString('en-PH')})`,
                    `${state.registrations.length} registrations reviewed and ${state.publicAlerts.length} public alerts tracked.`,
                    state.registrations.length + state.publicAlerts.length
                  )
                }
                className="tactile inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400"
              >
                <Plus className="w-3.5 h-3.5" />
                Generate Community Report
              </button>
            )}
            {(activeUser.department === 'ISAD' || isExecutive) && (
              <button
                type="button"
                onClick={() =>
                  generateReportRecord(
                    'System & Security Report',
                    `ISAD System & Security Audit Summary (${new Date().toLocaleDateString('en-PH')})`,
                    `${state.activityLogs.length} audit events logged across ${state.staffMembers.length} active staff accounts.`,
                    state.activityLogs.length
                  )
                }
                className="tactile inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400"
              >
                <Plus className="w-3.5 h-3.5" />
                Generate Security Report
              </button>
            )}
          </div>
        )}
      </div>

      {(perms.viewOnly || !perms.canApprove) && (
        <ReadOnlyNotice
          moduleName="Reports & exports"
          role={activeUser.role}
          reason={perms.reason}
        />
      )}

      {/* Top 4 KPI summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { label: 'Total shelter capacity', value: totalCapacity, sub: `${state.evacuationCenters.length} centers` },
          { label: 'Currently checked in', value: totalCheckedIn, sub: `${Math.max(0, totalCapacity - totalCheckedIn)} spaces left` },
          { label: 'Active incidents', value: activeIncidents, sub: `${approvedIncidents.length} approved logged` },
          { label: 'Relief units in stock', value: totalInventoryUnits, sub: `${state.reliefInventory.length} supply SKUs` },
        ].map((k) => (
          <div
            key={k.label}
            className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4"
          >
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {k.label}
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-white mt-1">
              {k.value.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Graph of Operational Numbers Above */}
      {(() => {
        const metrics = [
          {
            key: 'capacity',
            label: 'Shelter capacity',
            shortLabel: 'Capacity',
            value: totalCapacity,
            sub: `${state.evacuationCenters.length} centers`,
            color: '#38BDF8',
            barBg: 'bg-sky-500',
          },
          {
            key: 'checkedIn',
            label: 'Currently checked in',
            shortLabel: 'Checked in',
            value: totalCheckedIn,
            sub: `${Math.max(0, totalCapacity - totalCheckedIn).toLocaleString()} spaces left`,
            color: '#10B981',
            barBg: 'bg-emerald-500',
          },
          {
            key: 'incidents',
            label: 'Active incidents',
            shortLabel: 'Incidents',
            value: activeIncidents,
            sub: `${approvedIncidents.length} approved logged`,
            color: '#E11D48',
            barBg: 'bg-[#E11D48]',
          },
          {
            key: 'stock',
            label: 'Relief units in stock',
            shortLabel: 'Relief stock',
            value: totalInventoryUnits,
            sub: `${state.reliefInventory.length} supply SKUs`,
            color: '#F59E0B',
            barBg: 'bg-[#F59E0B]',
          },
        ];

        const rawMax = Math.max(10, ...metrics.map((m) => m.value));
        const niceMax =
          chartScale === 'log'
            ? Math.max(10, Math.pow(10, Math.ceil(Math.log10(rawMax + 1))))
            : Math.ceil(rawMax / 250) * 250 || 100;

        const svgW = 540;
        const svgH = 220;
        const padLeft = 48;
        const padRight = 18;
        const padTop = 26;
        const padBottom = 38;
        const plotW = svgW - padLeft - padRight;
        const plotH = svgH - padTop - padBottom;

        const getRatio = (val: number) => {
          if (val <= 0) return 0;
          if (chartScale === 'log') {
            return Math.min(1, Math.log10(val + 1) / Math.log10(niceMax + 1));
          }
          return Math.min(1, val / niceMax);
        };

        const yTicks =
          chartScale === 'log'
            ? [0, 10, 100, 1000, niceMax].filter((v, idx, arr) => v <= niceMax && arr.indexOf(v) === idx)
            : [0, Math.round(niceMax * 0.25), Math.round(niceMax * 0.5), Math.round(niceMax * 0.75), niceMax];

        const slotW = plotW / metrics.length;
        const barW = Math.min(58, slotW * 0.52);

        const occupancyPct =
          totalCapacity > 0 ? Math.min(100, Math.round((totalCheckedIn / totalCapacity) * 1000) / 10) : 0;
        const activeIncPct =
          approvedIncidents.length > 0
            ? Math.min(100, Math.round((activeIncidents / approvedIncidents.length) * 100))
            : 0;
        const healthySkus = state.reliefInventory.filter(
          (i) => i.unitsInStock > i.lowStockThreshold
        ).length;
        const healthyStockPct =
          state.reliefInventory.length > 0
            ? Math.round((healthySkus / state.reliefInventory.length) * 100)
            : 0;
        const approvedReportsCount = scopedGeneratedReports.filter(
          (r) => r.approvalStatus === 'Approved'
        ).length;
        const pendingReportsCount = scopedGeneratedReports.filter(
          (r) => r.approvalStatus === 'Pending Approval'
        ).length;
        const rejectedReportsCount = scopedGeneratedReports.filter(
          (r) => r.approvalStatus === 'Rejected'
        ).length;

        const hoveredMetric = metrics.find((m) => m.key === hoveredBarKey) || null;

        return (
          <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#CBD5E1] dark:border-slate-700 bg-white/70 dark:bg-slate-900/40 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#F59E0B]" />
                <div>
                  <h2 className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-slate-100">
                    Operational Numbers Overview
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Live comparison of shelter capacity, evacuee check-ins, active incidents, and relief stock
                  </p>
                </div>
              </div>
              <div className="inline-flex items-center rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-slate-100/80 dark:bg-slate-900/70 p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setChartScale('linear')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    chartScale === 'linear'
                      ? 'bg-[#0B1220] text-white dark:bg-[#F59E0B] dark:text-[#0B1220]'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  Linear
                </button>
                <button
                  type="button"
                  onClick={() => setChartScale('log')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    chartScale === 'log'
                      ? 'bg-[#0B1220] text-white dark:bg-[#F59E0B] dark:text-[#0B1220]'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  Log scale
                </button>
              </div>
            </div>

            <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-7 space-y-2">
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    className="w-full h-56 select-none"
                    role="img"
                    aria-label="Operational numbers bar chart"
                  >
                    {/* Horizontal gridlines & Y-axis labels */}
                    {yTicks.map((tick) => {
                      const ratio = getRatio(tick);
                      const y = padTop + plotH - ratio * plotH;
                      return (
                        <g key={tick}>
                          <line
                            x1={padLeft}
                            x2={svgW - padRight}
                            y1={y}
                            y2={y}
                            stroke="currentColor"
                            strokeDasharray={tick === 0 ? undefined : '3 3'}
                            className={
                              tick === 0
                                ? 'text-slate-300 dark:text-slate-600'
                                : 'text-slate-200 dark:text-slate-700/80'
                            }
                            strokeWidth={1}
                          />
                          <text
                            x={padLeft - 8}
                            y={y + 3.5}
                            textAnchor="end"
                            className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                          >
                            {tick.toLocaleString()}
                          </text>
                        </g>
                      );
                    })}

                    {/* Bars */}
                    {metrics.map((m, idx) => {
                      const ratio = getRatio(m.value);
                      const rawBarH = ratio * plotH;
                      const barH = m.value > 0 ? Math.max(8, rawBarH) : 2;
                      const x = padLeft + idx * slotW + (slotW - barW) / 2;
                      const y = padTop + plotH - barH;
                      const isHovered = hoveredBarKey === m.key;

                      return (
                        <g
                          key={m.key}
                          onMouseEnter={() => setHoveredBarKey(m.key)}
                          onMouseLeave={() => setHoveredBarKey(null)}
                          className="cursor-pointer"
                        >
                          {/* Subtle hover column highlight */}
                          {isHovered && (
                            <rect
                              x={x - 6}
                              y={padTop - 6}
                              width={barW + 12}
                              height={plotH + 10}
                              rx={8}
                              fill={m.color}
                              fillOpacity={0.08}
                            />
                          )}
                          {/* Rounded top bar */}
                          <rect
                            x={x}
                            y={y}
                            width={barW}
                            height={barH}
                            rx={6}
                            fill={m.color}
                            fillOpacity={isHovered || !hoveredBarKey ? 0.92 : 0.55}
                            className="transition-all duration-300"
                          />
                          {/* Exact value label above bar */}
                          <text
                            x={x + barW / 2}
                            y={y - 7}
                            textAnchor="middle"
                            className="fill-[#0F172A] dark:fill-slate-100 text-[11px] font-bold font-mono"
                          >
                            {m.value.toLocaleString()}
                          </text>
                          {/* X-axis label */}
                          <text
                            x={x + barW / 2}
                            y={svgH - 12}
                            textAnchor="middle"
                            className="fill-slate-600 dark:fill-slate-300 text-[11px] font-semibold"
                          >
                            {m.shortLabel}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Interactive Legend / Hover Readout */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#CBD5E1]/70 dark:border-slate-700/70 text-[11px]">
                  <div className="flex flex-wrap items-center gap-3">
                    {metrics.map((m) => (
                      <span key={m.key} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <span className={`w-2.5 h-2.5 rounded-sm ${m.barBg}`} />
                        {m.shortLabel}
                      </span>
                    ))}
                  </div>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {hoveredMetric
                      ? `${hoveredMetric.label}: ${hoveredMetric.value.toLocaleString()} (${hoveredMetric.sub})`
                      : chartScale === 'log'
                      ? 'Logarithmic axis · exact counts labeled'
                      : 'Linear axis · exact counts labeled'}
                  </span>
                </div>
              </div>

              {/* Right Breakdown Gauges */}
              <div className="lg:col-span-5 space-y-3.5 lg:border-l lg:border-[#CBD5E1]/80 dark:lg:border-slate-700/80 lg:pl-5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#0F172A] dark:text-slate-200">
                      Shelter occupancy rate
                    </span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {totalCheckedIn.toLocaleString()} / {totalCapacity.toLocaleString()} ({occupancyPct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${Math.max(totalCheckedIn > 0 ? 2 : 0, occupancyPct)}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#0F172A] dark:text-slate-200">
                      Active vs. total logged incidents
                    </span>
                    <span className="font-mono font-bold text-[#BE123C] dark:text-rose-400 tabular-nums">
                      {activeIncidents} / {approvedIncidents.length} ({activeIncPct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#E11D48] transition-all duration-300"
                      style={{ width: `${activeIncPct}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#0F172A] dark:text-slate-200">
                      Supply SKUs above threshold
                    </span>
                    <span className="font-mono font-bold text-amber-800 dark:text-[#F59E0B] tabular-nums">
                      {healthySkus} / {state.reliefInventory.length} ({healthyStockPct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#F59E0B] transition-all duration-300"
                      style={{ width: `${healthyStockPct}%` }}
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-[#CBD5E1]/70 dark:border-slate-700/70 grid grid-cols-3 gap-2 text-center">
                  <button
                    type="button"
                    onClick={() =>
                      setReportStatusFilter((prev) => (prev === 'Approved' ? 'All' : 'Approved'))
                    }
                    className={`rounded-lg border px-2 py-1.5 transition-colors ${
                      reportStatusFilter === 'Approved'
                        ? 'border-emerald-600 bg-emerald-500/20 ring-1 ring-emerald-600/40'
                        : 'border-emerald-500/25 bg-emerald-500/10 hover:border-emerald-500/50'
                    }`}
                  >
                    <div className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                      Approved
                    </div>
                    <div className="text-sm font-bold font-mono tabular-nums text-emerald-900 dark:text-emerald-200">
                      {approvedReportsCount}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setReportStatusFilter((prev) =>
                        prev === 'Pending Approval' ? 'All' : 'Pending Approval'
                      )
                    }
                    className={`rounded-lg border px-2 py-1.5 transition-colors ${
                      reportStatusFilter === 'Pending Approval'
                        ? 'border-[#D97706] bg-[#F59E0B]/25 ring-1 ring-[#F59E0B]/50'
                        : 'border-[#F59E0B]/30 bg-[#F59E0B]/10 hover:border-[#F59E0B]/60'
                    }`}
                  >
                    <div className="text-[10px] font-semibold text-amber-900 dark:text-amber-300">
                      Pending
                    </div>
                    <div className="text-sm font-bold font-mono tabular-nums text-amber-950 dark:text-amber-200">
                      {pendingReportsCount}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setReportStatusFilter((prev) => (prev === 'Rejected' ? 'All' : 'Rejected'))
                    }
                    className={`rounded-lg border px-2 py-1.5 transition-colors ${
                      reportStatusFilter === 'Rejected'
                        ? 'border-[#E11D48] bg-[#E11D48]/20 ring-1 ring-[#E11D48]/40'
                        : 'border-[#E11D48]/25 bg-[#E11D48]/10 hover:border-[#E11D48]/50'
                    }`}
                  >
                    <div className="text-[10px] font-semibold text-[#BE123C] dark:text-rose-300">
                      Rejected
                    </div>
                    <div className="text-sm font-bold font-mono tabular-nums text-[#BE123C] dark:text-rose-200">
                      {rejectedReportsCount}
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Generated & Approval-Tracked Official Reports */}
      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#CBD5E1] dark:border-slate-700 bg-white/70 dark:bg-slate-900/40 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-[#F59E0B]" />
            <h2 className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-slate-100">
              Official Division Reports &amp; Approval Log
            </h2>
            {reportStatusFilter !== 'All' && (
              <button
                type="button"
                onClick={() => setReportStatusFilter('All')}
                className="px-2 py-0.5 text-[10px] font-semibold rounded-md border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#F59E0B]"
              >
                Filter: {reportStatusFilter} &times;
              </button>
            )}
          </div>
          <span className="text-[11px] font-mono text-slate-500 tabular-nums">
            {totalReports} reports
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-2.5">Report title</th>
                <th className="px-4 py-2.5">Division &amp; type</th>
                <th className="px-4 py-2.5">Prepared by</th>
                <th className="px-4 py-2.5">Approval status</th>
                <th className="px-4 py-2.5 min-w-[165px] text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {paginatedReports.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    {reportStatusFilter === 'All'
                      ? 'No generated division reports yet.'
                      : `No ${reportStatusFilter.toLowerCase()} division reports found.`}
                  </td>
                </tr>
              ) : (
                paginatedReports.map((rep) => (
                  <tr key={rep.id}>
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#0F172A] dark:text-slate-100">
                        {rep.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {rep.summary}
                      </div>
                    </td>
                    <td className="px-4 py-3 space-y-1">
                      <span
                        className={`inline-block px-1.5 py-0.5 text-[10px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                          rep.department
                        )}`}
                      >
                        {rep.department}
                      </span>
                      <div className="text-[11px] font-medium">{rep.reportType}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{rep.generatedByName}</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {formatShortDateTime(rep.createdAt)}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <AlertBadge level={rep.approvalStatus} />
                    </td>
                    <td className="px-4 py-3 min-w-[165px] text-right">
                      <div className="flex items-center justify-end gap-2.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setInspectingReport(rep)}
                          title="View full report details"
                          className="tactile shrink-0 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
                        >
                          <Eye className="w-3 h-3" />
                          View
                        </button>
                        {perms.canApprove && rep.approvalStatus === 'Pending Approval' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => approveGeneratedReport(rep.id)}
                              className="tactile shrink-0 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Approve Report
                            </button>
                            <button
                              type="button"
                              onClick={() => rejectGeneratedReport(rep.id)}
                              className="tactile shrink-0 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#E11D48] text-white hover:bg-rose-700 whitespace-nowrap"
                            >
                              <XCircle className="w-3 h-3" />
                              Reject
                            </button>
                          </>
                        ) : (
                          <span className="w-16 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                            {rep.rowCount} rows
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalReports > 0 && (
          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/40 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600 dark:text-slate-300 font-medium tabular-nums">
              Showing{' '}
              <span className="font-bold text-[#0F172A] dark:text-slate-100">
                {startIndex + 1}–{Math.min(endIndex, totalReports)}
              </span>{' '}
              of{' '}
              <span className="font-bold text-[#0F172A] dark:text-slate-100">
                {totalReports}
              </span>{' '}
              reports
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 whitespace-nowrap transition-colors ${
                  safePage <= 1
                    ? 'opacity-50 cursor-not-allowed'
                    : 'tactile hover:border-[#F59E0B]'
                }`}
              >
                &larr; Previous
              </button>

              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => {
                const isActive = pageNum === safePage;
                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => setCurrentPage(pageNum)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`min-w-[32px] h-8 px-2 text-xs font-bold rounded-lg border tabular-nums transition-colors ${
                      isActive
                        ? 'bg-[#0B1220] text-white border-[#0B1220] dark:bg-[#F59E0B] dark:text-[#0B1220] dark:border-[#F59E0B]'
                        : 'bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-200 border-[#CBD5E1] dark:border-slate-700 hover:border-[#F59E0B]'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 whitespace-nowrap transition-colors ${
                  safePage >= totalPages
                    ? 'opacity-50 cursor-not-allowed'
                    : 'tactile hover:border-[#F59E0B]'
                }`}
              >
                Next &rarr;
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Privacy compliance notice */}
      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <div className="font-bold text-[#0F172A] dark:text-slate-100">
            Data Privacy &amp; Audit Compliance Notice (RA 10173)
          </div>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            Resident registers and evacuation reports contain personal household information intended
            solely for authorized MDRRMO / PDRRMO humanitarian coordination. Every CSV export is
            recorded in the Activity log with user identity and timestamp.
          </p>
        </div>
      </div>

      {/* Scoped CSV Export Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {scopedExportReports.map((rep) => (
          <div
            key={rep.id}
            className="tactile-subtle rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                  {rep.title}
                </h3>
                <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                  {rep.count} rows
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                {rep.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleDownload(rep)}
              className="tactile w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400"
            >
              <Download className="w-3.5 h-3.5" />
              Download CSV
            </button>
          </div>
        ))}
      </div>

      {/* Unified Report Inspection Modal (z-[9999]) */}
      <ApprovalInspectionModal
        target={
          inspectingReport ? { kind: 'generated_report', item: inspectingReport } : null
        }
        onClose={() => setInspectingReport(null)}
        canApprove={perms.canApprove}
        readOnlyReason={
          !perms.canApprove
            ? 'Read-Only View — Approval restricted to Division Head or Executive Director'
            : undefined
        }
        approveLabel="Approve Report"
        rejectLabel="Reject"
        onApprove={() => {
          if (inspectingReport) approveGeneratedReport(inspectingReport.id);
        }}
        onReject={() => {
          if (inspectingReport) rejectGeneratedReport(inspectingReport.id);
        }}
      />
    </div>
  );
};
