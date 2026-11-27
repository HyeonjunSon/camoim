import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import RideForm from '@/components/RideForm';
import { ApiError, apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import { loadRideGroup } from '@/lib/rideGroup';
import type { Ride } from '@/lib/rides';

export const metadata: Metadata = {
  title: '카풀 수정',
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ id: string; rideId: string }> };

export default async function EditRidePage({ params }: Props) {
  const { id, rideId } = await params;
  const [{ group }, { m: all }] = await Promise.all([loadRideGroup(id), getI18n()]);

  let ride: Ride;
  try {
    ride = await apiFetch<Ride>(`/groups/${id}/rides/${rideId}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }
  // Only the author may edit (the API enforces it too)
  if (!ride.isMine) notFound();

  return (
    <main className="mx-auto max-w-[640px] px-4 pb-20 pt-6 sm:px-6">
      <nav aria-label={all.post.breadcrumb} className="mb-4 flex gap-2 text-[13.5px] text-muted">
        <Link href={`/groups/${group.id}/rides`} className="hover:text-ink-3">{all.ride.title}</Link>
        <span aria-hidden>›</span>
        <Link href={`/groups/${group.id}/rides/${ride.id}`} className="hover:text-ink-3">{all.ride.back}</Link>
      </nav>
      <h1 className="mb-5 text-2xl font-bold -tracking-[0.4px]">{all.ride.editTitle}</h1>
      <section className="rounded-card border border-line-soft bg-surface px-5 py-5 sm:px-6">
        <RideForm groupId={group.id} ride={ride} />
      </section>
    </main>
  );
}
