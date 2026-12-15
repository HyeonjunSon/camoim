import { routeForPush } from '../pushRoute';

describe('routeForPush', () => {
  it('sends a stay nudge to the listing inside My Page', () => {
    expect(routeForPush({ type: 'stay_expiry', stayId: 's1' })).toEqual({ tab: 'MyPage', screen: 'StayDetail', params: { id: 's1' } });
  });
  it('routes each server payload', () => {
    expect(routeForPush({ type: 'notice', noticeId: 'n' }).screen).toBe('NoticeDetail');
    expect(routeForPush({ type: 'inquiry', inquiryId: 'q' })).toEqual({ tab: 'MyPage', screen: 'InquiryDetail', params: { id: 'q' } });
    expect(routeForPush({ type: 'chat', roomId: 'r', kind: 'dm' })).toEqual({ tab: 'Chat', screen: 'ChatRoom', params: { roomId: 'r', kind: 'dm' } });
    expect(routeForPush({ type: 'comment', postId: 'p' })).toEqual({ tab: 'Home', screen: 'PostDetail', params: { postId: 'p' } });
    expect(routeForPush({ type: 'intro_request' }).params).toEqual({ initialTab: 'received' });
    expect(routeForPush({ kind: 'university_leader', university: 'UofT' }).screen).toBe('UniversityBoard');
    expect(routeForPush({ type: 'admin_broadcast' })).toEqual({ tab: 'Home', screen: 'Notification', params: {} });
  });
  it('ignores empty payloads', () => {
    expect(routeForPush(undefined)).toBeNull();
    expect(routeForPush({})).toBeNull();
  });
});
