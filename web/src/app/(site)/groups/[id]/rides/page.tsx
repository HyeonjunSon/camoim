import type { Metadata } from 'next';
import Link from 'next/link';
import RideCalendar from '@/components/RideCalendar';
import { PlusIcon } from '@/components/icons';
import { apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import { loadRideGroup } from '@/lib/rideGroup';
import {
  RIDE_AREA_GROUPS, RIDE_RESORTS, addMonths, areaLabel, countByDay, dayKeyText, resortLabel,
  rideApiQuery, rideWhenText, torontoDateKey, type Ride,
} from '@/lib/rides';

export const metadata: Metadata = {
  title: '스키 카풀',
  robots: { index: false, follow: false },
};

// `cal=1` keeps the date popup open while paging months; picking a day drops it
type Filters = { role?: string; from?: string; to?: string; day?: string; month?: string; cal?: string };
type Props = { params: Promise<{ id: string }>; searchParams: Promise<Filters> };

const ROLE_TONE = {
  driver: 'bg-[#D1FAE5] text-[#047857]',
  passenger: 'bg-[#FEF3C7] text-[#B45309]',
} as const;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

export default async function RidesPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const [{ group }, { lang, m: all }] = await Promise.all([loadRideGroup(id), getI18n()]);
  const m = all.ride;

  const today = torontoDateKey(new Date());
  const minMonth = today.slice(0, 7);
  const maxMonth = addMonths(minMonth, 5); // the API accepts trips up to 180 days ahead
  const day = sp.day && DAY_RE.test(sp.day) && sp.day >= today ? sp.day : undefined;
  const wanted = sp.month && MONTH_RE.test(sp.month) ? sp.month : (day ?? today).slice(0, 7);
  const month = wanted < minMonth ? minMonth : wanted > maxMonth ? maxMonth : wanted;

  // One request for every upcoming trip on this route: the calendar's dots come from
  // the same list the day filter narrows, so they can never disagree. A single group
  // stays well under the API's 50-trip page.
  const { rides } = await apiFetch<{ rides: Ride[]; total: number }>(
    `/groups/${id}/rides?${rideApiQuery({ role: sp.role, from: sp.from, to: sp.to })}`
  );
  const counts = countByDay(rides);
  const shown = day ? rides.filter((r) => torontoDateKey(r.departAt) === day) : rides;

  const base = `/groups/${group.id}/rides`;
  function href(overrides: Filters) {
    const next = new URLSearchParams();
    const merged: Filters = { role: sp.role, from: sp.from, to: sp.to, day, month, cal: undefined, ...overrides };
    for (const [k, v] of Object.entries(merged)) if (v) next.set(k, v);
    const qs = next.toString();
    return qs ? `${base}?${qs}` : base;
  }

  const label = (o: { ko: string; en: string }) => (lang === 'en' ? o.en : o.ko);
  const select =
    'h-11 min-w-0 flex-1 rounded-control border border-line-strong bg-surface px-3 text-[14.5px] text-ink outline-none focus:border-brand-strong';
  const roleTab = (on: boolean) =>
    `flex h-9 flex-1 items-center justify-center rounded-[10px] text-[13.5px] font-semibold ${
      on ? 'bg-surface text-ink shadow-[0_1px_3px_rgba(0,0,0,0.08)]' : 'text-muted hover:text-ink-3'
    }`;

  return (
    <main className="mx-auto max-w-[760px] px-4 pb-20 pt-6 sm:px-6">
      <nav aria-label={all.post.breadcrumb} className="mb-4 flex gap-2 text-[13.5px] text-muted">
        <Link href="/groups" className="hover:text-ink-3">{all.group.title}</Link>
        <span aria-hidden>›</span>
        <Link href={`/groups/${group.id}`} className="truncate hover:text-ink-3">{group.name}</Link>
      </nav>

      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[26px] font-bold -tracking-[0.5px]">🚗 {m.title}</h1>
        <Link
          href={`/groups/${group.id}/rides/new`}
          className="flex h-11 shrink-0 items-center gap-1.5 rounded-control bg-brand-strong px-4 text-[15px] font-semibold text-white shadow-[0_4px_12px_rgba(107,99,208,0.25)] hover:bg-brand-ink-hover"
        >
          <PlusIcon size={16} />
          {m.post}
        </Link>
      </div>

      <div className="mt-5 flex flex-col gap-3 rounded-card border border-line-soft bg-surface p-4">
        <form method="get" className="flex items-center gap-2">
          <select name="from" defaultValue={sp.from ?? ''} aria-label={m.from} className={select}>
            <option value="">{m.anyFrom}</option>
            {RIDE_AREA_GROUPS.map((g) => (
              <optgroup key={g.key} label={label(g)}>
                {g.areas.map((a) => <option key={a.key} value={a.key}>{label(a)}</option>)}
              </optgroup>
            ))}
          </select>
          <span aria-hidden className="text-ink-3">→</span>
          <select name="to" defaultValue={sp.to ?? ''} aria-label={m.to} className={select}>
            <option value="">{m.anyTo}</option>
            {RIDE_RESORTS.map((r) => <option key={r.key} value={r.key}>{label(r)}</option>)}
          </select>
          {sp.role ? <input type="hidden" name="role" value={sp.role} /> : null}
          {day ? <input type="hidden" name="day" value={day} /> : null}
          <button type="submit" className="h-11 shrink-0 rounded-control bg-ink px-4 text-sm font-bold text-surface">
            {m.apply}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {/* Date: a button; the calendar opens only when asked for. <details> needs no client JS */}
          <details className="group relative" open={sp.cal === '1'}>
            <summary
              className={`flex h-11 cursor-pointer list-none items-center gap-2 rounded-control border px-3.5 text-[14.5px] font-semibold [&::-webkit-details-marker]:hidden ${
                day ? 'border-brand-strong/50 bg-brand-tint text-brand-ink' : 'border-line-strong text-ink-2 hover:bg-field'
              }`}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <rect x="3" y="5" width="18" height="16" rx="2" />
                <path d="M16 3v4M8 3v4M3 10h18" />
              </svg>
              {day ? dayKeyText(day, lang) : m.pickDay}
              <span aria-hidden className="text-xs transition-transform group-open:rotate-180">▾</span>
            </summary>
            <div className="absolute left-0 top-full z-20 mt-2 w-[320px] max-w-[calc(100vw-2rem)] shadow-[0_12px_32px_rgba(20,20,40,0.14)]">
              <RideCalendar
                month={month}
                minMonth={minMonth}
                maxMonth={maxMonth}
                today={today}
                selected={day}
                counts={counts}
                lang={lang}
                dayHref={(d) => href({ day: d ?? undefined })}
                monthHref={(mo) => href({ month: mo, cal: '1' })}
                labels={{ prev: m.prevMonth, next: m.nextMonth, today: m.thisMonth, anyDay: m.anyDay }}
              />
            </div>
          </details>
          {day ? (
            <Link href={href({ day: undefined })} aria-label={m.anyDay}
              className="flex size-11 items-center justify-center rounded-control bg-field text-muted hover:text-ink-3">
              ✕
            </Link>
          ) : null}

          <nav aria-label={m.role} className="ml-auto flex gap-1 rounded-control bg-field p-1">
            {([['', m.all], ['driver', m.driver], ['passenger', m.passenger]] as const).map(([key, text]) => (
              <Link key={key || 'all'} href={href({ role: key })} scroll={false}
                aria-current={(sp.role ?? '') === key ? 'true' : undefined} className={`${roleTab((sp.role ?? '') === key)} px-3.5`}>
                {text}
              </Link>
            ))}
          </nav>
        </div>
      </div>

      <div className="mt-5">
        <section>
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-[17px] font-bold">{day ? dayKeyText(day, lang) : m.upcoming}</h2>
            <span className="text-[13px] font-semibold text-muted">{shown.length}</span>
          </div>

          {shown.length === 0 ? (
            <div className="flex flex-col items-center rounded-card border border-dashed border-line-strong bg-surface px-5 py-14 text-center">
              <span aria-hidden className="text-4xl">🎿</span>
              <p className="mt-3 text-[15px] font-semibold text-ink-2">{m.empty}</p>
              <Link
                href={`/groups/${group.id}/rides/new`}
                className="mt-5 flex h-10 items-center gap-1.5 rounded-control border border-line-strong px-4 text-sm font-semibold text-ink-2 hover:bg-field"
              >
                <PlusIcon size={14} />
                {m.post}
              </Link>
            </div>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {shown.map((ride) => (
                <li key={ride.id}>
                  <Link
                    href={`/groups/${group.id}/rides/${ride.id}`}
                    className={`block rounded-card border border-line-soft bg-surface px-5 py-4 text-ink transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[0_8px_24px_rgba(20,20,40,0.07)] ${
                      ride.status === 'full' ? 'opacity-60' : ''
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <span className={`rounded-md px-1.5 py-0.5 text-[12px] font-bold ${ROLE_TONE[ride.role]}`}>
                        {ride.role === 'driver' ? m.driver : m.passenger}
                      </span>
                      {ride.status === 'full' ? (
                        <span className="rounded-md bg-field px-1.5 py-0.5 text-[12px] font-bold text-muted">{m.statusFull}</span>
                      ) : null}
                      {ride.isMine ? <span className="ml-auto text-[12px] font-bold text-brand-ink">{m.mine}</span> : null}
                    </span>
                    <span className="mt-2 block text-[17px] font-bold">
                      {areaLabel(ride.fromArea, lang)} → {resortLabel(ride.toResort, lang)}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-[14.5px]">
                      <span>{rideWhenText(ride, lang)}</span>
                      <span className="font-semibold">
                        {ride.role === 'driver' ? m.seatsLeft(ride.seats) : m.people(ride.seats)}
                        {ride.role === 'driver' && ride.pricePerSeat != null ? ` · ${m.perSeat(ride.pricePerSeat)}` : ''}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-[12.5px] text-muted">{m.timesNote}</p>
        </section>
      </div>
    </main>
  );
}
