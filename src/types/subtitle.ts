export type SourceLanguage = "auto" | "Turkish" | "Spanish" | "English";

export type SubtitleFont = "nastaliq" | "naskh";

export type SubtitleSize = "sm" | "md" | "lg" | "xl";

export interface SubtitleCue {
  id: string;
  start: number;
  end: number;
  originalText: string;
  urduText: string;
}

export interface SubtitleStyle {
  enabled: boolean;
  size: SubtitleSize;
  showBackground: boolean;
  font: SubtitleFont;
  bilingual: boolean;
}

export type ProcessingStage =
  | "extracting"
  | "uploading"
  | "transcribing"
  | "translating";

export interface ProcessingState {
  stage: ProcessingStage;
  progress: number;
  detail: string;
}

export interface StagedVideo {
  file: File;
  objectUrl: string;
  name: string;
  size: number;
  duration: number;
  width: number;
  height: number;
  thumbnailUrl: string | null;
  formatLabel: string;
}

export interface VideoProject {
  id: string;
  title: string;
  fileName: string;
  sourceLanguage: SourceLanguage;
  detectedLanguage: string;
  duration: number;
  videoUrl: string | null;
  thumbnailUrl: string | null;
  formatLabel: string;
  fileSize?: number;
  cues: SubtitleCue[];
  isSample?: boolean;
  sampleTheme?: "turkish-harbor" | "spanish-courtyard" | "english-studio";
  sampleDescription?: string;
}

export interface SampleClip {
  id: string;
  title: string;
  fileName: string;
  language: Exclude<SourceLanguage, "auto">;
  duration: number;
  formatLabel: string;
  theme: "turkish-harbor" | "spanish-courtyard" | "english-studio";
  imageUrl: string | null;
  description: string;
  cues: SubtitleCue[];
}
