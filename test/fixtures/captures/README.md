# Captures of the sample app

`base/` and `proposed/` are real `sprintshow run --screenshots` output, each with the record
of each step beside it (`base.steps.json`, `proposed.steps.json`). They capture the change
the Attest runs in [`../attest`](../attest) record: the sample app's Clear done button and
its confirmation, which commit 69e6e4a added to `examples/sample-app/index.html`. Its
parent, a673781, is the base revision. `showcase.json` is a showcase request that shows the
change from these captures and from those runs, each pair in a scene of its own.

Both ran one script, `demos/keyboard.md`, which commit 69e6e4a added, so the script is
written for the proposed revision. At the base, the steps that reach Clear done fail, and
their PNGs show the board as the base leaves it.

## Recording them again

From a checkout of sprintshow, make a worktree at each revision, and capture the sample app
of each with the checkout's own script and engine:

```console
$ git worktree add --detach <dir>/base a673781
$ git worktree add --detach <dir>/proposed 69e6e4a
$ node src/cli.ts run demos/keyboard.md --serve-dir <dir>/base/examples/sample-app --screenshots test/fixtures/captures/base --no-video
$ node src/cli.ts run demos/keyboard.md --serve-dir <dir>/proposed/examples/sample-app --screenshots test/fixtures/captures/proposed --no-video
```

Each record names the script, the engine and the browser that made it, as the README's
section "The record of each step" says, so a recording made with other ones differs there.
