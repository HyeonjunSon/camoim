import type { Metadata } from 'next';
import BannerManager, { type AdminBanner } from '@/components/admin/BannerManager';
import { apiFetch } from '@/lib/api';

export const metadata: Metadata = {
  title: '배너 광고',
  robots: { index: false, follow: false },
};

export default async function AdminBannersPage() {
  const banners = await apiFetch<AdminBanner[]>('/admin/banners');

  return (
    <main className="mx-auto max-w-[860px] px-4 pb-20 pt-7 sm:px-6">
      <h1 className="text-2xl font-bold -tracking-[0.4px]">배너 광고</h1>
      <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">
        앱 홈(인기 토픽 아래)과 웹 홈 오른쪽에 나가는 유료 자리예요. 누르면 연결한 글이 열려요.
        보통 <strong className="text-ink-3">광고·홍보 게시판</strong> 글을 연결해요. 켜진 배너가 여러 개면 가장 최근 것 하나만 보여요.
      </p>
      <div className="mt-6">
        <BannerManager initial={banners} />
      </div>
    </main>
  );
}
