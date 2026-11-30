import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  Database,
  Inbox,
  MapPin,
  RefreshCw,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { formatShortDateTime, useResilink } from '../context/ResilinkContext';
import { isFirebaseConfigured } from '../lib/firebase';
import { OfflineOutboxItem } from '../types/resilink';

function getItemHazardType(item: OfflineOutboxItem): string {
  const payloadItem = (item.payload?.item as Record<string, unknown> | undefined) ?? {};
  if (typeof payloadItem.category === 'string' && payloadItem.category.trim()) {
    return payloadItem.category.trim();
  }
  switch (item.kind) {
    case 'citizen_roadblock':
    case 'staff_road':
      return 'Roadblock';
    case 'citizen_registration':
      return 'Assistance Request';
    case 'staff_flood':
      return 'Flood Gauge';
    default:
      return 'Incident';
  }
}

export const ConnectivityControls: React.FC<{
  compact?: boolean;
  showOutbox?: boolean;
  darkSurface?: boolean;
}> = ({ compact = false, showOutbox = false, darkSurface = false }) => {
  const {
    state,
    isOffline,
    lastSyncedAt,
    offlineOutbox,
    flushOfflineOutbox,
    removeOutboxItem,
  } = useResilink();

  const [outboxOpen, setOutboxOpen] = useState(false);

  useEffect(() => {
    if (!showOutbox && outboxOpen) {
      setOutboxOpen(false);
    }
  }, [showOutbox, outboxOpen]);

  useEffect(() => {
    if (!outboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOutboxOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [outboxOpen]);

  const cachedCentersCount = state.evacuationCenters.length;
  const cachedAdvisoriesCount = state.publicAlerts.filter(
    (a) => a.publishToPublicDashboard
  ).length;

  const outboxModal =
    showOutbox && outboxOpen ? (
      <div
        className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-6 font-sans antialiased text-slate-900 dark:text-slate-100"
        onClick={() => setOutboxOpen(false)}
        role="dialog"
        aria-modal="true"
        aria-labelledby="outbox-modal-title"
      >
        <div
          className="mobile-sheet-enter relative w-full sm:w-[calc(100vw-1.5rem)] max-w-lg max-h-[90dvh] sm:max-h-[85dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#1E293B] border border-[#CBD5E1] dark:border-slate-700 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="sm:hidden shrink-0 pt-2.5 pb-1 flex justify-center bg-[#F6F8FA] dark:bg-[#0F172A]/60">
            <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
          </div>
          {/* Pinned Modal Header */}
          <div className="shrink-0 px-4 sm:px-5 pt-2 pb-3.5 sm:py-4 border-b border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#0F172A]/60 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#D97706] dark:text-[#F59E0B] flex items-center justify-center shrink-0 mt-0.5">
                <Inbox className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3
                    id="outbox-modal-title"
                    className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-slate-100"
                  >
                    Offline Sync Outbox
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-mono font-bold tabular-nums ${
                      offlineOutbox.length > 0
                        ? 'bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 border-[#E11D48]/30'
                        : 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-[#CBD5E1] dark:border-slate-700'
                    }`}
                  >
                    {offlineOutbox.length} queued
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  Reports submitted without Wi-Fi or mobile signal are stored safely here and sync automatically once connectivity returns.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setOutboxOpen(false)}
              aria-label="Close Offline Sync Outbox"
              className="tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-[#F59E0B] hover:text-[#0F172A] dark:hover:text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4 bg-white dark:bg-[#1E293B]">
            {/* Cache & Connection Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/60 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Network Signal
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-xs font-bold">
                  {isOffline ? (
                    <>
                      <WifiOff className="w-3.5 h-3.5 text-[#D97706] dark:text-[#F59E0B] shrink-0" />
                      <span className="text-amber-900 dark:text-amber-300">
                        Offline · Waiting for Wi-Fi
                      </span>
                    </>
                  ) : (
                    <>
                      <Wifi className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="text-emerald-700 dark:text-emerald-300">
                        Online · Auto-Sync Active
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/60 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Last Synced Cache
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold font-mono tabular-nums text-[#0F172A] dark:text-slate-100">
                  <Database className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                  <span className="truncate">{formatShortDateTime(lastSyncedAt)}</span>
                </div>
              </div>

              <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/60 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Offline Batangas Cache
                </div>
                <div className="mt-1 text-xs font-bold tabular-nums text-[#0F172A] dark:text-slate-100">
                  {cachedCentersCount} Shelters · {cachedAdvisoriesCount} Advisories
                </div>
              </div>
            </div>

            {/* Outbox Queue List */}
            {offlineOutbox.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA]/80 dark:bg-slate-900/40 p-6 text-center space-y-2.5">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                  Outbox is clear — all Batangas reports are synced.
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                  If your device loses Wi-Fi or mobile signal, submitted incident reports are automatically saved here with a tracking code and synced the moment connectivity returns.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {offlineOutbox.map((item) => {
                  const hazardType = getItemHazardType(item);
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900/70 p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="px-2 py-0.5 rounded-md border border-[#F59E0B]/40 bg-[#F59E0B]/15 font-mono text-[11px] font-bold text-amber-900 dark:text-[#F59E0B] tabular-nums">
                            {item.trackingCode || 'LOCAL-QUEUE'}
                          </span>
                          <span className="px-2 py-0.5 rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-[#0F172A] dark:text-slate-200">
                            {hazardType}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#F59E0B]/45 bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300 text-[11px] font-semibold whitespace-nowrap">
                            <WifiOff className="w-3 h-3 shrink-0" />
                            <span>Queued Offline · Waiting for Wi-Fi</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => removeOutboxItem(item.id)}
                            title="Remove queued report"
                            aria-label="Remove queued report"
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:text-[#E11D48] hover:border-[#E11D48]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                        {item.title}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 pt-1.5 border-t border-[#CBD5E1]/70 dark:border-slate-800">
                        <span className="inline-flex items-center gap-1 font-medium text-[#0F172A] dark:text-slate-200">
                          <MapPin className="w-3 h-3 text-[#F59E0B] shrink-0" />
                          <span>{item.municipality}, Batangas</span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>{formatShortDateTime(item.createdAt)}</span>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pinned Footer */}
          <div className="shrink-0 px-4 sm:px-5 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] sm:py-3 border-t border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#0F172A]/60 flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {isOffline
                ? 'Waiting for Wi-Fi or mobile signal — queued reports auto-sync on reconnect.'
                : 'Connected — queued reports sync automatically.'}
            </span>

            <div className="flex items-center gap-2 ml-auto">
              {offlineOutbox.length > 0 && !isOffline && (
                <button
                  type="button"
                  onClick={() => flushOfflineOutbox()}
                  className="tactile min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Sync Now ({offlineOutbox.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOutboxOpen(false)}
                className="tactile min-h-[44px] px-4 py-2 rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220] text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    ) : null;

  return (
    <>
      <div className="flex items-center gap-2.5 shrink-0">
        {darkSurface ? (
          <>
            {/* Mobile (< 768px): Compact Emerald Online Pill */}
            <div
              title={
                isOffline
                  ? showOutbox
                    ? 'Device offline — serving cached Batangas shelters, 3D models & advisories; new submissions queue in Outbox'
                    : 'Device offline — serving cached Batangas workspace records'
                  : `Wi-Fi / Internet Online · Last synced ${formatShortDateTime(lastSyncedAt)}`
              }
              className={`md:hidden inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 select-none ${
                isOffline
                  ? 'bg-[#2A1B05] border-[rgba(245,158,11,0.45)] text-[#FBBF24]'
                  : 'bg-[#062E25] border-[rgba(16,185,129,0.4)] text-[#10B981]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isOffline
                    ? 'bg-[#F59E0B] shadow-[0_0_8px_#F59E0B]'
                    : 'bg-[#10B981] shadow-[0_0_8px_#10B981]'
                }`}
              />
              <span>{isOffline ? 'Offline' : 'Online'}</span>
            </div>

            {/* Desktop (>= 768px): Unified Emerald Telemetry Status Pill (Online · Cloud Sync: Live) */}
            <div
              title={
                isFirebaseConfigured
                  ? 'Firebase Firestore long-polling real-time sync is active across devices and tabs'
                  : 'Firebase keys not yet configured in src/lib/firebase.ts — running in local browser mode'
              }
              className={`max-md:hidden inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 select-none ${
                isOffline
                  ? 'bg-[#2A1B05] border-[rgba(245,158,11,0.45)] text-[#FBBF24]'
                  : 'bg-[#062E25] border-[rgba(16,185,129,0.4)] text-[#10B981]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isOffline
                    ? 'bg-[#F59E0B] shadow-[0_0_8px_#F59E0B]'
                    : 'bg-[#10B981] shadow-[0_0_8px_#10B981]'
                }`}
              />
              <span>{isOffline ? 'Offline' : 'Online'}</span>
              <span aria-hidden="true">·</span>
              <span className={!isFirebaseConfigured ? 'text-[#FBBF24]' : undefined}>
                {isFirebaseConfigured ? 'Cloud Sync: Live' : 'Local Mode'}
              </span>
            </div>

            {/* Hairline Divider (Desktop) */}
            <div className="max-md:hidden h-4 w-px bg-[rgba(51,65,85,0.8)] mx-0.5 shrink-0" aria-hidden="true" />
          </>
        ) : (
          <>
            <div
              title={
                isOffline
                  ? 'Device offline — serving cached Batangas workspace records'
                  : `Wi-Fi / Internet Online · Last synced ${formatShortDateTime(lastSyncedAt)}`
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 select-none ${
                isOffline
                  ? 'border-[#F59E0B]/50 bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300'
                  : 'border-emerald-500/35 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isOffline ? 'bg-[#F59E0B]' : 'bg-emerald-400 animate-pulse'
                }`}
              />
              <span>{isOffline ? 'Offline' : 'Online'}</span>
            </div>

            <div
              className={`max-md:hidden inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 select-none ${
                isFirebaseConfigured
                  ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300'
                  : 'border-[#F59E0B]/50 bg-[#F59E0B]/15 text-amber-900 dark:text-amber-300'
              }`}
            >
              {isFirebaseConfigured ? (
                <Cloud className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <CloudOff className="w-3.5 h-3.5 shrink-0 text-[#D97706] dark:text-[#F59E0B]" />
              )}
              <span>{isFirebaseConfigured ? 'Cloud Sync: Live' : 'Local Mode'}</span>
            </div>
          </>
        )}

        {/* Clickable Outbox Pill — Guest / Public Portal Only */}
        {showOutbox && (
          <button
            type="button"
            onClick={() => setOutboxOpen(true)}
            title="View Offline Sync Outbox"
            style={
              darkSurface
                ? { backgroundColor: '#162032', border: '1px solid #293548', outline: 'none' }
                : undefined
            }
            className={
              darkSurface
                ? 'inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-white text-xs font-semibold transition-all active:scale-[0.98] cursor-pointer hover:brightness-125 whitespace-nowrap shrink-0'
                : `tactile inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 ${
                    offlineOutbox.length > 0
                      ? 'border-[#F59E0B]/60 bg-[#F59E0B]/15 text-amber-950 dark:text-amber-200 hover:bg-[#F59E0B]/25'
                      : 'border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B]'
                  }`
            }
          >
            <Inbox
              style={darkSurface ? { color: '#F59E0B' } : undefined}
              className={`w-3.5 h-3.5 shrink-0 ${
                darkSurface ? '' : 'text-[#D97706] dark:text-[#F59E0B]'
              }`}
            />
            <span className={compact ? 'inline' : ''}>Outbox</span>
            <span
              style={
                darkSurface
                  ? {
                      backgroundColor: offlineOutbox.length > 0 ? '#F59E0B' : '#232F44',
                      color: offlineOutbox.length > 0 ? '#0B1220' : '#E2E8F0',
                    }
                  : undefined
              }
              className={`px-2 py-0.5 text-[11px] font-bold rounded-full tabular-nums leading-none ${
                darkSurface
                  ? ''
                  : offlineOutbox.length > 0
                  ? 'bg-[#F59E0B] text-[#0B1220]'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {offlineOutbox.length}
            </span>
          </button>
        )}
      </div>

      {outboxModal &&
        (typeof document !== 'undefined'
          ? createPortal(outboxModal, document.body)
          : outboxModal)}
    </>
  );
};

export const OfflineCachedBanner: React.FC<{ showOutbox?: boolean }> = ({
  showOutbox = false,
}) => {
  const {
    state,
    isOffline,
    lastSyncedAt,
    offlineOutbox,
  } = useResilink();

  if (!isOffline) return null;

  return (
    <div
      role="status"
      className="shrink-0 px-4 sm:px-6 py-2 border-b border-amber-500/35 bg-amber-500/12 dark:bg-amber-950/35 text-amber-950 dark:text-amber-100 flex flex-wrap items-center justify-between gap-2 text-xs"
    >
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <WifiOff className="w-3.5 h-3.5 text-[#D97706] dark:text-[#F59E0B] shrink-0" />
        <span className="font-bold">
          Offline Cached Mode · Showing last synced Batangas records
        </span>
        <span className="text-amber-800/80 dark:text-amber-200/80 text-[11px] font-mono tabular-nums">
          Last synced {formatShortDateTime(lastSyncedAt)} · {state.evacuationCenters.length} cached shelters
        </span>
        {showOutbox && offlineOutbox.length > 0 && (
          <span className="px-2 py-0.5 rounded-md bg-[#F59E0B]/20 border border-[#F59E0B]/40 text-amber-950 dark:text-amber-200 text-[11px] font-bold tabular-nums">
            {offlineOutbox.length} queued in Outbox
          </span>
        )}
      </div>

      {showOutbox && (
        <span className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
          Submissions queue locally and auto-sync when Wi-Fi returns
        </span>
      )}
    </div>
  );
};

