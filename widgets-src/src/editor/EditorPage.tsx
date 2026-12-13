import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  HelpCircle,
  Maximize2,
  Play,
  Redo2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Square,
  Undo2,
  Eye,
  EyeOff,
  X,
} from 'lucide-react';
import { getCatalogItem } from '../contract/catalog';
import { createWidgetConfig } from '../contract/defaults';
import type { ChannelPointReward, WidgetConfig } from '../contract/types';
import { PatoghLogo } from '../design-system/Logo';
import { FA } from '../i18n/fa';
import { simulatorBus } from '../simulator/event-bus';
import { isMaskedToken, renderUrlOf } from '../store/api';
import { formatFaNumber } from '../utils/format';
import { WidgetRenderer } from '../widgets/registry';
import { ChannelPointsBuilder } from './ChannelPointsBuilder';
import { WidgetSettingsForm, type EditorTabId } from './WidgetSettingsForm';

type CanvasBg = 'checker' | 'game' | 'dark' | 'light' | 'webcam';
type ScenePreset = '1920x1080' | '1280x720' | '1080x1920' | 'custom';

export const EditorPage: React.FC<{
  widget: WidgetConfig;
  rewards: ChannelPointReward[];
  onChangeWidget: (next: WidgetConfig) => void;
  onChangeRewards: (next: ChannelPointReward[]) => void;
  onBack: () => void;
  onRotateToken?: (id: string) => Promise<WidgetConfig | null>;
  onTestEvent?: (id: string) => Promise<void>;
}> = ({ widget, rewards, onChangeWidget, onChangeRewards, onBack, onRotateToken, onTestEvent }) => {
  const [activeTab, setActiveTab] = useState<EditorTabId>('content');
  const [channelPointsMode, setChannelPointsMode] = useState(false);

  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [history, setHistory] = useState<WidgetConfig[]>([widget]);
  const [historyIdx, setHistoryIdx] = useState(0);

  const [canvasBg, setCanvasBg] = useState<CanvasBg>('checker');
  const [safeArea, setSafeArea] = useState(true);
  const [fitFrame, setFitFrame] = useState(true);
  const [zoomPct, setZoomPct] = useState(45);

  const [demoRunning, setDemoRunning] = useState(() => simulatorBus.getDemoState().running);
  const [showToken, setShowToken] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [obsGuideOpen, setObsGuideOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(widget.name);

  // Drag & snap state
  const stageRef = useRef<HTMLDivElement | null>(null);
  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [scaling, setScaling] = useState(false);
  const [snapGuides, setSnapGuides] = useState<{ x?: number; y?: number }>({});

  const catalogItem = getCatalogItem(widget.type);

  useEffect(() => {
    setNameDraft(widget.name);
  }, [widget.name]);

  useEffect(() => {
    return simulatorBus.subscribeDemoState((s) => setDemoRunning(s.running));
  }, []);

  // Auto fit zoom when container resizes or scene dimensions change
  useEffect(() => {
    if (!fitFrame || !stageWrapRef.current) return;
    const computeFit = () => {
      const wrap = stageWrapRef.current;
      if (!wrap) return;
      const availW = Math.max(220, wrap.clientWidth - 24);
      const availH = Math.max(140, wrap.clientHeight - 24);
      const fit = Math.min(availW / widget.scene.width, availH / widget.scene.height);
      setZoomPct(Math.max(12, Math.min(200, Math.floor(fit * 100))));
    };
    computeFit();
    const ro = new ResizeObserver(computeFit);
    ro.observe(stageWrapRef.current);
    return () => ro.disconnect();
  }, [fitFrame, widget.scene.width, widget.scene.height]);

  const commitChange = useCallback(
    (next: WidgetConfig, recordHistory = true) => {
      const stamped: WidgetConfig = {
        ...next,
        updatedAt: new Date().toISOString(),
      };
      setSaveState('saving');
      onChangeWidget(stamped);
      if (recordHistory) {
        setHistory((prev) => {
          const sliced = prev.slice(0, historyIdx + 1);
          const pushed = [...sliced, stamped].slice(-50);
          setHistoryIdx(pushed.length - 1);
          return pushed;
        });
      }
      window.setTimeout(() => setSaveState('saved'), 220);
    },
    [historyIdx, onChangeWidget]
  );

  const canUndo = historyIdx > 0;
  const canRedo = historyIdx < history.length - 1;

  const undo = useCallback(() => {
    if (!canUndo) return;
    const nextIdx = historyIdx - 1;
    setHistoryIdx(nextIdx);
    onChangeWidget(history[nextIdx]);
  }, [canUndo, history, historyIdx, onChangeWidget]);

  const redo = useCallback(() => {
    if (!canRedo) return;
    const nextIdx = historyIdx + 1;
    setHistoryIdx(nextIdx);
    onChangeWidget(history[nextIdx]);
  }, [canRedo, history, historyIdx, onChangeWidget]);

  // Keyboard shortcuts (Ctrl+S, Ctrl+Z/Y, T test, Esc, Arrow keys nudge)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        setSaveState('saved');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (isInput) return;
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        if (isInput) return;
        e.preventDefault();
        redo();
        return;
      }
      if (e.key === 'Escape') {
        setShortcutsOpen(false);
        setConfirmRegen(false);
        return;
      }
      if (isInput) return;

      if (e.key.toLowerCase() === 't') {
        e.preventDefault();
        simulatorBus.triggerTestForWidgetType(widget.type);
        return;
      }

      const stepPct = e.shiftKey ? 1 : 0.25;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        let dx = 0;
        let dy = 0;
        if (e.key === 'ArrowLeft') dx = -stepPct;
        if (e.key === 'ArrowRight') dx = stepPct;
        if (e.key === 'ArrowUp') dy = -stepPct;
        if (e.key === 'ArrowDown') dy = stepPct;
        commitChange({
          ...widget,
          position: {
            ...widget.position,
            xPercent: Math.max(0, Math.min(100, Number((widget.position.xPercent + dx).toFixed(2)))),
            yPercent: Math.max(0, Math.min(100, Number((widget.position.yPercent + dy).toFixed(2)))),
          },
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [widget, undo, redo, commitChange]);

  const masked = isMaskedToken(widget);
  const browserSourcePath = `/widget/${widget.type}?token=${masked ? '' : widget.token}`;
  const fullRenderUrl = masked ? '' : renderUrlOf(widget);
  const maskedDisplayUrl = `/widget/${widget.type}?token=${'•'.repeat(16)}${widget.token.slice(-4)}`;

  const handleCopyUrl = async () => {
    if (masked) {
      if (!onRotateToken) return;
      const rotated = await onRotateToken(widget.id);
      if (!rotated) return;
      navigator.clipboard?.writeText(renderUrlOf(rotated)).catch(() => {});
    } else {
      navigator.clipboard?.writeText(fullRenderUrl).catch(() => {});
    }
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1800);
  };

  const handleOpenNewTab = () => {
    // Use anchor click or navigate via hash in SPA; avoid window.open if restricted, fallback cleanly
    const a = document.createElement('a');
    a.href = browserSourcePath;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const scenePreset: ScenePreset =
    widget.scene.width === 1920 && widget.scene.height === 1080
      ? '1920x1080'
      : widget.scene.width === 1280 && widget.scene.height === 720
        ? '1280x720'
        : widget.scene.width === 1080 && widget.scene.height === 1920
          ? '1080x1920'
          : 'custom';

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (dragging) {
      let xPct = ((e.clientX - rect.left) / rect.width) * 100;
      let yPct = ((e.clientY - rect.top) / rect.height) * 100;
      xPct = Math.max(2, Math.min(98, xPct));
      yPct = Math.max(2, Math.min(98, yPct));

      const guides: { x?: number; y?: number } = {};
      if (Math.abs(xPct - 50) < 2) {
        xPct = 50;
        guides.x = 50;
      } else if (Math.abs(xPct - 10) < 1.8) {
        xPct = 10;
        guides.x = 10;
      } else if (Math.abs(xPct - 90) < 1.8) {
        xPct = 90;
        guides.x = 90;
      }

      if (Math.abs(yPct - 50) < 2) {
        yPct = 50;
        guides.y = 50;
      } else if (Math.abs(yPct - 10) < 1.8) {
        yPct = 10;
        guides.y = 10;
      } else if (Math.abs(yPct - 90) < 1.8) {
        yPct = 90;
        guides.y = 90;
      }

      setSnapGuides(guides);
      onChangeWidget({
        ...widget,
        position: {
          ...widget.position,
          xPercent: Math.round(xPct * 10) / 10,
          yPercent: Math.round(yPct * 10) / 10,
        },
      });
    } else if (scaling) {
      const centerX = rect.left + (widget.position.xPercent / 100) * rect.width;
      const centerY = rect.top + (widget.position.yPercent / 100) * rect.height;
      const dist = Math.hypot(e.clientX - centerX, e.clientY - centerY);
      const nextScale = Math.max(0.5, Math.min(2, Number((dist / 120).toFixed(2))));
      onChangeWidget({
        ...widget,
        position: { ...widget.position, scale: nextScale },
      });
    }
  };

  const handlePointerUp = () => {
    if (dragging || scaling) {
      setDragging(false);
      setScaling(false);
      setSnapGuides({});
      commitChange(widget, true);
    }
  };

  const renderStageBackdrop = () => {
    switch (canvasBg) {
      case 'checker':
        return <div className="absolute inset-0 bg-checkerboard" />;
      case 'dark':
        return <div className="absolute inset-0 bg-[#0B0D10]" />;
      case 'light':
        return <div className="absolute inset-0 bg-[#E6ECF2]" />;
      case 'game':
        return (
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 30% 25%, #1E3226 0%, #0D141C 55%, #090B0E 100%)',
            }}
          >
            {/* Abstract game HUD silhouette */}
            <svg className="w-full h-full opacity-25" viewBox="0 0 1920 1080" preserveAspectRatio="none" aria-hidden="true">
              <rect x="60" y="920" width="420" height="44" rx="8" fill="#3DDC84" />
              <rect x="60" y="980" width="280" height="22" rx="6" fill="#4CC3FF" />
              <circle cx="1760" cy="180" r="95" stroke="#B5F23D" strokeWidth="6" fill="none" />
              <path d="M960 510V570M930 540H990" stroke="#F2F5F7" strokeWidth="4" />
            </svg>
          </div>
        );
      case 'webcam':
        return (
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{
              background: 'linear-gradient(145deg, #1A212C 0%, #10141B 100%)',
            }}
          >
            <svg className="w-2/3 h-2/3 opacity-20" viewBox="0 0 400 300" aria-hidden="true">
              <circle cx="200" cy="110" r="48" fill="#9AA7B4" />
              <path d="M105 280C105 215 147 175 200 175C253 175 295 215 295 280Z" fill="#9AA7B4" />
            </svg>
          </div>
        );
    }
  };

  const scaleFactor = zoomPct / 100;

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0B0D10] text-[#F2F5F7] lg:overflow-hidden">
      {/* Top Bar (56px) */}
      <header className="h-14 shrink-0 pb-glass-head px-3 md:px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <a
            href="/"
            aria-label="PatoghBot"
            className="hidden sm:inline-flex items-center shrink-0 pl-2 border-l border-white/10"
          >
            <PatoghLogo size={26} compact showBeta />
          </a>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-[12.5px] font-bold text-[#F2F5F7] shrink-0 min-h-[38px]"
          >
            <ArrowRight className="w-4 h-4" />
            <span className="hidden sm:inline">{FA.nav.backToGallery}</span>
          </button>

          {editingName ? (
            <input
              type="text"
              value={nameDraft}
              autoFocus
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => {
                setEditingName(false);
                if (nameDraft.trim() && nameDraft.trim() !== widget.name) {
                  commitChange({ ...widget, name: nameDraft.trim() });
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setEditingName(false);
                  if (nameDraft.trim()) commitChange({ ...widget, name: nameDraft.trim() });
                }
              }}
              className="rounded-lg bg-[#0B0D10] border border-[#B5F23D] px-2.5 py-1 text-[14px] font-bold text-[#F2F5F7] w-44"
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditingName(true)}
              title="کلیک برای تغییر نام"
              className="text-[14px] font-extrabold text-[#F2F5F7] hover:text-[#B5F23D] truncate max-w-[160px] md:max-w-[240px]"
            >
              {widget.name}
            </button>
          )}

          <span className="hidden lg:inline-flex items-center gap-1 text-[12px] text-[#9AA7B4] shrink-0">
            <span aria-hidden="true">·</span>
            <span>{catalogItem.nameFa}</span>
          </span>

          <span className="hidden sm:inline-flex items-center gap-1 text-[12px] shrink-0 mr-1">
            {saveState === 'saving' ? (
              <span className="text-[#FFC24B]">{FA.editor.saving}</span>
            ) : (
              <span className="text-[#3DDC84] inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                {FA.editor.saved}
              </span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden md:flex items-center gap-1">
            <button
              type="button"
              disabled={!canUndo}
              onClick={undo}
              aria-label={FA.editor.undo}
              title="برگرداندن (Ctrl+Z)"
              className="p-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[#F2F5F7] disabled:opacity-35"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={redo}
              aria-label={FA.editor.redo}
              title="انجام دوباره (Ctrl+Shift+Z)"
              className="p-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[#F2F5F7] disabled:opacity-35"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              aria-label={FA.editor.shortcutsTitle}
              className="p-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[#9AA7B4] hover:text-[#F2F5F7]"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setChannelPointsMode((m) => !m)}
            className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12.5px] font-bold min-h-[38px] transition-colors ${
              channelPointsMode
                ? 'bg-[#B5F23D] text-[#0B0D10] border-[#B5F23D]'
                : 'bg-[#171D26] text-[#F2F5F7] border-[#232B36] hover:border-[#B5F23D]/60'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {channelPointsMode ? 'بازگشت به تنظیمات ویجت' : FA.editor.tabs.channelPoints}
          </button>

          <button
            type="button"
            onClick={() => simulatorBus.triggerTestForWidgetType(widget.type)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#B5F23D] hover:bg-[#C4F661] text-[#0B0D10] text-[12.5px] font-extrabold min-h-[38px]"
          >
            <Play className="w-3.5 h-3.5" />
            {FA.editor.playTest}
          </button>

          <button
            type="button"
            onClick={handleCopyUrl}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12.5px] font-bold text-[#F2F5F7] min-h-[38px]"
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5 text-[#3DDC84]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedUrl ? FA.gallery.copiedBtn : FA.gallery.copyLinkBtn}
          </button>

          <button
            type="button"
            onClick={handleOpenNewTab}
            aria-label={FA.nav.openNewTab}
            title={FA.nav.openNewTab}
            className="p-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[#F2F5F7] min-h-[38px]"
          >
            <ExternalLink className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Body */}
      {channelPointsMode ? (
        <div className="flex-1 overflow-y-auto p-4 pb-24 bg-[#0B0D10]">
          <ChannelPointsBuilder
            rewards={rewards}
            onChangeRewards={onChangeRewards}
            onBack={() => setChannelPointsMode(false)}
          />
        </div>
      ) : (
        <div className="flex-1 flex flex-col lg:flex-row lg:overflow-hidden">
          {/* Right (RTL Start): Settings Panel (390px on desktop, scrollable below sticky canvas on mobile) */}
          <aside className="order-2 lg:order-1 w-full lg:w-[390px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#232B36] bg-[#12161C] flex flex-col lg:overflow-hidden pb-24 lg:pb-0">
            <WidgetSettingsForm
              config={widget}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              onChange={(next) => commitChange(next, true)}
              onImportConfig={(imported) => commitChange(imported, true)}
              onOpenChannelPoints={() => setChannelPointsMode(true)}
              onResetDefaults={() => {
                const fresh = createWidgetConfig({
                  type: widget.type,
                  name: widget.name,
                  position: catalogItem.defaultPosition,
                });
                commitChange({ ...fresh, id: widget.id, token: widget.token }, true);
              }}
            />
          </aside>

          {/* Left/Center: Stage + Browser Source Card */}
          <section className="order-1 lg:order-2 lg:flex-1 flex flex-col min-w-0 lg:overflow-hidden">
            {/* Canvas toolbar */}
            <div className="px-3 py-2 border-b border-[#232B36] bg-[#12161C]/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
              {/* Backgrounds */}
              <div className="flex items-center gap-1 overflow-x-auto">
                {(Object.keys(FA.editor.backgrounds) as CanvasBg[]).map((bgKey) => (
                  <button
                    key={bgKey}
                    type="button"
                    onClick={() => setCanvasBg(bgKey)}
                    className={`px-2.5 py-1 rounded-md text-[12px] font-semibold whitespace-nowrap transition-colors ${
                      canvasBg === bgKey
                        ? 'bg-[#B5F23D] text-[#0B0D10]'
                        : 'bg-[#171D26] text-[#9AA7B4] hover:text-[#F2F5F7]'
                    }`}
                  >
                    {FA.editor.backgrounds[bgKey]}
                  </button>
                ))}
              </div>

              {/* Scene size + zoom + safe area */}
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={scenePreset}
                  aria-label="اندازه صحنه"
                  onChange={(e) => {
                    const v = e.target.value as ScenePreset;
                    if (v === '1920x1080') commitChange({ ...widget, scene: { width: 1920, height: 1080 } });
                    else if (v === '1280x720') commitChange({ ...widget, scene: { width: 1280, height: 720 } });
                    else if (v === '1080x1920') commitChange({ ...widget, scene: { width: 1080, height: 1920 } });
                  }}
                  className="rounded-lg bg-[#0B0D10] border border-[#232B36] px-2 py-1 text-[12px] text-[#F2F5F7]"
                >
                  <option value="1920x1080">{FA.editor.sceneSizes.fhd}</option>
                  <option value="1280x720">{FA.editor.sceneSizes.hd}</option>
                  <option value="1080x1920">{FA.editor.sceneSizes.vertical}</option>
                  <option value="custom">{FA.editor.sceneSizes.custom}</option>
                </select>

                <div className="hidden sm:flex items-center gap-1">
                  <input
                    type="number"
                    dir="ltr"
                    min={320}
                    max={3840}
                    value={widget.scene.width}
                    aria-label="عرض صحنه"
                    onChange={(e) =>
                      commitChange({
                        ...widget,
                        scene: { ...widget.scene, width: Math.max(320, Number(e.target.value) || 1920) },
                      })
                    }
                    className="w-16 rounded bg-[#0B0D10] border border-[#232B36] px-1.5 py-1 text-[11.5px] tabular-nums text-center"
                  />
                  <span className="text-[#66727F]">×</span>
                  <input
                    type="number"
                    dir="ltr"
                    min={240}
                    max={3840}
                    value={widget.scene.height}
                    aria-label="ارتفاع صحنه"
                    onChange={(e) =>
                      commitChange({
                        ...widget,
                        scene: { ...widget.scene, height: Math.max(240, Number(e.target.value) || 1080) },
                      })
                    }
                    className="w-16 rounded bg-[#0B0D10] border border-[#232B36] px-1.5 py-1 text-[11.5px] tabular-nums text-center"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setSafeArea((s) => !s)}
                  className={`px-2 py-1 rounded-md text-[11.5px] font-semibold border ${
                    safeArea
                      ? 'border-[#B5F23D]/50 text-[#B5F23D] bg-[#B5F23D]/10'
                      : 'border-[#232B36] text-[#9AA7B4]'
                  }`}
                >
                  {FA.editor.safeArea}
                </button>

                <button
                  type="button"
                  onClick={() => setFitFrame((f) => !f)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-semibold border ${
                    fitFrame
                      ? 'border-[#B5F23D]/50 text-[#B5F23D] bg-[#B5F23D]/10'
                      : 'border-[#232B36] text-[#9AA7B4]'
                  }`}
                >
                  <Maximize2 className="w-3 h-3" />
                  {FA.editor.fitFrame}
                </button>

                {!fitFrame && (
                  <div className="flex items-center gap-1">
                    <input
                      type="range"
                      min={25}
                      max={200}
                      value={zoomPct}
                      onChange={(e) => setZoomPct(Number(e.target.value))}
                      className="w-20 accent-[#B5F23D]"
                    />
                    <span className="text-[11.5px] tabular-nums text-[#9AA7B4]">{formatFaNumber(zoomPct)}٪</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => (demoRunning ? simulatorBus.stopAutoDemo() : simulatorBus.startAutoDemo())}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] font-bold ${
                    demoRunning ? 'bg-[#FF5C5C]/20 text-[#FF5C5C]' : 'bg-[#171D26] text-[#B5F23D]'
                  }`}
                >
                  {demoRunning ? <Square className="w-3 h-3" /> : <Sparkles className="w-3 h-3" />}
                  {demoRunning ? FA.editor.stopDemo : FA.editor.autoDemo}
                </button>
              </div>
            </div>

            {/* Interactive Canvas Area (sticky visible height on mobile, full flex on desktop) */}
            <div
              ref={stageWrapRef}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="sticky top-0 z-20 lg:static h-[220px] sm:h-[270px] lg:h-auto lg:flex-1 bg-workspace-dots relative overflow-auto flex items-center justify-center p-3 lg:p-4 select-none border-b border-[#232B36] lg:border-b-0"
            >
              <div
                style={{
                  width: widget.scene.width * scaleFactor,
                  height: widget.scene.height * scaleFactor,
                  position: 'relative',
                  flexShrink: 0,
                }}
                className="rounded-xl shadow-2xl border border-[#232B36] overflow-hidden"
              >
                <div
                  ref={stageRef}
                  style={{
                    width: widget.scene.width,
                    height: widget.scene.height,
                    transform: `scale(${scaleFactor})`,
                    transformOrigin: 'top right',
                    position: 'relative',
                  }}
                >
                  {renderStageBackdrop()}

                  {/* Safe Area 5% */}
                  {safeArea && (
                    <div
                      aria-hidden="true"
                      className="absolute pointer-events-none border border-dashed border-[#B5F23D]/35"
                      style={{ inset: '5%' }}
                    />
                  )}

                  {/* Snap Guides */}
                  {snapGuides.x !== undefined && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 w-0.5 bg-[#B5F23D] pointer-events-none z-20"
                      style={{ left: `${snapGuides.x}%` }}
                    />
                  )}
                  {snapGuides.y !== undefined && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 h-0.5 bg-[#B5F23D] pointer-events-none z-20"
                      style={{ top: `${snapGuides.y}%` }}
                    />
                  )}

                  {/* Scene dimensions badge */}
                  <div
                    dir="ltr"
                    className="absolute bottom-3 left-3 px-2.5 py-1 rounded bg-[#0B0D10]/75 text-[#9AA7B4] text-[18px] font-mono-code pointer-events-none"
                  >
                    {widget.scene.width} × {widget.scene.height}
                  </div>

                  {/* Draggable Widget Anchor */}
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setDragging(true);
                    }}
                    style={{
                      position: 'absolute',
                      left: `${widget.position.xPercent}%`,
                      top: `${widget.position.yPercent}%`,
                      transform: `translate(-50%, -50%) scale(${widget.position.scale})`,
                      transformOrigin: 'center center',
                      cursor: dragging ? 'grabbing' : 'grab',
                    }}
                    className="group z-10 ring-1 ring-transparent hover:ring-[#B5F23D]/70 rounded-xl p-1"
                  >
                    <WidgetRenderer
                      config={widget}
                      eventSource={simulatorBus}
                      isPreview
                      allowSound
                      onReplayEvent={(ev) => simulatorBus.replayEvent(ev)}
                    />
                    {/* Scale Handle */}
                    <button
                      type="button"
                      aria-label="تغییر اندازه ویجت"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setScaling(true);
                      }}
                      className="opacity-0 group-hover:opacity-100 absolute -bottom-2 -left-2 w-5 h-5 rounded-full bg-[#B5F23D] border-2 border-[#0B0D10] cursor-nwse-resize transition-opacity"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Browser Source URL Card */}
            <div className="shrink-0 border-t border-[#232B36] bg-[#12161C] p-3 lg:p-3.5 lg:pl-[430px] space-y-2">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[13px] font-extrabold text-[#F2F5F7]">
                    {FA.editor.browserSourceTitle}
                  </span>
                  <span className="text-[12px] text-[#9AA7B4] flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5 text-[#FFC24B] shrink-0" />
                    {FA.editor.tokenWarning}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setObsGuideOpen((o) => !o)}
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#B5F23D] hover:underline"
                >
                  <span>{FA.editor.obsGuideTitle}</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${obsGuideOpen ? 'rotate-180' : ''}`} />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  readOnly
                  dir="ltr"
                  aria-label={FA.editor.browserSourceTitle}
                  value={showToken && !masked ? fullRenderUrl : maskedDisplayUrl}
                  className="flex-1 min-w-[180px] rounded-lg bg-[#0B0D10] border border-[#232B36] px-3 py-2 text-[12.5px] font-mono-code text-[#9AA7B4]"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((s) => !s)}
                  aria-label={showToken ? FA.editor.hideToken : FA.editor.showToken}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] font-semibold text-[#F2F5F7]"
                >
                  {showToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {showToken ? FA.editor.hideToken : FA.editor.showToken}
                </button>
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#B5F23D] hover:bg-[#C4F661] text-[#0B0D10] text-[12.5px] font-extrabold"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedUrl ? FA.gallery.copiedBtn : FA.gallery.copyLinkBtn}
                </button>
                {onTestEvent && (
                  <button
                    type="button"
                    onClick={() => void onTestEvent(widget.id)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] font-semibold text-[#F2F5F7]"
                  >
                    <Play className="w-3.5 h-3.5" />
                    ارسال تست به OBS
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setConfirmRegen(true)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] font-semibold text-[#FFC24B]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {FA.editor.regenerateToken}
                </button>
              </div>

              {masked && (
                <div className="text-[12px] text-[#9AA7B4]">
                  توکن فقط هنگام ساخت یا چرخش نمایش داده می‌شود؛ برای گرفتن لینک کامل، «کپی لینک» توکن تازه می‌سازد و لینک قبلی OBS از کار می‌افتد.
                </div>
              )}

              {confirmRegen && (
                <div className="flex items-center justify-between gap-3 rounded-lg bg-[#FFC24B]/10 border border-[#FFC24B]/40 px-3 py-2 text-[12px]">
                  <span className="text-[#FFC24B] font-semibold">{FA.editor.tokenRegenWarning}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        void onRotateToken?.(widget.id);
                        setConfirmRegen(false);
                      }}
                      className="px-2.5 py-1 rounded bg-[#FFC24B] text-[#0B0D10] font-bold"
                    >
                      تأیید ساخت توکن
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRegen(false)}
                      className="px-2.5 py-1 rounded bg-[#171D26] text-[#F2F5F7]"
                    >
                      انصراف
                    </button>
                  </div>
                </div>
              )}

              {obsGuideOpen && (
                <div className="rounded-lg bg-[#0B0D10] border border-[#232B36] px-3 py-2 text-[12.5px] text-[#9AA7B4]">
                  {FA.editor.obsGuideBody}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Shortcuts Modal */}
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={FA.editor.shortcutsTitle}
        >
          <div className="w-full max-w-md rounded-2xl border border-[#232B36] bg-[#12161C] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-extrabold text-[#F2F5F7]">{FA.editor.shortcutsTitle}</h3>
              <button type="button" onClick={() => setShortcutsOpen(false)} aria-label="بستن">
                <X className="w-4 h-4 text-[#9AA7B4]" />
              </button>
            </div>
            <div className="space-y-2 text-[13px]">
              {[
                ['T', 'پخش رویداد تست برای ویجت فعلی'],
                ['Ctrl + Z', 'برگرداندن تغییر قبلی (Undo)'],
                ['Ctrl + Shift + Z', 'انجام دوباره تغییر (Redo)'],
                ['Ctrl + S', 'ذخیره فوری'],
                ['کلیدهای جهت‌دار', 'جابه‌جایی دقیق ویجت (با Shift سریع‌تر)'],
                ['Esc', 'بستن پنجره یا منوی باز'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between py-1.5 border-b border-[#232B36]/60">
                  <span className="text-[#9AA7B4]">{desc}</span>
                  <kbd dir="ltr" className="px-2 py-0.5 rounded bg-[#0B0D10] border border-[#232B36] font-mono-code text-[12px] text-[#B5F23D]">
                    {k}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
