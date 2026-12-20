import { useRef, useState } from "react";
import type { DragEvent, ChangeEvent } from "react";
import { Upload, Film, Play, X, ArrowRight, FileAudio, Subtitles, Download } from "lucide-react";
import type { SampleClip, SourceLanguage, StagedVideo } from "../types/subtitle";
import { formatFileSize, formatTimestamp } from "../utils/subtitleUtils";
import { SampleBackdrop } from "./SampleBackdrop";
import { PWAInstallCard } from "./PWAInstallButton";

interface UploadScreenProps {
  stagedVideo: StagedVideo | null;
  sourceLanguage: SourceLanguage;
  errorMessage: string | null;
  samples: SampleClip[];
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onSelectFile: (file: File) => void;
  onClearStaged: () => void;
  onSourceLanguageChange: (lang: SourceLanguage) => void;
  onGenerateSubtitles: () => void;
  onOpenSample: (sample: SampleClip) => void;
  onDismissError: () => void;
}

const LANGUAGE_OPTIONS: Array<{ value: SourceLanguage; label: string }> = [
  { value: "auto", label: "Auto-Detect" },
  { value: "Turkish", label: "Turkish (Türkçe)" },
  { value: "Spanish", label: "Spanish (Español)" },
  { value: "English", label: "English" },
];

export function UploadScreen({
  stagedVideo,
  sourceLanguage,
  errorMessage,
  samples,
  fileInputRef,
  onSelectFile,
  onClearStaged,
  onSourceLanguageChange,
  onGenerateSubtitles,
  onOpenSample,
  onDismissError,
}: UploadScreenProps) {
  const [isDragging, setIsDragging] = useState(false);
  const dragDepthRef = useRef(0);

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current -= 1;
    if (dragDepthRef.current <= 0) {
      dragDepthRef.current = 0;
      setIsDragging(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onSelectFile(file);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onSelectFile(file);
    e.target.value = "";
  };

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/quicktime,video/x-matroska,video/webm,.mp4,.mov,.mkv,.webm"
        onChange={handleInputChange}
        className="sr-only"
        aria-label="Choose video file"
      />

      {/* Focused Hero */}
      <section className="mx-auto max-w-2xl text-center">
        <h1
          className="font-display text-3xl font-semibold tracking-tight text-[#F3F4F6] sm:text-5xl"
          style={{ textWrap: "balance" }}
        >
          Accurate Urdu subtitles for your videos
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#9CA3AF] sm:text-base">
          Upload Turkish, Spanish, or English clips and do everything inside one workspace:
          transcribe speech, edit natural RTL Urdu lines, and download ready-to-share video or
          subtitle files.
        </p>
      </section>

      {/* Error Notice */}
      {errorMessage ? (
        <div
          role="alert"
          className="mx-auto mt-6 flex max-w-3xl items-start justify-between gap-4 rounded-xl border border-[#7F1D1D] bg-[#231214] px-4 py-3 text-sm text-[#FCA5A5]"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error"
            className="shrink-0 text-[#FCA5A5]/80 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Upload Dropzone or Staged Video Card */}
      <section className="mx-auto mt-7 max-w-3xl">
        {!stagedVideo ? (
          <div
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`rounded-2xl border border-dashed p-7 sm:p-9 text-center transition-colors ${
              isDragging
                ? "border-[#E5A93C] bg-[#E5A93C]/8"
                : "border-[#303744] bg-[#13161B] hover:border-[#424B5C]"
            }`}
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#1A1E25] text-[#E5A93C] border border-[#242933]">
              <Upload className="h-5 w-5" aria-hidden="true" />
            </div>

            <h2 className="mt-5 font-display text-lg font-medium text-[#F3F4F6]">
              Drop your video file here
            </h2>
            <p className="mt-1.5 text-sm text-[#9CA3AF]">
              MP4 · MOV · MKV · WebM &nbsp;·&nbsp; Up to 4 GB
            </p>

            <div className="mt-6 flex flex-col items-center justify-center gap-4 sm:flex-row">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#E5A93C] px-5 py-2.5 text-sm font-semibold text-[#0B0D10] hover:bg-[#F0BC5E] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] focus-visible:ring-offset-2 focus-visible:ring-offset-[#13161B]"
              >
                <Film className="h-4 w-4" aria-hidden="true" />
                <span>Choose Video</span>
              </button>

              <div className="flex items-center gap-2.5">
                <label
                  htmlFor="source-lang-upload"
                  className="text-xs font-medium text-[#9CA3AF] whitespace-nowrap"
                >
                  Language
                </label>
                <select
                  id="source-lang-upload"
                  value={sourceLanguage}
                  onChange={(e) => onSourceLanguageChange(e.target.value as SourceLanguage)}
                  className="rounded-lg border border-[#2C3340] bg-[#1A1E25] px-3 py-2 text-sm text-[#F3F4F6] focus:border-[#E5A93C] focus:outline-none focus:ring-1 focus:ring-[#E5A93C]"
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value} className="bg-[#13161B]">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#242933] bg-[#13161B] p-5 sm:p-6">
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-[240px_1fr] items-stretch">
              {/* Thumbnail */}
              <div className="relative aspect-video overflow-hidden rounded-xl bg-[#0B0D10] border border-[#242933] sm:h-full">
                {stagedVideo.thumbnailUrl ? (
                  <img
                    src={stagedVideo.thumbnailUrl}
                    alt={`Preview of ${stagedVideo.name}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[#6B7280]">
                    <Film className="h-8 w-8" aria-hidden="true" />
                  </div>
                )}
                {stagedVideo.duration > 0 ? (
                  <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-xs tabular-nums text-[#F3F4F6]">
                    {formatTimestamp(stagedVideo.duration)}
                  </span>
                ) : null}
              </div>

              {/* File info & actions */}
              <div className="flex flex-col justify-between gap-4 min-w-0">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-display text-lg font-medium text-[#F3F4F6] truncate">
                      {stagedVideo.name}
                    </h2>
                    <button
                      type="button"
                      onClick={onClearStaged}
                      aria-label="Remove selected video"
                      className="shrink-0 rounded-md p-1 text-[#9CA3AF] hover:bg-[#1A1E25] hover:text-[#F3F4F6] transition-colors cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <p className="mt-1 text-xs text-[#9CA3AF] tabular-nums">
                    <span>{stagedVideo.formatLabel}</span>
                    <span className="mx-2 text-[#4B5563]" aria-hidden="true">
                      ·
                    </span>
                    <span>{formatFileSize(stagedVideo.size)}</span>
                    {stagedVideo.duration > 0 ? (
                      <>
                        <span className="mx-2 text-[#4B5563]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono">{formatTimestamp(stagedVideo.duration)}</span>
                      </>
                    ) : null}
                    {stagedVideo.width > 0 && stagedVideo.height > 0 ? (
                      <>
                        <span className="mx-2 text-[#4B5563]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono">
                          {stagedVideo.width}×{stagedVideo.height}
                        </span>
                      </>
                    ) : null}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <label
                      htmlFor="source-lang-staged"
                      className="text-xs font-medium text-[#9CA3AF]"
                    >
                      Source Language
                    </label>
                    <select
                      id="source-lang-staged"
                      value={sourceLanguage}
                      onChange={(e) => onSourceLanguageChange(e.target.value as SourceLanguage)}
                      className="rounded-lg border border-[#2C3340] bg-[#1A1E25] px-3 py-2 text-sm text-[#F3F4F6] focus:border-[#E5A93C] focus:outline-none focus:ring-1 focus:ring-[#E5A93C]"
                    >
                      {LANGUAGE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value} className="bg-[#13161B]">
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onGenerateSubtitles}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#E5A93C] px-5 py-2.5 text-sm font-semibold text-[#0B0D10] hover:bg-[#F0BC5E] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C]"
                  >
                    <span>Generate Urdu Subtitles</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#2C3340] bg-transparent px-4 py-2.5 text-sm font-medium text-[#D1D5DB] hover:bg-[#1A1E25] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Replace File
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Interactive Samples Section */}
      <section id="samples-section" className="mt-11 border-t border-[#1D222B] pt-9">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#F3F4F6]">
              Try interactive previews
            </h2>
            <p className="mt-1 text-sm text-[#9CA3AF]">
              Test live RTL Urdu playback, styling controls, transcript editing, and exports
              instantly.
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
          {samples.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => onOpenSample(sample)}
              className="group flex flex-col overflow-hidden rounded-xl border border-[#242933] bg-[#13161B] text-left hover:border-[#3A4354] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C]"
            >
              <div className="relative aspect-video w-full overflow-hidden">
                <SampleBackdrop
                  theme={sample.theme}
                  imageUrl={sample.imageUrl}
                  title={sample.title}
                  className="h-full w-full"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-black/15 opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E5A93C] text-[#0B0D10] shadow-lg">
                    <Play className="h-5 w-5 fill-current ml-0.5" aria-hidden="true" />
                  </span>
                </div>
                <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-xs tabular-nums text-[#F3F4F6]">
                  {formatTimestamp(sample.duration)}
                </span>
              </div>
              <div className="p-4">
                <p className="font-display text-base font-medium text-[#F3F4F6] group-hover:text-[#E5A93C] transition-colors">
                  {sample.title}
                </p>
                <p className="mt-1 text-xs text-[#9CA3AF]">
                  <span>{sample.language}</span>
                  <span className="mx-1.5 text-[#4B5563]" aria-hidden="true">
                    ·
                  </span>
                  <span>{sample.cues.length} Urdu cues</span>
                  <span className="mx-1.5 text-[#4B5563]" aria-hidden="true">
                    ·
                  </span>
                  <span>{sample.formatLabel}</span>
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Quiet 3-step Workflow Summary */}
      <section id="workflow-section" className="mt-16 border-t border-[#1D222B] pt-12 pb-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          <div>
            <FileAudio className="h-5 w-5 text-[#E5A93C]" aria-hidden="true" />
            <h3 className="mt-3 font-display text-base font-semibold text-[#F3F4F6]">
              01. Extract & transcribe in-app
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#9CA3AF]">
              Audio is pulled directly from your video in the browser and transcribed with accurate
              start and end timestamps for every line.
            </p>
          </div>
          <div>
            <Subtitles className="h-5 w-5 text-[#E5A93C]" aria-hidden="true" />
            <h3 className="mt-3 font-display text-base font-semibold text-[#F3F4F6]">
              02. Natural RTL Urdu translation
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#9CA3AF]">
              Dialogue is translated into conversational Urdu script with Nastaliq and Naskh fonts
              and synced inline editing.
            </p>
          </div>
          <div>
            <Download className="h-5 w-5 text-[#E5A93C]" aria-hidden="true" />
            <h3 className="mt-3 font-display text-base font-semibold text-[#F3F4F6]">
              03. Export video, SRT, or VTT
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#9CA3AF]">
              Download a ready-to-share WebM video with Urdu subtitles burned in, or grab clean
              SRT and VTT files with no external tools.
            </p>
          </div>
        </div>

        <PWAInstallCard />
      </section>
    </main>
  );
}
