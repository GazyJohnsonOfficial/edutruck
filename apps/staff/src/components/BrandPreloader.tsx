import React from 'react';

export const BrandPreloader: React.FC<{ label?: string }> = ({
  label = 'Preparing your workspace…',
}) => (
  <div className="min-h-screen w-full bg-[#f8fafc] flex flex-col items-center justify-center p-6 select-none">
    <style>{`
      @keyframes edutrackBar {
        0% { transform: translateX(-110%); }
        100% { transform: translateX(260%); }
      }
    `}</style>
    <div className="flex flex-col items-center gap-4">
      <div className="w-20 h-20 rounded-2xl bg-white border border-slate-200/90 shadow-[0_8px_24px_rgba(15,23,42,0.06)] flex items-center justify-center p-2.5 animate-pulse">
        <img src="/logo.png" alt="EduTrack" className="w-full h-full object-contain" />
      </div>
      <div className="flex flex-col items-center gap-2">
        <div className="text-[14px] font-bold text-slate-900 tracking-tight">EduTrack</div>
        <div className="w-36 h-1.5 rounded-full bg-slate-200 overflow-hidden">
          <div
            className="w-16 h-full rounded-full bg-gradient-to-r from-[#0d9488] to-[#1d4ed8]"
            style={{ animation: 'edutrackBar 1.15s ease-in-out infinite' }}
          />
        </div>
        <div className="text-[12px] text-slate-500">{label}</div>
      </div>
    </div>
  </div>
);
