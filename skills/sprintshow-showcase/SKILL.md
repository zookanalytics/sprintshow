---
name: sprintshow-showcase
description: Make a showcase of a change, such as a pull request, from evidence recorded before, with the sprintshow command this skill ships with, and deliver it to the person it is for. A showcase is a captioned video, a still of each scene and an account of where each item shown came from. This version reads the completed runs of an Attest acceptance suite, and captures of a web app or a terminal program that sprintshow makes from a demo script at each of the change's revisions. Use when asked to show what a change did, to make a showcase or a video of a pull request, or to present a change's validation before and after it. It guides each judgment a showcase needs, such as what the change is for, which evidence and which before and after show it, what each caption claims, what is missing or tells against the change, and how the video reaches its reviewer, and it names the command for each mechanical step.
license: AGPL-3.0-only
---

# Make a showcase of a change

A showcase shows whoever receives a change what it did, without their loading the app or
reading the diff. It is a captioned video, narrated when a speech key is set, with a still of
each scene and an account. For each item shown, the account names who recorded it, at which
revision and with which outcomes, and where its full results are.

You make the showcase's judgments, by the criteria below, and you deliver it. sprintshow's
commands do the mechanical work. They list and read the evidence as it was recorded, check
your request against it, lay the scenes out and encode the video, and they choose nothing. A
showcase gives no verdict on the change. It says what the evidence shows, failures and
contradictions included, and whether to accept the change stays a person's call.

## What this version reads

This version reads these kinds of evidence:

- the completed runs of an Attest acceptance suite, a run's directory or a directory of
  runs;
- captures: the screenshots a run of a demo script saved with `--screenshots`, with the
  record of each step beside them. You make the captures of the change yourself, at
  each of its two revisions, as [step 3](#the-steps) says, where the app shows in a browser
  page or a terminal. This skill does not guide capturing an iOS app at two revisions.

`sprintshow evidence <location>` reads each of them, and when it refuses a location it names
the kinds it reads. It reads no other evidence, such as a picture a repository keeps or another
tool's results. A before and after pairs two items of one kind, so show Attest runs and
captures in scenes of their own. Writing a demo script is covered by the README's section
"Demo-script format", which this skill does not guide.

## Where things are

- `sprintshow skill` prints this skill's directory in the installed package. The package's
  README is two directories above it. The README's section "The request" says what each
  field of a request means, and its sections "A showcase from validation runs" and
  "A showcase from captures" show the commands together.
- `sprintshow --help` lists each command and its options, and says what `evidence` and
  `showcase` print and when each exits 1.
- [references/attest-runs.md](references/attest-runs.md) says what a completed Attest run
  records and leaves unsaid, and how to tell its runs apart. Read it before you take stock
  of the evidence.
- [references/captures.md](references/captures.md) says what a capture records, how its
  revision is known, and what to look for before a capture is a side. Read it before you
  make captures or take stock of them.

The commands below are written as the package's bin names them. Where that bin is not on
the PATH, put `npx` before each command in a project that installed the package. With no
install, run each one through `npx @zookanalytics/sprintshow`.

## What you start from

- **The change.** Where it is, such as a pull request, a branch or a range of commits. Its
  base and proposed revisions, as commits. Its own words: its title, its description and the
  issue it answers. Its diff.
- **Who receives the showcase, and where.** A reviewer deciding whether to merge, the person
  who asked for the work, or the next agent continuing it, and the place they review the
  change, such as the pull request's conversation.
- **The evidence in reach.** Where the repository keeps its evidence, and your record of
  each item: what it ran against, and why it was made.
- **What may be shown.** What must stay out of the place the showcase is going, such as a
  private app's records, a person's data or a key.
- **How you can deliver it.** The route your caller gives you for posting to that place,
  such as a command or a tool their instructions name.

## Your responsibilities

1. **Purpose and audience.** Say in your own words what the change does and why it matters,
   from the change's own words, and check each statement against the diff. Drop a statement
   the diff does not bear out, such as a promise in the issue that the change did not keep.
   The audience sets the depth. A reviewer needs the changed behavior and the evidence that
   it works, and the next agent needs where the work stands and what it leaves. The
   request's `change` carries the result.
2. **The evidence in reach.** Take stock of every item before you choose any. Read each item
   you may show, and match it to your record of it: the revision it tested, and why it was
   made. Give it a revision and a [role](#the-roles). An item that no record places is
   evidence of neither revision: leave it out, and say in your hand-off which items you left
   out and why. Copy each name, step text and picture path from what
   `sprintshow evidence <location>` prints, never from memory.
3. **The before and after.** The before and after is the change's two revisions, at the
   behavior the change alters: an item at each revision, at the same scenario and step of
   two runs, or the same step of one script's two captures. It
   is never two attempts at one revision, and never a copy broken on purpose to test a
   check, which have roles of their own. A behavior new in the proposed revision has a base
   side that failed or holds nothing for it. Show that side as it was recorded, or as absent
   with why.
4. **The story and its claims.** List each claim your statement makes, and find the
   evidence for each. A claim no item shows goes in `absent`, or comes out of your
   statement. Then choose the scenes, in the order a viewer needs them:
   - the change scene, which says what the viewer needs to read the pictures that follow:
     its summary names the behaviors the scenes show, and its `why` says why the change
     matters. Opening the story, it opens the video in the cover's place, so it is all the
     viewer reads before the first picture, and it holds nothing the pictures do not need. A
     caveat, such as a part of the change that no scene shows, goes in the limits or the
     post;
   - a compare scene for each behavior the change alters, with the picture the same step
     took at each revision, so the changed behavior is the first thing the viewer sees of
     the app;
   - an evidence scene for what a step recorded that its picture does not show, such as the
     values a check read;
   - a diagnostic, when a deliberately broken copy is in reach: an evidence scene of its
     failing check beside the proposed item's passing one, after the scenes of the behavior
     it checks;
   - a results scene for the whole of the evidence shown, so that a highlight keeps its
     meaning.

   Each scene makes one point a viewer can check on screen, and its caption says where to
   look. A scene with two points becomes two scenes, and a step or a recorded value that
   does not bear on its point stays out of it. The caption is yours, and an outcome stays
   as it was recorded. The scene shows a check passing, and the caption does not claim that
   it passed. No caption claims more than its scene shows. A `narration` that says more
   than its caption stays within the same evidence. Give each scene a `hold` as long as a
   viewer takes to read what it shows, and no longer: a scene with much to read holds
   longer, and one with little holds less, so no picture waits behind a card already read.
   The request's top-level `hold` sets the closing card's by the same measure, and the
   cover's when the story does not open with its change scene.
5. **Limits, missing evidence and contradictions.**
   - What you looked for and did not find goes in `absent`, so the viewer knows it was
     looked for. Its `location` names where you looked only when that place holds none of
     its kind of evidence, such as a folder with no runs. A behavior that the evidence in
     reach does not cover takes no location, since the evidence is there, and its note
     names the items you read.
   - Evidence that tells against a claim is shown, never dropped: a check that failed at the
     proposed revision, a picture that does not show what a caption says, or two items that
     disagree. Narrow the claim to what the evidence supports, and show the contradiction
     in a scene or name it in the limits. The outcomes that lint lists as shown in no scene
     are where this starts.
   - An outcome means only what was recorded. A picture with no check beside it shows what
     it shows, and no caption gives it a pass or a fail. A check the evidence holds no
     result for, such as one in a step that did not run, neither passed nor failed, and a
     caption says neither.
   - What the evidence cannot show goes in `limits`, such as fixture data, a platform no
     item used, or a revision that rests on your record because the evidence recorded none.
     A limit is a caveat the viewer needs to judge what the scenes show, in a sentence.
     Detail they do not need on screen, such as each run's id, a hash a run recorded or the
     checks of a scenario no scene is about, is in the account and the post's text. Moving
     detail there never takes a failure or a contradiction off the screen.
6. **Inspecting and refining.** Render the stills and the account, look at each still as the
   viewer will, and hold the showcase to [the checklist](#the-checklist). Edit the request
   and render again until the checklist holds, and only then make the video. Check the
   video itself before you deliver it, as step 7 says. The loop refines the showcase, never
   the change.
   When the evidence shows that the change falls short, the showcase says so, and fixing
   the change is other work.
7. **Delivery.** The showcase is delivered once the person it is for can play the video
   where they review the change, with its account beside it. A path on your machine, or in
   a workspace they cannot open, is not a delivery. [The hand-off](#the-hand-off) says what
   goes with the video and how to check that it arrived.

## The roles

Each item a request names takes one role, with a `note` that says what it is:

- `base` and `proposed`: evidence of the app at that revision. Only these two form a before
  and after.
- `repeat`: another item at a stated revision. Repeats show whether a result holds from run
  to run, and a results scene lists them beside the items it shows.
- `deliberately-broken-copy`: evidence of a copy of the app broken on purpose, which shows
  that a check can fail. It is never a revision of the change. Shown beside the proposed
  item, it shows that the check read what the change does, so its note says what was
  broken.
- `superseded-attempt`: an attempt of the validation itself, such as a run whose own setup
  was wrong. Name it and set it aside, with a note that says why, so the viewer knows it
  exists and why it does not count.

An item the request names and no scene shows is set aside, and its note is what the closing
card and the account say of it.

The engine keeps each role in its place from scene to scene: the base revision's item comes
first, on the left, the proposed revision's last, on the right, and any other item between
them in the request's order. Each scene's header names what it compares. So a viewer follows
a side by where it sits, and a caption names it by its role, such as the change, the base
revision or the copy broken on purpose.

A deliberately broken copy is a diagnostic, not a revision of the change. The caption of the
first scene that shows it introduces it as one: what was broken, and that its failing check
shows the check reads the behavior the change makes. Show it after the scenes of that
behavior, so the viewer has seen the change before its check is tested.

## The steps

1. Read the change, and name its two revisions. For a branch, the base is the commit where
   the branch leaves its target:

   ```bash
   git merge-base <target> <head>
   ```

2. List what each place that keeps evidence holds, and then read each item you may show:

   ```bash
   sprintshow evidence <location>
   ```

   A directory of runs, such as an Attest project's `.attest/runs`, prints a listing of
   them, and an item's own location prints the item. For each picture, it prints the `file`
   its bytes are in and its `size` in pixels, or why it has none.
3. Capture what is missing, when the app shows in a browser page or a terminal and a demo
   script reaches the behavior the change alters. Use a script the repository keeps, or
   write one by the README's section "Demo-script format". Check the base revision out in a
   checkout of its own, beside the change's:

   ```bash
   git worktree add <dir> <base>
   ```

   Prepare it as the repository prepares a checkout, such as by installing its
   dependencies. Then run the same script, from the change's checkout, once against each
   checkout's app, with the same options apart from a port, each into a directory of its
   own. [references/captures.md](references/captures.md) says why each run must start its
   own checkout's app. For a static app, serve each checkout's directory, which takes a free
   port:

   ```bash
   sprintshow run <script.md> --serve-dir <app-dir> --screenshots <shots> --no-video
   ```

   For an app a command starts, give each checkout's run a port nothing answers on, and a
   start command that binds that port, run in that checkout, in quotes when it has spaces.
   `--port` names where the run waits and tells the command nothing. When the command binds
   a fixed port, run the captures one after the other, and start the second once nothing
   answers there:

   ```bash
   sprintshow run <script.md> --serve <start-command> --cwd <checkout> --port 4173 --screenshots <shots> --no-video
   ```

   A terminal script's shell starts in `--cwd`:

   ```bash
   sprintshow run <script.md> --cwd <checkout> --screenshots <shots> --no-video
   ```

   A run exits 3 when a step's proof failed, and its captures are saved all the same. A
   script written for the proposed revision often fails at the base where it needs what the
   change adds, and that step's PNG is the base's side of the pair. Read each capture with
   `sprintshow evidence <shots>` before you name it.
4. Write the request, a JSON file, by the README's section "The request". Each path in it,
   to an item or to an absence's location, is relative to the request's directory.
5. Check the request against the evidence it names, and fix each error until it reports
   none:

   ```bash
   sprintshow lint <request.json>
   ```

   Then read its warnings, which name the failures, skips and missing results that no scene
   shows. Responsibility 5 decides what becomes of each.
6. Render the stills and the account, inspect them, edit the request, and render again:

   ```bash
   sprintshow showcase <request.json> -o <dir> --stills
   ```

   Look at every still in the `scenes` directory, and read `account.json` beside it.
7. Make the video:

   ```bash
   sprintshow showcase <request.json> -o <dir>
   ```

   `sprintshow --help` names the speech key that narrates it. Then watch the video through
   as its viewer will: at its own size and speed, from its first card to its last, cuts
   included. Watching shows what the stills do not: whether each scene can be read in the
   time it holds, and holds no longer, whether a viewer knows which side is which after
   each cut, and whether the first picture of the app comes as soon as the viewer has read
   what they need for it. Where a scene cannot be read in its time, give it a longer `hold`
   or make it hold less. Where the viewer waits on a scene they have read, shorten its
   `hold`. Then make the video again.

   Where you cannot play a video, look at its frames in order instead, one for each second,
   so a scene shows in as many frames as the seconds it holds and each cut falls between
   two frames. This says where the ffmpeg the package uses is, in a line that ends with
   its path, and fetches it first when it is missing:

   ```bash
   sprintshow provision ffmpeg
   ```

   With that path as `<ffmpeg>`, write the frames to an empty directory:

   ```bash
   <ffmpeg> -i <dir>/showcase.mp4 -vf fps=1 <frames>/%03d.png
   ```
8. Deliver the showcase, as [The hand-off](#the-hand-off) says.

## Where the engine leaves work to you

- **Each item's revision.** What `sprintshow evidence <location>` prints says, under
  `revision`, whether an item recorded the revision of the app it tested, and how its
  revision is known when it did not. A capture whose run started its app in a checkout
  records that checkout's commit, and the request states that commit in full. When an item
  recorded none, the request states the revision. Establish it from your record of the
  item, and say in the limits that the revisions rest on that record.
- **Framing a picture.** A `crop` frames the part of a picture that matters, as
  `[left, top, width, height]` in the picture's own pixels. Nothing measures it for you.
  Open the picture's `file`, look at it, and estimate the region with a margin around it,
  within its `size`. At a compare, give both sides the same crop when their screens line
  up, so the viewer compares like with like.
- **Marking a picture.** The page as it was recorded is what the viewer judges, so let them
  see it whole. The pair of pictures at matched crops shows the difference, and the caption
  says where in them to look. A `callout`, given in the same pixels as a crop, is drawn over
  the picture, so it covers the edges of what it marks and some of the page around them. Use
  one only where a viewer could not find the thing the caption names without it, such as a
  small change on a busy page. Place it around that thing with a margin, so that it crosses
  neither the thing nor the result the scene shows. A thing that one revision has and the
  other lacks needs no callout, since the pair already shows it. Render the stills with the
  callout and without it, and keep it only where the scene reads better with it.
- **A mark the evidence carries.** A picture can hold a mark its recording tool drew, such
  as an outline around the element a step read. The mark is the tool's, not the app's, and
  sprintshow shows each picture as it was recorded, marks included. Where another picture
  shows the same state without a mark, such as another step's, show that one. Where only a
  marked picture shows it, say on screen that the mark is the tool's, in the caption or the
  side's `note`, and say in your hand-off that evidence recorded without the mark would show
  the page as its user sees it. [references/attest-runs.md](references/attest-runs.md)
  names the option that draws Attest's.
- **A picture's size in its still.** The engine draws each picture as large as its scene
  leaves room for. A scene of two or more items puts them two to a row, each in a box half
  the still's width, and draws all their pictures at one scale. A crop wider or taller than
  the part that matters draws the text small, on its own side and on the others. Look at each still at its own size, and crop
  tighter where the text a caption points to cannot be read there.
- **A scene that does not fit.** When `sprintshow showcase <request.json> -o <dir> --stills`
  refuses a scene as holding more than its still shows, make the scene hold less. A scene of
  evidence holds fewer steps or recorded values, takes a tighter crop, or becomes two
  scenes. The change scene shows the title, the summary, the why and the two revisions, and
  the label when it opens the video, so it holds less with fewer or shorter summary lines. The closing card lists the limits, the
  absences and the items set aside, so it holds less with fewer or shorter lines.
- **A name an item holds twice.** When lint refuses a scenario's name because it picks more
  than one scenario of an item, show that scenario in a results scene, or name it in the
  limits.

## The checklist

Each item is a judgment, made from the stills, the account and the video.

- The change's title, which opens the video, says what the change does in a sentence a
  reviewer can check against the diff.
- The changed behavior comes first: the change scene says what the viewer needs to read the
  pictures, and a picture of the behavior follows as soon as that is read.
- Each scene makes one point. Its caption says only what the scene shows, and the thing to
  look at is on screen and readable at the still's own size.
- Each picture shows the page itself. No callout, and no mark the recording tool drew,
  covers the thing a scene is about or its result, and each callout marks a thing the
  viewer could not find without it.
- Each before and after pairs the base and proposed revisions at the same scenario and step,
  or the same step of one script, and the difference on screen is the one the change says
  it makes.
- Each caption names a side by its role, and a deliberately broken copy is introduced as a
  diagnostic where it first appears.
- No caption contradicts the outcome beside it, and none gives an outcome the evidence did
  not record.
- Each failure, skip and missing result in lint's warnings is shown, or named in the limits
  with why it does not bear on the change.
- The closing card names what the evidence cannot show, as caveats a viewer can read in its
  time, and the post's text holds the detail the scenes leave out.
- Watched through at its own size and speed, cuts included, each scene can be read in the
  time it holds, and none keeps the viewer waiting once it is read.
- A reader who did not do the work could say from the showcase alone what was done.
- Nothing on screen or in the account must stay out of the place the showcase is going.

## The hand-off

Post the showcase where the person it is for reviews the change, through the route your
caller gives you, and then check that it arrived. One post carries it:

- **The video itself**, uploaded so that it plays there. Use the route your caller names,
  such as a command that posts for them. Where none is named and the change is a GitHub
  pull request you may comment on, a video attached to the pull request's comment plays in
  the comment: `gh pr comment <number> --body-file <file> --attach <dir>/showcase.mp4`
  posts one, with a `gh` whose `gh pr comment --help` lists `--attach`.
- **The account, beside it**, in the post's text:
  - what the showcase shows, in a few sentences;
  - each item shown, with its role, its revision and the run that recorded it, since the
    scenes name an item by its role and revision alone;
  - where it shows a failure or a contradiction, and what its limits say it cannot show;
  - what you could not find or decide, and each item you left out of the request, with
    why;
  - `account.json` itself, such as in a collapsed block, when it fits. Its paths lead to
    files on your machine, so name what the reader cannot open.

Then read the post back. Check that the video is attached and plays, or say what you could
not check, and that the text arrived whole. Give the post's address in your hand-off.

When you cannot deliver the showcase, such as with no route to the place it goes, say so in
your hand-off, with the paths of the video, the stills and the account, and what delivering
it needs.
