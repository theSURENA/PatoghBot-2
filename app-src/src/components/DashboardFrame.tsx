import type { ReactNode } from 'react';
import { LayoutShell } from './LayoutShell';
import { MiniPlayer, SongPlayer } from './MiniPlayer';

// Player lifetime remains the entire authenticated dashboard, including
// page changes. Public routes and standalone OBS sources never load it.
export default function DashboardFrame({children}:{children:ReactNode}) {
  return <SongPlayer><MiniPlayer/><LayoutShell>{children}</LayoutShell></SongPlayer>;
}
