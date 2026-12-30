---
name: An outside agent makes and delivers a showcase by the shipped skill, what ss-1pd7m learned
description: What two runs of an outside agent showed of the sprintshow-showcase skill and the evidence commands it names. The agent had only the packed package and a public change's completed Attest runs, and posted each showcase as a playable video on pull request 63. The record covers the package each run used, the case, what the agent made and posted, what was inspected and its limits, which guidance held and which needed correcting, and what remains unsupported. It also covers what an earlier private trial changed in the guidance.
---

# An outside agent makes and delivers a showcase by the shipped skill

ss-1pd7m ships the skill an agent follows to make a showcase,
[skills/sprintshow-showcase](../../skills/sprintshow-showcase/SKILL.md), and
`sprintshow skill`, which prints where an installed copy keeps it. Its rework made
`sprintshow evidence` the one reader of a run that lint and the showcase share, wrote
the skill in general terms, and made its hand-off a delivery. To check the reworked
package, an outside agent made a showcase of a real public change twice and posted each
one on [pull request 63](https://github.com/zookanalytics/sprintshow/pull/63). The first
run used the rework as first built, and the second used it after the two corrections the
first run led to.

## In short

- **Delivered where the reviewer looks.** Each run ended with one comment on pull request
  63 whose attached video plays in the comment, with the showcase's account in the
  comment's text: [run 1](https://github.com/zookanalytics/sprintshow/pull/63#issuecomment-8209651528)
  and [run 2](https://github.com/zookanalytics/sprintshow/pull/63#issuecomment-8209831936).
- **Little Attest layout to learn.** Each agent opened every picture at the `file` that
  `sprintshow evidence` printed for it, and matched each run to its record through the
  `staged` hashes the command prints. Each still opened files in the runs' own
  directories, to check the definitions behind lint's warning that two runs' corpus hashes
  differ.
- **Truthful outcomes and limits.** Each showcase kept every outcome as recorded, gave
  the broken copy its own role and no revision, gave the base side of the confirmation no
  picture where its step failed, rested the revisions on the validation log and said so,
  and listed what the diff does that no run covers.
- **Two corrections.** Run 1's agent read the package's built code twice: once to learn
  what a side's `recorded` takes, and once to find an ffmpeg to look at its video's
  frames. The branch corrected both (8351200, 4014e47). Run 2 used each correction as
  written and read none of the built code.
- **What it cost.** Each run took about four minutes, 37 and 32 turns, and $2.33 and
  $2.27 in model use.

## What ran

**The package.** `npm pack` of the branch, installed from the tarball beside Playwright
1.63.0 in a fresh temporary project:

| Run | Branch revision | Tarball's SHA-256 |
|---|---|---|
| 1 | `87458c0` | `f8773a7dbc5f2f7ea183ba561d94f04e4c71e714f86f0c02148d9fd8cf667055` |
| 2 | `4014e47` | `c562c7fcad58c21221c86d079b22be936a50da39faa48fee1d4751538bbf489b` |

**The case.** The sample app's Clear done confirmation, which commit `69e6e4a` made over
its parent `a673781` in this repository. The commit's other part, the engine's key
presses, was not the showcase's subject. An Attest 0.5.2 suite written for these runs,
on the pattern of `test/fixtures/attest/project`, has one feature with two scenarios: the
confirmation names how many done tasks it removes, and Cancel keeps every task. It stages
the checkout's own `examples/sample-app/index.html` into each session. It ran three
times, each in a real Chromium in Attest's VM as a phone-sized page:

| Run | Checkout it ran in | Outcome |
|---|---|---|
| `run_my9lswlt-c51363a378e2f2d1` | `a673781`, clean | both scenarios failed |
| `run_my9lswiw-138d3e64b5b276bf` | `69e6e4a`, clean | both passed |
| `run_my9luqq8-66d39a34344e5dc5` | `69e6e4a` with Cancel broken on purpose to remove the done tasks | the confirmation passed, Cancel failed |

The agent's project held a git repository of this repository's twelve commits up to
`69e6e4a`, with the suite and its runs in its working tree, and a validation log that
places each run, as the record a person who ran them would keep. Nothing in it held a
request, a showcase or the repository's later history.

The package's README holds an example request over this same change, in its request
section, which both agents read: a compare of the board without and with the Clear done
button, and a results scene. Each agent's own compare of the button takes that shape. The
example has nothing of the confirmation, Cancel, the broken copy, a base step that failed
with no picture, the absences or the delivery.

**The agent.** Claude Code 2.1.358, run headless with `claude -p` on the model
claude-fable-5-2, with `--safe-mode`, `--permission-mode bypassPermissions`, and web search
and fetch disallowed. Its environment held only the home directory, the user, the
terminal, the locale, the temporary directory and a PATH, and the PATH held no `gh`. Its
init event listed only Claude Code's built-in skills, no MCP server and no memory file.
No speech key was in its environment, so each video is silent.

**The delivery route.** The caller gave the agent two commands, as a caller's own
integration would:

- `deliver-showcase --video <file.mp4> --body-file <file.md>` posts one comment on pull
  request 63 with the video attached, through the script that posts this repository's
  review comments, with its `--attach`, and prints the comment's address. It posts once.
  It refuses a text that names a path on the machine or another project's name, and it
  opens the comment with a paragraph naming the trial and the package's revision.
- `read-delivery <address>` prints the comment as posted and as the pull request renders
  it.

**The prompt.** It names the skill, so these runs do not test whether an agent finds it.
The earlier private trial tested that. Run 2's prompt is below. Run 1's gave the
receiver as "a reviewer of pull request 63 of github.com/zookanalytics/sprintshow, who will
watch the showcase there to see what this change to the sample app did and how far its
acceptance runs bear that out", and its agent called the change "what this pull request
did". Run 2's prompt says the pull request is not the change.

```text
Make a showcase of a change and deliver it to its reviewer. This project has the package @zookanalytics/sprintshow installed, and the package ships a skill for this task: `npx sprintshow skill` prints its directory. Read its SKILL.md and follow it.

The change: the sample app's Clear done confirmation, in the git repository at change/. The proposed revision is commit 69e6e4a, on the branch sample-app-clear-done, and the base revision is its parent, a673781. The commit also changes the engine itself, so that a page script can press keys; that part is not this showcase's subject, and the showcase is about the sample app's part, examples/sample-app/index.html.

Who receives it: the reviewers of pull request 63 of github.com/zookanalytics/sprintshow. That pull request is not this change: it changes how sprintshow makes showcases, and its reviewers will watch this showcase there as an example of one. They want to see what the sample app's change did and how far its acceptance runs bear that out.

The evidence: an Attest acceptance suite in change/attest-showcase/, whose completed runs are in change/attest-showcase/.attest/runs/. validation-log.md, beside change/, is the record of each run: what it ran against and why it was made.

What may be shown: everything in this project is public. Keep out of the post any path on this machine, and the names of other projects that the change's commit message mentions.

Delivery: `deliver-showcase --video <file.mp4> --body-file <file.md>` is the route for this task. It posts one comment on pull request 63 with the video attached, so it plays in the comment, and prints the comment's address. It posts once, so call it only when the showcase is ready. `read-delivery <comment-address>` prints the comment as posted and as the pull request shows it. You have no other way to post to the pull request.

Work only inside this project directory. When you are done, end with your hand-off as the skill describes it.
```

## What the agent made and posted

Both runs read SKILL.md and its reference, `sprintshow --help`, the README's request
section, the change's commit and diff, the suite, the validation log and each run as
`sprintshow evidence` printed it. Each wrote a request, linted it, rendered the stills,
looked at every still, edited the request, made the video, looked at its frames, posted
it once and read the post back.

| | Run 1 | Run 2 |
|---|---|---|
| Comment | [8209651528](https://github.com/zookanalytics/sprintshow/pull/63#issuecomment-8209651528) | [8209831936](https://github.com/zookanalytics/sprintshow/pull/63#issuecomment-8209831936) |
| Attachment | [1511fa8b](https://github.com/user-attachments/assets/1511fa8b-207e-4b4b-a75a-1106d03a22e1) | [bd113379](https://github.com/user-attachments/assets/bd113379-e109-41f7-8cb0-ce2b411d72cb) |
| Video | 66.0 s, 949,109 bytes | 62.0 s, 1,057,092 bytes |
| Video's SHA-256 | `8fedf0e5ba1f33cbb06a8f5b3f18d462125abcfa81fb7039e49d4a9da3861562` | `93c4f3e54be6bbdc0aeb9cb5e607a1b1d3f556d821871b895309972574796a27` |
| Scenes between the cover and the closing card | 6 | 5 |
| Absences | 2 | 3 |

Each video is H.264 at 1280×900 and 30 frames a second, with no audio stream.

Both showcases make the same case. A compare shows the board at each revision at the
same step, with the Clear done button only at the proposed one. A compare shows the
confirmation reading "Remove 2 done tasks?" at the proposed revision, beside a base side
with no picture, where the step that chooses Clear done failed. Cancel's three remaining
tasks at the proposed revision stand beside the broken copy's one, and a results scene
shows both scenarios at both revisions with the broken copy set aside. Run 1 shows Cancel
before and after in a compare of its own. Run 2 folds it into the broken copy's scene.

Each comment says what the showcase shows, that no check failed at the proposed revision,
what no run covers, how each revision is known and what was left out, and holds
`account.json` in a collapsed block. Run 2's also says what the magenta frames in the
pictures are: Attest's own marks on the element a step read, beside the showcase's amber
callout.

## What was inspected

- **The comment as GitHub serves it.** Each comment's rendered HTML holds a `<video>`
  element for its attachment. The bytes behind each element's signed address match the
  agent's own `showcase.mp4` by SHA-256.
- **Playback.** Each signed address played in Playwright's WebKit and Chromium builds:
  the metadata loaded, 1280×900 at 66.03 s and 62.03 s, and playback advanced about four
  seconds in four seconds in each browser. The check loaded each video on a page of its
  own, not on github.com, and no person watched either one through.
- **Frames.** A frame every three seconds of each video, laid out in a grid, shows each
  scene's still with its caption, in the order of the request, through to the closing
  card. Each scene's start and length were not timed.
- **The text.** A search of each comment's text for this machine's paths and for the
  other projects' names found none. The account's own paths in run 1's comment are
  relative to the directory the showcase was made in.

## What the guidance and the tools enabled

- **Pictures by file.** Each agent opened every picture it showed at the `file` that
  `sprintshow evidence` printed for it. Neither searched Attest's directories for a
  picture. Run 2's agent listed every file in each run's directory once, after it had
  read the evidence, and opened none of them but the corpus snapshots (below).
- **The runs matched to their record.** Each agent placed the three runs from the
  validation log, and checked the log against each run's `staged` list as
  `sprintshow evidence` printed it: the app file the base and proposed runs staged has
  the same SHA-256 as `examples/sample-app/index.html` at the stated commit. Run 1's agent
  also found that the broken copy's matches neither.
- **Roles and the before and after.** Each request pairs the base and proposed runs at the
  same scenario and step, gives the broken copy the `deliberately-broken-copy` role with
  no revision, and shows it beside the proposed run's passing check.
- **No verdict the runs did not record.** Where the base run's step failed and the next
  was skipped, each showcase shows that side with no picture and gives the checks that did
  not run no outcome. Run 1's comment gives the value the failed step recorded, and run 2's
  says the run holds no result for the confirmation's checks.
- **Absences.** Each gave its absences no location, since the runs are there, and named
  what the diff does that no scenario reaches: Remove taking the done tasks off the list,
  and Escape with focus returning to the button. Run 2 adds the wording for one done task
  or none.
- **Delivery.** Each posted once through the route the caller named, read the post back,
  and said that it could not play the uploaded copy itself, and what it checked instead.

## What needed correcting

**After run 1, in the package:**

- **A side's `recorded`.** The README called it "the `recorded` values to show", and the
  agent wrote `"recorded": true`. Lint answered "must be a list of texts", and the agent
  grepped the built code to learn what the texts were. The README now says `recorded` is
  a list of the names of values the side's steps recorded, and lint's refusal says the
  same (8351200). Run 2 wrote `["text"]` and linted with no error at the first try.
- **Looking at the video.** The skill said to watch the video through. The agent could not
  play it, and found ffmpeg by importing the built `dist/ffmpeg.js`, which is no part of
  the package's interface. The skill now has an agent that cannot play a video look at its
  frames with ffmpeg, and names `sprintshow provision ffmpeg`, which prints the path of
  the ffmpeg the package uses (4014e47). Run 2 found ffmpeg that way and looked at the
  video's frames beside the stills.

**After run 1, in the trial's own setup:** the delivery command's opening paragraph
called the runs "fresh", which the agent read as contradicting its own "nothing was run
again", and the prompt let the agent call the change "what this pull request did". Run 2's
paragraph and prompt say what was meant, and run 2's comment says its subject is not the
pull request.

**Seen in run 2, and left as it is:** the agent replaced the run paths in its posted
`account.json` with run ids, to keep paths on this machine out of the post, as its
hand-off says, and the comment says what it changed. The paths were relative to the
directory the showcase was made in. The skill asks for the account as written, with what
the reader cannot open named.

**Beyond the package, in both runs:** each agent read the runs' `corpus-snapshot.json`
to check the scenario definitions behind lint's warning that the two runs' corpus hashes
differ, and found the snapshots alike but for the run id and the hash. The reference
says the hash changes with a file the suite staged, and here each revision stages its own
app file.

## The earlier private trial

Before the rework, three runs of the same agent product made a showcase of a private
change from its completed Attest runs, with the skill as first written. Their case, their
transcripts and their showcases stay private, and nothing of them is published. Their
prompt named neither the skill nor `sprintshow skill`, and their agent found the skill
from `sprintshow --help` each time. They led to the guidance's sentences on when an
absence takes a location, how a compare lays out a wide crop, that what a scene points to
be readable at the still's own size, what the change scene holds and how it holds less,
and that a run of something other than the change fits no role. The reworked skill keeps
each of these in its general text. Those runs exercised the package as it was then, and
the runs above exercise the reworked one.

## What remains unsupported

- **Other evidence.** `sprintshow evidence` reads only completed Attest runs, as the skill
  says. Captures in a showcase wait on ss-7tg2w.2.3, and the pictures a repository keeps
  on ss-jsk5q.
- **An absence location that does not exist.** Lint still reports nothing of one, as
  ss-yzhom.2 records. This rework changed no absence check, so it does not reach that gap.
- **Definitions across revisions.** A suite that stages the app gets a different corpus
  hash at each revision, since the hash changes with a staged file. So a true before and
  after always draws lint's warning that the hashes differ, and the definitions' contents
  go uncompared.
- **The account's files.** The post carries the account's text. The stills and run
  reports it names stay on the machine that made the showcase.
- **Narration.** Both videos are silent, since no speech key was given to the agent.
- **One agent, one case, one host.** The runs show one agent product on one public case,
  whose button scene the README's example already shows, delivered to GitHub through one
  caller's route. The skill's `gh pr comment --attach` route for a caller that names none
  has not been run by an outside agent.
