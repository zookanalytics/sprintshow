# Completed Attest runs as evidence

An Attest run is one completed run of an acceptance suite: its scenarios, their steps, the
checks each step made with their outcomes and the values they read, and the screenshots the
steps took. `sprintshow evidence <run-dir>` prints one run as recorded.
`sprintshow evidence <runs-dir>` lists the runs in a directory, such as an Attest project's
`.attest/runs`, in the order they were made.

## Which run is which

A directory of runs holds every run the suite made. Among them can be runs at the base and
proposed revisions, repeats, runs against a copy broken on purpose to test a check, dry runs,
and attempts that failed because the suite's own setup was wrong. Nothing in a run says which
of these it is, or which revision of the app it tested. What a run records of the checkout it
ran in, and what that leaves unsaid, is in what `sprintshow evidence <run-dir>` prints.

So match each run to your own record of it, such as the log of the commands that made the
runs, the change's validation notes, or a word from whoever ran them. What the listing gives
for each run helps you match it:

- Its time orders the runs. A record that says the first run at the proposed revision failed
  and the next one passed picks out two runs.
- Its browser mode is `simulated` for a dry run, whose outcomes Attest's stub decided, so it
  shows nothing of the app.
- Runs that share a corpus hash compiled the same scenario definitions. The hash says nothing
  of an app the suite reached at an address, and changes with a file the suite staged into
  its sessions, which a run's `staged` lists.

A run that no record places is evidence of neither revision. So is a run your record places
as a run of something other than the change, such as the tool's own sample, and none of the
roles below fits it. Leave each such run out of the request, and say in your hand-off which
runs you left out and why.

## The roles

- `base` and `proposed`: a run against the app at that revision. Only these two form a
  before and after.
- `repeat`: another run at a stated revision. Repeats show whether a result holds from run
  to run, and a results scene lists them beside the runs it shows.
- `deliberately-broken-copy`: a run against a copy of the app broken on purpose, which shows
  that a check can fail. It is never a revision of the change. Shown beside the proposed
  run, it shows that the check read what the change does, so its note says what was broken.
- `superseded-attempt`: an attempt of the validation itself, such as a run whose own setup
  was wrong. Name it and set it aside, with a note that says why, so the viewer knows the
  run exists and why it does not count.

A run the request names and no scene shows is set aside, and its note is what the account
says of it.

## Reading what a run recorded

- A failed check is the last of its step's checks. The checks after it left no record, so the
  run holds no result for them. No result never means that the behavior was absent, and a
  caption does not say it was.
- A skipped step did not run, because a step before it failed.
- A run made with a selection of scenarios covers part of the suite, and the scenarios it did
  not run are listed as not run. A claim about the whole suite needs runs that ran it all.
- A step's recorded values are what its operation returned, or else what it was called with,
  and its checks read them. Show them with `recorded` where they are the evidence that a
  check read the right thing.
- A picture the run lists as not landed is not in its directory. A scene that needs that
  step shows another of its pictures, or the step with none.

## Looking at a picture

To frame a picture, open its file. A picture a step recorded as `web/002-inspect.png` is in
the run's directory under `scenarios/<scenario id>/`, in the folder of the step's persona or
seat, with the scenario's id and the step's persona as `sprintshow evidence <run-dir>`
prints them. When you are unsure, find it under that scenario's folder by the path the step
recorded.

## Choosing the scenes

- A compare scene for each behavior the change alters: the same scenario and step at each
  revision, with the picture that step took at each.
- An evidence scene for what a step recorded that its picture does not show, such as the
  values a check read, or for a broken copy's failing check beside the proposed run's
  passing one.
- A results scene for the whole of the runs, so that a highlight keeps its meaning: every
  scenario of the base and proposed runs, with the repeats and the runs set aside.
- A behavior new in the proposed revision has a base side that failed or holds nothing for
  it. Show that side as the base run recorded it, or as absent with why.
