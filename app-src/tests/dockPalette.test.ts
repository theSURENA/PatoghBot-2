import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DOCK_PALETTES, contrastRatio, dockTheme, readableDockColor } from '../src/pages/dockPalette';

test('every Studio Dock theme uses legible opaque surfaces and controls independently of dashboard theme', () => {
  for (const theme of Object.keys(DOCK_PALETTES) as (keyof typeof DOCK_PALETTES)[]) {
    const { p, variables, ink, fg, success, danger, successBg, dangerBg } = dockTheme(theme, DOCK_PALETTES[theme].accent);
    for (const bg of [p.shell,p.card,p.raised,p.input,successBg,dangerBg]) {
      assert.ok(contrastRatio(p.primary,bg)>=4.5, `${theme}: text on ${bg}`);
      assert.ok(contrastRatio(p.muted,bg)>=4.5, `${theme}: muted text on ${bg}`);
      assert.ok(contrastRatio(ink,bg)>=7, `${theme}: accent on ${bg}`);
      assert.ok(contrastRatio(success,bg)>=7, `${theme}: success on ${bg}`);
      assert.ok(contrastRatio(danger,bg)>=7, `${theme}: danger on ${bg}`);
    }
    for (const bg of [p.shell,p.card,p.raised,p.input]) {
      assert.ok(contrastRatio(p.border,bg)>=3, `${theme}: control border on ${bg}`);
    }
    assert.ok(contrastRatio(ink,fg)>=7, `${theme}: action label`);
    assert.equal(variables['--text-primary'],p.primary);
    assert.equal(variables['--bg-canvas'],p.shell);
    assert.equal(variables['--accent-fg'],fg);
  }
});

test('custom same-as-background accents and Kick username colors remain legible on all rows', () => {
  for (const theme of Object.keys(DOCK_PALETTES) as (keyof typeof DOCK_PALETTES)[]) {
    const p = DOCK_PALETTES[theme];
    for (const color of ['#000000','#ffffff','#2a5c42','#ff0000','#00ff00','#0000ff',p.card,p.raised,'not-a-color']) {
      const t = dockTheme(theme,color);
      const usernameColor=readableDockColor(color,p);
      for(const bg of [p.card,p.raised,t.successBg,t.dangerBg]){
        assert.ok(contrastRatio(t.ink,bg)>=7, `${theme} ${color} accent`);
        assert.ok(contrastRatio(usernameColor,bg)>=7, `${theme} ${color} username`);
      }
      assert.ok(contrastRatio(t.ink,t.fg)>=7, `${theme} ${color}: primary button`);
    }
  }
});
