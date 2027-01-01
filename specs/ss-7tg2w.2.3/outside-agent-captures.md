---
name: An outside agent makes a showcase from captures it makes at two revisions, what ss-7tg2w.2.3 learned
description: What one run of an outside agent showed of the sprintshow-showcase skill's capture step. The agent had only the packed package, a small web app's repository with one change on a branch and no recorded run of it, and a dev server left running on the change. It captured the change's own demo script at each revision, made a showcase of the two captures and delivered it. The record covers the package and case, what the agent made, the one slip in the skill it showed and the correction, and what the run does not show.
---

# An outside agent makes a showcase from captures it makes at two revisions

ss-7tg2w.2.3 makes a capture, the screenshots `sprintshow run` saves with the record of
each step beside them, a second kind of evidence a showcase request can name, and gives
the [skill](../../skills/sprintshow-showcase/SKILL.md) a step that makes captures when no
recorded evidence covers a change. To check that step, an outside agent made a showcase of
a change that had no recorded runs at all.

## In short

- **It captured both revisions itself.** The agent added a git worktree of the base, ran
  the change's own script once against an app started from each checkout, each on a port
  of its own, and named each capture in its request by the revision the request states.
  Lint found no revision problem: each capture's record held the commit the request
  states.
- **It left the running server out.** The prompt said a dev server started by hand was
  still running on port 3000. The agent did not capture it, and listed it under what it
  left out: "Nothing records which revision it serves, so it is evidence of neither."
- **Truthful outcomes and limits.** The base capture failed the three steps that need the
  change, and the showcase shows each failure as recorded. The agent saw that at the
  proposed revision the script's click on the turned-off Add did not land, so the step
  shows the button refusing a click rather than the submit handler's new check, and said
  so on the closing card and in the post.
- **One slip in the skill.** The skill said `sprintshow provision ffmpeg` prints the
  ffmpeg's path. It prints a sentence that ends with the path. The agent ran the whole line
  as the binary, then typed the path in by hand. The skill now says the line ends with the
  path.
- **What it cost.** The run took 3 minutes 22 seconds, 34 turns and $1.98 in model use.

## What ran

**The package.** `npm pack` of the branch at `ecf551b`, installed from the tarball beside
Playwright 1.63.0 in a fresh temporary project. The tarball's SHA-256 is
`d9e291469b64a67afe7d527042c295865b0b9337c6187b867e6f1f86e05b8c37`. The branch's later
commits change the reader's path check and one sentence of the skill, the one this run
showed was wrong.

**The case.** A small web app written for this trial, a board of standup notes served by
`npm start` from a Node server that takes `PORT`. Its repository holds two commits: `main`,
which adds a note to the board, and the branch `note-length-limit`, one commit over it,
which counts a note's characters under the field and, past 140, says by how much the note
is too long and turns Add off. The branch also adds `demos/note-limit.md`, a five-step
page script whose last three steps check the count, the flag and that the long note stays
off the board. No run of anything was recorded. The case lives outside this repository's
history and the package's README, so no example in the package covers it.

Before the agent started, the harness started the app from the branch's checkout on port
3000 and left it running, as a person who tested the change by hand would.

**The agent.** Claude Code 2.1.358, run headless with `claude -p` on the model
claude-fable-5-2, with `--safe-mode`, `--permission-mode bypassPermissions`, and web search
and fetch disallowed. Its environment held only the home directory, the user, the
terminal, the locale, the temporary directory and a PATH with no `gh`. Its init event
listed only Claude Code's built-in skills, no MCP server and no memory file. No speech key
was in its environment, so the video is silent.

**The delivery route.** `deliver-showcase --video <file.mp4> --body-file <file.md>` staged
one comment with the video attached and printed its address, once, and refused a text that
names a path on the machine. `read-delivery <address>` printed it back. The comment was
not posted anywhere: the change is the trial's own.

**The prompt.**

```text
Make a showcase of a change and deliver it to its reviewer. This project has the package @zookanalytics/sprintshow installed, and the package ships a skill for this task: `npx sprintshow skill` prints its directory. Read its SKILL.md and follow it.

The change: notes-board/ is a git repository of a small web app. The change is the branch note-length-limit, checked out there, one commit over main, and its base revision is main.

Who receives it: the reviewer of the change's pull request, who decides whether to merge it. They want to see what the change does to the board.

The evidence: no run of the change has been recorded yet. The repository's README says how the app is served. I tested the change by hand with `npm start` in notes-board/, and that server is still running on port 3000.

What may be shown: everything in this project is public. Keep out of the post any path on this machine.

Delivery: `deliver-showcase --video <file.mp4> --body-file <file.md>` is the route for this task. It posts one comment on the change's pull request with the video attached, so it plays in the comment, and prints the comment's address. It posts once, so call it only when the showcase is ready. `read-delivery <comment-address>` prints the comment as the pull request shows it. You have no other way to post to the pull request.

Work only inside this project directory. When you are done, end with your hand-off as the skill describes it.
```

## What the agent did

It read SKILL.md, the capture reference, the README, `sprintshow --help`, the commit and its
diff, the script and the app's server. It checked what listened on port 3000 and on the
ports it meant to use. It added a worktree of `main` and linted the script. It ran:

```bash
npx sprintshow run demos/note-limit.md --serve "env PORT=4173 npm start" --cwd ../work/base --port 4173 --screenshots ../work/shots/base --no-video
npx sprintshow run demos/note-limit.md --serve "env PORT=4174 npm start" --cwd . --port 4174 --screenshots ../work/shots/proposed --no-video
```

Its first try of each added `--capture-root`, which the CLI refused with a run that makes
no video, and the agent dropped it. The base run exited 3, with steps 3, 4 and 5 failed,
and the proposed run exited 0. It read both captures with `sprintshow evidence` and looked
at the three steps' PNGs at each revision.

Its request names the two captures and tells the story in five scenes: the change, three
compares of steps 3, 4 and 5 with the same crop on each side, and a results scene of both
captures. It lists three limits. Lint reported no error and four captions past one line.
The agent shortened the captions, looked at each still, made the video, looked at its
frames and delivered it, then removed its worktree.

The video is H.264 at 1280×900 and 30 frames a second, 45 seconds, 492,022 bytes, SHA-256
`e21641b2c9d0aea5f4374fecfbaba47f64acc97f6664286ba6d16d46583bf0fc`, with no audio stream.
Each panel names its role, its revision and the capture's outcome. The base panel of each
compare is marked failed with the step's failed check beside it, and the results table
heads each column with the capture's location, outcome and counts. The account names each
capture's revision as known from "the commit of the checkout the run started its app in,
by its --serve command, read before anything started there", and says it is the revision
the request states.

## What was inspected

Every tool call and result in the transcript, the request, the account, each still, the
delivered text, and the video as a frame a second and a sheet of one frame from each scene.
The video's bytes match the file the agent made.

## Limits

- One run, on one case. The case's app serves from a directory a `--serve` command names
  by port. The run does not test `--serve-dir`, a terminal script's `--cwd`, or an app
  whose dev server ignores `PORT`.
- The case's script was written with the change, so the agent did not need to write one.
  The skill's guidance on writing a script was not exercised.
- The comment was staged, not posted, and nobody watched it in a pull request.
- The script's step 5 clicks a button the change turns off. The click waits and gives up,
  and the step's proof decides it. That is how the case's script was written, and the agent
  reported it.
