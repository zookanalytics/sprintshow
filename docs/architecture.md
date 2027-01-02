---
name: sprintshow architecture
description: What sprintshow's demo-capture engine and its skill for agents are for, the systems they meet, the domains they are made of, the rules and decisions they share, and where the repository has chosen to diverge from that design. Read it to place a change, or to tell whether a change moves the architecture.
---

# sprintshow architecture

sprintshow is a demo-capture engine and a skill for the agents that use it, packaged
together as `@zookanalytics/sprintshow`. The engine has a command-line interface and a
library. A markdown demo script drives an app in a browser, a shell in a terminal, or an
iOS app on a simulator, and the engine turns the run into a video, screenshots or both,
with each step's claim checked against the screen. The skill guides an outside agent
through making a showcase of a change, from such captures and from evidence other tools
recorded.

## Scope

This document is the architecture of the whole repository: the engine in `src/`, with its
command-line interface and library, the skill an agent follows, the samples and examples in
`demos/` and `examples/`, the workflow in `.github/` that publishes each release, and how
they meet the systems around them. It leaves these topics to the living docs that hold
them:

- Writing a demo script and running each command: [README.md](../README.md).
- The frames manifest that an agent's own capture hands to `assemble`:
  [examples/agent-mcp/README.md](../examples/agent-mcp/README.md).
- Preparing a page in a test and handing it to a capture:
  [examples/seed-test/README.md](../examples/seed-test/README.md).
- How each part works, and why: its module's header comment in [src/](../src/).
- What each test pins: its file's header comment in [test/](../test/).
- How a release is cut and published: [releasing.md](releasing.md).
- Work this document does not describe as architecture: the repository's beads.

## Purpose and quality goals

sprintshow shows whoever receives work what changed, in a showcase anyone can follow,
without their loading the app or reading through the changes. A showcase is what sprintshow
makes from a demo script it runs, or from a showcase request in which an agent arranges the
evidence of a change, such as what other tools recorded.
[product-goals.md](product-goals.md) says in detail whom sprintshow
serves and what it is for. The engine is the automated user: it is given a script with its
goals and the app to demonstrate, drives the app, and returns a video, screenshots or both,
in one flow for every kind of app it drives. A script's goals are what each step says it
must show, its proof. One script drives each kind of capture: a walkthrough video, a proof
video of one frame per step, a screenshot of each step, or one screenshot of the state the
last step leaves.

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
publish. Beside each output of a shell's capture it leaves the text the output shows and
the command the shell ran under, for the caller to check before it publishes. From a
showcase request it takes the evidence the request names, all of it recorded before, and
leaves a video, a still of each scene and an account of where each item shown came from.

The repository's other boundary is the release. Its
[publish workflow](../.github/workflows/publish.yml) publishes each new version of the
package once the version reaches main.

| Who or what | Its role |
|---|---|
| An agent or a developer | Follows the skill, writes the script or a showcase request, runs a command or calls the library, and reads the log, the exit code, the text a terminal capture shows and a showcase's account. |
| A person watching, such as a pull request's reviewer | Watches the MP4 or looks at the PNGs wherever the caller puts them. |
| The operator | Approves the pull request that sets each new version. That approval is the release, and the publish workflow carries it out. |
| The app under demo | Answers over HTTP at an origin: a server already running, a dev-server command sprintshow starts and stops, or a static directory sprintshow serves. An iOS app runs on a booted iOS Simulator device instead, named by its simulator URL: an app already running, or one the repo's start command brings up, which sprintshow starts and stops. |
| A validation tool the repository runs, such as Attest | Leaves completed runs, with their checks, outcomes and pictures, for a showcase request to name. sprintshow reads them and never runs the tool. |
| The pictures a repository keeps, such as golden images | Read, unchanged, at the revision a showcase request names. |
| bash, and the programs a terminal script runs | Run on the host in a pseudo-terminal, in the directory the caller names. |
| git, on the host | Reads, without writing to it, the checkout a run starts its app or shell in, for the record of each step's result. |
| lsof on macOS, and /proc on Linux | Say which processes listen on the port a `--serve` command's app answers on. |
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
| Showcase request ([showcase-request.ts](../src/showcase-request.ts)) | Read a showcase request into the change, its base and proposed revisions, the evidence it names and its scenes. | A request's parsed change, revisions, evidence references, declared absences, scenes and limits. | Read or run what it names: other parts do. |
| Evidence ([evidence.ts](../src/evidence.ts), [attest.ts](../src/attest.ts)) | List and read the evidence at a location the caller names: a capture's record and pictures, a validation tool's completed run, or the pictures a repository keeps at a revision. | Each item's outcomes, check sentences, recorded values and pictures as they were recorded, with its maker, revision and run. | Judge, rank or change an outcome, look beyond the location it is given, or run the validation that recorded it. |
| Lint findings ([lint.ts](../src/lint.ts), [request-lint.ts](../src/request-lint.ts)) | Report what a capture would ignore or get wrong in a script or a showcase request, before one runs, and the outcomes a request's evidence holds that no scene shows. | The lint rules, and their findings on one script or request. | Start a browser, a server or a shell. |
| App origin ([server.ts](../src/server.ts), [checkout.ts](../src/checkout.ts), [listeners.ts](../src/listeners.ts)) | Give a page script an origin: a server already running, a dev server it starts and stops, or a static directory it serves. Give an iOS app script its app's simulator URL: an app already running, or one a start command it starts and stops brings up. Say how a run reached its app or shell: one it started, in the checkout it read first, one its caller named, or one it found answering. | The origin or the simulator URL, any server process or start command a run started, and how the run reached it. | Start anything for a terminal script, which runs with no server. Write to a checkout it reads. Count as started an app it cannot tie to what it started. |
| Page ([browser.ts](../src/browser.ts), [vercel.ts](../src/vercel.ts)) | Open a page script's app in Chromium as the script's device, past Vercel's sign-in when the app is behind it. | The browser context: its device, its viewport, and the cookie that passes Vercel's sign-in. | Send the bypass key beyond the app's origin. |
| [Terminal session](../src/terminal.ts) | Run a terminal script's shell in a terminal shown in the capture's page. | The shell, the command it was started with and its jobs, the screen and its scrollback, the last command's exit status, and each line its window has shown. | Interpret the shell's output itself: the terminal in the page reads every escape sequence. |
| iOS app ([ios.ts](../src/ios.ts), [appium.ts](../src/appium.ts), [simulator.ts](../src/simulator.ts), [webdriveragent.ts](../src/webdriveragent.ts)) | Connect to an iOS app script's app through Appium, and show the device's screen in the capture's page. | The Appium server and session a run started, the runner app it installed, and the appearance and status bar it gave the device. | Create, boot or delete a device, or end or remove the app. |
| Step proof ([browser.ts](../src/browser.ts), [keyboard.ts](../src/keyboard.ts)) | Run one step's actions on the page, the terminal or the iOS app, then check its proof. | Each step's result: its proof held, failed with a reason, or was manual, and how each of its checks came out. | End the capture: an action that does not settle is logged, and the proof decides the step. |
| Capture ([walkthrough.ts](../src/walkthrough.ts), [capture.ts](../src/capture.ts), [screenshot.ts](../src/screenshot.ts), [showcase.ts](../src/showcase.ts), [overlay.ts](../src/overlay.ts), [capture-text.ts](../src/capture-text.ts), [step-record.ts](../src/step-record.ts)) | Turn a script's steps into a recorded take, a frame per step, a PNG of each step, or one PNG, lay a showcase request's scenes out from its evidence, and draw a video's captions, cards and pointer. | A run's working directory: its frames or its recording, and when each step shows. A run's screenshot directory, which holds that run's PNGs and nothing else. A run's [record of each step's result](../README.md#the-record-of-each-step) beside it. The [text record](../README.md#the-text-a-terminal-capture-shows) of each output of a terminal script. A showcase's account of each item a scene shows and where it came from. | Judge a step: each step's result comes from Step proof. Draw anything of its own into a PNG of the state a step leaves, or show one being taken in a video. Leave out of a terminal capture's text a line the capture shows. Put a command line, an absolute path, or more of a web app's address than its origin, into the record of each step's result. |
| Video ([assemble.ts](../src/assemble.ts), [ffmpeg.ts](../src/ffmpeg.ts)) | Encode frames or a recording into an MP4, and lay narration and a music bed under it. | The frames manifest, the narration track, the audio mix, and the ffmpeg it provisions. | Need the app or a browser: it works from files on disk. |
| Samples ([demos/](../demos/), [sample-app](../examples/sample-app/), [sample-cli](../examples/sample-cli/), [sample-ios](../examples/sample-ios/), [samples.ts](../src/samples.ts)) | Give a capture something to drive with no app of one's own, and copy it out of the package for a user with no checkout. | The sample scripts, and the sample web app, terminal program and iOS app they drive, with the iOS app's start command. | Need anything the package does not ship. |
| Showcase skill ([skills/sprintshow-showcase](../skills/sprintshow-showcase/SKILL.md), [skill.ts](../src/skill.ts)) | Guide an outside agent through making a showcase of a change and handing it to the person it is for: what to gather, what each choice turns on, and the command for each mechanical step. | The steps, the criteria for each choice, the checklist a showcase is inspected against, and the commands it names. | Make or restate a check an engine command makes, or state an outcome: it names the command. |

How the domains meet in a capture, from a script or a showcase request:

```mermaid
flowchart LR
  script[Demo script] -->|parsed demo| capture[Capture]
  script -->|parsed demo| lint[Lint findings]
  request[Showcase request] -->|scenes| capture
  request -->|parsed request| lint
  request -->|evidence it names| evidence[Evidence]
  evidence -->|items as recorded| capture
  evidence -->|items as recorded| lint
  origin[App origin] -->|origin| page[Page]
  origin -->|simulator URL| ios[iOS app]
  origin -->|how the run reached its app| capture
  capture -->|opens| page
  capture -->|opens, and reads the text its window shows| term[Terminal session]
  capture -->|connects to and shows| ios
  capture -->|each step| proof[Step proof]
  proof -->|acts on and reads| page
  proof -->|acts on and reads| term
  proof -->|acts on and reads| ios
  capture -->|frames or recording| video[Video]
```

Evidence reads a capture from what an earlier run saved: its PNGs and the record of each
step's result, which Capture writes. The Showcase skill shares no code with the domains. It
names the commands an agent runs.

### Product verticals

What a user runs, and the domains each draws on:

| Vertical | What it gives | Domains it draws on |
|---|---|---|
| `sprintshow run` | A walkthrough: one continuous take at a human pace, with live captions and a pointer. | Demo script, App origin and Page, Terminal session or iOS app, Step proof, Capture, Video |
| `sprintshow run --mode proof` | A proof video: one captioned frame per step. | Demo script, App origin and Page, Terminal session or iOS app, Step proof, Capture, Video |
| `sprintshow run --screenshots <dir>` | A PNG of the state each step leaves, with nothing of the engine's drawn on it, and a record of each step's result, beside either video, or alone with `--no-video`. | Demo script, App origin and Page, Terminal session or iOS app, Step proof, Capture, and Video for a run that makes one |
| `sprintshow screenshot` | One PNG of the state the last step leaves, with nothing of the engine's drawn on it. | Demo script, App origin and Page, Terminal session or iOS app, Step proof, Capture |
| `sprintshow assemble` | An MP4 from the frames and manifest of an agent's own capture. | Video, and Capture for an earlier capture's text record |
| `sprintshow showcase` | A showcase of a change from a request: a video, a still of each scene, and an account of each item shown and where it came from. | Showcase request, Evidence, Capture, Video |
| `sprintshow evidence` | What a location holds, as it was recorded, as JSON, for an agent choosing what a showcase shows. | Evidence |
| `sprintshow lint` | A script's or a showcase request's findings, before a capture. | Demo script or Showcase request, Lint findings, and Evidence for a request |
| `sprintshow surface` | The surface a script drives, as JSON, for a caller that decides what to start and pass before a capture. | Demo script |
| `sprintshow samples` | The samples, copied out of the package into the working directory, where the README's commands run on them. | Samples |
| `sprintshow skill` | Where the installed package keeps its skill, for a user who points an agent at it. | Showcase skill |
| The library | Each command's driver and the parts under it, for a caller that prepares its own page or drives its own steps. | Every domain |

## Cross-cutting rules

- **One reading of a script.** Every part that reads a demo script reads it through the
  parser in Demo script, so the linter, each capture and a library caller see the same
  steps. A library call that takes a script takes the path of its file or the parsed
  demo, so a string names the script's file wherever a script is passed. A caller of the
  command-line interface learns what a script drives from `sprintshow surface`, not from
  the script's lines.
- **One step runner.** Every capture, a library caller's own driver included, runs its
  steps through Step proof, so a proof means the same thing in a video and in a
  screenshot.
- **A failed proof shows and never stops a capture.** It is counted and logged, a video
  draws it on the step's caption, and the output is still saved. The exit code of `run`
  and `screenshot` says whether the output was saved and whether every proof held
  ([exit codes](../README.md#exit-codes)).
- **An outcome comes from the recorded results.** Each outcome, check sentence and recorded
  value that a showcase shows from another tool's evidence is that tool's own. Its scene
  shows it beside its revision and names its maker, and the showcase's account names the
  tool's run that recorded it. A showcase request names evidence and states no outcome.
- **Only Evidence reads a maker's records.** Every other part takes an item as Evidence
  gives it: where its pictures are, and what its maker's records mean, in Evidence's words.
- **A before and after is the change's two revisions.** Its sides are the base and
  proposed revisions the caller names, and sprintshow works neither out. Two attempts at
  one revision, and a deliberately broken copy, are never its sides.
- **The engine makes no editorial choice.** What an engine command lists, checks, lays out
  or encodes follows from its inputs. A choice that takes judgment, such as which evidence
  to show, which two items to pair or what an outcome means for the change, is its caller's,
  made in the request, and a command that would need one refuses and names it.
- **The skill names only what its engine does.** It names only commands and options of the
  engine version it ships with, so a change to a command changes the skill with it.
- **The silent video is the contract.** Narration and the music bed are laid over a
  finished silent video, and a failure in either keeps the silent video.
- **A key is written nowhere.** The engine reads a key from the environment, never from a
  flag, sends it only to the service it is for, and writes it to no log, caption,
  narration, URL, file or error. A key only the engine uses, such as the Vercel bypass
  key, stays out of a terminal script's shell. No key the engine holds reaches a tool it
  starts for an iOS app: Appium and all it starts, `xcrun`, `xcodebuild`, or the app's
  start command. Nor does one reach the git or lsof that read how a run reached its app.
- **A capture ends what it started.** It stops the dev server or start command it
  spawned, closes the browser it launched, ends the shell with every job the shell runs,
  and stops the Appium server it started. It leaves an iOS app's device as it was given:
  the runner app removed, and its appearance and status bar put back.
- **Captures share a host.** A run's static-server port, its Appium server's ports, its
  working directory under `.captures/` and its temporary files are its own, so captures
  run side by side.
- **Binaries are provisioned.** A binary the engine needs, such as Chromium, ffmpeg or
  WebDriverAgent's runner app, comes from a named command (Playwright's `install`, and
  `sprintshow provision ffmpeg` and `sprintshow provision appium`) or from the host. No
  part relies on the package manager to run a dependency's install script. Appium and its
  XCUITest driver come from `sprintshow provision appium` too, and are not the package's
  dependencies, so only a host that drives an iOS app carries them. A provisioned binary
  goes into the user's cache, where every copy of the package finds it. A part that finds
  one missing fails with the command that fetches it, at the version that looks for it:
  the package's for ffmpeg and Appium, and Playwright's for Chromium.
- **Behavior lives in the library.** The command-line interface parses flags and calls
  the library's exports, so a library caller can do whatever a command does.
- **The source runs as written.** Every source file is TypeScript that Node 22.18 or
  later runs by stripping its types: a relative import names the `.ts` file, and no
  syntax needs a transform. The tests and a checkout's command-line interface run the
  source, and only the packed package runs the build.

## Decisions

- A demo script is markdown that reads as a walkthrough and carries its directives in
  backticks, so one file documents a demo and drives it.
- The parser reads a script as CommonMark, with its settings in YAML front matter, so a
  writer predicts what it does from what Markdown says the text is. Text CommonMark makes
  literal, such as a fenced example, is never a directive.
- The parser keeps what it does not recognize as prose, and the linter reports it. A
  draft in the generic `demo:capture` dialect runs unedited, and adapting one only adds
  lines.
- A script drives one surface, set by its front matter: an app's page (`start:`), a
  terminal (`terminal:`) or an iOS app (`platform: iOS`). It reads only that
  surface's actions and assertions.
- Every kind of app is named through the same options: `--base-url` for one already
  running, and `--serve` for the command that brings one up. `--port` names the loopback
  port of each server a run starts, whatever the kind of app.
- A run takes an iOS app as it stands and never relaunches it, so the arguments it was
  launched with hold.
- Signing in to an app and seeding its data are the caller's, who hands a capture a
  prepared page, and a script's `auth:` setting is read and ignored. Vercel's Deployment
  Protection is the exception: the engine passes it itself.
- The proof video and an agent that drives its own browser share one hand-off: frames and
  a `manifest.json`, which `assemble` encodes.
- The engine keeps `.captures/` out of the git repository it is made in, unless that
  repository already has an ignore file of its own there, so no repository needs a rule of
  its own for it.
- sprintshow keeps no golden images and compares no screenshot with another: comparing a
  run's screenshots with references is the consumer's work.
- sprintshow never builds or installs the app it demonstrates.
- The judgment a showcase needs is the outside agent's, made with the skill's guidance. No
  reasoning agent runs inside sprintshow.
- No part of sprintshow accepts or rejects a change. A showcase says what its evidence
  shows, failures and contradictions included, and the call is a person's.

## Debt

- A signal that ends a capture, such as Ctrl-C, skips its teardown, against **A capture
  ends what it started**: a dev server or an iOS app's start command keeps running, and
  a device keeps the runner app, appearance and status bar the run gave it. A reader
  stopping a capture by hand must put these back. ss-8luwt carries the teardown on a
  signal.
- Evidence reads only a completed Attest run. A showcase request names no capture and no
  kept picture, so a before and after comes only from two validation runs, and the Showcase
  skill guides only a showcase made from such runs. ss-7tg2w.2.3 carries captures in a
  showcase, with the skill's step for them, and ss-jsk5q the pictures a repository keeps.
