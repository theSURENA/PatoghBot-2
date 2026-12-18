const { isFeatureEnabled, getSettings: getChannelSettings } = require('./channels');
const { log } = require('./log');

// Single source for the settings chat thank-you (donofa_thanks +
// thanks_text), shared by Donofa, Reymit and foreign-currency donations.
// When an automation flow already queued a chat reply for this same
// donation, the settings thanks is suppressed: exactly one chat reply
// per donation, never flow + settings together. If the flow was skipped
// (cooldown, condition, minimum, target…) chatQueued is 0 and the
// settings thanks still goes out, so the donor is never left unthanked.
function maybeThank(channelId, { donor, amount, chatQueued = 0, approximate = false, source = 'donation' } = {}) {
  if (chatQueued > 0) return false;
  try {
    const ds = require('./donofa').getSettings(channelId);
    if (!isFeatureEnabled(getChannelSettings(channelId), 'donofa_thanks')
      || !ds.thanks_text || !(amount >= ds.min_alert_amount)) return false;
    const text = ds.thanks_text
      .replaceAll('{donor}', donor)
      .replaceAll('{amount}', (approximate ? 'حدود ' : '') + String(amount));
    require('./bot').say(channelId, text)
      .catch((e) => log('warn', source, `تشکر خودکار: ${e.message}`, channelId));
    return true;
  } catch (e) {
    log('warn', source, `تشکر خودکار: ${e.message}`, channelId);
    return false;
  }
}

module.exports = { maybeThank };
