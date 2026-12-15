import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import BookmarkToggle from '@/components/BookmarkToggle';
import SimpleReportButton from '@/components/SimpleReportButton';
import StartChatButton from '@/components/StartChatButton';
import StayStatusToggle from '@/components/StayStatusToggle';
import StayConfirmCard from '@/components/StayConfirmCard';
import { ApiError, apiFetch, apiFetchOrNull } from '@/lib/api';
import { getCurrentUser } from '@/lib/user';
import { cityLabel } from '@/lib/boards';
import { STAY_REPORT_REASONS, STAY_TYPE_COLORS, STAY_TYPE_LABELS, conditionLabel, moveInText, stayPrice, stayTypeLabel } from '@/lib/stays';
import { getI18n } from '@/lib/i18n/server';
import { timeAgo } from '@/lib/format';
import type { StayDetail } from '@/lib/types';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const stay = await apiFetchOrNull<StayDetail>(`/stays/${id}`);
  if (!stay) return { title: '숙소' };
  return {
    title: stay.title,
    description: [STAY_TYPE_LABELS[stay.stayType], stayPrice(stay.price, stay.priceUnit), stay.neighborhood]
      .filter(Boolean)
      .join(' · '),
  };
}

export default async function StayDetailPage({ params }: Props) {
  const { id } = await params;
  const user = await getCurrentUser();

  let stay: StayDetail;
  try {
    stay = await apiFetch<StayDetail>(`/stays/${id}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }

  const { lang, m: all } = await getI18n();
  const m = all.stay;
  const typeLabel = stayTypeLabel(stay.stayType, lang);
  const filled = stay.status === 'closed';

  return (
    <>

      <main className="mx-auto max-w-[840px] px-4 pb-20 pt-6 sm:px-6">
        <nav aria-label={all.post.breadcrumb} className="mb-4 flex flex-wrap gap-2 text-[13.5px] text-muted">
          <Link href="/map?mode=stay" className="hover:text-ink-3">
            {m.stayMap}
          </Link>
          {stay.city ? (
            <>
              <span aria-hidden>›</span>
              <span className="text-ink">{cityLabel(stay.city, lang)}</span>
            </>
          ) : null}
        </nav>

        <section className="overflow-hidden rounded-card border border-line-soft bg-surface">
          {stay.images.length > 0 ? (
            // One photo spans the full width instead of leaving an empty half
            <div className={`grid grid-cols-1 gap-1 ${stay.images.length > 1 ? 'sm:grid-cols-2' : ''}`}>
              {stay.images.slice(0, 4).map((src) => (
                <div key={src} className={`relative bg-shade ${stay.images.length > 1 ? 'aspect-[4/3]' : 'aspect-[16/9]'}`}>
                  <Image src={src} alt="" fill sizes="(max-width: 640px) 100vw, 420px" className="object-cover" />
                </div>
              ))}
            </div>
          ) : null}

          <div className="px-5 py-6 sm:px-7">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="rounded-md px-2 py-1 text-[12.5px] font-bold"
                style={{ color: STAY_TYPE_COLORS[stay.stayType], background: '#F4F5F9' }}
              >
                {typeLabel}
              </span>
              {filled ? (
                <span className="rounded-md bg-[#EDEDF0] px-2 py-1 text-[12.5px] font-bold text-ink-3">
                  {m.filled}
                </span>
              ) : null}
            </div>

            <h1 className="mt-3 text-[26px] leading-[1.35] font-bold -tracking-[0.5px]">{stay.title}</h1>
            <p className="mt-2 text-2xl font-bold">{stayPrice(stay.price, stay.priceUnit, lang)}</p>

            {/* The board post holds the full write-up and the comments — surface it near the top */}
            {stay.postId ? (
              // prefetch off: opening a post bumps its view count
              <Link
                href={`/posts/${stay.postId}`}
                prefetch={false}
                className="mt-4 flex items-center gap-3 rounded-[12px] border border-[#D8D6F4] bg-brand-tint-soft px-4 py-3 hover:bg-brand-tint"
              >
                <span aria-hidden className="text-xl">📝</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold text-brand-ink-hover">{m.viewPost}</span>
                  <span className="block text-[13px] text-ink-3">{m.viewPostSub}</span>
                </span>
                <span aria-hidden className="text-lg text-brand-ink-hover">›</span>
              </Link>
            ) : null}

            <dl className="mt-5 flex flex-col gap-2.5 border-t border-line-faint pt-5 text-[15px]">
              {stay.neighborhood ? (
                <div className="flex gap-3">
                  <dt className="w-20 shrink-0 text-muted">{m.location}</dt>
                  <dd className="min-w-0">{stay.neighborhood}</dd>
                </div>
              ) : null}
              {stay.moveInDate ? (
                <div className="flex gap-3">
                  <dt className="w-20 shrink-0 text-muted">{m.moveIn}</dt>
                  {/* Stored as 'YYYY-MM-DD' or 'immediate' — never show the raw key */}
                  <dd>
                    {moveInText(stay.moveInDate, lang, m.immediate)}
                    {stay.availableUntil ? ` ~ ${moveInText(stay.availableUntil, lang, m.immediate)}` : ''}
                  </dd>
                </div>
              ) : null}
              {stay.minLeaseMonths > 0 ? (
                <div className="flex gap-3">
                  <dt className="w-20 shrink-0 text-muted">{m.minLease}</dt>
                  <dd>{m.months(stay.minLeaseMonths)}</dd>
                </div>
              ) : null}
              {stay.deposit > 0 ? (
                <div className="flex gap-3">
                  <dt className="w-20 shrink-0 text-muted">{m.deposit}</dt>
                  <dd>${stay.deposit.toLocaleString('en-CA')}</dd>
                </div>
              ) : null}
              {stay.includes ? (
                <div className="flex gap-3">
                  <dt className="w-20 shrink-0 text-muted">{m.includes}</dt>
                  <dd className="min-w-0">{stay.includes}</dd>
                </div>
              ) : null}
            </dl>

            {stay.conditions.length > 0 ? (
              <ul className="mt-4 flex flex-wrap gap-1.5">
                {stay.conditions.map((key) => (
                  <li
                    key={key}
                    className="rounded-pill border border-line-strong px-2.5 py-1 text-[13px] text-ink-3"
                  >
                    {conditionLabel(key, lang)}
                  </li>
                ))}
              </ul>
            ) : null}

            {stay.description ? (
              <p className="mt-5 text-[15px] leading-relaxed whitespace-pre-wrap">{stay.description}</p>
            ) : null}

            {/* The exact address never leaves the server; only an approximate pin does. */}
            <p className="mt-5 rounded-[10px] bg-field px-3.5 py-3 text-[12.5px] leading-relaxed text-muted">
              {m.privacyNote}
            </p>

            {stay.isMine && stay.needsConfirm ? <StayConfirmCard stayId={stay.id} /> : null}

            <div className="mt-5 flex flex-wrap items-center gap-2">
              {stay.isMine ? (
                <>
                  <Link
                    href={`/stays/${stay.id}/edit`}
                    className="flex h-11 items-center rounded-control border border-line-strong px-4 text-[14.5px] font-semibold text-ink-2 hover:bg-field"
                  >
                    {all.common.edit}
                  </Link>
                  <StayStatusToggle stayId={stay.id} status={stay.status} />
                </>
              ) : filled ? (
                <p className="flex h-11 min-w-[220px] flex-1 items-center justify-center rounded-control bg-shade text-[14.5px] font-semibold text-muted">
                  {m.closedForGuest}
                </p>
              ) : (
                <div className="min-w-[220px] flex-1">
                  <StartChatButton
                    targetUserId={stay.host.id}
                    signedIn={!!user}
                    label={m.chatHost}
                  />
                </div>
              )}
              <BookmarkToggle
                kind="stays"
                id={stay.id}
                initialBookmarked={stay.bookmarked}
                initialCount={stay.bookmarkCount}
                signedIn={!!user}
              />
              {!stay.isMine ? (
                <div className="ml-auto">
                  <SimpleReportButton
                    kind="stays"
                    id={stay.id}
                    reasons={STAY_REPORT_REASONS}
                    signedIn={!!user}
                  />
                </div>
              ) : null}
            </div>


            <p className="mt-4 text-[12.5px] text-muted">
              <Link href={`/users/${stay.host.id}`} className="font-semibold text-ink-3 hover:underline">
                {stay.host.nickname}
              </Link>
              {stay.host.verified ? m.schoolVerified : ''}
              {m.postedAgo(timeAgo(stay.createdAt, undefined, lang))}
            </p>
          </div>
        </section>
      </main>
    </>
  );
}
