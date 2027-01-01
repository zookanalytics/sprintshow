// A PNG's size, read from its header alone, for the parts that place a picture by its pixels:
// a video's frames (assemble.ts) and the pictures a showcase draws from evidence (evidence.ts).

import { closeSync, openSync, readSync } from 'node:fs';

/** The width and height a PNG's header records, or null when `file` does not start as a PNG. Throws when it cannot be read. */
export function pngSize(file: string): { width: number; height: number } | null {
  const head = Buffer.alloc(24);
  const fd = openSync(file, 'r');
  try {
    readSync(fd, head, 0, head.length, 0);
  } finally {
    closeSync(fd);
  }
  return head.toString('latin1', 1, 4) === 'PNG' && head.toString('latin1', 12, 16) === 'IHDR' ? { width: head.readUInt32BE(16), height: head.readUInt32BE(20) } : null;
}
