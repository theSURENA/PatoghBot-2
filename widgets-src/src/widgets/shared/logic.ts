import type {
  AlertsSettings,
  DonationTierRule,
  SubathonTimerSettings,
  WidgetEvent,
} from '../../contract/types';

export function resolveDonationTier(
  amount: number,
  tiers: DonationTierRule[]
): DonationTierRule | null {
  if (!tiers || tiers.length === 0) return null;
  const matched = tiers
    .filter((t) => amount >= t.minAmount)
    .sort((a, b) => b.minAmount - a.minAmount);
  return matched[0] ?? null;
}

export function shouldTriggerAlertForEvent(
  event: WidgetEvent,
  settings: AlertsSettings
): { show: boolean; compact: boolean; ruleKey: keyof AlertsSettings['events'] | null } {
  const keyMap: Partial<Record<WidgetEvent['type'], keyof AlertsSettings['events']>> = {
    follow: 'follow',
    subscribe: 'subscribe',
    gift_sub: 'gift_sub',
    raid: 'raid',
    donation: 'donation',
    redeem: 'redeem',
    kicks: 'kicks',
  };
  const ruleKey = keyMap[event.type] ?? null;
  if (!ruleKey) return { show: false, compact: false, ruleKey: null };

  const rule = settings.events[ruleKey];
  if (!rule || !rule.enabled) return { show: false, compact: false, ruleKey };

  let value = 1;
  if (event.type === 'donation') {
    value = Number(event.data.amount ?? 0);
  } else if (event.type === 'gift_sub' || event.type === 'kicks') {
    value = Number(event.data.count ?? 1);
  } else if (event.type === 'raid') {
    value = Number(event.data.viewers ?? 1);
  }

  if (value < rule.minAmountOrCount) {
    if (rule.compactBelowMin) {
      return { show: true, compact: true, ruleKey };
    }
    return { show: false, compact: false, ruleKey };
  }

  return { show: true, compact: false, ruleKey };
}

export function computeSubathonAddedSeconds(
  event: WidgetEvent,
  rules: SubathonTimerSettings['rules']
): number {
  switch (event.type) {
    case 'follow':
      return rules.followSeconds;
    case 'subscribe':
      return rules.subSeconds;
    case 'gift_sub': {
      const count = Math.max(1, Number(event.data.count ?? 1));
      return count * rules.giftSubSeconds;
    }
    case 'donation': {
      const amount = Math.max(0, Number(event.data.amount ?? 0));
      return Math.floor((amount / 100000) * rules.donationPer100kSeconds);
    }
    default:
      return 0;
  }
}

export function computeHypeTrainPoints(
  event: WidgetEvent,
  pointsPerEvent: { follow: number; subscribe: number; donationPer50k: number; kicksPer100: number }
): number {
  switch (event.type) {
    case 'follow':
      return pointsPerEvent.follow;
    case 'subscribe':
      return pointsPerEvent.subscribe;
    case 'gift_sub':
      return Math.max(1, Number(event.data.count ?? 1)) * pointsPerEvent.subscribe;
    case 'donation': {
      const amount = Math.max(0, Number(event.data.amount ?? 0));
      return Math.round((amount / 50000) * pointsPerEvent.donationPer50k);
    }
    case 'kicks': {
      const count = Math.max(0, Number(event.data.count ?? 0));
      return Math.round((count / 100) * pointsPerEvent.kicksPer100);
    }
    default:
      return 0;
  }
}
