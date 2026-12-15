// Keeps the stay board trustworthy: a listing nobody has confirmed in 30 days gets a
// "still available?" nudge to its host, and is closed automatically 15 days after that.
const StayListing = require('../models/StayListing');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { sendPush } = require('./push');
const { remindFilter, autoCloseFilter, applyStayStatus } = require('./stayPost');

const SCAN_INTERVAL_MS = 6 * 3600 * 1000; // Every 6 hours

async function notifyHost(stay, type, message, pushTitle) {
  await Notification.create({ userId: stay.host, type, refId: stay._id, message });
  const host = await User.findById(stay.host).select('pushToken notificationSettings').lean();
  if (host?.pushToken && host.notificationSettings?.enabled !== false) {
    sendPush(host.pushToken, pushTitle, message, { type, stayId: String(stay._id) }, host._id).catch(() => {});
  }
}

async function runStayExpiry(now = new Date()) {
  let reminded = 0;
  let closed = 0;

  // Close first, so a stay reminded long ago is not reminded again in the same run
  const due = await StayListing.find(autoCloseFilter(now));
  for (const stay of due) {
    await applyStayStatus(stay, 'closed', 'auto', now);
    await notifyHost(
      stay, 'stay_closed',
      `"${stay.title}" 매물이 45일 동안 확인되지 않아 자동으로 마감됐어요. 아직 방이 있다면 다시 열 수 있어요.`,
      '🏠 매물이 자동 마감됐어요',
    );
    closed++;
  }

  const stale = await StayListing.find(remindFilter(now));
  for (const stay of stale) {
    stay.remindedAt = now;
    await stay.save();
    await notifyHost(
      stay, 'stay_expiry',
      `"${stay.title}" 아직 방 있나요? 확인하지 않으면 15일 뒤 자동으로 마감돼요.`,
      '🏠 아직 방 있나요?',
    );
    reminded++;
  }

  if (reminded || closed) console.log(`[stay-expiry] reminded ${reminded}, auto-closed ${closed}`);
  return { reminded, closed };
}

let timer = null;
function startStayExpiryJob() {
  if (timer) return;
  setTimeout(() => {
    runStayExpiry().catch((err) => console.error('[stay-expiry] initial run failed:', err));
  }, 60 * 1000);
  timer = setInterval(() => {
    runStayExpiry().catch((err) => console.error('[stay-expiry] scheduled run failed:', err));
  }, SCAN_INTERVAL_MS);
}

module.exports = { runStayExpiry, startStayExpiryJob };
