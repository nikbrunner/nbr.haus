import { createHash } from "node:crypto";

import matter from "gray-matter";

import { splitSources } from "../src/lib/study/sources.ts";
import { STUDY_VOICES } from "../src/lib/study/voices.ts";

export const MODEL_ID = "eleven_v4";

/** Names the voice misreads, as the IPA that Eleven v4 reads between slashes */
const PRONUNCIATIONS = {
  Campudus: "/ˈkampʊdʊs/",
  ImFusion: "/ɪmˈfjuːʒən/"
};

const FRONTMATTER_END = /^---$/m;
const AUDIO_LINE = /^audio: .*\n/m;

/**
 * The text that gets read aloud: title, subtitle and body, without footnotes or Markdown syntax;
 * headings get a long pause. `speakTitle: false` in the frontmatter starts with the body instead
 */
export function speechText(file: string): string {
  const { data, content } = matter(file);
  const title = data.subtitle
    ? `${data.title}. ${data.subtitle}.`
    : `${data.title}.`;
  const body = splitSources(content)
    .body.replace(/\[\d+\]\(#source-\d+\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#+\s+(.+)$/gm, "[long pause] $1.")
    .replace(/[_*]/g, "")
    .replace(/(?<!\n)\n(?!\n)/g, " ")
    .trim();

  const text = data.speakTitle === false ? body : `${title}\n\n${body}`;
  return Object.entries(PRONUNCIATIONS).reduce(
    (spoken, [name, ipa]) => spoken.replaceAll(name, ipa),
    text
  );
}

/**
 * Packs paragraphs into chunks of up to `max` characters, with the tag before every paragraph: one
 * at the start fades. A heading stays with the paragraph after it, and a paragraph that is too long
 * splits at sentence ends
 */
export function toChunks(text: string, max: number, tag?: string): string[] {
  const prefix = tag ? `${tag} ` : "";
  const chunks: string[] = [];
  let current = "";

  for (const block of text.split(/(?<!^\[long pause\] .*)\n\n/m)) {
    const tagged = block
      .split("\n\n")
      .map(paragraph => prefix + paragraph)
      .join("\n\n");
    const pieces =
      tagged.length <= max
        ? [tagged]
        : tagged
            .split(/(?<=[.!?])\s+(?!\[)/)
            .map((piece, index) => (index > 0 ? prefix + piece : piece));

    for (const piece of pieces) {
      const next = current ? `${current}\n\n${piece}` : piece;
      if (current && next.length > max) {
        chunks.push(current);
        current = piece;
      } else {
        current = next;
      }
    }
  }
  if (current) chunks.push(current);

  return chunks;
}

/** Changes whenever the spoken text, the model or any voice or its settings changes */
export function audioHash(file: string): string {
  return createHash("sha256")
    .update(`${MODEL_ID}\n${JSON.stringify(STUDY_VOICES)}\n${speechText(file)}`)
    .digest("hex")
    .slice(0, 12);
}

/** Sets the frontmatter `audio` field, which records the hash the audio file was generated from */
export function withAudioHash(file: string, hash: string): string {
  const withoutAudio = file.replace(AUDIO_LINE, "");
  const end = FRONTMATTER_END.exec(withoutAudio.slice(3));
  if (!end) throw new Error("Post has no frontmatter");

  const insertAt = 3 + end.index;
  return `${withoutAudio.slice(0, insertAt)}audio: "${hash}"\n${withoutAudio.slice(insertAt)}`;
}
