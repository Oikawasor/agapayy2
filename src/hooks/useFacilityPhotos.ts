import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../lib/firebase';
import { EvacuationCenter, ShelterCustomPhotos, ShelterPhotoSlot } from '../types/resilink';
import { getVerifiedWikimediaPhoto } from '../data/verifiedFacilityPhotos';
import {
  getStreetViewStaticUrl,
  lookupFacilityPlacePhotos,
  PlaceLookupBundle,
} from '../lib/googleMapsPlaces';
import {
  buildBaseFacilitySlotMeta,
  FacilityPhotoItem,
  PhotoSourceAttribution,
} from '../utils/shelterPhotos';

const SLOT_ORDER: ShelterPhotoSlot[] = ['exterior', 'sleeping', 'medical', 'utility'];

function isValidSlot(val: string): val is ShelterPhotoSlot {
  return val === 'exterior' || val === 'sleeping' || val === 'medical' || val === 'utility';
}

export interface UseFacilityPhotosResult {
  photos: FacilityPhotoItem[];
  loading: boolean;
  markUrlFailed: (url: string) => void;
  clearFailedUrl: (url?: string | null) => void;
}

/**
 * 3-Tier Real-World Facility Photo Resolution Pipeline:
 * - Tier 1: Firestore on-site uploads (evacuation_centers/{centerId}/photos + center.customPhotos)
 * - Tier 2: Verified public Wikimedia Commons facility URLs
 * - Tier 3: Automatic Google Maps Places API (New) + Street View Static API fallback
 * - Fallback: Clean "Not Available" state when no real photo resolves or loads
 */
export function useFacilityPhotos(center: EvacuationCenter | null): UseFacilityPhotosResult {
  const [subcollectionPhotos, setSubcollectionPhotos] = useState<ShelterCustomPhotos>({});
  const [placeBundle, setPlaceBundle] = useState<PlaceLookupBundle | null>(null);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  const centerId = center?.id ?? '';
  const centerName = center?.centerName ?? '';
  const municipality = center?.municipality ?? '';
  const lat = center?.lat ?? 0;
  const lng = center?.lng ?? 0;

  // Reset per-facility state when center changes
  useEffect(() => {
    setSubcollectionPhotos({});
    setPlaceBundle(null);
    setFailedUrls({});
  }, [centerId]);

  // Tier 1: Real-time listener on evacuation_centers/{centerId}/photos
  useEffect(() => {
    if (!centerId || !isFirebaseConfigured || !db) return;
    const photosRef = collection(db, 'evacuation_centers', centerId, 'photos');
    const unsub = onSnapshot(
      photosRef,
      (snap) => {
        const next: ShelterCustomPhotos = {};
        snap.docs.forEach((docSnap) => {
          const data = docSnap.data() as Record<string, unknown>;
          const slotCandidate =
            typeof data.slot === 'string' && isValidSlot(data.slot)
              ? data.slot
              : isValidSlot(docSnap.id)
              ? docSnap.id
              : null;
          const urlCandidate =
            typeof data.url === 'string'
              ? data.url.trim()
              : typeof data.src === 'string'
              ? data.src.trim()
              : typeof data.photoUrl === 'string'
              ? data.photoUrl.trim()
              : '';
          if (slotCandidate && urlCandidate) {
            next[slotCandidate] = urlCandidate;
          }
        });
        setSubcollectionPhotos(next);
      },
      () => {
        // Non-fatal fallback: center.customPhotos from context still applies
      }
    );
    return () => unsub();
  }, [centerId]);

  // Tier 3a: Automatic Google Maps Places API (New) lookup
  useEffect(() => {
    if (!centerId || !centerName) return;
    let cancelled = false;
    setLoadingPlaces(true);
    void lookupFacilityPlacePhotos({
      id: centerId,
      centerName,
      municipality,
      lat,
      lng,
    })
      .then((bundle) => {
        if (!cancelled) {
          setPlaceBundle(bundle);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingPlaces(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [centerId, centerName, municipality, lat, lng]);

  const markUrlFailed = useCallback((url: string) => {
    if (!url) return;
    setFailedUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  }, []);

  const clearFailedUrl = useCallback((url?: string | null) => {
    if (!url) {
      setFailedUrls({});
      return;
    }
    setFailedUrls((prev) => {
      if (!prev[url]) return prev;
      const copy = { ...prev };
      delete copy[url];
      return copy;
    });
  }, []);

  const photos = useMemo<FacilityPhotoItem[]>(() => {
    if (!center) return [];
    const slotMeta = buildBaseFacilitySlotMeta(center);
    const placePhotos = placeBundle?.photos ?? [];

    return slotMeta.map((meta, idx) => {
      const slot = SLOT_ORDER[idx];
      const candidates: Array<{
        url: string;
        isCustom: boolean;
        sourceAttribution: PhotoSourceAttribution;
        authorAttribution?: { displayName: string; uri?: string | null } | null;
      }> = [];

      // Tier 1: Firestore evacuation_centers/{centerId}/photos + center.customPhotos override
      const subUrl = subcollectionPhotos[slot]?.trim();
      const ctxUrl = center.customPhotos?.[slot]?.trim();
      const tier1Url = subUrl || ctxUrl;
      if (tier1Url) {
        candidates.push({
          url: tier1Url,
          isCustom: true,
          sourceAttribution: 'Verified On-Site Upload',
        });
      }

      // Tier 2: Verified Wikimedia Commons facility photo
      const wiki = getVerifiedWikimediaPhoto(center, slot);
      if (wiki?.url) {
        candidates.push({
          url: wiki.url,
          isCustom: false,
          sourceAttribution: 'Wikimedia Commons',
        });
      }

      // Tier 3a: Google Maps Places API (New) photos mapped 0..3 -> slots 1..4
      const placePhoto = placePhotos[idx];
      if (placePhoto?.uri) {
        candidates.push({
          url: placePhoto.uri,
          isCustom: false,
          sourceAttribution: 'Google Maps Place Photo',
          authorAttribution: placePhoto.authorAttribution ?? null,
        });
      }

      // Tier 3b: Street View Static API fallback for exterior slots (Slot 1 & Slot 4)
      // when Places returns fewer than 2 photos for exterior angles
      if ((slot === 'exterior' || slot === 'utility') && placePhotos.length < 2) {
        const svUrl = getStreetViewStaticUrl(
          center.lat,
          center.lng,
          slot === 'exterior' ? 0 : 180
        );
        if (svUrl) {
          candidates.push({
            url: svUrl,
            isCustom: false,
            sourceAttribution: 'Google Street View',
          });
        }
      } else if (slot === 'utility' && !placePhoto?.uri) {
        const svUrl = getStreetViewStaticUrl(center.lat, center.lng, 180);
        if (svUrl) {
          candidates.push({
            url: svUrl,
            isCustom: false,
            sourceAttribution: 'Google Street View',
          });
        }
      }

      const active = candidates.find((c) => !failedUrls[c.url]) ?? null;

      return {
        ...meta,
        src: active?.url ?? null,
        isAvailable: Boolean(active?.url),
        isCustom: active?.isCustom ?? false,
        sourceAttribution: active?.sourceAttribution ?? null,
        authorAttribution: active?.authorAttribution ?? null,
      };
    });
  }, [center, subcollectionPhotos, placeBundle, failedUrls]);

  return {
    photos,
    loading: loadingPlaces,
    markUrlFailed,
    clearFailedUrl,
  };
}
