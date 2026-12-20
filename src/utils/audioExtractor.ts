import { splitAudioWindows } from "./subtitleUtils";

export interface VideoProbeResult {
  duration: number;
  width: number;
  height: number;
  thumbnailUrl: string | null;
}

export interface AudioChunkPayload {
  base64: string;
  mimeType: string;
  offsetSeconds: number;
  durationSeconds: number;
}

export function probeVideoMetadata(file: File, objectUrl: string): Promise<VideoProbeResult> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    let settled = false;

    const finish = (result: VideoProbeResult) => {
      if (settled) return;
      settled = true;
      video.pause();
      video.removeAttribute("src");
      video.load();
      resolve(result);
    };

    const timeout = window.setTimeout(() => {
      finish({
        duration: Number.isFinite(video.duration) ? video.duration : 0,
        width: video.videoWidth || 0,
        height: video.videoHeight || 0,
        thumbnailUrl: null,
      });
    }, 8000);

    const captureFrame = () => {
      window.clearTimeout(timeout);
      let thumbnailUrl: string | null = null;
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        try {
          const maxWidth = 640;
          const scale = Math.min(1, maxWidth / video.videoWidth);
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
          canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            thumbnailUrl = canvas.toDataURL("image/jpeg", 0.8);
          }
        } catch {
          thumbnailUrl = null;
        }
      }
      finish({
        duration: Number.isFinite(video.duration) ? video.duration : 0,
        width: video.videoWidth || 0,
        height: video.videoHeight || 0,
        thumbnailUrl,
      });
    };

    video.onloadedmetadata = () => {
      const targetTime =
        Number.isFinite(video.duration) && video.duration > 1.5
          ? Math.min(1.2, video.duration * 0.2)
          : 0;
      if (targetTime > 0) {
        video.currentTime = targetTime;
      } else {
        captureFrame();
      }
    };

    video.onseeked = captureFrame;

    video.onerror = () => {
      window.clearTimeout(timeout);
      finish({ duration: 0, width: 0, height: 0, thumbnailUrl: null });
    };

    video.src = objectUrl;
  });
}

function encodeWavFromFloat32(samples: Float32Array, sampleRate: number): Uint8Array {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read the selected video file."));
    reader.readAsDataURL(file);
  });
}

function inferVideoMimeType(file: File): string {
  if (file.type && file.type.startsWith("video/")) {
    return file.type.split(";")[0].toLowerCase();
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mov")) return "video/quicktime";
  if (lower.endsWith(".mkv")) return "video/x-matroska";
  return "video/mp4";
}

const IN_MEMORY_DECODE_LIMIT_BYTES = 250 * 1024 * 1024; // 250 MB

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read extracted audio chunk."));
    reader.readAsDataURL(blob);
  });
}

function getPreferredAudioMime(): string {
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "audio/webm";
}

async function extractLargeVideoAudioStream(
  file: File,
  fallbackDuration: number,
  onProgress?: (progress: number, detail: string) => void,
  signal?: AbortSignal
): Promise<AudioChunkPayload[]> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error(
      "This browser cannot stream audio from large video files (> 250 MB). Try Chrome or Edge on desktop."
    );
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.src = objectUrl;
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Could not open this large video file in the browser."));
    });

    const totalDuration =
      Number.isFinite(video.duration) && video.duration > 0 ? video.duration : fallbackDuration;
    if (totalDuration <= 0) {
      throw new Error("Could not determine video duration for streaming audio extraction.");
    }

    const captureFn =
      (video as HTMLVideoElement & { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream })
        .captureStream ||
      (video as HTMLVideoElement & { mozCaptureStream?: () => MediaStream }).mozCaptureStream;

    let audioStream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;

    if (captureFn) {
      const fullStream = captureFn.call(video);
      const audioTracks = fullStream.getAudioTracks();
      if (audioTracks.length > 0) {
        audioStream = new MediaStream(audioTracks);
      }
    }

    if (!audioStream) {
      audioCtx = new AudioContext();
      const source = audioCtx.createMediaElementSource(video);
      const dest = audioCtx.createMediaStreamDestination();
      source.connect(dest);
      audioStream = dest.stream;
    }

    const mimeType = getPreferredAudioMime();
    const cleanMime = mimeType.split(";")[0];
    const speed = 8; // Record audio faster than real time without loading whole file into RAM
    const chunks: AudioChunkPayload[] = [];
    const windowRealSec = 45; // 45s windows emit first subtitles quickly without loading whole file into RAM
    const windows = splitAudioWindows(totalDuration, windowRealSec);

    try {
      for (let i = 0; i < windows.length; i += 1) {
        if (signal?.aborted) {
          throw new Error("Audio extraction cancelled.");
        }
        const w = windows[i];
        onProgress?.(
          Math.round((i / windows.length) * 95),
          `Streaming audio part ${i + 1} of ${windows.length}...`
        );

        video.currentTime = w.start;
        await new Promise<void>((resolve) => {
          const onSeeked = () => {
            video.removeEventListener("seeked", onSeeked);
            resolve();
          };
          video.addEventListener("seeked", onSeeked, { once: true });
          window.setTimeout(resolve, 1500);
        });

        const recorder = new MediaRecorder(audioStream, {
          mimeType,
          audioBitsPerSecond: 32_000,
        });
        const blobs: Blob[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) blobs.push(ev.data);
        };

        try {
          video.playbackRate = 12;
        } catch {
          video.playbackRate = speed;
        }
        video.muted = false;
        video.volume = 0.001;

        await new Promise<void>((resolve, reject) => {
          let stopped = false;
          const onAbort = () => {
            if (stopped) return;
            stopped = true;
            window.clearInterval(timer);
            video.pause();
            if (recorder.state !== "inactive") recorder.stop();
            reject(new Error("Audio extraction cancelled."));
          };

          const finishChunk = () => {
            if (stopped) return;
            stopped = true;
            signal?.removeEventListener("abort", onAbort);
            video.pause();
            if (recorder.state !== "inactive") {
              recorder.stop();
            } else {
              resolve();
            }
          };

          signal?.addEventListener("abort", onAbort, { once: true });
          recorder.onstop = () => {
            signal?.removeEventListener("abort", onAbort);
            resolve();
          };
          recorder.onerror = () => {
            signal?.removeEventListener("abort", onAbort);
            reject(new Error("Audio streaming failed for this video."));
          };

          const timer = window.setInterval(() => {
            if (video.ended || video.currentTime >= w.end - 0.15) {
              window.clearInterval(timer);
              finishChunk();
            }
          }, 150);

          recorder.start(500);
          video.play().catch((err) => {
            window.clearInterval(timer);
            signal?.removeEventListener("abort", onAbort);
            stopped = true;
            if (recorder.state !== "inactive") recorder.stop();
            reject(err);
          });
        });

        const audioBlob = new Blob(blobs, { type: cleanMime });
        if (audioBlob.size > 0) {
          chunks.push({
            base64: await blobToBase64(audioBlob),
            mimeType: cleanMime,
            offsetSeconds: w.start,
            durationSeconds: w.duration,
          });
        }
      }
    } finally {
      audioStream.getTracks().forEach((t) => t.stop());
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
    }

    onProgress?.(100, "Audio ready");
    if (chunks.length > 0) return chunks;
    throw new Error("No audio track could be extracted from this video file.");
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

export async function extractAudioChunks(
  file: File,
  fallbackDuration: number,
  onProgress?: (progress: number, detail: string) => void,
  signal?: AbortSignal
): Promise<AudioChunkPayload[]> {
  onProgress?.(10, "Reading media track...");

  // Use memory-safe streaming extraction for large videos (> 250 MB up to 4 GB)
  if (file.size > IN_MEMORY_DECODE_LIMIT_BYTES) {
    return extractLargeVideoAudioStream(file, fallbackDuration, onProgress, signal);
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

  if (AudioCtx) {
    let audioCtx: AudioContext | null = null;
    try {
      const arrayBuffer = await file.arrayBuffer();
      onProgress?.(35, "Decoding audio stream...");
      audioCtx = new AudioCtx();
      const decoded = await audioCtx.decodeAudioData(arrayBuffer);

      // 8 kHz mono cuts upload size in half while keeping speech crisp for AI recognition
      const targetRate = 8000;
      const totalDuration = decoded.duration;
      const totalSamples = Math.max(1, Math.ceil(totalDuration * targetRate));

      onProgress?.(60, "Compressing audio for fast upload...");
      const offline = new OfflineAudioContext(1, totalSamples, targetRate);
      const source = offline.createBufferSource();
      source.buffer = decoded;
      source.connect(offline.destination);
      source.start(0);
      const monoBuffer = await offline.startRendering();
      const monoSamples = monoBuffer.getChannelData(0);

      // 45-second windows keep payloads tiny (~700 KB) so first subtitles appear fast
      const windows = splitAudioWindows(totalDuration, 45);
      const chunks: AudioChunkPayload[] = [];

      for (let i = 0; i < windows.length; i += 1) {
        if (signal?.aborted) {
          throw new Error("Audio extraction cancelled.");
        }
        const w = windows[i];
        const startSample = Math.max(0, Math.floor(w.start * targetRate));
        const endSample = Math.min(monoSamples.length, Math.ceil(w.end * targetRate));
        const segment = monoSamples.subarray(startSample, endSample);
        const wavBytes = encodeWavFromFloat32(segment, targetRate);
        const wavBlob = new Blob([wavBytes.buffer as ArrayBuffer], { type: "audio/wav" });
        chunks.push({
          base64: await blobToBase64(wavBlob),
          mimeType: "audio/wav",
          offsetSeconds: w.start,
          durationSeconds: w.duration,
        });
        const pct = 65 + Math.round(((i + 1) / windows.length) * 35);
        onProgress?.(pct, `Prepared audio part ${i + 1} of ${windows.length}`);
      }

      if (chunks.length > 0) {
        return chunks;
      }
    } catch {
      // Fall through to direct video payload if browser cannot decode container audio (e.g. certain MKV codecs)
    } finally {
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
    }
  }

  // In-app fallback for containers the browser AudioContext cannot decode directly
  const maxDirectBytes = 20 * 1024 * 1024;
  if (file.size <= maxDirectBytes) {
    onProgress?.(70, "Preparing video stream directly...");
    const base64 = await fileToBase64(file);
    onProgress?.(100, "Ready to upload");
    return [
      {
        base64,
        mimeType: inferVideoMimeType(file),
        offsetSeconds: 0,
        durationSeconds: fallbackDuration > 0 ? fallbackDuration : 0,
      },
    ];
  }

  throw new Error(
    "This video codec could not be decoded in the browser and is larger than 20 MB. Please try a smaller clip or MP4/WebM file."
  );
}
