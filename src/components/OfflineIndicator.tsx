import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "../hooks/usePWAInstall";

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 right-4 sm:right-auto z-50 inline-flex items-center gap-2 rounded-lg border border-[#E5A93C]/50 bg-[#1B1710] px-3.5 py-2 text-xs font-medium text-[#FDE68A] shadow-xl"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>You are offline. Cached workspace is available; AI transcription needs internet.</span>
    </div>
  );
}
