---
name: sprintshow-showcase
description: Make a showcase of a change, such as a pull request, a branch or a range of commits, from the completed runs of its Attest acceptance suite, with the sprintshow command this skill ships with. A showcase is a captioned video, a still of each scene and an account of where each item shown came from, for a reviewer or the next agent. Use when asked to show what a change did, to make a showcase or a video of a pull request, or to present a change's acceptance runs before and after it. It guides each judgment a showcase needs, such as what the change is for, which evidence and which before and after show it, what each caption says, and what is missing or tells against the change, and it names the command for each mechanical step.
license: AGPL-3.0-only
---

# Make a showcase of a change

A showcase shows whoever receives a change what it did, without their loading the app or
reading the diff. It is a captioned video, narrated when a speech key is set, with a still of
each scene and an account. For each item shown, the account names who recorded it, at which
revision and with which outcomes, and where its full results are.

You make the showcase's judgments, by the criteria below. sprintshow's commands do the
mechanical work. They list and read the evidence as it was recorded, check your request
against it, lay the scenes out and encode the video, and they choose nothing. A showcase
gives no verdict on the change. It says what the evidence shows, failures and
contradictions included, and whether to accept the change stays a person's call.

This version makes a showcase from the completed runs of an Attest acceptance suite. When
no such runs are in reach, no showcase can be made from evidence at this version. Say so in
your hand-off, with what you looked for and where. Recording an app from a demo script is
another use of sprintshow, which the README's section "Run a demo" covers and this skill does
not guide.

## Where things are

- `sprintshow skill` prints this skill's directory in the installed package. The package's
  README is two directories above it. The README's section "The request" says what each
  field of a request means, and its section "A showcase from validation runs" shows the
  commands together.
- `sprintshow --help` lists each command and its options, and says what `evidence` and
  `showcase` print and when each exits 1.
- [references/attest-runs.md](references/attest-runs.md) says how to read completed Attest
  runs for a showcase. Read it before step 2.

The commands below are written as the package's bin names them. Where that bin is not on
the PATH, put `npx` before each command in a project that installed the package. With no
install, run each one through `npx @zookanalytics/sprintshow`.

## What you start from

- **The change.** Where it is, such as a pull request, a branch or a range of commits. Its
  base and proposed revisions, as commits. Its own words: its title, its description and the
  issue it answers. Its diff.
- **Who receives the showcase, and what they do with it.** A reviewer deciding whether to
  merge, the person who asked for the work, or the next agent continuing it.
- **The evidence in reach.** Where the repository keeps its Attest runs, and your record of
  each run: what it ran against, and why it was run.
- **What may be shown.** What must stay out of the place the showcase is going, such as a
  private app's records, a person's data or a key.

## Your responsibilities

1. **Purpose and audience.** Say in your own words what the change does and why it matters,
   from the change's own words, and check each statement against the diff. Drop a statement
   the diff does not bear out, such as a promise in the issue that the change did not keep.
   The audience sets the depth. A reviewer needs the changed behavior and the evidence that
   it works, and the next agent needs where the work stands and what it leaves. The
   request's `change` carries the result.
2. **Evidence, and the before and after.** List each claim your statement makes, and find
   the evidence for each among the runs. The before and after is the change's two
   revisions, at the behavior the change alters: a run at each revision, at the same
   scenario and step. It is never two attempts at one revision, and never a copy broken on
   purpose to test a check, which have roles of their own. A claim no run shows goes in
   `absent`, or comes out of your statement.
3. **Narration.** Each scene makes one point a viewer can check on screen, and its caption
   says where to look. The caption is yours, and an outcome stays as the run recorded it.
   The scene shows a check passing, and the caption does not claim that it passed. No
   caption claims more than its scene shows. A `narration` that says more than its caption
   stays within the same evidence. Give a scene with much to read a longer `hold`.
4. **Limits, missing evidence and contradictions.**
   - What you looked for and did not find goes in `absent`, so the viewer knows it was
     looked for. Its `location` names where you looked only when that place holds none of
     its kind of evidence, such as a folder with no runs. A behavior that the runs in reach
     do not cover takes no location, since the runs are there, and its note names the runs
     you read.
   - Evidence that tells against a claim is shown, never dropped: a check that failed at the
     proposed revision, a picture that does not show what a caption says, or two runs that
     disagree. Narrow the claim to what the evidence supports, and show the contradiction in
     a scene or name it in the limits. The outcomes that lint lists as shown in no scene are
     where this starts.
   - What the evidence cannot show goes in `limits`, such as fixture data, a platform no run
     used, or a revision that rests on your record because no run recorded it.
5. **Inspecting and refining.** Render the stills and the account, look at each still as the
   viewer will, and hold the showcase to the checklist below. Edit the request and render
   again until the checklist holds, and only then make the video. The loop refines the
   showcase, never the change. When the evidence shows that the change falls short, the
   showcase says so, and fixing the change is other work.

## The steps

1. Read the change, and name its two revisions. For a branch, the base is the commit where
   the branch leaves its target:

   ```bash
   git merge-base <target> <head>
   ```

2. List the runs in reach, and then read each run you may show:

   ```bash
   sprintshow evidence <runs-dir>
   sprintshow evidence <run-dir>
   ```

   Match each run to your record of it, and give it a revision and a role
   ([references/attest-runs.md](references/attest-runs.md)). Copy each scenario name, step
   text and picture path from what `sprintshow evidence <run-dir>` prints, never from memory.
3. Write the request, a JSON file, by the README's section "The request". Each path in it,
   to a run or to an absence's location, is relative to the request's directory.
4. Check the request against the runs it names, and fix each error until it reports none:

   ```bash
   sprintshow lint <request.json>
   ```

   Then read its warnings, which name the failures, skips and missing results that no scene
   shows. Responsibility 4 decides what becomes of each.
5. Render the stills and the account, inspect them, edit the request, and render again:

   ```bash
   sprintshow showcase <request.json> -o <dir> --stills
   ```

   Look at every still in the `scenes` directory, and read `account.json` beside it.
6. Make the video:

   ```bash
   sprintshow showcase <request.json> -o <dir>
   ```

   `sprintshow --help` names the speech key that narrates it.
7. Hand the showcase back, as [The hand-off](#the-hand-off) says.

## Where the engine leaves work to you

- **Each run's revision.** An Attest run records the checkout it ran in, not the revision of
  the app it tested, so the request states each run's revision. Establish it from your record
  of the run, and say in the limits that the revisions rest on that record.
- **Framing a picture.** A `crop` frames the part of a picture that matters, and a `callout`
  marks the thing to look at, each as `[left, top, width, height]` in the picture's own
  pixels. Nothing measures them for you. Find the picture's size, such as with `file`, look
  at the picture, and estimate the region with a margin around it. Then render the stills,
  and check that each callout sits on the thing it marks. At a compare, give both sides the
  same crop when their screens line up, so the viewer compares like with like.
- **A picture's size in its still.** The engine draws each picture as large as its scene
  leaves room for. A compare puts a wide crop's two sides one above the other, each in a
  short box, so a crop taller than the part that matters draws the text small. Look at
  each still at its own size, and crop tighter where the text a caption points to cannot
  be read there.
- **A scene that does not fit.** When `sprintshow showcase <request.json> -o <dir> --stills`
  refuses a scene as holding more than its still shows, make the scene hold less. A scene of
  evidence holds fewer steps or recorded values, takes a tighter crop, or becomes two
  scenes. The change scene shows the summary, the why, and a line for each item of evidence
  and each absence with its note, so it holds less with shorter notes or fewer summary lines.
- **A scenario a run holds twice under one name.** When lint refuses a scenario's name
  because it picks more than one scenario of a run, show that scenario in a results scene,
  or name it in the limits.

## The checklist

Each item is a judgment, made from the stills and the account.

- The cover says what the change does in a sentence a reviewer can check against the diff.
- Each caption says only what its scene shows, and the thing to look at is on screen,
  marked and readable at the still's own size.
- Each before and after pairs the base and proposed revisions at the same scenario and step,
  and the difference on screen is the one the change says it makes.
- No caption contradicts the outcome beside it.
- Each failure, skip and missing result in lint's warnings is shown, or named in the limits
  with why it does not bear on the change.
- The closing card names what the evidence cannot show.
- A reader who did not do the work could say from the showcase alone what was done.
- Nothing on screen must stay out of the place the showcase is going.

## The hand-off

- The video, the stills and the account, by their paths.
- What the showcase shows, in a few sentences.
- Where it shows a failure or a contradiction, and what its limits say it cannot show.
- What you could not find or decide, and each run you left out of the request, with why.
