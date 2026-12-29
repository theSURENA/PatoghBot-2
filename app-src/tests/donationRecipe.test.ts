import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Flow } from '../src/pages/automations/FlowEditor';
import { api, getLibrary, root, warnings, type Library } from '../src/pages/automations/catalog';

const donation: Flow = {
  id: 1, name: 'تشکر دونیت در چت', enabled: true, trigger: { type: 'donation', provider: 'all' },
  actions: [{ type: 'chat', text: 'ممنون {name}' }],
};
const warn = (flow: Flow, other: Flow) => warnings(flow, {
  items: [flow, other], recipes: [], obs: true, telegram: true, donofa: true, reymit: true,
} as Library).some((message) => message.includes('پاسخ تکراری'));

test('donation chat overlap warning distinguishes an enabled chat flow from other providers/actions', () => {
  const other: Flow = { ...donation, id: 2, trigger: { type: 'donation', provider: 'reymit' } };
  assert.equal(warn(donation, other), true);
  assert.equal(warn(donation, { ...other, enabled: false }), false);
  assert.equal(warn(donation, { ...other, actions: [{ type: 'text', text: 'ممنون' }] }), false);
  assert.equal(warn({ ...donation, trigger: { type: 'donation', provider: 'donofa' } }, other), false);
});

test('the public demo offers the same donation thank-you template and installs it exactly once', async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => '1' } });
  try {
    const initial = await getLibrary();
    const recipe = initial.recipes.find((item) => item.key === 'welcome-donation')!;
    assert.equal(recipe.flow.name, donation.name);
    assert.deepEqual(recipe.flow.trigger, donation.trigger);
    assert.match(recipe.flow.actions[0].text!, /\{name\}.*\{amount\}/);
    assert.equal(initial.items.some((f) => f.recipe === recipe.key), false);
    const first = await api<{ id: number }>(root + '/recipes/' + recipe.key, {});
    assert.deepEqual(await api(root + '/recipes/' + recipe.key, {}), first);
    const installed = (await getLibrary()).items.filter((f) => f.recipe === recipe.key);
    assert.equal(installed.length, 1);
    assert.equal(installed[0].id, first.id);
    assert.deepEqual(installed[0].actions, recipe.flow.actions);
    await api(root, { ...installed[0], enabled: false });
    assert.equal((await getLibrary()).items.find((f) => f.id === first.id)?.recipe, recipe.key);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete (globalThis as any).localStorage;
  }
});
