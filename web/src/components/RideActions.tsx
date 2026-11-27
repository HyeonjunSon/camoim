'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMessages } from '@/lib/i18n/client';
import type { Ride } from '@/lib/rides';

const ghost =
  'flex h-11 items-center justify-center rounded-control border border-line-strong px-4 text-[14.5px] font-semibold text-ink-2 hover:bg-field disabled:opacity-55';

/**
 * The author's controls (edit, full/open, close, delete). Group owners, managers and
 * admins who are not the author only get delete — matching what the API allows.
 */
export default function RideActions({ groupId, ride }: { groupId: string; ride: Ride }) {
  const router = useRouter();
  const m = useMessages().ride;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const base = `/api/bff/groups/${groupId}/rides/${ride.id}`;
  const list = `/groups/${groupId}/rides`;

  async function call(url: string, init: RequestInit, after: () => void) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...init });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || m.failed);
      after();
    } catch (e) {
      setError(e instanceof Error ? e.message : m.failed);
    } finally {
      setBusy(false);
    }
  }

  const setStatus = (status: 'open' | 'full' | 'closed') =>
    call(`${base}/status`, { method: 'PUT', body: JSON.stringify({ status }) }, () => {
      if (status === 'closed') router.push(list);
      router.refresh();
    });

  const remove = () => {
    if (!window.confirm(m.deleteConfirm)) return;
    call(base, { method: 'DELETE' }, () => {
      router.push(list);
      router.refresh();
    });
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {ride.isMine ? (
          <>
            <Link href={`/groups/${groupId}/rides/${ride.id}/edit`} className={ghost}>{m.edit}</Link>
            <button type="button" className={ghost} disabled={busy}
              onClick={() => setStatus(ride.status === 'full' ? 'open' : 'full')}>
              {ride.status === 'full' ? m.markOpen : m.markFull}
            </button>
            <button type="button" className={ghost} disabled={busy}
              onClick={() => window.confirm(m.closeConfirm) && setStatus('closed')}>
              {m.close}
            </button>
          </>
        ) : null}
        <button type="button" className={`${ghost} text-danger`} disabled={busy} onClick={remove}>{m.delete}</button>
      </div>
      {error ? <p role="alert" className="mt-2 text-[13px] text-danger">{error}</p> : null}
    </div>
  );
}
