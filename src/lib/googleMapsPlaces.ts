/// <reference types="google.maps" />
import { importLibrary, setOptions } from '@googlemaps/js-api-loader';

export interface PlacePhotoResult {
  uri: string;
  authorAttribution?: {
    displayName: string;
    uri?: string | null;
  } | null;
}

export interface PlaceLookupBundle {
  placeId?: string;
  displayName?: string;
  photos: PlacePhotoResult[];
}

// Per-session in-memory cache ONLY (Google Maps Platform ToS prohibits persistent caching of Places Photo URIs)
const sessionPlaceCache = new Map<string, PlaceLookupBundle>();
const inflightPlaceLookups = new Map<string, Promise<PlaceLookupBundle>>();

let optionsInitialized = false;
let placesLibraryPromise: Promise<google.maps.PlacesLibrary> | null = null;

export function getGoogleMapsApiKey(): string {
  const raw = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('MY_') || trimmed.startsWith('YOUR_')) {
    return '';
  }
  return trimmed;
}

function isQuotaError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'string'
      ? err
      : JSON.stringify(err || '');
  return /OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|QuotaExceeded|429/i.test(msg);
}

async function loadPlacesLibrary(): Promise<google.maps.PlacesLibrary | null> {
  const apiKey = getGoogleMapsApiKey();
  if (!apiKey) return null;

  if (!optionsInitialized) {
    setOptions({
      key: apiKey,
      v: 'weekly',
      language: 'en',
      region: 'PH',
    });
    optionsInitialized = true;
  }

  if (!placesLibraryPromise) {
    placesLibraryPromise = importLibrary('places') as Promise<google.maps.PlacesLibrary>;
  }

  try {
    return await placesLibraryPromise;
  } catch (err) {
    placesLibraryPromise = null;
    if (isQuotaError(err) && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
    return null;
  }
}

/**
 * Tier 3a — Automatic Places API (New) lookup using Place.searchByText().
 * Requests only ['displayName', 'photos'] to minimize SKU overhead.
 */
export async function lookupFacilityPlacePhotos(center: {
  id: string;
  centerName: string;
  municipality: string;
  lat: number;
  lng: number;
}): Promise<PlaceLookupBundle> {
  const cached = sessionPlaceCache.get(center.id);
  if (cached) return cached;

  const inflight = inflightPlaceLookups.get(center.id);
  if (inflight) return inflight;

  const task = (async (): Promise<PlaceLookupBundle> => {
    const empty: PlaceLookupBundle = { photos: [] };
    const apiKey = getGoogleMapsApiKey();
    if (!apiKey) return empty;

    try {
      const placesLib = await loadPlacesLibrary();
      if (!placesLib?.Place?.searchByText) return empty;

      const request: google.maps.places.SearchByTextRequest & {
        internalUsageAttributionIds?: string[];
      } = {
        textQuery: `${center.centerName}, ${center.municipality}, Batangas, Philippines`,
        fields: ['displayName', 'photos'],
        locationBias: { lat: center.lat, lng: center.lng },
        maxResultCount: 3,
        language: 'en',
        region: 'ph',
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
      };

      const { places } = await placesLib.Place.searchByText(request);
      if (!places || places.length === 0) {
        sessionPlaceCache.set(center.id, empty);
        return empty;
      }

      const matched = places.find((p) => p.photos && p.photos.length > 0) || places[0];
      const rawPhotos = matched.photos ?? [];
      const mappedPhotos: PlacePhotoResult[] = [];

      for (let i = 0; i < Math.min(4, rawPhotos.length); i++) {
        const photo = rawPhotos[i];
        try {
          const uri = photo.getURI({ maxWidth: 1200 });
          if (uri) {
            const firstAuthor = photo.authorAttributions?.[0];
            mappedPhotos.push({
              uri,
              authorAttribution: firstAuthor
                ? {
                    displayName: firstAuthor.displayName,
                    uri: firstAuthor.uri ?? null,
                  }
                : null,
            });
          }
        } catch {
          // Skip photo if URI resolution fails
        }
      }

      const bundle: PlaceLookupBundle = {
        placeId: matched.id,
        displayName: matched.displayName ?? undefined,
        photos: mappedPhotos,
      };
      sessionPlaceCache.set(center.id, bundle);
      return bundle;
    } catch (err) {
      if (isQuotaError(err) && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      return empty;
    } finally {
      inflightPlaceLookups.delete(center.id);
    }
  })();

  inflightPlaceLookups.set(center.id, task);
  return task;
}

/**
 * Tier 3b — Google Street View Static API URL builder with return_error_code=true
 * so missing panoramas return HTTP 404 (triggering clean "Not Available" fallback)
 * rather than rendering a generic gray error image.
 */
export function getStreetViewStaticUrl(
  lat: number,
  lng: number,
  heading: 0 | 180 = 0
): string | null {
  const apiKey = getGoogleMapsApiKey();
  if (!apiKey) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const url = new URL('https://maps.googleapis.com/maps/api/streetview');
  url.searchParams.append('size', '800x450');
  url.searchParams.append('location', `${lat},${lng}`);
  url.searchParams.append('heading', String(heading));
  url.searchParams.append('pitch', '5');
  url.searchParams.append('return_error_code', 'true');
  url.searchParams.append('key', apiKey);
  url.searchParams.append('solution_id', 'gmp_mcp_codeassist_v1_aistudio');
  return url.toString();
}
