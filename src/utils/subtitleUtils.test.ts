import test from "node:test";
import assert from "node:assert/strict";
import {
  validateVideoFile,
  formatTimestamp,
  formatSrtTime,
  formatVttTime,
  formatFileSize,
  generateSrt,
  generateVtt,
  findActiveCue,
  normalizeCues,
  splitAudioWindows,
  filterCues,
  stripFileExtension,
} from "./subtitleUtils";

const sampleCues = [
  {
    id: "c1",
    start: 1.5,
    end: 4.25,
    originalText: "Merhaba, nasılsınız?",
    urduText: "السلام علیکم، آپ کیسے ہیں؟",
  },
  {
    id: "c2",
    start: 5,
    end: 8.75,
    originalText: "Bugün hava çok güzel.",
    urduText: "آج موسم بہت خوبصورت ہے۔",
  },
];

test("validateVideoFile accepts supported formats and rejects others", () => {
  assert.equal(validateVideoFile({ name: "clip.mp4", type: "video/mp4", size: 1024 }).valid, true);
  assert.equal(validateVideoFile({ name: "scene.MOV", type: "video/quicktime", size: 2048 }).formatLabel, "MOV");
  assert.equal(validateVideoFile({ name: "movie.mkv", type: "", size: 4096 }).formatLabel, "MKV");
  assert.equal(validateVideoFile({ name: "talk.webm", type: "video/webm", size: 1024 }).valid, true);

  const badExt = validateVideoFile({ name: "notes.pdf", type: "application/pdf", size: 100 });
  assert.equal(badExt.valid, false);

  const emptyFile = validateVideoFile({ name: "empty.mp4", type: "video/mp4", size: 0 });
  assert.equal(emptyFile.valid, false);

  const fourGb = 4 * 1024 * 1024 * 1024;
  assert.equal(validateVideoFile({ name: "movie.mp4", type: "video/mp4", size: fourGb }).valid, true);
  const overFourGb = validateVideoFile({ name: "huge.mp4", type: "video/mp4", size: fourGb + 1 });
  assert.equal(overFourGb.valid, false);
  assert.match(overFourGb.error || "", /4 GB/);
});

test("timestamp formatters produce expected player, SRT, and VTT formats", () => {
  assert.equal(formatTimestamp(65), "01:05");
  assert.equal(formatTimestamp(3661), "01:01:01");
  assert.equal(formatSrtTime(1.5), "00:00:01,500");
  assert.equal(formatSrtTime(3723.045), "01:02:03,045");
  assert.equal(formatVttTime(1.5), "00:00:01.500");
  assert.equal(formatVttTime(3723.045), "01:02:03.045");
});

test("generateSrt and generateVtt emit valid UTF-8 Urdu subtitle files", () => {
  const srt = generateSrt(sampleCues);
  assert.match(srt, /^1\n00:00:01,500 --> 00:00:04,250\nالسلام علیکم، آپ کیسے ہیں؟/);
  assert.match(srt, /\n\n2\n00:00:05,000 --> 00:00:08,750\nآج موسم بہت خوبصورت ہے۔\n$/);

  const vtt = generateVtt(sampleCues);
  assert.match(vtt, /^WEBVTT\n\n00:00:01\.500 --> 00:00:04\.250\nالسلام علیکم، آپ کیسے ہیں؟/);

  const bilingualVtt = generateVtt(sampleCues, true);
  assert.match(bilingualVtt, /Merhaba, nasılsınız\?\nالسلام علیکم، آپ کیسے ہیں؟/);
});

test("findActiveCue returns matching cue within range and null in gaps", () => {
  assert.equal(findActiveCue(sampleCues, 0.5), null);
  assert.equal(findActiveCue(sampleCues, 2.0)?.id, "c1");
  assert.equal(findActiveCue(sampleCues, 4.6), null);
  assert.equal(findActiveCue(sampleCues, 6.0)?.id, "c2");
});

test("normalizeCues sorts cues and fixes invalid end times", () => {
  const normalized = normalizeCues([
    { id: "b", start: 10, end: 9, originalText: "Late", urduText: "دیر" },
    { id: "a", start: -2, end: 3, originalText: "Early", urduText: "جلدی" },
  ]);
  assert.equal(normalized[0].id, "a");
  assert.equal(normalized[0].start, 0);
  assert.equal(normalized[1].id, "b");
  assert.equal(normalized[1].end, 11);
});

test("splitAudioWindows partitions long clips cleanly and merges tiny tails", () => {
  const single = splitAudioWindows(45, 120);
  assert.equal(single.length, 1);
  assert.equal(single[0].duration, 45);

  const multi = splitAudioWindows(242, 120);
  assert.equal(multi.length, 2);
  assert.equal(multi[1].end, 242);

  const three = splitAudioWindows(270, 120);
  assert.equal(three.length, 3);
  assert.equal(three[2].start, 240);
  assert.equal(three[2].duration, 30);
});

test("filterCues and file helpers work cleanly", () => {
  assert.equal(filterCues(sampleCues, "موسم").length, 1);
  assert.equal(filterCues(sampleCues, "merhaba").length, 1);
  assert.equal(filterCues(sampleCues, "00:05").length, 1);
  assert.equal(formatFileSize(1536), "1.5 KB");
  assert.equal(stripFileExtension("drama.episode.mp4"), "drama.episode");
});
