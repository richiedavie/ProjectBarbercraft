"use client";

import * as React from "react";
import { Download, X } from "lucide-react";
import { copy } from "@/lib/copy";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "barbercraft_pwa_dismissed";
const emptySubscribe = () => () => {};

export function PwaInstallBanner() {
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [deferredPrompt, setDeferredPrompt] =
    React.useState<BeforeInstallPromptEvent | null>(null);
  const [manuallyDismissed, setManuallyDismissed] = React.useState(false);

  React.useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
    };
  }, []);

  if (!mounted || manuallyDismissed) {
    return null;
  }

  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  const wasDismissed = window.localStorage.getItem(DISMISS_KEY) === "1";
  if (isStandalone || wasDismissed) {
    return null;
  }

  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|Chrome/.test(ua);
  const showIosHint = isIos && isSafari;

  if (!deferredPrompt && !showIosHint) {
    return null;
  }

  function handleDismiss() {
    window.localStorage.setItem(DISMISS_KEY, "1");
    setManuallyDismissed(true);
  }

  async function handleInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setManuallyDismissed(true);
    }
    setDeferredPrompt(null);
  }

  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 right-4 md:left-auto md:right-4 md:w-96 z-50 bg-white border border-[#E6DFD3] rounded-[12px] p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-[#1B1B1B]">
            {copy.pwa.installTitle}
          </p>
          <p className="text-xs text-[#5C5C5C] mt-0.5">
            {showIosHint && !deferredPrompt
              ? copy.pwa.iosHint
              : copy.pwa.installDesc}
          </p>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label={copy.pwa.dismissBtn}
          className="p-1 text-[#5C5C5C] hover:text-[#1B1B1B]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={handleDismiss}
          className="px-3 py-1.5 rounded-[8px] border border-[#E6DFD3] text-xs font-semibold text-[#5C5C5C]"
        >
          {copy.pwa.dismissBtn}
        </button>
        {deferredPrompt && (
          <button
            type="button"
            onClick={handleInstall}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] bg-[#F26B21] text-white text-xs font-bold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{copy.pwa.installBtn}</span>
          </button>
        )}
      </div>
    </div>
  );
}
