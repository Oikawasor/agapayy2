import * as THREE from 'three';
import { EvacuationCenter } from '../../types/resilink';
import {
  FacilityArchSpec,
  FacilityBuildingForm,
  getFacilityArchitectureSpec,
} from '../../utils/shelterArchitecture';
import { ShelterTerrain } from '../../types/resilink';

export interface RoomLabelSpec {
  id: string;
  label: string;
  worldPos: THREE.Vector3;
  swatchClass: string;
}

export interface BuiltShelter3DScene {
  spec: FacilityArchSpec;
  roomLabels: RoomLabelSpec[];
  rootGroup: THREE.Group;
  roofGroup: THREE.Group;
  upperCutawayGroup: THREE.Group;
  cutawayCapsGroup: THREE.Group;
  roofFadableMats: THREE.Material[];
  roofPanelMat: THREE.MeshStandardMaterial;
  roofSkylightMat: THREE.MeshPhysicalMaterial;
  roomLightCoords: [number, number, number][];
  dispose: () => void;
}

function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function createStuccoWallTextures(wallTintHex: string): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 256;
  colorCanvas.height = 256;
  const cctx = colorCanvas.getContext('2d')!;
  cctx.fillStyle = wallTintHex;
  cctx.fillRect(0, 0, 256, 256);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1600; i++) {
    const x = seededNoise(i * 3 + 1) * 256;
    const y = seededNoise(i * 3 + 2) * 256;
    const n = seededNoise(i * 3 + 3);
    cctx.fillStyle = n > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.05)';
    cctx.fillRect(x, y, 2, 2);

    const bv = 108 + Math.floor(n * 44);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  cctx.fillStyle = 'rgba(148,163,184,0.28)';
  cctx.fillRect(0, 198, 256, 58);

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
      cctx.fillStyle = plankColors[(row * 3 + col + 12) % plankColors.length];
      cctx.fillRect(x, y, plankW, plankH);

      cctx.strokeStyle = 'rgba(68, 38, 12, 0.35)';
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

function createBasketballCourtTexture(apronHex: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = apronHex;
  ctx.fillRect(0, 0, 1024, 512);

  ctx.fillStyle = '#C98A4B';
  ctx.fillRect(52, 42, 920, 428);

  ctx.fillStyle = 'rgba(95, 50, 18, 0.1)';
  for (let y = 42; y < 470; y += 16) {
    ctx.fillRect(52, y, 920, 2);
  }

  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(52, 186, 175, 140);
  ctx.fillRect(797, 186, 175, 140);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 6;
  ctx.strokeRect(52, 42, 920, 428);

  ctx.beginPath();
  ctx.moveTo(512, 42);
  ctx.lineTo(512, 470);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(512, 256, 68, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeRect(52, 186, 175, 140);
  ctx.strokeRect(797, 186, 175, 140);

  ctx.beginPath();
  ctx.arc(227, 256, 70, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(797, 256, 70, Math.PI / 2, (3 * Math.PI) / 2);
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

  for (let i = 0; i < 2000; i++) {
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
  for (let i = 0; i < 90; i++) {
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

  for (let i = 0; i < 180; i++) {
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

function createMunicipalSignTexture(
  centerName: string,
  municipality: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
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
  while (ctx.measureText(centerName).width > 920 && fontSize > 22) {
    fontSize -= 2;
    ctx.font = `bold ${fontSize}px system-ui, -apple-system, sans-serif`;
  }
  ctx.fillText(centerName, 512, 166, 930);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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

export function getRoomLabelsForForm(
  form: FacilityBuildingForm,
  wingSide: -1 | 1
): RoomLabelSpec[] {
  switch (form) {
    case 'curved-court-annex':
      return [
        {
          id: 'zone-1',
          label: 'Covered Court Cots',
          worldPos: new THREE.Vector3(-2.4 * wingSide, 2.35, -0.6),
          swatchClass: 'bg-sky-400',
        },
        {
          id: 'zone-2',
          label: 'Stage & Command Desk',
          worldPos: new THREE.Vector3(-2.4 * wingSide, 2.55, -5.6),
          swatchClass: 'bg-amber-400',
        },
        {
          id: 'zone-3',
          label: 'MDRRMO Health Annex',
          worldPos: new THREE.Vector3(7.4 * wingSide, 2.35, -2.2),
          swatchClass: 'bg-rose-400',
        },
        {
          id: 'zone-4',
          label: 'Relief & Ambulance Bay',
          worldPos: new THREE.Vector3(7.2 * wingSide, 2.25, 3.6),
          swatchClass: 'bg-emerald-400',
        },
      ];
    case 'octagonal-arena':
      return [
        {
          id: 'zone-1',
          label: 'Arena Bowl Quadrants',
          worldPos: new THREE.Vector3(-2.4, 2.65, -1.0),
          swatchClass: 'bg-sky-400',
        },
        {
          id: 'zone-2',
          label: 'Tiered Bleacher Deck',
          worldPos: new THREE.Vector3(0.0, 3.1, -6.4),
          swatchClass: 'bg-amber-400',
        },
        {
          id: 'zone-3',
          label: 'Clinic & Lactation',
          worldPos: new THREE.Vector3(7.2, 2.45, -2.8),
          swatchClass: 'bg-rose-400',
        },
        {
          id: 'zone-4',
          label: 'Multi-Bay Relief Trucks',
          worldPos: new THREE.Vector3(-8.2, 2.4, 5.2),
          swatchClass: 'bg-emerald-400',
        },
      ];
    case 'two-story-auditorium':
      return [
        {
          id: 'zone-1',
          label: 'Auditorium Cot Hall',
          worldPos: new THREE.Vector3(-2.5, 2.6, -1.2),
          swatchClass: 'bg-sky-400',
        },
        {
          id: 'zone-2',
          label: 'Glass Lobby & Portico',
          worldPos: new THREE.Vector3(0.0, 2.35, 5.2),
          swatchClass: 'bg-amber-400',
        },
        {
          id: 'zone-3',
          label: '2F Mezzanine Bays',
          worldPos: new THREE.Vector3(-2.5, 4.4, -4.6),
          swatchClass: 'bg-emerald-400',
        },
        {
          id: 'zone-4',
          label: 'Medical Annex Wing',
          worldPos: new THREE.Vector3(7.6 * wingSide, 2.35, 0.2),
          swatchClass: 'bg-rose-400',
        },
      ];
    case 'barrel-vault-gym':
      return [
        {
          id: 'zone-1',
          label: 'Main Gym Floor Cots',
          worldPos: new THREE.Vector3(0.0, 2.45, -1.0),
          swatchClass: 'bg-sky-400',
        },
        {
          id: 'zone-2',
          label: 'East Relief Wing',
          worldPos: new THREE.Vector3(8.8, 2.25, 0.2),
          swatchClass: 'bg-amber-400',
        },
        {
          id: 'zone-3',
          label: 'West Triage Wing',
          worldPos: new THREE.Vector3(-8.8, 2.25, -0.4),
          swatchClass: 'bg-rose-400',
        },
        {
          id: 'zone-4',
          label: 'Covered Walkway',
          worldPos: new THREE.Vector3(0.0, 2.3, 5.8),
          swatchClass: 'bg-emerald-400',
        },
      ];
    case 'u-school-quadrangle':
      return [
        {
          id: 'zone-1',
          label: 'West 2F Classrooms',
          worldPos: new THREE.Vector3(-7.0, 2.55, 0.2),
          swatchClass: 'bg-sky-400',
        },
        {
          id: 'zone-2',
          label: 'Central Quadrangle',
          worldPos: new THREE.Vector3(0.0, 2.3, 0.8),
          swatchClass: 'bg-amber-400',
        },
        {
          id: 'zone-3',
          label: 'East 2F Classrooms',
          worldPos: new THREE.Vector3(7.0, 2.55, 0.2),
          swatchClass: 'bg-emerald-400',
        },
        {
          id: 'zone-4',
          label: 'Rear Clinic & Breezeway',
          worldPos: new THREE.Vector3(0.0, 2.5, -5.2),
          swatchClass: 'bg-rose-400',
        },
      ];
    case 'elevated-coastal-l':
      return [
        {
          id: 'zone-1',
          label: 'Elevated Cot Deck',
          worldPos: new THREE.Vector3(-3.8 * wingSide, 3.25, -1.6),
          swatchClass: 'bg-sky-400',
        },
        {
          id: 'zone-2',
          label: 'Triage & Relief Wing',
          worldPos: new THREE.Vector3(5.2 * wingSide, 3.25, -2.0),
          swatchClass: 'bg-rose-400',
        },
        {
          id: 'zone-3',
          label: 'Solar & Generator Deck',
          worldPos: new THREE.Vector3(-9.0 * wingSide, 3.15, 2.2),
          swatchClass: 'bg-amber-400',
        },
        {
          id: 'zone-4',
          label: 'Rescue Boat Staging',
          worldPos: new THREE.Vector3(7.6 * wingSide, 2.15, 4.8),
          swatchClass: 'bg-emerald-400',
        },
      ];
    case 'twin-span-hall':
      return [
        {
          id: 'zone-1',
          label: 'North Sleeping Span',
          worldPos: new THREE.Vector3(-4.6, 2.35, -0.5),
          swatchClass: 'bg-sky-400',
        },
        {
          id: 'zone-2',
          label: 'Center Breezeway Hub',
          worldPos: new THREE.Vector3(0.0, 2.3, 0.5),
          swatchClass: 'bg-amber-400',
        },
        {
          id: 'zone-3',
          label: 'Triage & Kitchen Span',
          worldPos: new THREE.Vector3(4.8, 2.35, -0.8),
          swatchClass: 'bg-rose-400',
        },
        {
          id: 'zone-4',
          label: 'Utilities & PWD Ramp',
          worldPos: new THREE.Vector3(-6.2, 2.2, 4.4),
          swatchClass: 'bg-emerald-400',
        },
      ];
    case 'l-civic-complex':
    default:
      return [
        {
          id: 'zone-1',
          label: 'Sleeping Hall',
          worldPos: new THREE.Vector3(-4.2 * wingSide, 2.35, -2.0),
          swatchClass: 'bg-sky-400',
        },
        {
          id: 'zone-2',
          label: 'Red-Cross Triage Wing',
          worldPos: new THREE.Vector3(5.8 * wingSide, 2.35, -2.6),
          swatchClass: 'bg-rose-400',
        },
        {
          id: 'zone-3',
          label: 'Relief & Intake Hub',
          worldPos: new THREE.Vector3(4.2 * wingSide, 2.25, 3.3),
          swatchClass: 'bg-amber-400',
        },
        {
          id: 'zone-4',
          label: 'Sanitation & Power',
          worldPos: new THREE.Vector3(-6.4 * wingSide, 2.25, 3.8),
          swatchClass: 'bg-emerald-400',
        },
      ];
  }
}

export function buildShelter3DScene(
  center: EvacuationCenter,
  scene: THREE.Scene,
  isSoftwareGl: boolean,
  maxAniso: number
): BuiltShelter3DScene {
  const spec = getFacilityArchitectureSpec(center);
  const roomLabels = getRoomLabelsForForm(spec.form, spec.wingSide);

  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  const trackTex = <T extends THREE.Texture>(t: T): T => {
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
  const wallMaps = createStuccoWallTextures(spec.wallTintHex);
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

  const isUrban = spec.terrain === 'urban';
  const roadMaps = createAsphaltTextures(isUrban);
  trackTex(roadMaps.map);
  trackTex(roadMaps.bumpMap);
  trackTex(roadMaps.roughnessMap);

  const sidewalkTex = trackTex(createSidewalkConcreteTexture());
  const barkTex = trackTex(createBarkTexture());
  const shadowDiscTex = trackTex(createRadialShadowTexture());
  const reliefBoxTex = trackTex(createReliefBoxTexture());
  const medicalSignTex = trackTex(createRedCrossSignTexture());
  const courtTex = trackTex(createBasketballCourtTexture(spec.courtFloorHex, spec.accentHex));
  const meshTex = trackTex(createSteelMeshTexture());
  const solarTex = trackTex(createSolarPanelTexture());
  const waterTex = trackTex(createWaterSurfaceTexture(spec.terrain));
  const signTex = trackTex(
    createMunicipalSignTexture(spec.rooftopSignText, center.municipality, spec.accentHex)
  );

  // Shared Materials
  const groundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isUrban ? '#64748B' : spec.terrain === 'coastal' ? '#929F7E' : '#6A865D',
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const sandMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#D6C4A1', roughness: 0.92, metalness: 0.02 })
  );
  const hillMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#4B6B46', roughness: 0.92, metalness: 0.02 })
  );
  const plinthSlateMat = trackMat(
    new THREE.MeshStandardMaterial({ color: spec.plinthHex, roughness: 0.72, metalness: 0.12 })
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
    new THREE.MeshStandardMaterial({ color: spec.accentHex, roughness: 0.45, metalness: 0.16 })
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
      opacity: 0.58,
      emissive: new THREE.Color('#FDE68A'),
      emissiveIntensity: 0.16,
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
      emissiveIntensity: 0.36,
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
      color: spec.roofHex,
      map: roofMaps.map,
      bumpMap: roofMaps.bumpMap,
      bumpScale: 0.025,
      roughness: 0.42,
      metalness: 0.54,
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
      color: spec.accentHex,
      roughness: 0.42,
      metalness: 0.25,
      transparent: true,
      opacity: 1,
    })
  );
  const roofSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveIntensity: 0.42,
      roughness: 0.35,
      metalness: 0.18,
      transparent: true,
      opacity: 1,
    })
  );
  const roofFadableMats: THREE.Material[] = [
    roofPanelMat,
    roofSkylightMat,
    roofTrimMat,
    roofAccentMat,
    roofSignMat,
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

  // Shared Reusable Prop Builders
  const cotFrameGeo = trackGeo(new THREE.BoxGeometry(0.86, 0.14, 1.68));
  const cotLegGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 6));
  const cotPadGeo = trackGeo(new THREE.BoxGeometry(0.8, 0.08, 1.6));
  const pillowGeo = trackGeo(new THREE.BoxGeometry(0.5, 0.08, 0.3));
  const blanketGeo = trackGeo(new THREE.BoxGeometry(0.81, 0.05, 0.72));
  let cotCounter = 0;

  const addCot = (x: number, baseY: number, z: number, rotateY = 0) => {
    const cot = new THREE.Group();
    cot.position.set(x, baseY, z);
    cot.rotation.y = rotateY;
    const base = new THREE.Mesh(cotFrameGeo, brushedSteelMat);
    base.position.y = 0.18;
    cot.add(base);
    for (const [lx, lz] of [
      [-0.36, -0.7],
      [0.36, -0.7],
      [-0.36, 0.7],
      [0.36, 0.7],
    ]) {
      const leg = new THREE.Mesh(cotLegGeo, darkAluminumMat);
      leg.position.set(lx, 0.11, lz);
      cot.add(leg);
    }
    const pad = new THREE.Mesh(cotPadGeo, cotBlueMat);
    pad.position.y = 0.26;
    cot.add(pad);
    const pillow = new THREE.Mesh(pillowGeo, whiteFabricMat);
    pillow.position.set(0, 0.33, -0.55);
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
    for (let i = 0; i < beds; i++) {
      const mx = cx - (beds > 1 ? 0.9 : 0) + i * 1.8;
      addBox(0.95, 0.2, 1.85, mx, baseY + 0.14, cz - 0.8, brushedSteelMat);
      addBox(1.02, 0.22, 1.94, mx, baseY + 0.34, cz - 0.8, whiteFabricMat);
      addBox(0.56, 0.1, 0.32, mx, baseY + 0.5, cz - 1.48, whiteFabricMat);
      addBox(1.03, 0.08, 0.65, mx, baseY + 0.46, cz - 0.2, redMat);
    }
    addBox(1.8, 0.72, 0.72, cx - 0.15, baseY + 0.36, cz + 1.35, woodMat);
    addBox(0.66, 0.4, 0.04, cx - 0.15, baseY + 1.04, cz + 1.44, darkAluminumMat);
    addBox(0.6, 0.34, 0.05, cx - 0.15, baseY + 1.04, cz + 1.43, screenGlowMat);
    addBox(1.45, 0.7, 0.08, cx, baseY + 1.82, cz - 1.82, medicalSignMat);
  };

  const jugBodyGeo = trackGeo(new THREE.CylinderGeometry(0.17, 0.17, 0.4, 10));
  const jugNeckGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.13, 0.09, 8));
  const addReliefRacks = (cx: number, baseY: number, cz: number, rows = 2) => {
    for (let r = 0; r < rows; r++) {
      const rz = cz + r * 1.4;
      addBox(2.7, 0.05, 0.62, cx, baseY + 0.45, rz, brushedSteelMat);
      addBox(2.7, 0.05, 0.62, cx, baseY + 1.05, rz, brushedSteelMat);
      addBox(2.7, 0.05, 0.62, cx, baseY + 1.6, rz, brushedSteelMat);
      for (const rx of [cx - 1.3, cx + 1.3]) {
        addBox(0.05, 1.6, 0.05, rx, baseY + 0.8, rz - 0.28, darkAluminumMat);
        addBox(0.05, 1.6, 0.05, rx, baseY + 0.8, rz + 0.28, darkAluminumMat);
      }
      for (let b = 0; b < 3; b++) {
        const bx = cx - 0.82 + b * 0.82;
        addBox(0.5, 0.4, 0.44, bx, baseY + 0.68, rz, reliefBoxMat);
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
    for (let c = 0; c < stalls; c++) {
      const sx = cx + c * 1.2;
      addBox(0.07, 1.4, 1.35, sx, baseY + 0.7, cz, partitionMat);
      addBox(1.14, 1.4, 0.07, sx + 0.58, baseY + 0.7, cz - 0.66, whiteFabricMat);
      addBox(0.38, 0.38, 0.42, sx + 0.58, baseY + 0.2, cz + 0.24, whiteFabricMat);
    }
    addBox(stalls * 1.05, 0.72, 0.48, cx + (stalls * 1.05) / 2, baseY + 0.36, cz - 1.75, whiteFabricMat);
  };

  const addUtilityDeck = (ux: number, baseY: number, uz: number) => {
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

    addBox(2.1, 0.14, 1.45, ux, baseY + 0.07, uz + 1.5, plinthSlateMat);
    addBox(1.65, 0.92, 0.95, ux, baseY + 0.6, uz + 1.5, tactileYellowMat, { castShadow: true });
    addBox(0.16, 0.86, 0.16, ux - 0.45, baseY + 1.36, uz + 1.5, darkAluminumMat);
    addBox(2.0, 0.06, 1.32, ux, baseY + 1.34, uz + 1.5, darkAluminumMat);
  };

  const addPwdRamp = (rx: number, bottomY: number, topY: number, frontZ: number, lenZ = 3.0) => {
    const dy = Math.max(0.18, topY - bottomY);
    const angle = Math.atan2(dy, lenZ);
    const hyp = Math.sqrt(dy * dy + lenZ * lenZ);
    const midY = (bottomY + topY) / 2;

    const ramp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 0.14, hyp)), concreteMat);
    ramp.position.set(rx, midY, frontZ + lenZ / 2);
    ramp.rotation.x = angle;
    ramp.receiveShadow = true;
    ramp.castShadow = true;
    rootGroup.add(ramp);

    for (const ex of [rx - 1.1, rx + 1.1]) {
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

  const addAmbulance = (ax: number, az: number, rotY = Math.PI / 2) => {
    const amb = new THREE.Group();
    amb.position.set(ax, 0, az);
    amb.rotation.y = rotY;
    addBox(2.8, 0.16, 4.4, 0, 0.08, 0, plinthSlateMat, { parent: amb });
    addBox(1.85, 1.32, 2.45, 0, 1.04, -0.35, whiteFabricMat, { castShadow: true, parent: amb });
    addBox(1.75, 0.92, 1.1, 0, 0.84, 1.4, whiteFabricMat, { castShadow: true, parent: amb });
    addBox(1.58, 0.44, 0.12, 0, 1.06, 1.92, glassWindowMat, { parent: amb });
    addBox(1.9, 0.16, 3.6, 0, 0.72, 0.15, redMat, { parent: amb });
    addBox(0.55, 0.12, 0.18, 0, 1.76, 0.8, screenGlowMat, { parent: amb });
    for (const [wx, wz] of [
      [-0.86, -1.1],
      [0.86, -1.1],
      [-0.86, 1.35],
      [0.86, 1.35],
    ]) {
      const wheel = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12)),
        darkAluminumMat
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.34, wz);
      amb.add(wheel);
    }
    rootGroup.add(amb);
  };

  const addReliefTruck = (tx: number, tz: number, rotY = 0) => {
    const tr = new THREE.Group();
    tr.position.set(tx, 0, tz);
    tr.rotation.y = rotY;
    addBox(2.1, 1.58, 3.4, 0, 1.24, -0.55, whiteFabricMat, { castShadow: true, parent: tr });
    addBox(2.14, 0.24, 3.44, 0, 1.15, -0.55, accentTrimMat, { parent: tr });
    addBox(1.92, 1.15, 1.3, 0, 0.98, 1.85, darkAluminumMat, { castShadow: true, parent: tr });
    addBox(1.74, 0.48, 0.12, 0, 1.22, 2.48, glassWindowMat, { parent: tr });
    for (const [wx, wz] of [
      [-0.95, -1.5],
      [0.95, -1.5],
      [-0.95, 1.75],
      [0.95, 1.75],
    ]) {
      const wheel = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.38, 0.38, 0.26, 12)),
        darkAluminumMat
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.4, wz);
      tr.add(wheel);
    }
    rootGroup.add(tr);
  };

  const addPerimeterFence = (w: number, d: number, gateWidth = 5.4) => {
    const halfW = w / 2;
    const halfD = d / 2;
    // Left, right, rear concrete low wall + steel rails
    addBox(w, 0.72, 0.18, 0, 0.36, -halfD, concreteMat, { castShadow: true });
    addBox(0.18, 0.72, d, -halfW, 0.36, 0, concreteMat, { castShadow: true });
    addBox(0.18, 0.72, d, halfW, 0.36, 0, concreteMat, { castShadow: true });
    const frontSeg = (w - gateWidth) / 2;
    if (frontSeg > 0.5) {
      addBox(frontSeg, 0.72, 0.18, -halfW + frontSeg / 2, 0.36, halfD, concreteMat, {
        castShadow: true,
      });
      addBox(frontSeg, 0.72, 0.18, halfW - frontSeg / 2, 0.36, halfD, concreteMat, {
        castShadow: true,
      });
    }
    // Fence posts
    for (let fx = -halfW; fx <= halfW + 0.1; fx += 3.2) {
      addBox(0.24, 1.25, 0.24, fx, 0.62, -halfD, wallCapMat);
      if (Math.abs(fx) >= gateWidth / 2) {
        addBox(0.24, 1.25, 0.24, fx, 0.62, halfD, wallCapMat);
      }
    }
  };

  const addRooftopSign = (x: number, y: number, z: number, width = 7.4) => {
    addBox(0.18, 0.85, 0.18, x - width * 0.35, y - 0.35, z, roofTrimMat, { parent: roofGroup });
    addBox(0.18, 0.85, 0.18, x + width * 0.35, y - 0.35, z, roofTrimMat, { parent: roofGroup });
    const frame = addBox(width + 0.2, 1.15, 0.22, x, y + 0.45, z, roofTrimMat, {
      parent: roofGroup,
      castShadow: true,
    });
    frame.receiveShadow = false;
    const face = addBox(width, 0.96, 0.08, x, y + 0.45, z + 0.12, roofSignMat, {
      parent: roofGroup,
    });
    face.receiveShadow = false;
  };

  // --- REGIONAL BATANGAS SITE CONTEXT (terrain) ---
  addBox(60, 0.32, 52, 0, -0.16, 2.0, groundMat, { receiveShadow: true });

  const road = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(60, isUrban ? 6.8 : 5.4)),
    roadMat
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.015, 13.4);
  road.receiveShadow = true;
  rootGroup.add(road);

  addBox(60, 0.14, 0.24, 0, 0.07, isUrban ? 10.0 : 10.7, concreteMat);
  addBox(60, 0.14, 0.24, 0, 0.07, isUrban ? 16.8 : 16.1, concreteMat);
  addBox(32, 0.14, 2.8, 0, 0.07, 8.6, sidewalkMat);

  if (isUrban) {
    for (let zx = -3.2; zx <= 3.2; zx += 0.95) {
      addBox(0.5, 0.02, 5.4, zx, 0.025, 13.4, whiteFabricMat);
    }
    for (const lx of [-12.2, 0, 12.2]) {
      addBox(0.14, 4.4, 0.14, lx, 2.2, 9.7, darkAluminumMat, { castShadow: true });
      addBox(1.1, 0.1, 0.2, lx, 4.4, 10.2, darkAluminumMat);
      addBox(0.6, 0.06, 0.18, lx, 4.34, 10.55, lampGlowMat);
    }
  }

  if (
    spec.terrain === 'coastal' ||
    spec.terrain === 'lakeside' ||
    spec.terrain === 'riverfront' ||
    spec.form === 'elevated-coastal-l'
  ) {
    if (spec.terrain === 'coastal') {
      addBox(60, 0.05, 4.2, 0, 0.015, -11.4, sandMat);
    }
    addBox(60, 0.58, 0.55, 0, 0.29, -10.6, concreteMat, { castShadow: true });
    const water = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(60, 12.5)), waterBlueMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, 0.04, -17.2);
    water.receiveShadow = true;
    rootGroup.add(water);
  } else if (spec.terrain === 'inland') {
    // Highland ridge mounds along rear horizon unique to inland sites
    for (let h = 0; h < 4; h++) {
      const hx = -18 + h * 12 + ((spec.seed % 5) - 2) * 0.6;
      const hill = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(6.5 + (h % 2) * 2.2, 3.6 + (h % 3) * 1.1, 7)),
        hillMat
      );
      hill.position.set(hx, 1.5, -18.5);
      hill.scale.set(1.3, 1, 0.7);
      rootGroup.add(hill);
    }
  }

  // --- 8 BESPOKE ARCHITECTURAL BUILDING BUILDERS ---
  const roomLightCoords: [number, number, number][] = [];
  const ws = spec.wingSide;

  if (spec.form === 'curved-court-annex') {
    // FORM 1 (e.g. ec-6 Malvar Municipal Covered Court Shelter):
    // Open-sided curved/arched steel-truss covered court + basketball markings + stage backdrop
    // + adjacent single-story MDRRMO municipal annex + concrete perimeter fence + ambulance bay
    const courtW = 14.4 * spec.widthScale;
    const courtD = 12.6 * spec.depthScale;
    const courtX = -2.4 * ws;
    const annexW = 5.6;
    const annexD = 10.6;
    const annexX = courtX + ws * (courtW / 2 + annexW / 2 + 0.5);

    // Compound concrete perimeter fence
    addPerimeterFence(courtW + annexW + 8.5, courtD + 5.6, 6.2);

    // Court slab & hardwood/acrylic painted basketball floor
    addBox(courtW + 0.8, 0.28, courtD + 0.8, courtX, 0.14, 0, plinthSlateMat, { castShadow: true });
    addBox(courtW - 0.8, 0.06, courtD - 0.8, courtX, 0.31, 0.15, courtFloorMat);

    // Open-sided low concrete half-walls + structural I-beam columns (open air sides!)
    addCappedWall(courtW, 1.05, 0.22, courtX, 0.28, -courtD / 2, { castShadow: true });
    addCappedWall(0.22, 1.05, courtD, courtX - (courtW / 2) * ws, 0.28, 0, { castShadow: true });
    addBox(courtW - 0.6, 1.55, 0.04, courtX, 2.1, -courtD / 2, steelMeshMat);

    for (let i = 0; i <= spec.trussCount; i++) {
      const colX = courtX - courtW / 2 + (i / spec.trussCount) * courtW;
      addBox(0.24, 3.35, 0.24, colX, 1.95, -courtD / 2, darkAluminumMat, { castShadow: true });
      addBox(0.24, 3.35, 0.24, colX, 1.95, courtD / 2, darkAluminumMat, { castShadow: true });
    }

    // Basketball hoops at left & right court ends
    for (const endDir of [-1, 1]) {
      const hx = courtX + endDir * (courtW / 2 - 0.85);
      addBox(0.14, 2.75, 0.14, hx, 1.65, 0, brushedSteelMat);
      addBox(0.08, 0.9, 1.45, hx - endDir * 0.25, 2.85, 0, whiteFabricMat);
      addBox(0.26, 0.06, 0.42, hx - endDir * 0.42, 2.65, 0, redMat);
    }

    // Elevated Stage Backdrop at rear
    addBox(7.2, 0.45, 2.4, courtX, 0.51, -courtD / 2 + 1.35, woodMat, { castShadow: true });
    addBox(7.0, 2.1, 0.14, courtX, 1.75, -courtD / 2 + 0.28, accentTrimMat);
    addBox(2.0, 0.72, 0.68, courtX, 1.08, -courtD / 2 + 1.3, plinthSlateMat);
    addBox(0.7, 0.4, 0.05, courtX, 1.65, -courtD / 2 + 1.25, screenGlowMat);

    // Side Bleachers along outer edge
    for (let tier = 0; tier < 3; tier++) {
      addBox(
        0.55,
        0.26,
        7.6,
        courtX - ws * (courtW / 2 - 0.65 - tier * 0.56),
        0.42 + tier * 0.26,
        0.4,
        woodMat
      );
    }

    // Folding cots arranged cleanly on basketball court
    for (let c = 0; c < spec.cotCols; c++) {
      const cx = courtX - ((spec.cotCols - 1) * 1.65) / 2 + c * 1.65;
      for (let r = 0; r < Math.min(3, spec.cotRows); r++) {
        const cz = -1.8 + r * 2.25;
        addCot(cx, 0.34, cz);
      }
    }

    // Adjacent Single-Story Municipal / MDRRMO Annex Building
    addBox(annexW + 0.5, 0.28, annexD + 0.5, annexX, 0.14, -0.4, plinthSlateMat, { castShadow: true });
    addBox(annexW - 0.3, 0.06, annexD - 0.4, annexX, 0.31, -0.4, porcelainTileFloorMat);
    addCappedWall(annexW, 2.75, 0.22, annexX, 0.28, -0.4 - annexD / 2);
    addCappedWall(0.22, 2.75, annexD, annexX + ws * (annexW / 2), 0.28, -0.4);
    addBox(annexW, 1.0, 0.22, annexX, 0.78, -0.4 + annexD / 2, wallMat, { castShadow: true });
    addBox(annexW, 0.07, 0.24, annexX, 1.31, -0.4 + annexD / 2, wallCapMat, {
      parent: cutawayCapsGroup,
    });
    addCappedWall(annexW, 1.75, 0.22, annexX, 1.28, -0.4 + annexD / 2, {
      parent: upperCutawayGroup,
    });

    // Annex flat roof with parapet
    addBox(annexW + 0.9, 0.22, annexD + 0.9, annexX, 3.16, -0.4, roofPanelMat, {
      parent: roofGroup,
      castShadow: true,
    });
    addBox(annexW + 1.0, 0.14, annexD + 1.0, annexX, 3.3, -0.4, roofAccentMat, {
      parent: roofGroup,
    });

    addMedicalBay(annexX, 0.34, -3.2, 1);
    addReliefRacks(annexX, 0.34, 1.8, 2);
    addSanitationBlock(courtX - ws * (courtW / 2 - 1.2), 0.34, 4.6, 2);

    // Entrance Canopy + PWD Ramp + Ambulance Bay
    addBox(6.2, 0.2, 2.2, courtX, 3.32, courtD / 2 + 1.1, darkAluminumMat, { castShadow: true });
    addBox(5.9, 0.9, 0.14, courtX, 3.7, courtD / 2 + 2.22, signMat).receiveShadow = false;
    addPwdRamp(courtX + 2.4 * ws, 0.07, 0.28, courtD / 2 + 0.1, 2.4);
    addAmbulance(annexX + ws * 1.2, 6.4, 0);
    addUtilityDeck(courtX - ws * (courtW / 2 + 1.8), 0, 0);

    // Curved Steel-Truss Arched Roof + Skylights + 3D Rooftop Sign
    const segs = 9;
    const arcRadius = courtD * 0.58;
    for (let s = 0; s < segs; s++) {
      const a0 = -0.68 + (s / segs) * 1.36;
      const a1 = -0.68 + ((s + 1) / segs) * 1.36;
      const am = (a0 + a1) / 2;
      const pz = Math.sin(am) * arcRadius;
      const py = 3.35 + (Math.cos(am) - Math.cos(0.68)) * arcRadius * 0.92;
      const segLen = (1.36 / segs) * arcRadius + 0.14;
      const isSkylight = s === 3 || s === 5;
      const panel = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(courtW + 1.4, 0.12, segLen)),
        isSkylight ? roofSkylightMat : roofPanelMat
      );
      panel.position.set(courtX, py, pz);
      panel.rotation.x = am;
      panel.castShadow = true;
      roofGroup.add(panel);
    }
    for (let i = 0; i <= spec.trussCount; i++) {
      const tx = courtX - courtW / 2 + (i / spec.trussCount) * courtW;
      addBox(0.18, 0.18, courtD + 0.5, tx, 3.4, 0, roofTrimMat, { parent: roofGroup });
    }
    addBox(courtW + 1.1, 0.2, 0.45, courtX, 5.15, 0, roofAccentMat, { parent: roofGroup });
    addRooftopSign(courtX, 5.4, 0.2, 7.2);

    roomLightCoords.push([courtX, 3.0, -1.0], [annexX, 2.8, -2.5], [annexX, 2.8, 2.0]);
  } else if (spec.form === 'octagonal-arena') {
    // FORM 2 (e.g. ec-btc-2 Batangas City Sports Coliseum):
    // Large octagonal enclosed civic arena + tiered bowl seating + ribbed dome roof + wide paved plaza + multi-bay relief trucks
    const radius = 10.8 * Math.min(1.18, Math.max(0.95, spec.widthScale));
    const wallH = 3.65;

    // Wide paved plaza apron
    addBox(28.5, 0.14, 19.5, 0, 0.07, 1.5, sidewalkMat, { receiveShadow: true });

    // Octagonal plinth & arena floor
    const plinth = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius + 0.6, radius + 0.9, 0.42, 8)),
      plinthSlateMat
    );
    plinth.position.set(0, 0.21, 0);
    plinth.rotation.y = Math.PI / 8;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    rootGroup.add(plinth);

    const floorDisc = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius - 0.35, radius - 0.35, 0.08, 8)),
      honeyOakFloorMat
    );
    floorDisc.position.set(0, 0.44, 0);
    floorDisc.rotation.y = Math.PI / 8;
    floorDisc.receiveShadow = true;
    rootGroup.add(floorDisc);

    // Rear & side octagonal drum segments (cutaway front 3 faces lift/hide on interior view)
    for (let s = 0; s < 8; s++) {
      const ang = (s / 8) * Math.PI * 2;
      const dist = radius * Math.cos(Math.PI / 8) - 0.15;
      const segW = 2 * radius * Math.sin(Math.PI / 8) + 0.25;
      const sx = Math.sin(ang) * dist;
      const sz = Math.cos(ang) * dist;
      const isFrontCutaway = sz > radius * 0.22;

      if (!isFrontCutaway) {
        const wMesh = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(segW, wallH, 0.28)),
          wallMat
        );
        wMesh.position.set(sx, 0.42 + wallH / 2, sz);
        wMesh.rotation.y = ang;
        wMesh.castShadow = true;
        wMesh.receiveShadow = true;
        rootGroup.add(wMesh);

        const capMesh = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(segW + 0.04, 0.08, 0.32)),
          wallCapMat
        );
        capMesh.position.set(sx, 0.42 + wallH + 0.04, sz);
        capMesh.rotation.y = ang;
        rootGroup.add(capMesh);
      } else {
        // Low cutaway wall always visible
        const lowWall = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(segW, 1.05, 0.28)),
          wallMat
        );
        lowWall.position.set(sx, 0.42 + 0.525, sz);
        lowWall.rotation.y = ang;
        lowWall.castShadow = true;
        rootGroup.add(lowWall);

        const cutCap = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(segW + 0.04, 0.08, 0.32)),
          wallCapMat
        );
        cutCap.position.set(sx, 0.42 + 1.09, sz);
        cutCap.rotation.y = ang;
        cutawayCapsGroup.add(cutCap);

        const upWall = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(segW, wallH - 1.05, 0.28)),
          wallMat
        );
        upWall.position.set(sx, 0.42 + 1.05 + (wallH - 1.05) / 2, sz);
        upWall.rotation.y = ang;
        upWall.castShadow = true;
        upperCutawayGroup.add(upWall);
      }
    }

    // Tiered Bowl Seating Rings along rear & sides
    for (let t = 0; t < 3; t++) {
      const tierRadius = radius - 1.15 - t * 0.72;
      const tierRing = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(tierRadius + 0.55, tierRadius + 0.55, 0.34, 8, 1, false, Math.PI * 0.65, Math.PI * 1.7)),
        t % 2 === 0 ? woodMat : accentTrimMat
      );
      tierRing.position.set(0, 0.62 + t * 0.34, 0);
      tierRing.rotation.y = Math.PI / 8;
      rootGroup.add(tierRing);
    }

    // Partitioned Sleeping Quadrants on Central Arena Floor
    addCappedWall(9.4, 1.3, 0.14, 0, 0.46, 0, { mat: partitionMat, castShadow: false });
    addCappedWall(0.14, 1.3, 9.4, 0, 0.46, 0, { mat: partitionMat, castShadow: false });
    for (const cx of [-4.4, -2.8, -1.2, 1.2, 2.8, 4.4]) {
      for (const cz of [-4.2, -1.8, 1.8, 4.2]) {
        if (Math.hypot(cx, cz) < radius - 3.6) {
          addCot(cx, 0.48, cz);
        }
      }
    }

    addMedicalBay(6.6, 0.48, -2.6, 2);
    addReliefRacks(6.4, 0.48, 2.4, 2);
    addSanitationBlock(-6.8, 0.48, -4.4, 3);

    // Grand Front Portico & Signboard + PWD Ramp
    const frontZ = radius * Math.cos(Math.PI / 8);
    addBox(8.6, 0.26, 3.0, 0, 3.7, frontZ + 1.4, concreteMat, { castShadow: true });
    addBox(8.7, 0.16, 3.1, 0, 3.9, frontZ + 1.4, accentTrimMat);
    for (const px of [-3.8, -1.3, 1.3, 3.8]) {
      addBox(0.32, 3.55, 0.32, px, 1.78, frontZ + 2.65, concreteMat, { castShadow: true });
    }
    addBox(6.8, 0.94, 0.14, 0, 4.35, frontZ + 3.0, signMat).receiveShadow = false;
    addPwdRamp(4.6, 0.07, 0.42, frontZ + 0.1, 3.1);

    // Multi-bay relief staging trucks on left apron
    for (let t = 0; t < spec.truckCount; t++) {
      addReliefTruck(-radius - 2.6, -2.5 + t * 5.2, Math.PI / 2);
    }
    addUtilityDeck(radius + 2.2, 0, -1.5);

    // Ribbed Octagonal Dome Roof + Skylight Lantern + 3D Rooftop Sign
    const domeLower = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius * 0.62, radius + 0.85, 1.9, 8)),
      roofPanelMat
    );
    domeLower.position.set(0, 4.95, 0);
    domeLower.rotation.y = Math.PI / 8;
    domeLower.castShadow = true;
    roofGroup.add(domeLower);

    const domeUpper = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius * 0.24, radius * 0.62, 1.25, 8)),
      roofPanelMat
    );
    domeUpper.position.set(0, 6.45, 0);
    domeUpper.rotation.y = Math.PI / 8;
    domeUpper.castShadow = true;
    roofGroup.add(domeUpper);

    const lantern = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, 0.45, 8)),
      roofSkylightMat
    );
    lantern.position.set(0, 7.22, 0);
    lantern.rotation.y = Math.PI / 8;
    roofGroup.add(lantern);

    for (let r = 0; r < 8; r++) {
      const ang = (r / 8) * Math.PI * 2 + Math.PI / 8;
      const rib = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.22, 0.24, radius * 0.95)),
        roofAccentMat
      );
      rib.position.set(Math.sin(ang) * radius * 0.48, 5.75, Math.cos(ang) * radius * 0.48);
      rib.rotation.y = ang;
      rib.rotation.x = -0.34;
      roofGroup.add(rib);
    }
    addRooftopSign(0, 7.55, 0.4, 7.6);

    roomLightCoords.push([-2.4, 3.4, -1.0], [6.4, 3.2, -2.5], [6.4, 3.2, 2.5]);
  } else if (spec.form === 'two-story-auditorium') {
    // FORM 3 (e.g. ec-lip-2 Lipa City Youth & Cultural Center Shelter):
    // Two-story modern civic auditorium + multi-gable pitched roof + front portico colonnade + glass lobby facade + side medical annex
    const W = 15.6 * spec.widthScale;
    const D = 11.8 * spec.depthScale;
    const floorH = 2.6;
    const totalH = 5.4;
    const annexW = 6.2;
    const annexD = 7.8;
    const annexX = ws * (W / 2 + annexW / 2 - 0.1);

    // Main 2-story plinth & auditorium floor
    addBox(W + 0.6, 0.34, D + 0.6, 0, 0.17, 0, plinthSlateMat, { castShadow: true });
    addBox(W - 0.5, 0.06, D - 0.5, 0, 0.37, 0, honeyOakFloorMat);

    // Rear & side two-story walls
    addCappedWall(W, totalH, 0.26, 0, 0.34, -D / 2);
    addCappedWall(0.26, totalH, D, -ws * (W / 2), 0.34, 0);

    // Cutaway right/annex & front glass curtain lobby facade
    addBox(W, 1.15, 0.24, 0, 0.92, D / 2, wallMat, { castShadow: true });
    addBox(0.24, 1.15, D, ws * (W / 2), 0.92, 0, wallMat, { castShadow: true });
    addBox(W, 0.07, 0.26, 0, 1.52, D / 2, wallCapMat, { parent: cutawayCapsGroup });
    addBox(0.26, 0.07, D, ws * (W / 2), 1.52, 0, wallCapMat, { parent: cutawayCapsGroup });

    // Upper 2F walls + tall glass lobby curtain wall (lifts on cutaway)
    addCappedWall(W * 0.32, totalH - 1.15, 0.24, -W * 0.34, 1.49, D / 2, {
      parent: upperCutawayGroup,
    });
    addCappedWall(W * 0.32, totalH - 1.15, 0.24, W * 0.34, 1.49, D / 2, {
      parent: upperCutawayGroup,
    });
    addBox(W * 0.36, totalH - 1.35, 0.16, 0, 1.49 + (totalH - 1.35) / 2, D / 2, glassWindowMat, {
      parent: upperCutawayGroup,
    });
    addBox(W * 0.38, 0.22, 0.28, 0, 0.34 + floorH, D / 2, darkAluminumMat, {
      parent: upperCutawayGroup,
    });
    addCappedWall(0.24, totalH - 1.15, D, ws * (W / 2), 1.49, 0, { parent: upperCutawayGroup });

    // Second-Story Rear Mezzanine Balcony inside auditorium
    addBox(W - 0.8, 0.24, 4.0, 0, 0.34 + floorH, -D / 2 + 2.1, concreteMat, {
      parent: upperCutawayGroup,
      castShadow: true,
    });
    addBox(W - 0.8, 0.9, 0.1, 0, 0.34 + floorH + 0.56, -D / 2 + 4.05, accentTrimMat, {
      parent: upperCutawayGroup,
    });

    // Auditorium Stage + Ground Hall Cots
    addBox(8.2, 0.44, 2.2, 0, 0.58, -D / 2 + 1.3, woodMat);
    for (let c = 0; c < spec.cotCols; c++) {
      const cx = -((spec.cotCols - 1) * 1.75) / 2 + c * 1.75;
      for (let r = 0; r < Math.min(3, spec.cotRows); r++) {
        addCot(cx, 0.4, -1.4 + r * 2.2);
      }
    }

    // Front Portico Colonnade (4 tall columns supporting classical canopy)
    addBox(W * 0.62, 0.28, 3.4, 0, 4.95, D / 2 + 1.65, concreteMat, { castShadow: true });
    addBox(W * 0.63, 0.18, 3.5, 0, 5.18, D / 2 + 1.65, accentTrimMat);
    for (const cx of [-4.2, -1.6, 1.6, 4.2]) {
      const col = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.22, 0.26, 4.6, 12)),
        concreteMat
      );
      col.position.set(cx, 2.55, D / 2 + 2.95);
      col.castShadow = true;
      rootGroup.add(col);
    }
    addBox(6.4, 0.9, 0.14, 0, 5.65, D / 2 + 3.4, signMat).receiveShadow = false;
    addPwdRamp(3.4 * ws, 0.07, 0.34, D / 2 + 0.1, 2.8);

    // Side Medical Annex Wing
    addBox(annexW + 0.4, 0.32, annexD + 0.4, annexX, 0.16, -1.2, plinthSlateMat, { castShadow: true });
    addBox(annexW - 0.3, 0.06, annexD - 0.3, annexX, 0.36, -1.2, porcelainTileFloorMat);
    addCappedWall(annexW, 2.85, 0.22, annexX, 0.32, -1.2 - annexD / 2);
    addCappedWall(0.22, 2.85, annexD, annexX + ws * (annexW / 2), 0.32, -1.2);
    addBox(annexW, 1.05, 0.22, annexX, 0.86, -1.2 + annexD / 2, wallMat, { castShadow: true });
    addBox(annexW, 0.07, 0.24, annexX, 1.42, -1.2 + annexD / 2, wallCapMat, {
      parent: cutawayCapsGroup,
    });
    addCappedWall(annexW, 1.8, 0.22, annexX, 1.38, -1.2 + annexD / 2, { parent: upperCutawayGroup });
    addMedicalBay(annexX, 0.39, -2.4, 2);
    addReliefRacks(annexX, 0.39, 1.2, 1);

    // Side annex pitched roof
    for (const side of [-1, 1]) {
      const aSlope = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(annexW + 0.8, 0.14, annexD * 0.56)),
        roofPanelMat
      );
      aSlope.position.set(annexX, 3.85, -1.2 + side * (annexD * 0.25));
      aSlope.rotation.x = side * 0.24;
      roofGroup.add(aSlope);
    }

    addAmbulance(annexX + ws * 1.4, 5.8, 0);
    addUtilityDeck(-ws * (W / 2 + 1.8), 0, 0);

    // Multi-Gable Pitched Roof on Two-Story Auditorium + 3D Rooftop Sign
    const gableW = (W + 1.2) / spec.gableCount;
    for (let g = 0; g < spec.gableCount; g++) {
      const gx = -(W + 1.2) / 2 + gableW / 2 + g * gableW;
      for (const side of [-1, 1]) {
        const slope = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(gableW * 0.56, 0.15, D + 1.2)),
          roofPanelMat
        );
        slope.position.set(gx + side * (gableW * 0.25), 0.34 + totalH + 0.72, 0);
        slope.rotation.z = -side * 0.34;
        slope.castShadow = true;
        roofGroup.add(slope);
      }
      addBox(0.24, 0.22, D + 1.1, gx, 0.34 + totalH + 1.32, 0, roofAccentMat, {
        parent: roofGroup,
      });
    }
    addRooftopSign(0, 0.34 + totalH + 1.65, 0.5, 7.6);

    roomLightCoords.push([0, 3.4, -1.2], [annexX, 2.7, -1.2], [0, 3.2, 3.5]);
  } else if (spec.form === 'barrel-vault-gym') {
    // FORM 4 (e.g. ec-tan-1 Tanauan City Gym & Evacuation Complex):
    // Barrel-vaulted municipal gymnasium with clerestory side windows + elevated covered walkway + multi-wing classroom/relief blocks
    const gymW = 13.6 * spec.widthScale;
    const gymD = 13.2 * spec.depthScale;
    const wingW = 5.4;
    const wingD = 10.4;
    const leftWingX = -(gymW / 2 + wingW / 2 + 1.2);
    const rightWingX = gymW / 2 + wingW / 2 + 1.2;

    // Main Gym Plinth & Court Floor
    addBox(gymW + 0.6, 0.34, gymD + 0.6, 0, 0.17, -0.4, plinthSlateMat, { castShadow: true });
    addBox(gymW - 0.6, 0.06, gymD - 0.6, 0, 0.37, -0.4, courtFloorMat);

    // Tall gym perimeter walls with clerestory ribbon windows
    addCappedWall(gymW, 4.1, 0.24, 0, 0.34, -0.4 - gymD / 2);
    addBox(gymW - 1.8, 0.78, 0.12, 0, 3.65, -0.4 - gymD / 2, glassWindowMat);

    // Side & front cutaway walls
    for (const sx of [-gymW / 2, gymW / 2]) {
      addBox(0.24, 1.1, gymD, sx, 0.89, -0.4, wallMat, { castShadow: true });
      addBox(0.26, 0.07, gymD, sx, 1.47, -0.4, wallCapMat, { parent: cutawayCapsGroup });
      addCappedWall(0.24, 3.0, gymD, sx, 1.44, -0.4, { parent: upperCutawayGroup });
      addBox(0.14, 0.82, gymD - 1.8, sx, 3.72, -0.4, glassWindowMat, { parent: upperCutawayGroup });
    }
    addBox(gymW, 1.1, 0.24, 0, 0.89, -0.4 + gymD / 2, wallMat, { castShadow: true });
    addBox(gymW, 0.07, 0.26, 0, 1.47, -0.4 + gymD / 2, wallCapMat, { parent: cutawayCapsGroup });
    addCappedWall(gymW, 3.0, 0.24, 0, 1.44, -0.4 + gymD / 2, { parent: upperCutawayGroup });

    // Cots on Gym Floor
    for (let c = 0; c < spec.cotCols; c++) {
      const cx = -((spec.cotCols - 1) * 1.65) / 2 + c * 1.65;
      for (let r = 0; r < Math.min(3, spec.cotRows); r++) {
        addCot(cx, 0.4, -3.4 + r * 2.35);
      }
    }

    // Flanking Multi-Wing Classroom & Relief Blocks connected by Elevated Covered Walkways
    for (const [wx, isRight] of [
      [leftWingX, false],
      [rightWingX, true],
    ] as [number, boolean][]) {
      addBox(wingW + 0.4, 0.34, wingD + 0.4, wx, 0.17, 0.2, plinthSlateMat, { castShadow: true });
      addBox(wingW - 0.4, 0.06, wingD - 0.4, wx, 0.37, 0.2, porcelainTileFloorMat);
      addCappedWall(wingW, 2.7, 0.2, wx, 0.34, 0.2 - wingD / 2);
      addCappedWall(0.2, 2.7, wingD, wx + (isRight ? wingW / 2 : -wingW / 2), 0.34, 0.2);
      addBox(wingW, 1.0, 0.2, wx, 0.84, 0.2 + wingD / 2, wallMat, { castShadow: true });
      addBox(wingW, 0.07, 0.22, wx, 1.37, 0.2 + wingD / 2, wallCapMat, {
        parent: cutawayCapsGroup,
      });
      addCappedWall(wingW, 1.7, 0.2, wx, 1.34, 0.2 + wingD / 2, { parent: upperCutawayGroup });

      // Wing roof
      addBox(wingW + 0.8, 0.18, wingD + 0.8, wx, 3.12, 0.2, roofPanelMat, {
        parent: roofGroup,
        castShadow: true,
      });
      // Elevated Covered Walkway linking wing to gym & front plaza
      const bridgeX = isRight ? gymW / 2 + 0.6 : -(gymW / 2 + 0.6);
      addBox(1.4, 0.34, 4.2, bridgeX, 0.17, 4.4, concreteMat, { castShadow: true });
      addBox(1.8, 0.16, 4.4, bridgeX, 2.95, 4.4, roofAccentMat, { parent: roofGroup });
    }

    addMedicalBay(leftWingX, 0.4, -1.8, 1);
    addSanitationBlock(leftWingX - 1.6, 0.4, 3.2, 2);
    addReliefRacks(rightWingX, 0.4, -1.6, 2);
    addReliefTruck(rightWingX + 3.6, 4.8, 0);

    // Front Canopy Walkway & PWD Ramp
    addBox(gymW + 3.8, 0.22, 2.6, 0, 3.15, -0.4 + gymD / 2 + 1.3, concreteMat, {
      castShadow: true,
    });
    addBox(6.8, 0.92, 0.14, 0, 3.65, -0.4 + gymD / 2 + 2.62, signMat).receiveShadow = false;
    addPwdRamp(2.6, 0.07, 0.34, -0.4 + gymD / 2 + 0.1, 2.8);

    // Barrel-Vaulted Roof (curved segmented arch along X) + 3D Rooftop Sign
    const barrelSegs = 10;
    const vaultR = gymW * 0.56;
    for (let s = 0; s < barrelSegs; s++) {
      const a0 = -0.78 + (s / barrelSegs) * 1.56;
      const a1 = -0.78 + ((s + 1) / barrelSegs) * 1.56;
      const am = (a0 + a1) / 2;
      const px = Math.sin(am) * vaultR;
      const py = 4.45 + (Math.cos(am) - Math.cos(0.78)) * vaultR * 0.95;
      const segW = (1.56 / barrelSegs) * vaultR + 0.14;
      const isSkylight = s === 4 || s === 5;
      const panel = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(segW, 0.14, gymD + 1.2)),
        isSkylight ? roofSkylightMat : roofPanelMat
      );
      panel.position.set(px, py, -0.4);
      panel.rotation.z = -am;
      panel.castShadow = true;
      roofGroup.add(panel);
    }
    addBox(0.32, 0.2, gymD + 1.0, 0, 6.45, -0.4, roofAccentMat, { parent: roofGroup });
    addRooftopSign(0, 6.72, 0.4, 7.6);

    roomLightCoords.push([0, 3.4, -1.0], [leftWingX, 2.7, 0], [rightWingX, 2.7, 0]);
  } else if (spec.form === 'u-school-quadrangle') {
    // FORM 5: U-Shaped Two-Story School Evacuation Complex + Central Quadrangle + Flagpole
    const wingW = 5.8;
    const wingD = 12.8 * spec.depthScale;
    const gap = 5.6;
    const leftX = -(gap / 2 + wingW / 2);
    const rightX = gap / 2 + wingW / 2;
    const wallH = 4.4;

    addPerimeterFence(wingW * 2 + gap + 5.0, wingD + 4.8, 5.8);

    // Central Paved Quadrangle + Flagpole
    addBox(gap + 1.2, 0.22, wingD, 0, 0.11, 0.2, sidewalkMat, { receiveShadow: true });
    addBox(1.4, 0.28, 1.4, 0, 0.26, 1.2, plinthSlateMat);
    addBox(0.09, 6.6, 0.09, 0, 3.6, 1.2, brushedSteelMat, { castShadow: true });
    addBox(1.2, 0.65, 0.04, 0.64, 6.4, 1.2, redMat);
    addBox(1.2, 0.32, 0.04, 0.64, 6.56, 1.2, cotBlueMat);

    // Connecting Rear 2F Wing
    addBox(gap + 1.2, 0.3, 4.0, 0, 0.15, -wingD / 2 + 2.0, plinthSlateMat);
    addBox(gap + 0.8, 0.06, 3.6, 0, 0.32, -wingD / 2 + 2.0, porcelainTileFloorMat);
    addCappedWall(gap + 1.0, wallH, 0.22, 0, 0.3, -wingD / 2);
    addBox(gap + 1.6, 0.18, 4.2, 0, 0.3 + wallH + 0.4, -wingD / 2 + 1.9, roofPanelMat, {
      parent: roofGroup,
      castShadow: true,
    });
    addRooftopSign(0, 0.3 + wallH + 0.75, -wingD / 2 + 2.4, 6.8);

    // Front Entry Sign Canopy + Ramp
    addBox(gap + 2.4, 0.22, 2.6, 0, 3.15, wingD / 2 - 0.6, concreteMat, { castShadow: true });
    addBox(5.8, 0.88, 0.14, 0, 3.62, wingD / 2 + 0.72, signMat).receiveShadow = false;
    addPwdRamp(1.8, 0.07, 0.28, wingD / 2 + 0.1, 2.6);

    for (const [wx, isLeft] of [
      [leftX, true],
      [rightX, false],
    ] as [number, boolean][]) {
      addBox(wingW + 0.4, 0.3, wingD + 0.4, wx, 0.15, 0, plinthSlateMat, { castShadow: true });
      addBox(wingW - 0.4, 0.06, wingD - 0.5, wx, 0.32, 0, honeyOakFloorMat);

      addCappedWall(0.22, wallH, wingD, isLeft ? wx - wingW / 2 : wx + wingW / 2, 0.3, 0);
      addCappedWall(wingW, wallH, 0.22, wx, 0.3, -wingD / 2);

      const innerX = isLeft ? wx + wingW / 2 : wx - wingW / 2;
      addBox(0.22, 1.05, wingD, innerX, 0.84, 0, wallMat, { castShadow: true });
      addBox(wingW, 1.05, 0.22, wx, 0.84, wingD / 2, wallMat, { castShadow: true });
      addBox(0.24, 0.07, wingD, innerX, 1.4, 0, wallCapMat, { parent: cutawayCapsGroup });
      addBox(wingW, 0.07, 0.24, wx, 1.4, wingD / 2, wallCapMat, { parent: cutawayCapsGroup });

      addCappedWall(0.22, wallH - 1.05, wingD, innerX, 1.38, 0, { parent: upperCutawayGroup });
      addCappedWall(wingW, wallH - 1.05, 0.22, wx, 1.38, wingD / 2, { parent: upperCutawayGroup });

      // 2-story classroom windows
      for (const wz of [-4.0, 0, 4.0]) {
        const outX = isLeft ? wx - wingW / 2 : wx + wingW / 2;
        addBox(0.26, 0.95, 2.2, outX, 1.7, wz, darkAluminumMat);
        addBox(0.1, 0.8, 2.0, outX, 1.7, wz, glassWindowMat);
        addBox(0.26, 0.95, 2.2, outX, 3.6, wz, darkAluminumMat);
        addBox(0.1, 0.8, 2.0, outX, 3.6, wz, glassWindowMat);
      }

      for (const pz of [-2.2, 2.2]) {
        addCappedWall(wingW - 0.6, 1.4, 0.16, wx, 0.34, pz, {
          mat: partitionMat,
          castShadow: false,
        });
        addBox(2.6, 0.8, 0.06, wx, 1.2, pz + 0.12, chalkboardMat);
      }

      for (const cz of [-4.2, -0.2, 4.0]) {
        addCot(wx - 1.2, 0.35, cz);
        addCot(wx + 1.2, 0.35, cz);
      }

      for (const side of [-1, 1]) {
        const roof = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(wingW * 0.62, 0.14, wingD + 1.2)),
          roofPanelMat
        );
        roof.position.set(wx + side * (wingW * 0.26), 0.3 + wallH + 0.62, 0);
        roof.rotation.z = -side * 0.28;
        roof.castShadow = true;
        roofGroup.add(roof);
      }
      addBox(0.3, 0.2, wingD + 1.0, wx, 0.3 + wallH + 1.25, 0, roofAccentMat, {
        parent: roofGroup,
      });
    }

    addMedicalBay(0, 0.35, -wingD / 2 + 2.0, 1);
    addReliefRacks(0, 0.35, -2.0, 1);
    addUtilityDeck(leftX - wingW / 2 - 1.7, 0, 0);

    roomLightCoords.push([leftX, 2.7, 0], [rightX, 2.7, 0], [0, 2.7, -4.5]);
  } else if (spec.form === 'elevated-coastal-l') {
    // FORM 6: L-Shaped Elevated Coastal/Lakeside Flood-Resilient Shelter + Solar Panels + Rescue Boat
    const mainW = 13.6 * spec.widthScale;
    const mainD = 10.6;
    const wingW = 6.2;
    const wingD = 6.6;
    const deckY = 1.15;
    const mainX = -2.0 * ws;
    const wingX = mainX + ws * (mainW / 2 + wingW / 2);

    // Concrete flood piers
    for (let px = mainX - mainW / 2 + 0.8; px <= mainX + mainW / 2 - 0.7; px += 4.0) {
      for (let pz = -mainD / 2 + 0.8; pz <= mainD / 2 - 0.7; pz += 4.5) {
        addBox(0.54, deckY, 0.54, px, deckY / 2, pz, concreteMat, { castShadow: true });
      }
    }
    for (const [px, pz] of [
      [wingX - wingW / 3, -2.2 - wingD / 3],
      [wingX + wingW / 3, -2.2 - wingD / 3],
      [wingX - wingW / 3, -2.2 + wingD / 3],
      [wingX + wingW / 3, -2.2 + wingD / 3],
    ]) {
      addBox(0.54, deckY, 0.54, px, deckY / 2, pz, concreteMat, { castShadow: true });
    }

    // L-shaped elevated deck slab
    addBox(mainW + 0.6, 0.28, mainD + 0.6, mainX, deckY - 0.1, 0, plinthSlateMat, { castShadow: true });
    addBox(wingW + 0.4, 0.28, wingD + 0.4, wingX, deckY - 0.1, -2.0, plinthSlateMat, {
      castShadow: true,
    });
    addBox(mainW - 0.5, 0.06, mainD - 0.6, mainX, deckY + 0.07, 0, honeyOakFloorMat);
    addBox(wingW - 0.5, 0.06, wingD - 0.5, wingX, deckY + 0.07, -2.0, porcelainTileFloorMat);

    // Perimeter raised walls & cutaway front
    addCappedWall(mainW + wingW, 2.75, 0.24, mainX + ws * (wingW / 2), deckY + 0.04, -mainD / 2);
    addCappedWall(0.24, 2.75, mainD, mainX - ws * (mainW / 2), deckY + 0.04, 0);

    addBox(mainW, 1.05, 0.24, mainX, deckY + 0.58, mainD / 2, wallMat, { castShadow: true });
    addBox(wingW, 1.05, 0.24, wingX, deckY + 0.58, -2.0 + wingD / 2, wallMat, { castShadow: true });
    addBox(0.24, 1.05, wingD, wingX + ws * (wingW / 2), deckY + 0.58, -2.0, wallMat, {
      castShadow: true,
    });

    addBox(mainW, 0.07, 0.26, mainX, deckY + 1.14, mainD / 2, wallCapMat, {
      parent: cutawayCapsGroup,
    });
    addBox(wingW, 0.07, 0.26, wingX, deckY + 1.14, -2.0 + wingD / 2, wallCapMat, {
      parent: cutawayCapsGroup,
    });
    addBox(0.26, 0.07, wingD, wingX + ws * (wingW / 2), deckY + 1.14, -2.0, wallCapMat, {
      parent: cutawayCapsGroup,
    });

    addCappedWall(mainW, 1.7, 0.24, mainX, deckY + 1.1, mainD / 2, { parent: upperCutawayGroup });
    addCappedWall(wingW, 1.7, 0.24, wingX, deckY + 1.1, -2.0 + wingD / 2, {
      parent: upperCutawayGroup,
    });
    addCappedWall(0.24, 1.7, wingD, wingX + ws * (wingW / 2), deckY + 1.1, -2.0, {
      parent: upperCutawayGroup,
    });

    // Flood stairs + extended PWD ramp
    for (let st = 0; st < 5; st++) {
      addBox(3.2, 0.22, 0.44, mainX - 1.6 * ws, 0.11 + st * 0.21, mainD / 2 + 2.0 - st * 0.44, concreteMat, {
        castShadow: true,
      });
    }
    addPwdRamp(mainX + 2.2 * ws, 0.08, deckY + 0.04, mainD / 2 + 0.1, 4.0);
    addBox(6.4, 0.22, 2.8, mainX, deckY + 2.9, mainD / 2 + 1.4, concreteMat, { castShadow: true });
    addBox(6.0, 0.9, 0.14, mainX, deckY + 3.45, mainD / 2 + 2.82, signMat).receiveShadow = false;

    for (let c = 0; c < spec.cotCols; c++) {
      const cx = mainX - ((spec.cotCols - 1) * 1.65) / 2 + c * 1.65;
      for (let r = 0; r < Math.min(3, spec.cotRows); r++) {
        addCot(cx, deckY + 0.1, -3.2 + r * 2.2);
      }
    }
    addMedicalBay(wingX, deckY + 0.1, -2.6, 2);
    addReliefRacks(wingX, deckY + 0.1, 0.6, 1);
    addSanitationBlock(mainX - ws * (mainW / 2 - 1.2), deckY + 0.1, 3.6, 2);

    // Rescue boat slipway pad + elevated utility platform
    addBox(3.6, 0.14, 5.0, wingX + ws * 1.6, 0.07, 4.0, plinthSlateMat);
    addBox(1.55, 0.45, 3.5, wingX + ws * 1.6, 0.5, 4.0, orangeBoatMat, { castShadow: true });
    addBox(1.15, 0.25, 2.3, wingX + ws * 1.6, 0.78, 4.0, whiteFabricMat);
    addBox(3.4, deckY, 6.2, mainX - ws * (mainW / 2 + 2.0), deckY / 2, 0, concreteMat, {
      castShadow: true,
    });
    addUtilityDeck(mainX - ws * (mainW / 2 + 2.0), deckY, 0);

    // Pitched L-roof + solar panels + 3D rooftop sign
    for (const side of [-1, 1]) {
      const slope = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(mainW + 1.2, 0.14, mainD * 0.58)),
        roofPanelMat
      );
      slope.position.set(mainX, deckY + 3.65, side * (mainD * 0.26));
      slope.rotation.x = side * 0.26;
      slope.castShadow = true;
      roofGroup.add(slope);

      const wingSlope = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(wingW + 1.0, 0.14, wingD * 0.58)),
        roofPanelMat
      );
      wingSlope.position.set(wingX, deckY + 3.55, -2.0 + side * (wingD * 0.26));
      wingSlope.rotation.x = side * 0.24;
      roofGroup.add(wingSlope);
    }
    for (let sp = 0; sp < 4; sp++) {
      const panel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.08, 1.75)), solarMat);
      panel.position.set(mainX - 3.6 + sp * 2.4, deckY + 3.92, 2.4);
      panel.rotation.x = 0.26;
      roofGroup.add(panel);
    }
    addBox(mainW - 1.4, 0.2, 0.36, mainX, deckY + 4.55, 0, roofAccentMat, { parent: roofGroup });
    addRooftopSign(mainX, deckY + 4.82, 0.1, 6.8);

    roomLightCoords.push([mainX, deckY + 2.4, -1.6], [wingX, deckY + 2.4, -2.0]);
  } else if (spec.form === 'twin-span-hall') {
    // FORM 7: Twin-Span Barangay Multi-Purpose Hall + Breezeway Pergola + Half-Court Apron
    const spanW = 7.4 * spec.widthScale;
    const spanD = 12.2 * spec.depthScale;
    const gap = 2.6;
    const leftX = -(gap / 2 + spanW / 2);
    const rightX = gap / 2 + spanW / 2;

    addBox(spanW * 2 + gap + 0.8, 0.3, spanD + 0.8, 0, 0.15, 0, plinthSlateMat, {
      castShadow: true,
    });
    addBox(spanW - 0.5, 0.06, spanD - 0.6, leftX, 0.33, 0, honeyOakFloorMat);
    addBox(spanW - 0.5, 0.06, spanD - 0.6, rightX, 0.33, 0, porcelainTileFloorMat);
    addBox(gap + 0.4, 0.06, spanD - 0.8, 0, 0.33, 0, sidewalkMat);

    for (const [sx, isLeft] of [
      [leftX, true],
      [rightX, false],
    ] as [number, boolean][]) {
      addCappedWall(spanW, 2.85, 0.22, sx, 0.3, -spanD / 2);
      addCappedWall(0.22, 2.85, spanD, sx + (isLeft ? -spanW / 2 : spanW / 2), 0.3, 0);
      addBox(spanW, 1.05, 0.22, sx, 0.83, spanD / 2, wallMat, { castShadow: true });
      addBox(spanW, 0.07, 0.24, sx, 1.38, spanD / 2, wallCapMat, { parent: cutawayCapsGroup });
      addCappedWall(spanW, 1.8, 0.22, sx, 1.35, spanD / 2, { parent: upperCutawayGroup });

      for (const side of [-1, 1]) {
        const slope = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(spanW * 0.58, 0.14, spanD + 1.0)),
          roofPanelMat
        );
        slope.position.set(sx + side * (spanW * 0.25), 3.75, 0);
        slope.rotation.z = -side * 0.28;
        slope.castShadow = true;
        roofGroup.add(slope);
      }
      addBox(0.26, 0.2, spanD + 0.9, sx, 4.42, 0, roofAccentMat, { parent: roofGroup });
    }

    // Center breezeway pergola beams + rooftop bridge sign
    for (let z = -spanD / 2 + 1; z <= spanD / 2 - 1; z += 2.2) {
      addBox(gap + 0.4, 0.14, 0.24, 0, 3.15, z, roofTrimMat, { parent: roofGroup });
    }
    addBox(6.2, 0.9, 0.14, 0, 3.55, spanD / 2 + 1.8, signMat).receiveShadow = false;
    addPwdRamp(0, 0.07, 0.3, spanD / 2 + 0.1, 2.6);
    addRooftopSign(0, 4.7, 0.2, 6.8);

    for (const cx of [leftX - 1.6, leftX + 0.2, leftX + 1.8]) {
      for (const cz of [-3.6, -1.2, 1.2, 3.6]) {
        addCot(cx, 0.36, cz);
      }
    }
    addMedicalBay(rightX, 0.36, -3.0, 2);
    addReliefRacks(rightX, 0.36, 1.6, 2);
    addSanitationBlock(leftX - 1.8, 0.36, -4.6, 2);
    addUtilityDeck(leftX - spanW / 2 - 1.7, 0, 0);

    roomLightCoords.push([leftX, 2.7, 0], [rightX, 2.7, 0]);
  } else {
    // FORM 8: L-Wing Municipal Command & Evacuation Complex
    const mainW = 14.2 * spec.widthScale;
    const mainD = 12.0 * spec.depthScale;
    const wingW = 7.2;
    const wingD = 7.4;
    const mainX = -2.2 * ws;
    const wingX = mainX + ws * (mainW / 2 + wingW / 2);

    addBox(mainW + 0.4, 0.32, mainD + 0.4, mainX, 0.16, 0, plinthSlateMat, { castShadow: true });
    addBox(wingW + 0.4, 0.32, wingD + 0.4, wingX, 0.16, -2.3, plinthSlateMat, {
      castShadow: true,
    });

    addBox(mainW - 0.6, 0.06, mainD - 0.8, mainX, 0.35, 0, honeyOakFloorMat);
    addBox(wingW - 0.5, 0.06, wingD - 0.5, wingX, 0.35, -2.3, porcelainTileFloorMat);

    addCappedWall(mainW + wingW, 2.85, 0.24, mainX + ws * (wingW / 2), 0.32, -mainD / 2);
    addCappedWall(0.24, 2.85, mainD, mainX - ws * (mainW / 2), 0.32, 0);

    for (const wx of [mainX - 4.0, mainX, mainX + 4.0]) {
      addBox(2.2, 1.1, 0.28, wx, 2.1, -mainD / 2, darkAluminumMat);
      addBox(1.96, 0.9, 0.1, wx, 2.1, -mainD / 2, glassWindowMat);
    }

    const rightEdgeX = wingX + ws * (wingW / 2);
    const midWingZ = -2.3 + wingD / 2;
    addBox(mainW, 1.1, 0.24, mainX, 0.87, mainD / 2, wallMat, { castShadow: true });
    addBox(0.24, 1.1, 4.6, mainX + ws * (mainW / 2), 0.87, 3.8, wallMat, { castShadow: true });
    addBox(wingW, 1.1, 0.24, wingX, 0.87, midWingZ, wallMat, { castShadow: true });
    addBox(0.24, 1.1, wingD, rightEdgeX, 0.87, -2.3, wallMat, { castShadow: true });

    addBox(mainW, 0.07, 0.28, mainX, 1.455, mainD / 2, wallCapMat, { parent: cutawayCapsGroup });
    addBox(0.28, 0.07, 4.6, mainX + ws * (mainW / 2), 1.455, 3.8, wallCapMat, {
      parent: cutawayCapsGroup,
    });
    addBox(wingW, 0.07, 0.28, wingX, 1.455, midWingZ, wallCapMat, { parent: cutawayCapsGroup });
    addBox(0.28, 0.07, wingD, rightEdgeX, 1.455, -2.3, wallCapMat, { parent: cutawayCapsGroup });

    addCappedWall(mainW, 1.75, 0.24, mainX, 1.42, mainD / 2, { parent: upperCutawayGroup });
    addCappedWall(0.24, 1.75, 4.6, mainX + ws * (mainW / 2), 1.42, 3.8, {
      parent: upperCutawayGroup,
    });
    addCappedWall(wingW, 1.75, 0.24, wingX, 1.42, midWingZ, { parent: upperCutawayGroup });
    addCappedWall(0.24, 1.75, wingD, rightEdgeX, 1.42, -2.3, { parent: upperCutawayGroup });

    // Ambulance Portico + Ramp + Signboard
    addBox(6.6, 0.22, 3.3, mainX, 3.14, mainD / 2 + 1.6, concreteMat, { castShadow: true });
    addBox(6.7, 0.16, 3.4, mainX, 3.3, mainD / 2 + 1.6, accentTrimMat);
    for (const px of [mainX - 2.9, mainX + 2.9]) {
      addBox(0.32, 3.05, 0.32, px, 1.54, mainD / 2 + 2.95, concreteMat, { castShadow: true });
    }
    addBox(6.1, 0.92, 0.14, mainX, 3.74, mainD / 2 + 3.3, signMat).receiveShadow = false;
    addPwdRamp(mainX + 2.4 * ws, 0.07, 0.32, mainD / 2 + 0.1, 3.0);

    for (let c = 0; c < spec.cotCols; c++) {
      const cx = mainX - ((spec.cotCols - 1) * 1.68) / 2 + c * 1.68;
      for (let r = 0; r < Math.min(3, spec.cotRows); r++) {
        addCot(cx, 0.38, -3.8 + r * 2.3);
      }
    }
    addMedicalBay(wingX, 0.38, -2.8, 2);
    addReliefRacks(mainX + ws * 3.8, 0.38, 2.8, 2);
    addSanitationBlock(mainX - ws * 5.2, 0.38, 4.2, 2);
    addUtilityDeck(mainX - ws * (mainW / 2 + 1.7), 0, 0);
    if (spec.hasAmbulanceBay) {
      addAmbulance(wingX + ws * 1.2, 5.4, 0);
    }

    // L-Shaped Pitched Roof + Solar Panels + 3D Rooftop Sign
    for (const side of [-1, 1]) {
      const mainSlope = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(mainW + 1.2, 0.14, mainD * 0.58)),
        roofPanelMat
      );
      mainSlope.position.set(mainX, 3.92, side * (mainD * 0.26));
      mainSlope.rotation.x = side * 0.26;
      mainSlope.castShadow = true;
      roofGroup.add(mainSlope);

      const wingSlope = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(wingW + 1.2, 0.14, wingD * 0.58)),
        roofPanelMat
      );
      wingSlope.position.set(wingX, 3.84, -2.3 + side * (wingD * 0.26));
      wingSlope.rotation.x = side * 0.25;
      wingSlope.castShadow = true;
      roofGroup.add(wingSlope);
    }
    addBox(mainW - 1.4, 0.2, 0.36, mainX, 4.86, 0, roofAccentMat, { parent: roofGroup });
    addRooftopSign(mainX, 5.15, 0.2, 7.2);

    if (spec.hasSolarPanels) {
      for (let sp = 0; sp < 4; sp++) {
        const panel = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(2.2, 0.08, 1.8)),
          solarMat
        );
        panel.position.set(mainX - 3.6 + sp * 2.4, 4.18, 2.65);
        panel.rotation.x = 0.26;
        roofGroup.add(panel);
      }
    }

    roomLightCoords.push([mainX, 2.75, -2.0], [wingX, 2.75, -2.6]);
  }

  // --- LAYERED ORGANIC MULTI-CLUSTER TREES ---
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.26, 2.25, 10));
  const clusterGeos = [
    trackGeo(new THREE.IcosahedronGeometry(1.05, 1)),
    trackGeo(new THREE.IcosahedronGeometry(0.84, 1)),
    trackGeo(new THREE.IcosahedronGeometry(0.76, 1)),
  ];
  const shadowPlaneGeo = trackGeo(new THREE.PlaneGeometry(4.2, 4.2));

  const jitterX = ((spec.seed % 7) - 3) * 0.28;
  const treeCoords: [number, number, number][] = isUrban
    ? [
        [-16.4, 6.4, 0.96],
        [16.4, 6.4, 0.96],
        [-16.8, -4.8, 1.02],
        [16.8, -4.8, 1.0],
      ]
    : [
        [-16.2 + jitterX, -5.6, 1.05],
        [-16.4, 5.0, 0.95],
        [16.0 - jitterX, -5.4, 1.02],
        [16.2, 5.0, 1.08],
        [13.4, 8.6, 0.92],
        [-13.6, 8.6, 0.98],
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

  return {
    spec,
    roomLabels,
    rootGroup,
    roofGroup,
    upperCutawayGroup,
    cutawayCapsGroup,
    roofFadableMats,
    roofPanelMat,
    roofSkylightMat,
    roomLightCoords,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
