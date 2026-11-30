import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Info,
  LayoutGrid,
  MapPin,
  Table as TableIcon,
  Users,
} from 'lucide-react';
import { formatShortDateTime, useResilink } from '../context/ResilinkContext';
import {
  AffectedArea,
  AlertLevel,
  EvacuationCenter,
  Evacuee,
  Household,
  Municipality,
  RegistrationRequest,
  Resident,
  RoadCondition,
  ShelterArchetype,
  VehicleAccess,
} from '../types/resilink';
import { MUNICIPALITY_COORDS, MapPinPicker } from '../components/LeafletMap';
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
  NAFieldInput,
  NATextareaField,
  PHONE_VALIDATION_ERROR,
  isNAValue,
  isValidNumericPhoneOrNA,
  sanitizePhoneDigits,
} from '../components/ValidatedFormFields';
import { DepartmentTasksBanner } from '../components/DepartmentTasksBanner';
import { EvacuationCenter3DModal } from '../components/EvacuationCenter3DModal';
import { AffectedAreasAnalyticsCard } from '../components/AffectedAreasAnalyticsCard';
import { getModulePermissions } from '../utils/permissions';
import { downloadCsvFile } from '../utils/csvExport';

// 5. REGISTRATION REVIEW MODULE
export const RegistrationReviewView: React.FC = () => {
  const { state, activeUser, saveRegistration, deleteRegistration, recordAudit, showToast } =
    useResilink();
  const perms = getModulePermissions(activeUser, 'registration_review');
  const { filters, setFilters, matchesCommon } = useTableFilters('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RegistrationRequest | null>(null);
  const [viewing, setViewing] = useState<RegistrationRequest | null>(null);
  const [deleting, setDeleting] = useState<RegistrationRequest | null>(null);
  const [existingHhId, setExistingHhId] = useState('__new__');

  const [form, setForm] = useState({
    fullName: '',
    age: 35,
    municipality: '' as Municipality | '',
    barangay: '',
    homeAddress: '',
    phone: '',
    householdLabel: '',
    supportNeeds: 'None',
    medicalCondition: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    reviewStatus: 'Pending' as RegistrationRequest['reviewStatus'],
    staffAssignedAreaId: '',
  });
  const [regReviewNA, setRegReviewNA] = useState({
    phone: false,
    medicalCondition: false,
    emergencyName: false,
    emergencyPhone: false,
  });
  const [regReviewErrors, setRegReviewErrors] = useState<{
    phone?: string;
    emergencyPhone?: string;
  }>({});

  const openCreate = () => {
    setEditing(null);
    setExistingHhId('__new__');
    setRegReviewNA({
      phone: false,
      medicalCondition: false,
      emergencyName: false,
      emergencyPhone: false,
    });
    setRegReviewErrors({});
    setForm({
      fullName: '',
      age: 35,
      municipality: '',
      barangay: '',
      homeAddress: '',
      phone: '',
      householdLabel: '',
      supportNeeds: 'None',
      medicalCondition: '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      reviewStatus: 'Pending',
      staffAssignedAreaId: state.affectedAreas[0]?.id || '',
    });
    setModalOpen(true);
  };

  const openEdit = (reg: RegistrationRequest) => {
    setEditing(reg);
    setExistingHhId(reg.linkedHouseholdId || '__new__');
    const phoneNA = isNAValue(reg.phone);
    const emgPhoneNA = isNAValue(reg.emergencyContactPhone);
    setRegReviewNA({
      phone: phoneNA,
      medicalCondition: isNAValue(reg.medicalCondition),
      emergencyName: isNAValue(reg.emergencyContactName),
      emergencyPhone: emgPhoneNA,
    });
    setRegReviewErrors({});
    setForm({
      fullName: reg.fullName,
      age: reg.age,
      municipality: reg.municipality,
      barangay: reg.barangay,
      homeAddress: reg.homeAddress,
      phone: phoneNA ? 'N/A' : sanitizePhoneDigits(reg.phone || ''),
      householdLabel: reg.householdLabel,
      supportNeeds: reg.supportNeeds,
      medicalCondition: reg.medicalCondition,
      emergencyContactName: reg.emergencyContactName,
      emergencyContactPhone: emgPhoneNA ? 'N/A' : sanitizePhoneDigits(reg.emergencyContactPhone || ''),
      reviewStatus: reg.reviewStatus,
      staffAssignedAreaId: reg.staffAssignedAreaId,
    });
    setModalOpen(true);
  };

  const filtered = useMemo(
    () =>
      state.registrations.filter((r) =>
        matchesCommon(
          r.municipality,
          r.updatedAt,
          [r.fullName, r.barangay, r.homeAddress, r.householdLabel, r.supportNeeds],
          r.reviewStatus
        )
      ),
    [state.registrations, filters]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim()) {
      showToast('Full name is required', 'error');
      return;
    }
    if (!form.municipality) {
      showToast('Please choose a city / municipality', 'error');
      return;
    }
    const nextErrors: { phone?: string; emergencyPhone?: string } = {};
    if (!isValidNumericPhoneOrNA(form.phone, regReviewNA.phone, false)) {
      nextErrors.phone = PHONE_VALIDATION_ERROR;
    }
    if (!isValidNumericPhoneOrNA(form.emergencyContactPhone, regReviewNA.emergencyPhone, false)) {
      nextErrors.emergencyPhone = PHONE_VALIDATION_ERROR;
    }
    if (nextErrors.phone || nextErrors.emergencyPhone) {
      setRegReviewErrors(nextErrors);
      showToast('Please fix the highlighted phone number fields before saving', 'error');
      return;
    }
    setRegReviewErrors({});
    saveRegistration(
      {
        id: editing?.id,
        ...form,
        phone: regReviewNA.phone ? 'N/A' : form.phone.trim(),
        medicalCondition: regReviewNA.medicalCondition ? 'N/A' : form.medicalCondition.trim(),
        emergencyContactName: regReviewNA.emergencyName ? 'N/A' : form.emergencyContactName.trim(),
        emergencyContactPhone: regReviewNA.emergencyPhone ? 'N/A' : form.emergencyContactPhone.trim(),
        municipality: form.municipality as Municipality,
      },
      existingHhId
    );
    setRegReviewNA({
      phone: false,
      medicalCondition: false,
      emergencyName: false,
      emergencyPhone: false,
    });
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-registrations.csv',
      ['Full Name', 'Age', 'Municipality', 'Barangay', 'Address', 'Phone', 'Household', 'Support Needs', 'Review Status'],
      filtered.map((r) => [
        r.fullName,
        r.age,
        r.municipality,
        r.barangay,
        r.homeAddress,
        r.phone,
        r.householdLabel,
        r.supportNeeds,
        r.reviewStatus,
      ])
    );
    recordAudit({
      module: 'Registration review',
      action: 'Exported CSV',
      recordTitle: 'resilink-registrations.csv',
      summary: `Exported ${filtered.length} registration records.`,
    });
    showToast('Exported registration review CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Registration review"
        subtitle="Verify incoming resident support requests; approving automatically creates linked Households and Residents records."
        addLabel="Add registration"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
      />

      {activeUser.department === 'CAID' && <DepartmentTasksBanner department="CAID" />}

      {(perms.viewOnly || !perms.canDelete || !perms.canApprove) && (
        <ReadOnlyNotice
          moduleName="Registration review"
          role={activeUser.role}
          reason={perms.reason}
        />
      )}

      <WorkflowGuideBanner
        title="Resident support verification"
        steps={[
          'Inspect incoming resident support submissions from the public Register portal or add one manually.',
          'Assign a Staff-assigned area and select an Existing household (or auto-create a new one).',
          'Set Review status to Approved to automatically create their Household and Resident records.',
        ]}
        whereItGoes="Approved registrations immediately create records in Households and Residents for shelter check-in and relief dispatch."
      />

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Pending', 'Approved', 'Declined']}
        statusLabel="All review statuses"
        searchPlaceholder="Search name, barangay, address..."
      />

      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Full name</th>
                <th className="px-4 py-3">Age</th>
                <th className="px-4 py-3">City / municipality</th>
                <th className="px-4 py-3">Barangay</th>
                <th className="px-4 py-3">Home address</th>
                <th className="px-4 py-3">Review status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    No registration requests match your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((reg) => (
                  <tr key={reg.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#0F172A] dark:text-slate-100">
                        {reg.fullName}
                      </div>
                      <div className="text-[11px] text-slate-500">{reg.supportNeeds}</div>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">{reg.age}</td>
                    <td className="px-4 py-3">{reg.municipality}</td>
                    <td className="px-4 py-3">{reg.barangay}</td>
                    <td className="px-4 py-3 max-w-[220px] truncate">{reg.homeAddress}</td>
                    <td className="px-4 py-3">
                      <AlertBadge level={reg.reviewStatus} />
                    </td>
                    <td className="px-4 py-3">
                      <RowActions
                        canUpdate={perms.canUpdate}
                        canDelete={perms.canDelete}
                        onView={() => setViewing(reg)}
                        onEdit={() => openEdit(reg)}
                        onDelete={() => setDeleting(reg)}
                        extraAction={
                          perms.canApprove && reg.reviewStatus === 'Pending' ? (
                            <button
                              type="button"
                              onClick={() =>
                                saveRegistration({ ...reg, reviewStatus: 'Approved' }, reg.linkedHouseholdId)
                              }
                              title="Approve registration (CAID Head)"
                              className="tactile inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Approve
                            </button>
                          ) : null
                        }
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onBack={() => setModalOpen(false)}
        title={editing ? 'Review / Edit registration' : 'Add resident registration'}
        subtitle="Setting status to Approved automatically creates or links their Household and Resident records."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Full name *</label>
              <input
                required
                autoCapitalize="words"
                value={form.fullName}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Age *</label>
              <input
                type="number"
                inputMode="numeric"
                required
                value={form.age}
                onChange={(e) => setForm((f) => ({ ...f, age: Number(e.target.value) }))}
                className={FieldInputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
              <label className="block text-xs font-semibold mb-1">Barangay *</label>
              <input
                required
                autoCapitalize="words"
                value={form.barangay}
                onChange={(e) => setForm((f) => ({ ...f, barangay: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <NAFieldInput
              label="Phone"
              kind="tel"
              value={form.phone}
              onChange={(next) => {
                setForm((f) => ({ ...f, phone: next }));
                if (regReviewErrors.phone) setRegReviewErrors((errs) => ({ ...errs, phone: undefined }));
              }}
              isNA={regReviewNA.phone}
              onToggleNA={(checked) => {
                setRegReviewNA((n) => ({ ...n, phone: checked }));
                if (checked) setRegReviewErrors((errs) => ({ ...errs, phone: undefined }));
              }}
              placeholder="e.g. 09171234567"
              error={regReviewErrors.phone}
              labelClassName="text-xs font-semibold"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Home address *</label>
              <input
                required
                value={form.homeAddress}
                onChange={(e) => setForm((f) => ({ ...f, homeAddress: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Household label *</label>
              <input
                required
                autoCapitalize="words"
                value={form.householdLabel}
                onChange={(e) => setForm((f) => ({ ...f, householdLabel: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Support needs</label>
              <select
                value={form.supportNeeds}
                onChange={(e) => setForm((f) => ({ ...f, supportNeeds: e.target.value }))}
                className={FieldInputClass}
              >
                {['None', 'Mobility assistance', 'Medical', 'Infant supplies', 'Senior care', 'Medical / Cold chain'].map(
                  (n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  )
                )}
              </select>
            </div>
            <NAFieldInput
              label="Medical condition"
              value={form.medicalCondition}
              onChange={(next) => setForm((f) => ({ ...f, medicalCondition: next }))}
              isNA={regReviewNA.medicalCondition}
              onToggleNA={(checked) => setRegReviewNA((n) => ({ ...n, medicalCondition: checked }))}
              labelClassName="text-xs font-semibold"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <NAFieldInput
              label="Emergency contact name"
              autoCapitalize="words"
              value={form.emergencyContactName}
              onChange={(next) => setForm((f) => ({ ...f, emergencyContactName: next }))}
              isNA={regReviewNA.emergencyName}
              onToggleNA={(checked) => setRegReviewNA((n) => ({ ...n, emergencyName: checked }))}
              labelClassName="text-xs font-semibold"
            />
            <NAFieldInput
              label="Emergency contact phone"
              kind="tel"
              value={form.emergencyContactPhone}
              onChange={(next) => {
                setForm((f) => ({ ...f, emergencyContactPhone: next }));
                if (regReviewErrors.emergencyPhone) {
                  setRegReviewErrors((errs) => ({ ...errs, emergencyPhone: undefined }));
                }
              }}
              isNA={regReviewNA.emergencyPhone}
              onToggleNA={(checked) => {
                setRegReviewNA((n) => ({ ...n, emergencyPhone: checked }));
                if (checked) {
                  setRegReviewErrors((errs) => ({ ...errs, emergencyPhone: undefined }));
                }
              }}
              placeholder="e.g. 09171234567"
              error={regReviewErrors.emergencyPhone}
              labelClassName="text-xs font-semibold"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#CBD5E1] dark:border-slate-700">
            <div>
              <label className="block text-xs font-semibold mb-1">Review status *</label>
              <select
                value={form.reviewStatus}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    reviewStatus: e.target.value as RegistrationRequest['reviewStatus'],
                  }))
                }
                className={FieldInputClass}
              >
                <option value="Pending">Pending</option>
                <option value="Approved" disabled={!perms.canApprove}>
                  Approved {!perms.canApprove ? '(CAID Head only)' : ''}
                </option>
                <option value="Declined" disabled={!perms.canApprove}>
                  Declined {!perms.canApprove ? '(CAID Head only)' : ''}
                </option>
              </select>
              {!perms.canApprove && (
                <p className="text-[10px] text-amber-700 dark:text-amber-300 mt-1">
                  Final approval requires CAID Head.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Staff-assigned area</label>
              <select
                value={form.staffAssignedAreaId}
                onChange={(e) => setForm((f) => ({ ...f, staffAssignedAreaId: e.target.value }))}
                className={FieldInputClass}
              >
                <option value="">Unassigned</option>
                {state.affectedAreas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.areaName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Existing household</label>
              <select
                value={existingHhId}
                onChange={(e) => setExistingHhId(e.target.value)}
                className={FieldInputClass}
              >
                <option value="__new__">Create new household automatically</option>
                {state.households.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.householdLabel} ({h.municipality})
                  </option>
                ))}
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
              Save review decision
            </button>
          </div>
        </form>
      </ModalShell>

      <DetailViewModal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.fullName || 'Registration details'}
        fields={
          viewing
            ? [
                { label: 'Age', value: viewing.age },
                { label: 'Municipality & Barangay', value: `${viewing.municipality}, Brgy. ${viewing.barangay}` },
                { label: 'Home address', value: viewing.homeAddress },
                { label: 'Phone', value: viewing.phone },
                { label: 'Household label', value: viewing.householdLabel },
                { label: 'Support needs', value: viewing.supportNeeds },
                { label: 'Medical condition', value: viewing.medicalCondition || 'None' },
                { label: 'Emergency contact', value: `${viewing.emergencyContactName} (${viewing.emergencyContactPhone})` },
                { label: 'Review status', value: <AlertBadge level={viewing.reviewStatus} /> },
              ]
            : []
        }
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteRegistration(deleting.id)}
        itemName={deleting?.fullName || ''}
      />
    </div>
  );
};

// 6. RESIDENTS MODULE
export const ResidentsView: React.FC = () => {
  const { state, activeUser, saveResident, deleteResident, recordAudit, showToast } = useResilink();
  const perms = getModulePermissions(activeUser, 'residents');
  const { filters, setFilters, matchesCommon } = useTableFilters('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Resident | null>(null);
  const [viewing, setViewing] = useState<Resident | null>(null);
  const [deleting, setDeleting] = useState<Resident | null>(null);

  const [form, setForm] = useState({
    fullName: '',
    householdId: '',
    age: 30,
    phone: '',
    supportNeeds: 'None',
    medicalCondition: '',
    status: 'Affected' as Resident['status'],
  });
  const [resNA, setResNA] = useState({ phone: false, medicalCondition: false });
  const [resErrors, setResErrors] = useState<{ phone?: string }>({});

  const openCreate = () => {
    setEditing(null);
    setResNA({ phone: false, medicalCondition: false });
    setResErrors({});
    setForm({
      fullName: '',
      householdId: state.households[0]?.id || '',
      age: 30,
      phone: '',
      supportNeeds: 'None',
      medicalCondition: '',
      status: 'Affected',
    });
    setModalOpen(true);
  };

  const openEdit = (r: Resident) => {
    setEditing(r);
    const phoneNA = isNAValue(r.phone);
    setResNA({
      phone: phoneNA,
      medicalCondition: isNAValue(r.medicalCondition),
    });
    setResErrors({});
    setForm({
      fullName: r.fullName,
      householdId: r.householdId,
      age: r.age,
      phone: phoneNA ? 'N/A' : sanitizePhoneDigits(r.phone || ''),
      supportNeeds: r.supportNeeds,
      medicalCondition: r.medicalCondition,
      status: r.status,
    });
    setModalOpen(true);
  };

  const filtered = useMemo(
    () =>
      state.residents.filter((r) =>
        matchesCommon(
          r.municipality,
          r.updatedAt,
          [r.fullName, r.householdLabel, r.supportNeeds, r.medicalCondition],
          r.status
        )
      ),
    [state.residents, filters]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.householdId) {
      showToast('Full name and household are required', 'error');
      return;
    }
    if (!isValidNumericPhoneOrNA(form.phone, resNA.phone, false)) {
      setResErrors({ phone: PHONE_VALIDATION_ERROR });
      showToast('Please enter a valid numeric phone number or check N/A', 'error');
      return;
    }
    setResErrors({});
    saveResident({
      id: editing?.id,
      ...form,
      phone: resNA.phone ? 'N/A' : form.phone.trim(),
      medicalCondition: resNA.medicalCondition ? 'N/A' : form.medicalCondition.trim(),
    });
    setResNA({ phone: false, medicalCondition: false });
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-residents.csv',
      ['Full Name', 'Household', 'Municipality', 'Age', 'Support Needs', 'Medical Condition', 'Status'],
      filtered.map((r) => [
        r.fullName,
        r.householdLabel,
        r.municipality,
        r.age,
        r.supportNeeds,
        r.medicalCondition,
        r.status,
      ])
    );
    recordAudit({
      module: 'Residents',
      action: 'Exported CSV',
      recordTitle: 'resilink-residents.csv',
      summary: `Exported ${filtered.length} resident profiles.`,
    });
    showToast('Exported residents CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Residents"
        subtitle="Maintain individual resident profiles linked to Households."
        addLabel="Add resident"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
      />

      {(perms.viewOnly || !perms.canAdd || !perms.canDelete) && (
        <ReadOnlyNotice moduleName="Residents" role={activeUser.role} reason={perms.reason} />
      )}

      <WorkflowGuideBanner
        title="Resident profiling workflow"
        steps={[
          'Step 1: Create household in Households first if the family is not listed.',
          'Step 2: Select household when adding or editing the resident profile.',
          'Step 3: Record shelter check-ins separately inside the Evacuees module.',
        ]}
        whereItGoes="Resident profiles feed the Evacuees check-in roster and Reports & exports Resident register."
      />

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Affected', 'Assisted', 'Safe']}
        statusLabel="All statuses"
        searchPlaceholder="Search resident, household, support needs..."
      />

      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Full name</th>
                <th className="px-4 py-3">Household</th>
                <th className="px-4 py-3">Age</th>
                <th className="px-4 py-3">Support needs</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#0F172A] dark:text-slate-100">{r.fullName}</div>
                    <div className="text-[11px] text-slate-500">{r.municipality}</div>
                  </td>
                  <td className="px-4 py-3 font-medium">{r.householdLabel}</td>
                  <td className="px-4 py-3 font-mono tabular-nums">{r.age}</td>
                  <td className="px-4 py-3">{r.supportNeeds}</td>
                  <td className="px-4 py-3">
                    <AlertBadge level={r.status} />
                  </td>
                  <td className="px-4 py-3">
                    <RowActions
                      canUpdate={perms.canUpdate}
                      canDelete={perms.canDelete}
                      onView={() => setViewing(r)}
                      onEdit={() => openEdit(r)}
                      onDelete={() => setDeleting(r)}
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
        title={editing ? 'Edit resident' : 'Add resident'}
        subtitle="Link resident directly to an existing Household."
      >
        <div className="rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3 text-xs text-amber-950 dark:text-amber-200">
          <div className="font-bold mb-1">3-Step Workflow Guide</div>
          <div>1. Create household → 2. Select household → 3. Record evacuation separately in Evacuees</div>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Full name *</label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Age *</label>
              <input
                type="number"
                required
                value={form.age}
                onChange={(e) => setForm((f) => ({ ...f, age: Number(e.target.value) }))}
                className={FieldInputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Select household *</label>
              <select
                required
                value={form.householdId}
                onChange={(e) => setForm((f) => ({ ...f, householdId: e.target.value }))}
                className={FieldInputClass}
              >
                <option value="">Choose household...</option>
                {state.households.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.householdLabel} ({h.municipality})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Status *</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({ ...f, status: e.target.value as Resident['status'] }))
                }
                className={FieldInputClass}
              >
                <option value="Affected">Affected</option>
                <option value="Assisted">Assisted</option>
                <option value="Safe">Safe</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Support needs</label>
              <select
                value={form.supportNeeds}
                onChange={(e) => setForm((f) => ({ ...f, supportNeeds: e.target.value }))}
                className={FieldInputClass}
              >
                {['None', 'Mobility assistance', 'Medical', 'Infant supplies', 'Senior care', 'Medical / Cold chain'].map(
                  (n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  )
                )}
              </select>
            </div>
            <NAFieldInput
              label="Phone"
              kind="tel"
              value={form.phone}
              onChange={(next) => {
                setForm((f) => ({ ...f, phone: next }));
                if (resErrors.phone) setResErrors({});
              }}
              isNA={resNA.phone}
              onToggleNA={(checked) => {
                setResNA((n) => ({ ...n, phone: checked }));
                if (checked) setResErrors({});
              }}
              placeholder="e.g. 09171234567"
              error={resErrors.phone}
              labelClassName="text-xs font-semibold"
            />
          </div>

          <NAFieldInput
            label="Medical condition"
            value={form.medicalCondition}
            onChange={(next) => setForm((f) => ({ ...f, medicalCondition: next }))}
            isNA={resNA.medicalCondition}
            onToggleNA={(checked) => setResNA((n) => ({ ...n, medicalCondition: checked }))}
            labelClassName="text-xs font-semibold"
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
              {editing ? 'Save resident' : 'Add resident'}
            </button>
          </div>
        </form>
      </ModalShell>

      <DetailViewModal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.fullName || 'Resident details'}
        fields={
          viewing
            ? [
                { label: 'Household', value: viewing.householdLabel },
                { label: 'Municipality', value: viewing.municipality },
                { label: 'Age', value: viewing.age },
                { label: 'Status', value: <AlertBadge level={viewing.status} /> },
                { label: 'Support needs', value: viewing.supportNeeds },
                { label: 'Medical condition', value: viewing.medicalCondition || 'None' },
                { label: 'Phone', value: viewing.phone || '—' },
              ]
            : []
        }
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteResident(deleting.id)}
        itemName={deleting?.fullName || ''}
      />
    </div>
  );
};

// 7. HOUSEHOLDS MODULE
export const HouseholdsView: React.FC = () => {
  const { state, activeUser, saveHousehold, deleteHousehold, recordAudit, showToast } =
    useResilink();
  const perms = getModulePermissions(activeUser, 'households');
  const { filters, setFilters, matchesCommon } = useTableFilters('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Household | null>(null);
  const [viewing, setViewing] = useState<Household | null>(null);
  const [deleting, setDeleting] = useState<Household | null>(null);

  const [form, setForm] = useState({
    municipality: '' as Municipality | '',
    householdLabel: '',
    linkedAffectedAreaId: '',
    address: '',
    contactName: '',
    contactPhone: '',
    barangay: '',
    privateNotes: '',
    householdAffected: true,
  });
  const [hhNA, setHhNA] = useState({ contactPhone: false, privateNotes: false });
  const [hhErrors, setHhErrors] = useState<{ contactPhone?: string }>({});

  const openCreate = () => {
    setEditing(null);
    setHhNA({ contactPhone: false, privateNotes: false });
    setHhErrors({});
    setForm({
      municipality: '',
      householdLabel: '',
      linkedAffectedAreaId: state.affectedAreas[0]?.id || '',
      address: '',
      contactName: '',
      contactPhone: '',
      barangay: '',
      privateNotes: '',
      householdAffected: true,
    });
    setModalOpen(true);
  };

  const openEdit = (h: Household) => {
    setEditing(h);
    const phoneNA = isNAValue(h.contactPhone);
    setHhNA({
      contactPhone: phoneNA,
      privateNotes: isNAValue(h.privateNotes),
    });
    setHhErrors({});
    setForm({
      municipality: h.municipality,
      householdLabel: h.householdLabel,
      linkedAffectedAreaId: h.linkedAffectedAreaId,
      address: h.address,
      contactName: h.contactName,
      contactPhone: phoneNA ? 'N/A' : sanitizePhoneDigits(h.contactPhone || ''),
      barangay: h.barangay,
      privateNotes: h.privateNotes,
      householdAffected: h.householdAffected,
    });
    setModalOpen(true);
  };

  const filtered = useMemo(
    () =>
      state.households.filter((h) =>
        matchesCommon(
          h.municipality,
          h.updatedAt,
          [h.householdLabel, h.address, h.contactName, h.barangay],
          h.householdAffected ? 'Affected' : 'Monitoring'
        )
      ),
    [state.households, filters]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.municipality) {
      showToast('Please choose a city / municipality', 'error');
      return;
    }
    if (!form.householdLabel.trim() || !form.address.trim()) {
      showToast('Household label and address are required', 'error');
      return;
    }
    if (!isValidNumericPhoneOrNA(form.contactPhone, hhNA.contactPhone, false)) {
      setHhErrors({ contactPhone: PHONE_VALIDATION_ERROR });
      showToast('Please enter a valid numeric phone number or check N/A', 'error');
      return;
    }
    setHhErrors({});
    saveHousehold({
      id: editing?.id,
      ...form,
      contactPhone: hhNA.contactPhone ? 'N/A' : form.contactPhone.trim(),
      privateNotes: hhNA.privateNotes ? 'N/A' : form.privateNotes.trim(),
      municipality: form.municipality as Municipality,
    });
    setHhNA({ contactPhone: false, privateNotes: false });
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-households.csv',
      ['Household Label', 'Municipality', 'Barangay', 'Address', 'Contact Name', 'Affected Area', 'Household Affected'],
      filtered.map((h) => [
        h.householdLabel,
        h.municipality,
        h.barangay,
        h.address,
        h.contactName,
        h.linkedAffectedAreaName,
        h.householdAffected ? 'Yes' : 'No',
      ])
    );
    recordAudit({
      module: 'Households',
      action: 'Exported CSV',
      recordTitle: 'resilink-households.csv',
      summary: `Exported ${filtered.length} households.`,
    });
    showToast('Exported households CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Households"
        subtitle="Group family records by barangay, address, and linked affected area."
        addLabel="Add household"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
      />

      {(perms.viewOnly || !perms.canAdd || !perms.canDelete) && (
        <ReadOnlyNotice moduleName="Households" role={activeUser.role} reason={perms.reason} />
      )}

      <WorkflowGuideBanner
        title="Household grouping"
        steps={[
          'Create a household with City / municipality, Household label, and Address.',
          'Link it to an Affected area for hazard tracking and relief targeting.',
          'Add family members in Residents or dispatch household aid in Relief distribution.',
        ]}
        whereItGoes="Households are selectable in Residents, Registration review, and Relief distribution."
      />

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Affected', 'Monitoring']}
        statusLabel="All household statuses"
        searchPlaceholder="Search label, address, contact..."
      />

      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Household label</th>
                <th className="px-4 py-3">City / municipality</th>
                <th className="px-4 py-3">Address</th>
                <th className="px-4 py-3">Contact name</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {filtered.map((h) => (
                <tr key={h.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#0F172A] dark:text-slate-100">
                      {h.householdLabel}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {h.linkedAffectedAreaName} · {h.householdAffected ? 'Affected' : 'Safe'}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {h.municipality}
                    {h.barangay ? ` · Brgy. ${h.barangay}` : ''}
                  </td>
                  <td className="px-4 py-3 max-w-[240px] truncate">{h.address}</td>
                  <td className="px-4 py-3">{h.contactName || '—'}</td>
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
        title={editing ? 'Edit household' : 'Add household'}
        subtitle="Group family members under one municipal address and affected area."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              <label className="block text-xs font-semibold mb-1">Household label *</label>
              <input
                required
                value={form.householdLabel}
                onChange={(e) => setForm((f) => ({ ...f, householdLabel: e.target.value }))}
                placeholder="e.g. Dela Cruz Family"
                className={FieldInputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Linked affected area</label>
              <select
                value={form.linkedAffectedAreaId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, linkedAffectedAreaId: e.target.value }))
                }
                className={FieldInputClass}
              >
                <option value="">None</option>
                {state.affectedAreas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.areaName} ({a.municipality})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Barangay</label>
              <input
                value={form.barangay}
                onChange={(e) => setForm((f) => ({ ...f, barangay: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Address *</label>
            <input
              required
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              className={FieldInputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Contact name</label>
              <input
                value={form.contactName}
                onChange={(e) => setForm((f) => ({ ...f, contactName: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <NAFieldInput
              label="Contact phone"
              kind="tel"
              value={form.contactPhone}
              onChange={(next) => {
                setForm((f) => ({ ...f, contactPhone: next }));
                if (hhErrors.contactPhone) setHhErrors({});
              }}
              isNA={hhNA.contactPhone}
              onToggleNA={(checked) => {
                setHhNA((n) => ({ ...n, contactPhone: checked }));
                if (checked) setHhErrors({});
              }}
              placeholder="e.g. 09171234567"
              error={hhErrors.contactPhone}
              labelClassName="text-xs font-semibold"
            />
          </div>

          <NATextareaField
            label="Private notes"
            rows={2}
            value={form.privateNotes}
            onChange={(next) => setForm((f) => ({ ...f, privateNotes: next }))}
            isNA={hhNA.privateNotes}
            onToggleNA={(checked) => setHhNA((n) => ({ ...n, privateNotes: checked }))}
            labelClassName="text-xs font-semibold"
          />

          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={form.householdAffected}
              onChange={(e) =>
                setForm((f) => ({ ...f, householdAffected: e.target.checked }))
              }
              className="w-4 h-4 rounded accent-[#F59E0B]"
            />
            Household affected
          </label>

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
              {editing ? 'Save household' : 'Create household'}
            </button>
          </div>
        </form>
      </ModalShell>

      <DetailViewModal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.householdLabel || 'Household details'}
        fields={
          viewing
            ? [
                { label: 'Municipality', value: viewing.municipality },
                { label: 'Barangay', value: viewing.barangay || '—' },
                { label: 'Address', value: viewing.address },
                { label: 'Contact', value: `${viewing.contactName} (${viewing.contactPhone})` },
                { label: 'Linked area', value: viewing.linkedAffectedAreaName },
                { label: 'Household affected', value: viewing.householdAffected ? 'Yes' : 'No' },
                { label: 'Private notes', value: viewing.privateNotes || '—' },
              ]
            : []
        }
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteHousehold(deleting.id)}
        itemName={deleting?.householdLabel || ''}
      />
    </div>
  );
};

// 8. EVACUEES MODULE
export const EvacueesView: React.FC = () => {
  const { state, activeUser, saveEvacuee, deleteEvacuee, recordAudit, showToast } = useResilink();
  const perms = getModulePermissions(activeUser, 'evacuees');
  const { filters, setFilters, matchesCommon } = useTableFilters('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Evacuee | null>(null);
  const [viewing, setViewing] = useState<Evacuee | null>(null);
  const [deleting, setDeleting] = useState<Evacuee | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState({
    residentId: '',
    evacuationCenterId: '',
    status: 'Checked in' as Evacuee['status'],
    notes: '',
  });

  const openCreate = () => {
    setEditing(null);
    setFormError(null);
    setForm({
      residentId: state.residents[0]?.id || '',
      evacuationCenterId: state.evacuationCenters[0]?.id || '',
      status: 'Checked in',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (ev: Evacuee) => {
    setEditing(ev);
    setFormError(null);
    setForm({
      residentId: ev.residentId,
      evacuationCenterId: ev.evacuationCenterId,
      status: ev.status,
      notes: ev.notes,
    });
    setModalOpen(true);
  };

  const filtered = useMemo(
    () =>
      state.evacuees.filter((e) =>
        matchesCommon(
          e.municipality,
          e.lastUpdate,
          [e.residentName, e.evacuationCenterName, e.householdLabel],
          e.status
        )
      ),
    [state.evacuees, filters]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.residentId || !form.evacuationCenterId) {
      setFormError('Resident and evacuation center are required.');
      return;
    }
    const res = saveEvacuee({ id: editing?.id, ...form });
    if (!res.ok) {
      setFormError(res.error || 'Unable to save evacuee record.');
      return;
    }
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-evacuees.csv',
      ['Resident', 'Household', 'Evacuation Center', 'Municipality', 'Status', 'Last Update'],
      filtered.map((e) => [
        e.residentName,
        e.householdLabel,
        e.evacuationCenterName,
        e.municipality,
        e.status,
        e.lastUpdate,
      ])
    );
    recordAudit({
      module: 'Evacuees',
      action: 'Exported CSV',
      recordTitle: 'resilink-evacuees.csv',
      summary: `Exported ${filtered.length} evacuee records.`,
    });
    showToast('Exported evacuees CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Evacuees"
        subtitle="Manage shelter check-ins, transfers, and returns with automatic shelter capacity sync."
        addLabel="Check in evacuee"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
      />

      {(perms.viewOnly || !perms.canDelete) && (
        <ReadOnlyNotice moduleName="Evacuees" role={activeUser.role} reason={perms.reason} />
      )}

      <WorkflowGuideBanner
        title="Shelter check-in & occupancy sync"
        steps={[
          'Select a Resident and an Open Evacuation center.',
          'Duplicate active check-ins for the same resident are automatically blocked.',
          'Saving automatically increments/decrements Checked in counts in Evacuation centers.',
        ]}
        whereItGoes="Updates Available spaces on Overview, Evacuation centers occupancy bars, and Public shelter counts."
      />

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Checked in', 'Transferred', 'Returned home']}
        statusLabel="All statuses"
        searchPlaceholder="Search resident or center..."
      />

      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Resident</th>
                <th className="px-4 py-3">Evacuation center</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last update</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {filtered.map((ev) => (
                <tr key={ev.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#0F172A] dark:text-slate-100">
                      {ev.residentName}
                    </div>
                    <div className="text-[11px] text-slate-500">{ev.householdLabel}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{ev.evacuationCenterName}</div>
                    <div className="text-[11px] text-slate-500">{ev.municipality}</div>
                  </td>
                  <td className="px-4 py-3">
                    <AlertBadge level={ev.status} />
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px]">
                    {formatShortDateTime(ev.lastUpdate)}
                  </td>
                  <td className="px-4 py-3">
                    <RowActions
                      canUpdate={perms.canUpdate}
                      canDelete={perms.canDelete}
                      onView={() => setViewing(ev)}
                      onEdit={() => openEdit(ev)}
                      onDelete={() => setDeleting(ev)}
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
        title={editing ? 'Update evacuee status' : 'Record shelter check-in'}
        subtitle="Automatically synchronizes shelter occupancy and prevents duplicate active check-ins."
      >
        {formError && (
          <div className="rounded-lg border border-[#E11D48]/40 bg-[#E11D48]/10 px-3 py-2 text-xs text-[#BE123C] dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Resident *</label>
            <select
              required
              value={form.residentId}
              onChange={(e) => setForm((f) => ({ ...f, residentId: e.target.value }))}
              className={FieldInputClass}
            >
              <option value="">Select resident...</option>
              {state.residents.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.fullName} ({r.householdLabel} · {r.municipality})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Evacuation center *</label>
              <select
                required
                value={form.evacuationCenterId}
                onChange={(e) => setForm((f) => ({ ...f, evacuationCenterId: e.target.value }))}
                className={FieldInputClass}
              >
                <option value="">Select shelter...</option>
                {state.evacuationCenters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.centerName} ({c.checkedIn}/{c.capacity})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Status *</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({ ...f, status: e.target.value as Evacuee['status'] }))
                }
                className={FieldInputClass}
              >
                <option value="Checked in">Checked in</option>
                <option value="Transferred">Transferred</option>
                <option value="Returned home">Returned home</option>
              </select>
            </div>
          </div>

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
              {editing ? 'Save update' : 'Save evacuee'}
            </button>
          </div>
        </form>
      </ModalShell>

      <DetailViewModal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.residentName || 'Evacuee details'}
        fields={
          viewing
            ? [
                { label: 'Household', value: viewing.householdLabel },
                { label: 'Evacuation center', value: viewing.evacuationCenterName },
                { label: 'Municipality', value: viewing.municipality },
                { label: 'Status', value: <AlertBadge level={viewing.status} /> },
                { label: 'Notes', value: viewing.notes || '—' },
                { label: 'Last update', value: formatShortDateTime(viewing.lastUpdate) },
              ]
            : []
        }
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteEvacuee(deleting.id)}
        itemName={deleting?.residentName || ''}
      />
    </div>
  );
};

// 9. EVACUATION CENTERS MODULE
export const EvacuationCentersView: React.FC = () => {
  const {
    state,
    activeUser,
    setActiveModule,
    saveEvacuationCenter,
    deleteEvacuationCenter,
    recordAudit,
    showToast,
  } = useResilink();
  const perms = getModulePermissions(activeUser, 'evacuation_centers');
  const { filters, setFilters, matchesCommon } = useTableFilters('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EvacuationCenter | null>(null);
  const [viewing, setViewing] = useState<EvacuationCenter | null>(null);
  const [deleting, setDeleting] = useState<EvacuationCenter | null>(null);
  const [viewer3DCenter, setViewer3DCenter] = useState<EvacuationCenter | null>(null);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  const [form, setForm] = useState({
    municipality: '' as Municipality | '',
    centerName: '',
    linkedAffectedAreaId: '',
    address: '',
    capacity: 200,
    status: 'Open' as EvacuationCenter['status'],
    archetype: 'civic-complex' as ShelterArchetype,
    facilities: 'Drinking water, Toilets, First aid',
    contactPhone: '',
    verifiedByStaff: true,
    lat: 14.1069,
    lng: 121.1384,
  });
  const [centerPhoneNA, setCenterPhoneNA] = useState(false);
  const [centerPhoneError, setCenterPhoneError] = useState<string | undefined>(undefined);

  const openCreate = () => {
    setEditing(null);
    setCenterPhoneNA(false);
    setCenterPhoneError(undefined);
    setForm({
      municipality: '',
      centerName: '',
      linkedAffectedAreaId: '',
      address: '',
      capacity: 150,
      status: 'Open',
      archetype: 'civic-complex',
      facilities: 'Drinking water, Toilets, First aid',
      contactPhone: '',
      verifiedByStaff: true,
      lat: 13.95,
      lng: 121.08,
    });
    setModalOpen(true);
  };

  const openEdit = (c: EvacuationCenter) => {
    setEditing(c);
    const phoneNA = isNAValue(c.contactPhone);
    setCenterPhoneNA(phoneNA);
    setCenterPhoneError(undefined);
    setForm({
      municipality: c.municipality,
      centerName: c.centerName,
      linkedAffectedAreaId: c.linkedAffectedAreaId,
      address: c.address,
      capacity: c.capacity,
      status: c.status,
      archetype: c.archetype || 'civic-complex',
      facilities: c.facilities,
      contactPhone: phoneNA ? 'N/A' : sanitizePhoneDigits(c.contactPhone || ''),
      verifiedByStaff: c.verifiedByStaff,
      lat: c.lat,
      lng: c.lng,
    });
    setModalOpen(true);
  };

  const filtered = useMemo(
    () =>
      state.evacuationCenters.filter((c) =>
        matchesCommon(c.municipality, c.updatedAt, [c.centerName, c.address, c.facilities], c.status)
      ),
    [state.evacuationCenters, filters]
  );

  useEffect(() => {
    setPage(1);
  }, [filters]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedCenters = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );
  const rangeStart = filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(filtered.length, safePage * PAGE_SIZE);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.municipality) {
      showToast('Please choose a city / municipality', 'error');
      return;
    }
    if (!form.centerName.trim() || !form.address.trim()) {
      showToast('Center name and address are required', 'error');
      return;
    }
    if (!isValidNumericPhoneOrNA(form.contactPhone, centerPhoneNA, false)) {
      setCenterPhoneError(PHONE_VALIDATION_ERROR);
      showToast('Please enter a valid numeric phone number or check N/A', 'error');
      return;
    }
    setCenterPhoneError(undefined);
    saveEvacuationCenter({
      id: editing?.id,
      ...form,
      contactPhone: centerPhoneNA ? 'N/A' : form.contactPhone.trim(),
      municipality: form.municipality as Municipality,
    });
    setCenterPhoneNA(false);
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-evacuation-centers.csv',
      ['Center Name', 'Municipality', 'Address', 'Capacity', 'Checked In', 'Available', 'Status', 'Facilities', 'Contact Phone'],
      filtered.map((c) => [
        c.centerName,
        c.municipality,
        c.address,
        c.capacity,
        c.checkedIn,
        Math.max(0, c.capacity - c.checkedIn),
        c.status,
        c.facilities,
        c.contactPhone,
      ])
    );
    recordAudit({
      module: 'Evacuation centers',
      action: 'Exported CSV',
      recordTitle: 'resilink-evacuation-centers.csv',
      summary: `Exported ${filtered.length} evacuation centers.`,
    });
    showToast('Exported evacuation centers CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Evacuation centers"
        subtitle="Manage shelter capacities, live checked-in counts, facilities, and interactive 3D layouts."
        addLabel="Add evacuation center"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
        extraActions={
          <div className="inline-flex rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md transition-colors ${
                viewMode === 'table'
                  ? 'bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220]'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md transition-colors ${
                viewMode === 'cards'
                  ? 'bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220]'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Cards</span>
            </button>
          </div>
        }
      />

      {/* Featured EXPLORE IN 360° INTERACTIVE 3D Quick-Launch Banner */}
      <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-5 space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#D97706] dark:text-[#F59E0B] uppercase">
            <Compass className="w-3.5 h-3.5" />
            <span>EXPLORE IN 360° INTERACTIVE 3D</span>
          </div>
          <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-slate-100">
            Inspect interior shelter zones &amp; exterior access routes.
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Launch the 3D dollhouse floor plan for any Batangas evacuation center to inspect Sleeping Hall cots, Medical Triage, Relief Staging, Sanitation, and ramp access.
          </p>
        </div>
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {(filtered.length > 0 ? filtered : state.evacuationCenters).slice(0, 4).map((fc) => (
            <button
              key={fc.id}
              type="button"
              onClick={() => setViewer3DCenter(fc)}
              className="tactile rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/70 px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left hover:border-[#F59E0B]"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100 truncate">
                  {fc.centerName}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {fc.municipality} · {fc.checkedIn}/{fc.capacity} checked in
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#F59E0B]/15 text-amber-900 dark:text-[#F59E0B] text-[10px] font-bold shrink-0">
                3D
                <ArrowRight className="w-3 h-3" />
              </span>
            </button>
          ))}
        </div>
      </div>

      {activeUser.department === 'EORMD' && <DepartmentTasksBanner department="EORMD" />}

      {(perms.viewOnly || !perms.canAdd || !perms.canDelete) && (
        <ReadOnlyNotice
          moduleName="Evacuation centers"
          role={activeUser.role}
          reason={perms.reason}
        />
      )}

      <WorkflowGuideBanner
        title="Shelter registration & occupancy"
        steps={[
          'Register verified shelters with accurate capacity and facility notes.',
          'Pin the exact shelter entrance on the interactive map.',
          'Checked in counts update automatically whenever Evacuees check in or return home.',
        ]}
        whereItGoes="Powers Overview available spaces, Situation map Centers layer, and the public Evacuation centers directory."
      />

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Open', 'Standby', 'Full', 'Closed']}
        statusLabel="All shelter statuses"
        searchPlaceholder="Search center, address, facilities..."
      />

      {viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {paginatedCenters.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-10 text-center text-xs text-slate-500">
              No evacuation centers match your filters.
            </div>
          ) : (
            paginatedCenters.map((c) => {
            const avail = Math.max(0, c.capacity - c.checkedIn);
            const pct = Math.min(100, Math.round((c.checkedIn / Math.max(1, c.capacity)) * 100));
            return (
              <div
                key={c.id}
                className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <AlertBadge level={c.status} />
                    <span className="text-[11px] font-mono text-slate-500">{c.municipality}</span>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                      {c.centerName}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 flex items-start gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                      <span>{c.address}</span>
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                        <Users className="w-3.5 h-3.5" />
                        {avail} spaces left
                      </span>
                      <span>
                        {c.checkedIn}/{c.capacity}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full ${
                          c.status === 'Closed'
                            ? 'bg-[#E11D48]'
                            : pct >= 85
                            ? 'bg-[#F59E0B]'
                            : 'bg-emerald-600'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{c.facilities}</div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#CBD5E1]/60 dark:border-slate-700/60">
                  <button
                    type="button"
                    onClick={() => setViewer3DCenter(c)}
                    className="tactile inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220]"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>View 3D &amp; Interior</span>
                  </button>
                  <RowActions
                    canUpdate={perms.canUpdate}
                    canDelete={perms.canDelete}
                    onView={() => setViewing(c)}
                    onEdit={() => openEdit(c)}
                    onDelete={() => setDeleting(c)}
                  />
                </div>
              </div>
            );
          })
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
                <tr>
                  <th className="px-4 py-3">Center name</th>
                  <th className="px-4 py-3">City / municipality</th>
                  <th className="px-4 py-3 text-right">Capacity</th>
                  <th className="px-4 py-3 text-right">Checked in</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
                {paginatedCenters.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                      No evacuation centers match your filters.
                    </td>
                  </tr>
                ) : (
                  paginatedCenters.map((c) => (
                  <tr key={c.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#0F172A] dark:text-slate-100">{c.centerName}</div>
                      <div className="text-[11px] text-slate-500">{c.address}</div>
                    </td>
                    <td className="px-4 py-3">{c.municipality}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{c.capacity}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                      {c.checkedIn}
                    </td>
                    <td className="px-4 py-3">
                      <AlertBadge level={c.status} />
                    </td>
                    <td className="px-4 py-3">
                      <RowActions
                        canUpdate={perms.canUpdate}
                        canDelete={perms.canDelete}
                        onView={() => setViewing(c)}
                        onEdit={() => openEdit(c)}
                        onDelete={() => setDeleting(c)}
                        extraAction={
                          <button
                            type="button"
                            onClick={() => setViewer3DCenter(c)}
                            title="Open 3D Cutaway & Interior Inspector"
                            className="tactile inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220] whitespace-nowrap"
                          >
                            <Compass className="w-3.5 h-3.5" />
                            <span>View 3D &amp; Interior</span>
                          </button>
                        }
                      />
                    </td>
                  </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination Footer (10 shelters per page) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] px-4 py-2.5 text-xs">
        <div className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
          Showing <span className="font-bold text-[#0F172A] dark:text-white">{rangeStart}–{rangeEnd}</span> of{' '}
          <span className="font-bold text-[#0F172A] dark:text-white">{filtered.length}</span> shelters ·{' '}
          <span className="text-slate-500">
            Page {safePage} of {totalPages}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="tactile inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:pointer-events-none hover:border-[#F59E0B]"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Previous</span>
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="tactile inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:pointer-events-none hover:border-[#F59E0B]"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit evacuation center' : 'Add evacuation center'}
        subtitle="Pin the shelter on the map and verify staff readiness."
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
              <label className="block text-xs font-semibold mb-1">Center name *</label>
              <input
                required
                value={form.centerName}
                onChange={(e) => setForm((f) => ({ ...f, centerName: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Linked affected area</label>
              <select
                value={form.linkedAffectedAreaId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, linkedAffectedAreaId: e.target.value }))
                }
                className={FieldInputClass}
              >
                <option value="">None</option>
                {state.affectedAreas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.areaName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Address *</label>
              <input
                required
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Capacity *</label>
              <input
                type="number"
                required
                min={1}
                value={form.capacity}
                onChange={(e) => setForm((f) => ({ ...f, capacity: Number(e.target.value) }))}
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Status *</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({ ...f, status: e.target.value as EvacuationCenter['status'] }))
                }
                className={FieldInputClass}
              >
                <option value="Open">Open</option>
                <option value="Standby">Standby</option>
                <option value="Full">Full</option>
                <option value="Closed">Closed</option>
              </select>
            </div>
            <NAFieldInput
              label="Contact phone"
              kind="tel"
              value={form.contactPhone}
              onChange={(next) => {
                setForm((f) => ({ ...f, contactPhone: next }));
                if (centerPhoneError) setCenterPhoneError(undefined);
              }}
              isNA={centerPhoneNA}
              onToggleNA={(checked) => {
                setCenterPhoneNA(checked);
                if (checked) setCenterPhoneError(undefined);
              }}
              placeholder="e.g. 09171234567"
              error={centerPhoneError}
              labelClassName="text-xs font-semibold"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Facility Architectural Profile</label>
              <select
                value={form.archetype}
                onChange={(e) =>
                  setForm((f) => ({ ...f, archetype: e.target.value as ShelterArchetype }))
                }
                className={FieldInputClass}
              >
                <option value="civic-complex">Civic Complex (L-Wing)</option>
                <option value="covered-court">Covered Court (Arched Truss)</option>
                <option value="sports-coliseum">Sports Coliseum (Civic Arena)</option>
                <option value="school-campus">School Campus (Twin-Wing)</option>
                <option value="waterfront-elevated">Waterfront / Elevated Plinth</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Facilities</label>
              <input
                value={form.facilities}
                onChange={(e) => setForm((f) => ({ ...f, facilities: e.target.value }))}
                placeholder="Drinking water, Toilets, First aid, Medical desk..."
                className={FieldInputClass}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={form.verifiedByStaff}
              onChange={(e) =>
                setForm((f) => ({ ...f, verifiedByStaff: e.target.checked }))
              }
              className="w-4 h-4 rounded accent-[#F59E0B]"
            />
            Center and location verified by staff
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
              {editing ? 'Save center' : 'Add center'}
            </button>
          </div>
        </form>
      </ModalShell>

      <DetailViewModal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.centerName || 'Evacuation center'}
        fields={
          viewing
            ? [
                { label: 'Municipality', value: viewing.municipality },
                { label: 'Address', value: viewing.address },
                { label: 'Capacity / Checked in', value: `${viewing.checkedIn} / ${viewing.capacity} (${Math.max(0, viewing.capacity - viewing.checkedIn)} available)` },
                { label: 'Status', value: <AlertBadge level={viewing.status} /> },
                { label: 'Facilities', value: viewing.facilities },
                { label: 'Contact phone', value: viewing.contactPhone || '—' },
                { label: 'Staff verified', value: viewing.verifiedByStaff ? 'Yes' : 'No' },
              ]
            : []
        }
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteEvacuationCenter(deleting.id)}
        itemName={deleting?.centerName || ''}
      />

      <EvacuationCenter3DModal
        key={viewer3DCenter?.id || 'closed'}
        center={viewer3DCenter}
        onClose={() => setViewer3DCenter(null)}
        onManageEvacuees={() => {
          setViewer3DCenter(null);
          setActiveModule('evacuees');
        }}
      />
    </div>
  );
};

// 10. AFFECTED AREAS MODULE
export const AffectedAreasView: React.FC = () => {
  const { state, activeUser, saveAffectedArea, deleteAffectedArea, recordAudit, showToast } =
    useResilink();
  const perms = getModulePermissions(activeUser, 'affected_areas');
  const { filters, setFilters, resetFilters, matchesCommon } = useTableFilters('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AffectedArea | null>(null);
  const [viewing, setViewing] = useState<AffectedArea | null>(null);
  const [deleting, setDeleting] = useState<AffectedArea | null>(null);

  const [form, setForm] = useState({
    municipality: '' as Municipality | '',
    areaName: '',
    alertLevel: 'Watch' as AlertLevel,
    status: 'Monitoring' as AffectedArea['status'],
    reportedSurfaceDepthFt: 0,
    publicAdvisory: '',
    locationVerifiedByStaff: true,
    lat: 13.7605,
    lng: 121.0585,
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      municipality: '',
      areaName: '',
      alertLevel: 'Watch',
      status: 'Monitoring',
      reportedSurfaceDepthFt: 0.5,
      publicAdvisory: '',
      locationVerifiedByStaff: true,
      lat: 13.95,
      lng: 121.08,
    });
    setModalOpen(true);
  };

  const openEdit = (a: AffectedArea) => {
    setEditing(a);
    setForm({
      municipality: a.municipality,
      areaName: a.areaName,
      alertLevel: a.alertLevel,
      status: a.status,
      reportedSurfaceDepthFt: a.reportedSurfaceDepthFt,
      publicAdvisory: a.publicAdvisory,
      locationVerifiedByStaff: a.locationVerifiedByStaff,
      lat: a.lat,
      lng: a.lng,
    });
    setModalOpen(true);
  };

  const filtered = useMemo(
    () =>
      state.affectedAreas.filter((a) =>
        matchesCommon(a.municipality, a.updatedAt, [a.areaName, a.publicAdvisory], a.status)
      ),
    [state.affectedAreas, filters]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.municipality) {
      showToast('Please choose a city / municipality', 'error');
      return;
    }
    if (!form.areaName.trim()) {
      showToast('Area name is required', 'error');
      return;
    }
    saveAffectedArea({
      id: editing?.id,
      ...form,
      municipality: form.municipality as Municipality,
    });
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-affected-areas.csv',
      ['Area Name', 'Municipality', 'Alert Level', 'Surface Depth (ft)', 'Status', 'Verified', 'Public Advisory'],
      filtered.map((a) => [
        a.areaName,
        a.municipality,
        a.alertLevel,
        a.reportedSurfaceDepthFt,
        a.status,
        a.locationVerifiedByStaff ? 'Yes' : 'No',
        a.publicAdvisory,
      ])
    );
    recordAudit({
      module: 'Affected areas',
      action: 'Exported CSV',
      recordTitle: 'resilink-affected-areas.csv',
      summary: `Exported ${filtered.length} affected areas.`,
    });
    showToast('Exported affected areas CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Affected areas"
        subtitle="Track hazard zones, surface flood depths, and verified municipal advisories."
        addLabel="Add affected area"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'Total hazard zones',
            value: filtered.length.toLocaleString(),
            sub: `${state.affectedAreas.length} total provincial zones`,
            accent: 'text-[#0F172A] dark:text-white',
          },
          {
            label: 'Active affected areas',
            value: filtered
              .filter((a) => a.status === 'Affected')
              .length.toLocaleString(),
            sub: `${filtered.filter((a) => a.alertLevel === 'Severe' || a.alertLevel === 'Warning').length} warning / severe alerts`,
            accent: 'text-[#E11D48]',
          },
          {
            label: 'Under monitoring',
            value: filtered
              .filter((a) => a.status === 'Monitoring')
              .length.toLocaleString(),
            sub: `${filtered.filter((a) => a.status === 'Cleared').length} cleared zones`,
            accent: 'text-[#D97706] dark:text-[#F59E0B]',
          },
          {
            label: 'Peak surface depth',
            value: `${(
              filtered.length > 0
                ? Math.max(...filtered.map((a) => a.reportedSurfaceDepthFt))
                : 0
            ).toFixed(1)} ft`,
            sub: `${filtered.filter((a) => a.locationVerifiedByStaff).length} staff-verified locations`,
            accent: 'text-emerald-700 dark:text-emerald-400',
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-3.5"
          >
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              {kpi.label}
            </div>
            <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${kpi.accent}`}>
              {kpi.value}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      <AffectedAreasAnalyticsCard
        filteredAreas={filtered}
        totalAreasCount={state.affectedAreas.length}
        filters={filters}
        setFilters={setFilters}
        onResetFilters={resetFilters}
        onInspectArea={(area) => setViewing(area)}
      />

      {(perms.viewOnly || !perms.canAdd || !perms.canDelete) && (
        <ReadOnlyNotice
          moduleName="Affected areas"
          role={activeUser.role}
          reason={perms.reason}
        />
      )}

      <WorkflowGuideBanner
        title="Hazard zone registry"
        steps={[
          'Define a barangay or zone name and choose its current Alert level and Status.',
          'Pin the hazard zone on the map for spatial linking.',
          'Link Incidents, Flood gauges, Households, and Public alerts directly to this area.',
        ]}
        whereItGoes="Used as the master location dropdown across Incidents, Flood monitoring, Households, and Public alerts."
      />

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Monitoring', 'Affected', 'Cleared']}
        statusLabel="All area statuses"
        searchPlaceholder="Search area name or advisory..."
      />

      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Area name</th>
                <th className="px-4 py-3">City / municipality</th>
                <th className="px-4 py-3">Alert level</th>
                <th className="px-4 py-3 text-right">Reported surface depth (ft)</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    No hazard zones match the active filters.{' '}
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="font-semibold text-[#D97706] dark:text-[#F59E0B] hover:underline"
                    >
                      Reset filters
                    </button>
                  </td>
                </tr>
              ) : (
                filtered.map((a) => (
                  <tr key={a.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#0F172A] dark:text-slate-100">{a.areaName}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[260px]">
                        {a.publicAdvisory}
                      </div>
                    </td>
                    <td className="px-4 py-3">{a.municipality}</td>
                    <td className="px-4 py-3">
                      <AlertBadge level={a.alertLevel} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {a.reportedSurfaceDepthFt.toFixed(1)} ft
                    </td>
                    <td className="px-4 py-3">
                      <AlertBadge level={a.status} />
                    </td>
                    <td className="px-4 py-3">
                      <RowActions
                        canUpdate={perms.canUpdate}
                        canDelete={perms.canDelete}
                        onView={() => setViewing(a)}
                        onEdit={() => openEdit(a)}
                        onDelete={() => setDeleting(a)}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit affected area' : 'Add affected area'}
        subtitle="Define hazard status and map coordinates for Batangas response coordination."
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
              <label className="block text-xs font-semibold mb-1">Area name *</label>
              <input
                required
                value={form.areaName}
                onChange={(e) => setForm((f) => ({ ...f, areaName: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                  setForm((f) => ({ ...f, status: e.target.value as AffectedArea['status'] }))
                }
                className={FieldInputClass}
              >
                <option value="Monitoring">Monitoring</option>
                <option value="Affected">Affected</option>
                <option value="Cleared">Cleared</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Reported surface depth (ft)</label>
              <input
                type="number"
                step="0.1"
                value={form.reportedSurfaceDepthFt}
                onChange={(e) =>
                  setForm((f) => ({ ...f, reportedSurfaceDepthFt: Number(e.target.value) }))
                }
                className={FieldInputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Public advisory</label>
            <textarea
              rows={2}
              value={form.publicAdvisory}
              onChange={(e) => setForm((f) => ({ ...f, publicAdvisory: e.target.value }))}
              className={FieldTextareaClass}
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={form.locationVerifiedByStaff}
              onChange={(e) =>
                setForm((f) => ({ ...f, locationVerifiedByStaff: e.target.checked }))
              }
              className="w-4 h-4 rounded accent-[#F59E0B]"
            />
            Location verified by staff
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
              {editing ? 'Save area' : 'Add area'}
            </button>
          </div>
        </form>
      </ModalShell>

      <DetailViewModal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.areaName || 'Area details'}
        fields={
          viewing
            ? [
                { label: 'Municipality', value: viewing.municipality },
                { label: 'Alert level', value: <AlertBadge level={viewing.alertLevel} /> },
                { label: 'Surface depth', value: `${viewing.reportedSurfaceDepthFt.toFixed(1)} ft` },
                { label: 'Status', value: <AlertBadge level={viewing.status} /> },
                { label: 'Staff verified', value: viewing.locationVerifiedByStaff ? 'Yes' : 'No' },
                { label: 'Public advisory', value: viewing.publicAdvisory || '—' },
              ]
            : []
        }
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteAffectedArea(deleting.id)}
        itemName={deleting?.areaName || ''}
      />
    </div>
  );
};

// 11. ROADBLOCKS & ROADS MODULE
export const RoadblocksRoadsView: React.FC = () => {
  const { state, activeUser, saveRoad, deleteRoad, recordAudit, showToast } = useResilink();
  const perms = getModulePermissions(activeUser, 'roadblocks_roads');
  const { filters, setFilters, matchesCommon } = useTableFilters('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RoadCondition | null>(null);
  const [viewing, setViewing] = useState<RoadCondition | null>(null);
  const [deleting, setDeleting] = useState<RoadCondition | null>(null);

  const [form, setForm] = useState({
    roadName: '',
    municipality: '' as Municipality | '',
    roadStatus: 'Watch' as RoadCondition['roadStatus'],
    reportedDepthFt: 0.5,
    carAccess: 'Restricted' as VehicleAccess,
    motorcycleAccess: 'Closed' as VehicleAccess,
    travelAdvisory: '',
    published: true,
    lat: 14.0485,
    lng: 121.1585,
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      roadName: '',
      municipality: '',
      roadStatus: 'Watch',
      reportedDepthFt: 0.5,
      carAccess: 'Restricted',
      motorcycleAccess: 'Closed',
      travelAdvisory: '',
      published: true,
      lat: 13.95,
      lng: 121.08,
    });
    setModalOpen(true);
  };

  const openEdit = (r: RoadCondition) => {
    setEditing(r);
    setForm({
      roadName: r.roadName,
      municipality: r.municipality,
      roadStatus: r.roadStatus,
      reportedDepthFt: r.reportedDepthFt,
      carAccess: r.carAccess,
      motorcycleAccess: r.motorcycleAccess,
      travelAdvisory: r.travelAdvisory,
      published: r.published,
      lat: r.lat,
      lng: r.lng,
    });
    setModalOpen(true);
  };

  const filtered = useMemo(
    () =>
      state.roads.filter((r) =>
        matchesCommon(r.municipality, r.updatedAt, [r.roadName, r.travelAdvisory], r.roadStatus)
      ),
    [state.roads, filters]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.roadName.trim()) {
      showToast('Road name is required', 'error');
      return;
    }
    if (!form.municipality) {
      showToast('Please choose a city / municipality', 'error');
      return;
    }
    saveRoad({
      id: editing?.id,
      ...form,
      municipality: form.municipality as Municipality,
    });
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCsvFile(
      'resilink-road-conditions.csv',
      ['Road Name', 'Published', 'Municipality', 'Road Status', 'Depth (ft)', 'Car Access', 'Motorcycle Access', 'Advisory'],
      filtered.map((r) => [
        r.roadName,
        r.published ? 'Yes' : 'No',
        r.municipality,
        r.roadStatus,
        r.reportedDepthFt,
        r.carAccess,
        r.motorcycleAccess,
        r.travelAdvisory,
      ])
    );
    recordAudit({
      module: 'Roadblocks & roads',
      action: 'Exported CSV',
      recordTitle: 'resilink-road-conditions.csv',
      summary: `Exported ${filtered.length} road conditions.`,
    });
    showToast('Exported road conditions CSV');
  };

  return (
    <div className="space-y-4">
      <ModuleHeaderBar
        title="Roadblocks & roads"
        subtitle="Manage highway/street passability with separate Car access and Motorcycle access status."
        addLabel="Add road condition"
        canAdd={perms.canAdd}
        viewOnly={perms.viewOnly}
        lockReason={perms.reason}
        onAdd={openCreate}
        onExportCsv={handleExport}
      />

      {(perms.viewOnly || !perms.canAdd || !perms.canDelete) && (
        <ReadOnlyNotice
          moduleName="Roadblocks & roads"
          role={activeUser.role}
          reason={perms.reason}
        />
      )}

      <WorkflowGuideBanner
        title="Road passability & travel advisories"
        steps={[
          'Enter the highway or street segment and set overall Road status (Open / Watch / Closed).',
          'Set separate Car access and Motorcycle access levels (Open / Restricted / Closed / Unverified).',
          'Keep Published checked to display live passability on the Community Portal & Situation map.',
        ]}
        whereItGoes="Published road statuses appear on the Situation map Roads layer and the Public Roadblocks & roads page."
      />

      <FilterToolbar
        filters={filters}
        setFilters={setFilters}
        statusOptions={['Open', 'Watch', 'Closed']}
        statusLabel="All road statuses"
        searchPlaceholder="Search road, highway, advisory..."
      />

      <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/60 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-semibold border-b border-[#CBD5E1] dark:border-slate-700">
              <tr>
                <th className="px-4 py-3">Road name</th>
                <th className="px-4 py-3">City / municipality</th>
                <th className="px-4 py-3">Road status</th>
                <th className="px-4 py-3 text-right">Reported depth (ft)</th>
                <th className="px-4 py-3">Car access</th>
                <th className="px-4 py-3">Motorcycle access</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-white/70 dark:hover:bg-slate-800/50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-[#0F172A] dark:text-slate-100">
                        {r.roadName}
                      </span>
                      {r.published && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-600/15 text-emerald-800 dark:text-emerald-300">
                          <CheckCircle2 className="w-2.5 h-2.5" /> Published
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">{r.municipality}</td>
                  <td className="px-4 py-3">
                    <AlertBadge level={r.roadStatus} />
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {r.reportedDepthFt.toFixed(2)} ft
                  </td>
                  <td className="px-4 py-3">
                    <AlertBadge level={r.carAccess} />
                  </td>
                  <td className="px-4 py-3">
                    <AlertBadge level={r.motorcycleAccess} />
                  </td>
                  <td className="px-4 py-3">
                    <RowActions
                      canUpdate={perms.canUpdate}
                      canDelete={perms.canDelete}
                      onView={() => setViewing(r)}
                      onEdit={() => openEdit(r)}
                      onDelete={() => setDeleting(r)}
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
        title={editing ? 'Edit road condition' : 'Add road condition'}
        subtitle="Specify separate car vs. motorcycle passability and pin the road section."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Road name *</label>
              <input
                required
                value={form.roadName}
                onChange={(e) => setForm((f) => ({ ...f, roadName: e.target.value }))}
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
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Road status *</label>
              <select
                value={form.roadStatus}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    roadStatus: e.target.value as RoadCondition['roadStatus'],
                  }))
                }
                className={FieldInputClass}
              >
                <option value="Open">Open</option>
                <option value="Watch">Watch</option>
                <option value="Closed">Closed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Reported depth (ft)</label>
              <input
                type="number"
                step="0.05"
                value={form.reportedDepthFt}
                onChange={(e) =>
                  setForm((f) => ({ ...f, reportedDepthFt: Number(e.target.value) }))
                }
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Car access *</label>
              <select
                value={form.carAccess}
                onChange={(e) =>
                  setForm((f) => ({ ...f, carAccess: e.target.value as VehicleAccess }))
                }
                className={FieldInputClass}
              >
                {['Open', 'Restricted', 'Closed', 'Unverified'].map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Motorcycle access *</label>
              <select
                value={form.motorcycleAccess}
                onChange={(e) =>
                  setForm((f) => ({ ...f, motorcycleAccess: e.target.value as VehicleAccess }))
                }
                className={FieldInputClass}
              >
                {['Open', 'Restricted', 'Closed', 'Unverified'].map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Travel advisory</label>
            <textarea
              rows={2}
              value={form.travelAdvisory}
              onChange={(e) => setForm((f) => ({ ...f, travelAdvisory: e.target.value }))}
              className={FieldTextareaClass}
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={form.published}
              onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))}
              className="w-4 h-4 rounded accent-[#F59E0B]"
            />
            Published to public dashboard &amp; map
          </label>

          <MapPinPicker
            lat={form.lat}
            lng={form.lng}
            municipality={form.municipality}
            onChange={(lat, lng) => setForm((f) => ({ ...f, lat, lng }))}
            label="Map pin *"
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
              {editing ? 'Save road' : 'Add road'}
            </button>
          </div>
        </form>
      </ModalShell>

      <DetailViewModal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.roadName || 'Road details'}
        fields={
          viewing
            ? [
                { label: 'Municipality', value: viewing.municipality },
                { label: 'Road status', value: <AlertBadge level={viewing.roadStatus} /> },
                { label: 'Reported depth', value: `${viewing.reportedDepthFt.toFixed(2)} ft` },
                { label: 'Car access', value: <AlertBadge level={viewing.carAccess} /> },
                { label: 'Motorcycle access', value: <AlertBadge level={viewing.motorcycleAccess} /> },
                { label: 'Published', value: viewing.published ? 'Yes' : 'No' },
                { label: 'Travel advisory', value: viewing.travelAdvisory || '—' },
              ]
            : []
        }
      />

      <DeleteConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteRoad(deleting.id)}
        itemName={deleting?.roadName || ''}
      />
    </div>
  );
};
