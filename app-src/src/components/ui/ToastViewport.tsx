import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Info, AlertCircle, X } from 'lucide-react';
import { usePatogh } from '../../context/PatoghContext';

export function ToastViewport() {
  const { toasts, dismissToast } = usePatogh();

  return (
    <div
      className="fixed bottom-20 md:bottom-5 left-4 z-[200] flex flex-col gap-2 max-w-xs w-[calc(100%-2rem)] pointer-events-none"
      aria-live="polite"
      aria-atomic="true"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const Icon =
            toast.kind === 'success'
              ? CheckCircle2
              : toast.kind === 'error'
              ? AlertCircle
              : Info;
          const iconTone =
            toast.kind === 'success'
              ? 'text-[var(--success)] dark:text-[var(--success)]'
              : toast.kind === 'error'
              ? 'text-[var(--danger)]'
              : 'text-[var(--accent-ink)]';

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className="pointer-events-auto glass-card !bg-[color-mix(in_srgb,var(--bg-elevated)_92%,transparent)] !backdrop-blur-2xl rounded-2xl break-words px-3.5 py-2.5 shadow-xl flex items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${iconTone}`} aria-hidden="true" />
                <span className="text-xs font-medium text-[var(--text-primary)] leading-5">
                  {toast.title}
                </span>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="بستن اعلان"
                className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
