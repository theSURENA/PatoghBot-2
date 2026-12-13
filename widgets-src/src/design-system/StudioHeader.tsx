import React, { useState } from 'react';
import { Menu, Plus, Upload, X } from 'lucide-react';
import { PatoghLogo } from './Logo';
import { FA } from '../i18n/fa';

const NAV_ITEMS = [
  { href: '/', label: 'خانه' },
  { href: '/cockpit.html', label: 'کاکپیت زنده' },
  { href: '/dashboard.html', label: 'داشبورد' },
  { href: '#/widgets', label: 'ویجت‌ها', current: true },
  { href: '/connections.html', label: 'اتصال‌ها' },
  { href: '/pricing.html', label: 'قیمت‌ها' },
  { href: '/docs.html', label: 'راهنما' },
];

export const StudioHeader: React.FC<{
  onNewWidget: () => void;
  onImport: () => void;
}> = ({ onNewWidget, onImport }) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 pb-glass-head">
      <div className="max-w-[1400px] mx-auto px-4 md:px-6 min-h-[60px] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <a
            href="/"
            aria-label="PatoghBot"
            className="inline-flex items-center shrink-0 hover:opacity-90 transition-opacity"
          >
            <PatoghLogo size={34} showBeta />
          </a>

          <nav className="hidden lg:flex items-center gap-1" aria-label="بخش‌های سایت">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                aria-current={item.current ? 'page' : undefined}
                className={`px-2.5 py-1.5 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-colors ${
                  item.current
                    ? 'bg-[#B5F23D]/15 text-[#D9F99D] border border-[#B5F23D]/35 font-extrabold'
                    : 'text-[#9AA7B4] hover:text-[#F2F5F7] hover:bg-white/5 border border-transparent'
                }`}
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onImport}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-[12.5px] font-bold text-[#F2F5F7] whitespace-nowrap min-h-[38px]"
          >
            <Upload className="w-3.5 h-3.5 text-[#9AA7B4]" />
            {FA.gallery.importBtn}
          </button>

          <button
            type="button"
            onClick={onNewWidget}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#B5F23D] hover:bg-[#C4F661] text-[#0B0D10] text-[13px] font-extrabold transition-transform active:translate-y-px whitespace-nowrap min-h-[38px]"
          >
            <Plus className="w-4 h-4" />
            {FA.nav.newWidget}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label="منوی سایت"
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-white/15 bg-white/5 text-[#F2F5F7]"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="منوی موبایل"
          className="lg:hidden border-t border-white/10 bg-[#0B0D10]/95 backdrop-blur-xl px-4 py-3 grid grid-cols-2 gap-1.5"
        >
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`px-3 py-2 rounded-lg text-[13px] font-semibold ${
                item.current
                  ? 'bg-[#B5F23D]/15 text-[#D9F99D] border border-[#B5F23D]/35 font-extrabold'
                  : 'text-[#9AA7B4] hover:text-[#F2F5F7] bg-white/[0.03]'
              }`}
            >
              {item.label}
            </a>
          ))}
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onImport();
            }}
            className="sm:hidden col-span-2 mt-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 bg-white/5 text-[12.5px] font-bold text-[#F2F5F7]"
          >
            <Upload className="w-3.5 h-3.5 text-[#9AA7B4]" />
            {FA.gallery.importBtn}
          </button>
        </nav>
      )}
    </header>
  );
};
