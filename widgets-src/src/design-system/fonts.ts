import { FONTS, cssFontStack, ensureFont, getFontDef, fontWeight } from '../../../public/widget-engine/fonts.mjs';

export const FONT_OPTIONS = FONTS.map(f => ({
  id: f.id === 'inherit' ? 'Dastkhat' : f.id,
  label: f.nameFa,
  cssFamily: cssFontStack(f.id),
  category: 'persian' as const,
  styles: f.styles,
}));
export const ensureFontLoaded = (id: string, weight=400) => ensureFont(id,typeof document==='undefined'?undefined:document,weight);
export const getFontCssFamily = (id:string) => cssFontStack(id);
export const getFontWeight = (id:string,weight:number) => fontWeight(id,weight);
export const getFontOption = (id:string) => FONT_OPTIONS.find(f=>f.id===(getFontDef(id).id==='inherit'?'Dastkhat':'Vazirmatn')) || FONT_OPTIONS[1];
