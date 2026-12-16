import React from 'react';
export function PrivateInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [visible, reveal] = React.useState(false);
  React.useEffect(() => {
    if (!visible) return;
    const hide = () => reveal(false);
    const timer = setTimeout(hide, 15000);
    document.addEventListener('visibilitychange', hide);
    return () => {clearTimeout(timer); document.removeEventListener('visibilitychange', hide)};
  }, [visible]);
  return <div className="flex flex-1 gap-2 min-w-0">
    <input {...props} type={visible ? 'text' : 'password'} autoComplete="off" />
    <button type="button" className="glass-btn px-3 rounded-xl text-xs shrink-0" aria-pressed={visible} onClick={() => reveal(!visible)}>{visible ? 'پنهان' : 'دیدن'}</button>
  </div>
}
