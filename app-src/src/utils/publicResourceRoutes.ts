import type { PublicTab } from '../types/patogh';

/** Stable DB identifiers keep article links working when the admin edits titles. */
export function publicResourceRoute(pathname: string): { tab: 'calendar' | 'blog'; articleId?: number } | undefined {
  const clean = pathname.replace(/\/$/, '');
  if (clean === '/calendar') return { tab: 'calendar' };
  if (clean === '/blog') return { tab: 'blog' };
  const match = /^\/blog\/([1-9][0-9]{0,14})$/.exec(clean);
  if (match) return { tab: 'blog', articleId: Number(match[1]) };
}
export function publicTabFor(pathname: string, hash: string): PublicTab {
  const resource = publicResourceRoute(pathname);
  if (resource) return resource.tab;
  const tab = new URLSearchParams(hash.split('?')[1] || '').get('tab');
  return tab && ['blog','calendar','status','leaderboard','docs','guide','terms','privacy'].includes(tab) ? tab as PublicTab : 'pricing';
}
export function publicTabUrl(tab: PublicTab, pathname: string, search: string): string {
  const resource = publicResourceRoute(pathname);
  if (tab === 'calendar') return '/calendar' + (resource?.tab === tab ? search : '');
  if (tab === 'blog') return (resource?.articleId ? '/blog/' + resource.articleId : '/blog') + (resource?.tab === tab ? search : '');
  return (resource ? '/' : pathname) + search + '#/public?tab=' + tab;
}
