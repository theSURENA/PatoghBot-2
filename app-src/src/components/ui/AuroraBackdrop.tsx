import React from 'react';

/**
 * Refined Obsidian-Plum ambient backdrop with subtle animated amber/lavender glow
 * that complements satin dark cards without washing out legibility.
 */
export function AuroraBackdrop() {
  return (
    <div
      className="studio-light fixed inset-0 pointer-events-none -z-10 overflow-hidden"
      aria-hidden="true"
    >
      <div className="studio-aurora-orb studio-aurora-orb--amber" />
      <div className="studio-aurora-orb studio-aurora-orb--violet" />
      <div className="studio-aurora-grid" />
    </div>
  );
}
