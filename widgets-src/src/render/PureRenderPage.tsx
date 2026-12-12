import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { WidgetConfig, WidgetType } from '../contract/types';
import { FA } from '../i18n/fa';
import { PollingWidgetEventSource, fetchRenderConfig } from '../store/api';
import { WidgetRenderer } from '../widgets/registry';

// OBS Browser Source page: /widget/<type>?token=<token>
// Public (no session in OBS), transparent background. Config comes from
// the token-authenticated render API and live events poll from the same
// tables the bot already writes — no simulator data ever reaches OBS.
export const PureRenderPage: React.FC<{
  type: WidgetType;
  token: string;
}> = ({ type, token }) => {
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1920,
    h: typeof window !== 'undefined' ? window.innerHeight : 1080,
  }));
  const [config, setConfig] = useState<WidgetConfig | null>(null);
  const [invalid, setInvalid] = useState(false);
  const versionRef = useRef(0);

  const eventSource = useMemo(() => new PollingWidgetEventSource(type, token), [type, token]);

  useEffect(() => {
    document.documentElement.classList.add('pure-render-mode');
    document.body.classList.add('pure-render-mode');
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => {
      document.documentElement.classList.remove('pure-render-mode');
      document.body.classList.remove('pure-render-mode');
      window.removeEventListener('resize', onResize);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    const load = () => {
      fetchRenderConfig(type, token)
        .then((out) => {
          if (!alive) return;
          versionRef.current = out.config_version;
          eventSource.configVersion = out.config_version;
          setConfig(out.widget);
          setInvalid(false);
        })
        .catch(() => {
          if (alive) setInvalid(true);
        });
    };
    load();
    // Editor saves bump config_version; the poll notices and we refetch,
    // so design changes reach OBS without touching the Browser Source.
    eventSource.onConfigVersion = (version) => {
      if (version !== versionRef.current) load();
    };
    eventSource.onAuthError = () => {
      if (alive) setInvalid(true);
    };
    return () => {
      alive = false;
    };
  }, [type, token, eventSource]);

  if (invalid) {
    return (
      <div className="w-screen h-screen flex items-center justify-center p-6 bg-transparent" dir="rtl">
        <div className="rounded-2xl border border-[#FF5C5C]/50 bg-[#12161C]/90 px-6 py-4 text-center space-y-1">
          <div className="text-[16px] font-extrabold text-[#FF5C5C]">{FA.render.invalidLinkTitle}</div>
          <div className="text-[13px] text-[#9AA7B4]">{FA.render.invalidLinkDesc}</div>
        </div>
      </div>
    );
  }

  // A disabled widget renders nothing, but must keep its long-poll
  // alive: otherwise re-enabling it (or any editor save) would never
  // be noticed until the OBS source is manually refreshed.
  useEffect(() => {
    if (!config || config.enabled) return;
    return eventSource.subscribe(() => {});
  }, [config, eventSource]);

  if (!config) {
    return <div className="w-screen h-screen bg-transparent" />;
  }

  if (!config.enabled) {
    return <div className="w-screen h-screen bg-transparent" />;
  }

  const sceneW = config.scene.width || 1920;
  const sceneH = config.scene.height || 1080;
  const scaleFactor = Math.min(viewport.w / sceneW, viewport.h / sceneH);

  return (
    <div className="w-screen h-screen overflow-hidden relative flex items-center justify-center bg-transparent" dir="rtl">
      <div
        style={{
          width: sceneW,
          height: sceneH,
          transform: `scale(${scaleFactor})`,
          transformOrigin: 'center center',
          position: 'relative',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: `${config.position.xPercent}%`,
            top: `${config.position.yPercent}%`,
            transform: `translate(-50%, -50%) scale(${config.position.scale})`,
            transformOrigin: 'center center',
          }}
        >
          <WidgetRenderer config={config} eventSource={eventSource} isPreview={false} allowSound />
        </div>
      </div>
    </div>
  );
};
