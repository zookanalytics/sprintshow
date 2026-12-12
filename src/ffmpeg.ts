// The output plumbing: ffmpeg binary resolution and provisioning, TTS synthesis,
// narration-track assembly, and the optional music bed. All ffmpeg use funnels through
// here so both capture modes share one encoder path.
//
// Narration is OPTIONAL and best-effort: with no OPENAI_API_KEY, or on ANY synthesis
// failure, every builder collapses to null and the caller keeps a silent video. That
// degradation is the contract — narration can never break the video.

import ffmpegPath from 'ffmpeg-static';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { writeFileSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);

/** The file name of an ffmpeg binary on this platform. */
const EXECUTABLE = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';

/**
 * The directory `sprintshow provision ffmpeg` keeps its binary in, for this platform and
 * architecture, in the user's cache. Every copy of the package looks here, so one fetch
 * serves them all: each project's install, and each copy npx installs, which is one for
 * each way npx is given the package, such as with a version and without. The user's cache
 * is where Playwright keeps its browsers for every copy of Playwright: XDG_CACHE_HOME or
 * ~/.cache on Linux, ~/Library/Caches on macOS, and LOCALAPPDATA on Windows.
 */
export function ffmpegCacheDir(): string {
  const cache =
    process.platform === 'darwin'
      ? path.join(homedir(), 'Library', 'Caches')
      : process.platform === 'win32'
        ? process.env.LOCALAPPDATA || path.join(homedir(), 'AppData', 'Local')
        : process.env.XDG_CACHE_HOME || path.join(homedir(), '.cache');
  return path.join(cache, 'sprintshow', 'ffmpeg', `${process.platform}-${process.arch}`);
}

/**
 * The usable ffmpeg binary, or null when none is provisioned: the one FFMPEG_BIN names, or
 * else `ffmpeg-static`'s own, or else the one `sprintshow provision ffmpeg` fetched into the
 * user's cache (ffmpegCacheDir).
 *
 * `ffmpeg-static` delivers its binary through an `install` lifecycle script, and npm ≥12
 * blocks install scripts for packages outside `allowScripts`. On such a host a plain
 * `npm install` leaves the package directory populated (index.js, install.js, types/)
 * while the binary itself is ABSENT — so the binary is a PROVISIONED asset here:
 * `sprintshow provision ffmpeg` fetches it on demand (provisionFfmpeg).
 *
 * `ffmpeg-static` resolves an `FFMPEG_BIN` override itself at module load. A binary
 * FFMPEG_BIN names is the only one used, so one that is missing leaves no binary rather
 * than being passed over for another.
 */
export function ffmpegBin(): string | null {
  const p = ffmpegPath as unknown as string | null;
  if (p) {
    // A bare command name (FFMPEG_BIN=ffmpeg) is resolved by the OS from PATH, not from
    // the filesystem — only a real path can be existence-checked.
    if (!p.includes('/') && !p.includes(path.sep)) return p;
    if (existsSync(p)) return p;
  }
  if (process.env.FFMPEG_BIN) return null;
  const cached = path.join(ffmpegCacheDir(), EXECUTABLE);
  return existsSync(cached) ? cached : null;
}

/**
 * The binary, or a diagnosis of why there isn't one. For the paths that cannot degrade.
 *
 * The diagnosis names the fetch by the package's published name and the version that
 * runs, which npx takes. npx runs that version where a project installed it, and
 * otherwise fetches it into a copy of its own. Whichever copy fetches the binary puts it
 * in the user's cache, where this copy looks, and the version keeps the fetch to the code
 * that asked for it. A bare `sprintshow` reaches this package only through an installed
 * bin, and otherwise fetches whatever package npm holds under that name.
 *
 * While FFMPEG_BIN is set, the engine uses no other binary and provisionFfmpeg fetches
 * none, so with FFMPEG_BIN naming no binary the diagnosis says so, and names the fetch for
 * once it is unset.
 */
export function requireFfmpeg(): string {
  const bin = ffmpegBin();
  if (bin) return bin;
  const { name, version } = require('../package.json') as { name: string; version: string };
  const fetch = `\`npx ${name}@${version} provision ffmpeg\`, or with \`npm run provision:ffmpeg\` in a checkout of sprintshow`;
  if (process.env.FFMPEG_BIN) {
    throw new Error(
      `no ffmpeg binary available. FFMPEG_BIN names ${process.env.FFMPEG_BIN}, which is not a file, and the engine ` +
        `uses no other binary while it is set — point it at an ffmpeg, or unset it and fetch one with ${fetch}.`,
    );
  }
  throw new Error(
    'no ffmpeg binary available. `ffmpeg-static` ships it via an install script, which ' +
      `npm ≥12 blocks for packages outside \`allowScripts\` — fetch it once with ${fetch}, ` +
      'or set FFMPEG_BIN to a system ffmpeg.',
  );
}

/**
 * Fetch `ffmpeg-static`'s binary into the user's cache (ffmpegCacheDir) unless the engine
 * has a binary already, and resolve with the binary the engine uses. It is what
 * `sprintshow provision ffmpeg` runs.
 *
 * The fetch is `ffmpeg-static`'s own install script, run with node in the engine's
 * environment, and with FFMPEG_BIN naming the place the script writes the binary: a file
 * in a new directory beside the cache's. Once the script has written it, that directory
 * is moved into place whole, so the cache never holds a binary that is part-written, and a
 * fetch that fails leaves nothing there. If the cache's directory is there without a
 * binary, as when a user deleted only the binary, the move fails once the script has
 * written its binary, and provision exits with the error, which names that directory. The
 * script is found by module resolution from this module, as `ffmpeg-static` itself is, so
 * it runs wherever the package manager put the package, such as hoisted into the
 * node_modules of a project that installed sprintshow.
 *
 * The engine uses no other binary while FFMPEG_BIN is set, so with FFMPEG_BIN naming no
 * binary this refuses, rather than fetch one the engine would not use.
 */
export async function provisionFfmpeg(log: (m: string) => void = (m) => console.log(m)): Promise<string> {
  const have = ffmpegBin();
  if (have) {
    log(`ffmpeg: a binary is in place: ${have}`);
    return have;
  }
  if (process.env.FFMPEG_BIN) {
    throw new Error(`ffmpeg: FFMPEG_BIN names ${process.env.FFMPEG_BIN}, which is not a file; point it at an ffmpeg, or unset it to fetch one`);
  }
  const script = require.resolve('ffmpeg-static/install.js');
  const dir = ffmpegCacheDir();
  mkdirSync(path.dirname(dir), { recursive: true });
  const work = mkdtempSync(path.join(path.dirname(dir), '.fetch-'));
  try {
    log("ffmpeg: fetching ffmpeg-static's binary…");
    const env = { ...process.env, FFMPEG_BIN: path.join(work, EXECUTABLE) };
    const status = await new Promise<number>((resolve, reject) => {
      const child = spawn(process.execPath, [script], { stdio: ['ignore', 'inherit', 'inherit'], env });
      child.on('error', reject);
      child.on('exit', (code, signal) => resolve(signal ? 128 : (code ?? 1)));
    });
    if (status !== 0) throw new Error(`ffmpeg: ffmpeg-static's install script exited ${status}`);
    if (!existsSync(env.FFMPEG_BIN)) throw new Error("ffmpeg: ffmpeg-static's install script exited 0 and left no binary");
    try {
      renameSync(work, dir);
    } catch (e) {
      // A fetch that ran beside this one moved its binary into place first.
      if (!existsSync(path.join(dir, EXECUTABLE))) throw e;
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  const bin = path.join(dir, EXECUTABLE);
  log(`ffmpeg: fetched ${bin}`);
  return bin;
}

/** Run ffmpeg with args; stdio captured so its stderr chatter stays out of the run output. */
export function run(args: string[]): string {
  return execFileSync(requireFfmpeg(), args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) ?? '';
}

/**
 * Probe a media file's duration (seconds) from ffmpeg's `Duration:` banner; 0 if
 * unknown. ffmpeg prints the banner to STDERR and `-f null -` exits 0, so this uses
 * spawnSync (which exposes stderr on success) — execFileSync returns stdout only, which
 * is empty here.
 *
 * `bin` is injectable so the stderr-banner behaviour can be pinned against a stub on a
 * host with no ffmpeg. With no binary at all the probe returns 0 — the same "duration
 * unknown" answer a failed probe gives, which callers treat as "fall back to the slot's
 * base duration".
 */
export function probeDuration(file: string, bin: string | null = ffmpegBin()): number {
  if (!bin) return 0;
  const res = spawnSync(bin, ['-i', file, '-hide_banner', '-f', 'null', '-'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const out = `${res.stderr ?? ''}${res.stdout ?? ''}`;
  const m = out.match(/Duration:\s*(\d+):(\d+):(\d+)\.(\d+)/);
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(`0.${m[4]}`);
}

/** One OpenAI TTS clip → mp3 file. Returns false on any failure (caller degrades to silence). Never logs the key. */
export async function ttsClip(text: string, outFile: string, apiKey: string): Promise<boolean> {
  const model = process.env.DEMO_TTS_MODEL || 'tts-1';
  const voice = process.env.DEMO_TTS_VOICE || 'nova';
  try {
    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, voice, input: text, response_format: 'mp3' }),
    });
    if (!res.ok) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0) return false;
    writeFileSync(outFile, buf);
    return true;
  } catch {
    return false;
  }
}

/** A narration slot: what to say, and the minimum seconds it occupies on screen. */
export interface NarrationSegment {
  narration: string;
  minDuration: number;
}

export interface NarrationTrack {
  /** The assembled narration audio (m4a). */
  audioPath: string;
  /** Per-segment seconds — equal to each `minDuration` unless `stretch` grew it to fit. */
  durations: number[];
}

/**
 * Synthesize a narration track aligned to a list of slots.
 *
 * `stretch` decides how a clip that is longer than its slot is handled:
 *   • true  — the slot GROWS to `max(minDuration, clip + 0.5s)`, so speech is never
 *             clipped. Used by the still-frame path, where a frame can simply be shown
 *             longer. The grown durations come back so the caller can retime the frames.
 *   • false — the slot is FIXED at `minDuration` and the clip is padded or trimmed to
 *             it. Used by the walkthrough path, where the video length is already set
 *             by the recording and the audio must fit it.
 *
 * Returns null — keeping the caller on the silent path — with no key, the moment any clip
 * fails to synthesize, or when ffmpeg fails to build the track, such as on a clip it
 * cannot decode.
 */
export async function buildNarration(
  segments: NarrationSegment[],
  opts: { stretch: boolean },
  tmp: string,
  log: (m: string) => void,
): Promise<NarrationTrack | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  log('narration: OPENAI_API_KEY set — synthesizing per-step narration…');

  const durations: number[] = [];
  const clips: (string | null)[] = [];
  for (let i = 0; i < segments.length; i++) {
    const text = segments[i].narration?.trim();
    const base = segments[i].minDuration;
    if (!text) {
      durations.push(base);
      clips.push(null);
      continue;
    }
    const clip = path.join(tmp, `tts-${String(i).padStart(3, '0')}.mp3`);
    const ok = await ttsClip(text, clip, apiKey);
    if (!ok) {
      log(`narration: clip ${i} failed — reverting to a silent video`);
      return null;
    }
    durations.push(opts.stretch ? Math.max(base, probeDuration(clip) + 0.5) : base);
    clips.push(clip);
  }

  // Pad each clip up to its slot (or generate silence for an empty slot), then concat.
  // `apad=whole_dur` extends a short clip; `-t` trims a long one — so one command both
  // pads and trims to the exact slot length whether stretching or not.
  //
  // ttsClip keeps any 200 response with a body, and probeDuration answers 0 for a file it
  // cannot decode, so a body that is not audio, such as a proxy's page, first fails at its
  // pad. A failure anywhere in building the track is a synthesis failure, so the builder
  // returns null and logs the part that failed.
  let part = '';
  try {
    const padded: string[] = [];
    for (let i = 0; i < segments.length; i++) {
      part = clips[i] ? `clip ${i}` : `the silence of slot ${i}`;
      const dur = durations[i].toFixed(3);
      const out = path.join(tmp, `seg-${String(i).padStart(3, '0')}.m4a`);
      if (clips[i]) {
        run(['-y', '-i', clips[i] as string, '-af', `apad=whole_dur=${dur}`, '-t', dur, '-c:a', 'aac', out]);
      } else {
        run(['-y', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', dur, '-c:a', 'aac', out]);
      }
      padded.push(out);
    }
    part = 'joining the clips';
    const listPath = path.join(tmp, 'audio-concat.txt');
    writeFileSync(listPath, padded.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n') + '\n');
    const audioPath = path.join(tmp, 'narration.m4a');
    run(['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c:a', 'aac', audioPath]);
    return { audioPath, durations };
  } catch (e) {
    log(`narration: ${part} failed (${(e as Error).message.split('\n')[0]}) — reverting to a silent video`);
    return null;
  }
}

/** Stream-copy a video into a clean container at `to`. */
export function copyVideo(from: string, to: string): void {
  run(['-y', '-i', from, '-c', 'copy', to]);
}

/**
 * Write `outputPath` from a silent video plus an optional audio track. With audio, muxes
 * it in (trimmed to the video with `-shortest`); with none — or on a mux failure — copies
 * the silent video through, so a failure in the audio layer never loses the video.
 * Returns whether audio was muxed.
 */
export function muxOrCopy(silentVideo: string, audioPath: string | null, outputPath: string, log: (m: string) => void): boolean {
  if (!audioPath) {
    copyVideo(silentVideo, outputPath);
    return false;
  }
  try {
    run(['-y', '-i', silentVideo, '-i', audioPath, '-c:v', 'copy', '-c:a', 'aac', '-shortest', outputPath]);
    return true;
  } catch (e) {
    log(`mux failed (${(e as Error).message.split('\n')[0]}) — keeping the silent video`);
    copyVideo(silentVideo, outputPath);
    return false;
  }
}

/**
 * Lay an optional music bed under the audio. With a voice track present the music is
 * ducked low and mixed beneath it; with no voice the music becomes the whole bed at a
 * modest level. Loops or trims to `totalDuration`. Returns the mixed path, or — on any
 * failure — the original `voicePath` so the music bed can never break a working audio
 * track. Returns null only when there is nothing to produce (no voice and the mix
 * failed).
 */
export function mixMusicBed(
  voicePath: string | null,
  musicPath: string,
  totalDuration: number,
  tmp: string,
  log: (m: string) => void,
): string | null {
  if (!existsSync(musicPath)) {
    log(`music: file not found (${musicPath}) — skipping the bed`);
    return voicePath;
  }
  const out = path.join(tmp, 'mixed.m4a');
  const dur = totalDuration.toFixed(3);
  try {
    if (voicePath) {
      run([
        '-y',
        '-i', voicePath,
        '-stream_loop', '-1', '-i', musicPath,
        '-filter_complex', '[1:a]volume=0.14[bed];[0:a][bed]amix=inputs=2:duration=first:dropout_transition=0[a]',
        '-map', '[a]', '-t', dur, '-c:a', 'aac', out,
      ]);
    } else {
      run(['-y', '-stream_loop', '-1', '-i', musicPath, '-af', 'volume=0.30', '-t', dur, '-c:a', 'aac', out]);
    }
    return out;
  } catch (e) {
    log(`music: mixing failed (${(e as Error).message.split('\n')[0]}) — keeping the unmixed audio`);
    return voicePath;
  }
}
