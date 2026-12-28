# Attest runs of the sample app

The runs in `runs/` are real Attest output, recorded of one change in sprintshow's own
history: the sample app's Clear done button and the confirmation it asks for, which
commit 69e6e4a added to `examples/sample-app/index.html`. Its parent, a673781, is the base
revision. The tests read these runs, and `showcase.json` is a showcase request over them.

`project/` is the Attest project that recorded them. Its two scenarios open the board and
look for Clear done, and clear a list's done task and read what is left. Every verb is a
deterministic browser action, so a run calls no model. The project stages the checkout's own
`examples/sample-app/index.html` into each session as a static file, so each run tested
the sample app of the checkout it ran in.

## The runs

Each directory is a run's directory, renamed for what it shows. The run's id is in its
files.

| Directory | Attest | Checkout | What it shows |
|---|---|---|---|
| `base` | 0.5.2 | a673781 | Both scenarios fail. A check fails, the steps after it are skipped, and a failed check records the value it read. |
| `proposed` | 0.5.2 | 69e6e4a | Both scenarios pass. |
| `proposed-one-scenario` | 0.5.2 | 69e6e4a, with the project untracked | `--scenario` selected one scenario, so the corpus snapshot lists the other as not selected. The checkout counts as dirty. |
| `proposed-simulated` | 0.5.2 | 69e6e4a | `--dry-run`: the browser mode is simulated, and each picture a step recorded never landed. |
| `proposed-attest-0.5.1` | 0.5.1 | 69e6e4a | One scenario, written by the other Attest version the reader reads. |

The two revisions stage different sample apps, and Attest hashes each staged file into the
corpus hash, so `base` and `proposed` have different corpus hashes although they ran the
same scenario definitions.

## What each directory keeps

Each directory keeps, byte for byte, the files sprintshow reads: `run-report.json`,
`run-admission.json`, `corpus-snapshot.json`, and each PNG a scenario pulled into the run's
directory. It leaves out the rest of what Attest wrote: `events.jsonl`, and the console and
network logs each session pulled, which the report lists and sprintshow never opens.

## Recording them again

Attest runs each session in a shuru microVM, from a checkpoint named `attest-base`. Its
package builds the checkpoint once with `scripts/attest-base/build.sh`.

In a checkout of sprintshow at a revision, with this directory's `project/` copied in as
`attest-showcase/` and listed in the checkout's own `.git/info/exclude`:

```console
$ npm install --prefix attest-showcase @sageox/attest@0.5.2
$ attest-showcase/node_modules/.bin/attest compile --app attest-showcase
$ attest-showcase/node_modules/.bin/attest exec --app attest-showcase
```

The run is written under `attest-showcase/.attest/runs/`. `base` and `proposed` are a
plain `exec` at a673781 and at 69e6e4a. At 69e6e4a, `proposed-one-scenario` adds
`--scenario "The board offers Clear done"` with `attest-showcase/` left out of the exclude
file, `proposed-simulated` adds `--dry-run`, and `proposed-attest-0.5.1` installs
`@sageox/attest@0.5.1` and adds the same `--scenario`.
