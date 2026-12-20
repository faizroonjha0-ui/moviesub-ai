import { useState } from "react";
import { createPortal } from "react-dom";
import { Smartphone, X, Download } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

function InstallGuideModal({
  onClose,
  defaultPlatform,
}: {
  onClose: () => void;
  defaultPlatform: "android" | "ios";
}) {
  const [platform, setPlatform] = useState<"android" | "ios">(defaultPlatform);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-guide-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm overflow-y-auto"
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
          Works on <span className="text-[#F3F4F6] font-medium">both Android and iPhone</span>.
          Install it once below, then open UrduSub AI from your home screen icon.
        </p>

        {/* Platform Switcher */}
        <div
          role="tablist"
          aria-label="Select phone type"
          className="mt-4 grid grid-cols-2 gap-1 rounded-lg border border-[#242933] bg-[#0B0D10] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={platform === "android"}
            onClick={() => setPlatform("android")}
            className={`rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              platform === "android"
                ? "bg-[#E5A93C] text-[#0B0D10]"
                : "text-[#9CA3AF] hover:text-[#F3F4F6]"
            }`}
          >
            Android (Chrome)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={platform === "ios"}
            onClick={() => setPlatform("ios")}
            className={`rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              platform === "ios"
                ? "bg-[#E5A93C] text-[#0B0D10]"
                : "text-[#9CA3AF] hover:text-[#F3F4F6]"
            }`}
          >
            iPhone (Safari)
          </button>
        </div>

        <div className="mt-4 text-sm text-[#D1D5DB]">
          {platform === "android" ? (
            <ol className="list-decimal list-inside space-y-2 text-xs leading-relaxed text-[#D1D5DB]">
              <li>
                Open this link in <span className="font-semibold text-white">Chrome</span> (not
                inside WhatsApp&apos;s built-in browser).
              </li>
              <li>
                Tap the <span className="font-semibold text-white">three-dot menu (⋮)</span> at
                the top right corner.
              </li>
              <li>
                Tap <span className="font-semibold text-white">Install app</span> or{" "}
                <span className="font-semibold text-white">Add to Home screen</span>.
              </li>
              <li>
                Tap <span className="font-semibold text-white">Install / Add</span>, then launch
                UrduSub AI from your home screen icon.
              </li>
            </ol>
          ) : (
            <ol className="list-decimal list-inside space-y-2 text-xs leading-relaxed text-[#D1D5DB]">
              <li>
                Open this link in <span className="font-semibold text-white">Safari</span>.
              </li>
              <li>
                Tap the <span className="font-semibold text-white">Share</span> button in the
                toolbar.
              </li>
              <li>
                Scroll down and choose{" "}
                <span className="font-semibold text-white">Add to Home Screen</span>.
              </li>
              <li>
                Tap <span className="font-semibold text-white">Add</span>, then open UrduSub AI
                from your home screen icon.
              </li>
            </ol>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-lg bg-[#E5A93C] py-2.5 text-sm font-semibold text-[#0B0D10] hover:bg-[#F0BC5E] transition-colors cursor-pointer"
        >
          Got it
        </button>
      </div>
    </div>,
    document.body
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
      {showGuide ? (
        <InstallGuideModal
          defaultPlatform={isIOS && !isAndroid ? "ios" : "android"}
          onClose={() => setShowGuide(false)}
        />
      ) : null}
    </>
  );
}

export function PWAInstallCard() {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const buttonLabel =
    isIOS && !isAndroid
      ? "How to Install on iPhone"
      : isAndroid
        ? "Install on Android"
        : "Add to Home Screen";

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
              <span>{buttonLabel}</span>
            </button>
          )}
        </div>
      </div>

      {showGuide ? (
        <InstallGuideModal
          defaultPlatform={isIOS && !isAndroid ? "ios" : "android"}
          onClose={() => setShowGuide(false)}
        />
      ) : null}
    </>
  );
}
