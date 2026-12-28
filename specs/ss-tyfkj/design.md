---
name: A showcase of a pull request at the state requested, the design of ss-tyfkj
description: The proposed target for sprintshow, a visual showcase of a pull request at the state requested, made by an outside agent that follows the skill sprintshow ships, with engine commands that do the mechanical work and decide nothing that takes judgment. It covers the model centered on the change and its base and proposed revisions, which work is judgment and which is mechanical, the skill's context, editorial responsibilities and packaging, the engine's operations with their inputs, outputs and failures, the request and what comes back, how evidence keeps its meaning, before and after, what exists today and what the target adds, what a repository's configuration needs to say, recommendations on capture scripts and the setup-file design, the narrated reference with the gaps it found, how the open epics line up, and the proposed slices. It opens with what the operator decides.
---

# A showcase of a pull request at the state requested

## What the operator decides

The evidence of what a pull request changes is usually spread across places: captures of
the app, an acceptance tool's report, pictures the repository keeps. This design makes
sprintshow the way an agent turns that evidence into one showcase a reviewer can follow.
The showcase says what changed and why it matters, shows the app before and after, and
shows the checks behind it, each as it was recorded.

sprintshow does this in two parts. A skill that ships in the package holds the judgment a
showcase needs, and an outside agent carries it out. The engine's commands do the
mechanical work, such as listing the evidence at a location, reading its recorded
outcomes, checking a request against them and composing the video, and they decide
nothing that takes judgment. Neither part gives a verdict on the change, which stays a
person's. A narrated reference, made from the recorded artifacts of a real trial, shows
the experience ([The reference showcase](#the-reference-showcase)).

Approving this pull request accepts the design as the target and the calls below. It builds
nothing itself. It also records the target in the architecture document and the product
goals ([Where the target is recorded](#where-the-target-is-recorded)). The operator's
direction for the first work, given in conversation ss-9447m, is completed Attest runs
first, with the capture work started beside them. That conversation split it into four
pieces of work, which wait on this design. Once it merges, the first slice's engine work
(ss-yzhom.1) and saved capture records (ss-7tg2w.2.2) start, and the skill (ss-1pd7m) and
captures in a showcase (ss-7tg2w.2.3) follow them. The slices past those four stay
proposals ([Proposed slices](#proposed-slices)). The recommendation on Markdown capture
scripts is for the discussion that follows this review, and the operator has accepted the
change this design asks of the setup-file design
([Capture scripts and the setup-file design](#capture-scripts-and-the-setup-file-design)).

| Call | This design, and what it costs | The other course, and what it costs |
|---|---|---|
| How sprintshow guides the agent | A skill in the package, in the open Agent Skills format, which `sprintshow skill` locates. A user points their agent at it once, and an agent that loads no skills reads it as a document. An agent can follow prose badly, and the engine catches only what is mechanical. | An MCP server whose tools are the commands. Its calls are typed, but it is a second interface to keep in step with the command line, and a process each agent runs. It can come later, over the same commands. |
| Where a showcase's story lives | A showcase request: data the agent writes, naming the change, its two revisions, the evidence to show and the scenes. Agents learn one more input beside demo scripts, which stay for captures. | Demo scripts grow evidence and comparisons, and another tool's evidence is restated as steps. In the trial, restating it lost the scenario names and let four captions drift from the scenarios' wording. |
| Who states an outcome | The engine reads every outcome, check sentence and recorded value from the evidence's own results, and refuses a request whose references do not resolve against them. Each results format needs a reader, built and kept current. | The request states outcomes. No reader is needed, and a showcase can misstate a result with nothing to notice it. |
| How a fresh capture joins a showcase | The agent makes it with `sprintshow run` at each revision, and the request names what the run saved. `run` gains an output, a record of each step's outcome beside its pictures, which callers come to depend on. Composing again after an edit runs nothing. | `showcase` runs each script itself. Each edit to a caption runs both captures again, and `showcase` takes on starting and stopping an app at two revisions. |
| What the showcase command's exit says | 0 when the showcase is saved, whatever it shows, failures included, and 1 when it is not. A caller that wants a gate reads the outcomes from the account. | 3 when anything shown failed, as `run` exits for a failed proof. The exit becomes a verdict on the change, and a showcase of work in progress always fails. |
| The first slice | Completed Attest runs, with the skill, as the operator prefers (conversation ss-9447m), so that the first workflow learns early whether completed Attest runs serve a showcase. It needs no app and no configuration file, and it shows the richest checks. Until captures join, it serves only a repository that keeps such runs, and whether Attest's recorded formats carry what a showcase needs is for the slice's own research to find. Saved capture records are built beside it, and captures join the same request, composition and account once both have landed ([Proposed slices](#proposed-slices)). | Captures at the change's two revisions first, with the skill. It reaches every repository whose app sprintshow drives today and needs no validation tool. Each showcase costs a second checkout and its install, with a port of its own for each checkout's run, and a validation tool's checks show only from a later slice. |

## The direction this design follows

The commissioning conversation (ss-9447m) records the direction. This task's brief and its
rework briefs restate it. In this design's words:

- A showcase demonstrates what is being committed: a pull request at the state requested,
  shown visually, so that it carries more than the pull request's description can.
- Before and after is central. It normally means the base revision against the proposed
  one.
- sprintshow uses evidence that other tools produce after their own development and
  validation. It accepts or rejects nothing and runs no repair loop. A showcase can be
  requested before everything passes.
- The product is know-how and an engine. The know-how is a skill that guides an outside
  agent, and the agent does the reasoning: the story, the interpretation and any further
  evidence to ask for. No reasoning agent is built into sprintshow.
- The engine's tools, such as listing the evidence at a location and reading its recorded
  outcomes, are deterministic, and none of them hides an editorial heuristic.
- Giving no verdict is not editorial indifference. The skill guides the interpretation,
  the validation tools supply the recorded checks, and a person keeps the judgment of
  whether to accept the change.
- Golden images stay the repository's, made and judged by its tests. Showing one is not a
  visual-test verdict.
- The first workflow learns from completed Attest runs, and the capture work starts beside
  it. That order is for learning. It does not claim that Attest's formats, or a reader for
  them, are proven.

## The model

### The change and its two revisions

A showcase is about one change: a pull request, or any change with a base and a proposed
revision. The request names both by commit. The base is normally where the change leaves
its target branch, and the proposed revision is the head when the showcase is requested.
The engine never works either out. Only the caller knows the base of, for instance, a
branch that merges into an integration branch, as ss-7tg2w.2.1's calling surface already
says.

A state is what the app does at one revision. A showcase shows the proposed state, and the
base state beside it wherever the change alters what the app does.

### Evidence, and where it comes from

A showcase draws on three kinds of evidence, in any mix. It needs no particular kind.

| Kind | What it is | Who made it | What the engine does with it |
|---|---|---|---|
| A capture | What `sprintshow run` saved from a capture script at one revision: a PNG of each step, and the record of each step's outcome beside them | sprintshow, when the agent ran it | Reads the record and the pictures, and changes nothing in them |
| A completed validation run | A run of a validation tool the repository uses, such as an Attest run: its scenarios, steps, checks, outcomes, recorded values and pictures | The tool, when the repository ran it | Reads the run's own results, and changes nothing in them |
| A kept picture | A picture the repository keeps at a revision, such as a golden image or a screenshot its tests commit | The repository | Reads the file at that revision, and changes nothing in it |

An item's results are what was recorded when the item was made: a capture's record of each
step, or what a validation run wrote of its scenarios, steps, checks, outcomes, recorded
values and pictures. A kept picture is read as the file itself.

Each item carries its kind, its maker, its revision and how that revision is known, its
role, the outcome of each check as its results hold it, and the location of its full
results. Its maker is who made it, as the table names: sprintshow or a validation tool,
with its version, or the repository. Its revision is known either because its results
hold it or because the request states it. A capture's record says how its run reached its
app or shell. For one the run started, it holds the commit of the checkout it started in.
A capture of an app the caller named at an address with `--base-url`, such as a
deployment, leaves the revision to the request. A capture whose run found an app already
answering on `--serve`'s port, and started nothing, is evidence of no revision. Its run
cannot tell which checkout's app it captured, and the caller did not name that app, so the
request cannot state its revision either.

An item's role is one of these. Only base and proposed items form a before and after.

- **base** or **proposed**: evidence of that revision.
- **repeat**: another run of the same validation or capture script at a stated revision.
- **deliberately broken copy**: a copy made to test a check, which is never a revision of
  the change.
- **superseded attempt**: an attempt of the validation or of a capture itself, such as a
  run whose own setup was wrong.

### Who does what

- **The outside agent** follows the skill. It decides what the change is about, which
  evidence tells it, what each scene says and what the viewer should check critically. It
  makes a capture where the evidence it needs does not exist, reads the account, and
  decides whether more evidence is needed. It may be the agent that did the work, or
  another one.
- **The skill** is sprintshow's know-how: the steps the agent takes, the criteria each
  choice turns on, and the command for each mechanical step.
- **The engine** lists and reads evidence, checks a request against it, lays the scenes
  out and encodes the video. It makes no choice that takes judgment.
- **The repository's validation tools** define the claims and the checks, own the
  baselines and golden images, and iterate as development goes. Their completed runs are
  evidence, and a showcase changes none of it.
- **The recipient**, a reviewer or the next agent, watches the video and reaches each
  shown item's full results through the account. A person decides whether to accept the
  change.

Demo scripts stay as they are, and a capture still runs one. The request is data an agent
writes, not a script. [Capture scripts and the setup-file design](#capture-scripts-and-the-setup-file-design)
recommends how demo scripts and the setup file fit the target.

### What the recipient gets

- A narrated video with captions, at a pace a person can read.
- A still of each scene.
- The account. For each scene it lists every item shown, with its maker, revision and
  outcomes and the location of its full results. It also lists the items the request set
  aside and why, the evidence the request declared absent, and the limits.

## Judgment and mechanical work

Each part of making and using a showcase is either a judgment or mechanical work. The
agent makes each judgment by the skill's criteria, except the last, which is a person's. An
engine command does each piece of mechanical work, the same way every time.

| Work | Judgment or mechanical | Who does it |
|---|---|---|
| Saying what the change is for, and whom the showcase serves | Judgment | The agent, by the skill |
| Naming the base and proposed revisions | Judgment, from the change's own record | The agent. The engine checks each against the commit an item's results hold, and never works one out |
| Listing the evidence at a location | Mechanical | `sprintshow evidence` |
| Reading an outcome, a check sentence or a recorded value | Mechanical | `sprintshow evidence`, and `showcase` as it lays a scene out |
| Choosing the evidence that tells the story, and the before and after that shows the change | Judgment | The agent, by the skill |
| Getting evidence that does not exist yet | Judgment to ask for it, mechanical to make it | The agent decides, and `sprintshow run` makes the capture |
| Checking that each reference resolves, each side is of the right revision, and nothing contradicts what was recorded | Mechanical | `sprintshow lint`, and `showcase` before it draws anything |
| Finding the outcomes a request's evidence holds that no scene shows | Mechanical | `sprintshow lint` |
| Deciding what a failure, a gap or a contradiction means for the story | Judgment | The agent, by the skill |
| Writing the captions and the narration | Judgment | The agent |
| Laying the scenes out, drawing the captions, encoding and voicing | Mechanical | `sprintshow showcase`, through the capture and video parts that exist today |
| Judging whether the showcase tells the change truly and readably | Judgment | The agent, from the stills and the account, by the skill's checklist |
| Accepting or rejecting the change | Judgment | A person |

Giving no verdict does not leave a showcase neutral about its evidence. It says in the
agent's words what the change does, shows each check as it was recorded, and says
plainly where the evidence fails, falls short or contradicts the claim. Whether the change
should merge is the one call it leaves to a person.

## The skill

The skill is sprintshow's know-how, written for the outside agent that carries it out. It
holds no code. For each step of making a showcase it gives the criteria the step's choice
turns on, and the exact command for the step's mechanical work. It covers a showcase of
one change. A showcase of a release or of many changes is outside this design.

### What it starts from

- **The change:** where it is, such as a pull request, a branch or a range of commits, its
  base and proposed revisions, its own words, such as its title, its description and the
  issue it answers, and its diff. For a branch, the skill takes the base as the commit where
  the branch leaves its target, `git merge-base <target> <head>`, and the request names it.
- **Who receives the showcase, and what they do with it:** a reviewer deciding whether to
  merge, the person who asked for the work, or the next agent continuing it.
- **The evidence in reach:** the app and how it is brought up, through the options a run
  takes or the repository's setup file once it exists, the validation runs the repository
  keeps and where, and the pictures it keeps.
- **What may be shown:** what must stay out of a showcase that will be published, such as
  a live app's private records or a key a terminal could print.

### Its editorial responsibilities

1. **Purpose and audience.** The agent states in its own words what the change does and
   why it matters, from the change's record, and checks each statement against the diff.
   A statement the diff does not bear out is dropped. The audience sets the depth: a
   reviewer needs the changed behavior and the evidence that it works, and the next agent
   needs where the work stands and what it leaves. The request's `change` carries the
   result.
2. **Evidence, and the before and after.** The agent lists each claim its statement makes,
   and finds for each the evidence that shows it, with `sprintshow evidence` on each
   location in reach. The before and after is the change's two revisions, at the behavior
   the change alters. It is never two attempts of the validation, and never a copy broken
   on purpose to test a check. Where a claim has no evidence and the app can be driven,
   the agent writes a capture script that reaches the behavior and runs it at both
   revisions. Where evidence cannot be had, the agent declares it absent.
3. **Narration.** Each scene makes one point a viewer can check on screen, and its caption
   says where to look. The caption is the agent's, and an outcome stays as recorded: the
   scene shows a check passing, and the caption does not claim that it passed. No caption
   claims more than its scene's evidence shows, and narration that says more than the
   caption stays within the same evidence.
4. **Limits, missing evidence and contradictions.**
   - What the agent looked for and did not find goes in `absent`, with where it looked, so
     the viewer knows it was looked for.
   - Evidence that tells against a claim is shown, never dropped: a check that failed at the
     proposed revision, a picture that does not show what a caption says, or two items of
     evidence that disagree. The agent narrows the claim to what the evidence supports,
     and shows the contradiction in a scene or names it in the limits. Lint's list of
     outcomes that no scene shows is where this starts.
   - What the evidence cannot show goes in `limits`, such as fixture data, a platform none
     of the evidence was made on, or a revision none of it recorded.
5. **Inspecting and refining the result.** The agent renders the stills and the account
   with `sprintshow showcase --stills`, looks at each still as the viewer will, and holds
   the showcase to the checklist below. It edits the request and renders again until the
   checklist holds, and then makes the video. The loop refines the showcase and never the
   change. When the evidence shows that the change falls short, the showcase says so, and
   fixing the change is other work.

The checklist, each item a judgment:

- The cover says what the change does in a sentence a reviewer can check against the diff.
- Each caption says only what its scene shows, and the thing to look at is on screen and
  marked.
- Each before and after pairs the base and proposed revisions at the same step, and the
  difference on screen is the one the change says it makes.
- No caption contradicts the outcome beside it.
- Each failure, skip and missing result in lint's list is shown, or named in the limits
  with why it does not bear on the change.
- The closing card names what the evidence cannot show.
- A reader who did not do the work could say from the showcase alone what was done.
- Nothing on screen must stay out of the place the showcase is going.

### The steps, with their commands

1. Read the change, and name its two revisions.
2. List the evidence in reach: `sprintshow evidence <location>` on each capture's
   screenshots directory, each validation run's directory and each picture path the
   showcase may draw on.
3. Capture what is missing. Check the base revision out in a worktree of its own,
   `git worktree add <dir> <base>`, and prepare it as the repository prepares a checkout,
   such as by installing its dependencies. Run one capture script at each revision, in
   each checkout, with the same options apart from a page script's port:
   `sprintshow run <script> <the app's options> --screenshots <dir> --no-video`. Each run
   must capture an app it started in its checkout. A run's `--serve` uses whatever already
   answers on its port, such as the app left running after testing the change, and starts
   nothing. So give each checkout's run a port of its own that nothing answers on, with
   `--port <N>`, and a start command that binds that port, since `--port` names where the
   run waits and tells the command nothing. When the start command binds a fixed port, run
   the captures one after the other, and start the second once nothing answers on that
   port. The engine refuses, as either side, a capture whose run found an app already
   answering. `--serve-dir` already takes a free port, and an iOS app's start command and a
   terminal script's shell are always the run's own. Once the repository's file lands and
   the script names a source, each run gets its app from the source's `serve`, which starts
   its own. A base checkout with no file, or whose file lacks that source, refuses the run
   at once, so pass the app's options there, which win over the file. A running copy of a
   revision, such as a deployment of the base, is named with `--base-url` in place of a
   checkout.
4. Write the request.
5. Run `sprintshow lint <request>` until it reports no error, and read its list of
   outcomes that no scene shows.
6. Run `sprintshow showcase <request> -o <dir> --stills`, inspect the stills and the
   account, edit the request, and render again.
7. Run `sprintshow showcase <request> -o <dir>`, and hand back the video, the stills and
   the account, saying in the hand-off where the account lists failures.

### How it ships

The skill is a directory in the package, in the open Agent Skills format
([specification](https://agentskills.io/specification)). Its `SKILL.md` carries a `name`
and a `description`, which an agent loads at its start, and a body with the steps and the
criteria above, which the agent loads when the skill applies. A `references/` directory,
read only when a step needs it, holds the request's fields and a file for each kind of
evidence. The format is plain Markdown under two fields of frontmatter, so an agent that
loads no skills reads it as a document. The format's reference tool checks the
frontmatter, with `skills-ref validate`.

`sprintshow skill` prints the directory's path, for a project's install and for npx
alike. The README says how to point an agent at it: link or copy it into the directory the
agent loads skills from, or name it in the agent's instructions. Shipped with the engine,
the skill names only the commands and options of that version, and a test passes each
command line it names through the command-line parser. So it ships first with what the
first slice's commands do, and its capture step joins it when captures join a showcase.

Weighed beside it:

- **An MCP server**, with the commands as its tools and the guidance as its prompts. Its
  calls are typed, but it is a second interface to keep in step with the command line, and
  a process each agent runs. It can be added over the same commands later.
- **The README alone**, as today. It is written for people and holds every command at
  once, and the product goals say a recorder that only takes a script is not the product.
- **A plugin for each agent product.** It names agents, where the product goals say
  whichever agent a team uses.

Until the skill ships, an agent makes a showcase from the README alone, and nothing guides
the judgment this target leaves to the agent. ss-1pd7m holds that work, under ss-yzhom,
after the first slice's engine work (ss-yzhom.1).

## The engine's operations

Each operation is a command, so the skill names it and any other caller runs it the same
way.

| Operation | Input | Output | Fails when | Today |
|---|---|---|---|---|
| `sprintshow run <script> … --screenshots <dir> --no-video` | A capture script, and the app or shell it drives at one revision, named by the options a run takes, or by a source once the setup file lands | A PNG of each step, as today. Beside the directory, as its text record sits, a record of each step, such as `shots.steps.json` beside `shots/`: each step's number, caption, outcome and reason and its PNG, the script's digest, and how the run reached its app or shell: one it started, with the commit of the checkout it started in and whether tracked files differed from it, an address the caller named with `--base-url`, or a server `--serve` found already answering on its port, which it did not start | As today: 1 when no output is saved, and 3, with every output saved, when a proof failed | Exists. The record is new |
| `sprintshow evidence <location> [--revision <commit>]` | A capture's screenshots directory, a validation run's directory, or, with `--revision`, a path in the repository at that commit | One JSON object, the only thing on stdout: the location's kind, maker and recorded revision, and each run, scenario, step, check and picture it holds, in the order its results give, with each outcome as recorded | 1, with nothing on stdout, when the location holds nothing it reads, naming the kinds it reads, or when the commit does not exist | New |
| `sprintshow lint <request>` | A request, and the evidence it names | An error for each reference that does not resolve, each side of the wrong revision or role, each pair that is not exact, each stated revision that differs from a recorded one, each revision stated for a capture whose run found its app already answering, and each declared absence that a location it names contradicts. A warning for each failure, skip or missing result in the named evidence that no scene shows, and for each caption past 80 characters | 1 on an error, and on a warning with `--strict`, as lint of a script exits | Lint exists for scripts. Reading a request is new |
| `sprintshow showcase <request> -o <dir> [--stills]` | A request, and the evidence it names | A still of each scene as `scenes/NN-<slug>.png`, `account.json`, and `showcase.mp4` unless `--stills` | 1, before drawing anything, on an error lint would report, and 1 when an output cannot be saved. 0 once the showcase is saved, whatever outcomes it shows | New. It writes each scene as a page and captures it, as the engine writes its terminal's page and draws its cards today, and the frames go to the encoder `assemble` uses |
| `sprintshow assemble <dir>` | Frames and their `manifest.json` | An MP4, narrated when a speech key is set | As today | Exists, unchanged |
| `sprintshow skill` | Nothing | The path of the skill's directory in the installed package | 1 when the package holds no skill | New |

No operation does any of these, because each takes judgment:

- choose, rank or filter the evidence to show;
- pair two items whose names differ, or match a name loosely;
- work out a revision, or which run is the base;
- summarize a diff, a run or an outcome;
- compute a difference between two pictures, or judge one against a golden image;
- decide whether an outcome supports a caption.

Where a request leaves such a choice open, the command refuses and names it, rather than
make it. A pair of items of one kind is exact: its two sides name the same scenario and
step of two runs, the same step of two captures of one script, or the same picture path. A
mixed pair is the request's to name side by side, and the engine labels it as mixed. Given
the same inputs and the same evidence on disk, `evidence`, `lint` and `showcase --stills`
give the same output on the same engine version and browser build. The narration's voice
comes from the speech service, and a capture shows what the app did when it ran.

## The request and what comes back

```console
$ sprintshow showcase showcase.json -o review/
```

`showcase` reads the request, resolves every item, and writes `showcase.mp4`, a still of
each scene as `scenes/NN-<slug>.png`, and `account.json` into the directory `-o` names. It
runs no capture and drives no app: everything it shows was recorded before it ran.

### The request

This is the request behind the reference showcase, abridged, with its identities replaced.
It names one of the reference's five repeats and three of its six limits. Its paths are
relative to the request's directory, and its revisions are placeholders.

```json
{
  "showcase": 1,
  "label": "An illustrative composition of recorded artifacts, made to show the proposed showcase experience. It is not a working integration, and nothing was rerun to make it.",
  "change": {
    "title": "Accept a question's one recommendation from the board",
    "summary": [
      "A question that carries exactly one recommendation now offers Accept on its row.",
      "Accept answers the question with the operator's yes, and opens no conversation.",
      "Discuss still opens a conversation, and a question with several options still offers no Accept."
    ],
    "why": "Before this change, the operator could answer even a question that already carries a recommendation only by opening a conversation.",
    "base": { "revision": "<base commit>", "label": "the change's parent on main" },
    "proposed": { "revision": "<proposed commit>", "label": "the change, as merged" }
  },
  "evidence": {
    "base-run": { "kind": "validation-run", "tool": "attest", "run": "runs/base", "revision": "base" },
    "proposed-run": { "kind": "validation-run", "tool": "attest", "run": "runs/proposed", "revision": "proposed" },
    "broken-copy": { "kind": "validation-run", "tool": "attest", "run": "runs/broken-copy", "revision": null,
      "role": "deliberately-broken-copy", "note": "a scratch copy of the proposed revision whose Accept answers for the recommended item in place of the question" },
    "repeat-1": { "kind": "validation-run", "tool": "attest", "run": "runs/repeat-1", "revision": "proposed", "role": "repeat" },
    "setup-attempt": { "kind": "validation-run", "tool": "attest", "run": "runs/setup-attempt", "revision": "proposed",
      "role": "superseded-attempt", "note": "Every scenario failed at a Given because the validation's own setup cut the board's document short, and that setup was fixed before the runs shown." }
  },
  "absent": [
    { "kind": "kept-picture", "note": "No golden image or other kept picture of these screens exists, so nothing here is a visual-test result." },
    { "kind": "capture", "note": "No fresh capture: nothing was rerun to make this showcase." }
  ],
  "story": [
    { "caption": "With this change, the operator can accept a question's one recommendation.", "change": true, "hold": 9 },
    { "caption": "Before, the row offers only a conversation. After, it adds Accept.", "hold": 13, "compare": {
      "base": { "from": "base-run", "scenario": "A question with one recommendation offers Accept beside Discuss",
        "steps": ["the operator can answer the question with Accept or with Discuss"], "picture": "web/006-inspect.png", "crop": [34, 336, 1200, 164] },
      "proposed": { "from": "proposed-run", "scenario": "A question with one recommendation offers Accept beside Discuss",
        "steps": ["the operator can answer the question with Accept or with Discuss"], "picture": "web/006-inspect.png", "crop": [34, 336, 1200, 164],
        "callout": [196, 428, 952, 30] } } },
    { "caption": "Accept answers the question with the operator's yes. No conversation opens.", "hold": 10, "evidence": [
      { "from": "proposed-run", "scenario": "The operator accepts a question that carries one recommendation",
        "steps": ["the question records the operator's yes", "no conversation has been opened for the question"],
        "picture": "web/007-inspect.png", "crop": [833, 64, 440, 199], "zoom": 1.25,
        "note": "Fixture data: this answer is canned, and no store write ran." } ] },
    { "caption": "The check read the request, so a copy that answered the wrong question failed.", "hold": 13, "evidence": [
      { "from": "proposed-run", "scenario": "The operator accepts a question that carries one recommendation",
        "steps": ["the question records the operator's yes"], "picture": "web/007-inspect.png", "crop": [833, 64, 440, 62], "zoom": 1.3,
        "recorded": ["question", "sentFor", "status"] },
      { "from": "broken-copy", "scenario": "The operator accepts a question that carries one recommendation",
        "steps": ["the question records the operator's yes"], "picture": "web/007-inspect.png", "crop": [833, 64, 440, 62], "zoom": 1.3,
        "recorded": ["question", "sentFor", "status"] } ] },
    { "caption": "The three scenarios that need Accept failed before the change and pass with it.", "hold": 13,
      "results": { "runs": ["base-run", "proposed-run"], "repeats": ["repeat-1"], "excluded": ["setup-attempt"] } }
  ],
  "limits": [
    "Fixture data: every write answer was canned, so whether Accept records the yes in the store, or starts any work, is not shown.",
    "The acceptance runs recorded no commit. This showcase's request states each run's revision, from the trial's own record.",
    "No golden image exists for these screens. The pictures are the runs' screenshots, shown and not compared."
  ],
  "hold": { "cover": 6, "limits": 16 }
}
```

- `change` is the agent's statement of the change: a title, what changed, why it matters, and
  the two revisions. With the captions, the narration, the notes and the limits, it is the
  agent's words in the request. Everything else names evidence or arranges it.
- `label` is a line the cover shows under the title. The reference uses it for its honest
  label.
- `evidence` names each item once, with its kind, where it is, its revision and its role.
  A capture names the directory `run --screenshots` saved, and the engine reads the record
  beside it.
- `absent` lists evidence the agent looked for and did not find, with where it looked when
  that is a location. The showcase shows it as absent rather than leaving it unsaid, and
  lint checks a location it names, of a kind the engine reads, for that kind of evidence.
- `story` is the scenes in order. Each scene has the caption the viewer reads, an optional
  `narration` when the voice says more than the caption shows, an optional `hold` in
  seconds, and one of four kinds:
  - `change`: the change itself, and where its evidence comes from.
  - `compare`: the same scenario and step, the same step of one capture script, or the
    same picture, at the base and proposed revisions. `crop` frames a part of a picture,
    and `callout` marks a part of it for the viewer. Neither changes the picture.
  - `evidence`: one or more items, each with the checks its results hold and the values
    those checks read (`recorded`).
  - `results`: every scenario of the named runs, or every step of the named captures, with
    any repeats and set-aside runs, so a highlight keeps its meaning.
- `limits` is what the viewer should check critically. The closing card shows it.

A scene picks an item's scenario, steps and picture by the names its results use, or a
capture's step by its number, and never states an outcome.

### What comes back

The account entry for one side of the reference's comparison scene, with its identities
replaced:

```json
{
  "evidence": "base-run",
  "role": "base revision",
  "revision": "<base commit>",
  "revisionKnownFrom": "the run recorded no commit; the request states its revision",
  "tool": "Attest 0.5.1",
  "run": "<base run id>",
  "runOutcome": "failed",
  "runCounts": { "failed": 3, "passed": 2 },
  "scenario": "A question with one recommendation offers Accept beside Discuss",
  "scenarioOutcome": "failed",
  "steps": [ { "text": "the operator can answer the question with Accept or with Discuss", "status": "failed",
    "checks": [ { "check": "the question's row offers Accept", "outcome": "failed" } ] } ],
  "picture": "web/006-inspect.png",
  "pictureLabel": "after: Read what the question's row and Details offer",
  "fullResults": "runs/base/report/index.html"
}
```

The account names the runs a scene set aside, with the request's reason, and lists the
evidence the request declared absent.

The exit is 0 when the showcase is saved and 1 when it is not, whatever outcomes it shows.
A narration that fails leaves the silent video, as today.

### When something is missing or fails

| Case | What the engine does |
|---|---|
| The request does not parse, or a field breaks a rule | Exits 1 before reading any evidence, and names the field. |
| An item's location holds no results, or no picture | Exits 1, naming the item and the location. |
| A scene names a scenario, step or picture the item's results do not hold | Exits 1, naming it, with what the results hold. |
| A compare side is evidence of the other revision, of no revision, or of a broken copy | Exits 1, naming the scene and the side. |
| The two sides of a compare of one kind name different scenarios, steps or pictures, ran different scenario definitions, or are captures of different scripts | Exits 1, since the sides do not show the same check. |
| An item's recorded commit is not the revision the request states | Exits 1, since the request contradicts the item's results. |
| An item's results hold no commit, such as a validation run that records none or a capture of an app the caller named with `--base-url` | Shows the revision as stated by the request, and the account says so. |
| The request states a revision for a capture whose run found an app already answering on `--serve`'s port and started nothing | Exits 1, naming the item and saying that its run captured an app it did not start, which can be another checkout's. The message says to capture again on a port nothing answers on, or to name an app already running with `--base-url`. |
| A capture's checkout had changes to tracked files | Shows the capture as of its commit with changes, lint warns, and the account says so. |
| A step its results show as skipped | Shows it as skipped, never as passed or absent. |
| A check its results hold no outcome for | Shows "no result". |
| A check that failed, at either revision | Shows the failure as recorded, and saves the showcase with exit 0. |
| A side with no evidence, such as a screen new in the proposed revision | Shows that side as having no counterpart when the request declares it absent, and exits 1 when the request does not. |
| A declared absence whose location holds that kind of evidence | Exits 1, naming what the location holds. |

### A capture and a kept picture

This is an illustration of the other two kinds, not part of the reference. A change that
adds a filter to a list, in a repository that keeps a golden image of the list, could show
both:

```json
"evidence": {
  "walk-base": { "kind": "capture", "screenshots": "shots/base", "revision": "base" },
  "walk-proposed": { "kind": "capture", "screenshots": "shots/proposed", "revision": "proposed" },
  "golden-base": { "kind": "kept-picture", "path": "tests/__screenshots__/list.png", "revision": "base" },
  "golden-proposed": { "kind": "kept-picture", "path": "tests/__screenshots__/list.png", "revision": "proposed" }
},
"story": [
  { "caption": "In the running app, the new filter narrows the list in one click.",
    "compare": { "base": { "from": "walk-base", "step": 3 }, "proposed": { "from": "walk-proposed", "step": 3 } } },
  { "caption": "The repository's reference picture of the list changed with the work.",
    "compare": { "base": { "from": "golden-base" }, "proposed": { "from": "golden-proposed" } } }
]
```

The two captures are one script, `demos/list.md`, run at each revision with the same
options apart from the port, so that each run starts its own checkout's app: in the
change's checkout into `shots/proposed`, and in a checkout of the base into `shots/base`.
At the base, step 3 finds no filter to click, so its proof fails and its picture shows the
list as the base leaves it, which is the base's side of the pair. The kept pictures show
as the repository's, each at its revision, and as shown, not compared.
When the repository's own test compared a capture with the golden image, that test's run is
the evidence of the comparison, and the showcase shows its result with its maker.

## Evidence keeps its meaning

A highlight is a small part of a run. These rules keep a selection from changing what the
run means.

1. **An outcome comes from the recorded results.** The request names items. The engine
   reads each outcome, check sentence and recorded value from the item's results. A request
   never states an outcome.
2. **A highlight carries its run.** Every item shows the identity and overall result of the
   run that made it, a validation tool's run or the `sprintshow run` that saved a capture.
   A passing step of a failed run says that the run failed.
3. **Recorded words stay as recorded.** Scenario names, step text and check sentences show
   verbatim, set apart from the caption, which is the agent's. Where a recorded word
   collides with the showcase's own, the account keeps the recorded word and the screen
   uses the showcase's. Attest labels each picture "after: <action>", meaning that the
   picture was taken after that action, so on a base revision's picture that label would
   read as the wrong side.
4. **Four outcomes, each in a word that cannot be read as the claim.** The words are
   passed, failed, skipped (its results say the step did not run) and no result. "No
   result" is the screen's word for absent: the results hold nothing for it, or the
   evidence does not exist. In the reference, the base run recorded only the check that
   failed in one step, so it holds no outcome for that step's second check, "the question's
   Details offer Discuss". The word "absent" there would read as Discuss being absent,
   though the run's recorded values say it was offered.
5. **The whole run stays in reach.** The account lists every scenario of each validation
   run, and every step of each capture, that a highlight comes from, with the location of
   its full results. A `results` scene puts the same in the video.
6. **Set-aside runs are declared.** A run the request names but does not show, such as a
   superseded attempt, is listed in the account with the request's reason. The engine
   shows only what the request names and does not search for other runs, so it cannot know
   about a run the request leaves out. What it holds to is that nothing it shows misstates
   what was recorded. A results source in the repository's configuration would let the
   account list every run at each revision ([Proposed slices](#proposed-slices)).
7. **A contradiction is refused.** A stated revision that differs from a recorded commit, a
   compare side of the wrong revision, two sides of one kind that name different scenarios
   or steps, ran different scenario definitions or are captures of different scripts, and a
   picture that is not the evidence of the named step each stop the showcase.

## Before and after

The pair is the base and proposed revisions the request names. Its sides can come from:

- one capture script run at each revision with `sprintshow run`, paired by step. The base
  side runs in a checkout of the base revision, or against a running copy of it named with
  `--base-url`, such as a deployment. A run in a checkout starts that checkout's app, and a
  capture whose run found an app already answering is neither side;
- two runs of the same validation, one at each revision, which ran the same scenario
  definitions, paired by scenario and step;
- one kept picture at each revision, such as a golden image the change updated;
- a mix, such as a kept picture against a capture. A mixed pair is labeled as one, because
  a difference between its sides can come from how each was made rather than from the
  change.

A script written for the proposed revision often fails at the base where it needs what the
change adds. That step's base side shows the failed proof and the state the base was left
in, which is the base's evidence of not having it, and its caption says what the base
lacks.

When only one side exists, the showcase shows that. A step or screen new in the proposed
revision shows its base side as the base evidence recorded it, such as the base run's
failed step with no Accept to click, or as having no counterpart when the base holds
nothing for it. A screen the change removes is the reverse.

Two kinds of pair are not a before and after, and appear only under their own roles:

- two attempts at one revision, which are the validation's own development, or a
  capture's. In the reference, a run at the proposed revision failed every scenario
  because its setup cut the app's document short, and the next run at the same revision
  passed. That pair shows the validation being fixed, not the change.
- the change against a deliberately broken copy. The reference shows one, in a red frame
  and labeled as made to test a check, beside the proposed revision's run. It shows that
  the check read the request: the copy's picture looks alike, and its check failed.

A golden image is the repository's reference picture. Showing one, at either revision, is
showing a kept picture. A comparison of a capture with a golden image is the repository's
check, and the showcase shows its result with its maker and never computes one. A golden
image the change updated makes a before and after of the reference the repository keeps,
labeled as such, which says nothing about whether the app matches it. The engine lays a
pair out and marks the callout the request names. It computes no difference between
pictures, as the architecture document's decisions already say.

## What exists and what the target adds

| Capability | Today | In the target |
|---|---|---|
| Drive a web app, a shell or an iOS app from a script, and check each step | `run` and `screenshot` | Unchanged. They make the captures a showcase shows |
| A PNG of each step's state | `run --screenshots` | Unchanged, with a record of each step's outcome added beside it |
| Captions, a cover and a closing card drawn in the page | The capture's overlay | Reused for each scene, the cover and the closing card |
| Frames and a manifest encoded to an MP4, with narration and a music bed | `assemble` | Reused: `showcase` hands it the scenes' frames, each with its hold |
| Lint before a capture | `lint` of a script | Extended to a request |
| A static directory served to a page script | `--serve-dir` | Not needed by a showcase. The reference used it to show pictures |
| Another tool's results, read as recorded | None | `evidence`, with a reader for each format, Attest's first |
| A repository's picture at a revision | None | `evidence --revision` |
| A before and after in one frame | None | The compare scene |
| Which scene shows which item, from where | None | `account.json` |
| The know-how an agent follows | The README and its examples | The skill, and `sprintshow skill` |

## What a repository's configuration needs to say

Each need follows from the model. None of it is the story. A source is an entry of the
repository's file, as the setup-file design proposes to call what the file lists.

- **To make captures:** how each live source is brought up. The setup-file design (PR #48)
  covers it. Captures at two revisions need nothing more, because the agent brings the base
  up in a checkout of its own, and each checkout's run starts an app of its own. With
  today's options it does so on a port of its own. Once the file lands, it does so from a
  source's `serve`, which in that design always starts its own app on a free port and
  refuses a port that already answers. `--serve` keeps using an app already answering on
  its port, as the setup-file work's Story, ss-fou6i.1.2, requires of every option a run
  takes today, and the step record and lint keep such a capture off either side instead. A
  base checkout with no file, or whose file lacks the source a script names, refuses that
  run at once, and the options that name the app, which win over the file, bring it up
  there. A key that says a source can be brought up at a named revision, which that
  design's growth path allows, comes with ss-7tg2w.2, for a caller that wants one command
  for both sides.
- **To show kept pictures:** where the repository keeps pictures and how a picture is
  named, so that a request names a picture without guessing a path. Making, approving and
  updating the pictures stays the repository's.
- **To read completed runs by name:** where each validation tool's runs are kept and which
  reader reads them, so that a request names a run by its id, and the account can list
  every run at each revision. A request can also name a run's directory by path, which
  needs no configuration.

The captions, the scenes, which evidence to show and what it means are the request's,
written for each change. The file says where things are, and the request says what one
showcase shows.

## Capture scripts and the setup-file design

The recommendation on Markdown capture scripts is for the discussion that follows this
review. The operator accepted the change the setup-file recommendations ask of PR #48 in
conversation ss-gimy2: a script names one source, and a showcase request names kept
pictures, validation runs and any further source. PR #48 is reworked to it once this design
merges (ss-1yoi8). Nothing here changes PR #48 or retires any work.

### Markdown capture scripts

In this target a demo script keeps the job it has today: it drives the app and checks each
step, so a capture is evidence. The story, the comparisons and the evidence from other
tools live in the request, so nothing in the target asks a script to carry presentation it
does not carry now. Its step captions become the labels a showcase shows beside each
capture's pictures.

That narrows the question of whether demos stay executable Markdown to capture scripts
alone. The target also suggests an answer to whether a demo is a structured sequence that
sprintshow runs or a program its author controls: both, in different places. sprintshow
runs structured scripts, and a program its author controls, such as a test suite, is a
validation tool whose completed runs a reader brings into a showcase, as the first slice
does for Attest's. Neither needs a new runner.

The recommendation is to keep capture scripts in Markdown, and to make the boundary between
instructions and examples part of the grammar: a line inside a fenced code block is never
an action or a proof. Today the parser reads a backtick line inside a fence as an action,
and a terminal script's `run` action runs the command it names, so an example in a step's
prose would run. A parse at main 8fa6b3c of a terminal script whose step shows such an
example returned the example's `run echo example-only` among the step's actions. No
capture is known to have run one. The capture's own pictures and text record would show the
command only after it had run. The fix is one rule in the parser, and it holds for every
surface.

| Course | What it gives | What it costs |
|---|---|---|
| Markdown, with fenced code inert (recommended) | Every script, sample and caller keeps working, and a script still documents the demo it drives | Two syntaxes in one file, whose boundary the parser keeps |
| A structured format for capture scripts, such as JSON or YAML | One syntax, checked against a schema | Every script, and every caller that writes one, changes, while the request already gives structure where the target needs it |
| Both, with Markdown as one form of a structured script | Authors choose | Two forms to keep equal |

### The setup-file design (PR #48)

| Part of PR #48 | How it fits the target | Recommendation, and its consequence |
|---|---|---|
| Sources for live apps, `sprintshow sources`, `--config`, a script's `**Source:**`, and ending what a run started | Unchanged. A capture for a showcase is a `run`, which reads the file as any run does. A source's `serve` always starts its own app and refuses a port that already answers, so a run of a script that names a source never captures another checkout's app | Keep them. The target needs no further key for them |
| `**Source:**` as a list, parsed and refused past one source | A showcase of several sources is one request over several captures, each of one source | Drop the list form, so a script names one source and the parser and `surface` stay simpler. This departs from a ruling that PR #48's design follows, which ss-fou6i's notes record: a demo can name more than one source. A request still shows several sources in one showcase, one after another, but no single take moves between two of them |
| Its growth path: a class of entry, such as kept pictures, that a script names | Pictures and validation runs are evidence a request names, and nothing a script drives | When pictures and runs join the file, a request names them by the entry's name and an id, and `sprintshow sources` lists them. No script names one |
| A key for bringing a source up at another commit | No routed work needs it. The first slice needs no app, and for captures the agent brings the base up in a checkout of its own | It comes with ss-7tg2w.2, whose design waits on PR #48, for a caller that wants one command for both sides |
| What a run hands back that a caller can depend on, which ss-fou6i holds | Saved capture records add one such output, the record of each step's outcome | Settle the record's shape once, in that work (ss-7tg2w.2.2), so the file's work adds nothing of its own about it |

None of this blocks the routed work, and none of it waits on PR #48. The first slice needs
no app. For captures, an agent passes the options a run takes today, with a port of its own
for each checkout's run, or names a source once the file lands, whose `serve` starts its
own app.

## The reference showcase

The reference is an 80-second narrated video of the experience this design proposes. It
was made from recorded artifacts of an earlier trial, which ran one web change to a
private board app through an acceptance tool, Attest 0.5.1, at the change's base and
proposed revisions, on fixture data. Its cover and closing card say what it is: an
illustrative composition of recorded artifacts that shows the proposed communication
experience. It is not a working integration, interface or reader, and nothing was rerun
to make it.

It has five scenes between sprintshow's cover and closing card:

1. **What changed**, and why it matters, with the two revisions, each item of evidence the
   showcase draws on, and the two kinds of evidence that do not exist for this change.
2. **Before and after**: the question's row in the same scenario and step, one acceptance
   run at each revision, with each side's step outcome and the checks the run made there.
3. **What the run recorded** when the operator chose Accept: the answer the page showed,
   with the step's checks and a note that the answer is canned fixture data.
4. **What the check read**: the request's recorded values at the proposed revision, beside
   the deliberately broken copy, whose picture looks alike and whose check failed.
5. **The whole run**: every scenario at both revisions, the failing check of each base
   failure, the repeats at the proposed revision, and the attempt set aside as the
   validation's own.

The video and the files it was made from are kept outside the repository, because the
pictures show the private app's data. The task's notes say where the review copy is. The
public files are [reference/compose.ts](reference/compose.ts), a one-off script that
turns a request into what sprintshow's proof capture renders, and
[reference/README.md](reference/README.md), the commands that rebuild the video from a
request and its evidence.

The composition used today's engine: static scene pages served with `--serve-dir`, a page
script that visits each one, the proof capture for captions and the cover and closing
cards, and `assemble` with narration. compose.ts reads Attest's results only as far as the
reference needs. Its checks refused four wrong requests: one with the broken copy as the
base side, one naming a step the run does not hold, one naming a picture that is not that
step's evidence, and one whose compare sides name different scenarios.

### Gaps the reference found

Today's tooling could not express these, so the reference worked around each:

| Gap | The reference's way round it | Where it belongs |
|---|---|---|
| A demo shows a picture sprintshow did not capture only through a page that displays it | Scene pages served with `--serve-dir` | The first slice lays a validation run's pictures out, captures in a showcase a capture's, and ss-jsk5q's slice the pictures a repository keeps |
| No layout for a before and after, a side's label or a callout | Hand-written pages | The first slice |
| No reader for a validation tool's results | compose.ts read each outcome, check sentence and recorded value | The first slice, ss-yzhom.1 |
| Nothing writes which scene shows which item, from where | compose.ts wrote the account | The first slice |
| A proof capture shows each frame for 3.5 s, or for its narration and half a second when that is longer, and a script cannot give a dense scene more time | The reference set each frame's time in the kept manifest and encoded it again with `assemble` | The first slice |
| The caption is the narration. Lint warns past 80 characters, so a scene cannot say aloud more than its caption shows | Captions kept short, with the detail on the scene's page | The first slice |
| The cover says "sprintshow · proof" and "5 proof steps", which reads as a proof of the change | The cover's line under the title carries the honest label | The first slice |
| Every scene needs a `_Prove:_` or a `_Fail if:_`, or it is recorded as a manual proof | Each scene's proof checks that its pictures loaded, which is a check of the showcase, not of the change | The first slice |

### What the reference cannot show

- It covers one change on one web page, with fixture data whose write answers were canned.
- Its runs recorded no commit, so the revisions are stated by its request, from the
  trial's record.
- It shows no kept picture, no golden image and no capture at two revisions. Those kinds
  are designed here and not demonstrated.
- It does not show the skill or the engine's listing of evidence. Its request was written
  by hand from the trial's records, before any skill existed, and compose.ts read the runs'
  files itself. So it is no proof of the workflow the first slice builds, which is done
  only when a real change is shown through the shipped commands and the installed skill.
- Its layout is the one-off script's, made to carry the content. It is not a proposed
  visual design.

## How the existing work lines up

Conversation ss-9447m filed or placed the four pieces of routed work this table names, under
ss-yzhom and ss-7tg2w.2, and each waits on this design, directly or through another. The
rest are proposals. No epic's contract, dispatch or pull request changes with this design.

| Work | Reused as it stands | Revision |
|---|---|---|
| The know-how an agent follows (ss-1pd7m, placed under ss-yzhom) | The product goal that the know-how ships with sprintshow, and the README's account that none ships yet | The skill this design describes. It ships in the first slice once the engine work (ss-yzhom.1) lands, as the first showcase an agent makes from the installed package, and its capture step comes with captures in a showcase (ss-7tg2w.2.3). |
| ss-7tg2w, before and after, and its Delivery ss-7tg2w.2 | ss-7tg2w.2's aim: a person who did not make a change can say what it did from a showcase of the app before and after it, made the way an outside agent would make it, with only what the package ships. The caller names the base and sprintshow never works it out, one script runs at both revisions, and each side gets a picture. | The second slice works toward that aim under this Delivery: saved capture records (ss-7tg2w.2.2) beside the first slice, then captures in a showcase (ss-7tg2w.2.3), with checkouts the agent prepares. That does not meet ss-7tg2w.2's done-when, in which "sprintshow brings the app up at that commit and as checked out". That bring-up keeps the order ruled in conversation ss-77scc, which ss-7tg2w's notes record: its design, ss-7tg2w.2.1, waits on the setup file's design (PR #48), and its build follows the setup file's. It becomes the fourth slice, for a source whose file says it can. A before and after also comes from completed runs and kept pictures. A step the base cannot reach shows its base side as recorded, or as having no counterpart. Its "one demo or several" becomes scenes from separate captures in one request. |
| ss-yzhom, completed Attest evidence | Its contract: a recipient tells what was checked and tells passed, failed, skipped and missing results apart, recorded evidence stands in for re-enacting a step, the complete recorded results stay in reach, highlights keep the run's meaning, and Attest evidence sits beside repository pictures and fresh captures with each item's maker clear. This design's evidence rules generalize it. | It holds the first slice, in ss-yzhom.1 and ss-1pd7m: the first reader of another tool's runs, with the request, the composition and the account every later kind reuses. This keeps the portfolio's ranks of 2026-12-21, which put it ahead of ss-7tg2w and which the portfolio sync of 2026-12-27 kept, as ss-yzhom's notes record. |
| ss-jsk5q, images sprintshow did not capture | Kept pictures, golden images included, as another way sprintshow gets what it shows, beside driving the live app. The repository keeps them, and sprintshow keeps none. | It stays parked until the first slice lands, as the portfolio sync of 2026-12-21 ruled, which ss-jsk5q's notes record, and then becomes the third slice. A picture is read at a named revision. Its open question of how a repository lists its pictures becomes a pictures source in the configuration. |
| ss-fou6i and the setup-file design, PR #48 | The file says where to go. Its sources for live apps, `sprintshow sources`, `--config` and ending what a run started all stand. | As [the recommendation](#the-setup-file-design-pr-48) says: a script names one source and pictures and runs are entries a request names, which the operator accepted in conversation ss-gimy2 (ss-1yoi8), a key for a revision comes with ss-7tg2w.2, and saved capture records settle the step record's shape. None of this blocks the routed work. |

## Proposed slices

The order follows what the operator chose to learn first. The operator prefers completed
Attest runs first, to learn early whether they serve a showcase, and agreed to start the
capture work beside them (conversation ss-9447m). The portfolio sync of 2026-12-27 kept the
ranks that put completed Attest evidence ahead of the before and after, as ss-yzhom's and
ss-7tg2w's notes record. Conversation ss-9447m split that direction into four pieces of
work, which wait on this design: the first slice's engine work and skill, and the second
slice's record work and join. The slices past those four stay proposals.

1. **A showcase of a change from completed Attest runs, with the skill (ss-yzhom.1, then
   ss-1pd7m).**
   - It builds `evidence` for a validation run, with a reader for Attest's runs, the roles
     of repeat, deliberately broken copy and superseded attempt, and the recorded values.
     It builds the request, the four scene kinds with the whole-run scene among them,
     `absent`, narration, holds and limits, `lint` of a request, `showcase` with
     `--stills`, and the account, which every later kind of evidence reuses. Then it ships
     the skill and `sprintshow skill`.
   - It needs no app, no configuration file and nothing from PR #48. Which of Attest's
     formats and versions the reader takes, and what their records leave uncertain, is for
     the slice's research to find. The reader names what it cannot read instead of
     guessing.
   - It is done when:
     - an agent given only the installed package and a real change whose repository keeps
       completed Attest runs follows the skill and hands back a showcase of it. Each check
       shows its outcome as its run recorded it, each highlight shows its run's overall
       result, and each declared absence shows. Each revision shows as recorded or as the
       request states it, and the account says which;
     - `lint` refuses each case of the failure table that a validation run can meet, in
       tests whose runs are real Attest output: the real change's runs, and publishable
       runs recorded from Attest for each case those do not meet;
     - `showcase --stills`, run twice on one request, gives the same stills and account,
       byte for byte;
     - each command line the skill names parses in a test against the command-line
       interface it ships with, and `skills-ref validate` passes on the skill;
     - a person who did not make the change says what it did from the showcase alone;
     - what the slice learned of Attest's records, the cases its reader does not take and
       the effort a request takes is written down in the slice's spec.
2. **Captures at the change's two revisions (ss-7tg2w.2.2, then ss-7tg2w.2.3).**
   - Its record work builds the record of each step's outcome that `run --screenshots`
     saves, with how its run reached its app. It needs nothing from the first slice and
     starts beside it, and every output a run gives today stays.
   - Its join builds `evidence` for a capture, captures as a compare scene's sides,
     `lint`'s capture cases, with its refusal of a capture whose run found its app already
     answering, and the skill's capture step. It waits on the first slice and on the record
     work, and adds no second request, composition, account or skill.
   - It runs against the options a run takes today, with a port of its own for each
     checkout's run, and against sources once the file lands.
   - Its record work is done on its own when real `run` outputs of the sample app, at two
     commits of a scratch repository, hold each step's outcome and how each run reached
     its app, a run that found an app already answering among them, and every output a run
     gave before stays as it was.
   - The slice is done when:
     - an agent given only the installed package and a real change in a repository whose
       app sprintshow drives follows the skill and hands back a showcase whose compare
       scene shows a changed step at both revisions, each side with its outcome as its run
       recorded it, and whose account names each item's maker and revision;
     - `lint` refuses each case of the failure table that a capture can meet, in tests whose
       captures are real `run` outputs of the sample app at two commits of a scratch
       repository. Among them is a capture whose run found the other commit's app
       answering on its port, while a capture of that app named with `--base-url` shows
       with the revision its request states;
     - a person who did not make the change says what it did from the showcase alone, as
       ss-7tg2w.2's aim asks.
   - The agent prepares both checkouts, so the slice works toward ss-7tg2w.2 and does not
     meet that Delivery's done-when, in which sprintshow brings the app up at the named
     commit.
3. **Kept pictures (ss-jsk5q).** `evidence --revision` reads a picture at a revision,
   labeled as the repository's, with the repository's own check result when the request
   names one. The epic stays parked until the first slice lands.
4. **Evidence sources in the configuration, and a source brought up at a commit (ss-fou6i,
   ss-7tg2w.2).** `sprintshow sources` lists results and pictures sources, a request names
   a run or a picture by source and id, the account can list every run at each revision,
   and a source the file says can run at another commit is brought up there for the
   caller.

The first slice and the second slice's record work run alongside, since neither needs the
other. The second slice's join waits on both. The third slice depends only on the first,
and the fourth also waits on the setup file's work. No work is routed for the third and
fourth slices.

The second slice is built under ss-7tg2w.2 before the setup file lands, as conversation
ss-9447m routed it on the operator's agreement to start the capture work alongside. That
Delivery's own bring-up keeps the order ruled in conversation ss-77scc, which ss-7tg2w's
notes record: its design, ss-7tg2w.2.1, starts once the setup file's design merges, and
its build follows the setup file's. The setup file's work goes on beside the first slice.

Until captures join, the new workflow serves only a repository that keeps completed Attest
runs, which ss-yzhom's notes, from the portfolio sync of 2026-12-21, count as one trial.
Whether Attest's records carry what a showcase needs stays unproven until the first slice's
research. The other order puts captures first, with the skill. It reaches every repository
whose app sprintshow drives today, but each showcase costs a second checkout and its
install, and a validation tool's checks show only from its second slice.

## Where the target is recorded

This pull request records the target in [docs/architecture.md](../../docs/architecture.md),
whose Debt names each part not built and the bead that carries it, and in
[docs/product-goals.md](../../docs/product-goals.md). The README's account of what is not
built yet names it too. The request's fields, the account's entries, the operations'
inputs, outputs and exit codes, the evidence rules in full, the skill's steps and
checklist, and the slices stay in this record.
