# Completed Attest runs as evidence

An Attest run is one completed run of an acceptance suite: its scenarios, their steps, the
checks each step made with their outcomes and the values they read, and the screenshots the
steps took. `sprintshow evidence <run-dir>` prints one run as recorded, with the file and
size of each screenshot. `sprintshow evidence <runs-dir>` lists the runs in a directory,
such as an Attest project's `.attest/runs`, in the order they were made. A run's item in a
request has the `kind` `validation-run` and the `tool` `attest`.

## Which run is which

A directory of runs holds every run the suite made. Among them can be runs at the base and
proposed revisions, repeats, runs against a copy broken on purpose to test a check, dry runs,
and attempts that failed because the suite's own setup was wrong. Nothing in a run says which
of these it is, or which revision of the app it tested. A run records the checkout
`attest exec` ran in, which holds the scenarios, and `ranIn`'s note in what
`sprintshow evidence <run-dir>` prints says what that leaves unsaid.

So match each run to your own record of it, such as the log of the commands that made the
runs, the change's validation notes, or a word from whoever ran them. What the listing gives
for each run helps you match it:

- Its time orders the runs. A record that says the first run at the proposed revision failed
  and the next one passed picks out two runs.
- Its browser mode is `simulated` for a dry run, whose outcomes Attest's stub decided, so it
  shows nothing of the app. A run's item names it under `standIn`, and lint refuses it as a
  side of a before and after.
- Runs that share a corpus hash compiled the same scenario definitions. The hash says nothing
  of an app the suite reached at an address, and changes with a file the suite staged into
  its sessions, which a run's `staged` lists.

A run your record places as a run of something other than the change, such as the tool's own
sample, is evidence of neither revision, and no role fits it. Leave it out of the request.

## Reading what a run recorded

- A failed check is the last of its step's checks. The checks after it left no record, so the
  run holds no result for them. No result never means that the behavior was absent, and a
  caption does not say it was.
- A skipped step did not run, because a step before it failed.
- A run made with a selection of scenarios covers part of the suite. Its item lists the
  scenarios it did not run under `notRun`, each with why. A claim about the whole suite
  needs runs that ran it all.
- A step's recorded values are what its operation returned, or else the body it was called
  with (`calledWith`), and its checks read them. Show them with `recorded` where they are
  the evidence that a check read the right thing.
- An `inspect` step whose driver named `highlight` draws an outline around the elements it
  names, in that step's screenshot. The outline is Attest's, not the app's. A suite whose
  pictures are to show the page as its user sees it leaves `highlight` out.
- A screenshot the run lists as not landed is not in its directory, and `notLanded` says
  why. A scene that needs that step shows another of its screenshots, or the step with
  none. A screenshot with `notRefreshed` holds bytes an earlier session of the scenario
  left, which may not show this run, and lint refuses it.
