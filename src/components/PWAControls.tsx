import React, { useState } from 'react';
import { Download, RefreshCw, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, updateAvailable, install, applyAppUpdate } =
    usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showAndroidGuide, setShowAndroidGuide] = useState(false);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {updateAvailable && (
        <button
          type="button"
          onClick={() => void applyAppUpdate()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C6E6C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#495957] whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Update App Now</span>
        </button>
      )}

      {!isInstalled && isInstallable && (
        <button
          type="button"
          onClick={() => void install()}
          className={`inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 bg-white font-semibold text-[#1F2421] hover:border-[#BB7154] hover:text-[#BB7154] whitespace-nowrap shrink-0 ${
            compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-xs'
          }`}
        >
          <Download className="h-3.5 w-3.5 text-[#BB7154]" />
          <span>Install App</span>
        </button>
      )}

      {!isInstalled && !isInstallable && isAndroid && (
        <>
          <button
            type="button"
            onClick={() => setShowAndroidGuide(true)}
            className={`inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 bg-white font-semibold text-[#1F2421] hover:border-[#BB7154] whitespace-nowrap shrink-0 ${
              compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-xs'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5 text-[#BB7154]" />
            <span>Install Android App</span>
          </button>

          {showAndroidGuide && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
            >
              <div className="w-full max-w-sm rounded-2xl border border-[#5C6E6C]/25 bg-white p-6 shadow-xl">
                <h3 className="font-display text-xl font-semibold text-[#1F2421]">
                  Install on Android (Vivo / Chrome)
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#3D4744]">
                  1. Open this site directly in <strong>Google Chrome</strong> (not inside a preview
                  frame).
                  <br />
                  2. Tap the top-right <strong>&#8942;</strong> menu and select{' '}
                  <strong>Add to Home screen</strong> &rarr; <strong>Install</strong>.
                  <br />
                  3. Chrome builds and installs an Android WebAPK onto your home screen; long-press
                  its icon anytime to open <strong>Super Admin Console</strong> directly, and
                  future updates sync automatically in place.
                </p>
                <button
                  type="button"
                  onClick={() => setShowAndroidGuide(false)}
                  className="mt-4 w-full rounded-xl bg-[#5C6E6C] py-2 text-xs font-semibold text-white"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {!isInstalled && !isInstallable && isIOS && (
        <>
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#5C6E6C]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#1F2421] hover:border-[#BB7154] whitespace-nowrap shrink-0"
          >
            <Smartphone className="h-3.5 w-3.5 text-[#BB7154]" />
            <span>Install on iPhone / iPad</span>
          </button>

          {showIOSGuide && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
            >
              <div className="w-full max-w-sm rounded-2xl border border-[#5C6E6C]/25 bg-white p-6 shadow-xl">
                <h3 className="font-display text-xl font-semibold text-[#1F2421]">
                  Install App on iPhone / iPad
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#3D4744]">
                  1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
                  <br />
                  2. Scroll down and tap <strong>Add to Home Screen</strong>.
                  <br />
                  3. Future updates automatically refresh inside the same app icon.
                </p>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="mt-4 w-full rounded-xl bg-[#5C6E6C] py-2 text-xs font-semibold text-white"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function OfflineIndicator() {
  const { isOnline } = usePWAInstall();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl border border-[#D2A96A] bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#8C682A] shadow-lg"
    >
      <span className="h-2 w-2 animate-pulse rounded-full bg-[#BB7154]" />
      <span>Offline Mode — Viewing cached portfolio pages.</span>
    </div>
  );
}
