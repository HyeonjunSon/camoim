import { SkeletonBlock, SkeletonPage } from '@/components/Skeleton';

/**
 * This route has no children, so the boundary cannot leak into one.
 */
export default function Loading() {
  return (
    <SkeletonPage>
      <div className="flex flex-col gap-4">
        <SkeletonBlock className="h-36" />
        <SkeletonBlock className="h-[60vh]" />
      </div>
    </SkeletonPage>
  );
}
