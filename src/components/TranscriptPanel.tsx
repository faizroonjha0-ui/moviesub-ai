import { useEffect, useRef, useState } from "react";
import {
  Search,
  Download,
  Copy,
  Check,
  Plus,
  Trash2,
  Film,
  Loader2,
  X,
} from "lucide-react";
import type { SubtitleCue, SubtitleFont, VideoProject } from "../types/subtitle";
import {
  filterCues,
  formatTimestamp,
  findActiveCue,
} from "../utils/subtitleUtils";

interface TranscriptPanelProps {
  project: VideoProject;
  currentTime: number;
  font: SubtitleFont;
  bilingualExport: boolean;
  isExportingVideo: boolean;
  exportVideoProgress: number;
  exportError: string | null;
  backgroundProgress?: { completed: number; total: number } | null;
  backgroundError?: string | null;
  onStopBackgroundLoad?: () => void;
  onJumpToCue: (startSeconds: number) => void;
  onUpdateUrduText: (id: string, nextUrdu: string) => void;
  onDeleteCue: (id: string) => void;
  onAddCue: () => void;
  onDownloadSrt: () => void;
  onDownloadVtt: () => void;
  onDownloadSubtitledVideo: () => void;
  onCancelVideoExport: () => void;
  onToggleBilingualExport: (val: boolean) => void;
  onCopyTranscript: () => void;
  copied: boolean;
}

export function TranscriptPanel({
  project,
  currentTime,
  font,
  bilingualExport,
  isExportingVideo,
  exportVideoProgress,
  exportError,
  backgroundProgress = null,
  backgroundError = null,
  onStopBackgroundLoad,
  onJumpToCue,
  onUpdateUrduText,
  onDeleteCue,
  onAddCue,
  onDownloadSrt,
  onDownloadVtt,
  onDownloadSubtitledVideo,
  onCancelVideoExport,
  onToggleBilingualExport,
  onCopyTranscript,
  copied,
}: TranscriptPanelProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [editingCueId, setEditingCueId] = useState<string | null>(null);
  const activeRowRef = useRef<HTMLDivElement | null>(null);

  const activeCue: SubtitleCue | null = findActiveCue(project.cues, currentTime);
  const visibleCues = filterCues(project.cues, searchQuery);
  const urduFontClass = font === "nastaliq" ? "font-urdu-nastaliq" : "font-urdu-naskh";

  useEffect(() => {
    if (editingCueId || !activeRowRef.current) return;
    activeRowRef.current.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [activeCue?.id, editingCueId]);

  return (
    <aside
      aria-label="Editable Urdu transcript"
      className="flex flex-col rounded-2xl border border-[#242933] bg-[#13161B] overflow-hidden lg:h-[calc(100vh-7rem)] lg:sticky lg:top-20"
    >
      {/* Header */}
      <div className="border-b border-[#242933] px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F3F4F6]">
              Transcript
            </h2>
            <p className="mt-0.5 text-xs text-[#9CA3AF]">
              <span>{project.detectedLanguage}</span>
              <span className="mx-1.5 text-[#4B5563]" aria-hidden="true">
                ·
              </span>
              <span className="tabular-nums">{project.cues.length} cues</span>
              <span className="mx-1.5 text-[#4B5563]" aria-hidden="true">
                ·
              </span>
              <span>Click any line to seek</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onAddCue}
            aria-label="Add subtitle cue at current time"
            className="inline-flex items-center gap-1 rounded-lg border border-[#2C3340] bg-[#1A1E25] px-2.5 py-1.5 text-xs font-medium text-[#D1D5DB] hover:bg-[#232934] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>

        {/* Search */}
        <div className="relative mt-3">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search dialogue or timestamp..."
            aria-label="Search transcript"
            className="w-full rounded-lg border border-[#2A303C] bg-[#0F1216] py-1.5 pl-8 pr-8 text-xs text-[#F3F4F6] placeholder:text-[#6B7280] focus:border-[#E5A93C] focus:outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#F3F4F6] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        {/* Non-blocking background chunk progress */}
        {backgroundProgress && backgroundProgress.completed < backgroundProgress.total ? (
          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-[#E5A93C]">
                <Loader2 className="h-3 w-3 animate-spin shrink-0" aria-hidden="true" />
                <span className="tabular-nums">
                  Loading subtitles · {backgroundProgress.completed} / {backgroundProgress.total}{" "}
                  parts
                </span>
              </span>
              {onStopBackgroundLoad ? (
                <button
                  type="button"
                  onClick={onStopBackgroundLoad}
                  className="text-[#9CA3AF] hover:text-white transition-colors cursor-pointer"
                >
                  Stop
                </button>
              ) : null}
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-[#242933]">
              <div
                className="h-full rounded-full bg-[#E5A93C] transition-all duration-300"
                style={{
                  width: `${Math.round(
                    (backgroundProgress.completed / Math.max(1, backgroundProgress.total)) * 100
                  )}%`,
                }}
              />
            </div>
          </div>
        ) : null}

        {backgroundError ? (
          <p className="mt-2 text-xs text-[#FCA5A5]">{backgroundError}</p>
        ) : null}
      </div>

      {/* Cue List */}
      <div className="studio-scroll flex-1 overflow-y-auto divide-y divide-[#1D222B] min-h-[260px] max-h-[520px] lg:max-h-none">
        {visibleCues.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <p className="text-sm font-medium text-[#D1D5DB]">
              {searchQuery ? "No matching cues found" : "No subtitles yet"}
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              {searchQuery
                ? "Try a different keyword or clear the search filter."
                : "Click Add above to write your first Urdu subtitle line."}
            </p>
          </div>
        ) : (
          visibleCues.map((cue) => {
            const isActive = activeCue?.id === cue.id;
            return (
              <div
                key={cue.id}
                ref={isActive ? activeRowRef : null}
                className={`px-4 py-3 transition-colors ${
                  isActive ? "bg-[#E5A93C]/10" : "hover:bg-[#181C23]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onJumpToCue(cue.start)}
                    aria-label={`Jump to ${formatTimestamp(cue.start)}`}
                    className={`font-mono text-xs tabular-nums transition-colors cursor-pointer ${
                      isActive
                        ? "font-medium text-[#E5A93C]"
                        : "text-[#9CA3AF] hover:text-[#E5A93C]"
                    }`}
                  >
                    {formatTimestamp(cue.start)} → {formatTimestamp(cue.end)}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCue(cue.id)}
                    aria-label={`Delete cue at ${formatTimestamp(cue.start)}`}
                    className="rounded p-1 text-[#6B7280] hover:bg-[#232832] hover:text-[#FCA5A5] transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {cue.originalText ? (
                  <p
                    dir="ltr"
                    className="mt-1.5 text-xs leading-relaxed text-[#9CA3AF]"
                  >
                    {cue.originalText}
                  </p>
                ) : null}

                <label htmlFor={`urdu-cue-${cue.id}`} className="sr-only">
                  Urdu translation for {formatTimestamp(cue.start)}
                </label>
                <textarea
                  id={`urdu-cue-${cue.id}`}
                  dir="rtl"
                  lang="ur"
                  rows={2}
                  value={cue.urduText}
                  onFocus={() => setEditingCueId(cue.id)}
                  onBlur={() => setEditingCueId(null)}
                  onChange={(e) => onUpdateUrduText(cue.id, e.target.value)}
                  placeholder="یہاں اردو ترجمہ لکھیں..."
                  className={`mt-2 w-full resize-none rounded-lg border bg-[#0F1216] px-3 py-2 text-[15px] text-[#F3F4F6] placeholder:text-[#4B5563] focus:border-[#E5A93C] focus:outline-none ${urduFontClass} ${
                    isActive ? "border-[#E5A93C]/45" : "border-[#242933]"
                  }`}
                />
              </div>
            );
          })
        )}
      </div>

      {/* Export Footer */}
      <div className="border-t border-[#242933] bg-[#101318] px-4 py-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2 text-xs text-[#9CA3AF]">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={bilingualExport}
              onChange={(e) => onToggleBilingualExport(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#E5A93C] rounded"
            />
            <span>Include original text in SRT/VTT</span>
          </label>
          <button
            type="button"
            onClick={onCopyTranscript}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#D1D5DB] hover:text-[#E5A93C] transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>

        {/* Subtitle File Downloads */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onDownloadSrt}
            disabled={project.cues.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#E5A93C] px-3 py-2 text-xs font-semibold text-[#0B0D10] hover:bg-[#F0BC5E] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download .SRT</span>
          </button>
          <button
            type="button"
            onClick={onDownloadVtt}
            disabled={project.cues.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#2C3340] bg-[#1A1E25] px-3 py-2 text-xs font-semibold text-[#F3F4F6] hover:bg-[#232934] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download .VTT</span>
          </button>
        </div>

        {/* Direct In-App Burned-In Video Download */}
        {project.videoUrl ? (
          <div>
            {isExportingVideo ? (
              <div className="space-y-2 rounded-lg border border-[#2C3340] bg-[#13161B] px-3 py-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[#E5A93C]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Saving subtitled video...</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono tabular-nums text-[#D1D5DB]">
                      {exportVideoProgress}%
                    </span>
                    <button
                      type="button"
                      onClick={onCancelVideoExport}
                      className="text-[#9CA3AF] hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-[#242933]">
                  <div
                    className="h-full rounded-full bg-[#E5A93C] transition-all duration-200"
                    style={{ width: `${exportVideoProgress}%` }}
                  />
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={onDownloadSubtitledVideo}
                disabled={project.cues.length === 0}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#2C3340] bg-transparent px-3 py-2 text-xs font-medium text-[#D1D5DB] hover:bg-[#1A1E25] hover:text-white disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
              >
                <Film className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
                <span>Download Video with Subtitles (.WebM)</span>
              </button>
            )}
            {exportError ? (
              <p className="mt-1.5 text-xs text-[#FCA5A5]">{exportError}</p>
            ) : null}
          </div>
        ) : null}
      </div>
    </aside>
  );
}
