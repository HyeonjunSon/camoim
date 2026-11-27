import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { ApiError, apiFetch } from './api';
import { getCurrentUser } from './user';
import type { GroupDetail, User } from './types';

/**
 * Shared guard for /groups/[id]/rides/*. A group without the 'rideshare' feature
 * has no carpool board, so that is a real 404. A signed-in non-member is sent to
 * the group page, where the join button is. The API checks all of this again.
 */
export async function loadRideGroup(id: string): Promise<{ group: GroupDetail; user: User }> {
  const [user, group] = await Promise.all([
    getCurrentUser(),
    apiFetch<GroupDetail>(`/groups/${id}`).catch((err: unknown) => {
      if (err instanceof ApiError && err.status === 404) notFound();
      throw err;
    }),
  ]);
  if (!user) redirect(`/login?next=${encodeURIComponent(`/groups/${id}/rides`)}`);
  if (group.status !== 'active' || !(group.features ?? []).includes('rideshare')) notFound();
  const isMember = group.myMembership?.status === 'active';
  if (!isMember && user.role !== 'admin') redirect(`/groups/${id}`);
  return { group, user };
}
