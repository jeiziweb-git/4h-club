"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Info, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

const DISMISSED_KEY = "4h-admin-pwa-dismissed";
const INSTALLED_KEY = "4h-admin-pwa-installed";

function detectIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isAppleMobile = /iPhone|iPad|iPod/i.test(ua);
  const isIpadOs =
    navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return isAppleMobile || isIpadOs;
}

function isRunningStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

function readStorageFlag(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

const emptySubscribe = () => () => {};

/**
 * Subtle, dismissible PWA installation card shown only inside the
 * authenticated Admin Portal (Overview / Profile) when not already
 * running in standalone mode.
 */
export function AdminInstallPrompt() {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [dismissedOverride, setDismissedOverride] = useState(false);
  const [installedOverride, setInstalledOverride] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showManualSteps, setShowManualSteps] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/admin-sw.js", { scope: "/admin" })
        .catch(() => {});
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setInstalledOverride(true);
      try {
        window.localStorage.setItem(INSTALLED_KEY, "1");
      } catch {
        // Ignore storage errors
      }
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (!isClient) {
    return null;
  }

  const standalone = isRunningStandalone();
  const dismissed = dismissedOverride || readStorageFlag(DISMISSED_KEY);
  const installed = installedOverride || readStorageFlag(INSTALLED_KEY);
  const isIos = detectIos();

  if (standalone || installed || dismissed) {
    return null;
  }

  const handleDismiss = () => {
    setDismissedOverride(true);
    try {
      window.localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      setInstalling(true);
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        setDeferredPrompt(null);
        if (choice.outcome === "accepted") {
          setInstalledOverride(true);
        }
      } catch {
        setShowManualSteps(true);
      } finally {
        setInstalling(false);
      }
      return;
    }
    setShowManualSteps((prev) => !prev);
  };

  return (
    <section
      aria-label="Install 4-H Admin App"
      className="mb-5 rounded-2xl border border-[#172E23]/15 bg-white/90 px-4 py-3.5 shadow-sm backdrop-blur-sm sm:px-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#173B2A] text-[#DCEB97]">
            <Download className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#172E23]">
              Install 4-H Admin
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#202923]/75">
              Access your Admin Portal directly from your home screen for a
              faster app-like experience.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
          <button
            type="button"
            onClick={handleInstallClick}
            disabled={installing}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#173B2A] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#172E23] disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{installing ? "Opening..." : "Install App"}</span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="inline-flex h-9 items-center rounded-full border border-[#172E23]/15 px-3.5 text-xs font-medium text-[#172E23]/80 transition-colors hover:bg-[#172E23]/5"
          >
            Not Now
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss install prompt"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#172E23]/50 transition-colors hover:bg-[#172E23]/5 hover:text-[#172E23] sm:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {showManualSteps && !deferredPrompt && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#172E23]/10 bg-[#F5F4EE] px-3 py-2.5 text-xs text-[#202923]/85">
          {isIos ? (
            <>
              <Share
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#173B2A]"
                aria-hidden="true"
              />
              <p>
                On iPhone or iPad Safari, tap the{" "}
                <strong className="font-semibold text-[#172E23]">Share</strong>{" "}
                button, then select{" "}
                <strong className="font-semibold text-[#172E23]">
                  Add to Home Screen
                </strong>
                .
              </p>
            </>
          ) : (
            <>
              <Info
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#173B2A]"
                aria-hidden="true"
              />
              <p>
                Your browser&apos;s automatic install prompt is not currently
                available. In Chrome or Edge, open the browser menu and select{" "}
                <strong className="font-semibold text-[#172E23]">
                  Install app
                </strong>{" "}
                or{" "}
                <strong className="font-semibold text-[#172E23]">
                  Add to Home screen
                </strong>
                .
              </p>
            </>
          )}
        </div>
      )}
    </section>
  );
}
