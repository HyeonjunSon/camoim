'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect } from 'react';
import { useMessages } from '@/lib/i18n/client';

export type LiveBanner = { id: string; title: string; imageUrl: string; postId: string };

/**
 * The paid home slot. Counts a view once per mount and a click on tap — both through the
 * BFF, fire-and-forget. The banner is a landscape image (12:5), or the title on a tinted card when it has no image;
 * tapping opens its post.
 */
export default function AdBanner({ banner }: { banner: LiveBanner }) {
  const t = useMessages().ad;

  useEffect(() => {
    fetch(`/api/bff/banners/${banner.id}/view`, { method: 'POST', keepalive: true }).catch(() => {});
  }, [banner.id]);

  return (
    <Link
      href={`/posts/${banner.postId}`}
      prefetch={false}
      onClick={() => {
        fetch(`/api/bff/banners/${banner.id}/click`, { method: 'POST', keepalive: true }).catch(() => {});
      }}
      className="relative block aspect-[12/5] overflow-hidden rounded-card border border-line-soft bg-shade"
    >
      {banner.imageUrl ? (
        <Image src={banner.imageUrl} alt={banner.title} fill sizes="(min-width: 1024px) 320px, 100vw" className="object-cover" />
      ) : (
        // Text banner: most promo posts have no landscape art, so the title is the banner.
        // Dark sky tones keep white text above 4.5:1.
        <span className="absolute inset-0 flex flex-col justify-between bg-gradient-to-br from-[#075985] to-[#0369A1] p-4 text-white">
          <span className="text-[12px] font-semibold text-white/85">📣 {t.promo}</span>
          <span className="line-clamp-2 pr-6 text-[17px] leading-snug font-extrabold break-keep">{banner.title}</span>
          <span className="text-[12px] font-semibold text-white/85">{t.more} ›</span>
        </span>
      )}
      <span className="absolute top-2 right-2 rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] font-semibold text-white">
        {t.label}
      </span>
    </Link>
  );
}
