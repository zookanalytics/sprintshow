---
name: A showcase from completed Attest runs, what ss-yzhom.1 learned
description: What building sprintshow's first showcase slice learned of Attest's record contract, read in Attest 0.5.1 and 0.5.2 and in runs recorded of the sample app. It covers the states read only from Attest's source, the cases the reader and request lint do not take, the one place the build departs from the design in specs/ss-tyfkj, what was weighed and not built, and what writing a showcase request costs.
---

# A showcase from completed Attest runs

ss-yzhom.1 built the first slice of the showcase design
([specs/ss-tyfkj/design.md](../ss-tyfkj/design.md)): `sprintshow evidence`, the showcase
request, `sprintshow lint` of a request, and `sprintshow showcase`, with completed Attest
runs as the one kind of evidence. The README's
[A showcase from validation runs](../../README.md#a-showcase-from-validation-runs) says how
to use them. This page records what the build learned of Attest and of writing a request.

## Where the build departs from the design

The design refuses an item whose recorded commit differs from the revision the request
states. For an Attest run, the build never compares the two. The run's revision is always
the one the request states, and the commit in `run-admission.json` is shown as the checkout
Attest ran in.

An Attest run records the checkout `attest exec` ran in, not the revision of the app it
tested. `captureRunAdmission` (`dist/publication/admission.js`) runs `git symbolic-ref`,
`git rev-parse HEAD` and `git status --porcelain` in the command's working directory. The
app is reached at an address, and Attest may have started it from that checkout, reused one
already answering, or found one a person started. In the trial behind the reference
showcase, one checkout's scenarios ran against the app at both revisions. A refusal of a
mismatch would refuse that honest base side, and a match would not show that the app was at
the stated revision.

## Attest's record contract, as read

Read in Attest 0.5.2's `dist/contracts/report.js`, `dist/contracts/corpus-snapshot.js`,
`dist/publication/admission.js`, `dist/runtime/runner/runner.js`,
`dist/runtime/orchestrator/orchestrator.js` and `dist/compiler/manifest.js`. Checked against
the runs in [test/fixtures/attest/runs](../../test/fixtures/attest/runs), named below by
their directories, and against the trial's eleven runs, made with 0.5.1.

- A run's directory holds `run-report.json`, at format 4 with each scenario's report at
  format 2 inside it, which Attest writes once the run ends. Beside it sit
  `run-admission.json` and `corpus-snapshot.json`, both at format 1, which it writes as the
  run starts. A directory that holds those two and no report is a run that did not finish.
- Every published release from 0.1.0 to 0.5.2 writes these format versions, and fields were
  added within them: a scenario's device in 0.5.0, and a step's seat and the run's devices
  in 0.5.1. Attest's schemas are strict objects, so its parser in one release refuses a field
  a later release added. One meaning changed within format 4: from 0.5.1, a step's pictures
  sit under its seat, or under its persona when it has no seat, where before they sat under
  the persona. So sprintshow reads a run only when it knows the version that wrote it
  (`ATTEST_VERSIONS_READ` in [src/attest.ts](../../src/attest.ts)).
- A picture lands at `scenarios/<scenarioInstanceId>/<seat ?? persona>/<path>`, for each
  reference the scenario's `pulledEvidence` lists. A reference an operation recorded that
  `pulledEvidence` leaves out never landed, and an `attest.runner.evidence-pull-failed`
  diagnostic names it. In the `--dry-run` run `proposed-simulated`, no picture a step
  recorded landed.
- `run-admission.json` holds the checkout's commit and branch, and a dirty flag that counts
  untracked files. `proposed-one-scenario` ran with the Attest project untracked in the
  checkout, and it records the checkout as dirty. A git probe that fails records null, and
  the trial, run outside any git checkout, records null in all eleven runs.
- The corpus hash is the hash of the compile's selection manifest
  (`buildSelectionManifest`). The manifest holds the feature, action, verification and
  personas files by content, the drivers' verb addresses but not their code, the compiler's
  settings and version, and the identity of each file staged into the sessions. So runs of
  the same scenario definitions against two revisions of a staged app have different corpus
  hashes, as `base` and `proposed` do. The 0.5.1 and 0.5.2 runs at one revision share one.
- `engine.fixtures` gives the location, size and sha256 of each file staged into the
  sessions.
- A check is passed or failed, and its `actual` is recorded only when it failed. Evaluation
  is fail-fast: a failed check is its operation's last, and the checks after it leave no
  record. An operation with no check of its own is recorded with the check "verb completed".
- An operation's `body` is what its verb was called with, and is absent for a failure before
  substitution. Its `envelope.data` is what the verb returned.
- A scenario's outcome and its `sessionStatus` answer separate questions. The outcome is
  passed, failed, skipped or unknown, and the session status is completed, failed or
  timeout. A run's `finalizeStatus` is failed when any session did not end or any scenario
  failed or got no verdict, and passed otherwise, even when a scenario was skipped.
- A run made with `--scenario`, `--tag` or `--rerun` covers part of the corpus, and only
  `corpus-snapshot.json` shows what it left out. A scenario the snapshot lists as compiled
  that the report does not hold was not selected, as in `proposed-one-scenario`.
- A run's `browser.mode` is simulated under `--dry-run`, where Attest's stub decides each
  web step's outcome. `proposed-simulated` failed both scenarios without a browser.
- The HTML report exists only when someone runs `attest report`, and one of the trial's runs
  has no `report/` directory. A run's full results are its `run-report.json`.

## States read only from Attest's source

The committed runs hold passed and failed runs and scenarios, a failed check with what it
read, skipped steps, a scenario a run did not select, a simulated browser and pictures that
never landed. These states were read in the source and not recorded, so no test reads a real
run that holds one:

- A scenario's unknown outcome. The report contract says a scenario is unknown when the
  caller asserted nothing, but the 0.5.2 runner records the implicit "verb completed" check
  for an operation with none. It writes unknown only when a scenario's sessions could not be
  admitted (`attest.runner.gang-bootstrap-failed`), with every step skipped and the session
  failed, which takes a provisioning fault.
- A session that timed out. The schema allows timeout, and the 0.5.2 runner writes
  completed or failed for a scenario's session.
- A mixed run. The schema allows it, and no 0.5.2 code writes it.
- An aborted run, which a signal during `attest exec` or a failure before dispatch makes.
  Whether such a run leaves a `run-report.json` was not checked.
- A scenario the compiler did not compile: one excluded by a tag, one with a step that
  matched no definition, and one with no compiled plan.
- Pictures under several personas or seats, and a scenario run on several devices.
- A picture that landed from an earlier session of its scenario and that the run's pull did
  not refresh. Attest's evidence sink keeps a record of which session left each picture, and
  names such a picture in an `attest.runner.evidence-pull-failed` diagnostic saying it may be
  stale. The 0.5.2 runner pulls a scenario's evidence once, after its steps or after a failed
  bootstrap, so the runs recorded here do not hold one. `sprintshow evidence` gives the
  diagnostic as the picture's `notRefreshed`, and lint refuses the picture.

## Cases this build does not take

- A run written by an Attest version other than 0.5.1 and 0.5.2 is refused, naming the
  versions sprintshow reads.
- A run whose report records a scenario's instance id, a persona, a seat or a picture's path
  that would leave the run's directory is refused, naming the field. Attest's own contract
  refuses these, and the reader joins them into the files it reads.
- A scenario a run holds more than once under one name, as a device profile or an outline's
  rows may make, cannot be shown in a compare or an evidence scene. A request names a
  scenario by its name, and lint refuses a name that picks more than one. A results table
  shows each such instance in the run's cell, by its instance id.
- A picture path or a recorded value that more than one of a side's named steps recorded,
  as steps of two personas' sessions can, is refused. A request names a picture by its path
  and a value by its key, so a side that shows one names only the step that recorded it.
- A picture that is not a PNG is listed by `sprintshow evidence` and refused as a scene's
  picture.
- A scene, the cover or the closing card that holds more than its still shows is refused,
  naming it, rather than saved with part of it cut off. A results table is the exception:
  it continues on as many stills as its rows need.
- A capture, a kept picture and `evidence --revision` are later work. ss-7tg2w.2.2 records a
  capture's steps, ss-7tg2w.2.3 puts captures in a showcase, and ss-jsk5q reads the pictures
  a repository keeps. ss-1pd7m carries the skill that guides an agent through a showcase.

## Weighed and not built

- Reading runs with Attest's own `parseRunReport`. Installing `@sageox/attest@0.5.2` brings
  236 packages, Stagehand and its model SDKs among them, where sprintshow has four runtime
  dependencies. Its strict objects would refuse a run a later Attest wrote, and it parses
  neither the admission nor the corpus snapshot, so sprintshow would need its own reading of
  those either way.
- Loading the Attest a repository installed, at run time. What `evidence` prints would then
  depend on which Attest sits beside the runs, it could not read runs copied away from their
  repository, the committed fixtures among them, and it imports Attest's whole engine.
- Checking a staged static app against the stated revision. `engine.fixtures` records each
  staged file's sha256, which could be compared with that file at the stated revision. It
  needs a map from staged location to repository path that the request does not carry, and
  it covers only an app staged with `session.fixtures`.
- Refusing every compare pair whose corpus hashes differ. A change that edits its own
  acceptance scenarios, or whose app is staged, has a different corpus hash at each
  revision, so the refusal would refuse the common case, the sample-app request among them.
  A pair whose hashes differ or are missing stands only when the scenario's recorded step
  texts and definition files are identical, with a warning that the definitions' contents
  were not compared.

## What writing a request costs

- The reference showcase's hand-written request is 244 lines: 9 items of evidence, 2
  declared absences, 5 scenes, 6 limits, 6 step texts copied word for word, and 5 crops and
  1 callout in pixels. It reads unchanged in the format this build ships. Lint finds nothing
  in it, and `showcase` renders its five scenes with no scene page written, into a silent
  video of the reference's 80 s at the request's holds. The reference took compose.ts and a
  page for each scene.
- The sample-app request, [showcase.json](../../test/fixtures/attest/showcase.json), is 46
  lines: 4 items, 1 absence, 5 scenes, 3 limits, 5 step references, and 4 crops and 2
  callouts.
- `sprintshow evidence` prints each scenario name, step text and picture path as recorded,
  so an author copies them instead of retyping them. Crops and callouts are still measured by
  hand from each picture, and nothing in this build helps with them. No record says how long
  either request took to write.

## The fixture runs

[test/fixtures/attest/README.md](../../test/fixtures/attest/README.md) says what each run
shows and the commands that record them again. The runs stage the sample app as a static
file and drive it on the web executor's phone profile, which keeps each picture small.
