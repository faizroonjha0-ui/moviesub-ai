import { Upload, Plus } from "lucide-react";
import { PWAInstallHeaderButton } from "./PWAInstallButton";

interface HeaderProps {
  mode: "upload" | "processing" | "studio";
  onGoHome: () => void;
  onTriggerUpload: () => void;
  onJumpToSamples?: () => void;
  onJumpToWorkflow?: () => void;
}

export function Header({
  mode,
  onGoHome,
  onTriggerUpload,
  onJumpToSamples,
  onJumpToWorkflow,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#242933] bg-[#0B0D10]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 sm:gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={onGoHome}
          className="font-display text-lg font-semibold tracking-tight text-[#F3F4F6] hover:text-[#E5A93C] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] rounded-md px-1 -ml-1"
        >
          UrduSub AI
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#9CA3AF]"
        >
          <button
            type="button"
            onClick={onGoHome}
            className="hover:text-[#F3F4F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-[#F3F4F6]"
          >
            Studio
          </button>
          {mode === "upload" && onJumpToSamples ? (
            <button
              type="button"
              onClick={onJumpToSamples}
              className="hover:text-[#F3F4F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-[#F3F4F6]"
            >
              Samples
            </button>
          ) : null}
          {mode === "upload" && onJumpToWorkflow ? (
            <button
              type="button"
              onClick={onJumpToWorkflow}
              className="hover:text-[#F3F4F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-[#F3F4F6]"
            >
              How It Works
            </button>
          ) : null}
        </nav>

        {/* Zone 3: Install action (when eligible / mobile) + primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallHeaderButton />
          {mode === "upload" ? (
            <button
              type="button"
              onClick={onTriggerUpload}
              className="inline-flex items-center gap-1.5 sm:gap-2 rounded-lg bg-[#E5A93C] px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-[#0B0D10] hover:bg-[#F0BC5E] active:scale-[0.99] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0D10]"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Upload Video</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center gap-1.5 sm:gap-2 rounded-lg bg-[#1A1E25] px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-[#F3F4F6] border border-[#2C3340] hover:bg-[#232934] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Video</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
