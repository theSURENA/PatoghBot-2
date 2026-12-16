const labels: Record<string,string> = {
  moderator: 'مادریتور', subscriber: 'ساب', og: 'OG', vip: 'VIP', broadcaster: 'استریمر',
};
function selected(value: string) {
  const role = value === 'mod' ? 'moderator' : value === 'sub' ? 'subscriber' : value;
  if (role.startsWith('only:')) return role.slice(5).split(',');
  if (role === 'moderator') return ['moderator','broadcaster'];
  if (role === 'vip') return ['vip','moderator','broadcaster'];
  if (role === 'subscriber') return Object.keys(labels);
  return labels[role] ? [role] : [];
}
export function roleText(value: string) {
  return selected(value).map(r => labels[r]).join('، ') || 'همه';
}

export function CommandRoles({value, change}: {value:string; change: (role:string) => void}) {
  const roles = selected(value);
  return <fieldset className="flex flex-wrap gap-1 text-xs">
    <legend className="sr-only">نقش‌های مجاز به اجرا</legend>
    {['all', ...Object.keys(labels)].map(role => {
      const active = role === 'all' ? !roles.length : roles.includes(role);
      return <button type="button" key={role} aria-pressed={active}
        className={'rounded-full px-3 py-1.5 ' + (active ? 'amber-cta' : 'glass-btn')}
        onClick={() => {
          const next = active ? roles.filter(r => r !== role) : [...roles,role];
          change(role === 'all' || !next.length ? 'everyone' : 'only:' + next.join(','));
        }}>{labels[role] || 'همه'}</button>;
    })}
  </fieldset>;
}
