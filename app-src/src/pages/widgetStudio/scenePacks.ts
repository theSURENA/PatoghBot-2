// پک‌های صحنه هماهنگ (۱۶ پک — هر ۱۲ تم مرجع + ۴ تم تکمیلی) برای گالری ویجت‌ها
import { ALL_THEMES } from './registry';

export interface ScenePackItem {
  kind: string;
  nameFa: string;
  model: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ScenePack {
  id: string;
  nameFa: string;
  descriptionFa: string;
  theme: string;
  tags: string[];
  preview: { bg: string; accent: string; text: string; surface: string };
  items: ScenePackItem[];
}

function buildItems(themeObj: any): ScenePackItem[] {
  const m = themeObj.models || {};
  return [
    { kind: 'W05', nameFa: 'نوار هدف دونیت', model: m.W05 || 'bar', x: 560, y: 40, w: 800, h: 130 },
    { kind: 'W01', nameFa: 'آلرت‌های زنده', model: m.W01 || 'banner', x: 640, y: 260, w: 640, h: 240 },
    { kind: 'W38', nameFa: 'جعبه چت', model: m.W38 || 'bubbles', x: 48, y: 220, w: 380, h: 620 },
    { kind: 'W17c', nameFa: 'زمان‌سنج پخش', model: m.W17c || 'pill', x: 1520, y: 44, w: 340, h: 130 },
    { kind: 'W06', nameFa: 'آخرین رویدادها', model: m.W06 || 'list', x: 1460, y: 240, w: 410, h: 330 },
    { kind: 'W42', nameFa: 'پخش‌کننده صدا', model: m.W42 || 'card', x: 48, y: 890, w: 460, h: 150 },
    { kind: 'W00', nameFa: 'بنر معرفی صحنه', model: 'pill', x: 640, y: 920, w: 640, h: 110 },
  ];
}

const FEATURED_IDS = [
  'tactical-sand',
  'voxel-block',
  'sumi-ink',
  'star-dream',
  'synthwave-sunset',
  'cyber-owl',
  'kawaii-pastel',
  'persian-garden',
  'neon-purple',
  'cult-crimson',
  'autumn-ronin',
  'arcade-terminal',
  'gothic-rose',
  'neobrutal',
  'winter-frost',
  'iran-minimal',
];

export const SCENE_PACKS: ScenePack[] = FEATURED_IDS.map((id) => {
  const t = ALL_THEMES.find((item: any) => item.id === id) || ALL_THEMES[0];
  return {
    id: `pack-${t.id}`,
    nameFa: `پک صحنه ${t.nameFa}`,
    descriptionFa: `${t.descriptionFa} · ۷ ویجت هماهنگ روی بوم ۱۹۲۰×۱۰۸۰`,
    theme: t.id,
    tags: [...(t.tags || []), 'پک صحنه', 'ست کامل'],
    preview: {
      bg: t.preview?.bg || t.bgColor,
      accent: t.preview?.accent || t.accent,
      text: t.preview?.text || t.textColor,
      surface: t.preview?.surface || t.bgColor,
    },
    items: buildItems(t),
  };
});
