---
name: The text a terminal capture hands back — the design of ss-fou6i.1.1
description: Why each capture of a terminal script writes a JSON record beside its output, of the command its shell was started with and the text each picture or video shows, how a picture's and a video's text are read, why a walkthrough's text can hold more than its frames show and never less, and the designs weighed against these.
---

# The text a terminal capture hands back

A caller that publishes a capture of a terminal script has to check it first, since a
terminal can show a private name or a path. A PNG or an MP4 cannot be searched for one,
and text can. So each picture and video sprintshow saves of a terminal script now comes
with the text it shows and the command its shell ran under, which the caller reads
without opening the capture and without parsing the lines sprintshow prints. The README's
"The text a terminal capture shows" is the contract. This page records why it has the
shape it has.

## Where the record is written

Beside each output a capture saves, at the output's path with `.text.json` added: the
PNG of `sprintshow screenshot`, a run's MP4, and a run's directory of screenshots. A caller
already names each output, so it knows where each record is without reading the log.

The screenshot directory stays as the README describes it, holding the run's PNGs and
nothing else, so the record of its PNGs sits beside the directory, not in it. A caller
that lists the directory, or compares it with a directory of references, gets the PNGs
alone, as it did before.

Designs weighed against this one:

- A record inside the screenshot directory, one file beside each PNG. It would have broken
  the directory's promise to hold PNGs alone.
- A flag that names where the record goes. A capture would then come with its text only
  when its caller remembers to ask, and the check the text is for would be skipped on the
  runs that forgot.
- Text stored in the PNG's own metadata. A caller would have to open the capture to read
  it.
- A record of the whole run. The question of what a run hands back in general stays open,
  and this work answers it for a terminal capture's text and its shell's command only.

A capture of a page or an iOS app script writes no record. It removes the record an
earlier capture left beside its output, because a caller that names an output again,
such as a script's default video path once the script drives a page instead of a
terminal, would otherwise find the earlier record. That record names the same file, so
it passes the caller's check, and it holds text the new capture does not show. The record
goes before the output is saved. A capture that cannot remove it then saves nothing, and
one stopped partway leaves the old output with no record, never the new output beside the
old record. Removing it once the output is saved was weighed against this, and it leaves
the new output beside the old record when the capture stops between the two, or when its
directory lets a file be overwritten but not removed.

## What the record holds

One JSON shape for every output: `shell`, the command the shell was started with as its
program and each argument, and `captures`, each picture or video of the output with its
path from the record's directory and its text. A record of one PNG or one MP4 lists one
capture, and a screenshot directory's lists one for each PNG, in step order. One shape
keeps what a caller depends on small. `sprintshow surface` already prints JSON, so a caller
reads both the same way.

The command comes from the value the terminal session starts the shell with, so it stays
true once the command can be set elsewhere. The record holds none of the shell's
environment, which can hold a key.

## A picture's text

A PNG of a terminal script is its window: the title bar and the rows xterm draws. Its
text is the title, then a line for each line of those rows, read through xterm's buffer
from the top of its viewport, which a full-page capture has grown to the session. A row
the terminal wrapped joins the next, as a `screen` assertion reads it.

A program can keep printing while a PNG is taken, such as a spinner or a job in the
background. So the shell's output is held back from the page from the moment the text is
read until the PNG is saved, and the two show one state of the window. The output held
back reaches the page once the PNG is saved. A proof video holds it from a step's
screenshot to its frame, so both show the state the step left.

A program can draw under synchronized output (DEC mode 2026). xterm then keeps each update
from the window until the program ends the mode, while its buffer, which the text is read
from, already holds the update. The end can be in the output the hold keeps back, so the
hold first has xterm draw what it holds. While the mode is on, it refreshes the rows,
which starts xterm's own wait for an update whose end does not come, and when that wait
runs out, xterm ends the mode and draws the update as it stands. A picture of a program
caught in an update shows the update as far as it got, and its text says the same. The
walkthrough's read of its notes takes the same hold, so the recording cannot draw such an
update after the read.

Designs weighed against this one:

- The text read from the rows the page draws, not from the buffer. The rows match a
  picture taken at the same moment, but xterm's wait can run out while the picture is
  taken and draw the update into it, and the rows do not say which of them the terminal
  wrapped.
- The mode's end written to xterm, which draws at once. The output held back can stop
  inside an escape sequence, which the written end would cut short, and the rest of the
  program's sequence would then show as text.

## A video's text

A video's text is each line the video shows at any moment, once, in the order it first
shows it. That takes in the text of its cover, captions and closing card, read as the page
lays it out so its letter case is the case shown, and every line the terminal's window
shows.

- A proof video shows the window only in each step's frame, so its text is the text of
  its frames and cards.
- A walkthrough films the page as it changes. The terminal's page notes every line its
  window shows, each time xterm reports that it drew its rows. xterm changes what the rows
  show only when it draws them, so the notes take in every line the recording can show: a
  full-screen program's, each state of a line as it is typed, and lines that scroll away
  or are cleared. The notes are read with the shell's output held back, which it stays
  until the recording is flushed, so no line is drawn after the read.

A walkthrough's text can hold a line no frame shows: one xterm drew for less than a
frame, or only in the stretch the video cuts around a step's PNG. A caller that checks the
text then refuses a video for a line it does not show, which is the safe side. Reading
the recording's frames instead would need text recognition, which can miss a line.

## How it was checked

`test/capture-text.test.ts` holds each kind of capture to what it shows. A picture's text
is compared with the rows xterm drew in the page, for the screen, the whole session, and
a session cleared below its scrollback. The notes of a recorded terminal are compared
with every row the page held after each change xterm made to its rows, across lines that
scroll away, a clear, and a full-screen program. The tests also cover a held window that
keeps its state, a run's screenshots against the screen each step left, the proof video's
frames and cards, and the walkthrough's lines that scrolled away, were cleared or a
full-screen program drew. A hold, and a screenshot, taken while a program's update under
synchronized output has not ended are compared with the rows xterm drew. A copy of the
source with the notes taken out, the hold taken out, the window read from the bottom of
the buffer, or the hold left to draw only what xterm has drawn fails these tests.
