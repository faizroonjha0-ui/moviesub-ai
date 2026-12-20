import { useState } from "react";
import { Smartphone, X, Download } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

function InstallGuideModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-guide-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#2C3340] bg-[#13161B] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h3
            id="install-guide-title"
            className="font-display text-lg font-semibold text-[#F3F4F6]"
          >
            Install UrduSub AI as an App
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install instructions"
            className="rounded-md p-1 text-[#9CA3AF] hover:bg-[#1A1E25] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-[#9CA3AF]">
          Opening a link always shows a webpage first. Install it once below, then open{" "}
          <span className="text-[#F3F4F6] font-medium">UrduSub AI</span> from your phone&apos;s
          home screen icon for full-screen app mode.
        </p>

        <div className="mt-4 space-y-4 text-sm text-[#D1D5DB]">
          <div>
            <p className="font-semibold text-[#E5A93C]">Android (Chrome / Edge)</p>
            <ol className="mt-1.5 list-decimal list-inside space-y-1 text-xs leading-relaxed text-[#9CA3AF]">
              <li>
                Open this link in <span className="text-[#F3F4F6]">Chrome</span> (not inside
                WhatsApp&apos;s built-in browser).
              </li>
              <li>Tap the three-dot menu (⋮) at the top right.</li>
              <li>
                Tap <span className="text-[#F3F4F6]">Install app</span> or{" "}
                <span className="text-[#F3F4F6]">Add to Home screen</span>.
              </li>
              <li>Launch UrduSub AI from your app icon — not the link.</li>
            </ol>
          </div>

          <div className="border-t border-[#242933] pt-3">
            <p className="font-semibold text-[#E5A93C]">iPhone / iPad (Safari)</p>
            <ol className="mt-1.5 list-decimal list-inside space-y-1 text-xs leading-relaxed text-[#9CA3AF]">
              <li>
                Open this link in <span className="text-[#F3F4F6]">Safari</span>.
              </li>
              <li>
                Tap the <span className="text-[#F3F4F6]">Share</span> button in the toolbar.
              </li>
              <li>
                Scroll down and choose{" "}
                <span className="text-[#F3F4F6]">Add to Home Screen</span>, then open the icon.
              </li>
            </ol>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-lg bg-[#E5A93C] py-2.5 text-sm font-semibold text-[#0B0D10] hover:bg-[#F0BC5E] transition-colors cursor-pointer"
        >
          Got it
        </button>
      </div>
    </div>
  );
}

export function PWAInstallHeaderButton() {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  // Always show on mobile or when Chromium offers native install
  if (!isInstallable && !isIOS && !isAndroid) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={isInstallable ? install : () => setShowGuide(true)}
        aria-label="Install UrduSub AI app"
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3340] bg-[#1A1E25] px-2.5 py-2 text-xs font-medium text-[#F3F4F6] hover:border-[#E5A93C]/50 hover:text-[#E5A93C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        {isInstallable ? (
          <Download className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
        ) : (
          <Smartphone className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
        )}
        <span>Install</span>
      </button>
      {showGuide ? <InstallGuideModal onClose={() => setShowGuide(false)} /> : null}
    </>
  );
}

export function PWAInstallCard() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  return (
    <>
      <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-xl border border-[#242933] bg-[#13161B] px-5 py-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#1A1E25] text-[#E5A93C] border border-[#242933]">
            <Smartphone className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display text-sm font-semibold text-[#F3F4F6]">
              Install UrduSub AI on your phone
            </h3>
            <p className="mt-0.5 text-xs text-[#9CA3AF]">
              Add this app directly to your Android or iPhone home screen for a full-screen
              standalone app experience — no store or extra download needed.
            </p>
          </div>
        </div>

        <div className="shrink-0">
          {isInstallable ? (
            <button
              type="button"
              onClick={install}
              className="inline-flex items-center gap-2 rounded-lg bg-[#E5A93C] px-4 py-2 text-xs font-semibold text-[#0B0D10] hover:bg-[#F0BC5E] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Install App</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-[#2C3340] bg-[#1A1E25] px-4 py-2 text-xs font-medium text-[#F3F4F6] hover:bg-[#232934] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Smartphone className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
              <span>{isIOS ? "How to Install on iPhone" : "Add to Home Screen"}</span>
            </button>
          )}
        </div>
      </div>

      {showGuide ? <InstallGuideModal onClose={() => setShowGuide(false)} /> : null}
    </>
  );
}
