import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import RideActions from '@/components/RideActions';
import StartChatButton from '@/components/StartChatButton';
import { ApiError, apiFetch } from '@/lib/api';
import { initial } from '@/lib/format';
import { getI18n } from '@/lib/i18n/server';
import { loadRideGroup } from '@/lib/rideGroup';
import { areaLabel, dayKeyText, resortLabel, rideWhenText, torontoDateKey, torontoTime, type Ride } from '@/lib/rides';

export const metadata: Metadata = {
  title: '스키 카풀',
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ id: string; rideId: string }> };

export default async function RideDetailPage({ params }: Props) {
  const { id, rideId } = await params;
  const [{ group }, { lang, m: all }] = await Promise.all([loadRideGroup(id), getI18n()]);
  const m = all.ride;

  let ride: Ride;
  try {
    ride = await apiFetch<Ride>(`/groups/${id}/rides/${rideId}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }

  const isDriver = ride.role === 'driver';
  const facts: [string, string][] = [
    [isDriver ? m.seatsDriver : m.seatsPassenger, isDriver ? m.seatsLeft(ride.seats) : m.people(ride.seats)],
  ];
  if (isDriver) facts.push([m.price, ride.pricePerSeat != null ? m.perSeat(ride.pricePerSeat) : m.priceTbd]);
  if (ride.skis || ride.luggage) facts.push([m.gear, `${ride.skis} · ${ride.luggage}`]);
  if (ride.fromSpot) facts.push([m.fromSpot, ride.fromSpot]);
  if (ride.returnAt) {
    facts.push([m.returnTrip, `${dayKeyText(torontoDateKey(ride.returnAt), lang)} ${torontoTime(ride.returnAt)}`]);
  }
  const canDelete = ride.isMine || ride.canModerate;

  return (
    <main className="mx-auto max-w-[640px] px-4 pb-20 pt-6 sm:px-6">
      <nav aria-label={all.post.breadcrumb} className="mb-4 flex gap-2 text-[13.5px] text-muted">
        <Link href={`/groups/${group.id}`} className="truncate hover:text-ink-3">{group.name}</Link>
        <span aria-hidden>›</span>
        <Link href={`/groups/${group.id}/rides`} className="hover:text-ink-3">{m.title}</Link>
      </nav>

      <section className="rounded-card border border-line-soft bg-surface px-5 py-5 sm:px-6">
        <div className="flex gap-1.5">
          <span
            className={`rounded-md px-1.5 py-0.5 text-[12px] font-bold ${
              isDriver ? 'bg-[#D1FAE5] text-[#047857]' : 'bg-[#FEF3C7] text-[#B45309]'
            }`}
          >
            {isDriver ? m.driver : m.passenger}
          </span>
          {ride.status !== 'open' ? (
            <span className="rounded-md bg-field px-1.5 py-0.5 text-[12px] font-bold text-muted">
              {ride.status === 'full' ? m.statusFull : m.statusClosed}
            </span>
          ) : null}
        </div>
        <h1 className="mt-3 text-[22px] font-bold -tracking-[0.4px]">
          {areaLabel(ride.fromArea, lang)} → {resortLabel(ride.toResort, lang)}
        </h1>
        <p className="mt-1.5 text-[15px]">{rideWhenText(ride, lang)}</p>

        <dl className="mt-5 flex flex-col gap-2.5 border-t border-line-faint pt-4 text-[14.5px]">
          {facts.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4">
              <dt className="text-muted">{k}</dt>
              <dd className="text-right font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        {ride.note ? <p className="mt-4 whitespace-pre-wrap text-[15px] leading-relaxed">{ride.note}</p> : null}

        <div className="mt-5 flex items-center gap-3 border-t border-line-faint pt-4">
          {ride.author.avatarUrl ? (
            <Image src={ride.author.avatarUrl} alt="" width={36} height={36} className="size-9 rounded-full object-cover" />
          ) : (
            <span aria-hidden className="flex size-9 items-center justify-center rounded-full bg-brand-tint font-bold text-brand-ink">
              {initial(ride.author.nickname)}
            </span>
          )}
          <span className="text-[13px] text-muted">{m.author}</span>
          {ride.author.id ? (
            <Link href={`/users/${ride.author.id}`} className="font-semibold hover:underline">{ride.author.nickname}</Link>
          ) : (
            <span className="font-semibold">{ride.author.nickname}</span>
          )}
        </div>

        <div className="mt-5 flex flex-col gap-3">
          {!ride.isMine && ride.author.id ? (
            <StartChatButton targetUserId={ride.author.id} signedIn label={m.chat} />
          ) : null}
          {canDelete ? <RideActions groupId={group.id} ride={ride} /> : null}
        </div>
      </section>

      <p className="mt-4 text-[13px] leading-relaxed text-muted">{m.safety} {m.timesNote}</p>
    </main>
  );
}
