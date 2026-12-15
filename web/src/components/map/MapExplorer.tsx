'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useRef, useState } from 'react';
import MapCanvas, { type MapPin } from './MapCanvas';
import { BUSINESS_CATEGORIES, MAP_CITIES, categoryOf, mapCityOf } from '@/lib/businesses';
import { STAY_TYPE_COLORS, STAY_TYPE_OPTIONS, moveInText, stayPrice, stayTypeLabel } from '@/lib/stays';
import { useLang, useMessages } from '@/lib/i18n/client';
import { labelFor } from '@/lib/i18n/lang';
import type { Business, Stay } from '@/lib/types';

export type MapMode = 'biz' | 'stay';

type Props = {
  mode: MapMode;
  citySlug: string;
  category: string;
  stayType: string;
  businesses: Business[];
  stays: Stay[];
  /** Before the render cap, so the panel can say when it is showing a subset. */
  totalCount: number;
  /** `near` from the URL (lng,lat), when results were fetched around a point */
  near: string | null;
  /** A place to open on arrival (`?stay=` from the home screen) */
  openId?: string | null;
};

/** One row in the left panel, whichever mode is on. */
type Row = {
  id: string;
  href: string;
  category: string;
  color: string;
  name: string;
  sub: string;
  meta: string;
  image: string | null;
  lat: number | null;
  lng: number | null;
  pinLabel: string;
};

/** Great-circle distance, for "has the map moved" and "which city am I in". */
function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export default function MapExplorer({
  mode,
  citySlug,
  category,
  stayType,
  businesses,
  stays,
  totalCount,
  near,
  openId: initialOpenId = null,
}: Props) {
  const router = useRouter();
  // Highlighted pin (list hover or pin tap) vs. the place whose preview card is open (pin tap only)
  const [selectedId, setSelectedId] = useState<string | null>(initialOpenId);
  const [openId, setOpenId] = useState<string | null>(initialOpenId);
  // The button's visibility is state (re-renders only when it flips); the latest centre is a ref
  const [moved, setMoved] = useState(false);
  const movedCentre = useRef<{ lat: number; lng: number } | null>(null);
  // `m` is the mode toggle's loop variable below, so the strings are `t`.
  const all = useMessages();
  const t = all.map;
  const lang = useLang();

  const city = mapCityOf(citySlug);
  const biz = mode === 'biz';

  // Where the map sits: the `near` point (after "search this area" / "my location") or the city centre
  const linked = initialOpenId ? stays.find((x) => x.id === initialOpenId) : undefined;
  const focus = useMemo(() => {
    const [lng, lat] = (near ?? '').split(',').map(Number);
    if (near && Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
    if (linked?.lat != null && linked?.lng != null) return { lat: linked.lat, lng: linked.lng };
    return { lat: city.lat, lng: city.lng };
  }, [near, city.lat, city.lng, linked?.lat, linked?.lng]);

  // "Search this area" only once the map has actually moved away (> ~400 m) from the
  // current results. Setting state only on a real change keeps zooming from re-rendering
  // the whole panel every time the camera settles.
  const onCentreChange = useCallback(
    (lat: number, lng: number) => {
      movedCentre.current = { lat, lng };
      setMoved(distanceKm(focus, { lat, lng }) > 0.4);
    },
    [focus]
  );

  const rows: Row[] = useMemo(() => {
    if (biz) {
      return businesses.map((b) => {
        const cat = categoryOf(b.category);
        return {
          id: b.id,
          href: `/businesses/${b.id}`,
          category: labelFor(cat, lang),
          color: cat.color,
          name: b.name,
          sub: b.address,
          meta: [
            b.ratingCount > 0 ? t.rating(b.ratingAvg.toFixed(1), b.ratingCount) : t.noReviews,
            b.distanceKm != null ? `${b.distanceKm.toFixed(1)}km` : null,
          ]
            .filter(Boolean)
            .join(' · '),
          image: b.images?.[0] ?? null,
          lat: b.lat,
          lng: b.lng,
          pinLabel: labelFor(cat, lang),
        };
      });
    }
    return stays.map((s) => ({
      id: s.id,
      href: `/stays/${s.id}`,
      category: stayTypeLabel(s.stayType, lang),
      color: STAY_TYPE_COLORS[s.stayType] ?? '#374151',
      name: s.title,
      sub: [stayPrice(s.price, s.priceUnit, lang), moveInText(s.moveInDate, lang, all.stay.immediate)].filter(Boolean).join(' · '),
      meta: s.neighborhood || '',
      image: s.images?.[0] ?? null,
      lat: s.lat ?? null,
      lng: s.lng ?? null,
      pinLabel: stayPrice(s.price, s.priceUnit, lang),
    }));
  }, [biz, businesses, stays, lang, t, all.stay.immediate]);

  const pins: MapPin[] = useMemo(
    () =>
      rows
        .filter((r): r is Row & { lat: number; lng: number } => r.lat != null && r.lng != null)
        .map((r) => ({ id: r.id, lat: r.lat, lng: r.lng, label: r.pinLabel, color: r.color })),
    [rows]
  );

  // Tapping a pin opens its preview card over the map. On desktop the list also scrolls to
  // that row; on a phone the list sits under the map, so scrolling would yank the map away.
  const onPinSelect = useCallback((id: string) => {
    setSelectedId(id);
    setOpenId(id);
    if (window.matchMedia('(min-width: 768px)').matches) {
      document.getElementById(`map-row-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, []);
  const closePreview = useCallback(() => setOpenId(null), []);
  const openRow = openId ? rows.find((r) => r.id === openId) ?? null : null;

  /** Filters are links so the URL stays the source of truth and is shareable. */
  const hrefWith = useCallback(
    (overrides: Record<string, string>) => {
      const query = new URLSearchParams({ mode, city: citySlug, category, type: stayType, ...overrides });
      for (const [k, v] of [...query.entries()]) {
        if (!v || (k === 'mode' && v === 'biz')) query.delete(k);
      }
      const qs = query.toString();
      return qs ? `/map?${qs}` : '/map';
    },
    [mode, citySlug, category, stayType]
  );

  // "My location": results nearest to you, in the closest supported city
  const onLocated = useCallback(
    (p: { lat: number; lng: number }) => {
      const nearest = MAP_CITIES.reduce((best, c) => (distanceKm(p, c) < distanceKm(p, best) ? c : best));
      setMoved(false);
      router.push(hrefWith({ city: nearest.key, near: `${p.lng.toFixed(5)},${p.lat.toFixed(5)}` }), { scroll: false });
    },
    [router, hrefWith]
  );

  const chips = biz
    ? [{ key: '', label: all.common.all }, ...BUSINESS_CATEGORIES.map((c) => ({ key: c.key, label: labelFor(c, lang) }))]
    : [{ key: '', label: all.common.all }, ...STAY_TYPE_OPTIONS.map((o) => ({ key: o.key, label: labelFor(o, lang) }))];
  const activeChip = biz ? category : stayType;
  const chipParam = biz ? 'category' : 'type';

  return (
    // On md+ the explorer is one viewport-tall card: the list scrolls inside it and the map
    // stays put. Left to stretch with the list (120 rows), the map ran far below the fold.
    <div className="flex flex-wrap items-stretch overflow-hidden rounded-card border border-line-soft bg-surface md:h-[calc(100dvh-7.5rem)] md:min-h-[520px] md:flex-nowrap">
      {/* Map first on a phone. Stacked the other way round, 120 list rows pushed
          the map so far down it was effectively gone. */}
      <section className="order-2 flex w-full flex-col border-line bg-surface md:order-1 md:min-h-0 md:max-w-[400px] md:flex-[0_0_380px] md:border-r">
        <div className="px-5 pt-5 pb-3.5">
          <div className="grid grid-cols-2 gap-1 rounded-control bg-field p-1">
            {(
              [
                { id: 'biz', label: t.modeBiz },
                { id: 'stay', label: t.modeStay },
              ] as const
            ).map((m) => {
              const on = m.id === mode;
              return (
                <Link
                  key={m.id}
                  href={hrefWith({ mode: m.id, category: '', type: '' })}
                  aria-current={on ? 'true' : undefined}
                  className={`flex h-10 items-center justify-center rounded-[9px] text-[14.5px] font-bold ${
                    on ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink-3'
                  }`}
                >
                  {m.label}
                </Link>
              );
            })}
          </div>

          <div className="mt-3.5 flex gap-2 overflow-x-auto pb-0.5">
            {chips.map((chip) => {
              const on = chip.key === activeChip;
              return (
                <Link
                  key={chip.key || 'all'}
                  href={hrefWith({ [chipParam]: chip.key })}
                  aria-current={on ? 'true' : undefined}
                  className={`flex h-9 shrink-0 items-center rounded-pill border px-3.5 text-[13.5px] font-semibold whitespace-nowrap ${
                    on
                      ? 'border-ink bg-ink text-white'
                      : 'border-line-strong bg-surface text-ink-3 hover:bg-field'
                  }`}
                >
                  {chip.label}
                </Link>
              );
            })}
          </div>

          <div className="mt-3.5 flex gap-2 overflow-x-auto pb-0.5">
            {MAP_CITIES.map((c) => {
              const on = c.key === citySlug;
              return (
                <Link
                  key={c.key}
                  href={hrefWith({ city: c.key })}
                  aria-current={on ? 'true' : undefined}
                  className={`flex h-8 shrink-0 items-center rounded-pill px-3 text-[13px] whitespace-nowrap ${
                    on ? 'bg-brand-tint font-bold text-brand-ink-hover' : 'text-muted hover:bg-field'
                  }`}
                >
                  {labelFor(c, lang)}
                </Link>
              );
            })}
          </div>

          <p className="mt-3.5 text-[13px] text-muted">
            {t.count(labelFor(city, lang), totalCount)}
            <strong className="text-ink">{t.places(totalCount)}</strong>
            {totalCount > rows.length ? (
              <span className="ml-1">{t.nearestOnly(rows.length)}</span>
            ) : pins.length < rows.length ? (
              <span className="ml-1">{t.onMap(pins.length)}</span>
            ) : null}
          </p>
        </div>

        {rows.length === 0 ? (
          <p className="border-t border-line-faint px-5 py-10 text-sm text-muted">
            {biz ? t.noBiz : t.noStay}
          </p>
        ) : (
          <ul className="border-t border-line-faint md:min-h-0 md:flex-1 md:overflow-y-auto">
            {rows.map((row) => {
              const on = row.id === selectedId;
              return (
                <li key={row.id} id={`map-row-${row.id}`}>
                  <Link
                    href={row.href}
                    prefetch={false}
                    onMouseEnter={() => setSelectedId(row.id)}
                    onFocus={() => setSelectedId(row.id)}
                    className={`flex gap-3.5 border-b border-line-faint px-5 py-4 text-ink ${
                      on ? 'bg-brand-tint-soft' : 'hover:bg-field'
                    }`}
                  >
                    <span className="relative size-18 shrink-0 overflow-hidden rounded-xl bg-shade">
                      {row.image ? (
                        <Image src={row.image} alt="" fill sizes="72px" className="object-cover" />
                      ) : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold" style={{ color: row.color }}>
                        {row.category}
                      </span>
                      <span className="mt-0.5 block truncate text-[15.5px] font-semibold">
                        {row.name}
                      </span>
                      <span className="mt-0.5 block truncate text-[13px] text-ink-3">{row.sub}</span>
                      {row.meta ? (
                        <span className="mt-1 block truncate text-[12.5px] text-muted">{row.meta}</span>
                      ) : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        <div className="border-t border-line-faint px-5 py-3.5">
          <Link
            href={biz ? '/businesses/new' : '/stays/new'}
            className="flex h-11 items-center justify-center rounded-control border border-[#D8D6F4] text-[14.5px] font-semibold text-brand-ink-hover hover:bg-brand-tint-soft"
          >
            {biz ? t.bizRequest : t.postRoom}
          </Link>
        </div>
      </section>

      <section
        aria-label={t.mapLabel}
        className="relative order-1 h-[46vh] w-full border-b border-line-faint md:order-2 md:h-full md:min-w-0 md:flex-1 md:border-b-0"
      >
        <MapCanvas
          focus={focus}
          pins={pins}
          selectedId={selectedId}
          onSelect={onPinSelect}
          onMapClick={closePreview}
          onCentreChange={onCentreChange}
          onLocated={onLocated}
        />

        {moved ? (
          <div className="pointer-events-none absolute inset-x-0 top-16 flex justify-center sm:top-4">
            <button
              type="button"
              onClick={() => {
                const c = movedCentre.current;
                if (!c) return;
                // Refetch sorted by distance from where the map now sits. The
                // API takes `near` as lng,lat — that order, not lat,lng.
                router.push(
                  hrefWith({ near: `${c.lng.toFixed(5)},${c.lat.toFixed(5)}` }),
                  { scroll: false }
                );
                setMoved(false);
              }}
              className="pointer-events-auto h-10 rounded-pill bg-surface px-4 text-sm font-semibold text-brand-ink-hover shadow-lg"
            >
              {t.searchHere}
            </button>
          </div>
        ) : null}

        {openRow ? (
          <div className="pointer-events-none absolute bottom-3 left-3 right-16 flex md:right-auto md:bottom-6 md:left-6">
            <div
              role="dialog"
              aria-label={openRow.name}
              className="pointer-events-auto relative flex w-full max-w-[420px] gap-3.5 rounded-[16px] bg-surface p-3.5 shadow-[0_8px_30px_rgba(0,0,0,0.18)]"
            >
              <span className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-shade">
                {openRow.image ? (
                  <Image src={openRow.image} alt="" fill sizes="96px" className="object-cover" />
                ) : null}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-xs font-bold" style={{ color: openRow.color }}>
                  {openRow.category}
                </span>
                <span className="mt-0.5 line-clamp-2 pr-6 text-[15px] leading-snug font-semibold text-ink">
                  {openRow.name}
                </span>
                <span className="mt-0.5 truncate text-[13px] text-ink-3">{openRow.sub}</span>
                {openRow.meta ? <span className="truncate text-[12.5px] text-muted">{openRow.meta}</span> : null}
                <Link
                  href={openRow.href}
                  prefetch={false}
                  className="mt-auto flex h-9 items-center justify-center rounded-control bg-brand-strong text-[14px] font-semibold text-white hover:bg-brand-ink-hover"
                >
                  {t.viewDetail}
                </Link>
              </span>
              <button
                type="button"
                onClick={closePreview}
                aria-label={all.common.close}
                className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-full text-muted hover:bg-field hover:text-ink"
              >
                ✕
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
