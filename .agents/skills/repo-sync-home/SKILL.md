---
name: repo-sync-home
description: "Bring the spoken home page, the curl card and the home audio in line with a change to the home page."
disable-model-invocation: true
allowed-tools: Bash Read Edit Skill
---

# Sync the home page

Run all three checks, even when the page diff is empty. Report each result to Nik.

## 1. Check the spoken version

Compare `src/content/pages/home.en.md` with the current home page. Use the diff to spot recent changes:

```sh
base=$(git log -1 --format=%H -- src/content/pages/home.en.md)
git diff "$base" -- src/routes/index.tsx src/config.ts
```

The narration covers Ident, About, Work, Projects and How I work. Leave out the commit log and Study list.

Update only the passages that differ in meaning. Use `nbr-voice` and its rewrite pass for spoken prose in Nik's voice.
Keep to facts the page states. If the wording is ambiguous, choose the narrower claim and tell Nik why.
Leave the frontmatter, including `audio`, unchanged when editing the prose.

## 2. Check the curl card

`server/middleware/curl.ts` reads `jobs`, `pins` and `moreProjects` from `src/config.ts` and supplies its own text.
With the dev server running, check the plain-text card:

```sh
curl -sS -H "User-Agent: curl/8" http://localhost:3000/
```

Compare each item on the card with the home page. Fix differences in text, links or order.
The card omits About, How I work, Log and Study.

## 3. Check the audio

Run the free check after any prose edits:

```sh
node scripts/check-study-audio.ts src/content/pages/home.en.md
```

Read the output. The script warns about stale audio but still exits successfully.
Check that `public/audio/home.<voice>.mp3` exists for each voice in `src/lib/study/voices.ts`.
If the hash matches and every file exists, skip generation.

If audio is stale or missing, show Nik the current text or its diff and the proposed audio settings.
Include the model and each voice with its settings (`docs/content.md`, Audio).
Every run costs money. Wait for Nik to approve both the text and the audio settings before running `npm run generate:audio -- home`.
After generation, repeat the free check and check the files again.
