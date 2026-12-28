import React, { useState } from 'react';
import { usePatogh } from '../../context/PatoghContext';
import { call, Row } from './shared';
import { events, steps } from '../automations/FlowEditor';
export function Builder({ edit, items, notify }: any) {
  const { session } = usePatogh();
  const [text, set] = useState('با هر فالو، در چت «به پاتوق خوش اومدی»'),
    [ai, model] = useState(false),
    [busy, lock] = useState(false),
    [error, fail] = useState(''),
    [list, show] = useState<any[]>([]),
    [flow, pick] = useState('');
  if (session.isDemo) return null;
  async function run(task) {
    lock(true);
    fail('');
    try {
      await task();
    } catch (e) {
      fail(e.message);
    } finally {
      lock(false);
    }
  }
  async function refresh() {
    show((await call('/templates')).items);
  }
  return (
    <details className="assistant glass-panel p-4">
      <summary className="cursor-pointer">ساخت با زبان فارسی و قالب‌های جامعه</summary>
      <fieldset disabled={busy}>
        <p>
          مثلاً «با دونیت بیشتر از ۲۰۰ هزار تومان، آهنگ را متوقف کن، ۱۰ ثانیه بعد ادامه بده و تلگرام «حمایت ثبت
          شد»»
        </p>
        <textarea aria-label="توضیح فلو" value={text} maxLength={600} onChange={(e) => set(e.target.value)} />
        <label className="as-toggle">
          <input type="checkbox" checked={ai} onChange={(e) => model(e.target.checked)} />
          تبدیل با Gemini · فقط متن بالا ارسال می‌شود. کلید یا مشخصات خصوصی ننویس.
        </label>
        <button
          onClick={() =>
            run(async () => {
              const r = await call('/draft', { text, ai });
              edit(r.draft);
              notify(r.warning);
            })
          }
        >
          ساخت پیش‌نویس خاموش
        </button>
        <h3>قالب‌های جامعه</h3>
        <p>فقط ساختار فلو منتشر می‌شود. نام، متن‌های شخصی و نشانی اتصال‌ها از قالب حذف می‌شوند.</p>
        <div className="as-tools">
          <select value={flow} aria-label="انتخاب فلو برای انتشار" onChange={(e) => pick(e.target.value)}>
            <option value="">انتخاب فلو</option>
            {items.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          <button
            disabled={!flow}
            onClick={() =>
              confirm('ساختار این فلو برای دیگران منتشر شود؟') &&
              run(async () => {
                await call('/templates', { id: +flow });
                await refresh();
              })
            }
          >
            انتشار قالب
          </button>
          <button onClick={() => run(refresh)}>دریافت قالب‌ها</button>
        </div>
        {error && <p role="alert">{error}</p>}
        {list.map((r) => (
          <Row
            key={r.id}
            title={events[r.draft.trigger.type]}
            detail={r.draft.actions.map((x) => steps[x.type]).join(' ← ')}
          >
            <button
              onClick={() => {
                edit(r.draft);
                notify('پیش‌نویس خاموش است. متن‌ها و مقصدها را خودت وارد کن.');
              }}
            >
              استفاده
            </button>
            {r.mine && (
              <button
                onClick={() =>
                  run(async () => {
                    await call('/templates', { id: r.id, remove: true });
                    await refresh();
                  })
                }
              >
                لغو انتشار
              </button>
            )}
          </Row>
        ))}
      </fieldset>
    </details>
  );
}
