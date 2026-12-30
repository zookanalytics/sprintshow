---
name: An outside agent makes and delivers a showcase by the shipped skill, what ss-1pd7m learned
description: What five runs of an outside agent showed of the sprintshow-showcase skill, the evidence commands it names and the showcase's presentation. The agent had only the packed package and a public change's completed Attest runs, and posted each showcase as a playable video on pull request 63, where run 5's video replaces the four before it. The record covers the package each run used, the case, what the agent made and posted, what was inspected and its limits, which guidance and presentation held and which needed correcting, and what remains unsupported. It also covers what an earlier private trial changed in the guidance.
---

# An outside agent makes and delivers a showcase by the shipped skill

ss-1pd7m ships the skill an agent follows to make a showcase,
[skills/sprintshow-showcase](../../skills/sprintshow-showcase/SKILL.md), and
`sprintshow skill`, which prints where an installed copy keeps it. To check the package,
an outside agent made a showcase of a real public change and posted it on
[pull request 63](https://github.com/zookanalytics/sprintshow/pull/63), five times.

Runs 1 and 2 checked the first rework, which made `sprintshow evidence` the one reader of a
run that lint and the showcase share, wrote the skill in general terms, and made its
hand-off a delivery. Run 2's video then showed a presentation that made the viewer work to
follow the comparison, and a second rework changed the renderer and the skill. Runs 3, 4
and 5 checked that rework, and run 5's video is the replacement a reviewer judges.

## In short

- **Delivered where the reviewer looks.** Each run ended with one comment on pull request
  63 whose attached video plays in the comment, with the showcase's account in the
  comment's text, but for run 4's, which left the account out: [run 1](https://github.com/zookanalytics/sprintshow/pull/63#issuecomment-8209651528),
  [run 2](https://github.com/zookanalytics/sprintshow/pull/63#issuecomment-8209831936),
  [run 3](https://github.com/zookanalytics/sprintshow/pull/63#issuecomment-8237278960),
  [run 4](https://github.com/zookanalytics/sprintshow/pull/63#issuecomment-8237509636) and
  [run 5](https://github.com/zookanalytics/sprintshow/pull/63#issuecomment-8237833000). Each comment from run 3 on opens by naming the comments it supersedes.
- **A comparison a viewer can follow.** In run 2's video, a note above the broken copy's
  picture put the proposed picture about 37 pixels above it, the proposed revision moved
  from the right to the left in the diagnostic scene and back, and each panel repeated its
  run's id, counts and picture path. In runs 3 to 5, every picture of a scene shares one
  canvas at one scale, the proposed revision stays on the right in every scene and in the
  results table, the diagnostic scene says it is one, and a panel names its role, revision
  and outcome while the results table's head and the account name the runs.
- **The behavior sooner.** Run 2's first picture of the app came 14 seconds in, after a
  cover and a change scene that both showed the title. Runs 3 and 4 still showed it 14 and
  16 seconds in, after the same two cards. From 622e2ac a story that opens with its change
  scene opens the video with it, in the cover's place, and run 5's first picture came 8
  seconds in.
- **Watched whole.** Run 5's video, as GitHub serves it, played through at 1280×900 and
  normal speed, and each of its seven cards and six cuts was looked at full size. Runs 3
  and 4's videos were played and looked at the same way.
- **Little Attest layout to learn.** Each agent took every picture it showed from the
  `file` that `sprintshow evidence` printed for it, and matched each run to its record
  through the `staged` hashes the command prints. Runs 1 to 4 still opened files in the
  runs' own directories, to check the definitions behind lint's warning that two runs'
  corpus hashes differ.
- **Truthful outcomes and limits.** Each showcase kept every outcome as recorded, gave
  the broken copy its own role and no revision, gave the base side of the confirmation no
  picture where its step failed, rested the revisions on the validation log and said so,
  and listed what the diff does that no run covers.
- **Corrections.** Run 1 led to two corrections in the package, run 2's video to the
  presentation rework, run 3 to the skill's hold guidance, run 4 to the opening change
  scene, and runs 4 and 5 to naming the keys of the top-level hold.
- **What it cost.** Each run took three to four and a half minutes, 32 to 44 turns and
  $2.27 to $2.79 in model use.

## What ran

**The package.** `npm pack` of the branch, installed from the tarball beside Playwright
1.63.0 in a fresh temporary project:

| Run | Branch revision | Tarball's SHA-256 |
|---|---|---|
| 1 | `87458c0` | `f8773a7dbc5f2f7ea183ba561d94f04e4c71e714f86f0c02148d9fd8cf667055` |
| 2 | `4014e47` | `c562c7fcad58c21221c86d079b22be936a50da39faa48fee1d4751538bbf489b` |
| 3 | `cd162f8` | `7a6c1f18c4982de9d167f3108c957d99bec59a5f05b77fdc00dfae7cc41e8fac` |
| 4 | `f4cd149` | `883dd928985bcac3a66481548ce5413a4c8e187757b45e46eb8d551d149b2eeb` |
| 5 | `622e2ac` | `839450eea25fa7da26bee785dac03ae7a31d5e74139cbb2cca13e7bb686f3aeb` |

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
section, which every agent read: a compare of the board without and with the Clear done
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
  opens the comment with a paragraph naming the trial and the package's revision. From
  run 3 on, that paragraph also names the earlier comments the video supersedes.
- `read-delivery <address>` prints the comment as posted and as the pull request renders
  it.

**The prompt.** It names the skill, so these runs do not test whether an agent finds it.
The earlier private trial tested that. The prompt of runs 2 to 5 is below. Run 1's gave the
receiver as "a reviewer of pull request 63 of github.com/zookanalytics/sprintshow, who will
watch the showcase there to see what this change to the sample app did and how far its
acceptance runs bear that out", and its agent called the change "what this pull request
did". The later prompt says the pull request is not the change.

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

Every run read SKILL.md and its reference, `sprintshow --help`, the README's request
section, the change's commit and diff, the suite, the validation log and each run as
`sprintshow evidence` printed it. Each wrote a request, linted it, rendered the stills,
looked at every still, edited the request, made the video, looked at its frames, posted
it once and read the post back.

| Run | Comment | Attachment | Video | Video's SHA-256 | Scenes | Absences | First picture of the app |
|---|---|---|---|---|---|---|---|
| 1 | [8209651528](https://github.com/zookanalytics/sprintshow/pull/63#issuecomment-8209651528) | [1511fa8b](https://github.com/user-attachments/assets/1511fa8b-207e-4b4b-a75a-1106d03a22e1) | 66.0 s, 949,109 bytes | `8fedf0e5ba1f33cbb06a8f5b3f18d462125abcfa81fb7039e49d4a9da3861562` | 6 | 2 | not timed |
| 2 | [8209831936](https://github.com/zookanalytics/sprintshow/pull/63#issuecomment-8209831936) | [bd113379](https://github.com/user-attachments/assets/bd113379-e109-41f7-8cb0-ce2b411d72cb) | 62.0 s, 1,057,092 bytes | `93c4f3e54be6bbdc0aeb9cb5e607a1b1d3f556d821871b895309972574796a27` | 5 | 3 | 14 s |
| 3 | [8237278960](https://github.com/zookanalytics/sprintshow/pull/63#issuecomment-8237278960) | [91eaac3b](https://github.com/user-attachments/assets/91eaac3b-3e11-4ab4-9ab5-cc8e67ed0ffc) | 75.0 s, 1,061,388 bytes | `83c329c3f0cc1647e0183e0d235f4ad0e728596ecdfe3b1ce17bf821e6ab6614` | 6 | 3 | 14 s |
| 4 | [8237509636](https://github.com/zookanalytics/sprintshow/pull/63#issuecomment-8237509636) | [60a6bf24](https://github.com/user-attachments/assets/60a6bf24-f0f6-4236-bf7c-db5d777d8b8a) | 79.0 s, 1,061,075 bytes | `b7eb7f5cdf3468788adf595328a37e85944456d7dda3bdf9ce50cf089e839fd7` | 6 | 2 | 16 s |
| 5 | [8237833000](https://github.com/zookanalytics/sprintshow/pull/63#issuecomment-8237833000) | [9cef0832](https://github.com/user-attachments/assets/9cef0832-5733-4d8d-b7cc-e2979e0bec7e) | 64.0 s, 927,400 bytes | `b14cc6d386579f895f1972f2369a925935f6393b4451885c0070780a5170b24c` | 6 | 2 | 8 s |

Scenes counts the story's scenes, the change scene included, and leaves out the cover and
the closing card.

Each video is H.264 at 1280×900 and 30 frames a second, with no audio stream.

Every showcase makes the same case. A compare shows the board at each revision at the
same step, with the Clear done button only at the proposed one. A compare shows the
confirmation reading "Remove 2 done tasks?" at the proposed revision, beside a base side
with no picture, where the step that chooses Clear done failed. Cancel's three remaining
tasks at the proposed revision stand beside the broken copy's one, and a results scene
shows both scenarios at the base and proposed revisions. Runs 1 and 3 to 5 show Cancel
before and after in a compare of its own, and run 2 folds it into the broken copy's scene.
Runs 1 and 2 set the broken copy apart in the results, and runs 3 to 5 give it a column
between the base and proposed runs.

Each comment says what the showcase shows, each run's recorded outcome, what no run
covers, how each revision is known and what was left out. From run 3 on, each also has a
table of the items shown, with each one's role, revision, run and recorded outcome, which
the scenes name by role and revision alone. Runs 1 to 3 and 5 hold `account.json` in a
collapsed block, and run 4 left it out (below). Runs 2, 4 and 5 say what the magenta
frames in the pictures are: Attest's own marks on the element a step read, beside the
showcase's amber callout.

## What was inspected

- **The comment as GitHub serves it.** Each comment's rendered HTML holds a `<video>`
  element for its attachment. The bytes behind each element's signed address match the
  agent's own `showcase.mp4` by SHA-256.
- **Run 5's video, whole, at its own size and speed.** The signed address played in
  Playwright's Chromium on a page of its own, at 1280×900 and a device scale of 1, with a
  screenshot taken about every 0.03 seconds of media from the first frame to the last. It
  played 64.03 seconds of media in 64.04 seconds, with 1,920 frames presented and no gap
  between two of them longer than 50 milliseconds. Grouping the screenshots by the share of
  pixels that changed split the video into its seven cards at six hard cuts, with no change
  inside a card. Each card was looked at full size, and each cut as the two screenshots on
  either side of it.
- **Runs 3 and 4's videos, the same way.** Run 3's played 75.03 seconds in 75.04 seconds
  and run 4's 79.03 seconds in 79.04 seconds, each in its eight cards. Each of run 3's cards
  and cuts was looked at full size. Run 4's three compares and its diagnostic were looked
  at together on one sheet, and its first picture's time was taken from the split.
- **Runs 1 and 2's videos.** Each signed address played in Playwright's WebKit and
  Chromium builds, where the metadata loaded and playback advanced about four seconds in
  four seconds, and a frame every three seconds, laid out in a grid, showed each scene in
  the order of the request. Run 2's was later played through as run 5's was, to time its
  cards.
- **The head's engine against run 5's video.** The commits after the package run 5 used
  change a README sentence, a refusal's wording, a test and this record. At `e744af3` the
  engine draws run 5's request to the same seven stills, byte for byte.
- **The text.** A search of each comment's text for this machine's paths and for the
  other projects' names found none.

**Run 5's cards, as played:**

| Card | Seconds | What it shows |
|---|---|---|
| The change | 0 to 8 | The title, the app's label, three statements, why it matters, and the base and proposed revisions |
| The button | 8 to 14 | The board at each revision at the same step, with Clear done in an amber callout at the proposed one |
| The confirmation | 14 to 23 | No picture at the base revision, where the step failed and the next was skipped, beside the proposed revision's open confirmation |
| Cancel | 23 to 32 | No picture at the base revision, beside the proposed revision's list of three tasks after Cancel |
| The diagnostic | 32 to 42 | The broken copy, outlined in red and named as broken on purpose with what was broken, beside the proposed revision |
| The results | 42 to 50 | Both scenarios at the base revision, the broken copy and the proposed revision, with each run's id and counts |
| The closing card | 50 to 64 | What the evidence cannot show, and what was looked for and not found |

In every card with pictures, the paired pictures, or a picture and the placeholder for one
a run did not record, start at the same height, and the pictures share one scale. The base
revision or the broken copy is on the left, and the proposed revision is on the right, as
it is in the results table. The diagnostic's note sits above the broken copy's picture
without moving either picture.

The check has these limits. It played the video in Chromium on a page of its own, not in
the player github.com wraps around it, and no person watched it. The video is silent, so
the check covers what is shown and when, and no sound.

## What the guidance and the tools enabled

- **Pictures by file.** Runs 1 to 4 opened every picture they showed at the `file` that
  `sprintshow evidence` printed for it. Run 5 copied those files by the printed paths into
  a folder of its own and opened the copies. No agent searched Attest's directories for a
  picture. Runs 2 and 3 each listed the suite's files once, after or beside their first
  read of the evidence, and opened none of them but the corpus snapshots (below).
- **The runs matched to their record.** Each agent placed the three runs from the
  validation log, and checked the log against each run's `staged` list as
  `sprintshow evidence` printed it: the app file the base and proposed runs staged has
  the same SHA-256 as `examples/sample-app/index.html` at the stated commit. Runs 1 and 3
  to 5 also found that the broken copy's matches neither.
- **Roles and the before and after.** Each request pairs the base and proposed runs at the
  same scenario and step, gives the broken copy the `deliberately-broken-copy` role with
  no revision, and shows it beside the proposed run's passing check. From run 3 on, the
  engine placed each role, and no request had to order its sides.
- **No verdict the runs did not record.** Where the base run's step failed and the next
  was skipped, each showcase shows that side with no picture and gives the checks that did
  not run no outcome.
- **Absences.** Each gave its absences no location, since the runs are there, and named
  what the diff does that no scenario reaches: Remove taking the done tasks off the list,
  and Escape with focus returning to the button. Runs 2 and 3 add the wording for one done
  task or none, which runs 4 and 5 give among the limits in their comments.
- **Holds.** Run 5 held its button scene, the one with least to read, 6 seconds and its
  diagnostic, with most, 10. Run 4 held its scenes 9 to 11 seconds. Runs 3 to 5 each held
  the closing card 14 seconds.
- **Looking at the whole video.** From run 3 on, each agent drew the video's frames at one
  a second and looked at them laid out on one sheet. Runs 4 and 5 also opened one or two
  frames full size.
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

**After run 2's video, in the engine and the skill.** The video made its viewer work to
follow the comparison:

- **Pictures that moved with the text beside them.** Each panel was a column of its own,
  so text above one picture, such as the broken copy's note, moved that picture alone. Now
  every panel of a scene shares one grid, in which each picture's canvas starts at the same
  height and every picture takes one scale, and a side with no picture keeps its canvas
  with a placeholder (ab60cfd).
- **Roles that changed sides.** A scene laid its sides out in the request's order, so the
  proposed revision moved to the left in the diagnostic and back. The engine now places
  each role in one place in every scene: the base revision or the broken copy on the left,
  the proposed revision on the right, and the results' columns in the same order. Each
  scene's header says what it compares, and the diagnostic's says it shows a copy of the
  app broken on purpose (014f51f).
- **Provenance that crowded out the behavior.** Each panel repeated its run's id, its
  counts and its picture's path, and the change scene listed every item with its maker and
  run. A panel now
  names its role, revision, outcome and steps, a line under each scene names the tool
  that recorded the outcomes, the results table's head and the account name the runs and
  their counts, and the closing card holds what the scenes leave out (936fc85).
- **The skill.** It teaches the scene order, one point a scene, where each role goes, how
  the diagnostic is introduced, one scale a scene, and a look at the whole video at its own
  size and speed before the hand-off (cd162f8).

**After run 3, in the skill.** Run 3's agent held most scenes 9 seconds, which put its
first picture 14 seconds in again, and used the change scene's `why` for a caveat. The
skill now has each hold last as long as its card takes to read, and no longer, keeps `why`
to why the change matters, and sends caveats to the limits and the post (f4cd149).

**After run 4, in the engine and the README.** Run 4's agent sized its holds by the skill,
and its first picture came 16 seconds in, after a 6 second cover and a 10 second change
scene that both showed the title. A story that opens with its change scene now opens the
video with it, in the cover's place, and lint refuses a cover hold for such a story
(622e2ac). The agent had also grepped the built code for the keys of the top-level
`hold`, which the README did not give, and the README now gives them (13e3f15).

**After run 5, in the parser.** Run 5's package predates 13e3f15. Its agent wrote the
top-level `hold` as a number, read "request: hold must be an object", and grepped the
built code twice for its keys. A value that should be an object now gets the keys the
object takes, as an unknown field already did: "hold must be an object, which takes
cover, limits" (e744af3). No run has exercised 13e3f15 or e744af3.

**Seen, and left as it is:**

- **The account in the post.** The skill asks for `account.json` in the post when it
  fits, with what the reader cannot open named. Runs 1 and 5 posted it as written. Run 2
  replaced its run paths with run ids, run 3 gave them from the change's repository, and
  run 4 left it out and carried each item's role, revision, run and outcomes in a table.
  Each of runs 2 to 4 says in its comment what it did. The prompt asks that no path on
  this machine reach the post, and the account's paths are relative ones.
- **A two-line caption.** Run 5's diagnostic caption runs to two lines, past the one lint
  warns of, and the agent kept it, with a 10 second hold. Both lines show in full for the
  hold.

**Beyond the package, in runs 1 to 4:** each agent read the runs' `corpus-snapshot.json`
to check the scenario definitions behind lint's warning that two runs' corpus hashes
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
  ss-yzhom.2 records. No rework here changed an absence check, so none reaches that gap.
- **Definitions across revisions.** A suite that stages the app gets a different corpus
  hash at each revision, since the hash changes with a staged file. So a true before and
  after always draws lint's warning that the hashes differ, and the definitions' contents
  go uncompared.
- **The account's files.** The post carries the account's text. The stills and run
  reports it names stay on the machine that made the showcase.
- **Playback by the agent.** No agent played its video. Each looked at frames drawn at one
  a second, which shows every card but not the cuts as a viewer sees them.
- **Pacing.** Each hold is the author's, and the engine sets no length. Run 5's video runs
  64 seconds, and its closing card holds 14 of them.
- **Narration.** Every video is silent, since no speech key was given to the agent.
- **One agent, one case, one host.** The runs show one agent product on one public case,
  whose button scene the README's example already shows, delivered to GitHub through one
  caller's route. The skill's `gh pr comment --attach` route for a caller that names none
  has not been run by an outside agent.
