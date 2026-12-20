---
name: A showcase of a pull request at the state requested, the design of ss-tyfkj
description: The proposed target for sprintshow, a visual showcase of a pull request at the state requested. It covers the model centered on the change and its base and proposed revisions, the request an outside agent writes and what sprintshow returns, and how evidence from completed validation runs, kept pictures and fresh captures keeps its meaning. It also covers before and after, what a repository's configuration needs to say, the narrated reference made from recorded artifacts with the gaps it found, and how the open epics and the held setup-file design line up, with proposed phases. It opens with what the operator decides.
---

# A showcase of a pull request at the state requested

## What the operator decides

The evidence of what a pull request changes is usually spread across places: an acceptance
tool's report, pictures the repository keeps, a capture someone made. This design makes
sprintshow the place that turns that evidence into one showcase a reviewer can follow. The
showcase says what changed and why it matters, shows the app before and after, and shows
the checks behind it, each as its source recorded it. An outside agent writes the
story. sprintshow composes it and passes no judgment on the change. A narrated reference,
made from the recorded artifacts of a real trial, shows the experience
([The reference showcase](#the-reference-showcase)).

Approving this pull request accepts the design as the target and the calls below. It builds
nothing and starts no work. The phases are the operator's to settle after this review
([Proposed phases](#proposed-phases)).

| Call | This design, and what it costs | The other course, and what it costs |
|---|---|---|
| Where a showcase's story lives | A showcase request: data the agent writes, naming the change, its two revisions, the evidence to show and the scenes. Agents learn one more input beside demo scripts, which stay for fresh captures. | Demo scripts grow evidence and comparisons. Another tool's evidence is restated as steps. In the trial, restating it lost the scenario names and let four captions drift from the scenarios' wording. |
| Who states an outcome | sprintshow reads every outcome, check sentence and recorded value from the source's own results, and refuses a request whose references do not resolve. Each results format needs a reader, built and kept current. | The request states outcomes. No reader is needed, and a showcase can misstate a result with nothing to notice it. |
| What the showcase command's exit says | 0 when the showcase is saved, whatever it shows, failures included, and 1 when it is not. A caller that wants a gate reads the outcomes from the account. | 3 when anything shown failed, as `run` exits for a failed proof. The exit becomes a verdict on the change, and a showcase of work in progress always fails. |
| The first slice | Completed validation runs. It needs no app and no configuration file, and does not wait on the setup-file design. A repository with no supported validation tool gets nothing from it until fresh captures land. | Fresh captures at two revisions (ss-7tg2w.2). It reaches any repository that runs an app, and it waits on the setup-file design (PR #48) and on bringing an app up at a revision. |
| The architecture document | Unchanged by this pull request. This design names what the document gains, and the change lands when the operator commissions the first slice. Until then the document does not show the direction. | The target goes into the document now, with Debt entries that name the epics. Every review then weighs changes against a target that no work is commissioned to build. |

## The direction this design follows

The commissioning conversation (ss-9447m) records the direction, and this task's brief
restates it. In this design's words:

- A showcase demonstrates what is being committed: a pull request at the state requested,
  shown visually, so that it carries more than the pull request's description can.
- Before and after is central. It normally means the base revision against the proposed
  one.
- sprintshow uses evidence that other tools produce after their own development and
  validation. It accepts or rejects nothing and runs no repair loop. A showcase can be
  requested before everything passes.
- The outside agent chooses the story, the interpretation and any further evidence to ask
  for. No reasoning agent is built into sprintshow.
- Golden images stay the repository's, made and judged by its tests. Showing one is not a
  visual-test verdict.

## The model

### The change and its two revisions

A showcase is about one change: a pull request, or any change with a base and a proposed
revision. The request names both by commit. The base is normally where the change leaves
its target branch, and the proposed revision is the head when the showcase is requested.
sprintshow never works either out. Only the caller knows the base of, for instance, a
branch that merges into an integration branch, as ss-7tg2w.2.1's calling surface already
says.

A state is what the app does at one revision. A showcase shows the proposed state, and the
base state beside it wherever the change alters what the app does.

### Evidence, and where it comes from

A showcase draws on three kinds of evidence, in any mix. It needs no particular kind.

| Kind | What it is | Who made it | What sprintshow does with it |
|---|---|---|---|
| A completed validation run | A run of a validation tool the repository uses, such as an Attest run: its scenarios, steps, checks, outcomes, recorded values and pictures | The tool, when the repository ran it | Reads the run's own results, and changes nothing in them |
| A kept picture | A picture the repository keeps at a revision, such as a golden image or a screenshot its tests commit | The repository | Reads the file at that revision, and changes nothing in it |
| A fresh capture | A demo script that sprintshow runs at one revision, against one of the repository's sources | sprintshow, when the request asks | Makes the capture, with its own checks, as `run` makes one today |

Each item carries its kind, its origin, its revision and how that revision is known, its
role, and the outcome of each check its source recorded. Its origin is the tool and its
version and the location of the full results. Its revision is known either because the
source recorded it or because the request states it.

An item's role is one of these. Only base and proposed items form a before and after.

- **base** or **proposed**: evidence of that revision.
- **repeat**: another run at a stated revision.
- **deliberately broken copy**: a copy made to test a check, which is never a revision of
  the change.
- **superseded attempt**: an attempt of the validation itself, such as a run whose own
  setup was wrong.

### Who does what

- **The outside agent** writes the request. It decides what the change is about, which
  evidence tells it, what each scene says and what the viewer should check critically. It
  can ask sprintshow for a fresh capture of something the validation did not cover. It
  reads the account and decides whether more evidence is needed. It may be the agent that
  did the work, or another one.
- **The repository's validation tools** define the claims and the checks, own the
  baselines and golden images, and iterate as development goes. Their completed runs are
  evidence, and a showcase changes none of it.
- **sprintshow** resolves each item from its source and makes any fresh capture the
  request asks for. It composes the scenes into a video and stills and writes the account.
  It checks that the request's references resolve and agree with their sources, and it
  gives no verdict on the change.
- **The recipient**, a reviewer or the next agent, watches the video and reaches each
  shown item's full source through the account.

Demo scripts stay as they are, and a fresh capture still runs one. The request is data an
agent writes, not a script. Whether demo scripts stay markdown is not decided here.

### What the recipient gets

- A narrated video with captions, at a pace a person can read.
- A still of each scene.
- The account. For each scene it lists every item shown, with its origin, revision and
  outcomes and the location of its full results. It also lists the items the request set
  aside and why, the evidence the request declared absent, and the limits.

## The calling surface

```console
$ sprintshow showcase showcase.json -o review/
```

`showcase` reads the request, resolves every item and makes any fresh capture. It writes
`showcase.mp4`, a still of each scene as `scenes/NN-<slug>.png`, and `account.json` into
the directory `-o` names. `sprintshow lint showcase.json` checks a request without
rendering it: every reference resolves, every pair is of the base and proposed revisions,
and nothing contradicts its source.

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
  the two revisions. It is the only interpretation in the request. Everything else names
  evidence or arranges it.
- `label` is a line the cover shows under the title. The reference uses it for its honest
  label.
- `evidence` names each item once, with its kind, where it is, its revision and its role.
- `absent` lists evidence the agent looked for and did not find. The showcase shows it as
  absent rather than leaving it unsaid.
- `story` is the scenes in order. Each scene has the caption the viewer reads and hears,
  an optional `hold` in seconds, and one of four kinds:
  - `change`: the change itself, and where its evidence comes from.
  - `compare`: the same scenario and step, or the same picture, at the base and proposed
    revisions. `crop` frames a part of a picture, and `callout` marks a part of it for the
    viewer. Neither changes the picture.
  - `evidence`: one or more items, each with the checks its source recorded and the values
    those checks read (`recorded`).
  - `results`: every scenario of the named runs, with any repeats and set-aside runs, so a
    highlight keeps its meaning.
- `limits` is what the viewer should check critically. The closing card shows it.

A scene picks an item's scenario, steps and picture by the names its source uses, and
never states an outcome.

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
  "source": "runs/base/report/index.html"
}
```

The account names the runs a scene set aside, with the request's reason, and lists the
evidence the request declared absent.

The exit is 0 when the showcase is saved and 1 when it is not, whatever outcomes it shows.
A narration that fails leaves the silent video, as today. A fresh capture inside a
showcase keeps the cases `run` has for it.

### When something is missing or fails

| Case | What sprintshow does |
|---|---|
| The request does not parse, or a field breaks a rule | Exits 1 before reading any evidence, and names the field. |
| An item's location holds no results or no picture | Exits 1, naming the item and the location. |
| A scene names a scenario, step or picture its run does not hold | Exits 1, naming it, with what the run holds. |
| A compare side is evidence of the other revision, of no revision, or of a broken copy | Exits 1, naming the scene and the side. |
| The two sides of a compare name different scenarios or steps, or ran different scenario definitions | Exits 1, since the sides do not show the same check. |
| A run's recorded commit is not the revision the request states | Exits 1, since the request contradicts its source. |
| A run recorded no commit | Shows the revision as stated by the request, and the account says so. |
| A step the source skipped | Shows it as skipped, never as passed or absent. |
| A check the source holds no outcome for | Shows "no result". |
| A side with no evidence, such as a screen new in the proposed revision | Shows that side as having no counterpart when the request declares it absent, and exits 1 when the request does not. |
| A fresh capture's proof fails | Shows the failure as `run` does, and saves the showcase with exit 0. |
| A fresh capture cannot bring its source up | Exits 1, as `run` does. |

### A kept picture and a fresh capture

This is an illustration of the other two kinds, not part of the reference. A change that
restyles a list, in a repository that keeps a golden image of it and offers its web app as
a source, could show both:

```json
"evidence": {
  "golden-base": { "kind": "kept-picture", "path": "tests/__screenshots__/list.png", "revision": "base" },
  "golden-proposed": { "kind": "kept-picture", "path": "tests/__screenshots__/list.png", "revision": "proposed" },
  "walk-base": { "kind": "capture", "script": "demos/list.md", "source": "web", "revision": "base" },
  "walk-proposed": { "kind": "capture", "script": "demos/list.md", "source": "web", "revision": "proposed" }
},
"story": [
  { "caption": "The repository's reference picture of the list changed with the work.",
    "compare": { "base": { "from": "golden-base" }, "proposed": { "from": "golden-proposed" } } },
  { "caption": "In the running app, the new filter narrows the list in one click.",
    "compare": { "base": { "from": "walk-base", "step": 3 }, "proposed": { "from": "walk-proposed", "step": 3 } } }
]
```

The kept pictures show as the repository's, each at its revision, and as shown, not
compared. When the repository's own test compared a capture with the golden image, that
test's run is the evidence of the comparison, and the showcase shows its result with its
origin. A step that exists only in the proposed revision's script shows its base side as
having no counterpart.

## Evidence keeps its meaning

A highlight is a small part of a run. These rules keep a selection from changing what the
run means.

1. **An outcome comes from its source.** The request names items. sprintshow reads each
   outcome, check sentence and recorded value from the source's results. A request never
   states an outcome.
2. **A highlight carries its run.** Every item shows its run's identity and overall result
   beside it. A passing step of a failed run says that the run failed.
3. **The source's words stay the source's.** Scenario names, step text and check sentences
   show verbatim, set apart from the caption, which is the agent's. Where a source's word
   collides with the showcase's own, the account keeps the source's word and the screen
   uses the showcase's. Attest labels each picture "after: <action>", meaning that the
   picture was taken after that action, so on a base revision's picture that label would
   read as the wrong side.
4. **Four outcomes, each in a word that cannot be read as the claim.** The words are
   passed, failed, skipped (the source says it did not run it) and no result. "No result"
   is the screen's word for absent: the source holds nothing for it, or the evidence does
   not exist. In the reference, the base run recorded only the check that failed in one
   step, so it holds no outcome for that step's second check, "the question's Details offer
   Discuss". The word "absent" there would read as Discuss being absent, though the run's
   recorded values say it was offered.
5. **The whole run stays in reach.** The account lists every scenario of each run a
   highlight comes from, with the location of its full report. A `results` scene puts the
   same in the video.
6. **Set-aside runs are declared.** A run the request names but does not show, such as a
   superseded attempt, is listed in the account with the request's reason. sprintshow
   shows only what the request names and does not search for other runs, so it cannot know
   about a run the request leaves out. What it holds to is that nothing it shows misstates
   its source. A results source in the repository's configuration would let the account
   list every run at each revision ([Proposed phases](#proposed-phases)).
7. **A contradiction is refused.** A stated revision that differs from the run's recorded
   commit, a compare side of the wrong revision, two sides that name different scenarios
   or steps or ran different scenario definitions, and a picture that is not the evidence
   of the named step each stop the showcase.

## Before and after

The pair is the base and proposed revisions the request names. Its sides can come from:

- two runs of the same validation, one at each revision, which ran the same scenario
  definitions, paired by scenario and step;
- one demo script run at each revision as a fresh capture, paired by step, which is
  ss-7tg2w.2's delivery;
- one kept picture at each revision, such as a golden image the change updated;
- a mix, such as a kept picture against a fresh capture. A mixed pair is labeled as one,
  because a difference between its sides can come from how each was made rather than from
  the change.

When only one side exists, the showcase shows that. A step or screen new in the proposed
revision shows its base side as the base evidence recorded it, such as the base run's
failed step with no Accept to click, or as having no counterpart when the base holds
nothing for it. A screen the change removes is the reverse.

Two kinds of pair are not a before and after, and appear only under their own roles:

- two attempts at one revision, which are the validation's own development. In the
  reference, a run at the proposed revision failed every scenario because its setup cut
  the app's document short, and the next run at the same revision passed. That pair shows
  the validation being fixed, not the change.
- the change against a deliberately broken copy. The reference shows one, in a red frame
  and labeled as made to test a check, beside the proposed revision's run. It shows that
  the check read the request: the copy's picture looks alike, and its check failed.

A golden image is the repository's reference picture. Showing one, at either revision, is
showing a kept picture. A comparison of a capture with a golden image is the repository's
check, and the showcase shows its result with its origin and never computes one. A golden
image the change updated makes a before and after of the reference the repository keeps,
labeled as such, which says nothing about whether the app matches it. sprintshow lays a
pair out and marks the callout the request names. It computes no difference between
pictures, as the architecture document's decisions already say.

## What a repository's configuration needs to say

Each need follows from the model. None of it is the story.

- **To make fresh captures:** how each live source is brought up, and how it is brought up
  at a named revision. The setup-file design (PR #48) covers the first. ss-7tg2w adds the
  second as a key on a source, which that design's growth path allows.
- **To show kept pictures:** where the repository keeps pictures and how a picture is
  named, so that a request names a picture without guessing a path. Making, approving and
  updating the pictures stays the repository's.
- **To read completed runs by name:** where each validation tool's runs are kept and which
  reader reads them, so that a request names a run by its id, and the account can list
  every run at each revision. A request can also name a run's directory by path, which
  needs no configuration.

The captions, the scenes, which evidence to show and what it means are the request's,
written for each change. The file stays where things are, and the request says what one
showcase shows.

## The reference showcase

The reference is an 80-second narrated video of the experience this design proposes. It
was made from recorded artifacts of an earlier trial, which ran one web change to a
private board app through an acceptance tool, Attest 0.5.1, at the change's base and
proposed revisions, on fixture data. Its cover and closing card say what it is: an
illustrative composition of recorded artifacts that shows the proposed communication
experience. It is not a working integration, interface or reader, and nothing was rerun
to make it.

It has five scenes between sprintshow's cover and closing card:

1. **What changed**, and why it matters, with the two revisions and every source the
   showcase draws on, including the two kinds of evidence that do not exist for this
   change.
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
| A demo shows a picture sprintshow did not capture only through a page that displays it | Scene pages served with `--serve-dir` | ss-jsk5q |
| No layout for a before and after, a side's label or a callout | Hand-written pages | ss-7tg2w |
| No reader for a validation tool's results | compose.ts read each outcome, check sentence and recorded value | ss-yzhom |
| Nothing writes which scene shows which item, from where | compose.ts wrote the account | the first slice |
| A proof capture shows each frame for 3.5 s, or for its narration and half a second when that is longer, and a script cannot give a dense scene more time | The reference set each frame's time in the kept manifest and encoded it again with `assemble` | the first slice |
| The caption is the narration. Lint warns past 80 characters, so a scene cannot say aloud more than its caption shows | Captions kept short, with the detail on the scene's page | the first slice |
| The cover says "sprintshow · proof" and "5 proof steps", which reads as a proof of the change | The cover's line under the title carries the honest label | the first slice |
| Every scene needs a `_Prove:_` or a `_Fail if:_`, or it is recorded as a manual proof | Each scene's proof checks that its pictures loaded, which is a check of the showcase, not of the change | the first slice |

### What the reference cannot show

- It covers one change on one web page, with fixture data whose write answers were canned.
- Its runs recorded no commit, so the revisions are stated by its request, from the
  trial's record.
- It shows no kept picture, no golden image and no fresh capture. Those kinds are designed
  here and not demonstrated.
- Its layout is the one-off script's, made to carry the content. It is not a proposed
  visual design.

## How the existing work lines up

These are proposals. No epic's contract, dispatch or pull request changes with this
design.

| Work | Reused as it stands | Proposed revision |
|---|---|---|
| ss-yzhom, completed Attest evidence | Its contract: a recipient tells what was checked and tells passed, failed, skipped and missing results apart, source evidence stands in for re-enacting a step, the complete source results stay in reach, highlights keep the run's meaning, and Attest evidence sits beside repository pictures and fresh captures with origins clear. This design's evidence rules generalize it. | It becomes the first reader of completed runs, behind a request, a composition and an account that every source shares rather than Attest's alone. |
| ss-jsk5q, images sprintshow did not capture | Kept pictures, golden images included, as another way sprintshow gets what it shows, beside driving the live app. The repository keeps them, and sprintshow keeps none. | A picture is read at a named revision. Its open question of how a repository lists its pictures becomes a pictures source in the configuration. |
| ss-7tg2w, before and after, and its delivery ss-7tg2w.2 | The caller names the base and sprintshow never works it out, one script runs at both revisions, and each side gets a picture. | A before and after also comes from completed runs and kept pictures, not only fresh captures, and the request names the two revisions. A step only in the proposed revision shows its base side as recorded or as having no counterpart. Its "one demo or several" becomes scenes from separate captures in one request. |
| ss-fou6i and the setup-file design, PR #48 | The file says where to go. Its sources for live apps, `sprintshow sources`, `--config` and ending what a run started all stand. | A script names one source, since a showcase of several sources is composed in a request, so the list form of `**Source:**` can go. Pictures and results sources are classes of entry, as that design's growth path allows, and a request names them where that design has a script name them. A key for bringing a source up at a revision comes with ss-7tg2w. None of this blocks the first slice. |

## Proposed phases

The first slice builds what every later source shares, on the evidence that carried the
reference.

1. **A showcase from completed validation runs.** `sprintshow showcase` and `sprintshow
   lint` take a request with the change, its two revisions, completed Attest runs named by
   path, the four scene kinds, holds and limits. sprintshow returns the video, a still of
   each scene and the account, under the evidence rules and the exit codes above. The
   README says how an agent writes a request. It needs no configuration file and nothing
   from PR #48. It closes the gaps the table above assigns to the first slice, and ss-yzhom's
   reader gap. It would sit under ss-yzhom, whose placement is the operator's.
2. **Kept pictures.** Pictures read from the repository at a revision, labeled as the
   repository's, with the repository's own check result when the request names one. It
   closes ss-jsk5q's gap and would sit under ss-jsk5q.
3. **Fresh captures at two revisions.** sprintshow brings a source up at each revision,
   runs one script at both, and pairs the steps in compare scenes. It closes ss-7tg2w's
   layout gap and is ss-7tg2w.2's delivery. It needs the setup file's work (ss-fou6i.1)
   and a key for a revision.
4. **Evidence sources in the configuration.** `sprintshow sources` lists results and
   pictures sources, a request names a run or a picture by source and id, and the account
   can list every run at each revision. It grows ss-fou6i's file.

The first slice comes first because the reference's value came from validation evidence:
the checks, the recorded request and the outcomes at both revisions. It needs no app, and
it exercises the evidence rules that every later kind reuses. Phase 2 depends only on the
first. Phases 3 and 4 also wait on the setup file's work.

## What the architecture document gains on adoption

When the operator commissions the first slice, [docs/architecture.md](../../docs/architecture.md)
changes by these statements. The definition of a showcase, in the document's purpose and
in the product goals, widens from what a demo script produces to what sprintshow makes
from a demo script or a showcase request.

- **Context:** an agent writes a showcase request as well as a script. A validation
  tool's completed runs, and the pictures a repository keeps at a revision, are systems
  sprintshow reads.
- **Domains:** a Showcase request domain owns a request's parsed change, revisions,
  evidence references and scenes, and must not run anything. An Evidence domain reads a
  source's completed results and a kept picture at a revision. It keeps each outcome, word
  and identity as recorded, and must not restate or judge an outcome. Capture also
  composes a showcase's scenes, and must not compute a difference between pictures.
- **Verticals:** `sprintshow showcase`, which gives a showcase of a change from a request.
- **Cross-cutting rules:** an outcome comes from its source, and a before and after is
  the two revisions the caller names.
- **Decisions:** a showcase's story is a request its caller writes, which sprintshow
  composes without judging the change. The showcase command's exit says whether the
  showcase was saved, not what it shows.
- **Debt:** each part the first slice does not build, named with the epic that carries it.
