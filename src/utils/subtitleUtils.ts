import type { SubtitleCue } from "../types/subtitle";

export const SUPPORTED_EXTENSIONS = [".mp4", ".mov", ".mkv", ".webm"];
export const SUPPORTED_MIME_PREFIXES = [
  "video/mp4",
  "video/quicktime",
  "video/x-matroska",
  "video/webm",
];

export const MAX_VIDEO_BYTES = 4 * 1024 * 1024 * 1024; // 4 GB

export interface FileValidationResult {
  valid: boolean;
  formatLabel: string;
  error?: string;
}

export function getFileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  if (dot < 0) return "";
  return fileName.slice(dot).toLowerCase();
}

export function validateVideoFile(file: {
  name: string;
  type: string;
  size: number;
}): FileValidationResult {
  const ext = getFileExtension(file.name);
  const mime = (file.type || "").toLowerCase();
  const extValid = SUPPORTED_EXTENSIONS.includes(ext);
  const mimeValid = SUPPORTED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix));

  if (!extValid && !mimeValid) {
    return {
      valid: false,
      formatLabel: ext ? ext.slice(1).toUpperCase() : "Unknown",
      error: "Please upload an MP4, MOV, MKV, or WebM video file.",
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      formatLabel: ext ? ext.slice(1).toUpperCase() : "VIDEO",
      error: "This file appears to be empty. Please choose a valid video file.",
    };
  }

  if (file.size > MAX_VIDEO_BYTES) {
    return {
      valid: false,
      formatLabel: ext ? ext.slice(1).toUpperCase() : "VIDEO",
      error: "File size exceeds 4 GB. Please trim or compress the video first.",
    };
  }

  const label = ext
    ? ext.slice(1).toUpperCase()
    : mime.includes("quicktime")
      ? "MOV"
      : mime.includes("matroska")
        ? "MKV"
        : mime.includes("webm")
          ? "WEBM"
          : "MP4";

  return { valid: true, formatLabel: label };
}

export function formatTimestamp(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function formatCueTime(totalSeconds: number, decimalSeparator: "," | "."): string {
  const safeMs = Number.isFinite(totalSeconds) ? Math.max(0, Math.round(totalSeconds * 1000)) : 0;
  const hours = Math.floor(safeMs / 3_600_000);
  const minutes = Math.floor((safeMs % 3_600_000) / 60_000);
  const seconds = Math.floor((safeMs % 60_000) / 1000);
  const millis = safeMs % 1000;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}${decimalSeparator}${String(millis).padStart(3, "0")}`;
}

export function formatSrtTime(totalSeconds: number): string {
  return formatCueTime(totalSeconds, ",");
}

export function formatVttTime(totalSeconds: number): string {
  return formatCueTime(totalSeconds, ".");
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const precision = value >= 100 || unitIndex === 0 ? 0 : 1;
  return `${value.toFixed(precision)} ${units[unitIndex]}`;
}

export function normalizeCues(cues: SubtitleCue[]): SubtitleCue[] {
  return cues
    .map((cue, index) => {
      const start = Number.isFinite(cue.start) ? Math.max(0, cue.start) : 0;
      const rawEnd = Number.isFinite(cue.end) ? cue.end : start + 2;
      const end = rawEnd > start ? rawEnd : start + 1;
      return {
        id: cue.id?.trim() || `cue-${index + 1}`,
        start: Number(start.toFixed(2)),
        end: Number(end.toFixed(2)),
        originalText: cue.originalText?.trim() || "",
        urduText: cue.urduText?.trim() || "",
      };
    })
    .sort((a, b) => a.start - b.start || a.end - b.end);
}

export function findActiveCue(
  cues: SubtitleCue[],
  currentTime: number
): SubtitleCue | null {
  if (!Number.isFinite(currentTime) || cues.length === 0) return null;
  for (let i = 0; i < cues.length; i += 1) {
    const cue = cues[i];
    if (currentTime >= cue.start && currentTime <= cue.end) {
      return cue;
    }
  }
  return null;
}

export function generateSrt(cues: SubtitleCue[], includeOriginal = false): string {
  const ordered = normalizeCues(cues).filter((cue) => cue.urduText || cue.originalText);
  return ordered
    .map((cue, index) => {
      const lines = [
        String(index + 1),
        `${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}`,
      ];
      if (includeOriginal && cue.originalText) {
        lines.push(cue.originalText);
      }
      if (cue.urduText) {
        lines.push(cue.urduText);
      } else if (cue.originalText && !includeOriginal) {
        lines.push(cue.originalText);
      }
      return lines.join("\n");
    })
    .join("\n\n")
    .concat(ordered.length > 0 ? "\n" : "");
}

export function generateVtt(cues: SubtitleCue[], includeOriginal = false): string {
  const ordered = normalizeCues(cues).filter((cue) => cue.urduText || cue.originalText);
  const body = ordered
    .map((cue) => {
      const lines = [`${formatVttTime(cue.start)} --> ${formatVttTime(cue.end)}`];
      if (includeOriginal && cue.originalText) {
        lines.push(cue.originalText);
      }
      if (cue.urduText) {
        lines.push(cue.urduText);
      } else if (cue.originalText && !includeOriginal) {
        lines.push(cue.originalText);
      }
      return lines.join("\n");
    })
    .join("\n\n");

  return body ? `WEBVTT\n\n${body}\n` : "WEBVTT\n";
}

export function stripFileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

export function splitAudioWindows(
  totalDuration: number,
  windowSeconds = 120
): Array<{ start: number; end: number; duration: number }> {
  if (!Number.isFinite(totalDuration) || totalDuration <= 0) return [];
  const safeWindow = Math.max(15, windowSeconds);
  const windows: Array<{ start: number; end: number; duration: number }> = [];
  let cursor = 0;
  while (cursor < totalDuration) {
    const end = Math.min(totalDuration, cursor + safeWindow);
    const duration = end - cursor;
    // Merge very tiny trailing slivers (< 3s) into previous window when possible
    if (duration < 3 && windows.length > 0) {
      windows[windows.length - 1].end = end;
      windows[windows.length - 1].duration = end - windows[windows.length - 1].start;
    } else {
      windows.push({
        start: Number(cursor.toFixed(3)),
        end: Number(end.toFixed(3)),
        duration: Number(duration.toFixed(3)),
      });
    }
    cursor = end;
  }
  return windows;
}

export function filterCues(cues: SubtitleCue[], query: string): SubtitleCue[] {
  const q = query.trim().toLowerCase();
  if (!q) return cues;
  return cues.filter(
    (cue) =>
      cue.urduText.toLowerCase().includes(q) ||
      cue.originalText.toLowerCase().includes(q) ||
      formatTimestamp(cue.start).includes(q)
  );
}
