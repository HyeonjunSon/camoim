import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import GroupJoinButton from '@/components/GroupJoinButton';
import CommunityCard from '@/components/CommunityCard';
import { PlusIcon } from '@/components/icons';
import { ApiError, apiFetch, apiFetchOrNull } from '@/lib/api';
import { getCurrentUser } from '@/lib/user';
import { groupCategoryLabel, groupCategoryLook } from '@/lib/groups';
import { cityLabel } from '@/lib/boards';
import { initial, timeAgo } from '@/lib/format';
import { getI18n } from '@/lib/i18n/server';
import type { GroupDetail, PostSummary } from '@/lib/types';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const group = await apiFetchOrNull<GroupDetail>(`/groups/${id}`);
  if (!group) return { title: '모임' };
  return {
    title: group.name,
    description: group.description?.slice(0, 150),
    // A school club belongs to that school's verified members only.
    robots: group.university ? { index: false, follow: false } : undefined,
  };
}

const ghostBtn =
  'flex h-11 items-center gap-1.5 rounded-control border border-line-strong bg-surface px-4 text-[14.5px] font-semibold text-ink-2 hover:bg-field';

export default async function GroupDetailPage({ params }: Props) {
  const { id } = await params;

  // user and group are independent, so they go together; the posts list depends
  // on the membership the group response carries, so it cannot.
  const [user, groupResult] = await Promise.all([
    getCurrentUser(),
    apiFetch<GroupDetail>(`/groups/${id}`).then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error })
    ),
  ]);

  if (!groupResult.ok) {
    const err = groupResult.error;
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }
  const group = groupResult.value;
  const { lang, m: all } = await getI18n();
  const m = all.group;

  const isMember = group.myMembership?.status === 'active';
  const canManage =
    isMember && (group.myMembership?.role === 'owner' || group.myMembership?.role === 'manager');
  const hasCarpool = isMember && (group.features ?? []).includes('rideshare');
  const look = groupCategoryLook(group.category);

  // The posts endpoint is members-only, so it is only asked for when it will answer.
  const postList = isMember
    ? await apiFetchOrNull<{ posts: PostSummary[]; total: number }>(`/groups/${id}/posts?limit=10`)
    : null;
  const posts = postList?.posts ?? [];

  const facts: [string, string][] = [
    [m.infoMembers, m.capacityShort(group.memberCount, group.maxMembers)],
    ...(group.city ? [[m.infoCity, cityLabel(group.city, lang)] as [string, string]] : []),
    [m.infoPolicy, group.joinPolicy === 'approval' ? m.approval : m.open],
    [m.infoOpened, timeAgo(group.createdAt, undefined, lang)],
  ];

  return (
    <main className="mx-auto max-w-[1240px] px-4 pb-20 pt-6 sm:px-6">
      <nav aria-label={all.post.breadcrumb} className="mb-4 flex gap-2 text-[13.5px] text-muted">
        <Link href="/groups" className="hover:text-ink-3">{m.title}</Link>
        <span aria-hidden>›</span>
        <Link href={`/groups?category=${group.category}`} className="hover:text-ink-3">
          {groupCategoryLabel(group.category, lang)}
        </Link>
      </nav>

      {group.status === 'pending_review' ? (
        <p className="mb-4 rounded-[10px] bg-[#FEF3C7] px-3.5 py-3 text-sm text-[#B45309]">{m.pendingReview}</p>
      ) : null}
      {group.status === 'rejected' ? (
        <p className="mb-4 rounded-[10px] bg-[#FEF2F2] px-3.5 py-3 text-sm text-[#B91C1C]">
          {m.rejected}
          {group.rejectReason ? m.rejectReason(group.rejectReason) : ''}
        </p>
      ) : null}

      {/* Hero: cover, identity, the actions that matter */}
      <section className="overflow-hidden rounded-card border border-line-soft bg-surface">
        <div
          className="relative aspect-[16/7] sm:aspect-[16/5] lg:aspect-[4/1]"
          style={group.coverImage ? undefined : { background: `linear-gradient(135deg, ${look.from}, ${look.to})` }}
        >
          {group.coverImage ? (
            <Image src={group.coverImage} alt="" fill priority sizes="(min-width: 1240px) 1240px, 100vw" className="object-cover" />
          ) : (
            <span aria-hidden className="absolute inset-0 flex items-center justify-center text-7xl">{look.emoji}</span>
          )}
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/35 to-transparent" />
        </div>

        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 px-5 py-5 sm:px-7">
          <div className="min-w-0 flex-[1_1_420px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-field px-2 py-0.5 text-[12px] font-bold text-ink-3">
                {look.emoji} {groupCategoryLabel(group.category, lang)}
              </span>
              {group.university ? (
                <span className="rounded-md bg-[#DBEAFE] px-2 py-0.5 text-[12px] font-bold text-[#1D4ED8]">
                  🎓 {m.club(group.university)}
                </span>
              ) : null}
              {group.joinPolicy === 'approval' ? (
                <span className="rounded-md bg-[#FEF3C7] px-2 py-0.5 text-[12px] font-bold text-[#B45309]">{m.approvalNeeded}</span>
              ) : null}
            </div>
            <h1 className="mt-2.5 text-[28px] font-bold leading-tight -tracking-[0.6px]">{group.name}</h1>
            <p className="mt-1.5 text-[14px] text-muted">
              {[m.members(group.memberCount), cityLabel(group.city, lang) || null, m.postCount(group.postCount ?? 0)]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {group.description ? (
              <p className="mt-3 max-w-[640px] text-[15px] leading-relaxed whitespace-pre-wrap text-ink-2">{group.description}</p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isMember ? (
              <>
                <Link
                  href={`/write?group=${group.id}`}
                  className="flex h-11 items-center gap-1.5 rounded-control bg-brand-strong px-4 text-[15px] font-semibold text-white shadow-[0_4px_12px_rgba(107,99,208,0.25)] hover:bg-brand-ink-hover"
                >
                  <PlusIcon size={16} />
                  {m.write}
                </Link>
                <Link href={`/groups/${group.id}/members`} className={ghostBtn}>
                  {canManage ? m.manageMembers : m.viewMembers}
                </Link>
                {canManage ? (
                  <Link href={`/groups/${group.id}/edit`} className={ghostBtn}>{m.settings}</Link>
                ) : null}
              </>
            ) : (
              <GroupJoinButton group={group} signedIn={!!user} />
            )}
          </div>
        </div>
      </section>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-5">
          {hasCarpool ? (
            <Link
              href={`/groups/${group.id}/rides`}
              className="group flex items-center gap-4 rounded-card border border-line-soft bg-surface px-5 py-4 text-ink transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[0_8px_24px_rgba(20,20,40,0.07)]"
            >
              <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#D1FAE5] text-2xl">🚗</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold">{all.ride.entry}</span>
                <span className="block text-[13.5px] text-muted">{all.ride.entryHint}</span>
              </span>
              <span aria-hidden className="text-xl text-muted transition-transform group-hover:translate-x-0.5">›</span>
            </Link>
          ) : null}

          {isMember ? (
            <section className="rounded-card border border-line-soft bg-surface">
              <div className="flex items-center justify-between gap-2 px-5 pb-2 pt-5 sm:px-6">
                <h2 className="text-lg font-bold">
                  {m.board} <span className="ml-1 text-[14px] font-semibold text-muted">{postList?.total ?? 0}</span>
                </h2>
                <Link href={`/write?group=${group.id}`} className="text-[13.5px] font-semibold text-brand-ink hover:text-brand-ink-hover">
                  + {m.write}
                </Link>
              </div>
              {posts.length === 0 ? (
                <div className="flex flex-col items-center px-5 pb-10 pt-6 text-center">
                  <span aria-hidden className="text-4xl">📝</span>
                  <p className="mt-3 text-sm text-muted">{m.emptyBoard}</p>
                </div>
              ) : (
                <ul className="px-2 pb-2 sm:px-3">
                  {posts.map((post) => (
                    <li key={post.id}>
                      <Link
                        href={`/posts/${post.id}`}
                        prefetch={false}
                        className="flex items-center gap-3 rounded-control px-3 py-3.5 text-ink hover:bg-field"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            {post.pinned ? (
                              <span className="rounded-[5px] bg-brand-tint px-1.5 py-0.5 text-[11px] font-bold text-brand-ink-hover">
                                {all.common.pinned}
                              </span>
                            ) : null}
                            <span className="truncate text-[15px] font-semibold">{post.title}</span>
                          </span>
                          <span className="mt-1 block text-[12.5px] text-muted">
                            {[post.nickname, timeAgo(post.createdAt, undefined, lang), all.common.comments(post.commentCount ?? 0)]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </span>
                        {post.thumbnail ? (
                          <span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-shade">
                            <Image src={post.thumbnail} alt="" fill sizes="56px" className="object-cover" />
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <section className="flex flex-col items-center rounded-card border border-dashed border-line-strong bg-surface px-5 py-14 text-center">
              <span aria-hidden className="text-4xl">🔒</span>
              <p className="mt-3 text-[15px] font-bold">{m.lockedTitle}</p>
              <p className="mt-1 text-sm text-muted">{m.membersOnly}</p>
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-4">
          <section className="rounded-card border border-line-soft bg-surface px-5 py-5">
            <h2 className="text-[15px] font-bold">{m.info}</h2>
            <Link href={`/users/${group.owner.id}`} className="mt-4 flex items-center gap-3 rounded-control text-ink hover:opacity-80">
              {group.owner.avatarUrl ? (
                <Image src={group.owner.avatarUrl} alt="" width={40} height={40} className="size-10 shrink-0 rounded-full object-cover" />
              ) : (
                <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-tint font-bold text-brand-ink">
                  {initial(group.owner.nickname)}
                </span>
              )}
              <span className="min-w-0">
                <span className="block text-[12px] text-muted">{m.owner}</span>
                <span className="block truncate text-[15px] font-semibold">{group.owner.nickname}</span>
              </span>
            </Link>
            <dl className="mt-4 flex flex-col gap-2.5 border-t border-line-faint pt-4 text-[14px]">
              {facts.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-muted">{k}</dt>
                  <dd className="text-right font-semibold text-ink-2">{v}</dd>
                </div>
              ))}
            </dl>
            {isMember ? (
              <div className="mt-5 border-t border-line-faint pt-4">
                <GroupJoinButton group={group} signedIn={!!user} />
              </div>
            ) : null}
          </section>

          <CommunityCard
            community={group.community}
            canEdit={group.canEditCommunity}
            editHref={`/groups/${group.id}/edit`}
            title={m.links}
          />
        </aside>
      </div>
    </main>
  );
}
