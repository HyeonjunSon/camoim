import type { Metadata } from 'next';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import { loadRideGroup } from '@/lib/rideGroup';
import {
  RIDE_AREA_GROUPS, RIDE_RESORTS, addDaysToKey, areaLabel, dayKeyText, resortLabel,
  rideApiQuery, rideWhenText, torontoDateKey, type Ride,
} from '@/lib/rides';

export const metadata: Metadata = {
  title: '스키 카풀',
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ role?: string; from?: string; to?: string; day?: string }>;
};

const ROLE_TONE = {
  driver: 'bg-[#D1FAE5] text-[#047857]',
  passenger: 'bg-[#FEF3C7] text-[#B45309]',
} as const;

export default async function RidesPage({ params, searchParams }: Props) {
  const { id } = await params;
  const filters = await searchParams;
  const [{ group }, { lang, m: all }] = await Promise.all([loadRideGroup(id), getI18n()]);
  const m = all.ride;
  const { rides } = await apiFetch<{ rides: Ride[]; total: number }>(
    `/groups/${id}/rides?${rideApiQuery(filters)}`
  );

  const today = torontoDateKey(new Date());
  const days = Array.from({ length: 30 }, (_, i) => addDaysToKey(today, i));
  const label = (o: { ko: string; en: string }) => (lang === 'en' ? o.en : o.ko);
  const select =
    'h-11 min-w-0 flex-1 rounded-control border border-line-strong bg-surface px-3 text-[14.5px] text-ink outline-none focus:border-brand-strong';
  const hasFilter = !!(filters.role || filters.from || filters.to || filters.day);

  return (
    <main className="mx-auto max-w-[760px] px-4 pb-20 pt-6 sm:px-6">
      <nav aria-label={all.post.breadcrumb} className="mb-4 flex gap-2 text-[13.5px] text-muted">
        <Link href="/groups" className="hover:text-ink-3">{all.group.title}</Link>
        <span aria-hidden>›</span>
        <Link href={`/groups/${group.id}`} className="truncate hover:text-ink-3">{group.name}</Link>
      </nav>

      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold -tracking-[0.4px]">{m.title}</h1>
        <Link
          href={`/groups/${group.id}/rides/new`}
          className="flex h-10 shrink-0 items-center rounded-control bg-brand-strong px-4 text-sm font-bold text-white hover:bg-brand-ink-hover"
        >
          + {m.post}
        </Link>
      </div>

      {/* Plain GET form: filters live in the URL, so they survive reloads and back */}
      <form method="get" className="mt-5 flex flex-col gap-2.5 rounded-card border border-line-soft bg-surface p-4">
        <div className="flex items-center gap-2">
          <select name="from" defaultValue={filters.from ?? ''} aria-label={m.from} className={select}>
            <option value="">{m.anyFrom}</option>
            {RIDE_AREA_GROUPS.map((g) => (
              <optgroup key={g.key} label={label(g)}>
                {g.areas.map((a) => <option key={a.key} value={a.key}>{label(a)}</option>)}
              </optgroup>
            ))}
          </select>
          <span aria-hidden className="text-ink-3">→</span>
          <select name="to" defaultValue={filters.to ?? ''} aria-label={m.to} className={select}>
            <option value="">{m.anyTo}</option>
            {RIDE_RESORTS.map((r) => <option key={r.key} value={r.key}>{label(r)}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select name="day" defaultValue={filters.day ?? ''} aria-label={m.date} className={select}>
            <option value="">{m.anyDay}</option>
            {days.map((d) => (
              <option key={d} value={d}>{d === today ? m.today : dayKeyText(d, lang)}</option>
            ))}
          </select>
          <select name="role" defaultValue={filters.role ?? ''} aria-label={m.role} className={select}>
            <option value="">{m.all}</option>
            <option value="driver">{m.driver}</option>
            <option value="passenger">{m.passenger}</option>
          </select>
          <button type="submit" className="h-11 rounded-control bg-ink px-4 text-sm font-bold text-surface">
            {m.apply}
          </button>
          {hasFilter ? (
            <Link href={`/groups/${group.id}/rides`} className="text-[13px] font-semibold text-muted hover:text-ink-3">
              {m.reset}
            </Link>
          ) : null}
        </div>
      </form>

      {rides.length === 0 ? (
        <p className="mt-6 rounded-card border border-line-soft bg-surface px-5 py-12 text-center text-sm text-muted">
          {m.empty}
        </p>
      ) : (
        <ul className="mt-4 flex flex-col gap-2.5">
          {rides.map((ride) => (
            <li key={ride.id}>
              <Link
                href={`/groups/${group.id}/rides/${ride.id}`}
                className={`block rounded-card border border-line-soft bg-surface px-5 py-4 text-ink hover:border-line-strong ${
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
    </main>
  );
}
