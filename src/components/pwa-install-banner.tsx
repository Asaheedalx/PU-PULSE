'use client';

import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { PuPulseLogo } from './pu-pulse-logo';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'pupulse_pwa_dismissed_v1';

export function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    if (isStandalone || sessionStorage.getItem(DISMISS_KEY) === '1') return;

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };

    const handleInstalled = () => {
      setVisible(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  async function handleInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setVisible(false);
    setDeferredPrompt(null);
  }

  function handleDismiss() {
    sessionStorage.setItem(DISMISS_KEY, '1');
    setVisible(false);
  }

  if (!visible || !deferredPrompt) return null;

  return (
    <div
      role="region"
      aria-label="Install PU-Pulse app"
      className="fixed bottom-4 right-4 z-50 flex max-w-sm items-center gap-3 rounded-xl border border-brand-border bg-surface p-3.5 shadow-raised"
    >
      <PuPulseLogo className="h-10 w-10 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold text-ink">Install PU-Pulse</p>
        <p className="text-[11px] leading-snug text-ink-secondary">
          Add to your device for faster access and offline election-day readiness.
        </p>
      </div>
      <button
        type="button"
        onClick={handleInstall}
        className="inline-flex shrink-0 items-center gap-1 rounded-control bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        Install
      </button>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss install prompt"
        className="rounded p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}