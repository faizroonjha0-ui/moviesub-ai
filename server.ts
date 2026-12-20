import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const ALLOWED_SOURCE_LANGUAGES = new Set(["auto", "Turkish", "Spanish", "English"]);
const ALLOWED_MEDIA_MIME_TYPES = new Set([
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/mp3",
  "audio/mpeg",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/webm",
  "audio/ogg",
  "audio/flac",
  "audio/aac",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-matroska",
]);

const MAX_BASE64_CHARS = 36 * 1024 * 1024; // ~27MB decoded binary cap

interface RawSegment {
  start: number;
  end: number;
  originalText: string;
}

interface TranslatedSegment {
  id: string;
  urduText: string;
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);
      const isRetryable =
        message.includes("429") ||
        message.includes("503") ||
        message.includes("500") ||
        message.includes("UNAVAILABLE") ||
        message.includes("RESOURCE_EXHAUSTED") ||
        message.includes("fetch failed");

      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }

      const delayMs = 800 * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function getSafeErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : "Processing failed.";

  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 503,
      message: "The AI service is not configured yet. Please check the API key in Settings > Secrets.",
    };
  }
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return {
      status: 403,
      message: "The configured API key could not be authorized. Please verify it in Settings > Secrets.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message: "The AI service is temporarily busy or out of quota. Please wait a moment and try again.",
    };
  }
  if (raw.includes("INVALID_ARGUMENT") || raw.includes("400")) {
    return {
      status: 400,
      message: "This media format or audio clip could not be processed. Try converting the video to MP4 or WebM.",
    };
  }
  return {
    status: 502,
    message: "Unable to process this video right now. Please try again.",
  };
}

function normalizeLanguageName(lang: unknown, fallback: string): string {
  if (typeof lang !== "string") return fallback === "auto" ? "Unknown" : fallback;
  const lower = lang.trim().toLowerCase();
  if (lower.startsWith("turk") || lower === "tr") return "Turkish";
  if (lower.startsWith("span") || lower.includes("español") || lower === "es") return "Spanish";
  if (lower.startsWith("eng") || lower === "en") return "English";
  return lang.trim() || (fallback === "auto" ? "Unknown" : fallback);
}

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "50mb" }));

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.post("/api/process-chunk", async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const mediaBase64 = typeof body.mediaBase64 === "string" ? body.mediaBase64.trim() : "";
    const mimeType = typeof body.mimeType === "string" ? body.mimeType.trim().toLowerCase().split(";")[0] : "";
    const sourceLanguage =
      typeof body.sourceLanguage === "string" && ALLOWED_SOURCE_LANGUAGES.has(body.sourceLanguage)
        ? body.sourceLanguage
        : "auto";
    const offsetSeconds =
      typeof body.offsetSeconds === "number" && Number.isFinite(body.offsetSeconds) && body.offsetSeconds >= 0
        ? body.offsetSeconds
        : 0;
    const durationSeconds =
      typeof body.durationSeconds === "number" && Number.isFinite(body.durationSeconds) && body.durationSeconds > 0
        ? body.durationSeconds
        : 0;

    if (!mediaBase64) {
      res.status(400).json({ error: "No audio or video data was provided." });
      return;
    }
    if (mediaBase64.length > MAX_BASE64_CHARS) {
      res.status(413).json({ error: "The audio chunk exceeds the maximum upload size." });
      return;
    }
    if (!ALLOWED_MEDIA_MIME_TYPES.has(mimeType)) {
      res.status(400).json({ error: `Unsupported media format: ${mimeType || "unknown"}.` });
      return;
    }
    if (!/^[A-Za-z0-9+/=]+$/.test(mediaBase64.slice(0, 256))) {
      res.status(400).json({ error: "Invalid base64 media payload." });
      return;
    }

    const mediaBlockType: "video" | "audio" = mimeType.startsWith("video/") ? "video" : "audio";
    const languageGuidance =
      sourceLanguage === "auto"
        ? "Detect whether the spoken language is Turkish, Spanish, or English (or another language if spoken)."
        : `The spoken language is ${sourceLanguage}.`;

    const prompt = [
      `Transcribe and translate all spoken dialogue in this ${mediaBlockType} clip to natural conversational Urdu script (اردو) with timestamps in seconds (0.0 to ${durationSeconds > 0 ? durationSeconds.toFixed(1) : "end"}).`,
      languageGuidance,
      "Keep cues 1–6s (max ~14 words). orig = exact spoken text. urdu = natural Urdu script only (never Roman Urdu), preserving tone (آپ/تم). Empty array if no speech.",
    ].join("\n");

    const buildInteractionRequest = (model: string) => ({
      model,
      system_instruction:
        "Fast film subtitler. Return spoken dialogue timestamps with exact original text and natural Urdu script translation strictly as JSON.",
      input: [
        {
          type: mediaBlockType,
          mime_type: mimeType,
          data: mediaBase64,
        },
        {
          type: "text" as const,
          text: prompt,
        },
      ],
      response_format: {
        type: "text" as const,
        mime_type: "application/json" as const,
        schema: {
          type: "object",
          properties: {
            language: { type: "string" },
            segments: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  start: { type: "number" },
                  end: { type: "number" },
                  orig: { type: "string" },
                  urdu: { type: "string" },
                },
                required: ["start", "end", "orig", "urdu"],
              },
            },
          },
          required: ["language", "segments"],
        },
      },
      generation_config: {
        thinking_level: "minimal" as const,
      },
      store: false,
    });

    const interaction = await withRetry(async () => {
      try {
        return await ai.interactions.create(buildInteractionRequest("gemini-3.5-flash-lite"));
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        const shouldFallback =
          msg.includes("404") ||
          msg.includes("NOT_FOUND") ||
          msg.includes("INVALID_ARGUMENT") ||
          msg.includes("400");
        if (!shouldFallback) throw primaryErr;
        return await ai.interactions.create(buildInteractionRequest("gemini-helium"));
      }
    });

    const rawText = interaction.output_text?.trim() || "";
    if (!rawText) {
      res.status(502).json({ error: "No subtitle response was returned. Please try again." });
      return;
    }

    let parsed: { language?: unknown; detectedLanguage?: unknown; segments?: unknown };
    try {
      parsed = JSON.parse(rawText) as {
        language?: unknown;
        detectedLanguage?: unknown;
        segments?: unknown;
      };
    } catch {
      res.status(502).json({ error: "The subtitle output could not be parsed. Please retry." });
      return;
    }

    const detectedLanguage = normalizeLanguageName(
      parsed.language ?? parsed.detectedLanguage,
      sourceLanguage
    );
    const rawSegments = Array.isArray(parsed.segments) ? parsed.segments : [];

    const cleaned = rawSegments
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
      .map((item) => {
        const originalText =
          typeof item.orig === "string"
            ? item.orig.trim()
            : typeof item.originalText === "string"
              ? item.originalText.trim()
              : "";
        const urduText =
          typeof item.urdu === "string"
            ? item.urdu.trim()
            : typeof item.urduText === "string"
              ? item.urduText.trim()
              : "";
        let start = typeof item.start === "number" && Number.isFinite(item.start) ? item.start : 0;
        let end = typeof item.end === "number" && Number.isFinite(item.end) ? item.end : start + 2;

        start = Math.max(0, start);
        if (durationSeconds > 0) {
          start = Math.min(start, Math.max(0, durationSeconds - 0.1));
          end = Math.min(end, durationSeconds);
        }
        if (end <= start) {
          end = start + 1.2;
        }

        return {
          start: Number((offsetSeconds + start).toFixed(2)),
          end: Number((offsetSeconds + end).toFixed(2)),
          originalText,
          urduText,
        };
      })
      .filter((seg) => seg.originalText.length > 0 || seg.urduText.length > 0);

    res.json({
      detectedLanguage,
      segments: cleaned,
    });
  } catch (err) {
    const safe = getSafeErrorMessage(err);
    res.status(safe.status).json({ error: safe.message });
  }
});

app.post("/api/transcribe", async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const mediaBase64 = typeof body.mediaBase64 === "string" ? body.mediaBase64.trim() : "";
    const mimeType = typeof body.mimeType === "string" ? body.mimeType.trim().toLowerCase().split(";")[0] : "";
    const sourceLanguage =
      typeof body.sourceLanguage === "string" && ALLOWED_SOURCE_LANGUAGES.has(body.sourceLanguage)
        ? body.sourceLanguage
        : "auto";
    const offsetSeconds =
      typeof body.offsetSeconds === "number" && Number.isFinite(body.offsetSeconds) && body.offsetSeconds >= 0
        ? body.offsetSeconds
        : 0;
    const durationSeconds =
      typeof body.durationSeconds === "number" && Number.isFinite(body.durationSeconds) && body.durationSeconds > 0
        ? body.durationSeconds
        : 0;

    if (!mediaBase64) {
      res.status(400).json({ error: "No audio or video data was provided." });
      return;
    }
    if (mediaBase64.length > MAX_BASE64_CHARS) {
      res.status(413).json({ error: "The audio chunk exceeds the maximum upload size." });
      return;
    }
    if (!ALLOWED_MEDIA_MIME_TYPES.has(mimeType)) {
      res.status(400).json({ error: `Unsupported media format: ${mimeType || "unknown"}.` });
      return;
    }
    if (!/^[A-Za-z0-9+/=]+$/.test(mediaBase64.slice(0, 256))) {
      res.status(400).json({ error: "Invalid base64 media payload." });
      return;
    }

    const mediaBlockType = mimeType.startsWith("video/") ? "video" : "audio";
    const languageGuidance =
      sourceLanguage === "auto"
        ? "Detect whether the spoken language is Turkish, Spanish, or English (or another language if clearly spoken)."
        : `The spoken language is ${sourceLanguage}.`;

    const prompt = [
      `Transcribe all spoken dialogue in this ${mediaBlockType} clip into subtitle segments with accurate start and end timestamps in seconds relative to the start of THIS clip (0.0 to ${durationSeconds > 0 ? durationSeconds.toFixed(1) : "end"}).`,
      languageGuidance,
      "Rules:",
      "- Split dialogue into natural, readable subtitle phrases (roughly 1 to 6 seconds each, max ~14 words per cue).",
      "- Align start and end timestamps closely to when each phrase begins and ends speaking.",
      "- Preserve exact spoken words in the original language with proper punctuation.",
      "- Do not invent dialogue during silence or background music. If there is no speech, return an empty segments array.",
    ].join("\n");

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: "gemini-helium",
        system_instruction:
          "You are a precision film subtitling transcriptionist. Return accurate, cleanly segmented dialogue timestamps strictly as valid JSON matching the requested schema.",
        input: [
          {
            type: mediaBlockType,
            mime_type: mimeType,
            data: mediaBase64,
          },
          {
            type: "text",
            text: prompt,
          },
        ],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              detectedLanguage: {
                type: "string",
                description: "Detected spoken language name, e.g. Turkish, Spanish, or English.",
              },
              segments: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    start: {
                      type: "number",
                      description: "Cue start time in seconds relative to the start of this clip.",
                    },
                    end: {
                      type: "number",
                      description: "Cue end time in seconds relative to the start of this clip.",
                    },
                    originalText: {
                      type: "string",
                      description: "Accurate spoken dialogue text in its original language.",
                    },
                  },
                  required: ["start", "end", "originalText"],
                },
              },
            },
            required: ["detectedLanguage", "segments"],
          },
        },
        generation_config: {
          thinking_level: "low",
        },
        store: false,
      })
    );

    const rawText = interaction.output_text?.trim() || "";
    if (!rawText) {
      res.status(502).json({ error: "No transcription response was returned. Please try again." });
      return;
    }

    let parsed: { detectedLanguage?: unknown; segments?: unknown };
    try {
      parsed = JSON.parse(rawText) as { detectedLanguage?: unknown; segments?: unknown };
    } catch {
      res.status(502).json({ error: "The transcription output could not be parsed. Please retry." });
      return;
    }

    const detectedLanguage = normalizeLanguageName(parsed.detectedLanguage, sourceLanguage);
    const rawSegments = Array.isArray(parsed.segments) ? parsed.segments : [];

    const cleaned: RawSegment[] = rawSegments
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
      .map((item) => {
        const text = typeof item.originalText === "string" ? item.originalText.trim() : "";
        let start = typeof item.start === "number" && Number.isFinite(item.start) ? item.start : 0;
        let end = typeof item.end === "number" && Number.isFinite(item.end) ? item.end : start + 2;

        start = Math.max(0, start);
        if (durationSeconds > 0) {
          start = Math.min(start, Math.max(0, durationSeconds - 0.1));
          end = Math.min(end, durationSeconds);
        }
        if (end <= start) {
          end = start + 1.2;
        }

        return {
          start: Number((offsetSeconds + start).toFixed(2)),
          end: Number((offsetSeconds + end).toFixed(2)),
          originalText: text,
        };
      })
      .filter((seg) => seg.originalText.length > 0);

    res.json({
      detectedLanguage,
      segments: cleaned,
    });
  } catch (err) {
    const safe = getSafeErrorMessage(err);
    res.status(safe.status).json({ error: safe.message });
  }
});

app.post("/api/translate", async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const sourceLanguage =
      typeof body.sourceLanguage === "string" && body.sourceLanguage.trim()
        ? body.sourceLanguage.trim().slice(0, 40)
        : "auto";
    const incomingSegments = Array.isArray(body.segments) ? body.segments : [];

    if (incomingSegments.length === 0) {
      res.json({ translations: [] });
      return;
    }

    if (incomingSegments.length > 400) {
      res.status(400).json({ error: "Too many subtitle segments in a single request." });
      return;
    }

    const sanitized = incomingSegments
      .filter((s): s is Record<string, unknown> => Boolean(s) && typeof s === "object")
      .map((s) => ({
        id: typeof s.id === "string" ? s.id.trim().slice(0, 64) : "",
        originalText: typeof s.originalText === "string" ? s.originalText.trim().slice(0, 600) : "",
      }))
      .filter((s) => s.id.length > 0 && s.originalText.length > 0);

    if (sanitized.length === 0) {
      res.json({ translations: [] });
      return;
    }

    const systemInstruction = [
      "You are an expert literary and film subtitle translator specializing in natural, idiomatic Urdu (اردو).",
      "Translate dialogue lines accurately while preserving the speaker's conversational tone, emotion, politeness level (آپ / تم), and cultural nuance.",
      "Rules:",
      "- Write strictly in clear, standard Urdu script (Nastaliq-friendly phrasing, never Roman Urdu).",
      "- Keep translations concise and easy to read on screen as video subtitles.",
      "- Preserve every item's exact `id` and return one translation per input line.",
      "- Use surrounding lines for context so idioms, pronouns, and references flow naturally across the scene.",
    ].join("\n");

    const prompt = [
      `Source language: ${sourceLanguage}`,
      "Translate each dialogue segment into natural conversational Urdu:",
      JSON.stringify(sanitized),
    ].join("\n\n");

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: "gemini-helium",
        system_instruction: systemInstruction,
        input: prompt,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "array",
            items: {
              type: "object",
              properties: {
                id: { type: "string", description: "Exact matching segment id." },
                urduText: { type: "string", description: "Natural Urdu script subtitle translation." },
              },
              required: ["id", "urduText"],
            },
          },
        },
        generation_config: {
          thinking_level: "low",
        },
        store: false,
      })
    );

    const rawText = interaction.output_text?.trim() || "[]";
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      res.status(502).json({ error: "The Urdu translation output could not be parsed. Please retry." });
      return;
    }

    const translations: TranslatedSegment[] = (Array.isArray(parsed) ? parsed : [])
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
      .map((item) => ({
        id: typeof item.id === "string" ? item.id.trim() : "",
        urduText: typeof item.urduText === "string" ? item.urduText.trim() : "",
      }))
      .filter((item) => item.id.length > 0);

    res.json({ translations });
  } catch (err) {
    const safe = getSafeErrorMessage(err);
    res.status(safe.status).json({ error: safe.message });
  }
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`UrduSub AI server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
