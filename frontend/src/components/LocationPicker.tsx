/**
 * LocationPicker — type street/city/state/ZIP → map pin (forward geocode),
 * or click map / Places / Auto-Detect. No Manual Entry gate required.
 */

import { useState, useEffect, useLayoutEffect, useRef, type CSSProperties, type ChangeEvent } from 'react';
import { MapPin, Navigation, AlertCircle, CheckCircle2, RefreshCw, Mic } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { backendUrl } from '../env';
import {
  AddressAutocomplete,
  mapsAutocompleteEnabled,
  type AddressSelection,
} from '../AddressAutocomplete';
import { preferUserLocality, zip5Of, cityForTxZip } from '../addressPrefer';

// Vite bundles PNG URLs — without this, default markers are blank / broken.
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

function isWeakStreetLine(s: string): boolean {
  const t = (s || '').trim();
  if (!t) return true;
  if (/^#?\d{1,6}[A-Za-z]?$/.test(t)) return true;
  if (/^(apt|apartment|unit|suite|ste|fl|floor|bldg|building)\b/i.test(t)) return true;
  if (t.length < 5) return true;
  return false;
}

/** Pull a usable street from a Places formatted line (skip unit-only first segment). */
function streetFromFormatted(formatted: string): string {
  const parts = (formatted || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  for (const p of parts) {
    if (isWeakStreetLine(p)) continue;
    if (/^[A-Z]{2}$/i.test(p)) continue;
    if (/^\d{5}(-\d{4})?$/.test(p)) continue;
    if (/^(TX|Texas|USA|United States)$/i.test(p)) continue;
    return p;
  }
  return '';
}

interface LocationPickerProps {
  onLocationSelect: (
    address: string,
    city: string,
    state: string,
    zip: string,
    lat: number,
    lng: number
  ) => void;
  disabled?: boolean;
  /** When true (e.g. results modal open), hide/destroy the map so it cannot float over the page */
  collapseMap?: boolean;
  /** Voice fill / parent-driven address fields (+ optional pin so remounts settle correctly) */
  externalValues?: {
    address?: string;
    city?: string;
    state?: string;
    zip?: string;
    lat?: number | null;
    lng?: number | null;
  } | null;
  /** Bump to force clear of local pin/fields (New site) */
  resetKey?: number;
}

const MAP_SHELL_STYLE: CSSProperties = {
  position: 'relative',
  zIndex: 0,
  overflow: 'hidden',
  isolation: 'isolate',
  // Do NOT use contain:layout/paint — Leaflet tiles go blank after Auto-Detect / remount.
  transform: 'none',
  WebkitTransform: 'none',
  minHeight: '7rem',
  background: '#334155',
};

function parseStateZip(formatted: string): { state: string; zip: string } {
  const m = formatted.match(/\b([A-Z]{2})\s+(\d{5})(?:-\d{4})?\b/);
  if (!m) return { state: '', zip: '' };
  return { state: m[1], zip: m[2] };
}

function composeQuery(street: string, city: string, state: string, zip: string): string {
  const zip5 = zip.replace(/\D/g, '').slice(0, 5);
  const st = state.trim().toUpperCase().slice(0, 2);
  const tail = [st, zip5].filter(Boolean).join(' ');
  return [street.trim(), city.trim(), tail].filter(Boolean).join(', ');
}

function addressReadyForGeocode(street: string, city: string, state: string, zip: string): boolean {
  const zip5 = zip.replace(/\D/g, '').slice(0, 5);
  const st = state.trim();
  const hasStreet = street.trim().length >= 3;
  if (!hasStreet) return false;
  if (zip5.length === 5) return true;
  return Boolean(city.trim() && st.length >= 2);
}

export function LocationPicker({
  onLocationSelect,
  disabled = false,
  collapseMap = false,
  externalValues = null,
  resetKey = 0,
}: LocationPickerProps) {
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [zip, setZip] = useState('');
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [mapVisible, setMapVisible] = useState(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia('(min-width: 640px)').matches;
  });
  /** Bump to force Leaflet re-init when the shell remounts (fixes gray blank map). */
  const [mapEpoch, setMapEpoch] = useState(0);
  const mapHealAttemptsRef = useRef(0);
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  /** Typeable before a pin exists. Autofill overwrites are ignored unless the site field is focused. */
  const [siteFieldsUnlocked, setSiteFieldsUnlocked] = useState(true);
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const latLngRef = useRef<{ lat: number; lng: number } | null>(null);
  /** Last query we already resolved (forward / reverse / places) — avoids geocode loops. */
  const settledQueryRef = useRef('');
  const forwardAbortRef = useRef<AbortController | null>(null);
  /** While > now, blank autofill paint is purged (cancelled on site-field focus). */
  const autofillPurgeUntilRef = useRef(0);
  /**
   * Chrome/Safari contact autofill often writes home street/city/ZIP when the user
   * fills phone/email. Ignore site-field onChange unless a site input actually has focus.
   */
  const siteFieldFocusedRef = useRef(false);
  /** After a successful pin place, ignore autofill package overwrites briefly. */
  const pinGuardUntilRef = useRef(0);
  const pinnedStreetRef = useRef('');
  /** True while forward-geocoding from Find/Update pin — form must follow geocode result. */
  const forceGeoFormSyncRef = useRef(false);

  const destroyMap = () => {
    if (mapRef.current) {
      try {
        const ro = (mapRef.current as { __rgRo?: ResizeObserver }).__rgRo;
        ro?.disconnect();
      } catch {
        /* ignore */
      }
      try {
        mapRef.current.off();
        mapRef.current.remove();
      } catch {
        /* ignore teardown races */
      }
      mapRef.current = null;
    }
    markerRef.current = null;
  };

  // Sync voice-fill / external parent values into local fields → pin or forward geocode
  useEffect(() => {
    if (!externalValues) return;
    const nextAddress = externalValues.address ?? '';
    const nextCity = externalValues.city ?? '';
    const nextState = externalValues.state ?? '';
    const nextZip = externalValues.zip ?? '';
    const nextLat = Number(externalValues.lat);
    const nextLng = Number(externalValues.lng);
    const hasPin =
      Number.isFinite(nextLat) &&
      Number.isFinite(nextLng) &&
      !(Math.abs(nextLat) < 1e-6 && Math.abs(nextLng) < 1e-6);
    if (!nextAddress && !nextCity && !nextState && !nextZip && !hasPin) return;
    autofillPurgeUntilRef.current = 0; // do not wipe checkout / voice restore
    if (nextAddress) setAddress(nextAddress);
    if (nextCity) setCity(nextCity);
    if (nextState) setState(nextState);
    if (nextZip) setZip(nextZip);
    setSiteFieldsUnlocked(true);
    setMapVisible(true);
    setLocationConfirmed(false);
    if (hasPin) {
      // Parent already has the authoritative pin — settle map here, skip re-geocode fight
      settledQueryRef.current = composeQuery(nextAddress, nextCity, nextState, nextZip);
      latLngRef.current = { lat: nextLat, lng: nextLng };
      setLat(nextLat);
      setLng(nextLng);
      if (mapRef.current) {
        placeMarker(nextLat, nextLng);
      } else {
        setMapEpoch((n) => n + 1);
      }
    } else {
      settledQueryRef.current = ''; // allow forward geocode to place pin
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    externalValues?.address,
    externalValues?.city,
    externalValues?.state,
    externalValues?.zip,
    externalValues?.lat,
    externalValues?.lng,
  ]);

  // Parent "New site" / hard refresh — wipe local pin state.
  // A city handed in on the URL survives the wipe.
  useEffect(() => {
    const handedAddress = (externalValues?.address || '').trim();
    const handedCity = (externalValues?.city || '').trim();
    const handedState = (externalValues?.state || '').trim();
    const handedZip = (externalValues?.zip || '').trim();
    const handed = Boolean(handedAddress || handedCity || handedState || handedZip);
    settledQueryRef.current = '';
    setAddress(handedAddress);
    setCity(handedCity);
    setState(handedState);
    setZip(handedZip);
    setLat(null);
    setLng(null);
    latLngRef.current = null;
    setLocationConfirmed(false);
    setError('');
    setMapVisible(
      typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches
    );
    setSiteFieldsUnlocked(true);
    destroyMap();
    setMapEpoch((e) => e + 1);
    if (handed) {
      autofillPurgeUntilRef.current = 0;
      return;
    }
    // Brief autofill purge — cancel immediately if user focuses site OR contact fields.
    // (Chrome often autofills home address when the user types email; wiping then was
    // blanking the jobsite the user had already entered.)
    autofillPurgeUntilRef.current = Date.now() + 400;
    const purge = () => {
      if (Date.now() > autofillPurgeUntilRef.current) return;
      if (siteFieldFocusedRef.current) return;
      const ae = document.activeElement;
      if (ae instanceof HTMLElement) {
        if (ae.closest('[data-rg-contact-fields]')) return;
        if (ae.closest('[data-rg-site-fields]')) return;
        if (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA') return;
      }
      setAddress('');
      setCity('');
      setState('');
      setZip('');
    };
    const t1 = window.setTimeout(purge, 50);
    const t2 = window.setTimeout(purge, 350);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  const unlockPin = () => {
    settledQueryRef.current = '';
    setLocationConfirmed(false);
    setError('Pin unlocked — edit the address or move the map, then confirm again.');
  };

  const clearSite = () => {
    settledQueryRef.current = '';
    setAddress('');
    setCity('');
    setState('');
    setZip('');
    setLat(null);
    setLng(null);
    latLngRef.current = null;
    setLocationConfirmed(false);
    setSiteFieldsUnlocked(true);
    setError('');
    setMapVisible(true);
    destroyMap();
    setMapEpoch((e) => e + 1);
  };

  useEffect(() => {
    if (collapseMap) destroyMap();
  }, [collapseMap]);

  useEffect(() => () => {
    destroyMap();
    forwardAbortRef.current?.abort();
  }, []);

  const refreshMapView = (latitude?: number, longitude?: number) => {
    const map = mapRef.current;
    if (!map) return;
    const kick = () => {
      try {
        map.invalidateSize({ animate: false });
        if (
          latitude != null &&
          longitude != null &&
          Number.isFinite(latitude) &&
          Number.isFinite(longitude)
        ) {
          map.setView([latitude, longitude], Math.max(map.getZoom() || 13, 13), {
            animate: false,
          });
        }
      } catch {
        /* ignore */
      }
    };
    kick();
    window.requestAnimationFrame(kick);
    window.setTimeout(kick, 50);
    window.setTimeout(kick, 250);
    window.setTimeout(kick, 600);
  };

  const placeMarker = (latitude: number, longitude: number) => {
    const map = mapRef.current;
    if (!map) return;
    // If React remounted the shell, Leaflet still points at a detached node → gray box
    try {
      if (mapContainer.current && map.getContainer() !== mapContainer.current) {
        destroyMap();
        setMapEpoch((n) => n + 1);
        return;
      }
    } catch {
      destroyMap();
      setMapEpoch((n) => n + 1);
      return;
    }
    if (markerRef.current) {
      try {
        map.removeLayer(markerRef.current);
      } catch {
        /* ignore */
      }
    }
    markerRef.current = L.marker([latitude, longitude], { title: 'Selected Location' }).addTo(map);
    refreshMapView(latitude, longitude);
  };

  const commitPin = (
    latitude: number,
    longitude: number,
    street: string,
    nextCity: string,
    nextState: string,
    nextZip: string,
    syncParent: boolean
  ) => {
    latLngRef.current = { lat: latitude, lng: longitude };
    setLat(latitude);
    setLng(longitude);
    setMapVisible(true);
    placeMarker(latitude, longitude);
    settledQueryRef.current = composeQuery(street, nextCity, nextState, nextZip);
    // Never auto-lock — locking is opt-in via "Lock pin"
    setLocationConfirmed(false);
    if (syncParent && street && nextCity && nextState && nextZip.length === 5) {
      onLocationSelect(street, nextCity, nextState, nextZip, latitude, longitude);
      setError('');
    }
  };

  const reverseGeocode = async (
    latitude: number,
    longitude: number,
    opts?: { overwriteForm?: boolean }
  ) => {
    const overwriteForm = Boolean(opts?.overwriteForm);
    setLoading(true);
    setError('');
    setLocationConfirmed(false);
    try {
      const q = new URLSearchParams({
        latitude: String(latitude),
        longitude: String(longitude),
      });
      const controller = new AbortController();
      const t = window.setTimeout(() => controller.abort(), 15000);
      const res = await fetch(`${backendUrl('/reverse-geocode-address')}?${q}`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      window.clearTimeout(t);

      if (!res.ok) {
        let detail = 'Could not read that map pin — fill city / state / ZIP below, then confirm.';
        try {
          const body = await res.json();
          if (typeof body?.detail === 'string' && body.detail.trim()) detail = body.detail;
        } catch {
          /* ignore */
        }
        setError(detail);
        if (!address) setAddress(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
        return;
      }

      const data = (await res.json()) as {
        formatted_address?: string;
        zip?: string;
        city?: string;
        state?: string;
        street?: string;
      };
      const formatted = (data.formatted_address || '').trim();
      const parsed = parseStateZip(formatted);
      const geoStreet = (data.street || formatted.split(',')[0] || '').trim();
      const geoCity = (data.city || '').trim();
      const geoState = (data.state || parsed.state || '').trim();
      const geoZip = ((data.zip || parsed.zip || '').match(/\d{5}/) || [''])[0];

      let useStreet: string;
      let useCity: string;
      let useStateVal: string;
      let useZip: string;

      if (overwriteForm) {
        // Auto-Detect / explicit GPS — form follows the device pin.
        useStreet = geoStreet || formatted || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
        useCity = geoCity;
        useStateVal = geoState;
        useZip = geoZip;
        setAddress(useStreet);
        setCity(useCity);
        setState(useStateVal);
        setZip(useZip);
        pinGuardUntilRef.current = Date.now() + 4000;
        pinnedStreetRef.current = useStreet;
      } else {
        // Map click: keep a strong user-typed street; only fill blanks for locality.
        // Never let reverse (e.g. "5300 FM 2871") replace "9999 Chapin School Road".
        const merged = preferUserLocality({
          userStreet: address,
          userCity: city,
          userState: state,
          userZip: zip,
          geoStreet,
          geoCity,
          geoState,
          geoZip,
        });
        if (!address.trim() || isWeakStreetLine(address)) {
          setAddress(merged.street || formatted || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
        }
        if (!city.trim()) setCity(merged.city);
        if (!state.trim()) setState(merged.state);
        if (zip5Of(zip).length < 5) setZip(merged.zip);

        useStreet = !isWeakStreetLine(address) ? address.trim() : merged.street;
        useCity = city.trim() || merged.city;
        useStateVal = state.trim() || merged.state;
        useZip = zip5Of(zip).length === 5 ? zip5Of(zip) : merged.zip;

        if (merged.corrected) {
          setError(
            `Kept your city/ZIP (${useCity || 'site'}, ${useZip}) — map pin updated. Geocoder had suggested a different city.`
          );
        }
      }

      commitPin(
        latitude,
        longitude,
        useStreet,
        useCity,
        useStateVal,
        useZip,
        Boolean(useStreet && useCity && useStateVal && useZip.length === 5)
      );
      if (!(useStreet && useCity && useStateVal && useZip.length === 5)) {
        setError(
          'Pin set — complete any missing city / state / ZIP below, then tap Find on map if needed.'
        );
      }
    } catch {
      setError(
        'Address lookup timed out — keep the pin, fill city / state / ZIP below, then confirm.'
      );
      if (!address) setAddress(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
    } finally {
      setLoading(false);
    }
  };

  const applyPin = async (
    latitude: number,
    longitude: number,
    opts?: { overwriteForm?: boolean }
  ) => {
    latLngRef.current = { lat: latitude, lng: longitude };
    setLat(latitude);
    setLng(longitude);
    setMapVisible(true);
    // Defer marker until after paint so Auto-Detect does not hit a 0-size shell
    window.requestAnimationFrame(() => {
      if (!mapRef.current) {
        setMapEpoch((n) => n + 1);
      }
      placeMarker(latitude, longitude);
      refreshMapView(latitude, longitude);
    });
    await reverseGeocode(latitude, longitude, opts);
    window.requestAnimationFrame(() => {
      if (!mapRef.current) {
        setMapEpoch((n) => n + 1);
      }
      refreshMapView(latitude, longitude);
    });
  };

  const forwardGeocodeViaMapsJs = async (
    query: string,
    bias?: { zip?: string; city?: string; state?: string }
  ): Promise<{
    street: string;
    city: string;
    state: string;
    zip: string;
    lat: number;
    lng: number;
  } | null> => {
    const g = (window as any).google?.maps;
    if (!g?.Geocoder) return null;
    try {
      const geocoder = new g.Geocoder();
      const componentRestrictions: Record<string, string> = { country: 'US' };
      const z = zip5Of(bias?.zip || '');
      if (z.length === 5) componentRestrictions.postalCode = z;
      if ((bias?.state || '').trim().length === 2) {
        componentRestrictions.administrativeArea = bias!.state!.trim().toUpperCase();
      }
      const response = await new Promise<any>((resolve, reject) => {
        geocoder.geocode(
          { address: query, componentRestrictions },
          (results: any, status: string) => {
            if (status === 'OK' && results?.[0]) resolve(results[0]);
            else reject(new Error(status || 'ZERO_RESULTS'));
          }
        );
      });
      const loc = response.geometry?.location;
      const lat = typeof loc?.lat === 'function' ? loc.lat() : Number(loc?.lat);
      const lng = typeof loc?.lng === 'function' ? loc.lng() : Number(loc?.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const comps: any[] = response.address_components || [];
      const longOf = (...types: string[]) => {
        const hit = comps.find((c) => (c.types || []).some((t: string) => types.includes(t)));
        return (hit?.long_name || hit?.longText || '').trim();
      };
      const shortOf = (...types: string[]) => {
        const hit = comps.find((c) => (c.types || []).some((t: string) => types.includes(t)));
        return (hit?.short_name || hit?.shortText || '').trim();
      };
      const num = longOf('street_number');
      const route = longOf('route');
      const street = [num, route].filter(Boolean).join(' ') || String(response.formatted_address || '').split(',')[0];
      const city = longOf('locality') || longOf('sublocality', 'sublocality_level_1');
      const state = shortOf('administrative_area_level_1').slice(0, 2).toUpperCase();
      const zip = (longOf('postal_code').match(/\d{5}/) || [''])[0];
      return { street, city, state, zip, lat, lng };
    } catch {
      return null;
    }
  };

  const forwardGeocode = async (
    street: string,
    nextCity: string,
    nextState: string,
    nextZip: string,
    opts?: { forceFormSync?: boolean }
  ) => {
    const forceFormSync = Boolean(opts?.forceFormSync || forceGeoFormSyncRef.current);
    const query = composeQuery(street, nextCity, nextState, nextZip);
    if (!addressReadyForGeocode(street, nextCity, nextState, nextZip)) return;
    if (!forceFormSync && query === settledQueryRef.current) return;

    forwardAbortRef.current?.abort();
    const controller = new AbortController();
    forwardAbortRef.current = controller;
    setLoading(true);
    setError('');
    try {
      // If city and ZIP disagree (autofill ZIP vs typed city), do not bias the geocoder
      // with the wrong postal code — that maps Chapin→Plano centroid.
      const zip5 = zip5Of(nextZip);
      const cityTrim = nextCity.trim();
      const mappedForZip = zip5.length === 5 ? cityForTxZip(zip5) : null;
      const zipCityConflict =
        Boolean(mappedForZip) &&
        Boolean(cityTrim) &&
        mappedForZip!.toLowerCase() !== cityTrim.toLowerCase();
      const biasZip = zipCityConflict ? '' : zip5;

      const params = new URLSearchParams({
        street: street.trim(),
        city: cityTrim,
        state: nextState.trim(),
        zip: biasZip,
        address: composeQuery(street, nextCity, nextState, biasZip),
      });
      let data: {
        street?: string;
        city?: string;
        state?: string;
        zip?: string;
        latitude?: string;
        longitude?: string;
        formatted_address?: string;
      } | null = null;

      try {
        const res = await fetch(`${backendUrl('/geocode-address')}?${params}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (res.ok) {
          data = await res.json();
        }
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
      }

      if (!data) {
        const viaMaps = await forwardGeocodeViaMapsJs(
          composeQuery(street, nextCity, nextState, biasZip),
          {
            zip: biasZip,
            city: nextCity,
            state: nextState,
          }
        );
        if (viaMaps) {
          data = {
            street: viaMaps.street,
            city: viaMaps.city,
            state: viaMaps.state,
            zip: viaMaps.zip,
            latitude: String(viaMaps.lat),
            longitude: String(viaMaps.lng),
          };
        }
      }

      if (!data) {
        setError('Could not place that address on the map — check spelling or click the map.');
        setLocationConfirmed(false);
        return;
      }

      const latitude = Number(data.latitude);
      const longitude = Number(data.longitude);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        setError('Could not resolve coordinates for that address.');
        return;
      }

      const geoStreet = (data.street || data.formatted_address?.split(',')[0] || '').trim();
      const geoCity = (data.city || '').trim();
      const geoState = (data.state || '').trim();
      const geoZip = zip5Of(data.zip || '');

      // Typed street wins when it's a real line; locality always follows the pin (geocode).
      const useStreet =
        street.trim().length >= 5 && !isWeakStreetLine(street) ? street.trim() : geoStreet || street.trim();
      const useCity = geoCity || cityTrim;
      const useStateVal = (geoState || nextState.trim()).toUpperCase().slice(0, 2);
      const useZip = geoZip.length === 5 ? geoZip : zip5Of(nextZip);

      // Always sync the form to the pin — stops Chrome autofill (e.g. Plano home) from
      // leaving the wrong city/ZIP under a Fort Worth pin.
      setAddress(useStreet);
      setCity(useCity);
      setState(useStateVal);
      setZip(useZip);
      pinGuardUntilRef.current = Date.now() + 4000;
      pinnedStreetRef.current = useStreet;

      if (zipCityConflict || (zip5.length === 5 && geoZip && geoZip !== zip5)) {
        setError(
          `Pin placed at ${useStreet}, ${useCity}, ${useStateVal} ${useZip}. ` +
            `Corrected city/ZIP to match the map (autofill had a different locality).`
        );
      }

      commitPin(
        latitude,
        longitude,
        useStreet,
        useCity,
        useStateVal,
        useZip,
        Boolean(useStreet && useCity && useStateVal && useZip.length === 5)
      );
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      setError('Address lookup timed out — try again or click the map.');
      setLocationConfirmed(false);
    } finally {
      forceGeoFormSyncRef.current = false;
      if (forwardAbortRef.current === controller) {
        setLoading(false);
      }
    }
  };

  // Debounced forward geocode when user types site fields
  useEffect(() => {
    if (disabled || collapseMap) return;
    if (!addressReadyForGeocode(address, city, state, zip)) return;
    const query = composeQuery(address, city, state, zip);
    if (query === settledQueryRef.current) return;

    const t = window.setTimeout(() => {
      void forwardGeocode(address, city, state, zip);
    }, 550);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, city, state, zip, disabled, collapseMap]);

  const handleAutoDetect = () => {
    setLoading(true);
    setError('');
    setLocationConfirmed(false);

    if (!navigator.geolocation) {
      setError('Geolocation not supported — enter the address below or click the map.');
      setMapVisible(true);
      setLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setMapVisible(true);
        void applyPin(position.coords.latitude, position.coords.longitude, {
          overwriteForm: true,
        });
      },
      () => {
        setError('Location access denied — enter the address below or click the map.');
        setMapVisible(true);
        setLoading(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  };

  // Initialize map once when visible (re-init if React remounted the shell)
  useLayoutEffect(() => {
    if (collapseMap || !mapVisible || !mapContainer.current) return;
    try {
      if (
        mapRef.current &&
        mapContainer.current &&
        mapRef.current.getContainer() !== mapContainer.current
      ) {
        destroyMap();
      }
    } catch {
      destroyMap();
    }
    if (mapRef.current) {
      const seed = latLngRef.current;
      refreshMapView(seed?.lat ?? lat ?? undefined, seed?.lng ?? lng ?? undefined);
      return;
    }

    const seed = latLngRef.current;
    const initialLat = seed?.lat ?? lat ?? 32.78;
    const initialLng = seed?.lng ?? lng ?? -96.8;
    const el = mapContainer.current;
    if (!el) return;

    // Clear any leftover Leaflet DOM from a prior destroy (prevents gray empty shell)
    el.innerHTML = '';

    const map = L.map(el, {
      preferCanvas: false,
      zoomControl: true,
    }).setView([initialLat, initialLng], seed || (lat != null && lng != null) ? 13 : 5);
    mapRef.current = map;

    // Free raster tiles — no API key. (Carto voyager now watermarks "API KEY REQUIRED".)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    if (seed || (lat != null && lng != null)) {
      placeMarker(seed?.lat ?? (lat as number), seed?.lng ?? (lng as number));
    }

    map.on('click', (e: L.LeafletMouseEvent) => {
      const { lat: clickLat, lng: clickLng } = e.latlng;
      void applyPin(clickLat, clickLng);
    });

    refreshMapView(initialLat, initialLng);

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        const s = latLngRef.current;
        refreshMapView(s?.lat ?? lat ?? initialLat, s?.lng ?? lng ?? initialLng);
      });
      ro.observe(el);
      (map as { __rgRo?: ResizeObserver }).__rgRo = ro;
    }

    // Health check: if Leaflet never mounts into the shell, remount once
    const health = window.setTimeout(() => {
      try {
        const hasPane = Boolean(el.querySelector('.leaflet-map-pane'));
        if (!hasPane && mapHealAttemptsRef.current < 2) {
          mapHealAttemptsRef.current += 1;
          destroyMap();
          setMapEpoch((n) => n + 1);
        }
      } catch {
        /* ignore */
      }
    }, 500);

    return () => {
      window.clearTimeout(health);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapVisible, collapseMap, mapEpoch]);

  // Keep marker in sync after map exists
  useEffect(() => {
    if (lat == null || lng == null) return;
    if (!mapRef.current) {
      setMapVisible(true);
      return;
    }
    placeMarker(lat, lng);
    refreshMapView(lat, lng);
  }, [lat, lng]);

  const handleConfirmLocation = () => {
    const zip5 = (zip || '').replace(/\D/g, '').slice(0, 5);
    if (!address.trim() || !city.trim() || !state.trim() || zip5.length !== 5) {
      setError('Fill street, city, state, and 5-digit ZIP, then place the pin.');
      return;
    }
    // Always re-geocode from the form text — never reuse a stale Auto-Detect pin.
    settledQueryRef.current = '';
    forceGeoFormSyncRef.current = true;
    setError('Placing pin from the address you typed…');
    void forwardGeocode(address, city, state, zip, { forceFormSync: true });
  };

  const lockPin = () => {
    const zip5 = (zip || '').replace(/\D/g, '').slice(0, 5);
    if (!address.trim() || !city.trim() || !state.trim() || zip5.length !== 5) {
      setError('Fill street, city, state, and ZIP before locking.');
      return;
    }
    if (lat === null || lng === null) {
      setError('Place the pin on the map first, then lock if you want.');
      return;
    }
    onLocationSelect(address.trim(), city.trim(), state.trim(), zip5, lat, lng);
    setLocationConfirmed(true);
    setError('');
  };

  const handlePlacesSelection = (sel: AddressSelection | null) => {
    if (!sel) {
      setLocationConfirmed(false);
      return;
    }
    const formatted = (sel.formattedAddress || '').trim();
    let street = (sel.street || '').trim();
    if (isWeakStreetLine(street)) {
      street = streetFromFormatted(formatted) || street;
    }
    const nextCity = (sel.city || '').trim();
    const nextState = (sel.state || '').trim();
    const nextZip = (sel.zip || '').replace(/\D/g, '').slice(0, 5);

    // Prefer already-typed locality (Plano / 75074) over a bad Places hit (Dallas / 75251)
    const merged = preferUserLocality({
      userStreet: address.trim().length >= 5 && !isWeakStreetLine(address) ? address : street,
      userCity: city,
      userState: state,
      userZip: zip,
      geoStreet: street,
      geoCity: nextCity,
      geoState: nextState,
      geoZip: nextZip,
    });

    // ZIP table wins when Places city conflicts with known beachhead ZIP the user typed
    const typedZip = zip5Of(zip);
    if (typedZip.length === 5) {
      const mapped = cityForTxZip(typedZip);
      if (mapped) {
        merged.city = mapped;
        merged.zip = typedZip;
        merged.state = (state.trim() || 'TX').toUpperCase().slice(0, 2);
      }
    }

    if (isWeakStreetLine(merged.street) && streetFromFormatted(formatted)) {
      merged.street = streetFromFormatted(formatted);
    }

    setAddress(merged.street);
    setCity(merged.city);
    setState(merged.state);
    setZip(merged.zip);

    const latitude = sel.lat;
    const longitude = sel.lng;
    if (
      latitude != null &&
      longitude != null &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      !(Math.abs(latitude) < 1e-6 && Math.abs(longitude) < 1e-6)
    ) {
      commitPin(
        latitude,
        longitude,
        merged.street,
        merged.city,
        merged.state,
        merged.zip,
        Boolean(merged.street && merged.city && merged.state && merged.zip.length === 5)
      );
      if (isWeakStreetLine(merged.street)) {
        setError(
          'Places returned a unit-only line (e.g. #130). Type the full street (e.g. 1201 14th St) plus Plano / 75074.'
        );
        setLocationConfirmed(false);
      } else if (merged.corrected) {
        setError(`Kept ZIP/city as ${merged.city}, ${merged.zip} — verify before running.`);
      } else if (!(merged.street && merged.city && merged.state && merged.zip.length === 5)) {
        setError('Address found — complete city / state / ZIP, then tap Find on map if needed.');
      }
      return;
    }
    settledQueryRef.current = '';
    setLocationConfirmed(false);
    setError('Address found — complete fields so we can place the pin.');
  };

  /**
   * Chrome/Safari contact autofill often writes home street/city/ZIP when the user
   * fills phone/email. Ignore site-field onChange unless a site input actually has focus
   * (Places / map / reverse-geocode still update via setState, not this handler).
   */
  const markSiteFieldFocused = () => {
    siteFieldFocusedRef.current = true;
    autofillPurgeUntilRef.current = 0;
    setSiteFieldsUnlocked(true);
  };

  const onSiteFieldBlur = () => {
    window.setTimeout(() => {
      const ae = document.activeElement;
      if (!(ae instanceof HTMLElement) || !ae.closest('[data-rg-site-fields]')) {
        siteFieldFocusedRef.current = false;
      }
    }, 0);
  };

  const onFieldChange =
    (setter: (v: string) => void, key: 'address' | 'city' | 'state' | 'zip') =>
    (e: ChangeEvent<HTMLInputElement>) => {
    const ae = document.activeElement;
    const focusOnThis = ae === e.currentTarget;
    const focusInSite =
      ae instanceof HTMLElement && Boolean(ae.closest('[data-rg-site-fields]'));
    if (!focusOnThis && !focusInSite && !siteFieldFocusedRef.current) {
      // Contact autofill tried to overwrite the jobsite — keep React-controlled values.
      return;
    }
    // After Find/Update pin, Chrome often pastes the saved home address into all site
    // fields at once. Reject package overwrites that replace the pinned street.
    if (Date.now() < pinGuardUntilRef.current) {
      const next = e.target.value.trim();
      const pinned = pinnedStreetRef.current.trim().toLowerCase();
      if (pinned && setter === setAddress) {
        const nextL = next.toLowerCase();
        if (nextL && nextL !== pinned && !nextL.includes(pinned.slice(0, 12)) && !pinned.includes(nextL.slice(0, 12))) {
          return;
        }
      }
      if (pinned && (setter === setCity || setter === setZip || setter === setState) && !focusOnThis) {
        return;
      }
    }
    settledQueryRef.current = ''; // user edited — allow re-geocode
    const nextValue = e.target.value;
    setter(nextValue);
    setLocationConfirmed(false);
    const next = {
      address: key === 'address' ? nextValue : address,
      city: key === 'city' ? nextValue : city,
      state: key === 'state' ? nextValue : state,
      zip: key === 'zip' ? nextValue : zip,
    };
    const zip5 = next.zip.replace(/\D/g, '').slice(0, 5);
    if (next.address.trim() && next.city.trim() && next.state.trim() && zip5.length === 5) {
      onLocationSelect(
        next.address.trim(),
        next.city.trim(),
        next.state.trim(),
        zip5,
        lat ?? Number.NaN,
        lng ?? Number.NaN,
      );
    }
  };

  const showMapUi = mapVisible && !collapseMap;
  const pinReady = lat != null && lng != null;
  const placesOn = mapsAutocompleteEnabled();

  return (
    <div className="space-y-4 relative" style={{ position: 'relative', zIndex: 0, transform: 'none' }}>
      <style>{`
        .rg-location-map-shell,
        .rg-location-map-shell .leaflet-container {
          position: relative !important;
          z-index: 0 !important;
          overflow: hidden !important;
          transform: none !important;
          -webkit-transform: none !important;
          will-change: auto !important;
        }
        .rg-location-map-shell .leaflet-pane,
        .rg-location-map-shell .leaflet-map-pane,
        .rg-location-map-shell .leaflet-tile-pane,
        .rg-location-map-shell .leaflet-overlay-pane,
        .rg-location-map-shell .leaflet-shadow-pane,
        .rg-location-map-shell .leaflet-marker-pane,
        .rg-location-map-shell .leaflet-tooltip-pane,
        .rg-location-map-shell .leaflet-popup-pane,
        .rg-location-map-shell .leaflet-top,
        .rg-location-map-shell .leaflet-bottom,
        .rg-location-map-shell .leaflet-control {
          position: absolute !important;
        }
        .rg-location-map-shell .leaflet-tile-container img,
        .rg-location-map-shell .leaflet-tile {
          position: absolute !important;
          max-width: none !important;
        }
        .rg-place-autocomplete-host {
          min-height: 2.75rem;
          width: 100%;
        }
        .rg-place-autocomplete-host rg-place-autocomplete,
        .rg-place-autocomplete-host .rg-address-autocomplete-widget {
          width: 100%;
          display: block;
          --gmp-mat-color-surface: #1e293b;
          --gmp-mat-color-on-surface: #f8fafc;
          color-scheme: dark;
        }
      `}</style>

      {placesOn && (
        <div className="hidden sm:block space-y-2">
          <label
            id="job-site-address-label"
            className="block text-sm font-bold text-emerald-300"
          >
            Search an address
          </label>
          <AddressAutocomplete
            disabled={disabled}
            resetKey={resetKey}
            onSelection={handlePlacesSelection}
          />
          <p className="text-xs text-gray-400">
            Or tap Street below and type — then Find on map. Pin is optional for Free Lookups.
          </p>
        </div>
      )}

      <div
        className="bg-slate-700/50 p-4 rounded-lg border border-purple-500/30 space-y-3"
        onPointerDown={markSiteFieldFocused}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-white flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-400" />
            Site address
          </p>
          <div className="sm:hidden flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('rg-voice-toggle'))}
              disabled={disabled}
              className="min-h-[48px] min-w-[48px] px-3 rounded-lg bg-emerald-700 text-white text-sm font-bold disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
            >
              <Mic className="w-4 h-4" aria-hidden />
              Speak
            </button>
            <button
              type="button"
              onClick={handleAutoDetect}
              disabled={disabled || loading || collapseMap}
              className="min-h-[48px] px-3 rounded-lg bg-cyan-700 text-white text-sm font-bold disabled:opacity-50"
            >
              {loading ? 'Locating…' : 'Use GPS'}
            </button>
          </div>
          {locationConfirmed && pinReady ? (
            <p className="flex items-center gap-1.5 text-xs text-emerald-300 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              Pin locked (optional)
            </p>
          ) : pinReady ? (
            <p className="text-xs text-gray-400 font-medium">Pin placed — editable</p>
          ) : null}
        </div>
        {(address || city || zip || pinReady || locationConfirmed) && (
        <div className="flex flex-col sm:flex-row gap-2">
          {locationConfirmed ? (
            <button
              type="button"
              onClick={unlockPin}
              disabled={disabled}
              className="flex-1 px-3 py-2.5 min-h-[48px] rounded-lg border border-amber-500/50 bg-amber-500/10 hover:bg-amber-500/20 text-amber-100 text-sm font-bold disabled:opacity-50"
            >
              Unlock pin
            </button>
          ) : pinReady ? (
            <button
              type="button"
              onClick={lockPin}
              disabled={disabled}
              className="flex-1 px-3 py-2.5 min-h-[48px] rounded-lg border border-slate-500 bg-slate-900/60 hover:bg-slate-800 text-white text-sm font-semibold disabled:opacity-50"
            >
              Lock pin (optional)
            </button>
          ) : null}
          <button
            type="button"
            onClick={clearSite}
            disabled={disabled}
            className="flex-1 px-3 py-2.5 min-h-[48px] rounded-lg border border-slate-500 bg-slate-900/60 hover:bg-slate-800 text-white text-sm font-semibold disabled:opacity-50"
          >
            Clear site
          </button>
        </div>
        )}
        {pinReady && (
          <p className="text-xs text-gray-400">
            Coordinates: {lat!.toFixed(5)}, {lng!.toFixed(5)}
          </p>
        )}
        <div data-rg-site-fields>
          <div>
            <label className="block text-gray-300 text-xs font-semibold mb-1" htmlFor="rg-jobsite-street">
              Street *
            </label>
            <input
              key={`rg-street-${resetKey}`}
              id="rg-jobsite-street"
              type="text"
              name={`rg_jobsite_street_${resetKey}`}
              value={address}
              onChange={onFieldChange(setAddress, 'address')}
              onPointerDown={markSiteFieldFocused}
              onFocus={markSiteFieldFocused}
              onBlur={onSiteFieldBlur}
              disabled={disabled || locationConfirmed}
              readOnly={!siteFieldsUnlocked}
              className="w-full px-3 py-2 min-h-[48px] bg-slate-800 border border-slate-600 rounded-lg text-white text-base disabled:opacity-70"
              placeholder=""
              autoComplete="new-password"
              autoCorrect="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-form-type="other"
            />
          </div>
          <div className="grid grid-cols-3 gap-2 mt-3">
            <div>
              <label className="block text-gray-300 text-xs font-semibold mb-1" htmlFor="rg-jobsite-city">
                City *
              </label>
              <input
                key={`rg-city-${resetKey}`}
                id="rg-jobsite-city"
                type="text"
                name={`rg_jobsite_city_${resetKey}`}
                value={city}
                onChange={onFieldChange(setCity, 'city')}
                onFocus={markSiteFieldFocused}
                onBlur={onSiteFieldBlur}
                disabled={disabled || locationConfirmed}
                readOnly={!siteFieldsUnlocked}
                className="w-full px-3 py-2 min-h-[48px] bg-slate-800 border border-slate-600 rounded-lg text-white text-base disabled:opacity-70"
                placeholder=""
                autoComplete="new-password"
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
              />
            </div>
            <div>
              <label className="block text-gray-300 text-xs font-semibold mb-1" htmlFor="rg-jobsite-state">
                State *
              </label>
              <input
                key={`rg-state-${resetKey}`}
                id="rg-jobsite-state"
                type="text"
                name={`rg_jobsite_state_${resetKey}`}
                value={state}
                onChange={onFieldChange(setState, 'state')}
                onFocus={markSiteFieldFocused}
                onBlur={onSiteFieldBlur}
                disabled={disabled || locationConfirmed}
                readOnly={!siteFieldsUnlocked}
                className="w-full px-3 py-2 min-h-[48px] bg-slate-800 border border-slate-600 rounded-lg text-white text-base disabled:opacity-70"
                placeholder=""
                autoComplete="new-password"
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
              />
            </div>
            <div>
              <label className="block text-gray-300 text-xs font-semibold mb-1" htmlFor="rg-jobsite-zip">
                ZIP *
              </label>
              <input
                key={`rg-zip-${resetKey}`}
                id="rg-jobsite-zip"
                type="text"
                name={`rg_jobsite_zip_${resetKey}`}
                value={zip}
                onChange={onFieldChange(setZip, 'zip')}
                onFocus={markSiteFieldFocused}
                onBlur={onSiteFieldBlur}
                disabled={disabled || locationConfirmed}
                readOnly={!siteFieldsUnlocked}
                inputMode="numeric"
                className="w-full px-3 py-2 min-h-[48px] bg-slate-800 border border-slate-600 rounded-lg text-white text-base disabled:opacity-70"
                placeholder=""
                autoComplete="new-password"
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
              />
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleConfirmLocation}
          disabled={disabled || loading || locationConfirmed}
          className={`${(address || '').trim() ? '' : 'max-sm:hidden'} w-full px-4 py-3 min-h-[48px] border border-emerald-400/50 bg-slate-900/40 text-emerald-50 font-bold rounded-lg disabled:opacity-50 disabled:cursor-not-allowed`}
        >
          {loading
            ? 'Placing pin…'
            : pinReady
              ? 'Update pin from address'
              : 'Find on map'}
        </button>
        {pinReady && !locationConfirmed ? (
          <p className="text-center text-gray-400 text-xs">
            Pin is ready and editable. Lock only if you want to freeze these fields.
          </p>
        ) : null}
        {locationConfirmed ? (
          <p className="text-center text-green-400 font-bold text-sm">
            ✓ Pin locked — Unlock above to edit
          </p>
        ) : null}
      </div>

      <button
        type="button"
        onClick={handleAutoDetect}
        disabled={disabled || loading || collapseMap}
        className="hidden sm:flex w-full px-4 py-3 min-h-[48px] bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-bold rounded-lg transition shadow-lg shadow-blue-500/20 disabled:opacity-50 disabled:cursor-not-allowed items-center justify-center gap-2"
      >
        <Navigation className="w-4 h-4" />
        {loading ? 'Detecting / reading address…' : 'Auto-Detect My Location'}
      </button>

      {error && (
        <div className="flex gap-3 p-4 bg-amber-500/15 border border-amber-500/35 rounded-lg">
          <AlertCircle className="w-5 h-5 text-amber-300 flex-shrink-0 mt-0.5" />
          <p className="text-amber-100 text-sm">{error}</p>
        </div>
      )}

      {collapseMap && locationConfirmed && (
        <div className="text-center text-green-400 font-bold text-sm">
          ✓ Location confirmed — map hidden while results are open
        </div>
      )}

      {showMapUi && (
        <div className="space-y-2 relative" style={{ position: 'relative', zIndex: 0 }}>
          <div
            ref={mapContainer}
            className="rg-location-map-shell w-full h-28 sm:h-80 rounded-lg border border-purple-500/30 bg-slate-700"
            style={MAP_SHELL_STYLE}
          />
          <div className="flex flex-wrap items-center justify-center gap-2">
            <p className="text-gray-400 text-sm text-center">
              Type the site address above to drop the pin — or click the map to nudge it
            </p>
            <button
              type="button"
              onClick={() => {
                destroyMap();
                mapHealAttemptsRef.current = 0;
                setMapVisible(true);
                setMapEpoch((n) => n + 1);
                setError('Reloading map…');
                window.setTimeout(() => setError(''), 1200);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-500 bg-slate-900/70 text-xs font-semibold text-gray-200 hover:bg-slate-800"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reload map
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
