import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";

import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";

import { STUDY_VOICES, studyAudioPath } from "../src/lib/study/voices.ts";
import {
  audioHash,
  MODEL_ID,
  speechText,
  toChunks,
  withAudioHash
} from "./study-audio.ts";

/** Characters per request; the voice's accent drifts in runs longer than 800 to 900 */
const MAX_CHUNK = 800;

/** Seconds of silence between two chunks, by what follows */
const PAUSE = { section: 2, paragraph: 0.6 };

const SAMPLE_RATE = 44_100;

/** Raw audio between the steps: 16-bit mono samples, which join without gaps */
const PCM = ["-f", "s16le", "-ar", String(SAMPLE_RATE), "-ac", "1"];

/** Evens out the voice: a compressor narrows its dynamics, then loudnorm sets the overall level */
const MASTERING = {
  /** Level in dB above which the compressor starts reducing gain; lower catches more of the voice */
  threshold: -24,
  /** How strongly gain above the threshold is reduced (3 means 3 dB in for 1 dB out) */
  ratio: 3,
  /** Milliseconds until the compressor reacts; longer lets consonants through untouched */
  attack: 30,
  /** Milliseconds until gain recovers; longer moves slower and avoids audible pumping */
  release: 400,
  /** Integrated loudness target in LUFS; spoken-word platforms aim near -16 */
  loudness: -16,
  /** Ceiling for true peaks in dBTP, headroom for the MP3 encode */
  truePeak: -1.5
};

const MASTERING_FILTER = [
  `acompressor=threshold=${MASTERING.threshold}dB:ratio=${MASTERING.ratio}:attack=${MASTERING.attack}:release=${MASTERING.release}:makeup=2`,
  `loudnorm=I=${MASTERING.loudness}:LRA=7:TP=${MASTERING.truePeak}`
].join(",");

const [slug, onlyVoice] = process.argv.slice(2);
if (!slug) throw new Error("Usage: npm run generate:audio -- <slug> [voice]");

/** A study post by its slug, or a page's spoken version by its name, such as `home` */
const postPath = [
  `src/content/study/${slug}.en.md`,
  `src/content/pages/${slug}.en.md`
].find(path => existsSync(path));
if (!postPath) throw new Error(`No post or page named "${slug}"`);
const file = await readFile(postPath, "utf8");
const text = speechText(file);
const client = new ElevenLabsClient();

await mkdir("public/audio", { recursive: true });

const voices = onlyVoice
  ? STUDY_VOICES.filter(voice => voice.id === onlyVoice)
  : STUDY_VOICES;
if (voices.length === 0) throw new Error(`No voice "${onlyVoice}" in STUDY_VOICES`);

for (const voice of voices) {
  // Every section starts its own chunk, so the pause before a heading has a fixed length
  const chunks = text.split(/\n\n(?=\[long pause\])/).flatMap(section =>
    toChunks(section, MAX_CHUNK, voice.deliveryTag).map((chunk, index) => ({
      chunk,
      pause: index === 0 ? PAUSE.section : PAUSE.paragraph
    }))
  );
  const parts: Buffer[] = [];

  // Each chunk starts fresh: conditioning it on the one before would carry a drift along
  for (const [index, { chunk, pause }] of chunks.entries()) {
    console.log(
      `${voice.label}: chunk ${index + 1}/${chunks.length} (${chunk.length} characters)`
    );
    const data = await client.textToDialogue.convert({
      inputs: [{ text: chunk, voiceId: voice.voiceId }],
      modelId: MODEL_ID,
      settings: voice.settings
    });
    if (index > 0) parts.push(silence(pause));
    parts.push(decode(Buffer.from(await new Response(data).arrayBuffer())));
  }

  const outPath = `public${studyAudioPath(slug, voice.id)}`;
  await writeFile(outPath, master(Buffer.concat(parts)));
  console.log(`Wrote ${outPath}`);
}

// The hash marks every voice as current, so a single-voice run leaves it alone
if (!onlyVoice) await writeFile(postPath, withAudioHash(file, audioHash(file)));

function silence(seconds: number): Buffer {
  return Buffer.alloc(Math.round(seconds * SAMPLE_RATE) * 2);
}

function decode(mp3: Buffer): Buffer {
  return ffmpeg(["-i", "pipe:0", ...PCM, "pipe:1"], mp3);
}

function master(pcm: Buffer): Buffer {
  return ffmpeg(
    [
      ...PCM,
      "-i",
      "pipe:0",
      "-af",
      MASTERING_FILTER,
      "-codec:a",
      "libmp3lame",
      "-b:a",
      "128k",
      "-f",
      "mp3",
      "pipe:1"
    ],
    pcm
  );
}

function ffmpeg(args: string[], input: Buffer): Buffer {
  const result = spawnSync("ffmpeg", args, { input, maxBuffer: 256 * 1024 * 1024 });
  if (result.status !== 0)
    throw new Error(`ffmpeg failed: ${result.stderr.toString()}`);
  return result.stdout;
}
