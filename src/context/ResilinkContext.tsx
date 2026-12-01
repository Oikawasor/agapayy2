import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../lib/firebase';
import {
  ActivityLogEntry,
  AffectedArea,
  AlertLevel,
  CommunityUpdate,
  DEPARTMENTS,
  DeletedIncidentRecord,
  DepartmentId,
  DepartmentMeta,
  DepartmentTask,
  DisasterIncident,
  EvacuationCenter,
  Evacuee,
  ExecutiveRequest,
  FloodStation,
  GeneratedReport,
  Hotline,
  Household,
  IncidentCategory,
  IncidentStatus,
  IncomingSupply,
  ModuleId,
  Municipality,
  NotificationTargetDepartment,
  OfflineCacheSnapshot,
  OfflineOutboxItem,
  PublicAlert,
  RegistrationRequest,
  ReliefDistribution,
  ReliefItem,
  Resident,
  RoadCondition,
  ShelterArchetype,
  ShelterCustomPhotos,
  ShelterPhotoSlot,
  StaffMember,
  StaffNotification,
  StaffSecurityPrefs,
} from '../types/resilink';
import {
  canSendCrossDepartmentNotification,
  isNotificationVisibleToUser,
} from '../utils/permissions';
import {
  INITIAL_ACTIVITY_LOGS,
  INITIAL_AFFECTED_AREAS,
  INITIAL_COMMUNITY_UPDATES,
  INITIAL_DEPARTMENT_TASKS,
  INITIAL_EVACUATION_CENTERS,
  INITIAL_EVACUEES,
  INITIAL_EXECUTIVE_REQUESTS,
  INITIAL_FLOOD_STATIONS,
  INITIAL_GENERATED_REPORTS,
  INITIAL_HOTLINES,
  INITIAL_HOUSEHOLDS,
  INITIAL_INCOMING_SUPPLIES,
  INITIAL_INCIDENTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PUBLIC_ALERTS,
  INITIAL_REGISTRATIONS,
  INITIAL_RELIEF_DISTRIBUTIONS,
  INITIAL_RELIEF_INVENTORY,
  INITIAL_RESIDENTS,
  INITIAL_ROADS,
  INITIAL_STAFF,
} from '../data/initialData';

const STORAGE_KEY = 'resilink_workspace_v1';
const UNIFIED_INCIDENTS_KEY = 'resilink_unified_incidents_v1';
const UNIFIED_NOTIFICATIONS_KEY = 'resilink_unified_notifications_v1';
const LEGACY_SHARED_INCIDENTS_KEY = 'resilink_shared_incidents_v1';
const GUEST_OFFLINE_OUTBOX_KEY = 'resilink_guest_offline_outbox';
const STAFF_OFFLINE_OUTBOX_KEY = 'resilink_staff_offline_outbox';
const OFFLINE_CACHE_KEY = 'resilink_offline_cache_v1';
const AGAPAY_SHELTER_PHOTOS_KEY = 'agapay_shelters_custom_photos_v1';
const DELETED_INCIDENTS_KEY = 'agapay_deleted_incidents_v1';
const DELETED_INCIDENT_IDS_KEY = 'agapay_deleted_incident_ids_v1';
const SYNC_CHANNEL_NAME = 'resilink_sync_channel';
export const DEVICE_ID_STORAGE_KEY = 'agapay_device_id_v1';
export const DEVICE_RECEIPTS_STORAGE_KEY = 'agapay_device_receipts_v1';
const MAX_DEVICE_RECEIPTS = 10;

function sanitizeCustomPhotosMap(raw: unknown): ShelterCustomPhotos | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const out: ShelterCustomPhotos = {};
  const slots: ShelterPhotoSlot[] = ['exterior', 'sleeping', 'medical', 'utility'];
  let count = 0;
  for (const s of slots) {
    const val = obj[s];
    if (typeof val === 'string' && val.trim().length > 0) {
      out[s] = val.trim();
      count++;
    }
  }
  return count > 0 ? out : undefined;
}

function readLocalShelterCustomPhotos(): Record<string, ShelterCustomPhotos> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(AGAPAY_SHELTER_PHOTOS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, ShelterCustomPhotos> = {};
    for (const [id, map] of Object.entries(parsed as Record<string, unknown>)) {
      const clean = sanitizeCustomPhotosMap(map);
      if (clean) out[id] = clean;
    }
    return out;
  } catch {
    return {};
  }
}

function writeLocalShelterCustomPhotos(map: Record<string, ShelterCustomPhotos>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AGAPAY_SHELTER_PHOTOS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota issues
  }
}

function applyCustomPhotosToCenters(
  centers: EvacuationCenter[],
  photoMap: Record<string, ShelterCustomPhotos>
): EvacuationCenter[] {
  if (!photoMap || Object.keys(photoMap).length === 0) return centers;
  return centers.map((c) => {
    const override = photoMap[c.id];
    if (!override) return c;
    return {
      ...c,
      customPhotos: { ...(c.customPhotos || {}), ...override },
    };
  });
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'device-ssr';
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.trim()) return existing.trim();
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `dev-${crypto.randomUUID()}`
        : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `dev-ephemeral-${Date.now().toString(36)}`;
  }
}

export function readDeviceReceipts(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DEVICE_RECEIPTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string') continue;
      const trimmed = item.trim();
      if (!trimmed) continue;
      const key = trimmed.toUpperCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(trimmed);
      if (out.length >= MAX_DEVICE_RECEIPTS) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function saveDeviceReceiptCode(code: string): string[] {
  const trimmed = code.trim();
  if (!trimmed) return readDeviceReceipts();
  const existing = readDeviceReceipts();
  const next = [
    trimmed,
    ...existing.filter((c) => c.toUpperCase() !== trimmed.toUpperCase()),
  ].slice(0, MAX_DEVICE_RECEIPTS);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DEVICE_RECEIPTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota issues
    }
  }
  return next;
}

export function clearDeviceReceiptsStorage(): string[] {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(DEVICE_RECEIPTS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  return [];
}

function normalizeIncidentRecord(inc: Partial<DisasterIncident>): DisasterIncident {
  const code = inc.trackingCode || inc.receiptCode || '';
  const derivedIntakeStatus: DisasterIncident['intakeStatus'] =
    inc.intakeStatus ||
    (inc.status === 'Rejected' || inc.intakeStage === 'Rejected Intake'
      ? 'Rejected'
      : inc.verifiedByStaff || inc.intakeStage === 'Approved · DMAD'
      ? 'Approved'
      : 'Pending');
  const derivedIntakeStage =
    inc.intakeStage ||
    (derivedIntakeStatus === 'Rejected'
      ? 'Rejected Intake'
      : derivedIntakeStatus === 'Approved'
      ? 'Approved · DMAD'
      : 'Pending Intake Approval');

  const rep = inc.reporter;
  const firstName = (inc.reporterFirstName ?? rep?.firstName ?? '').trim() || undefined;
  const middleName = (inc.reporterMiddleName ?? rep?.middleName ?? '').trim() || undefined;
  const lastName = (inc.reporterLastName ?? rep?.lastName ?? '').trim() || undefined;
  const combinedName = [firstName, middleName, lastName].filter(Boolean).join(' ');
  const fullName =
    (inc.reporterName || rep?.fullName || combinedName || 'Community Reporter').trim();
  const gender = (inc.reporterGender ?? rep?.gender ?? '').trim() || undefined;
  const email = (inc.reporterEmail ?? rep?.email ?? '').trim() || undefined;
  const phone = (inc.reporterPhone ?? rep?.phone ?? 'N/A').trim() || 'N/A';

  const lat = Number(inc.lat ?? inc.coords?.lat ?? 14.045);
  const lng = Number(inc.lng ?? inc.coords?.lng ?? 121.158);
  const alertLevel = (inc.alertLevel || inc.severity || 'Watch') as AlertLevel;
  const description = inc.description ?? inc.details ?? '';

  return {
    ...(inc as DisasterIncident),
    trackingCode: code,
    receiptCode: code,
    alertLevel,
    severity: alertLevel,
    description,
    details: description,
    lat,
    lng,
    coords: { lat, lng },
    reporterName: fullName,
    reporterFirstName: firstName,
    reporterMiddleName: middleName,
    reporterLastName: lastName,
    reporterGender: gender,
    reporterEmail: email,
    reporterPhone: phone,
    intakeStatus: derivedIntakeStatus,
    intakeStage: derivedIntakeStage,
    source: inc.source || 'citizen',
    deviceId:
      typeof inc.deviceId === 'string' && inc.deviceId.trim()
        ? inc.deviceId.trim()
        : undefined,
    timeline: Array.isArray(inc.timeline) ? inc.timeline : [],
  };
}

function normalizeNotificationRecord(n: Partial<StaffNotification>): StaffNotification {
  const dept = (
    n.targetDepartment ||
    n.targetDept ||
    n.department ||
    inferNotificationDepartment(n)
  ) as NotificationTargetDepartment;
  const isRead = typeof n.isRead === 'boolean' ? n.isRead : (n.status || 'Unread') === 'Read';
  const status: StaffNotification['status'] = isRead ? 'Read' : 'Unread';
  const code = n.trackingCode || n.receiptCode;
  const ts = n.lastUpdate || n.timestamp || n.createdAt || new Date().toISOString();
  const isCitizenIncidentReport =
    dept === 'DMAD' &&
    (n.category === 'Disaster incidents' ||
      (n.title || '').startsWith('New citizen incident report:'));

  return {
    ...(n as StaffNotification),
    targetDepartment: dept,
    targetDept: dept,
    department: dept,
    visibleDepartments:
      Array.isArray(n.visibleDepartments) && n.visibleDepartments.length > 0
        ? n.visibleDepartments
        : isCitizenIncidentReport
        ? ['DMAD', 'EXEC', 'CAID']
        : n.visibleDepartments,
    status,
    isRead,
    trackingCode: code,
    receiptCode: code,
    createdAt: n.createdAt || ts,
    lastUpdate: ts,
    timestamp: ts,
  };
}

function firestoreTimestampToIso(value: unknown, fallback?: string): string {
  if (
    value &&
    typeof value === 'object' &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    try {
      return (value as Timestamp).toDate().toISOString();
    } catch {
      return fallback || new Date().toISOString();
    }
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return fallback || new Date().toISOString();
}

function toFirestoreTimestamp(iso: string | undefined): Timestamp | ReturnType<typeof serverTimestamp> {
  if (iso) {
    const ms = Date.parse(iso);
    if (!Number.isNaN(ms)) {
      return Timestamp.fromMillis(ms);
    }
  }
  return serverTimestamp();
}

function mapSeverityToNotificationPriority(
  severity: string | undefined
): 'Severe' | 'Moderate' {
  if (severity === 'Warning' || severity === 'Critical' || severity === 'Severe') {
    return 'Severe';
  }
  return 'Moderate';
}

function buildCitizenSubmissionNotification(
  inc: DisasterIncident,
  id?: string,
  nowIsoStr?: string
): StaffNotification {
  const ts = nowIsoStr || nowIso();
  const receiptCode = inc.receiptCode || inc.trackingCode;
  const fullName = inc.reporterName || 'Community Reporter';
  const severity = inc.severity || inc.alertLevel;
  return normalizeNotificationRecord({
    id: id || `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: `New citizen incident report: ${inc.title}`,
    message: `Receipt ${receiptCode} submitted in ${inc.municipality} by ${fullName}. Needs DMAD intake verification.`,
    priority: mapSeverityToNotificationPriority(severity),
    status: 'Unread',
    isRead: false,
    category: 'Disaster incidents',
    municipality: inc.municipality,
    targetDepartment: 'DMAD',
    targetDept: 'DMAD',
    department: 'DMAD',
    visibleDepartments: ['DMAD', 'EXEC', 'CAID'],
    trackingCode: receiptCode,
    receiptCode,
    incidentId: inc.id,
    createdAt: ts,
    timestamp: ts,
    lastUpdate: ts,
  });
}

function incidentToFirestorePayload(
  inc: DisasterIncident,
  opts: { isCreate?: boolean; alreadyInCloud?: boolean } = {}
): Record<string, unknown> {
  const receiptCode = inc.receiptCode || inc.trackingCode;
  const payload: Record<string, unknown> = {
    id: inc.id,
    receiptCode,
    trackingCode: receiptCode,
    title: inc.title,
    areaId: inc.areaId || '',
    areaName: inc.areaName || '',
    municipality: inc.municipality,
    category: inc.category,
    severity: inc.severity || inc.alertLevel,
    alertLevel: inc.alertLevel,
    details: inc.details ?? inc.description ?? '',
    description: inc.description ?? inc.details ?? '',
    coords: {
      lat: Number(inc.lat ?? 14.045),
      lng: Number(inc.lng ?? 121.158),
    },
    lat: Number(inc.lat ?? 14.045),
    lng: Number(inc.lng ?? 121.158),
    status: inc.status,
    intakeStage: inc.intakeStage || 'Pending Intake Approval',
    intakeStatus: inc.intakeStatus || 'Pending',
    verifiedByStaff: Boolean(inc.verifiedByStaff),
    intakeReviewedBy: inc.intakeReviewedBy || null,
    intakeReviewedAt: inc.intakeReviewedAt || null,
    rejectionReason: inc.rejectionReason || null,
    executiveSignedOff: Boolean(inc.executiveSignedOff),
    executiveSignedOffBy: inc.executiveSignedOffBy || null,
    executiveSignedOffAt: inc.executiveSignedOffAt || null,
    source: inc.source || 'citizen',
    deviceId: inc.deviceId || null,
    assignedTeam: inc.assignedTeam || 'Pending Intake Review',
    updateSharedWithReporter: inc.updateSharedWithReporter || '',
    reporter: {
      firstName: inc.reporterFirstName || '',
      middleName: inc.reporterMiddleName || '',
      lastName: inc.reporterLastName || '',
      fullName: inc.reporterName || 'Community Reporter',
      gender: inc.reporterGender || '',
      email: inc.reporterEmail || '',
      phone: inc.reporterPhone || 'N/A',
    },
    photoUrl: inc.photoUrl || null,
    timeline: (inc.timeline || []).map((t) => ({
      timestamp: t.timestamp,
      status: t.status,
      note: t.note,
      author: t.author,
    })),
    updatedAt: serverTimestamp(),
  };

  if (opts.isCreate) {
    payload.createdAt = serverTimestamp();
  } else if (!opts.alreadyInCloud) {
    payload.createdAt = toFirestoreTimestamp(inc.createdAt);
  }

  return payload;
}

function firestoreDocToIncident(
  docId: string,
  raw: Record<string, unknown>,
  existing?: DisasterIncident
): DisasterIncident {
  const reporterObj =
    raw.reporter && typeof raw.reporter === 'object'
      ? (raw.reporter as Record<string, unknown>)
      : {};
  const coordsObj =
    raw.coords && typeof raw.coords === 'object'
      ? (raw.coords as Record<string, unknown>)
      : {};

  const createdAt = firestoreTimestampToIso(raw.createdAt, existing?.createdAt);
  const updatedAt = firestoreTimestampToIso(raw.updatedAt, existing?.updatedAt || createdAt);
  const lat = Number(coordsObj.lat ?? raw.lat ?? existing?.lat ?? 14.045);
  const lng = Number(coordsObj.lng ?? raw.lng ?? existing?.lng ?? 121.158);
  const receiptCode = String(raw.receiptCode ?? raw.trackingCode ?? existing?.trackingCode ?? '');
  const severity = String(raw.severity ?? raw.alertLevel ?? existing?.alertLevel ?? 'Watch') as AlertLevel;
  const details = String(raw.details ?? raw.description ?? existing?.description ?? '');

  return normalizeIncidentRecord({
    id: docId,
    trackingCode: receiptCode,
    receiptCode,
    title: String(raw.title ?? existing?.title ?? 'Untitled Incident'),
    areaId: String(raw.areaId ?? existing?.areaId ?? ''),
    areaName: String(
      raw.areaName ?? existing?.areaName ?? `${String(raw.municipality || 'Batangas')} Area`
    ),
    municipality: (raw.municipality ?? existing?.municipality ?? 'Malvar') as Municipality,
    category: (raw.category ?? existing?.category ?? 'Flood') as IncidentCategory,
    alertLevel: severity,
    severity,
    status: (raw.status ?? existing?.status ?? 'Under Review') as IncidentStatus,
    verifiedByStaff:
      typeof raw.verifiedByStaff === 'boolean'
        ? raw.verifiedByStaff
        : existing?.verifiedByStaff ?? false,
    intakeStatus:
      (raw.intakeStatus as DisasterIncident['intakeStatus']) ?? existing?.intakeStatus,
    intakeStage: (raw.intakeStage as string | undefined) ?? existing?.intakeStage,
    intakeReviewedBy:
      typeof raw.intakeReviewedBy === 'string'
        ? raw.intakeReviewedBy
        : existing?.intakeReviewedBy,
    intakeReviewedAt:
      typeof raw.intakeReviewedAt === 'string'
        ? raw.intakeReviewedAt
        : existing?.intakeReviewedAt,
    rejectionReason:
      typeof raw.rejectionReason === 'string'
        ? raw.rejectionReason
        : existing?.rejectionReason,
    executiveSignedOff:
      typeof raw.executiveSignedOff === 'boolean'
        ? raw.executiveSignedOff
        : existing?.executiveSignedOff ?? false,
    executiveSignedOffBy:
      typeof raw.executiveSignedOffBy === 'string'
        ? raw.executiveSignedOffBy
        : existing?.executiveSignedOffBy,
    executiveSignedOffAt:
      typeof raw.executiveSignedOffAt === 'string'
        ? raw.executiveSignedOffAt
        : existing?.executiveSignedOffAt,
    source: (raw.source as 'citizen' | 'staff' | undefined) ?? existing?.source ?? 'citizen',
    deviceId:
      typeof raw.deviceId === 'string' && raw.deviceId.trim()
        ? raw.deviceId.trim()
        : existing?.deviceId,
    assignedTeam: String(
      raw.assignedTeam ?? existing?.assignedTeam ?? 'Pending Intake Review'
    ),
    updateSharedWithReporter: String(
      raw.updateSharedWithReporter ?? existing?.updateSharedWithReporter ?? ''
    ),
    reporterName: String(
      reporterObj.fullName ?? raw.reporterName ?? existing?.reporterName ?? 'Community Reporter'
    ),
    reporterFirstName:
      typeof reporterObj.firstName === 'string'
        ? reporterObj.firstName
        : (raw.reporterFirstName as string | undefined) ?? existing?.reporterFirstName,
    reporterMiddleName:
      typeof reporterObj.middleName === 'string'
        ? reporterObj.middleName
        : (raw.reporterMiddleName as string | undefined) ?? existing?.reporterMiddleName,
    reporterLastName:
      typeof reporterObj.lastName === 'string'
        ? reporterObj.lastName
        : (raw.reporterLastName as string | undefined) ?? existing?.reporterLastName,
    reporterGender:
      typeof reporterObj.gender === 'string'
        ? reporterObj.gender
        : (raw.reporterGender as string | undefined) ?? existing?.reporterGender,
    reporterEmail:
      typeof reporterObj.email === 'string'
        ? reporterObj.email
        : (raw.reporterEmail as string | undefined) ?? existing?.reporterEmail,
    reporterPhone: String(
      reporterObj.phone ?? raw.reporterPhone ?? existing?.reporterPhone ?? 'N/A'
    ),
    description: details,
    details,
    lat,
    lng,
    coords: { lat, lng },
    photoUrl:
      typeof raw.photoUrl === 'string'
        ? raw.photoUrl
        : raw.photoUrl === null
        ? undefined
        : existing?.photoUrl,
    timeline: Array.isArray(raw.timeline)
      ? (raw.timeline as DisasterIncident['timeline'])
      : existing?.timeline || [],
    createdAt,
    updatedAt,
  });
}

function sanitizeForFirestore<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    return value;
  }
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (val === undefined) continue;
    out[key] = sanitizeForFirestore(val);
  }
  return out as T;
}

function readDeletedIncidentIdsFromStorage(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DELETED_INCIDENT_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          .map((id) => id.trim())
      )
    );
  } catch {
    return [];
  }
}

function writeDeletedIncidentIdsToStorage(ids: Iterable<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const unique = Array.from(
      new Set(
        Array.from(ids)
          .filter((id) => typeof id === 'string' && id.trim().length > 0)
          .map((id) => id.trim())
      )
    );
    window.localStorage.setItem(DELETED_INCIDENT_IDS_KEY, JSON.stringify(unique));
  } catch {
    // Ignore storage quota issues
  }
}

function readDeletedIncidentsFromStorage(): DeletedIncidentRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DELETED_INCIDENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as DeletedIncidentRecord[])
      .filter((r) => r && typeof r.id === 'string' && typeof r.originalIncidentId === 'string')
      .map((r) => ({
        ...r,
        deletionReason: typeof r.deletionReason === 'string' ? r.deletionReason : '',
        sourceView: typeof r.sourceView === 'string' && r.sourceView ? r.sourceView : 'disaster_incidents_queue',
        snapshot: normalizeIncidentRecord(r.snapshot || (r as unknown as Partial<DisasterIncident>)),
      }))
      .sort((a, b) => (Date.parse(b.deletedAt) || 0) - (Date.parse(a.deletedAt) || 0));
  } catch {
    return [];
  }
}

function writeDeletedIncidentsToStorage(records: DeletedIncidentRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    const seen = new Set<string>();
    const deduped: DeletedIncidentRecord[] = [];
    for (const r of records) {
      if (!r || !r.id || seen.has(r.id)) continue;
      seen.add(r.id);
      deduped.push(r);
    }
    deduped.sort((a, b) => (Date.parse(b.deletedAt) || 0) - (Date.parse(a.deletedAt) || 0));
    window.localStorage.setItem(DELETED_INCIDENTS_KEY, JSON.stringify(deduped));
  } catch {
    // Ignore storage quota issues
  }
}

function getEffectiveDeletedIncidentIdSet(extra?: Iterable<string>): Set<string> {
  const set = new Set<string>(readDeletedIncidentIdsFromStorage());
  for (const rec of readDeletedIncidentsFromStorage()) {
    if (rec.originalIncidentId) {
      set.add(rec.originalIncidentId);
    }
  }
  if (extra) {
    for (const id of extra) {
      if (id) set.add(id);
    }
  }
  return set;
}

function filterActiveIncidents(
  incidents: DisasterIncident[],
  deletedIds?: Set<string>
): DisasterIncident[] {
  const effective = deletedIds ?? getEffectiveDeletedIncidentIdSet();
  return incidents.filter((inc) => {
    if (!inc || !inc.id) return false;
    if (effective.has(inc.id)) return false;
    const maybeDeleted = inc as DisasterIncident & { deleted?: boolean; deletedAt?: string };
    if (maybeDeleted.deleted === true || typeof maybeDeleted.deletedAt === 'string') return false;
    return true;
  });
}

function deletedIncidentToFirestorePayload(record: DeletedIncidentRecord): Record<string, unknown> {
  return sanitizeForFirestore({
    id: record.id,
    originalIncidentId: record.originalIncidentId,
    trackingCode: record.trackingCode || record.receiptCode || '',
    receiptCode: record.receiptCode || record.trackingCode || '',
    title: record.title || 'Untitled Incident',
    areaId: record.areaId || '',
    areaName: record.areaName || '',
    municipality: record.municipality,
    category: record.category,
    alertLevel: record.alertLevel,
    status: record.status,
    intakeStatus: record.intakeStatus ?? null,
    intakeStage: record.intakeStage ?? null,
    verifiedByStaff: Boolean(record.verifiedByStaff),
    executiveSignedOff: Boolean(record.executiveSignedOff),
    executiveSignedOffBy: record.executiveSignedOffBy ?? null,
    executiveSignedOffAt: record.executiveSignedOffAt ?? null,
    assignedTeam: record.assignedTeam || '',
    reporterName: record.reporterName || '',
    source: record.source || 'citizen',
    deletedAt: record.deletedAt,
    deletedBy: record.deletedBy,
    deletedById: record.deletedById ?? null,
    deletedByName: record.deletedByName ?? null,
    deletedByRole: record.deletedByRole ?? null,
    deletedByDepartment: record.deletedByDepartment ?? null,
    deletionReason: record.deletionReason || '',
    sourceView: record.sourceView || 'disaster_incidents_queue',
    snapshot: record.snapshot,
    archivedAtServer: serverTimestamp(),
  });
}

function firestoreDocToDeletedIncident(
  docId: string,
  raw: Record<string, unknown>
): DeletedIncidentRecord {
  const rawSnapshot =
    raw.snapshot && typeof raw.snapshot === 'object'
      ? (raw.snapshot as Partial<DisasterIncident>)
      : ({
          id: String(raw.originalIncidentId ?? docId),
          trackingCode: String(raw.trackingCode ?? raw.receiptCode ?? ''),
          title: String(raw.title ?? 'Archived Incident'),
          areaId: String(raw.areaId ?? ''),
          areaName: String(raw.areaName ?? ''),
          municipality: (raw.municipality ?? 'Malvar') as Municipality,
          category: (raw.category ?? 'Flood') as IncidentCategory,
          alertLevel: (raw.alertLevel ?? 'Watch') as AlertLevel,
          status: (raw.status ?? 'Reported') as IncidentStatus,
          verifiedByStaff: Boolean(raw.verifiedByStaff),
          assignedTeam: String(raw.assignedTeam ?? ''),
          updateSharedWithReporter: '',
          reporterName: String(raw.reporterName ?? 'Community Reporter'),
          reporterPhone: 'N/A',
          description: '',
          lat: 14.045,
          lng: 121.158,
          timeline: [],
          createdAt: firestoreTimestampToIso(raw.deletedAt),
          updatedAt: firestoreTimestampToIso(raw.deletedAt),
        } as Partial<DisasterIncident>);

  const originalIncidentId = String(raw.originalIncidentId ?? rawSnapshot.id ?? docId);
  const snapshot = normalizeIncidentRecord({
    ...rawSnapshot,
    id: originalIncidentId,
  });

  return {
    id: docId,
    originalIncidentId,
    trackingCode: String(raw.trackingCode ?? snapshot.trackingCode ?? ''),
    receiptCode: String(raw.receiptCode ?? raw.trackingCode ?? snapshot.trackingCode ?? ''),
    title: String(raw.title ?? snapshot.title ?? 'Archived Incident'),
    areaId: String(raw.areaId ?? snapshot.areaId ?? ''),
    areaName: String(raw.areaName ?? snapshot.areaName ?? ''),
    municipality: (raw.municipality ?? snapshot.municipality ?? 'Malvar') as Municipality,
    category: (raw.category ?? snapshot.category ?? 'Flood') as IncidentCategory,
    alertLevel: (raw.alertLevel ?? snapshot.alertLevel ?? 'Watch') as AlertLevel,
    status: (raw.status ?? snapshot.status ?? 'Reported') as IncidentStatus,
    intakeStatus:
      (raw.intakeStatus as DeletedIncidentRecord['intakeStatus']) ?? snapshot.intakeStatus,
    intakeStage:
      typeof raw.intakeStage === 'string' ? raw.intakeStage : snapshot.intakeStage,
    verifiedByStaff:
      typeof raw.verifiedByStaff === 'boolean'
        ? raw.verifiedByStaff
        : Boolean(snapshot.verifiedByStaff),
    executiveSignedOff:
      typeof raw.executiveSignedOff === 'boolean'
        ? raw.executiveSignedOff
        : Boolean(snapshot.executiveSignedOff),
    executiveSignedOffBy:
      typeof raw.executiveSignedOffBy === 'string'
        ? raw.executiveSignedOffBy
        : snapshot.executiveSignedOffBy,
    executiveSignedOffAt:
      typeof raw.executiveSignedOffAt === 'string'
        ? raw.executiveSignedOffAt
        : snapshot.executiveSignedOffAt,
    assignedTeam: String(raw.assignedTeam ?? snapshot.assignedTeam ?? ''),
    reporterName:
      typeof raw.reporterName === 'string' ? raw.reporterName : snapshot.reporterName,
    source: (raw.source as 'citizen' | 'staff' | undefined) ?? snapshot.source,
    deletedAt: firestoreTimestampToIso(raw.deletedAt),
    deletedBy: String(raw.deletedBy ?? raw.deletedByName ?? 'Authorized Staff'),
    deletedById: typeof raw.deletedById === 'string' ? raw.deletedById : undefined,
    deletedByName: typeof raw.deletedByName === 'string' ? raw.deletedByName : undefined,
    deletedByRole: typeof raw.deletedByRole === 'string' ? raw.deletedByRole : undefined,
    deletedByDepartment:
      typeof raw.deletedByDepartment === 'string'
        ? (raw.deletedByDepartment as DepartmentId)
        : undefined,
    deletionReason: typeof raw.deletionReason === 'string' ? raw.deletionReason : '',
    sourceView:
      typeof raw.sourceView === 'string' && raw.sourceView
        ? raw.sourceView
        : 'disaster_incidents_queue',
    snapshot,
  };
}

function notificationToFirestorePayload(
  n: StaffNotification,
  opts: { isCreate?: boolean; alreadyInCloud?: boolean } = {}
): Record<string, unknown> {
  const dept = n.targetDept || n.targetDepartment || n.department || 'DMAD';
  const payload: Record<string, unknown> = {
    id: n.id,
    title: n.title,
    message: n.message,
    targetDept: dept,
    targetDepartment: dept,
    department: dept,
    visibleDepartments: Array.isArray(n.visibleDepartments) ? n.visibleDepartments : null,
    priority: n.priority,
    status: n.status,
    isRead: typeof n.isRead === 'boolean' ? n.isRead : n.status === 'Read',
    category: n.category || 'Disaster incidents',
    municipality: n.municipality || 'All Batangas',
    receiptCode: n.receiptCode || n.trackingCode || null,
    trackingCode: n.trackingCode || n.receiptCode || null,
    incidentId: n.incidentId || null,
    lastUpdate: serverTimestamp(),
  };

  if (opts.isCreate) {
    payload.createdAt = serverTimestamp();
  } else if (!opts.alreadyInCloud) {
    payload.createdAt = toFirestoreTimestamp(n.createdAt || n.timestamp || n.lastUpdate);
  }

  return payload;
}

function firestoreDocToNotification(
  docId: string,
  raw: Record<string, unknown>,
  existing?: StaffNotification
): StaffNotification {
  const createdAt = firestoreTimestampToIso(
    raw.createdAt,
    existing?.createdAt || existing?.timestamp
  );
  const lastUpdate = firestoreTimestampToIso(
    raw.lastUpdate ?? raw.timestamp ?? raw.createdAt,
    existing?.lastUpdate || createdAt
  );
  const dept = String(
    raw.targetDept ??
      raw.targetDepartment ??
      raw.department ??
      existing?.targetDepartment ??
      'DMAD'
  ) as NotificationTargetDepartment;

  return normalizeNotificationRecord({
    id: docId,
    title: String(raw.title ?? existing?.title ?? 'Staff Alert'),
    message: String(raw.message ?? existing?.message ?? ''),
    priority: (raw.priority ?? existing?.priority ?? 'Moderate') as StaffNotification['priority'],
    status: (raw.status ?? (raw.isRead ? 'Read' : 'Unread')) as StaffNotification['status'],
    isRead:
      typeof raw.isRead === 'boolean'
        ? raw.isRead
        : (raw.status ?? existing?.status ?? 'Unread') === 'Read',
    category: String(raw.category ?? existing?.category ?? 'Disaster incidents'),
    municipality: (raw.municipality ?? existing?.municipality ?? 'All Batangas') as
      | Municipality
      | 'All Batangas',
    targetDepartment: dept,
    targetDept: dept,
    department: dept,
    visibleDepartments: Array.isArray(raw.visibleDepartments)
      ? (raw.visibleDepartments as DepartmentId[])
      : existing?.visibleDepartments,
    trackingCode:
      typeof raw.trackingCode === 'string'
        ? raw.trackingCode
        : typeof raw.receiptCode === 'string'
        ? raw.receiptCode
        : existing?.trackingCode,
    receiptCode:
      typeof raw.receiptCode === 'string'
        ? raw.receiptCode
        : typeof raw.trackingCode === 'string'
        ? raw.trackingCode
        : existing?.receiptCode,
    incidentId:
      typeof raw.incidentId === 'string' ? raw.incidentId : existing?.incidentId,
    createdAt,
    timestamp: lastUpdate,
    lastUpdate,
  });
}

function shelterToFirestorePayload(c: EvacuationCenter): Record<string, unknown> {
  return {
    id: c.id,
    centerName: c.centerName,
    municipality: c.municipality,
    linkedAffectedAreaId: c.linkedAffectedAreaId || '',
    address: c.address || '',
    capacity: Number(c.capacity ?? 0),
    checkedIn: Number(c.checkedIn ?? 0),
    status: c.status,
    archetype: c.archetype || 'civic-complex',
    terrain: c.terrain || 'inland',
    roofColor: c.roofColor || '#334155',
    accentColor: c.accentColor || '#F59E0B',
    facilities: c.facilities || '',
    contactPhone: c.contactPhone || '',
    verifiedByStaff: Boolean(c.verifiedByStaff),
    lat: Number(c.lat ?? 14.045),
    lng: Number(c.lng ?? 121.158),
    photoUrl: c.photoUrl || null,
    updatedAt: serverTimestamp(),
  };
}

function firestoreDocToShelter(
  docId: string,
  raw: Record<string, unknown>,
  existing?: EvacuationCenter
): EvacuationCenter {
  return {
    id: docId,
    centerName: String(raw.centerName ?? existing?.centerName ?? 'Evacuation Center'),
    municipality: (raw.municipality ?? existing?.municipality ?? 'Malvar') as Municipality,
    linkedAffectedAreaId: String(
      raw.linkedAffectedAreaId ?? existing?.linkedAffectedAreaId ?? ''
    ),
    address: String(raw.address ?? existing?.address ?? ''),
    capacity: Number(raw.capacity ?? existing?.capacity ?? 150),
    checkedIn: Number(raw.checkedIn ?? existing?.checkedIn ?? 0),
    status: (raw.status ?? existing?.status ?? 'Open') as EvacuationCenter['status'],
    archetype: (raw.archetype ?? existing?.archetype ?? 'civic-complex') as ShelterArchetype,
    terrain: (raw.terrain ?? existing?.terrain ?? 'inland') as EvacuationCenter['terrain'],
    roofColor: (raw.roofColor as string | undefined) ?? existing?.roofColor,
    accentColor: (raw.accentColor as string | undefined) ?? existing?.accentColor,
    facilities: String(raw.facilities ?? existing?.facilities ?? ''),
    contactPhone: String(raw.contactPhone ?? existing?.contactPhone ?? ''),
    verifiedByStaff:
      typeof raw.verifiedByStaff === 'boolean'
        ? raw.verifiedByStaff
        : existing?.verifiedByStaff ?? true,
    lat: Number(raw.lat ?? existing?.lat ?? 14.045),
    lng: Number(raw.lng ?? existing?.lng ?? 121.158),
    photoUrl:
      typeof raw.photoUrl === 'string'
        ? raw.photoUrl
        : raw.photoUrl === null
        ? undefined
        : existing?.photoUrl,
    customPhotos: sanitizeCustomPhotosMap(raw.customPhotos) ?? existing?.customPhotos,
    updatedAt: firestoreTimestampToIso(raw.updatedAt, existing?.updatedAt),
  };
}

function advisoryToFirestorePayload(
  a: PublicAlert,
  opts: { alreadyInCloud?: boolean } = {}
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: a.id,
    alertTitle: a.alertTitle,
    areaId: a.areaId || '',
    areaName: a.areaName || '',
    municipality: a.municipality,
    alertLevel: a.alertLevel,
    alertType: a.alertType,
    publicMessage: a.publicMessage || '',
    guidance: a.guidance || '',
    publishToPublicDashboard: Boolean(a.publishToPublicDashboard),
    approvalStatus: a.approvalStatus || 'Pending Head Review',
    updatedAt: serverTimestamp(),
  };
  if (!opts.alreadyInCloud) {
    payload.createdAt = toFirestoreTimestamp(a.createdAt);
  }
  return payload;
}

function firestoreDocToAdvisory(
  docId: string,
  raw: Record<string, unknown>,
  existing?: PublicAlert
): PublicAlert {
  const createdAt = firestoreTimestampToIso(raw.createdAt, existing?.createdAt);
  const updatedAt = firestoreTimestampToIso(raw.updatedAt, existing?.updatedAt || createdAt);
  return {
    id: docId,
    alertTitle: String(raw.alertTitle ?? existing?.alertTitle ?? 'Official Advisory'),
    areaId: String(raw.areaId ?? existing?.areaId ?? ''),
    areaName: String(raw.areaName ?? existing?.areaName ?? ''),
    municipality: (raw.municipality ?? existing?.municipality ?? 'Malvar') as Municipality,
    alertLevel: (raw.alertLevel ?? existing?.alertLevel ?? 'Watch') as AlertLevel,
    alertType: (raw.alertType ?? existing?.alertType ?? 'Flood') as PublicAlert['alertType'],
    publicMessage: String(raw.publicMessage ?? existing?.publicMessage ?? ''),
    guidance: String(raw.guidance ?? existing?.guidance ?? ''),
    publishToPublicDashboard:
      typeof raw.publishToPublicDashboard === 'boolean'
        ? raw.publishToPublicDashboard
        : existing?.publishToPublicDashboard ?? true,
    approvalStatus:
      (raw.approvalStatus as PublicAlert['approvalStatus']) ??
      existing?.approvalStatus ??
      'Approved',
    createdAt,
    updatedAt,
  };
}

function readUnifiedIncidentsFromStorage(): DisasterIncident[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      window.localStorage.getItem(UNIFIED_INCIDENTS_KEY) ??
      window.localStorage.getItem(LEGACY_SHARED_INCIDENTS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const normalized = parsed.map((inc) =>
      normalizeIncidentRecord(inc as Partial<DisasterIncident>)
    );
    return filterActiveIncidents(normalized);
  } catch {
    return null;
  }
}

function writeUnifiedIncidentsToStorage(incidents: DisasterIncident[]): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized = filterActiveIncidents(
      incidents.map((inc) => normalizeIncidentRecord(inc))
    );
    window.localStorage.setItem(UNIFIED_INCIDENTS_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota issues
  }
}

function readUnifiedNotificationsFromStorage(): StaffNotification[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(UNIFIED_NOTIFICATIONS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.map((n) => normalizeNotificationRecord(n as Partial<StaffNotification>));
  } catch {
    return null;
  }
}

function writeUnifiedNotificationsToStorage(notifications: StaffNotification[]): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized = notifications.map((n) => normalizeNotificationRecord(n));
    window.localStorage.setItem(UNIFIED_NOTIFICATIONS_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota issues
  }
}

function prependNotificationsToUnifiedStorage(
  newNotifs: StaffNotification[],
  fallback: StaffNotification[]
): StaffNotification[] {
  const latest = readUnifiedNotificationsFromStorage() ?? fallback.map((n) => normalizeNotificationRecord(n));
  const newIds = new Set(newNotifs.map((n) => n.id));
  const merged = [
    ...newNotifs.map((n) => normalizeNotificationRecord(n)),
    ...latest.filter((n) => !newIds.has(n.id)),
  ];
  writeUnifiedNotificationsToStorage(merged);
  return merged;
}

export type AppMode = 'public' | 'admin' | 'all';

export function getAppMode(): AppMode {
  const raw = String(import.meta.env.VITE_APP_MODE ?? 'all')
    .trim()
    .toLowerCase();
  if (raw === 'public' || raw === 'admin' || raw === 'all') {
    return raw;
  }
  return 'all';
}

export const APP_MODE: AppMode = getAppMode();
export const isPublicApp: boolean = APP_MODE === 'public';
export const isAdminApp: boolean = APP_MODE === 'admin';

export function getStandalonePublicPortalUrl(): string {
  if (typeof window === 'undefined') return '?portal=public';
  const url = new URL(window.location.href);
  url.searchParams.set('portal', 'public');
  return url.toString();
}

function loadGuestOfflineOutbox(): OfflineOutboxItem[] {
  try {
    const raw =
      typeof window !== 'undefined'
        ? window.localStorage.getItem(GUEST_OFFLINE_OUTBOX_KEY)
        : null;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as OfflineOutboxItem[]).map((item) => ({
      ...item,
      status: 'Queued Locally (Waiting for Signal)' as const,
    }));
  } catch {
    return [];
  }
}

function loadStaffOfflineOutbox(): OfflineOutboxItem[] {
  try {
    const raw =
      typeof window !== 'undefined'
        ? window.localStorage.getItem(STAFF_OFFLINE_OUTBOX_KEY)
        : null;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as OfflineOutboxItem[]).map((item) => ({
      ...item,
      status: 'Queued Locally (Waiting for Signal)' as const,
    }));
  } catch {
    return [];
  }
}

function loadOfflineCacheTimestamp(): string | null {
  try {
    const raw =
      typeof window !== 'undefined'
        ? window.localStorage.getItem(OFFLINE_CACHE_KEY)
        : null;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfflineCacheSnapshot>;
    return typeof parsed?.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null;
  } catch {
    return null;
  }
}

export type PublicModuleId =
  | 'overview'
  | 'situation_map'
  | 'community_updates'
  | 'evacuation_centers'
  | 'roadblocks_roads'
  | 'emergency_hotlines'
  | 'advisories'
  | 'track_report'
  | 'register'
  | 'settings';

interface PersistedState {
  isAuthenticated: boolean;
  staffMembers: StaffMember[];
  activeStaffId: string;
  incidents: DisasterIncident[];
  deletedIncidents: DeletedIncidentRecord[];
  floodStations: FloodStation[];
  registrations: RegistrationRequest[];
  households: Household[];
  residents: Resident[];
  evacuees: Evacuee[];
  evacuationCenters: EvacuationCenter[];
  affectedAreas: AffectedArea[];
  roads: RoadCondition[];
  publicAlerts: PublicAlert[];
  communityUpdates: CommunityUpdate[];
  reliefInventory: ReliefItem[];
  incomingSupplies: IncomingSupply[];
  reliefDistributions: ReliefDistribution[];
  hotlines: Hotline[];
  notifications: StaffNotification[];
  activityLogs: ActivityLogEntry[];
  departmentTasks: DepartmentTask[];
  generatedReports: GeneratedReport[];
  departments: DepartmentMeta[];
  executiveRequests: ExecutiveRequest[];
  theme: 'light' | 'dark';
}

function getDefaultState(): PersistedState {
  return {
    isAuthenticated: false,
    staffMembers: INITIAL_STAFF,
    activeStaffId: INITIAL_STAFF[0].id,
    incidents: INITIAL_INCIDENTS,
    deletedIncidents: [],
    floodStations: INITIAL_FLOOD_STATIONS,
    registrations: INITIAL_REGISTRATIONS,
    households: INITIAL_HOUSEHOLDS,
    residents: INITIAL_RESIDENTS,
    evacuees: INITIAL_EVACUEES,
    evacuationCenters: INITIAL_EVACUATION_CENTERS,
    affectedAreas: INITIAL_AFFECTED_AREAS,
    roads: INITIAL_ROADS,
    publicAlerts: INITIAL_PUBLIC_ALERTS,
    communityUpdates: INITIAL_COMMUNITY_UPDATES,
    reliefInventory: INITIAL_RELIEF_INVENTORY,
    incomingSupplies: INITIAL_INCOMING_SUPPLIES,
    reliefDistributions: INITIAL_RELIEF_DISTRIBUTIONS,
    hotlines: INITIAL_HOTLINES,
    notifications: INITIAL_NOTIFICATIONS,
    activityLogs: INITIAL_ACTIVITY_LOGS,
    departmentTasks: INITIAL_DEPARTMENT_TASKS,
    generatedReports: INITIAL_GENERATED_REPORTS,
    departments: DEPARTMENTS,
    executiveRequests: INITIAL_EXECUTIVE_REQUESTS,
    theme: 'light',
  };
}

function mergeHotlinesWithDefaults(savedHotlines: unknown): Hotline[] {
  if (!Array.isArray(savedHotlines) || savedHotlines.length === 0) {
    return INITIAL_HOTLINES;
  }
  const validSaved = (savedHotlines as Hotline[]).filter(
    (h) => h && typeof h.id === 'string' && typeof h.serviceName === 'string'
  );
  if (validSaved.length === 0) return INITIAL_HOTLINES;

  const defaultById = new Map(INITIAL_HOTLINES.map((h) => [h.id, h]));

  const migratedSaved = validSaved.map((h) => {
    const def = defaultById.get(h.id);
    if (
      h.id === 'hot-2' &&
      h.serviceCoverage === 'Batangas City' &&
      h.phoneNumber === '043-723-9350'
    ) {
      return { ...h, serviceCoverage: 'All Batangas' as const };
    }
    if (def && h.updatedAt === '2026-11-20T06:00:00+08:00') {
      return def;
    }
    return h;
  });

  const existingIds = new Set(migratedSaved.map((h) => h.id));
  const missingDefaults = INITIAL_HOTLINES.filter((h) => !existingIds.has(h.id));
  return missingDefaults.length > 0
    ? [...migratedSaved, ...missingDefaults]
    : migratedSaved;
}

function inferNotificationDepartment(
  n: Partial<StaffNotification>
): NotificationTargetDepartment {
  const cat = (n.category || '').toLowerCase();
  const title = (n.title || '').toLowerCase();
  if (cat.includes('exec') || title.includes('executive review')) return 'EXEC';
  if (cat.includes('broadcast') || title.includes('weather advisory')) return 'ORG-WIDE';
  if (
    cat.includes('flood') ||
    cat.includes('incident') ||
    cat.includes('road') ||
    cat.includes('affected')
  ) {
    return 'DMAD';
  }
  if (
    cat.includes('evac') ||
    cat.includes('relief') ||
    cat.includes('inventory') ||
    cat.includes('supply')
  ) {
    return 'EORMD';
  }
  if (
    cat.includes('registration') ||
    cat.includes('alert') ||
    cat.includes('community') ||
    cat.includes('hotline') ||
    cat.includes('personnel')
  ) {
    return 'CAID';
  }
  return 'ISAD';
}

function loadInitialState(): PersistedState {
  const defaults = getDefaultState();
  const deletedArchiveOnDisk = readDeletedIncidentsFromStorage();
  const deletedIdSet = getEffectiveDeletedIncidentIdSet(
    deletedArchiveOnDisk.map((r) => r.originalIncidentId)
  );
  if (deletedIdSet.size > 0) {
    writeDeletedIncidentIdsToStorage(deletedIdSet);
  }
  const sharedOnDisk = readUnifiedIncidentsFromStorage();
  const notifsOnDisk = readUnifiedNotificationsFromStorage();
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null;
    if (!raw) {
      const cacheRaw =
        typeof window !== 'undefined' ? window.localStorage.getItem(OFFLINE_CACHE_KEY) : null;
      const initialIncidents = filterActiveIncidents(
        (sharedOnDisk ?? defaults.incidents).map((inc) => normalizeIncidentRecord(inc)),
        deletedIdSet
      );
      const initialNotifications = (notifsOnDisk ?? defaults.notifications).map((n) =>
        normalizeNotificationRecord(n)
      );
      if (sharedOnDisk === null) {
        writeUnifiedIncidentsToStorage(initialIncidents);
      }
      if (notifsOnDisk === null) {
        writeUnifiedNotificationsToStorage(initialNotifications);
      }
      if (cacheRaw) {
        const cached = JSON.parse(cacheRaw) as Partial<OfflineCacheSnapshot>;
        const localPhotoMap = readLocalShelterCustomPhotos();
        return {
          ...defaults,
          incidents: initialIncidents,
          deletedIncidents: deletedArchiveOnDisk,
          notifications: initialNotifications,
          evacuationCenters: applyCustomPhotosToCenters(
            Array.isArray(cached.evacuationCenters) && cached.evacuationCenters.length > 0
              ? cached.evacuationCenters
              : defaults.evacuationCenters,
            localPhotoMap
          ),
          publicAlerts: Array.isArray(cached.municipalAdvisories)
            ? cached.municipalAdvisories
            : defaults.publicAlerts,
          affectedAreas: Array.isArray(cached.affectedAreas)
            ? cached.affectedAreas
            : defaults.affectedAreas,
          floodStations: Array.isArray(cached.floodStations)
            ? cached.floodStations
            : defaults.floodStations,
          roads: Array.isArray(cached.roads) ? cached.roads : defaults.roads,
        };
      }
      const localPhotoMap = readLocalShelterCustomPhotos();
      return {
        ...defaults,
        evacuationCenters: applyCustomPhotosToCenters(defaults.evacuationCenters, localPhotoMap),
        incidents: initialIncidents,
        deletedIncidents: deletedArchiveOnDisk,
        notifications: initialNotifications,
      };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      const fallbackIncidents = filterActiveIncidents(
        (sharedOnDisk ?? defaults.incidents).map((inc) => normalizeIncidentRecord(inc)),
        deletedIdSet
      );
      const fallbackNotifs = (notifsOnDisk ?? defaults.notifications).map((n) =>
        normalizeNotificationRecord(n)
      );
      if (sharedOnDisk === null) writeUnifiedIncidentsToStorage(fallbackIncidents);
      if (notifsOnDisk === null) writeUnifiedNotificationsToStorage(fallbackNotifs);
      return {
        ...defaults,
        incidents: fallbackIncidents,
        deletedIncidents: deletedArchiveOnDisk,
        notifications: fallbackNotifs,
      };
    }
    const workspaceDeletedArchive = Array.isArray(parsed.deletedIncidents)
      ? (parsed.deletedIncidents as DeletedIncidentRecord[])
      : [];
    const mergedDeletedMap = new Map<string, DeletedIncidentRecord>();
    [...deletedArchiveOnDisk, ...workspaceDeletedArchive].forEach((r) => {
      if (r && r.id && !mergedDeletedMap.has(r.id)) {
        mergedDeletedMap.set(r.id, r);
        if (r.originalIncidentId) deletedIdSet.add(r.originalIncidentId);
      }
    });
    const mergedDeletedArchive = Array.from(mergedDeletedMap.values()).sort(
      (a, b) => (Date.parse(b.deletedAt) || 0) - (Date.parse(a.deletedAt) || 0)
    );
    if (deletedIdSet.size > 0) {
      writeDeletedIncidentIdsToStorage(deletedIdSet);
    }
    if (mergedDeletedArchive.length > 0 && deletedArchiveOnDisk.length === 0) {
      writeDeletedIncidentsToStorage(mergedDeletedArchive);
    }

    const workspaceIncidents = (
      Array.isArray(parsed.incidents) ? parsed.incidents : defaults.incidents
    ).map((inc: Partial<DisasterIncident>) => normalizeIncidentRecord(inc));
    const resolvedIncidents = filterActiveIncidents(
      sharedOnDisk ?? workspaceIncidents,
      deletedIdSet
    );
    if (sharedOnDisk === null) {
      writeUnifiedIncidentsToStorage(resolvedIncidents);
    }
    const workspaceNotifications = (
      Array.isArray(parsed.notifications) ? parsed.notifications : defaults.notifications
    ).map((n: Partial<StaffNotification>) => normalizeNotificationRecord(n));
    const resolvedNotifications = notifsOnDisk ?? workspaceNotifications;
    if (notifsOnDisk === null) {
      writeUnifiedNotificationsToStorage(resolvedNotifications);
    }
    const merged: PersistedState = {
      ...defaults,
      ...parsed,
      incidents: resolvedIncidents,
      deletedIncidents: mergedDeletedArchive,
      notifications: resolvedNotifications,
      floodStations: Array.isArray(parsed.floodStations) ? parsed.floodStations : defaults.floodStations,
      registrations: Array.isArray(parsed.registrations) ? parsed.registrations : defaults.registrations,
      households: Array.isArray(parsed.households) ? parsed.households : defaults.households,
      residents: Array.isArray(parsed.residents) ? parsed.residents : defaults.residents,
      evacuees: Array.isArray(parsed.evacuees) ? parsed.evacuees : defaults.evacuees,
      evacuationCenters: (() => {
        const defaultById = new Map(INITIAL_EVACUATION_CENTERS.map((c) => [c.id, c]));
        const normalizeArchetype = (
          val: string | undefined,
          fallback?: ShelterArchetype
        ): ShelterArchetype => {
          if (
            val === 'covered-court' ||
            val === 'sports-coliseum' ||
            val === 'civic-complex' ||
            val === 'school-campus' ||
            val === 'waterfront-elevated'
          ) {
            return val;
          }
          if (val === 'Covered Court') return 'covered-court';
          if (val === 'School Wing') return 'school-campus';
          if (val === 'Riverside/Coastal Shelter') return 'waterfront-elevated';
          if (val === 'Civic Complex') return 'civic-complex';
          return fallback || 'civic-complex';
        };
        if (!Array.isArray(parsed.evacuationCenters) || parsed.evacuationCenters.length === 0) {
          return defaults.evacuationCenters;
        }
        const migratedExisting: EvacuationCenter[] = (parsed.evacuationCenters as EvacuationCenter[]).map((c) => {
          const def = defaultById.get(c.id);
          const nextArchetype = normalizeArchetype(c.archetype as string | undefined, def?.archetype);
          if (c.id === 'ec-2') {
            return {
              ...c,
              municipality: 'Mataasnakahoy',
              address: def?.address || '107 V. Templo St., Brgy. Dos, Mataasnakahoy, Batangas',
              archetype: def?.archetype || nextArchetype,
              terrain: c.terrain || def?.terrain,
              roofColor: c.roofColor || def?.roofColor,
              accentColor: c.accentColor || def?.accentColor,
            };
          }
          return {
            ...c,
            archetype: def?.archetype || nextArchetype,
            terrain: c.terrain || def?.terrain,
            roofColor: c.roofColor || def?.roofColor,
            accentColor: c.accentColor || def?.accentColor,
          };
        });
        const existingIds = new Set(migratedExisting.map((c) => c.id));
        const missingDefaults = INITIAL_EVACUATION_CENTERS.filter((c) => !existingIds.has(c.id));
        const localPhotoMap = readLocalShelterCustomPhotos();
        return applyCustomPhotosToCenters([...migratedExisting, ...missingDefaults], localPhotoMap);
      })(),
      affectedAreas: Array.isArray(parsed.affectedAreas) ? parsed.affectedAreas : defaults.affectedAreas,
      roads: Array.isArray(parsed.roads) ? parsed.roads : defaults.roads,
      publicAlerts: Array.isArray(parsed.publicAlerts) ? parsed.publicAlerts : defaults.publicAlerts,
      communityUpdates: Array.isArray(parsed.communityUpdates) ? parsed.communityUpdates : defaults.communityUpdates,
      reliefInventory: Array.isArray(parsed.reliefInventory) ? parsed.reliefInventory : defaults.reliefInventory,
      incomingSupplies: Array.isArray(parsed.incomingSupplies) ? parsed.incomingSupplies : defaults.incomingSupplies,
      reliefDistributions: Array.isArray(parsed.reliefDistributions) ? parsed.reliefDistributions : defaults.reliefDistributions,
      hotlines: mergeHotlinesWithDefaults(parsed.hotlines),
      activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : defaults.activityLogs,
      departments:
        Array.isArray(parsed.departments) && parsed.departments.length > 0
          ? parsed.departments
          : defaults.departments,
      executiveRequests:
        Array.isArray(parsed.executiveRequests) && parsed.executiveRequests.length > 0
          ? parsed.executiveRequests
          : defaults.executiveRequests,
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
    };

    // Migrate legacy pre-5-division staff records seamlessly to the 5-division roster
    const cachedStaff: StaffMember[] = Array.isArray(parsed.staffMembers) ? parsed.staffMembers : [];
    const hasValidDivisions =
      cachedStaff.length > 0 &&
      cachedStaff.every(
        (s) =>
          s &&
          typeof s.id === 'string' &&
          typeof s.fullName === 'string' &&
          typeof s.username === 'string' &&
          s.department &&
          (s.role === 'Executive Director' ||
            s.role === 'Department Head' ||
            s.role === 'Department Staff')
      );

    if (!hasValidDivisions) {
      merged.staffMembers = INITIAL_STAFF;
      merged.activeStaffId = INITIAL_STAFF[0].id;
      merged.isAuthenticated = false;
    } else {
      merged.staffMembers = cachedStaff.map((s) => ({
        ...s,
        password: s.password || 'resilink123',
      }));
    }

    if (!Array.isArray(parsed.departmentTasks) || parsed.departmentTasks.length === 0) {
      merged.departmentTasks = INITIAL_DEPARTMENT_TASKS;
    } else {
      merged.departmentTasks = (parsed.departmentTasks as DepartmentTask[]).map((t) => ({
        ...t,
        status: t.status === 'Completed' ? 'Verified & Completed' : t.status,
      }));
    }
    if (!Array.isArray(parsed.generatedReports) || parsed.generatedReports.length === 0) {
      merged.generatedReports = INITIAL_GENERATED_REPORTS;
    }
    // Never auto-authenticate into a cached staff session on initial load
    merged.isAuthenticated = false;
    return merged;
  } catch {
    return defaults;
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function formatShortDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-PH', {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

export function generateTrackingCode(): string {
  const hex = () => Math.floor(1000 + Math.random() * 9000).toString(16).toUpperCase().padStart(4, '0');
  return `RSL-2026-${hex()}-${hex()}`;
}

interface ActionResult {
  ok: boolean;
  error?: string;
  id?: string;
  trackingCode?: string;
  queuedOffline?: boolean;
}

interface ResilinkContextValue {
  state: PersistedState;
  activeUser: StaffMember;
  activeModule: ModuleId;
  setActiveModule: (m: ModuleId) => void;
  canGoBack: boolean;
  goBackModule: () => void;
  appMode: AppMode;
  publicPreviewMode: boolean;
  setPublicPreviewMode: (v: boolean) => void;
  isPublicPortal: boolean;
  activePublicModule: PublicModuleId;
  setActivePublicModule: (m: PublicModuleId) => void;
  canGoBackPublic: boolean;
  goBackPublicModule: () => void;
  focusedMapLocation: { lat: number; lng: number; title?: string } | null;
  setFocusedMapLocation: (loc: { lat: number; lng: number; title?: string } | null) => void;
  focusedIncidentTarget: { id?: string; trackingCode?: string } | null;
  setFocusedIncidentTarget: (target: { id?: string; trackingCode?: string } | null) => void;
  showWelcomeOverlay: boolean;
  triggerWelcomeAnimation: () => void;
  dismissWelcomeOverlay: () => void;
  toastMessage: { text: string; tone: 'success' | 'error' | 'info' } | null;
  showToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
  setTheme: (theme: 'light' | 'dark') => void;

  // PWA Offline Access & Store-and-Forward Sync (Automatic via navigator.onLine)
  browserOnline: boolean;
  isOffline: boolean;
  lastSyncedAt: string;
  offlineOutbox: OfflineOutboxItem[];
  flushOfflineOutbox: () => void;
  removeOutboxItem: (id: string) => void;

  loginWithCredentials: (identifier: string, password: string) => ActionResult;
  logout: () => void;
  switchActiveStaff: (staffId: string) => void;
  resetDemoData: () => void;
  recordAudit: (
    entry: Omit<ActivityLogEntry, 'id' | 'timestamp' | 'actorName' | 'actorRole'>
  ) => void;

  // Incidents
  saveIncident: (item: Partial<DisasterIncident>, isPublicCitizen?: boolean) => ActionResult;
  deleteIncident: (
    id: string,
    options?: { deletionReason?: string; sourceView?: string }
  ) => void;

  // Flood stations
  saveFloodStation: (item: Partial<FloodStation>) => ActionResult;
  deleteFloodStation: (id: string) => void;

  // Registrations
  saveRegistration: (
    item: Partial<RegistrationRequest>,
    existingHouseholdId?: string,
    isPublicCitizen?: boolean
  ) => ActionResult;
  deleteRegistration: (id: string) => void;

  // Households
  saveHousehold: (item: Partial<Household>) => ActionResult;
  deleteHousehold: (id: string) => void;

  // Residents
  saveResident: (item: Partial<Resident>) => ActionResult;
  deleteResident: (id: string) => void;

  // Evacuees
  saveEvacuee: (item: Partial<Evacuee>) => ActionResult;
  deleteEvacuee: (id: string) => void;

  // Evacuation centers
  saveEvacuationCenter: (item: Partial<EvacuationCenter>) => ActionResult;
  deleteEvacuationCenter: (id: string) => void;
  updateShelterCustomPhoto: (
    shelterId: string,
    slot: ShelterPhotoSlot,
    photoUrl: string | null
  ) => Promise<ActionResult>;

  // Affected areas
  saveAffectedArea: (item: Partial<AffectedArea>) => ActionResult;
  deleteAffectedArea: (id: string) => void;

  // Roads
  saveRoad: (item: Partial<RoadCondition>, isPublicCitizen?: boolean) => ActionResult;
  deleteRoad: (id: string) => void;

  // Public alerts
  savePublicAlert: (item: Partial<PublicAlert>) => ActionResult;
  deletePublicAlert: (id: string) => void;

  // Community updates
  saveCommunityUpdate: (item: Partial<CommunityUpdate>) => ActionResult;
  deleteCommunityUpdate: (id: string) => void;

  // Relief inventory
  saveReliefItem: (item: Partial<ReliefItem>) => ActionResult;
  deleteReliefItem: (id: string) => void;

  // Incoming supplies
  saveIncomingSupply: (item: Partial<IncomingSupply>) => ActionResult;
  deleteIncomingSupply: (id: string) => void;

  // Relief distribution
  saveReliefDistribution: (item: Partial<ReliefDistribution>) => ActionResult;
  deleteReliefDistribution: (id: string) => void;

  // Hotlines
  saveHotline: (item: Partial<Hotline>) => ActionResult;
  deleteHotline: (id: string) => void;

  // Notifications
  saveNotification: (item: Partial<StaffNotification>) => ActionResult;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: (targetDeptFilter?: string) => void;
  deleteNotification: (id: string) => void;

  // Staff RBAC & HR
  saveStaffMember: (item: Partial<StaffMember>) => ActionResult;
  deleteStaffMember: (id: string) => void;

  // 5-Division Approval Workflows
  verifyIncident: (id: string) => void;
  approveIncidentIntake: (id: string) => void;
  rejectIncidentIntake: (id: string, reason: string) => void;
  signOffIncidentExecutive: (id: string) => void;
  approvePublicAlert: (id: string) => void;
  approveCommunityUpdate: (id: string) => void;
  approveReliefDistribution: (id: string, dispatchNow?: boolean) => ActionResult;

  // Department Tasks
  saveDepartmentTask: (item: Partial<DepartmentTask>) => ActionResult;
  updateDepartmentTaskStatus: (id: string, status: 'Pending' | 'In Progress') => void;
  submitTaskForVerification: (
    id: string,
    payload: {
      verificationNotes: string;
      linkedRecordId?: string;
      linkedRecordLabel?: string;
      proofAttachmentName?: string;
      proofAttachmentUrl?: string;
    }
  ) => void;
  verifyAndCompleteTask: (id: string) => void;
  returnTaskForCorrection: (id: string, reason: string) => void;
  deleteDepartmentTask: (id: string) => void;

  // Organizational Reports
  generateReportRecord: (
    reportType: GeneratedReport['reportType'],
    title: string,
    summary: string,
    rowCount: number
  ) => ActionResult;
  approveGeneratedReport: (id: string) => void;
  rejectGeneratedReport: (id: string) => void;

  // Organizational Department Management (Executive Director)
  saveDepartment: (dept: Partial<DepartmentMeta> & { headStaffId?: string }) => ActionResult;
  assignDepartmentHead: (departmentId: DepartmentId, staffId: string) => ActionResult;

  // Executive Approval Center & Escalation
  submitExecutiveRequest: (req: Partial<ExecutiveRequest>) => ActionResult;
  reviewExecutiveRequest: (
    id: string,
    decision: 'Approved' | 'Rejected' | 'Returned for Revision',
    notes?: string
  ) => ActionResult;
  resubmitExecutiveRequest: (
    id: string,
    updates: {
      description?: string;
      reasonForApproval?: string;
      departmentHeadRecommendation?: string;
    }
  ) => ActionResult;

  // Personal Account & Security Management (All Users)
  updateOwnProfile: (updates: {
    fullName: string;
    email: string;
    contactPhone?: string;
    positionTitle?: string;
    shiftSchedule?: string;
    deploymentStatus?: StaffMember['deploymentStatus'];
  }) => ActionResult;
  changeOwnPassword: (currentPassword: string, newPassword: string) => ActionResult;
  updateOwnSecurityPrefs: (prefs: Partial<StaffSecurityPrefs>) => ActionResult;
}

const ResilinkContext = createContext<ResilinkContextValue | null>(null);

function readWorkspaceFromStorage(): Partial<PersistedState> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as Partial<PersistedState>;
  } catch {
    return null;
  }
}

function writeWorkspaceToStorage(nextState: PersistedState, preserveAuthFromDisk: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const diskIncidents = readUnifiedIncidentsFromStorage();
    const diskNotifs = readUnifiedNotificationsFromStorage();
    const diskDeleted = readDeletedIncidentsFromStorage();
    const deletedIds = getEffectiveDeletedIncidentIdSet(
      diskDeleted.map((r) => r.originalIncidentId)
    );
    let payloadToSave: PersistedState = {
      ...nextState,
      isAuthenticated: false,
      incidents: filterActiveIncidents(diskIncidents ?? nextState.incidents, deletedIds),
      deletedIncidents:
        diskDeleted.length > 0 ? diskDeleted : nextState.deletedIncidents,
      notifications: diskNotifs ?? nextState.notifications,
    };
    if (preserveAuthFromDisk) {
      const disk = readWorkspaceFromStorage();
      if (disk) {
        payloadToSave = {
          ...payloadToSave,
          isAuthenticated: false,
          activeStaffId:
            typeof disk.activeStaffId === 'string' && disk.activeStaffId
              ? disk.activeStaffId
              : nextState.activeStaffId,
        };
      }
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payloadToSave));
  } catch {
    // Ignore storage quota issues
  }
}

export const ResilinkProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setRawState] = useState<PersistedState>(() => loadInitialState());
  const stateRef = useRef<PersistedState>(state);
  stateRef.current = state;
  const tabIdRef = useRef<string>(
    `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  );
  const localMutationVersionRef = useRef<number>(0);
  const lastPersistedVersionRef = useRef<number>(0);
  const syncChannelRef = useRef<BroadcastChannel | null>(null);

  const setState: React.Dispatch<React.SetStateAction<PersistedState>> = (action) => {
    localMutationVersionRef.current += 1;
    setRawState(action);
  };

  const broadcastSync = (reason: string, extra?: Record<string, unknown>) => {
    const message = {
      type: reason,
      senderId: tabIdRef.current,
      timestamp: Date.now(),
      ...extra,
    };
    try {
      if (syncChannelRef.current) {
        syncChannelRef.current.postMessage(message);
      } else if (typeof BroadcastChannel !== 'undefined') {
        const tempChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        tempChannel.postMessage(message);
        tempChannel.close();
      }
    } catch {
      // Ignore BroadcastChannel errors
    }
  };

  const [activeModule, setActiveModuleState] = useState<ModuleId>('overview');
  const [moduleHistory, setModuleHistory] = useState<ModuleId[]>([]);
  const [publicPreviewModeState, setPublicPreviewModeState] = useState(false);
  const publicPreviewMode = isAdminApp ? false : isPublicApp ? true : publicPreviewModeState;
  const setPublicPreviewMode = (v: boolean) => {
    if (isAdminApp || isPublicApp) {
      setPublicPreviewModeState(isPublicApp);
      return;
    }
    setPublicPreviewModeState(v);
  };
  const isPublicPortal = useMemo(() => {
    if (isPublicApp) return true;
    if (isAdminApp) return false;
    return (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('portal') === 'public'
    );
  }, []);

  const setActiveModule = (nextModule: ModuleId) => {
    setActiveModuleState((current) => {
      if (current !== nextModule) {
        setModuleHistory((hist) => [...hist.slice(-24), current]);
      }
      return nextModule;
    });
  };

  const canGoBack = moduleHistory.length > 0 || activeModule !== 'overview';

  const goBackModule = () => {
    setModuleHistory((hist) => {
      if (hist.length === 0) {
        setActiveModuleState('overview');
        return [];
      }
      const prev = hist[hist.length - 1];
      setActiveModuleState(prev);
      return hist.slice(0, -1);
    });
  };
  const [activePublicModule, setActivePublicModuleState] = useState<PublicModuleId>('overview');
  const [publicHistory, setPublicHistory] = useState<PublicModuleId[]>([]);

  const setActivePublicModule = (nextModule: PublicModuleId) => {
    setActivePublicModuleState((current) => {
      if (current !== nextModule) {
        setPublicHistory((hist) => [...hist.slice(-24), current]);
      }
      return nextModule;
    });
  };

  const canGoBackPublic = publicHistory.length > 0 || activePublicModule !== 'overview';

  const goBackPublicModule = () => {
    setPublicHistory((hist) => {
      if (hist.length === 0) {
        setActivePublicModuleState('overview');
        return [];
      }
      const prev = hist[hist.length - 1];
      setActivePublicModuleState(prev);
      return hist.slice(0, -1);
    });
  };
  const [focusedMapLocation, setFocusedMapLocation] = useState<{
    lat: number;
    lng: number;
    title?: string;
  } | null>(null);
  const [focusedIncidentTarget, setFocusedIncidentTarget] = useState<{
    id?: string;
    trackingCode?: string;
  } | null>(null);
  const [showWelcomeOverlay, setShowWelcomeOverlay] = useState(false);
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    tone: 'success' | 'error' | 'info';
  } | null>(null);

  const [browserOnline, setBrowserOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineOutbox, setOfflineOutbox] = useState<OfflineOutboxItem[]>(() =>
    loadGuestOfflineOutbox()
  );
  const offlineOutboxRef = useRef<OfflineOutboxItem[]>(offlineOutbox);
  offlineOutboxRef.current = offlineOutbox;
  const [staffOfflineOutbox, setStaffOfflineOutbox] = useState<OfflineOutboxItem[]>(() =>
    loadStaffOfflineOutbox()
  );
  const staffOfflineOutboxRef = useRef<OfflineOutboxItem[]>(staffOfflineOutbox);
  staffOfflineOutboxRef.current = staffOfflineOutbox;
  const flushingOutboxRef = useRef(false);

  const [lastSyncedAt, setLastSyncedAt] = useState<string>(
    () => loadOfflineCacheTimestamp() || nowIso()
  );
  const isOffline = !browserOnline;

  // Track cloud document IDs & explicit deletions for clean Firestore reconciliation
  const knownCloudIncidentIdsRef = useRef<Set<string>>(new Set());
  const knownCloudNotifIdsRef = useRef<Set<string>>(new Set());
  const knownCloudShelterIdsRef = useRef<Set<string>>(new Set());
  const knownCloudAdvisoryIdsRef = useRef<Set<string>>(new Set());
  const deletedIncidentIdsRef = useRef<Set<string>>(
    getEffectiveDeletedIncidentIdSet(state.deletedIncidents.map((r) => r.originalIncidentId))
  );
  const deletedNotifIdsRef = useRef<Set<string>>(new Set());
  const deletedShelterIdsRef = useRef<Set<string>>(new Set());
  const deletedAdvisoryIdsRef = useRef<Set<string>>(new Set());

  const markIncidentIdDeleted = (id: string) => {
    if (!id) return;
    deletedIncidentIdsRef.current.add(id);
    writeDeletedIncidentIdsToStorage(deletedIncidentIdsRef.current);
  };

  const persistIncidentToFirestore = async (
    inc: DisasterIncident,
    opts: { isCreate?: boolean } = {}
  ) => {
    if (deletedIncidentIdsRef.current.has(inc.id)) return;
    if (!isFirebaseConfigured || !db) return;
    try {
      const alreadyInCloud = knownCloudIncidentIdsRef.current.has(inc.id);
      await setDoc(
        doc(db, 'resilink_incidents', inc.id),
        incidentToFirestorePayload(inc, { ...opts, alreadyInCloud }),
        { merge: true }
      );
      knownCloudIncidentIdsRef.current.add(inc.id);
    } catch (err) {
      console.warn('[RESILINK] Firestore incident write error:', err);
    }
  };

  const persistDeletedIncidentToFirestore = async (record: DeletedIncidentRecord) => {
    if (!isFirebaseConfigured || !db) return;
    try {
      await setDoc(
        doc(db, 'deleted_incidents', record.id),
        deletedIncidentToFirestorePayload(record),
        { merge: true }
      );
    } catch (err) {
      console.warn('[RESILINK] Firestore deleted_incidents archive write error:', err);
    }
  };

  const deleteIncidentFromFirestore = async (id: string) => {
    markIncidentIdDeleted(id);
    if (!isFirebaseConfigured || !db) return;
    try {
      await deleteDoc(doc(db, 'resilink_incidents', id));
      knownCloudIncidentIdsRef.current.delete(id);
    } catch (err) {
      console.warn('[RESILINK] Firestore incident delete error:', err);
    }
  };

  const persistNotificationToFirestore = async (
    n: StaffNotification,
    opts: { isCreate?: boolean } = {}
  ) => {
    if (!isFirebaseConfigured || !db) return;
    try {
      const alreadyInCloud = knownCloudNotifIdsRef.current.has(n.id);
      await setDoc(
        doc(db, 'resilink_notifications', n.id),
        notificationToFirestorePayload(n, { ...opts, alreadyInCloud }),
        { merge: true }
      );
      knownCloudNotifIdsRef.current.add(n.id);
    } catch (err) {
      console.warn('[RESILINK] Firestore notification write error:', err);
    }
  };

  const deleteNotificationFromFirestore = async (id: string) => {
    deletedNotifIdsRef.current.add(id);
    if (!isFirebaseConfigured || !db) return;
    try {
      await deleteDoc(doc(db, 'resilink_notifications', id));
      knownCloudNotifIdsRef.current.delete(id);
    } catch (err) {
      console.warn('[RESILINK] Firestore notification delete error:', err);
    }
  };

  const persistShelterToFirestore = async (center: EvacuationCenter) => {
    if (!isFirebaseConfigured || !db) return;
    try {
      await setDoc(
        doc(db, 'resilink_shelters', center.id),
        shelterToFirestorePayload(center),
        { merge: true }
      );
      knownCloudShelterIdsRef.current.add(center.id);
    } catch (err) {
      console.warn('[RESILINK] Firestore shelter write error:', err);
    }
  };

  const deleteShelterFromFirestore = async (id: string) => {
    deletedShelterIdsRef.current.add(id);
    if (!isFirebaseConfigured || !db) return;
    try {
      await deleteDoc(doc(db, 'resilink_shelters', id));
      knownCloudShelterIdsRef.current.delete(id);
    } catch (err) {
      console.warn('[RESILINK] Firestore shelter delete error:', err);
    }
  };

  const persistAdvisoryToFirestore = async (alert: PublicAlert) => {
    if (!isFirebaseConfigured || !db) return;
    try {
      const alreadyInCloud = knownCloudAdvisoryIdsRef.current.has(alert.id);
      await setDoc(
        doc(db, 'resilink_advisories', alert.id),
        advisoryToFirestorePayload(alert, { alreadyInCloud }),
        { merge: true }
      );
      knownCloudAdvisoryIdsRef.current.add(alert.id);
    } catch (err) {
      console.warn('[RESILINK] Firestore advisory write error:', err);
    }
  };

  const deleteAdvisoryFromFirestore = async (id: string) => {
    deletedAdvisoryIdsRef.current.add(id);
    if (!isFirebaseConfigured || !db) return;
    try {
      await deleteDoc(doc(db, 'resilink_advisories', id));
      knownCloudAdvisoryIdsRef.current.delete(id);
    } catch (err) {
      console.warn('[RESILINK] Firestore advisory delete error:', err);
    }
  };

  useEffect(() => {
    const handleOnline = () => {
      setBrowserOnline(true);
    };
    const handleOffline = () => setBrowserOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Live Real-Time Firestore Cloud Subscriptions (onSnapshot)
  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    const firestore = db;

    const unsubIncidents = onSnapshot(
      collection(firestore, 'resilink_incidents'),
      (snapshot) => {
        const deletedIds = getEffectiveDeletedIncidentIdSet(deletedIncidentIdsRef.current);
        deletedIds.forEach((id) => deletedIncidentIdsRef.current.add(id));

        const prevKnown = knownCloudIncidentIdsRef.current;
        const nextKnown = new Set<string>();
        const prevById = new Map(stateRef.current.incidents.map((i) => [i.id, i]));
        const cloudIncidents: DisasterIncident[] = [];

        snapshot.docs.forEach((docSnap) => {
          const rawData = docSnap.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>;
          if (
            deletedIds.has(docSnap.id) ||
            rawData.deleted === true ||
            typeof rawData.deletedAt === 'string'
          ) {
            markIncidentIdDeleted(docSnap.id);
            return;
          }
          nextKnown.add(docSnap.id);
          cloudIncidents.push(
            firestoreDocToIncident(docSnap.id, rawData, prevById.get(docSnap.id))
          );
        });

        const removedIds = new Set<string>();
        prevKnown.forEach((id) => {
          if (!nextKnown.has(id)) {
            removedIds.add(id);
          }
        });
        knownCloudIncidentIdsRef.current = nextKnown;

        const cloudCodes = new Set(
          cloudIncidents.map((c) => c.trackingCode.toLowerCase()).filter(Boolean)
        );

        setRawState((prev) => {
          const retainedLocal = prev.incidents.filter(
            (inc) =>
              !nextKnown.has(inc.id) &&
              !removedIds.has(inc.id) &&
              !deletedIds.has(inc.id) &&
              (!inc.trackingCode || !cloudCodes.has(inc.trackingCode.toLowerCase()))
          );
          const merged = filterActiveIncidents(
            [...cloudIncidents, ...retainedLocal],
            deletedIds
          ).sort((a, b) => {
            const ta = Date.parse(a.createdAt || a.updatedAt || '');
            const tb = Date.parse(b.createdAt || b.updatedAt || '');
            const safeA = Number.isNaN(ta) ? Date.now() : ta;
            const safeB = Number.isNaN(tb) ? Date.now() : tb;
            return safeB - safeA;
          });
          writeUnifiedIncidentsToStorage(merged);
          return { ...prev, incidents: merged };
        });
      },
      (err) => {
        console.warn('[RESILINK] Firestore resilink_incidents listener error:', err);
      }
    );

    const unsubDeletedIncidents = onSnapshot(
      collection(firestore, 'deleted_incidents'),
      (snapshot) => {
        const cloudArchived: DeletedIncidentRecord[] = [];
        const cloudArchiveIds = new Set<string>();

        snapshot.docs.forEach((docSnap) => {
          const rawData = docSnap.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>;
          const parsed = firestoreDocToDeletedIncident(docSnap.id, rawData);
          cloudArchived.push(parsed);
          cloudArchiveIds.add(parsed.id);
          if (parsed.originalIncidentId) {
            deletedIncidentIdsRef.current.add(parsed.originalIncidentId);
          }
        });

        if (cloudArchived.length === 0) return;

        writeDeletedIncidentIdsToStorage(deletedIncidentIdsRef.current);
        const deletedIds = getEffectiveDeletedIncidentIdSet(deletedIncidentIdsRef.current);

        setRawState((prev) => {
          const retainedLocalArchives = prev.deletedIncidents.filter(
            (rec) => !cloudArchiveIds.has(rec.id)
          );
          const mergedArchives = [...cloudArchived, ...retainedLocalArchives].sort(
            (a, b) => (Date.parse(b.deletedAt) || 0) - (Date.parse(a.deletedAt) || 0)
          );
          writeDeletedIncidentsToStorage(mergedArchives);

          const filteredActive = filterActiveIncidents(prev.incidents, deletedIds);
          if (filteredActive.length !== prev.incidents.length) {
            writeUnifiedIncidentsToStorage(filteredActive);
          }
          return {
            ...prev,
            incidents: filteredActive,
            deletedIncidents: mergedArchives,
          };
        });
      },
      (err) => {
        console.warn('[RESILINK] Firestore deleted_incidents listener error:', err);
      }
    );

    const unsubNotifications = onSnapshot(
      collection(firestore, 'resilink_notifications'),
      (snapshot) => {
        const prevKnown = knownCloudNotifIdsRef.current;
        const nextKnown = new Set<string>();
        const prevById = new Map(stateRef.current.notifications.map((n) => [n.id, n]));
        const cloudNotifs: StaffNotification[] = [];

        snapshot.docs.forEach((docSnap) => {
          nextKnown.add(docSnap.id);
          const rawData = docSnap.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>;
          cloudNotifs.push(
            firestoreDocToNotification(docSnap.id, rawData, prevById.get(docSnap.id))
          );
        });

        const removedIds = new Set<string>();
        prevKnown.forEach((id) => {
          if (!nextKnown.has(id)) {
            removedIds.add(id);
          }
        });
        knownCloudNotifIdsRef.current = nextKnown;

        setRawState((prev) => {
          const retainedLocal = prev.notifications.filter(
            (n) =>
              !nextKnown.has(n.id) &&
              !removedIds.has(n.id) &&
              !deletedNotifIdsRef.current.has(n.id)
          );
          const merged = [...cloudNotifs, ...retainedLocal].sort((a, b) => {
            const ta = Date.parse(a.createdAt || a.lastUpdate || a.timestamp || '');
            const tb = Date.parse(b.createdAt || b.lastUpdate || b.timestamp || '');
            const safeA = Number.isNaN(ta) ? Date.now() : ta;
            const safeB = Number.isNaN(tb) ? Date.now() : tb;
            return safeB - safeA;
          });
          writeUnifiedNotificationsToStorage(merged);
          return { ...prev, notifications: merged };
        });
      },
      (err) => {
        console.warn('[RESILINK] Firestore resilink_notifications listener error:', err);
      }
    );

    const unsubShelters = onSnapshot(
      collection(firestore, 'resilink_shelters'),
      (snapshot) => {
        const prevKnown = knownCloudShelterIdsRef.current;
        const nextKnown = new Set<string>();
        const prevById = new Map(stateRef.current.evacuationCenters.map((c) => [c.id, c]));
        const cloudById = new Map<string, EvacuationCenter>();

        snapshot.docs.forEach((docSnap) => {
          nextKnown.add(docSnap.id);
          cloudById.set(
            docSnap.id,
            firestoreDocToShelter(
              docSnap.id,
              docSnap.data() as Record<string, unknown>,
              prevById.get(docSnap.id)
            )
          );
        });

        const removedIds = new Set<string>();
        prevKnown.forEach((id) => {
          if (!nextKnown.has(id)) {
            removedIds.add(id);
          }
        });
        knownCloudShelterIdsRef.current = nextKnown;

        if (cloudById.size === 0 && removedIds.size === 0) return;

        setRawState((prev) => {
          const existingIds = new Set(prev.evacuationCenters.map((c) => c.id));
          const updatedExisting = prev.evacuationCenters
            .filter((c) => !removedIds.has(c.id) && !deletedShelterIdsRef.current.has(c.id))
            .map((c) => {
              const cloud = cloudById.get(c.id);
              if (!cloud) return c;
              return c.customPhotos && !cloud.customPhotos
                ? { ...cloud, customPhotos: c.customPhotos }
                : cloud;
            });
          const brandNewCloud = Array.from(cloudById.values()).filter(
            (c) => !existingIds.has(c.id) && !deletedShelterIdsRef.current.has(c.id)
          );
          return {
            ...prev,
            evacuationCenters: [...brandNewCloud, ...updatedExisting],
          };
        });
      },
      (err) => {
        console.warn('[RESILINK] Firestore resilink_shelters listener error:', err);
      }
    );

    const unsubAgapayShelterPhotos = onSnapshot(
      collection(firestore, 'agapay_shelters'),
      (snapshot) => {
        if (snapshot.empty) return;
        const cloudPhotosById = new Map<string, ShelterCustomPhotos | undefined>();
        snapshot.docs.forEach((docSnap) => {
          const raw = docSnap.data() as Record<string, unknown>;
          cloudPhotosById.set(docSnap.id, sanitizeCustomPhotosMap(raw.customPhotos));
        });
        const localMap = readLocalShelterCustomPhotos();
        let localChanged = false;
        cloudPhotosById.forEach((photos, id) => {
          if (photos) {
            localMap[id] = photos;
            localChanged = true;
          } else if (localMap[id]) {
            delete localMap[id];
            localChanged = true;
          }
        });
        if (localChanged) {
          writeLocalShelterCustomPhotos(localMap);
        }
        setRawState((prev) => ({
          ...prev,
          evacuationCenters: prev.evacuationCenters.map((c) => {
            if (!cloudPhotosById.has(c.id)) return c;
            const nextPhotos = cloudPhotosById.get(c.id);
            return {
              ...c,
              customPhotos: nextPhotos,
            };
          }),
        }));
      },
      (err) => {
        console.warn('[AGAPAY] Firestore agapay_shelters listener error:', err);
      }
    );

    const unsubAdvisories = onSnapshot(
      collection(firestore, 'resilink_advisories'),
      (snapshot) => {
        const prevKnown = knownCloudAdvisoryIdsRef.current;
        const nextKnown = new Set<string>();
        const prevById = new Map(stateRef.current.publicAlerts.map((a) => [a.id, a]));
        const cloudById = new Map<string, PublicAlert>();

        snapshot.docs.forEach((docSnap) => {
          nextKnown.add(docSnap.id);
          cloudById.set(
            docSnap.id,
            firestoreDocToAdvisory(
              docSnap.id,
              docSnap.data() as Record<string, unknown>,
              prevById.get(docSnap.id)
            )
          );
        });

        const removedIds = new Set<string>();
        prevKnown.forEach((id) => {
          if (!nextKnown.has(id)) {
            removedIds.add(id);
          }
        });
        knownCloudAdvisoryIdsRef.current = nextKnown;

        if (cloudById.size === 0 && removedIds.size === 0) return;

        setRawState((prev) => {
          const existingIds = new Set(prev.publicAlerts.map((a) => a.id));
          const updatedExisting = prev.publicAlerts
            .filter((a) => !removedIds.has(a.id) && !deletedAdvisoryIdsRef.current.has(a.id))
            .map((a) => cloudById.get(a.id) ?? a);
          const brandNewCloud = Array.from(cloudById.values()).filter(
            (a) => !existingIds.has(a.id) && !deletedAdvisoryIdsRef.current.has(a.id)
          );
          const merged = [...brandNewCloud, ...updatedExisting].sort((a, b) => {
            const ta = Date.parse(a.updatedAt || a.createdAt || '') || 0;
            const tb = Date.parse(b.updatedAt || b.createdAt || '') || 0;
            return tb - ta;
          });
          return {
            ...prev,
            publicAlerts: merged,
          };
        });
      },
      (err) => {
        console.warn('[RESILINK] Firestore resilink_advisories listener error:', err);
      }
    );

    return () => {
      unsubIncidents();
      unsubDeletedIncidents();
      unsubNotifications();
      unsubShelters();
      unsubAgapayShelterPhotos();
      unsubAdvisories();
    };
  }, []);

  const lastUnifiedSnapshotRef = useRef<{
    incidentsRaw: string | null;
    notificationsRaw: string | null;
  }>({
    incidentsRaw:
      typeof window !== 'undefined' ? window.localStorage.getItem(UNIFIED_INCIDENTS_KEY) : null,
    notificationsRaw:
      typeof window !== 'undefined'
        ? window.localStorage.getItem(UNIFIED_NOTIFICATIONS_KEY)
        : null,
  });

  const syncFromSharedStorage = () => {
    if (typeof window !== 'undefined') {
      lastUnifiedSnapshotRef.current = {
        incidentsRaw: window.localStorage.getItem(UNIFIED_INCIDENTS_KEY),
        notificationsRaw: window.localStorage.getItem(UNIFIED_NOTIFICATIONS_KEY),
      };
    }
    const diskDeletedArchive = readDeletedIncidentsFromStorage();
    const deletedIds = getEffectiveDeletedIncidentIdSet([
      ...deletedIncidentIdsRef.current,
      ...diskDeletedArchive.map((r) => r.originalIncidentId),
    ]);
    deletedIds.forEach((id) => deletedIncidentIdsRef.current.add(id));

    const sharedIncidents = readUnifiedIncidentsFromStorage();
    const sharedNotifications = readUnifiedNotificationsFromStorage();
    const diskWorkspace = readWorkspaceFromStorage();
    if (!sharedIncidents && !sharedNotifications && !diskWorkspace && diskDeletedArchive.length === 0) return;

    setRawState((prev) => {
      const rawNextIncidents =
        sharedIncidents ??
        (Array.isArray(diskWorkspace?.incidents)
          ? diskWorkspace.incidents.map((inc) => normalizeIncidentRecord(inc))
          : prev.incidents);
      const nextIncidents = filterActiveIncidents(rawNextIncidents, deletedIds);

      const mergedDeletedMap = new Map<string, DeletedIncidentRecord>();
      [...diskDeletedArchive, ...prev.deletedIncidents].forEach((r) => {
        if (r && r.id && !mergedDeletedMap.has(r.id)) {
          mergedDeletedMap.set(r.id, r);
        }
      });
      const nextDeletedIncidents = Array.from(mergedDeletedMap.values()).sort(
        (a, b) => (Date.parse(b.deletedAt) || 0) - (Date.parse(a.deletedAt) || 0)
      );

      const nextNotifications =
        sharedNotifications ??
        (Array.isArray(diskWorkspace?.notifications)
          ? diskWorkspace.notifications.map((n) => normalizeNotificationRecord(n))
          : prev.notifications);

      const candidate: PersistedState = {
        ...prev,
        incidents: nextIncidents,
        deletedIncidents: nextDeletedIncidents,
        floodStations: Array.isArray(diskWorkspace?.floodStations)
          ? diskWorkspace.floodStations
          : prev.floodStations,
        registrations: Array.isArray(diskWorkspace?.registrations)
          ? diskWorkspace.registrations
          : prev.registrations,
        households: Array.isArray(diskWorkspace?.households)
          ? diskWorkspace.households
          : prev.households,
        residents: Array.isArray(diskWorkspace?.residents)
          ? diskWorkspace.residents
          : prev.residents,
        evacuees: Array.isArray(diskWorkspace?.evacuees)
          ? diskWorkspace.evacuees
          : prev.evacuees,
        evacuationCenters: applyCustomPhotosToCenters(
          Array.isArray(diskWorkspace?.evacuationCenters) &&
            diskWorkspace.evacuationCenters.length > 0
            ? diskWorkspace.evacuationCenters
            : prev.evacuationCenters,
          readLocalShelterCustomPhotos()
        ),
        affectedAreas: Array.isArray(diskWorkspace?.affectedAreas)
          ? diskWorkspace.affectedAreas
          : prev.affectedAreas,
        roads: Array.isArray(diskWorkspace?.roads) ? diskWorkspace.roads : prev.roads,
        publicAlerts: Array.isArray(diskWorkspace?.publicAlerts)
          ? diskWorkspace.publicAlerts
          : prev.publicAlerts,
        communityUpdates: Array.isArray(diskWorkspace?.communityUpdates)
          ? diskWorkspace.communityUpdates
          : prev.communityUpdates,
        reliefInventory: Array.isArray(diskWorkspace?.reliefInventory)
          ? diskWorkspace.reliefInventory
          : prev.reliefInventory,
        incomingSupplies: Array.isArray(diskWorkspace?.incomingSupplies)
          ? diskWorkspace.incomingSupplies
          : prev.incomingSupplies,
        reliefDistributions: Array.isArray(diskWorkspace?.reliefDistributions)
          ? diskWorkspace.reliefDistributions
          : prev.reliefDistributions,
        hotlines: mergeHotlinesWithDefaults(
          Array.isArray(diskWorkspace?.hotlines) ? diskWorkspace.hotlines : prev.hotlines
        ),
        notifications: nextNotifications,
        activityLogs: Array.isArray(diskWorkspace?.activityLogs)
          ? diskWorkspace.activityLogs
          : prev.activityLogs,
        departmentTasks:
          Array.isArray(diskWorkspace?.departmentTasks) &&
          diskWorkspace.departmentTasks.length > 0
            ? diskWorkspace.departmentTasks
            : prev.departmentTasks,
        generatedReports:
          Array.isArray(diskWorkspace?.generatedReports) &&
          diskWorkspace.generatedReports.length > 0
            ? diskWorkspace.generatedReports
            : prev.generatedReports,
        departments:
          Array.isArray(diskWorkspace?.departments) && diskWorkspace.departments.length > 0
            ? diskWorkspace.departments
            : prev.departments,
        executiveRequests:
          Array.isArray(diskWorkspace?.executiveRequests) &&
          diskWorkspace.executiveRequests.length > 0
            ? diskWorkspace.executiveRequests
            : prev.executiveRequests,
        staffMembers:
          Array.isArray(diskWorkspace?.staffMembers) && diskWorkspace.staffMembers.length > 0
            ? diskWorkspace.staffMembers
            : prev.staffMembers,
      };

      const changed =
        JSON.stringify({
          incidents: prev.incidents,
          deletedIncidents: prev.deletedIncidents,
          notifications: prev.notifications,
          roads: prev.roads,
          floodStations: prev.floodStations,
          affectedAreas: prev.affectedAreas,
          registrations: prev.registrations,
          evacuationCenters: prev.evacuationCenters,
          evacuees: prev.evacuees,
          reliefDistributions: prev.reliefDistributions,
          reliefInventory: prev.reliefInventory,
          publicAlerts: prev.publicAlerts,
          communityUpdates: prev.communityUpdates,
          hotlines: prev.hotlines,
          departmentTasks: prev.departmentTasks,
          generatedReports: prev.generatedReports,
          executiveRequests: prev.executiveRequests,
          activityLogs: prev.activityLogs,
        }) !==
        JSON.stringify({
          incidents: candidate.incidents,
          deletedIncidents: candidate.deletedIncidents,
          notifications: candidate.notifications,
          roads: candidate.roads,
          floodStations: candidate.floodStations,
          affectedAreas: candidate.affectedAreas,
          registrations: candidate.registrations,
          evacuationCenters: candidate.evacuationCenters,
          evacuees: candidate.evacuees,
          reliefDistributions: candidate.reliefDistributions,
          reliefInventory: candidate.reliefInventory,
          publicAlerts: candidate.publicAlerts,
          communityUpdates: candidate.communityUpdates,
          hotlines: candidate.hotlines,
          departmentTasks: candidate.departmentTasks,
          generatedReports: candidate.generatedReports,
          executiveRequests: candidate.executiveRequests,
          activityLogs: candidate.activityLogs,
        });

      return changed ? candidate : prev;
    });
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      syncChannelRef.current = channel;
      channel.onmessage = (event: MessageEvent) => {
        const data = event.data as { senderId?: string } | null;
        if (data?.senderId && data.senderId === tabIdRef.current) return;
        syncFromSharedStorage();
      };
    }

    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === null ||
        e.key === UNIFIED_INCIDENTS_KEY ||
        e.key === UNIFIED_NOTIFICATIONS_KEY ||
        e.key === LEGACY_SHARED_INCIDENTS_KEY ||
        e.key === STORAGE_KEY ||
        e.key === GUEST_OFFLINE_OUTBOX_KEY ||
        e.key === AGAPAY_SHELTER_PHOTOS_KEY ||
        e.key === DELETED_INCIDENTS_KEY ||
        e.key === DELETED_INCIDENT_IDS_KEY
      ) {
        if (e.key === GUEST_OFFLINE_OUTBOX_KEY) {
          setOfflineOutbox(loadGuestOfflineOutbox());
        }
        syncFromSharedStorage();
      }
    };

    const handleFocus = () => {
      syncFromSharedStorage();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncFromSharedStorage();
      }
    };

    const pollTimer = window.setInterval(() => {
      const incRaw = window.localStorage.getItem(UNIFIED_INCIDENTS_KEY);
      const notifRaw = window.localStorage.getItem(UNIFIED_NOTIFICATIONS_KEY);
      if (
        incRaw !== lastUnifiedSnapshotRef.current.incidentsRaw ||
        notifRaw !== lastUnifiedSnapshotRef.current.notificationsRaw
      ) {
        syncFromSharedStorage();
      }
    }, 1000);

    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(pollTimer);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (channel) {
        channel.close();
        if (syncChannelRef.current === channel) {
          syncChannelRef.current = null;
        }
      }
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(GUEST_OFFLINE_OUTBOX_KEY, JSON.stringify(offlineOutbox));
    } catch {
      // Ignore storage quota issues
    }
  }, [offlineOutbox]);

  useEffect(() => {
    try {
      localStorage.setItem(STAFF_OFFLINE_OUTBOX_KEY, JSON.stringify(staffOfflineOutbox));
    } catch {
      // Ignore storage quota issues
    }
  }, [staffOfflineOutbox]);

  useEffect(() => {
    if (lastPersistedVersionRef.current === localMutationVersionRef.current) return;
    lastPersistedVersionRef.current = localMutationVersionRef.current;
    writeWorkspaceToStorage(state, isPublicPortal);
    broadcastSync('WORKSPACE_SYNC');
  }, [state, isPublicPortal]);

  // Keep dedicated local cache for 68+ Batangas shelters, 3D center configs, and advisories synced when online
  useEffect(() => {
    if (isOffline) return;
    const syncedAt = nowIso();
    const snapshot: OfflineCacheSnapshot = {
      lastSyncedAt: syncedAt,
      evacuationCenters: state.evacuationCenters,
      center3DConfigs: state.evacuationCenters.map((c) => ({
        id: c.id,
        centerName: c.centerName,
        municipality: c.municipality,
        archetype: c.archetype,
        terrain: c.terrain,
        roofColor: c.roofColor,
        accentColor: c.accentColor,
      })),
      municipalAdvisories: state.publicAlerts,
      affectedAreas: state.affectedAreas,
      floodStations: state.floodStations,
      roads: state.roads,
    };
    try {
      localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(snapshot));
      setLastSyncedAt(syncedAt);
    } catch {
      // Ignore storage quota issues
    }
  }, [
    isOffline,
    state.evacuationCenters,
    state.publicAlerts,
    state.affectedAreas,
    state.floodStations,
    state.roads,
  ]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.theme]);

  const activeUser = useMemo(() => {
    return (
      state.staffMembers.find((s) => s.id === state.activeStaffId) ||
      state.staffMembers[0] ||
      INITIAL_STAFF[0]
    );
  }, [state.staffMembers, state.activeStaffId]);

  const showToast = (text: string, tone: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage({ text, tone });
    window.setTimeout(() => {
      setToastMessage((prev) => (prev?.text === text ? null : prev));
    }, 3400);
  };

  const triggerWelcomeAnimation = () => {
    setShowWelcomeOverlay(true);
    window.setTimeout(() => {
      setShowWelcomeOverlay(false);
    }, 2200);
  };

  const dismissWelcomeOverlay = () => setShowWelcomeOverlay(false);

  const makeAuditEntry = (
    actor: StaffMember,
    entry: Omit<ActivityLogEntry, 'id' | 'timestamp' | 'actorName' | 'actorRole' | 'department'>
  ): ActivityLogEntry => ({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowIso(),
    actorName: actor.fullName,
    actorRole: actor.role,
    department: actor.department,
    ...entry,
  });

  const recordAudit: ResilinkContextValue['recordAudit'] = (entry) => {
    setState((prev) => {
      const actor =
        prev.staffMembers.find((s) => s.id === prev.activeStaffId) || prev.staffMembers[0];
      return {
        ...prev,
        activityLogs: [makeAuditEntry(actor, entry), ...prev.activityLogs],
      };
    });
  };

  const setTheme = (theme: 'light' | 'dark') => {
    setState((prev) => ({
      ...prev,
      theme,
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Settings',
          action: 'Updated',
          recordTitle: 'Appearance theme',
          summary: `Switched workspace theme to ${theme === 'dark' ? 'Dark mode' : 'Light mode'}.`,
          previousValues: { theme: prev.theme },
          currentValues: { theme },
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast(`Switched to ${theme === 'dark' ? 'Dark mode' : 'Light mode'}`, 'info');
  };

  const loginWithCredentials: ResilinkContextValue['loginWithCredentials'] = (
    identifier,
    password
  ) => {
    if (isPublicApp) {
      return {
        ok: false,
        error: 'Staff sign-in is disabled in Public Citizen Portal mode.',
      };
    }
    const norm = identifier.trim().toLowerCase();
    const match = state.staffMembers.find(
      (s) =>
        s.username.toLowerCase() === norm ||
        (s.email && s.email.toLowerCase() === norm)
    );

    if (!match || match.password !== password) {
      return {
        ok: false,
        error: 'Invalid username / email or password. Please verify your staff credentials.',
      };
    }

    if (!match.enabled) {
      return {
        ok: false,
        error: 'This account has been disabled by an Administrator.',
      };
    }

    setState((prev) => ({
      ...prev,
      isAuthenticated: true,
      activeStaffId: match.id,
      activityLogs: [
        makeAuditEntry(match, {
          module: 'auth',
          action: 'Signed In',
          recordTitle: 'Signed in · auth',
          summary: `${match.fullName} (${match.department} · ${match.role}) authenticated into AGAPAY Response Workspace.`,
        }),
        ...prev.activityLogs,
      ],
    }));
    setActiveModuleState('overview');
    setModuleHistory([]);
    setPublicPreviewMode(false);
    showToast(`Signed in as ${match.fullName} (${match.department} · ${match.role})`);
    return { ok: true, id: match.id };
  };

  const logout = () => {
    const current = activeUser;
    setState((prev) => ({
      ...prev,
      isAuthenticated: false,
      activityLogs: [
        makeAuditEntry(current, {
          module: 'auth',
          action: 'Signed Out',
          recordTitle: 'Signed out · auth',
          summary: `${current.fullName} (${current.department} · ${current.role}) signed out of AGAPAY Response Workspace.`,
        }),
        ...prev.activityLogs,
      ],
    }));
    setPublicPreviewMode(false);
    setActiveModuleState('overview');
    setModuleHistory([]);
    showToast('Signed out of Response Workspace', 'info');
  };

  const switchActiveStaff = (staffId: string) => {
    if (isPublicApp || !state.isAuthenticated) return;
    const target = state.staffMembers.find((s) => s.id === staffId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      activeStaffId: staffId,
      activityLogs: [
        makeAuditEntry(target, {
          module: 'auth',
          action: 'Signed In',
          recordTitle: 'Signed in · auth',
          summary: `Active staff session switched to ${target.fullName} (${target.department} · ${target.role}).`,
        }),
        ...prev.activityLogs,
      ],
    }));
    setActiveModuleState('overview');
    setModuleHistory([]);
    showToast(`Active account: ${target.fullName} (${target.department} · ${target.role})`, 'info');
  };

  const resetDemoData = () => {
    const defaults = getDefaultState();
    writeUnifiedIncidentsToStorage(defaults.incidents);
    writeUnifiedNotificationsToStorage(defaults.notifications);
    setState({ ...defaults, isAuthenticated: state.isAuthenticated });
    broadcastSync('DEMO_RESET');
    showToast('Restored initial Batangas provincial dataset', 'info');
  };

  // --- INCIDENTS ---
  const saveIncident: ResilinkContextValue['saveIncident'] = (item, isPublicCitizen = false) => {
    const now = nowIso();
    const areaObj = state.affectedAreas.find((a) => a.id === item.areaId);
    const municipality = item.municipality || areaObj?.municipality || 'Malvar';
    const areaName = areaObj ? areaObj.areaName : item.areaName || `${municipality} Area`;

    if (isOffline) {
      const trackingCode = item.trackingCode || generateTrackingCode();
      const queueId = `outbox-inc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const isGuestQueue = isPublicCitizen || isPublicPortal || publicPreviewMode;
      const currentDeviceId = getOrCreateDeviceId();
      const entry: OfflineOutboxItem = {
        id: queueId,
        kind: isPublicCitizen ? 'citizen_incident' : 'staff_incident',
        trackingCode,
        title: item.title || 'Field Incident Update',
        summary: isPublicCitizen
          ? `Citizen report (${item.category || 'Flood'} · ${item.alertLevel || 'Watch'}) queued for DMAD Pending Intake Approval`
          : `Staff incident log (${item.status || 'Reported'} · ${item.alertLevel || 'Watch'}) queued for DMAD sync`,
        municipality,
        department: 'DMAD',
        authorName: isPublicCitizen ? 'Community Reporter' : activeUser.fullName,
        authorRole: isPublicCitizen ? 'Community Reporter' : activeUser.role,
        status: 'Queued Locally (Waiting for Signal)',
        createdAt: now,
        payload: {
          item: {
            ...item,
            areaName,
            municipality,
            deviceId: item.deviceId || currentDeviceId,
          },
          isPublicCitizen,
          trackingCode,
        },
      };
      if (isGuestQueue) {
        setOfflineOutbox((prev) => [entry, ...prev]);
        saveDeviceReceiptCode(trackingCode);
      } else {
        setStaffOfflineOutbox((prev) => [entry, ...prev]);
      }
      showToast(
        isPublicCitizen
          ? `Offline: Report queued locally (${trackingCode})`
          : `Offline: Field incident queued locally (${trackingCode})`,
        'info'
      );
      return { ok: true, id: queueId, trackingCode, queuedOffline: true };
    }

    const canVerifyIncident =
      activeUser.role === 'Executive Director' ||
      activeUser.department === 'EXEC' ||
      (activeUser.role === 'Department Head' && activeUser.department === 'DMAD');

    if (item.id) {
      const latestSharedIncidents = readUnifiedIncidentsFromStorage() ?? stateRef.current.incidents;
      const existingOnDisk = latestSharedIncidents.find((x) => x.id === item.id);
      if (!existingOnDisk) {
        return { ok: false, error: 'Incident record not found' };
      }

      const nextStatus = item.status || existingOnDisk.status;
      const nextNote = item.updateSharedWithReporter ?? existingOnDisk.updateSharedWithReporter;
      const timelineChanged =
        nextStatus !== existingOnDisk.status ||
        (nextNote && nextNote !== existingOnDisk.updateSharedWithReporter);

      const nextTimeline = timelineChanged
        ? [
            ...existingOnDisk.timeline,
            {
              timestamp: now,
              status: nextStatus,
              note: nextNote || `Status updated to ${nextStatus}.`,
              author: activeUser.fullName,
            },
          ]
        : existingOnDisk.timeline;

      const splitName = [
        item.reporterFirstName ?? existingOnDisk.reporterFirstName,
        item.reporterMiddleName ?? existingOnDisk.reporterMiddleName,
        item.reporterLastName ?? existingOnDisk.reporterLastName,
      ]
        .map((s) => (s || '').trim())
        .filter(Boolean)
        .join(' ');

      const updatedInc: DisasterIncident = normalizeIncidentRecord({
        ...existingOnDisk,
        ...item,
        reporterName: item.reporterName || splitName || existingOnDisk.reporterName,
        verifiedByStaff: canVerifyIncident
          ? item.verifiedByStaff ?? existingOnDisk.verifiedByStaff
          : existingOnDisk.verifiedByStaff,
        areaName,
        municipality,
        timeline: nextTimeline,
        updatedAt: now,
      });

      const nextSharedIncidents = latestSharedIncidents.map((x) =>
        x.id === item.id ? updatedInc : x
      );
      writeUnifiedIncidentsToStorage(nextSharedIncidents);

      const diskWorkspace = readWorkspaceFromStorage();
      const latestNotifs = readUnifiedNotificationsFromStorage() ?? stateRef.current.notifications;
      setState((prev) => ({
        ...prev,
        incidents: nextSharedIncidents,
        notifications: latestNotifs,
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Disaster incidents',
            action: 'Updated',
            recordTitle: updatedInc.title,
            summary: `Updated incident (${updatedInc.trackingCode}) status to ${updatedInc.status}.`,
            previousValues: {
              status: existingOnDisk.status,
              alertLevel: existingOnDisk.alertLevel,
              verifiedByStaff: existingOnDisk.verifiedByStaff,
            },
            currentValues: {
              status: updatedInc.status,
              alertLevel: updatedInc.alertLevel,
              verifiedByStaff: updatedInc.verifiedByStaff,
            },
          }),
          ...(Array.isArray(diskWorkspace?.activityLogs)
            ? diskWorkspace.activityLogs
            : prev.activityLogs),
        ],
      }));
      broadcastSync('INCIDENT_UPDATED', { trackingCode: updatedInc.trackingCode });
      void persistIncidentToFirestore(updatedInc);
      showToast('Disaster incident updated');
      return { ok: true, id: item.id };
    } else {
      const id = `inc-${Date.now()}`;
      const trackingCode = generateTrackingCode();
      const status: IncidentStatus = isPublicCitizen ? 'Under Review' : item.status || 'Reported';
      const splitName = [
        item.reporterFirstName,
        item.reporterMiddleName,
        item.reporterLastName,
      ]
        .map((s) => (s || '').trim())
        .filter(Boolean)
        .join(' ');

      const nextIntakeStatus: DisasterIncident['intakeStatus'] = isPublicCitizen
        ? 'Pending'
        : item.intakeStatus || 'Approved';
      const nextIntakeStage: string = isPublicCitizen
        ? 'Pending Intake Approval'
        : nextIntakeStatus === 'Approved'
        ? 'Approved · DMAD'
        : 'Pending Intake Approval';
      const nextAssignedTeam = isPublicCitizen
        ? 'Pending Intake Review'
        : item.assignedTeam || 'MDRRMO Duty Team';
      const nextSharedUpdate = isPublicCitizen
        ? 'Report received (Under Review) and queued for DMAD Pending Intake Approval.'
        : item.updateSharedWithReporter ||
          'Report logged in AGAPAY Response Workspace.';
      const fullReporterName =
        item.reporterName?.trim() ||
        splitName ||
        (isPublicCitizen ? 'Community Reporter' : activeUser.fullName);

      const latVal = item.lat ?? areaObj?.lat ?? 14.045;
      const lngVal = item.lng ?? areaObj?.lng ?? 121.158;
      const newIncident: DisasterIncident = normalizeIncidentRecord({
        id,
        trackingCode,
        receiptCode: trackingCode,
        title: item.title || 'Untitled Incident',
        areaId: item.areaId || '',
        areaName,
        municipality,
        category: item.category || 'Flood',
        alertLevel: item.alertLevel || 'Watch',
        severity: item.alertLevel || 'Watch',
        status,
        verifiedByStaff: isPublicCitizen
          ? false
          : canVerifyIncident
          ? item.verifiedByStaff ?? true
          : false,
        intakeStatus: nextIntakeStatus,
        intakeStage: nextIntakeStage,
        intakeReviewedBy: !isPublicCitizen && canVerifyIncident ? activeUser.fullName : undefined,
        intakeReviewedAt: !isPublicCitizen && canVerifyIncident ? now : undefined,
        source: isPublicCitizen ? 'citizen' : 'staff',
        deviceId: item.deviceId || getOrCreateDeviceId(),
        assignedTeam: nextAssignedTeam,
        updateSharedWithReporter: nextSharedUpdate,
        reporterName: fullReporterName,
        reporterFirstName: item.reporterFirstName?.trim() || undefined,
        reporterMiddleName: item.reporterMiddleName?.trim() || undefined,
        reporterLastName: item.reporterLastName?.trim() || undefined,
        reporterGender: item.reporterGender?.trim() || undefined,
        reporterEmail: item.reporterEmail?.trim() || undefined,
        reporterPhone: item.reporterPhone?.trim() || 'N/A',
        description: item.description || '',
        details: item.description || '',
        lat: latVal,
        lng: lngVal,
        coords: { lat: latVal, lng: lngVal },
        photoUrl: item.photoUrl || areaObj?.photoUrl,
        timeline: [
          {
            timestamp: now,
            status,
            note: isPublicCitizen
              ? 'Citizen report submitted via AGAPAY Community Portal — Under Review (Pending Intake Approval).'
              : nextSharedUpdate,
            author: isPublicCitizen ? 'Community Intake' : activeUser.fullName,
          },
        ],
        createdAt: now,
        updatedAt: now,
      });

      // Read-Before-Write directly from resilink_unified_incidents_v1
      const latestSharedIncidents = readUnifiedIncidentsFromStorage() ?? stateRef.current.incidents;
      const dedupedShared = latestSharedIncidents.filter(
        (x) => x.id !== newIncident.id && x.trackingCode !== newIncident.trackingCode
      );
      const nextSharedIncidents = [newIncident, ...dedupedShared];
      writeUnifiedIncidentsToStorage(nextSharedIncidents);

      const diskWorkspace = readWorkspaceFromStorage();
      const baseLogs = Array.isArray(diskWorkspace?.activityLogs)
        ? diskWorkspace.activityLogs
        : stateRef.current.activityLogs;

      let nextNotifs = readUnifiedNotificationsFromStorage() ?? stateRef.current.notifications;
      let citizenNotif: StaffNotification | null = null;
      if (isPublicCitizen) {
        citizenNotif = buildCitizenSubmissionNotification(newIncident, undefined, now);
        nextNotifs = prependNotificationsToUnifiedStorage(
          [citizenNotif],
          stateRef.current.notifications
        );
      }

      const createdLogs: ActivityLogEntry[] = [
        makeAuditEntry(activeUser, {
          module: 'Disaster incidents',
          action: 'Created',
          recordTitle: `${trackingCode} · ${newIncident.title}`,
          summary: isPublicCitizen
            ? `Citizen submitted report ${trackingCode} via Public Portal.`
            : `Created incident ${trackingCode} (${newIncident.alertLevel}).`,
          currentValues: {
            trackingCode,
            municipality,
            category: newIncident.category,
            alertLevel: newIncident.alertLevel,
          },
        }),
        ...baseLogs,
      ];

      setState((prev) => ({
        ...prev,
        incidents: nextSharedIncidents,
        notifications: nextNotifs,
        activityLogs: createdLogs,
      }));
      broadcastSync('INCIDENT_CREATED', { trackingCode, id });
      if (isPublicCitizen || isPublicPortal || publicPreviewMode) {
        saveDeviceReceiptCode(trackingCode);
      }
      void persistIncidentToFirestore(newIncident, { isCreate: true });
      if (citizenNotif) {
        void persistNotificationToFirestore(citizenNotif, { isCreate: true });
      }
      showToast(`Incident logged (${trackingCode})`);
      return { ok: true, id, trackingCode };
    }
  };

  const deleteIncident: ResilinkContextValue['deleteIncident'] = (id, options) => {
    const latestSharedIncidents = readUnifiedIncidentsFromStorage() ?? stateRef.current.incidents;
    const existing =
      latestSharedIncidents.find((x) => x.id === id) ??
      stateRef.current.incidents.find((x) => x.id === id);

    // Always register ID as deleted immediately to block listener / outbox snap-back
    markIncidentIdDeleted(id);

    if (!existing) {
      const cleaned = filterActiveIncidents(latestSharedIncidents, deletedIncidentIdsRef.current);
      writeUnifiedIncidentsToStorage(cleaned);
      setState((prev) => ({
        ...prev,
        incidents: filterActiveIncidents(prev.incidents, deletedIncidentIdsRef.current),
      }));
      return;
    }

    const now = nowIso();
    const cleanReason = (options?.deletionReason ?? '').trim();
    const sourceView = options?.sourceView || 'disaster_incidents_queue';
    const snapshot = normalizeIncidentRecord(existing);
    const archiveRecord: DeletedIncidentRecord = {
      id: `del-${existing.id}-${Date.now()}`,
      originalIncidentId: existing.id,
      trackingCode: snapshot.trackingCode,
      receiptCode: snapshot.receiptCode || snapshot.trackingCode,
      title: snapshot.title,
      areaId: snapshot.areaId,
      areaName: snapshot.areaName,
      municipality: snapshot.municipality,
      category: snapshot.category,
      alertLevel: snapshot.alertLevel,
      status: snapshot.status,
      intakeStatus: snapshot.intakeStatus,
      intakeStage: snapshot.intakeStage,
      verifiedByStaff: Boolean(snapshot.verifiedByStaff),
      executiveSignedOff: Boolean(snapshot.executiveSignedOff),
      executiveSignedOffBy: snapshot.executiveSignedOffBy,
      executiveSignedOffAt: snapshot.executiveSignedOffAt,
      assignedTeam: snapshot.assignedTeam,
      reporterName: snapshot.reporterName,
      source: snapshot.source,
      deletedAt: now,
      deletedBy: `${activeUser.fullName} (${activeUser.department} · ${activeUser.role})`,
      deletedById: activeUser.id,
      deletedByName: activeUser.fullName,
      deletedByRole: activeUser.role,
      deletedByDepartment: activeUser.department,
      deletionReason: cleanReason,
      sourceView,
      snapshot,
    };

    const nextSharedIncidents = filterActiveIncidents(
      latestSharedIncidents.filter((x) => x.id !== id),
      deletedIncidentIdsRef.current
    );
    writeUnifiedIncidentsToStorage(nextSharedIncidents);

    const existingArchives = readDeletedIncidentsFromStorage();
    const nextDeletedArchives = [
      archiveRecord,
      ...existingArchives.filter((r) => r.id !== archiveRecord.id),
    ];
    writeDeletedIncidentsToStorage(nextDeletedArchives);

    // Purge any offline outbox entries targeting this deleted incident so flush never resurrects it
    const isTargetingDeleted = (entry: OfflineOutboxItem) => {
      if (entry.kind !== 'citizen_incident' && entry.kind !== 'staff_incident') return false;
      const payload = entry.payload as { item?: Partial<DisasterIncident>; trackingCode?: string };
      const itemId = payload?.item?.id;
      const code = payload?.trackingCode || entry.trackingCode;
      return (
        itemId === id ||
        (Boolean(snapshot.trackingCode) && code === snapshot.trackingCode)
      );
    };
    setOfflineOutbox((prev) => prev.filter((item) => !isTargetingDeleted(item)));
    setStaffOfflineOutbox((prev) => prev.filter((item) => !isTargetingDeleted(item)));

    const diskWorkspace = readWorkspaceFromStorage();
    const baseLogs = Array.isArray(diskWorkspace?.activityLogs)
      ? diskWorkspace.activityLogs
      : stateRef.current.activityLogs;

    setState((prev) => ({
      ...prev,
      incidents: nextSharedIncidents,
      deletedIncidents: nextDeletedArchives,
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Disaster incidents',
          action: 'Deleted',
          recordTitle: `${existing.trackingCode} · ${existing.title}`,
          summary: cleanReason
            ? `Removed incident ${existing.trackingCode} from Active & Queue views and archived snapshot to Deleted Backup (${cleanReason}).`
            : `Removed incident ${existing.trackingCode} from Active & Queue views and archived snapshot to Deleted Backup.`,
          previousValues: {
            originalIncidentId: existing.id,
            trackingCode: existing.trackingCode,
            status: existing.status,
            intakeStage: existing.intakeStage,
          },
          currentValues: {
            archiveId: archiveRecord.id,
            deletedAt: now,
            deletedBy: archiveRecord.deletedBy,
            deletionReason: cleanReason || 'None specified',
          },
        }),
        ...baseLogs,
      ],
    }));
    broadcastSync('INCIDENT_DELETED', { id, archiveId: archiveRecord.id });
    void persistDeletedIncidentToFirestore(archiveRecord);
    void deleteIncidentFromFirestore(id);
    showToast('Incident removed from active queue & preserved in Deleted Backup', 'info');
  };

  // --- FLOOD STATIONS ---
  const saveFloodStation: ResilinkContextValue['saveFloodStation'] = (item) => {
    const now = nowIso();
    const areaObj = state.affectedAreas.find((a) => a.id === item.areaId);
    const level = Number(item.waterLevelFt ?? 0);
    const watch = Number(item.watchThresholdFt ?? 1.5);
    const warning = Number(item.warningThresholdFt ?? 3.0);
    const severe = Number(item.severeThresholdFt ?? 4.5);
    const computedAlert: FloodStation['alertLevel'] =
      level >= severe ? 'Severe' : level >= warning ? 'Warning' : level >= watch ? 'Watch' : 'Advisory';

    if (isOffline) {
      const resolvedMunicipality = item.municipality || areaObj?.municipality || 'Malvar';
      const queueId = `outbox-flood-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const entry: OfflineOutboxItem = {
        id: queueId,
        kind: 'staff_flood',
        title: item.stationName || 'Flood Gauge Reading',
        summary: `Water level ${level.toFixed(1)} ft (${item.alertLevel || computedAlert}) queued for DMAD Flood monitoring`,
        municipality: resolvedMunicipality,
        department: 'DMAD',
        authorName: activeUser.fullName,
        authorRole: activeUser.role,
        status: 'Queued Locally (Waiting for Signal)',
        createdAt: now,
        payload: { item },
      };
      setOfflineOutbox((prev) => [entry, ...prev]);
      showToast('Offline: Flood gauge update queued locally (Waiting for Signal)', 'info');
      return { ok: true, id: queueId, queuedOffline: true };
    }

    if (item.id) {
      setState((prev) => {
        const existing = prev.floodStations.find((x) => x.id === item.id);
        if (!existing) return prev;
        const updated: FloodStation = {
          ...existing,
          ...item,
          areaName: areaObj
            ? areaObj.areaName
            : item.areaName || (item.municipality ? `${item.municipality} Basin` : existing.areaName),
          municipality: item.municipality || areaObj?.municipality || existing.municipality,
          waterLevelFt: level,
          watchThresholdFt: watch,
          warningThresholdFt: warning,
          severeThresholdFt: severe,
          alertLevel: item.alertLevel || computedAlert,
          updatedAt: now,
        };
        const resolvedAlert = item.alertLevel || computedAlert;
        const shouldWarn = resolvedAlert === 'Warning' || resolvedAlert === 'Severe';
        const floodNotif: StaffNotification[] = shouldWarn
          ? [
              {
                id: `notif-flood-${Date.now()}`,
                title: `Flood gauge ${resolvedAlert}: ${updated.stationName} (${updated.waterLevelFt} ft)`,
                message: `${updated.municipality} gauge crossed ${resolvedAlert} threshold. Review downstream roadblocks and affected zones.`,
                priority: 'High',
                status: 'Unread',
                category: 'Flood monitoring',
                municipality: updated.municipality,
                targetDepartment: 'DMAD',
                lastUpdate: now,
              },
            ]
          : [];
        return {
          ...prev,
          floodStations: prev.floodStations.map((x) => (x.id === item.id ? updated : x)),
          notifications: [...floodNotif, ...prev.notifications],
          activityLogs: [
            makeAuditEntry(activeUser, {
              module: 'Flood monitoring',
              action: 'Updated',
              recordTitle: updated.stationName,
              summary: `Updated water level to ${updated.waterLevelFt} ft (${updated.alertLevel}).`,
              previousValues: { waterLevelFt: existing.waterLevelFt, alertLevel: existing.alertLevel },
              currentValues: { waterLevelFt: updated.waterLevelFt, alertLevel: updated.alertLevel },
            }),
            ...prev.activityLogs,
          ],
        };
      });
      showToast('Monitoring station updated');
      return { ok: true, id: item.id };
    } else {
      const id = `st-${Date.now()}`;
      const resolvedMunicipality = item.municipality || areaObj?.municipality || 'Malvar';
      const newStation: FloodStation = {
        id,
        stationName: item.stationName || 'New Flood Station',
        areaId: item.areaId || '',
        areaName: areaObj ? areaObj.areaName : item.areaName || `${resolvedMunicipality} Basin`,
        municipality: resolvedMunicipality,
        waterLevelFt: level,
        watchThresholdFt: watch,
        warningThresholdFt: warning,
        severeThresholdFt: severe,
        alertLevel: item.alertLevel || computedAlert,
        readingSource: item.readingSource || 'Sensor',
        measurementType: item.measurementType || 'Surface depth',
        installationVerified: item.installationVerified ?? true,
        observationTime: item.observationTime || now,
        lat: item.lat ?? 14.045,
        lng: item.lng ?? 121.158,
        photoUrl: item.photoUrl,
        updatedAt: now,
      };
      const floodCreateNotif: StaffNotification[] =
        newStation.alertLevel === 'Warning' || newStation.alertLevel === 'Severe'
          ? [
              {
                id: `notif-flood-${Date.now()}`,
                title: `Flood gauge ${newStation.alertLevel}: ${newStation.stationName} (${newStation.waterLevelFt} ft)`,
                message: `New gauge reading in ${newStation.municipality} requires DMAD monitoring.`,
                priority: 'High',
                status: 'Unread',
                category: 'Flood monitoring',
                municipality: newStation.municipality,
                targetDepartment: 'DMAD',
                lastUpdate: now,
              },
            ]
          : [];
      setState((prev) => ({
        ...prev,
        floodStations: [newStation, ...prev.floodStations],
        notifications: [...floodCreateNotif, ...prev.notifications],
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Flood monitoring',
            action: 'Created',
            recordTitle: newStation.stationName,
            summary: `Added monitoring station at ${newStation.municipality} (${newStation.waterLevelFt} ft).`,
            currentValues: { waterLevelFt: newStation.waterLevelFt, source: newStation.readingSource },
          }),
          ...prev.activityLogs,
        ],
      }));
      showToast('Monitoring station added');
      return { ok: true, id };
    }
  };

  const deleteFloodStation = (id: string) => {
    const existing = state.floodStations.find((x) => x.id === id);
    if (!existing) return;
    setState((prev) => ({
      ...prev,
      floodStations: prev.floodStations.filter((x) => x.id !== id),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Flood monitoring',
          action: 'Deleted',
          recordTitle: existing.stationName,
          summary: `Removed monitoring station in ${existing.municipality}.`,
          previousValues: { waterLevelFt: existing.waterLevelFt },
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast('Monitoring station deleted', 'info');
  };

  // --- REGISTRATIONS (Auto-creates Households & Residents on Approved) ---
  const saveRegistration: ResilinkContextValue['saveRegistration'] = (
    item,
    existingHouseholdId,
    isPublicCitizen = false
  ) => {
    const now = nowIso();
    const id = item.id || `reg-${Date.now()}`;

    if (isOffline) {
      const queueId = `outbox-reg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const isGuestQueue = isPublicCitizen || isPublicPortal || publicPreviewMode;
      const entry: OfflineOutboxItem = {
        id: queueId,
        kind: 'citizen_registration',
        title: item.fullName || 'Resident Support Registration',
        summary: `Registration from Brgy. ${item.barangay || 'N/A'}, ${item.municipality || 'Batangas'} queued for CAID review`,
        municipality: item.municipality || 'Malvar',
        department: 'CAID',
        authorName: isPublicCitizen ? 'Community Resident' : activeUser.fullName,
        authorRole: isPublicCitizen ? 'Community Resident' : activeUser.role,
        status: 'Queued Locally (Waiting for Signal)',
        createdAt: now,
        payload: { item, existingHouseholdId, isPublicCitizen },
      };
      if (isGuestQueue) {
        setOfflineOutbox((prev) => [entry, ...prev]);
      } else {
        setStaffOfflineOutbox((prev) => [entry, ...prev]);
      }
      showToast('Offline: Registration queued locally (Waiting for Signal)', 'info');
      return { ok: true, id: queueId, queuedOffline: true };
    }

    const canApproveReg =
      !isPublicCitizen &&
      (activeUser.role === 'Executive Director' ||
        activeUser.department === 'EXEC' ||
        (activeUser.role === 'Department Head' && activeUser.department === 'CAID'));

    setState((prev) => {
      const existing = prev.registrations.find((r) => r.id === id);
      const requestedStatus = item.reviewStatus || existing?.reviewStatus || 'Pending';
      const nextStatus: RegistrationRequest['reviewStatus'] = canApproveReg
        ? requestedStatus
        : existing?.reviewStatus === 'Approved' || existing?.reviewStatus === 'Declined'
        ? existing.reviewStatus
        : 'Pending';
      let nextHouseholds = [...prev.households];
      let nextResidents = [...prev.residents];
      let linkedHouseholdId = item.linkedHouseholdId || existing?.linkedHouseholdId;
      let linkedResidentId = item.linkedResidentId || existing?.linkedResidentId;

      const fullName = item.fullName || existing?.fullName || '';
      const municipality = item.municipality || existing?.municipality || 'Malvar';
      const barangay = item.barangay || existing?.barangay || '';
      const homeAddress = item.homeAddress || existing?.homeAddress || '';
      const phone = item.phone || existing?.phone || '';
      const householdLabel = item.householdLabel || existing?.householdLabel || `${fullName} Household`;
      const supportNeeds = item.supportNeeds || existing?.supportNeeds || 'None';
      const medicalCondition = item.medicalCondition || existing?.medicalCondition || 'None';
      const age = Number(item.age ?? existing?.age ?? 30);
      const areaId = item.staffAssignedAreaId || existing?.staffAssignedAreaId || '';
      const areaObj = prev.affectedAreas.find((a) => a.id === areaId);

      // Auto-create / link Household and Resident when Approved (and not yet linked)
      if (nextStatus === 'Approved' && !linkedResidentId) {
        if (existingHouseholdId && existingHouseholdId !== '__new__') {
          linkedHouseholdId = existingHouseholdId;
        } else if (!linkedHouseholdId) {
          const newHhId = `hh-${Date.now()}`;
          const newHh: Household = {
            id: newHhId,
            householdLabel,
            municipality,
            barangay,
            address: homeAddress,
            contactName: fullName,
            contactPhone: phone,
            linkedAffectedAreaId: areaId,
            linkedAffectedAreaName: areaObj?.areaName || 'Unassigned',
            householdAffected: true,
            privateNotes: `Auto-created from approved registration (${fullName}). Emergency contact: ${
              item.emergencyContactName || existing?.emergencyContactName || ''
            } (${item.emergencyContactPhone || existing?.emergencyContactPhone || ''}).`,
            createdAt: now,
            updatedAt: now,
          };
          nextHouseholds = [newHh, ...nextHouseholds];
          linkedHouseholdId = newHhId;
        }

        const resolvedHh = nextHouseholds.find((h) => h.id === linkedHouseholdId);
        const newResId = `res-${Date.now() + 1}`;
        const newRes: Resident = {
          id: newResId,
          fullName,
          householdId: linkedHouseholdId,
          householdLabel: resolvedHh?.householdLabel || householdLabel,
          municipality,
          age,
          phone,
          supportNeeds,
          medicalCondition,
          status: 'Affected',
          createdAt: now,
          updatedAt: now,
        };
        nextResidents = [newRes, ...nextResidents];
        linkedResidentId = newResId;
      }

      const savedReg: RegistrationRequest = {
        id,
        fullName,
        age,
        municipality,
        barangay,
        homeAddress,
        phone,
        householdLabel,
        supportNeeds,
        medicalCondition,
        emergencyContactName: item.emergencyContactName || existing?.emergencyContactName || '',
        emergencyContactPhone: item.emergencyContactPhone || existing?.emergencyContactPhone || '',
        reviewStatus: nextStatus,
        staffAssignedAreaId: areaId,
        linkedHouseholdId,
        linkedResidentId,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      const nextRegs = existing
        ? prev.registrations.map((r) => (r.id === id ? savedReg : r))
        : [savedReg, ...prev.registrations];

      const auditEntry = makeAuditEntry(activeUser, {
        module: 'Registration review',
        action: nextStatus === 'Approved' && existing?.reviewStatus !== 'Approved' ? 'Approved' : existing ? 'Updated' : 'Created',
        recordTitle: savedReg.fullName,
        summary:
          nextStatus === 'Approved' && !existing?.linkedResidentId
            ? `Approved registration for ${savedReg.fullName} and auto-created Household & Resident records.`
            : isPublicCitizen
            ? `Citizen submitted support registration from ${savedReg.municipality}.`
            : `${existing ? 'Updated' : 'Added'} registration (${savedReg.reviewStatus}).`,
        previousValues: existing ? { reviewStatus: existing.reviewStatus } : undefined,
        currentValues: { reviewStatus: savedReg.reviewStatus, municipality: savedReg.municipality },
      });

      const nextNotifications = isPublicCitizen
        ? [
            {
              id: `notif-${Date.now()}`,
              title: `New resident registration: ${savedReg.fullName}`,
              message: `Submitted from Brgy. ${savedReg.barangay}, ${savedReg.municipality} (${savedReg.supportNeeds}).`,
              priority: 'High' as const,
              status: 'Unread' as const,
              category: 'Registration review',
              municipality: savedReg.municipality,
              targetDepartment: 'CAID' as NotificationTargetDepartment,
              lastUpdate: now,
            },
            ...prev.notifications,
          ]
        : prev.notifications;

      return {
        ...prev,
        registrations: nextRegs,
        households: nextHouseholds,
        residents: nextResidents,
        notifications: nextNotifications,
        activityLogs: [auditEntry, ...prev.activityLogs],
      };
    });

    if (canApproveReg && item.reviewStatus === 'Approved') {
      showToast('Registration approved — Household & Resident records linked');
    } else {
      showToast(item.id ? 'Registration updated' : 'Registration submitted');
    }
    return { ok: true, id };
  };

  const deleteRegistration = (id: string) => {
    const existing = state.registrations.find((x) => x.id === id);
    if (!existing) return;
    setState((prev) => ({
      ...prev,
      registrations: prev.registrations.filter((x) => x.id !== id),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Registration review',
          action: 'Deleted',
          recordTitle: existing.fullName,
          summary: `Deleted registration request for ${existing.fullName}.`,
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast('Registration removed', 'info');
  };

  // --- HOUSEHOLDS ---
  const saveHousehold: ResilinkContextValue['saveHousehold'] = (item) => {
    const now = nowIso();
    const areaObj = state.affectedAreas.find((a) => a.id === item.linkedAffectedAreaId);

    if (item.id) {
      setState((prev) => {
        const existing = prev.households.find((x) => x.id === item.id);
        if (!existing) return prev;
        const updated: Household = {
          ...existing,
          ...item,
          linkedAffectedAreaName: areaObj ? areaObj.areaName : existing.linkedAffectedAreaName,
          updatedAt: now,
        };
        return {
          ...prev,
          households: prev.households.map((x) => (x.id === item.id ? updated : x)),
          residents: prev.residents.map((r) =>
            r.householdId === updated.id ? { ...r, householdLabel: updated.householdLabel } : r
          ),
          activityLogs: [
            makeAuditEntry(activeUser, {
              module: 'Households',
              action: 'Updated',
              recordTitle: updated.householdLabel,
              summary: `Updated household profile in ${updated.municipality}.`,
              previousValues: { householdAffected: existing.householdAffected },
              currentValues: { householdAffected: updated.householdAffected },
            }),
            ...prev.activityLogs,
          ],
        };
      });
      showToast('Household updated');
      return { ok: true, id: item.id };
    } else {
      const id = `hh-${Date.now()}`;
      const created: Household = {
        id,
        householdLabel: item.householdLabel || 'Unnamed Household',
        municipality: item.municipality || 'Malvar',
        barangay: item.barangay || '',
        address: item.address || '',
        contactName: item.contactName || '',
        contactPhone: item.contactPhone || '',
        linkedAffectedAreaId: item.linkedAffectedAreaId || '',
        linkedAffectedAreaName: areaObj?.areaName || 'Unassigned',
        householdAffected: item.householdAffected ?? true,
        privateNotes: item.privateNotes || '',
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        households: [created, ...prev.households],
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Households',
            action: 'Created',
            recordTitle: created.householdLabel,
            summary: `Created household in ${created.municipality}.`,
          }),
          ...prev.activityLogs,
        ],
      }));
      showToast('Household created');
      return { ok: true, id };
    }
  };

  const deleteHousehold = (id: string) => {
    const existing = state.households.find((x) => x.id === id);
    if (!existing) return;
    setState((prev) => ({
      ...prev,
      households: prev.households.filter((x) => x.id !== id),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Households',
          action: 'Deleted',
          recordTitle: existing.householdLabel,
          summary: `Removed household ${existing.householdLabel}.`,
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast('Household deleted', 'info');
  };

  // --- RESIDENTS ---
  const saveResident: ResilinkContextValue['saveResident'] = (item) => {
    const now = nowIso();
    const hh = state.households.find((h) => h.id === item.householdId);
    const householdLabel = hh ? hh.householdLabel : item.householdLabel || 'Unassigned';
    const municipality = hh ? hh.municipality : item.municipality || 'Malvar';

    if (item.id) {
      setState((prev) => {
        const existing = prev.residents.find((x) => x.id === item.id);
        if (!existing) return prev;
        const updated: Resident = {
          ...existing,
          ...item,
          householdLabel,
          municipality,
          age: Number(item.age ?? existing.age),
          updatedAt: now,
        };
        return {
          ...prev,
          residents: prev.residents.map((x) => (x.id === item.id ? updated : x)),
          activityLogs: [
            makeAuditEntry(activeUser, {
              module: 'Residents',
              action: 'Updated',
              recordTitle: updated.fullName,
              summary: `Updated resident status to ${updated.status}.`,
              previousValues: { status: existing.status },
              currentValues: { status: updated.status },
            }),
            ...prev.activityLogs,
          ],
        };
      });
      showToast('Resident updated');
      return { ok: true, id: item.id };
    } else {
      const id = `res-${Date.now()}`;
      const created: Resident = {
        id,
        fullName: item.fullName || 'Unnamed Resident',
        householdId: item.householdId || '',
        householdLabel,
        municipality,
        age: Number(item.age ?? 0),
        phone: item.phone || '',
        supportNeeds: item.supportNeeds || 'None',
        medicalCondition: item.medicalCondition || 'None',
        status: item.status || 'Affected',
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        residents: [created, ...prev.residents],
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Residents',
            action: 'Created',
            recordTitle: created.fullName,
            summary: `Added resident to ${created.householdLabel}.`,
          }),
          ...prev.activityLogs,
        ],
      }));
      showToast('Resident added');
      return { ok: true, id };
    }
  };

  const deleteResident = (id: string) => {
    const existing = state.residents.find((x) => x.id === id);
    if (!existing) return;
    setState((prev) => ({
      ...prev,
      residents: prev.residents.filter((x) => x.id !== id),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Residents',
          action: 'Deleted',
          recordTitle: existing.fullName,
          summary: `Removed resident ${existing.fullName}.`,
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast('Resident deleted', 'info');
  };

  // --- EVACUEES (Prevents duplicate active check-ins + updates shelter checkedIn count by delta) ---
  const syncCenterCounts = (
    centers: EvacuationCenter[],
    prevEvacuees: Evacuee[],
    nextEvacuees: Evacuee[]
  ): EvacuationCenter[] => {
    const prevCounts: Record<string, number> = {};
    for (const ev of prevEvacuees) {
      if (ev.status === 'Checked in') {
        prevCounts[ev.evacuationCenterId] = (prevCounts[ev.evacuationCenterId] || 0) + 1;
      }
    }
    const nextCounts: Record<string, number> = {};
    for (const ev of nextEvacuees) {
      if (ev.status === 'Checked in') {
        nextCounts[ev.evacuationCenterId] = (nextCounts[ev.evacuationCenterId] || 0) + 1;
      }
    }
    return centers.map((c) => {
      const delta = (nextCounts[c.id] || 0) - (prevCounts[c.id] || 0);
      if (delta === 0) return c;
      const nextCount = Math.max(0, c.checkedIn + delta);
      const nextStatus: EvacuationCenter['status'] =
        c.status === 'Closed'
          ? 'Closed'
          : nextCount >= c.capacity
          ? 'Full'
          : nextCount > 0
          ? 'Open'
          : c.status === 'Standby'
          ? 'Standby'
          : 'Open';
      return {
        ...c,
        checkedIn: nextCount,
        status: nextStatus,
      };
    });
  };

  const saveEvacuee: ResilinkContextValue['saveEvacuee'] = (item) => {
    const now = nowIso();
    const resObj = state.residents.find((r) => r.id === item.residentId);
    const centerObj = state.evacuationCenters.find((c) => c.id === item.evacuationCenterId);
    const targetStatus = item.status || 'Checked in';

    // Prevent duplicate active check-in for the same resident
    if (targetStatus === 'Checked in') {
      const duplicate = state.evacuees.find(
        (e) =>
          e.residentId === (item.residentId || '') &&
          e.status === 'Checked in' &&
          e.id !== item.id
      );
      if (duplicate) {
        return {
          ok: false,
          error: `${duplicate.residentName} is already actively checked in at ${duplicate.evacuationCenterName}. Transfer or mark them Returned home first.`,
        };
      }
    }

    if (isOffline) {
      const queueId = `outbox-evac-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const entry: OfflineOutboxItem = {
        id: queueId,
        kind: 'staff_evacuee',
        title: resObj?.fullName || 'Evacuee Check-in Update',
        summary: `${targetStatus} at ${centerObj?.centerName || 'Evacuation Center'} queued for EORMD sync`,
        municipality: centerObj?.municipality || resObj?.municipality || 'Malvar',
        department: 'EORMD',
        authorName: activeUser.fullName,
        authorRole: activeUser.role,
        status: 'Queued Locally (Waiting for Signal)',
        createdAt: now,
        payload: { item },
      };
      setStaffOfflineOutbox((prev) => [entry, ...prev]);
      showToast('Offline: Evacuee log queued locally (Waiting for Signal)', 'info');
      return { ok: true, id: queueId, queuedOffline: true };
    }

    if (item.id) {
      const existing = stateRef.current.evacuees.find((x) => x.id === item.id);
      if (!existing) return { ok: false, error: 'Evacuee record not found' };
      const updated: Evacuee = {
        ...existing,
        ...item,
        residentName: resObj?.fullName || existing.residentName,
        householdLabel: resObj?.householdLabel || existing.householdLabel,
        evacuationCenterName: centerObj?.centerName || existing.evacuationCenterName,
        municipality: centerObj?.municipality || existing.municipality,
        lastUpdate: now,
      };
      const nextEvacuees = stateRef.current.evacuees.map((x) => (x.id === item.id ? updated : x));
      const nextCenters = syncCenterCounts(
        stateRef.current.evacuationCenters,
        stateRef.current.evacuees,
        nextEvacuees
      );
      const changedCenters = nextCenters.filter((nc) => {
        const prevC = stateRef.current.evacuationCenters.find((pc) => pc.id === nc.id);
        return prevC && (prevC.checkedIn !== nc.checkedIn || prevC.status !== nc.status);
      });
      setState((prev) => ({
        ...prev,
        evacuees: nextEvacuees,
        evacuationCenters: nextCenters,
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Evacuees',
            action: 'Updated',
            recordTitle: updated.residentName,
            summary: `Updated evacuation status to ${updated.status} (${updated.evacuationCenterName}).`,
            previousValues: {
              status: existing.status,
              center: existing.evacuationCenterName,
            },
            currentValues: {
              status: updated.status,
              center: updated.evacuationCenterName,
            },
          }),
          ...prev.activityLogs,
        ],
      }));
      changedCenters.forEach((c) => {
        void persistShelterToFirestore(c);
      });
      showToast('Evacuee record updated');
      return { ok: true, id: item.id };
    } else {
      const id = `ev-${Date.now()}`;
      const created: Evacuee = {
        id,
        residentId: item.residentId || '',
        residentName: resObj?.fullName || 'Resident',
        householdLabel: resObj?.householdLabel || 'Unassigned',
        evacuationCenterId: item.evacuationCenterId || '',
        evacuationCenterName: centerObj?.centerName || 'Evacuation Center',
        municipality: centerObj?.municipality || resObj?.municipality || 'Malvar',
        status: targetStatus,
        notes: item.notes || '',
        lastUpdate: now,
        createdAt: now,
      };
      const nextEvacuees = [created, ...stateRef.current.evacuees];
      const nextCenters = syncCenterCounts(
        stateRef.current.evacuationCenters,
        stateRef.current.evacuees,
        nextEvacuees
      );
      const changedCenters = nextCenters.filter((nc) => {
        const prevC = stateRef.current.evacuationCenters.find((pc) => pc.id === nc.id);
        return prevC && (prevC.checkedIn !== nc.checkedIn || prevC.status !== nc.status);
      });
      const updatedCenter = nextCenters.find((c) => c.id === created.evacuationCenterId);
      const checkInNotifs: StaffNotification[] = [];
      if (created.status === 'Checked in') {
        checkInNotifs.push({
          id: `notif-evac-${Date.now()}`,
          title: `Evacuee check-in: ${created.residentName}`,
          message: `Checked in at ${created.evacuationCenterName} (${created.municipality}).`,
          priority: 'Normal',
          status: 'Unread',
          category: 'Evacuees',
          municipality: created.municipality,
          targetDepartment: 'EORMD',
          lastUpdate: now,
        });
      }
      if (
        updatedCenter &&
        updatedCenter.capacity > 0 &&
        updatedCenter.checkedIn / updatedCenter.capacity >= 0.85
      ) {
        checkInNotifs.unshift({
          id: `notif-cap-${Date.now() + 1}`,
          title: `Shelter capacity alert: ${updatedCenter.centerName}`,
          message: `Occupancy reached ${updatedCenter.checkedIn}/${updatedCenter.capacity} (${updatedCenter.status}).`,
          priority: 'High',
          status: 'Unread',
          category: 'Evacuation centers',
          municipality: updatedCenter.municipality,
          targetDepartment: 'EORMD',
          lastUpdate: now,
        });
      }
      setState((prev) => ({
        ...prev,
        evacuees: nextEvacuees,
        evacuationCenters: nextCenters,
        notifications: [...checkInNotifs, ...prev.notifications],
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Evacuees',
            action: 'Created',
            recordTitle: created.residentName,
            summary: `Recorded ${created.status} at ${created.evacuationCenterName}.`,
          }),
          ...prev.activityLogs,
        ],
      }));
      changedCenters.forEach((c) => {
        void persistShelterToFirestore(c);
      });
      showToast('Evacuee record saved & center occupancy updated');
      return { ok: true, id };
    }
  };

  const deleteEvacuee = (id: string) => {
    const existing = stateRef.current.evacuees.find((x) => x.id === id);
    if (!existing) return;
    const nextEvacuees = stateRef.current.evacuees.filter((x) => x.id !== id);
    const nextCenters = syncCenterCounts(
      stateRef.current.evacuationCenters,
      stateRef.current.evacuees,
      nextEvacuees
    );
    const changedCenters = nextCenters.filter((nc) => {
      const prevC = stateRef.current.evacuationCenters.find((pc) => pc.id === nc.id);
      return prevC && (prevC.checkedIn !== nc.checkedIn || prevC.status !== nc.status);
    });
    setState((prev) => ({
      ...prev,
      evacuees: nextEvacuees,
      evacuationCenters: nextCenters,
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Evacuees',
          action: 'Deleted',
          recordTitle: existing.residentName,
          summary: `Removed evacuation record for ${existing.residentName}.`,
        }),
        ...prev.activityLogs,
      ],
    }));
    changedCenters.forEach((c) => {
      void persistShelterToFirestore(c);
    });
    showToast('Evacuee record deleted', 'info');
  };

  // --- EVACUATION CENTERS ---
  const saveEvacuationCenter: ResilinkContextValue['saveEvacuationCenter'] = (item) => {
    const now = nowIso();
    if (item.id) {
      const existing = stateRef.current.evacuationCenters.find((x) => x.id === item.id);
      if (!existing) return { ok: false, error: 'Evacuation center not found' };
      const updated: EvacuationCenter = {
        ...existing,
        ...item,
        capacity: Number(item.capacity ?? existing.capacity),
        updatedAt: now,
      };
      const capNotif: StaffNotification[] =
        updated.status === 'Full' ||
        (updated.capacity > 0 && updated.checkedIn / updated.capacity >= 0.85)
          ? [
              {
                id: `notif-ec-${Date.now()}`,
                title: `Shelter capacity alert: ${updated.centerName} (${updated.status})`,
                message: `Occupancy at ${updated.checkedIn}/${updated.capacity} in ${updated.municipality}.`,
                priority: 'High',
                status: 'Unread',
                category: 'Evacuation centers',
                municipality: updated.municipality,
                targetDepartment: 'EORMD',
                lastUpdate: now,
              },
            ]
          : [];
      setState((prev) => ({
        ...prev,
        evacuationCenters: prev.evacuationCenters.map((x) => (x.id === item.id ? updated : x)),
        notifications: [...capNotif, ...prev.notifications],
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Evacuation centers',
            action: 'Updated',
            recordTitle: updated.centerName,
            summary: `Updated shelter (${updated.status}, capacity ${updated.capacity}).`,
            previousValues: { status: existing.status, capacity: existing.capacity },
            currentValues: { status: updated.status, capacity: updated.capacity },
          }),
          ...prev.activityLogs,
        ],
      }));
      void persistShelterToFirestore(updated);
      showToast('Evacuation center updated');
      return { ok: true, id: item.id };
    } else {
      const id = `ec-${Date.now()}`;
      const created: EvacuationCenter = {
        id,
        centerName: item.centerName || 'New Evacuation Center',
        municipality: item.municipality || 'Malvar',
        linkedAffectedAreaId: item.linkedAffectedAreaId || '',
        address: item.address || '',
        capacity: Number(item.capacity ?? 150),
        checkedIn: 0,
        status: item.status || 'Open',
        archetype: item.archetype || 'civic-complex',
        terrain: item.terrain || 'inland',
        roofColor: item.roofColor || '#334155',
        accentColor: item.accentColor || '#F59E0B',
        facilities: item.facilities || 'Drinking water, Toilets, First aid',
        contactPhone: item.contactPhone || '',
        verifiedByStaff: item.verifiedByStaff ?? true,
        lat: item.lat ?? 14.045,
        lng: item.lng ?? 121.158,
        photoUrl: item.photoUrl,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        evacuationCenters: [created, ...prev.evacuationCenters],
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Evacuation centers',
            action: 'Created',
            recordTitle: created.centerName,
            summary: `Registered evacuation center in ${created.municipality} (capacity ${created.capacity}).`,
          }),
          ...prev.activityLogs,
        ],
      }));
      void persistShelterToFirestore(created);
      showToast('Evacuation center created');
      return { ok: true, id };
    }
  };

  const deleteEvacuationCenter = (id: string) => {
    const existing = stateRef.current.evacuationCenters.find((x) => x.id === id);
    if (!existing) return;
    setState((prev) => ({
      ...prev,
      evacuationCenters: prev.evacuationCenters.filter((x) => x.id !== id),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Evacuation centers',
          action: 'Deleted',
          recordTitle: existing.centerName,
          summary: `Removed evacuation center ${existing.centerName}.`,
        }),
        ...prev.activityLogs,
      ],
    }));
    void deleteShelterFromFirestore(id);
    showToast('Evacuation center deleted', 'info');
  };

  const updateShelterCustomPhoto: ResilinkContextValue['updateShelterCustomPhoto'] = async (
    shelterId,
    slot,
    photoUrl
  ) => {
    const existing = stateRef.current.evacuationCenters.find((x) => x.id === shelterId);
    if (!existing) return { ok: false, error: 'Evacuation center not found' };

    const trimmed = typeof photoUrl === 'string' ? photoUrl.trim() : '';
    const nextPhotos: ShelterCustomPhotos = { ...(existing.customPhotos || {}) };
    if (trimmed) {
      nextPhotos[slot] = trimmed;
    } else {
      delete nextPhotos[slot];
    }
    const cleanPhotos = sanitizeCustomPhotosMap(nextPhotos);

    const localMap = readLocalShelterCustomPhotos();
    if (cleanPhotos) {
      localMap[shelterId] = cleanPhotos;
    } else {
      delete localMap[shelterId];
    }
    writeLocalShelterCustomPhotos(localMap);

    const now = nowIso();
    setState((prev) => ({
      ...prev,
      evacuationCenters: prev.evacuationCenters.map((c) =>
        c.id === shelterId
          ? {
              ...c,
              customPhotos: cleanPhotos,
              updatedAt: now,
            }
          : c
      ),
    }));
    broadcastSync('SHELTER_PHOTO_UPDATED', { shelterId, slot });

    if (isFirebaseConfigured && db && !isOffline) {
      try {
        const slotDocRef = doc(db, 'evacuation_centers', shelterId, 'photos', slot);
        if (trimmed) {
          await setDoc(slotDocRef, {
            slot,
            url: trimmed,
            centerId: shelterId,
            centerName: existing.centerName,
            municipality: existing.municipality,
            source: 'Verified On-Site Upload',
            updatedAt: serverTimestamp(),
          });
        } else {
          await deleteDoc(slotDocRef);
        }

        await setDoc(doc(db, 'agapay_shelters', shelterId), {
          id: shelterId,
          centerName: existing.centerName,
          municipality: existing.municipality,
          customPhotos: cleanPhotos || {},
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('[AGAPAY] Firestore shelter photo write error:', err);
        showToast('Saved locally — cloud sync will retry when available', 'info');
        return { ok: true, id: shelterId };
      }
    }

    showToast(trimmed ? 'Real site photo saved & synced' : 'Reverted to automatic facility lookup');
    return { ok: true, id: shelterId };
  };

  // --- AFFECTED AREAS ---
  const saveAffectedArea: ResilinkContextValue['saveAffectedArea'] = (item) => {
    const now = nowIso();
    if (isOffline) {
      const queueId = `outbox-area-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const entry: OfflineOutboxItem = {
        id: queueId,
        kind: 'staff_area',
        title: item.areaName || 'Affected Area Update',
        summary: `Hazard zone (${item.alertLevel || 'Watch'} · ${item.status || 'Monitoring'} · ${Number(item.reportedSurfaceDepthFt ?? 0).toFixed(1)} ft) queued for DMAD sync`,
        municipality: item.municipality || 'Malvar',
        department: 'DMAD',
        authorName: activeUser.fullName,
        authorRole: activeUser.role,
        status: 'Queued Locally (Waiting for Signal)',
        createdAt: now,
        payload: { item },
      };
      setStaffOfflineOutbox((prev) => [entry, ...prev]);
      showToast('Offline: Affected area queued locally (Waiting for Signal)', 'info');
      return { ok: true, id: queueId, queuedOffline: true };
    }
    if (item.id) {
      setState((prev) => {
        const existing = prev.affectedAreas.find((x) => x.id === item.id);
        if (!existing) return prev;
        const updated: AffectedArea = {
          ...existing,
          ...item,
          reportedSurfaceDepthFt: Number(item.reportedSurfaceDepthFt ?? existing.reportedSurfaceDepthFt),
          updatedAt: now,
        };
        const areaNotif: StaffNotification[] =
          updated.alertLevel === 'Warning' || updated.alertLevel === 'Severe'
            ? [
                {
                  id: `notif-area-${Date.now()}`,
                  title: `Affected area alert (${updated.alertLevel}): ${updated.areaName}`,
                  message: `${updated.municipality} hazard status is ${updated.status} (${updated.reportedSurfaceDepthFt} ft depth).`,
                  priority: 'High',
                  status: 'Unread',
                  category: 'Affected areas',
                  municipality: updated.municipality,
                  targetDepartment: 'DMAD',
                  lastUpdate: now,
                },
              ]
            : [];
        return {
          ...prev,
          affectedAreas: prev.affectedAreas.map((x) => (x.id === item.id ? updated : x)),
          notifications: [...areaNotif, ...prev.notifications],
          activityLogs: [
            makeAuditEntry(activeUser, {
              module: 'Affected areas',
              action: 'Updated',
              recordTitle: updated.areaName,
              summary: `Updated hazard zone (${updated.alertLevel}, ${updated.status}).`,
              previousValues: { alertLevel: existing.alertLevel, status: existing.status },
              currentValues: { alertLevel: updated.alertLevel, status: updated.status },
            }),
            ...prev.activityLogs,
          ],
        };
      });
      showToast('Affected area updated');
      return { ok: true, id: item.id };
    } else {
      const id = `area-${Date.now()}`;
      const created: AffectedArea = {
        id,
        areaName: item.areaName || 'New Monitored Zone',
        municipality: item.municipality || 'Malvar',
        alertLevel: item.alertLevel || 'Watch',
        reportedSurfaceDepthFt: Number(item.reportedSurfaceDepthFt ?? 0),
        status: item.status || 'Monitoring',
        publicAdvisory: item.publicAdvisory || '',
        locationVerifiedByStaff: item.locationVerifiedByStaff ?? true,
        lat: item.lat ?? 14.045,
        lng: item.lng ?? 121.158,
        photoUrl: item.photoUrl,
        updatedAt: now,
      };
      const createAreaNotif: StaffNotification[] =
        created.alertLevel === 'Warning' || created.alertLevel === 'Severe' || created.status === 'Affected'
          ? [
              {
                id: `notif-area-${Date.now()}`,
                title: `New affected area alert: ${created.areaName}`,
                message: `${created.municipality} logged at ${created.alertLevel} (${created.status}).`,
                priority: created.alertLevel === 'Severe' ? 'High' : 'Normal',
                status: 'Unread',
                category: 'Affected areas',
                municipality: created.municipality,
                targetDepartment: 'DMAD',
                lastUpdate: now,
              },
            ]
          : [];
      setState((prev) => ({
        ...prev,
        affectedAreas: [created, ...prev.affectedAreas],
        notifications: [...createAreaNotif, ...prev.notifications],
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Affected areas',
            action: 'Created',
            recordTitle: created.areaName,
            summary: `Added hazard zone in ${created.municipality} (${created.alertLevel}).`,
          }),
          ...prev.activityLogs,
        ],
      }));
      showToast('Affected area created');
      return { ok: true, id };
    }
  };

  const deleteAffectedArea = (id: string) => {
    const existing = state.affectedAreas.find((x) => x.id === id);
    if (!existing) return;
    setState((prev) => ({
      ...prev,
      affectedAreas: prev.affectedAreas.filter((x) => x.id !== id),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Affected areas',
          action: 'Deleted',
          recordTitle: existing.areaName,
          summary: `Removed affected area ${existing.areaName}.`,
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast('Affected area deleted', 'info');
  };

  // --- ROADS ---
  const saveRoad: ResilinkContextValue['saveRoad'] = (item, isPublicCitizen = false) => {
    const now = nowIso();
    if (isOffline) {
      const queueId = `outbox-road-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const isGuestQueue = isPublicCitizen || isPublicPortal || publicPreviewMode;
      const entry: OfflineOutboxItem = {
        id: queueId,
        kind: isPublicCitizen ? 'citizen_roadblock' : 'staff_road',
        title: item.roadName || 'Road Condition Report',
        summary: `${item.roadStatus || 'Watch'} road status (Car: ${item.carAccess || 'Restricted'}, Motorcycle: ${item.motorcycleAccess || 'Closed'}) queued for DMAD sync`,
        municipality: item.municipality || 'Malvar',
        department: 'DMAD',
        authorName: isPublicCitizen ? 'Community Citizen' : activeUser.fullName,
        authorRole: isPublicCitizen ? 'Community Reporter' : activeUser.role,
        status: 'Queued Locally (Waiting for Signal)',
        createdAt: now,
        payload: { item, isPublicCitizen },
      };
      if (isGuestQueue) {
        setOfflineOutbox((prev) => [entry, ...prev]);
      } else {
        setStaffOfflineOutbox((prev) => [entry, ...prev]);
      }
      showToast('Offline: Road condition queued locally (Waiting for Signal)', 'info');
      return { ok: true, id: queueId, queuedOffline: true };
    }
    if (item.id) {
      setState((prev) => {
        const existing = prev.roads.find((x) => x.id === item.id);
        if (!existing) return prev;
        const updated: RoadCondition = {
          ...existing,
          ...item,
          reportedDepthFt: Number(item.reportedDepthFt ?? existing.reportedDepthFt),
          updatedAt: now,
        };
        const roadUpdateNotif: StaffNotification[] =
          updated.roadStatus !== existing.roadStatus
            ? [
                {
                  id: `notif-road-${Date.now()}`,
                  title: `Roadblock status update: ${updated.roadName} (${updated.roadStatus})`,
                  message: `${updated.municipality} passability changed from ${existing.roadStatus} to ${updated.roadStatus}.`,
                  priority: updated.roadStatus === 'Closed' ? 'High' : 'Normal',
                  status: 'Unread',
                  category: 'Roadblocks & roads',
                  municipality: updated.municipality,
                  targetDepartment: 'DMAD',
                  lastUpdate: now,
                },
              ]
            : [];
        return {
          ...prev,
          roads: prev.roads.map((x) => (x.id === item.id ? updated : x)),
          notifications: [...roadUpdateNotif, ...prev.notifications],
          activityLogs: [
            makeAuditEntry(activeUser, {
              module: 'Roadblocks & roads',
              action: 'Updated',
              recordTitle: updated.roadName,
              summary: `Updated road status to ${updated.roadStatus} (Car: ${updated.carAccess}, Motorcycle: ${updated.motorcycleAccess}).`,
              previousValues: {
                roadStatus: existing.roadStatus,
                carAccess: existing.carAccess,
                motorcycleAccess: existing.motorcycleAccess,
              },
              currentValues: {
                roadStatus: updated.roadStatus,
                carAccess: updated.carAccess,
                motorcycleAccess: updated.motorcycleAccess,
              },
            }),
            ...prev.activityLogs,
          ],
        };
      });
      showToast('Road condition updated');
      return { ok: true, id: item.id };
    } else {
      const id = `road-${Date.now()}`;
      const created: RoadCondition = {
        id,
        roadName: item.roadName || 'Unnamed Highway / Street',
        municipality: item.municipality || 'Malvar',
        roadStatus: item.roadStatus || 'Watch',
        reportedDepthFt: Number(item.reportedDepthFt ?? 0),
        carAccess: item.carAccess || 'Restricted',
        motorcycleAccess: item.motorcycleAccess || 'Closed',
        travelAdvisory: item.travelAdvisory || '',
        published: item.published ?? true,
        lat: item.lat ?? 14.045,
        lng: item.lng ?? 121.158,
        photoUrl: item.photoUrl,
        updatedAt: now,
      };
      const roadCreateNotif: StaffNotification = {
        id: `notif-road-${Date.now()}`,
        title: isPublicCitizen
          ? `Citizen roadblock report: ${created.roadName}`
          : `Roadblock logged: ${created.roadName} (${created.roadStatus})`,
        message: `${created.municipality} · Car: ${created.carAccess}, Motorcycle: ${created.motorcycleAccess}.`,
        priority: created.roadStatus === 'Closed' || isPublicCitizen ? 'High' : 'Normal',
        status: 'Unread',
        category: 'Roadblocks & roads',
        municipality: created.municipality,
        targetDepartment: 'DMAD',
        lastUpdate: now,
      };
      setState((prev) => ({
        ...prev,
        roads: [created, ...prev.roads],
        notifications: [roadCreateNotif, ...prev.notifications],
        activityLogs: [
          {
            id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: now,
            actorName: isPublicCitizen ? 'Community Citizen' : activeUser.fullName,
            actorRole: isPublicCitizen ? 'Department Staff' : activeUser.role,
            department: isPublicCitizen ? 'DMAD' : activeUser.department,
            module: 'Roadblocks & roads',
            action: 'Created',
            recordTitle: created.roadName,
            summary: isPublicCitizen
              ? `Community roadblock report submitted (${created.roadStatus}) in ${created.municipality}.`
              : `Added road condition record (${created.roadStatus}).`,
          },
          ...prev.activityLogs,
        ],
      }));
      showToast(
        isPublicCitizen
          ? 'Roadblock report published to Roadblocks & roads'
          : 'Road condition created'
      );
      return { ok: true, id };
    }
  };

  const deleteRoad = (id: string) => {
    const existing = state.roads.find((x) => x.id === id);
    if (!existing) return;
    setState((prev) => ({
      ...prev,
      roads: prev.roads.filter((x) => x.id !== id),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Roadblocks & roads',
          action: 'Deleted',
          recordTitle: existing.roadName,
          summary: `Removed road condition ${existing.roadName}.`,
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast('Road condition deleted', 'info');
  };

  // --- PUBLIC ALERTS ---
  const savePublicAlert: ResilinkContextValue['savePublicAlert'] = (item) => {
    const now = nowIso();
    const areaObj = state.affectedAreas.find((a) => a.id === item.areaId);
    const municipality = item.municipality || areaObj?.municipality || 'Malvar';
    const areaName = areaObj ? areaObj.areaName : item.areaName || `${municipality} Area`;
    const canApprovePublish =
      activeUser.role === 'Executive Director' ||
      activeUser.department === 'EXEC' ||
      (activeUser.role === 'Department Head' && activeUser.department === 'CAID');

    const resolvedPublish = canApprovePublish
      ? item.publishToPublicDashboard ?? true
      : false;
    const resolvedApproval: PublicAlert['approvalStatus'] = resolvedPublish
      ? 'Approved'
      : canApprovePublish && item.approvalStatus === 'Approved'
      ? 'Approved'
      : 'Pending Head Review';

    if (item.id) {
      const existing = stateRef.current.publicAlerts.find((x) => x.id === item.id);
      if (!existing) return { ok: false, error: 'Public alert not found' };
      const updated: PublicAlert = {
        ...existing,
        ...item,
        areaName,
        municipality,
        publishToPublicDashboard: canApprovePublish
          ? item.publishToPublicDashboard ?? existing.publishToPublicDashboard
          : false,
        approvalStatus: canApprovePublish ? resolvedApproval : 'Pending Head Review',
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        publicAlerts: prev.publicAlerts.map((x) => (x.id === item.id ? updated : x)),
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Public alerts',
            action: 'Updated',
            recordTitle: updated.alertTitle,
            summary: `Updated alert (${updated.alertLevel}, Status: ${updated.approvalStatus}).`,
            previousValues: { publishToPublicDashboard: existing.publishToPublicDashboard },
            currentValues: { publishToPublicDashboard: updated.publishToPublicDashboard },
          }),
          ...prev.activityLogs,
        ],
      }));
      void persistAdvisoryToFirestore(updated);
      showToast(
        canApprovePublish
          ? 'Public alert updated'
          : 'Alert draft saved — Pending CAID Head review'
      );
      return { ok: true, id: item.id };
    } else {
      const id = `alert-${Date.now()}`;
      const created: PublicAlert = {
        id,
        alertTitle: item.alertTitle || 'Official Advisory',
        areaId: item.areaId || '',
        areaName,
        municipality,
        alertLevel: item.alertLevel || 'Watch',
        alertType: item.alertType || 'Flood',
        publicMessage: item.publicMessage || '',
        guidance: item.guidance || 'Follow verified local emergency instructions.',
        publishToPublicDashboard: resolvedPublish,
        approvalStatus: resolvedApproval,
        createdAt: now,
        updatedAt: now,
      };
      const draftNotif: StaffNotification[] =
        created.approvalStatus === 'Pending Head Review'
          ? [
              {
                id: `notif-alert-${Date.now()}`,
                title: `Public advisory draft awaiting CAID Head review: ${created.alertTitle}`,
                message: `${activeUser.fullName} submitted a ${created.alertLevel} advisory draft for ${created.municipality}.`,
                priority: created.alertLevel === 'Severe' ? 'High' : 'Normal',
                status: 'Unread',
                category: 'Public alerts',
                municipality: created.municipality,
                targetDepartment: 'CAID',
                lastUpdate: now,
              },
            ]
          : [];
      setState((prev) => ({
        ...prev,
        publicAlerts: [created, ...prev.publicAlerts],
        notifications: [...draftNotif, ...prev.notifications],
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Public alerts',
            action: 'Created',
            recordTitle: created.alertTitle,
            summary: canApprovePublish
              ? `Created & published public alert (${created.alertLevel}) for ${created.municipality}.`
              : `Drafted alert (${created.alertLevel}) — Pending CAID Head review.`,
          }),
          ...prev.activityLogs,
        ],
      }));
      void persistAdvisoryToFirestore(created);
      showToast(
        canApprovePublish
          ? 'Public alert created'
          : 'Alert saved as Draft · Pending Head Review'
      );
      return { ok: true, id };
    }
  };

  const deletePublicAlert = (id: string) => {
    const existing = stateRef.current.publicAlerts.find((x) => x.id === id);
    if (!existing) return;
    setState((prev) => ({
      ...prev,
      publicAlerts: prev.publicAlerts.filter((x) => x.id !== id),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Public alerts',
          action: 'Deleted',
          recordTitle: existing.alertTitle,
          summary: `Removed public alert ${existing.alertTitle}.`,
        }),
        ...prev.activityLogs,
      ],
    }));
    void deleteAdvisoryFromFirestore(id);
    showToast('Public alert deleted', 'info');
  };

  // --- COMMUNITY UPDATES ---
  const saveCommunityUpdate: ResilinkContextValue['saveCommunityUpdate'] = (item) => {
    const now = nowIso();
    const canApprovePublish =
      activeUser.role === 'Executive Director' ||
      activeUser.department === 'EXEC' ||
      (activeUser.role === 'Department Head' && activeUser.department === 'CAID');

    const resolvedStatus: CommunityUpdate['publicationStatus'] = canApprovePublish
      ? item.publicationStatus || 'Published'
      : 'Draft';
    const resolvedPublic = canApprovePublish
      ? item.publicPost ?? resolvedStatus === 'Published'
      : false;
    const resolvedApproval: CommunityUpdate['approvalStatus'] =
      resolvedStatus === 'Published' ? 'Approved' : 'Pending Head Review';

    if (item.id) {
      setState((prev) => {
        const existing = prev.communityUpdates.find((x) => x.id === item.id);
        if (!existing) return prev;
        const updated: CommunityUpdate = {
          ...existing,
          ...item,
          publicationStatus: canApprovePublish
            ? item.publicationStatus || existing.publicationStatus
            : 'Draft',
          publicPost: canApprovePublish
            ? item.publicPost ?? existing.publicPost
            : false,
          approvalStatus: canApprovePublish ? resolvedApproval : 'Pending Head Review',
          lastUpdate: now,
        };
        return {
          ...prev,
          communityUpdates: prev.communityUpdates.map((x) => (x.id === item.id ? updated : x)),
          activityLogs: [
            makeAuditEntry(activeUser, {
              module: 'Community updates',
              action: 'Updated',
              recordTitle: updated.postTitle,
              summary: `Updated community post (${updated.publicationStatus}).`,
              previousValues: { publicationStatus: existing.publicationStatus },
              currentValues: { publicationStatus: updated.publicationStatus },
            }),
            ...prev.activityLogs,
          ],
        };
      });
      showToast(
        canApprovePublish
          ? 'Community update saved'
          : 'Draft saved — Pending CAID Head review'
      );
      return { ok: true, id: item.id };
    } else {
      const id = `post-${Date.now()}`;
      const created: CommunityUpdate = {
        id,
        postTitle: item.postTitle || 'Field Update',
        municipality: item.municipality || 'Malvar',
        barangay: item.barangay || '',
        landmark: item.landmark || '',
        updateType: item.updateType || 'Flood',
        authorUnit: item.authorUnit || `${item.municipality || 'Batangas'} Response Unit`,
        summary: item.summary || '',
        photoCaption: item.photoCaption || '',
        photoUrl: item.photoUrl,
        publicPost: resolvedPublic,
        publicationStatus: resolvedStatus,
        approvalStatus: resolvedApproval,
        photoPrivacyConfirmed: item.photoPrivacyConfirmed ?? true,
        lat: item.lat,
        lng: item.lng,
        linkedCenterId: item.linkedCenterId,
        lastUpdate: now,
        createdAt: now,
      };
      setState((prev) => ({
        ...prev,
        communityUpdates: [created, ...prev.communityUpdates],
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Community updates',
            action: 'Created',
            recordTitle: created.postTitle,
            summary: `Created ${created.publicationStatus} post for ${created.municipality}.`,
          }),
          ...prev.activityLogs,
        ],
      }));
      showToast(
        canApprovePublish
          ? 'Community update posted'
          : 'Community update saved as Draft · Pending Head Review'
      );
      return { ok: true, id };
    }
  };

  const deleteCommunityUpdate = (id: string) => {
    const existing = state.communityUpdates.find((x) => x.id === id);
    if (!existing) return;
    setState((prev) => ({
      ...prev,
      communityUpdates: prev.communityUpdates.filter((x) => x.id !== id),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Community updates',
          action: 'Deleted',
          recordTitle: existing.postTitle,
          summary: `Removed community update ${existing.postTitle}.`,
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast('Community update deleted', 'info');
  };

  // --- RELIEF INVENTORY ---
  const saveReliefItem: ResilinkContextValue['saveReliefItem'] = (item) => {
    const now = nowIso();
    if (item.id) {
      setState((prev) => {
        const existing = prev.reliefInventory.find((x) => x.id === item.id);
        if (!existing) return prev;
        const updated: ReliefItem = {
          ...existing,
          ...item,
          unitsInStock: Number(item.unitsInStock ?? existing.unitsInStock),
          lowStockThreshold: Number(item.lowStockThreshold ?? existing.lowStockThreshold),
          updatedAt: now,
        };
        const lowStockNotif: StaffNotification[] =
          updated.unitsInStock <= updated.lowStockThreshold
            ? [
                {
                  id: `notif-inv-${Date.now()}`,
                  title: `Low-stock warning: ${updated.itemName} (${updated.unitsInStock} ${updated.unit})`,
                  message: `Inventory fell to or below threshold (${updated.lowStockThreshold}) at ${updated.storageLocation}.`,
                  priority: 'High',
                  status: 'Unread',
                  category: 'Relief inventory',
                  municipality: 'All Batangas',
                  targetDepartment: 'EORMD',
                  lastUpdate: now,
                },
              ]
            : [];
        return {
          ...prev,
          reliefInventory: prev.reliefInventory.map((x) => (x.id === item.id ? updated : x)),
          notifications: [...lowStockNotif, ...prev.notifications],
          activityLogs: [
            makeAuditEntry(activeUser, {
              module: 'Relief inventory',
              action: 'Updated',
              recordTitle: updated.itemName,
              summary: `Updated stock to ${updated.unitsInStock} ${updated.unit}.`,
              previousValues: { unitsInStock: existing.unitsInStock },
              currentValues: { unitsInStock: updated.unitsInStock },
            }),
            ...prev.activityLogs,
          ],
        };
      });
      showToast('Inventory item updated');
      return { ok: true, id: item.id };
    } else {
      const id = `inv-${Date.now()}`;
      const created: ReliefItem = {
        id,
        itemName: item.itemName || 'New Supply Item',
        category: item.category || 'Food',
        unitsInStock: Number(item.unitsInStock ?? 0),
        unit: item.unit || 'units',
        lowStockThreshold: Number(item.lowStockThreshold ?? 50),
        storageLocation: item.storageLocation || 'Provincial Warehouse A',
        expiryDate: item.expiryDate || '',
        stockCondition: item.stockCondition || 'Good',
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        reliefInventory: [created, ...prev.reliefInventory],
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Relief inventory',
            action: 'Created',
            recordTitle: created.itemName,
            summary: `Added ${created.unitsInStock} ${created.unit} at ${created.storageLocation}.`,
          }),
          ...prev.activityLogs,
        ],
      }));
      showToast('Inventory item added');
      return { ok: true, id };
    }
  };

  const deleteReliefItem = (id: string) => {
    const existing = state.reliefInventory.find((x) => x.id === id);
    if (!existing) return;
    setState((prev) => ({
      ...prev,
      reliefInventory: prev.reliefInventory.filter((x) => x.id !== id),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Relief inventory',
          action: 'Deleted',
          recordTitle: existing.itemName,
          summary: `Removed inventory item ${existing.itemName}.`,
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast('Inventory item deleted', 'info');
  };

  // --- INCOMING SUPPLIES (Adds received quantity to Relief inventory) ---
  const saveIncomingSupply: ResilinkContextValue['saveIncomingSupply'] = (item) => {
    const now = nowIso();
    const qty = Number(item.receivedQuantity ?? 0);
    if (qty <= 0) {
      return { ok: false, error: 'Received quantity must be greater than zero.' };
    }
    const targetItem = state.reliefInventory.find((i) => i.id === item.reliefItemId);
    if (!targetItem) {
      return { ok: false, error: 'Select a valid relief inventory item.' };
    }

    if (item.id) {
      setState((prev) => {
        const existing = prev.incomingSupplies.find((x) => x.id === item.id);
        if (!existing) return prev;
        const delta = qty - existing.receivedQuantity;
        const updated: IncomingSupply = {
          ...existing,
          ...item,
          reliefItemName: targetItem.itemName,
          receivedQuantity: qty,
        };
        return {
          ...prev,
          incomingSupplies: prev.incomingSupplies.map((x) => (x.id === item.id ? updated : x)),
          reliefInventory: prev.reliefInventory.map((inv) =>
            inv.id === existing.reliefItemId
              ? { ...inv, unitsInStock: Math.max(0, inv.unitsInStock + delta), updatedAt: now }
              : inv
          ),
          activityLogs: [
            makeAuditEntry(activeUser, {
              module: 'Incoming supplies',
              action: 'Updated',
              recordTitle: `${targetItem.itemName} (+${qty})`,
              summary: `Updated supply receipt from ${updated.donorSource}.`,
            }),
            ...prev.activityLogs,
          ],
        };
      });
      showToast('Supply receipt updated & stock adjusted');
      return { ok: true, id: item.id };
    } else {
      const id = `sup-${Date.now()}`;
      const created: IncomingSupply = {
        id,
        reliefItemId: targetItem.id,
        reliefItemName: targetItem.itemName,
        receivedQuantity: qty,
        donorSource: item.donorSource || 'Donor / Augmentation',
        receivedDate: item.receivedDate || now.slice(0, 10),
        receiptNotes: item.receiptNotes || '',
        municipality: item.municipality || 'Batangas City',
        createdAt: now,
      };
      setState((prev) => ({
        ...prev,
        incomingSupplies: [created, ...prev.incomingSupplies],
        reliefInventory: prev.reliefInventory.map((inv) =>
          inv.id === targetItem.id
            ? { ...inv, unitsInStock: inv.unitsInStock + qty, updatedAt: now }
            : inv
        ),
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Incoming supplies',
            action: 'Created',
            recordTitle: `${targetItem.itemName} (+${qty} ${targetItem.unit})`,
            summary: `Logged incoming delivery from ${created.donorSource} and added ${qty} ${targetItem.unit} to stock.`,
            previousValues: { unitsInStock: targetItem.unitsInStock },
            currentValues: { unitsInStock: targetItem.unitsInStock + qty },
          }),
          ...prev.activityLogs,
        ],
      }));
      showToast(`Added +${qty} ${targetItem.unit} to ${targetItem.itemName}`);
      return { ok: true, id };
    }
  };

  const deleteIncomingSupply = (id: string) => {
    const existing = state.incomingSupplies.find((x) => x.id === id);
    if (!existing) return;
    setState((prev) => ({
      ...prev,
      incomingSupplies: prev.incomingSupplies.filter((x) => x.id !== id),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Incoming supplies',
          action: 'Deleted',
          recordTitle: existing.reliefItemName,
          summary: `Removed incoming supply receipt (${existing.receivedQuantity} from ${existing.donorSource}).`,
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast('Supply receipt deleted', 'info');
  };

  // --- RELIEF DISTRIBUTION (Deducts stock once on Dispatched/Delivered, restores on Cancelled) ---
  const saveReliefDistribution: ResilinkContextValue['saveReliefDistribution'] = (item) => {
    const now = nowIso();
    const qty = Number(item.quantity ?? 0);
    if (qty <= 0) {
      return { ok: false, error: 'Distribution quantity must be greater than zero.' };
    }
    const targetItem = state.reliefInventory.find((i) => i.id === item.reliefItemId);
    if (!targetItem) {
      return { ok: false, error: 'Please select a valid relief inventory item.' };
    }

    const recipientType = item.recipientType || 'Evacuation Center';
    const center = state.evacuationCenters.find((c) => c.id === item.evacuationCenterId);
    const hh = state.households.find((h) => h.id === item.householdId);
    const municipality =
      recipientType === 'Evacuation Center'
        ? center?.municipality || 'Batangas City'
        : hh?.municipality || 'Malvar';

    const isEormdHead =
      activeUser.role === 'Executive Director' ||
      activeUser.department === 'EXEC' ||
      (activeUser.role === 'Department Head' && activeUser.department === 'EORMD');
    const existing = item.id ? state.reliefDistributions.find((d) => d.id === item.id) : undefined;
    const requestedStatus = item.status || 'Pending';
    const nextStatus = isEormdHead
      ? requestedStatus
      : existing?.approvalStatus === 'Approved'
      ? requestedStatus
      : 'Pending';
    const nextApprovalStatus: ReliefDistribution['approvalStatus'] = isEormdHead
      ? 'Approved'
      : 'Pending Head Approval';

    const shouldBeDeducted = nextStatus === 'Dispatched' || nextStatus === 'Delivered';
    const wasDeducted = existing?.stockDeducted ?? false;

    // Validate available stock if deducting now
    if (shouldBeDeducted && !wasDeducted && targetItem.unitsInStock < qty) {
      return {
        ok: false,
        error: `Insufficient stock for ${targetItem.itemName}. Available: ${targetItem.unitsInStock} ${targetItem.unit}, requested: ${qty}.`,
      };
    }

    let stockDelta = 0;
    let nextStockDeducted = wasDeducted;
    if (!wasDeducted && shouldBeDeducted) {
      stockDelta = -qty;
      nextStockDeducted = true;
    } else if (wasDeducted && nextStatus === 'Cancelled') {
      stockDelta = existing ? existing.quantity : qty;
      nextStockDeducted = false;
    }

    const id = item.id || `dist-${Date.now()}`;
    const savedDist: ReliefDistribution = {
      id,
      reliefItemId: targetItem.id,
      reliefItemName: targetItem.itemName,
      quantity: qty,
      recipientType,
      evacuationCenterId: recipientType === 'Evacuation Center' ? center?.id : undefined,
      evacuationCenterName: recipientType === 'Evacuation Center' ? center?.centerName : undefined,
      householdId: recipientType === 'Household' ? hh?.id : undefined,
      householdLabel: recipientType === 'Household' ? hh?.householdLabel : undefined,
      municipality,
      status: nextStatus,
      approvalStatus: nextApprovalStatus,
      stockDeducted: nextStockDeducted,
      notes: item.notes || '',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    setState((prev) => {
      const nextInventory =
        stockDelta !== 0
          ? prev.reliefInventory.map((inv) =>
              inv.id === targetItem.id
                ? { ...inv, unitsInStock: Math.max(0, inv.unitsInStock + stockDelta), updatedAt: now }
                : inv
            )
          : prev.reliefInventory;
      const updatedInvItem = nextInventory.find((inv) => inv.id === targetItem.id);
      const distNotifs: StaffNotification[] = [];
      if (!existing && savedDist.approvalStatus === 'Pending Head Approval') {
        distNotifs.push({
          id: `notif-dist-${Date.now()}`,
          title: `Relief distribution request: ${qty} ${targetItem.unit} ${targetItem.itemName}`,
          message: `Requested for ${center?.centerName || hh?.householdLabel || municipality}. Awaiting EORMD Head approval.`,
          priority: 'High',
          status: 'Unread',
          category: 'Relief distribution',
          municipality,
          targetDepartment: 'EORMD',
          lastUpdate: now,
        });
      }
      if (
        stockDelta < 0 &&
        updatedInvItem &&
        updatedInvItem.unitsInStock <= updatedInvItem.lowStockThreshold
      ) {
        distNotifs.unshift({
          id: `notif-low-${Date.now() + 1}`,
          title: `Low-stock warning: ${updatedInvItem.itemName} (${updatedInvItem.unitsInStock} ${updatedInvItem.unit})`,
          message: `Dispatch lowered stock below threshold (${updatedInvItem.lowStockThreshold}) at ${updatedInvItem.storageLocation}.`,
          priority: 'High',
          status: 'Unread',
          category: 'Relief inventory',
          municipality: 'All Batangas',
          targetDepartment: 'EORMD',
          lastUpdate: now,
        });
      }
      return {
        ...prev,
        reliefDistributions: existing
          ? prev.reliefDistributions.map((x) => (x.id === id ? savedDist : x))
          : [savedDist, ...prev.reliefDistributions],
        reliefInventory: nextInventory,
        notifications: [...distNotifs, ...prev.notifications],
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Relief distribution',
            action: nextStatus === 'Dispatched' ? 'Dispatched' : existing ? 'Updated' : 'Created',
            recordTitle: `${qty} ${targetItem.unit} ${targetItem.itemName}`,
            summary:
              stockDelta < 0
                ? `Marked ${nextStatus} to ${center?.centerName || hh?.householdLabel} and deducted ${qty} ${targetItem.unit} from stock.`
                : stockDelta > 0
                ? `Marked Cancelled and restored ${stockDelta} ${targetItem.unit} back to stock.`
                : `${existing ? 'Updated' : 'Planned'} relief distribution (${nextStatus}).`,
            previousValues: existing
              ? { status: existing.status, unitsInStock: targetItem.unitsInStock }
              : undefined,
            currentValues: {
              status: nextStatus,
              unitsInStock: targetItem.unitsInStock + stockDelta,
            },
          }),
          ...prev.activityLogs,
        ],
      };
    });

    if (stockDelta < 0) {
      showToast(`Dispatched ${qty} ${targetItem.unit} — inventory deducted`);
    } else if (stockDelta > 0) {
      showToast(`Distribution cancelled — ${stockDelta} ${targetItem.unit} restored to inventory`, 'info');
    } else {
      showToast(existing ? 'Distribution updated' : 'Distribution planned');
    }
    return { ok: true, id };
  };

  const deleteReliefDistribution = (id: string) => {
    const existing = state.reliefDistributions.find((x) => x.id === id);
    if (!existing) return;
    setState((prev) => ({
      ...prev,
      reliefDistributions: prev.reliefDistributions.filter((x) => x.id !== id),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Relief distribution',
          action: 'Deleted',
          recordTitle: existing.reliefItemName,
          summary: `Removed distribution record (${existing.quantity} units).`,
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast('Distribution record deleted', 'info');
  };

  // --- HOTLINES ---
  const saveHotline: ResilinkContextValue['saveHotline'] = (item) => {
    const now = nowIso();
    if (item.id) {
      setState((prev) => {
        const existing = prev.hotlines.find((x) => x.id === item.id);
        if (!existing) return prev;
        const updated: Hotline = { ...existing, ...item, updatedAt: now };
        return {
          ...prev,
          hotlines: prev.hotlines.map((x) => (x.id === item.id ? updated : x)),
          activityLogs: [
            makeAuditEntry(activeUser, {
              module: 'Hotlines',
              action: 'Updated',
              recordTitle: updated.serviceName,
              summary: `Updated hotline (${updated.phoneNumber}, ${updated.serviceCoverage}).`,
            }),
            ...prev.activityLogs,
          ],
        };
      });
      showToast('Hotline updated');
      return { ok: true, id: item.id };
    } else {
      const id = `hot-${Date.now()}`;
      const created: Hotline = {
        id,
        serviceName: item.serviceName || 'Emergency Desk',
        serviceCoverage: item.serviceCoverage || 'Malvar',
        phoneNumber: item.phoneNumber || '',
        category: item.category || 'Rescue',
        hours: item.hours || '24/7 Dispatch',
        is24x7Confirmed: item.is24x7Confirmed ?? true,
        contactActive: item.contactActive ?? true,
        officeAddress: item.officeAddress || '',
        officialSourceUrl: item.officialSourceUrl || '',
        updatedAt: now,
      };
      const hotlineNotif: StaffNotification = {
        id: `notif-hot-${Date.now()}`,
        title: `New emergency hotline added: ${created.serviceName}`,
        message: `${created.phoneNumber} (${created.serviceCoverage}) registered in CAID Hotlines directory.`,
        priority: 'Normal',
        status: 'Unread',
        category: 'Hotlines',
        municipality: created.serviceCoverage,
        targetDepartment: 'CAID',
        lastUpdate: now,
      };
      setState((prev) => ({
        ...prev,
        hotlines: [created, ...prev.hotlines],
        notifications: [hotlineNotif, ...prev.notifications],
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Hotlines',
            action: 'Created',
            recordTitle: created.serviceName,
            summary: `Added hotline ${created.phoneNumber} for ${created.serviceCoverage}.`,
          }),
          ...prev.activityLogs,
        ],
      }));
      showToast('Hotline added');
      return { ok: true, id };
    }
  };

  const deleteHotline = (id: string) => {
    const existing = state.hotlines.find((x) => x.id === id);
    if (!existing) return;
    setState((prev) => ({
      ...prev,
      hotlines: prev.hotlines.filter((x) => x.id !== id),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Hotlines',
          action: 'Deleted',
          recordTitle: existing.serviceName,
          summary: `Removed hotline ${existing.serviceName}.`,
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast('Hotline deleted', 'info');
  };

  // --- PRIVATE NOTIFICATIONS ---
  const saveNotification: ResilinkContextValue['saveNotification'] = (item) => {
    const now = nowIso();
    const resolvedTargetDept: NotificationTargetDepartment = canSendCrossDepartmentNotification(
      activeUser
    )
      ? item.targetDepartment || activeUser.department
      : activeUser.department;

    const latestNotifs = readUnifiedNotificationsFromStorage() ?? stateRef.current.notifications;

    if (item.id) {
      let updatedNotif: StaffNotification | null = null;
      const nextNotifs = latestNotifs.map((n) => {
        if (n.id !== item.id) return n;
        updatedNotif = normalizeNotificationRecord({
          ...n,
          ...item,
          targetDepartment: resolvedTargetDept,
          targetDept: resolvedTargetDept,
          department: resolvedTargetDept,
          lastUpdate: now,
          timestamp: now,
        });
        return updatedNotif;
      });
      writeUnifiedNotificationsToStorage(nextNotifs);
      setState((prev) => ({
        ...prev,
        notifications: nextNotifs,
      }));
      broadcastSync('NOTIFICATIONS_UPDATED');
      if (updatedNotif) {
        void persistNotificationToFirestore(updatedNotif);
      }
      showToast('Notification updated');
      return { ok: true, id: item.id };
    } else {
      const id = `notif-${Date.now()}`;
      const created = normalizeNotificationRecord({
        id,
        title: item.title || 'Staff Alert',
        message: item.message || '',
        priority: item.priority || 'Normal',
        status: item.status || 'Unread',
        isRead: (item.status || 'Unread') === 'Read',
        category: item.category || 'Operations',
        municipality: item.municipality || 'All Batangas',
        targetDepartment: resolvedTargetDept,
        targetDept: resolvedTargetDept,
        department: resolvedTargetDept,
        createdAt: now,
        timestamp: now,
        lastUpdate: now,
      });
      const nextNotifs = prependNotificationsToUnifiedStorage([created], latestNotifs);
      setState((prev) => ({
        ...prev,
        notifications: nextNotifs,
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Private notifications',
            action: 'Created',
            recordTitle: created.title,
            summary: `Created ${created.priority} priority notification targeting ${created.targetDepartment}.`,
          }),
          ...prev.activityLogs,
        ],
      }));
      broadcastSync('NOTIFICATIONS_UPDATED');
      void persistNotificationToFirestore(created, { isCreate: true });
      showToast(`Notification dispatched to ${created.targetDepartment}`);
      return { ok: true, id };
    }
  };

  const markNotificationRead = (id: string) => {
    const latestNotifs = readUnifiedNotificationsFromStorage() ?? stateRef.current.notifications;
    let toggledNotif: StaffNotification | null = null;
    const nextNotifs = latestNotifs.map((n) => {
      if (n.id !== id) return n;
      const nextStatus: StaffNotification['status'] = n.status === 'Unread' ? 'Read' : 'Unread';
      toggledNotif = { ...n, status: nextStatus, isRead: nextStatus === 'Read' };
      return toggledNotif;
    });
    writeUnifiedNotificationsToStorage(nextNotifs);
    setState((prev) => ({
      ...prev,
      notifications: nextNotifs,
    }));
    broadcastSync('NOTIFICATIONS_UPDATED');
    if (toggledNotif) {
      void persistNotificationToFirestore(toggledNotif);
    }
  };

  const markAllNotificationsRead = (targetDeptFilter?: string) => {
    const latestNotifs = readUnifiedNotificationsFromStorage() ?? stateRef.current.notifications;
    const changedNotifs: StaffNotification[] = [];
    const nextNotifs = latestNotifs.map((n) => {
      if (!isNotificationVisibleToUser(n, activeUser)) return n;
      if (
        targetDeptFilter &&
        targetDeptFilter !== 'ALL' &&
        n.targetDepartment !== targetDeptFilter
      ) {
        return n;
      }
      if (n.status === 'Read' && n.isRead === true) return n;
      const updated = { ...n, status: 'Read' as const, isRead: true };
      changedNotifs.push(updated);
      return updated;
    });
    writeUnifiedNotificationsToStorage(nextNotifs);
    setState((prev) => ({
      ...prev,
      notifications: nextNotifs,
    }));
    broadcastSync('NOTIFICATIONS_UPDATED');
    changedNotifs.forEach((n) => {
      void persistNotificationToFirestore(n);
    });
    showToast('Scoped notifications marked as read', 'info');
  };

  const deleteNotification = (id: string) => {
    const latestNotifs = readUnifiedNotificationsFromStorage() ?? stateRef.current.notifications;
    const nextNotifs = latestNotifs.filter((n) => n.id !== id);
    writeUnifiedNotificationsToStorage(nextNotifs);
    setState((prev) => ({
      ...prev,
      notifications: nextNotifs,
    }));
    broadcastSync('NOTIFICATIONS_UPDATED');
    void deleteNotificationFromFirestore(id);
    showToast('Notification deleted', 'info');
  };

  // --- STAFF RBAC & HR ---
  const saveStaffMember: ResilinkContextValue['saveStaffMember'] = (item) => {
    const now = nowIso();
    const rawIdentifier = (item.username || '').trim();
    const derivedEmail =
      item.email !== undefined
        ? item.email.trim()
        : rawIdentifier.includes('@')
        ? rawIdentifier
        : '';

    if (item.id) {
      setState((prev) => {
        const existing = prev.staffMembers.find((s) => s.id === item.id);
        if (!existing) return prev;
        const nextRole = item.role || existing.role;
        const nextDept: DepartmentId =
          nextRole === 'Executive Director'
            ? 'EXEC'
            : item.department || existing.department;

        const updated: StaffMember = {
          ...existing,
          ...item,
          department: nextDept,
          role: nextRole,
          username: rawIdentifier || existing.username,
          email: derivedEmail || existing.email,
          password: item.password && item.password.trim() ? item.password : existing.password,
        };
        const isSecurityOrPermChange =
          existing.role !== updated.role ||
          existing.department !== updated.department ||
          existing.enabled !== updated.enabled;
        const staffNotif: StaffNotification = {
          id: `notif-isad-${Date.now()}`,
          title: isSecurityOrPermChange
            ? `Permission/account update: ${updated.fullName} (${updated.department} · ${updated.role})`
            : `Staff account updated: ${updated.fullName}`,
          message: `Account @${updated.username} is ${updated.enabled ? 'Enabled' : 'Disabled'} (${updated.department}).`,
          priority: isSecurityOrPermChange ? 'High' : 'Normal',
          status: 'Unread',
          category: 'Security & Accounts',
          municipality: 'All Batangas',
          targetDepartment: 'ISAD',
          lastUpdate: now,
        };
        return {
          ...prev,
          staffMembers: prev.staffMembers.map((s) => (s.id === item.id ? updated : s)),
          notifications: [staffNotif, ...prev.notifications],
          activityLogs: [
            makeAuditEntry(activeUser, {
              module: 'User & staff management',
              action: 'Updated',
              recordTitle: updated.fullName,
              summary: `Updated ${updated.fullName} (${updated.department} · ${updated.role}, ${updated.enabled ? 'Enabled' : 'Disabled'}).`,
              previousValues: {
                department: existing.department,
                role: existing.role,
                enabled: existing.enabled,
              },
              currentValues: {
                department: updated.department,
                role: updated.role,
                enabled: updated.enabled,
              },
            }),
            ...prev.activityLogs,
          ],
        };
      });
      showToast('Staff record updated');
      return { ok: true, id: item.id };
    } else {
      const id = `staff-${Date.now()}`;
      const nextRole = item.role || 'Department Staff';
      const nextDept: DepartmentId =
        nextRole === 'Executive Director' ? 'EXEC' : item.department || 'DMAD';

      const created: StaffMember = {
        id,
        fullName: item.fullName || 'New Staff Member',
        username: rawIdentifier || `staff_${Date.now().toString().slice(-4)}`,
        email: derivedEmail,
        password: item.password && item.password.trim() ? item.password : 'resilink123',
        department: nextDept,
        role: nextRole,
        enabled: item.enabled ?? true,
        positionTitle: item.positionTitle || `${nextDept} ${nextRole}`,
        contactPhone: item.contactPhone || '',
        shiftSchedule: item.shiftSchedule || 'Standard Shift (08:00–17:00)',
        deploymentStatus: item.deploymentStatus || 'Active Duty',
        createdAt: now,
      };
      const createStaffNotif: StaffNotification = {
        id: `notif-isad-${Date.now()}`,
        title: `New staff account created: ${created.fullName} (${created.department})`,
        message: `@${created.username} provisioned with role ${created.role}.`,
        priority: 'Normal',
        status: 'Unread',
        category: 'Security & Accounts',
        municipality: 'All Batangas',
        targetDepartment: 'ISAD',
        lastUpdate: now,
      };
      setState((prev) => ({
        ...prev,
        staffMembers: [...prev.staffMembers, created],
        notifications: [createStaffNotif, ...prev.notifications],
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'User & staff management',
            action: 'Created',
            recordTitle: created.fullName,
            summary: `Created ${created.department} · ${created.role} account (@${created.username}).`,
          }),
          ...prev.activityLogs,
        ],
      }));
      showToast('Staff account created & persisted for sign-in');
      return { ok: true, id };
    }
  };

  const deleteStaffMember = (id: string) => {
    if (state.staffMembers.length <= 1) {
      showToast('Cannot delete the only remaining staff account', 'error');
      return;
    }
    const existing = state.staffMembers.find((s) => s.id === id);
    if (!existing) return;
    setState((prev) => {
      const remaining = prev.staffMembers.filter((s) => s.id !== id);
      const nextActiveId = prev.activeStaffId === id ? remaining[0].id : prev.activeStaffId;
      return {
        ...prev,
        staffMembers: remaining,
        activeStaffId: nextActiveId,
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'User & staff management',
            action: 'Deleted',
            recordTitle: existing.fullName,
            summary: `Removed staff account @${existing.username} (${existing.department}).`,
          }),
          ...prev.activityLogs,
        ],
      };
    });
    showToast('Staff account deleted', 'info');
  };

  // --- 5-DIVISION HEAD APPROVAL WORKFLOWS ---
  const approveIncidentIntake = (id: string) => {
    const latestSharedIncidents = readUnifiedIncidentsFromStorage() ?? stateRef.current.incidents;
    const existing = latestSharedIncidents.find((x) => x.id === id);
    if (!existing) return;
    const now = nowIso();
    const resolvedTeam =
      !existing.assignedTeam ||
      existing.assignedTeam === 'Pending Intake Review' ||
      existing.assignedTeam === 'Pending Assignment'
        ? `${existing.municipality} DRRMO Response Team`
        : existing.assignedTeam;

    let approvedIncident: DisasterIncident | null = null;
    const nextSharedIncidents: DisasterIncident[] = latestSharedIncidents.map((inc) => {
      if (inc.id !== id) return inc;
      approvedIncident = normalizeIncidentRecord({
        ...inc,
        verifiedByStaff: true,
        intakeStatus: 'Approved',
        intakeStage: 'Approved · DMAD',
        intakeReviewedBy: activeUser.fullName,
        intakeReviewedAt: now,
        rejectionReason: undefined,
        status: 'Assigned',
        assignedTeam: resolvedTeam,
        updateSharedWithReporter: `Approved · DMAD / Assigned — ${resolvedTeam}`,
        updatedAt: now,
        timeline: [
          ...inc.timeline,
          {
            timestamp: now,
            status: 'Assigned',
            note: `Approved · DMAD / Assigned — Dispatched to ${resolvedTeam} (Approved by ${activeUser.fullName}).`,
            author: activeUser.fullName,
          },
        ],
      });
      return approvedIncident;
    });

    writeUnifiedIncidentsToStorage(nextSharedIncidents);
    const diskWorkspace = readWorkspaceFromStorage();
    const baseLogs = Array.isArray(diskWorkspace?.activityLogs)
      ? diskWorkspace.activityLogs
      : stateRef.current.activityLogs;

    const escalatedNotif: StaffNotification = normalizeNotificationRecord({
      id: `notif-approved-${Date.now()}`,
      title: `DMAD Approved & Assigned: ${existing.title}`,
      message: `Receipt ${existing.trackingCode} in ${existing.municipality} approved by ${activeUser.fullName} and assigned to ${resolvedTeam}.`,
      priority: 'High',
      status: 'Unread',
      isRead: false,
      category: 'Disaster incidents',
      municipality: existing.municipality,
      targetDepartment: 'EXEC',
      targetDept: 'EXEC',
      department: 'EXEC',
      visibleDepartments: ['DMAD', 'EXEC', 'CAID'],
      trackingCode: existing.trackingCode,
      receiptCode: existing.trackingCode,
      incidentId: existing.id,
      createdAt: now,
      timestamp: now,
      lastUpdate: now,
    });

    const nextNotifs = prependNotificationsToUnifiedStorage(
      [escalatedNotif],
      stateRef.current.notifications
    );

    setState((prev) => ({
      ...prev,
      incidents: nextSharedIncidents,
      notifications: nextNotifs,
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Disaster incidents',
          action: 'Approved Intake',
          recordTitle: `${existing.trackingCode} · ${existing.title}`,
          summary: `DMAD Head (${activeUser.fullName}) approved citizen report ${existing.trackingCode} at ${formatShortDateTime(now)} — updated to Approved · DMAD / Assigned and plotted on Situation map.`,
          previousValues: {
            intakeStatus: existing.intakeStatus || 'Pending',
            intakeStage: existing.intakeStage || 'Pending Intake Approval',
            status: existing.status,
          },
          currentValues: {
            intakeStatus: 'Approved',
            intakeStage: 'Approved · DMAD',
            status: 'Assigned',
            approvedBy: activeUser.fullName,
            approvedAt: now,
          },
        }),
        ...baseLogs,
      ],
    }));
    broadcastSync('INCIDENT_APPROVED', { id, trackingCode: existing.trackingCode });
    if (approvedIncident) {
      void persistIncidentToFirestore(approvedIncident);
    }
    void persistNotificationToFirestore(escalatedNotif, { isCreate: true });
    showToast(`Approved ${existing.trackingCode} — assigned & live on Situation map`);
  };

  const rejectIncidentIntake = (id: string, reason: string) => {
    const latestSharedIncidents = readUnifiedIncidentsFromStorage() ?? stateRef.current.incidents;
    const existing = latestSharedIncidents.find((x) => x.id === id);
    if (!existing) return;
    const now = nowIso();
    const cleanReason = reason.trim() || 'Unconfirmed / false report';
    let rejectedIncident: DisasterIncident | null = null;
    const nextSharedIncidents: DisasterIncident[] = latestSharedIncidents.map((inc) => {
      if (inc.id !== id) return inc;
      rejectedIncident = normalizeIncidentRecord({
        ...inc,
        verifiedByStaff: false,
        intakeStatus: 'Rejected',
        intakeStage: 'Rejected Intake',
        intakeReviewedBy: activeUser.fullName,
        intakeReviewedAt: now,
        rejectionReason: cleanReason,
        status: 'Rejected',
        updateSharedWithReporter: `Rejected — ${cleanReason}`,
        updatedAt: now,
        timeline: [
          ...inc.timeline,
          {
            timestamp: now,
            status: 'Rejected',
            note: `Rejected — ${cleanReason} (Reviewed by ${activeUser.fullName}).`,
            author: activeUser.fullName,
          },
        ],
      });
      return rejectedIncident;
    });
    writeUnifiedIncidentsToStorage(nextSharedIncidents);
    const diskWorkspace = readWorkspaceFromStorage();
    const baseLogs = Array.isArray(diskWorkspace?.activityLogs)
      ? diskWorkspace.activityLogs
      : stateRef.current.activityLogs;

    setState((prev) => ({
      ...prev,
      incidents: nextSharedIncidents,
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Disaster incidents',
          action: 'Rejected Intake',
          recordTitle: `${existing.trackingCode} · ${existing.title}`,
          summary: `DMAD Head (${activeUser.fullName}) rejected citizen report ${existing.trackingCode}: ${cleanReason}. Archived under Rejected Intake.`,
          previousValues: {
            intakeStatus: existing.intakeStatus || 'Pending',
            status: existing.status,
          },
          currentValues: {
            intakeStatus: 'Rejected',
            intakeStage: 'Rejected Intake',
            status: 'Rejected',
            rejectionReason: cleanReason,
            rejectedBy: activeUser.fullName,
            rejectedAt: now,
          },
        }),
        ...baseLogs,
      ],
    }));
    broadcastSync('INCIDENT_REJECTED', { id, trackingCode: existing.trackingCode });
    if (rejectedIncident) {
      void persistIncidentToFirestore(rejectedIncident);
    }
    showToast(`Rejected ${existing.trackingCode} — archived under Rejected Intake`, 'info');
  };

  const verifyIncident = (id: string) => {
    approveIncidentIntake(id);
  };

  const signOffIncidentExecutive = (id: string) => {
    const latestSharedIncidents = readUnifiedIncidentsFromStorage() ?? stateRef.current.incidents;
    const existing = latestSharedIncidents.find((x) => x.id === id);
    if (!existing) return;
    const now = nowIso();
    let signedIncident: DisasterIncident | null = null;
    const nextSharedIncidents: DisasterIncident[] = latestSharedIncidents.map((inc) => {
      if (inc.id !== id) return inc;
      signedIncident = normalizeIncidentRecord({
        ...inc,
        verifiedByStaff: true,
        intakeStatus: 'Approved',
        intakeStage: 'Approved · DMAD',
        executiveSignedOff: true,
        executiveSignedOffBy: activeUser.fullName,
        executiveSignedOffAt: now,
        status: inc.status === 'Under Review' || inc.status === 'Reported' ? 'Assigned' : inc.status,
        updateSharedWithReporter: `Executive Approval recorded by ${activeUser.fullName} — ${inc.assignedTeam} active.`,
        updatedAt: now,
        timeline: [
          ...inc.timeline,
          {
            timestamp: now,
            status: inc.status === 'Under Review' || inc.status === 'Reported' ? 'Assigned' : inc.status,
            note: `Executive Director Approval (${activeUser.fullName}) — Provincial command authorization granted.`,
            author: activeUser.fullName,
          },
        ],
      });
      return signedIncident;
    });

    writeUnifiedIncidentsToStorage(nextSharedIncidents);
    const diskWorkspace = readWorkspaceFromStorage();
    const baseLogs = Array.isArray(diskWorkspace?.activityLogs)
      ? diskWorkspace.activityLogs
      : stateRef.current.activityLogs;

    setState((prev) => ({
      ...prev,
      incidents: nextSharedIncidents,
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Executive approval center',
          action: 'Approved',
          recordTitle: `${existing.trackingCode} · ${existing.title}`,
          summary: `Executive Director (${activeUser.fullName}) approved DMAD-verified incident ${existing.trackingCode} (${existing.municipality}).`,
        }),
        ...baseLogs,
      ],
    }));
    broadcastSync('INCIDENT_EXEC_SIGNOFF', { id, trackingCode: existing.trackingCode });
    if (signedIncident) {
      void persistIncidentToFirestore(signedIncident);
    }
    showToast(`Executive Approval recorded for ${existing.trackingCode}`);
  };

  const approvePublicAlert = (id: string) => {
    const existing = stateRef.current.publicAlerts.find((x) => x.id === id);
    if (!existing) return;
    const now = nowIso();
    const approvedAlert: PublicAlert = {
      ...existing,
      approvalStatus: 'Approved',
      publishToPublicDashboard: true,
      updatedAt: now,
    };
    setState((prev) => ({
      ...prev,
      publicAlerts: prev.publicAlerts.map((a) => (a.id === id ? approvedAlert : a)),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Public alerts',
          action: 'Approved',
          recordTitle: existing.alertTitle,
          summary: 'CAID Head approved and published alert to Public Dashboard.',
        }),
        ...prev.activityLogs,
      ],
    }));
    void persistAdvisoryToFirestore(approvedAlert);
    showToast('Alert approved & published to Community Portal');
  };

  const approveCommunityUpdate = (id: string) => {
    const existing = state.communityUpdates.find((x) => x.id === id);
    if (!existing) return;
    const now = nowIso();
    setState((prev) => ({
      ...prev,
      communityUpdates: prev.communityUpdates.map((p) =>
        p.id === id
          ? {
              ...p,
              approvalStatus: 'Approved',
              publicationStatus: 'Published',
              publicPost: true,
              lastUpdate: now,
            }
          : p
      ),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Community updates',
          action: 'Approved',
          recordTitle: existing.postTitle,
          summary: 'CAID Head approved and published community update.',
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast('Community post approved & published');
  };

  const approveReliefDistribution = (id: string, dispatchNow = true): ActionResult => {
    const existing = state.reliefDistributions.find((x) => x.id === id);
    if (!existing) return { ok: false, error: 'Distribution record not found.' };

    if (!dispatchNow) {
      const now = nowIso();
      setState((prev) => ({
        ...prev,
        reliefDistributions: prev.reliefDistributions.map((d) =>
          d.id === id ? { ...d, approvalStatus: 'Approved', updatedAt: now } : d
        ),
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Relief distribution',
            action: 'Approved',
            recordTitle: `${existing.quantity} ${existing.reliefItemName}`,
            summary: 'EORMD Head approved distribution plan.',
          }),
          ...prev.activityLogs,
        ],
      }));
      showToast('Relief distribution approved');
      return { ok: true, id };
    }

    const res = saveReliefDistribution({
      ...existing,
      id: existing.id,
      status: 'Dispatched',
      approvalStatus: 'Approved',
    });
    if (res.ok) {
      showToast('Relief distribution approved & dispatched');
    }
    return res;
  };

  // --- DEPARTMENT TASKS ---
  const saveDepartmentTask: ResilinkContextValue['saveDepartmentTask'] = (item) => {
    const now = nowIso();
    const assignee = state.staffMembers.find((s) => s.id === item.assignedToId);
    const dept = (item.department || activeUser.department) as Exclude<DepartmentId, 'EXEC'>;

    const id = item.id || `task-${Date.now()}`;
    const task: DepartmentTask = {
      id,
      department: dept,
      title: item.title || 'Department Task',
      description: item.description || '',
      assignedToId: assignee?.id || item.assignedToId || '',
      assignedToName: assignee?.fullName || item.assignedToName || 'Department Staff',
      assignedByName: activeUser.fullName,
      priority: item.priority || 'Normal',
      status: item.status || 'Pending',
      relatedModule: item.relatedModule,
      createdAt: now,
      updatedAt: now,
    };

    setState((prev) => ({
      ...prev,
      departmentTasks: [task, ...prev.departmentTasks],
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: `${dept} Tasks`,
          action: 'Task Assigned',
          recordTitle: task.title,
          summary: `Assigned "${task.title}" to ${task.assignedToName} (${task.priority} priority).`,
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast(`Task assigned to ${task.assignedToName}`);
    return { ok: true, id };
  };

  const updateDepartmentTaskStatus = (id: string, status: 'Pending' | 'In Progress') => {
    const existing = state.departmentTasks.find((t) => t.id === id);
    if (!existing) return;
    if (
      existing.status === 'Awaiting Head Verification' ||
      existing.status === 'Verified & Completed' ||
      existing.status === 'Completed'
    ) {
      return;
    }
    const now = nowIso();
    setState((prev) => ({
      ...prev,
      departmentTasks: prev.departmentTasks.map((t) =>
        t.id === id ? { ...t, status, updatedAt: now } : t
      ),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: `${existing.department} Tasks`,
          action: 'Updated',
          recordTitle: existing.title,
          summary: `Updated task "${existing.title}" status to ${status}.`,
          previousValues: { status: existing.status },
          currentValues: { status },
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast(`Task updated to ${status}`);
  };

  const submitTaskForVerification: ResilinkContextValue['submitTaskForVerification'] = (
    id,
    payload
  ) => {
    const existing = state.departmentTasks.find((t) => t.id === id);
    if (!existing) return;
    if (
      existing.status === 'Verified & Completed' ||
      existing.status === 'Completed' ||
      existing.status === 'Awaiting Head Verification'
    ) {
      return;
    }
    const now = nowIso();
    const notes = payload.verificationNotes.trim();
    if (!notes) return;

    setState((prev) => ({
      ...prev,
      departmentTasks: prev.departmentTasks.map((t) =>
        t.id === id
          ? {
              ...t,
              status: 'Awaiting Head Verification',
              verificationNotes: notes,
              linkedRecordId: payload.linkedRecordId || undefined,
              linkedRecordLabel: payload.linkedRecordLabel || undefined,
              proofAttachmentName: payload.proofAttachmentName || undefined,
              proofAttachmentUrl: payload.proofAttachmentUrl || undefined,
              submittedForVerificationAt: now,
              submittedByName: activeUser.fullName,
              headReturnReason: undefined,
              updatedAt: now,
            }
          : t
      ),
      notifications: [
        {
          id: `notif-task-${Date.now()}`,
          title: `Task verification submitted: ${existing.title}`,
          message: `${activeUser.fullName} submitted field findings for ${existing.department} Head verification.`,
          priority: existing.priority === 'High' ? 'High' : 'Normal',
          status: 'Unread',
          category: 'Task Verification',
          municipality: 'All Batangas',
          targetDepartment: existing.department,
          lastUpdate: now,
        },
        ...prev.notifications,
      ],
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: `${existing.department} Tasks`,
          action: 'Updated',
          recordTitle: existing.title,
          summary: `${activeUser.fullName} submitted "${existing.title}" for Department Head verification.`,
          previousValues: { status: existing.status },
          currentValues: {
            status: 'Awaiting Head Verification',
            verificationNotes: notes,
            linkedRecordLabel: payload.linkedRecordLabel,
            proofAttachmentName: payload.proofAttachmentName,
          },
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast('Task submitted for Department Head verification');
  };

  const verifyAndCompleteTask = (id: string) => {
    const existing = state.departmentTasks.find((t) => t.id === id);
    if (!existing) return;
    const now = nowIso();
    setState((prev) => ({
      ...prev,
      departmentTasks: prev.departmentTasks.map((t) =>
        t.id === id
          ? {
              ...t,
              status: 'Verified & Completed',
              verifiedByName: activeUser.fullName,
              verifiedAt: now,
              headReturnReason: undefined,
              updatedAt: now,
            }
          : t
      ),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: `${existing.department} Tasks`,
          action: 'Approved',
          recordTitle: existing.title,
          summary: `${existing.department} Head (${activeUser.fullName}) verified & completed "${existing.title}".`,
          previousValues: { status: existing.status },
          currentValues: {
            status: 'Verified & Completed',
            verifiedByName: activeUser.fullName,
            verifiedAt: now,
          },
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast(`Verified & completed "${existing.title}"`);
  };

  const returnTaskForCorrection = (id: string, reason: string) => {
    const existing = state.departmentTasks.find((t) => t.id === id);
    if (!existing) return;
    const now = nowIso();
    const cleanReason = reason.trim() || 'Please revise verification findings and resubmit.';
    setState((prev) => ({
      ...prev,
      departmentTasks: prev.departmentTasks.map((t) =>
        t.id === id
          ? {
              ...t,
              status: 'In Progress',
              headReturnReason: cleanReason,
              returnedByName: activeUser.fullName,
              returnedAt: now,
              updatedAt: now,
            }
          : t
      ),
      notifications: [
        {
          id: `notif-task-ret-${Date.now()}`,
          title: `Task returned for revision: ${existing.title}`,
          message: `${activeUser.fullName} returned task to In Progress: ${cleanReason}`,
          priority: 'High',
          status: 'Unread',
          category: 'Task Verification',
          municipality: 'All Batangas',
          targetDepartment: existing.department,
          lastUpdate: now,
        },
        ...prev.notifications,
      ],
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: `${existing.department} Tasks`,
          action: 'Returned for Revision',
          recordTitle: existing.title,
          summary: `${existing.department} Head (${activeUser.fullName}) returned "${existing.title}" to In Progress: ${cleanReason}`,
          previousValues: { status: existing.status },
          currentValues: { status: 'In Progress', headReturnReason: cleanReason },
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast(`Returned "${existing.title}" to In Progress with feedback`, 'info');
  };

  const deleteDepartmentTask = (id: string) => {
    setState((prev) => ({
      ...prev,
      departmentTasks: prev.departmentTasks.filter((t) => t.id !== id),
    }));
    showToast('Task removed', 'info');
  };

  // --- ORGANIZATIONAL GENERATED REPORTS ---
  const generateReportRecord: ResilinkContextValue['generateReportRecord'] = (
    reportType,
    title,
    summary,
    rowCount
  ) => {
    const now = nowIso();
    const isHead =
      activeUser.role === 'Department Head' ||
      activeUser.role === 'Executive Director' ||
      activeUser.department === 'EXEC';
    const dept: DepartmentId =
      reportType === 'Incident Report'
        ? 'DMAD'
        : reportType === 'Evacuation Report' || reportType === 'Relief Distribution Report'
        ? 'EORMD'
        : reportType === 'Community & Intake Report'
        ? 'CAID'
        : reportType === 'System & Security Report'
        ? 'ISAD'
        : activeUser.department;
    const id = `rep-${Date.now()}`;
    const created: GeneratedReport = {
      id,
      reportType,
      department: dept,
      title,
      summary,
      rowCount,
      generatedByName: activeUser.fullName,
      generatedByRole: activeUser.role,
      approvalStatus: isHead ? 'Approved' : 'Pending Approval',
      approvedByName: isHead ? activeUser.fullName : undefined,
      approvedAt: isHead ? now : undefined,
      createdAt: now,
    };

    setState((prev) => ({
      ...prev,
      generatedReports: [created, ...prev.generatedReports],
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Reports & exports',
          action: 'Generated Report',
          recordTitle: created.title,
          summary: `Generated ${reportType} (${created.approvalStatus}).`,
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast(
      isHead
        ? `${reportType} generated & approved`
        : `${reportType} generated · Pending Head Approval`
    );
    return { ok: true, id };
  };

  const approveGeneratedReport = (id: string) => {
    const existing = state.generatedReports.find((r) => r.id === id);
    if (!existing) return;
    const now = nowIso();
    setState((prev) => ({
      ...prev,
      generatedReports: prev.generatedReports.map((r) =>
        r.id === id
          ? {
              ...r,
              approvalStatus: 'Approved',
              approvedByName: activeUser.fullName,
              approvedAt: now,
            }
          : r
      ),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Reports & exports',
          action: 'Approved',
          recordTitle: existing.title,
          summary: `${activeUser.department} Head approved ${existing.reportType}.`,
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast(`${existing.reportType} approved`);
  };

  const rejectGeneratedReport = (id: string) => {
    const existing = state.generatedReports.find((r) => r.id === id);
    if (!existing) return;
    const now = nowIso();
    setState((prev) => ({
      ...prev,
      generatedReports: prev.generatedReports.map((r) =>
        r.id === id
          ? {
              ...r,
              approvalStatus: 'Rejected',
              rejectedByName: activeUser.fullName,
              rejectedAt: now,
            }
          : r
      ),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Reports & exports',
          action: 'Rejected',
          recordTitle: existing.title,
          summary: `${activeUser.department} Head rejected ${existing.reportType}.`,
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast(`${existing.reportType} rejected`, 'info');
  };

  // --- ORGANIZATIONAL DEPARTMENT MANAGEMENT ---
  const saveDepartment: ResilinkContextValue['saveDepartment'] = (deptInput) => {
    const code = (deptInput.code || deptInput.id || '').trim().toUpperCase();
    const name = (deptInput.name || '').trim();
    const responsibility = (deptInput.responsibility || '').trim();
    if (!code || !name) {
      return { ok: false, error: 'Department code and name are required.' };
    }

    const existing = state.departments.find((d) => d.id === deptInput.id || d.code === code);
    const nextDeptMeta: DepartmentMeta = {
      id: existing ? existing.id : code,
      code,
      divisionNumber:
        deptInput.divisionNumber ??
        (existing ? existing.divisionNumber : state.departments.length + 1),
      name,
      responsibility: responsibility || 'Operational support and provincial coordination.',
    };

    setState((prev) => {
      const nextDepartments = existing
        ? prev.departments.map((d) => (d.id === existing.id ? nextDeptMeta : d))
        : [...prev.departments, nextDeptMeta];

      let nextStaff = prev.staffMembers;
      if (deptInput.headStaffId) {
        nextStaff = prev.staffMembers.map((s) => {
          if (s.id === deptInput.headStaffId) {
            return {
              ...s,
              department: nextDeptMeta.id,
              role: nextDeptMeta.id === 'EXEC' ? 'Executive Director' : 'Department Head',
            };
          }
          if (
            s.department === nextDeptMeta.id &&
            s.role === 'Department Head' &&
            s.id !== deptInput.headStaffId
          ) {
            return { ...s, role: 'Department Staff' };
          }
          return s;
        });
      }

      return {
        ...prev,
        departments: nextDepartments,
        staffMembers: nextStaff,
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Departments & leadership',
            action: existing ? 'Updated' : 'Created',
            recordTitle: `${nextDeptMeta.code} — ${nextDeptMeta.name}`,
            summary: existing
              ? `Updated department profile for ${nextDeptMeta.code}.`
              : `Created new department Division ${nextDeptMeta.divisionNumber} (${nextDeptMeta.code}).`,
            previousValues: existing
              ? { name: existing.name, responsibility: existing.responsibility }
              : undefined,
            currentValues: {
              code: nextDeptMeta.code,
              name: nextDeptMeta.name,
              responsibility: nextDeptMeta.responsibility,
            },
          }),
          ...prev.activityLogs,
        ],
      };
    });

    showToast(existing ? `${code} updated` : `Created department ${code}`);
    return { ok: true, id: nextDeptMeta.id };
  };

  const assignDepartmentHead: ResilinkContextValue['assignDepartmentHead'] = (
    departmentId,
    staffId
  ) => {
    const targetStaff = state.staffMembers.find((s) => s.id === staffId);
    const targetDept = state.departments.find((d) => d.id === departmentId);
    if (!targetStaff || !targetDept) {
      return { ok: false, error: 'Department or staff member not found.' };
    }
    const prevHead = state.staffMembers.find(
      (s) => s.department === departmentId && s.role === 'Department Head'
    );

    const now = nowIso();
    const headChangeNotif: StaffNotification = {
      id: `notif-head-${Date.now()}`,
      title: `Department Head assignment changed: ${targetDept.code}`,
      message: `${targetStaff.fullName} assigned as ${targetDept.code} Department Head (previous: ${prevHead?.fullName || 'Unassigned'}).`,
      priority: 'High',
      status: 'Unread',
      category: 'Security & Accounts',
      municipality: 'All Batangas',
      targetDepartment: 'ISAD',
      lastUpdate: now,
    };
    setState((prev) => ({
      ...prev,
      staffMembers: prev.staffMembers.map((s) => {
        if (s.id === staffId) {
          return {
            ...s,
            department: departmentId,
            role: departmentId === 'EXEC' ? 'Executive Director' : 'Department Head',
          };
        }
        if (
          s.department === departmentId &&
          s.role === 'Department Head' &&
          s.id !== staffId
        ) {
          return { ...s, role: 'Department Staff' };
        }
        return s;
      }),
      notifications: [headChangeNotif, ...prev.notifications],
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Departments & leadership',
          action: 'Updated',
          recordTitle: `${targetDept.code} Department Head`,
          summary: `Assigned ${targetStaff.fullName} as ${targetDept.code} Department Head.`,
          previousValues: { departmentHead: prevHead?.fullName || 'Unassigned' },
          currentValues: { departmentHead: targetStaff.fullName },
        }),
        ...prev.activityLogs,
      ],
    }));

    showToast(`${targetStaff.fullName} assigned as ${targetDept.code} Head`);
    return { ok: true, id: staffId };
  };

  // --- EXECUTIVE APPROVAL CENTER & ESCALATION ---
  const submitExecutiveRequest: ResilinkContextValue['submitExecutiveRequest'] = (req) => {
    const title = (req.title || '').trim();
    const description = (req.description || '').trim();
    const reasonForApproval = (req.reasonForApproval || '').trim();
    const recommendation = (req.departmentHeadRecommendation || '').trim();
    if (!title || !description) {
      return { ok: false, error: 'Request title and description are required.' };
    }
    const now = nowIso();
    const id = `exec-req-${Date.now()}`;
    const dept = req.department || activeUser.department;
    const created: ExecutiveRequest = {
      id,
      title,
      category: req.category || 'Major Operational Plan',
      department: dept,
      submittedById: activeUser.id,
      submittedByName: `${dept} Head (${activeUser.fullName})`,
      submittedByRole: activeUser.role,
      priority: req.priority || 'High',
      status: 'Pending Executive Review',
      description,
      reasonForApproval:
        reasonForApproval || 'Requires provincial executive authorization across divisions.',
      departmentHeadRecommendation:
        recommendation || `Recommended by ${activeUser.fullName} for Executive Director sign-off.`,
      supportingDocuments:
        req.supportingDocuments && req.supportingDocuments.length > 0
          ? req.supportingDocuments
          : [
              {
                id: `doc-${Date.now()}`,
                title: `${dept} Operational Briefing Attachment`,
                docType: 'Operational Plan',
                summary: description,
                referenceMeta: `${dept} Escalation · ${formatShortDateTime(now)}`,
              },
            ],
      createdAt: now,
      updatedAt: now,
    };

    const notif: StaffNotification = {
      id: `notif-exec-${Date.now()}`,
      title: `Executive Review Requested: ${created.title}`,
      message: `${created.submittedByName} escalated a ${created.priority}-priority request (${created.category}) to Executive Approval Center.`,
      priority: created.priority === 'Normal' ? 'Normal' : 'High',
      status: 'Unread',
      category: 'Executive Approval',
      municipality: 'All Batangas',
      targetDepartment: 'EXEC',
      lastUpdate: now,
    };

    setState((prev) => ({
      ...prev,
      executiveRequests: [created, ...prev.executiveRequests],
      notifications: [notif, ...prev.notifications],
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Executive approval center',
          action: 'Created',
          recordTitle: created.title,
          summary: `Submitted ${created.priority} major request (${created.department}) with Head recommendation.`,
          currentValues: {
            priority: created.priority,
            status: created.status,
            department: created.department,
          },
        }),
        ...prev.activityLogs,
      ],
    }));

    showToast('Major request escalated to Executive Approval Center');
    return { ok: true, id };
  };

  const reviewExecutiveRequest: ResilinkContextValue['reviewExecutiveRequest'] = (
    id,
    decision,
    notes
  ) => {
    const existing = state.executiveRequests.find((r) => r.id === id);
    if (!existing) return { ok: false, error: 'Executive request not found.' };
    const cleanNotes = (notes || '').trim();
    if ((decision === 'Rejected' || decision === 'Returned for Revision') && !cleanNotes) {
      return {
        ok: false,
        error:
          decision === 'Rejected'
            ? 'Please enter a Rejection Reason.'
            : 'Please enter Revision / Correction Notes.',
      };
    }

    const now = nowIso();
    setState((prev) => {
      let nextPublicAlerts = prev.publicAlerts;
      let nextDistributions = prev.reliefDistributions;
      let nextReports = prev.generatedReports;
      let linkedOperationNote = '';

      let syncedAdvisoryToCloud: PublicAlert | null = null;
      if (decision === 'Approved') {
        if (existing.linkedEntityType === 'public_alert') {
          const alreadyPublished = prev.publicAlerts.some(
            (a) => a.alertTitle.toLowerCase() === existing.title.toLowerCase()
          );
          if (!alreadyPublished) {
            const newAlert: PublicAlert = {
              id: `alert-exec-${Date.now()}`,
              alertTitle: existing.title,
              areaId: prev.affectedAreas[0]?.id || 'area-1',
              areaName: 'Batangas Provincial Coastal & Low-Lying Zones',
              municipality: 'Batangas City',
              alertLevel: existing.priority === 'Critical' ? 'Severe' : 'Warning',
              alertType: 'Flood',
              publicMessage: existing.description,
              guidance:
                'Executive-authorized provincial advisory: Monitor official barangay channels, secure emergency kits, and proceed to designated open evacuation centers if water rises.',
              publishToPublicDashboard: true,
              approvalStatus: 'Approved',
              createdAt: now,
              updatedAt: now,
            };
            nextPublicAlerts = [newAlert, ...prev.publicAlerts];
            syncedAdvisoryToCloud = newAlert;
            linkedOperationNote = ' Published linked provincial alert to Community Portal.';
          } else {
            nextPublicAlerts = prev.publicAlerts.map((a) => {
              if (a.alertTitle.toLowerCase() !== existing.title.toLowerCase()) return a;
              const updatedAlert: PublicAlert = {
                ...a,
                approvalStatus: 'Approved',
                publishToPublicDashboard: true,
                updatedAt: now,
              };
              syncedAdvisoryToCloud = updatedAlert;
              return updatedAlert;
            });
            linkedOperationNote = ' Activated linked public alert.';
          }
          if (syncedAdvisoryToCloud) {
            void persistAdvisoryToFirestore(syncedAdvisoryToCloud);
          }
        } else if (existing.linkedEntityType === 'relief_distribution') {
          nextDistributions = prev.reliefDistributions.map((d) =>
            d.approvalStatus === 'Pending Head Approval'
              ? { ...d, approvalStatus: 'Approved', updatedAt: now }
              : d
          );
          linkedOperationNote = ' Cleared pending EORMD relief allocations for release.';
        } else if (existing.linkedEntityType === 'generated_report') {
          const newConsolidated: GeneratedReport = {
            id: `rep-exec-${Date.now()}`,
            reportType: 'Consolidated Situation Report',
            department: existing.department,
            title: existing.title,
            summary: existing.description,
            rowCount: prev.incidents.length + prev.evacuationCenters.length,
            generatedByName: existing.submittedByName,
            generatedByRole: 'Department Head',
            approvalStatus: 'Approved',
            approvedByName: activeUser.fullName,
            approvedAt: now,
            createdAt: now,
          };
          nextReports = [newConsolidated, ...prev.generatedReports];
          linkedOperationNote = ' Signed and archived in Official Reports & Approval Log.';
        }
      }

      const decisionNotif: StaffNotification = {
        id: `notif-dec-${Date.now()}`,
        title: `Executive Decision (${decision}): ${existing.title}`,
        message:
          decision === 'Approved'
            ? `${activeUser.fullName} approved ${existing.department} request "${existing.title}".${linkedOperationNote}`
            : decision === 'Rejected'
            ? `${activeUser.fullName} rejected ${existing.department} request "${existing.title}". Reason: ${cleanNotes}`
            : `${activeUser.fullName} returned ${existing.department} request "${existing.title}" for revision. Notes: ${cleanNotes}`,
        priority: decision === 'Approved' ? 'Normal' : 'High',
        status: 'Unread',
        category: `${existing.department} Executive Decision`,
        municipality: 'All Batangas',
        targetDepartment: existing.department,
        lastUpdate: now,
      };

      const auditAction: ActivityLogEntry['action'] =
        decision === 'Approved'
          ? 'Approved'
          : decision === 'Rejected'
          ? 'Rejected'
          : 'Returned for Revision';

      return {
        ...prev,
        publicAlerts: nextPublicAlerts,
        reliefDistributions: nextDistributions,
        generatedReports: nextReports,
        executiveRequests: prev.executiveRequests.map((r) =>
          r.id === id
            ? {
                ...r,
                status: decision,
                decisionByName: activeUser.fullName,
                decisionAt: now,
                decisionNotes: cleanNotes || undefined,
                updatedAt: now,
              }
            : r
        ),
        notifications: [decisionNotif, ...prev.notifications],
        activityLogs: [
          makeAuditEntry(activeUser, {
            module: 'Executive approval center',
            action: auditAction,
            recordTitle: existing.title,
            summary:
              decision === 'Approved'
                ? `Executive Director approved "${existing.title}" (${existing.department}).${linkedOperationNote}`
                : `${decision} "${existing.title}" (${existing.department}): ${cleanNotes}`,
            previousValues: { status: existing.status },
            currentValues: {
              status: decision,
              decisionBy: activeUser.fullName,
              notes: cleanNotes || 'Executive sign-off granted',
            },
          }),
          ...prev.activityLogs,
        ],
      };
    });

    showToast(
      decision === 'Approved'
        ? `Approved "${existing.title}"`
        : decision === 'Rejected'
        ? `Rejected "${existing.title}"`
        : `Returned "${existing.title}" for revision`,
      decision === 'Approved' ? 'success' : 'info'
    );
    return { ok: true, id };
  };

  const resubmitExecutiveRequest: ResilinkContextValue['resubmitExecutiveRequest'] = (
    id,
    updates
  ) => {
    const existing = state.executiveRequests.find((r) => r.id === id);
    if (!existing) return { ok: false, error: 'Request not found.' };
    const now = nowIso();
    setState((prev) => ({
      ...prev,
      executiveRequests: prev.executiveRequests.map((r) =>
        r.id === id
          ? {
              ...r,
              description: updates.description?.trim() || r.description,
              reasonForApproval: updates.reasonForApproval?.trim() || r.reasonForApproval,
              departmentHeadRecommendation:
                updates.departmentHeadRecommendation?.trim() || r.departmentHeadRecommendation,
              status: 'Pending Executive Review',
              updatedAt: now,
            }
          : r
      ),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'Executive approval center',
          action: 'Updated',
          recordTitle: existing.title,
          summary: `Revised and resubmitted "${existing.title}" to Executive Approval Center.`,
          previousValues: { status: existing.status },
          currentValues: { status: 'Pending Executive Review' },
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast('Revised request resubmitted for Executive Review');
    return { ok: true, id };
  };

  // --- PERSONAL ACCOUNT & SECURITY MANAGEMENT ---
  const updateOwnProfile: ResilinkContextValue['updateOwnProfile'] = (updates) => {
    const fullName = updates.fullName.trim();
    const email = updates.email.trim();
    if (!fullName || !email) {
      return { ok: false, error: 'Full name and email are required.' };
    }
    setState((prev) => ({
      ...prev,
      staffMembers: prev.staffMembers.map((s) =>
        s.id === activeUser.id
          ? {
              ...s,
              fullName,
              email,
              contactPhone: updates.contactPhone?.trim() ?? s.contactPhone,
              positionTitle: updates.positionTitle?.trim() ?? s.positionTitle,
              shiftSchedule: updates.shiftSchedule?.trim() ?? s.shiftSchedule,
              deploymentStatus: updates.deploymentStatus ?? s.deploymentStatus,
            }
          : s
      ),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'My Account & Security',
          action: 'Updated',
          recordTitle: fullName,
          summary: `Updated personal profile details for @${activeUser.username}.`,
          previousValues: {
            fullName: activeUser.fullName,
            email: activeUser.email,
            contactPhone: activeUser.contactPhone,
          },
          currentValues: {
            fullName,
            email,
            contactPhone: updates.contactPhone?.trim() ?? activeUser.contactPhone,
          },
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast('Profile settings saved');
    return { ok: true, id: activeUser.id };
  };

  const changeOwnPassword: ResilinkContextValue['changeOwnPassword'] = (
    currentPassword,
    newPassword
  ) => {
    if (currentPassword !== activeUser.password) {
      return { ok: false, error: 'Current password/passcode does not match.' };
    }
    if (newPassword.trim().length < 6) {
      return { ok: false, error: 'New password/passcode must be at least 6 characters.' };
    }
    const now = nowIso();
    setState((prev) => ({
      ...prev,
      staffMembers: prev.staffMembers.map((s) =>
        s.id === activeUser.id
          ? {
              ...s,
              password: newPassword.trim(),
              securityPrefs: {
                twoFactorEnabled: s.securityPrefs?.twoFactorEnabled ?? false,
                sessionTimeoutMinutes: s.securityPrefs?.sessionTimeoutMinutes ?? 60,
                loginAlerts: s.securityPrefs?.loginAlerts ?? true,
                lastPasswordChangedAt: now,
              },
            }
          : s
      ),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'My Account & Security',
          action: 'Updated',
          recordTitle: `@${activeUser.username}`,
          summary: 'Changed account sign-in passcode.',
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast('Password / passcode updated');
    return { ok: true, id: activeUser.id };
  };

  const updateOwnSecurityPrefs: ResilinkContextValue['updateOwnSecurityPrefs'] = (prefs) => {
    setState((prev) => ({
      ...prev,
      staffMembers: prev.staffMembers.map((s) =>
        s.id === activeUser.id
          ? {
              ...s,
              securityPrefs: {
                twoFactorEnabled: prefs.twoFactorEnabled ?? s.securityPrefs?.twoFactorEnabled ?? false,
                sessionTimeoutMinutes:
                  prefs.sessionTimeoutMinutes ?? s.securityPrefs?.sessionTimeoutMinutes ?? 60,
                loginAlerts: prefs.loginAlerts ?? s.securityPrefs?.loginAlerts ?? true,
                lastPasswordChangedAt: s.securityPrefs?.lastPasswordChangedAt,
              },
            }
          : s
      ),
      activityLogs: [
        makeAuditEntry(activeUser, {
          module: 'My Account & Security',
          action: 'Updated',
          recordTitle: `@${activeUser.username}`,
          summary: 'Updated personal account security preferences.',
        }),
        ...prev.activityLogs,
      ],
    }));
    showToast('Account security preferences saved');
    return { ok: true, id: activeUser.id };
  };

  const removeOutboxItem = (id: string) => {
    setOfflineOutbox((prev) => prev.filter((item) => item.id !== id));
    showToast('Removed queued item from offline outbox', 'info');
  };

  const flushOfflineOutbox = () => {
    const guestQueued = offlineOutboxRef.current;
    const staffQueued = staffOfflineOutboxRef.current;
    if (isOffline || flushingOutboxRef.current) return;
    if (guestQueued.length === 0 && staffQueued.length === 0) return;

    flushingOutboxRef.current = true;
    const queued = [...guestQueued, ...staffQueued];
    const guestCount = guestQueued.length;

    if (guestQueued.length > 0) {
      setOfflineOutbox([]);
      offlineOutboxRef.current = [];
      try {
        localStorage.setItem(GUEST_OFFLINE_OUTBOX_KEY, '[]');
      } catch {
        // Ignore storage error
      }
    }
    if (staffQueued.length > 0) {
      setStaffOfflineOutbox([]);
      staffOfflineOutboxRef.current = [];
      try {
        localStorage.setItem(STAFF_OFFLINE_OUTBOX_KEY, '[]');
      } catch {
        // Ignore storage error
      }
    }

    const now = nowIso();
    const latestSharedIncidents = readUnifiedIncidentsFromStorage() ?? stateRef.current.incidents;
    const diskWorkspace = readWorkspaceFromStorage();
    const baseState = stateRef.current;

    let nextIncidents = [...latestSharedIncidents];
    let nextFloods = [
      ...(Array.isArray(diskWorkspace?.floodStations)
        ? diskWorkspace.floodStations
        : baseState.floodStations),
    ];
    let nextAreas = [
      ...(Array.isArray(diskWorkspace?.affectedAreas)
        ? diskWorkspace.affectedAreas
        : baseState.affectedAreas),
    ];
    let nextRoads = [
      ...(Array.isArray(diskWorkspace?.roads) ? diskWorkspace.roads : baseState.roads),
    ];
    let nextRegs = [
      ...(Array.isArray(diskWorkspace?.registrations)
        ? diskWorkspace.registrations
        : baseState.registrations),
    ];
    let nextEvacuees = [
      ...(Array.isArray(diskWorkspace?.evacuees)
        ? diskWorkspace.evacuees
        : baseState.evacuees),
    ];
    let nextCenters = [
      ...(Array.isArray(diskWorkspace?.evacuationCenters)
        ? diskWorkspace.evacuationCenters
        : baseState.evacuationCenters),
    ];
    const baseResidents = Array.isArray(diskWorkspace?.residents)
      ? diskWorkspace.residents
      : baseState.residents;
    const baseLogs = Array.isArray(diskWorkspace?.activityLogs)
      ? diskWorkspace.activityLogs
      : baseState.activityLogs;
    const nextNotifs: StaffNotification[] = [];
    const nextLogs: ActivityLogEntry[] = [];
    const cloudIncidentsToWrite: { incident: DisasterIncident; isCreate: boolean }[] = [];
    const cloudNotifsToWrite: StaffNotification[] = [];
    const cloudSheltersToWrite: EvacuationCenter[] = [];

    // Process oldest-first so timeline order stays chronological
    const ordered = [...queued].reverse();
    ordered.forEach((entry, idx) => {
      const suffix = `${Date.now()}-${idx}`;
      if (entry.kind === 'citizen_incident' || entry.kind === 'staff_incident') {
        const { item, isPublicCitizen, trackingCode } = entry.payload as {
          item: Partial<DisasterIncident>;
          isPublicCitizen: boolean;
          trackingCode?: string;
        };
        if (item.id && deletedIncidentIdsRef.current.has(item.id)) {
          return;
        }
        if (item.id && !isPublicCitizen) {
          nextIncidents = nextIncidents.map((existing) => {
            if (existing.id !== item.id) return existing;
            const nextStatus = item.status || existing.status;
            const updated: DisasterIncident = normalizeIncidentRecord({
              ...existing,
              ...item,
              status: nextStatus,
              timeline: [
                ...existing.timeline,
                {
                  timestamp: now,
                  status: nextStatus,
                  note:
                    item.updateSharedWithReporter ||
                    `Offline field update synced (${nextStatus}).`,
                  author: entry.authorName,
                },
              ],
              updatedAt: now,
            });
            cloudIncidentsToWrite.push({ incident: updated, isCreate: false });
            return updated;
          });
          nextLogs.unshift(
            makeAuditEntry(activeUser, {
              module: 'Disaster incidents',
              action: 'Updated',
              recordTitle: entry.title,
              summary: `Synced offline staff field update for ${entry.title}.`,
            })
          );
        } else {
          const areaObj = nextAreas.find((a) => a.id === item.areaId);
          const municipality = (item.municipality || areaObj?.municipality || 'Malvar') as Municipality;
          const areaName = areaObj ? areaObj.areaName : item.areaName || `${municipality} Area`;
          const resolvedCode = trackingCode || entry.trackingCode || generateTrackingCode();
          const splitName = [
            item.reporterFirstName,
            item.reporterMiddleName,
            item.reporterLastName,
          ]
            .map((s) => (s || '').trim())
            .filter(Boolean)
            .join(' ');
          const incStatus: IncidentStatus = isPublicCitizen
            ? 'Under Review'
            : item.status || 'Reported';
          const newIncId = `inc-${suffix}`;
          const fullReporterName =
            item.reporterName?.trim() ||
            splitName ||
            (isPublicCitizen ? 'Community Reporter' : entry.authorName);
          const latVal = item.lat ?? areaObj?.lat ?? 14.045;
          const lngVal = item.lng ?? areaObj?.lng ?? 121.158;
          const alertLevel = (item.alertLevel as AlertLevel) || 'Watch';
          const newInc: DisasterIncident = normalizeIncidentRecord({
            id: newIncId,
            trackingCode: resolvedCode,
            receiptCode: resolvedCode,
            title: item.title || entry.title,
            areaId: item.areaId || '',
            areaName,
            municipality,
            category: (item.category as IncidentCategory) || 'Flood',
            alertLevel,
            severity: alertLevel,
            status: incStatus,
            verifiedByStaff: false,
            intakeStatus: isPublicCitizen ? 'Pending' : 'Approved',
            intakeStage: isPublicCitizen ? 'Pending Intake Approval' : 'Approved · DMAD',
            source: isPublicCitizen ? 'citizen' : 'staff',
            deviceId: item.deviceId || getOrCreateDeviceId(),
            assignedTeam: isPublicCitizen
              ? 'Pending Intake Review'
              : item.assignedTeam || 'MDRRMO Duty Team',
            updateSharedWithReporter: isPublicCitizen
              ? 'Offline report synced (Under Review) and queued for DMAD Pending Intake Approval.'
              : item.updateSharedWithReporter ||
                'Offline field report synced to DMAD Response Workspace.',
            reporterName: fullReporterName,
            reporterFirstName: item.reporterFirstName?.trim() || undefined,
            reporterMiddleName: item.reporterMiddleName?.trim() || undefined,
            reporterLastName: item.reporterLastName?.trim() || undefined,
            reporterGender: item.reporterGender?.trim() || undefined,
            reporterEmail: item.reporterEmail?.trim() || undefined,
            reporterPhone: item.reporterPhone?.trim() || 'N/A',
            description: item.description || '',
            details: item.description || '',
            lat: latVal,
            lng: lngVal,
            coords: { lat: latVal, lng: lngVal },
            photoUrl: item.photoUrl || areaObj?.photoUrl,
            timeline: [
              {
                timestamp: entry.createdAt,
                status: incStatus,
                note: isPublicCitizen
                  ? 'Captured offline (Queued Locally) via AGAPAY Community Portal.'
                  : 'Captured offline by field staff (Queued Locally).',
                author: isPublicCitizen ? 'Community Portal' : entry.authorName,
              },
              {
                timestamp: now,
                status: incStatus,
                note: isPublicCitizen
                  ? 'Synced back online — Under Review (Pending Intake Approval).'
                  : 'Synced back online to DMAD Response Workspace.',
                author: 'AGAPAY Store-and-Forward Sync',
              },
            ],
            createdAt: entry.createdAt,
            updatedAt: now,
          });
          const dedupedIncidents = nextIncidents.filter(
            (x) => x.id !== newInc.id && x.trackingCode !== newInc.trackingCode
          );
          nextIncidents = [newInc, ...dedupedIncidents];
          cloudIncidentsToWrite.push({ incident: newInc, isCreate: true });

          const notif: StaffNotification = isPublicCitizen
            ? buildCitizenSubmissionNotification(newInc, `notif-sync-${suffix}`, now)
            : normalizeNotificationRecord({
                id: `notif-sync-${suffix}`,
                title: `Synced offline field incident: ${newInc.title}`,
                message: `Receipt ${resolvedCode} in ${municipality} synced from offline outbox by ${fullReporterName}.`,
                priority: mapSeverityToNotificationPriority(newInc.alertLevel),
                status: 'Unread',
                isRead: false,
                category: 'Disaster incidents',
                municipality,
                targetDepartment: 'DMAD',
                targetDept: 'DMAD',
                department: 'DMAD',
                trackingCode: resolvedCode,
                receiptCode: resolvedCode,
                incidentId: newIncId,
                createdAt: now,
                timestamp: now,
                lastUpdate: now,
              });
          nextNotifs.unshift(notif);
          cloudNotifsToWrite.push(notif);

          nextLogs.unshift({
            id: `log-sync-${suffix}`,
            timestamp: now,
            actorName: entry.authorName,
            actorRole: isPublicCitizen ? 'Department Staff' : activeUser.role,
            department: 'DMAD',
            module: 'Disaster incidents',
            action: 'Created',
            recordTitle: `${resolvedCode} · ${newInc.title}`,
            summary: `Store-and-forward sync delivered offline report (${resolvedCode}) to DMAD.`,
          });
        }
      } else if (entry.kind === 'staff_flood') {
        const { item } = entry.payload as { item: Partial<FloodStation> };
        const areaObj = nextAreas.find((a) => a.id === item.areaId);
        const level = Number(item.waterLevelFt ?? 0);
        const watch = Number(item.watchThresholdFt ?? 1.5);
        const warning = Number(item.warningThresholdFt ?? 3.0);
        const severe = Number(item.severeThresholdFt ?? 4.5);
        const computedAlert: FloodStation['alertLevel'] =
          level >= severe ? 'Severe' : level >= warning ? 'Warning' : level >= watch ? 'Watch' : 'Advisory';
        if (item.id) {
          nextFloods = nextFloods.map((x) =>
            x.id === item.id
              ? {
                  ...x,
                  ...item,
                  waterLevelFt: level,
                  alertLevel: item.alertLevel || computedAlert,
                  updatedAt: now,
                }
              : x
          );
        } else {
          const st: FloodStation = {
            id: `st-${suffix}`,
            stationName: item.stationName || entry.title,
            areaId: item.areaId || '',
            areaName: areaObj ? areaObj.areaName : item.areaName || `${entry.municipality} Basin`,
            municipality: (item.municipality || areaObj?.municipality || 'Malvar') as Municipality,
            waterLevelFt: level,
            watchThresholdFt: watch,
            warningThresholdFt: warning,
            severeThresholdFt: severe,
            alertLevel: item.alertLevel || computedAlert,
            readingSource: item.readingSource || 'Manual',
            measurementType: item.measurementType || 'Surface depth',
            installationVerified: item.installationVerified ?? true,
            observationTime: item.observationTime || entry.createdAt,
            lat: item.lat ?? 14.045,
            lng: item.lng ?? 121.158,
            photoUrl: item.photoUrl,
            updatedAt: now,
          };
          nextFloods = [st, ...nextFloods];
        }
        nextNotifs.unshift({
          id: `notif-sync-flood-${suffix}`,
          title: `Synced offline flood reading: ${entry.title}`,
          message: `${entry.municipality} · ${level.toFixed(1)} ft synced to DMAD Flood monitoring.`,
          priority: 'Normal',
          status: 'Unread',
          category: 'Flood monitoring',
          municipality: (entry.municipality as Municipality) || 'Malvar',
          targetDepartment: 'DMAD',
          lastUpdate: now,
        });
        nextLogs.unshift(
          makeAuditEntry(activeUser, {
            module: 'Flood monitoring',
            action: item.id ? 'Updated' : 'Created',
            recordTitle: entry.title,
            summary: `Synced offline flood gauge update (${level.toFixed(1)} ft).`,
          })
        );
      } else if (entry.kind === 'staff_area') {
        const { item } = entry.payload as { item: Partial<AffectedArea> };
        if (item.id) {
          nextAreas = nextAreas.map((x) =>
            x.id === item.id
              ? {
                  ...x,
                  ...item,
                  reportedSurfaceDepthFt: Number(item.reportedSurfaceDepthFt ?? x.reportedSurfaceDepthFt),
                  updatedAt: now,
                }
              : x
          );
        } else {
          const area: AffectedArea = {
            id: `area-${suffix}`,
            areaName: item.areaName || entry.title,
            municipality: (item.municipality || 'Malvar') as Municipality,
            alertLevel: (item.alertLevel as AlertLevel) || 'Watch',
            reportedSurfaceDepthFt: Number(item.reportedSurfaceDepthFt ?? 0),
            status: item.status || 'Monitoring',
            publicAdvisory: item.publicAdvisory || '',
            locationVerifiedByStaff: item.locationVerifiedByStaff ?? true,
            lat: item.lat ?? 14.045,
            lng: item.lng ?? 121.158,
            photoUrl: item.photoUrl,
            updatedAt: now,
          };
          nextAreas = [area, ...nextAreas];
        }
        nextLogs.unshift(
          makeAuditEntry(activeUser, {
            module: 'Affected areas',
            action: item.id ? 'Updated' : 'Created',
            recordTitle: entry.title,
            summary: `Synced offline affected area update in ${entry.municipality}.`,
          })
        );
      } else if (entry.kind === 'citizen_roadblock' || entry.kind === 'staff_road') {
        const { item, isPublicCitizen } = entry.payload as {
          item: Partial<RoadCondition>;
          isPublicCitizen: boolean;
        };
        if (item.id && !isPublicCitizen) {
          nextRoads = nextRoads.map((x) =>
            x.id === item.id
              ? {
                  ...x,
                  ...item,
                  reportedDepthFt: Number(item.reportedDepthFt ?? x.reportedDepthFt),
                  updatedAt: now,
                }
              : x
          );
        } else {
          const road: RoadCondition = {
            id: `road-${suffix}`,
            roadName: item.roadName || entry.title,
            municipality: (item.municipality || 'Malvar') as Municipality,
            roadStatus: item.roadStatus || 'Watch',
            reportedDepthFt: Number(item.reportedDepthFt ?? 0),
            carAccess: item.carAccess || 'Restricted',
            motorcycleAccess: item.motorcycleAccess || 'Closed',
            travelAdvisory: item.travelAdvisory || '',
            published: item.published ?? true,
            lat: item.lat ?? 14.045,
            lng: item.lng ?? 121.158,
            photoUrl: item.photoUrl,
            updatedAt: now,
          };
          nextRoads = [road, ...nextRoads];
        }
        const roadNotif = normalizeNotificationRecord({
          id: `notif-sync-road-${suffix}`,
          title: `Synced offline road condition: ${entry.title}`,
          message: `${entry.municipality} · ${item.roadStatus || 'Watch'} synced to DMAD Roadblocks & roads.`,
          priority: item.roadStatus === 'Closed' ? 'Severe' : 'Moderate',
          status: 'Unread',
          isRead: false,
          category: 'Roadblocks & roads',
          municipality: (entry.municipality as Municipality) || 'Malvar',
          targetDepartment: 'DMAD',
          targetDept: 'DMAD',
          department: 'DMAD',
          createdAt: now,
          timestamp: now,
          lastUpdate: now,
        });
        nextNotifs.unshift(roadNotif);
        cloudNotifsToWrite.push(roadNotif);
        nextLogs.unshift(
          makeAuditEntry(activeUser, {
            module: 'Roadblocks & roads',
            action: item.id ? 'Updated' : 'Created',
            recordTitle: entry.title,
            summary: `Synced offline roadblock update in ${entry.municipality}.`,
          })
        );
      } else if (entry.kind === 'citizen_registration') {
        const { item } = entry.payload as { item: Partial<RegistrationRequest> };
        const reg: RegistrationRequest = {
          id: `reg-${suffix}`,
          fullName: item.fullName || entry.title,
          age: Number(item.age ?? 30),
          municipality: (item.municipality || 'Malvar') as Municipality,
          barangay: item.barangay || '',
          homeAddress: item.homeAddress || '',
          phone: item.phone || '',
          householdLabel: item.householdLabel || `${item.fullName || 'Resident'} Household`,
          supportNeeds: item.supportNeeds || 'None',
          medicalCondition: item.medicalCondition || 'None',
          emergencyContactName: item.emergencyContactName || '',
          emergencyContactPhone: item.emergencyContactPhone || '',
          reviewStatus: 'Pending',
          staffAssignedAreaId: item.staffAssignedAreaId || '',
          createdAt: entry.createdAt,
          updatedAt: now,
        };
        nextRegs = [reg, ...nextRegs];
        const regNotif = normalizeNotificationRecord({
          id: `notif-sync-reg-${suffix}`,
          title: `Synced offline registration: ${reg.fullName}`,
          message: `Queued offline registration from ${reg.municipality} synced to CAID.`,
          priority: 'Moderate',
          status: 'Unread',
          isRead: false,
          category: 'Registration review',
          municipality: reg.municipality,
          targetDepartment: 'CAID',
          targetDept: 'CAID',
          department: 'CAID',
          createdAt: now,
          timestamp: now,
          lastUpdate: now,
        });
        nextNotifs.unshift(regNotif);
        cloudNotifsToWrite.push(regNotif);
      } else if (entry.kind === 'staff_evacuee') {
        const { item } = entry.payload as { item: Partial<Evacuee> };
        const resObj = baseResidents.find((r) => r.id === item.residentId);
        const centerObj = nextCenters.find((c) => c.id === item.evacuationCenterId);
        const prevEvacueesSnapshot = [...nextEvacuees];
        if (item.id) {
          nextEvacuees = nextEvacuees.map((x) =>
            x.id === item.id
              ? {
                  ...x,
                  ...item,
                  lastUpdate: now,
                }
              : x
          );
        } else {
          const ev: Evacuee = {
            id: `ev-${suffix}`,
            residentId: item.residentId || '',
            residentName: resObj?.fullName || entry.title,
            householdLabel: resObj?.householdLabel || 'Unassigned',
            evacuationCenterId: item.evacuationCenterId || '',
            evacuationCenterName: centerObj?.centerName || 'Evacuation Center',
            municipality: (centerObj?.municipality || resObj?.municipality || 'Malvar') as Municipality,
            status: item.status || 'Checked in',
            notes: item.notes || '',
            lastUpdate: now,
            createdAt: entry.createdAt,
          };
          nextEvacuees = [ev, ...nextEvacuees];
        }
        nextCenters = syncCenterCounts(nextCenters, prevEvacueesSnapshot, nextEvacuees);
        nextCenters.forEach((nc) => {
          const prevC = baseState.evacuationCenters.find((pc) => pc.id === nc.id);
          if (prevC && (prevC.checkedIn !== nc.checkedIn || prevC.status !== nc.status)) {
            cloudSheltersToWrite.push(nc);
          }
        });
      }
    });

    // Re-read latest unified incidents right before writing so concurrent tabs are never clobbered
    const latestOnDiskForOutbox = readUnifiedIncidentsFromStorage() ?? [];
    const addedIds = new Set(nextIncidents.map((x) => x.id));
    const mergedOutboxIncidents = filterActiveIncidents(
      [
        ...nextIncidents,
        ...latestOnDiskForOutbox.filter((x) => !addedIds.has(x.id)),
      ],
      deletedIncidentIdsRef.current
    );
    writeUnifiedIncidentsToStorage(mergedOutboxIncidents);
    const mergedNotifs = prependNotificationsToUnifiedStorage(nextNotifs, baseState.notifications);

    setState((prev) => ({
      ...prev,
      incidents: mergedOutboxIncidents,
      floodStations: nextFloods,
      affectedAreas: nextAreas,
      roads: nextRoads,
      registrations: nextRegs,
      evacuees: nextEvacuees,
      evacuationCenters: nextCenters,
      notifications: mergedNotifs,
      activityLogs: [...nextLogs, ...baseLogs],
    }));
    broadcastSync('OUTBOX_FLUSHED', { count: queued.length });

    const syncWrites: Promise<unknown>[] = [
      ...cloudIncidentsToWrite.map(({ incident, isCreate }) =>
        persistIncidentToFirestore(incident, { isCreate })
      ),
      ...cloudNotifsToWrite.map((notif) =>
        persistNotificationToFirestore(notif, { isCreate: true })
      ),
      ...cloudSheltersToWrite.map((shelter) => persistShelterToFirestore(shelter)),
    ];

    void Promise.allSettled(syncWrites).finally(() => {
      flushingOutboxRef.current = false;
    });

    setLastSyncedAt(now);
    if (guestCount > 0) {
      showToast('Wi-Fi restored — queued report(s) synced to DMAD', 'success');
    } else {
      showToast(`Wi-Fi restored — ${queued.length} offline update(s) synced`, 'success');
    }
  };

  useEffect(() => {
    if (!isOffline && (offlineOutbox.length > 0 || staffOfflineOutbox.length > 0)) {
      flushOfflineOutbox();
    }
  }, [isOffline, offlineOutbox.length, staffOfflineOutbox.length]);

  return (
    <ResilinkContext.Provider
      value={{
        state,
        activeUser,
        activeModule,
        setActiveModule,
        canGoBack,
        goBackModule,
        appMode: APP_MODE,
        publicPreviewMode,
        setPublicPreviewMode,
        isPublicPortal,
        activePublicModule,
        setActivePublicModule,
        canGoBackPublic,
        goBackPublicModule,
        focusedMapLocation,
        setFocusedMapLocation,
        focusedIncidentTarget,
        setFocusedIncidentTarget,
        showWelcomeOverlay,
        triggerWelcomeAnimation,
        dismissWelcomeOverlay,
        toastMessage,
        showToast,
        setTheme,
        browserOnline,
        isOffline,
        lastSyncedAt,
        offlineOutbox,
        flushOfflineOutbox,
        removeOutboxItem,
        loginWithCredentials,
        logout,
        switchActiveStaff,
        resetDemoData,
        recordAudit,
        saveIncident,
        deleteIncident,
        saveFloodStation,
        deleteFloodStation,
        saveRegistration,
        deleteRegistration,
        saveHousehold,
        deleteHousehold,
        saveResident,
        deleteResident,
        saveEvacuee,
        deleteEvacuee,
        saveEvacuationCenter,
        deleteEvacuationCenter,
        updateShelterCustomPhoto,
        saveAffectedArea,
        deleteAffectedArea,
        saveRoad,
        deleteRoad,
        savePublicAlert,
        deletePublicAlert,
        saveCommunityUpdate,
        deleteCommunityUpdate,
        saveReliefItem,
        deleteReliefItem,
        saveIncomingSupply,
        deleteIncomingSupply,
        saveReliefDistribution,
        deleteReliefDistribution,
        saveHotline,
        deleteHotline,
        saveNotification,
        markNotificationRead,
        markAllNotificationsRead,
        deleteNotification,
        saveStaffMember,
        deleteStaffMember,
        verifyIncident,
        approveIncidentIntake,
        rejectIncidentIntake,
        signOffIncidentExecutive,
        approvePublicAlert,
        approveCommunityUpdate,
        approveReliefDistribution,
        saveDepartmentTask,
        updateDepartmentTaskStatus,
        submitTaskForVerification,
        verifyAndCompleteTask,
        returnTaskForCorrection,
        deleteDepartmentTask,
        generateReportRecord,
        approveGeneratedReport,
        rejectGeneratedReport,
        saveDepartment,
        assignDepartmentHead,
        submitExecutiveRequest,
        reviewExecutiveRequest,
        resubmitExecutiveRequest,
        updateOwnProfile,
        changeOwnPassword,
        updateOwnSecurityPrefs,
      }}
    >
      {children}
    </ResilinkContext.Provider>
  );
};

export function useResilink() {
  const ctx = useContext(ResilinkContext);
  if (!ctx) throw new Error('useResilink must be used within ResilinkProvider');
  return ctx;
}
