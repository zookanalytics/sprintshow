# Captures as evidence

A capture is what one run of a demo script saved with `--screenshots <shots>`: a PNG of the
state each step left, in `<shots>`, and beside it, at `<shots>.steps.json`, the record of
each step. `sprintshow evidence <shots>` prints a capture as recorded: its script and the
script's digest, its maker, each step's number, caption, outcome and checks with its PNG,
and its revision facts. A capture's item in a request has the `kind` `capture` and names its
`screenshots` directory, and a scene names a capture's steps by number.

## How a capture's revision is known

The record says how the run reached the app, and `revision` in what
`sprintshow evidence <shots>` prints says what that makes the capture evidence of:

- A run that started the app in a checkout, with `--serve-dir`, `--serve` or a terminal
  script's shell, records that checkout's commit. That is the capture's revision, and the
  request names it by the full commit. A checkout whose tracked files differed from its
  commit shows the commit with those changes, and lint warns of it. Commit or set aside
  such changes before you capture, or say in the limits what they were.
- A run against an app you named with `--base-url`, such as a deployment, records no
  revision, and the request states it from your record of what that app runs.
- A run whose `--serve` port already answered started nothing, and its record says it found
  that app. It is evidence of no revision, since the app can be another checkout's, such
  as one left running after you tested the change. Lint refuses it as either side. Capture
  again on a port nothing answers on.

## Pairing two captures

Two captures form a before and after when they ran one script, the same bytes at each
revision, so run the copy from the change's checkout both times. A pair shows the same step
of each. A step the script reaches at both revisions shows what each revision does there.
A step that needs what the change adds fails at the base, and its PNG shows the state the
base left, which is the base's evidence of not having it.

A page capture's PNG shows the whole viewport. A compare draws its two sides side by side
at one scale, so give both the same `crop` around the part that changed.

## Reading what a capture recorded

- A step's outcome is passed, failed, or manual. A manual step has no machine check, so
  nothing checked it, and it shows as no result, never as passed. A capture with such a
  step is not fully checked even when none failed.
- A step's checks are its `_Prove:_` and `_Fail if:_` lines as the script writes them. A
  `_Fail if:_` that passed did not match. One the step's failed `_Prove:_` left unchecked
  is `not-reached` and shows as no result.
- A backtick span inside a fenced block in a step's prose is read as one of the step's
  actions. Keep such examples out of a capture script's steps.
