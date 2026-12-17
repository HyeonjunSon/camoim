'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import Field, { inputClass } from '../Field';
import { parsePostRef } from '@/lib/pushLink';

export type AdminBanner = {
  id: string;
  title: string;
  imageUrl: string;
  postId: string | null;
  postTitle: string | null;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  live: boolean;
  views: number;
  clicks: number;
  createdAt: string;
};

/** 'YYYY-MM-DD' (a date input) → the start of that day in Toronto, as ISO. */
function torontoDayStart(day: string): string | null {
  if (!day) return null;
  // Toronto is UTC-5 in winter and UTC-4 in summer; noon UTC on that date is safely the same day,
  // then step back to local midnight with the offset Intl reports for it.
  const noon = new Date(`${day}T12:00:00Z`);
  const tz = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Toronto', timeZoneName: 'shortOffset' })
    .formatToParts(noon)
    .find((p) => p.type === 'timeZoneName')?.value ?? 'GMT-5';
  const offH = Number(tz.replace('GMT', '')) || -5;
  return new Date(Date.UTC(noon.getUTCFullYear(), noon.getUTCMonth(), noon.getUTCDate(), -offH, 0, 0)).toISOString();
}

const dayText = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('ko-KR', { timeZone: 'America/Toronto', month: 'numeric', day: 'numeric' }).format(new Date(iso)) : '';

const ctr = (b: AdminBanner) => (b.views ? `${((b.clicks / b.views) * 100).toFixed(1)}%` : '–');

export default function BannerManager({ initial }: { initial: AdminBanner[] }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [postRef, setPostRef] = useState('');
  const [startDay, setStartDay] = useState('');
  const [endDay, setEndDay] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const postId = parsePostRef(postRef);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.append('image', file);
      const res = await fetch('/api/upload/post', { method: 'POST', body });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || '이미지를 올리지 못했어요.');
      setImageUrl(json.data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : '이미지를 올리지 못했어요.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function call(path: string, method: string, body?: unknown) {
    const res = await fetch(`/api/bff/admin/banners${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json();
    if (!res.ok || !json.success) throw new Error(json.message || '처리하지 못했어요.');
  }

  async function create() {
    if (!title.trim()) return setError('배너 이름을 적어주세요.');
    if (!postId) return setError('연결할 글의 링크(…/posts/…)나 ID를 넣어주세요.');
    setBusy(true);
    setError(null);
    try {
      await call('', 'POST', {
        title: title.trim(),
        imageUrl,
        postId,
        startsAt: torontoDayStart(startDay),
        // The end day is inclusive: switch off at the start of the next day
        endsAt: endDay ? torontoDayStart(new Date(Date.parse(`${endDay}T12:00:00Z`) + 86400000).toISOString().slice(0, 10)) : null,
      });
      setTitle('');
      setImageUrl('');
      setPostRef('');
      setStartDay('');
      setEndDay('');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : '처리하지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  async function toggle(b: AdminBanner) {
    try {
      await call(`/${b.id}`, 'PUT', { active: !b.active });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : '처리하지 못했어요.');
    }
  }

  async function remove(b: AdminBanner) {
    if (!window.confirm(`“${b.title}” 배너를 삭제할까요? 노출·클릭 기록도 함께 지워져요.`)) return;
    try {
      await call(`/${b.id}`, 'DELETE');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : '처리하지 못했어요.');
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-card border border-line-soft bg-surface px-5 py-5 sm:px-6">
        <h2 className="text-lg font-bold">새 배너</h2>
        <Field id="banner-title" label="배너 문구 (이미지가 없으면 이 글자가 배너가 돼요)">
          <input id="banner-title" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="스키 리프트권 최대 25% 할인" className={inputClass} />
        </Field>

        <div>
          <p className="text-[13.5px] font-semibold text-ink-3">배너 이미지 <span className="font-normal text-muted">(선택 · 가로형 1200×500)</span></p>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            {imageUrl ? (
              <span className="relative block aspect-[12/5] w-60 overflow-hidden rounded-xl border border-line-soft bg-shade">
                <Image src={imageUrl} alt="" fill sizes="240px" className="object-cover" />
              </span>
            ) : null}
            <label className="flex h-11 cursor-pointer items-center rounded-control border border-line-strong px-4 text-[14.5px] font-semibold text-ink-2 hover:bg-field">
              {busy ? '올리는 중…' : imageUrl ? '다른 이미지' : '이미지 올리기'}
              <input ref={fileRef} type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            </label>
          </div>
          <p className="mt-1.5 text-[12.5px] text-muted">
            앱·웹 모두 12:5 비율로 잘라서 보여줘요. 이미지가 없으면 위 문구를 파란 글자 배너로 보여줘요.
            켜진 배너가 여러 개면 홈을 열 때마다 돌아가며 나와요.
          </p>
        </div>

        <Field id="banner-post" label="누르면 열릴 글">
          <input
            id="banner-post"
            value={postRef}
            onChange={(e) => setPostRef(e.target.value)}
            placeholder="https://camoimapp.com/posts/… 또는 글 ID"
            className={inputClass}
            aria-invalid={postId === null ? true : undefined}
          />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="banner-start" label="시작일 (비우면 바로)">
            <input id="banner-start" type="date" value={startDay} onChange={(e) => setStartDay(e.target.value)} className={inputClass} />
          </Field>
          <Field id="banner-end" label="마지막 날 (비우면 끌 때까지)">
            <input id="banner-end" type="date" value={endDay} onChange={(e) => setEndDay(e.target.value)} className={inputClass} />
          </Field>
        </div>

        {error ? (
          <p role="alert" className="rounded-[10px] bg-[#FEF2F2] px-3.5 py-3 text-sm text-[#B91C1C]">{error}</p>
        ) : null}

        <div>
          <button
            type="button"
            onClick={create}
            disabled={busy}
            className="h-11 rounded-control bg-brand-strong px-5 text-[15px] font-semibold text-white hover:bg-brand-ink-hover disabled:opacity-55"
          >
            배너 만들기
          </button>
        </div>
      </section>

      <section className="rounded-card border border-line-soft bg-surface">
        <h2 className="border-b border-line-faint px-5 py-4 text-lg font-bold sm:px-6">배너 목록</h2>
        {initial.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-muted">아직 배너가 없어요.</p>
        ) : (
          <ul>
            {initial.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-4 border-b border-line-faint px-5 py-4 last:border-b-0 sm:px-6">
                <span className="relative block aspect-[12/5] w-36 shrink-0 overflow-hidden rounded-lg bg-shade">
                  {b.imageUrl ? (
                    <Image src={b.imageUrl} alt="" fill sizes="144px" className="object-cover" />
                  ) : (
                    <span className="absolute inset-0 flex items-center bg-[#0369A1] p-2 text-[11px] leading-tight font-bold text-white">
                      <span className="line-clamp-3">{b.title}</span>
                    </span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-semibold">
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-xs font-bold ${
                        b.live ? 'bg-positive-tint text-positive' : 'bg-field text-muted'
                      }`}
                    >
                      {b.live ? '노출 중' : b.active ? '기간 밖' : '꺼짐'}
                    </span>
                    <span className="truncate">{b.title}</span>
                  </p>
                  <p className="mt-1 truncate text-[13px] text-ink-3">
                    →{' '}
                    {b.postId ? (
                      <a href={`/posts/${b.postId}`} target="_blank" rel="noreferrer" className="text-brand-ink underline">
                        {b.postTitle}
                      </a>
                    ) : (
                      '삭제된 글'
                    )}
                  </p>
                  <p className="mt-1 text-[12.5px] text-muted tabular-nums">
                    {b.startsAt || b.endsAt ? `${dayText(b.startsAt) || '바로'} ~ ${b.endsAt ? dayText(new Date(Date.parse(b.endsAt) - 1).toISOString()) : '끌 때까지'} · ` : ''}
                    노출 {b.views.toLocaleString('en-CA')} · 클릭 {b.clicks.toLocaleString('en-CA')} · 클릭률 {ctr(b)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => toggle(b)}
                    className="h-9 rounded-control border border-line-strong px-3 text-[13.5px] font-semibold text-ink-2 hover:bg-field"
                  >
                    {b.active ? '끄기' : '켜기'}
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(b)}
                    className="h-9 rounded-control border border-line-strong px-3 text-[13.5px] font-semibold text-danger hover:bg-field"
                  >
                    삭제
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
