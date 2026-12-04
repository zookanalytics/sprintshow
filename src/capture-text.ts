// The text a capture of a terminal script shows, and the record that hands it back. A
// caller that publishes a capture checks it first, and the text of a picture or a video
// can be searched where its pixels cannot. So beside each output of such a capture, the
// PNG `sprintshow screenshot` saves, a run's video, or a run's directory of screenshots,
// the capture writes a record of the text each picture or video shows and of the command
// the script's shell was started with (textRecordPath). Nothing goes into the screenshot
// directory itself, which holds the run's PNGs alone. A capture of a page or an iOS app
// writes no record. Before it saves an output, it removes the record an earlier capture
// left beside it, which would describe what the output held before (dropTextRecord).
//
// A picture's text is what its window shows (shownLines, terminal.ts). A video's text is
// each line it shows at any moment, once, in the order it first shows it (videoText): the
// text of its cards and captions as the page lays it out, and each line its terminal's
// window shows.

import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';

/** The record beside an output of a terminal script's capture, as its JSON holds it. */
export interface TextRecord {
  /** The command the script's shell was started with: its program, then each of its arguments. */
  shell: string[];
  /** Each picture or video of the output, by its path from the record's directory, and the text it shows. */
  captures: { file: string; text: string }[];
}

/**
 * Where the record of `output` is written: beside it, at its path with `.text.json` added.
 * `output` is a picture, a video, or a directory of screenshots.
 */
export function textRecordPath(output: string): string {
  return `${path.resolve(output)}.text.json`;
}

/** The text of a picture that shows `lines`, top to bottom: a line for each, up to the last that holds text. */
export function pictureText(lines: string[]): string {
  let end = lines.length;
  while (end > 0 && !lines[end - 1]) end -= 1;
  return lines.slice(0, end).join('\n');
}

/** The text of a video that shows `lines` in this order: each line that holds text, once, where it first shows. */
export function videoText(lines: string[]): string {
  return [...new Set(lines.filter((line) => line))].join('\n');
}

/**
 * The lines of text the page lays out in the first element `selector` matches, as a viewer
 * reads them (innerText): a style's letter case applied, and a line break between blocks.
 */
export async function laidOutLines(page: Page, selector: string): Promise<string[]> {
  return (await page.locator(selector).first().innerText()).split('\n').map((line) => line.trim());
}

/**
 * Write the record of `output`, whose captures are `captures`, each at its path and with
 * the text it shows, for a script whose shell was started with `shell`. Returns the
 * record's path.
 */
export function writeTextRecord(output: string, shell: readonly string[], captures: { path: string; text: string }[]): string {
  const file = textRecordPath(output);
  const record: TextRecord = {
    shell: [...shell],
    captures: captures.map((c) => ({ file: path.relative(path.dirname(file), path.resolve(c.path)), text: c.text })),
  };
  writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
  return file;
}

/**
 * Write the record of the picture or video saved at `output`, which shows `text`
 * (writeTextRecord). A capture of a terminal script is saved with its text or not at all,
 * so when the record cannot be written, the file at `output` is removed before the error
 * is thrown. Returns the record's path.
 */
export function saveTextBeside(output: string, shell: readonly string[], text: string): string {
  try {
    return writeTextRecord(output, shell, [{ path: output, text }]);
  } catch (e) {
    rmSync(output, { force: true });
    throw e;
  }
}

/**
 * Remove the record of `output`, before a capture that writes none saves `output`: a
 * record an earlier capture left there would describe what `output` held before. A link
 * there is removed, not what it leads to. Throws when the record is there and cannot be
 * removed, so that the capture fails before it saves `output`.
 */
export function dropTextRecord(output: string): void {
  rmSync(textRecordPath(output), { force: true });
}
