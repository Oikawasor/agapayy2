import { EvacuationCenter, ShelterPhotoSlot } from '../types/resilink';

export interface VerifiedPublicFacilityPhoto {
  url: string;
  attributionLabel: string;
}

/**
 * Tier 2 — Verified public Wikimedia Commons facility URLs for major Batangas
 * civic, sports, and municipal complexes mapped to their corresponding shelter IDs.
 */
const VERIFIED_FACILITY_BY_ID: Record<
  string,
  Partial<Record<ShelterPhotoSlot, VerifiedPublicFacilityPhoto>>
> = {
  'ec-btc-2': {
    exterior: {
      url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Batangas_Provincial_Sports_Complex.jpg',
      attributionLabel: 'Wikimedia Commons · Batangas Provincial Sports Complex',
    },
  },
  'ec-lia-1': {
    exterior: {
      url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Governor_Feliciano_Sanoy_Leviste_Memorial_and_Multi-Purpose_Gymnasium.JPG',
      attributionLabel: 'Wikimedia Commons · Leviste Multi-Purpose Gymnasium',
    },
  },
  'ec-6': {
    exterior: {
      url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Malvar_Municipal_Hall,_Batangas,_Apr_2024.jpg',
      attributionLabel: 'Wikimedia Commons · Malvar Municipal Compound',
    },
  },
  'ec-tan-1': {
    exterior: {
      url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Tanauan_Municipal_Hall_(Mabini_Avenue,_Tanauan,_Batangas;_12-23-2021).jpg',
      attributionLabel: 'Wikimedia Commons · Tanauan Civic Complex',
    },
  },
  'ec-1': {
    exterior: {
      url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Sto._Tomas_City_Hall,_Batangas,_Apr_2024.jpg',
      attributionLabel: 'Wikimedia Commons · Sto. Tomas Civic Complex',
    },
  },
};

export function getVerifiedWikimediaPhoto(
  center: Pick<EvacuationCenter, 'id'>,
  slot: ShelterPhotoSlot
): VerifiedPublicFacilityPhoto | null {
  return VERIFIED_FACILITY_BY_ID[center.id]?.[slot] ?? null;
}
