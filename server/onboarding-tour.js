// First-login onboarding tour: shown exactly once per channel, ever.
// The claim is server-side (channel settings in SQLite) so a new device or a
// cleared browser storage never replays it; the client keeps a localStorage
// copy too and only shows the tour when its claim wins.
const { getSettings, updateSettings } = require('./channels');

function tourSeenAt(channelId) {
  const seenAt = Number(getSettings(channelId)?.onboarding_tour_seen_at) || 0;
  return seenAt > 0 ? seenAt : 0;
}

// Atomically claim the one first-login showing. The first caller gets
// { claimed: true } and shows the tour; every later caller (other device,
// next login) gets { claimed: false, seen: true } and shows nothing.
function claimTour(channelId, now = Date.now()) {
  const seenAt = tourSeenAt(channelId);
  if (seenAt) return { seen: true, claimed: false, seen_at: seenAt };
  updateSettings(channelId, { onboarding_tour_seen_at: now });
  // Read back: a success message is not evidence the flag persisted.
  const persisted = tourSeenAt(channelId);
  return { seen: persisted > 0, claimed: persisted === now, seen_at: persisted || now };
}

module.exports = { claimTour, tourSeenAt };
