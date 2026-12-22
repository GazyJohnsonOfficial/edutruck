import React, { useRef, useState } from 'react';
import { Camera, ImagePlus, RotateCcw, Trash2 } from 'lucide-react';
import { selfUpdateAccountMedia } from '@edutrack/api-client';
import { resizeImageToDataUrl } from '../lib/image-upload';

const DEFAULT_BANNER = 'linear-gradient(120deg, #1e3a5f 0%, #2b4c7e 55%, #0d9488 100%)';

const PRESET_BANNERS: Array<{ id: string; label: string; value: string }> = [
  { id: 'steel', label: 'Classic Navy & Teal', value: DEFAULT_BANNER },
  {
    id: 'obsidian',
    label: 'Obsidian Slate',
    value: 'linear-gradient(135deg, #0f172a 0%, #334155 100%)',
  },
  { id: 'amber', label: 'Warm Amber', value: 'linear-gradient(135deg, #78350f 0%, #b45309 100%)' },
  { id: 'cobalt', label: 'Ocean Blue', value: 'linear-gradient(135deg, #1e3a8a 0%, #0284c7 100%)' },
];

export const ProfileBannerEditor: React.FC<{
  schoolId: string;
  fullName: string;
  email: string;
  schoolName: string;
  roleLabel: string;
  avatarUrl: string;
  bannerUrl: string;
  accentButtonClass: string;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({
  schoolId,
  fullName,
  email,
  schoolName,
  roleLabel,
  avatarUrl,
  bannerUrl,
  accentButtonClass,
  onRefresh,
  onToast,
}) => {
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);

  const initials =
    fullName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || 'ET';

  const effectiveBanner = bannerUrl || DEFAULT_BANNER;
  const isCssGradient = effectiveBanner.startsWith('linear-gradient(');

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const dataUrl = await resizeImageToDataUrl(file, 320, 320, 0.85);
      await selfUpdateAccountMedia({ schoolId, avatarUrl: dataUrl });
      await onRefresh();
      onToast('Profile picture updated.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to upload profile picture', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleBannerUpload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const dataUrl = await resizeImageToDataUrl(file, 1280, 360, 0.84);
      await selfUpdateAccountMedia({ schoolId, bannerUrl: dataUrl });
      await onRefresh();
      onToast('Cover banner updated.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to upload banner', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
      {/* Default or Custom Cover Banner (always styled, never blank) */}
      <div
        className="relative h-36 sm:h-44 w-full border-b border-slate-200 flex items-start justify-between p-4 gap-2"
        style={
          isCssGradient
            ? { background: effectiveBanner }
            : {
                backgroundImage: `url(${effectiveBanner})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }
        }
      >
        <span className="px-2.5 py-1 rounded-lg bg-black/25 backdrop-blur-xs text-white text-[11px] font-medium">
          {bannerUrl ? 'Custom Banner' : 'Default EduTrack Banner'}
        </span>

        <div className="flex items-center gap-2">
          <input
            ref={bannerInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              void handleBannerUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => bannerInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/95 hover:bg-white text-slate-900 border border-slate-200 text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-50"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            <span>Change Banner</span>
          </button>
          {bannerUrl && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await selfUpdateAccountMedia({ schoolId, clearBanner: true });
                  await onRefresh();
                  onToast('Reset cover banner to default.');
                } catch (err) {
                  onToast(err instanceof Error ? err.message : 'Unable to reset banner', 'error');
                } finally {
                  setBusy(false);
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/95 hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Default</span>
            </button>
          )}
        </div>
      </div>

      {/* Avatar + Profile Controls Row */}
      <div className="px-5 pb-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-11 relative z-10">
          <div className="flex items-end gap-4 min-w-0">
            <div className="w-22 h-22 rounded-2xl bg-white p-1 border border-slate-200 shadow-sm shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={fullName}
                  className="w-full h-full rounded-xl object-cover"
                />
              ) : (
                <div className="w-full h-full rounded-xl bg-slate-800 text-white text-xl font-bold flex items-center justify-center">
                  {initials}
                </div>
              )}
            </div>
            <div className="pt-12 sm:pt-0 pb-1 min-w-0">
              <h2 className="text-lg font-bold text-slate-950 truncate">{fullName}</h2>
              <p className="text-xs text-slate-500 truncate">
                {email} · {roleLabel} · {schoolName}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                void handleAvatarUpload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => avatarInputRef.current?.click()}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50 ${accentButtonClass}`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{avatarUrl ? 'Change Photo' : 'Upload Photo'}</span>
            </button>
            {avatarUrl && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await selfUpdateAccountMedia({ schoolId, clearAvatar: true });
                    await onRefresh();
                    onToast('Profile picture removed.');
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : 'Unable to remove photo', 'error');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Photo</span>
              </button>
            )}
          </div>
        </div>

        {/* Preset Banner Swatches */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-[11.5px]">
          <span className="text-slate-500 font-medium">Banner Style:</span>
          {PRESET_BANNERS.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await selfUpdateAccountMedia({ schoolId, bannerUrl: p.value });
                  await onRefresh();
                  onToast(`Applied "${p.label}" banner.`);
                } catch (err) {
                  onToast(err instanceof Error ? err.message : 'Unable to set banner', 'error');
                } finally {
                  setBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 hover:border-slate-400 bg-slate-50 text-slate-700 font-medium cursor-pointer"
            >
              <span className="w-3 h-3 rounded-full shrink-0" style={{ background: p.value }} />
              <span>{p.label}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
