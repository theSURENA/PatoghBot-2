import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';
import './control.css';
import './ui-system.css';
import './jade-snow.css';
import './pages/assistant/style.css';
import './obsidian.css';
import './workspace.css';
import './pages/dock.css';
import './pages/songs.css';
import './components/action-chain/redeem-stage.css';
import '../../public/js/redeem-render.js';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
  </StrictMode>
);
import './pages/studio-panels.css';
