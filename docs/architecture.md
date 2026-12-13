---
name: sprintshow architecture
description: What the sprintshow demo-capture engine is for, the systems it meets, the domains it is made of, the rules and decisions they share, and where the repository has chosen to diverge from that design. Read it to place a change, or to tell whether a change moves the architecture.
---

# sprintshow architecture

sprintshow is a demo-capture engine, packaged as `@zookanalytics/sprintshow` with a
command-line interface and a library. A markdown demo script drives an app in a browser,
a shell in a terminal, or an iOS app on a simulator, and the engine turns the run into a
video, screenshots or both, with each step's claim checked against the screen.

## Scope

This document is the architecture of the whole repository: the engine in `src/`, with its
command-line interface and library, the samples and examples in `demos/` and
`examples/`, the workflow in `.github/` that publishes each release, and how they meet
the systems around them. It leaves these topics to the living docs that hold them:

- Writing a demo script, writing a repository's `sprintshow.toml`, and running each
  command: [README.md](../README.md).
- The frames manifest that an agent's own capture hands to `assemble`:
  [examples/agent-mcp/README.md](../examples/agent-mcp/README.md).
- Preparing a page in a test and handing it to a capture:
  [examples/seed-test/README.md](../examples/seed-test/README.md).
- How each part works, and why: its module's header comment in [src/](../src/).
- What each test pins: its file's header comment in [test/](../test/).
- How a release is cut and published: [releasing.md](releasing.md).
- Work this document does not describe as architecture: the repository's beads.

## Purpose and quality goals

sprintshow gives an AI agent a way to show a person the work it just did, in a quick,
unpolished demo like a team's sprint demo. It is the automated user: it is given a script
with its goals and the app to demonstrate, drives the app, and returns a video, screenshots
or both, in one flow for every kind of app it drives. A script's goals are what each step
says it must show, its proof. One script drives each kind of capture: a walkthrough video,
a proof video of one frame per step, a screenshot of each step, or one screenshot of the
state the last step leaves.

The quality goals, in rank order:

1. **Truthful.** A capture shows what the app or the shell did. Each step's proof is
   checked against the live page, terminal or app, and a failed proof is reported,
   never hidden.
2. **Unattended.** An agent runs a capture with no person present, on a macOS or Linux
   host and beside other captures. The run asks nothing, leaves nothing running, and
   either saves its output or says what stopped it.
3. **Legible.** A person who has not read the script can follow the demo. Each step has
   a caption, the walkthrough moves at a human pace, and narration voices the captions
   when a speech key is set.

## Context

The engine's boundary is the capture. sprintshow takes a demo script and an app or a
shell, and leaves an MP4, PNGs or both at the paths the caller names, for the caller to
publish.

The repository's other boundary is the release. Its
[publish workflow](../.github/workflows/publish.yml) publishes each new version of the
package once the version reaches main.

| Who or what | Its role |
|---|---|
| An agent or a developer | Writes the script, asks which sources a repository offers, runs a command or calls the library, and reads the log and the exit code. |
| The repository under demo | Keeps `sprintshow.toml`, which names each source it offers for demos and how sprintshow reaches it, and the commands that file names: one that brings an app up, one that prints where an app runs, and one a terminal's shell starts under. |
| A person watching, such as a pull request's reviewer | Watches the MP4 or looks at the PNGs wherever the caller puts them. |
| The operator | Approves the pull request that sets each new version. That approval is the release, and the publish workflow carries it out. |
| The app under demo | Answers over HTTP at an origin: a server already running, at an address the caller gives or a command of the repository's prints, a dev-server command sprintshow starts and stops, or a static directory sprintshow serves. An iOS app runs on a booted iOS Simulator device instead, named by its simulator URL: an app already running, or one the repo's start command brings up, which sprintshow starts and stops. |
| bash, and the programs a terminal script runs | Run in a pseudo-terminal, in the directory the caller or the script's source names, on the host or under the command the source names for its shell. |
| Chromium, through Playwright | Shows every page, the engine's terminal and device pages included, records the walkthrough, and takes every screenshot but an iOS app's. |
| Appium, its XCUITest driver, and WebDriverAgent | Drive an iOS app for a run: a server sprintshow starts, which installs WebDriverAgent's runner app on the device, acts on the app, reads its elements, streams its screen and takes its screenshots. |
| Xcode and its iOS Simulator runtime, on the host | Build the runner app once, and run the devices and the `simctl` through which sprintshow reads and sets a device's state. |
| ffmpeg | Encodes, mixes and muxes every video. |
| OpenAI's speech API | Voices each caption when `OPENAI_API_KEY` is set. |
| Vercel's Deployment Protection | Stands in front of a protected deployment, and lets the engine through with the key in `VERCEL_AUTOMATION_BYPASS_SECRET`. |
| An agent that drives its own browser, such as through `@playwright/mcp` | Hands its frames and manifest to `sprintshow assemble`. sprintshow does not run it. |
| npm | Holds each published version of `@zookanalytics/sprintshow`. It takes a new version from the publish workflow because the package's trusted publisher names that workflow. |
| GitHub | Runs CI and the publish workflow, and holds a GitHub release and a tag for each version the workflow publishes. |

## Domains

| Domain | Responsibility | Data it owns | Must not |
|---|---|---|---|
| Demo script ([demo-script.ts](../src/demo-script.ts), [script-file.ts](../src/script-file.ts)) | Read a markdown demo script, or the file a path names, into a parsed demo. | The grammar, and a script's parsed header, steps, actions, proofs and scrutiny items. | Run anything: other parts run what it parses. |
| Sources | Read the repository's `sprintshow.toml` into the sources it offers, and give a run the source its script names. | Each source's name, its surface, and how it is reached: the commands, address, directory and port the file names. | Search the repository for anything the file does not name, or start anything: App origin and Terminal session start what a source names. |
| [Lint findings](../src/lint.ts) | Report what a capture would ignore or get wrong in a script, before one runs. | The lint rules, and their findings on one script. | Start a browser, a server or a shell. |
| [App origin](../src/server.ts) | Give a page script an origin, from the run's options or the source its script names: a server already running, at an address given or printed by a command, a dev server it starts and stops, or a static directory it serves. Give an iOS app script its app's simulator URL the same ways: an app already running, or one a start command it starts and stops brings up. | The origin or the simulator URL, and any server process or start command a run started. | Start anything for a terminal script, which runs with no server. |
| Page ([browser.ts](../src/browser.ts), [vercel.ts](../src/vercel.ts)) | Open a page script's app in Chromium as the script's device, past Vercel's sign-in when the app is behind it. | The browser context: its device, its viewport, and the cookie that passes Vercel's sign-in. | Send the bypass key beyond the app's origin. |
| [Terminal session](../src/terminal.ts) | Run a terminal script's bash in a pseudo-terminal, under the command the script's source names when it names one, shown by xterm.js in the capture's page. | The shell, the command it runs under, and their jobs, the screen and its scrollback, and the last command's exit status. | Interpret the shell's output itself: xterm.js reads every escape sequence. |
| iOS app ([ios.ts](../src/ios.ts), [appium.ts](../src/appium.ts), [simulator.ts](../src/simulator.ts), [webdriveragent.ts](../src/webdriveragent.ts)) | Connect to an iOS app script's app through Appium, and show the device's screen in the capture's page. | The Appium server and session a run started, the runner app it installed, and the appearance and status bar it gave the device. | Create, boot or delete a device, or end or remove the app. |
| Step proof ([browser.ts](../src/browser.ts), [keyboard.ts](../src/keyboard.ts)) | Run one step's actions on the page, the terminal or the iOS app, then check its proof. | Each step's result: its proof held, failed with a reason, or was manual. | End the capture: an action that does not settle is logged, and the proof decides the step. |
| Capture ([walkthrough.ts](../src/walkthrough.ts), [capture.ts](../src/capture.ts), [screenshot.ts](../src/screenshot.ts), [overlay.ts](../src/overlay.ts)) | Turn a script's steps into a recorded take, a frame per step, a PNG of each step, or one PNG, and draw a video's captions, cards and pointer. | A run's working directory: its frames or its recording, and when each step shows. A run's screenshot directory, which holds that run's PNGs and nothing else. | Judge a step: each step's result comes from Step proof. Draw anything of its own into a PNG, or show a PNG being taken in a video. |
| Video ([assemble.ts](../src/assemble.ts), [ffmpeg.ts](../src/ffmpeg.ts)) | Encode frames or a recording into an MP4, and lay narration and a music bed under it. | The frames manifest, the narration track and the audio mix. | Need the app or a browser: it works from files on disk. |
| Samples ([demos/](../demos/), [sample-app](../examples/sample-app/), [sample-cli](../examples/sample-cli/), [sample-ios](../examples/sample-ios/)) | Give a capture something to drive with no app of one's own. | The sample scripts, the sample web app, terminal program and iOS app they drive, and the repository's `sprintshow.toml`, which names each as a source with its commands. | Need anything the package does not ship. |

How the domains meet in a capture:

```mermaid
flowchart LR
  script[Demo script] -->|parsed demo| capture[Capture]
  script -->|parsed demo| lint[Lint findings]
  origin[App origin] -->|origin| page[Page]
  origin -->|simulator URL| ios[iOS app]
  capture -->|opens| page
  capture -->|opens| term[Terminal session]
  capture -->|connects to and shows| ios
  capture -->|each step| proof[Step proof]
  proof -->|acts on and reads| page
  proof -->|acts on and reads| term
  proof -->|acts on and reads| ios
  capture -->|frames or recording| video[Video]
  sources[Sources] -->|sources| lint
  sources -->|the script's source| origin
  sources -->|the shell's command| term
```

### Product verticals

What a user runs, and the domains each draws on:

| Vertical | What it gives | Domains it draws on |
|---|---|---|
| `sprintshow run` | A walkthrough: one continuous take at a human pace, with live captions and a pointer. | Demo script, Sources, App origin and Page, Terminal session or iOS app, Step proof, Capture, Video |
| `sprintshow run --mode proof` | A proof video: one captioned frame per step. | Demo script, Sources, App origin and Page, Terminal session or iOS app, Step proof, Capture, Video |
| `sprintshow run --screenshots <dir>` | A PNG of the state each step leaves, with nothing of the engine's drawn on it, beside either video, or alone with `--no-video`. | Demo script, Sources, App origin and Page, Terminal session or iOS app, Step proof, Capture, and Video for a run that makes one |
| `sprintshow screenshot` | One PNG of the state the last step leaves, with nothing of the engine's drawn on it. | Demo script, Sources, App origin and Page, Terminal session or iOS app, Step proof, Capture |
| `sprintshow assemble` | An MP4 from the frames and manifest of an agent's own capture. | Video |
| `sprintshow lint` | A script's findings, before a capture. | Demo script, Sources, Lint findings |
| `sprintshow surface` | The surface a script drives and the sources it names, as JSON, for a caller that decides what to start and pass before a capture. | Demo script |
| `sprintshow sources` | The sources a repository's `sprintshow.toml` offers, each with its name and surface, as JSON, for a caller that picks what to demo. | Sources |
| The library | Each command's driver and the parts under it, for a caller that prepares its own page or drives its own steps. | Every domain but Samples |

## Cross-cutting rules

- **One reading of a script.** Every part that reads a demo script reads it through the
  parser in Demo script, so the linter, each capture and a library caller see the same
  steps. A library call that takes a script takes the path of its file or the parsed
  demo, so a string names the script's file wherever a script is passed. A caller of the
  command-line interface learns what a script drives from `sprintshow surface`, not from
  the script's lines.
- **One reading of the repository's file.** Every part that reads `sprintshow.toml` reads
  it through Sources, which refuses what it does not know, so `sprintshow sources`, the
  linter and each capture see the same sources, and a run goes as the file says or not
  at all.
- **One step runner.** Every capture, a library caller's own driver included, runs its
  steps through Step proof, so a proof means the same thing in a video and in a
  screenshot.
- **A failed proof shows and never stops a capture.** It is counted and logged, a video
  draws it on the step's caption, and the output is still saved. The exit code of `run`
  and `screenshot` says whether the output was saved and whether every proof held
  ([exit codes](../README.md#exit-codes)).
- **The silent video is the contract.** Narration and the music bed are laid over a
  finished silent video, and a failure in either keeps the silent video.
- **A key is written nowhere.** The engine reads a key from the environment, never from a
  flag, sends it only to the service it is for, and writes it to no log, caption,
  narration, URL, file or error. A key only the engine uses, such as the Vercel bypass
  key, stays out of a terminal script's shell. No key the engine holds reaches a tool it
  starts for an iOS app: Appium and all it starts, `xcrun`, `xcodebuild`, or the app's
  start command, nor a command that prints an app's address.
- **A capture ends what it started.** It stops each command it spawned, such as a dev
  server, an iOS app's start command or a command that prints an app's address, closes
  the browser it launched, ends the shell, and the command it runs under, with every job
  they run, and stops the Appium server it started. It waits until each command and the
  shell have exited. A process it cannot end is named, the outputs are kept, and the exit
  code says so ([exit codes](../README.md#exit-codes)). It ends nothing it did not start,
  such as an app already running. It leaves an iOS app's device as it was given: the
  runner app removed, and its appearance and status bar put back.
- **Captures share a host.** A run's static-server port, the port a source's command
  gets when the source names none, its Appium server's ports, its working directory under
  `.captures/` and its temporary files are its own, so captures run side by side.
- **Binaries are provisioned.** A binary the engine needs, such as Chromium, ffmpeg or
  WebDriverAgent's runner app, comes from a named command (the npm script
  `provision:browser`, and `sprintshow provision ffmpeg` and `sprintshow provision
  appium`) or from the host. No part relies on the package manager to run a dependency's
  install script. Appium and its XCUITest driver come from `sprintshow provision appium`
  too, and are not the package's dependencies, so only a host that drives an iOS app
  carries them. A part that finds one missing fails with the command that fetches it.
- **Behavior lives in the library.** The command-line interface parses flags and calls
  the library's exports, so a library caller can do whatever a command does.
- **The source runs as written.** Every source file is TypeScript that Node 22.18 or
  later runs by stripping its types: a relative import names the `.ts` file, and no
  syntax needs a transform. The tests and a checkout's command-line interface run the
  source, and only the packed package runs the build.

## Decisions

- A demo script is markdown that reads as a walkthrough and carries its directives in
  backticks, so one file documents a demo and drives it.
- The parser keeps what it does not recognize as prose, and the linter reports it. A
  draft in the generic `demo:capture` dialect runs unedited, and adapting one only adds
  lines.
- A script drives one surface, set by its header: an app's page (`**Start:**`), a
  terminal (`**Terminal:**`) or an iOS app (`**Platform:** iOS`). It reads only that
  surface's actions and assertions.
- Every kind of app is named the same ways: `--base-url` for one already running and
  `--serve` for the command that brings one up, or a source of the repository's file.
  Options given on a run win over the file. A source that brings its app up uses no
  server it did not start. `--port` names the loopback port of each server a run starts,
  whatever the kind of app.
- sprintshow reads one configuration file of the repository's and runs what it names. It
  looks in the repository for nothing else, and the file limits nothing.
- A script names the source it shows. A run brings up one source.
- Playwright drives Chromium for every capture, and a device a script names is one from
  Playwright's registry.
- A run takes an iOS app as it stands and never relaunches it, so the arguments it was
  launched with hold.
- The engine draws its captions, cards, pointer, terminal and an iOS device's screen in
  the page, and ffmpeg draws no text. Text drawn in the page stays sharp at any scale.
- The terminal is the engine's own: xterm.js in a page the engine writes, on bash in a
  pseudo-terminal.
- Signing in to an app and seeding its data are the caller's, who hands a capture a
  prepared page, and a script's `**Auth:**` line is read and ignored. Vercel's Deployment
  Protection is the exception: the engine passes it itself, with the bypass key from the
  environment.
- The proof video and an agent that drives its own browser share one hand-off: frames and
  a `manifest.json`, which `assemble` encodes.
- sprintshow keeps no golden images and compares no screenshot with another: comparing a
  run's screenshots with references is the consumer's work.
- sprintshow never builds or installs the app it demonstrates.

## Debt

- A signal that ends a capture, such as Ctrl-C, skips its teardown, against **A capture
  ends what it started**: a dev server or an iOS app's start command keeps running, and
  a device keeps the runner app, appearance and status bar the run gave it. A reader
  stopping a capture by hand must put these back. ss-8luwt carries the teardown on a
  signal.
- A capture does not confirm that everything it started has exited, against **A capture
  ends what it started**: it signals a dev server and goes on, does not check that an iOS
  app's start command ended once killed, and only logs a shell it could not end, so a
  process can outlive a run whose exit code says nothing of it. ss-fou6i.1.4 builds the
  wait and the report.
- Nothing reads `sprintshow.toml` yet. Sources, `sprintshow sources`, a script's
  `**Source:**` line and a terminal source's shell command are designed and not built, so
  a run names its app with options alone. ss-fou6i.1.4 builds them.
