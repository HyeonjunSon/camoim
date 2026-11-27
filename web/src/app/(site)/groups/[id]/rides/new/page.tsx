import type { Metadata } from 'next';
import Link from 'next/link';
import RideForm from '@/components/RideForm';
import { getI18n } from '@/lib/i18n/server';
import { loadRideGroup } from '@/lib/rideGroup';

export const metadata: Metadata = {
  title: '카풀 일정 올리기',
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ id: string }> };

export default async function NewRidePage({ params }: Props) {
  const { id } = await params;
  const [{ group }, { m: all }] = await Promise.all([loadRideGroup(id), getI18n()]);

  return (
    <main className="mx-auto max-w-[640px] px-4 pb-20 pt-6 sm:px-6">
      <nav aria-label={all.post.breadcrumb} className="mb-4 flex gap-2 text-[13.5px] text-muted">
        <Link href={`/groups/${group.id}`} className="truncate hover:text-ink-3">{group.name}</Link>
        <span aria-hidden>›</span>
        <Link href={`/groups/${group.id}/rides`} className="hover:text-ink-3">{all.ride.title}</Link>
      </nav>
      <h1 className="mb-5 text-2xl font-bold -tracking-[0.4px]">{all.ride.formTitle}</h1>
      <section className="rounded-card border border-line-soft bg-surface px-5 py-5 sm:px-6">
        <RideForm groupId={group.id} />
      </section>
    </main>
  );
}
