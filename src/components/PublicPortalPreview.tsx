import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Building2,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Construction,
  Copy,
  Droplets,
  ExternalLink,
  History,
  Home,
  LayoutDashboard,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Menu,
  Navigation,
  Newspaper,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import {
  clearDeviceReceiptsStorage,
  DEVICE_RECEIPTS_STORAGE_KEY,
  PublicModuleId,
  formatShortDateTime,
  readDeviceReceipts,
  saveDeviceReceiptCode,
  useResilink,
} from '../context/ResilinkContext';
import {
  AlertLevel,
  BATANGAS_MUNICIPALITIES,
  EvacuationCenter,
  IncidentCategory,
  Municipality,
  RoadCondition,
  VehicleAccess,
} from '../types/resilink';
import { ResilinkLogoMark } from './ResilinkEmblem';
import {
  MUNICIPALITY_COORDS,
  MapLayerChip,
  MapPinPicker,
  SituationLeafletMap,
  useUnifiedMapPoints,
} from './LeafletMap';
import {
  AlertBadge,
  FieldInputClass,
  FieldTextareaClass,
  ModalShell,
  MunicipalityDropdown,
} from './ModuleChrome';
import { EvacuationCenter3DModal } from './EvacuationCenter3DModal';
import { ConnectivityControls, OfflineCachedBanner } from './ConnectivityControls';
import { OverviewQuickViewModal, QuickModalKind } from './OverviewQuickViewModal';
import { PHOTO_ASSETS } from '../data/initialData';
import {
  EMAIL_VALIDATION_ERROR,
  NAFieldInput,
  NATextareaField,
  PHONE_VALIDATION_ERROR,
  isValidEmailOrNA,
  isValidNumericPhoneOrNA,
} from './ValidatedFormFields';

const PUBLIC_MODULE_TITLES: Record<PublicModuleId, string> = {
  overview: 'Overview',
  situation_map: 'Situation map',
  community_updates: 'Community updates',
  evacuation_centers: 'Evacuation centers',
  roadblocks_roads: 'Roadblocks & roads',
  emergency_hotlines: 'Emergency hotlines',
  advisories: 'Advisories',
  track_report: 'Track my report',
  register: 'Register',
  settings: 'Settings',
};

const YOUTUBE_LOOP_URL =
  'https://www.youtube.com/embed/9A8ihv9nv60?autoplay=1&mute=1&loop=1&playlist=9A8ihv9nv60&playsinline=1&rel=0';

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const PublicPortalPreview: React.FC = () => {
  const {
    state,
    activePublicModule,
    setActivePublicModule,
    canGoBackPublic,
    goBackPublicModule,
    focusedMapLocation,
    setFocusedMapLocation,
    saveIncident,
    saveRoad,
    saveRegistration,
    showToast,
    offlineOutbox,
  } = useResilink();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const mainScrollRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [activePublicModule]);

  // Report incident modal
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<string | null>(null);
  const [lastReceiptOffline, setLastReceiptOffline] = useState(false);
  const [reportForm, setReportForm] = useState({
    title: '',
    municipality: '' as Municipality | '',
    areaId: state.affectedAreas[0]?.id || '',
    category: 'Flood' as IncidentCategory,
    alertLevel: 'Watch' as AlertLevel,
    reporterFirstName: '',
    reporterMiddleName: '',
    reporterLastName: '',
    reporterGender: '',
    reporterEmail: '',
    reporterPhone: '',
    description: '',
    lat: 13.95,
    lng: 121.08,
  });
  const [reportNA, setReportNA] = useState({
    middleName: false,
    email: false,
    phone: false,
    details: false,
  });
  const [reportErrors, setReportErrors] = useState<{
    email?: string;
    phone?: string;
  }>({});

  useEffect(() => {
    if (reportModalOpen) {
      setReportNA({
        middleName: false,
        email: false,
        phone: false,
        details: false,
      });
      setReportErrors({});
      setReportForm((f) => ({
        ...f,
        reporterMiddleName: f.reporterMiddleName === 'N/A' ? '' : f.reporterMiddleName,
        reporterEmail: f.reporterEmail === 'N/A' ? '' : f.reporterEmail,
        reporterPhone: f.reporterPhone === 'N/A' ? '' : f.reporterPhone,
        description: f.description === 'N/A' ? '' : f.description,
      }));
    }
  }, [reportModalOpen]);

  // Report a roadblock modal
  const [roadModalOpen, setRoadModalOpen] = useState(false);
  const [roadForm, setRoadForm] = useState({
    roadName: '',
    municipality: '' as Municipality | '',
    roadStatus: 'Watch' as RoadCondition['roadStatus'],
    reportedDepthFt: '0.5',
    carAccess: 'Watch' as VehicleAccess | 'Watch',
    motorcycleAccess: 'Closed' as VehicleAccess,
    travelAdvisory: '',
    lat: 13.95,
    lng: 121.08,
  });

  // 360° Building Interactive Viewer modal
  const [viewerCenter, setViewerCenter] = useState<EvacuationCenter | null>(null);
  const [activeQuickModal, setActiveQuickModal] = useState<QuickModalKind | null>(null);

  // Track report state (strictly scoped to current device's localStorage)
  const [deviceReceipts, setDeviceReceipts] = useState<string[]>(() => readDeviceReceipts());
  const [trackingInput, setTrackingInput] = useState<string>(
    () => readDeviceReceipts()[0] || ''
  );
  const [lookedUpCode, setLookedUpCode] = useState<string>(
    () => readDeviceReceipts()[0] || ''
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleReceiptStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === DEVICE_RECEIPTS_STORAGE_KEY) {
        setDeviceReceipts(readDeviceReceipts());
      }
    };
    window.addEventListener('storage', handleReceiptStorage);
    return () => window.removeEventListener('storage', handleReceiptStorage);
  }, []);

  // Situation map state
  const [mapChip, setMapChip] = useState<MapLayerChip>('All');
  const [hazardFilter, setHazardFilter] = useState<string>('All');
  const [selectedMapId, setSelectedMapId] = useState<string | null>(null);
  const [highlightNonce, setHighlightNonce] = useState(0);
  const [userCoords, setUserCoords] = useState<[number, number] | null>(null);
  const [mapPage, setMapPage] = useState(1);
  const publicMapWrapRef = useRef<HTMLDivElement | null>(null);

  // Community updates filters
  const [postMuni, setPostMuni] = useState('All Batangas');
  const [postType, setPostType] = useState('All');
  const [postSearch, setPostSearch] = useState('');
  const [postDateFrom, setPostDateFrom] = useState('');
  const [postDateTo, setPostDateTo] = useState('');
  const [photosOnly, setPhotosOnly] = useState(false);

  // Evacuation centers filters & pagination
  const [shelterSearch, setShelterSearch] = useState('');
  const [shelterMuni, setShelterMuni] = useState('All Batangas');
  const [shelterPage, setShelterPage] = useState(1);
  const SHELTER_PAGE_SIZE = 10;

  // Roadblocks filters
  const [roadSearch, setRoadSearch] = useState('');
  const [roadMuni, setRoadMuni] = useState('All Batangas');
  const [roadStatusFilter, setRoadStatusFilter] = useState('All');

  // Hotlines filters & pagination
  const [hotlineSearch, setHotlineSearch] = useState('');
  const [hotlineMuni, setHotlineMuni] = useState('All Batangas');
  const [hotlineService, setHotlineService] = useState('All');
  const [lguAccordionOpen, setLguAccordionOpen] = useState(false);
  const HOTLINES_PER_PAGE = 5;
  const [hotlinePage, setHotlinePage] = useState(1);

  // Advisories filter
  const [advisoryFilter, setAdvisoryFilter] = useState<'All' | 'Watch' | 'Closed' | 'Open'>('All');

  // Register form state
  const [regSubmittedName, setRegSubmittedName] = useState<string | null>(null);
  const [regQueuedOffline, setRegQueuedOffline] = useState(false);
  const [regForm, setRegForm] = useState({
    fullName: '',
    age: '',
    barangay: '',
    homeAddress: '',
    phone: '',
    householdLabel: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    municipality: '' as Municipality | '',
    supportNeeds: 'None',
    medicalCondition: '',
    agreed: false,
  });
  const [regNA, setRegNA] = useState({
    phone: false,
    emergencyName: false,
    emergencyPhone: false,
    medicalCondition: false,
  });
  const [regErrors, setRegErrors] = useState<{
    phone?: string;
    emergencyPhone?: string;
  }>({});

  // Live-synced datasets from Response Workspace
  const publishedAlerts = useMemo(
    () => state.publicAlerts.filter((a) => a.publishToPublicDashboard),
    [state.publicAlerts]
  );
  const publishedPosts = useMemo(
    () =>
      state.communityUpdates.filter(
        (p) => p.publicPost && p.publicationStatus === 'Published'
      ),
    [state.communityUpdates]
  );
  const publishedRoads = useMemo(
    () => state.roads.filter((r) => r.published),
    [state.roads]
  );

  // Advisories combining published public alerts + active flood monitoring station notices
  const combinedAdvisories = useMemo(() => {
    const items: {
      id: string;
      title: string;
      badge: 'Watch' | 'Closed' | 'Open';
      readingTag: string;
      message: string;
      guidance: string;
      location: string;
      updatedAt: string;
      lat: number;
      lng: number;
      type: string;
    }[] = [];

    for (const st of state.floodStations) {
      const badge: 'Watch' | 'Closed' | 'Open' =
        st.alertLevel === 'Severe' || st.alertLevel === 'Warning'
          ? 'Closed'
          : st.alertLevel === 'Watch'
          ? 'Watch'
          : 'Open';
      items.push({
        id: `adv-st-${st.id}`,
        title: `${st.stationName} · ${st.alertLevel}`,
        badge,
        readingTag: `${st.waterLevelFt.toFixed(1)} ft (${st.measurementType})`,
        message: `Station reading: ${st.waterLevelFt.toFixed(1)} ft (${st.measurementType}). Watch threshold ${st.watchThresholdFt} ft / Warning ${st.warningThresholdFt} ft / Severe ${st.severeThresholdFt} ft.`,
        guidance:
          badge === 'Closed'
            ? 'Avoid low-lying roads and coordinate immediately with your barangay DRRMO.'
            : badge === 'Watch'
            ? 'Prepare go-bags for ground-floor households and check Roadblocks & roads before travel.'
            : 'Conditions currently within normal limits. Continue routine monitoring.',
        location: `${st.areaName} (${st.municipality})`,
        updatedAt: st.observationTime || st.updatedAt,
        lat: st.lat,
        lng: st.lng,
        type: 'Flood',
      });
    }

    for (const al of publishedAlerts) {
      const area = state.affectedAreas.find((a) => a.id === al.areaId);
      const badge: 'Watch' | 'Closed' | 'Open' =
        al.alertLevel === 'Severe' || al.alertLevel === 'Warning'
          ? 'Closed'
          : al.alertLevel === 'Watch'
          ? 'Watch'
          : 'Open';
      items.push({
        id: `adv-al-${al.id}`,
        title: al.alertTitle,
        badge,
        readingTag: `${al.alertType} · ${al.alertLevel}`,
        message: al.publicMessage,
        guidance: al.guidance || 'Follow verified local authority instructions.',
        location: `${al.areaName} (${al.municipality})`,
        updatedAt: al.updatedAt,
        lat: area?.lat ?? 14.045,
        lng: area?.lng ?? 121.158,
        type: al.alertType,
      });
    }

    return items;
  }, [state.floodStations, publishedAlerts, state.affectedAreas]);

  // Unified Map Points filtered for Situation Map
  const allPoints = useUnifiedMapPoints();
  const visiblePoints = useMemo(() => {
    return allPoints.filter((p) => {
      const matchesChip =
        mapChip === 'All' || p.chipCategory === mapChip || p.secondaryCategory === mapChip;
      if (!matchesChip) return false;
      if (hazardFilter !== 'All') {
        const hay = `${p.title} ${p.subtitle} ${p.chipCategory} ${p.secondaryCategory || ''} ${p.details}`.toLowerCase();
        if (!hay.includes(hazardFilter.toLowerCase())) return false;
      }
      return true;
    });
  }, [allPoints, mapChip, hazardFilter]);

  useEffect(() => {
    setMapPage(1);
  }, [mapChip, hazardFilter, visiblePoints.length]);

  const MAP_PAGE_SIZE = 5;
  const totalMapPages = Math.max(1, Math.ceil(visiblePoints.length / MAP_PAGE_SIZE));
  const pagedMapPoints = visiblePoints.slice(
    (mapPage - 1) * MAP_PAGE_SIZE,
    mapPage * MAP_PAGE_SIZE
  );

  // Overview KPIs
  const openCentersList = useMemo(
    () => state.evacuationCenters.filter((c) => c.status === 'Open'),
    [state.evacuationCenters]
  );
  const capacityCentersList = useMemo(
    () => state.evacuationCenters.filter((c) => c.status !== 'Closed'),
    [state.evacuationCenters]
  );
  const monitoringAreasList = useMemo(
    () => state.affectedAreas.filter((a) => a.status !== 'Cleared'),
    [state.affectedAreas]
  );
  const openCentersCount = openCentersList.length;
  const availableSpacesTotal = capacityCentersList.reduce(
    (acc, c) => acc + Math.max(0, c.capacity - c.checkedIn),
    0
  );
  const monitoringAreasCount = monitoringAreasList.length;

  const activeWatchesCount = visiblePoints.filter((p) => p.tone === 'watch').length;
  const activeIncidentsCount = state.incidents.filter(
    (i) =>
      (i.intakeStatus ?? (i.verifiedByStaff ? 'Approved' : 'Pending')) === 'Approved' &&
      i.status !== 'Resolved'
  ).length;
  const floodPointsCount = state.floodStations.length;

  const trackedIncident = useMemo(() => {
    const code = lookedUpCode.trim().toLowerCase();
    if (!code) return undefined;
    const liveMatch = state.incidents.find(
      (i) =>
        (i.trackingCode || '').toLowerCase() === code ||
        (i.receiptCode || '').toLowerCase() === code
    );
    if (liveMatch) {
      return { ...liveMatch, isQueuedOffline: false as const };
    }
    const outboxMatch = offlineOutbox.find(
      (o) =>
        (o.kind === 'citizen_incident' || o.kind === 'staff_incident') &&
        o.trackingCode &&
        o.trackingCode.toLowerCase() === code
    );
    if (!outboxMatch) return undefined;
    const payload = outboxMatch.payload as Record<string, unknown>;
    return {
      id: outboxMatch.id,
      trackingCode: outboxMatch.trackingCode || '',
      title: outboxMatch.title,
      areaName: String(payload.areaName || outboxMatch.municipality || 'Batangas'),
      municipality: outboxMatch.municipality,
      assignedTeam: 'Queued for DMAD Intake',
      status: 'Under Review' as const,
      intakeStatus: 'Pending' as const,
      intakeStage: 'Pending Intake Approval',
      rejectionReason: undefined,
      isQueuedOffline: true as const,
      timeline: [
        {
          timestamp: outboxMatch.createdAt,
          status: 'Under Review' as const,
          note: 'Saved locally in offline store-and-forward outbox (Waiting for Signal). Will automatically route to DMAD Pending Intake Approval when Wi-Fi returns.',
          author: 'Community Portal',
        },
      ],
    };
  }, [state.incidents, offlineOutbox, lookedUpCode]);

  const handleUseMyLocation = () => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords: [number, number] = [pos.coords.latitude, pos.coords.longitude];
          setUserCoords(coords);
          showToast('Centered on your device location', 'info');
        },
        () => {
          setUserCoords([14.0452, 121.1583]);
          showToast('Location permission unavailable — centered on Malvar, Batangas', 'info');
        },
        { timeout: 4500 }
      );
    } else {
      setUserCoords([14.0452, 121.1583]);
      showToast('Centered on Malvar, Batangas reference point', 'info');
    }
  };

  const focusPointOnMap = (lat: number, lng: number, title: string) => {
    setFocusedMapLocation({ lat, lng, title });
    setActivePublicModule('situation_map');
  };

  const handleRefreshFeed = () => {
    showToast('Community advisories & shelter status refreshed', 'info');
  };

  const handleReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportForm.title.trim()) {
      showToast('Please enter an incident title', 'error');
      return;
    }
    if (!reportForm.municipality) {
      showToast('Please choose a city / municipality', 'error');
      return;
    }
    if (!reportForm.reporterFirstName.trim() || !reportForm.reporterLastName.trim()) {
      showToast('First name and last name are required', 'error');
      return;
    }
    if (!reportForm.reporterGender) {
      showToast('Please select a gender option', 'error');
      return;
    }
    const nextErrors: { email?: string; phone?: string } = {};
    if (!isValidEmailOrNA(reportForm.reporterEmail, reportNA.email, true)) {
      nextErrors.email = EMAIL_VALIDATION_ERROR;
    }
    if (!isValidNumericPhoneOrNA(reportForm.reporterPhone, reportNA.phone, true)) {
      nextErrors.phone = PHONE_VALIDATION_ERROR;
    }
    if (nextErrors.email || nextErrors.phone) {
      setReportErrors(nextErrors);
      showToast('Please fix the highlighted contact details before submitting', 'error');
      return;
    }
    setReportErrors({});

    const normalizedMiddleName = reportNA.middleName
      ? 'N/A'
      : reportForm.reporterMiddleName.trim();
    const normalizedEmail = reportNA.email ? 'N/A' : reportForm.reporterEmail.trim();
    const normalizedPhone = reportNA.phone ? 'N/A' : reportForm.reporterPhone.trim();
    const normalizedDescription = reportNA.details ? 'N/A' : reportForm.description.trim();

    const fullReporterName = [
      reportForm.reporterFirstName,
      reportNA.middleName ? '' : reportForm.reporterMiddleName,
      reportForm.reporterLastName,
    ]
      .map((s) => s.trim())
      .filter(Boolean)
      .join(' ');

    const res = saveIncident(
      {
        ...reportForm,
        reporterMiddleName: normalizedMiddleName,
        reporterEmail: normalizedEmail,
        reporterPhone: normalizedPhone,
        description: normalizedDescription,
        reporterName: fullReporterName,
        municipality: reportForm.municipality as Municipality,
        status: 'Under Review',
        intakeStage: 'Pending Intake Approval',
        verifiedByStaff: false,
      },
      true
    );
    setLastReceiptOffline(Boolean(res.queuedOffline));
    if (res.trackingCode) {
      const updatedReceipts = saveDeviceReceiptCode(res.trackingCode);
      setDeviceReceipts(updatedReceipts);
      setLastReceipt(res.trackingCode);
      setTrackingInput(res.trackingCode);
      setLookedUpCode(res.trackingCode);
    }
    setReportForm((f) => ({
      ...f,
      title: '',
      reporterMiddleName: '',
      reporterEmail: '',
      reporterPhone: '',
      description: '',
    }));
    setReportNA({ middleName: false, email: false, phone: false, details: false });
    setReportErrors({});
  };

  const handleRoadblockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roadForm.roadName.trim()) {
      showToast('Please enter a road or highway name', 'error');
      return;
    }
    if (!roadForm.municipality) {
      showToast('Please choose a city / municipality', 'error');
      return;
    }
    const resolvedCar: VehicleAccess =
      roadForm.carAccess === 'Watch' ? 'Restricted' : roadForm.carAccess;
    saveRoad(
      {
        roadName: roadForm.roadName.trim(),
        municipality: roadForm.municipality as Municipality,
        roadStatus: roadForm.roadStatus,
        reportedDepthFt: Number(roadForm.reportedDepthFt || 0),
        carAccess: resolvedCar,
        motorcycleAccess: roadForm.motorcycleAccess,
        travelAdvisory:
          roadForm.travelAdvisory.trim() ||
          `Community-reported ${roadForm.roadStatus.toLowerCase()} condition.`,
        published: true,
        lat: roadForm.lat,
        lng: roadForm.lng,
        photoUrl: PHOTO_ASSETS.roadMalvar,
      },
      true
    );
    setRoadModalOpen(false);
    setRoadForm({
      roadName: '',
      municipality: '',
      roadStatus: 'Watch',
      reportedDepthFt: '0.5',
      carAccess: 'Restricted',
      motorcycleAccess: 'Closed',
      travelAdvisory: '',
      lat: 13.95,
      lng: 121.08,
    });
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!regForm.municipality) {
      showToast('Please choose a city / municipality', 'error');
      return;
    }
    const nextRegErrors: { phone?: string; emergencyPhone?: string } = {};
    if (!isValidNumericPhoneOrNA(regForm.phone, regNA.phone, true)) {
      nextRegErrors.phone = PHONE_VALIDATION_ERROR;
    }
    if (!isValidNumericPhoneOrNA(regForm.emergencyContactPhone, regNA.emergencyPhone, true)) {
      nextRegErrors.emergencyPhone = PHONE_VALIDATION_ERROR;
    }
    if (nextRegErrors.phone || nextRegErrors.emergencyPhone) {
      setRegErrors(nextRegErrors);
      showToast('Please fix the highlighted phone number fields before submitting', 'error');
      return;
    }
    if (!regForm.agreed) {
      showToast('Please confirm privacy consent before submitting', 'error');
      return;
    }
    setRegErrors({});
    const submittedName = regForm.fullName.trim();
    const regRes = saveRegistration(
      {
        fullName: submittedName,
        age: Number(regForm.age || 30),
        barangay: regForm.barangay,
        homeAddress: regForm.homeAddress,
        phone: regNA.phone ? 'N/A' : regForm.phone.trim(),
        householdLabel: regForm.householdLabel,
        emergencyContactName: regNA.emergencyName ? 'N/A' : regForm.emergencyContactName.trim(),
        emergencyContactPhone: regNA.emergencyPhone ? 'N/A' : regForm.emergencyContactPhone.trim(),
        municipality: regForm.municipality as Municipality,
        supportNeeds: regForm.supportNeeds,
        medicalCondition: regNA.medicalCondition ? 'N/A' : regForm.medicalCondition.trim(),
        reviewStatus: 'Pending',
      },
      undefined,
      true
    );
    setRegQueuedOffline(Boolean(regRes.queuedOffline));
    setRegSubmittedName(submittedName);
    setRegForm({
      fullName: '',
      age: '',
      barangay: '',
      homeAddress: '',
      phone: '',
      householdLabel: '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      municipality: '',
      supportNeeds: 'None',
      medicalCondition: '',
      agreed: false,
    });
    setRegNA({
      phone: false,
      emergencyName: false,
      emergencyPhone: false,
      medicalCondition: false,
    });
    setRegErrors({});
  };

  // Filtered Community Updates
  const filteredPosts = useMemo(() => {
    return publishedPosts.filter((p) => {
      if (postMuni !== 'All Batangas' && p.municipality !== postMuni) return false;
      if (postType !== 'All' && p.updateType !== postType) return false;
      if (photosOnly && !p.photoUrl) return false;
      const datePart = (p.lastUpdate || p.createdAt).slice(0, 10);
      if (postDateFrom && datePart < postDateFrom) return false;
      if (postDateTo && datePart > postDateTo) return false;
      if (postSearch.trim()) {
        const hay = `${p.postTitle} ${p.barangay} ${p.municipality} ${p.summary} ${p.landmark} ${p.authorUnit}`.toLowerCase();
        if (!hay.includes(postSearch.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [publishedPosts, postMuni, postType, postSearch, postDateFrom, postDateTo, photosOnly]);

  // Filtered Evacuation Centers
  const refLat = userCoords ? userCoords[0] : 14.0452;
  const refLng = userCoords ? userCoords[1] : 121.1583;
  const filteredShelters = useMemo(() => {
    return state.evacuationCenters
      .filter((c) => {
        if (shelterMuni !== 'All Batangas' && c.municipality !== shelterMuni) return false;
        if (shelterSearch.trim()) {
          const hay = `${c.centerName} ${c.address} ${c.municipality} ${c.facilities}`.toLowerCase();
          if (!hay.includes(shelterSearch.trim().toLowerCase())) return false;
        }
        return true;
      })
      .map((c) => ({
        center: c,
        distanceKm: haversineKm(refLat, refLng, c.lat, c.lng),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [state.evacuationCenters, shelterMuni, shelterSearch, refLat, refLng]);

  useEffect(() => {
    setShelterPage(1);
  }, [shelterSearch, shelterMuni]);

  const coveredLguCount = useMemo(
    () => new Set(state.evacuationCenters.map((c) => c.municipality)).size,
    [state.evacuationCenters]
  );

  const totalShelterPages = Math.max(1, Math.ceil(filteredShelters.length / SHELTER_PAGE_SIZE));
  const safeShelterPage = Math.min(shelterPage, totalShelterPages);
  const pagedShelters = useMemo(
    () =>
      filteredShelters.slice(
        (safeShelterPage - 1) * SHELTER_PAGE_SIZE,
        safeShelterPage * SHELTER_PAGE_SIZE
      ),
    [filteredShelters, safeShelterPage]
  );
  const shelterRangeStart =
    filteredShelters.length === 0 ? 0 : (safeShelterPage - 1) * SHELTER_PAGE_SIZE + 1;
  const shelterRangeEnd = Math.min(
    filteredShelters.length,
    safeShelterPage * SHELTER_PAGE_SIZE
  );

  // Filtered Roads
  const filteredRoads = useMemo(() => {
    return publishedRoads.filter((r) => {
      if (roadMuni !== 'All Batangas' && r.municipality !== roadMuni) return false;
      if (roadStatusFilter !== 'All' && r.roadStatus !== roadStatusFilter) return false;
      if (roadSearch.trim()) {
        const hay = `${r.roadName} ${r.municipality} ${r.travelAdvisory}`.toLowerCase();
        if (!hay.includes(roadSearch.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [publishedRoads, roadMuni, roadStatusFilter, roadSearch]);

  // Active hotline counts per LGU (for Browse all 34 cities & municipalities badges)
  const hotlineCountsByMuni = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const h of state.hotlines) {
      if (!h.contactActive) continue;
      counts[h.serviceCoverage] = (counts[h.serviceCoverage] || 0) + 1;
    }
    return counts;
  }, [state.hotlines]);

  // Filtered Hotlines
  const filteredHotlines = useMemo(() => {
    const list = state.hotlines.filter((h) => {
      if (!h.contactActive) return false;
      if (
        hotlineMuni !== 'All Batangas' &&
        h.serviceCoverage !== hotlineMuni &&
        h.serviceCoverage !== 'All Batangas'
      ) {
        return false;
      }
      if (hotlineService !== 'All' && h.category !== hotlineService) return false;
      if (hotlineSearch.trim()) {
        const hay = `${h.serviceName} ${h.phoneNumber} ${h.serviceCoverage} ${h.category} ${h.officeAddress}`.toLowerCase();
        if (!hay.includes(hotlineSearch.trim().toLowerCase())) return false;
      }
      return true;
    });
    if (hotlineMuni !== 'All Batangas') {
      return [...list].sort((a, b) => {
        const rank = (h: typeof a) =>
          h.serviceCoverage === hotlineMuni
            ? 0
            : h.id === 'hot-1' || h.id === 'hot-2'
            ? 1
            : 2;
        return rank(a) - rank(b);
      });
    }
    return list;
  }, [state.hotlines, hotlineMuni, hotlineService, hotlineSearch]);

  useEffect(() => {
    setHotlinePage(1);
  }, [hotlineMuni, hotlineService, hotlineSearch, activePublicModule]);

  const totalHotlinePages = Math.max(1, Math.ceil(filteredHotlines.length / HOTLINES_PER_PAGE));
  const currentHotlinePage = Math.min(hotlinePage, totalHotlinePages);
  const hotlineStartIndex =
    filteredHotlines.length === 0 ? 0 : (currentHotlinePage - 1) * HOTLINES_PER_PAGE + 1;
  const hotlineEndIndex = Math.min(
    currentHotlinePage * HOTLINES_PER_PAGE,
    filteredHotlines.length
  );
  const paginatedHotlines = useMemo(
    () =>
      filteredHotlines.slice(
        (currentHotlinePage - 1) * HOTLINES_PER_PAGE,
        currentHotlinePage * HOTLINES_PER_PAGE
      ),
    [filteredHotlines, currentHotlinePage]
  );

  const goToHotlinePage = (nextPage: number) => {
    setHotlinePage(Math.min(Math.max(1, nextPage), totalHotlinePages));
  };

  // Filtered Advisories
  const filteredAdvisories = useMemo(() => {
    if (advisoryFilter === 'All') return combinedAdvisories;
    return combinedAdvisories.filter((a) => a.badge === advisoryFilter);
  }, [combinedAdvisories, advisoryFilter]);

  const navItems: { id: PublicModuleId; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'situation_map', label: 'Situation map', icon: <MapIcon className="w-4 h-4" /> },
    { id: 'community_updates', label: 'Community updates', icon: <Newspaper className="w-4 h-4" /> },
    { id: 'evacuation_centers', label: 'Evacuation centers', icon: <Building2 className="w-4 h-4" /> },
    { id: 'roadblocks_roads', label: 'Roadblocks & roads', icon: <Construction className="w-4 h-4" /> },
    { id: 'emergency_hotlines', label: 'Emergency hotlines', icon: <Phone className="w-4 h-4" /> },
    { id: 'advisories', label: 'Advisories', icon: <Bell className="w-4 h-4" /> },
  ];

  const activityItems: { id: PublicModuleId; label: string; icon: React.ReactNode }[] = [
    { id: 'track_report', label: 'Track my report', icon: <History className="w-4 h-4" /> },
    { id: 'register', label: 'Register', icon: <UserPlus className="w-4 h-4" /> },
  ];

  const featured3DCenters = useMemo(() => {
    const names = [
      'City Evacuation Center of Sto. Tomas, Batangas',
      'Riverside Community Evacuation Center',
      'Pansipit Socio-Civic Center',
    ];
    return names.map((name, idx) => {
      const match = state.evacuationCenters.find((c) =>
        c.centerName.toLowerCase().includes(name.toLowerCase())
      );
      return (
        match ||
        state.evacuationCenters[idx] || {
          id: `featured-${idx}`,
          centerName: name,
          municipality: idx === 0 ? 'Sto. Tomas' : idx === 1 ? 'Batangas City' : 'Agoncillo',
          linkedAffectedAreaId: '',
          address: idx === 0 ? 'Brgy. San Roque, Sto. Tomas, Batangas' : 'Batangas Province',
          capacity: 200,
          checkedIn: 40,
          status: 'Open' as const,
          facilities: 'Entrance ramp, Medical annex, Perimeter access road',
          contactPhone: '043-778-2410',
          verifiedByStaff: true,
          lat: 14.1079,
          lng: 121.1414,
          photoUrl: PHOTO_ASSETS.evacCenter,
          updatedAt: new Date().toISOString(),
        }
      );
    });
  }, [state.evacuationCenters]);

  const handleSelectPublic = (id: PublicModuleId) => {
    setActivePublicModule(id);
  };

  const highestAlert =
    publishedAlerts.find((a) => a.alertLevel === 'Severe') ||
    publishedAlerts.find((a) => a.alertLevel === 'Warning') ||
    publishedAlerts.find((a) => a.alertLevel === 'Watch') ||
    publishedAlerts[0];

  return (
    <div className="h-[100dvh] md:h-screen w-screen overflow-hidden flex flex-col bg-[#E5E9EF] dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F1F5F9]">
      {/* Top App Bar (Clean Mobile Header <768px & Sleek Desktop Bar >=768px) */}
      <header className="relative shrink-0 z-30 h-14 px-3 md:px-5 flex items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0B1220] text-white select-none">
        {/* Left: Mobile AGAPAY Logo (<768px) | Clean Screen Title + Subtle Back Button (>=768px) */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="md:hidden flex items-center gap-2 shrink-0">
            <ResilinkLogoMark size={26} />
            <span className="text-sm tracking-tight text-white whitespace-nowrap">
              <strong className="font-extrabold tracking-tight">AGAP</strong>
              <span className="font-normal text-[#F59E0B]">AY</span>
            </span>
          </div>

          <h1 className="max-md:hidden text-sm font-semibold text-white truncate max-w-[260px]">
            {PUBLIC_MODULE_TITLES[activePublicModule]}
          </h1>

          <button
            type="button"
            onClick={goBackPublicModule}
            disabled={!canGoBackPublic}
            aria-label="Back to previous section"
            className={`max-md:hidden w-8 h-8 rounded-lg bg-[#162033] hover:bg-[#1E293B] border border-slate-700 flex items-center justify-center transition shrink-0 outline-none focus:outline-none ${
              canGoBackPublic
                ? 'text-slate-200 hover:text-white active:scale-95 cursor-pointer'
                : 'text-slate-400 opacity-50 cursor-not-allowed'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>

        {/* Right: Emerald Telemetry + Outbox + Amber Track report + Solid Crimson Report Incident */}
        <div className="flex items-center gap-2.5 shrink-0">
          <ConnectivityControls compact showOutbox darkSurface />
          <button
            type="button"
            onClick={() => setActivePublicModule('track_report')}
            aria-label="Track report"
            style={{ backgroundColor: '#162032', border: '1px solid #293548', outline: 'none' }}
            className="max-md:hidden inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-white text-xs font-semibold transition-all active:scale-[0.98] cursor-pointer hover:brightness-125 whitespace-nowrap"
          >
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: '#F59E0B' }} />
            <span>Track report</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLastReceipt(null);
              setLastReceiptOffline(false);
              setReportModalOpen(true);
            }}
            className="max-md:hidden inline-flex items-center gap-2 px-4 py-1.5 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold tracking-wide shadow-[0_2px_10px_rgba(225,29,72,0.45)] transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap outline-none focus:outline-none"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Report Incident</span>
          </button>
        </div>
      </header>

      <OfflineCachedBanner showOutbox />

      {/* Mobile Slide-Over Navigation Drawer (z-[9995]) — Kept mounted for smooth open/close transitions */}
      <div
        className={`fixed inset-0 z-[9995] md:hidden flex ${
          mobileDrawerOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        role="dialog"
        aria-modal={mobileDrawerOpen ? 'true' : undefined}
        aria-hidden={!mobileDrawerOpen}
        aria-label="Community Resilience Navigation Menu"
      >
        <div
          className={`fixed inset-0 bg-[#0B1220]/70 backdrop-blur-sm transition-opacity duration-300 ease-out ${
            mobileDrawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
          onClick={() => setMobileDrawerOpen(false)}
        />
        <aside
          className={`relative z-10 w-72 max-w-[85vw] h-full bg-[#0B1220] text-white border-r border-slate-800 flex flex-col justify-between shadow-2xl select-none transform-gpu transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            mobileDrawerOpen
              ? 'translate-x-0 pointer-events-auto'
              : '-translate-x-full pointer-events-none'
          }`}
        >
          <div className="shrink-0 px-4 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <ResilinkLogoMark size={28} />
              <div className="min-w-0">
                <div className="text-sm tracking-tight text-white leading-none">
                  <span>
                    <strong className="font-extrabold">AGAP</strong>
                    <span className="font-normal text-[#F59E0B]">AY</span>
                  </span>
                </div>
                <div className="text-[9px] font-bold tracking-widest text-slate-400 uppercase mt-1 truncate">
                  COMMUNITY RESILIENCE
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              tabIndex={mobileDrawerOpen ? 0 : -1}
              aria-label="Close navigation menu"
              className="w-9 h-9 rounded-lg border border-slate-700 bg-slate-900 flex items-center justify-center text-slate-300 hover:text-white transition-transform duration-200 active:scale-90 cursor-pointer"
            >
              <X
                className={`w-4 h-4 transition-transform duration-200 ${
                  mobileDrawerOpen ? 'rotate-0 scale-100' : '-rotate-90 scale-75'
                }`}
              />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto overscroll-contain sidebar-scroll px-3 py-4 space-y-5">
            <div>
              <div className="px-2.5 mb-2 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                YOUR COMMUNITY
              </div>
              <div className="space-y-1">
                {navItems.map((it, idx) => {
                  const isActive = activePublicModule === it.id;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      tabIndex={mobileDrawerOpen ? 0 : -1}
                      style={{
                        transitionDelay: mobileDrawerOpen ? `${idx * 50}ms` : '0ms',
                      }}
                      onClick={() => {
                        handleSelectPublic(it.id);
                        setMobileDrawerOpen(false);
                      }}
                      className={`w-full min-h-[42px] flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs whitespace-nowrap transition-all duration-300 ease-out hover:translate-x-0.5 nav-transition outline-none focus:outline-none ${
                        mobileDrawerOpen
                          ? 'opacity-100 translate-y-0'
                          : 'opacity-0 translate-y-2'
                      } ${
                        isActive
                          ? 'bg-[#F59E0B] text-[#0B1220] font-bold shadow-[0_2px_10px_rgba(245,158,11,0.35)]'
                          : 'font-medium text-slate-300 hover:bg-[#162033] hover:text-white'
                      }`}
                    >
                      <span className="shrink-0">{it.icon}</span>
                      <span className="truncate">{it.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="px-2.5 mb-2 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                YOUR ACTIVITY
              </div>
              <div className="space-y-1">
                {activityItems.map((it, idx) => {
                  const isActive = activePublicModule === it.id;
                  const staggerDelay = mobileDrawerOpen
                    ? `${(navItems.length + idx) * 50}ms`
                    : '0ms';
                  return (
                    <button
                      key={it.id}
                      type="button"
                      tabIndex={mobileDrawerOpen ? 0 : -1}
                      style={{ transitionDelay: staggerDelay }}
                      onClick={() => {
                        handleSelectPublic(it.id);
                        setMobileDrawerOpen(false);
                      }}
                      className={`w-full min-h-[42px] flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs whitespace-nowrap transition-all duration-300 ease-out hover:translate-x-0.5 nav-transition outline-none focus:outline-none ${
                        mobileDrawerOpen
                          ? 'opacity-100 translate-y-0'
                          : 'opacity-0 translate-y-2'
                      } ${
                        isActive
                          ? 'bg-[#F59E0B] text-[#0B1220] font-bold shadow-[0_2px_10px_rgba(245,158,11,0.35)]'
                          : 'font-medium text-slate-300 hover:bg-[#162033] hover:text-white'
                      }`}
                    >
                      <span className="shrink-0">{it.icon}</span>
                      <span className="truncate">{it.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </nav>

          <div className="shrink-0 p-3 border-t border-slate-800 space-y-2">
            <button
              type="button"
              tabIndex={mobileDrawerOpen ? 0 : -1}
              onClick={() => {
                setMobileDrawerOpen(false);
                setLastReceipt(null);
                setLastReceiptOffline(false);
                setReportModalOpen(true);
              }}
              className="w-full min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#E11D48] hover:bg-rose-700 text-white text-xs font-bold transition-transform duration-200 active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Report Incident</span>
            </button>
          </div>
        </aside>
      </div>

      {/* App Body Row: Collapsible Left Rail + Independent Scrollable Content */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Desktop Collapsible Left Midnight-Navy Sidebar */}
        <aside
          className={`max-md:hidden flex shrink-0 h-full bg-[#0B1220] text-white flex-col justify-between overflow-y-auto border-r border-slate-800/80 transition-[width] duration-200 select-none ${
            sidebarCollapsed ? 'w-20' : 'w-64'
          }`}
        >
          <div className="flex-1 min-h-0 flex flex-col">
            {/* Top Brand Header: Gold Shield + AGAPAY + COMMUNITY RESILIENCE + Collapse Toggle */}
            <div
              className={`shrink-0 py-3 border-b border-slate-800/80 flex items-center ${
                sidebarCollapsed ? 'flex-col gap-2 px-2' : 'justify-between px-3.5 gap-2'
              }`}
            >
              <div className={`flex items-center gap-2.5 min-w-0 ${sidebarCollapsed ? 'justify-center' : ''}`}>
                <ResilinkLogoMark size={30} />
                {!sidebarCollapsed && (
                  <div className="min-w-0">
                    <div className="text-sm tracking-tight text-white leading-none whitespace-nowrap">
                      <span>
                        <strong className="font-extrabold">AGAP</strong>
                        <span className="font-normal text-[#F59E0B]">AY</span>
                      </span>
                    </div>
                    <div className="text-[9px] font-bold tracking-widest text-slate-400 uppercase mt-1 truncate">
                      COMMUNITY RESILIENCE
                    </div>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSidebarCollapsed((c) => !c)}
                title={sidebarCollapsed ? 'Expand sidebar (»)' : 'Collapse sidebar («)'}
                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className={`w-8 h-8 ${
                  sidebarCollapsed ? 'mx-auto' : ''
                } rounded-lg bg-[#162033] hover:bg-[#1E293B] border border-slate-700/80 text-slate-300 hover:text-white flex items-center justify-center transition outline-none focus:outline-none text-xs font-bold shrink-0 cursor-pointer`}
              >
                {sidebarCollapsed ? '»' : '«'}
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto overscroll-contain sidebar-scroll px-2.5 py-4 space-y-5 select-none">
              <div>
                {!sidebarCollapsed ? (
                  <div className="px-2.5 mb-2 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                    YOUR COMMUNITY
                  </div>
                ) : (
                  <div className="mx-2 mb-2 border-t border-slate-800/80" />
                )}
                <div className="space-y-1">
                  {navItems.map((it) => {
                    const isActive = activePublicModule === it.id;
                    return (
                      <button
                        key={it.id}
                        type="button"
                        title={it.label}
                        onClick={() => handleSelectPublic(it.id)}
                        className={
                          sidebarCollapsed
                            ? `w-10 h-10 mx-auto rounded-xl flex items-center justify-center transition-all duration-200 ease-out nav-transition outline-none focus:outline-none cursor-pointer ${
                                isActive
                                  ? 'bg-[#F59E0B] text-[#0B1220] shadow-[0_0_14px_rgba(245,158,11,0.5)]'
                                  : 'text-slate-300 hover:bg-[#162033] hover:text-white'
                              }`
                            : `w-full flex items-center gap-2.5 text-xs whitespace-nowrap transition-all duration-200 ease-out hover:translate-x-0.5 nav-transition outline-none focus:outline-none cursor-pointer ${
                                isActive
                                  ? 'bg-[#F59E0B] text-[#0B1220] font-bold rounded-xl px-3 py-2.5 shadow-[0_2px_10px_rgba(245,158,11,0.35)]'
                                  : 'font-medium text-slate-300 hover:bg-[#162033] hover:text-white rounded-xl px-3 py-2.5'
                              }`
                        }
                      >
                        <span className="shrink-0">{it.icon}</span>
                        {!sidebarCollapsed && <span className="truncate">{it.label}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                {!sidebarCollapsed ? (
                  <div className="px-2.5 mb-2 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                    YOUR ACTIVITY
                  </div>
                ) : (
                  <div className="mx-2 mb-2 border-t border-slate-800/80" />
                )}
                <div className="space-y-1">
                  {activityItems.map((it) => {
                    const isActive = activePublicModule === it.id;
                    return (
                      <button
                        key={it.id}
                        type="button"
                        title={it.label}
                        onClick={() => handleSelectPublic(it.id)}
                        className={
                          sidebarCollapsed
                            ? `w-10 h-10 mx-auto rounded-xl flex items-center justify-center transition-all duration-200 ease-out nav-transition outline-none focus:outline-none cursor-pointer ${
                                isActive
                                  ? 'bg-[#F59E0B] text-[#0B1220] shadow-[0_0_14px_rgba(245,158,11,0.5)]'
                                  : 'text-slate-300 hover:bg-[#162033] hover:text-white'
                              }`
                            : `w-full flex items-center gap-2.5 text-xs whitespace-nowrap transition-all duration-200 ease-out hover:translate-x-0.5 nav-transition outline-none focus:outline-none cursor-pointer ${
                                isActive
                                  ? 'bg-[#F59E0B] text-[#0B1220] font-bold rounded-xl px-3 py-2.5 shadow-[0_2px_10px_rgba(245,158,11,0.35)]'
                                  : 'font-medium text-slate-300 hover:bg-[#162033] hover:text-white rounded-xl px-3 py-2.5'
                              }`
                        }
                      >
                        <span className="shrink-0">{it.icon}</span>
                        {!sidebarCollapsed && <span className="truncate">{it.label}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            </nav>
          </div>

          {/* Bottom Community Live Footer */}
          <div className="shrink-0 px-3 py-2.5 border-t border-slate-800/80">
            {sidebarCollapsed ? (
              <div className="flex justify-center" title="Citizen App Live · Batangas">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400 truncate">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  Citizen App Live
                </span>
                <span className="text-[10px] font-mono text-slate-400 shrink-0">Batangas</span>
              </div>
            )}
          </div>
        </aside>

        {/* Independent Scrollable Guest Content */}
        <main
          ref={mainScrollRef}
          className="flex-1 min-w-0 overflow-y-auto overscroll-contain app-scroll pb-28 md:pb-6"
        >
          <div
            key={activePublicModule}
            className="p-3 sm:p-6 max-w-7xl w-full mx-auto space-y-5 sm:space-y-6 animate-tab-enter"
          >
            {/* 1. OVERVIEW */}
            {activePublicModule === 'overview' && (
              <div className="space-y-4 sm:space-y-5">
                {/* Original 2-Column Community Hero Card + Widescreen 16:9 Live Loop Video */}
                <div className="rounded-2xl bg-[#0B1220] text-white p-6 sm:p-8 border border-slate-800 shadow-lg grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                  {/* Left Column: Community Resilience Hero Content */}
                  <div className="lg:col-span-6 space-y-4">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#F59E0B]">
                      BATANGAS · COMMUNITY RESILIENCE
                    </div>

                    <h1 className="text-3xl sm:text-4xl font-extrabold leading-tight tracking-tight text-white">
                      Every emergency.{' '}
                      <span className="text-[#F59E0B]">One community.</span>
                    </h1>

                    <p className="text-sm text-slate-300 leading-relaxed max-w-xl">
                      Stay connected through storms, floods, earthquakes, and volcanic unrest. Find
                      verified local updates, road passability, and shelters ready to help.
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setActivePublicModule('situation_map')}
                        className="tactile min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#F59E0B] hover:bg-amber-400 text-[#0B1220] text-xs sm:text-sm font-bold shadow-sm whitespace-nowrap"
                      >
                        <MapPin className="w-4 h-4 shrink-0" />
                        <span>Explore situation map</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActivePublicModule('evacuation_centers')}
                        className="tactile min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 bg-slate-900/90 hover:border-[#F59E0B] text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
                      >
                        <Building2 className="w-4 h-4 text-[#F59E0B] shrink-0" />
                        <span>Find evacuation centers</span>
                      </button>
                    </div>

                    <div className="text-xs text-slate-400 pt-1">
                      Local information · Coordinated regional response
                    </div>
                  </div>

                  {/* Right Column: Wide 16:9 Live Loop · Resilient Communities Video Player */}
                  <div className="lg:col-span-6 rounded-xl border border-slate-700/80 bg-[#0F172A] overflow-hidden shadow-inner">
                    <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                      <span className="text-xs font-semibold text-slate-200 truncate">
                        Live Loop · Resilient Communities
                      </span>
                    </div>
                    <div className="relative w-full aspect-video rounded-b-xl overflow-hidden bg-black">
                      <iframe
                        src={YOUTUBE_LOOP_URL}
                        title="Live Loop · Resilient Communities"
                        className="w-full h-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  </div>
                </div>

                {/* 4 KPI Cards (2x2 grid on mobile, 4 cols on desktop) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                  {(
                    [
                      {
                        label: 'Active Alerts',
                        value: publishedAlerts.length,
                        sub: 'Published advisories',
                        tone: 'text-[#E11D48]',
                        modalKey: 'ALERTS' as QuickModalKind,
                      },
                      {
                        label: 'Areas Under Monitoring',
                        value: monitoringAreasCount,
                        sub: 'Batangas barangays & zones',
                        tone: 'text-[#D97706] dark:text-[#F59E0B]',
                        modalKey: 'MONITORING' as QuickModalKind,
                      },
                      {
                        label: 'Open Evacuation Centers',
                        value: openCentersCount,
                        sub: 'Ready for intake',
                        tone: 'text-emerald-700 dark:text-emerald-400',
                        modalKey: 'CENTERS' as QuickModalKind,
                      },
                      {
                        label: 'Available Shelter Spaces',
                        value: availableSpacesTotal.toLocaleString(),
                        sub: 'Remaining capacity',
                        tone: 'text-[#0F172A] dark:text-slate-100',
                        modalKey: 'SPACES' as QuickModalKind,
                      },
                    ] as const
                  ).map((kpi) => (
                    <button
                      key={kpi.label}
                      type="button"
                      onClick={() => setActiveQuickModal(kpi.modalKey)}
                      className="tactile min-h-[44px] text-left rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] hover:border-[#F59E0B] p-3 sm:p-4 space-y-1 transition-colors"
                    >
                      <div className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 leading-snug">
                        {kpi.label}
                      </div>
                      <div className={`text-xl sm:text-2xl font-extrabold font-mono tabular-nums ${kpi.tone}`}>
                        {kpi.value}
                      </div>
                      <div className="text-[11px] text-slate-500 leading-snug">{kpi.sub}</div>
                    </button>
                  ))}
                </div>

                {/* Embedded Community Map */}
                <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-3.5 sm:p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                        Live Batangas Community Map
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Zoom, pan, and click any marker to inspect live alerts, road passability, or shelter availability.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActivePublicModule('situation_map')}
                      className="tactile min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-[#0B1220] text-[#F59E0B]"
                    >
                      <MapIcon className="w-3.5 h-3.5" />
                      <span>Open full Situation map</span>
                    </button>
                  </div>
                  <SituationLeafletMap
                    points={allPoints}
                    heightClass="h-[340px] lg:h-[400px] w-full"
                    invalidateKey={activePublicModule}
                    selectedId={selectedMapId}
                    highlightNonce={highlightNonce}
                    onSelectPoint={(pt) => setSelectedMapId(pt.id)}
                    overlayTitle={`${activeWatchesCount} active watches · ${activeIncidentsCount} incidents · ${floodPointsCount} flood points`}
                    overlaySubtitle="Batangas · CALABARZON (Region IV-A) · OpenStreetMap"
                  />
                </div>
              </div>
            )}

            {/* 2. SITUATION MAP */}
            {activePublicModule === 'situation_map' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 space-y-1.5">
                  <div className="text-[10px] font-bold tracking-widest text-[#D97706] dark:text-[#F59E0B] uppercase">
                    COMMUNITY SITUATION MAP
                  </div>
                  <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-slate-100">
                    A clearer view of your surroundings.
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    Explore verified disaster incidents, flood observations, roadblocks, and evacuation centers across Batangas, Malvar, Tanauan, and Lipa. Select a marker to inspect its latest report.
                  </p>
                </div>

                {/* Top Controls Row */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={handleUseMyLocation}
                    className="tactile min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B]"
                  >
                    <LocateFixed className="w-3.5 h-3.5 text-[#F59E0B]" />
                    <span>Use my location</span>
                  </button>
                </div>

                {/* Category Filter Pills + Hazard Dropdown */}
                <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-3 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        'All',
                        'Posts',
                        'Alerts',
                        'Incidents',
                        'Floods',
                        'Fire',
                        'Earthquake',
                        'Roads',
                        'Centers',
                        'Hotlines',
                      ] as MapLayerChip[]
                    ).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setMapChip(c)}
                        className={`tactile transition-all duration-200 ease-out nav-transition min-h-[44px] sm:min-h-[32px] px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                          mapChip === c
                            ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0B1220] font-bold'
                            : 'bg-white dark:bg-slate-800 border-[#CBD5E1] dark:border-slate-700 text-[#0F172A] dark:text-slate-200'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                    <select
                      value={hazardFilter}
                      onChange={(e) => setHazardFilter(e.target.value)}
                      className="h-10 px-3 max-sm:text-base sm:text-sm font-sans antialiased rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100"
                    >
                      <option value="All">All hazard types</option>
                      {['Flood', 'Fire', 'Earthquake', 'Typhoon', 'Volcanic', 'Landslide'].map(
                        (h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        )
                      )}
                    </select>
                    <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                      {visiblePoints.length} mapped points
                    </span>
                  </div>
                </div>

                {/* Map + Right Paginated Feed */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  <div ref={publicMapWrapRef} className="w-full min-w-0 lg:col-span-8">
                    <SituationLeafletMap
                      points={visiblePoints}
                      heightClass="h-[340px] lg:h-[520px] w-full"
                      invalidateKey={`${activePublicModule}-${mapChip}-${hazardFilter}`}
                      selectedId={selectedMapId}
                      highlightNonce={highlightNonce}
                      onSelectPoint={(pt) => setSelectedMapId(pt.id)}
                      focusCoords={focusedMapLocation}
                      userLocation={userCoords}
                      overlayTitle={`${activeWatchesCount} active watches · ${activeIncidentsCount} incidents · ${floodPointsCount} flood points`}
                      overlaySubtitle="Batangas · CALABARZON (Region IV-A) · OpenStreetMap"
                    />
                  </div>

                  <div className="w-full min-w-0 lg:col-span-4 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden flex flex-col">
                    <div className="px-4 py-3 border-b border-[#CBD5E1] dark:border-slate-700 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                          Reports &amp; locations
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {mapChip} · {visiblePoints.length} entries
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500">
                        {mapPage}/{totalMapPages}
                      </span>
                    </div>

                    <div className="divide-y divide-[#CBD5E1]/70 dark:divide-slate-700/70 max-h-[360px] lg:max-h-[410px] overflow-y-auto overscroll-contain">
                      {pagedMapPoints.map((pt) => (
                        <div
                          key={pt.id}
                          className={`p-3.5 space-y-2 transition-colors ${
                            selectedMapId === pt.id
                              ? 'bg-[#F59E0B]/10'
                              : 'hover:bg-white/70 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-500">
                              {pt.chipCategory}
                            </span>
                            <AlertBadge
                              level={
                                pt.tone === 'closed'
                                  ? 'Closed'
                                  : pt.tone === 'watch'
                                  ? 'Watch'
                                  : pt.tone === 'open'
                                  ? 'Open'
                                  : 'Pending'
                              }
                            />
                          </div>
                          <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100 leading-snug">
                            {pt.title}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1">
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span>
                              {pt.municipality} · {formatShortDateTime(pt.timestamp)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMapId(pt.id);
                              setHighlightNonce((n) => n + 1);
                              publicMapWrapRef.current?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'nearest',
                              });
                            }}
                            className="tactile min-h-[44px] sm:min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 text-xs sm:text-[11px] font-semibold rounded-md border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-amber-900 dark:text-[#F59E0B]"
                          >
                            <LocateFixed className="w-3 h-3" />
                            <span>Highlight location</span>
                          </button>
                        </div>
                      ))}
                      {pagedMapPoints.length === 0 && (
                        <div className="p-6 text-center text-xs text-slate-500">
                          No map points match the selected filters.
                        </div>
                      )}
                    </div>

                    <div className="px-3.5 py-2.5 border-t border-[#CBD5E1] dark:border-slate-700 flex items-center justify-between text-xs">
                      <button
                        type="button"
                        disabled={mapPage <= 1}
                        onClick={() => setMapPage((p) => Math.max(1, p - 1))}
                        className="tactile min-h-[44px] sm:min-h-[32px] inline-flex items-center gap-1 px-3 py-1 rounded border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-40"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        Prev
                      </button>
                      <span className="font-mono text-[11px] text-slate-500">
                        Page {mapPage} of {totalMapPages}
                      </span>
                      <button
                        type="button"
                        disabled={mapPage >= totalMapPages}
                        onClick={() => setMapPage((p) => Math.min(totalMapPages, p + 1))}
                        className="tactile min-h-[44px] sm:min-h-[32px] inline-flex items-center gap-1 px-3 py-1 rounded border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-40"
                      >
                        Next
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Bottom 3 Floodwater Safety Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    {
                      depth: '0.5 ft moving water',
                      level: 'Watch' as AlertLevel,
                      desc: 'Roughly 6 inches of fast-flowing runoff can knock an adult off balance and stall low-clearance motorcycles.',
                    },
                    {
                      depth: '1 ft moving water',
                      level: 'Warning' as AlertLevel,
                      desc: 'Around 12 inches of floodwater is enough to float most passenger sedans and sweep cars off coastal/creek roads.',
                    },
                    {
                      depth: '1.5–2 ft moving water',
                      level: 'Severe' as AlertLevel,
                      desc: '18–24 inches of rushing water can carry away SUVs, utility vans, and heavy vehicles. Never drive through barricades.',
                    },
                  ].map((card) => (
                    <div
                      key={card.depth}
                      className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold flex items-center gap-1.5 text-[#0F172A] dark:text-slate-100">
                          <Droplets className="w-4 h-4 text-[#F59E0B]" />
                          {card.depth}
                        </span>
                        <AlertBadge level={card.level} />
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {card.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 3. COMMUNITY UPDATES */}
            {activePublicModule === 'community_updates' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 space-y-1">
                  <div className="text-[10px] font-bold tracking-widest text-[#D97706] dark:text-[#F59E0B] uppercase">
                    FROM YOUR COMMUNITY
                  </div>
                  <h1 className="text-2xl font-extrabold tracking-tight">Community updates</h1>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    Verified field photos and operational posts published by Batangas municipal response units.
                  </p>
                </div>

                {/* Filter Card */}
                <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        City / municipality
                      </label>
                      <MunicipalityDropdown
                        includeAllBatangas
                        value={postMuni}
                        onChange={setPostMuni}
                        ariaLabel="Filter community updates by city or municipality"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Disaster / update type
                      </label>
                      <select
                        value={postType}
                        onChange={(e) => setPostType(e.target.value)}
                        className={FieldInputClass}
                      >
                        <option value="All">All types</option>
                        {['Flood', 'Shelter Update', 'Road Update', 'Relief Ops', 'Volcanic', 'Weather Advisory'].map(
                          (t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Search posts
                      </label>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          value={postSearch}
                          onChange={(e) => setPostSearch(e.target.value)}
                          placeholder="e.g. barangay, highway, shelter..."
                          className={`${FieldInputClass} pl-8`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="flex flex-wrap items-end gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                          From date
                        </label>
                        <input
                          type="date"
                          value={postDateFrom}
                          onChange={(e) => setPostDateFrom(e.target.value)}
                          className={FieldInputClass}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                          To date
                        </label>
                        <input
                          type="date"
                          value={postDateTo}
                          onChange={(e) => setPostDateTo(e.target.value)}
                          className={FieldInputClass}
                        />
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer pb-2">
                        <input
                          type="checkbox"
                          checked={photosOnly}
                          onChange={(e) => setPhotosOnly(e.target.checked)}
                          className="w-4 h-4 rounded accent-[#F59E0B]"
                        />
                        <span>With photos only</span>
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setPostMuni('All Batangas');
                        setPostType('All');
                        setPostSearch('');
                        setPostDateFrom('');
                        setPostDateTo('');
                        setPhotosOnly(false);
                      }}
                      className="tactile inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <X className="w-3.5 h-3.5" />
                      Clear filters
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold tabular-nums">
                    {filteredPosts.length} published field posts
                  </span>
                  <span>Dates use Philippine Standard Time (PHT)</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredPosts.map((post) => (
                    <div
                      key={post.id}
                      className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        {post.photoUrl && (
                          <div className="relative h-56 bg-slate-900">
                            <img
                              src={post.photoUrl}
                              alt={post.postTitle}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            {post.photoCaption && (
                              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 py-2.5 text-[11px] text-white">
                                {post.photoCaption}
                              </div>
                            )}
                          </div>
                        )}
                        <div className="p-4 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#D97706] dark:text-[#F59E0B]">
                              {post.updateType} · {post.authorUnit}
                            </span>
                            <AlertBadge level={post.updateType === 'Flood' ? 'Watch' : 'Open'} />
                          </div>
                          <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                            {post.postTitle}
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {post.summary}
                          </p>
                        </div>
                      </div>

                      <div className="px-4 pb-4 pt-2 border-t border-[#CBD5E1]/60 dark:border-slate-700/60 flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono text-slate-500 truncate">
                          Brgy. {post.barangay}, {post.municipality} · {formatShortDateTime(post.lastUpdate)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            focusPointOnMap(
                              post.lat || 14.0452,
                              post.lng || 121.1583,
                              post.postTitle
                            )
                          }
                          className="tactile inline-flex items-center gap-1 text-xs font-bold text-[#D97706] dark:text-[#F59E0B] shrink-0"
                        >
                          <LocateFixed className="w-3.5 h-3.5" />
                          <span>View on map</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 4. EVACUATION CENTERS */}
            {activePublicModule === 'evacuation_centers' && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 space-y-1">
                  <div className="text-[10px] font-bold tracking-widest text-[#D97706] dark:text-[#F59E0B] uppercase">
                    BATANGAS EVACUATION DIRECTORY
                  </div>
                  <h1 className="text-2xl font-extrabold tracking-tight">
                    Find a place. Plan your next step.
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    Browse verified evacuation centers and community-mapped facilities across Malvar, Sto. Tomas, Mataasnakahoy, Lipa, Tanauan, and Batangas Province.
                  </p>
                </div>

                {/* 3 Summary KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4">
                    <div className="text-2xl font-extrabold font-mono tabular-nums">
                      {state.evacuationCenters.length}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Verified provincial shelter locations
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4">
                    <div className="text-2xl font-extrabold font-mono tabular-nums">
                      {coveredLguCount}
                      <span className="text-base text-slate-400">/34</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Cities &amp; municipalities with shelter records
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4">
                    <div className="text-2xl font-extrabold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {openCentersCount}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Confirmed open in active workspace
                    </div>
                  </div>
                </div>

                {/* EXPLORE IN 360° INTERACTIVE 3D Card */}
                <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                  <div className="lg:col-span-5 space-y-2">
                    <div className="text-[11px] font-bold tracking-wider text-[#D97706] dark:text-[#F59E0B] uppercase">
                      EXPLORE IN 360° INTERACTIVE 3D
                    </div>
                    <h2 className="text-xl font-extrabold">Step around the whole building.</h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Inspect entrance ramps, medical annex wings, and perimeter access roads in interactive 3D before heading out.
                    </p>
                  </div>
                  <div className="lg:col-span-7 space-y-2">
                    {featured3DCenters.map((fc) => (
                      <button
                        key={fc.id}
                        type="button"
                        onClick={() => setViewerCenter(fc)}
                        className="tactile w-full rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/70 px-4 py-3 flex items-center justify-between gap-3 text-left hover:border-[#F59E0B]"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100 truncate">
                            {fc.centerName}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {fc.municipality} · Interactive 3D exterior model
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#F59E0B] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Search + Municipality + Use my location */}
                <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5">
                  <div className="relative flex-1 min-w-0 sm:min-w-[220px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={shelterSearch}
                      onChange={(e) => setShelterSearch(e.target.value)}
                      placeholder="Search by center name, barangay, or city (e.g. Malvar, Sto. Tomas)"
                      className={`${FieldInputClass} pl-8`}
                    />
                  </div>
                  <div className="w-full sm:w-52">
                    <MunicipalityDropdown
                      includeAllBatangas
                      value={shelterMuni}
                      onChange={setShelterMuni}
                      ariaLabel="Filter evacuation centers by city or municipality"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleUseMyLocation}
                    className="tactile min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B]"
                  >
                    <LocateFixed className="w-3.5 h-3.5 text-[#F59E0B]" />
                    <span>Use my location</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                    Verified Shelters ({filteredShelters.length})
                  </div>
                  <div className="text-xs font-mono text-slate-500 tabular-nums">
                    Showing {shelterRangeStart}–{shelterRangeEnd} of {filteredShelters.length} · Page{' '}
                    {safeShelterPage} of {totalShelterPages}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {pagedShelters.length === 0 ? (
                    <div className="col-span-full rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-10 text-center text-xs text-slate-500">
                      No verified shelters match your search or selected LGU.
                    </div>
                  ) : (
                    pagedShelters.map(({ center: c, distanceKm }) => {
                    const avail = Math.max(0, c.capacity - c.checkedIn);
                    const pct = Math.min(100, Math.round((c.checkedIn / Math.max(1, c.capacity)) * 100));
                    return (
                      <div
                        key={c.id}
                        className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <AlertBadge level={c.status} />
                            <span className="font-mono text-[11px] text-slate-500">
                              {distanceKm.toFixed(1)} km · straight line
                            </span>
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
                              <span
                                className={`font-bold ${
                                  c.status === 'Closed'
                                    ? 'text-[#E11D48]'
                                    : avail > 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-[#D97706]'
                                }`}
                              >
                                {avail} spaces available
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
                                    : pct >= 90
                                    ? 'bg-[#F59E0B]'
                                    : 'bg-emerald-600'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400">
                            {formatShortDateTime(c.updatedAt)} · {c.facilities}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#CBD5E1]/60 dark:border-slate-700/60">
                          <button
                            type="button"
                            onClick={() => setViewerCenter(c)}
                            className="tactile min-h-[44px] inline-flex items-center justify-center gap-1 px-2.5 py-2 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800"
                          >
                            <Compass className="w-3.5 h-3.5 text-[#F59E0B]" />
                            <span>View 3D &amp; Interior</span>
                          </button>
                          <a
                            href={`https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="tactile min-h-[44px] inline-flex items-center justify-center gap-1 px-2.5 py-2 text-[11px] font-bold rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220]"
                          >
                            <Navigation className="w-3.5 h-3.5" />
                            <span>Google Maps</span>
                          </a>
                        </div>
                      </div>
                    );
                  })
                  )}
                </div>

                {/* Pagination Bar (10 shelters per page) */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] px-4 py-2.5 text-xs">
                  <div className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                    Showing <span className="font-bold text-[#0F172A] dark:text-white">{shelterRangeStart}–{shelterRangeEnd}</span> of{' '}
                    <span className="font-bold text-[#0F172A] dark:text-white">{filteredShelters.length}</span> shelters ·{' '}
                    <span className="text-slate-500">
                      Page {safeShelterPage} of {totalShelterPages}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safeShelterPage <= 1}
                      onClick={() => setShelterPage((p) => Math.max(1, p - 1))}
                      className="tactile min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:pointer-events-none hover:border-[#F59E0B]"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Previous</span>
                    </button>
                    <button
                      type="button"
                      disabled={safeShelterPage >= totalShelterPages}
                      onClick={() => setShelterPage((p) => Math.min(totalShelterPages, p + 1))}
                      className="tactile min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:pointer-events-none hover:border-[#F59E0B]"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 5. ROADBLOCKS & ROADS */}
            {activePublicModule === 'roadblocks_roads' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 space-y-1">
                  <div className="text-[10px] font-bold tracking-widest text-[#D97706] dark:text-[#F59E0B] uppercase">
                    ROAD PASSABILITY &amp; CLOSURES
                  </div>
                  <h1 className="text-2xl font-extrabold tracking-tight">Know before you go.</h1>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    Check closures, restrictions, floodwater depth readings, and separate car vs. motorcycle passability reports.
                  </p>
                </div>

                {/* 3 Status KPIs */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4 flex items-center gap-3">
                    <span className="text-2xl font-extrabold font-mono text-[#E11D48] tabular-nums">
                      {publishedRoads.filter((r) => r.roadStatus === 'Closed').length}
                    </span>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Closed roads
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4 flex items-center gap-3">
                    <span className="text-2xl font-extrabold font-mono text-[#D97706] dark:text-[#F59E0B] tabular-nums">
                      {publishedRoads.filter((r) => r.roadStatus === 'Watch').length}
                    </span>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Restricted / Watch roads
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4 flex items-center gap-3">
                    <span className="text-2xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {publishedRoads.filter((r) => r.roadStatus === 'Open').length}
                    </span>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Reported open
                    </span>
                  </div>
                </div>

                {/* Filter Row + Amber Report a roadblock CTA */}
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
                  <div className="relative flex-1 min-w-0 sm:min-w-[220px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={roadSearch}
                      onChange={(e) => setRoadSearch(e.target.value)}
                      placeholder="Search road or highway (e.g. Laurel, Maharlika, STAR)"
                      className={`${FieldInputClass} pl-8`}
                    />
                  </div>
                  <div className="w-full sm:w-52">
                    <MunicipalityDropdown
                      includeAllBatangas
                      value={roadMuni}
                      onChange={setRoadMuni}
                      ariaLabel="Filter roads by city or municipality"
                    />
                  </div>
                  <select
                    value={roadStatusFilter}
                    onChange={(e) => setRoadStatusFilter(e.target.value)}
                    className="h-10 px-3 max-sm:text-base sm:text-sm font-sans antialiased rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-[#F6F8FA] dark:bg-[#1E293B] text-[#0F172A] dark:text-slate-100"
                  >
                    <option value="All">All road conditions</option>
                    <option value="Closed">Closed</option>
                    <option value="Watch">Watch</option>
                    <option value="Open">Open</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setRoadModalOpen(true)}
                    className="tactile min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] whitespace-nowrap shadow-sm"
                  >
                    <Construction className="w-3.5 h-3.5" />
                    <span>Report a roadblock</span>
                  </button>
                </div>

                {/* Road Cards Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredRoads.map((r) => (
                    <div
                      key={r.id}
                      className={`rounded-xl border bg-[#F6F8FA] dark:bg-[#1E293B] p-4 space-y-3 ${
                        r.roadStatus === 'Closed'
                          ? 'border-[#E11D48]/45'
                          : r.roadStatus === 'Watch'
                          ? 'border-[#F59E0B]/60'
                          : 'border-[#CBD5E1] dark:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                            {r.roadName}
                          </h3>
                          <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3" />
                            <span>{r.municipality}, Batangas</span>
                          </div>
                        </div>
                        <AlertBadge level={r.roadStatus} />
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[#CBD5E1]/60 dark:border-slate-700/60">
                        <div>
                          <div className="text-[11px] text-slate-500 mb-1 flex items-center gap-1">
                            <Car className="w-3.5 h-3.5" />
                            <span>Car access</span>
                          </div>
                          <AlertBadge level={r.carAccess} />
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500 mb-1">Motorcycle access</div>
                          <AlertBadge level={r.motorcycleAccess} />
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-1 border-t border-[#CBD5E1]/60 dark:border-slate-700/60">
                        {r.travelAdvisory}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
                        <span>
                          Reported flood depth: {r.reportedDepthFt.toFixed(2)} ft ·{' '}
                          {formatShortDateTime(r.updatedAt)}
                        </span>
                        <button
                          type="button"
                          onClick={() => focusPointOnMap(r.lat, r.lng, r.roadName)}
                          className="tactile inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-[#0F172A] dark:text-slate-100 font-sans"
                        >
                          <LocateFixed className="w-3 h-3 text-[#F59E0B]" />
                          <span>View on map</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 6. EMERGENCY HOTLINES */}
            {activePublicModule === 'emergency_hotlines' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 space-y-1">
                  <div className="text-[10px] font-bold tracking-widest text-[#D97706] dark:text-[#F59E0B] uppercase">
                    BATANGAS EMERGENCY DIRECTORY
                  </div>
                  <h1 className="text-2xl font-extrabold tracking-tight">Help, closer to home.</h1>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    Every city and municipality can reach 911, MDRRMO/CDRRMO rescue desks, BFP fire stations, PNP, Rural Health Units, and Coast Guard teams.
                  </p>
                </div>

                {/* Filters */}
                <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5">
                  <div className="relative flex-1 min-w-0 sm:min-w-[220px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={hotlineSearch}
                      onChange={(e) => setHotlineSearch(e.target.value)}
                      placeholder="Search agency, municipality, or number (e.g. Malvar, BFP, Coast Guard)"
                      className={`${FieldInputClass} pl-8`}
                    />
                  </div>
                  <div className="w-full sm:w-52">
                    <MunicipalityDropdown
                      includeAllBatangas
                      value={hotlineMuni}
                      onChange={setHotlineMuni}
                      ariaLabel="Filter emergency hotlines by city or municipality"
                    />
                  </div>
                  <select
                    value={hotlineService}
                    onChange={(e) => setHotlineService(e.target.value)}
                    className="h-10 px-3 max-sm:text-base sm:text-sm font-sans antialiased rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-[#F6F8FA] dark:bg-[#1E293B] text-[#0F172A] dark:text-slate-100"
                  >
                    <option value="All">All services</option>
                    {['Emergency', 'Rescue', 'Fire', 'Police', 'Medical', 'Utility'].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Browse all 34 cities & municipalities Accordion */}
                <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden">
                  <div className="w-full min-h-[44px] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-white/40 dark:hover:bg-slate-800/40 transition-colors">
                    <button
                      type="button"
                      onClick={() => setLguAccordionOpen((o) => !o)}
                      aria-expanded={lguAccordionOpen}
                      className="inline-flex flex-wrap items-center gap-2 text-xs font-bold text-[#D97706] dark:text-[#F59E0B] text-left cursor-pointer"
                    >
                      {lguAccordionOpen ? (
                        <ChevronDown className="w-4 h-4 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 shrink-0" />
                      )}
                      <span>Browse all 34 cities &amp; municipalities</span>
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[11px] font-semibold text-[#D97706] dark:text-[#F59E0B]">
                        {hotlineMuni}
                      </span>
                    </button>
                    <div className="flex flex-wrap items-center gap-2">
                      {hotlineMuni !== 'All Batangas' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setHotlineMuni('All Batangas');
                            setHotlineSearch('');
                            showToast('Reset to All Batangas emergency hotlines', 'info');
                          }}
                          className="tactile px-2.5 py-1 rounded-md border border-[#F59E0B]/50 bg-amber-500/10 text-[11px] font-bold text-[#D97706] dark:text-[#F59E0B] hover:bg-amber-500/20"
                        >
                          Reset to All Batangas
                        </button>
                      )}
                      <span className="font-mono text-[11px] text-slate-500">
                        Provincial PDRRMO 043-723-9350
                      </span>
                    </div>
                  </div>
                  {lguAccordionOpen && (
                    <div className="px-4 pb-4 pt-2 border-t border-[#CBD5E1] dark:border-slate-700 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
                      {BATANGAS_MUNICIPALITIES.map((lgu) => {
                        const isSelected = hotlineMuni === lgu;
                        const count = hotlineCountsByMuni[lgu] ?? 0;
                        return (
                          <button
                            key={lgu}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setHotlineMuni(lgu);
                              setHotlineSearch('');
                              setLguAccordionOpen(false);
                              showToast(
                                `Showing ${lgu} & Batangas Provincial PDRRMO (043-723-9350) hotlines`,
                                'info'
                              );
                            }}
                            className={`tactile min-h-[44px] sm:min-h-[36px] flex items-center justify-between gap-1.5 text-left px-2.5 py-1.5 rounded-lg border text-xs sm:text-[11px] font-medium transition-colors ${
                              isSelected
                                ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#D97706] dark:bg-[#F59E0B] dark:text-[#0B1220] font-bold ring-1 ring-[#F59E0B]/60'
                                : 'border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 hover:border-[#F59E0B]'
                            }`}
                          >
                            <span className="truncate">{lgu}</span>
                            <span
                              className={`shrink-0 px-1.5 py-0.5 rounded font-mono text-[10px] font-bold tabular-nums ${
                                isSelected
                                  ? 'bg-[#F59E0B] text-[#0B1220] dark:bg-[#0B1220]/15 dark:text-[#0B1220]'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Active filter count & quick reset */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-300">
                    <span className="font-bold text-[#0F172A] dark:text-slate-100 tabular-nums">
                      Showing {filteredHotlines.length} active hotline
                      {filteredHotlines.length === 1 ? '' : 's'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-500/12 text-[#D97706] dark:text-[#F59E0B] font-semibold">
                      {hotlineMuni === 'All Batangas'
                        ? 'All 34 Batangas LGUs + Provincial'
                        : `${hotlineMuni} + Provincial 911/PDRRMO`}
                    </span>
                    {hotlineService !== 'All' && (
                      <span className="px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                        {hotlineService}
                      </span>
                    )}
                  </div>
                  {(hotlineMuni !== 'All Batangas' ||
                    hotlineService !== 'All' ||
                    hotlineSearch.trim().length > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setHotlineMuni('All Batangas');
                        setHotlineService('All');
                        setHotlineSearch('');
                      }}
                      className="tactile min-h-[36px] px-3 py-1 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#F59E0B]"
                    >
                      Reset filters
                    </button>
                  )}
                </div>

                {/* Hotlines Cards Grid */}
                {filteredHotlines.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-8 text-center space-y-2">
                    <div className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                      No matching emergency hotlines found
                    </div>
                    <p className="text-xs text-slate-500">
                      Try clearing your search or switching back to All Batangas. For immediate emergencies, dial 911 or Batangas PDRRMO (043-723-9350).
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setHotlineMuni('All Batangas');
                        setHotlineService('All');
                        setHotlineSearch('');
                      }}
                      className="tactile inline-flex items-center justify-center px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220]"
                    >
                      Show all Batangas hotlines
                    </button>
                  </div>
                ) : (
                  <>
                    <div
                      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 min-h-[820px] md:min-h-[380px] content-start"
                      style={{ overflowAnchor: 'none' }}
                    >
                      {paginatedHotlines.map((h) => {
                        const dialTarget = h.phoneNumber.split('/')[0].trim();
                        return (
                          <div
                            key={h.id}
                            className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4 flex flex-col justify-between gap-3"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                                <span className="px-2 py-0.5 rounded bg-amber-500/12 text-[#D97706] dark:text-[#F59E0B]">
                                  {h.category}
                                </span>
                                <span>{h.serviceCoverage}</span>
                              </div>
                              <div className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                                {h.serviceName}
                              </div>
                              <div className="text-2xl font-extrabold font-mono text-[#D97706] dark:text-[#F59E0B] tabular-nums">
                                {h.phoneNumber}
                              </div>
                              <div className="text-xs text-slate-500">
                                {h.hours} · {h.officeAddress}
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-2 pt-1">
                              <a
                                href={`tel:${dialTarget}`}
                                className="tactile flex-1 min-w-[130px] min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220]"
                              >
                                <Phone className="w-3.5 h-3.5" />
                                <span>Call this number</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(h.phoneNumber);
                                  showToast(`Copied ${h.phoneNumber}`, 'info');
                                }}
                                className="tactile min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B]"
                                aria-label={`Copy phone number ${h.phoneNumber}`}
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy number</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Hotlines Pagination Bar */}
                    <div
                      className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-3 flex flex-col sm:flex-row items-center justify-between gap-3"
                      style={{ overflowAnchor: 'none' }}
                    >
                      <div className="text-xs font-medium text-slate-600 dark:text-slate-300 text-center sm:text-left tabular-nums">
                        Showing {hotlineStartIndex}–{hotlineEndIndex} of {filteredHotlines.length} hotlines · Page{' '}
                        {currentHotlinePage} of {totalHotlinePages}
                      </div>
                      <div className="flex items-center justify-center gap-2 w-full sm:w-auto">
                        <button
                          type="button"
                          disabled={currentHotlinePage <= 1}
                          onClick={(e) => {
                            e.preventDefault();
                            goToHotlinePage(currentHotlinePage - 1);
                          }}
                          className={`tactile min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                            currentHotlinePage <= 1
                              ? 'border-[#CBD5E1]/60 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/40 text-slate-400 dark:text-slate-600 cursor-not-allowed'
                              : 'border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B]'
                          }`}
                        >
                          <ChevronLeft className="w-4 h-4" />
                          <span>Previous</span>
                        </button>
                        <span className="px-2.5 text-xs font-mono font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                          Page {currentHotlinePage} / {totalHotlinePages}
                        </span>
                        <button
                          type="button"
                          disabled={currentHotlinePage >= totalHotlinePages}
                          onClick={(e) => {
                            e.preventDefault();
                            goToHotlinePage(currentHotlinePage + 1);
                          }}
                          className={`tactile min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs rounded-lg transition-colors ${
                            currentHotlinePage >= totalHotlinePages
                              ? 'border border-[#CBD5E1]/60 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/40 text-slate-400 dark:text-slate-600 font-semibold cursor-not-allowed'
                              : 'bg-[#F59E0B] text-[#0B1220] font-bold hover:bg-amber-400'
                          }`}
                        >
                          <span>Next page</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* 7. ADVISORIES */}
            {activePublicModule === 'advisories' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 space-y-1">
                  <div className="text-[10px] font-bold tracking-widest text-[#D97706] dark:text-[#F59E0B] uppercase">
                    PUBLIC ADVISORIES
                  </div>
                  <h1 className="text-2xl font-extrabold tracking-tight">Updates you can act on.</h1>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    Official published notices and monitoring station water-level alerts from the regional response workspace. Check timestamps and follow verified local instructions.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-sm font-bold">
                      Active advisories ({filteredAdvisories.length})
                    </h2>
                    <div className="flex flex-wrap items-center gap-2">
                      {(['All', 'Watch', 'Closed', 'Open'] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setAdvisoryFilter(tab)}
                          className={`tactile transition-all duration-200 ease-out nav-transition min-h-[44px] sm:min-h-[32px] px-3 py-1 text-xs font-semibold rounded-lg border ${
                            advisoryFilter === tab
                              ? 'bg-[#0B1220] text-[#F59E0B] border-[#0B1220] dark:bg-[#F59E0B] dark:text-[#0B1220]'
                              : 'bg-white dark:bg-slate-800 border-[#CBD5E1] dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {tab}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={handleRefreshFeed}
                        className="tactile min-h-[44px] sm:min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Refresh</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {filteredAdvisories.map((adv) => (
                      <div
                        key={adv.id}
                        className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 flex items-center justify-center shrink-0 mt-0.5">
                            <AlertTriangle className="w-4 h-4 text-[#D97706] dark:text-[#F59E0B]" />
                          </div>
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                                {adv.title}
                              </span>
                              <AlertBadge level={adv.badge} />
                              <span className="font-mono text-xs font-semibold text-[#D97706] dark:text-[#F59E0B]">
                                {adv.readingTag}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              {adv.message}
                            </p>
                            <div className="text-xs font-semibold text-[#0F172A] dark:text-slate-200">
                              Guidance: <span className="font-normal">{adv.guidance}</span>
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 flex items-center gap-1.5">
                              <MapPin className="w-3 h-3" />
                              <span>
                                {adv.location} · {formatShortDateTime(adv.updatedAt)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => focusPointOnMap(adv.lat, adv.lng, adv.title)}
                          className="tactile min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-800 shrink-0 self-start"
                        >
                          <LocateFixed className="w-3.5 h-3.5 text-[#F59E0B]" />
                          <span>View on map</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 8. TRACK MY REPORT */}
            {activePublicModule === 'track_report' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 space-y-1">
                  <div className="text-[10px] font-bold tracking-widest text-[#D97706] dark:text-[#F59E0B] uppercase">
                    REPORT TRACKING
                  </div>
                  <h1 className="text-2xl font-extrabold tracking-tight">Follow your report.</h1>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    Enter your private <strong className="font-bold">AGAP</strong>AY receipt code to check live response progress and staff updates.
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 space-y-4">
                    <div>
                      <div className="text-[11px] font-bold text-slate-500 uppercase">
                        YOUR REPORT, STEP BY STEP
                      </div>
                      <h2 className="text-lg font-bold mt-0.5">Track my report</h2>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                        Enter the unique receipt code from your incident submission (supports both
                        AGP- and RSL- codes).
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <label className="block text-xs font-bold">Private tracking code</label>
                      <input
                        value={trackingInput}
                        onChange={(e) => setTrackingInput(e.target.value)}
                        placeholder="Enter private receipt code (AGP- or RSL-)"
                        className={`${FieldInputClass} font-mono`}
                      />
                      <button
                        type="button"
                        onClick={() => setLookedUpCode(trackingInput)}
                        className="tactile w-full min-h-[44px] py-2.5 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] inline-flex items-center justify-center gap-2"
                      >
                        <Search className="w-3.5 h-3.5" />
                        <span>Check report</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          My receipt codes on this device:
                        </div>
                        {deviceReceipts.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const cleared = clearDeviceReceiptsStorage();
                              setDeviceReceipts(cleared);
                              setTrackingInput('');
                              setLookedUpCode('');
                            }}
                            className="text-[11px] font-semibold text-slate-500 hover:text-[#E11D48] dark:text-slate-400 dark:hover:text-rose-400 transition-colors cursor-pointer"
                          >
                            Clear history
                          </button>
                        )}
                      </div>
                      {deviceReceipts.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-slate-700 bg-white/60 dark:bg-slate-900/40 px-3.5 py-3 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                          No reports submitted from this device yet. Submit an incident or enter
                          your private receipt code above to inspect status.
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {deviceReceipts.map((code) => {
                            const isQueued = offlineOutbox.some(
                              (o) =>
                                (o.kind === 'citizen_incident' ||
                                  o.kind === 'staff_incident') &&
                                o.trackingCode &&
                                o.trackingCode.toLowerCase() === code.toLowerCase()
                            );
                            const isSelected =
                              lookedUpCode.trim().toLowerCase() === code.toLowerCase();
                            return (
                              <button
                                key={code}
                                type="button"
                                onClick={() => {
                                  setTrackingInput(code);
                                  setLookedUpCode(code);
                                }}
                                className={`tactile min-h-[44px] sm:min-h-[32px] px-2.5 py-1 rounded-md border font-mono text-[11px] inline-flex items-center gap-1.5 ${
                                  isSelected
                                    ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#0F172A] dark:text-amber-200 font-bold'
                                    : isQueued
                                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200'
                                    : 'border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800'
                                }`}
                              >
                                <span>{code}</span>
                                {isQueued && (
                                  <span className="text-[9px] font-sans font-bold uppercase px-1 py-0.5 rounded bg-[#F59E0B] text-[#0B1220]">
                                    Queued
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-[#CBD5E1]/70 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 p-3 text-[11px] text-slate-600 dark:text-slate-400">
                      <span className="font-bold text-[#0F172A] dark:text-slate-200">
                        Keep your code private.
                      </span>{' '}
                      Anyone with this code can view shared status updates. Reporter phone numbers and private contact details remain hidden.
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-5 space-y-4">
                    <div className="space-y-1.5">
                      <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                        Know what happens next.
                      </h3>
                      {trackedIncident?.intakeStatus === 'Rejected' ? (
                        <div className="rounded-xl border border-[#E11D48]/35 bg-[#E11D48]/10 p-3 text-xs text-[#BE123C] dark:text-rose-200 space-y-1">
                          <div className="font-bold">Intake Rejected</div>
                          <div>
                            Reason:{' '}
                            <span className="font-semibold">
                              {trackedIncident.rejectionReason || 'Unconfirmed / false report'}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-center text-[11px]">
                          {(
                            [
                              { label: 'Pending Intake', key: 'Reported' },
                              { label: 'Approved · DMAD', key: 'Active' },
                              { label: 'Assigned', key: 'Assigned' },
                              { label: 'Resolved', key: 'Resolved' },
                            ] as const
                          ).map((step, idx) => {
                            const isPendingReview =
                              trackedIncident?.intakeStatus === 'Pending' ||
                              trackedIncident?.intakeStage === 'Pending Intake Approval' ||
                              trackedIncident?.status === 'Under Review';
                            const normalizedOrder = !trackedIncident
                              ? -1
                              : isPendingReview
                              ? 0
                              : trackedIncident.status === 'Resolved'
                              ? 3
                              : trackedIncident.status === 'Assigned'
                              ? 2
                              : trackedIncident.intakeStatus === 'Approved' ||
                                trackedIncident.intakeStage === 'Approved · DMAD' ||
                                trackedIncident.status === 'Active'
                              ? 1
                              : 0;
                            const done = normalizedOrder >= idx;
                            return (
                              <div
                                key={step.label}
                                className={`px-2 py-1.5 rounded-lg border font-semibold ${
                                  done
                                    ? 'bg-[#F59E0B] text-[#0B1220] border-[#F59E0B]'
                                    : 'bg-white dark:bg-slate-900/50 border-[#CBD5E1] dark:border-slate-700 text-slate-500'
                                }`}
                              >
                                {step.label}
                              </div>
                            );
                          })}
                        </div>
                      )}
                      <p className="text-[11px] text-slate-500">
                        Checking a report does not request an emergency dispatch. Call 911 for immediate life-safety threats.
                      </p>
                    </div>

                    {trackedIncident ? (
                      <div className="space-y-3 pt-2 border-t border-[#CBD5E1] dark:border-slate-700">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="font-mono text-xs font-bold text-[#D97706] dark:text-[#F59E0B]">
                              {trackedIncident.trackingCode}
                            </div>
                            <h3 className="text-base font-bold mt-0.5">{trackedIncident.title}</h3>
                            <div className="text-xs text-slate-500">
                              {trackedIncident.areaName} ({trackedIncident.municipality}) · Team:{' '}
                              {trackedIncident.assignedTeam}
                            </div>
                          </div>
                          <AlertBadge
                            level={
                              trackedIncident.isQueuedOffline
                                ? 'Queued Locally (Waiting for Signal)'
                                : trackedIncident.intakeStatus === 'Rejected'
                                ? 'Rejected'
                                : trackedIncident.intakeStatus === 'Pending' ||
                                  trackedIncident.intakeStage === 'Pending Intake Approval' ||
                                  trackedIncident.status === 'Under Review'
                                ? 'Pending Intake Approval'
                                : trackedIncident.status === 'Assigned' ||
                                  trackedIncident.status === 'Active'
                                ? 'Approved · DMAD / Assigned'
                                : trackedIncident.status
                            }
                          />
                        </div>

                        <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3.5 space-y-2.5">
                          <div className="text-xs font-bold">Response timeline</div>
                          {trackedIncident.timeline.map((t, idx) => (
                            <div
                              key={idx}
                              className="border-l-2 border-[#F59E0B] pl-3 text-xs space-y-0.5"
                            >
                              <div className="font-bold flex items-center gap-2">
                                <span>{t.status}</span>
                                <span className="font-mono text-[10px] text-slate-500">
                                  {formatShortDateTime(t.timestamp)}
                                </span>
                              </div>
                              <p className="text-slate-600 dark:text-slate-300">{t.note}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-8 text-xs text-slate-500">
                        {lookedUpCode.trim() ? (
                          <>
                            No report found for code{' '}
                            <span className="font-mono font-semibold">
                              {lookedUpCode.trim()}
                            </span>
                            .
                          </>
                        ) : (
                          'Enter a private receipt code or select one of your device receipts to inspect status.'
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 9. REGISTER */}
            {activePublicModule === 'register' && (
              <form
                onSubmit={handleRegisterSubmit}
                className="max-w-3xl mx-auto rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] p-6 space-y-4"
              >
                <div>
                  <div className="text-[11px] font-bold text-[#D97706] dark:text-[#F59E0B] uppercase">
                    RESIDENT REGISTRATION
                  </div>
                  <h2 className="text-xl font-extrabold mt-0.5">
                    Let your community know you need support.
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    Submitted assistance requests are routed directly to your local Batangas disaster coordination team for verification and support.
                  </p>
                </div>

                {regSubmittedName && (
                  <div className="rounded-xl border border-emerald-600/40 bg-emerald-600/12 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900 dark:text-emerald-200">
                    <div className="flex items-center gap-2 font-semibold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        {regQueuedOffline ? (
                          <>
                            Registration for <span className="font-bold">{regSubmittedName}</span> saved in Offline Outbox (Waiting for Signal) and will auto-sync to CAID Registration review when Wi-Fi returns.
                          </>
                        ) : (
                          <>
                            Registration for <span className="font-bold">{regSubmittedName}</span> submitted for community verification.
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Full name *</label>
                    <input
                      required
                      autoCapitalize="words"
                      value={regForm.fullName}
                      onChange={(e) => setRegForm((f) => ({ ...f, fullName: e.target.value }))}
                      placeholder="e.g. Juan Dela Cruz"
                      className={FieldInputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Age *</label>
                    <input
                      type="number"
                      inputMode="numeric"
                      required
                      value={regForm.age}
                      onChange={(e) => setRegForm((f) => ({ ...f, age: e.target.value }))}
                      placeholder="e.g. 68"
                      className={FieldInputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Barangay *</label>
                    <input
                      required
                      autoCapitalize="words"
                      value={regForm.barangay}
                      onChange={(e) => setRegForm((f) => ({ ...f, barangay: e.target.value }))}
                      placeholder="e.g. Poblacion"
                      className={FieldInputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Home address *</label>
                    <input
                      required
                      value={regForm.homeAddress}
                      onChange={(e) => setRegForm((f) => ({ ...f, homeAddress: e.target.value }))}
                      placeholder="e.g. 12 Mabini Street"
                      className={FieldInputClass}
                    />
                  </div>
                  <NAFieldInput
                    label="Phone number"
                    required
                    kind="tel"
                    value={regForm.phone}
                    onChange={(next) => {
                      setRegForm((f) => ({ ...f, phone: next }));
                      if (regErrors.phone) setRegErrors((errs) => ({ ...errs, phone: undefined }));
                    }}
                    isNA={regNA.phone}
                    onToggleNA={(checked) => {
                      setRegNA((n) => ({ ...n, phone: checked }));
                      if (checked) setRegErrors((errs) => ({ ...errs, phone: undefined }));
                    }}
                    placeholder="e.g. 09171234567"
                    error={regErrors.phone}
                    labelClassName="text-xs font-semibold"
                  />
                  <div>
                    <label className="block text-xs font-semibold mb-1">Household label *</label>
                    <input
                      required
                      autoCapitalize="words"
                      value={regForm.householdLabel}
                      onChange={(e) => setRegForm((f) => ({ ...f, householdLabel: e.target.value }))}
                      placeholder="e.g. Dela Cruz Household"
                      className={FieldInputClass}
                    />
                  </div>
                  <NAFieldInput
                    label="Emergency contact name"
                    required
                    autoCapitalize="words"
                    value={regForm.emergencyContactName}
                    onChange={(next) =>
                      setRegForm((f) => ({ ...f, emergencyContactName: next }))
                    }
                    isNA={regNA.emergencyName}
                    onToggleNA={(checked) =>
                      setRegNA((n) => ({ ...n, emergencyName: checked }))
                    }
                    placeholder="Full name"
                    labelClassName="text-xs font-semibold"
                  />
                  <NAFieldInput
                    label="Emergency contact phone"
                    required
                    kind="tel"
                    value={regForm.emergencyContactPhone}
                    onChange={(next) => {
                      setRegForm((f) => ({ ...f, emergencyContactPhone: next }));
                      if (regErrors.emergencyPhone) {
                        setRegErrors((errs) => ({ ...errs, emergencyPhone: undefined }));
                      }
                    }}
                    isNA={regNA.emergencyPhone}
                    onToggleNA={(checked) => {
                      setRegNA((n) => ({ ...n, emergencyPhone: checked }));
                      if (checked) {
                        setRegErrors((errs) => ({ ...errs, emergencyPhone: undefined }));
                      }
                    }}
                    placeholder="e.g. 09171234567"
                    error={regErrors.emergencyPhone}
                    labelClassName="text-xs font-semibold"
                  />
                  <div>
                    <label className="block text-xs font-semibold mb-1">City / municipality *</label>
                    <MunicipalityDropdown
                      value={regForm.municipality}
                      onChange={(next) =>
                        setRegForm((f) => ({ ...f, municipality: next as Municipality }))
                      }
                      placeholder="Choose city / municipality"
                      ariaLabel="Choose your city or municipality"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Support needs</label>
                    <select
                      value={regForm.supportNeeds}
                      onChange={(e) => setRegForm((f) => ({ ...f, supportNeeds: e.target.value }))}
                      className={FieldInputClass}
                    >
                      {['None', 'Mobility assistance', 'Medical', 'Infant supplies', 'Senior care'].map(
                        (n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </div>

                <NAFieldInput
                  label="Current condition (optional)"
                  value={regForm.medicalCondition}
                  onChange={(next) => setRegForm((f) => ({ ...f, medicalCondition: next }))}
                  isNA={regNA.medicalCondition}
                  onToggleNA={(checked) =>
                    setRegNA((n) => ({ ...n, medicalCondition: checked }))
                  }
                  placeholder="e.g. Needs help walking or insulin refrigeration"
                  labelClassName="text-xs font-semibold"
                />

                <label className="flex items-start gap-2.5 text-xs cursor-pointer py-1">
                  <input
                    type="checkbox"
                    checked={regForm.agreed}
                    onChange={(e) => setRegForm((f) => ({ ...f, agreed: e.target.checked }))}
                    className="w-5 h-5 rounded accent-[#F59E0B] mt-0.5 shrink-0"
                  />
                  <span>
                    I agree to save these details privately for authorized response staff to validate
                    and coordinate support.
                  </span>
                </label>

                <div className="flex justify-end gap-2">
                  <button
                    type="submit"
                    className="tactile w-full sm:w-auto min-h-[44px] px-5 py-2.5 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220]"
                  >
                    Submit registration
                  </button>
                </div>
              </form>
            )}

          </div>
        </main>
      </div>

      {/* Native Mobile Phone Bottom Navigation Tab Bar (< 768px) */}
      <nav
        aria-label="Mobile Citizen App Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-[9990] bg-[#0B1220] border-t border-slate-800 text-white pb-[env(safe-area-inset-bottom)] h-[64px] flex justify-around items-center select-none"
      >
        <button
          type="button"
          onClick={() => setActivePublicModule('overview')}
          className={`flex-1 h-full flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-all duration-200 ease-out nav-transition ${
            activePublicModule === 'overview'
              ? 'text-[#F59E0B]'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Home className="w-5 h-5" />
          <span className="text-[10px] font-semibold leading-none">Home</span>
        </button>

        <button
          type="button"
          onClick={() => setActivePublicModule('situation_map')}
          className={`flex-1 h-full flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-all duration-200 ease-out nav-transition ${
            activePublicModule === 'situation_map'
              ? 'text-[#F59E0B]'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <MapIcon className="w-5 h-5" />
          <span className="text-[10px] font-semibold leading-none">Map</span>
        </button>

        {/* Raised Center Crimson + Report Action Button */}
        <div className="flex-1 flex flex-col items-center justify-center">
          <button
            type="button"
            onClick={() => {
              setLastReceipt(null);
              setLastReceiptOffline(false);
              setReportModalOpen(true);
            }}
            aria-label="Report an emergency incident"
            className="-mt-5 w-14 h-14 rounded-full bg-[#E11D48] hover:bg-rose-600 text-white shadow-lg border-4 border-[#0B1220] flex items-center justify-center active:scale-95 transition-transform"
          >
            <Plus className="w-6 h-6 stroke-[2.75]" />
          </button>
          <span className="text-[10px] font-bold text-rose-300 leading-none mt-0.5">
            Report
          </span>
        </div>

        <button
          type="button"
          onClick={() => setActivePublicModule('evacuation_centers')}
          className={`flex-1 h-full flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-all duration-200 ease-out nav-transition ${
            activePublicModule === 'evacuation_centers'
              ? 'text-[#F59E0B]'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Building2 className="w-5 h-5" />
          <span className="text-[10px] font-semibold leading-none">Shelters</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileDrawerOpen((prev) => !prev)}
          aria-expanded={mobileDrawerOpen}
          aria-label={mobileDrawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className={`flex-1 h-full flex flex-col items-center justify-center gap-0.5 transition-transform duration-200 active:scale-90 ${
            mobileDrawerOpen ? 'text-[#F59E0B]' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <span className="relative w-5 h-5 flex items-center justify-center">
            <Menu
              className={`w-5 h-5 absolute inset-0 transition-all duration-200 ${
                mobileDrawerOpen
                  ? 'opacity-0 rotate-90 scale-75'
                  : 'opacity-100 rotate-0 scale-100'
              }`}
            />
            <X
              className={`w-5 h-5 absolute inset-0 transition-all duration-200 ${
                mobileDrawerOpen
                  ? 'opacity-100 rotate-0 scale-100'
                  : 'opacity-0 -rotate-90 scale-75'
              }`}
            />
          </span>
          <span className="text-[10px] font-semibold leading-none">Menu</span>
        </button>
      </nav>

      {/* Citizen Report Incident Modal */}
      <ModalShell
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        onBack={() => setReportModalOpen(false)}
        maxWidthClass="max-w-2xl"
        title="Report an emergency incident"
        subtitle="Generates a private tracking receipt code and routes to DMAD Pending Intake Approval before going live."
        footer={
          !lastReceipt ? (
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="tactile w-full sm:w-auto min-h-[44px] px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="citizen-incident-form"
                className="tactile w-full sm:w-auto min-h-[44px] px-4 py-2 text-xs font-bold rounded-lg bg-[#E11D48] hover:bg-rose-700 text-white"
              >
                Submit Incident Report
              </button>
            </div>
          ) : undefined
        }
      >
        {lastReceipt ? (
          <div className="space-y-4 text-center py-4">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <div className="text-sm font-bold">
              {lastReceiptOffline
                ? 'Report queued locally (Waiting for Signal)'
                : 'Report submitted successfully'}
            </div>
            {lastReceiptOffline && (
              <div className="flex justify-center">
                <AlertBadge level="Queued Locally (Waiting for Signal)" />
              </div>
            )}
            <div className="font-mono text-lg font-bold px-4 py-2 rounded-lg bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 inline-block">
              {lastReceipt}
            </div>
            <p className="text-xs text-slate-500">
              {lastReceiptOffline
                ? 'Saved offline in your Outbox with this tracking code. When Wi-Fi returns, it will auto-sync into DMAD Pending Intake Approval.'
                : 'Your report is queued under DMAD Pending Intake Approval. Use this receipt code in Track my report to check when it is approved and dispatched.'}
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setReportModalOpen(false);
                  setActivePublicModule('track_report');
                }}
                className="tactile min-h-[44px] px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220]"
              >
                Track this report
              </button>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="tactile min-h-[44px] px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form id="citizen-incident-form" onSubmit={handleReportSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Incident title *
              </label>
              <input
                required
                value={reportForm.title}
                onChange={(e) => setReportForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Fallen tree blocking Barangay Poblacion road"
                className={FieldInputClass}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  City / municipality *
                </label>
                <MunicipalityDropdown
                  value={reportForm.municipality}
                  onChange={(next) => {
                    const coords = MUNICIPALITY_COORDS[next];
                    setReportForm((f) => ({
                      ...f,
                      municipality: next as Municipality,
                      lat: coords ? coords[0] : f.lat,
                      lng: coords ? coords[1] : f.lng,
                    }));
                  }}
                  placeholder="Choose municipality"
                  ariaLabel="Choose incident city or municipality"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Category *
                </label>
                <select
                  value={reportForm.category}
                  onChange={(e) =>
                    setReportForm((f) => ({ ...f, category: e.target.value as IncidentCategory }))
                  }
                  className={FieldInputClass}
                >
                  {['Flood', 'Fire', 'Earthquake', 'Landslide', 'Typhoon', 'Volcanic', 'Infrastructure'].map(
                    (c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Severity
                </label>
                <select
                  value={reportForm.alertLevel}
                  onChange={(e) =>
                    setReportForm((f) => ({ ...f, alertLevel: e.target.value as AlertLevel }))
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
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  First Name *
                </label>
                <input
                  required
                  autoCapitalize="words"
                  value={reportForm.reporterFirstName}
                  onChange={(e) =>
                    setReportForm((f) => ({ ...f, reporterFirstName: e.target.value }))
                  }
                  placeholder="First name"
                  className={FieldInputClass}
                />
              </div>
              <NAFieldInput
                label="Middle Name"
                autoCapitalize="words"
                value={reportForm.reporterMiddleName}
                onChange={(next) =>
                  setReportForm((f) => ({ ...f, reporterMiddleName: next }))
                }
                isNA={reportNA.middleName}
                onToggleNA={(checked) =>
                  setReportNA((n) => ({ ...n, middleName: checked }))
                }
                placeholder="Middle name (optional)"
              />
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Last Name *
                </label>
                <input
                  required
                  autoCapitalize="words"
                  value={reportForm.reporterLastName}
                  onChange={(e) =>
                    setReportForm((f) => ({ ...f, reporterLastName: e.target.value }))
                  }
                  placeholder="Last name"
                  className={FieldInputClass}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Gender *
                </label>
                <select
                  required
                  value={reportForm.reporterGender}
                  onChange={(e) =>
                    setReportForm((f) => ({ ...f, reporterGender: e.target.value }))
                  }
                  className={FieldInputClass}
                >
                  <option value="">Choose gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Non-binary">Non-binary</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>
              <NAFieldInput
                label="Email Address"
                required
                kind="email"
                value={reportForm.reporterEmail}
                onChange={(next) => {
                  setReportForm((f) => ({ ...f, reporterEmail: next }));
                  if (reportErrors.email) setReportErrors((errs) => ({ ...errs, email: undefined }));
                }}
                isNA={reportNA.email}
                onToggleNA={(checked) => {
                  setReportNA((n) => ({ ...n, email: checked }));
                  if (checked) setReportErrors((errs) => ({ ...errs, email: undefined }));
                }}
                placeholder="e.g. name@email.com"
                error={reportErrors.email}
              />
              <NAFieldInput
                label="Phone Number"
                required
                kind="tel"
                value={reportForm.reporterPhone}
                onChange={(next) => {
                  setReportForm((f) => ({ ...f, reporterPhone: next }));
                  if (reportErrors.phone) setReportErrors((errs) => ({ ...errs, phone: undefined }));
                }}
                isNA={reportNA.phone}
                onToggleNA={(checked) => {
                  setReportNA((n) => ({ ...n, phone: checked }));
                  if (checked) setReportErrors((errs) => ({ ...errs, phone: undefined }));
                }}
                placeholder="e.g. 09170000000"
                error={reportErrors.phone}
              />
            </div>
            <NATextareaField
              label="Details"
              rows={2}
              value={reportForm.description}
              onChange={(next) => setReportForm((f) => ({ ...f, description: next }))}
              isNA={reportNA.details}
              onToggleNA={(checked) => setReportNA((n) => ({ ...n, details: checked }))}
              placeholder="Share key observations, landmarks, or immediate hazards..."
            />
            <MapPinPicker
              lat={reportForm.lat}
              lng={reportForm.lng}
              municipality={reportForm.municipality}
              onChange={(lat, lng) => setReportForm((f) => ({ ...f, lat, lng }))}
              onLocationNotice={(msg) => showToast(msg, 'info')}
              label="Pin location on map"
            />
          </form>
        )}
      </ModalShell>

      {/* Citizen Report a Roadblock Modal */}
      <ModalShell
        open={roadModalOpen}
        onClose={() => setRoadModalOpen(false)}
        onBack={() => setRoadModalOpen(false)}
        maxWidthClass="max-w-2xl"
        title="Report a roadblock or flood closure"
        subtitle="Publishes immediately to Roadblocks & roads in both the Community Portal and DMAD Response Workspace."
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              onClick={() => setRoadModalOpen(false)}
              className="tactile w-full sm:w-auto min-h-[44px] px-4 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="citizen-roadblock-form"
              className="tactile w-full sm:w-auto min-h-[44px] px-4 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220]"
            >
              Submit roadblock report
            </button>
          </div>
        }
      >
        <form id="citizen-roadblock-form" onSubmit={handleRoadblockSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Road / Highway name *
              </label>
              <input
                required
                value={roadForm.roadName}
                onChange={(e) => setRoadForm((f) => ({ ...f, roadName: e.target.value }))}
                placeholder="e.g. Brgy. Santiago Bypass Road"
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                City / municipality *
              </label>
              <MunicipalityDropdown
                value={roadForm.municipality}
                onChange={(next) => {
                  const coords = MUNICIPALITY_COORDS[next];
                  setRoadForm((f) => ({
                    ...f,
                    municipality: next as Municipality,
                    lat: coords ? coords[0] : f.lat,
                    lng: coords ? coords[1] : f.lng,
                  }));
                }}
                placeholder="Choose municipality"
                ariaLabel="Choose roadblock city or municipality"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Road status
              </label>
              <select
                value={roadForm.roadStatus}
                onChange={(e) =>
                  setRoadForm((f) => ({
                    ...f,
                    roadStatus: e.target.value as RoadCondition['roadStatus'],
                  }))
                }
                className={FieldInputClass}
              >
                <option value="Watch">Watch</option>
                <option value="Closed">Closed</option>
                <option value="Open">Open</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Depth (ft)
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                value={roadForm.reportedDepthFt}
                onChange={(e) => setRoadForm((f) => ({ ...f, reportedDepthFt: e.target.value }))}
                className={FieldInputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Car access
              </label>
              <select
                value={roadForm.carAccess}
                onChange={(e) =>
                  setRoadForm((f) => ({ ...f, carAccess: e.target.value as VehicleAccess }))
                }
                className={FieldInputClass}
              >
                <option value="Restricted">Restricted</option>
                <option value="Closed">Closed</option>
                <option value="Open">Open</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Motorcycle
              </label>
              <select
                value={roadForm.motorcycleAccess}
                onChange={(e) =>
                  setRoadForm((f) => ({ ...f, motorcycleAccess: e.target.value as VehicleAccess }))
                }
                className={FieldInputClass}
              >
                <option value="Closed">Closed</option>
                <option value="Restricted">Restricted</option>
                <option value="Open">Open</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Travel advisory / detour note
            </label>
            <textarea
              rows={2}
              value={roadForm.travelAdvisory}
              onChange={(e) => setRoadForm((f) => ({ ...f, travelAdvisory: e.target.value }))}
              placeholder="Describe landslide, downed line, or flood passability..."
              className={FieldTextareaClass}
            />
          </div>

          <MapPinPicker
            lat={roadForm.lat}
            lng={roadForm.lng}
            municipality={roadForm.municipality}
            onChange={(lat, lng) => setRoadForm((f) => ({ ...f, lat, lng }))}
            label="Pin affected road location"
          />
        </form>
      </ModalShell>

      {/* Compact Quick-View Modal for Overview KPI Cards */}
      <OverviewQuickViewModal
        kind={activeQuickModal}
        onClose={() => setActiveQuickModal(null)}
        onOpenFullSection={(mod) => setActivePublicModule(mod)}
        onViewCenter3D={(center) => setViewerCenter(center)}
        publishedAlerts={publishedAlerts}
        monitoringAreas={monitoringAreasList}
        openCenters={openCentersList}
        capacityCenters={capacityCentersList}
        availableSpacesTotal={availableSpacesTotal}
      />

      {/* Unified Interactive 3D Dollhouse & Interior Shelter Viewer Modal */}
      <EvacuationCenter3DModal
        key={viewerCenter?.id || 'closed'}
        center={viewerCenter}
        onClose={() => setViewerCenter(null)}
        isPublicView
      />
    </div>
  );
};
