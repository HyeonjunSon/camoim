import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { PlusIcon, SearchIcon } from '@/components/icons';
import { apiFetchOrNull } from '@/lib/api';
import {
  GROUP_BOXES, GROUP_CATEGORIES, GROUP_SORTS, groupCategoryLabel, groupCategoryLook,
} from '@/lib/groups';
import { cityLabel } from '@/lib/boards';
import { getI18n } from '@/lib/i18n/server';
import { labelFor } from '@/lib/i18n/lang';
import type { GroupSummary } from '@/lib/types';

export const metadata: Metadata = {
  title: '모임',
  description: '캐나다 한인 취미·스터디·지역 모임과 학교 동아리를 찾아보세요.',
};

type Props = {
  searchParams: Promise<{ box?: string; category?: string; sort?: string; q?: string }>;
};

export default async function GroupsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const box = GROUP_BOXES.some((b) => b.key === sp.box) ? sp.box! : 'all';
  const category = GROUP_CATEGORIES.some((c) => c.key === sp.category) ? sp.category! : '';
  const sort = GROUP_SORTS.some((s) => s.key === sp.sort) ? sp.sort! : 'popular';
  const q = (sp.q ?? '').trim();

  const query = new URLSearchParams({ box, sort });
  if (category) query.set('category', category);
  if (q) query.set('q', q);

  const [groupList, { lang, m: all }] = await Promise.all([
    apiFetchOrNull<GroupSummary[]>(`/groups?${query}`),
    getI18n(),
  ]);
  const groups = groupList ?? [];
  const m = all.group;

  function hrefWith(overrides: Record<string, string>) {
    const next = new URLSearchParams({ box, category, sort, q, ...overrides });
    for (const [k, v] of [...next.entries()]) {
      if (!v || (k === 'box' && v === 'all') || (k === 'sort' && v === 'popular')) next.delete(k);
    }
    const qs = next.toString();
    return qs ? `/groups?${qs}` : '/groups';
  }

  const segment = (on: boolean) =>
    `flex h-9 items-center rounded-[10px] px-3.5 text-[13.5px] font-semibold whitespace-nowrap transition-colors ${
      on ? 'bg-surface text-ink shadow-[0_1px_3px_rgba(0,0,0,0.08)]' : 'text-muted hover:text-ink-3'
    }`;

  return (
    <main className="mx-auto max-w-[1240px] px-4 pb-20 pt-7 sm:px-6">
      {/* Title row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold -tracking-[0.5px]">{m.title}</h1>
          <p className="mt-1 text-[14.5px] text-muted">{m.intro}</p>
        </div>
        <Link
          href="/groups/new"
          className="flex h-11 items-center gap-1.5 rounded-control bg-brand-strong px-4 text-[15px] font-semibold text-white shadow-[0_4px_12px_rgba(107,99,208,0.25)] hover:bg-brand-ink-hover"
        >
          <PlusIcon size={16} />
          {m.create}
        </Link>
      </div>

      {/* Toolbar — DOM is the mobile order (box + sort, then search); md:order-* restores box · search · sort */}
      <div className="mt-6 flex flex-wrap items-center gap-3 rounded-card border border-line-soft bg-surface p-3 md:flex-nowrap">
        <nav aria-label={m.boxes} className="flex shrink-0 gap-1 rounded-control bg-field p-1 md:order-1">
          {GROUP_BOXES.map((b) => (
            <Link
              key={b.key}
              href={hrefWith({ box: b.key })}
              aria-current={b.key === box ? 'true' : undefined}
              className={segment(b.key === box)}
            >
              {labelFor(b, lang)}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex shrink-0 gap-1 rounded-control bg-field p-1 md:order-3 md:ml-0">
          {GROUP_SORTS.map((s) => (
            <Link
              key={s.key}
              href={hrefWith({ sort: s.key })}
              aria-current={s.key === sort ? 'true' : undefined}
              className={segment(s.key === sort)}
            >
              {labelFor(s, lang)}
            </Link>
          ))}
        </div>
        <form action="/groups" role="search" className="flex h-11 min-w-0 basis-full items-center md:order-2 md:flex-1 md:basis-auto gap-2 rounded-control bg-field px-3.5 focus-within:ring-2 focus-within:ring-brand-strong/30">
          <SearchIcon size={17} className="shrink-0 text-muted" />
          <label htmlFor="group-q" className="sr-only-label">{m.search}</label>
          <input
            id="group-q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder={m.searchPlaceholder}
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
          />
          {box !== 'all' ? <input type="hidden" name="box" value={box} /> : null}
          {category ? <input type="hidden" name="category" value={category} /> : null}
          {sort !== 'popular' ? <input type="hidden" name="sort" value={sort} /> : null}
        </form>

      </div>

      {/* Category chips — one scrolling row on narrow screens */}
      <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {[{ key: '', label: all.common.all, labelEn: all.common.all }, ...GROUP_CATEGORIES].map((c) => {
          const on = c.key === category;
          return (
            <Link
              key={c.key || 'all'}
              href={hrefWith({ category: c.key })}
              aria-current={on ? 'true' : undefined}
              className={`flex h-9 shrink-0 items-center gap-1.5 rounded-pill border px-3.5 text-[13.5px] font-semibold whitespace-nowrap ${
                on
                  ? 'border-ink bg-ink text-white'
                  : 'border-line-strong bg-surface text-ink-3 hover:border-ink-3'
              }`}
            >
              {c.key ? <span aria-hidden>{groupCategoryLook(c.key).emoji}</span> : null}
              {labelFor(c, lang)}
            </Link>
          );
        })}
      </div>

      {groups.length > 0 ? (
        <p className="mt-5 text-[13px] font-semibold text-muted">{m.countLabel(groups.length)}</p>
      ) : null}

      {groups.length === 0 ? (
        <div className="mt-6 flex flex-col items-center rounded-card border border-dashed border-line-strong bg-surface px-5 py-16 text-center">
          <span aria-hidden className="text-4xl">👥</span>
          <p className="mt-3 text-[15px] font-semibold text-ink-2">
            {box === 'mine' ? m.noneMine : q ? m.noResults : m.noneYet}
          </p>
          <Link
            href="/groups/new"
            className="mt-5 flex h-10 items-center gap-1.5 rounded-control border border-line-strong px-4 text-sm font-semibold text-ink-2 hover:bg-field"
          >
            <PlusIcon size={14} />
            {m.create}
          </Link>
        </div>
      ) : (
        <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((group) => {
            const look = groupCategoryLook(group.category);
            const carpool = (group.features ?? []).includes('rideshare');
            return (
              <li key={group.id}>
                <Link
                  href={`/groups/${group.id}`}
                  className="group flex h-full flex-col overflow-hidden rounded-card border border-line-soft bg-surface text-ink transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[0_8px_24px_rgba(20,20,40,0.08)]"
                >
                  <span
                    className="relative block aspect-[16/9] overflow-hidden"
                    style={group.coverImage ? undefined : { background: `linear-gradient(135deg, ${look.from}, ${look.to})` }}
                  >
                    {group.coverImage ? (
                      <Image
                        src={group.coverImage}
                        alt=""
                        fill
                        sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw"
                        className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <span aria-hidden className="absolute inset-0 flex items-center justify-center text-5xl">
                        {look.emoji}
                      </span>
                    )}
                    <span className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                      <span className="rounded-md bg-white/90 px-2 py-0.5 text-[11.5px] font-bold text-ink-2 backdrop-blur">
                        {groupCategoryLabel(group.category, lang)}
                      </span>
                      {carpool ? (
                        <span className="rounded-md bg-[#047857] px-2 py-0.5 text-[11.5px] font-bold text-white">
                          🚗 {m.carpool}
                        </span>
                      ) : null}
                    </span>
                  </span>

                  <span className="flex flex-1 flex-col px-4 pb-4 pt-3.5">
                    <span className="block truncate text-[17px] font-bold -tracking-[0.2px]">{group.name}</span>
                    <span className="mt-1 line-clamp-2 min-h-[2.6em] text-[13.5px] leading-[1.3] text-muted">
                      {group.description}
                    </span>

                    {group.university || group.joinPolicy === 'approval' ? (
                      <span className="mt-2.5 flex flex-wrap gap-1.5">
                        {group.university ? (
                          <span className="truncate rounded-md bg-[#DBEAFE] px-1.5 py-0.5 text-[11.5px] font-bold text-[#1D4ED8]">
                            🎓 {group.university}
                          </span>
                        ) : null}
                        {group.joinPolicy === 'approval' ? (
                          <span className="rounded-md bg-[#FEF3C7] px-1.5 py-0.5 text-[11.5px] font-bold text-[#B45309]">
                            {m.approvalNeeded}
                          </span>
                        ) : null}
                      </span>
                    ) : null}

                    <span aria-hidden className="min-h-3 flex-1" />
                    <span className="flex items-center gap-3 border-t border-line-faint pt-3 text-[12.5px] font-medium text-muted">
                      <span className="flex items-center gap-1">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                          <circle cx="9" cy="7" r="4" />
                          <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                        </svg>
                        {m.members(group.memberCount)}
                      </span>
                      {group.postCount > 0 ? <span>{m.posts(group.postCount)}</span> : null}
                      {group.city ? <span className="ml-auto truncate">📍 {cityLabel(group.city, lang)}</span> : null}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
