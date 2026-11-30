import { EvacuationCenter, ShelterArchetype, ShelterTerrain } from '../types/resilink';

export type FacilityBuildingForm =
  | 'curved-court-annex'
  | 'octagonal-arena'
  | 'two-story-auditorium'
  | 'barrel-vault-gym'
  | 'u-school-quadrangle'
  | 'elevated-coastal-l'
  | 'twin-span-hall'
  | 'l-civic-complex';

export interface FacilityArchSpec {
  id: string;
  form: FacilityBuildingForm;
  formLabel: string;
  legacyArchetype: ShelterArchetype;
  terrain: ShelterTerrain;
  terrainLabel: string;
  seed: number;
  widthScale: number;
  depthScale: number;
  heightScale: number;
  wingSide: -1 | 1;
  bayCount: number;
  trussCount: number;
  gableCount: number;
  cotCols: number;
  cotRows: number;
  partitionCount: number;
  wallTintHex: string;
  roofHex: string;
  accentHex: string;
  plinthHex: string;
  courtFloorHex: string;
  hasSolarPanels: boolean;
  hasBleachers: boolean;
  hasStage: boolean;
  hasAmbulanceBay: boolean;
  hasReliefTrucks: boolean;
  truckCount: number;
  hasRescueBoat: boolean;
  hasPerimeterFence: boolean;
  hasFlagpole: boolean;
  hasKitchen: boolean;
  hasPower: boolean;
  hasWater: boolean;
  hasMedical: boolean;
  hasSanitation: boolean;
  rooftopSignText: string;
  signSubtext: string;
}

export function hashCenterId(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function deriveShelterTerrain(center: EvacuationCenter): ShelterTerrain {
  if (center.terrain) return center.terrain;
  const hay = `${center.centerName} ${center.address} ${center.municipality}`.toLowerCase();
  if (
    /taal|talisay|laurel|agoncillo|balete|san nicolas|santa teresita|alitagtag|mataasnakahoy|cuenca|ambulong/.test(
      hay
    )
  ) {
    return 'lakeside';
  }
  if (
    /nasugbu|lian|calatagan|balayan|calaca|lemery|bauan|mabini|tingloy|san juan|lobo|san luis|laiya|anilao|matabungkay|wawa|marikaban/.test(
      hay
    )
  ) {
    return 'coastal';
  }
  if (/river|pansipit|sabang|calumpang|butong/.test(hay)) {
    return 'riverfront';
  }
  if (/batangas city|lipa city|tanauan city|santo tomas|sto\. tomas|calaca city/.test(hay)) {
    return 'urban';
  }
  return 'inland';
}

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

const TERRAIN_LABELS: Record<ShelterTerrain, string> = {
  coastal: 'Batangas Coastal Bayfront',
  lakeside: 'Taal Lakeshore',
  riverfront: 'Riverfront Embankment',
  urban: 'Urban Poblacion Arterial',
  inland: 'Batangas Highland / Inland',
};

const FORM_LABELS: Record<FacilityBuildingForm, string> = {
  'curved-court-annex': 'Curved Steel-Truss Court & Municipal Annex',
  'octagonal-arena': 'Octagonal Civic Arena & Ribbed Dome',
  'two-story-auditorium': 'Two-Story Portico Civic Auditorium',
  'barrel-vault-gym': 'Barrel-Vault Gymnasium & Relief Wings',
  'u-school-quadrangle': 'U-Shaped Two-Story School Quadrangle',
  'elevated-coastal-l': 'L-Shaped Elevated Flood-Resilient Shelter',
  'twin-span-hall': 'Twin-Span Barangay Multi-Purpose Hall',
  'l-civic-complex': 'L-Wing Municipal Command & Evacuation Complex',
};

// Curated explicit overrides + rich deterministic assignment across all 70+ facilities
const EXPLICIT_FORM_OVERRIDES: Record<string, FacilityBuildingForm> = {
  'ec-6': 'curved-court-annex', // Malvar Municipal Covered Court Shelter
  'ec-btc-2': 'octagonal-arena', // Batangas City Sports Coliseum Shelter
  'ec-lip-2': 'two-story-auditorium', // Lipa City Youth & Cultural Center Shelter
  'ec-tan-1': 'barrel-vault-gym', // Tanauan City Gym & Evacuation Complex
  'ec-st-2': 'octagonal-arena', // Sto. Tomas City Sports Complex Shelter
  'ec-2': 'two-story-auditorium', // Mataasnakahoy Evacuation Center
  'ec-bal-1': 'octagonal-arena', // Balayan Cultural & Sports Complex
  'ec-nas-1': 'barrel-vault-gym', // Nasugbu Municipal Gym & Evacuation Complex
  'ec-ros-1': 'barrel-vault-gym', // Rosario Municipal Gymnasium Evacuation Center
  'ec-lem-1': 'two-story-auditorium', // Lemery Civic Center & Evacuation Complex
  'ec-bau-1': 'u-school-quadrangle', // Bauan Technical High School Gymnasium
  'ec-3': 'u-school-quadrangle', // Lipa Central Evacuation Center
  'ec-ago-2': 'u-school-quadrangle', // Agoncillo Central School Evacuation Wing
  'ec-bal-2': 'u-school-quadrangle', // Balayan East Central School Shelter
  'ec-sjo-2': 'u-school-quadrangle', // San Jose Banay-Banay Central School Shelter
  'ec-cue-1': 'two-story-auditorium', // Cuenca Municipal Auditorium
  'ec-taa-1': 'two-story-auditorium', // Taal Heritage Cultural & Evacuation Center
  'ec-tay-1': 'two-story-auditorium', // Taysan Municipal Auditorium
  'ec-pgr-1': 'two-story-auditorium', // Padre Garcia Cultural & Evacuation Center
  'ec-ali-1': 'barrel-vault-gym', // Alitagtag Municipal Gymnasium
  'ec-iba-1': 'barrel-vault-gym', // Ibaan Recto Gymnasium
  'ec-lob-1': 'barrel-vault-gym', // Lobo Municipal Gymnasium
  'ec-spas-1': 'barrel-vault-gym', // San Pascual Municipal Gymnasium
  'ec-sjo-1': 'barrel-vault-gym', // San Jose Municipal Sports & Evacuation Center
  'ec-tuy-1': 'barrel-vault-gym', // Tuy Municipal Sports & Evacuation Center
  'ec-lia-1': 'octagonal-arena', // Lian Municipal Sports & Evacuation Complex
  'ec-1': 'l-civic-complex', // Sto. Tomas City Evacuation Center
  'ec-btc-3': 'l-civic-complex', // Bolbok Regional Evacuation Complex
  'ec-mal-2': 'l-civic-complex', // Luta Norte Regional Evacuation Center
  'ec-clc-1': 'l-civic-complex', // Calaca City Multi-Purpose Evacuation Center
  'ec-clt-1': 'l-civic-complex', // Calatagan Municipal Evacuation & Civic Center
  'ec-lem-2': 'l-civic-complex', // Payapa Ilaya Regional Evacuation Shelter
  'ec-sjn-1': 'l-civic-complex', // San Juan Municipal Evacuation & Civic Complex
  'ec-4': 'elevated-coastal-l', // Batangas City Riverside Community Evacuation Center
  'ec-5': 'elevated-coastal-l', // Agoncillo Pansipit Socio-Civic Center
  'ec-lau-1': 'elevated-coastal-l', // Laurel Municipal Evacuation & Taal Response Hub
  'ec-tal-1': 'elevated-coastal-l', // Talisay Municipal Evacuation & Resettlement Center
  'ec-tan-2': 'elevated-coastal-l', // Ambulong Lakeshore Evacuation Center
  'ec-mab-1': 'elevated-coastal-l', // Mabini Municipal Evacuation & Maritime Hub
  'ec-tin-1': 'elevated-coastal-l', // Tingloy Island Municipal Evacuation Center
  'ec-sjn-2': 'elevated-coastal-l', // Laiya Aplaya Coastal Evacuation Center
  'ec-nas-2': 'elevated-coastal-l', // Wawa Coastal Resilience Evacuation Hall
  'ec-bau-2': 'elevated-coastal-l', // San Roque Coastal Evacuation Center
  'ec-lip-3': 'twin-span-hall', // Lodlod Multi-Purpose Evacuation Facility
  'ec-clc-2': 'twin-span-hall', // Dacanlao Civic & Relief Shelter
  'ec-iba-2': 'twin-span-hall', // Talaibon Multi-Purpose Evacuation Hall
  'ec-pgr-2': 'twin-span-hall', // Pansol Multi-Purpose Barangay Shelter
  'ec-spas-2': 'twin-span-hall', // Alalum Multi-Purpose Evacuation Center
  'ec-ster-1': 'twin-span-hall', // Santa Teresita Municipal Civic & Evacuation Hall
  'ec-tuy-2': 'twin-span-hall', // Rillo Multi-Purpose Barangay Shelter
  'ec-blt-2': 'elevated-coastal-l', // Malabanan Lakeside Evacuation Hall
  'ec-clt-2': 'elevated-coastal-l', // Lucsuhin Coastal Resilience Shelter
  'ec-lia-2': 'elevated-coastal-l', // Matabungkay Coastal Evacuation Center
  'ec-lob-2': 'elevated-coastal-l', // Fabrica Coastal & Flood Shelter
  'ec-mab-2': 'elevated-coastal-l', // Anilao Proper Multi-Purpose Shelter
  'ec-slu-2': 'elevated-coastal-l', // Muzon Coastal Evacuation Facility
  'ec-snic-1': 'elevated-coastal-l', // San Nicolas Municipal Evacuation & Taal Shelter
  'ec-snic-2': 'elevated-coastal-l', // Pansipit Lakeside Evacuation Hall
  'ec-taa-2': 'elevated-coastal-l', // Butong Riverside Evacuation Shelter
  'ec-tin-2': 'elevated-coastal-l', // Marikaban Coastal Safe Haven
};

function selectBuildingForm(center: EvacuationCenter, seed: number, terrain: ShelterTerrain): FacilityBuildingForm {
  if (EXPLICIT_FORM_OVERRIDES[center.id]) {
    return EXPLICIT_FORM_OVERRIDES[center.id];
  }
  const hay = `${center.centerName} ${center.facilities}`.toLowerCase();
  if (/coliseum|arena/.test(hay)) return 'octagonal-arena';
  if (/auditorium|cultural|heritage|youth/.test(hay)) return 'two-story-auditorium';
  if (/gymnasium|gym\b|sports/.test(hay)) return 'barrel-vault-gym';
  if (/school|elementary|high school|academy|college|wing/.test(hay)) return 'u-school-quadrangle';
  if (/covered court|court/.test(hay)) {
    return seed % 3 === 0 ? 'twin-span-hall' : 'curved-court-annex';
  }
  if (terrain === 'coastal' || terrain === 'lakeside' || terrain === 'riverfront') {
    return seed % 2 === 0 ? 'elevated-coastal-l' : 'twin-span-hall';
  }
  if (/multi-purpose|barangay/.test(hay)) {
    return 'twin-span-hall';
  }
  const fallbackPool: FacilityBuildingForm[] = [
    'l-civic-complex',
    'twin-span-hall',
    'barrel-vault-gym',
    'two-story-auditorium',
  ];
  return fallbackPool[seed % fallbackPool.length];
}

const WALL_TINTS = [
  '#F2EFE9',
  '#ECEFF4',
  '#F4EFE6',
  '#E8EEF2',
  '#F5F0E8',
  '#EAECEF',
  '#EEF2F6',
  '#F3EDE2',
];

const ROOF_PALETTE = [
  '#1E3A5F',
  '#334155',
  '#1F4E5F',
  '#7C2D12',
  '#0F4C81',
  '#274C3E',
  '#3B2F4A',
  '#2C3E50',
];

const ACCENT_PALETTE = [
  '#F59E0B',
  '#10B981',
  '#0EA5E9',
  '#E11D48',
  '#EA580C',
  '#14B8A6',
  '#6366F1',
  '#D97706',
];

const COURT_FLOOR_PALETTE = ['#2B5B4C', '#1E4E68', '#5B2B3A', '#3B4252', '#2E4C3E'];

export function getFacilityArchitectureSpec(center: EvacuationCenter): FacilityArchSpec {
  const seed = hashCenterId(`${center.id}::${center.municipality}::${center.centerName}`);
  const terrain = deriveShelterTerrain(center);
  const legacyArchetype = deriveShelterArchetype(center);
  const form = selectBuildingForm(center, seed, terrain);

  const cap = Math.max(80, Number(center.capacity || 150));
  const capNorm = Math.max(0.84, Math.min(1.38, cap / 220));
  // Subtle unique jitter per facility so no two shelters share exact dimensions
  const jitterW = ((seed % 9) - 4) * 0.028;
  const jitterD = (((seed >> 4) % 9) - 4) * 0.026;
  const jitterH = (((seed >> 8) % 7) - 3) * 0.025;

  const wingSide: -1 | 1 = center.id === 'ec-6' ? 1 : (seed % 2 === 0 ? 1 : -1);
  const bayCount = Math.max(3, Math.min(7, Math.round(cap / 85) + (seed % 2)));
  const trussCount = Math.max(4, Math.min(8, 4 + (seed % 4)));
  const gableCount = Math.max(2, Math.min(4, 2 + (seed % 3)));

  const cotCols = Math.max(3, Math.min(7, Math.round(cap / 75) + (seed % 2)));
  const cotRows = Math.max(2, Math.min(5, Math.round(cap / 130) + 1));
  const partitionCount = Math.max(2, Math.min(6, Math.floor(cap / 90) + 1));

  const facStr = (center.facilities || '').toLowerCase();
  const hasSolarPanels =
    /solar|power|generator/.test(facStr) ||
    form === 'elevated-coastal-l' ||
    form === 'l-civic-complex' ||
    seed % 3 === 0;
  const hasBleachers =
    form === 'curved-court-annex' || form === 'octagonal-arena' || form === 'barrel-vault-gym';
  const hasStage =
    form === 'curved-court-annex' || form === 'two-story-auditorium' || form === 'twin-span-hall';
  const hasAmbulanceBay =
    center.id === 'ec-6' ||
    form === 'l-civic-complex' ||
    form === 'two-story-auditorium' ||
    form === 'curved-court-annex' ||
    /medical|clinic|triage|first aid/.test(facStr);
  const hasReliefTrucks =
    center.id === 'ec-btc-2' || cap >= 260 || form === 'octagonal-arena' || form === 'barrel-vault-gym';
  const truckCount = center.id === 'ec-btc-2' ? 3 : cap >= 400 ? 2 : 1;
  const hasRescueBoat =
    terrain === 'coastal' || terrain === 'lakeside' || terrain === 'riverfront' || form === 'elevated-coastal-l';
  const hasPerimeterFence =
    center.id === 'ec-6' || form === 'curved-court-annex' || form === 'u-school-quadrangle' || seed % 2 === 1;
  const hasFlagpole =
    form === 'u-school-quadrangle' || form === 'two-story-auditorium' || form === 'l-civic-complex' || seed % 4 === 0;

  const roofHex = center.roofColor || ROOF_PALETTE[seed % ROOF_PALETTE.length];
  const accentHex = center.accentColor || ACCENT_PALETTE[(seed >> 3) % ACCENT_PALETTE.length];

  return {
    id: center.id,
    form,
    formLabel: FORM_LABELS[form],
    legacyArchetype,
    terrain,
    terrainLabel: TERRAIN_LABELS[terrain],
    seed,
    widthScale: Math.max(0.84, Math.min(1.28, capNorm * 0.92 + jitterW)),
    depthScale: Math.max(0.86, Math.min(1.22, 0.96 + jitterD)),
    heightScale: Math.max(0.9, Math.min(1.18, 1.0 + jitterH)),
    wingSide,
    bayCount,
    trussCount,
    gableCount,
    cotCols,
    cotRows,
    partitionCount,
    wallTintHex: WALL_TINTS[seed % WALL_TINTS.length],
    roofHex,
    accentHex,
    plinthHex: seed % 2 === 0 ? '#1E293B' : '#263348',
    courtFloorHex: COURT_FLOOR_PALETTE[(seed >> 5) % COURT_FLOOR_PALETTE.length],
    hasSolarPanels,
    hasBleachers,
    hasStage,
    hasAmbulanceBay,
    hasReliefTrucks,
    truckCount,
    hasRescueBoat,
    hasPerimeterFence,
    hasFlagpole,
    hasKitchen: /kitchen|mess|food|cooking|relief/.test(facStr) || cap >= 220,
    hasPower: /power|generator|solar/.test(facStr) || true,
    hasWater: /water|potable/.test(facStr) || true,
    hasMedical: /first aid|medical|clinic|triage|health/.test(facStr) || true,
    hasSanitation: /toilet|washroom|restroom|sanitation/.test(facStr) || true,
    rooftopSignText: center.centerName,
    signSubtext: `AGAPAY BATANGAS · ${center.municipality.toUpperCase()}`,
  };
}
