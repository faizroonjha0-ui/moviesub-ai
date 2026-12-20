import { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Subtitles,
  Square,
  Languages,
} from "lucide-react";
import type {
  SubtitleCue,
  SubtitleFont,
  SubtitleSize,
  SubtitleStyle,
  VideoProject,
} from "../types/subtitle";
import { findActiveCue, formatTimestamp } from "../utils/subtitleUtils";
import { SampleBackdrop } from "./SampleBackdrop";

interface VideoPlayerProps {
  project: VideoProject;
  currentTime: number;
  isPlaying: boolean;
  style: SubtitleStyle;
  seekVersion: number;
  seekTarget: number;
  onTimeChange: (time: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onDurationDetected: (duration: number) => void;
  onStyleChange: (next: SubtitleStyle) => void;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const SIZE_OPTIONS: Array<{ value: SubtitleSize; label: string }> = [
  { value: "sm", label: "S" },
  { value: "md", label: "M" },
  { value: "lg", label: "L" },
  { value: "xl", label: "XL" },
];

export function VideoPlayer({
  project,
  currentTime,
  isPlaying,
  style,
  seekVersion,
  seekTarget,
  onTimeChange,
  onPlayingChange,
  onDurationDetected,
  onStyleChange,
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const currentTimeRef = useRef(currentTime);
  const lastSpokenCueRef = useRef<string | null>(null);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  currentTimeRef.current = currentTime;

  const activeCue: SubtitleCue | null = findActiveCue(project.cues, currentTime);
  const safeDuration = project.duration > 0 ? project.duration : 1;
  const progressPct = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));

  const stopSampleSpeech = () => {
    lastSpokenCueRef.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speech synthesis cancellation errors
      }
    }
  };

  // Sync external seek requests (e.g. clicking a transcript line)
  useEffect(() => {
    if (seekVersion === 0) return;
    const clamped = Math.max(0, Math.min(safeDuration, seekTarget));
    currentTimeRef.current = clamped;
    lastSpokenCueRef.current = null;
    if (videoRef.current) {
      videoRef.current.currentTime = clamped;
    } else if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    onTimeChange(clamped);
  }, [seekVersion, seekTarget, safeDuration, onTimeChange]);

  // Sync real <video> element volume, mute, playbackRate
  useEffect(() => {
    const v = videoRef.current;
    if (v) {
      v.volume = isMuted ? 0 : volume;
      v.muted = isMuted;
      return;
    }
    if ((isMuted || volume === 0) && typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }, [volume, isMuted]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = playbackRate;
  }, [playbackRate]);

  // Sample preview playback clock (ref-driven so rAF never resets per frame)
  useEffect(() => {
    if (project.videoUrl || !isPlaying) return;
    let last = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const deltaSec = Math.min(0.25, Math.max(0, (now - last) / 1000)) * playbackRate;
      last = now;
      const next = currentTimeRef.current + deltaSec;
      if (next >= safeDuration) {
        currentTimeRef.current = safeDuration;
        onTimeChange(safeDuration);
        onPlayingChange(false);
        return;
      }
      currentTimeRef.current = next;
      onTimeChange(next);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [project.videoUrl, isPlaying, playbackRate, safeDuration, onTimeChange, onPlayingChange]);

  // Speak sample dialogue lines synced to the active cue using browser SpeechSynthesis
  useEffect(() => {
    if (project.videoUrl) return;
    if (!isPlaying || isMuted || volume <= 0 || !activeCue?.originalText) {
      if (!isPlaying) {
        stopSampleSpeech();
      }
      return;
    }
    if (lastSpokenCueRef.current === activeCue.id) return;
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

    lastSpokenCueRef.current = activeCue.id;
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(activeCue.originalText);
      const lang = project.detectedLanguage.toLowerCase();
      utterance.lang = lang.startsWith("turk")
        ? "tr-TR"
        : lang.startsWith("span")
          ? "es-ES"
          : "en-US";
      utterance.volume = Math.max(0, Math.min(1, volume));
      utterance.rate = Math.max(0.6, Math.min(1.8, playbackRate));
      synth.speak(utterance);
    } catch {
      // Gracefully continue visual playback even if speech synthesis is unavailable
    }
  }, [project.videoUrl, project.detectedLanguage, isPlaying, isMuted, volume, playbackRate, activeCue]);

  // Cancel any sample speech on unmount or switching project
  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }
    };
  }, [project.id]);

  // Listen to fullscreen state changes
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const togglePlay = () => {
    const v = videoRef.current;
    if (v) {
      if (v.paused || v.ended) {
        if (v.ended) v.currentTime = 0;
        v.play().catch(() => {});
        onPlayingChange(true);
      } else {
        v.pause();
        onPlayingChange(false);
      }
      return;
    }

    // Sample preview toggle
    if (!isPlaying && currentTimeRef.current >= safeDuration - 0.1) {
      currentTimeRef.current = 0;
      lastSpokenCueRef.current = null;
      onTimeChange(0);
    }
    if (isPlaying) {
      stopSampleSpeech();
    }
    onPlayingChange(!isPlaying);
  };

  const handleSeekInput = (value: number) => {
    const clamped = Math.max(0, Math.min(safeDuration, value));
    currentTimeRef.current = clamped;
    if (videoRef.current) {
      videoRef.current.currentTime = clamped;
    } else {
      stopSampleSpeech();
    }
    onTimeChange(clamped);
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement === containerRef.current) {
      document.exitFullscreen().catch(() => {});
    } else {
      containerRef.current.requestFullscreen?.().catch(() => {});
    }
  };

  const urduSizeClass =
    style.size === "sm"
      ? "text-xs sm:text-base md:text-lg"
      : style.size === "lg"
        ? "text-base sm:text-2xl md:text-3xl"
        : style.size === "xl"
          ? "text-lg sm:text-3xl md:text-4xl"
          : "text-sm sm:text-xl md:text-2xl";

  const urduFontClass = style.font === "nastaliq" ? "font-urdu-nastaliq-sub" : "font-urdu-naskh-sub";

  return (
    <div className="flex flex-col gap-3">
      {/* Player Frame */}
      <div
        ref={containerRef}
        className="overflow-hidden rounded-2xl border border-[#242933] bg-[#06080B] shadow-xl flex flex-col"
      >
        {/* Video Viewport */}
        <div
          className="relative aspect-video w-full bg-[#06080B] select-none cursor-pointer group"
          onClick={togglePlay}
        >
          {project.videoUrl ? (
            <video
              ref={videoRef}
              src={project.videoUrl}
              playsInline
              className="h-full w-full object-contain"
              onLoadedMetadata={(e) => {
                const dur = e.currentTarget.duration;
                if (Number.isFinite(dur) && dur > 0) onDurationDetected(dur);
              }}
              onTimeUpdate={(e) => onTimeChange(e.currentTarget.currentTime)}
              onPlay={() => onPlayingChange(true)}
              onPause={() => onPlayingChange(false)}
              onEnded={() => onPlayingChange(false)}
            />
          ) : (
            <SampleBackdrop
              theme={project.sampleTheme || "turkish-harbor"}
              imageUrl={project.thumbnailUrl}
              title={project.title}
              playing={isPlaying}
              className="h-full w-full"
            />
          )}

          {/* Subtle center play affordance when paused */}
          {!isPlaying ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-8 sm:pb-10 bg-black/15 transition-opacity">
              <div className="flex h-12 w-12 sm:h-16 sm:w-16 items-center justify-center rounded-full bg-[#0B0D10]/75 border border-white/20 text-[#F3F4F6] backdrop-blur-sm">
                <Play className="h-5 w-5 sm:h-7 sm:w-7 fill-current ml-0.5 sm:ml-1" aria-hidden="true" />
              </div>
            </div>
          ) : null}

          {/* Live Bottom Urdu Subtitle Overlay */}
          {style.enabled && activeCue && (activeCue.urduText || activeCue.originalText) ? (
            <div
              data-testid="live-subtitle-overlay"
              className="pointer-events-none absolute inset-x-0 bottom-2 sm:bottom-5 z-10 flex flex-col items-center px-3 sm:px-8"
            >
              <div
                className={`max-w-[92%] sm:max-w-[88%] rounded-md sm:rounded-lg px-2.5 py-1 sm:px-4 sm:py-1.5 text-center transition-all duration-150 ${
                  style.showBackground
                    ? "bg-black/78 backdrop-blur-[2px]"
                    : "bg-transparent"
                }`}
                style={
                  style.showBackground
                    ? undefined
                    : {
                        textShadow:
                          "0 2px 10px rgba(0,0,0,0.95), 0 0 4px rgba(0,0,0,0.95)",
                      }
                }
              >
                {style.bilingual && activeCue.originalText ? (
                  <p
                    dir="ltr"
                    className="mb-0.5 text-[10px] sm:text-xs md:text-sm font-medium text-[#E5E7EB]/90 leading-tight"
                  >
                    {activeCue.originalText}
                  </p>
                ) : null}
                {activeCue.urduText ? (
                  <p
                    dir="rtl"
                    lang="ur"
                    className={`${urduFontClass} ${urduSizeClass} font-semibold text-white tracking-normal`}
                  >
                    {activeCue.urduText}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        {/* Transport Control Bar */}
        <div className="border-t border-[#1D222B] bg-[#13161B] px-3 py-2.5 sm:px-4">
          {/* Seek Bar with Cue Markers */}
          <div className="relative flex items-center h-5">
            <div className="pointer-events-none absolute inset-x-0 h-1 rounded-full bg-[#2A303C]">
              <div
                className="h-full rounded-full bg-[#E5A93C]"
                style={{ width: `${progressPct}%` }}
              />
              {project.cues.map((cue) => {
                const leftPct = Math.min(100, Math.max(0, (cue.start / safeDuration) * 100));
                return (
                  <span
                    key={cue.id}
                    className="absolute top-1/2 h-2 w-[2px] -translate-y-1/2 bg-[#FDE68A]/55"
                    style={{ left: `${leftPct}%` }}
                  />
                );
              })}
            </div>
            <input
              type="range"
              min={0}
              max={safeDuration}
              step={0.05}
              value={Math.min(currentTime, safeDuration)}
              onChange={(e) => handleSeekInput(Number(e.target.value))}
              aria-label="Seek video timeline"
              className="studio-range relative z-10 w-full"
            />
          </div>

          {/* Controls Row */}
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? "Pause video" : "Play video"}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#F3F4F6] hover:bg-[#1F242D] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C]"
              >
                {isPlaying ? (
                  <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="h-5 w-5 fill-current ml-0.5" aria-hidden="true" />
                )}
              </button>

              <span className="font-mono text-xs tabular-nums text-[#D1D5DB] whitespace-nowrap shrink-0">
                <span>{formatTimestamp(currentTime)}</span>
                <span className="mx-1 text-[#6B7280]">/</span>
                <span className="text-[#9CA3AF]">{formatTimestamp(safeDuration)}</span>
              </span>

              {/* Volume */}
              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsMuted((prev) => !prev)}
                  aria-label={isMuted || volume === 0 ? "Unmute audio" : "Mute audio"}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9CA3AF] hover:bg-[#1F242D] hover:text-[#F3F4F6] transition-colors cursor-pointer"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                <div className="relative flex items-center w-20 h-5">
                  <div className="pointer-events-none absolute inset-x-0 h-1 rounded-full bg-[#2A303C]">
                    <div
                      className="h-full rounded-full bg-[#E5A93C]"
                      style={{ width: `${(isMuted ? 0 : volume) * 100}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={(e) => {
                      const nextVol = Number(e.target.value);
                      setVolume(nextVol);
                      if (nextVol > 0 && isMuted) setIsMuted(false);
                    }}
                    aria-label="Volume"
                    className="studio-range relative z-10 w-full"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <label htmlFor="playback-speed" className="sr-only">
                Playback speed
              </label>
              <select
                id="playback-speed"
                value={playbackRate}
                onChange={(e) => setPlaybackRate(Number(e.target.value))}
                aria-label="Playback speed"
                className="rounded-lg border border-[#2A303C] bg-[#1A1E25] px-2 py-1.5 font-mono text-xs tabular-nums text-[#D1D5DB] focus:border-[#E5A93C] focus:outline-none cursor-pointer"
              >
                {SPEED_OPTIONS.map((spd) => (
                  <option key={spd} value={spd} className="bg-[#13161B]">
                    {spd}×
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9CA3AF] hover:bg-[#1F242D] hover:text-[#F3F4F6] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C]"
              >
                {isFullscreen ? (
                  <Minimize className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Maximize className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Subtitle Styling Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#242933] bg-[#13161B] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Subtitles ON/OFF */}
          <button
            type="button"
            onClick={() => onStyleChange({ ...style, enabled: !style.enabled })}
            aria-pressed={style.enabled}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              style.enabled
                ? "bg-[#E5A93C]/18 text-[#FDE68A] border border-[#E5A93C]/45"
                : "bg-[#1A1E25] text-[#9CA3AF] border border-[#2A303C] hover:text-[#F3F4F6]"
            }`}
          >
            <Subtitles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{style.enabled ? "Subtitles On" : "Subtitles Off"}</span>
          </button>

          {/* Dark Background Box Toggle */}
          <button
            type="button"
            onClick={() =>
              onStyleChange({ ...style, showBackground: !style.showBackground })
            }
            aria-pressed={style.showBackground}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              style.showBackground
                ? "bg-[#1F2530] text-[#F3F4F6] border border-[#3B4454]"
                : "bg-transparent text-[#9CA3AF] border border-[#2A303C] hover:text-[#F3F4F6]"
            }`}
          >
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{style.showBackground ? "Box On" : "Box Off"}</span>
          </button>

          {/* Bilingual Original + Urdu Toggle */}
          <button
            type="button"
            onClick={() => onStyleChange({ ...style, bilingual: !style.bilingual })}
            aria-pressed={style.bilingual}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              style.bilingual
                ? "bg-[#1F2530] text-[#F3F4F6] border border-[#3B4454]"
                : "bg-transparent text-[#9CA3AF] border border-[#2A303C] hover:text-[#F3F4F6]"
            }`}
          >
            <Languages className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Bilingual</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Font Family Selector */}
          <div className="flex items-center rounded-lg border border-[#2A303C] bg-[#0F1216] p-0.5">
            {(["nastaliq", "naskh"] as SubtitleFont[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => onStyleChange({ ...style, font: f })}
                aria-pressed={style.font === f}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  style.font === f
                    ? "bg-[#232934] text-[#F3F4F6]"
                    : "text-[#9CA3AF] hover:text-[#F3F4F6]"
                }`}
              >
                {f === "nastaliq" ? "Nastaliq" : "Naskh"}
              </button>
            ))}
          </div>

          {/* Font Size Segmented Control */}
          <div
            className="flex items-center rounded-lg border border-[#2A303C] bg-[#0F1216] p-0.5"
            role="group"
            aria-label="Subtitle font size"
          >
            {SIZE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onStyleChange({ ...style, size: opt.value })}
                aria-pressed={style.size === opt.value}
                aria-label={`Subtitle size ${opt.label}`}
                className={`rounded-md px-2 py-1 font-mono text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  style.size === opt.value
                    ? "bg-[#232934] text-[#E5A93C]"
                    : "text-[#9CA3AF] hover:text-[#F3F4F6]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
