import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  MoreVertical,
  Pencil,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { WIDGET_CATALOG } from '../contract/catalog';
import { createWidgetConfig, validateWidgetImport } from '../contract/defaults';
import type {
  FieldValidationError,
  WidgetCatalogItem,
  WidgetCategory,
  WidgetConfig,
  WidgetPreset,
  WidgetType,
} from '../contract/types';
import { PatoghLogo } from '../design-system/Logo';
import { FA } from '../i18n/fa';
import { simulatorBus } from '../simulator/event-bus';
import { isMaskedToken, renderUrlOf } from '../store/api';
import { buildExportFilename, downloadJsonFile } from '../store/storage';
import { formatFaNumber } from '../utils/format';
import { WidgetRenderer } from '../widgets/registry';

const CATEGORIES: WidgetCategory[] = ['all', 'goals', 'alerts', 'chat', 'interactive', 'audio', 'events', 'scene'];

export const GalleryPage: React.FC<{
  widgets: WidgetConfig[];
  onCreateWidget: (config: WidgetConfig) => void;
  onUpdateWidget: (config: WidgetConfig) => void;
  onDeleteWidget: (id: string) => void;
  onDuplicateWidget: (config: WidgetConfig) => void;
  onOpenEditor: (id: string) => void;
  onImportWidgets: (configs: WidgetConfig[]) => void;
  onRotateToken?: (id: string) => Promise<WidgetConfig | null>;
}> = ({
  widgets,
  onCreateWidget,
  onUpdateWidget,
  onDeleteWidget,
  onDuplicateWidget,
  onOpenEditor,
  onImportWidgets,
  onRotateToken,
}) => {
  const [activeCategory, setActiveCategory] = useState<WidgetCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recommended' | 'name' | 'newest'>('recommended');
  const [filterMineOnly, setFilterMineOnly] = useState(false);

  const [presetModalItem, setPresetModalItem] = useState<WidgetCatalogItem | null>(null);
  const [hoveredType, setHoveredType] = useState<WidgetType | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [importErrors, setImportErrors] = useState<FieldValidationError[]>([]);
  const importFileRef = useRef<HTMLInputElement | null>(null);

  const categoryCounts = useMemo(() => {
    const counts: Record<WidgetCategory, number> = {
      all: WIDGET_CATALOG.length,
      goals: 0,
      alerts: 0,
      chat: 0,
      interactive: 0,
      audio: 0,
      events: 0,
      scene: 0,
    };
    for (const item of WIDGET_CATALOG) {
      counts[item.category]++;
    }
    return counts;
  }, []);

  const myCountByType = useMemo(() => {
    const map: Partial<Record<WidgetType, number>> = {};
    for (const w of widgets) {
      map[w.type] = (map[w.type] ?? 0) + 1;
    }
    return map;
  }, [widgets]);

  const sampleConfigsMap = useMemo(() => {
    const map = new Map<WidgetType, WidgetConfig>();
    for (const item of WIDGET_CATALOG) {
      map.set(
        item.type,
        createWidgetConfig({
          type: item.type,
          name: item.nameFa,
          skin: item.presets[0]?.skin ?? 'patogh-lime',
          position: item.defaultPosition,
          settingsOverrides: item.presets[0]?.settingsOverrides as never,
        })
      );
    }
    return map;
  }, []);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = WIDGET_CATALOG.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) return false;
      if (filterMineOnly && !(myCountByType[item.type] ?? 0)) return false;
      if (!q) return true;
      return (
        item.nameFa.toLowerCase().includes(q) ||
        item.nameEn.toLowerCase().includes(q) ||
        item.descriptionFa.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'name') {
      list = [...list].sort((a, b) => a.nameFa.localeCompare(b.nameFa, 'fa'));
    } else if (sortBy === 'newest') {
      const latestMap = new Map<WidgetType, number>();
      for (const w of widgets) {
        const ts = new Date(w.updatedAt).getTime();
        latestMap.set(w.type, Math.max(latestMap.get(w.type) ?? 0, ts));
      }
      list = [...list].sort((a, b) => (latestMap.get(b.type) ?? 0) - (latestMap.get(a.type) ?? 0));
    }
    return list;
  }, [activeCategory, filterMineOnly, searchQuery, sortBy, myCountByType, widgets]);

  const filteredMyWidgets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return widgets.filter((w) => {
      const catItem = WIDGET_CATALOG.find((c) => c.type === w.type);
      if (activeCategory !== 'all' && catItem?.category !== activeCategory) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        (catItem?.nameFa.toLowerCase().includes(q) ?? false) ||
        (catItem?.nameEn.toLowerCase().includes(q) ?? false)
      );
    });
  }, [widgets, activeCategory, searchQuery]);

  const handleCreateFromPreset = (item: WidgetCatalogItem, preset?: WidgetPreset) => {
    const existingCount = myCountByType[item.type] ?? 0;
    const baseName = existingCount === 0 ? `${item.nameFa}ی من` : `${item.nameFa} ${formatFaNumber(existingCount + 1)}`;
    const cfg = createWidgetConfig({
      type: item.type,
      name: baseName,
      skin: preset?.skin ?? 'patogh-lime',
      position: { ...item.defaultPosition, ...(preset?.position ?? {}) },
      designOverrides: preset?.designOverrides,
      settingsOverrides: preset?.settingsOverrides as never,
    });
    setPresetModalItem(null);
    onCreateWidget(cfg);
  };

  const handleCopyWidgetUrl = async (w: WidgetConfig) => {
    // The raw token is only known right after create/rotate; a masked
    // token means rotate first, then copy the fresh link.
    let target = w;
    if (isMaskedToken(w)) {
      if (!onRotateToken) return;
      const rotated = await onRotateToken(w.id);
      if (!rotated) return;
      target = rotated;
    }
    navigator.clipboard?.writeText(renderUrlOf(target)).catch(() => {});
    setCopiedId(w.id);
    setTimeout(() => setCopiedId((curr) => (curr === w.id ? null : curr)), 1800);
  };

  const handleImportSubmit = (raw: string) => {
    try {
      const parsed = JSON.parse(raw);
      const res = validateWidgetImport(parsed);
      if (!res.valid) {
        setImportErrors(res.errors);
        return;
      }
      setImportErrors([]);
      onImportWidgets(res.configs);
      setImportModalOpen(false);
      setImportJsonText('');
    } catch {
      setImportErrors([{ field: 'JSON', messageFa: 'فایل یا متن واردشده JSON معتبر نیست.' }]);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0D10] text-[#F2F5F7] pb-24">
      {/* Compact 64px top header */}
      <header className="sticky top-0 z-30 h-16 border-b border-[#232B36] bg-[#0B0D10]/95 backdrop-blur-md">
        <div className="max-w-[1400px] mx-auto h-full px-4 md:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <PatoghLogo size={32} />
            <span className="text-[18px] font-extrabold tracking-tight whitespace-nowrap">
              {FA.brand.fullTitle}
            </span>
          </div>

          <div className="hidden md:block flex-1 max-w-md relative">
            <Search className="w-4 h-4 text-[#66727F] absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={FA.nav.searchPlaceholder}
              aria-label={FA.nav.searchPlaceholder}
              className="w-full rounded-xl bg-[#12161C] border border-[#232B36] focus:border-[#B5F23D] focus:outline-none pr-9 pl-9 py-2 text-[13.5px] text-[#F2F5F7] placeholder:text-[#66727F]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={FA.nav.clearSearch}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-[#9AA7B4] hover:text-[#F2F5F7]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#232B36] bg-[#12161C] hover:bg-[#171D26] text-[13px] font-semibold text-[#F2F5F7] whitespace-nowrap min-h-[42px]"
            >
              <Upload className="w-4 h-4 text-[#9AA7B4]" />
              {FA.gallery.importBtn}
            </button>
            <button
              type="button"
              onClick={() => setPresetModalItem(WIDGET_CATALOG[0])}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B5F23D] hover:bg-[#C4F661] text-[#0B0D10] text-[13.5px] font-extrabold transition-transform active:translate-y-px whitespace-nowrap min-h-[42px]"
            >
              {FA.nav.newWidget}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-[1400px] mx-auto px-4 md:px-6 pt-5 pb-24 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <p className="text-[14px] text-[#9AA7B4]">{FA.brand.subtitle}</p>
          {/* Mobile search */}
          <div className="md:hidden relative">
            <Search className="w-4 h-4 text-[#66727F] absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={FA.nav.searchPlaceholder}
              className="w-full rounded-xl bg-[#12161C] border border-[#232B36] pr-9 pl-9 py-2.5 text-[13.5px] text-[#F2F5F7]"
            />
          </div>
        </div>

        {/* Sticky category tabs + sort/filter bar */}
        <div className="sticky top-16 z-20 -mx-4 md:-mx-6 px-4 md:px-6 py-2.5 bg-[#0B0D10]/95 backdrop-blur-md border-y border-[#232B36]/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0" role="tablist">
            {CATEGORIES.map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveCategory(cat)}
                  className={`relative px-3 py-2 rounded-lg text-[13px] font-bold whitespace-nowrap shrink-0 transition-colors min-h-[40px] ${
                    active ? 'text-[#B5F23D] bg-[#171D26]' : 'text-[#9AA7B4] hover:text-[#F2F5F7]'
                  }`}
                >
                  <span>{FA.categories[cat]}</span>
                  <span className="mr-1.5 text-[11.5px] tabular-nums opacity-75">
                    ({formatFaNumber(categoryCounts[cat])})
                  </span>
                  {active && (
                    <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-[#B5F23D]" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center p-1 rounded-lg bg-[#12161C] border border-[#232B36]">
              <button
                type="button"
                onClick={() => setFilterMineOnly(false)}
                className={`px-2.5 py-1.5 rounded-md text-[12px] font-semibold transition-colors whitespace-nowrap ${
                  !filterMineOnly ? 'bg-[#171D26] text-[#F2F5F7]' : 'text-[#9AA7B4]'
                }`}
              >
                {FA.gallery.filterAll}
              </button>
              <button
                type="button"
                onClick={() => setFilterMineOnly(true)}
                className={`px-2.5 py-1.5 rounded-md text-[12px] font-semibold transition-colors whitespace-nowrap ${
                  filterMineOnly ? 'bg-[#171D26] text-[#B5F23D]' : 'text-[#9AA7B4]'
                }`}
              >
                {FA.gallery.filterMine}
              </button>
            </div>

            <select
              value={sortBy}
              aria-label="مرتب‌سازی ویجت‌ها"
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="rounded-lg bg-[#12161C] border border-[#232B36] px-3 py-2 text-[12.5px] text-[#F2F5F7] min-h-[40px]"
            >
              <option value="recommended">{FA.gallery.sortRecommended}</option>
              <option value="name">{FA.gallery.sortName}</option>
              <option value="newest">{FA.gallery.sortNewest}</option>
            </select>
          </div>
        </div>

        {/* Section 1: My Widgets */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[20px] font-extrabold text-[#F2F5F7]">{FA.gallery.myWidgets}</h2>
            {widgets.length > 0 && (
              <span className="text-[12.5px] text-[#9AA7B4] tabular-nums">
                {formatFaNumber(widgets.length)} نمونه ساخته شده
              </span>
            )}
          </div>

          {widgets.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#232B36] bg-[#12161C]/60 p-8 text-center space-y-3">
              <div className="w-11 h-11 rounded-xl bg-[#171D26] border border-[#232B36] mx-auto flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-[#B5F23D]" />
              </div>
              <div className="space-y-1">
                <div className="text-[15px] font-bold text-[#F2F5F7]">{FA.gallery.emptyTitle}</div>
                <div className="text-[13px] text-[#9AA7B4]">{FA.gallery.emptyDesc}</div>
              </div>
              <button
                type="button"
                onClick={() => setPresetModalItem(WIDGET_CATALOG[0])}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#B5F23D] text-[#0B0D10] text-[13px] font-extrabold"
              >
                <Plus className="w-4 h-4" />
                ساخت اولین ویجت
              </button>
            </div>
          ) : filteredMyWidgets.length === 0 ? (
            <div className="rounded-xl border border-[#232B36] bg-[#12161C] p-5 text-center text-[13px] text-[#9AA7B4]">
              در نمونه‌های من موردی مطابق جستجو یا دسته نیست.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredMyWidgets.map((w) => {
                const catItem = WIDGET_CATALOG.find((c) => c.type === w.type);
                const isRenaming = renamingId === w.id;
                const isConfirmDelete = confirmDeleteId === w.id;

                return (
                  <article
                    key={w.id}
                    className="rounded-2xl border border-[#232B36] bg-[#12161C] hover:border-[#323D4D] transition-all duration-200 hover:-translate-y-0.5 flex flex-col overflow-hidden"
                  >
                    {/* Live scaled preview */}
                    <div className="relative h-44 bg-checkerboard border-b border-[#232B36] flex items-center justify-center p-3 overflow-hidden">
                      <div className="pointer-events-none transform scale-[0.48] origin-center">
                        <WidgetRenderer config={w} eventSource={simulatorBus} isPreview allowSound={false} />
                      </div>
                      {!w.enabled && (
                        <div className="absolute inset-0 bg-[#0B0D10]/70 flex items-center justify-center text-[12.5px] font-bold text-[#FFC24B]">
                          غیرفعال در OBS
                        </div>
                      )}
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          {isRenaming ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={renameDraft}
                                autoFocus
                                onChange={(e) => setRenameDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && renameDraft.trim()) {
                                    onUpdateWidget({ ...w, name: renameDraft.trim(), updatedAt: new Date().toISOString() });
                                    setRenamingId(null);
                                  } else if (e.key === 'Escape') {
                                    setRenamingId(null);
                                  }
                                }}
                                className="w-full rounded-lg bg-[#0B0D10] border border-[#B5F23D] px-2.5 py-1 text-[13.5px] font-bold text-[#F2F5F7]"
                              />
                              <button
                                type="button"
                                aria-label="ثبت نام"
                                onClick={() => {
                                  if (renameDraft.trim()) {
                                    onUpdateWidget({ ...w, name: renameDraft.trim(), updatedAt: new Date().toISOString() });
                                  }
                                  setRenamingId(null);
                                }}
                                className="p-1.5 rounded-lg bg-[#B5F23D] text-[#0B0D10]"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <h3 className="text-[15px] font-extrabold text-[#F2F5F7] truncate">{w.name}</h3>
                          )}
                          <div className="text-[12px] text-[#9AA7B4] mt-0.5 flex items-center gap-1.5">
                            <span>{catItem?.nameFa ?? w.type}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-code text-[11px]">{w.design.skin}</span>
                          </div>
                        </div>

                        {/* Enable toggle */}
                        <button
                          type="button"
                          role="switch"
                          aria-checked={w.enabled}
                          aria-label={`فعال‌سازی ${w.name}`}
                          onClick={() => onUpdateWidget({ ...w, enabled: !w.enabled, updatedAt: new Date().toISOString() })}
                          className={`relative w-10 h-5.5 rounded-full transition-colors shrink-0 ${
                            w.enabled ? 'bg-[#B5F23D]' : 'bg-[#232B36]'
                          }`}
                        >
                          <span
                            className={`block w-4 h-4 rounded-full bg-[#0B0D10] transition-transform ${
                              w.enabled ? '-translate-x-5' : '-translate-x-1'
                            }`}
                            style={{ marginTop: 3 }}
                          />
                        </button>
                      </div>

                      {isConfirmDelete ? (
                        <div className="rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/40 p-2.5 space-y-2">
                          <div className="text-[12.5px] font-bold text-[#FF5C5C]">{FA.gallery.deleteConfirmTitle}</div>
                          <div className="text-[11.5px] text-[#9AA7B4]">{FA.gallery.deleteConfirmDesc}</div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                onDeleteWidget(w.id);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#FF5C5C] text-[#0B0D10] text-[12px] font-bold"
                            >
                              بله، حذف شود
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-3 py-1.5 rounded-lg bg-[#171D26] text-[#F2F5F7] text-[12px]"
                            >
                              انصراف
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 pt-1 relative">
                          <button
                            type="button"
                            onClick={() => onOpenEditor(w.id)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#B5F23D] hover:bg-[#C4F661] text-[#0B0D10] text-[12.5px] font-extrabold min-h-[40px]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            {FA.gallery.editBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyWidgetUrl(w)}
                            aria-label={`کپی لینک ${w.name}`}
                            className="inline-flex items-center gap-1 py-2 px-3 rounded-xl bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] font-semibold text-[#F2F5F7] min-h-[40px]"
                          >
                            {copiedId === w.id ? <Check className="w-3.5 h-3.5 text-[#3DDC84]" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedId === w.id ? FA.gallery.copiedBtn : FA.gallery.copyLinkBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => simulatorBus.triggerTestForWidgetType(w.type)}
                            aria-label={`تست ${w.name}`}
                            className="inline-flex items-center gap-1 py-2 px-2.5 rounded-xl bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] font-semibold text-[#B5F23D] min-h-[40px]"
                          >
                            <Play className="w-3.5 h-3.5" />
                            {FA.gallery.testBtn}
                          </button>

                          <div className="relative">
                            <button
                              type="button"
                              aria-label={`منوی بیشتر ${w.name}`}
                              onClick={() => setOpenMenuId(openMenuId === w.id ? null : w.id)}
                              className="p-2 rounded-xl bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[#9AA7B4] min-h-[40px]"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>

                            {openMenuId === w.id && (
                              <div className="absolute left-0 bottom-12 z-30 w-52 rounded-xl border border-[#232B36] bg-[#171D26] shadow-2xl p-1.5 space-y-0.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onDuplicateWidget(w);
                                  }}
                                  className="w-full text-right px-3 py-2 rounded-lg text-[12.5px] text-[#F2F5F7] hover:bg-[#232B36]"
                                >
                                  {FA.gallery.duplicateBtn}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setRenamingId(w.id);
                                    setRenameDraft(w.name);
                                  }}
                                  className="w-full text-right px-3 py-2 rounded-lg text-[12.5px] text-[#F2F5F7] hover:bg-[#232B36]"
                                >
                                  {FA.gallery.renameBtn}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    downloadJsonFile(buildExportFilename(w), { ...w, token: '' });
                                  }}
                                  className="w-full text-right px-3 py-2 rounded-lg text-[12.5px] text-[#F2F5F7] hover:bg-[#232B36] flex items-center gap-1.5"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  {FA.gallery.exportBtn}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setConfirmDeleteId(w.id);
                                  }}
                                  className="w-full text-right px-3 py-2 rounded-lg text-[12.5px] text-[#FF5C5C] hover:bg-[#FF5C5C]/10 flex items-center gap-1.5"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  {FA.gallery.deleteBtn}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 2: All 29 Widget Types Catalog */}
        <section className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[20px] font-extrabold text-[#F2F5F7]">{FA.gallery.allWidgets}</h2>
            <span className="text-[12.5px] text-[#9AA7B4] tabular-nums">
              {formatFaNumber(filteredCatalog.length)} نوع ویجت
            </span>
          </div>

          {filteredCatalog.length === 0 ? (
            <div className="rounded-2xl border border-[#232B36] bg-[#12161C] p-10 text-center space-y-3">
              <div className="text-[15px] font-bold text-[#F2F5F7]">{FA.gallery.noResultsTitle}</div>
              <div className="text-[13px] text-[#9AA7B4]">{FA.gallery.noResultsDesc}</div>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('all');
                  setFilterMineOnly(false);
                }}
                className="px-4 py-2 rounded-xl bg-[#B5F23D] text-[#0B0D10] text-[13px] font-bold"
              >
                {FA.nav.clearSearch}
              </button>
            </div>
          ) : (
            <div
              className="grid gap-5"
              style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}
            >
              {filteredCatalog.map((item) => {
                const count = myCountByType[item.type] ?? 0;
                const sampleCfg = sampleConfigsMap.get(item.type)!;

                return (
                  <article
                    key={item.type}
                    onMouseEnter={() => {
                      if (hoveredType !== item.type) {
                        setHoveredType(item.type);
                        if (item.type === 'alerts' || item.type === 'emote-combo') {
                          simulatorBus.triggerTestForWidgetType(item.type);
                        }
                      }
                    }}
                    onMouseLeave={() => setHoveredType(null)}
                    className={`rounded-2xl border border-[#232B36] bg-[#12161C] hover:border-[#B5F23D]/60 transition-all duration-200 hover:-translate-y-0.5 flex flex-col overflow-hidden ${
                      item.featured ? 'md:col-span-2' : ''
                    }`}
                  >
                    {/* Live Mini Preview */}
                    <div
                      className={`relative bg-checkerboard border-b border-[#232B36] flex items-center justify-center p-3 overflow-hidden ${
                        item.featured ? 'h-52' : 'h-44'
                      }`}
                    >
                      <div
                        className={`pointer-events-none origin-center transition-transform duration-300 ${
                          item.featured ? 'scale-[0.56]' : 'scale-[0.46]'
                        }`}
                      >
                        <WidgetRenderer
                          config={sampleCfg}
                          eventSource={simulatorBus}
                          isPreview
                          allowSound={false}
                        />
                      </div>
                    </div>

                    {/* Card Details */}
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="text-[16px] font-extrabold text-[#F2F5F7]">{item.nameFa}</h3>
                          <span className="text-[11.5px] font-mono-code text-[#66727F] shrink-0">
                            {item.nameEn}
                          </span>
                        </div>
                        <p className="text-[13px] text-[#9AA7B4] leading-relaxed">{item.descriptionFa}</p>
                        <div className="flex items-center gap-2 text-[12px] text-[#66727F] pt-0.5">
                          <span>{FA.categories[item.category]}</span>
                          {count > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#B5F23D] font-bold">
                                {FA.gallery.instancesCount(formatFaNumber(count))}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPresetModalItem(item)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#B5F23D] hover:bg-[#C4F661] text-[#0B0D10] text-[13px] font-extrabold transition-transform active:translate-y-px min-h-[42px]"
                        >
                          <Plus className="w-4 h-4" />
                          {FA.gallery.createBtn}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Preset Picker Modal */}
      {presetModalItem && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="preset-modal-title"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-[#232B36] bg-[#12161C] p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="preset-modal-title" className="text-[18px] font-extrabold text-[#F2F5F7]">
                  {FA.gallery.presetTitle} — {presetModalItem.nameFa}
                </h3>
                <p className="text-[13px] text-[#9AA7B4] mt-0.5">{FA.gallery.presetSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setPresetModalItem(null)}
                aria-label="بستن انتخاب قالب"
                className="p-2 rounded-lg text-[#9AA7B4] hover:text-[#F2F5F7] hover:bg-[#171D26]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {presetModalItem.presets.map((preset) => {
                const previewCfg = createWidgetConfig({
                  type: presetModalItem.type,
                  name: preset.nameFa,
                  skin: preset.skin,
                  position: { ...presetModalItem.defaultPosition, ...(preset.position ?? {}) },
                  designOverrides: preset.designOverrides,
                  settingsOverrides: preset.settingsOverrides as never,
                });
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleCreateFromPreset(presetModalItem, preset)}
                    className="text-right rounded-xl border border-[#232B36] bg-[#0B0D10] hover:border-[#B5F23D] transition-all overflow-hidden flex flex-col"
                  >
                    <div className="h-28 w-full bg-checkerboard border-b border-[#232B36] flex items-center justify-center p-2 overflow-hidden">
                      <div className="pointer-events-none scale-[0.52] origin-center">
                        <WidgetRenderer config={previewCfg} isPreview allowSound={false} />
                      </div>
                    </div>
                    <div className="p-3 space-y-0.5">
                      <div className="text-[14px] font-extrabold text-[#F2F5F7]">{preset.nameFa}</div>
                      <div className="text-[12px] text-[#9AA7B4]">{preset.descriptionFa}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#232B36]">
              <button
                type="button"
                onClick={() => handleCreateFromPreset(presetModalItem)}
                className="px-4 py-2 rounded-xl border border-[#232B36] bg-[#171D26] hover:bg-[#232B36] text-[13px] font-bold text-[#F2F5F7]"
              >
                {FA.gallery.startFromScratch}
              </button>
              <button
                type="button"
                onClick={() => setPresetModalItem(null)}
                className="px-4 py-2 text-[13px] text-[#9AA7B4] hover:text-[#F2F5F7]"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import JSON Modal */}
      {importModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="وارد کردن تنظیمات JSON"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#232B36] bg-[#12161C] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[17px] font-extrabold text-[#F2F5F7]">{FA.gallery.importBtn}</h3>
              <button
                type="button"
                onClick={() => {
                  setImportModalOpen(false);
                  setImportErrors([]);
                }}
                aria-label="بستن"
                className="p-2 rounded-lg text-[#9AA7B4] hover:text-[#F2F5F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              ref={importFileRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                file.text().then((txt) => {
                  setImportJsonText(txt);
                  handleImportSubmit(txt);
                });
              }}
            />

            <button
              type="button"
              onClick={() => importFileRef.current?.click()}
              className="w-full py-2.5 px-4 rounded-xl border border-dashed border-[#323D4D] hover:border-[#B5F23D] bg-[#0B0D10] text-[13px] font-semibold text-[#F2F5F7] flex items-center justify-center gap-2"
            >
              <Upload className="w-4 h-4 text-[#B5F23D]" />
              انتخاب فایل JSON از سیستم
            </button>

            <textarea
              dir="ltr"
              rows={6}
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              placeholder='{"schemaVersion": 1, "type": "alerts", ...}'
              className="w-full rounded-xl bg-[#0B0D10] border border-[#232B36] focus:border-[#B5F23D] focus:outline-none p-3 text-[12px] font-mono-code text-[#F2F5F7]"
            />

            {importErrors.length > 0 && (
              <div className="rounded-xl border border-[#FF5C5C]/60 bg-[#FF5C5C]/10 p-3 space-y-1 text-[12px] text-[#FF5C5C]">
                {importErrors.map((er, i) => (
                  <div key={i}>
                    <span className="font-mono-code font-bold">{er.field}:</span> {er.messageFa}
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="px-4 py-2 rounded-xl text-[13px] text-[#9AA7B4]"
              >
                انصراف
              </button>
              <button
                type="button"
                disabled={!importJsonText.trim()}
                onClick={() => handleImportSubmit(importJsonText)}
                className="px-4 py-2 rounded-xl bg-[#B5F23D] text-[#0B0D10] text-[13px] font-extrabold disabled:opacity-40"
              >
                وارد کردن ویجت
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
