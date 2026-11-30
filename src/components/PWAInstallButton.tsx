import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ModalShell } from './ModuleChrome';

export const PWAInstallButton: React.FC<{
  compact?: boolean;
  darkSurface?: boolean;
}> = ({ compact = false, darkSurface = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        title="Install AGAPAY app for offline Batangas shelter & emergency access"
        className="tactile inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400 text-xs font-bold whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        <span className={compact ? 'hidden xl:inline' : ''}>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`tactile inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 ${
            darkSurface
              ? 'border-slate-700 bg-slate-900 text-slate-100 hover:border-[#F59E0B]'
              : 'border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B]'
          }`}
        >
          <Download className="w-3.5 h-3.5 text-[#F59E0B]" />
          <span className={compact ? 'hidden xl:inline' : ''}>Install App</span>
        </button>

        <ModalShell
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="Install AGAPAY on iPhone / iPad"
          subtitle="Add AGAPAY to your Home Screen for offline Batangas shelter lookup and store-and-forward reporting."
          maxWidthClass="max-w-sm"
        >
          <ol className="list-decimal list-inside space-y-2 text-xs text-slate-700 dark:text-slate-200">
            <li>
              Tap the <span className="font-bold">Share</span> button in your Safari toolbar.
            </li>
            <li>
              Scroll down and tap <span className="font-bold">Add to Home Screen</span>.
            </li>
            <li>
              Tap <span className="font-bold">Add</span> to launch AGAPAY in standalone offline-ready mode.
            </li>
          </ol>
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="tactile px-4 py-2 text-xs font-bold rounded-lg bg-[#0B1220] dark:bg-[#F59E0B] text-white dark:text-[#0B1220]"
            >
              Done
            </button>
          </div>
        </ModalShell>
      </>
    );
  }

  return null;
};
