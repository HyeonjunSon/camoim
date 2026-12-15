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
  stayPrice,
  stayTypeLabel,
  type StayFilters,
} from '@/lib/stays';
import { boardDescription, boardName, cityLabel } from '@/lib/boards';
import { timeAgo } from '@/lib/format';
import { labelFor, type Lang } from '@/lib/i18n/lang';
import type { Messages } from '@/lib/i18n/messages';

/**
 * The roomrent board, shown as listings. Every post on it comes from the stay form,
 * so it reads /stays: structured cards, link-based filters (no JS), a map link and
 * "taken" badges on listings filled in the last few days.
 */
export function parseStayFilters(sp: Record<string, string | string[] | undefined>): StayFilters {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
  const type = STAY_TYPE_OPTIONS.some((t) => t.key === one(sp.type)) ? one(sp.type) : '';
  const max = Number(one(sp.max));
  const maxPrice = (PRICE_STEPS as readonly number[]).includes(max) ? max : 0;
  const gender = (GENDER_FILTERS as readonly string[]).includes(one(sp.gender)) ? one(sp.gender) : '';
  const moveIn = (MOVE_IN_FILTERS as readonly string[]).includes(one(sp.movein)) ? one(sp.movein) : '';
  return { type, maxPrice, gender, moveIn };
}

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
  const hasFilters = !!(filters.type || filters.maxPrice || filters.gender || filters.moveIn);

  const hrefWith = (o: Partial<Record<'type' | 'max' | 'gender' | 'movein', string>>) => {
    const merged = {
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

  const groups: { key: 'type' | 'max' | 'gender' | 'movein'; label: string; current: string; options: { v: string; label: string }[] }[] = [
    {
      key: 'type', label: t.fType, current: filters.type,
      options: STAY_TYPE_OPTIONS.map((o) => ({ v: o.key, label: labelFor(o, lang) })),
    },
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
              <span aria-hidden className="size-3 rounded-full" style={{ background: STAY_TYPE_COLORS.roomrent }} />
              <h1 className="text-2xl font-bold -tracking-[0.4px]">{boardName(board.slug, board.name, lang)}</h1>
            </div>
            {board.description ? (
              <p className="mt-1.5 text-[14.5px] text-muted">{boardDescription(board.slug, board.description, lang)}</p>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Link
              href="/map?mode=stay"
              className="flex h-11 items-center rounded-control border border-line-strong bg-surface px-4 text-[15px] font-semibold text-ink hover:bg-field"
            >
              🗺️ {t.boardMap}
            </Link>
            <Link
              href="/stays/new"
              className="flex h-11 items-center rounded-control bg-brand-strong px-4 text-[15px] font-semibold text-white hover:bg-brand-ink-hover"
            >
              {t.boardRegister}
            </Link>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2.5">
          {groups.map((g) => (
            <div key={g.key} className="flex items-center gap-2 overflow-x-auto">
              <span className="w-12 shrink-0 text-[13px] font-semibold text-muted">{g.label}</span>
              {[{ v: '', label: t.all }, ...g.options].map((o) => {
                const on = o.v === g.current;
                return (
                  <Link
                    key={o.v || 'all'}
                    href={hrefWith({ [g.key]: o.v })}
                    aria-current={on ? 'true' : undefined}
                    className={`flex h-8 shrink-0 items-center rounded-pill border px-3 text-[13px] font-semibold ${
                      on ? 'border-ink bg-ink text-white' : 'border-line-strong bg-surface text-ink-3 hover:bg-field'
                    }`}
                  >
                    {o.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-card border border-line-soft bg-surface">
        <div className="flex items-center justify-between border-b border-line-faint px-5 py-3 sm:px-6">
          <p className="text-[15px] font-bold">{t.boardCount(openCount)}</p>
          {hasFilters ? (
            <Link href={basePath} className="text-[13.5px] text-brand-ink hover:text-brand-ink-hover">
              {t.resetFilters}
            </Link>
          ) : null}
        </div>
        {list.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-muted">{t.boardEmpty}</p>
        ) : (
          <ul>
            {list.map((s) => {
              const taken = s.status !== 'active';
              const moveIn = moveInText(s.moveInDate, lang, t.immediate);
              const conds = (s.conditions ?? []).slice(0, 4);
              return (
                <li key={s.id} className="border-t border-line-faint first:border-t-0">
                  <Link
                    href={`/stays/${s.id}`}
                    className={`flex gap-4 px-5 py-4 text-ink hover:bg-field sm:px-6 ${taken ? 'opacity-55' : ''}`}
                  >
                    <span className="relative size-24 shrink-0 overflow-hidden rounded-[12px] bg-shade sm:size-28">
                      {s.images?.[0] ? (
                        <Image src={s.images[0]} alt="" fill sizes="112px" className="object-cover" />
                      ) : (
                        <span aria-hidden className="flex size-full items-center justify-center text-3xl">🏠</span>
                      )}
                      {taken ? (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-sm font-bold text-white">
                          {t.filledBadge}
                        </span>
                      ) : null}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex items-center gap-2 text-xs">
                        <span className="font-semibold" style={{ color: STAY_TYPE_COLORS[s.stayType] }}>
                          {stayTypeLabel(s.stayType, lang)}
                        </span>
                        {s.city ? <span className="text-muted">{cityLabel(s.city.charAt(0).toUpperCase() + s.city.slice(1), lang)}</span> : null}
                        {s.createdAt ? <span className="ml-auto text-muted">{timeAgo(s.createdAt, now, lang)}</span> : null}
                      </span>
                      <span className={`text-[18px] font-extrabold ${taken ? 'text-muted line-through' : 'text-ink'}`}>
                        {stayPrice(s.price, s.priceUnit, lang)}
                      </span>
                      <span className="line-clamp-2 text-[15px] font-semibold">{s.title}</span>
                      {s.neighborhood || moveIn ? (
                        <span className="truncate text-[13px] text-muted">
                          {[s.neighborhood, moveIn && `📅 ${moveIn}`].filter(Boolean).join(' · ')}
                        </span>
                      ) : null}
                      {conds.length ? (
                        <span className="flex flex-wrap gap-1">
                          {conds.map((c) => (
                            <span key={c} className="rounded-md bg-field px-1.5 py-0.5 text-[12px] font-semibold text-ink-3">
                              {conditionLabel(c, lang)}
                            </span>
                          ))}
                        </span>
                      ) : null}
                    </span>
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
