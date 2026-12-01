import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, LocateFixed, Navigation } from 'lucide-react';
import { useResilink } from '../context/ResilinkContext';
import { PHOTO_ASSETS } from '../data/initialData';
import { getVerifiedWikimediaPhoto } from '../data/verifiedFacilityPhotos';
import { getStreetViewStaticUrl } from '../lib/googleMapsPlaces';

export type MapLayerChip =
  | 'All'
  | 'Posts'
  | 'Alerts'
  | 'Incidents'
  | 'Floods'
  | 'Fire'
  | 'Earthquake'
  | 'Roads'
  | 'Centers'
  | 'Hotlines';

import {
  isPendingIntakeIncident,
  sortIncidentsPendingNewestFirst,
} from '../utils/permissions';

export interface UnifiedMapPoint {
  id: string;
  chipCategory: Exclude<MapLayerChip, 'All'>;
  secondaryCategory?: Exclude<MapLayerChip, 'All'>;
  title: string;
  subtitle: string;
  municipality: string;
  statusLabel: string;
  tone: 'open' | 'watch' | 'closed' | 'unconfirmed';
  lat: number;
  lng: number;
  photoUrl?: string;
  details: string;
  timestamp: string;
  intakeStatus?: 'Pending' | 'Approved' | 'Rejected';
  intakeStage?: string;
  incidentStatus?: string;
  trackingCode?: string;
  reporterName?: string;
  reporterGender?: string;
  reporterEmail?: string;
  reporterPhone?: string;
}

const TONE_HEX: Record<UnifiedMapPoint['tone'], string> = {
  open: '#16A34A',
  watch: '#F59E0B',
  closed: '#E11D48',
  unconfirmed: '#64748B',
};

export const MUNICIPALITY_COORDS: Record<string, [number, number]> = {
  Agoncillo: [13.9349, 120.9277],
  Alitagtag: [13.8648, 121.0063],
  Balayan: [13.9377, 120.7327],
  Balete: [14.0172, 121.0956],
  'Batangas City': [13.7565, 121.0583],
  Bauan: [13.7917, 121.0086],
  'Calaca City': [13.9314, 120.8129],
  Calatagan: [13.8315, 120.6327],
  Cuenca: [13.9036, 121.0494],
  Ibaan: [13.8186, 121.1327],
  Laurel: [14.0493, 120.9333],
  Lemery: [13.8841, 120.9163],
  Lian: [14.0342, 120.6512],
  'Lipa City': [13.9411, 121.1631],
  Lobo: [13.6484, 121.2108],
  Mabini: [13.7501, 120.9417],
  Malvar: [14.0452, 121.1583],
  Mataasnakahoy: [13.9619, 121.1128],
  Nasugbu: [14.0722, 120.6317],
  'Padre Garcia': [13.8768, 121.2143],
  Rosario: [13.8453, 121.2054],
  'San Jose': [13.8781, 121.1056],
  'San Juan': [13.8256, 121.3964],
  'San Luis': [13.8548, 120.9164],
  'San Nicolas': [13.9278, 120.9508],
  'San Pascual': [13.7975, 121.0369],
  'Santa Teresita': [13.8622, 120.9806],
  'Sto. Tomas': [14.1079, 121.1414],
  Taal: [13.8803, 120.9233],
  Talisay: [14.0941, 121.0226],
  'Tanauan City': [14.0858, 121.1497],
  Taysan: [13.7963, 121.2016],
  Tingloy: [13.6582, 120.8736],
  Tuy: [14.0177, 120.7289],
  'All Batangas': [13.95, 121.08],
};

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getFallbackPhoto(category: UnifiedMapPoint['chipCategory']): string {
  switch (category) {
    case 'Centers':
      return PHOTO_ASSETS.evacCenter;
    case 'Floods':
      return PHOTO_ASSETS.riverGauge;
    case 'Roads':
      return PHOTO_ASSETS.roadMalvar;
    default:
      return PHOTO_ASSETS.taalLake;
  }
}

export function useUnifiedMapPoints(options?: {
  includePendingIncidents?: boolean;
}): UnifiedMapPoint[] {
  const { state } = useResilink();
  const includePendingIncidents = Boolean(options?.includePendingIncidents);

  return useMemo(() => {
    const points: UnifiedMapPoint[] = [];

    // Incidents: Public maps show Approved incidents; Staff Response Workspace shows Pending Intake Approval / Under Review at the very top newest-first
    const sortedIncidents = sortIncidentsPendingNewestFirst(state.incidents);
    for (const inc of sortedIncidents) {
      const intakeState = inc.intakeStatus ?? (inc.verifiedByStaff ? 'Approved' : 'Pending');
      if (intakeState === 'Rejected' || inc.status === 'Rejected') continue;
      const isPendingIntake = isPendingIntakeIncident(inc);
      if (!isPendingIntake && intakeState !== 'Approved') continue;
      if (isPendingIntake && !includePendingIncidents) {
        continue;
      }
      const cat: UnifiedMapPoint['chipCategory'] =
        inc.category === 'Fire'
          ? 'Fire'
          : inc.category === 'Earthquake'
          ? 'Earthquake'
          : inc.category === 'Flood'
          ? 'Floods'
          : 'Incidents';
      const tone: UnifiedMapPoint['tone'] = isPendingIntake
        ? 'watch'
        : !inc.verifiedByStaff
        ? 'unconfirmed'
        : inc.status === 'Resolved'
        ? 'open'
        : inc.alertLevel === 'Severe' || inc.alertLevel === 'Warning'
        ? 'closed'
        : 'watch';
      const fullReporterName =
        [inc.reporterFirstName, inc.reporterMiddleName, inc.reporterLastName]
          .map((s) => (s || '').trim())
          .filter(Boolean)
          .join(' ') || inc.reporterName;

      points.push({
        id: inc.id,
        chipCategory: 'Incidents',
        secondaryCategory: cat,
        title: inc.title,
        subtitle: `${inc.category} · ${inc.trackingCode}`,
        municipality: inc.municipality,
        statusLabel: isPendingIntake
          ? `Pending Intake Approval · ${inc.status}`
          : `${inc.status} · ${inc.alertLevel}`,
        tone,
        lat: inc.lat,
        lng: inc.lng,
        photoUrl: inc.photoUrl || PHOTO_ASSETS.roadMalvar,
        details: inc.updateSharedWithReporter || inc.description,
        timestamp: inc.createdAt || inc.updatedAt,
        intakeStatus: isPendingIntake ? 'Pending' : 'Approved',
        intakeStage: inc.intakeStage || (isPendingIntake ? 'Pending Intake Approval' : 'Approved · DMAD'),
        incidentStatus: inc.status,
        trackingCode: inc.trackingCode,
        ...(includePendingIncidents
          ? {
              reporterName: fullReporterName,
              reporterGender: inc.reporterGender,
              reporterEmail: inc.reporterEmail,
              reporterPhone: inc.reporterPhone,
            }
          : {}),
      });
    }

    // Flood stations
    for (const st of state.floodStations) {
      const tone: UnifiedMapPoint['tone'] =
        st.alertLevel === 'Severe' || st.alertLevel === 'Warning'
          ? 'closed'
          : st.alertLevel === 'Watch'
          ? 'watch'
          : 'open';
      points.push({
        id: st.id,
        chipCategory: 'Floods',
        title: `${st.stationName} · ${st.alertLevel}`,
        subtitle: `${st.waterLevelFt.toFixed(1)} ft (${st.measurementType}) · ${st.readingSource}`,
        municipality: st.municipality,
        statusLabel: st.alertLevel,
        tone,
        lat: st.lat,
        lng: st.lng,
        photoUrl: st.photoUrl || PHOTO_ASSETS.riverGauge,
        details: `Watch ${st.watchThresholdFt} ft / Warning ${st.warningThresholdFt} ft / Severe ${st.severeThresholdFt} ft`,
        timestamp: st.observationTime,
      });
    }

    // Roads
    for (const rd of state.roads) {
      const tone: UnifiedMapPoint['tone'] =
        rd.roadStatus === 'Closed' ? 'closed' : rd.roadStatus === 'Watch' ? 'watch' : 'open';
      points.push({
        id: rd.id,
        chipCategory: 'Roads',
        title: rd.roadName,
        subtitle: `Car: ${rd.carAccess} · Motorcycle: ${rd.motorcycleAccess}`,
        municipality: rd.municipality,
        statusLabel: rd.roadStatus,
        tone,
        lat: rd.lat,
        lng: rd.lng,
        photoUrl: rd.photoUrl || PHOTO_ASSETS.roadMalvar,
        details: rd.travelAdvisory || `Reported depth: ${rd.reportedDepthFt.toFixed(2)} ft`,
        timestamp: rd.updatedAt,
      });
    }

    // Evacuation centers
    for (const ec of state.evacuationCenters) {
      const available = Math.max(0, ec.capacity - ec.checkedIn);
      const tone: UnifiedMapPoint['tone'] =
        ec.status === 'Closed'
          ? 'closed'
          : ec.status === 'Full' || ec.status === 'Standby'
          ? 'watch'
          : 'open';
      points.push({
        id: ec.id,
        chipCategory: 'Centers',
        title: ec.centerName,
        subtitle: `${available} spaces available (${ec.checkedIn}/${ec.capacity})`,
        municipality: ec.municipality,
        statusLabel: ec.status,
        tone,
        lat: ec.lat,
        lng: ec.lng,
        photoUrl:
          ec.customPhotos?.exterior ||
          (ec.photoUrl && ec.photoUrl !== PHOTO_ASSETS.evacCenter
            ? ec.photoUrl
            : getVerifiedWikimediaPhoto(ec, 'exterior')?.url ||
              getStreetViewStaticUrl(ec.lat, ec.lng, 0)) ||
          PHOTO_ASSETS.evacCenter,
        details: `${ec.address} · ${ec.facilities}`,
        timestamp: ec.updatedAt,
      });
    }

    // Community updates (published with coords)
    for (const post of state.communityUpdates) {
      if (post.lat && post.lng && post.publicationStatus === 'Published') {
        points.push({
          id: post.id,
          chipCategory: 'Posts',
          title: post.postTitle,
          subtitle: `${post.updateType} · ${post.authorUnit}`,
          municipality: post.municipality,
          statusLabel: 'Published',
          tone: post.updateType === 'Flood' ? 'watch' : 'open',
          lat: post.lat,
          lng: post.lng,
          photoUrl: post.photoUrl || PHOTO_ASSETS.roadMalvar,
          details: post.summary,
          timestamp: post.lastUpdate,
        });
      }
    }

    // Public alerts (mapped via affected area coords)
    for (const al of state.publicAlerts) {
      const area = state.affectedAreas.find((a) => a.id === al.areaId);
      const fallback = MUNICIPALITY_COORDS[al.municipality] || [14.01, 121.14];
      points.push({
        id: al.id,
        chipCategory: 'Alerts',
        title: al.alertTitle,
        subtitle: `${al.alertType} Alert · ${al.areaName}`,
        municipality: al.municipality,
        statusLabel: al.alertLevel,
        tone:
          al.alertLevel === 'Severe' || al.alertLevel === 'Warning'
            ? 'closed'
            : al.alertLevel === 'Watch'
            ? 'watch'
            : 'open',
        lat: (area?.lat ?? fallback[0]) + 0.004,
        lng: (area?.lng ?? fallback[1]) + 0.004,
        photoUrl: area?.photoUrl || PHOTO_ASSETS.taalLake,
        details: al.publicMessage,
        timestamp: al.updatedAt,
      });
    }

    // Hotlines (mapped to municipal coordinates with deterministic 2D spread)
    for (const hot of state.hotlines) {
      if (!hot.contactActive) continue;
      const base = MUNICIPALITY_COORDS[hot.serviceCoverage] || [13.95, 121.08];
      let hash = 0;
      for (let i = 0; i < hot.id.length; i += 1) {
        hash = (hash * 31 + hot.id.charCodeAt(i)) | 0;
      }
      const latJitter = ((Math.abs(hash) % 11) - 5) * 0.0022;
      const lngJitter = ((Math.abs(hash >> 4) % 11) - 5) * 0.0024;
      points.push({
        id: hot.id,
        chipCategory: 'Hotlines',
        title: hot.serviceName,
        subtitle: `${hot.category} · ${hot.phoneNumber}`,
        municipality: hot.serviceCoverage,
        statusLabel: hot.is24x7Confirmed ? '24/7 Active' : hot.hours,
        tone: 'open',
        lat: base[0] + latJitter,
        lng: base[1] + lngJitter,
        photoUrl: PHOTO_ASSETS.evacCenter,
        details: `${hot.officeAddress || hot.serviceCoverage} · ${hot.hours}`,
        timestamp: hot.updatedAt,
      });
    }

    return points;
  }, [state, includePendingIncidents]);
}

interface SituationLeafletMapProps {
  points: UnifiedMapPoint[];
  heightClass?: string;
  selectedId?: string | null;
  highlightNonce?: number;
  invalidateKey?: string;
  onSelectPoint?: (pt: UnifiedMapPoint) => void;
  focusCoords?: { lat: number; lng: number; title?: string } | null;
  overlayTitle?: string;
  overlaySubtitle?: string;
  userLocation?: [number, number] | null;
}

export const SituationLeafletMap: React.FC<SituationLeafletMapProps> = ({
  points,
  heightClass = 'h-[340px] sm:h-[460px] w-full',
  selectedId,
  highlightNonce = 0,
  invalidateKey,
  onSelectPoint,
  focusCoords,
  overlayTitle,
  overlaySubtitle,
  userLocation,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Record<string, L.CircleMarker>>({});

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [13.96, 121.09],
      zoom: 11,
      minZoom: 4,
      maxZoom: 19,
      zoomControl: true,
      scrollWheelZoom: true,
      tapTolerance: 15,
      touchZoom: true,
      bounceAtZoomLimits: false,
    });
    map.zoomControl.setPosition('topleft');

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    const userGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersLayerRef.current = layerGroup;
    userLayerRef.current = userGroup;

    // Force immediate and deferred invalidateSize so tiles & pins never render blank
    map.invalidateSize({ animate: false });
    const t1 = window.setTimeout(() => map.invalidateSize({ animate: false }), 60);
    const t2 = window.setTimeout(() => map.invalidateSize({ animate: false }), 250);
    const t3 = window.setTimeout(() => map.invalidateSize({ animate: false }), 300);

    const handleWindowResize = () => {
      window.setTimeout(() => map.invalidateSize({ animate: false }), 60);
    };
    window.addEventListener('resize', handleWindowResize);

    // ResizeObserver ensures Leaflet renders full canvas when containers resize
    const ro = new ResizeObserver(() => {
      window.setTimeout(() => map.invalidateSize({ animate: false }), 30);
    });
    ro.observe(containerRef.current);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.removeEventListener('resize', handleWindowResize);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      userLayerRef.current = null;
    };
  }, []);

  // Trigger invalidateSize whenever tabs or layout filters change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t1 = window.setTimeout(() => map.invalidateSize({ animate: false }), 80);
    const t2 = window.setTimeout(() => map.invalidateSize({ animate: false }), 290);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [invalidateKey, points.length]);

  const onSelectPointRef = useRef(onSelectPoint);
  onSelectPointRef.current = onSelectPoint;

  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markerMapRef.current = {};

    points.forEach((pt) => {
      const color = TONE_HEX[pt.tone];
      const marker = L.circleMarker([pt.lat, pt.lng], {
        radius: 7.5,
        fillColor: color,
        color: '#FFFFFF',
        weight: 2.5,
        opacity: 1,
        fillOpacity: 0.95,
      });

      const photoSrc = pt.photoUrl || getFallbackPhoto(pt.chipCategory);
      const fallbackSvg = `<div style="display:none;height:118px;align-items:center;justify-content:center;background:linear-gradient(135deg,#0B1220,#1E293B);color:#F59E0B;font-size:11px;font-weight:600;padding:12px;text-align:center;">${escapeHtml(
        pt.municipality
      )} · ${escapeHtml(pt.chipCategory)}</div>`;

      const popupHtml = `
        <div class="font-sans">
          <div style="position:relative;height:122px;overflow:hidden;background:#0F172A;">
            <img
              src="${escapeHtml(photoSrc)}"
              alt="${escapeHtml(pt.title)}"
              referrerpolicy="no-referrer"
              style="width:100%;height:100%;object-fit:cover;display:block;"
              onerror="this.style.display='none';this.nextElementSibling.style.display='flex';"
            />
            ${fallbackSvg}
            <span style="position:absolute;top:8px;left:8px;background:rgba(11,18,32,0.86);color:#F8FAFC;font-size:10px;font-weight:600;padding:2px 8px;border-radius:6px;">
              ${escapeHtml(pt.chipCategory)}
            </span>
            <span style="position:absolute;top:8px;right:8px;background:${color};color:#FFFFFF;font-size:10px;font-weight:700;padding:2px 8px;border-radius:6px;">
              ${escapeHtml(pt.statusLabel)}
            </span>
          </div>
          <div style="padding:11px 12px;">
            <div style="font-size:13px;font-weight:700;line-height:1.3;margin-bottom:3px;">${escapeHtml(
              pt.title
            )}</div>
            <div style="font-size:11px;opacity:0.75;margin-bottom:6px;">${escapeHtml(
              pt.municipality
            )} · ${escapeHtml(pt.subtitle)}</div>
            <div style="font-size:11.5px;line-height:1.45;opacity:0.9;">${escapeHtml(
              pt.details
            )}</div>
            <div style="margin-top:8px;padding-top:6px;border-top:1px solid rgba(148,163,184,0.25);font-family:ui-monospace,monospace;font-size:10px;opacity:0.7;">
              ${pt.lat.toFixed(4)}°N, ${pt.lng.toFixed(4)}°E
            </div>
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml, {
        className: 'resilink-popup',
        maxWidth: 290,
      });

      marker.on('click', () => {
        onSelectPointRef.current?.(pt);
      });

      marker.addTo(layer);
      markerMapRef.current[pt.id] = marker;
    });
  }, [points]);

  useEffect(() => {
    points.forEach((pt) => {
      const marker = markerMapRef.current[pt.id];
      if (!marker) return;
      const isSelected = selectedId === pt.id;
      marker.setRadius(isSelected ? 10 : 7.5);
      marker.setStyle({
        color: isSelected ? '#F59E0B' : '#FFFFFF',
        weight: isSelected ? 3 : 2.5,
        fillOpacity: 0.95,
      });
    });
  }, [points, selectedId]);

  useEffect(() => {
    if (!selectedId || !mapRef.current) return;
    const map = mapRef.current;
    const marker = markerMapRef.current[selectedId];
    if (marker) {
      map.invalidateSize();
      const latlng = marker.getLatLng();
      map.flyTo(latlng, Math.max(map.getZoom(), 13), { duration: 0.5 });
      const popupTimer = window.setTimeout(() => {
        marker.openPopup();
      }, 120);
      return () => window.clearTimeout(popupTimer);
    }
  }, [selectedId, highlightNonce]);

  useEffect(() => {
    const map = mapRef.current;
    const uLayer = userLayerRef.current;
    if (!map || !uLayer) return;
    uLayer.clearLayers();
    if (userLocation) {
      map.invalidateSize();
      L.circleMarker(userLocation, {
        radius: 9,
        fillColor: '#2563EB',
        color: '#FFFFFF',
        weight: 3,
        fillOpacity: 1,
      })
        .bindPopup('<strong>Your current location</strong>')
        .addTo(uLayer)
        .openPopup();
      map.flyTo(userLocation, 13, { duration: 0.6 });
    }
  }, [userLocation]);

  useEffect(() => {
    if (!focusCoords || !mapRef.current) return;
    const map = mapRef.current;
    const t = window.setTimeout(() => {
      map.invalidateSize();
      map.flyTo([focusCoords.lat, focusCoords.lng], 14, { duration: 0.6 });
    }, 90);
    return () => window.clearTimeout(t);
  }, [focusCoords]);

  const jumpToRegion = (center: [number, number], zoom: number) => {
    mapRef.current?.flyTo(center, zoom, { duration: 0.6 });
  };

  return (
    <div
      style={{ minHeight: '340px' }}
      className={`relative isolate z-10 w-full ${heightClass} rounded-xl overflow-hidden border border-[#CBD5E1] dark:border-slate-700 bg-slate-200 dark:bg-slate-800`}
    >
      <div
        ref={containerRef}
        style={{ minHeight: '340px', height: '100%' }}
        className="w-full h-full relative"
      />

      {overlayTitle && (
        <div className="hidden md:block absolute bottom-12 left-3 z-10 max-w-[360px] sm:max-w-md bg-[#F6F8FA]/95 dark:bg-slate-900/95 backdrop-blur border border-[#CBD5E1] dark:border-slate-700 rounded-xl px-3.5 py-2 shadow-sm pointer-events-none">
          <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span className="truncate">{overlayTitle}</span>
          </div>
          {overlaySubtitle && (
            <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 truncate">
              {overlaySubtitle}
            </div>
          )}
        </div>
      )}

      {/* Region quick jump controls matching RESILINK reference */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1 bg-[#F6F8FA]/95 dark:bg-slate-900/95 backdrop-blur border border-[#CBD5E1] dark:border-slate-700 rounded-lg p-1 shadow-sm">
        <button
          type="button"
          onClick={() => jumpToRegion([13.96, 121.09], 11)}
          className="tactile min-h-[40px] sm:min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded-md text-[#0F172A] dark:text-slate-100 hover:bg-[#F59E0B]/15 whitespace-nowrap"
        >
          Batangas
        </button>
        <button
          type="button"
          onClick={() => jumpToRegion([14.18, 121.25], 9)}
          className="tactile min-h-[40px] sm:min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded-md text-[#0F172A] dark:text-slate-100 hover:bg-[#F59E0B]/15 whitespace-nowrap"
        >
          CALABARZON
        </button>
        <button
          type="button"
          onClick={() => jumpToRegion([12.88, 121.77], 6)}
          className="tactile min-h-[40px] sm:min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded-md text-[#0F172A] dark:text-slate-100 hover:bg-[#F59E0B]/15 whitespace-nowrap"
        >
          Philippines
        </button>
      </div>

      {/* Bottom Legend */}
      <div className="absolute bottom-3 left-3 z-10 max-w-[calc(100%-1.5rem)] flex flex-wrap items-center gap-3 bg-[#F6F8FA]/95 dark:bg-slate-900/95 backdrop-blur border border-[#CBD5E1] dark:border-slate-700 rounded-lg px-3 py-1.5 text-[10px] sm:text-[11px] font-medium text-[#0F172A] dark:text-slate-200 shadow-sm">
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A] shrink-0" />
          <span>Open / Normal</span>
        </span>
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B] shrink-0" />
          <span>Watch</span>
        </span>
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <span className="w-2.5 h-2.5 rounded-full bg-[#E11D48] shrink-0" />
          <span>Closed / Warning</span>
        </span>
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <span className="w-2.5 h-2.5 rounded-full bg-[#64748B] shrink-0" />
          <span>Unconfirmed</span>
        </span>
      </div>
    </div>
  );
};

interface MapPinPickerProps {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
  label?: string;
  municipality?: string;
  onLocationNotice?: (message: string) => void;
}

export const MapPinPicker: React.FC<MapPinPickerProps> = ({
  lat,
  lng,
  onChange,
  label = 'Click map to set exact coordinates *',
  municipality,
  onLocationNotice,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const [coordsText, setCoordsText] = useState(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    setCoordsText(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
  }, [lat, lng]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [lat || 14.045, lng || 121.158],
      zoom: 12,
      minZoom: 5,
      maxZoom: 18,
      scrollWheelZoom: false,
      tapTolerance: 15,
      touchZoom: true,
      bounceAtZoomLimits: false,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OSM',
      maxZoom: 18,
    }).addTo(map);

    const marker = L.circleMarker([lat || 14.045, lng || 121.158], {
      radius: 9,
      fillColor: '#F59E0B',
      color: '#0B1220',
      weight: 2.5,
      fillOpacity: 1,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const nextLat = Number(e.latlng.lat.toFixed(5));
      const nextLng = Number(e.latlng.lng.toFixed(5));
      marker.setLatLng([nextLat, nextLng]);
      onChange(nextLat, nextLng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    const timer = window.setTimeout(() => map.invalidateSize(), 150);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (markerRef.current && mapRef.current) {
      markerRef.current.setLatLng([lat, lng]);
    }
  }, [lat, lng]);

  const targetLgu = municipality && MUNICIPALITY_COORDS[municipality] ? municipality : 'Malvar';

  const handleUseCenter = (lguName: string) => {
    const c = MUNICIPALITY_COORDS[lguName] || [14.045, 121.158];
    onChange(c[0], c[1]);
    mapRef.current?.setView(c, 13);
  };

  const handlePinMyLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      handleUseCenter(targetLgu);
      onLocationNotice?.(`GPS unavailable — pinned ${targetLgu} center`);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(5));
        const nextLng = Number(pos.coords.longitude.toFixed(5));
        onChange(nextLat, nextLng);
        markerRef.current?.setLatLng([nextLat, nextLng]);
        mapRef.current?.setView([nextLat, nextLng], 15);
        setLocating(false);
        onLocationNotice?.('Pinned your current device location on map');
      },
      () => {
        setLocating(false);
        handleUseCenter(targetLgu);
        onLocationNotice?.(`Location permission unavailable — pinned ${targetLgu} center`);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#0F172A] dark:text-slate-200 flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#F59E0B]" />
          {label}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
            {coordsText}
          </span>
          <button
            type="button"
            disabled={locating}
            onClick={handlePinMyLocation}
            className="tactile min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1 sm:py-0.5 text-[11px] font-semibold rounded border border-[#F59E0B]/50 bg-[#F59E0B]/15 text-amber-900 dark:text-[#F59E0B] hover:bg-[#F59E0B]/25 disabled:opacity-60"
          >
            <Navigation className="w-3 h-3" />
            {locating ? 'Locating...' : 'Pin my location'}
          </button>
          <button
            type="button"
            onClick={() => handleUseCenter(targetLgu)}
            className="tactile min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1 sm:py-0.5 text-[11px] font-medium rounded border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-200"
          >
            <LocateFixed className="w-3 h-3 text-[#F59E0B]" /> {targetLgu}
          </button>
        </div>
      </div>
      <div
        ref={containerRef}
        className="relative isolate z-10 w-full h-44 rounded-lg overflow-hidden border border-[#CBD5E1] dark:border-slate-700"
      />
    </div>
  );
};
