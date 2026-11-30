import React from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  Phone,
  User,
} from 'lucide-react';
import { StaffNotification } from '../types/resilink';
import { formatShortDateTime, useResilink } from '../context/ResilinkContext';
import {
  canViewReporterDetails,
  getModulePermissions,
  getNotificationDeptBadgeClasses,
  isPendingIntakeIncident,
} from '../utils/permissions';
import { AlertBadge, ModalShell } from './ModuleChrome';

interface NotificationDetailsModalProps {
  notification: StaffNotification | null;
  onClose: () => void;
}

export const NotificationDetailsModal: React.FC<NotificationDetailsModalProps> = ({
  notification,
  onClose,
}) => {
  const {
    state,
    activeUser,
    markNotificationRead,
    approveIncidentIntake,
    setActiveModule,
    setFocusedMapLocation,
    setFocusedIncidentTarget,
  } = useResilink();

  const notifPerms = getModulePermissions(activeUser, 'private_notifications');
  const incidentPerms = getModulePermissions(activeUser, 'disaster_incidents');
  const mapPerms = getModulePermissions(activeUser, 'situation_map');
  const allowReporterDetails = canViewReporterDetails(activeUser);

  if (!notification) {
    return (
      <ModalShell open={false} onClose={onClose} title="Notification Details">
        {null}
      </ModalShell>
    );
  }

  const matchedCode =
    notification.receiptCode ||
    notification.trackingCode ||
    notification.message.match(/RSL-2026-[A-Z0-9-]+/i)?.[0];

  const linkedIncident = notification.incidentId
    ? state.incidents.find((inc) => inc.id === notification.incidentId) ||
      (matchedCode
        ? state.incidents.find(
            (inc) => inc.trackingCode.toLowerCase() === matchedCode.toLowerCase()
          )
        : undefined)
    : matchedCode
    ? state.incidents.find(
        (inc) => inc.trackingCode.toLowerCase() === matchedCode.toLowerCase()
      )
    : undefined;

  const liveNotification =
    state.notifications.find((n) => n.id === notification.id) || notification;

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

  const isPending = linkedIncident ? isPendingIntakeIncident(linkedIncident) : false;

  return (
    <ModalShell
      open={!!notification}
      onClose={onClose}
      onBack={onClose}
      maxWidthClass="max-w-2xl"
      title={liveNotification.title}
      subtitle={`${liveNotification.category} · ${liveNotification.municipality} · ${formatShortDateTime(
        liveNotification.timestamp || liveNotification.lastUpdate
      )}`}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {notifPerms.canUpdate && (
              <button
                type="button"
                onClick={() => markNotificationRead(liveNotification.id)}
                className="tactile min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100"
              >
                {liveNotification.status === 'Unread' ? 'Mark as Read' : 'Mark as Unread'}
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
                  onClose();
                }}
                className="tactile min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100"
              >
                <MapPin className="w-3.5 h-3.5 text-[#F59E0B]" />
                View on Map
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {linkedIncident && isPending && incidentPerms.canVerify && (
              <button
                type="button"
                onClick={() => {
                  approveIncidentIntake(linkedIncident.id);
                  onClose();
                }}
                className="tactile min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[#10B981] hover:bg-emerald-600 text-white"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Approve Incident
              </button>
            )}
            {linkedIncident && incidentPerms.visible && (
              <button
                type="button"
                onClick={() => {
                  setFocusedIncidentTarget({
                    id: linkedIncident.id,
                    trackingCode: linkedIncident.receiptCode || linkedIncident.trackingCode,
                  });
                  setActiveModule('disaster_incidents');
                  onClose();
                }}
                className="tactile min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400"
              >
                <span>Open Incidents</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="tactile min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100"
            >
              Close
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {/* Notification Metadata Strip */}
        <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span
                className={`inline-flex px-2 py-0.5 text-[10px] font-mono font-bold rounded border ${getNotificationDeptBadgeClasses(
                  liveNotification.department || liveNotification.targetDepartment
                )}`}
              >
                {liveNotification.department || liveNotification.targetDepartment}
              </span>
              <AlertBadge
                level={
                  liveNotification.priority === 'High' || liveNotification.priority === 'Severe'
                    ? 'Severe'
                    : liveNotification.priority === 'Moderate'
                    ? 'Moderate'
                    : 'Advisory'
                }
              />
              <AlertBadge level={liveNotification.status} />
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
              <Clock className="w-3 h-3" />
              {formatShortDateTime(liveNotification.timestamp || liveNotification.lastUpdate)}
            </span>
          </div>

          <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
            {liveNotification.message}
          </p>

          {matchedCode && (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
              <span>Receipt Code:</span>
              <span className="font-mono font-bold text-[#D97706] dark:text-[#F59E0B]">
                {matchedCode}
              </span>
              <span>·</span>
              <span>Municipality: {liveNotification.municipality}</span>
            </div>
          )}
        </div>

        {/* Linked Incident & Private Reporter Details */}
        {linkedIncident && (
          <>
            <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Incident Report Details
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <AlertBadge level={linkedIncident.alertLevel} />
                  <AlertBadge level={linkedIncident.status} />
                  <AlertBadge
                    level={
                      linkedIncident.intakeStage ||
                      (linkedIncident.intakeStatus === 'Rejected'
                        ? 'Rejected Intake'
                        : isPending
                        ? 'Pending Intake Approval'
                        : 'Approved · DMAD')
                    }
                  />
                  {!isPending &&
                    linkedIncident.intakeStatus !== 'Rejected' &&
                    (linkedIncident.executiveSignedOff || linkedIncident.executiveSignedOffBy) && (
                      <AlertBadge level="Approved · Executive" />
                    )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <div className="text-[10px] text-slate-500">Incident Title</div>
                  <div className="font-bold text-[#0F172A] dark:text-slate-100">
                    {linkedIncident.title}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Receipt / Tracking Code</div>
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
                  <div className="text-[10px] text-slate-500">Location &amp; Coordinates</div>
                  <div className="font-semibold text-[#0F172A] dark:text-slate-100">
                    {linkedIncident.areaName} ({linkedIncident.municipality}) ·{' '}
                    <span className="font-mono text-[11px]">
                      {linkedIncident.lat.toFixed(4)}, {linkedIncident.lng.toFixed(4)}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[10px] text-slate-500">Incident Narrative</div>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed mt-0.5">
                  {linkedIncident.description || 'No additional narrative details provided.'}
                </p>
              </div>
            </div>

            {allowReporterDetails && (
              <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3.5 space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Private Reporter Details (Staff Only)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                      <div className="text-[10px] text-slate-500">Email Address</div>
                      <div className="font-semibold text-[#0F172A] dark:text-slate-100 break-all">
                        {linkedIncident.reporterEmail || 'Not provided'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Phone className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-[10px] text-slate-500">Phone Number</div>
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
    </ModalShell>
  );
};
