# sprintshow

**SprintShow shows you what changed, in a showcase anyone can follow**

When work lands, start with "show me". Your agent finishes a change, and a showcase is
waiting with it: the app on screen, before and after, each step captioned. You see what
was done before you open the diff, with nothing to check out and nothing to start up.

SprintShow gives your agents the know-how and the engine, so a showcase comes with every
piece of work without your asking. When you want something larger, a major release or a
recap of the week's changes, tell an agent what to look for and it builds that too.

A showcase is more than a recording. Its steps carry checks of what the work was meant to
do, so SprintShow catches the place where what was built parts from what was intended, and
puts a picture of it in front of you. Anything that turned up unplanned is set apart.
SprintShow gives no verdict. It shows you where to look, and the call is yours.

It works with what you already run. If your work shows in a browser, a terminal or an iOS
simulator, SprintShow can show it: running on your laptop, at a preview URL, or straight
from the screenshots your tests already take. Setup is one small file in your repository,
written once with your agent. From then on SprintShow knows what to start and where to
look, every time.

What comes back is yours to pass on: the video, and a picture of every step and every
failed check, ready for a reviewer or for the next agent.

The text above is where sprintshow is going, and part of it is built. Today, from a demo
script, sprintshow drives an app in a browser page, a shell in a terminal or an iOS app on
a simulator. It checks the script's assertions, and makes a captioned video, a picture of
each step, or both. From the completed runs of an Attest acceptance suite, and from
captures an agent makes of the app in a checkout of each of the change's two revisions, it
makes the showcase of a change that an agent arranges in a showcase request, before and
after included. It does not yet bring an app up at a revision itself, set apart what turned
up unplanned, read the pictures a repository keeps, or read a setup file that tells it what
to start and where to look. A page script can
`goto` a screenshot that a repository's tests already take, when the app's server or
`--serve-dir` serves it, but no action yet reads an image file into a demo.
For a showcase, the package ships a skill that guides an agent through it (see
[The skill an agent follows](#the-skill-an-agent-follows)). For a demo script, an agent has
this README and its examples.

Over [`@playwright/mcp`](https://github.com/microsoft/playwright-mcp), which drives a
browser, `sprintshow` adds the produced-video layer: a demo-script DSL and linter,
on-screen step captions, an optional TTS voiceover, and ffmpeg assembly into an MP4.

```bash
# copy the bundled samples into this directory: the demo scripts into demos/, and the
# apps they drive into examples/
npx @zookanalytics/sprintshow samples

# produce a narrated, captioned mp4 from the bundled sample, with no app of your own
npx @zookanalytics/sprintshow run demos/sample.md --serve-dir examples/sample-app

# the same for a command-line session, full-screen program included
npx @zookanalytics/sprintshow run demos/terminal.md --cwd examples/sample-cli

# the same for an iOS app, which the sample's start command brings up on a simulator
npx @zookanalytics/sprintshow run demos/ios.md --serve "node examples/sample-ios/serve.mjs"

# a PNG of each step beside the video, or alone with --no-video
npx @zookanalytics/sprintshow run demos/sample.md --serve-dir examples/sample-app --screenshots shots
```

Run them in a directory that holds no `demos/` or `examples/` of its own, which `samples`
refuses to write over. A run that finds no Chromium build, or for a video no ffmpeg, stops
and prints the command that fetches it. Each lands in the user's cache, where later runs
find it (see [Install](#install)).

## What it does

A demo script is markdown that reads as a human walkthrough and carries machine-checkable
directives, so the *same file* documents the demo and drives it. Each step can assert
something against the live page (`visible`, `count`, `text`, …), so what the video shows
is verified behaviour rather than a screen tour — demos are for communicating to people,
and the checks keep them honest.

One script drives each capture:

- **walkthrough** (the `run` default) — one continuous recorded take, driven at a human
  pace with a synthetic cursor and live on-screen captions. The watchable,
  library/marketing cut.
- **proof** (`run --mode proof`) — one frame per step, each with its assertion checked
  and its caption burned in. Deterministic and frame-exact; the shape an agent produces when
  it drives the browser itself.
- **screenshots** (`run --screenshots <dir>`) — a PNG of the state each step leaves, beside
  either video, or alone with `--no-video`. Each shows the app alone, with no caption, card
  or pointer, and taking them leaves no trace in a walkthrough's video (see
  [Screenshots of each step](#screenshots-of-each-step)). Beside them goes a record of how
  each step came out and of the commit the run started its app at (see
  [The record of each step](#the-record-of-each-step)).
- **screenshot** (`sprintshow screenshot`) — the steps run and each proof is checked as in
  proof mode, and the state the last step leaves is saved as one PNG. It draws no caption
  and needs neither ffmpeg nor a narration key.

A script drives an app in a browser page, or, when it declares `**Terminal:**`, a shell in
a terminal the engine serves itself: commands typed, their output, and full-screen programs.
When it declares `**Platform:** iOS`, it drives an iOS app on a simulator through Appium.
Every capture takes each kind (see [Terminal demos](#terminal-demos) and
[iOS app demos](#ios-app-demos)).

## Install

```bash
npm install -D @zookanalytics/sprintshow
```

Prerequisites, fetched on demand rather than assumed:

- **Node ≥ 22.18** — runs the engine, and the tests via native type stripping.
- **A Chromium build** — the headless shell that the engine's Playwright looks for. A
  run that finds none prints the command that fetches it, naming that Playwright's
  version: `npx playwright@<version> install chromium-headless-shell` (add `--with-deps`
  on a bare host), or `chromium` in place of `chromium-headless-shell` for `--headed`.
  Without the version, npx fetches the newest Playwright where none is installed, and its
  build can differ from the one the engine looks for. Playwright keeps its builds in the
  user's cache, or in the directory `PLAYWRIGHT_BROWSERS_PATH` names, and uses one already
  there.
- **ffmpeg**, for video (a screenshot runs without it) — a host ffmpeg is used when
  `FFMPEG_BIN` names it, by its path, or as `ffmpeg` for the one on `PATH`. Otherwise
  `ffmpeg-static` provides it, but npm ≥ 12 blocks its install script, so fetch the binary
  once with `npx @zookanalytics/sprintshow provision ffmpeg`. It goes into the user's
  cache, such as `~/.cache/sprintshow` on Linux or `~/Library/Caches/sprintshow` on macOS,
  where every copy of the package finds it: a project's install, and each copy npx
  installs, one for each way it is given the package, with a version or without. A run
  that finds no binary prints this command, naming the version that ran:
  `npx @zookanalytics/sprintshow@<version> provision ffmpeg`. A checkout of sprintshow
  fetches it for its own tests with `npm run provision:ffmpeg`.
- **bash on `PATH`**, for a terminal demo. Its pty comes from `@lydell/node-pty`, which
  installs a prebuilt binary for macOS or Linux (x64 or arm64) with nothing to build or
  allow.
- **macOS with Xcode and an iOS Simulator runtime**, for an iOS app demo. Appium and its
  XCUITest driver, about 150 MB, do not come with the package, so an install that demos no
  iOS app does not carry them. `npx @zookanalytics/sprintshow provision appium` installs
  them once into the user's cache, at the versions sprintshow pins, and builds the runner
  app the driver installs on the device, WebDriverAgent, with the host's Xcode. A run that
  finds either missing prints this command, naming the version that ran, so it installs
  the versions that version pins.

## Run a demo

```bash
# against a static directory, served by the built-in file server
sprintshow run demo.md --serve-dir ./public

# against a dev server this command spins up and tears down
sprintshow run demo.md --serve "npm run dev" --port 5173

# against a server you already have running
sprintshow run demo.md --base-url http://localhost:3000

# a deterministic, frame-exact proof cut instead of the continuous walkthrough
sprintshow run demo.md --serve-dir ./public --mode proof
```

`--serve-dir` serves the directory at `http://127.0.0.1:<port>`, on the loopback interface
only, so no other host can fetch its files. It listens on a free port unless `--port` names
one, so captures can run side by side on one host. A port `--port` names that something
already answers on is refused, so a capture never takes another server's connections.
`--serve` waits on port 5173 unless `--port` names the port its command binds. An iOS app
script's run takes a port for each of its servers ([below](#ios-app-demos)).

The MP4 lands at `demos/<script-name>.mp4` by default (`-o` to override). Useful flags:
`--no-narrate`, `--music <file.mp3>` (a background bed under the narration), `--keep` (keep
the `.captures/<run>/` working dir), `--headed`, and `--screenshots <dir>` (a PNG of each
step, [below](#screenshots-of-each-step)).

A run that makes a video works in a directory of its own, `.captures/<run>/` in the
directory the command runs in, which holds the run's frames or its recording. A run whose
proofs all hold removes it once the video is made, unless `--keep` keeps it, and a run
that keeps it names it in its last line. When `.captures/` has no `.gitignore`, sprintshow
writes one that ignores everything there, so `git status` shows no run and `git add` stages
none, and a repository needs no rule of its own for them. A `.gitignore` already in
`.captures/` stays as it is, and its rules decide what git shows of the runs.
`--capture-root <dir>` makes `.captures/` in `<dir>` instead.

**Narration is optional.** With `OPENAI_API_KEY` set, each step is voiced (`tts-1`/`nova`;
override with `DEMO_TTS_MODEL` / `DEMO_TTS_VOICE`) and mixed in. Without a key — or on any
synthesis failure — the video is **silent and captioned**. Narration is best-effort and
can never break the video.

### Screenshots of each step

`--screenshots <dir>` saves a PNG of the state each step leaves into `<dir>`, beside the
video. The directory must be new or empty, and must not hold the video or the run's
`.captures/` working directory, so once the run is done it holds that run's screenshots
and nothing else. `--no-video` makes no video, so the run returns the
screenshots alone. It takes none of the video's options: `-o`, `--mode`, `--music`,
`--no-narrate`, `--keep`, `--capture-root` and `--headed` are refused with it.

```bash
# the walkthrough, and a PNG of each step
sprintshow run demos/sample.md --serve-dir examples/sample-app --screenshots shots

# the proof video, and a PNG of each step
sprintshow run demos/terminal.md --cwd examples/sample-cli --mode proof --screenshots shots

# the PNGs alone
sprintshow run demos/sample.md --serve-dir examples/sample-app --screenshots shots --no-video
```

Each PNG is named for its step: its number, padded so the names sort in step order, and
its caption as a slug of at most 48 characters, cut at a word, such as
`01-the-board-boots-empty.png`. It is taken once the step's proof is checked and the
animations running in the page, such as the ripple of a walkthrough's click, have ended,
for up to a second. It shows the app alone, as `sprintshow screenshot` saves it by
default: a page script's viewport at the device's scale factor, or a terminal script's
window with its corners transparent, with no caption, card or pointer drawn on it. A
walkthrough takes each in the page it films, and cuts the stretch in which it does from
its video, so the video shows no trace of it, except in these cases:

- An app that moves on its own while a PNG is taken, such as with an animation that runs
  longer than a second or a video playing, jumps ahead where the stretch is cut.
- A page whose stylesheet gives elements of every tag a `::before`, `::after` or
  `::first-line` box can show one at its top-left corner just after a PNG is taken.
- A page whose stylesheet forces an opacity transition onto the engine's caption and
  pointer with `!important`, as `* { transition: all 1s !important }` does, shows them
  fading back in just after each PNG is taken.

A step whose proof fails still gets its PNG, which shows what failed. A run that saves no
output keeps none of them, and removes the directory if it made it for them.

Beside the directory, a run writes the [record of each step](#the-record-of-each-step), and
a terminal script's run also writes a [text record](#the-text-a-terminal-capture-shows).

sprintshow compares no screenshot with another: keeping reference images and comparing a
run's screenshots with them is the consumer's work.

### The record of each step

A run with `--screenshots <dir>` also writes `<dir>.steps.json` beside the directory, such
as `shots.steps.json` beside `shots/`. It says what each PNG shows: its step, how the step
came out, and what each of the step's checks found. It names the script that ran and what
made the PNGs, and says how the run reached its app or shell, with the commit when the run
started the app itself. A reader can pair the captures of two revisions, and their
outcomes, from the records alone, without running the app again.

This is the record of `demos/sample.md` run from a clean checkout, cut to its first step:

```json
{
  "capture": 1,
  "title": "Sprint board — add and complete tasks",
  "script": {
    "file": "sample.md",
    "sha256": "3523aa948b4b99e4fab0ec6233fdc00686602df99f30397ca2d1412794ed3151"
  },
  "surface": "page",
  "maker": {
    "name": "@zookanalytics/sprintshow",
    "version": "0.3.0",
    "browser": { "name": "chromium", "version": "153.0.8010.12" },
    "platform": "darwin",
    "arch": "arm64"
  },
  "reach": {
    "how": "started",
    "by": "serve-dir",
    "checkout": {
      "commit": "2799cf37837f4ca84904ec3c0b4313590a88baab",
      "changed": false,
      "untracked": 0,
      "dir": "examples/sample-app",
      "servedUntracked": false
    }
  },
  "steps": [
    {
      "step": 1,
      "caption": "The board boots empty",
      "file": "shots/01-the-board-boots-empty.png",
      "outcome": "passed",
      "reason": "",
      "checks": [
        { "check": "prove", "sentence": "the empty-state hint is showing — `visible #empty-hint`", "assertion": "visible #empty-hint", "outcome": "passed" },
        { "check": "fail-if", "sentence": "a task somehow already exists — `count .task >= 1`", "assertion": "count .task >= 1", "outcome": "passed" }
      ]
    }
  ],
  "text": null
}
```

- `capture` is the record's format. A format that changes what a field means takes
  another number.
- `script` names the script's file and the SHA-256 of the bytes the run read, so the
  records of two runs of one script carry the same digest. It is null for a demo a library
  caller passes already parsed.
- `surface` is `page`, `terminal` or `ios`.
- `maker` names the sprintshow and the Chromium build that made the PNGs, and the host's
  platform and processor architecture as Node names them. Its `browser` is null for an iOS
  app, whose screenshots are the device's own.
- `reach` says how the run reached the app or shell its script drives, by `how`:
  - `started`: the run started it, `by` a `--serve` command (`serve`), the built-in server
    over `--serve-dir`'s directory (`serve-dir`), or a terminal script's shell (`shell`).
    Its `checkout` is the git checkout of the directory it started in, read before
    anything started there. `commit` is the commit HEAD named. `changed` says whether a
    tracked file differed from it, staged or not. `untracked` counts the paths git lists
    as untracked and not ignored, a directory of them once. `dir` is the directory from
    the checkout's root. For `--serve-dir`, `servedUntracked` says whether the served
    directory held a file git does not track, an ignored one included, such as a build's
    output. A directory that gives no commit has a null `checkout`, and `noCheckout` says
    why: `not-a-checkout`, `no-git`, `no-commit`, or `unreadable` for a checkout git
    refuses to read.
  - `named`: `--base-url` named the app. `address` is the URL's origin, with no path,
    query, user or password, or an iOS app's simulator URL.
  - `found`: an app answered at `address` that the run cannot tie to anything it started.
    `why` is `already-answering` when something answered on `--serve`'s port before the
    run started its command, which then never runs. It is `other-listener` when the
    command does not listen on the port, or another process listens there too, and
    `listener-unknown` when the host cannot say which process listens there.
- `steps` holds each step in order. `file` is relative to the record's directory.
  `outcome` is `passed`, `failed`, or `manual` for a step with no machine assertion, which
  nothing checked. `reason` is why the step failed, as the run's log gives it. `checks`
  holds the step's `_Prove:_` and `_Fail if:_` lines, in that order, each with its
  `sentence`, `assertion` and `outcome`. The sentence is the line as the script writes it
  after `_Prove:_` or `_Fail if:_`, code spans and bold markers included. The assertion is
  the line's machine check as the script writes it, or null for a line in words alone. The
  outcome is `passed`, `failed`, `error` for a check that could not be checked,
  `not-reached` for a `_Fail if:_` left unchecked because the `_Prove:_` had already failed
  the step, or `manual`.
- `text` names the [text record](#the-text-a-terminal-capture-shows) beside it for a
  terminal script, and is null for any other.

A record ties a capture to a commit only when the run started the app or shell itself, and
then it says only what git and the host can tell:

- An app at `--base-url`, or one already answering on `--serve`'s port, is named or found,
  with no commit.
- A `--serve` command counts as started only when its process group alone listens on its
  port. A command whose server runs outside that group, such as in a container, or that
  moves to another port when its own is taken, as Vite does, gives `found`. On macOS, a
  process another user runs on the same port goes unseen.
- `changed` and `untracked` describe the whole checkout as it was before the app or shell
  started. A file git ignores counts for neither, so a stale build or a changed dependency in
  `node_modules` can change what an app serves with no trace in the record. Only
  `servedUntracked` shows such a file, and only in the directory `--serve-dir` serves.
- An iOS app's start command and a terminal script's shell are tied to the checkout of the
  directory they start in, whatever the command builds or the script's commands run.

If the record cannot be written, or an earlier one cannot be removed, the run fails with
exit code 1 and saves nothing. A run without `--screenshots`, and `sprintshow screenshot`,
write no record.

### An app behind Vercel's sign-in

A deployment behind Vercel's Deployment Protection answers a browser with Vercel's sign-in,
a redirect to `vercel.com/sso-api`. With `VERCEL_AUTOMATION_BYPASS_SECRET` set to the
project's [Protection Bypass for Automation](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation)
key, a capture of a page script passes the sign-in, in a video or a screenshot alike:

```bash
# the key comes from the environment; no flag takes it
sprintshow run demo.md --base-url https://my-app-git-my-branch-my-team.vercel.app
```

Before the browser opens the start path, the engine requests it without the key and
follows the redirects it answers with, one request at a time, as the browser's navigation
will follow them. So the engine meets Vercel's sign-in wherever the browser would, also
behind a redirect, such as the one from a deployment's `http://` URL to its `https://`
URL. Only an answer that is the sign-in brings the key out, and only when it comes from
the base URL's origin or from its host over https. The key goes in one request for the URL
that answered with the sign-in, which follows no redirect, as the
`x-vercel-protection-bypass` header with `x-vercel-set-bypass-cookie: true`. Vercel
answers by setting its bypass cookie. The engine follows the redirects again to check that
the cookie passes the sign-in, and then the browser opens the page and sends the cookie
with its own requests to the app. The browser never sends the key, so no other origin the
page loads receives it. The engine writes the key nowhere: not to the log, a caption, the
narration, a URL or the `.captures/` working dir.

Without the key, a capture of an app behind the sign-in fails and says it reached Vercel's
sign-in, instead of filming the sign-in page. A key the deployment refuses fails it the
same way, and so does a sign-in on an origin the key does not go to, whose message names
the origin to give as `--base-url`. On the way to the start path the browser never follows
the sign-in either: a capture whose browser meets it there fails the same way, whatever
the engine's own requests found. Each of these captures saves nothing and exits 1. A start
path the engine cannot request at all, such as one whose connection is refused, is left to
the browser, and the log says why the engine could not request it.
`specs/ss-azul/vercel-bypass.md` records how Vercel and Playwright were measured to
behave, and why the key is sent this way.

### Lint before you capture

A script can parse and run yet capture nothing worth watching. The linter reads a script
exactly as the driver will and reports what the driver would silently ignore:

```bash
sprintshow lint demo.md          # --strict makes warnings non-zero
```

### Ask which surface a script drives

A page script needs an app to drive, and a terminal script takes no server option, so a
caller that starts the app or picks the options asks first. `sprintshow surface` reads the
script with the parser every capture uses, and prints what it drives as one JSON object,
the only thing on its stdout:

```bash
sprintshow surface demos/terminal.md    # prints {"surface":"terminal"}
```

`"surface"` is `"page"` for a script that drives an app in a browser page, `"terminal"`
for one that declares `**Terminal:**`, and `"ios"` for one that declares
`**Platform:** iOS`. Every surface the engine drives is a value of this one field. The
command exits 0 when the script parses, and 1 when the file is missing or does not parse,
with the reason on stderr and nothing on stdout.

## Capture a screenshot

`sprintshow screenshot` drives a script's steps and checks each step's proof as proof mode
does, then saves the state the last step leaves as one PNG. It draws no caption, pointer or
card, and it needs neither ffmpeg nor a narration key.

```bash
# the sample board after the sample's steps, at 2x so its text stays sharp in a PR comment
sprintshow screenshot demos/sample.md --serve-dir examples/sample-app --selector '#board' --scale 2 -o board.png
```

It takes the server options `run` takes (`--base-url`, `--serve`, `--serve-dir`, `--port`,
`--cwd`), and `-o` names the PNG. It captures the viewport unless told otherwise.
`--full-page` captures the whole scrollable page, and `--selector <css>` captures one
element, its first match, once that element is visible. `--scale <n>` sets the device scale
factor, which is otherwise that of the device the script names, or 1. `--transparent` leaves
out the page's default white background, so on a page that paints no background of its own,
an element with rounded corners keeps transparent corners.

Chromium draws one capture in tiles, and holds only so many of them at once: about 120
million device pixels' worth. A capture larger than that holds what fits, whichever size of
tile the browser draws in: 256 pixels on a side, or 512 in a browser started on a screen at
scale 2 or more on macOS. A `--full-page` capture of a page and a `--selector` capture of an
element keep their top, a terminal session keeps its last lines, and the log says how much
the capture holds. A capture that cannot hold one row of the page or the element, or one
line of the session, saves nothing and says the scale is too large for one capture. At
`--scale 2`, a 1280-pixel-wide page or element keeps about its top 20,000 CSS pixels, and
an 80x24 terminal about its last 870 lines.

The viewport and a terminal's window are captured whole or not at all. So a screenshot that
takes either by default refuses, before its steps run, a scale at which one capture cannot
hold it: the viewport at the size the last step leaves it, or the window. One capture holds
a 1280x900 viewport at the top of its page up to `--scale 10`. A run's screenshots and proof
frames are the whole viewport too, so where one capture cannot hold it at the device's
scale, as for a Galaxy S9+ resized to 3840x2160, the run fails and saves no screenshot or
video.

Those are the tiles of a browser that rasterizes in software, as the headless shell does. A
browser that rasterizes on the GPU, such as a headed Chrome whose page is given to
`captureScreenshot`, lays its tiles out another way, which the limit was not measured for.

## Terminal demos

A script that declares `**Terminal:**` drives a bash session instead of a page. The engine
serves the terminal itself: xterm.js, in a page of its own, attached to the shell in a
pseudo-terminal. xterm draws everything the shell's programs print, colours, cursor
addressing and the alternate screen included, so a full-screen program such as an editor
or a curses dashboard is captured as it looks. The steps go through the same grammar and
step runner as a page script's, and every capture takes the script.

```markdown
# Demo: Sprint board in a terminal

**Terminal:** 100x30                ← columns x rows; optional, 100x30 by default

## Steps

1. **A command counts the board**
   `run node board.mjs --summary`
   _Prove:_ three tasks, one done — `screen ~ /^3 tasks · 1 done$/`

2. **The board opens full screen**
   `run node board.mjs`
   `press ArrowDown Space`
   _Prove:_ the status bar counts two done — `row -1 ~ /2 of 3 done$/`
```

```bash
sprintshow run demos/terminal.md --cwd examples/sample-cli
sprintshow screenshot demos/terminal.md --cwd examples/sample-cli --scale 2 -o terminal.png
```

A terminal script needs no `**Start:**` and takes no server: `--base-url`, `--serve`,
`--serve-dir` and `--port` are refused for one. Its shell starts in `--cwd` (default: the
working directory) as `bash --noprofile --norc`, with a `$ ` prompt, no history file, no
`inputrc` and `TERM=xterm-256color`. It inherits the engine's environment, less
`VERCEL_AUTOMATION_BYPASS_SECRET`, which only the engine uses, and the variables that
describe another terminal, such as `TMUX` and `COLUMNS`. Other keys in the engine's
environment, `OPENAI_API_KEY` among them, reach the shell, so a step that prints the
environment, such as `run env`, films them.

**Actions:**

- `run <command line>` waits for the prompt, types the line and presses Enter. It then
  waits until the command finishes, a full-screen program takes over the screen, or the
  shell exits, for up to 60s, and logs the command's exit status. A program that waits for
  input on the normal screen, such as `python3`, `node`, `npm init` or a `read` prompt,
  does none of these, so it is started with `press "<command>" Enter` and followed by
  `waitForScreen` on its prompt, not with `run`. For Python that is `press "python3" Enter`
  and then `waitForScreen />>>$/`. A row loses its trailing blanks, so the `>>> ` prompt
  reads as `>>>`.
- `press <keys>` presses each key in turn: a key as Playwright names it (`Enter`,
  `Escape`, `ArrowDown`, `Space`, `F1`, `Control+C`, `q`), or a `"quoted string"`, which
  it types.
- `waitForScreen <matcher>` waits for the screen's text to match.
- `wait <ms>` pauses.

**Assertions** read the terminal's state. The screen is what the terminal displays now: on
the normal screen its last rows, not the scrollback above them, and while a full-screen
program holds the alternate screen, that screen.

- `screen ~ <matcher>`: the screen's text matches. Each row loses its trailing blanks, and
  a row the terminal wrapped joins the next with no line break.
- `row <n> ~ <matcher>`: row `n` matches. Row 1 is the top and row -1 the bottom.
- `cursor <row> <col>`: the cursor is at that row and column, counted from 1.
- `exit <op> <n>`: the exit status of the last command the shell finished compares with
  `n` (`>= > == <= <`). While a command runs, no `exit` assertion holds.

A matcher is as in a page script's `text` assertion, and a regex is tested with the `m`
flag added to its own, so `^` and `$` match at each row's start and end.

**Captures.** `sprintshow screenshot` saves the terminal window, title bar included, with
its rounded corners transparent, and so does each step's PNG of a run with `--screenshots`.
`--full-page` captures the whole session instead of the screen: one row for each line it
holds, scrollback included. A session longer than one capture holds keeps its last lines
(see [Capture a screenshot](#capture-a-screenshot)).
`--selector` is for page scripts. The videos show the window on a dark backdrop, above the
caption bar. Every capture draws the window at the largest font size, up to 24 px, at which
it fits a video frame above the caption bar, so a very wide or tall terminal draws small.
Once a capture is done, the shell and every program it still runs are ended, and a program
that ignores SIGHUP is killed.
`specs/ss-71qt/design.md` records why the surface is built this way.

### The text a terminal capture shows

Terminal captures also save a JSON file containing their text and the shell command.
Use it to search for sensitive text before publishing a capture. Sprintshow does not
perform that check for you.

The record's name is the output path plus `.text.json`:

| Output | Text record |
|---|---|
| Screenshot: `shot.png` | `shot.png.text.json` |
| Video: `demos/terminal.mp4` | `demos/terminal.mp4.text.json` |
| Step screenshots: `shots/` | `shots.text.json` |

This applies to walkthroughs, proof videos and screenshots, including `--full-page`
and `--no-video`. The screenshots directory contains only PNGs; its record sits beside
it. Page and iOS captures, `assemble` and `showcase` do not produce text records.
Before saving, they remove a record that an earlier capture left beside the same output.

```json
{
  "shell": ["bash", "--noprofile", "--norc"],
  "captures": [
    {
      "file": "shots/01-count-tasks.png",
      "text": "Sprint board\n$ node board.mjs --summary\n3 tasks · 1 done\n$"
    }
  ]
}
```

- `shell` contains the program and arguments used to start the shell, without its
  environment.
- `captures` has one entry per image or video, with step screenshots in step order.
  Each `file` is relative to the record's directory; `text` uses `\n` between lines.

**Screenshot text** contains the window title and terminal lines visible in the image.
Wrapped rows are joined, trailing spaces are trimmed, and empty rows at the bottom are
omitted. The terminal is held steady while its text and image are captured. An unfinished
synchronized-output update is drawn as it stands before capture.

**Video text** contains each distinct nonblank line once, in order of first appearance,
including the cover, captions, closing card and terminal content. It includes partially
typed lines and text later cleared or scrolled away; it is not a timed transcript.
Proof videos contain the states shown in their step frames. Walkthrough records can
also include text drawn too briefly to appear in a frame or during a step screenshot
cut from the video.

If a record cannot be written, or an earlier one cannot be removed, the command fails
with exit code 1 and saves nothing.

Before publishing, parse the record and check that it lists the capture you are checking.
Record writes follow symbolic links: a link to another output of the same run can cause
one to overwrite the other, even with exit code 0. An unreadable record or missing capture
entry means the capture's text has not been checked.

## iOS app demos

A script that declares `**Platform:** iOS` drives an iOS app on an iOS Simulator device,
through Appium's XCUITest driver. Its steps go through the same grammar and step runner as a
page script's, and every capture takes it: the walkthrough, the proof video, a PNG of each
step, and `sprintshow screenshot`.

```markdown
# Demo: Sprint board on iOS

**Platform:** iOS

## Steps

1. **Add the first task**
   `type new-task ~ Ship the demo engine`
   `click add`
   _Prove:_ one task is on the board — `count task == 1`
```

The app is named through the options that name a web app:

```bash
# an app already running on a booted device, by its simulator URL
sprintshow run demos/ios.md --base-url ios-simulator://<device UDID>/<bundle id>

# the repo's command that brings the app up on a simulator
sprintshow run demos/ios.md --serve "node examples/sample-ios/serve.mjs"
```

`--base-url` takes the app's simulator URL, `ios-simulator://<device UDID>/<bundle id>`: the
app with that bundle identifier, on the booted device with that UDID (`xcrun simctl list
devices` lists them). `--serve` takes the command that brings the app up, which sprintshow
starts in `--cwd`, as it starts a dev server. Once the app is up, the command prints the app's
simulator URL on a line of its standard output, which tells sprintshow that it is ready and
where. The URL can stand among other text on its line, as at the end of a sentence or in a
JSON log line, and it ends with the bundle identifier. sprintshow reads a line once it ends,
at a newline or at the end of the command's output, so a URL written in two pieces is never
read as a shorter one. The command then keeps running until sprintshow stops it with SIGTERM,
when the run ends, and sprintshow waits up to a minute for it to exit.
`examples/sample-ios/serve.mjs` is such a command: it builds the sample app, creates and boots
a device of its own, installs and launches the app, prints its URL, and deletes the device
when it is stopped. An app is not served from a directory, so `--serve-dir` is refused.

sprintshow builds, installs and removes no app, and creates, boots, shuts down or deletes no
device: the caller does, or the command `--serve` starts. A run takes the app as it stands. It
brings the app to the front without relaunching it, so the launch arguments its command gave
it hold, and it leaves the app running. For the run, it sets the device's appearance to
light, the scheme a page is shown in, and when the device's status bar carries no override
of its own, it shows 9:41, full signal and a charged battery. Appium installs its runner app
on the device. When the run ends, sprintshow removes the runner app and puts the appearance
and the status bar back, so the device is left as it was given. A device that holds a
WebDriverAgent runner app another tool installed is refused, because Appium would remove it.

No key the engine holds, `VERCEL_AUTOMATION_BYPASS_SECRET` or `OPENAI_API_KEY`, reaches
Appium, the tools it runs, `simctl`, `xcodebuild`, or the command `--serve` starts.

**Ports.** A run drives the app through servers on the loopback interface: Appium's server,
WebDriverAgent's server, which Appium launches on the device to take its commands, and
WebDriverAgent's stream of the screen's frames, which a walkthrough is drawn from. Each listens
on a free port the system assigns, unless `--port` names a port for each, in that order:

```bash
sprintshow run demos/ios.md --base-url ios-simulator://<device UDID>/<bundle id> --port 4723,8100,9100
```

Given its ports, sprintshow, Appium and WebDriverAgent listen on and connect to no other
loopback port, so a caller that lets a run reach only the loopback ports it chose before the
run, such as a sandbox, names them and opens exactly those. `--port` names a port for every
server or for none. A port that something already answers on is refused, because Appium or
sprintshow would reach that server in place of the run's own.

**Selectors.** A selector names an element by its accessibility identifier, such as
`new-task` for a SwiftUI view given `.accessibilityIdentifier("new-task")`, or by its label
when it has no identifier, such as `Ship the demo engine`. When several elements share a
name, an action takes the first.

**Actions** are a page script's, as gestures and keys:

| Action | On an iOS app |
|---|---|
| `click <sel>` | Taps the element. |
| `type <sel> ~ <text>` | Taps the field, clears it, and types the text. |
| `press <keys>` | Types each key into the field that has the keyboard's focus: `Enter` (Return), `Tab`, `Backspace`, `Space`, or a `"quoted string"`. A press with any other key presses none of its keys, and the linter reports it. |
| `scroll <sel>` | Scrolls until the element shows. |
| `waitFor <sel>` | Waits until the element shows. |
| `waitForText <sel> ~ <text>` | Waits until the element's label or value holds the text. |
| `wait <ms>` | Pauses. |

`goto` and `resize` have no meaning on a device, and the linter reports either in an iOS app
script.

**Assertions** read the app's elements through Appium: `visible <sel>` (the first element
the selector names is displayed), `hidden <sel>` (none is), `count <sel> <op> <n>`, and
`text <sel> ~ <matcher>`, which holds when the element's label or its value matches. A
button's label is its title, and its value is any state the app gives it, as the sample's
tasks give `done` or `to do`. A text field's value is what it holds. `focused` and `eval`
are a page's.

**Captures.** The videos show the device's screen on a dark backdrop above the caption bar.
A proof video's frame of each step is the device's own screenshot, taken once the step's
proof is checked, so it shows the screen as the proof found it, or later. A walkthrough is
drawn from the frames Appium streams of the screen, and a touch glides to where each step
taps. Under load on the host a frame can reach sprintshow seconds after it was taken, so a
walkthrough can show a step's end late. Each step's PNG, and `sprintshow screenshot`'s, is
the device's own screenshot, in a proof run the one the step's frame shows: its whole screen
at its own scale, status bar included, with nothing of the engine's on it. So `--full-page`,
`--selector`, `--scale` and `--transparent` are refused for one. A walkthrough connects to
the app before it starts recording, which takes Appium a few seconds to tens of seconds, so
the video opens on the cover.
`specs/ss-rmvnx/design.md` records why the surface is built this way, and
`specs/ss-f5wor/stale-proof-frame.md` why a proof's frames are the device's screenshots.

## A showcase of a change

A showcase of a change can be made from evidence recorded before, with nothing run again.
An agent writes a showcase request, which states the change, names each item of evidence
once and arranges the scenes, and `sprintshow showcase` makes from it a narrated video, a
still of each scene, and an account of everything shown. The evidence this version reads is
of two kinds: a completed run of [Attest](https://www.npmjs.com/package/@sageox/attest),
written by one of the Attest versions `ATTEST_VERSIONS_READ` names, and a capture, the
screenshots a `sprintshow run --screenshots` saved with
[the record of each step](#the-record-of-each-step) beside them.

### A showcase from validation runs

```bash
# what each run in a directory of runs recorded, in the order the runs were made
sprintshow evidence .attest/runs
# one run's scenarios, steps, checks and pictures, each outcome as recorded
sprintshow evidence .attest/runs/<run-id>
# check the request against the evidence it names (--strict makes warnings non-zero)
sprintshow lint showcase.json
# the stills and the account, to inspect before the video
sprintshow showcase showcase.json -o review --stills
# the video too, as review/showcase.mp4
sprintshow showcase showcase.json -o review
```

`sprintshow --help` says what `evidence` prints and when it exits 1, and `readEvidence`
returns the same object. A checkout's
[`test/fixtures/attest`](test/fixtures/attest) holds real Attest runs of the sample app's
Clear done change, at the change and at its parent, and `showcase.json` beside them is a
request over them.

### A showcase from captures

A capture is evidence of the revision its run started the app at. The agent checks each of
the change's two revisions out in a checkout of its own and prepares it as the repository
prepares one, such as by installing its dependencies. It runs one script in each, with the
same options, so each run starts its own checkout's app. sprintshow brings neither revision
up itself.

```bash
# a checkout of the base revision beside the change's own
git worktree add ../base <base-commit>
# the same script at each revision, each run starting its own checkout's app
sprintshow run demos/keyboard.md --serve-dir ../base/examples/sample-app --screenshots shots/base --no-video
sprintshow run demos/keyboard.md --serve-dir examples/sample-app --screenshots shots/proposed --no-video
# what each capture recorded: its steps, their outcomes and PNGs, and its revision facts
sprintshow evidence shots/base
```

A run's `--serve` starts nothing when an app already answers on its port, such as the app
left running after testing the change, and its record says it found that app, which can be
another checkout's. Such a capture is evidence of no revision. So give each checkout's run
a port nothing answers on, with `--port` and a start command that binds that port, or run
the captures one after the other. A running copy of a revision, such as a deployment, is
named with `--base-url`, and the request states its revision. `resolveRequest` holds what
lint checks of a capture's revision against the one the request states.

A checkout's [`test/fixtures/captures`](test/fixtures/captures) holds captures of the sample
app's Clear done change made this way, and `showcase.json` beside them shows the change
from them and from the Attest runs, each pair in a scene of its own.

### The skill an agent follows

The package ships a skill, in the open
[Agent Skills format](https://agentskills.io/specification), that guides an agent through
making a showcase with these commands and delivering it to the person it is for.
`sprintshow skill` prints its directory, in a
project's install and in a copy npx installs alike:

```bash
# where this copy of the package keeps its skill
sprintshow skill
```

Point your agent at it once: link or copy the directory into the one your agent loads skills
from, or name its `SKILL.md` in your agent's instructions. A link follows the package when it
is upgraded. A copy keeps the version it was copied from, and a later version's commands can
differ from the ones that copy names.

### The request

A request names evidence and arranges it, and never states an outcome: the engine reads
each outcome, check and recorded value from the run or the capture.

```json
{
  "showcase": 1,
  "change": {
    "title": "Clear the board's done tasks, once a confirmation is answered",
    "summary": ["The board offers Clear done beside its counts."],
    "base": { "revision": "a6737817904f5864ba556d24d10c180fa8d4cb98" },
    "proposed": { "revision": "69e6e4a1dc5ee3a7697ec9e1d5b265c216f4b07e" }
  },
  "evidence": {
    "base-run": {
      "kind": "validation-run", "tool": "attest", "run": "runs/base", "revision": "base"
    },
    "proposed-run": {
      "kind": "validation-run", "tool": "attest", "run": "runs/proposed", "revision": "proposed"
    }
  },
  "story": [
    { "caption": "With this change, the board can clear its done tasks.", "change": true },
    {
      "caption": "Before, the board offers no Clear done. After, it does.",
      "compare": {
        "base": {
          "from": "base-run",
          "scenario": "The board offers Clear done",
          "steps": ["Sam is offered Clear done"],
          "picture": "web/002-inspect.png"
        },
        "proposed": {
          "from": "proposed-run",
          "scenario": "The board offers Clear done",
          "steps": ["Sam is offered Clear done"],
          "picture": "web/002-inspect.png"
        }
      }
    },
    {
      "caption": "Both scenarios failed before the change and pass with it.",
      "results": { "runs": ["base-run", "proposed-run"] }
    }
  ],
  "limits": ["The runs drove the board in a phone-sized browser, so a desktop layout is not shown."]
}
```

- `change` is the agent's statement of the change: its title, a summary, an optional
  `why`, and its base and proposed revisions, each with an optional `label`. An optional
  top-level `label` is a line the cover shows under the title. A story that opens with its
  change scene has no separate cover: that scene opens the video and shows the label.
- `evidence` names each item once: a run as `{ "kind": "validation-run", "tool":
  "attest", "run": "<dir>" }`, and a capture as `{ "kind": "capture", "screenshots":
  "<dir>" }`, each path relative to the request's directory. Its `revision` is `"base"`,
  `"proposed"` or `null`, and its `role` is the revision's own by default, or `repeat`,
  `deliberately-broken-copy` or `superseded-attempt`, with a `note` that says what it is.
  An item no scene shows is set aside, and its `note` says why.
- `absent` lists evidence looked for and not found, each with its `kind`
  (`validation-run`, `capture` or `kept-picture`), a `note` and, when it was looked for in
  one place that holds none of that kind, its `location`, relative to the request's
  directory as a run's path is.
- `story` is the scenes in order. Each has a `caption`, an optional `narration` that the
  voice speaks in place of the caption, an optional `hold` in seconds, and one of
  `change: true`, `compare` (a `base` and a `proposed` side, or `{ "absent": "<why>" }`
  for a side with no counterpart), `evidence` (a list of sides) or `results` (the `runs`
  whose every scenario or step it lists, with any `repeats` and `excluded` items). A
  compare's two sides are of one kind, and so are a results scene's items.
- A side names its item (`from`), the `scenario` and `steps` by the names `evidence`
  prints, and optionally a `picture` one of those steps recorded, a `crop` and a `callout`
  as `[left, top, width, height]` in the picture's pixels, a `zoom`, `recorded`, a list of
  the names of values those steps recorded for the scene to show, as `evidence` prints them
  in an operation's `recorded` or `calledWith`, and a `note`.
- A capture's side names its item (`from`) and its steps by number: `"step": 5` shows step
  5 with its PNG, and `"steps": [4, 5]` shows those steps, with the PNG of the one
  `"picture": 5` names, if any. A side that names no step shows each step of the capture.
  It takes `crop`, `callout`, `zoom` and `note` as a run's side does.
- `limits` is what the evidence cannot show. `hold` takes the closing card's seconds as
  `limits`, and the cover's as `cover` when the story does not open with its change scene,
  as in `"hold": { "limits": 10 }`.

An Attest run records no revision of the app it tested. The commit its
`run-admission.json` holds is the checkout `attest exec` ran in, which need not be where
the app came from. So the request states each run's revision.

### Lint the request

`sprintshow lint` on a `.json` file checks it as a showcase request against the evidence it
names. `resolveRequest` holds each check it makes, and `lintRequest` returns its findings.

### What comes back

`sprintshow --help` names the files `showcase` writes into the directory `-o` names and the
codes it exits with, and `makeShowcase` makes them.

## Exit codes

The exit code of `run` and `screenshot` says what was saved. Outputs include the MP4, the
PNGs and the record of each step beside them, and, for terminal scripts, their text
records.

- **0**: the outputs are saved and every step's proof held.
- **3**: the outputs are saved, but at least one step's proof failed. They still show what
  failed, and a `run` that made a video keeps its `.captures/<run>/` working dir.
- **1**: no output is saved.

## Demo-script format

```markdown
# Demo: <title>

**Start:** `/path?query`          ← joined onto the server origin (a page script)
**Device:** iPhone 15             ← optional: a device, or a size such as 375x812
**Terminal:** 100x30              ← or this, for a terminal script
**Platform:** iOS                 ← or this, for an iOS app script

<free prose → the cover subtitle>

## Steps

1. **<caption shown on screen, spoken as narration>**
   `<action>`                     ← 0+ backtick directives, run in order
   <free prose → step description>
   _Prove:_ <human prose> `<assertion>`
   _Fail if:_ <human prose> `<assertion>`

## Scrutiny                        ← optional; rendered as a closing card
- <what a viewer should check critically>
```

**Actions:** `goto <path>` · `wait <ms>` · `waitFor <selector>` ·
`waitForText <selector> ~ <substring>` · `click <selector>` · `type <selector> ~ <text>` ·
`scroll <selector>` (centre a below-the-fold element so the frame shows it) ·
`press <keys>` · `resize <width>x<height>` (see [Devices](#devices)). A terminal script has
[its own](#terminal-demos), an iOS app script [a page's less goto and resize](#ios-app-demos),
and each kind of script reads only its own actions and assertions.

`press <keys>` presses each key in turn, as it does in a terminal script: a key as
Playwright names it (`Tab`, `Shift+Tab`, `Enter`, `Escape`, `ArrowDown`, `Space`), or a
`"quoted string"`, which it types. The keys go wherever the page's focus is, as a user's
do, so `Tab` and `Shift+Tab` move focus, and `Enter` and `Escape` reach the control that
has it. A capture shows where focus is through the page's own focus ring, which the
browser draws where keys move focus, unless the page's style hides it.
`demos/keyboard.md` drives the sample app with keys alone:

```markdown
6. **Escape closes the dialog, and focus returns to Clear done**
   `press Escape`
   _Prove:_ focus is back on the button that opened the dialog — `focused #clear-done`
```

**Assertions** (in `_Prove:_` / `_Fail if:_`): `visible <sel>` · `hidden <sel>` ·
`focused <sel>` (an element the selector matches has focus) · `count <sel> <op> <n>`
(`>= > == <= <`) · `text <sel> ~ <matcher>` · `eval <js>`. A matcher is `/regex/flags`,
`"substring"`, or a bare substring. The regex is JavaScript's, and the flags after it are
any of `dgimsuvy`, or none. `/3 tasks/i` matches in any letter case. A bare matcher reads
as a regex whenever it can, so a substring that opens with `/` is written quoted. The
linter reports a bare matcher that opens with `/` but is not a regex, which a capture
matches as the substring it spells, and a regex that does not compile. `_Prove:_` must
hold, and it is polled for up to 10 s. `_Fail if:_` fails the step if it matches. A check
that throws, such as one whose regex does not compile, whose selector does not parse or
whose `eval` has a syntax error, is tried again for up to 10 s, since a check can also
throw while its page navigates. One that still throws fails its step, and the step's
reason names the error.

A draft in the generic `demo:capture` dialect — an `**Auth:**` line, a `## Scrutiny`
section, and prose-only `_Prove:_`/`_Fail if:_` — parses and runs unedited (its steps record
*manual* proofs). Adapting it is additive: add actions and assertions, never restructure the
file. `demos/sample.md` is a worked example.

### Devices

A page script is driven at 1280x900 unless its `**Device:**` line names another size, so a
layout that shows only on a phone or a tablet can be captured.

- A device named as Playwright's device registry names it, such as `iPhone 15`, `Pixel 7`
  or `iPad Mini`, is emulated as the registry describes it: its viewport, scale factor and
  user agent, and touch on a device that has it. The page renders the layout it shows that
  device. Letter case and the spaces between words do not matter.
- A size, `<width>x<height>` in CSS pixels with each side from 200 to 3840, is that
  viewport at scale 1, with no touch. `**Device:** 375x812` renders a page's phone layout.
- A `resize <width>x<height>` step changes the viewport's size from that step on, which is
  how a page that changes as its window widens is shown. The device's scale factor, user
  agent and touch stay as they were.

```markdown
# Demo: Navigation at phone and desktop widths

**Start:** `/`
**Device:** 375x812

## Steps

1. **At phone width, a menu button opens the navigation**
   `click #menu`
   _Prove:_ the drawer is open — `visible #drawer`

2. **On a desktop, the navigation is a sidebar**
   `resize 1280x800`
   _Prove:_ the sidebar shows — `visible #sidebar`
```

A video is as wide as the widest viewport its script shows and as tall as the tallest. A
smaller viewport sits at the video's top-left corner, on gray, as a recording draws it, and
proof mode lays out its frames the same way. A screenshot is taken at the size the last step
leaves the viewport, at the device's scale factor unless `--scale` names another. The linter
refuses a device the registry does not describe and a size that is not one, and names the
nearest devices it does describe. A terminal script's size is its `**Terminal:**` columns
and rows, so its captures ignore `**Device:**`, and the linter says so.

## As a library

The drivers are importable. `captureProof` takes a page you have already prepared — the
Playwright **seed-test bootstrap**: authenticate or arm the app in a test, then hand the
page to the engine (see [`examples/seed-test`](examples/seed-test)).

```ts
import { captureProof } from '@zookanalytics/sprintshow';

const result = await captureProof({
  page,                 // a ready Playwright Page (you own the browser + server)
  baseUrl: 'http://localhost:3000',
  demo: './demo.md',    // path or parsed Demo
  outputPath: 'out.mp4',
});
```

A driver takes a demo script as the path of its file, resolved against the working
directory, or as the `Demo` that `parseDemoScript` makes of its markdown, as `runDemo` and
`runScreenshot` do. A page script's driver needs a Chromium page, since it watches the
browser's way to the start path for [Vercel's sign-in](#an-app-behind-vercels-sign-in).

`captureScreenshot` takes the same kind of page and saves one PNG in place of the MP4.
`runDemo` and `runScreenshot` bring up the server and the browser themselves, as the CLI
does. Given `screenshotDir`, `runDemo` and each video driver also save a PNG of each step,
listed in the result's `screenshots`, and `runDemo` given `noVideo` as well makes no video,
so its result's `outputPath` is null. `captureScreenshots` saves a PNG of each step from a
page you have prepared, with no video. A script that names a device needs a page made as
that device: make its context with `contextOptions(demo)`, as they do. The drivers set the
page's viewport to the one the script starts at, and the rest of the device is the
context's. A custom driver that runs its steps through `runStep` checks each proof as the
built-in captures do. For a terminal script, a driver takes a `cwd` in place of a
`baseUrl`, and for an iOS app script, the app's simulator URL as its `baseUrl` and a port for
each of its servers as its `port`, as `--port` names them.

A showcase is made the same way from the library. `readEvidence(location)` returns what
`sprintshow evidence` prints, and `readRunEvidence(location)` the one completed run a
location holds, as request lint and the showcase read it. `lintRequest(path)` resolves a
showcase request against its evidence and returns the findings with what it resolved, and
`makeShowcase({ requestPath, outDir, stills })` makes the showcase as `sprintshow showcase`
does.

For terminal scripts, the built-in drivers save a
[text record](#the-text-a-terminal-capture-shows) beside each output.
`textRecordPath(output)` returns its path; `TextRecord` describes its JSON shape.

Given a screenshot directory, the drivers write the
[record of each step](#the-record-of-each-step) beside it. `stepRecordPath(dir)` returns
its path; `StepRecord` describes its JSON shape. A driver records how its run reached the
app from its `reach` option, which the `reach` of the handle `ensureServer` or
`ensureIosApp` returns gives for an app they bring up. Without one, it records a terminal
script's shell as started in the checkout of its `cwd`, and any other app as named at its
`baseUrl`. `runStep`'s result says how each check came out, in its `checks`.

`openSurface` brings up what any script drives: the app at its start path, the engine's
terminal and its shell, or an iOS app, connected through Appium and shown in the page.
`connectSurface` connects first and shows the surface later, as the walkthrough does to
connect to an iOS app before it starts recording. A driver that records the page as it
changes, as the walkthrough does, passes `recorded`, so an iOS app's screen is drawn from
the frames Appium streams of it. Otherwise each `settle` draws the device's own screenshot.

## The agent / MCP path

An agent drives the browser itself through `@playwright/mcp`, screenshotting each step into
a captures directory and writing a `manifest.json`, then calls `assemble` to produce the
narrated MP4:

```bash
sprintshow assemble .captures/<run> -o out.mp4
```

See [`examples/agent-mcp`](examples/agent-mcp) for the MCP wiring and the manifest shape.

## The sample video

`demos/sample.mp4` is in git-LFS, so a clone without git-lfs has a pointer file in its place.

## Releases

Each version from 0.1.0 on has a [GitHub release](https://github.com/zookanalytics/sprintshow/releases)
with notes on the changes it brings. [docs/releasing.md](docs/releasing.md) says how a release
is cut.

## License

[AGPL-3.0](LICENSE). Running the tool to produce a video imposes nothing on the video or on
your app; the copyleft covers `sprintshow` itself and derivative works of it.
