---
name: Running a repository's demos from its configuration file, the design of ss-fou6i.1.3
description: The calling surface sprintshow gives a caller in a repository that keeps a sprintshow.config.ts, and the file behind it. How a caller asks what the repository offers and runs a demo that names nothing but the script and where to save it, what it gets when something is missing or fails, the word "source" for what the file lists, the file as a module whose sources take Playwright's webServer names, how a run starts and ends what a source names, a terminal demo's shell under a command, today's options beside the file, the README section that documents it, and the build's breakdown. It opens with what the operator approves.
---

# Running a repository's demos from its configuration file

## What the operator approves

Approving this design's pull request into `integration/ss-fou6i.1.2` accepts the calls
below and starts the build (ss-fou6i.1.4), which follows the rest of this page. Until it
is approved, nothing is built, and a run keeps naming its app with options. Each call
costs something either way. A row marked *ruled* takes the direction the operator gave in
conversation ss-u4qxj, which ss-fou6i.1.3's notes record, and approving the design
accepts its details.

| Call | This design, and its cost | The other course, and its cost |
|---|---|---|
| The word for what the file lists | **source**, as in `sprintshow sources` and `**Source:** web`. A newcomer can read it as source code. | **capture path**. In sprintshow a path is where a file is, so it reads as where a capture is saved, beside `-o`, `--screenshots` and `.captures/`. |
| The file's format (*ruled*) | A module, `sprintshow.config.ts`, whose default export is the configuration, as Playwright's is. Node loads it with no added dependency, and the file can work an address out as it loads. Reading the file runs the repository's code, on every command that reads it, `sprintshow sources` and `lint` included. | A JSON file, which runs nothing when it is read and needs no dependency. It takes no comments, and an address only a command knows needs a key of its own that names that command. |
| Its keys (*ruled*) | A source takes Playwright's `webServer` names with their meanings: `command`, `url`, `reuseExistingServer`, `cwd`, `env`, `timeout` and `gracefulShutdown`. A key with no counterpart there, `surface`, `serveDir` and `shellWrapper`, is sprintshow's own. A reader who knows sprintshow's options meets other names than `--serve` and `--base-url`. | The run's option names, `serve`, `base-url` and the rest, so that a source reads as a run's options written down, and a reader who knows Playwright meets other names for the same things. |
| A URL that already answers (*ruled*) | A source's command does not start when something already answers at its `url` with a 2xx, and the run stops, naming the source and the URL, unless the source sets `reuseExistingServer`. The second of two overlapping runs of one repository is refused, and a repository that wants runs side by side chooses its port in the file. | Use what already answers, as `--serve` does. A developer's running dev server is used as it is, and the second of two runs in two checkouts records the first's app with nothing failing. |
| How a run ends a command it started (*ruled*) | As Playwright does: SIGKILL to the command's process group, or first the signal `gracefulShutdown` names, with the time it names. An iOS source's command gets SIGTERM and a minute unless it names another, as an iOS app's `--serve` does today. A process that leaves its group is neither ended nor reported. | Confirm that every process has exited, report one that has not, and give that report an exit code of its own. Every adopter's command then carries waits and a failure case that no tool around sprintshow has. |
| When an app a run started is up | One rule, the one `--serve` has today, for a source's command too: a GET of `url`, following redirects, answers with a 2xx within `timeout`, 30 seconds unless the source names another. An iOS source keeps its ten minutes. An app whose front page answers a status other than 2xx, such as a 401 for a sign-in, cannot be started from the file, as it cannot with `--serve` today, and the run says so when it times out, with the status `url` gave. | Playwright's rule for a source: a status from 200 to 403 within 60 seconds. An app behind a sign-in comes up, and sprintshow has two rules for one thing, one for a source and one for `--serve`. |
| An app reached more than one way | Each way is a source, such as `web` from the checkout and `web-staging` as deployed. A script shows one, so showing its steps at staging means changing its `**Source:**` line. | One source with named ways, and a run option that picks one, so one script runs at any of them, at the cost of a name a caller can pass. It can be added later without changing a file or a run. |
| A terminal demo's shell | `shellWrapper` names a command that sprintshow appends its shell to, as Cargo appends a program to a target's `runner`, and as `env` and `docker run` take a command. The repository's command must run what it is given. | A `command` that is the whole shell, as asciinema and terminalizer take one. sprintshow could set its prompt only by typing into it, and could not know that it is bash. |
| What the file does not say | A key, a value or a surface sprintshow does not know is refused, and the message names it, so no run goes other than the file says. A Playwright `webServer` entry that uses a key sprintshow leaves out, such as `port` or `stdout`, is refused until the key is removed, and a file that uses a newer sprintshow's key fails on an older one. | Ignored with a warning, so a misspelled key leaves a run doing what the file does not say. |

## The rulings this design follows

The operator gave these, and ss-fou6i's notes record where, but for the rulings of
conversations ss-gimy2 and ss-u4qxj, which ss-fou6i.1.3's notes record.

- The calling surface comes first, and the file exists to support it.
- sprintshow runs what the file names, and looks in the repository for nothing the file
  does not name. The file tells sprintshow where to go and limits nothing.
- Adopting the file is easy, and how a run's commands run is deterministic.
- One demo can show more than one source. A capture script names one, and a showcase
  request names kept pictures, validation runs and any further source, so a demo of
  several sources shows them one after another, and no take moves between two of them
  (conversation ss-gimy2).
- The design follows the conventions of the tools around it, Playwright's above all, and
  departs from them only for a need none of them meets. The file is a configuration
  module with Playwright's `webServer` names, the file names the app's URL and sprintshow
  picks no port, a source's command does not start at a URL that already answers unless
  the source says to reuse what answers, and a run ends what it started as Playwright does, with no exit code for a cleanup
  (conversation ss-u4qxj).
- sprintshow looks for the file in the directory it runs in, or reads the one
  `--config <path>` names, and searches nowhere else. Playwright finds its configuration
  the same way.
- This design proposes the word for what the file lists, and approving the design
  approves the word.
- Comparing an app at two commits, the pictures a repository keeps, and writing the file
  by discovery or with an agent are other epics' work. This work leaves room for each and
  builds none.
- When this work lands, its documentation of the file is clear and concise.

The epic's closure check 1 adds that a file written from the README alone works. The Story
this design serves (ss-fou6i.1.2) adds that every option a run takes today keeps working,
and no caller has to change to keep what it gets today. Callers outside this repository
build sprintshow's command line from those options.

## The calling surface

The caller is an agent that makes a demo of a piece of work, often one that has never seen
the repository, or a person new to it. It needs a source's name and surface, and never a
command or an address. It names a port only where the repository's file takes one from
the environment and the caller runs two captures side by side (The file, as the README
documents it, below). Today it keeps each repository's start command and passes it on
every run:

```console
$ sprintshow run demos/board.md --serve "npm run dev" --port 5173
```

In a repository that keeps the file, the same run names the script alone:

```console
$ sprintshow run demos/board.md
```

### What the repository offers

```console
$ sprintshow sources
{
  "sources": [
    { "name": "web", "surface": "page", "command": "npm run dev -- --port 5173 --strictPort", "url": "http://localhost:5173" },
    { "name": "web-staging", "surface": "page", "url": "https://staging.example.com" },
    { "name": "cli", "surface": "terminal", "shellWrapper": "scripts/demo-shell" },
    { "name": "ios", "surface": "ios", "command": "node scripts/ios-serve.mjs" }
  ]
}
```

`sprintshow sources` takes no argument, and one option, `--config <path>`. It loads the
file and prints one JSON object, the only thing on its stdout, as `sprintshow surface`
does, indented so that a person reads it too. Each source carries its name and its
surface, which is what a caller needs, and then the keys that say how it runs, with their
values as the file computed them. `env` is printed as the list of its names, since its
values can be secrets. The sources come in the file's order. It checks the file against
its rules, and not the directories and commands the file names, which a run checks when
it uses them.

- With no `--config` and no file in the directory, it prints `{"sources": []}`, exits 0,
  and says on stderr that the directory keeps no `sprintshow.config.ts`. A repository that
  configures nothing is an answer, not a failure.
- With `--config` naming no file it can read, it prints nothing on stdout and exits 1,
  with the path and why on stderr.
- With a file that throws as it loads, or breaks one of its rules, it prints nothing on
  stdout and exits 1, with the file and the error or the rule on stderr.

### A script names its source

```markdown
# Demo: Adding a task

**Source:** web
**Start:** `/board`
```

`**Source:**` names the one source the demo shows, by its name in the file, among the
script's settings, and the parser refuses a line that names anything else, such as a list.
Separate work moves a script's settings from bold lines to front matter (ss-oei2v).
Whichever of the two lands second puts the source with the rest of the settings.

The script still declares its surface as it does today, by `**Start:**`, `**Terminal:**`
or `**Platform:** iOS`, so it parses without the file, and a run refuses a script whose
surface is not its source's. `sprintshow surface` prints the script's source beside its
surface:

```console
$ sprintshow surface demos/board.md
{"surface":"page","source":"web"}
```

`source` is one name rather than a list of one, since no form of a script names more (A
demo of more than one source, below). A script that names no source prints today's
output, such as `{"surface":"page"}`, so a caller that reads `surface` today reads it as
before.

### Running a demo

```console
$ sprintshow run demos/board.md                 # the walkthrough, demos/board.mp4
$ sprintshow run demos/board.md --mode proof -o board-proof.mp4
$ sprintshow run demos/board.md --screenshots shots --no-video
$ sprintshow screenshot demos/board.md -o board.png
$ cd src && sprintshow run ../demos/board.md --config ../sprintshow.config.ts
```

Each brings up the source the script names as the file says, captures it, and ends what it
started. The caller names the script and where to save. `run`, `screenshot` and `lint`
take `--config <path>`, as `sources` does. The paths the file holds are relative to the
file's directory, and the paths a caller passes, such as the script's and the outputs',
stay relative to the directory it runs in. The log names the source. The closing lines and
the exit codes, 0, 3 and 1, are today's.

A run loads the file only when its script names a source and no option names its app, so
a script that names none runs as it does today, whatever the file holds. The options that
name an app are `--base-url`, `--serve` and `--serve-dir`, and for a terminal script
`--cwd`, where its shell starts. When one of them replaces the source a script names, the
log says so, as in
`source: web is not used: --base-url names the app, and the file is not read`. So a reader
of the log knows when a capture did not go as the script's `**Source:**` line says.

### What comes back

The outputs, at the paths the caller named, as today. A capture of a terminal script also
writes, beside each output, the text it shows and the command its shell ran under
(ss-fou6i.1.1, on main). That record's `shell` field holds the program and arguments the
shell was started with, without its environment, as main's README says, so under a
`shellWrapper` it holds the wrapper's `sh -c` line and bash's own command (A terminal
demo's shell, below). The record of how a run reached its app (Reach in main's src/server.ts)
takes a source's app as it takes the options': a `url` alone as a `--base-url`, a server
`reuseExistingServer` found as one `--serve` found answering, and an app a `command`
started as one `--serve` started, with the same check of who listens. So a showcase that
compares two checkouts can tell a side whose run used a server it did not start
(specs/ss-tyfkj/design.md).

### When something is missing or fails

Each case below exits 1 and saves nothing. The message names the script, the source and
the file where they apply.

| Case | When sprintshow finds it, and what it says |
|---|---|
| The script names a source, and the directory keeps no configuration file | Before anything starts. It names the directory and the file names it looked for, and says that `--config` names a file elsewhere. |
| The script names a source, and `--config` names no file sprintshow can read | Before anything starts. It names the path and why, such as that nothing is there. |
| The file throws as it loads, or breaks one of its rules | Before anything starts, with the error or the rule and the key it names. |
| The script names a source the file does not list | Before anything starts, and it lists the sources the file has. |
| The script's surface is not its source's | Before anything starts, naming both. |
| The script's `**Source:**` line names more than one source, or anything but a name | Before anything starts, since the script does not parse. |
| Something already answers with a 2xx at the `url` of a page source that names `command`, and the source does not set `reuseExistingServer` | Before its command runs. It names the source and the URL, and says that `reuseExistingServer: true` uses what answers there. |
| `--port` is given with a script whose page source names `command` or `url`, and no option names its app | Before anything starts. It names the source and its `url`, which says where the app answers, and says that the file sets the port. |
| A page script names no source, and no option names its app | As today's `no server` (ensureServer in src/server.ts), and the message also says how to name a source. |
| An iOS app script names no source, and no option names its app | As today's `no app` (ensureIosApp in src/server.ts), and the message also says how to name a source. |
| A source's `command` exits before its app is up, or the app is not up within its `timeout` | Once it fails, and once sprintshow has ended the command as at a run's end. It names the command, what sprintshow waited for, the last status `url` answered with, if any, and the command's last lines of output. |
| A `shellWrapper` command ends, or its shell shows no prompt within ten minutes | Once it fails, and once sprintshow has ended the shell's session, with what the terminal showed. |

A step whose proof fails still saves the outputs and exits 3, as today. For a script that
names a source, `sprintshow lint` reports each case that the script and the file decide
before anything starts. A script that names no source lints as it does today.

## A demo of more than one source

A capture script names one source, and its take shows that source alone. A demo of more
than one source is one showcase request, as the showcase design defines it
(specs/ss-tyfkj/design.md). The request names a capture of each source, each made by a run
of one script, beside the other evidence it shows, such as the pictures a repository keeps
and the runs of its validation tools, and it shows them one after another. A script never
names pictures or runs, which are evidence a request names (How the file grows, below).
None of this changes what a caller of a capture types or reads. The file says what a
source is, not one running copy of it, so two runs can each bring up one source, such as
at two commits for a before and after.

## The word: source

What the file lists is not always an app, because the pictures a repository keeps and the
runs of its validation tools can be sources too, which a showcase request names.

- **source** is the word capture tools use for this. In OBS Studio, each thing a recording
  captures from is a source, a window or a display as much as an image. A newcomer can
  read it as source code, and the keys beside it, `surface` and `command`, say otherwise.
- **capture path** reads, in sprintshow, as where a capture is saved. A path is where a
  file is, and a run takes `-o`, `--screenshots` and its `.captures/` working directory.
- **app** is the epic's word, and the pictures a repository keeps are not an app.
- **surface** is taken. It is the kind of thing a script drives, a page, a terminal or an
  iOS app, and each source has one.

So "source" names what the file lists everywhere: the file's `sources`, the
`sprintshow sources` command, a script's `**Source:**` line, the messages and the README.

## The file, as the README documents it

The README's section below is the file's whole contract, as a person who writes one reads
it. The build adds it after "Run a demo" (The build, below). The sections after it give the
reasons.

---

### Tell sprintshow what your repository offers

A repository that makes demos with sprintshow keeps a file named `sprintshow.config.ts`
in the directory sprintshow runs in, usually the repository's root. Its default export
lists the sources the repository offers, each something a demo can show, such as a
website, a command line or an iOS app, under a name. A demo script names the source it
shows, and a run brings that source up as the file says, so the run names nothing but the
script and where to save:

```bash
sprintshow sources                # what this repository offers, as JSON
sprintshow run demos/board.md     # the board demo, on the source it names
```

```ts
// sprintshow.config.ts
const port = Number(process.env.PORT ?? 5173);

export default {
  sources: {
    // The website, from this checkout.
    web: {
      surface: 'page',
      command: `npm run dev -- --port ${port} --strictPort`,
      url: `http://localhost:${port}`,
    },
    // The same website, as deployed to staging.
    'web-staging': { surface: 'page', url: 'https://staging.example.com' },
    // The command line. A script of the repository's gives its demos' shell a
    // directory and an environment of its own.
    cli: { surface: 'terminal', shellWrapper: 'scripts/demo-shell' },
    // The iOS app, which a script builds and brings up on a simulator.
    ios: { surface: 'ios', command: 'node scripts/ios-serve.mjs' },
  },
};
```

A script names its source among its settings, beside the line that says its surface:

```markdown
# Demo: Adding a task

**Source:** web
**Start:** `/board`
```

The file is a plain default export, so it loads with nothing installed, as under `npx`.
Node loads it itself, from version 22.18. sprintshow looks for `sprintshow.config.ts`,
`.js`, `.mts`, `.mjs`, `.cts` and `.cjs`, in that order, and reads the first it finds. In a
package whose `package.json` does not say `"type": "module"`, name it
`sprintshow.config.mts`, or Node warns as it loads a `.ts` file. With the package
installed, `import type { SprintshowConfig } from '@zookanalytics/sprintshow'` types it,
and Node drops that line as it loads the file. A command run in another directory names
the file with `--config`, and sprintshow looks in no parent directory:

```bash
cd src && sprintshow run ../demos/board.md --config ../sprintshow.config.ts
```

The names of the keys that start and reach an app come from the `webServer` option of
Playwright's configuration. The table says what each key does in sprintshow:

| Key | What it says |
|---|---|
| `surface` | `page`, `terminal` or `ios`: the surface a script that shows this source drives (see [Ask which surface a script drives](#ask-which-surface-a-script-drives)). Every source names one. |
| `command` | A shell command that brings the app up and keeps running until the run ends. |
| `url` | Where a page's app answers. With `command`, sprintshow waits for it there. Without `command`, the app already runs there, and sprintshow starts nothing. For an iOS app already running, its simulator URL. |
| `reuseExistingServer` | Whether to use what already answers at `url` instead of running `command`. `false` unless set. |
| `cwd` | Where `command` runs and a terminal's shell starts. By default, the file's directory. |
| `env` | Variables to add to the environment `command` gets. |
| `timeout` | How long, in milliseconds, the app has to come up: 30 seconds for a page, ten minutes for an iOS app, unless set. |
| `gracefulShutdown` | `{ signal: 'SIGTERM' \| 'SIGINT', timeout }`: the signal the command gets when the run ends, and how long, in milliseconds, it has to exit before it is killed. A `timeout` of 0 never kills it. |
| `serveDir` | A page's: a directory of static files that sprintshow serves itself, on a free port, in place of `command` and `url`. |
| `shellWrapper` | A terminal's: the command its shell starts under, which sprintshow appends its shell to. |

A page source names `command` and `url`, `url` alone, or `serveDir`. An iOS source names
`command`, or `url` alone. A terminal source names none of them, and takes only `cwd` and
`shellWrapper`. Paths in the file are relative to its directory. sprintshow refuses a file
that breaks any of this, or that holds a key or a value it does not know, and says which.

- A page's `command` brings the app up at `url`. Before it runs, sprintshow checks `url`:
  when something already answers there, the run stops, naming the source and the URL,
  unless the source sets `reuseExistingServer`, which uses what answers. So the second of
  two runs at once on one port is refused. To run side by side in two checkouts, choose
  the port in the file, as above, and give each run its own: `PORT=5174 sprintshow run
  demos/board.md`. The app is up once a GET of `url`, following redirects, answers with a
  2xx, the rule a run's `--serve` has. An app whose front page answers anything else,
  such as a sign-in's 401, never counts as up, and the run stops at its `timeout`, naming
  the status.
- An iOS app's `command` brings the app up, prints its simulator URL on a line of its
  standard output, and keeps running. It is up once it prints the URL. The simulator runs
  the app apart from the command, so once the command gets SIGTERM, it ends the app and
  what it made for it, such as its device, before it exits (see
  [iOS app demos](#ios-app-demos)).
- `shellWrapper` runs the command line sprintshow appends to it, each argument as it is
  given, and that line starts `bash` with sprintshow's prompt. It can give the shell a
  directory and an environment of its own, such as `env -i PATH="$PATH" HOME=/tmp/demo`,
  or start it in a container, and `bash` and `env` must be on the `PATH` it gives. The
  shell's first prompt shows within ten minutes.

When the run ends, or once a command fails, sprintshow kills the command's process group
with SIGKILL and waits for the command to exit. A source that names `gracefulShutdown`
first gets its signal, and SIGKILL once its time has passed. With a `timeout` of 0 it gets
no SIGKILL, and the run waits for it however long it takes. An iOS source's command gets
SIGTERM and a minute unless it names another. A terminal's shell is hung up, as today.
sprintshow stops nothing it did not start, such as an app at a `url` with no `command`, or
one `reuseExistingServer` found.

An address the file works out as it loads, such as a preview's for each branch or one a
make target prints, is code in the file:

```ts
import { execFileSync } from 'node:child_process';
const run = (cmd: string, ...args: string[]) => execFileSync(cmd, args, { encoding: 'utf8' }).trim();

export default {
  sources: {
    'web-staging': { surface: 'page', url: run('make', '-s', 'staging-url') },
    'web-preview': { surface: 'page', url: `https://${run('git', 'branch', '--show-current')}.preview.example.com` },
  },
};
```

That code runs every time sprintshow reads the file, so keep it quick.

A run's options still name an app themselves, and win over the file. Given `--base-url`,
`--serve` or `--serve-dir`, or `--cwd` for a terminal script, a run reads no file and goes
as it does today, and its log says which option replaced the script's source.

---

## Why the file has this shape

### A module, found as Playwright finds its configuration

Playwright, Vitest, Cypress, ESLint, Storybook and WebdriverIO each read a JavaScript or
TypeScript module, and none of the Node test and automation tools around sprintshow reads
TOML. Node loads a `.ts` module by `import()` from 22.18.0, which is sprintshow's
`engines` floor, so reading the file adds no dependency. Loaded on 22.18.0, a
`sprintshow.config.ts` with a plain default export loads in a package with no
`"type": "module"`, with the warning the README names, and a `.mts` loads with none. An
`import type` of a package that is not installed loads too, since Node drops it. Node
does not strip types from a file under `node_modules`, which no repository's file is.

A module can work an address out as it loads, so the file needs no key for a command that
prints one. Reading the file runs the repository's code, and the file is the repository's,
as the commands it names already are.

The file names and their order are Playwright's for `playwright.config.*`. The lookup is
the working directory or `--config`, as for Playwright. The paths the file holds, a
source's default `cwd` among them, are relative to the file's directory, as a `webServer`
entry's `cwd` is, so a file reads the same however it is named. The paths a caller passes
are relative to the directory it runs in, as they are today. `--config` is read only when
a run reads the file, so beside an option that names the app it changes nothing and is not
checked.

### A source beside the `webServer` entry it corresponds to

A repository that runs Playwright already has the entry:

```ts
// playwright.config.ts
webServer: {
  command: 'npm run dev',
  url: 'http://localhost:5173',
  reuseExistingServer: !process.env.CI,
},
```

Its source in `sprintshow.config.ts` is the same keys under a name, with a surface:

```ts
sources: {
  web: {
    surface: 'page',
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
  },
},
```

Each key does what it does in Playwright, but for when the app is up: the check of `url`
before the command runs and the refusal when something answers, `reuseExistingServer`
false unless set, `cwd` the file's directory, `env` added to the process's environment,
and SIGKILL to the process group unless `gracefulShutdown` names a signal and a time.

The departures, each for a need no tool surveyed meets:

- **Sources by name, each with a `surface`.** Playwright starts its servers for every test
  and drives only pages. A script names the one source it shows, and that source can be a
  terminal or an iOS app.
- **`url` with no `command`.** An app already running, such as staging, is a source.
  Playwright names it in `use.baseURL`, outside `webServer`.
- **`serveDir`.** sprintshow serves a static app with its own server, as `--serve-dir`
  does today, and Playwright has no such server.
- **An iOS source.** Its app runs on a simulator and answers no HTTP, so its `command`
  prints the app's simulator URL in place of a `url` that answers, and `url` alone is that
  simulator URL. Its `timeout` is ten minutes and its `gracefulShutdown` is SIGTERM and a
  minute unless it names others, the times an iOS app's `--serve` has today
  (IOS_READY_TIMEOUT_MS and IOS_STOP_TIMEOUT_MS in src/server.ts): building the app and
  booting a device takes minutes, and its stop can delete the device it made, which
  SIGKILL would leave behind.
- **`shellWrapper`.** A terminal demo's shell starts under a command of the repository's
  (A terminal demo's shell, below).
- **The process group after the command exits.** sprintshow signals the command's group
  even when the command itself has exited, since the app it started can run on in the
  group. Playwright signals it only while the command runs.
- **When an app is up.** sprintshow has one rule for every app a run starts, the one
  `--serve` has today: a 2xx, within 30 seconds unless `timeout` says otherwise.
  Playwright counts a status from 200 to 403 and waits 60 seconds. A repository that
  copies a `webServer` entry for an app behind a sign-in gets a run that times out, naming
  the status, where Playwright's run goes on.
- **A key sprintshow does not know is refused**, the call in the opening table.
  Playwright's `port`, `wait`, `stdout`, `stderr`, `name` and `ignoreHTTPSErrors` are
  among them, and each is added when a repository needs it. `url` says what `port` says.

### Starting and ending a source's command

sprintshow runs a source's `command` with `sh -c`, in its `cwd`, in a process group of its
own, which every process it starts joins unless it leaves. A page's command gets
sprintshow's environment with `env` added, as `--serve`'s gets sprintshow's today. An iOS
app's command gets sprintshow's less the keys sprintshow holds, as `--serve`'s does today,
with `env` added.

A page's command is started only after a check of `url`. When something answers there by
the rule for up, a 2xx, the run stops before the command runs, unless the source sets
`reuseExistingServer`. One rule decides both whether something already answers and whether
the app is up. A command that exits before its app is up fails the run,
whatever its exit code, as in Playwright.

When the run ends, after the capture has saved its outputs or failed, or once the command
fails, before the run reports the failure, sprintshow ends the command:

1. With `gracefulShutdown`, it sends its signal to the command's process group, and waits
   until the group holds no process, for up to its `timeout`, as an iOS app's stop waits
   today (stopGroup in src/server.ts).
2. It sends SIGKILL to what is left of the group.
3. It waits for the command to exit.

A `timeout` of 0 sends no SIGKILL, as in Playwright, so the run waits for the group to
empty for as long as that takes. Under `gracefulShutdown`, the run logs a line when
SIGKILL ended what the signal did not, as an iOS app's stop logs today. The run's exit code is the
capture's, whatever the stop did.

A process that leaves its group, as a daemon does, is neither ended nor reported. What
notices one is the next run of the same source: a server left answering at the source's
`url` makes that run stop before its command runs, naming the URL. A process that answers
nothing is noticed by nothing in sprintshow.

`--serve` keeps today's stop, SIGTERM to its command's group with no wait, for a page, and
an iOS app's `--serve` keeps SIGTERM and a minute, which is the iOS source's default. A
terminal's session ends as it does today (src/terminal.ts): a hang-up to the shell and its
jobs, SIGKILL two seconds later, and a log line for what is left.

### Reaching an app more than one way

Each way of reaching an app is a source of its own: `web` from the checkout, `web-staging`
as deployed, `web-preview` at the preview a change deploys. A script names the one it
shows, so the run is set by the script and the file alone. `sprintshow sources` lists them
side by side, and their names say they are one app. An address that differs for each
change, or that only a command of the repository's knows, is worked out by the file as it
loads, as the README's example shows.

A source's address passes Vercel's Deployment Protection as a `--base-url` does
(README, "An app behind Vercel's sign-in").

### A terminal demo's shell

The `shellWrapper` command wraps the shell, as `env`, `docker run -it <image>` and
`nix develop --command` wrap a command, and as Cargo runs a program through a target's
`runner`: each runs the command line it is given, each argument as it is given, attached
to the terminal. A `command` that is the whole shell, as asciinema and terminalizer take
one, would leave sprintshow no way to give the shell its marked prompt, which is how a
capture knows a step's command has finished. sprintshow runs this in the terminal, where
`<settings>` are the settings it gives every shell (shellEnv in src/terminal.ts), such as
its marked prompt, no history file, no inputrc and the terminal's type:

```sh
sh -c '<shellWrapper> "$@"' sprintshow env <settings> bash --noprofile --norc
```

`sh` takes `sprintshow` as its own name, `$0`, so `"$@"` is the shell's command line from
`env` on, and the settings reach bash whatever environment the wrapper gives it, `env -i`
included. The terminal record holds the shell's command without its environment, so its
`shell` field is
`["sh", "-c", "<shellWrapper> \"$@\"", "sprintshow", "bash", "--noprofile", "--norc"]`.
A terminal source that names no `shellWrapper` starts bash as a terminal script does
today, and its record is today's.

`examples/sample-cli` gets such a command, which the sample's source names: it starts the
shell in the sample's directory with an environment of its own, so a demo of the sample
shows neither the caller's directory nor the keys in the caller's environment.

### Today's options beside the file

| Option | Today | Given with a script that names a source |
|---|---|---|
| `--base-url` | The app already running there. | The same, and the file is not read. |
| `--serve` | The command that brings the app up, waited on at port 5173 unless `--port` names another, for a 2xx within 30 seconds. A server already answering there is used as it is. | The same, and the file is not read. |
| `--serve-dir` | A directory sprintshow serves. | The same, and the file is not read. |
| `--port` | The port `--serve`'s command binds, the port `--serve-dir`'s server listens on, or one for each of an iOS app run's servers. | The port of a `serveDir` source's server, or of an iOS source's run's servers, as today. Refused beside a page source with `command` or `url`, whose `url` says where the app answers (When something is missing or fails, above), and for a terminal source, as for a terminal script today. |
| `--cwd` | Where `--serve` runs and a terminal's shell starts. | For a page or an iOS app, where the source's command runs, in place of its `cwd`. For a terminal, where its shell starts as today, and the file is not read. |

The options win so that a caller that passes them gets the capture it gets today, whatever
the repository's file and scripts say, as the Story requires. A caller moves to the file by
passing fewer options, in its own time. Wherever an option replaces a script's source, or
one of the source's keys, the log names the source and the option.

`--serve-dir` names no command: sprintshow's own server serves the directory. The file
keeps it as `serveDir`, for a static app with no server of its own, such as sprintshow's
sample app, on a free port as today, since the server is sprintshow's and no repository
command is told the port.

### How the file grows

- A key on a source, for something a command can do or a run needs to know, such as
  whether `command` can bring the app up at another commit, which comparisons need. An
  older sprintshow refuses the key and names it, so a repository that uses it updates the
  sprintshow it pins.
- A class of entry, such as the pictures a repository keeps or the runs of its validation
  tools, is a source with a surface of its own and the keys it needs. `sprintshow sources`
  lists it, and a showcase request names it, by its name and an id such as a picture's
  path, as the showcase design proposes (specs/ss-tyfkj/design.md). No script names one.
- A key Playwright's `webServer` has, such as `wait` or `ignoreHTTPSErrors`, is added with
  Playwright's meaning.

Nothing in this work writes the file. A tool that writes it, by discovery or with an
agent, writes what a person would, and sprintshow reads it the same way.

## What changes beside the README's new section

- **docs/architecture.md** changes in this pull request to the architecture as designed:
  the repository's file in Context, a Sources domain that loads it, App origin and Terminal
  session taking what a source names, `sprintshow sources` among the verticals, one reading
  of the file as a cross-cutting rule, the decisions on how an app is named and what
  sprintshow reads, and a Debt entry for the file not being read yet.
- **docs/product-goals.md** stays true as it stands. Its goal "sprintshow is told where to
  go" is what this builds.
- **The README's other sections**, each edited by the piece that changes what it says: the
  opening paragraph that says sprintshow reads no setup file yet, the quick start, whose
  sample runs name only the script, "Run a demo", "Ask which surface a script drives",
  "Terminal demos", "iOS app demos", "Demo-script format" and "As a library". The help
  text gains `sprintshow sources`, `--config` and `**Source:**`.
- **The library** exports what the commands use: loading the file, and the
  `SprintshowConfig` type. `runDemo` and `runScreenshot` bring up the script's source as the
  commands do, loading the working directory's file, or the one a caller names, as
  `--config` does.

## The build

ss-fou6i.1.4 builds this design on `integration/ss-fou6i.1.2`, in the beads below, which
it files, each waiting on the one before, because each changes files the next one changes
too. Each adds to the README what it builds, from the section above.

1. **The file and what reads it.** A Sources part finds the file as "A module, found as
   Playwright finds its configuration" says, or takes the one `--config` names, loads it
   with `import()`, and holds its default export to every rule above. `sprintshow sources`
   prints it, with `env` as its names. The parser reads `**Source:**` into the script's
   source and refuses a line that names anything but one name, `sprintshow surface` prints
   it as `source`, and `sprintshow lint` checks the name and the surface against the file.
   `sources` and `lint` take `--config`. A run of a script that names a source, with no
   option that names its app, refuses it and says that sources are not run yet, until the
   next piece lands. The library exports the loader and `SprintshowConfig`.
2. **A run brings up its script's source.** This piece first merges main in. `run` and
   `screenshot` take `--config`, and they and the library's drivers take a script's source
   when no option names its app, with the options winning as the table above says, and the
   log naming the source and each option that replaces it or one of its keys. A page
   source's `command` runs after the check of `url`, refused when something answers there
   unless `reuseExistingServer` is set, and is up by `--serve`'s rule, a 2xx, within its
   `timeout`, 30 seconds unless set. A source's reach is recorded as "What comes back" says, through the Reach that
   `--serve` and `--base-url` record. `url` alone and `serveDir`
   start nothing of the repository's. An iOS source's `command` and `url` go as an iOS
   app's `--serve` and `--base-url` do, with `env`, `timeout` and `gracefulShutdown`. A
   source's command ends as "Starting and ending a source's command" says, through one stop
   that takes a signal and a time, which an iOS app's `--serve` uses too with SIGTERM and
   its minute. `--serve` for a page keeps its port, its reuse of a server answering with a 2xx, and
   its stop. A terminal source's `shellWrapper`
   starts the shell as "A terminal demo's shell" says. Each case in "When something is
   missing or fails" gets the message it lists.
3. **The samples and the closure checks.** sprintshow's own repository keeps a
   `sprintshow.config.mts`, since its package is a module already but the samples are
   copied into repositories that may not be, naming its samples as sources, `sample-app`
   (`serveDir`), `sample-cli` and `sample-ios`, and each script in `demos/` names its
   source, so `sprintshow run demos/sample.md` runs from a checkout. The package ships the
   file with the samples, and `sprintshow samples` copies it with the samples it copies,
   and refuses a directory that already keeps a configuration file, as it refuses one that
   holds `demos/` or `examples/`. `examples/sample-cli` gets its `shellWrapper` command. The
   quick start and "Run a demo" show the short runs. The tests below land, and the Debt
   entry for the file in docs/architecture.md goes.

Pull requests on main edit rows of docs/architecture.md that this design edits, in the
Context table, the Domains table, the product verticals and Debt: ss-fou6i.1.1 (pull
request 47), ss-brdq6 (pull request 42), the showcase design ss-tyfkj (pull request 54) and
the work that followed it on main. Piece 2, which merges main in, resolves each such row to
say what both sides say.

### Tests that hold the build to the closure checks

- **Closure check 1.** In sprintshow's checkout, `sprintshow sources` lists `sample-app`
  as a page, `sample-cli` as a terminal and `sample-ios` as an iOS app, with how each runs.
  For the page source and the terminal source, every kind of capture of a script that names
  it, given only the script and where to save, brings the source up as the file says and
  saves its outputs: the walkthrough, the proof video, a run's screenshots with a video and
  without one, and `sprintshow screenshot`. The iOS source is captured the same way where
  the iOS tests run, and the device its command made is gone once the run ends.
- **A file named from elsewhere.** In a subdirectory of sprintshow's checkout,
  `sprintshow sources --config ../sprintshow.config.mts` lists the samples' sources, and a
  run given `--config` and a script and output relative to the subdirectory captures its
  source, whose commands run in the file's directory.
- **Written from the README alone.** Once the README's section is written, a session given
  only the README and the samples writes the configuration file for them. Piece 3 commits
  what that session wrote under `specs/` in a directory named for its own bead, and the
  README is changed until the two say the same.
- **Closure check 2.** A test script that names `sample-cli`, and whose step prints the
  environment and the working directory, runs as every kind of capture with only the
  script and where to save. Its screen shows the directory and a variable the
  `shellWrapper` command gave, and not the test's own directory or a variable the test set
  in sprintshow's environment. Its terminal record's `shell` field shows the wrapper and
  none of the settings sprintshow gives the shell.
- **A URL that already answers.** With a server already answering at the `url` of a page
  source that names `command`, a run of a script that names the source stops before its
  command runs: a command that writes a file when it starts has written none, and the
  message names the source and the URL. With `reuseExistingServer: true`, the run captures that server, starts nothing
  and records its reach as `found`. A source with `url` alone captures the server
  answering there, as a run with `--base-url` does.
- **When an app is up.** A source whose app answers 200 is captured. A source whose
  app's `/` answers 401 fails at its `timeout`, and the message names the 401 and the
  command's last lines of output. A source that names no `timeout` fails at 30 seconds.
- **Runs side by side.** In two copies of a repository whose file takes its port from
  `PORT`, each serving a page of its own, a run given its own `PORT` starts in each before
  the other ends, and each records its own page.
- **A file that works its address out.** A file whose source's `url` comes from a command
  it runs as it loads captures the app at that address.
- **Ending a source's command.** Once a run is over, its command has exited, and a
  process the command started in its group, which ignores SIGTERM, was sent SIGKILL: the
  test waits for that process's pid to be gone, since the run waits only for the command.
  It holds after a capture, after a capture that fails, and after a command that does not
  come up. A command that handles SIGTERM, under `gracefulShutdown` with a
  short time, gets SIGTERM first, and one that ignores it is killed once the time has
  passed. An app the run did not start, at a `url` alone or found by
  `reuseExistingServer`, still answers after the run.
- **Every case and every option.** Each case in "When something is missing or fails" and
  each row of "Today's options beside the file" has a test, which checks the log line that
  names the source and the option for a script that names a source. `--serve` is tested
  with a server already answering on its port, which it uses as today. `--config` naming a
  path with nothing there is tested beside `--base-url`, where the run goes as
  `--base-url` gives, and with a script that names a source, which it fails. The commands
  the tests name are real commands that a test runs, and a file each test loads is a real
  module on disk.

## Designs weighed against this one

Beyond the calls in the opening table:

- **A run option that names the source**, such as `--source web`. The caller would say
  something on every run, and a script would not say what it shows.
- **A source chosen for a script that names none**, when the file has one source of the
  script's surface. sprintshow would work out what to run, and adding a second source
  would change what an old script runs.
- **The file found beside the script, or in each parent directory.** Both are searches,
  and the second finds a different file from different directories.
- **Sources nested as `{ surface, webServer: {...} }`**, so a Playwright entry is pasted
  whole. A source would say its command two levels down, and an entry that uses a key
  sprintshow leaves out is refused either way.
- **A helper such as `defineConfig` imported from the package.** A repository that runs
  sprintshow with `npx` alone has nothing installed to import it from, and `import type`
  gives the same checking where the package is installed.
- **`sprintshow sources` as text for a person, with `--json` for a caller.** Two forms to
  keep true, where `sprintshow surface` prints JSON alone and a person reads it.
- **The file winning over the options.** A caller that passes options today would get
  something else once a repository's scripts name their sources.
- **`shellWrapper` as a list of words that sprintshow runs without `sh`.** The file's
  commands would then be written two ways.
