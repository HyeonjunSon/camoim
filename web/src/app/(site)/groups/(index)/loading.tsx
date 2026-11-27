import { SkeletonBlock, SkeletonPage } from '@/components/Skeleton';

/**
 * Scoped to this page alone by the route group around it. A loading.tsx sitting directly in the parent segment would also cover the detail routes below, whose notFound() has to keep answering 404 — a boundary makes it 200.
 */
export default function Loading() {
  return (
    <SkeletonPage>
      <SkeletonBlock className="h-10 w-24 rounded-control" />
      <SkeletonBlock className="mt-6 h-[68px]" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <SkeletonBlock className="h-72" />
        <SkeletonBlock className="h-72" />
        <SkeletonBlock className="h-72" />
      </div>
    </SkeletonPage>
  );
}
