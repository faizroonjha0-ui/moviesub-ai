import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ProcessingState,
  SampleClip,
  SourceLanguage,
  StagedVideo,
  SubtitleCue,
  SubtitleStyle,
  VideoProject,
} from "./types/subtitle";
import { SAMPLE_CLIPS } from "./data/samples";
import {
  generateSrt,
  generateVtt,
  normalizeCues,
  stripFileExtension,
  validateVideoFile,
  formatTimestamp,
} from "./utils/subtitleUtils";
import { extractAudioChunks, probeVideoMetadata } from "./utils/audioExtractor";
import { exportVideoWithBurnedSubtitles } from "./utils/videoBurner";
import { Header } from "./components/Header";
import { UploadScreen } from "./components/UploadScreen";
import { ProcessingView } from "./components/ProcessingView";
import { VideoPlayer } from "./components/VideoPlayer";
import { TranscriptPanel } from "./components/TranscriptPanel";
import { OfflineIndicator } from "./components/OfflineIndicator";

const STYLE_STORAGE_KEY = "urdusub-ai-subtitle-style";

const DEFAULT_STYLE: SubtitleStyle = {
  enabled: true,
  size: "md",
  showBackground: true,
  font: "nastaliq",
  bilingual: false,
};

function loadSavedStyle(): SubtitleStyle {
  try {
    const raw = window.localStorage.getItem(STYLE_STORAGE_KEY);
    if (!raw) return DEFAULT_STYLE;
    const parsed = JSON.parse(raw) as Partial<SubtitleStyle>;
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : DEFAULT_STYLE.enabled,
      size:
        parsed.size === "sm" || parsed.size === "md" || parsed.size === "lg" || parsed.size === "xl"
          ? parsed.size
          : DEFAULT_STYLE.size,
      showBackground:
        typeof parsed.showBackground === "boolean"
          ? parsed.showBackground
          : DEFAULT_STYLE.showBackground,
      font: parsed.font === "nastaliq" || parsed.font === "naskh" ? parsed.font : DEFAULT_STYLE.font,
      bilingual:
        typeof parsed.bilingual === "boolean" ? parsed.bilingual : DEFAULT_STYLE.bilingual,
    };
  } catch {
    return DEFAULT_STYLE;
  }
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pipelineAbortRef = useRef<AbortController | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  const [mode, setMode] = useState<"upload" | "processing" | "studio">("upload");
  const [sourceLanguage, setSourceLanguage] = useState<SourceLanguage>("auto");
  const [stagedVideo, setStagedVideo] = useState<StagedVideo | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [processingState, setProcessingState] = useState<ProcessingState>({
    stage: "extracting",
    progress: 0,
    detail: "Preparing video...",
  });

  const [project, setProject] = useState<VideoProject | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [seekTarget, setSeekTarget] = useState(0);
  const [seekVersion, setSeekVersion] = useState(0);

  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle>(loadSavedStyle);
  const [bilingualExport, setBilingualExport] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [exportVideoProgress, setExportVideoProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [backgroundProgress, setBackgroundProgress] = useState<{
    completed: number;
    total: number;
  } | null>(null);
  const [backgroundError, setBackgroundError] = useState<string | null>(null);
  const activeProjectIdRef = useRef<string | null>(null);
  const editedUrduRef = useRef<Map<string, string>>(new Map());
  const deletedCueIdsRef = useRef<Set<string>>(new Set());

  // Persist subtitle appearance preferences
  useEffect(() => {
    try {
      window.localStorage.setItem(STYLE_STORAGE_KEY, JSON.stringify(subtitleStyle));
    } catch {
      // Ignore storage quota issues
    }
  }, [subtitleStyle]);

  // Clean up object URLs on unmount or replacement
  const revokeObjectUrl = (url: string | null | undefined) => {
    if (url && url.startsWith("blob:")) {
      URL.revokeObjectURL(url);
    }
  };

  const handleSelectFile = useCallback(
    async (file: File) => {
      setErrorMessage(null);
      const validation = validateVideoFile(file);
      if (!validation.valid) {
        setErrorMessage(validation.error || "Unsupported video file.");
        return;
      }

      if (stagedVideo) {
        revokeObjectUrl(stagedVideo.objectUrl);
      }

      const objectUrl = URL.createObjectURL(file);
      const initial: StagedVideo = {
        file,
        objectUrl,
        name: file.name,
        size: file.size,
        duration: 0,
        width: 0,
        height: 0,
        thumbnailUrl: null,
        formatLabel: validation.formatLabel,
      };
      setStagedVideo(initial);
      setMode("upload");

      const probe = await probeVideoMetadata(file, objectUrl);
      setStagedVideo((current) =>
        current && current.objectUrl === objectUrl
          ? {
              ...current,
              duration: probe.duration,
              width: probe.width,
              height: probe.height,
              thumbnailUrl: probe.thumbnailUrl,
            }
          : current
      );
    },
    [stagedVideo]
  );

  const handleClearStaged = useCallback(() => {
    if (stagedVideo) {
      revokeObjectUrl(stagedVideo.objectUrl);
    }
    setStagedVideo(null);
    setErrorMessage(null);
  }, [stagedVideo]);

  const handleGoHome = useCallback(() => {
    pipelineAbortRef.current?.abort();
    exportAbortRef.current?.abort();
    activeProjectIdRef.current = null;
    setBackgroundProgress(null);
    setBackgroundError(null);
    setIsPlaying(false);
    setIsExportingVideo(false);
    setExportError(null);
    setMode("upload");
  }, []);

  const handleOpenSample = useCallback((sample: SampleClip) => {
    pipelineAbortRef.current?.abort();
    activeProjectIdRef.current = sample.id;
    editedUrduRef.current.clear();
    deletedCueIdsRef.current.clear();
    setBackgroundProgress(null);
    setBackgroundError(null);
    setErrorMessage(null);
    setExportError(null);
    setProject({
      id: sample.id,
      title: sample.title,
      fileName: sample.fileName,
      sourceLanguage: sample.language,
      detectedLanguage: sample.language,
      duration: sample.duration,
      videoUrl: null,
      thumbnailUrl: sample.imageUrl,
      formatLabel: sample.formatLabel,
      cues: sample.cues.map((c) => ({ ...c })),
      isSample: true,
      sampleTheme: sample.theme,
      sampleDescription: sample.description,
    });
    setCurrentTime(sample.cues[0]?.start ?? 0.4);
    setSeekTarget(sample.cues[0]?.start ?? 0.4);
    setSeekVersion((v) => v + 1);
    setIsPlaying(true);
    setMode("studio");
  }, []);

  const handleGenerateSubtitles = useCallback(async () => {
    if (!stagedVideo) return;
    pipelineAbortRef.current?.abort();
    setErrorMessage(null);
    setBackgroundProgress(null);
    setBackgroundError(null);
    editedUrduRef.current.clear();
    deletedCueIdsRef.current.clear();
    setMode("processing");

    const controller = new AbortController();
    pipelineAbortRef.current = controller;
    const projectId = `proj-${Date.now()}`;
    activeProjectIdRef.current = projectId;
    let openedStudio = false;

    try {
      // Stage 1: Extract compact 45s audio chunks inside browser
      setProcessingState({
        stage: "extracting",
        progress: 8,
        detail: "Extracting audio track from video...",
      });

      const chunks = await extractAudioChunks(
        stagedVideo.file,
        stagedVideo.duration,
        (pct, detail) => {
          setProcessingState({
            stage: "extracting",
            progress: Math.round(pct * 0.28),
            detail,
          });
        },
        controller.signal
      );

      if (controller.signal.aborted) return;

      // Stage 2: Fast single-pass transcription + Urdu translation (up to 5 chunks in parallel)
      let detectedLanguage = sourceLanguage === "auto" ? "Auto-Detected" : sourceLanguage;
      const chunkResults: Array<
        Array<{ start: number; end: number; originalText: string; urduText: string }> | undefined
      > = new Array(chunks.length);

      let completed = 0;
      let nextIndex = 0;
      let failedChunks = 0;
      let firstErrorMessage = "Processing failed. Please try again.";
      const concurrency = Math.min(5, chunks.length);

      setProcessingState({
        stage: "transcribing",
        progress: 34,
        detail:
          chunks.length > 1
            ? `Transcribing part 1 of ${chunks.length} first (opening studio as soon as ready)...`
            : "Transcribing & translating to Urdu...",
      });

      const buildMergedCues = (manualCues: SubtitleCue[] = []): SubtitleCue[] => {
        const merged: SubtitleCue[] = [];
        for (let ci = 0; ci < chunkResults.length; ci += 1) {
          const list = chunkResults[ci];
          if (!list) continue;
          for (let si = 0; si < list.length; si += 1) {
            const id = `c-${ci}-${si}`;
            if (deletedCueIdsRef.current.has(id)) continue;
            const seg = list[si];
            const editedUrdu = editedUrduRef.current.get(id);
            merged.push({
              id,
              start: seg.start,
              end: seg.end,
              originalText: seg.originalText,
              urduText: editedUrdu !== undefined ? editedUrdu : seg.urduText,
            });
          }
        }
        return normalizeCues([...merged, ...manualCues]);
      };

      const runWorker = async () => {
        while (nextIndex < chunks.length) {
          if (controller.signal.aborted) return;
          const i = nextIndex;
          nextIndex += 1;
          const chunk = chunks[i];

          try {
            const res = await fetch("/api/process-chunk", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: controller.signal,
              body: JSON.stringify({
                mediaBase64: chunk.base64,
                mimeType: chunk.mimeType,
                sourceLanguage,
                offsetSeconds: chunk.offsetSeconds,
                durationSeconds: chunk.durationSeconds,
              }),
            });

            const payload = (await res.json()) as {
              error?: string;
              detectedLanguage?: string;
              segments?: Array<{ start: number; end: number; originalText: string; urduText: string }>;
            };

            if (!res.ok) {
              throw new Error(payload.error || "Processing failed. Please try again.");
            }

            if (i === 0 && payload.detectedLanguage && payload.detectedLanguage !== "Unknown") {
              detectedLanguage = payload.detectedLanguage;
            } else if (
              detectedLanguage === "Auto-Detected" &&
              payload.detectedLanguage &&
              payload.detectedLanguage !== "Unknown"
            ) {
              detectedLanguage = payload.detectedLanguage;
            }

            chunkResults[i] = Array.isArray(payload.segments) ? payload.segments : [];
            completed += 1;

            if (controller.signal.aborted || activeProjectIdRef.current !== projectId) return;

            if (!openedStudio) {
              openedStudio = true;
              const initialCues = buildMergedCues();
              const computedDuration =
                stagedVideo.duration > 0
                  ? stagedVideo.duration
                  : initialCues.length > 0
                    ? initialCues[initialCues.length - 1].end + 1
                    : 10;

              setProject({
                id: projectId,
                title: stripFileExtension(stagedVideo.name),
                fileName: stagedVideo.name,
                sourceLanguage,
                detectedLanguage,
                duration: computedDuration,
                videoUrl: stagedVideo.objectUrl,
                thumbnailUrl: stagedVideo.thumbnailUrl,
                formatLabel: stagedVideo.formatLabel,
                fileSize: stagedVideo.size,
                cues: initialCues,
              });
              setCurrentTime(0);
              setSeekTarget(0);
              setSeekVersion((v) => v + 1);
              setIsPlaying(false);
              setMode("studio");
              setBackgroundProgress(
                completed < chunks.length ? { completed, total: chunks.length } : null
              );
            } else {
              setProject((prev) => {
                if (!prev || prev.id !== projectId) return prev;
                const manualCues = prev.cues.filter((c) => c.id.startsWith("cue-manual-"));
                const mergedCues = buildMergedCues(manualCues);
                const nextDuration =
                  prev.duration > 0
                    ? prev.duration
                    : mergedCues.length > 0
                      ? mergedCues[mergedCues.length - 1].end + 1
                      : 10;
                return {
                  ...prev,
                  detectedLanguage,
                  duration: nextDuration,
                  cues: mergedCues,
                };
              });
              setBackgroundProgress(
                completed + failedChunks < chunks.length
                  ? { completed: completed + failedChunks, total: chunks.length }
                  : null
              );
            }
          } catch (chunkErr) {
            if (controller.signal.aborted) return;
            failedChunks += 1;
            const msg =
              chunkErr instanceof Error ? chunkErr.message : "A subtitle part could not be processed.";
            if (failedChunks === 1) {
              firstErrorMessage = msg;
            }
            if (openedStudio) {
              setBackgroundError(
                `${failedChunks} part${failedChunks > 1 ? "s" : ""} could not be transcribed. ${msg}`
              );
              setBackgroundProgress(
                completed + failedChunks < chunks.length
                  ? { completed: completed + failedChunks, total: chunks.length }
                  : null
              );
            }
          }
        }
      };

      await Promise.all(Array.from({ length: concurrency }, () => runWorker()));

      if (controller.signal.aborted || activeProjectIdRef.current !== projectId) return;

      setBackgroundProgress(null);

      if (!openedStudio) {
        throw new Error(firstErrorMessage);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      setBackgroundProgress(null);
      const msg =
        err instanceof Error ? err.message : "Could not process this video. Please try again.";
      setErrorMessage(msg);
      setMode("upload");
    } finally {
      if (pipelineAbortRef.current === controller) {
        pipelineAbortRef.current = null;
      }
    }
  }, [stagedVideo, sourceLanguage]);

  const handleCancelProcessing = useCallback(() => {
    pipelineAbortRef.current?.abort();
    setBackgroundProgress(null);
    setBackgroundError(null);
    setMode("upload");
  }, []);

  const handleStopBackgroundLoad = useCallback(() => {
    pipelineAbortRef.current?.abort();
    setBackgroundProgress(null);
  }, []);

  const handleJumpToCue = useCallback((startSeconds: number) => {
    setSeekTarget(startSeconds);
    setSeekVersion((v) => v + 1);
  }, []);

  const handleUpdateUrduText = useCallback((id: string, nextUrdu: string) => {
    editedUrduRef.current.set(id, nextUrdu);
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        cues: prev.cues.map((cue) => (cue.id === id ? { ...cue, urduText: nextUrdu } : cue)),
      };
    });
  }, []);

  const handleDeleteCue = useCallback((id: string) => {
    deletedCueIdsRef.current.add(id);
    editedUrduRef.current.delete(id);
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        cues: prev.cues.filter((cue) => cue.id !== id),
      };
    });
  }, []);

  const handleAddCue = useCallback(() => {
    setProject((prev) => {
      if (!prev) return prev;
      const start = Number(currentTime.toFixed(2));
      const end = Number(Math.min(prev.duration || start + 4, start + 3.5).toFixed(2));
      const newCue: SubtitleCue = {
        id: `cue-manual-${Date.now()}`,
        start,
        end: end > start ? end : start + 2,
        originalText: "",
        urduText: "",
      };
      return {
        ...prev,
        cues: normalizeCues([...prev.cues, newCue]),
      };
    });
  }, [currentTime]);

  const handleDownloadSrt = useCallback(() => {
    if (!project) return;
    const content = generateSrt(project.cues, bilingualExport);
    const blob = new Blob([content], { type: "application/x-subrip;charset=utf-8" });
    triggerBlobDownload(blob, `${stripFileExtension(project.fileName)}_urdu.srt`);
  }, [project, bilingualExport]);

  const handleDownloadVtt = useCallback(() => {
    if (!project) return;
    const content = generateVtt(project.cues, bilingualExport);
    const blob = new Blob([content], { type: "text/vtt;charset=utf-8" });
    triggerBlobDownload(blob, `${stripFileExtension(project.fileName)}_urdu.vtt`);
  }, [project, bilingualExport]);

  const handleCopyTranscript = useCallback(async () => {
    if (!project) return;
    const text = project.cues
      .map((c) => `[${formatTimestamp(c.start)}] ${c.urduText || c.originalText}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure in restricted contexts
    }
  }, [project]);

  const handleDownloadSubtitledVideo = useCallback(async () => {
    if (!project?.videoUrl) return;
    setExportError(null);
    setIsExportingVideo(true);
    setExportVideoProgress(0);
    setIsPlaying(false);

    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      const blob = await exportVideoWithBurnedSubtitles({
        videoUrl: project.videoUrl,
        cues: project.cues,
        style: subtitleStyle,
        onProgress: setExportVideoProgress,
        signal: controller.signal,
      });
      triggerBlobDownload(blob, `${stripFileExtension(project.fileName)}_urdu_subtitled.webm`);
    } catch (err) {
      if (!controller.signal.aborted) {
        setExportError(
          err instanceof Error
            ? err.message
            : "Could not export subtitled video in this browser. Try .SRT or .VTT instead."
        );
      }
    } finally {
      setIsExportingVideo(false);
      if (exportAbortRef.current === controller) {
        exportAbortRef.current = null;
      }
    }
  }, [project, subtitleStyle]);

  const scrollToElement = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-[#0B0D10] text-[#F3F4F6]">
      <Header
        mode={mode}
        onGoHome={handleGoHome}
        onTriggerUpload={() => fileInputRef.current?.click()}
        onJumpToSamples={() => scrollToElement("samples-section")}
        onJumpToWorkflow={() => scrollToElement("workflow-section")}
      />

      {mode === "upload" ? (
        <UploadScreen
          stagedVideo={stagedVideo}
          sourceLanguage={sourceLanguage}
          errorMessage={errorMessage}
          samples={SAMPLE_CLIPS}
          fileInputRef={fileInputRef}
          onSelectFile={handleSelectFile}
          onClearStaged={handleClearStaged}
          onSourceLanguageChange={setSourceLanguage}
          onGenerateSubtitles={handleGenerateSubtitles}
          onOpenSample={handleOpenSample}
          onDismissError={() => setErrorMessage(null)}
        />
      ) : null}

      {mode === "processing" && stagedVideo ? (
        <ProcessingView
          video={stagedVideo}
          sourceLanguage={sourceLanguage}
          state={processingState}
          onCancel={handleCancelProcessing}
        />
      ) : null}

      {mode === "studio" && project ? (
        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
          {/* Compact Project Title Row */}
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
            <div className="min-w-0">
              <h1 className="font-display text-xl font-semibold tracking-tight text-[#F3F4F6] sm:text-2xl truncate">
                {project.title}
              </h1>
              <p className="mt-1 text-xs text-[#9CA3AF]">
                <span>{project.detectedLanguage}</span>
                <span className="mx-1.5 text-[#4B5563]" aria-hidden="true">
                  ·
                </span>
                <span>{project.formatLabel}</span>
                {project.duration > 0 ? (
                  <>
                    <span className="mx-1.5 text-[#4B5563]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatTimestamp(project.duration)}
                    </span>
                  </>
                ) : null}
                <span className="mx-1.5 text-[#4B5563]" aria-hidden="true">
                  ·
                </span>
                <span>{project.cues.length} Urdu subtitles</span>
                {project.isSample ? (
                  <>
                    <span className="mx-1.5 text-[#4B5563]" aria-hidden="true">
                      ·
                    </span>
                    <span>Interactive preview</span>
                  </>
                ) : null}
              </p>
            </div>
          </div>

          {/* 2-Column Studio Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_420px] items-start">
            <VideoPlayer
              project={project}
              currentTime={currentTime}
              isPlaying={isPlaying}
              style={subtitleStyle}
              seekVersion={seekVersion}
              seekTarget={seekTarget}
              onTimeChange={setCurrentTime}
              onPlayingChange={setIsPlaying}
              onDurationDetected={(dur) => {
                setProject((prev) =>
                  prev && prev.duration <= 0 ? { ...prev, duration: dur } : prev
                );
              }}
              onStyleChange={setSubtitleStyle}
            />

            <TranscriptPanel
              project={project}
              currentTime={currentTime}
              font={subtitleStyle.font}
              bilingualExport={bilingualExport}
              isExportingVideo={isExportingVideo}
              exportVideoProgress={exportVideoProgress}
              exportError={exportError}
              backgroundProgress={backgroundProgress}
              backgroundError={backgroundError}
              onStopBackgroundLoad={handleStopBackgroundLoad}
              onJumpToCue={handleJumpToCue}
              onUpdateUrduText={handleUpdateUrduText}
              onDeleteCue={handleDeleteCue}
              onAddCue={handleAddCue}
              onDownloadSrt={handleDownloadSrt}
              onDownloadVtt={handleDownloadVtt}
              onDownloadSubtitledVideo={handleDownloadSubtitledVideo}
              onCancelVideoExport={() => exportAbortRef.current?.abort()}
              onToggleBilingualExport={setBilingualExport}
              onCopyTranscript={handleCopyTranscript}
              copied={copied}
            />
          </div>
        </main>
      ) : null}

      <OfflineIndicator />
    </div>
  );
}
