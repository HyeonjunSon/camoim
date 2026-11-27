// Custom links on a group's community card (beyond the fixed instagram/kakao/discord/homepage slots),
// e.g. "🎟️ 스키 티켓 할인" → a separate open chat. Pure, so it is unit-tested directly.
const EXTRA_LINKS_MAX = 3;
const EXTRA_LABEL_MAX = 20;
const URL_MAX = 300;

function normalizeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  // Anything without an http(s) scheme gets https:// in front, so a `javascript:` value
  // turns into a harmless (broken) https URL instead of a script link
  return (/^https?:\/\//i.test(s) ? s : `https://${s.replace(/^\/+/, '')}`).slice(0, URL_MAX);
}

// Keeps entries that have both a label and a URL, trimmed and capped. Order is preserved.
function normalizeExtraLinks(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const label = String(item.label || '').trim().slice(0, EXTRA_LABEL_MAX);
    const url = normalizeUrl(item.url);
    if (!label || !url) continue;
    out.push({ label, url });
    if (out.length >= EXTRA_LINKS_MAX) break;
  }
  return out;
}

module.exports = { normalizeExtraLinks, normalizeUrl, EXTRA_LINKS_MAX, EXTRA_LABEL_MAX };
