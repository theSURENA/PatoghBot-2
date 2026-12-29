
interface LivePulseProps {
  active?: boolean;
  label?: string;
}

// Two CSS circles replace the animation engine previously loaded just for
// this dot. CSS runs on the compositor and stops for reduced motion.
export function LivePulse({ active = true, label = 'زنده' }: LivePulseProps) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0">
      {active ? (
        <span className="pb-live-pulse" aria-hidden="true"><i/><b/></span>
      ) : (
        <span className="w-2.5 h-2.5 rounded-full bg-[var(--text-muted)] inline-block mx-1" aria-hidden="true" />
      )}
      <span>{label}</span>
    </span>
  );
}
