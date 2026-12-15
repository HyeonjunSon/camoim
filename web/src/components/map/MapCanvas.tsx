'use client';

import {
  APIProvider,
  AdvancedMarker,
  ControlPosition,
  Map,
  MapControl,
  useMap,
} from '@vis.gl/react-google-maps';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useMessages } from '@/lib/i18n/client';

export type MapPin = {
  id: string;
  lat: number;
  lng: number;
  label: string;
  color: string;
};

type LatLng = { lat: number; lng: number };

const MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? '';

/** Below this zoom the label pills (up to 120 of them) collapse into dots, so a zoomed-out
 *  city reads as a spread of points instead of a pile of overlapping labels. */
const LABEL_MIN_ZOOM = 13;
/** Zoom used after "my location" — a few blocks around you. */
const LOCATE_ZOOM = 15;

export function mapsConfigured(): boolean {
  return MAPS_KEY.length > 0;
}

/** Pans when the focus point changes (city switch, "my location"), never on the user's own drag. */
function Recentre({ lat, lng }: LatLng) {
  const map = useMap();
  useEffect(() => {
    map?.panTo({ lat, lng });
  }, [map, lat, lng]);
  return null;
}

/** Reports the centre once the camera settles, and whether we are zoomed in enough for labels. */
function CameraWatcher({
  onIdle,
  onCompactChange,
}: {
  onIdle: (lat: number, lng: number) => void;
  onCompactChange: (compact: boolean) => void;
}) {
  const map = useMap();
  // Kept in refs so the listeners are attached once, not on every parent render
  const idleRef = useRef(onIdle);
  const compactRef = useRef(onCompactChange);
  useEffect(() => {
    idleRef.current = onIdle;
    compactRef.current = onCompactChange;
  }, [onIdle, onCompactChange]);

  useEffect(() => {
    if (!map) return;
    const idle = map.addListener('idle', () => {
      const c = map.getCenter();
      if (c) idleRef.current(c.lat(), c.lng());
    });
    // zoom_changed fires many times during a pinch; the parent only re-renders when the
    // threshold is actually crossed (setState with an unchanged boolean is a no-op).
    const zoom = map.addListener('zoom_changed', () => {
      compactRef.current((map.getZoom() ?? 12) < LABEL_MIN_ZOOM);
    });
    return () => {
      idle.remove();
      zoom.remove();
    };
  }, [map]);
  return null;
}

/** One marker. Memoised so hovering a list row or moving the map re-renders only what changed. */
const PinMarker = memo(function PinMarker({
  pin,
  selected,
  compact,
  onSelect,
}: {
  pin: MapPin;
  selected: boolean;
  compact: boolean;
  onSelect: (id: string) => void;
}) {
  const asDot = compact && !selected;
  return (
    <AdvancedMarker
      position={{ lat: pin.lat, lng: pin.lng }}
      onClick={() => onSelect(pin.id)}
      title={pin.label}
      zIndex={selected ? 3 : asDot ? 1 : 2}
    >
      {asDot ? (
        <span
          className="block size-3.5 rounded-full border-2 border-white shadow"
          style={{ background: pin.color }}
        />
      ) : (
        <span
          className="block rounded-[14px] border-2 px-2.5 py-1.5 text-[13px] font-bold whitespace-nowrap shadow-md"
          style={{
            borderColor: pin.color,
            background: selected ? pin.color : '#FFFFFF',
            color: selected ? '#FFFFFF' : pin.color,
          }}
        >
          {pin.label}
        </span>
      )}
    </AdvancedMarker>
  );
});

/** "My location" — a map control stacked with the zoom buttons. */
function LocateControl({ onLocated }: { onLocated: (p: LatLng) => void }) {
  const map = useMap();
  const t = useMessages().map;
  const [state, setState] = useState<'idle' | 'busy' | 'denied' | 'failed'>('idle');

  const locate = useCallback(() => {
    if (!map) return;
    if (!('geolocation' in navigator)) {
      setState('failed');
      return;
    }
    setState('busy');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        map.panTo(p);
        map.setZoom(LOCATE_ZOOM);
        setState('idle');
        onLocated(p);
      },
      (err) => setState(err.code === err.PERMISSION_DENIED ? 'denied' : 'failed'),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, [map, onLocated]);

  // Hide the error hint after a few seconds
  useEffect(() => {
    if (state !== 'denied' && state !== 'failed') return;
    const id = setTimeout(() => setState('idle'), 4000);
    return () => clearTimeout(id);
  }, [state]);

  return (
    // Top-right, as a labelled pill: a bare crosshair square next to the zoom buttons read
    // as part of Google's chrome and people didn't find it. The bottom edge is the preview card's.
    <MapControl position={ControlPosition.TOP_RIGHT}>
      <div className="mr-3 mt-3 flex flex-col items-end gap-2">
        <button
          type="button"
          onClick={locate}
          disabled={state === 'busy'}
          aria-label={t.locateMe}
          className="flex h-10 items-center gap-1.5 rounded-full bg-white pl-2.5 pr-3.5 text-[14px] font-bold text-[#1A73E8] shadow-[0_2px_8px_rgba(0,0,0,0.25)] hover:bg-[#F1F6FE] active:scale-95 disabled:opacity-70"
        >
          <span aria-hidden className="flex size-6 items-center justify-center rounded-full bg-[#1A73E8] text-white">
            {state === 'busy' ? (
              <span className="size-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
            ) : (
              // Material "my_location": a filled dot inside a ring with four ticks
              <svg viewBox="0 0 24 24" className="size-4" fill="currentColor">
                <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm8.94 3A8.99 8.99 0 0 0 13 3.06V1h-2v2.06A8.99 8.99 0 0 0 3.06 11H1v2h2.06A8.99 8.99 0 0 0 11 20.94V23h2v-2.06A8.99 8.99 0 0 0 20.94 13H23v-2h-2.06ZM12 19a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z" />
              </svg>
            )}
          </span>
          {t.locateMe}
        </button>
        {state === 'denied' || state === 'failed' ? (
          <span role="status" className="max-w-56 rounded-lg bg-ink/85 px-2.5 py-1.5 text-[12.5px] font-medium text-white shadow">
            {state === 'denied' ? t.locateDenied : t.locateFailed}
          </span>
        ) : null}
      </div>
    </MapControl>
  );
}

export default memo(function MapCanvas({
  focus,
  pins,
  selectedId,
  onSelect,
  onCentreChange,
  onLocated,
  onMapClick,
}: {
  /** Where the map should sit: the city centre, or the `near` point after a search / "my location" */
  focus: LatLng;
  pins: MapPin[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCentreChange: (lat: number, lng: number) => void;
  onLocated: (p: LatLng) => void;
  /** Tap on empty map — closes the preview card */
  onMapClick?: () => void;
}) {
  const t = useMessages().map;
  // Starts zoomed out (city view), so pins start as dots
  const [compact, setCompact] = useState(true);
  const [me, setMe] = useState<LatLng | null>(null);

  const handleLocated = useCallback(
    (p: LatLng) => {
      setMe(p);
      onLocated(p);
    },
    [onLocated]
  );

  // A missing key is a configuration gap, not an error state: the list beside
  // this panel still works, so say so plainly rather than rendering a grey box.
  if (!MAPS_KEY) {
    return (
      <div className="flex h-full min-h-[240px] items-center justify-center bg-[#EEF0EC] px-6">
        <p className="max-w-[320px] text-center text-sm leading-relaxed text-ink-3">
          {t.cantLoad}
          <br />
          <span className="text-muted">{t.noKey}</span>
        </p>
      </div>
    );
  }

  return (
    <APIProvider apiKey={MAPS_KEY} language="ko" region="CA">
      <Map
        // mapId is required for AdvancedMarker; 'DEMO_MAP_ID' is Google's own
        // default styling and needs no Cloud-console map style of its own.
        mapId="DEMO_MAP_ID"
        defaultCenter={focus}
        defaultZoom={12}
        minZoom={4}
        maxZoom={19}
        // Wheel and trackpad zoom without holding Ctrl — this page is a map, not an article
        gestureHandling="greedy"
        disableDefaultUI
        zoomControl
        // Google's own POI pins open popups over ours; ours are the content here
        clickableIcons={false}
        onClick={onMapClick}
        className="h-full min-h-[240px] w-full"
      >
        <Recentre lat={focus.lat} lng={focus.lng} />
        <CameraWatcher onIdle={onCentreChange} onCompactChange={setCompact} />
        <LocateControl onLocated={handleLocated} />

        {pins.map((pin) => (
          <PinMarker
            key={pin.id}
            pin={pin}
            selected={pin.id === selectedId}
            compact={compact}
            onSelect={onSelect}
          />
        ))}

        {me ? (
          <AdvancedMarker position={me} zIndex={10} title={t.locateMe}>
            <span className="relative flex size-5 items-center justify-center">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#1A73E8]/40" />
              <span className="relative size-3.5 rounded-full border-2 border-white bg-[#1A73E8] shadow" />
            </span>
          </AdvancedMarker>
        ) : null}
      </Map>
    </APIProvider>
  );
});
