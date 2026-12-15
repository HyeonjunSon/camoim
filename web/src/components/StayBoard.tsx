import Link from 'next/link';
import Image from 'next/image';
import type { Board, Stay } from '@/lib/types';
import {
  GENDER_FILTERS,
  MOVE_IN_FILTERS,
  PRICE_STEPS,
  STAY_TYPE_COLORS,
  STAY_TYPE_OPTIONS,
  conditionLabel,
  filterStays,
  moveInText,
  stayCityCounts,
  stayCityKey,
  stayPrice,
  stayTypeLabel,
  type StayFilters,
} from '@/lib/stays';
import { CITIES, boardDescription, boardName, boardTone, cityLabel, tradeLabel } from '@/lib/boards';
import { MAP_CITIES } from '@/lib/businesses';
import { timeAgo } from '@/lib/format';
import { labelFor, type Lang } from '@/lib/i18n/lang';
import type { Messages } from '@/lib/i18n/messages';

/**
 * The roomrent board, shown as listings. Every post on it comes from the stay form,
 * so it reads /stays. The layout follows the other boards (header card, city chips,
 * underline tabs, PostListRow-style rows) so it doesn't feel like a different site;
 * the extra filters sit in small dropdowns in the toolbar. No client JS.
 */
export function parseStayFilters(sp: Record<string, string | string[] | undefined>): StayFilters {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
  const cityKey = stayCityKey(one(sp.city));
  const city = (CITIES as readonly string[]).includes(cityKey) ? cityKey : '';
  const type = STAY_TYPE_OPTIONS.some((t) => t.key === one(sp.type)) ? one(sp.type) : '';
  const max = Number(one(sp.max));
  const maxPrice = (PRICE_STEPS as readonly number[]).includes(max) ? max : 0;
  const gender = (GENDER_FILTERS as readonly string[]).includes(one(sp.gender)) ? one(sp.gender) : '';
  const moveIn = (MOVE_IN_FILTERS as readonly string[]).includes(one(sp.movein)) ? one(sp.movein) : '';
  return { city, type, maxPrice, gender, moveIn };
}

type Key = 'city' | 'type' | 'max' | 'gender' | 'movein';

type Props = {
  board: Board;
  stays: Stay[];
  filters: StayFilters;
  lang: Lang;
  m: Messages;
};

export default function StayBoard({ board, stays, filters, lang, m }: Props) {
  const t = m.stay;
  const list = filterStays(stays, filters);
  const openCount = list.filter((s) => s.status === 'active').length;
  const now = Date.now();
  const basePath = `/boards/${board.slug}`;
  const tone = boardTone(board.slug);
  const hasExtraFilters = !!(filters.maxPrice || filters.gender || filters.moveIn);

  // Chips only for cities that actually have listings (13 empty chips read as a dead board),
  // with counts so the split is visible at a glance. A selected city stays even at 0.
  const cityCounts = stayCityCounts(stays);
  if (filters.city && !cityCounts.some((c) => c.city === filters.city)) {
    cityCounts.push({ city: filters.city, count: 0 });
  }
  const totalOpen = stays.filter((s) => s.status === 'active').length;

  const hrefWith = (o: Partial<Record<Key, string>>) => {
    const merged: Record<Key, string> = {
      city: filters.city.toLowerCase(),
      type: filters.type,
      max: filters.maxPrice ? String(filters.maxPrice) : '',
      gender: filters.gender,
      movein: filters.moveIn,
      ...o,
    };
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(merged)) if (v) q.set(k, v);
    const qs = q.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  const mapCity = MAP_CITIES.find((c) => c.key === filters.city.toLowerCase());
  const mapHref = mapCity ? `/map?mode=stay&city=${mapCity.key}` : '/map?mode=stay';

  const dropdowns: { key: Key; label: string; current: string; options: { v: string; label: string }[] }[] = [
    {
      key: 'max', label: t.fPrice, current: filters.maxPrice ? String(filters.maxPrice) : '',
      options: PRICE_STEPS.map((n) => ({ v: String(n), label: t.priceUnder(n.toLocaleString('en-CA')) })),
    },
    {
      key: 'gender', label: t.fGender, current: filters.gender,
      options: [{ v: 'female', label: t.genderFemale }, { v: 'male', label: t.genderMale }],
    },
    {
      key: 'movein', label: t.fMoveIn, current: filters.moveIn,
      options: [
        { v: 'now', label: t.moveNow },
        { v: 'thisMonth', label: t.moveThisMonth },
        { v: 'nextMonth', label: t.moveNextMonth },
      ],
    },
  ];

  return (
    <>
      <section className="rounded-card border border-line-soft bg-surface px-5 py-5 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <span aria-hidden className="size-3 rounded-full" style={{ background: tone.dot }} />
              <h1 className="text-2xl font-bold -tracking-[0.4px]">{boardName(board.slug, board.name, lang)}</h1>
            </div>
            {board.description ? (
              <p className="mt-1.5 text-[14.5px] text-muted">{boardDescription(board.slug, board.description, lang)}</p>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Link
              href={mapHref}
              className="flex h-11 items-center rounded-control border border-line-strong bg-surface px-4 text-[15px] font-semibold text-ink hover:bg-field"
            >
              {t.boardMap}
            </Link>
            <Link
              href="/stays/new"
              className="flex h-11 items-center rounded-control bg-brand-strong px-4 text-[15px] font-semibold text-white hover:bg-brand-ink-hover"
            >
              {t.boardRegister}
            </Link>
          </div>
        </div>

        <nav aria-label={t.cityNav} className="mt-4 flex flex-wrap gap-2">
          {[{ city: '', count: totalOpen }, ...cityCounts].map((c) => {
            const on = c.city === filters.city;
            return (
              <Link
                key={c.city || 'all'}
                href={hrefWith({ city: c.city.toLowerCase() })}
                aria-current={on ? 'true' : undefined}
                className={`flex h-9 items-center gap-1.5 rounded-pill border px-3.5 text-[13.5px] font-semibold ${
                  on ? 'border-ink bg-ink text-white' : 'border-line-strong bg-surface text-ink-3 hover:bg-field'
                }`}
              >
                {c.city ? cityLabel(c.city, lang) : m.common.all}
                <span className={on ? 'text-white/70' : 'text-muted'}>{c.count}</span>
              </Link>
            );
          })}
        </nav>
      </section>

      <section className="rounded-card border border-line-soft bg-surface">
        <nav aria-label={t.typeNav} className="flex gap-5 overflow-x-auto border-b border-line-faint px-5 pt-3 sm:px-6">
          {[{ v: '', label: m.common.all }, ...STAY_TYPE_OPTIONS.map((o) => ({ v: o.key as string, label: labelFor(o, lang) }))].map((o) => {
            const on = o.v === filters.type;
            return (
              <Link
                key={o.v || 'all'}
                href={hrefWith({ type: o.v })}
                aria-current={on ? 'true' : undefined}
                className={`-mb-px shrink-0 border-b-2 pb-2.5 text-[15px] ${
                  on ? 'border-brand-strong font-bold text-ink' : 'border-transparent font-semibold text-muted hover:text-ink-3'
                }`}
              >
                {o.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-faint px-5 py-3 sm:px-6">
          <p className="text-sm font-bold">{t.boardCount(openCount)}</p>
          <div className="flex flex-wrap items-center gap-2">
            {dropdowns.map((d) => {
              const active = d.options.find((o) => o.v === d.current);
              return (
                // key on the value: picking an option remounts the <details>, which closes it
                <details key={`${d.key}-${d.current}`} className="group relative">
                  <summary
                    className={`flex h-8 cursor-pointer list-none items-center gap-1 rounded-pill border px-3 text-[13px] font-semibold [&::-webkit-details-marker]:hidden ${
                      active ? 'border-ink bg-ink text-white' : 'border-line-strong bg-surface text-ink-3 hover:bg-field'
                    }`}
                  >
                    {active ? active.label : d.label}
                    <span aria-hidden className="text-[10px] transition-transform group-open:rotate-180">▼</span>
                  </summary>
                  <div className="absolute right-0 z-20 mt-1.5 flex min-w-36 flex-col rounded-xl border border-line-soft bg-surface py-1.5 shadow-lg">
                    {[{ v: '', label: t.all }, ...d.options].map((o) => (
                      <Link
                        key={o.v || 'all'}
                        href={hrefWith({ [d.key]: o.v })}
                        aria-current={o.v === d.current ? 'true' : undefined}
                        className={`px-3.5 py-2 text-[13.5px] hover:bg-field ${
                          o.v === d.current ? 'font-bold text-brand-ink' : 'text-ink-3'
                        }`}
                      >
                        {o.label}
                      </Link>
                    ))}
                  </div>
                </details>
              );
            })}
            {hasExtraFilters ? (
              <Link
                href={hrefWith({ max: '', gender: '', movein: '' })}
                className="px-1 text-[13px] text-brand-ink hover:text-brand-ink-hover"
              >
                {t.resetFilters}
              </Link>
            ) : null}
          </div>
        </div>

        {list.length === 0 ? (
          <p className="px-6 py-14 text-center text-sm text-muted">{t.boardEmpty}</p>
        ) : (
          <ul>
            {list.map((s) => {
              const taken = s.status !== 'active';
              const moveIn = moveInText(s.moveInDate, lang, t.immediate);
              const conds = (s.conditions ?? []).slice(0, 3);
              const city = stayCityKey(s.city);
              return (
                <li key={s.id}>
                  <Link
                    href={`/stays/${s.id}`}
                    className={`flex items-start gap-4 border-b border-line-faint px-5 py-4 text-ink hover:bg-brand-tint-soft sm:items-center sm:px-6 ${
                      taken ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`shrink-0 rounded-md px-1.5 py-0.5 text-xs font-bold ${
                            taken ? 'bg-[#EDEDF0] text-ink-3' : 'bg-positive-tint text-positive'
                          }`}
                        >
                          {tradeLabel(board.slug, taken ? 'sold' : 'selling', lang)}
                        </span>
                        <span className="truncate text-base font-semibold">
                          <span style={{ color: STAY_TYPE_COLORS[s.stayType] }}>[{stayTypeLabel(s.stayType, lang)}] </span>
                          {s.title}
                        </span>
                      </div>

                      <p className="mt-1.5 truncate text-sm text-ink-3">
                        <span className={`font-bold ${taken ? 'line-through' : 'text-ink'}`}>
                          {stayPrice(s.price, s.priceUnit, lang)}
                        </span>
                        {s.neighborhood ? <span> · {s.neighborhood}</span> : null}
                        {moveIn ? <span> · 📅 {moveIn}</span> : null}
                      </p>

                      <div className="mt-2 flex flex-wrap gap-x-2.5 gap-y-1 text-[12.5px] text-muted">
                        {city ? <span className="font-semibold text-brand-ink">📍 {cityLabel(city, lang)}</span> : null}
                        {s.createdAt ? <span>{timeAgo(s.createdAt, now, lang)}</span> : null}
                        {conds.map((c) => (
                          <span key={c}>{conditionLabel(c, lang)}</span>
                        ))}
                      </div>
                    </div>

                    <div
                      className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl"
                      style={{ background: s.images?.[0] ? 'var(--color-shade)' : tone.bg }}
                    >
                      {s.images?.[0] ? (
                        <Image src={s.images[0]} alt="" fill sizes="84px" className="object-cover" />
                      ) : (
                        <span aria-hidden className="text-3xl">🏠</span>
                      )}
                      {taken ? (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-[13px] font-bold text-white">
                          {t.filledBadge}
                        </span>
                      ) : null}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
