import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowRight,
  Building2,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  ExternalLink,
  Eye,
  EyeOff,
  Maximize2,
  MapPin,
  Moon,
  Phone,
  RotateCcw,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { EvacuationCenter, ShelterArchetype, ShelterTerrain } from '../types/resilink';
import { useResilink } from '../context/ResilinkContext';
import { AlertBadge } from './ModuleChrome';

import shelterSleepingImg from '../assets/images/shelter_sleeping_hall_1795766597020.jpg';
import shelterMedicalImg from '../assets/images/shelter_medical_relief_1795766597978.jpg';
import shelterEntranceImg from '../assets/images/shelter_entrance_ramp_1795766597995.jpg';
import shelterSanitationImg from '../assets/images/shelter_sanitation_utility_1795766598539.jpg';

import archetypeCoveredCourtImg from '../assets/images/archetype_covered_court_1795768826696.jpg';
import archetypeSportsColiseumImg from '../assets/images/archetype_sports_coliseum_1795768827311.jpg';
import archetypeCivicComplexImg from '../assets/images/archetype_civic_complex_1795768828549.jpg';
import archetypeSchoolCampusImg from '../assets/images/archetype_school_campus_1795768828966.jpg';
import archetypeWaterfrontElevatedImg from '../assets/images/archetype_waterfront_elevated_1795768828868.jpg';

export function deriveShelterArchetype(center: EvacuationCenter): ShelterArchetype {
  const raw = center.archetype as string | undefined;
  if (
    raw === 'covered-court' ||
    raw === 'sports-coliseum' ||
    raw === 'civic-complex' ||
    raw === 'school-campus' ||
    raw === 'waterfront-elevated'
  ) {
    return raw;
  }
  if (raw === 'Covered Court') return 'covered-court';
  if (raw === 'School Wing') return 'school-campus';
  if (raw === 'Riverside/Coastal Shelter') return 'waterfront-elevated';
  if (raw === 'Civic Complex') return 'civic-complex';

  const hay = `${center.centerName} ${center.facilities}`.toLowerCase();
  if (/coliseum|arena|sports complex|sports center|convention/.test(hay)) {
    return 'sports-coliseum';
  }
  if (/coastal|bay|lakeshore|lake|river|pansipit|port|beach|wharf|elevated/.test(hay)) {
    return 'waterfront-elevated';
  }
  if (/school|elementary|high school|academy|college|campus|wing/.test(hay)) {
    return 'school-campus';
  }
  if (/court|gymnasium|gym|plaza|auditorium|pavilion|multi-purpose/.test(hay)) {
    return 'covered-court';
  }
  return 'civic-complex';
}

export function deriveShelterTerrain(center: EvacuationCenter): ShelterTerrain {
  if (center.terrain) return center.terrain;
  const hay = `${center.centerName} ${center.address} ${center.municipality}`.toLowerCase();
  if (/taal|talisay|laurel|agoncillo|balete|san nicolas|santa teresita|alitagtag|mataasnakahoy|cuenca/.test(hay)) {
    return 'lakeside';
  }
  if (/nasugbu|lian|calatagan|balayan|calaca|lemery|bauan|mabini|tingloy|san juan|lobo|san luis/.test(hay)) {
    return 'coastal';
  }
  if (/river|pansipit|sabang|calumpang/.test(hay)) {
    return 'riverfront';
  }
  if (/batangas city|lipa city|tanauan city|santo tomas/.test(hay)) {
    return 'urban';
  }
  return 'inland';
}

const ARCHETYPE_LABELS: Record<ShelterArchetype, string> = {
  'covered-court': 'Covered Court & Annex',
  'sports-coliseum': 'Sports Coliseum Arena',
  'civic-complex': 'L-Wing Civic Complex',
  'school-campus': 'Twin-Wing School Campus',
  'waterfront-elevated': 'Elevated Waterfront Shelter',
};

const TERRAIN_LABELS: Record<ShelterTerrain, string> = {
  coastal: 'Coastal Bayfront',
  lakeside: 'Taal Lakeshore',
  riverfront: 'Riverfront Bank',
  urban: 'Urban Arterial',
  inland: 'Inland Compound',
};

const ARCHETYPE_DEFAULT_COLORS: Record<ShelterArchetype, { roof: string; accent: string }> = {
  'covered-court': { roof: '#334155', accent: '#10B981' },
  'sports-coliseum': { roof: '#1E3A5F', accent: '#F59E0B' },
  'civic-complex': { roof: '#475569', accent: '#F59E0B' },
  'school-campus': { roof: '#7C2D12', accent: '#E11D48' },
  'waterfront-elevated': { roof: '#0F4C81', accent: '#0EA5E9' },
};

export interface EvacuationCenter3DModalProps {
  center: EvacuationCenter | null;
  onClose: () => void;
  isPublicView?: boolean;
  onManageEvacuees?: (center: EvacuationCenter) => void;
}

type CameraPresetId = 'cutaway' | 'exterior' | 'inside' | 'entrance';
type LightingMode = 'studio' | 'daylight';

interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  roofOpen: boolean;
}

const CAMERA_PRESETS: Record<CameraPresetId, CameraPreset> = {
  cutaway: {
    id: 'cutaway',
    label: 'Cutaway Floor Plan',
    position: [18.5, 15.8, 19.5],
    target: [0, 1.1, 0.2],
    roofOpen: true,
  },
  exterior: {
    id: 'exterior',
    label: 'Exterior 360°',
    position: [26, 17.5, 25],
    target: [0, 2.2, 0],
    roofOpen: false,
  },
  inside: {
    id: 'inside',
    label: 'Inside Hall',
    position: [-8.6, 7.2, 9.0],
    target: [0.5, 1.1, -0.8],
    roofOpen: true,
  },
  entrance: {
    id: 'entrance',
    label: 'Entrance Ramp',
    position: [5.6, 5.5, 17.8],
    target: [0.5, 1.4, 6.4],
    roofOpen: false,
  },
};

interface RoomLabelSpec {
  id: string;
  label: string;
  worldPos: THREE.Vector3;
  swatchClass: string;
}

function getArchetypeRoomLabels(archetype: ShelterArchetype): RoomLabelSpec[] {
  switch (archetype) {
    case 'covered-court':
      return [
        {
          id: 'zone-1',
          label: 'Court Cot Floor',
          worldPos: new THREE.Vector3(-1.4, 2.35, -1.2),
          swatchClass: 'bg-sky-400',
        },
        {
          id: 'zone-2',
          label: 'Barangay Stage & Desk',
          worldPos: new THREE.Vector3(-0.8, 2.55, -5.6),
          swatchClass: 'bg-amber-400',
        },
        {
          id: 'zone-3',
          label: 'Health Annex',
          worldPos: new THREE.Vector3(7.4, 2.35, -2.5),
          swatchClass: 'bg-rose-400',
        },
        {
          id: 'zone-4',
          label: 'Bleachers & Relief',
          worldPos: new THREE.Vector3(7.2, 2.25, 3.2),
          swatchClass: 'bg-emerald-400',
        },
      ];
    case 'sports-coliseum':
      return [
        {
          id: 'zone-1',
          label: 'Arena Cot Quadrants',
          worldPos: new THREE.Vector3(-3.8, 2.6, -1.0),
          swatchClass: 'bg-sky-400',
        },
        {
          id: 'zone-2',
          label: 'Mess Hall & Kitchen',
          worldPos: new THREE.Vector3(7.2, 2.45, 3.6),
          swatchClass: 'bg-amber-400',
        },
        {
          id: 'zone-3',
          label: 'Clinic & Lactation',
          worldPos: new THREE.Vector3(7.2, 2.45, -3.5),
          swatchClass: 'bg-rose-400',
        },
        {
          id: 'zone-4',
          label: 'Admin & Prayer Wing',
          worldPos: new THREE.Vector3(-8.4, 2.45, 4.0),
          swatchClass: 'bg-emerald-400',
        },
      ];
    case 'school-campus':
      return [
        {
          id: 'zone-1',
          label: 'West Classroom Bays',
          worldPos: new THREE.Vector3(-6.8, 2.35, -0.5),
          swatchClass: 'bg-sky-400',
        },
        {
          id: 'zone-2',
          label: 'Central Courtyard',
          worldPos: new THREE.Vector3(0.0, 2.3, 0.2),
          swatchClass: 'bg-amber-400',
        },
        {
          id: 'zone-3',
          label: 'East Classroom Bays',
          worldPos: new THREE.Vector3(6.8, 2.35, -0.5),
          swatchClass: 'bg-emerald-400',
        },
        {
          id: 'zone-4',
          label: 'Clinic & Breezeway',
          worldPos: new THREE.Vector3(0.0, 2.35, -4.6),
          swatchClass: 'bg-rose-400',
        },
      ];
    case 'waterfront-elevated':
      return [
        {
          id: 'zone-1',
          label: 'Elevated Cot Deck',
          worldPos: new THREE.Vector3(-4.0, 3.25, -1.8),
          swatchClass: 'bg-sky-400',
        },
        {
          id: 'zone-2',
          label: 'Triage & Relief Bay',
          worldPos: new THREE.Vector3(4.8, 3.25, -2.0),
          swatchClass: 'bg-rose-400',
        },
        {
          id: 'zone-3',
          label: 'Water & Generator Deck',
          worldPos: new THREE.Vector3(-9.2, 3.15, 2.4),
          swatchClass: 'bg-amber-400',
        },
        {
          id: 'zone-4',
          label: 'Rescue Boat Staging',
          worldPos: new THREE.Vector3(7.6, 2.15, 4.8),
          swatchClass: 'bg-emerald-400',
        },
      ];
    case 'civic-complex':
    default:
      return [
        {
          id: 'zone-1',
          label: 'Sleeping Hall',
          worldPos: new THREE.Vector3(-4.4, 2.35, -2.1),
          swatchClass: 'bg-sky-400',
        },
        {
          id: 'zone-2',
          label: 'Red-Cross Triage Wing',
          worldPos: new THREE.Vector3(5.6, 2.35, -2.6),
          swatchClass: 'bg-rose-400',
        },
        {
          id: 'zone-3',
          label: 'Relief & Intake Hub',
          worldPos: new THREE.Vector3(4.8, 2.25, 3.3),
          swatchClass: 'bg-amber-400',
        },
        {
          id: 'zone-4',
          label: 'Sanitation & Power',
          worldPos: new THREE.Vector3(-6.2, 2.25, 3.8),
          swatchClass: 'bg-emerald-400',
        },
      ];
  }
}

interface FacilityPhotoItem {
  id: string;
  title: string;
  tag: string;
  caption: string;
  src: string;
}

function getArchetypePhotos(center: EvacuationCenter, archetype: ShelterArchetype): FacilityPhotoItem[] {
  const heroByArchetype: Record<
    ShelterArchetype,
    { title: string; tag: string; caption: string; src: string }
  > = {
    'covered-court': {
      title: `${center.centerName} · Covered Court & Stage`,
      tag: 'Archetype · Covered Court',
      caption:
        'Open-sided steel-truss barangay covered court with painted basketball markings, bleachers, folding cots, and health annex.',
      src: archetypeCoveredCourtImg,
    },
    'sports-coliseum': {
      title: `${center.centerName} · Civic Sports Arena`,
      tag: 'Archetype · Sports Coliseum',
      caption:
        'High-capacity municipal coliseum with dual drop-off porticos, partitioned sleeping quadrants, mess hall, and command rooms.',
      src: archetypeSportsColiseumImg,
    },
    'civic-complex': {
      title: `${center.centerName} · L-Wing Civic Complex`,
      tag: 'Archetype · Civic Complex',
      caption:
        'Purpose-built L-shaped concrete evacuation center with solar roof array, ambulance canopy, and PWD wheelchair ramp.',
      src: archetypeCivicComplexImg,
    },
    'school-campus': {
      title: `${center.centerName} · Twin-Wing School Campus`,
      tag: 'Archetype · School Campus',
      caption:
        'Institutional twin-wing school buildings linked by a shaded breezeway and central courtyard converted into family bays.',
      src: archetypeSchoolCampusImg,
    },
    'waterfront-elevated': {
      title: `${center.centerName} · Elevated Flood-Resilient Shelter`,
      tag: 'Archetype · Waterfront Elevated',
      caption:
        'Raised concrete flood-plinth facility with wide stairs, accessibility ramp, potable water tower, and rescue boat staging.',
      src: archetypeWaterfrontElevatedImg,
    },
  };

  const hero = heroByArchetype[archetype];
  return [
    {
      id: 'hero-archetype',
      title: hero.title,
      tag: hero.tag,
      caption: hero.caption,
      src: hero.src,
    },
    {
      id: 'sleeping',
      title: 'Main Sleeping Hall & Family Cots',
      tag: 'Interior · Sleeping Bays',
      caption: `Organized cots, clean bedding, and family privacy partitions scaled for ${center.capacity} evacuees in ${center.municipality}.`,
      src: shelterSleepingImg,
    },
    {
      id: 'medical',
      title: 'Medical Triage & Relief Staging',
      tag: 'Interior · Medical & Relief',
      caption:
        'First-aid triage station, emergency medical cabinet, potable water jugs, and relief pack staging racks.',
      src: shelterMedicalImg,
    },
    {
      id: 'utility',
      title: 'Accessibility Ramp & Utility Wing',
      tag: 'Access & Utilities',
      caption:
        'Tactile PWD accessibility ramp, washroom cubicles, elevated water tank, and backup power generator.',
      src: archetype === 'civic-complex' ? shelterSanitationImg : shelterEntranceImg,
    },
  ];
}

// Pre-allocated math helpers outside RAF loop (zero GC churn)
const _projVec = new THREE.Vector3();
const _studioBg = new THREE.Color('#0B1220');
const _daylightBg = new THREE.Color('#DCE6F2');

function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function hashCenterId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

// --- PROCEDURAL PBR TEXTURES ---

function createStuccoWallTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 256;
  colorCanvas.height = 256;
  const cctx = colorCanvas.getContext('2d')!;
  cctx.fillStyle = '#F2F0EC';
  cctx.fillRect(0, 0, 256, 256);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2000; i++) {
    const x = seededNoise(i * 3 + 1) * 256;
    const y = seededNoise(i * 3 + 2) * 256;
    const n = seededNoise(i * 3 + 3);
    const v = 228 + Math.floor(n * 22);
    cctx.fillStyle = `rgb(${v},${v - 1},${v - 4})`;
    cctx.fillRect(x, y, 2, 2);

    const bv = 105 + Math.floor(n * 50);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  cctx.fillStyle = '#DCE2E8';
  cctx.fillRect(0, 198, 256, 58);
  cctx.fillStyle = '#CBD5E1';
  cctx.fillRect(0, 194, 256, 4);
  bctx.fillStyle = '#606060';
  bctx.fillRect(0, 194, 256, 4);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

function createHoneyOakTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 512;
  colorCanvas.height = 512;
  const cctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#9E9E9E';
  bctx.fillRect(0, 0, 512, 512);

  const plankColors = ['#C88A4B', '#D59858', '#BD7E40', '#CE8E4E', '#B5763A'];
  const plankH = 32;
  const plankW = 128;

  for (let row = 0; row < 512 / plankH; row++) {
    const y = row * plankH;
    const xOffset = (row % 2) * (plankW / 2);
    for (let col = -1; col <= 512 / plankW; col++) {
      const x = col * plankW + xOffset;
      const baseColor = plankColors[(row * 3 + col + 12) % plankColors.length];
      cctx.fillStyle = baseColor;
      cctx.fillRect(x, y, plankW, plankH);

      cctx.fillStyle = 'rgba(90, 48, 16, 0.14)';
      bctx.fillStyle = '#888888';
      for (let g = 0; g < 4; g++) {
        cctx.fillRect(x + 4, y + 5 + g * 6, plankW - 8, 1.5);
        bctx.fillRect(x + 4, y + 5 + g * 6, plankW - 8, 1);
      }

      cctx.strokeStyle = 'rgba(68, 38, 12, 0.4)';
      cctx.lineWidth = 1.5;
      cctx.strokeRect(x, y, plankW, plankH);

      bctx.strokeStyle = '#383838';
      bctx.lineWidth = 2;
      bctx.strokeRect(x, y, plankW, plankH);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);

  return { map, bumpMap };
}

function createBasketballCourtTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base painted green-slate or warm court surface
  ctx.fillStyle = '#2B5B4C';
  ctx.fillRect(0, 0, 1024, 512);

  // Inner hardwood/acrylic court area
  ctx.fillStyle = '#C98A4B';
  ctx.fillRect(52, 42, 920, 428);

  // Subtle plank striping
  ctx.fillStyle = 'rgba(95, 50, 18, 0.1)';
  for (let y = 42; y < 470; y += 16) {
    ctx.fillRect(52, y, 920, 2);
  }

  // Painted key zones
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(52, 186, 175, 140);
  ctx.fillRect(797, 186, 175, 140);
  ctx.globalAlpha = 1;

  // Crisp white court lines
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 6;
  ctx.strokeRect(52, 42, 920, 428);

  // Center line & center circle
  ctx.beginPath();
  ctx.moveTo(512, 42);
  ctx.lineTo(512, 470);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(512, 256, 68, 0, Math.PI * 2);
  ctx.stroke();

  // Free throw circles & 3-point arcs
  ctx.strokeRect(52, 186, 175, 140);
  ctx.strokeRect(797, 186, 175, 140);

  ctx.beginPath();
  ctx.arc(227, 256, 70, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(797, 256, 70, Math.PI / 2, (3 * Math.PI) / 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(105, 256, 175, -1.22, 1.22);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(919, 256, 175, Math.PI - 1.22, Math.PI + 1.22);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSteelMeshTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 3;
  for (let i = -128; i < 256; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 128, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  return tex;
}

function createSolarPanelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#1E3A8A';
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 4; c++) {
      ctx.fillRect(8 + c * 62, 8 + r * 41, 56, 35);
    }
  }
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 252);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPorcelainTileTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 512;
  colorCanvas.height = 512;
  const cctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#B8B8B8';
  bctx.fillRect(0, 0, 512, 512);

  const tileColors = ['#DCE4EE', '#E4EBF3', '#D2DCE8', '#E9EFF6'];
  const step = 64;

  for (let row = 0; row < 512 / step; row++) {
    for (let col = 0; col < 512 / step; col++) {
      cctx.fillStyle = tileColors[(row * 5 + col * 3) % tileColors.length];
      cctx.fillRect(col * step, row * step, step, step);
      cctx.strokeStyle = '#94A3B8';
      cctx.lineWidth = 2;
      cctx.strokeRect(col * step, row * step, step, step);

      bctx.strokeStyle = '#404040';
      bctx.lineWidth = 2.5;
      bctx.strokeRect(col * step, row * step, step, step);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);

  return { map, bumpMap };
}

function createRibbedRoofTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 256;
  colorCanvas.height = 256;
  const cctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;

  cctx.fillStyle = '#CBD5E1';
  cctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#7A7A7A';
  bctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 16) {
    cctx.fillStyle = '#E2E8F0';
    cctx.fillRect(x, 0, 6, 256);
    cctx.fillStyle = '#94A3B8';
    cctx.fillRect(x + 12, 0, 4, 256);

    bctx.fillStyle = '#DCDCDC';
    bctx.fillRect(x, 0, 6, 256);
    bctx.fillStyle = '#363636';
    bctx.fillRect(x + 12, 0, 4, 256);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(10, 5);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(10, 5);

  return { map, bumpMap };
}

function createAsphaltTextures(isUrban: boolean): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 512;
  colorCanvas.height = 256;
  const cctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 256;
  const rctx = roughCanvas.getContext('2d')!;

  cctx.fillStyle = '#28313E';
  cctx.fillRect(0, 0, 512, 256);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, 512, 256);
  rctx.fillStyle = '#E0E0E0';
  rctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 2800; i++) {
    const x = seededNoise(i * 4 + 1) * 512;
    const y = seededNoise(i * 4 + 2) * 256;
    const n = seededNoise(i * 4 + 3);
    const v = 36 + Math.floor(n * 30);
    cctx.fillStyle = `rgb(${v},${v + 5},${v + 12})`;
    cctx.fillRect(x, y, 2, 2);

    const bv = 80 + Math.floor(n * 90);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);

    const rv = 195 + Math.floor(n * 55);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(x, y, 2, 2);
  }

  // Yellow centerline (double solid in urban, dashed in municipal)
  cctx.fillStyle = '#F59E0B';
  rctx.fillStyle = '#909090';
  if (isUrban) {
    cctx.fillRect(0, 118, 512, 5);
    cctx.fillRect(0, 132, 512, 5);
  } else {
    for (let x = 14; x < 512; x += 64) {
      cctx.fillRect(x, 123, 36, 9);
      rctx.fillRect(x, 123, 36, 9);
    }
  }

  cctx.fillStyle = '#E2E8F0';
  cctx.fillRect(0, 12, 512, 6);
  cctx.fillRect(0, 238, 512, 6);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.repeat.set(4, 1);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.repeat.set(4, 1);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.repeat.set(4, 1);

  return { map, bumpMap, roughnessMap };
}

function createSidewalkConcreteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#D5DCE4';
  ctx.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 800; i++) {
    const x = seededNoise(i * 2 + 7) * 512;
    const y = seededNoise(i * 2 + 8) * 128;
    const v = 198 + Math.floor(seededNoise(i * 2 + 9) * 28);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 9})`;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function createBarkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#5C4033';
  ctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 120; i++) {
    const x = seededNoise(i * 3 + 11) * 128;
    const y = seededNoise(i * 3 + 12) * 256;
    const h = 14 + seededNoise(i * 3 + 13) * 32;
    ctx.fillStyle = i % 2 === 0 ? '#442E24' : '#735343';
    ctx.fillRect(x, y, 3, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createRadialShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.55)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.22)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createReliefBoxTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#D6A870';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#B8874E';
  ctx.fillRect(0, 56, 128, 14);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(14, 18, 100, 32);
  ctx.fillStyle = '#E11D48';
  ctx.fillRect(22, 24, 6, 20);
  ctx.fillRect(16, 31, 18, 6);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('RELIEF', 44, 40);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWaterSurfaceTexture(terrain: ShelterTerrain): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = terrain === 'coastal' ? '#0284C7' : terrain === 'lakeside' ? '#0369A1' : '#0E7490';
  ctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 220; i++) {
    const x = seededNoise(i * 3 + 19) * 512;
    const y = seededNoise(i * 3 + 20) * 256;
    const w = 18 + seededNoise(i * 3 + 21) * 44;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(186, 230, 253, 0.24)' : 'rgba(12, 74, 110, 0.25)';
    ctx.fillRect(x, y, w, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  return tex;
}

function paintMunicipalSignCanvas(
  canvas: HTMLCanvasElement,
  centerName: string,
  municipality: string,
  accentHex: string
) {
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0B1220';
  ctx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 1016, 248);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 1024, 18);
  ctx.fillRect(0, 238, 1024, 18);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`AGAPAY BATANGAS · ${municipality.toUpperCase()}`, 512, 78);

  ctx.fillStyle = '#FFFFFF';
  let fontSize = 44;
  ctx.font = `bold ${fontSize}px system-ui, -apple-system, sans-serif`;
  while (ctx.measureText(centerName).width > 920 && fontSize > 24) {
    fontSize -= 2;
    ctx.font = `bold ${fontSize}px system-ui, -apple-system, sans-serif`;
  }
  ctx.fillText(centerName, 512, 166, 930);
}

function createRedCrossSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#E11D48';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 116);
  ctx.fillStyle = '#E11D48';
  ctx.fillRect(36, 30, 18, 68);
  ctx.fillRect(16, 54, 58, 20);
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText('TRIAGE', 94, 74);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function detectSoftwareWebGL(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    const gl =
      (testCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (testCanvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Microsoft Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

const EvacuationCenter3DViewport: React.FC<{
  center: EvacuationCenter;
  preset: CameraPresetId;
  lightingMode: LightingMode;
  showLabels: boolean;
  resetToken: number;
}> = ({ center, preset, lightingMode, showLabels, resetToken }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [contextLost, setContextLost] = useState(false);

  const archetype = deriveShelterArchetype(center);
  const terrain = deriveShelterTerrain(center);
  const roomLabels = useMemo(() => getArchetypeRoomLabels(archetype), [archetype]);

  const initialPreset = CAMERA_PRESETS.cutaway;
  const targetGoalRef = useRef({
    pos: new THREE.Vector3(...initialPreset.position),
    target: new THREE.Vector3(...initialPreset.target),
    roofOpen: initialPreset.roofOpen,
    active: false,
  });
  const lightingGoalRef = useRef<LightingMode>(lightingMode);
  const showLabelsRef = useRef<boolean>(showLabels);
  const isInteriorModeRef = useRef<boolean>(preset === 'cutaway' || preset === 'inside');
  const requestRenderRef = useRef<() => void>(() => {});
  const updateLabelsRef = useRef<() => void>(() => {});

  // Sync preset & reset transitions without re-mounting WebGL scene
  useEffect(() => {
    const p = CAMERA_PRESETS[preset];
    isInteriorModeRef.current = preset === 'cutaway' || preset === 'inside';
    targetGoalRef.current = {
      pos: new THREE.Vector3(...p.position),
      target: new THREE.Vector3(...p.target),
      roofOpen: p.roofOpen,
      active: true,
    };
    updateLabelsRef.current();
    requestRenderRef.current();
  }, [preset, resetToken]);

  useEffect(() => {
    lightingGoalRef.current = lightingMode;
    requestRenderRef.current();
  }, [lightingMode]);

  useEffect(() => {
    showLabelsRef.current = showLabels;
    updateLabelsRef.current();
    requestRenderRef.current();
  }, [showLabels]);

  // Complete architectural 3D scene rebuild whenever center.id changes
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const activeArchetype = deriveShelterArchetype(center);
    const activeTerrain = deriveShelterTerrain(center);
    const activeLabels = getArchetypeRoomLabels(activeArchetype);
    const seed = hashCenterId(center.id + center.municipality);
    const defaultsColor = ARCHETYPE_DEFAULT_COLORS[activeArchetype];
    const roofHex = center.roofColor || defaultsColor.roof;
    const accentHex = center.accentColor || defaultsColor.accent;

    const facStr = center.facilities.toLowerCase();
    const hasFirstAid = /first aid|medical|clinic|triage|health/.test(facStr) || true;
    const hasKitchen = /kitchen|mess|food|cooking|relief/.test(facStr);
    const hasWater = /water|potable/.test(facStr) || true;
    const hasPower = /power|generator|solar/.test(facStr) || activeArchetype === 'civic-complex';
    const hasToilets = /toilet|washroom|restroom|sanitation/.test(facStr) || true;

    const capRatio = Math.max(0.86, Math.min(1.36, center.capacity / 220));
    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(320, container.clientWidth);
    const height = Math.max(280, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = (lightingGoalRef.current === 'studio' ? _studioBg : _daylightBg).clone();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.25, 190);
    camera.position.set(...CAMERA_PRESETS.cutaway.position);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 10;
    controls.maxDistance = 54;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.target.set(...CAMERA_PRESETS.cutaway.target);
    controls.update();

    const onControlStart = () => {
      targetGoalRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // Disposal tracking
    const textures: THREE.Texture[] = [];
    const materials: THREE.Material[] = [];
    const geometries: THREE.BufferGeometry[] = [];
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const trackTex = (t: THREE.CanvasTexture) => {
      t.anisotropy = isSoftwareGl ? 1 : maxAniso;
      textures.push(t);
      return t;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };

    // Procedural PBR Textures
    const wallMaps = createStuccoWallTextures();
    trackTex(wallMaps.map);
    trackTex(wallMaps.bumpMap);

    const oakMaps = createHoneyOakTextures();
    trackTex(oakMaps.map);
    trackTex(oakMaps.bumpMap);

    const tileMaps = createPorcelainTileTextures();
    trackTex(tileMaps.map);
    trackTex(tileMaps.bumpMap);

    const roofMaps = createRibbedRoofTextures();
    trackTex(roofMaps.map);
    trackTex(roofMaps.bumpMap);

    const isUrban = activeTerrain === 'urban';
    const roadMaps = createAsphaltTextures(isUrban);
    trackTex(roadMaps.map);
    trackTex(roadMaps.bumpMap);
    trackTex(roadMaps.roughnessMap);

    const sidewalkTex = trackTex(createSidewalkConcreteTexture());
    const barkTex = trackTex(createBarkTexture());
    const shadowDiscTex = trackTex(createRadialShadowTexture());
    const reliefBoxTex = trackTex(createReliefBoxTexture());
    const medicalSignTex = trackTex(createRedCrossSignTexture());
    const courtTex = trackTex(createBasketballCourtTexture(accentHex));
    const meshTex = trackTex(createSteelMeshTexture());
    const solarTex = trackTex(createSolarPanelTexture());
    const waterTex = trackTex(createWaterSurfaceTexture(activeTerrain));

    const signCanvas = document.createElement('canvas');
    signCanvas.width = 1024;
    signCanvas.height = 256;
    paintMunicipalSignCanvas(signCanvas, center.centerName, center.municipality, accentHex);
    const signTex = trackTex(new THREE.CanvasTexture(signCanvas));
    signTex.colorSpace = THREE.SRGBColorSpace;

    // Shared PBR Materials
    const groundMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isUrban ? '#64748B' : activeTerrain === 'coastal' ? '#929F7E' : '#6F8962',
        roughness: 0.94,
        metalness: 0.02,
      })
    );
    const sandMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#D6C4A1', roughness: 0.92, metalness: 0.02 })
    );
    const plinthSlateMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.72, metalness: 0.12 })
    );
    const sidewalkMat = trackMat(
      new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.86, metalness: 0.04 })
    );
    const concreteMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.82, metalness: 0.05 })
    );
    const wallMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: wallMaps.map,
        bumpMap: wallMaps.bumpMap,
        bumpScale: 0.015,
        roughness: 0.85,
        metalness: 0.02,
      })
    );
    const wallCapMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.5, metalness: 0.28 })
    );
    const honeyOakFloorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: oakMaps.map,
        bumpMap: oakMaps.bumpMap,
        bumpScale: 0.012,
        roughness: 0.45,
        metalness: 0.04,
      })
    );
    const courtFloorMat = trackMat(
      new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.48, metalness: 0.05 })
    );
    const porcelainTileFloorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tileMaps.map,
        bumpMap: tileMaps.bumpMap,
        bumpScale: 0.01,
        roughness: 0.3,
        metalness: 0.06,
      })
    );
    const tactileYellowMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.48, metalness: 0.08 })
    );
    const accentTrimMat = trackMat(
      new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.45, metalness: 0.16 })
    );
    const brushedSteelMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.28, metalness: 0.82 })
    );
    const darkAluminumMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.38, metalness: 0.65 })
    );
    const steelMeshMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: meshTex,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        roughness: 0.5,
        metalness: 0.7,
      })
    );
    const solarMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: solarTex,
        roughness: 0.18,
        metalness: 0.68,
        transparent: true,
        opacity: 1,
      })
    );
    const glassWindowMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#DBEAFE',
        roughness: 0.15,
        metalness: 0.1,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.45,
        transparent: true,
        opacity: 0.56,
        emissive: new THREE.Color('#FDE68A'),
        emissiveIntensity: 0.18,
      })
    );
    const cotBlueMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#0284C7', roughness: 0.86, metalness: 0.02 })
    );
    const cotAmberMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.84, metalness: 0.02 })
    );
    const whiteFabricMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.85, metalness: 0.02 })
    );
    const partitionMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.78, metalness: 0.04 })
    );
    const woodMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#A97142', roughness: 0.64, metalness: 0.04 })
    );
    const chalkboardMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#14532D', roughness: 0.75, metalness: 0.04 })
    );
    const waterBlueMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: waterTex,
        color: '#38BDF8',
        roughness: 0.18,
        metalness: 0.1,
        clearcoat: 0.8,
        transparent: true,
        opacity: 0.9,
      })
    );
    const tankBlueMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#0284C7', roughness: 0.35, metalness: 0.18 })
    );
    const reliefBoxMat = trackMat(
      new THREE.MeshStandardMaterial({ map: reliefBoxTex, roughness: 0.82, metalness: 0.02 })
    );
    const redMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#E11D48', roughness: 0.48, metalness: 0.1 })
    );
    const orangeBoatMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#EA580C', roughness: 0.42, metalness: 0.12 })
    );
    const screenGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#38BDF8',
        emissive: new THREE.Color('#0284C7'),
        emissiveIntensity: 0.85,
        roughness: 0.25,
      })
    );
    const lampGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FEF3C7',
        emissive: new THREE.Color('#FDE68A'),
        emissiveIntensity: 1.1,
      })
    );
    const roadMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: roadMaps.map,
        bumpMap: roadMaps.bumpMap,
        bumpScale: 0.02,
        roughnessMap: roadMaps.roughnessMap,
        roughness: 0.9,
        metalness: 0.04,
      })
    );
    const signMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color('#FFFFFF'),
        emissiveIntensity: 0.38,
        roughness: 0.35,
        metalness: 0.18,
      })
    );
    const medicalSignMat = trackMat(
      new THREE.MeshStandardMaterial({ map: medicalSignTex, roughness: 0.38, metalness: 0.08 })
    );
    const barkMat = trackMat(
      new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.92, metalness: 0.02 })
    );
    const foliageOliveMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#3B6E47', roughness: 0.84, metalness: 0.02 })
    );
    const foliageEmeraldMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#2F7D4E', roughness: 0.8, metalness: 0.02 })
    );
    const foliageSageMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#4E8C58', roughness: 0.82, metalness: 0.02 })
    );
    const shadowDiscMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowDiscTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.75,
      })
    );

    // Fade-capable roof materials
    const roofPanelMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: roofHex,
        map: roofMaps.map,
        bumpMap: roofMaps.bumpMap,
        bumpScale: 0.025,
        roughness: 0.42,
        metalness: 0.56,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 1,
      })
    );
    const roofSkylightMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#BAE6FD',
        roughness: 0.15,
        metalness: 0.1,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      })
    );
    const roofTrimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1E293B',
        roughness: 0.45,
        metalness: 0.45,
        transparent: true,
        opacity: 1,
      })
    );
    const roofAccentMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: accentHex,
        roughness: 0.42,
        metalness: 0.25,
        transparent: true,
        opacity: 1,
      })
    );
    const roofGableMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: wallMaps.map,
        bumpMap: wallMaps.bumpMap,
        bumpScale: 0.015,
        roughness: 0.85,
        metalness: 0.02,
        transparent: true,
        opacity: 1,
      })
    );
    const roofFadableMats: THREE.Material[] = [
      roofPanelMat,
      roofSkylightMat,
      roofTrimMat,
      roofAccentMat,
      roofGableMat,
      solarMat,
    ];

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const roofGroup = new THREE.Group();
    const upperCutawayGroup = new THREE.Group();
    const cutawayCapsGroup = new THREE.Group();
    rootGroup.add(roofGroup);
    rootGroup.add(upperCutawayGroup);
    rootGroup.add(cutawayCapsGroup);

    const addBox = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material = wallMat,
      opts?: { castShadow?: boolean; receiveShadow?: boolean; parent?: THREE.Object3D }
    ) => {
      const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set(x, y, z);
      m.castShadow = opts?.castShadow ?? false;
      m.receiveShadow = opts?.receiveShadow ?? true;
      (opts?.parent ?? rootGroup).add(m);
      return m;
    };

    const addCappedWall = (
      w: number,
      h: number,
      d: number,
      x: number,
      baseY: number,
      z: number,
      opts?: {
        mat?: THREE.Material;
        castShadow?: boolean;
        parent?: THREE.Object3D;
        capParent?: THREE.Object3D;
      }
    ) => {
      const parent = opts?.parent ?? rootGroup;
      const capParent = opts?.capParent ?? parent;
      const wall = addBox(w, h, d, x, baseY + h / 2, z, opts?.mat ?? wallMat, {
        castShadow: opts?.castShadow ?? true,
        receiveShadow: true,
        parent,
      });
      const cap = addBox(w + 0.03, 0.07, d + 0.03, x, baseY + h + 0.035, z, wallCapMat, {
        castShadow: false,
        receiveShadow: true,
        parent: capParent,
      });
      return { wall, cap };
    };

    // Reusable Prop Builders
    const cotFrameGeo = trackGeo(new THREE.BoxGeometry(0.88, 0.14, 1.72));
    const cotLegGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 6));
    const cotPadGeo = trackGeo(new THREE.BoxGeometry(0.82, 0.08, 1.64));
    const pillowGeo = trackGeo(new THREE.BoxGeometry(0.52, 0.08, 0.32));
    const blanketGeo = trackGeo(new THREE.BoxGeometry(0.83, 0.05, 0.74));
    let cotCounter = 0;

    const addCot = (x: number, baseY: number, z: number, rotateY = 0) => {
      const cot = new THREE.Group();
      cot.position.set(x, baseY, z);
      cot.rotation.y = rotateY;
      const base = new THREE.Mesh(cotFrameGeo, brushedSteelMat);
      base.position.y = 0.18;
      cot.add(base);
      for (const [lx, lz] of [
        [-0.37, -0.72],
        [0.37, -0.72],
        [-0.37, 0.72],
        [0.37, 0.72],
      ]) {
        const leg = new THREE.Mesh(cotLegGeo, darkAluminumMat);
        leg.position.set(lx, 0.11, lz);
        cot.add(leg);
      }
      const pad = new THREE.Mesh(cotPadGeo, cotBlueMat);
      pad.position.y = 0.26;
      cot.add(pad);
      const pillow = new THREE.Mesh(pillowGeo, whiteFabricMat);
      pillow.position.set(0, 0.33, -0.56);
      cot.add(pillow);
      const blanket = new THREE.Mesh(
        blanketGeo,
        cotCounter % 3 === 0 ? cotAmberMat : cotCounter % 2 === 0 ? accentTrimMat : whiteFabricMat
      );
      blanket.position.set(0, 0.315, 0.32);
      cot.add(blanket);
      rootGroup.add(cot);
      cotCounter++;
    };

    const addMedicalBay = (cx: number, baseY: number, cz: number, beds = 2) => {
      if (!hasFirstAid) return;
      for (let i = 0; i < beds; i++) {
        const mx = cx - 0.9 + i * 1.8;
        addBox(0.95, 0.2, 1.85, mx, baseY + 0.14, cz - 0.8, brushedSteelMat);
        addBox(1.02, 0.22, 1.94, mx, baseY + 0.34, cz - 0.8, whiteFabricMat);
        addBox(0.56, 0.1, 0.32, mx, baseY + 0.5, cz - 1.48, whiteFabricMat);
        addBox(1.03, 0.08, 0.65, mx, baseY + 0.46, cz - 0.2, redMat);
      }
      // Triage desk + glowing monitor + cabinet + Red Cross emblem
      addBox(1.85, 0.72, 0.75, cx - 0.2, baseY + 0.36, cz + 1.4, woodMat);
      addBox(0.68, 0.42, 0.04, cx - 0.2, baseY + 1.06, cz + 1.5, darkAluminumMat);
      addBox(0.62, 0.36, 0.05, cx - 0.2, baseY + 1.06, cz + 1.49, screenGlowMat);
      addBox(1.1, 1.75, 0.5, cx + 1.6, baseY + 0.88, cz - 1.2, whiteFabricMat);
      addBox(1.5, 0.72, 0.08, cx, baseY + 1.85, cz - 1.85, medicalSignMat);
    };

    const jugBodyGeo = trackGeo(new THREE.CylinderGeometry(0.17, 0.17, 0.4, 10));
    const jugNeckGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.13, 0.09, 8));
    const addReliefRacks = (cx: number, baseY: number, cz: number, rows = 2) => {
      for (let r = 0; r < rows; r++) {
        const rz = cz + r * 1.45;
        addBox(2.8, 0.05, 0.62, cx, baseY + 0.45, rz, brushedSteelMat);
        addBox(2.8, 0.05, 0.62, cx, baseY + 1.05, rz, brushedSteelMat);
        addBox(2.8, 0.05, 0.62, cx, baseY + 1.62, rz, brushedSteelMat);
        for (const rx of [cx - 1.35, cx + 1.35]) {
          addBox(0.05, 1.62, 0.05, rx, baseY + 0.81, rz - 0.28, darkAluminumMat);
          addBox(0.05, 1.62, 0.05, rx, baseY + 0.81, rz + 0.28, darkAluminumMat);
        }
        for (let b = 0; b < 3; b++) {
          const bx = cx - 0.85 + b * 0.85;
          addBox(0.52, 0.4, 0.46, bx, baseY + 0.68, rz, reliefBoxMat);
          const jugBody = new THREE.Mesh(jugBodyGeo, waterBlueMat);
          jugBody.position.set(bx, baseY + 1.28, rz);
          rootGroup.add(jugBody);
          const jugNeck = new THREE.Mesh(jugNeckGeo, waterBlueMat);
          jugNeck.position.set(bx, baseY + 1.52, rz);
          rootGroup.add(jugNeck);
        }
      }
    };

    const addSanitationBlock = (cx: number, baseY: number, cz: number, stalls = 3) => {
      if (!hasToilets) return;
      for (let c = 0; c < stalls; c++) {
        const sx = cx + c * 1.25;
        addBox(0.07, 1.4, 1.4, sx, baseY + 0.7, cz, partitionMat);
        addBox(1.18, 1.4, 0.07, sx + 0.6, baseY + 0.7, cz - 0.7, whiteFabricMat);
        addBox(0.4, 0.4, 0.45, sx + 0.6, baseY + 0.2, cz + 0.25, whiteFabricMat);
      }
      // Handwashing sink counter
      addBox(stalls * 1.1, 0.74, 0.5, cx + (stalls * 1.1) / 2, baseY + 0.37, cz - 1.8, whiteFabricMat);
      for (let s = 0; s < Math.min(3, stalls); s++) {
        addBox(0.5, 0.1, 0.35, cx + 0.55 + s * 1.0, baseY + 0.78, cz - 1.8, brushedSteelMat);
      }
    };

    const addUtilityDeck = (ux: number, baseY: number, uz: number) => {
      if (hasWater) {
        addBox(1.6, 0.14, 1.6, ux, baseY + 0.07, uz - 1.8, plinthSlateMat);
        for (const [lx, lz] of [
          [ux - 0.6, uz - 2.4],
          [ux + 0.6, uz - 2.4],
          [ux - 0.6, uz - 1.2],
          [ux + 0.6, uz - 1.2],
        ]) {
          addBox(0.1, 1.25, 0.1, lx, baseY + 0.75, lz, brushedSteelMat, { castShadow: true });
        }
        addBox(1.5, 0.1, 1.5, ux, baseY + 1.38, uz - 1.8, brushedSteelMat);
        const tank = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.68, 0.68, 1.55, 16)),
          tankBlueMat
        );
        tank.position.set(ux, baseY + 2.2, uz - 1.8);
        tank.castShadow = true;
        rootGroup.add(tank);
      }
      if (hasPower) {
        addBox(2.1, 0.14, 1.45, ux, baseY + 0.07, uz + 1.5, plinthSlateMat);
        addBox(1.65, 0.92, 0.95, ux, baseY + 0.6, uz + 1.5, tactileYellowMat, { castShadow: true });
        addBox(0.16, 0.86, 0.16, ux - 0.45, baseY + 1.36, uz + 1.5, darkAluminumMat);
        addBox(2.0, 0.06, 1.32, ux, baseY + 1.34, uz + 1.5, darkAluminumMat);
      }
    };

    const addPwdRamp = (rx: number, bottomY: number, topY: number, frontZ: number, lenZ = 3.2) => {
      const dy = Math.max(0.18, topY - bottomY);
      const angle = Math.atan2(dy, lenZ);
      const hyp = Math.sqrt(dy * dy + lenZ * lenZ);
      const midY = (bottomY + topY) / 2;

      const ramp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.5, 0.14, hyp)), concreteMat);
      ramp.position.set(rx, midY, frontZ + lenZ / 2);
      ramp.rotation.x = angle;
      ramp.receiveShadow = true;
      ramp.castShadow = true;
      rootGroup.add(ramp);

      for (const ex of [rx - 1.15, rx + 1.15]) {
        const curb = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.12, 0.05, hyp)),
          tactileYellowMat
        );
        curb.position.set(ex, midY + 0.08, frontZ + lenZ / 2);
        curb.rotation.x = angle;
        rootGroup.add(curb);

        const rail = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.06, 0.06, hyp)),
          brushedSteelMat
        );
        rail.position.set(ex, midY + 0.72, frontZ + lenZ / 2);
        rail.rotation.x = angle;
        rootGroup.add(rail);
      }
    };

    // --- REGIONAL BATANGAS SITE CONTEXT (terrain) ---
    addBox(58, 0.32, 50, 0, -0.16, 2.0, groundMat, { receiveShadow: true });

    const road = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(58, isUrban ? 6.8 : 5.4)), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.015, 12.6);
    road.receiveShadow = true;
    rootGroup.add(road);

    addBox(58, 0.14, 0.24, 0, 0.07, isUrban ? 9.2 : 9.9, concreteMat);
    addBox(58, 0.14, 0.24, 0, 0.07, isUrban ? 16.0 : 15.3, concreteMat);
    addBox(30, 0.14, 2.6, 0, 0.07, 7.9, sidewalkMat);

    // Urban zebra crosswalk + street lamps
    if (isUrban) {
      for (let zx = -3.0; zx <= 3.0; zx += 0.95) {
        addBox(0.5, 0.02, 5.4, zx, 0.025, 12.6, whiteFabricMat, { castShadow: false });
      }
      for (const lx of [-11.5, 0, 11.5]) {
        addBox(0.14, 4.4, 0.14, lx, 2.2, 8.9, darkAluminumMat, { castShadow: true });
        addBox(1.1, 0.1, 0.2, lx, 4.4, 9.4, darkAluminumMat);
        addBox(0.6, 0.06, 0.18, lx, 4.34, 9.75, lampGlowMat);
      }
    }

    // Waterfront / Lakeside / Riverfront embankment along rear boundary
    if (
      activeTerrain === 'coastal' ||
      activeTerrain === 'lakeside' ||
      activeTerrain === 'riverfront' ||
      activeArchetype === 'waterfront-elevated'
    ) {
      if (activeTerrain === 'coastal') {
        addBox(58, 0.05, 4.0, 0, 0.015, -10.4, sandMat);
      }
      // Concrete seawall / flood retaining embankment
      addBox(58, 0.55, 0.5, 0, 0.27, -9.8, concreteMat, { castShadow: true });
      const water = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(58, 12.5)), waterBlueMat);
      water.rotation.x = -Math.PI / 2;
      water.position.set(0, 0.04, -16.3);
      water.receiveShadow = true;
      rootGroup.add(water);
    }

    // --- 5 DISTINCT ARCHITECTURAL BUILDING BUILDERS ---
    const roomLightCoords: [number, number, number][] = [];

    if (activeArchetype === 'covered-court') {
      // 1. COVERED COURT: Basketball Court Floor + Steel Mesh Half-Walls + Bleachers + Barangay Stage + Health Annex + Arched Truss Roof
      const W = 18.6 * Math.min(1.18, capRatio);
      const D = 13.6;
      addBox(W + 0.8, 0.28, D + 0.8, 0, 0.14, 0, plinthSlateMat, { castShadow: true });
      addBox(W - 4.2, 0.05, D - 1.2, -1.6, 0.305, 0.3, courtFloorMat);
      addBox(4.2, 0.05, D - 1.2, W / 2 - 2.2, 0.305, 0.3, porcelainTileFloorMat);

      // Perimeter concrete half-walls with steel mesh screens
      addCappedWall(W, 1.05, 0.22, 0, 0.28, -D / 2, { castShadow: true });
      addCappedWall(0.22, 1.05, D, -W / 2, 0.28, 0, { castShadow: true });
      addCappedWall(0.22, 1.05, D, W / 2, 0.28, 0, { castShadow: true });
      addCappedWall(W * 0.36, 1.05, 0.22, -W * 0.32, 0.28, D / 2, { castShadow: true });
      addCappedWall(W * 0.36, 1.05, 0.22, W * 0.32, 0.28, D / 2, { castShadow: true });

      // Steel mesh panels above half-walls + structural I-beam steel columns
      addBox(W - 0.4, 1.7, 0.04, 0, 2.2, -D / 2, steelMeshMat);
      addBox(0.04, 1.7, D - 0.4, -W / 2, 2.2, 0, steelMeshMat);
      for (let colX = -W / 2; colX <= W / 2 + 0.05; colX += W / 4) {
        addBox(0.24, 3.25, 0.24, colX, 1.9, -D / 2, darkAluminumMat, { castShadow: true });
        addBox(0.24, 3.25, 0.24, colX, 1.9, D / 2, darkAluminumMat, { castShadow: true });
      }

      // Elevated Barangay Command Stage at rear
      addBox(6.8, 0.42, 2.6, -1.6, 0.51, -D / 2 + 1.5, woodMat, { castShadow: true });
      addBox(2.1, 0.72, 0.72, -1.6, 1.08, -D / 2 + 1.4, plinthSlateMat);
      addBox(0.7, 0.42, 0.05, -1.6, 1.68, -D / 2 + 1.35, screenGlowMat);

      // Side Bleachers (3-tier wood seating)
      for (let tier = 0; tier < 3; tier++) {
        addBox(0.55, 0.26, 8.2, -W / 2 + 0.55 + tier * 0.58, 0.42 + tier * 0.26, 0.6, woodMat);
      }

      // Folding Cots arranged neatly on the basketball court floor
      const cotCols = capRatio > 1.1 ? [-5.2, -3.5, -1.8, -0.1, 1.6] : [-4.6, -2.8, -1.0, 0.8];
      for (const cx of cotCols) {
        for (const cz of [-2.0, 0.3, 2.6]) {
          addCot(cx, 0.33, cz);
        }
      }

      // Attached Health Station Annex & Relief Staging on Right Side
      addCappedWall(0.18, 1.65, D - 1.2, W / 2 - 4.3, 0.3, 0, { mat: partitionMat });
      addMedicalBay(W / 2 - 2.3, 0.33, -3.2, 1);
      addReliefRacks(W / 2 - 2.2, 0.33, 2.2, 2);

      // Front Truss Portico + Illuminated Signboard + Accessibility Ramp
      addBox(6.4, 0.2, 2.2, 0, 3.3, D / 2 + 1.1, darkAluminumMat, { castShadow: true });
      addBox(6.0, 0.92, 0.14, 0, 3.65, D / 2 + 2.22, signMat).receiveShadow = false;
      addPwdRamp(2.6, 0.07, 0.28, D / 2 + 0.1, 2.4);
      addUtilityDeck(-W / 2 - 1.7, 0, 0);

      // Curved Steel-Truss Arched Roof + Translucent Skylights
      const segs = 9;
      const arcRadius = D * 0.58;
      for (let s = 0; s < segs; s++) {
        const a0 = -0.68 + (s / segs) * 1.36;
        const a1 = -0.68 + ((s + 1) / segs) * 1.36;
        const am = (a0 + a1) / 2;
        const pz = Math.sin(am) * arcRadius;
        const py = 3.25 + (Math.cos(am) - Math.cos(0.68)) * arcRadius * 0.9;
        const segLen = ((1.36 / segs) * arcRadius) + 0.14;
        const isSkylight = s === 3 || s === 5;
        const panel = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(W + 1.4, 0.12, segLen)),
          isSkylight ? roofSkylightMat : roofPanelMat
        );
        panel.position.set(0, py, pz);
        panel.rotation.x = am;
        panel.castShadow = true;
        roofGroup.add(panel);
      }
      // Curved Steel Arch Trusses
      for (let tx = -W / 2; tx <= W / 2 + 0.05; tx += W / 4) {
        addBox(0.18, 0.18, D + 0.6, tx, 3.3, 0, roofTrimMat, { parent: roofGroup });
      }
      addBox(W + 1.2, 0.2, 0.45, 0, 4.95, 0, roofAccentMat, { parent: roofGroup });

      roomLightCoords.push([-1.4, 3.0, -1.2], [W / 2 - 2.3, 2.8, -2.5], [W / 2 - 2.2, 2.8, 2.5]);
    } else if (activeArchetype === 'sports-coliseum') {
      // 2. SPORTS COLISEUM: Expansive Double-Bay Civic Arena + Dual Porticos + Mess Hall + Clinic + Lactation/Prayer/Admin Rooms
      const W = 22.8 * Math.min(1.2, Math.max(0.95, capRatio));
      const D = 15.2;
      addBox(W + 1.0, 0.36, D + 1.0, 0, 0.18, 0, plinthSlateMat, { castShadow: true });
      addBox(12.2, 0.06, D - 0.8, -1.4, 0.39, 0, honeyOakFloorMat);
      addBox(5.6, 0.06, D - 0.8, W / 2 - 3.0, 0.39, 0, porcelainTileFloorMat);
      addBox(4.8, 0.06, D - 0.8, -W / 2 + 2.6, 0.39, 0, porcelainTileFloorMat);

      // Perimeter Full Rear/Side Walls & Cutaway Front Wall
      addCappedWall(W, 3.35, 0.26, 0, 0.36, -D / 2);
      addCappedWall(0.26, 3.35, D, -W / 2, 0.36, 0);
      addBox(W * 0.38, 1.15, 0.26, -W * 0.31, 0.94, D / 2, wallMat, { castShadow: true });
      addBox(W * 0.38, 1.15, 0.26, W * 0.31, 0.94, D / 2, wallMat, { castShadow: true });
      addBox(0.26, 1.15, D, W / 2, 0.94, 0, wallMat, { castShadow: true });

      addBox(W * 0.38, 0.07, 0.28, -W * 0.31, 1.54, D / 2, wallCapMat, { parent: cutawayCapsGroup });
      addBox(W * 0.38, 0.07, 0.28, W * 0.31, 1.54, D / 2, wallCapMat, { parent: cutawayCapsGroup });
      addBox(0.28, 0.07, D, W / 2, 1.54, 0, wallCapMat, { parent: cutawayCapsGroup });

      addCappedWall(W * 0.38, 2.2, 0.26, -W * 0.31, 1.52, D / 2, { parent: upperCutawayGroup });
      addCappedWall(W * 0.38, 2.2, 0.26, W * 0.31, 1.52, D / 2, { parent: upperCutawayGroup });
      addCappedWall(5.6, 1.1, 0.26, 0, 2.62, D / 2, { parent: upperCutawayGroup });
      addCappedWall(0.26, 2.2, D, W / 2, 1.52, 0, { parent: upperCutawayGroup });

      // 4 Partitioned Sleeping Quadrants in Central Arena
      addCappedWall(10.8, 1.35, 0.14, -1.4, 0.39, 0, { mat: partitionMat, castShadow: false });
      addCappedWall(0.14, 1.35, 11.4, -1.4, 0.39, -0.4, { mat: partitionMat, castShadow: false });
      const arenaXs = [-5.8, -4.1, -2.5, -0.1, 1.5, 3.1];
      const arenaZs = [-5.2, -2.4, 1.8, 4.4];
      for (const cx of arenaXs) {
        for (const cz of arenaZs) {
          addCot(cx, 0.42, cz);
        }
      }

      // Dedicated Rooms: Mess Hall & Kitchen (Right-Front), Clinic & Lactation (Right-Rear), Admin & Prayer (Left)
      addCappedWall(0.18, 1.65, D - 1.2, W / 2 - 5.6, 0.39, 0, { mat: partitionMat });
      addCappedWall(5.4, 1.65, 0.18, W / 2 - 2.9, 0.39, 0.2, { mat: partitionMat });
      addCappedWall(0.18, 1.65, D - 1.2, -W / 2 + 4.8, 0.39, 0, { mat: partitionMat });
      addCappedWall(4.6, 1.65, 0.18, -W / 2 + 2.5, 0.39, 0.4, { mat: partitionMat });

      addMedicalBay(W / 2 - 2.9, 0.42, -3.5, 2);
      // Mess hall tables & serving counter (or relief racks)
      if (hasKitchen || true) {
        addBox(3.4, 0.84, 0.72, W / 2 - 2.8, 0.84, 1.5, woodMat);
        addBox(2.6, 0.72, 0.95, W / 2 - 2.9, 0.78, 4.2, woodMat);
        addBox(2.4, 0.42, 0.32, W / 2 - 2.9, 0.6, 3.3, accentTrimMat);
        addBox(2.4, 0.42, 0.32, W / 2 - 2.9, 0.6, 5.1, accentTrimMat);
      }
      addSanitationBlock(-W / 2 + 1.0, 0.42, -4.4, 3);
      // Admin Desk + Prayer Room Mats on Left-Front
      addBox(2.2, 0.76, 0.78, -W / 2 + 2.5, 0.78, 2.6, woodMat);
      addBox(0.75, 0.44, 0.05, -W / 2 + 2.5, 1.4, 2.5, screenGlowMat);
      addBox(2.4, 0.08, 1.8, -W / 2 + 2.5, 0.46, 5.1, cotBlueMat);

      // Dual Drop-Off Porticos & Grand Entrance Sign
      addBox(9.2, 0.26, 3.4, 0, 3.65, D / 2 + 1.7, concreteMat, { castShadow: true });
      addBox(9.3, 0.16, 3.5, 0, 3.84, D / 2 + 1.7, accentTrimMat);
      for (const px of [-4.2, -1.6, 1.6, 4.2]) {
        addBox(0.32, 3.5, 0.32, px, 1.75, D / 2 + 3.1, concreteMat, { castShadow: true });
      }
      addBox(7.2, 0.98, 0.14, 0, 4.35, D / 2 + 3.48, signMat).receiveShadow = false;
      addPwdRamp(4.4, 0.07, 0.36, D / 2 + 0.1, 3.0);
      addUtilityDeck(-W / 2 - 1.8, 0, 0);

      // High Ribbed-Steel Gabled Roof with Clerestory Monitor Vent
      const slopeLen = D * 0.56;
      for (const side of [-1, 1]) {
        const slope = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(W + 1.6, 0.16, slopeLen)),
          roofPanelMat
        );
        slope.position.set(0, 4.55, side * (D * 0.255));
        slope.rotation.x = side * 0.24;
        slope.castShadow = true;
        roofGroup.add(slope);
      }
      // Raised Clerestory Monitor Roof
      addBox(W - 2.4, 0.72, 2.4, 0, 5.55, 0, roofTrimMat, { parent: roofGroup });
      addBox(W - 2.0, 0.14, 3.2, 0, 6.02, 0, roofPanelMat, { parent: roofGroup });
      addBox(W - 4.0, 0.22, 0.42, 0, 6.18, 0, roofAccentMat, { parent: roofGroup });

      roomLightCoords.push([-3.5, 3.2, -1.0], [W / 2 - 2.9, 3.0, -3.5], [W / 2 - 2.9, 3.0, 3.6]);
    } else if (activeArchetype === 'school-campus') {
      // 3. SCHOOL CAMPUS: Twin-Wing Classroom Buildings + Central Courtyard with Flagpole + Breezeway
      const wingW = 6.2;
      const wingD = 13.8;
      const gap = 5.4;
      const leftX = -(gap / 2 + wingW / 2);
      const rightX = gap / 2 + wingW / 2;

      // Central Paved Courtyard + Flagpole
      addBox(gap + 1.2, 0.22, wingD, 0, 0.11, 0.2, sidewalkMat, { receiveShadow: true });
      addBox(1.4, 0.26, 1.4, 0, 0.26, 0.4, plinthSlateMat);
      addBox(0.09, 6.2, 0.09, 0, 3.4, 0.4, brushedSteelMat, { castShadow: true });
      addBox(1.15, 0.65, 0.04, 0.62, 6.0, 0.4, redMat);
      addBox(1.15, 0.32, 0.04, 0.62, 6.16, 0.4, cotBlueMat);

      // Connecting Rear Covered Breezeway + Front Sign Canopy
      addBox(gap + 0.8, 0.3, 3.4, 0, 0.15, -4.8, plinthSlateMat);
      addBox(gap + 0.8, 0.06, 3.2, 0, 0.32, -4.8, porcelainTileFloorMat);
      addBox(gap + 2.4, 0.22, 2.8, 0, 3.15, 5.4, concreteMat, { castShadow: true });
      addBox(5.8, 0.88, 0.14, 0, 3.62, 6.85, signMat).receiveShadow = false;
      addPwdRamp(1.8, 0.07, 0.28, 6.8, 2.6);

      // Twin Classroom Wings
      for (const [wx, isLeft] of [
        [leftX, true],
        [rightX, false],
      ] as [number, boolean][]) {
        addBox(wingW + 0.4, 0.3, wingD + 0.4, wx, 0.15, 0, plinthSlateMat, { castShadow: true });
        addBox(wingW - 0.4, 0.06, wingD - 0.5, wx, 0.32, 0, honeyOakFloorMat);

        // Outer wall + rear wall
        addCappedWall(0.22, 2.8, wingD, isLeft ? wx - wingW / 2 : wx + wingW / 2, 0.3, 0);
        addCappedWall(wingW, 2.8, 0.22, wx, 0.3, -wingD / 2);

        // Cutaway Courtyard-facing & front walls
        const innerWallX = isLeft ? wx + wingW / 2 : wx - wingW / 2;
        addBox(0.22, 1.05, wingD, innerWallX, 0.84, 0, wallMat, { castShadow: true });
        addBox(wingW, 1.05, 0.22, wx, 0.84, wingD / 2, wallMat, { castShadow: true });
        addBox(0.24, 0.07, wingD, innerWallX, 1.4, 0, wallCapMat, { parent: cutawayCapsGroup });
        addBox(wingW, 0.07, 0.24, wx, 1.4, wingD / 2, wallCapMat, { parent: cutawayCapsGroup });

        addCappedWall(0.22, 1.75, wingD, innerWallX, 1.38, 0, { parent: upperCutawayGroup });
        addCappedWall(wingW, 1.75, 0.22, wx, 1.38, wingD / 2, { parent: upperCutawayGroup });

        // Louvered Classroom Windows along outer wall
        for (const wz of [-4.2, 0, 4.2]) {
          const outX = isLeft ? wx - wingW / 2 : wx + wingW / 2;
          addBox(0.26, 1.1, 2.4, outX, 2.0, wz, darkAluminumMat);
          addBox(0.1, 0.92, 2.15, outX, 2.0, wz, glassWindowMat);
        }

        // Classroom partition walls (3 classrooms per wing) + green chalkboards!
        for (const pz of [-2.2, 2.2]) {
          addCappedWall(wingW - 0.6, 1.5, 0.16, wx, 0.34, pz, { mat: partitionMat, castShadow: false });
          addBox(2.8, 0.85, 0.06, wx, 1.25, pz + 0.12, chalkboardMat);
        }

        // Cots inside classroom bays
        for (const cz of [-4.5, -0.2, 4.2]) {
          addCot(wx - 1.3, 0.35, cz);
          addCot(wx + 1.3, 0.35, cz);
        }

        // Twin Pitched Classroom Roofs
        for (const side of [-1, 1]) {
          const roof = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(wingW * 0.62, 0.14, wingD + 1.2)),
            roofPanelMat
          );
          roof.position.set(wx + side * (wingW * 0.26), 3.72, 0);
          roof.rotation.z = -side * 0.28;
          roof.castShadow = true;
          roofGroup.add(roof);
        }
        addBox(0.32, 0.2, wingD + 1.0, wx, 4.35, 0, roofAccentMat, { parent: roofGroup });
      }

      // Breezeway Medical & Relief Hub
      addMedicalBay(0, 0.35, -4.6, 1);
      addReliefRacks(0, 0.35, -1.8, 1);
      addUtilityDeck(leftX - wingW / 2 - 1.6, 0, 0);

      roomLightCoords.push([leftX, 2.7, 0], [rightX, 2.7, 0], [0, 2.7, -4.5]);
    } else if (activeArchetype === 'waterfront-elevated') {
      // 4. WATERFRONT ELEVATED: Raised Concrete Flood-Plinth (1.1m) + Wide Flood Stairs + Switchback Ramp + Rescue Boat Bay
      const W = 18.4 * Math.min(1.18, capRatio);
      const D = 12.2;
      const deckY = 1.12;

      // Concrete Flood Piers + Raised Deck Slab
      for (let px = -W / 2 + 0.8; px <= W / 2 - 0.7; px += 4.2) {
        for (let pz = -D / 2 + 0.8; pz <= D / 2 - 0.7; pz += 5.0) {
          addBox(0.55, deckY, 0.55, px, deckY / 2, pz, concreteMat, { castShadow: true });
        }
      }
      addBox(W + 0.8, 0.28, D + 0.8, 0, deckY - 0.1, 0, plinthSlateMat, { castShadow: true });
      addBox(W * 0.58, 0.06, D - 0.8, -W * 0.18, deckY + 0.07, 0, honeyOakFloorMat);
      addBox(W * 0.36, 0.06, D - 0.8, W * 0.3, deckY + 0.07, 0, porcelainTileFloorMat);

      // Perimeter Flood-Resilient Concrete Walls
      addCappedWall(W, 2.75, 0.24, 0, deckY + 0.04, -D / 2);
      addCappedWall(0.24, 2.75, D, -W / 2, deckY + 0.04, 0);
      addBox(W * 0.36, 1.05, 0.24, -W * 0.32, deckY + 0.58, D / 2, wallMat, { castShadow: true });
      addBox(W * 0.36, 1.05, 0.24, W * 0.32, deckY + 0.58, D / 2, wallMat, { castShadow: true });
      addBox(0.24, 1.05, D, W / 2, deckY + 0.58, 0, wallMat, { castShadow: true });

      addBox(W * 0.36, 0.07, 0.26, -W * 0.32, deckY + 1.14, D / 2, wallCapMat, { parent: cutawayCapsGroup });
      addBox(W * 0.36, 0.07, 0.26, W * 0.32, deckY + 1.14, D / 2, wallCapMat, { parent: cutawayCapsGroup });
      addBox(0.26, 0.07, D, W / 2, deckY + 1.14, 0, wallCapMat, { parent: cutawayCapsGroup });

      addCappedWall(W * 0.36, 1.7, 0.24, -W * 0.32, deckY + 1.1, D / 2, { parent: upperCutawayGroup });
      addCappedWall(W * 0.36, 1.7, 0.24, W * 0.32, deckY + 1.1, D / 2, { parent: upperCutawayGroup });
      addCappedWall(4.2, 0.72, 0.24, 0, deckY + 2.08, D / 2, { parent: upperCutawayGroup });
      addCappedWall(0.24, 1.7, D, W / 2, deckY + 1.1, 0, { parent: upperCutawayGroup });

      // Wide Concrete Flood Stairs + Extended Accessibility Ramp
      for (let st = 0; st < 5; st++) {
        addBox(3.4, 0.22, 0.45, -1.6, 0.11 + st * 0.21, D / 2 + 2.1 - st * 0.44, concreteMat, {
          castShadow: true,
        });
      }
      addPwdRamp(2.5, 0.08, deckY + 0.04, D / 2 + 0.1, 4.2);

      // Front Portico & Signboard
      addBox(6.8, 0.22, 3.0, 0, deckY + 2.9, D / 2 + 1.5, concreteMat, { castShadow: true });
      addBox(6.2, 0.9, 0.14, 0, deckY + 3.45, D / 2 + 3.02, signMat).receiveShadow = false;

      // Elevated Cots, Medical Bay, Relief Racks & Sanitation
      for (const cx of [-7.0, -5.2, -3.4, -1.6]) {
        for (const cz of [-4.2, -1.6, 1.2]) {
          addCot(cx, deckY + 0.1, cz);
        }
      }
      addCappedWall(0.18, 1.45, D - 1.2, W * 0.12, deckY + 0.08, 0, { mat: partitionMat });
      addMedicalBay(W * 0.3, deckY + 0.1, -3.0, 2);
      addReliefRacks(W * 0.3, deckY + 0.1, 2.2, 2);
      addSanitationBlock(-7.6, deckY + 0.1, 4.4, 2);

      // Rescue Boat Staging Bay on Front-Right Ground Pad
      addBox(3.8, 0.14, 5.2, W / 2 + 2.4, 0.07, 2.4, plinthSlateMat);
      addBox(1.6, 0.45, 3.6, W / 2 + 2.4, 0.5, 2.4, orangeBoatMat, { castShadow: true });
      addBox(1.2, 0.25, 2.4, W / 2 + 2.4, 0.78, 2.4, whiteFabricMat);
      // Elevated Water Tank & Generator on Left Raised Platform
      addBox(3.4, deckY, 6.2, -W / 2 - 2.0, deckY / 2, 0, concreteMat, { castShadow: true });
      addUtilityDeck(-W / 2 - 2.0, deckY, 0);

      // Hurricane-Strapped Pitched Roof
      for (const side of [-1, 1]) {
        const slope = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(W + 1.4, 0.15, D * 0.58)),
          roofPanelMat
        );
        slope.position.set(0, deckY + 3.65, side * (D * 0.26));
        slope.rotation.x = side * 0.26;
        slope.castShadow = true;
        roofGroup.add(slope);
      }
      addBox(W - 2.0, 0.22, 0.42, 0, deckY + 4.55, 0, roofAccentMat, { parent: roofGroup });

      roomLightCoords.push([-4.0, deckY + 2.4, -1.8], [W * 0.3, deckY + 2.4, -2.0]);
    } else {
      // 5. CIVIC COMPLEX (Default): Dedicated L-Shaped Complex + Rooftop Solar Array + Ambulance Portico + Red-Cross Triage Wing
      const mainW = 14.0 * Math.min(1.2, capRatio);
      const mainD = 12.2;
      const wingW = 7.4;
      const wingD = 7.6;

      // L-Shaped Foundation Plinth
      addBox(mainW + 0.4, 0.32, mainD + 0.4, -2.4, 0.16, 0, plinthSlateMat, { castShadow: true });
      addBox(wingW + 0.4, 0.32, wingD + 0.4, mainW / 2 - 2.4 + wingW / 2, 0.16, -2.3, plinthSlateMat, {
        castShadow: true,
      });

      // Zoned Floors
      addBox(mainW - 0.6, 0.06, 7.2, -2.4, 0.35, -2.2, honeyOakFloorMat);
      addBox(mainW - 5.2, 0.06, 4.4, -0.2, 0.35, 3.6, honeyOakFloorMat);
      addBox(5.2, 0.06, 4.4, -6.5, 0.35, 3.6, porcelainTileFloorMat);
      addBox(wingW - 0.5, 0.06, wingD - 0.5, mainW / 2 - 2.4 + wingW / 2, 0.35, -2.3, porcelainTileFloorMat);

      // Rear & Left Full Walls
      addCappedWall(mainW + wingW, 2.85, 0.24, wingW / 2 - 2.4, 0.32, -mainD / 2);
      addCappedWall(0.24, 2.85, mainD, -2.4 - mainW / 2, 0.32, 0);

      // Recessed Windows + Sun Louvers
      for (const wx of [-6.8, -2.8, 1.2, 6.2]) {
        addBox(2.2, 1.1, 0.28, wx, 2.1, -mainD / 2, darkAluminumMat);
        addBox(1.96, 0.9, 0.1, wx, 2.1, -mainD / 2, glassWindowMat);
      }

      // Half-Height Cutaway Front & Wing Walls
      const rightEdgeX = mainW / 2 - 2.4 + wingW;
      const midWingZ = -2.3 + wingD / 2;
      addBox(5.2, 1.1, 0.24, -6.7, 0.87, mainD / 2, wallMat, { castShadow: true });
      addBox(4.2, 1.1, 0.24, 2.3, 0.87, mainD / 2, wallMat, { castShadow: true });
      addBox(0.24, 1.1, 4.6, mainW / 2 - 2.4, 0.87, 3.8, wallMat, { castShadow: true });
      addBox(wingW, 1.1, 0.24, mainW / 2 - 2.4 + wingW / 2, 0.87, midWingZ, wallMat, {
        castShadow: true,
      });
      addBox(0.24, 1.1, wingD, rightEdgeX, 0.87, -2.3, wallMat, { castShadow: true });

      addBox(5.2, 0.07, 0.28, -6.7, 1.455, mainD / 2, wallCapMat, { parent: cutawayCapsGroup });
      addBox(4.2, 0.07, 0.28, 2.3, 1.455, mainD / 2, wallCapMat, { parent: cutawayCapsGroup });
      addBox(0.28, 0.07, 4.6, mainW / 2 - 2.4, 1.455, 3.8, wallCapMat, { parent: cutawayCapsGroup });
      addBox(wingW, 0.07, 0.28, mainW / 2 - 2.4 + wingW / 2, 1.455, midWingZ, wallCapMat, {
        parent: cutawayCapsGroup,
      });
      addBox(0.28, 0.07, wingD, rightEdgeX, 1.455, -2.3, wallCapMat, { parent: cutawayCapsGroup });

      addCappedWall(5.2, 1.75, 0.24, -6.7, 1.42, mainD / 2, { parent: upperCutawayGroup });
      addCappedWall(4.2, 1.75, 0.24, 2.3, 1.42, mainD / 2, { parent: upperCutawayGroup });
      addCappedWall(3.8, 0.72, 0.24, -2.2, 2.45, mainD / 2, { parent: upperCutawayGroup });
      addCappedWall(0.24, 1.75, 4.6, mainW / 2 - 2.4, 1.42, 3.8, { parent: upperCutawayGroup });
      addCappedWall(wingW, 1.75, 0.24, mainW / 2 - 2.4 + wingW / 2, 1.42, midWingZ, {
        parent: upperCutawayGroup,
      });
      addCappedWall(0.24, 1.75, wingD, rightEdgeX, 1.42, -2.3, { parent: upperCutawayGroup });

      // Ambulance Drop-Off Portico + PWD Tactile Ramp + Illuminated Signboard
      addBox(6.6, 0.22, 3.3, -2.2, 3.14, mainD / 2 + 1.6, concreteMat, { castShadow: true });
      addBox(6.7, 0.16, 3.4, -2.2, 3.3, mainD / 2 + 1.6, accentTrimMat);
      for (const px of [-5.1, 0.7]) {
        addBox(0.32, 3.05, 0.32, px, 1.54, mainD / 2 + 2.95, concreteMat, { castShadow: true });
      }
      addBox(6.1, 0.92, 0.14, -2.2, 3.74, mainD / 2 + 3.3, signMat).receiveShadow = false;
      addPwdRamp(1.6, 0.07, 0.32, mainD / 2 + 0.1, 3.0);

      // Interior Zones: Cots, Triage Wing, Relief & Intake, Sanitation, Utility Deck
      for (const cx of [-7.6, -5.8, -4.0, -2.2, -0.4]) {
        for (const cz of [-4.4, -2.0, 0.3]) {
          if (cz > 0 && cx < -4.5) continue;
          addCot(cx, 0.38, cz);
        }
      }
      addMedicalBay(mainW / 2 - 2.4 + wingW / 2, 0.38, -2.8, 2);
      addReliefRacks(2.2, 0.38, 2.8, 2);
      addSanitationBlock(-8.2, 0.38, 4.4, 3);
      addUtilityDeck(-2.4 - mainW / 2 - 1.7, 0, 0);

      // L-Shaped Hipped/Pitched Roof + Rooftop Solar Array
      for (const side of [-1, 1]) {
        const mainSlope = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(mainW + 1.2, 0.14, mainD * 0.58)),
          roofPanelMat
        );
        mainSlope.position.set(-2.4, 3.92, side * (mainD * 0.26));
        mainSlope.rotation.x = side * 0.26;
        mainSlope.castShadow = true;
        roofGroup.add(mainSlope);
      }
      addBox(mainW - 1.4, 0.2, 0.36, -2.4, 4.86, 0, roofAccentMat, { parent: roofGroup });

      // Triage Wing Perpendicular Roof
      for (const side of [-1, 1]) {
        const wingSlope = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(wingW + 1.2, 0.14, wingD * 0.58)),
          roofPanelMat
        );
        wingSlope.position.set(mainW / 2 - 2.4 + wingW / 2, 3.84, -2.3 + side * (wingD * 0.26));
        wingSlope.rotation.x = side * 0.25;
        wingSlope.castShadow = true;
        roofGroup.add(wingSlope);
      }

      // Photovoltaic Rooftop Solar Array on Front Roof Slope
      if (hasPower) {
        for (let sp = 0; sp < 4; sp++) {
          const panel = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(2.3, 0.08, 1.85)),
            solarMat
          );
          panel.position.set(-6.0 + sp * 2.55, 4.18, 2.75);
          panel.rotation.x = 0.26;
          roofGroup.add(panel);
        }
      }

      roomLightCoords.push([-4.4, 2.75, -2.1], [mainW / 2 - 2.4 + wingW / 2, 2.75, -2.6], [2.2, 2.75, 2.8]);
    }

    // --- LAYERED ORGANIC MULTI-CLUSTER TREES + PERIMETER SHRUBS ---
    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.26, 2.25, 10));
    const clusterGeos = [
      trackGeo(new THREE.IcosahedronGeometry(1.05, 1)),
      trackGeo(new THREE.IcosahedronGeometry(0.84, 1)),
      trackGeo(new THREE.IcosahedronGeometry(0.76, 1)),
    ];
    const shadowPlaneGeo = trackGeo(new THREE.PlaneGeometry(4.2, 4.2));

    const jitterX = ((seed % 7) - 3) * 0.25;
    const treeCoords: [number, number, number][] = isUrban
      ? [
          [-15.2, 6.2, 0.96],
          [15.2, 6.2, 0.96],
          [-15.6, -4.5, 1.02],
          [15.6, -4.5, 1.0],
        ]
      : [
          [-15.0 + jitterX, -5.4, 1.05],
          [-15.2, 4.8, 0.95],
          [14.8 - jitterX, -5.2, 1.02],
          [15.0, 4.8, 1.08],
          [12.2, 8.2, 0.92],
          [-12.4, 8.2, 0.98],
        ];

    treeCoords.forEach(([tx, tz, scl], idx) => {
      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);
      tree.scale.setScalar(scl);

      const disc = new THREE.Mesh(shadowPlaneGeo, shadowDiscMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.02;
      tree.add(disc);

      const trunk = new THREE.Mesh(trunkGeo, barkMat);
      trunk.position.y = 1.12;
      trunk.castShadow = true;
      tree.add(trunk);

      const clusterSpecs: [number, number, number, number, number, THREE.Material][] = [
        [0, 2.55, 0, 1.15, 0.9, foliageOliveMat],
        [0.62, 2.35, 0.42, 0.95, 0.82, foliageEmeraldMat],
        [-0.58, 2.42, -0.38, 1.0, 0.85, foliageSageMat],
        [0.12, 3.25, -0.08, 0.85, 0.92, foliageSageMat],
      ];
      clusterSpecs.forEach(([cx, cy, cz, sx, sy, mat], cIdx) => {
        const mesh = new THREE.Mesh(clusterGeos[cIdx % clusterGeos.length], mat);
        mesh.position.set(cx, cy, cz);
        mesh.scale.set(sx, sy, sx * 0.92);
        mesh.rotation.set(idx * 0.4 + cIdx, idx * 0.7, cIdx * 0.3);
        mesh.castShadow = true;
        tree.add(mesh);
      });
      rootGroup.add(tree);
    });

    // Apply initial Roof Open / Closed state
    const initRoofOpen = targetGoalRef.current.roofOpen;
    roofGroup.position.y = initRoofOpen ? 7.6 : 0;
    roofGroup.visible = !initRoofOpen;
    upperCutawayGroup.visible = !initRoofOpen;
    cutawayCapsGroup.visible = initRoofOpen;
    const initOpacity = initRoofOpen ? 0 : 1;
    roofFadableMats.forEach((m) => {
      if ('opacity' in m) (m as THREE.MeshStandardMaterial).opacity = initOpacity;
    });

    // --- PERMANENT ARCHITECTURAL LIGHTING RIG (Zero Dark Frames) ---
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.88);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6e5, 1.6);
    keyLight.position.set(18, 26, 16);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(isSoftwareGl ? 1024 : 2048, isSoftwareGl ? 1024 : 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 70;
    keyLight.shadow.camera.left = -24;
    keyLight.shadow.camera.right = 24;
    keyLight.shadow.camera.top = 22;
    keyLight.shadow.camera.bottom = -22;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.radius = 2.5;
    scene.add(keyLight);

    const interiorLights: THREE.PointLight[] = [];
    roomLightCoords.forEach(([lx, ly, lz]) => {
      const pt = new THREE.PointLight(0xfde68a, 1.2, 18, 1.5);
      pt.position.set(lx, ly, lz);
      scene.add(pt);
      interiorLights.push(pt);
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const updateLabelPositionsDirect = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (!w || !h) return;
      const shouldShow = showLabelsRef.current && isInteriorModeRef.current;

      for (let i = 0; i < activeLabels.length; i++) {
        const spec = activeLabels[i];
        const el = labelRefs.current[spec.id];
        if (!el) continue;

        if (!shouldShow) {
          el.style.opacity = '0';
          continue;
        }

        _projVec.copy(spec.worldPos).project(camera);
        const inFront = _projVec.z >= -1 && _projVec.z <= 1;
        if (!inFront) {
          el.style.opacity = '0';
          continue;
        }

        const px = Math.round(((_projVec.x + 1) * 0.5) * w);
        const py = Math.round(((-_projVec.y + 1) * 0.5) * h);
        el.style.opacity = '1';
        el.style.transform = `translate3d(${px}px, ${py}px, 0) translate(-50%, -100%)`;
      }
    };
    updateLabelsRef.current = updateLabelPositionsDirect;

    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) return;
            const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (status === gl.UNSIGNALED) {
              timerId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              timerId = window.setTimeout(cb, 80);
            }
          };
          timerId = window.setTimeout(poll, 5);
          return;
        }
      } catch {
        // fallback below
      }
      timerId = window.setTimeout(cb, 80);
    };

    const tick = (now: number) => {
      rafId = 0;
      renderDirty = false;
      if (disposed) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      let needsMoreFrames = false;

      const isStudio = lightingGoalRef.current === 'studio';
      const targetBg = isStudio ? _studioBg : _daylightBg;
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(targetBg, Math.min(1, dt * 8));
        const bgDiff =
          Math.abs(scene.background.r - targetBg.r) +
          Math.abs(scene.background.g - targetBg.g) +
          Math.abs(scene.background.b - targetBg.b);
        if (bgDiff > 0.01) {
          needsMoreFrames = true;
        } else {
          scene.background.copy(targetBg);
        }
      }

      const targetKey = isStudio ? 1.45 : 1.85;
      const targetHemi = isStudio ? 0.85 : 1.05;
      const targetPt = isStudio ? 1.65 : 0.95;
      if (
        Math.abs(keyLight.intensity - targetKey) > 0.02 ||
        Math.abs(hemiLight.intensity - targetHemi) > 0.02
      ) {
        keyLight.intensity = THREE.MathUtils.damp(keyLight.intensity, targetKey, 8, dt);
        hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, targetHemi, 8, dt);
        interiorLights.forEach((pt) => {
          pt.intensity = THREE.MathUtils.damp(pt.intensity, targetPt, 8, dt);
        });
        needsMoreFrames = true;
      } else {
        keyLight.intensity = targetKey;
        hemiLight.intensity = targetHemi;
        interiorLights.forEach((pt) => {
          pt.intensity = targetPt;
        });
      }

      // Smooth Roof Lift + Fade Transition
      const goal = targetGoalRef.current;
      const targetRoofY = goal.roofOpen ? 7.6 : 0;
      const targetRoofOpacity = goal.roofOpen ? 0 : 1;
      const currentOpacity = roofPanelMat.opacity;

      if (
        Math.abs(roofGroup.position.y - targetRoofY) > 0.04 ||
        Math.abs(currentOpacity - targetRoofOpacity) > 0.02
      ) {
        roofGroup.visible = true;
        roofGroup.position.y = THREE.MathUtils.damp(roofGroup.position.y, targetRoofY, 7.5, dt);
        const nextOpacity = THREE.MathUtils.damp(currentOpacity, targetRoofOpacity, 8.5, dt);
        roofFadableMats.forEach((m) => {
          if ('opacity' in m) {
            (m as THREE.MeshStandardMaterial).opacity =
              m === roofSkylightMat ? nextOpacity * 0.72 : nextOpacity;
          }
        });
        needsMoreFrames = true;
      } else {
        roofGroup.position.y = targetRoofY;
        roofFadableMats.forEach((m) => {
          if ('opacity' in m) {
            (m as THREE.MeshStandardMaterial).opacity =
              m === roofSkylightMat ? targetRoofOpacity * 0.72 : targetRoofOpacity;
          }
        });
        roofGroup.visible = !goal.roofOpen;
      }
      upperCutawayGroup.visible = !goal.roofOpen;
      cutawayCapsGroup.visible = goal.roofOpen;

      if (goal.active) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos.x, 7.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos.y, 7.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos.z, 7.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, goal.target.x, 7.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, goal.target.y, 7.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, goal.target.z, 7.5, dt);

        if (
          camera.position.distanceTo(goal.pos) < 0.06 &&
          controls.target.distanceTo(goal.target) < 0.06
        ) {
          camera.position.copy(goal.pos);
          controls.target.copy(goal.target);
          goal.active = false;
        } else {
          needsMoreFrames = true;
        }
      }

      const controlsChanged = controls.update();
      if (controlsChanged) needsMoreFrames = true;

      renderer.render(scene, camera);
      updateLabelPositionsDirect();

      const done = () => {
        renderBusy = false;
        if (!disposed && (needsMoreFrames || renderDirty)) {
          requestRender();
        }
      };

      if (isSoftwareGl) {
        afterDraw(done);
      } else {
        done();
      }
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    };
    requestRenderRef.current = requestRender;

    const onControlsChange = () => requestRender();
    controls.addEventListener('change', onControlsChange);

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !container) return;
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(280, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    requestRender();

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (timerId) clearTimeout(timerId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlsChange);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // Rebuild full 3D architectural model whenever the selected evacuation center changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center.id]);

  return (
    <div className="relative h-[340px] lg:h-[520px] w-full rounded-xl overflow-hidden border border-[#CBD5E1] dark:border-slate-700 bg-[#0B1220] select-none touch-none">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing touch-none" />

      {contextLost && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0B1220]/95 text-white text-xs font-semibold">
          Restoring 3D architectural viewport...
        </div>
      )}

      {/* Top-Left Architectural HUD Badge */}
      <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
        <div className="px-3 py-1.5 rounded-lg bg-[#0B1220]/95 border border-slate-700 text-white shadow-md">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#F59E0B]">
            <Compass className="w-3.5 h-3.5" />
            <span>{ARCHETYPE_LABELS[archetype]}</span>
          </div>
          <div className="text-[10px] text-slate-300 mt-0.5">
            {TERRAIN_LABELS[terrain]} · {CAMERA_PRESETS[preset].label} ·{' '}
            {lightingMode === 'studio' ? 'Studio Mode' : 'Daylight Mode'}
          </div>
        </div>
      </div>

      {/* Dynamic Archetype Room Pills */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {roomLabels.map((lbl) => (
          <div
            key={lbl.id}
            ref={(el) => {
              labelRefs.current[lbl.id] = el;
            }}
            style={{
              opacity: 0,
              willChange: 'transform, opacity',
            }}
            className="pointer-events-none absolute top-0 left-0 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0B1220]/90 border border-slate-600/80 text-white shadow-md whitespace-nowrap"
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${lbl.swatchClass}`} />
            <span className="text-[11px] font-semibold leading-none">{lbl.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const EvacuationCenter3DModal: React.FC<EvacuationCenter3DModalProps> = ({
  center,
  onClose,
  isPublicView = false,
  onManageEvacuees,
}) => {
  const { state } = useResilink();
  const [preset, setPreset] = useState<CameraPresetId>('cutaway');
  const [lightingMode, setLightingMode] = useState<LightingMode>('studio');
  const [showLabels, setShowLabels] = useState(true);
  const [resetToken, setResetToken] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (center) {
      setPreset('cutaway');
      setLightingMode('studio');
      setShowLabels(true);
      setLightboxIdx(null);
      setFailedImages({});
    }
  }, [center?.id]);

  const archetype = center ? deriveShelterArchetype(center) : 'civic-complex';
  const terrain = center ? deriveShelterTerrain(center) : 'inland';
  const facilityPhotos = useMemo(
    () => (center ? getArchetypePhotos(center, archetype) : []),
    [center, archetype]
  );

  useEffect(() => {
    if (!center) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxIdx !== null) setLightboxIdx(null);
        else onClose();
      } else if (lightboxIdx !== null && e.key === 'ArrowRight') {
        setLightboxIdx((i) => (i === null ? null : (i + 1) % facilityPhotos.length));
      } else if (lightboxIdx !== null && e.key === 'ArrowLeft') {
        setLightboxIdx((i) =>
          i === null ? null : (i - 1 + facilityPhotos.length) % facilityPhotos.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [center, lightboxIdx, facilityPhotos.length, onClose]);

  if (!center) return null;

  const liveCheckedInCount = state.evacuees.filter(
    (e) => e.evacuationCenterId === center.id && e.status === 'Checked in'
  ).length;
  const checkedIn = Math.max(liveCheckedInCount, center.checkedIn);
  const availableSpaces = Math.max(0, center.capacity - checkedIn);
  const occupancyPct = Math.min(
    100,
    Math.round((checkedIn / Math.max(1, center.capacity)) * 100)
  );
  const facilityBadges = center.facilities
    .split(',')
    .map((f) => f.trim())
    .filter(Boolean);

  const isInteriorPreset = preset === 'cutaway' || preset === 'inside';
  const activePhoto = lightboxIdx !== null ? facilityPhotos[lightboxIdx] : null;

  const modalTree = (
    <>
      <div
        className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-[2px] font-sans antialiased text-slate-900 dark:text-slate-100"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-[calc(100vw-1.5rem)] max-w-5xl max-h-[90dvh] flex flex-col rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="shrink-0 flex items-start justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#CBD5E1] dark:border-slate-700 bg-white/80 dark:bg-slate-900/70">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-amber-900 dark:text-[#F59E0B] text-[10px] font-bold uppercase tracking-wider">
                  <Building2 className="w-3 h-3" />
                  3D &amp; Interior Inspector
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 border border-[#CBD5E1] dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold">
                  {ARCHETYPE_LABELS[archetype]}
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-sky-500/10 border border-sky-500/30 text-sky-800 dark:text-sky-300 text-[10px] font-semibold">
                  {TERRAIN_LABELS[terrain]}
                </span>
                <AlertBadge level={center.status} />
                {center.verifiedByStaff && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Staff Verified
                  </span>
                )}
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-slate-100 mt-1 truncate">
                {center.centerName}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5 truncate">
                <MapPin className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                <span>
                  {center.municipality} · {center.address}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close 3D viewer"
              className="tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-5 space-y-4">
            <EvacuationCenter3DViewport
              center={center}
              preset={preset}
              lightingMode={lightingMode}
              showLabels={showLabels}
              resetToken={resetToken}
            />

            {/* Compact Control Bar */}
            <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#0B1220] px-3 sm:px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="hidden sm:inline-block text-[11px] font-mono text-slate-300 px-2 py-1 rounded bg-slate-900 border border-slate-700 mr-1 whitespace-nowrap">
                  Drag 360° • Scroll zoom
                </span>
                {(
                  [
                    ['cutaway', 'Cutaway Floor Plan'],
                    ['exterior', 'Exterior 360°'],
                    ['inside', 'Inside Hall'],
                    ['entrance', 'Entrance Ramp'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPreset(id)}
                    className={`tactile min-h-[44px] sm:min-h-[32px] whitespace-nowrap shrink-0 px-2.5 py-1.5 text-[11px] font-bold rounded-lg border transition-colors ${
                      preset === id
                        ? 'bg-[#F59E0B] text-[#0B1220] border-[#F59E0B]'
                        : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-[#F59E0B]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setLightingMode((m) => (m === 'studio' ? 'daylight' : 'studio'))
                  }
                  aria-pressed={lightingMode === 'daylight'}
                  className={`tactile min-h-[44px] sm:min-h-[32px] whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold rounded-lg border transition-colors ${
                    lightingMode === 'daylight'
                      ? 'bg-sky-500 text-[#0B1220] border-sky-400'
                      : 'bg-slate-900 text-slate-100 border-slate-700 hover:border-[#F59E0B]'
                  }`}
                >
                  {lightingMode === 'studio' ? (
                    <Moon className="w-3.5 h-3.5 text-[#F59E0B]" />
                  ) : (
                    <Sun className="w-3.5 h-3.5 text-[#0B1220]" />
                  )}
                  <span>
                    {lightingMode === 'studio' ? 'Studio / Daylight' : 'Daylight / Studio'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowLabels((s) => !s)}
                  aria-pressed={showLabels}
                  title={
                    isInteriorPreset
                      ? 'Toggle interior room labels'
                      : 'Room labels appear automatically in Cutaway Floor Plan & Inside Hall'
                  }
                  className={`tactile min-h-[44px] sm:min-h-[32px] whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold rounded-lg border transition-colors ${
                    showLabels && isInteriorPreset
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/60 hover:border-emerald-400'
                      : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-[#F59E0B]'
                  }`}
                >
                  {showLabels ? (
                    <Eye className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span>Labels</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreset('cutaway');
                    setResetToken((t) => t + 1);
                  }}
                  className="tactile min-h-[44px] sm:min-h-[32px] whitespace-nowrap shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg bg-slate-900 text-slate-100 border border-slate-700 hover:border-[#F59E0B]"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#F59E0B]" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Facility & Interior Photos Strip */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-slate-100">
                  <Camera className="w-4 h-4 text-[#F59E0B]" />
                  <span>Facility &amp; Interior Photos ({ARCHETYPE_LABELS[archetype]})</span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tap any photo to inspect full resolution
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {facilityPhotos.map((photo, idx) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setLightboxIdx(idx)}
                    className="tactile group text-left rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/70 overflow-hidden hover:border-[#F59E0B]"
                  >
                    <div className="relative h-28 bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      {!failedImages[photo.id] ? (
                        <img
                          src={photo.src}
                          alt={photo.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [photo.id]: true }))
                          }
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 p-2 text-center">
                          <Building2 className="w-6 h-6 mb-1 text-[#F59E0B]" />
                          <span className="text-[10px] font-semibold">{photo.title}</span>
                        </div>
                      )}
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#0B1220]/90 text-[#F59E0B] text-[9px] font-bold">
                        {photo.tag}
                      </span>
                      <span className="absolute bottom-2 right-2 p-1 rounded bg-[#0B1220]/85 text-white opacity-85 group-hover:opacity-100">
                        <Maximize2 className="w-3 h-3" />
                      </span>
                    </div>
                    <div className="p-2.5">
                      <div className="text-[11px] font-bold text-[#0F172A] dark:text-slate-100 line-clamp-1">
                        {photo.title}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                        {photo.caption}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live Operational Telemetry Footer */}
          <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-[#CBD5E1] dark:border-slate-700 bg-white/90 dark:bg-slate-900/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 min-w-0 flex-1">
              <div className="min-w-[180px] flex-1 sm:flex-initial space-y-1">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-bold text-[#0F172A] dark:text-slate-100 inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#F59E0B]" />
                    <span className="font-mono tabular-nums">
                      {checkedIn} / {center.capacity}
                    </span>{' '}
                    checked in
                  </span>
                  <span
                    className={`font-mono text-[11px] font-bold tabular-nums ${
                      center.status === 'Closed'
                        ? 'text-[#E11D48]'
                        : availableSpaces > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-[#D97706]'
                    }`}
                  >
                    {availableSpaces} spaces left
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      center.status === 'Closed'
                        ? 'bg-[#E11D48]'
                        : occupancyPct >= 85
                        ? 'bg-[#F59E0B]'
                        : 'bg-emerald-600'
                    }`}
                    style={{ width: `${occupancyPct}%` }}
                  />
                </div>
              </div>

              <div className="hidden sm:flex flex-wrap items-center gap-1.5">
                {facilityBadges.map((fac) => (
                  <span
                    key={fac}
                    className="px-2 py-0.5 text-[10px] font-semibold rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    {fac}
                  </span>
                ))}
                {center.contactPhone && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    <Phone className="w-3 h-3 text-[#F59E0B]" />
                    {center.contactPhone}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${center.lat},${center.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="tactile min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B]"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>Directions</span>
              </a>
              {!isPublicView && onManageEvacuees && (
                <button
                  type="button"
                  onClick={() => onManageEvacuees(center)}
                  className="tactile min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400"
                >
                  <span>Manage Evacuees</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="tactile min-h-[44px] sm:min-h-[36px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Click-to-Enlarge Photo Lightbox Modal */}
      {activePhoto && (
        <div
          onClick={() => setLightboxIdx(null)}
          className="fixed inset-0 z-[10010] flex items-center justify-center p-3 sm:p-4 bg-[#0B1220]/90 font-sans antialiased text-slate-900 dark:text-slate-100"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-[calc(100vw-1.5rem)] max-w-3xl max-h-[90dvh] flex flex-col rounded-2xl border border-slate-700 bg-[#0F172A] overflow-hidden shadow-2xl"
          >
            <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-slate-800">
              <div className="min-w-0">
                <div className="text-[10px] font-mono font-bold text-[#F59E0B] uppercase truncate">
                  {activePhoto.tag} · {center.centerName}
                </div>
                <div className="text-sm font-bold text-white truncate">{activePhoto.title}</div>
              </div>
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Close photo lightbox"
                className="tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-200 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative bg-black flex items-center justify-center max-h-[65dvh]">
              {!failedImages[activePhoto.id] ? (
                <img
                  src={activePhoto.src}
                  alt={activePhoto.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[62dvh] w-full object-contain"
                />
              ) : (
                <div className="h-72 flex flex-col items-center justify-center text-slate-400">
                  <Building2 className="w-10 h-10 text-[#F59E0B] mb-2" />
                  <span className="text-xs">{activePhoto.title}</span>
                </div>
              )}
              <button
                type="button"
                onClick={() =>
                  setLightboxIdx((i) =>
                    i === null ? 0 : (i - 1 + facilityPhotos.length) % facilityPhotos.length
                  )
                }
                aria-label="Previous photo"
                className="tactile min-w-[44px] min-h-[44px] flex items-center justify-center absolute left-2 sm:left-3 rounded-full bg-[#0B1220]/90 border border-slate-600 text-white hover:border-[#F59E0B]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setLightboxIdx((i) => (i === null ? 0 : (i + 1) % facilityPhotos.length))
                }
                aria-label="Next photo"
                className="tactile min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-2 sm:right-3 rounded-full bg-[#0B1220]/90 border border-slate-600 text-white hover:border-[#F59E0B]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="shrink-0 px-4 py-3 bg-slate-900 border-t border-slate-800 flex items-center justify-between gap-3">
              <p className="text-xs text-slate-300">{activePhoto.caption}</p>
              <span className="text-[11px] font-mono text-slate-400 shrink-0">
                {(lightboxIdx ?? 0) + 1} / {facilityPhotos.length}
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalTree, document.body)
    : modalTree;
};
