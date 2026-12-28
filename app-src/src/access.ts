import type {AppPage,UserSession} from './types/patogh';

// The server enforces each action independently. Read-only cockpit and reports stay open.
const owners = new Set<AppPage>(['obs','dock','widgets','billing','moderators']);
const grants:Partial<Record<AppPage,string>>={
  assistant:'chat',commands:'commands',timers:'commands',raffle:'draws',songs:'music',points:'points',
  'channel-points':'points',donations:'donations','gif-donations':'donations',settings:'settings',connections:'settings'
};
export function lockedPage(session:UserSession,page:AppPage){
  if(session.role!=='moderator')return false;
  const access=session.permissions;
  if(page==='automations')return !access?.automation || !Object.values(access).every(Boolean);
  const grant=grants[page];
  return owners.has(page) || !!grant && !access?.[grant];
}
