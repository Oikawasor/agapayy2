import { EvacuationCenter, ShelterPhotoSlot } from '../types/resilink';
import { getFacilityArchitectureSpec } from './shelterArchitecture';

export type PhotoSourceAttribution =
  | 'Verified On-Site Upload'
  | 'Google Maps Place Photo'
  | 'Google Street View'
  | 'Wikimedia Commons';

export interface FacilityPhotoAuthorAttribution {
  displayName: string;
  uri?: string | null;
}

export interface FacilityPhotoItem {
  slot: ShelterPhotoSlot;
  id: string;
  title: string;
  tag: string;
  caption: string;
  src: string | null;
  isAvailable: boolean;
  isCustom: boolean;
  sourceAttribution: PhotoSourceAttribution | null;
  authorAttribution?: FacilityPhotoAuthorAttribution | null;
}

export interface FacilitySlotDefinition {
  slot: ShelterPhotoSlot;
  titleSuffix: string;
  tag: string;
  getCaption: (center: EvacuationCenter, specLabel: string, terrainLabel: string) => string;
}

export const FACILITY_PHOTO_SLOTS: FacilitySlotDefinition[] = [
  {
    slot: 'exterior',
    titleSuffix: 'Front Facade',
    tag: 'Exterior · Front Facade & Signage',
    getCaption: (center, formLabel, terrainLabel) =>
      `${formLabel} in ${center.municipality} (${terrainLabel}) with municipal identification signage and approach access.`,
  },
  {
    slot: 'sleeping',
    titleSuffix: 'Main Hall',
    tag: 'Interior · Main Hall & Sleeping Bays',
    getCaption: (center) =>
      `Family cot layout and privacy bays scaled for ${center.capacity} evacuees (${center.checkedIn} currently checked in).`,
  },
  {
    slot: 'medical',
    titleSuffix: 'Triage & Relief',
    tag: 'Interior · Medical Triage & Relief Staging',
    getCaption: (center) =>
      `Dedicated first-aid triage corner, potable water staging, and ${center.municipality} relief pack racks.`,
  },
  {
    slot: 'utility',
    titleSuffix: 'Ramp & Utilities',
    tag: 'Exterior · Access Ramp, Parking & Utilities',
    getCaption: (center) =>
      `PWD access ramp, parking & emergency bay, potable water supply, and backup power at ${center.address}.`,
  },
];

export function buildBaseFacilitySlotMeta(center: EvacuationCenter) {
  const spec = getFacilityArchitectureSpec(center);
  return FACILITY_PHOTO_SLOTS.map((def) => ({
    slot: def.slot,
    id: `${center.id}-${def.slot}`,
    title: `${center.centerName} · ${def.titleSuffix}`,
    tag: def.tag,
    caption: def.getCaption(center, spec.formLabel, spec.terrainLabel),
  }));
}

export async function compressImageFileToDataUrl(
  file: File,
  maxWidth = 960,
  quality = 0.8
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode selected image file.'));
      el.src = objectUrl;
    });
    const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
    const w = Math.max(1, Math.round(img.width * ratio));
    const h = Math.max(1, Math.round(img.height * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas compression unavailable.');
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
