import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowRight,
  BedDouble,
  Box,
  Building2,
  CheckCircle2,
  Clock,
  Droplets,
  MapPin,
  ShieldAlert,
  X,
} from 'lucide-react';
import { formatShortDateTime, PublicModuleId } from '../context/ResilinkContext';
import {
  AffectedArea,
  EvacuationCenter,
  PublicAlert,
} from '../types/resilink';
import { AlertBadge } from './ModuleChrome';

export type QuickModalKind = 'ALERTS' | 'MONITORING' | 'CENTERS' | 'SPACES';

interface OverviewQuickViewModalProps {
  kind: QuickModalKind | null;
  onClose: () => void;
  onOpenFullSection: (module: PublicModuleId) => void;
  onViewCenter3D: (center: EvacuationCenter) => void;
  publishedAlerts: PublicAlert[];
  monitoringAreas: AffectedArea[];
  openCenters: EvacuationCenter[];
  capacityCenters: EvacuationCenter[];
  availableSpacesTotal: number;
}

export const OverviewQuickViewModal: React.FC<OverviewQuickViewModalProps> = ({
  kind,
  onClose,
  onOpenFullSection,
  onViewCenter3D,
  publishedAlerts,
  monitoringAreas,
  openCenters,
  capacityCenters,
  availableSpacesTotal,
}) => {
  useEffect(() => {
    if (!kind) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [kind, onClose]);

  if (!kind) return null;

  const meta: Record<
    QuickModalKind,
    {
      title: string;
      subtitle: string;
      countLabel: string;
      pillClass: string;
      iconWrapClass: string;
      icon: React.ReactNode;
      targetModule: PublicModuleId;
      fullSectionLabel: string;
    }
  > = {
    ALERTS: {
      title: 'Active Alerts',
      subtitle: 'View published advisories',
      countLabel: publishedAlerts.length.toLocaleString(),
      pillClass:
        'bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 border-[#E11D48]/30',
      iconWrapClass:
        'bg-[#E11D48]/12 border-[#E11D48]/30 text-[#E11D48]',
      icon: <ShieldAlert className="w-4 h-4" />,
      targetModule: 'advisories',
      fullSectionLabel: 'Open Full Section',
    },
    MONITORING: {
      title: 'Areas Under Monitoring',
      subtitle: 'Explore reported municipalities',
      countLabel: monitoringAreas.length.toLocaleString(),
      pillClass:
        'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40',
      iconWrapClass:
        'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#D97706] dark:text-[#F59E0B]',
      icon: <Droplets className="w-4 h-4" />,
      targetModule: 'situation_map',
      fullSectionLabel: 'Open Full Section',
    },
    CENTERS: {
      title: 'Open Evacuation Centers',
      subtitle: 'View confirmed shelters',
      countLabel: openCenters.length.toLocaleString(),
      pillClass:
        'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/30',
      iconWrapClass:
        'bg-emerald-600/12 border-emerald-600/30 text-emerald-700 dark:text-emerald-400',
      icon: <Building2 className="w-4 h-4" />,
      targetModule: 'evacuation_centers',
      fullSectionLabel: 'Open Full Section',
    },
    SPACES: {
      title: 'Available Shelter Spaces',
      subtitle: 'Live remaining capacity',
      countLabel: availableSpacesTotal.toLocaleString(),
      pillClass:
        'bg-[#0B1220]/10 dark:bg-slate-700/60 text-[#0F172A] dark:text-slate-100 border-[#CBD5E1] dark:border-slate-600',
      iconWrapClass:
        'bg-[#0B1220] border-slate-700 text-[#F59E0B]',
      icon: <BedDouble className="w-4 h-4" />,
      targetModule: 'evacuation_centers',
      fullSectionLabel: 'Open Full Section',
    },
  };

  const current = meta[kind];

  const sortedCapacityCenters = [...capacityCenters].sort((a, b) => {
    const remA = Math.max(0, a.capacity - a.checkedIn);
    const remB = Math.max(0, b.capacity - b.checkedIn);
    if (a.status === 'Open' && b.status !== 'Open') return -1;
    if (a.status !== 'Open' && b.status === 'Open') return 1;
    return remB - remA;
  });

  const modalContent = (
    <div
      className="fixed inset-0 z-[9998] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 font-sans antialiased text-slate-900 dark:text-slate-100"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-view-modal-title"
    >
      <div
        className="relative z-[9999] w-[calc(100vw-1.5rem)] max-w-lg max-h-[85dvh] flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-[#1E293B] border border-[#CBD5E1] dark:border-slate-700 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="shrink-0 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#CBD5E1] dark:border-slate-700 flex items-center justify-between gap-3 bg-[#F6F8FA] dark:bg-[#0F172A]/60">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${current.iconWrapClass}`}
            >
              {current.icon}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3
                  id="quick-view-modal-title"
                  className="text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate"
                >
                  {current.title}
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-md border text-[11px] font-mono font-bold tabular-nums ${current.pillClass}`}
                >
                  {current.countLabel}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {current.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick view"
            className="tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-[#F59E0B] hover:text-[#0F172A] dark:hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Compact Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-2.5 bg-white dark:bg-[#1E293B]">
          {kind === 'ALERTS' && (
            <>
              {publishedAlerts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-slate-700 p-6 text-center text-xs text-slate-500">
                  No published advisories at the moment.
                </div>
              ) : (
                publishedAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/50 p-3.5 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <AlertBadge level={alert.alertLevel} />
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1 tabular-nums">
                        <Clock className="w-3 h-3" />
                        {formatShortDateTime(alert.updatedAt)}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                      {alert.alertTitle}
                    </div>
                    <div className="text-[11px] font-semibold text-[#D97706] dark:text-[#F59E0B] flex items-center gap-1">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span>
                        {alert.municipality} · {alert.areaName}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                      {alert.publicMessage}
                    </p>
                  </div>
                ))
              )}
            </>
          )}

          {kind === 'MONITORING' && (
            <>
              {monitoringAreas.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-slate-700 p-6 text-center text-xs text-slate-500">
                  All Batangas hazard zones are currently cleared.
                </div>
              ) : (
                monitoringAreas.map((area) => {
                  const isActive = area.status === 'Affected';
                  const statusLabel = isActive ? 'Active' : 'Under monitoring';
                  return (
                    <div
                      key={area.id}
                      className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/50 p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100 truncate">
                            {area.areaName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3 text-[#F59E0B] shrink-0" />
                            <span>{area.municipality}, Batangas</span>
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md border whitespace-nowrap ${
                            isActive
                              ? 'bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 border-[#E11D48]/30'
                              : 'bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 border-[#F59E0B]/40'
                          }`}
                        >
                          <AlertTriangle className="w-3 h-3" />
                          <span>{statusLabel}</span>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#CBD5E1]/70 dark:border-slate-800 text-[11px]">
                        <span className="font-mono font-bold text-[#0F172A] dark:text-slate-100 tabular-nums">
                          Surface Depth:{' '}
                          <span
                            className={
                              area.reportedSurfaceDepthFt >= 1.5
                                ? 'text-[#E11D48] dark:text-rose-300'
                                : 'text-[#D97706] dark:text-[#F59E0B]'
                            }
                          >
                            {area.reportedSurfaceDepthFt.toFixed(1)} ft
                          </span>
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 font-mono inline-flex items-center gap-1 tabular-nums">
                          {area.locationVerifiedByStaff && (
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                          )}
                          <span>
                            {area.locationVerifiedByStaff ? 'Verified' : 'Updated'}{' '}
                            {formatShortDateTime(area.updatedAt)}
                          </span>
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}

          {kind === 'CENTERS' && (
            <>
              {openCenters.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-slate-700 p-6 text-center text-xs text-slate-500">
                  No evacuation centers are currently marked Open.
                </div>
              ) : (
                openCenters.map((center) => {
                  const remaining = Math.max(0, center.capacity - center.checkedIn);
                  return (
                    <div
                      key={center.id}
                      className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/50 p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100 truncate">
                            {center.centerName}
                          </span>
                          <AlertBadge level={center.status} />
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                          <MapPin className="w-3 h-3 text-[#F59E0B] shrink-0" />
                          <span className="truncate">
                            {center.municipality} · {center.address}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                          {remaining.toLocaleString()} free / {center.capacity.toLocaleString()} capacity
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onViewCenter3D(center);
                        }}
                        className="tactile inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] py-2 rounded-lg bg-[#0B1220] hover:bg-slate-800 text-[#F59E0B] text-[11px] font-bold whitespace-nowrap shrink-0"
                      >
                        <Box className="w-3.5 h-3.5" />
                        <span>View 3D / Details</span>
                      </button>
                    </div>
                  );
                })
              )}
            </>
          )}

          {kind === 'SPACES' && (
            <>
              <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/70 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Total Remaining Across Active Centers
                </span>
                <span className="font-mono font-extrabold text-[#0F172A] dark:text-slate-100 tabular-nums">
                  {availableSpacesTotal.toLocaleString()} spaces ({sortedCapacityCenters.length} centers)
                </span>
              </div>

              {sortedCapacityCenters.map((center) => {
                const capacity = Math.max(1, center.capacity);
                const occupied = Math.max(0, center.checkedIn);
                const remaining = Math.max(0, center.capacity - occupied);
                const pctOccupied = Math.min(100, Math.round((occupied / capacity) * 100));
                const barColor =
                  pctOccupied >= 90
                    ? 'bg-[#E11D48]'
                    : pctOccupied >= 70
                    ? 'bg-[#F59E0B]'
                    : 'bg-emerald-600';

                return (
                  <div
                    key={center.id}
                    className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/50 p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                            {center.centerName}
                          </span>
                          <AlertBadge level={center.status} />
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {center.municipality}, Batangas
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-extrabold font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {remaining.toLocaleString()} free
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                          {occupied.toLocaleString()} / {center.capacity.toLocaleString()} occupied
                        </div>
                      </div>
                    </div>

                    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${barColor}`}
                        style={{ width: `${pctOccupied}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#0F172A]/60 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="tactile min-h-[44px] px-4 py-2 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B]"
          >
            Close
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFullSection(current.targetModule);
            }}
            className="tactile min-h-[44px] px-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#D97706] dark:text-[#F59E0B] hover:underline whitespace-nowrap"
          >
            <span>{current.fullSectionLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};
