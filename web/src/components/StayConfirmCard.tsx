'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMessages } from '@/lib/i18n/client';

/**
 * Host-only answer to the 30-day "still available?" nudge. "Still available" resets the
 * expiry clock (`POST /stays/:id/confirm`); "taken" closes the listing and its board post.
 */
export default function StayConfirmCard({ stayId }: { stayId: string }) {
  const router = useRouter();
  const m = useMessages().stay;
  const [busy, setBusy] = useState(false);

  async function send(path: string, init: RequestInit) {
    setBusy(true);
    try {
      const res = await fetch(`/api/bff/stays/${stayId}${path}`, init);
      if (res.ok) router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-5 rounded-[12px] border border-[#FED7AA] bg-[#FFF7ED] px-4 py-3.5">
      <p className="text-[15px] font-bold text-[#9A3412]">{m.confirmTitle}</p>
      <p className="mt-0.5 text-[13px] text-[#9A3412]">{m.confirmMsg}</p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => send('/confirm', { method: 'POST' })}
          className="flex h-10 flex-1 items-center justify-center rounded-control bg-[#C2410C] text-[14px] font-semibold text-white disabled:opacity-55"
        >
          {m.confirmYes}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            send('/status', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: 'closed' }),
            })
          }
          className="flex h-10 flex-1 items-center justify-center rounded-control border border-[#FED7AA] bg-white text-[14px] font-semibold text-[#9A3412] disabled:opacity-55"
        >
          {m.confirmNo}
        </button>
      </div>
    </div>
  );
}
