---
name: Rebuilding the reference showcase of ss-tyfkj
description: The commands that turn the reference's showcase request and the completed runs it names into the narrated reference video that the design describes, using the one-off compose.ts and today's sprintshow commands. Read it to rebuild the reference.
---

# Rebuilding the reference showcase

The [reference showcase](../design.md#the-reference-showcase) was made from a request and
the completed runs it names. Both are kept outside the repository, because the runs'
pictures show a private app's data. The task's notes say where they are, and where the
review copy of the video is. The design's [worked example](../design.md#the-request) shows
the request's shape. A request's paths are relative to its own directory.

These steps rebuild the reference from its own request. compose.ts is a one-off made for
that request, not a reader of other runs, and its opening comment names what it leaves
unchecked in a request that differs from the reference's.

The reference was made with a checkout of sprintshow at main 859df5c, with its
dependencies installed by `npm ci`. Each `<checkout>` below is that checkout's path. That
revision does not hold this directory, so each `<compose.ts>` below is the path of the
compose.ts beside this README, from any checkout that holds it. It imports only Node's
own modules, so it needs no install. Step 2 changes directory, so give every path as an
absolute one. A video needs ffmpeg and Chromium, as the README's Install section says.

1. Lay the scenes out from the request:

   ```bash
   node <compose.ts> <request.json> <out>
   ```

   This writes `site/`, with a page for each scene and a copy of each picture shown,
   `showcase.md`, the script that visits each scene, and `account.json` into `<out>`.

2. Capture each scene as a captioned frame, with a still of each scene beside it:

   ```bash
   cd <out>
   node <checkout>/src/cli.ts lint showcase.md
   node <checkout>/src/cli.ts run showcase.md --serve-dir site --mode proof --no-narrate --keep -o draft.mp4 --screenshots stills
   ```

   The run's log names the directory under `.captures/` that it kept, which holds the
   frames and their `manifest.json`.

3. Give each frame the seconds the request's `hold` values ask for:

   ```bash
   node <compose.ts> --hold <request.json> .captures/<the kept directory>
   ```

4. Encode the frames with narration:

   ```bash
   node <checkout>/src/cli.ts assemble .captures/<the kept directory> -o reference.mp4
   ```

   With `OPENAI_API_KEY` set, this sends each caption to OpenAI's speech API, as any
   narrated capture does. Without it, the video is silent.
