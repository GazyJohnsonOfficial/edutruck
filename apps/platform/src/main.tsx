import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

function Shell() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 p-4">
      <div className="w-full max-w-sm rounded-lg border border-slate-700 bg-slate-800 p-6 text-center">
        <h1 className="text-xl font-semibold text-white">EduTrack Platform</h1>
        <p className="mt-2 text-sm text-slate-400">
          Platform administration — built in Phase 12.
        </p>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Shell />
  </StrictMode>,
);
