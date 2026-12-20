import { Check, Film, Loader2 } from "lucide-react";
import type { ProcessingStage, ProcessingState, SourceLanguage, StagedVideo } from "../types/subtitle";
import { formatTimestamp } from "../utils/subtitleUtils";

interface ProcessingViewProps {
  video: StagedVideo;
  sourceLanguage: SourceLanguage;
  state: ProcessingState;
  onCancel: () => void;
}

const STEPS: Array<{ key: ProcessingStage; label: string }> = [
  { key: "extracting", label: "Extracting audio from video" },
  { key: "uploading", label: "Uploading media for processing" },
  { key: "transcribing", label: "Transcribing speech with timestamps" },
  { key: "translating", label: "Translating dialogue into natural Urdu" },
];

export function ProcessingView({
  video,
  sourceLanguage,
  state,
  onCancel,
}: ProcessingViewProps) {
  const activeIndex = STEPS.findIndex((s) => s.key === state.stage);

  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-xl flex-col items-center justify-center px-4 py-12">
      <div className="w-full rounded-2xl border border-[#242933] bg-[#13161B] p-6 sm:p-8">
        <div className="flex items-center gap-4">
          <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-[#0B0D10] border border-[#242933]">
            {video.thumbnailUrl ? (
              <img
                src={video.thumbnailUrl}
                alt={video.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[#6B7280]">
                <Film className="h-5 w-5" aria-hidden="true" />
              </div>
            )}
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-lg font-semibold text-[#F3F4F6] truncate">
              {video.name}
            </h1>
            <p className="mt-1 text-xs text-[#9CA3AF]">
              <span>{sourceLanguage === "auto" ? "Auto-Detect" : sourceLanguage}</span>
              {video.duration > 0 ? (
                <>
                  <span className="mx-1.5 text-[#4B5563]" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono tabular-nums">{formatTimestamp(video.duration)}</span>
                </>
              ) : null}
              <span className="mx-1.5 text-[#4B5563]" aria-hidden="true">
                ·
              </span>
              <span>Urdu output</span>
            </p>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-7">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#E5A93C]">{state.detail}</span>
            <span className="font-mono tabular-nums text-[#9CA3AF]">
              {Math.min(100, Math.max(0, Math.round(state.progress)))}%
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#242933]">
            <div
              className="h-full rounded-full bg-[#E5A93C] transition-all duration-300 ease-out"
              style={{ width: `${Math.min(100, Math.max(4, state.progress))}%` }}
            />
          </div>
        </div>

        {/* Step List */}
        <ol className="mt-7 space-y-3">
          {STEPS.map((step, index) => {
            const isComplete = index < activeIndex;
            const isCurrent = index === activeIndex;
            return (
              <li
                key={step.key}
                className={`flex items-center gap-3 text-sm ${
                  isComplete
                    ? "text-[#D1D5DB]"
                    : isCurrent
                      ? "font-medium text-[#F3F4F6]"
                      : "text-[#6B7280]"
                }`}
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                  {isComplete ? (
                    <Check className="h-4 w-4 text-[#E5A93C]" aria-hidden="true" />
                  ) : isCurrent ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#E5A93C]" aria-hidden="true" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#374151]" aria-hidden="true" />
                  )}
                </span>
                <span>{step.label}</span>
              </li>
            );
          })}
        </ol>

        <div className="mt-8 flex justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[#2C3340] px-4 py-2 text-sm font-medium text-[#D1D5DB] hover:bg-[#1A1E25] transition-colors cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </main>
  );
}
