// Where a tapped push notification should land. Pure, so it is unit-tested; App.js does the navigating.
// Every target uses `initial: false`: if that tab's stack has not been opened yet, its root screen
// still sits underneath, so the back button always has somewhere to go. Without it the target
// became the only screen in the stack and (with the tab bar hidden on stay screens) users were stuck.
//
// Payloads come from the server's sendPush calls: socket.js (chat), routes/posts.js (like/comment/reply),
// routes/notices.js, routes/inquiries.js, routes/intro.js, routes/admin.js + universities.js
// (university_leader), utils/stayExpiry.js (stay_expiry / stay_closed).
const to = (tab, screen, params) => ({ tab, screen, params });

export function routeForPush(data) {
  if (!data || typeof data !== 'object') return null;
  if (data.noticeId) return to('MyPage', 'NoticeDetail', { id: data.noticeId });
  // Your own listing ("still available?" / auto-closed) — opened from My Page, so back leads there
  if (data.stayId) return to('MyPage', 'StayDetail', { id: data.stayId });
  if (data.inquiryId) return to('MyPage', 'InquiryDetail', { id: data.inquiryId });
  if (data.roomId) return to('Chat', 'ChatRoom', { roomId: data.roomId, kind: data.kind });
  if (data.postId) return to('Home', 'PostDetail', { postId: data.postId });
  if (data.type === 'intro_request') return to('Home', 'IntroScreen', { initialTab: 'received' });
  if (data.kind === 'university_leader') return to('Board', 'UniversityBoard', {});
  // Broadcasts and anything newer than this build: the notification list
  if (data.type) return to('Home', 'Notification', {});
  return null;
}
