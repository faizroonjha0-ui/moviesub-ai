import type { SubtitleCue, SubtitleStyle } from "../types/subtitle";
import { findActiveCue } from "./subtitleUtils";

export interface BurnOptions {
  videoUrl: string;
  cues: SubtitleCue[];
  style: SubtitleStyle;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

function getPreferredVideoMime(): string {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "video/webm";
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export async function exportVideoWithBurnedSubtitles({
  videoUrl,
  cues,
  style,
  onProgress,
  signal,
}: BurnOptions): Promise<Blob> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("Your browser does not support in-app video export. Use SRT or VTT export instead.");
  }

  // Ensure Urdu web fonts are ready before drawing to canvas
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const video = document.createElement("video");
  video.src = videoUrl;
  video.crossOrigin = "anonymous";
  video.playsInline = true;
  video.muted = false;
  video.volume = 1;

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error("Could not load video for export."));
  });

  const width = Math.min(1280, video.videoWidth || 1280);
  const scale = width / (video.videoWidth || 1280);
  const height = Math.max(2, Math.round((video.videoHeight || 720) * scale));
  const duration = video.duration || 1;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to initialize video canvas.");
  }

  const canvasStream = canvas.captureStream(30);
  let audioCtx: AudioContext | null = null;

  try {
    const captureFn =
      (video as HTMLVideoElement & { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream })
        .captureStream ||
      (video as HTMLVideoElement & { mozCaptureStream?: () => MediaStream }).mozCaptureStream;
    if (captureFn) {
      const videoStream = captureFn.call(video);
      videoStream.getAudioTracks().forEach((track) => canvasStream.addTrack(track));
    } else {
      audioCtx = new AudioContext();
      const source = audioCtx.createMediaElementSource(video);
      const dest = audioCtx.createMediaStreamDestination();
      source.connect(dest);
      dest.stream.getAudioTracks().forEach((track) => canvasStream.addTrack(track));
    }
  } catch {
    // Export video cleanly even if audio track capture is unavailable in this browser
  }

  const mimeType = getPreferredVideoMime();
  const recorder = new MediaRecorder(canvasStream, {
    mimeType,
    videoBitsPerSecond: 3_500_000,
  });

  const recordedChunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      recordedChunks.push(event.data);
    }
  };

  const fontSizeFactor =
    style.size === "sm" ? 0.032 : style.size === "lg" ? 0.048 : style.size === "xl" ? 0.056 : 0.04;
  const urduFontSize = Math.max(18, Math.round(height * fontSizeFactor));
  const originalFontSize = Math.max(13, Math.round(urduFontSize * 0.56));
  const fontFamily =
    style.font === "nastaliq"
      ? '"Noto Nastaliq Urdu", "Noto Sans Arabic", serif'
      : '"Noto Sans Arabic", "Noto Nastaliq Urdu", sans-serif';
  const urduLineHeight =
    style.font === "nastaliq" ? urduFontSize * 2.0 : urduFontSize * 1.5;

  const drawFrame = () => {
    ctx.drawImage(video, 0, 0, width, height);
    const cue = findActiveCue(cues, video.currentTime);
    if (!cue || (!cue.urduText && !cue.originalText)) return;

    const maxTextWidth = width * 0.84;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Draw original line if bilingual enabled
    ctx.font = `500 ${originalFontSize}px "DM Sans", sans-serif`;
    const originalLines =
      style.bilingual && cue.originalText
        ? wrapTextLines(ctx, cue.originalText, maxTextWidth)
        : [];

    ctx.font = `600 ${urduFontSize}px ${fontFamily}`;
    const urduLines = cue.urduText
      ? wrapTextLines(ctx, cue.urduText, maxTextWidth)
      : [];

    const origLineH = originalFontSize * 1.35;
    const totalOrigH = originalLines.length * origLineH;
    const totalUrduH = urduLines.length * urduLineHeight;
    const gap = originalLines.length > 0 && urduLines.length > 0 ? Math.round(height * 0.01) : 0;
    const totalH = totalOrigH + gap + totalUrduH;

    let maxMeasuredW = 0;
    ctx.font = `500 ${originalFontSize}px "DM Sans", sans-serif`;
    for (const line of originalLines) {
      maxMeasuredW = Math.max(maxMeasuredW, ctx.measureText(line).width);
    }
    ctx.font = `600 ${urduFontSize}px ${fontFamily}`;
    for (const line of urduLines) {
      maxMeasuredW = Math.max(maxMeasuredW, ctx.measureText(line).width);
    }

    const padX = Math.round(urduFontSize * 0.75);
    const padY = Math.round(urduFontSize * 0.35);
    const bottomMargin = Math.round(height * 0.055);
    const boxW = Math.min(width * 0.92, maxMeasuredW + padX * 2);
    const boxH = totalH + padY * 2;
    const boxX = (width - boxW) / 2;
    const boxY = height - bottomMargin - boxH;

    if (style.showBackground) {
      ctx.fillStyle = "rgba(8, 10, 14, 0.78)";
      drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 10);
      ctx.fill();
    }

    let cursorY = boxY + padY;

    if (originalLines.length > 0) {
      ctx.font = `500 ${originalFontSize}px "DM Sans", sans-serif`;
      ctx.direction = "ltr";
      ctx.fillStyle = "rgba(229, 231, 235, 0.9)";
      if (!style.showBackground) {
        ctx.shadowColor = "rgba(0, 0, 0, 0.95)";
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;
      } else {
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
      }
      for (const line of originalLines) {
        ctx.fillText(line, width / 2, cursorY + origLineH / 2);
        cursorY += origLineH;
      }
      cursorY += gap;
    }

    if (urduLines.length > 0) {
      ctx.font = `600 ${urduFontSize}px ${fontFamily}`;
      ctx.direction = "rtl";
      ctx.fillStyle = "#FFFFFF";
      if (!style.showBackground) {
        ctx.shadowColor = "rgba(0, 0, 0, 0.95)";
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 2;
      } else {
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
      }
      for (const line of urduLines) {
        ctx.fillText(line, width / 2, cursorY + urduLineHeight / 2);
        cursorY += urduLineHeight;
      }
    }

    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
  };

  return new Promise<Blob>((resolve, reject) => {
    let rafId = 0;
    let cancelled = false;

    const cleanup = () => {
      window.cancelAnimationFrame(rafId);
      video.pause();
      video.removeAttribute("src");
      video.load();
      canvasStream.getTracks().forEach((t) => t.stop());
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
    };

    const onAbort = () => {
      cancelled = true;
      if (recorder.state !== "inactive") {
        recorder.stop();
      }
      cleanup();
      reject(new Error("Video export cancelled."));
    };

    signal?.addEventListener("abort", onAbort, { once: true });

    recorder.onstop = () => {
      signal?.removeEventListener("abort", onAbort);
      cleanup();
      if (cancelled) return;
      onProgress?.(100);
      resolve(new Blob(recordedChunks, { type: "video/webm" }));
    };

    recorder.onerror = () => {
      signal?.removeEventListener("abort", onAbort);
      cleanup();
      reject(new Error("Failed while encoding the subtitled video."));
    };

    const loop = () => {
      if (cancelled) return;
      drawFrame();
      onProgress?.(Math.min(99, Math.round((video.currentTime / duration) * 100)));
      if (video.ended) {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
        return;
      }
      rafId = window.requestAnimationFrame(loop);
    };

    video.onended = () => {
      drawFrame();
      if (recorder.state !== "inactive") {
        recorder.stop();
      }
    };

    video.currentTime = 0;
    recorder.start(250);
    video
      .play()
      .then(() => {
        rafId = window.requestAnimationFrame(loop);
      })
      .catch(() => {
        onAbort();
      });
  });
}
