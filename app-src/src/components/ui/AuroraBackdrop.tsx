import { motion } from 'motion/react';

export function AuroraBackdrop() {
  return (
    <div
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      aria-hidden="true"
    >
      {/* Warm night-lounge amber corner glow (top-right in RTL) */}
      <motion.div
        initial={{ opacity: 0.42, x: 0, y: 0, scale: 1 }}
        animate={{
          opacity: [0.38, 0.56, 0.38],
          x: [0, -24, 0],
          y: [0, 16, 0],
          scale: [1, 1.05, 1],
        }}
        transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -top-48 -right-32 w-[620px] h-[460px] rounded-full blur-[140px]"
        style={{
          background:
            'radial-gradient(circle at 45% 45%, rgba(245, 181, 68, 0.22), rgba(255, 201, 102, 0.06) 65%, transparent 100%)',
        }}
      />

      {/* Soft ambient plum-purple from opposite bottom-left corner */}
      <motion.div
        initial={{ opacity: 0.32, x: 0, y: 0 }}
        animate={{
          opacity: [0.28, 0.44, 0.28],
          x: [0, 22, 0],
          y: [0, -18, 0],
        }}
        transition={{ duration: 26, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute bottom-[-160px] -left-36 w-[580px] h-[460px] rounded-full blur-[150px]"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(139, 124, 246, 0.18), rgba(139, 124, 246, 0.04) 70%, transparent 100%)',
        }}
      />

      {/* Subtle architectural vignette */}
      <div
        className="absolute inset-0 opacity-30 dark:opacity-55"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 80% 55% at 50% 0%, rgba(255, 255, 255, 0.03), transparent 70%)',
        }}
      />
    </div>
  );
}
