---
name: Running a repository's demos from its configuration file, the design of ss-fou6i.1.3
description: The calling surface sprintshow gives a caller in a repository that keeps a sprintshow.toml, and the file behind it. How a caller asks what the repository offers and runs a demo that names nothing but the script and where to save it, what it gets when something is missing or fails, the word "source" for what the file lists, the file's name, place and keys, the kinds of command it names and their contracts, how a run ends each process it started and reports one it cannot end, a terminal demo's shell under a command, today's options beside the file, the README section that documents it, and the build's breakdown. It opens with what the operator approves.
---

# Running a repository's demos from its configuration file

## What the operator approves

Approving this design's pull request into `integration/ss-fou6i.1.2` accepts the calls
below and starts the build (ss-fou6i.1.4), which follows the rest of this page. Until it
is approved, nothing is built, and a run keeps naming its app with options. Each call
costs something either way.

| Call | This design, and its cost | The other course, and its cost |
|---|---|---|
| The word for what the file lists | **source**, as in `sprintshow sources` and `**Source:** web`. A newcomer can read it as source code. | **capture path**. In sprintshow a path is where a file is, so it reads as where a capture is saved, beside `-o`, `--screenshots` and `.captures/`. |
| Where the file is | `sprintshow.toml` in the directory sprintshow runs in, or the file `--config <path>` names, and nowhere else. A caller that runs sprintshow in a subdirectory passes `--config`, and the paths it passes stay relative to where it runs. | A search upward for the file, which finds it from any subdirectory with no option, and finds a different file from different directories. |
| The file's format | TOML. The file's values are shell commands, which a TOML literal string, `'...'`, holds as written, with no quote escaped, and its shape is flat named tables, `[source.<name>]`. Few npm tools read TOML. Node reads no TOML itself, so reading it adds one small dependency, smol-toml. | JSON with comments, the format most npm tools with a static file use. Node reads no JSON with comments itself either, so it adds a parser too, and each quote in a command is escaped, as in `"env -i PATH=\"$PATH\""`. Or JSON, which needs no dependency and allows no comments. |
| Its keys | The run's own option names, `serve`, `port`, `serve-dir`, `base-url` and `cwd`, with `surface`, `base-url-command` and `shell-wrapper` added. A reader who knows Playwright's `webServer` meets other names. | Playwright's names, such as `command` and `url`, so that a source and a run's options name one thing two ways. |
| A page source's `serve` | It always starts its own app, on a free port it gets as `PORT` unless the source names one, and sprintshow refuses a port that already answers. A command that binds a fixed port names it in `port`, and an app already running, such as a developer's dev server, is named with `base-url`. `--serve` keeps using a server already answering on its port. | Use a server already answering on the port, as `--serve` does. A developer's running dev server is used as it is, but two runs of one source in two checkouts on one host share it, and the second records the first's app with nothing failing. |
| An app reached more than one way | Each way is a source, such as `web` from the checkout and `web-staging` as deployed. A script shows one, so showing its steps at staging means changing its `**Source:**` line. | One source with named ways, and a run option that picks one, so one script runs at any of them, at the cost of a name a caller can pass. It can be added later without changing a file or a run. |
| A terminal demo's shell | The file's `shell-wrapper` names a command that sprintshow appends the shell to, as `env`, `docker run` and `nix develop --command` take a command. The repository's command must run what it is given. The key is not named `shell`, which names the shell program itself in other tools, so `shell = "zsh"` would read as right and fail. | A command that is the shell itself, under a key named `shell`. sprintshow could set its prompt only by typing into it, and could not know that it is bash. |
| What the file does not say | A key, a value or a surface sprintshow does not know is refused, and the message names it, so no run goes other than the file says. A file that uses a newer sprintshow's key fails on an older one until the repository updates the package. | Ignored with a warning, so a misspelled key leaves a run doing what the file does not say. |
| How a run ends a command it started | SIGTERM to the command's process group, a wait of up to a minute for the group to empty, the time an iOS app's start command has today, and then SIGKILL to what is left. A command that exits on SIGTERM costs no wait, and one that ignores it holds the run's end for the minute, after the outputs are saved. | SIGTERM alone, as a page's `--serve` gets today, and the run ends at once. A server that ignores SIGTERM outlives the run, and nothing says so. |
| A process a run cannot end | A process the run started that SIGKILL has not ended 30 seconds later is named after the closing lines. The outputs are kept, and the run exits 4, a code of its own, whether or not a step's proof failed, so 1 still means that no output is saved and 3 that a step's proof failed. A caller that knows only today's codes reads 4 as a failure it does not know. | Exit 1 with the outputs kept. The README says 1 means no output is saved, so a caller that reads it that way passes over a capture it could use. |

## The rulings this design follows

The operator gave these, and ss-fou6i's notes record where, but for the ruling of
conversation ss-gimy2, which ss-fou6i.1.3's notes record.

- The calling surface comes first, and the file exists to support it.
- sprintshow runs what the file names, and looks in the repository for nothing the file
  does not name. The file tells sprintshow where to go and limits nothing.
- Adopting the file is easy, and how a run's commands run is deterministic.
- One demo can show more than one source. A capture script names one, and a showcase
  request names kept pictures, validation runs and any further source, so a demo of
  several sources shows them one after another, and no take moves between two of them
  (conversation ss-gimy2).
- This design proposes the word for what the file lists, and approving the design
  approves the word.
- Comparing an app at two commits, the pictures a repository keeps, and writing the file
  by discovery or with an agent are other epics' work. This work leaves room for each and
  builds none.
- When this work lands, its documentation of the file is clear and concise.

The epic's closure check 1 adds that a file written from the README alone works. The Story
this design serves (ss-fou6i.1.2) adds one requirement: every option a run takes today
keeps working, and no caller has to change to keep what it gets today.

## The calling surface

The caller is an agent that makes a demo of a piece of work, often one that has never seen
the repository, or a person new to it. It needs a source's name and surface, and never a
command, an address or a port. Today it keeps each repository's start command and passes
it on every run:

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
    { "name": "web", "surface": "page", "serve": "npm run dev", "port": 5173 },
    { "name": "web-staging", "surface": "page", "base-url-command": "make staging-url" },
    { "name": "cli", "surface": "terminal", "shell-wrapper": "scripts/demo-shell" }
  ]
}
```

`sprintshow sources` takes no argument, and one option, `--config <path>`, which names the
file to read in place of the working directory's `sprintshow.toml`. It reads the file and
prints one JSON object, the only thing on its stdout, as `sprintshow surface` does,
indented so that a person reads it too. Each source carries its name and its surface,
which is what a caller needs, and then its keys as the file writes them, which is how
sprintshow runs it. The sources come in the file's order. It checks the file against its
rules, and not the directories and commands the file names, which a run checks when it
uses them.

- With no `--config` and no file in the directory, it prints `{"sources": []}`, exits 0,
  and says on stderr that the directory keeps no `sprintshow.toml`. A repository that
  configures nothing is an answer, not a failure.
- With `--config` naming no file it can read, it prints nothing on stdout and exits 1,
  with the path and why on stderr. A file the caller names and sprintshow cannot read is
  a mistake, not a repository that configures nothing.
- With a file that does not parse, or that breaks one of its rules, it prints nothing on
  stdout and exits 1, with the file's line and the rule on stderr.

### A script names its source

```markdown
# Demo: Adding a task

**Source:** web
**Start:** `/board`
```

`**Source:**` names the one source the demo shows, by its name in the file, and the parser
refuses a line that names anything else, such as a list. The script still declares its
surface as it does today, by `**Start:**`, `**Terminal:**` or `**Platform:** iOS`, so it
parses without the file, and a run refuses a script whose surface is not its source's.
`sprintshow surface` prints the script's source beside its surface:

```console
$ sprintshow surface demos/board.md
{"surface":"page","source":"web"}
```

`source` is one name rather than a list of one. A script names one source, and no form of
a script names more (A demo of more than one source, below), so a list would hold one name
and only make a caller unwrap it. A script that names no source prints today's output,
such as `{"surface":"page"}`, with no `source`, as `sprintshow sources` leaves out a key
the file does not set. A caller that reads the `surface` field today reads it as before.

### Running a demo

```console
$ sprintshow run demos/board.md                 # the walkthrough, demos/board.mp4
$ sprintshow run demos/board.md --mode proof -o board-proof.mp4
$ sprintshow run demos/board.md --screenshots shots --no-video
$ sprintshow screenshot demos/board.md -o board.png
$ cd src && sprintshow run ../demos/board.md --config ../sprintshow.toml
```

Each brings up the source the script names as the file says, captures it, and ends what it
started, waiting until it has exited (Ending what a run started, below). The caller names
the script and where to save. `run`, `screenshot` and `lint` take `--config <path>`, as
`sources` does, so a caller in a subdirectory names the repository's file. The paths the
file holds stay relative to the file's directory, and the paths a caller passes, such as
the script's and the outputs', stay relative to the directory it runs in. The log names the
source. The closing lines and the exit codes 0, 3 and 1 are today's, and a run that saved
its outputs but could not end a process it started exits 4. The showcase design gives
`run`'s exits as today's 1 and 3 (specs/ss-tyfkj/design.md, The engine's operations), so a
capture a showcase reads can also come from a run that exited 4, which keeps every output,
the record of each step that design adds beside `--screenshots` among them. A run reads the
file only when its script names a source and no option names its app, so a script that
names none runs as it does today, whatever the file holds. The options that name an app
are `--base-url`, `--serve` and `--serve-dir`, and for a terminal script `--cwd`, where its
shell starts. When one of them replaces the source a script names, the log says so, naming
the source and the option, as in
`source: web is not used: --base-url names the app, and the file is not read`. When
`--port` or `--cwd` takes the place of one of a source's keys, the log names the option
beside the source. So a reader of the log knows when a capture did not go as the script's
`**Source:**` line says.

### What comes back

The outputs, at the paths the caller named, as today. A capture of a terminal script also
writes, beside each output, the text it shows and the command its shell ran under, which
ss-fou6i.1.1 built on main (pull request 47). That record's `shell` field holds the
program and arguments the shell was started with, without its environment, as main's
README says. Under a source that names a `shell-wrapper`, it holds the `sh -c` line that
runs the wrapper and then bash's own command, and leaves out the settings sprintshow gives
the shell through `env`, which are its environment (A terminal demo's shell, below).

### When something is missing or fails

Each case below exits 1 and saves nothing. The message names the script, the source and
the file where they apply.

| Case | When sprintshow finds it, and what it says |
|---|---|
| The script names a source, and the directory keeps no `sprintshow.toml` | Before anything starts. It names the directory, which is where sprintshow reads the file, and says that `--config` names a file elsewhere. |
| The script names a source, and `--config` names no file sprintshow can read | Before anything starts. It names the path and why sprintshow cannot read it, such as that nothing is there or that it is a directory. |
| The file does not parse, or breaks one of its rules | Before anything starts, with the file's line and the rule. |
| The script names a source the file does not list | Before anything starts, and it lists the sources the file has. |
| The script's surface is not its source's | Before anything starts, naming both. |
| The script's `**Source:**` line names more than one source, or anything but a source's name | Before anything starts, since the script does not parse. The message gives the line, and says that a script names one source. |
| Something already answers on the port a page source's `serve` or `serve-dir` is to use | Before its command runs or its server starts. It names the source and the port, and says that an app already running is named with `base-url`. |
| A page script names no source, and no option names its app | As today's `no server` (ensureServer in src/server.ts), and the message also says how to name a source. |
| An iOS app script names no source, and no option names its app | As today's `no app` (ensureIosApp in src/server.ts), whose remedies are an iOS app's, and the message also says how to name a source. |
| A `serve` command exits other than 0, or does not come up in its time | Once it fails, and once sprintshow has ended what the command started, as at a run's end. It names the command, what sprintshow waited for, and the command's last lines of output. On a port sprintshow picked, it also says that the command binds the port in `PORT`. |
| A `base-url-command` exits other than 0, prints no address on its last line, or runs past its time | Once it fails, and once sprintshow has ended what the command started, with what the command printed. |
| A `shell-wrapper` command ends, or its shell shows no prompt in its time | Once it fails, and once sprintshow has ended the shell's session, with what the terminal showed. |

A step whose proof fails still saves the outputs and exits 3, as today. A run that cannot
end a process it started keeps its outputs too, names the process after its closing lines,
and exits 4. A run that fails, and cannot end a process either, reports its own error first
and exits 1 (Ending what a run started, below). For a script that names a source,
`sprintshow lint` reports each case that the script and the file decide before anything
starts, so a script is caught before a capture. A script that names no source lints as it
does today.

## A demo of more than one source

A capture script names one source, and its take shows that source alone. No step says
which source it acts on, and no capture moves between sources. A demo of more than one
source is one showcase request, as the showcase design defines it
(specs/ss-tyfkj/design.md, pull request 54). The request names a capture of each source,
each made by a run of one script, beside the other evidence it shows, such as the pictures
a repository keeps and the runs of its validation tools, and it shows them one after
another. A script never names pictures or runs, which are evidence a request names (How
the file grows, below). None of this changes what a caller of a capture types or reads: a
capture is still `sprintshow run <script>`, and `sprintshow sources` lists every source
the same way. The file says what a source is, not one running copy of it, so two runs can
each bring up one source, such as at two commits for a before and after.

## The word: source

What the file lists is not always an app, because the pictures a repository keeps and the
runs of its validation tools can be sources too, which a showcase request names (How the
file grows, below). The words on the record, and those sprintshow already uses:

- **source** is the word capture tools use for this. In OBS Studio, each thing a recording
  captures from is a source, a window or a display as much as an image or a slideshow. A
  newcomer can read it as source code, and the keys beside it in the file, `surface` and
  `serve`, say otherwise.
- **capture path** reads, in sprintshow, as where a capture is saved. A path is where a
  file is, and a run takes `-o`, `--screenshots` and its `.captures/` working directory.
- **app** is the epic's word, and the pictures a repository keeps are not an app.
- **surface** is taken. It is the kind of thing a script drives, a page, a terminal or an
  iOS app, and each source has one.
- **target** is a make target's word, and the file's commands can name make targets.

So "source" names what the file lists everywhere: the file's `[source.<name>]` tables, the
`sprintshow sources` command, a script's `**Source:**` line, the messages and the README.

## The file, as the README documents it

The README's section below is the file's whole contract, as a person who writes one reads
it. The build adds it after "Run a demo", each part with the piece that builds it (The
build, below). The sections after it give the reasons.

---

### Tell sprintshow what your repository offers

A repository that makes demos with sprintshow keeps a file named `sprintshow.toml` in the
directory sprintshow runs in, usually the repository's root. Each source the file lists is
something a demo can show, such as a website, a command line or an iOS app, under a name.
A demo script names the source it shows, and a run brings that source up as the file says,
so the run names nothing but the script and where to save:

```bash
sprintshow sources                # what this repository offers, as JSON
sprintshow run demos/board.md     # the board demo, on the source it names
```

A command run in another directory, such as a subdirectory, names the file with
`--config`. sprintshow looks in no parent directory, and the paths you pass a command
stay relative to where you run it:

```bash
cd src && sprintshow run ../demos/board.md --config ../sprintshow.toml
```

```toml
# The website, from this checkout. Its dev server answers on port 5173.
[source.web]
surface = "page"
serve = "npm run dev"
port = 5173

# The same website, as deployed to staging. A make target prints where it is.
[source.web-staging]
surface = "page"
base-url-command = "make staging-url"

# The command line. A script of the repository's gives its demos' shell a
# directory and an environment of its own.
[source.cli]
surface = "terminal"
shell-wrapper = "scripts/demo-shell"

# The iOS app, which a script builds and brings up on a simulator.
[source.ios]
surface = "ios"
serve = "node scripts/ios-serve.mjs"
```

A script names its source in its header, beside the line that says its surface:

```markdown
# Demo: Adding a task

**Source:** web
**Start:** `/board`
```

Each source is a table, `[source.<name>]`, whose name is letters, digits, `-` and `_`. Its
keys:

| Key | What it says |
|---|---|
| `surface` | `page`, `terminal` or `ios`: the surface a script that shows this source drives (see [Ask which surface a script drives](#ask-which-surface-a-script-drives)). Every source names one. |
| `serve` | A command that brings the app up, as `--serve` takes it. A page source's always starts its own app, where `--serve` uses a server already answering on its port (below). |
| `port` | The port a page's `serve` command binds, or the port sprintshow's server for a `serve-dir` listens on, as `--port` names it. Without it, sprintshow picks a free port for each run. |
| `serve-dir` | A directory of static files that sprintshow serves itself, as `--serve-dir` takes it. |
| `base-url` | Where the app already runs, as `--base-url` takes it. |
| `base-url-command` | A command that prints where the app already runs. |
| `shell-wrapper` | A terminal's: the command its shell starts under, which sprintshow appends its shell to. |
| `cwd` | Where the source's commands run and a terminal's shell starts. By default, the file's directory. |

A page source names one of `serve`, `serve-dir`, `base-url` and `base-url-command`, and
takes `port` only with `serve` or `serve-dir`. An iOS source names one of `serve`,
`base-url` and `base-url-command`, and takes no `port`. A terminal source names none of
them, and only a terminal source takes `shell-wrapper`. Paths in the file are relative to
its directory, whichever directory the command runs in. sprintshow refuses a file that
breaks any of this, or that holds a key or a value it does not know, and says which.

sprintshow runs each command with `sh -c`, in the source's `cwd`:

- A page's `serve` brings the app up on its port and keeps running until the run ends.
  The command gets the port as `PORT` in its environment: the source's `port`, or a free
  port sprintshow picks for each run when the source names none, so that two runs never
  share an app. Without `port`, the command binds `$PORT`, as in
  `serve = "npm run dev -- --port $PORT"`, and the run's address is
  `http://localhost:<port>` either way. sprintshow refuses to run the command when
  something already answers on the port, so a run shows only the app its own command
  started, and an app already running is named with `base-url`. The app is up once a GET
  of `/` there answers with a 2xx status, within 30 seconds.
- An iOS app's `serve` brings the app up, prints its simulator URL, and keeps running
  until the run ends. It is up once it prints the URL, within ten minutes. The simulator
  runs the app apart from the command, so once the command gets SIGTERM, it ends the app
  and what it made for it, such as its device, before it exits (see
  [iOS app demos](#ios-app-demos)).
- `base-url-command` prints the app's address on the last line of its standard output,
  once the app answers there, and exits 0, within ten minutes. It suits an address that
  changes, such as a preview deployed for each change, and one only the repository knows
  how to find, such as staging's. It gets sprintshow's environment less the keys
  sprintshow holds.
- `shell-wrapper` runs the command line sprintshow appends to it, each argument as it is
  given, and that line starts `bash` with sprintshow's prompt. It can give the shell a
  directory and an environment of its own, such as `env -i PATH="$PATH" HOME=/tmp/demo`,
  or start it in a container, and sprintshow's prompt reaches the shell whatever
  environment it gives. `bash` and `env` must be on the `PATH` it gives. The shell's first
  prompt shows within ten minutes. When the capture is done, sprintshow hangs up the
  terminal and ends the command's processes, and the command ends anything else it
  started, such as a container.

Each command runs in a process group of its own, which every process it starts joins
unless it leaves it. A page's `serve` keeps its app in that group, since sprintshow cannot
stop an app the command starts apart from it, such as a container started with
`docker run -d`. An iOS app runs on its simulator, outside the group, and its `serve` ends
it, as above. When the run ends, or once a command fails, sprintshow sends SIGTERM to the
command's group, and SIGKILL to what is left of it a minute later. A terminal's shell and
every program it runs get a hang-up instead, and SIGKILL two seconds later. A process still
there 30 seconds after SIGKILL is one sprintshow could not end: the run names it, keeps
what it captured, and exits 4. sprintshow stops nothing it did not start, such as an app at
a `base-url` or at the address a `base-url-command` prints.

A run's options still name an app themselves, and win over the file. Given `--base-url`,
`--serve` or `--serve-dir`, or `--cwd` for a terminal script, a run reads no file and goes
as it does today, and its log says which option replaced the script's source. Otherwise
`--cwd` and `--port` take the place of the source's `cwd` and `port`, as the log says, and
a port `--port` names is refused when something already answers on it, as the source's own
would be. `--serve` chooses its app as it does today: it waits on port 5173 unless
`--port` names another, and uses a server already answering there. A command it starts
ends as a source's does. `--config` says which file a run reads, and changes nothing for a
run that reads none.

---

## Why the file has this shape

### Where it is, and what it is

- **`sprintshow.toml`, in the directory sprintshow runs in, or the file `--config`
  names.** sprintshow looks in no parent directory. Playwright Test finds
  `playwright.config.ts` the same way, in the directory it runs in unless `--config`
  names another, and Vite, Cypress, Lighthouse CI and Node's configuration file each take
  a path too. A caller in the repository's root names nothing, and one that runs
  elsewhere, as an agent can, names the file. The paths the file holds, a source's
  default `cwd` among them, are relative to the file's directory, so a file reads the same
  however it is named. The paths a caller passes, such as its script's, are relative to
  the directory it runs in, as they are today.
- **TOML.** A person writes the file and keeps notes in it, which JSON has no comments
  for. The file's values are shell commands, which a TOML literal string holds as
  written, as in `shell-wrapper = 'env -i PATH="$PATH" HOME=/tmp/demo'`, and its shape is
  flat named tables, one `[source.<name>]` for each source. JSON with comments, the format
  most npm tools with a static file use, keeps notes too, but escapes each quote in a
  command and nests each source in an object. Node reads neither format itself. A data
  file runs nothing when it is read, so reading it goes the same way every time.
  Playwright's configuration is a module that can work a base URL out as it loads, and
  this file cannot, so an address only a command knows comes from `base-url-command`. The
  parser is smol-toml, which has no dependencies of its own and is BSD-3-Clause licensed.
- **A visible name.** Not `.sprintshow.toml`, so a person who opens the repository sees it.

### A source is a run's options under a name

The keys that a run's options already name keep the options' names: `serve`, `port`,
`serve-dir`, `base-url` and `cwd`. A source is what a caller passes today, written once
under a name, and a reader who knows the options knows most of the file. Each key means
what its option means, but for one difference. A page source's `serve` always starts its
own app, on a free port unless `port` names one, while `--serve` waits on port 5173 unless
`--port` names another and uses a server already answering there. `--serve` keeps that,
since every option keeps what it gets today, and no caller's run depends on the key yet.
The new keys each meet a need no option meets:

- `surface`, because `sprintshow sources` answers with each source's surface, and one
  `serve` command can bring up a page or an iOS app.
- `base-url-command`, for an address only the repository can find, such as staging behind
  a make target.
- `shell-wrapper`, for a terminal demo whose shell starts under a command of the
  repository's. A key named `shell` names the shell program itself in other tools, such
  as GitHub Actions' `shell`, Make's `SHELL` and npm's `script-shell`, so `shell = "zsh"`
  would read as right and fail, since sprintshow appends its own bash to the command.

Playwright's `webServer` does a page's part of the job with other names: `command` where a
source says `serve`, and `url` or `port` for where the app answers. It has keys this design
leaves out: `timeout`, `reuseExistingServer`, `gracefulShutdown`, `env`, and `wait`, a
pattern in the command's output that says it is up, as an iOS app's printed URL does. A
page source's `serve` always starts its own app, as `webServer` does with
`reuseExistingServer` off, when it throws "if an existing process is listening on the
`port` or `url`". So two runs of one source, in two checkouts on one host, never record
the same app: the second is refused before its command runs, and names the first's app
with `base-url` if that is the app it means to show. Otherwise a page's command gets 30
seconds to come up, and is ended as every command a run starts is (Ending what a run
started, below). Playwright sends SIGKILL to the command's process group at once unless
`gracefulShutdown` names a signal to send first and how long to wait for it, and this
design always sends SIGTERM and waits. A key for `timeout`, `gracefulShutdown`, `env` or
`wait` is added when a repository needs one. No key reuses a server already running, since
an app already running is a source's `base-url`.

### The kinds of command

Each kind is a job a run needs done: bringing an app up (`serve`), finding where one
already runs (`base-url-command`), and starting a terminal's shell (`shell-wrapper`). Each
is a contract a repository has to meet, so there are no more of them than these jobs.

| Command | What it must do | What sprintshow waits for, and how long | Its environment | How it ends |
|---|---|---|---|---|
| A page's `serve` | Bring the app up on the port in `PORT`, the source's `port` or a free one, and keep running, with the app in its process group. | A 2xx answer to a GET of `/` on the port, 30 seconds, as for `--serve`. Before the command runs, sprintshow refuses a port that already answers. | sprintshow's, as for `--serve`, with `PORT` set to the port. | When the run ends, SIGTERM to its process group, and SIGKILL to what is left of it after a minute (below). |
| An iOS app's `serve` | Bring the app up, print its simulator URL on a line of its standard output, and keep running. Once it gets SIGTERM, end the app, which the simulator runs outside the command's process group, and what it made for it, such as its device, and then exit. | The URL, ten minutes, as for `--serve`. | sprintshow's less the keys sprintshow holds, as for `--serve`. | As a page's `serve`. The app on the simulator is the command's to end. |
| `base-url-command` | Print the app's address on the last line of its standard output, once the app answers there, and exit 0. | Its exit, ten minutes. | sprintshow's less the keys sprintshow holds. | It exits. Its process group is ended as a `serve`'s is, at the run's end, or once the command fails or runs past its time. |
| `shell-wrapper` | Run the command line appended to it, each argument as it is given, attached to the terminal. | The shell's first prompt, ten minutes. | The shell's today (shellEnv in src/terminal.ts): sprintshow's, less the keys only sprintshow uses and the variables that describe another terminal or would change the prompt. | sprintshow hangs up the terminal, and sends SIGKILL to what is left of its session two seconds later, as it ends a shell today. The command ends what it started outside the session. |

A page's `serve` decides two things by whether something answers, and the build decides
each this way:

- **Whether the port is taken.** Before the command runs, the port answers when a
  connection to it at 127.0.0.1 or at ::1 is not refused, as portAnswers in
  src/appium.ts decides for 127.0.0.1 alone today. The run loads `localhost`, which can
  name either address, and a server that binds `localhost` can listen on ::1 alone, so
  both are checked. An address the host does not have answers nothing. A free port is one
  the system assigns on the loopback interface that answers at neither address.
- **Whether the app is up.** Once the command runs, the app is up when a GET of `/` at
  `http://localhost:<port>` answers with a 2xx status, after any redirect, as serverUp in
  src/server.ts decides for `--serve` today. An app whose `/` answers with another
  status, such as a sign-in page's 401, does not come up, as under `--serve` today, and
  the run fails after 30 seconds, saying what it waited for.

A wait is there so that a run that cannot go on fails on its own, with no person present.
A command that finds an address or starts a shell can build or wait on what it reaches,
such as a preview still being deployed or a container image being pulled. That is the
work an iOS app's start command does in its ten minutes, so each gets that time. Past it,
the run ends the command as below, saves nothing, and says what it waited for. Too short
a wait fails a repository whose command is slow but works, and says so. Too long a wait
holds a run that long before it fails.

The address is the last line because tools print other lines first: `npm run` before
npm 12 prints the script it runs, and make prints each recipe line it does not silence.
The line is the address alone, an `http://` or `https://` URL for a page and a simulator
URL for an iOS app, so that sprintshow takes no other URL from it.

### Ending what a run started

Before a run ends, it ends what it started and waits until it has exited, and it says so
when it cannot. What a run starts is each command it runs, and a terminal's shell with
every program the shell runs. A command, which is a page's or an iOS app's `serve`,
`--serve` included, or a `base-url-command`, runs in a process group of its own, which
every process it starts joins. A terminal's shell leads a session of its own while it
runs, with a process group for each of its jobs. A process that leaves its group or its
session, as a daemon does, has left what sprintshow can find. An iOS app is never in its
command's group, because the simulator starts it apart from the command, so the command
ends it, and what it made for it, such as its device, once it gets SIGTERM, as
`examples/sample-ios/serve.mjs` does. A run waits for that command's group, as for any
command, and leaves the app and the device to the command, as under `--serve` today. A run
signals no app it did not start: one at a `base-url`, the address a `base-url-command`
printed, a server `--serve` found already answering, or one on a port a source's `serve`
refused.

A run ends a command's process group once it is done with it: at the run's end, after the
capture has saved its outputs or failed, or once the command fails, before the run reports
the failure.

1. It sends SIGTERM to the group.
2. It waits until the group holds no process, for up to a minute.
3. It sends SIGKILL to what is left of the group.
4. It waits up to 30 seconds more for SIGKILL to end it.
5. If the group still holds a process, the stop fails, naming the command, its source and
   the group.

A terminal's session ends the same way, with a hang-up, SIGHUP, to each of its groups in
place of SIGTERM, and two seconds in place of the minute, as it ends today. A group has
ended when a signal 0 to it finds no process, as an iOS app's stop decides today
(groupAlive in src/server.ts). A process the run may not signal is one it cannot end, so it
counts as left.

Each wait is today's, and keeps its purpose:

- **The minute** is how long an iOS app's start command has to exit once told to stop
  (IOS_STOP_TIMEOUT_MS in src/server.ts), because its stop can delete the simulator device
  it made. SIGKILL is for a command that will not exit, and only the time it has taken
  tells that from a command still ending what it started, so the wait is set by the
  slowest stop a command makes. A page's command has the same minute. The wait ends once
  the group is empty, so a command that exits on SIGTERM costs a run nothing, and one that
  ignores SIGTERM holds the run's end for the minute, after the outputs are saved. A
  shorter wait would kill a command still ending what it started, such as a device it is
  deleting, and leave that behind outside the group, where the run cannot reach it.
- **The 30 seconds** is how long a terminal's session has today for SIGKILL to end it
  (KILL_WAIT_MS in src/terminal.ts). SIGKILL ends a process at once unless the kernel holds
  it, so a group still there after that is named rather than waited on. A shorter wait
  would name a group that a loaded host was about to end, and the run would exit 4 for a
  process that ended a moment later.

When a stop fails, the run says so and claims no success:

- A capture that saved its outputs keeps them, prints each group it could not end after
  its closing lines, and exits 4, whether or not a step's proof failed, since the closing
  lines still say how many steps failed theirs. Each driver of the library, `runDemo`,
  `runScreenshot` and the captures under them, gives the same in its result's
  `leftRunning`, as it counts failed proofs in `failures`.
- A run that fails keeps its own error as the error it reports, and exits 1, as today. The
  error's message goes on to name what the run could not end.
- `ServerHandle.stop()`, which a caller of `ensureServer` or `ensureIosApp` calls, and the
  `close()` of a terminal's surface, which `openSurface` opens, reject with the same
  message.

Today's code does part of this, and the build closes each gap:

- A page's `--serve` sends SIGTERM to its group and returns, at a run's end and when its
  command does not come up (stopChild in src/server.ts). It takes the stop above.
- An iOS app's `--serve` sends SIGKILL after its minute and returns at once, and its log
  says that what was left was killed (stopGroup). It waits the 30 seconds, and fails when a
  process is left.
- A terminal's session reads a group it may not signal as ended (groupRuns in
  src/terminal.ts), and names a group SIGKILL left only in its log, so the run's exit code
  does not say so. It takes the reading and the failure above.
- A run's ends sit in `finally` blocks, in runDemo and runScreenshot (src/run.ts) and
  where each capture closes its surface, so a stop that throws would replace the capture's
  error, and no result has a place for a process left. The run keeps its error, and the
  result names what is left.

The tools sprintshow runs for its own work, such as Appium's server for an iOS app or its
own server for a `serve-dir`, are not commands a repository names, and end as they do
today.

### Reaching an app more than one way

Each way of reaching an app is a source of its own: `web` from the checkout, `web-staging`
as deployed, `web-preview` at the preview a change deploys. A script names the one it
shows, so the run is set by the script and the file alone. `sprintshow sources` lists them
side by side, and their names say they are one app. A preview's address differs for each
change, so its source names a `base-url-command` that works the address out from the
checkout it runs in, such as from its branch. The command is the repository's, and
sprintshow runs it the same way every time.

A source's address passes Vercel's Deployment Protection as a `--base-url` does
(README, "An app behind Vercel's sign-in").

The other course, one source with named ways and a run option that picks one, is in the
opening table. Nothing needs it now. Adding it later adds a key and an option, and changes
no file or run that exists.

### A terminal demo's shell

The `shell-wrapper` command wraps the shell, as `env`, `docker run -it <image>` and
`nix develop --command` wrap a command: each runs the command line it is given, each
argument as it is given, attached to the terminal. `ssh <host>` does not, because it joins
the arguments into one line that the remote shell splits again. sprintshow runs this in
the terminal, where `<settings>` are the settings it gives every shell (shellEnv in
src/terminal.ts), such as its marked prompt, no history file, no inputrc and the
terminal's type:

```sh
sh -c '<shell-wrapper> "$@"' sprintshow env <settings> bash --noprofile --norc
```

`sh` takes the first argument after its script, `sprintshow`, as its own name, `$0`, so
`"$@"` is the shell's command line from `env` on, each argument as it is given. Without
that name, `sh` would take `env` as `$0`, and the command would get a setting where its
command line starts. So the settings reach bash whatever environment the command gives it,
`env -i` included. The record ss-fou6i.1.1 writes holds the shell's command without its
environment, so it leaves out `env` and the settings, which are the shell's environment
passed as arguments, and its `shell` field is
`["sh", "-c", "<shell-wrapper> \"$@\"", "sprintshow", "bash", "--noprofile", "--norc"]`.
A terminal source that names no `shell-wrapper` starts bash as a terminal script does
today, and its record is today's, `["bash", "--noprofile", "--norc"]`.

`examples/sample-cli` gets such a command, which the sample's source names: it starts the
shell in the sample's directory with an environment of its own, so a demo of the sample
shows neither the caller's directory nor the keys in the caller's environment.

### Today's options beside the file

| Option | Today | Given with a script that names a source |
|---|---|---|
| `--base-url` | The app already running there. | The same, and the file is not read. |
| `--serve` | The command that brings the app up, waited on at port 5173 unless `--port` names another. A server already answering there is used as it is. | The same, and the file is not read. |
| `--serve-dir` | A directory sprintshow serves. | The same, and the file is not read. |
| `--port` | The port `--serve`'s command binds, the port `--serve-dir`'s server listens on, or one for each of an iOS app run's servers. | The same, for what the source starts, in place of the source's `port` and under the source's rule: a page source's command gets it as `PORT`, and is refused when something already answers on it. Refused for a terminal source, as it is for a terminal script today. |
| `--cwd` | Where `--serve` runs and a terminal's shell starts. | For a page or an iOS app, where the source's commands run, in place of the source's `cwd`. For a terminal, where its shell starts as today, and the file is not read. |

The options win so that a caller that passes them gets the app it gets today, whatever the
repository's file and scripts say, as the Story requires. A command an option starts ends
as a source's does (Ending what a run started), so a caller of `--serve` whose command
exits on SIGTERM sees its run end as before, and one whose command ignores SIGTERM sees it
killed a minute later instead of left running. A caller moves to the file by passing fewer
options, in its own time. The file is not a sandbox, so a caller can still point a run
anywhere. Today a terminal script's run is placed by `--cwd` alone, where its
shell starts, so `--cwd` keeps that run as it is, with no `shell-wrapper`, as `--serve`
keeps a page's. For a page or an iOS app, `--cwd` names no app by itself, so it sets where
the source's commands run. Wherever an option replaces a script's source, or one of the
source's keys, the run's log names the source and the option, so the script's
`**Source:**` line is never the only account of what a capture shows.

`--config` is not one of today's options: it names the file a run reads, when the run
reads one. Beside an option that names the app, or for a script that names no source, a
run reads no file, so `--config` changes nothing and its path is not checked, and the log
line for an option that replaces the script's source says that the file is not read. A
caller that always passes `--config`, such as one that runs from any directory, can pass
an app option on the same run and get what that option gives today.

`--serve-dir` names no command: sprintshow's own server serves the directory. The file
keeps it as the `serve-dir` key, for a static app with no server of its own, such as
sprintshow's sample app.

### How the file grows

- A key on a source, for something a command can do or a run needs to know, such as
  whether `serve` can bring the app up at another commit, which comparisons need. An
  older sprintshow refuses the key and names it, so a repository that uses it updates the
  sprintshow it pins in its own dependencies.
- A class of entry, such as the pictures a repository keeps or the runs of its validation
  tools, is a source with a surface of its own and the keys it needs. `sprintshow sources`
  lists it, and a showcase request names it, by its name and an id such as a picture's
  path, as the showcase design proposes (specs/ss-tyfkj/design.md). No script names one,
  since a script names the source it drives.
- A kind of command is a key whose contract the README states beside the others.

Nothing in this work writes the file. A tool that writes it, by discovery or with an
agent, writes what a person would, and sprintshow reads it the same way.

## What changes beside the README's new section

- **docs/architecture.md** changes in this pull request to the architecture as designed:
  the repository's file in Context, a Sources domain that reads it, App origin and Terminal
  session taking what a source names, `sprintshow sources` among the verticals, one reading
  of the file as a cross-cutting rule, a source's free port among what a capture keeps its
  own, a capture waiting until what it started has exited and naming what it cannot end,
  the decisions on how an app is named and what sprintshow reads, and Debt entries for the
  file and that wait not being built.
- **docs/product-goals.md** stays true as it stands. Its goal "sprintshow is told where to
  go" is what this builds.
- **The README's other sections**, each edited by the piece that changes what it says: the
  opening paragraph that says sprintshow reads no setup file yet, the quick start, whose
  sample runs name only the script, "Run a demo", "Ask which surface a script drives",
  "Terminal demos", "iOS app demos", "Exit codes", "Demo-script format" and "As a
  library". The help text gains `sprintshow sources`, `**Source:**` and the exit code 4.
- **The library** exports what the commands use, as it does for each command: reading the
  file, and a source's type. `runDemo` and `runScreenshot` bring up the script's source as
  the commands do, reading the working directory's `sprintshow.toml`, or the file a caller
  names, as `--config` does. Their results, and those of the captures under them, name what
  a run could not end in `leftRunning`.

## The build

ss-fou6i.1.4 builds this design on `integration/ss-fou6i.1.2`, in the beads below, which
it files, each waiting on the one before, because each changes files the next one changes
too. Each adds to the README what it builds, from the section above.

1. **Ending what a run started.** One stop ends each command a run starts, and a
   terminal's session takes its reading and its failure, as "Ending what a run started"
   says, closing each gap it names: a page's `--serve` and an iOS app's take the stop at a
   run's end and when their command fails. A run keeps its own error when a stop also
   fails. `ServerHandle.stop()` and a terminal surface's `close()` reject naming what they
   could not end, each driver's result names it in `leftRunning`, and `run` and
   `screenshot` print it after their closing lines and exit 4. The library takes a shorter
   minute and 30 seconds for the tests, as `stopTimeout` shortens an iOS app's minute
   today. The README's "Run a demo", "Terminal demos", "iOS app demos" and "Exit codes",
   and the help text, say how a run ends what it started. This piece reads no file, so it
   lands the tests under "A run ends what it started" below with today's options, and
   piece 3 adds their cases for a source's commands. The pieces after it end what they
   start with its stop. The Debt entry in docs/architecture.md for that wait goes.
2. **The file and what reads it.** A Sources part reads `sprintshow.toml` with smol-toml
   and holds it to every rule above, the working directory's or the one `--config` names.
   `sprintshow sources` prints it. The parser reads `**Source:**` into the script's source
   and refuses a line that names anything but one source's name, `sprintshow surface`
   prints it as `source`, and `sprintshow lint` checks the name and the surface against
   the file. `sources` and `lint` take `--config`, and fail as "What
   the repository offers" and the failure table say when it names no file they can read. A
   run of a script that names a source, with no option that names its app, refuses it and
   says that sources are not run yet, until the next piece lands.
3. **A run brings up its script's source.** `run` and `screenshot` take `--config`, and
   they and the library's drivers take a script's source when no option names its app:
   `serve`, `serve-dir`, `base-url` and `base-url-command` for a page and an iOS app, and
   `cwd` and `shell-wrapper` for a terminal, with the options winning as the table above
   says, and the log naming the source and each option that replaces it or one of its
   keys. A page source's `serve` gets its port as `PORT`, the source's `port` or a free
   one sprintshow picks when the source names none, and checks it before its command runs,
   refusing one that already answers, by the criteria in "The kinds of command". A
   `serve-dir` source's `port` is taken as `--serve-dir` takes `--port`. A page's `serve`
   keeps its command's last lines of output, as an iOS app's does, and fails the run once
   the command exits other than 0, so that its failure says why. `--serve` does the same,
   since the two are one path, and keeps its port, 5173 unless `--port` names another, its
   use of a server already answering there, and an environment with no `PORT` set.
   `--port` beside a page source takes the place of its `port`, under the source's rule. A
   command that exits 0 before its port answers, such as one that starts the app in the
   background, is waited on as today, so a caller of `--serve` keeps what it gets. A
   source's `serve` and a `base-url-command` end through the stop piece 1 builds, a
   `base-url-command`'s group at the run's end, or once the command fails or runs past its
   time. A terminal source's `shell-wrapper` starts the shell as "A terminal demo's shell"
   says. Each case in "When something is missing or fails" gets the message it lists. This
   piece first merges main in, which carries ss-fou6i.1.1 (pull request 47), so that the
   terminal record's `shell` field shows the wrapper as "What comes back" says.
4. **The samples and the closure checks.** sprintshow's own repository keeps a
   `sprintshow.toml` that names its samples as sources, `sample-app`, `sample-cli` and
   `sample-ios`, and each script in `demos/` names its source, so
   `sprintshow run demos/sample.md` runs from a checkout. The package ships the file with
   the samples, so they need nothing it does not ship. `examples/sample-cli` gets its
   `shell-wrapper` command. The quick start and "Run a demo" show the short runs. The
   other tests below land, and the Debt entry for the file in docs/architecture.md goes.
   `sprintshow samples` (ss-brdq6, pull request 42), which piece 3's merge brings from
   main, copies the file with the samples it copies into a user's directory, and refuses
   a directory that already keeps one, as it refuses one that holds `demos/` or
   `examples/`, so the quick start's short runs work there too.

Pull requests on main edit rows of docs/architecture.md that this design edits, in the
Context table, the Domains table, the product verticals and Debt: ss-fou6i.1.1 (pull
request 47), ss-brdq6 (pull request 42) and the showcase design, ss-tyfkj (pull request
54). Piece 3, which merges main in, resolves each such row to say what both sides say.

### Tests that hold the build to the closure checks

- **Closure check 1.** In sprintshow's checkout, `sprintshow sources` lists `sample-app`
  as a page, `sample-cli` as a terminal and `sample-ios` as an iOS app. For the page source
  and the terminal source, every kind of capture of a script that names it, given only the
  script and where to save, brings the source up as the file says and saves its outputs:
  the walkthrough, the proof video, a run's screenshots with a video and without one, and
  `sprintshow screenshot`. The iOS source is captured the same way where the iOS tests
  run, and the device its command made is gone once the run ends, as under `--serve`
  today.
- **A file named from elsewhere.** In a subdirectory of sprintshow's checkout,
  `sprintshow sources --config ../sprintshow.toml` lists the samples' sources, and a run
  given `--config` and a script and output relative to the subdirectory captures its
  source, whose commands run in the file's directory.
- **Written from the README alone.** Once the README's section is written, a session given
  only the README and the samples writes `sprintshow.toml` for them. Piece 4 commits what
  that session wrote under `specs/` in a directory named for its own bead, so the effort's
  pull request into main shows it beside the file the build keeps, and the README is
  changed until the two say the same.
- **Closure check 2.** A test script that names `sample-cli`, and whose step prints the
  environment and the working directory, runs as every kind of capture with only the
  script and where to save. Its screen shows the directory and a variable the
  `shell-wrapper` command gave, and not the test's own directory or a variable the test
  set in sprintshow's environment. Its terminal record's `shell` field shows the wrapper
  and none of the settings sprintshow gives the shell.
- **A source starts its own app.** With a server already answering on a page source's
  `port`, a run of a script that names the source refuses before its command runs: a
  `serve` command that writes a file when it starts has written none.
- **Two runs of one source.** In two copies of a repository whose page source names no
  `port` and binds `$PORT`, each serving a page of its own, a run of the same script
  starts in each before the other ends, and each records its own page.
- **Every case and every option.** Each case in "When something is missing or fails" and
  each row of "Today's options beside the file" has a test, which checks the log line that
  names the source and the option for a script that names a source. `--serve` is tested
  with a server already answering on its port, which it uses as today, and `--port` beside
  a page source with a port that answers, which is refused. `--config` naming a path with
  nothing there is tested beside `--base-url`, where the run goes as `--base-url` gives,
  and with a script that names a source, which it fails. A `base-url-command` is tested
  with a command that prints a local server's address, and the commands the tests name are
  real commands that a test runs.
- **A run ends what it started.** These tests shorten the minute and the 30 seconds
  through the library, and each checks the command's process group with a signal 0 once
  the run is over:
  - A page's or an iOS app's `--serve` whose command exits on SIGTERM leaves no process
    in its group, and the run ends well inside the minute. So does a terminal's session.
  - A command that ignores SIGTERM, such as one that runs `trap '' TERM` first, is killed
    once the minute has passed: the run exits as its capture did, its log says that what
    was left was killed, and no process is left. A terminal program that ignores SIGHUP is
    killed after its two seconds, as today.
  - After a capture that fails, and after a command that fails to come up, the command's
    group, with a process it left in the background, is ended before the run reports its
    error.
  - A group SIGKILL leaves a process in: the command's process leaves the group and keeps
    a child of its own in it, exited and never reaped, which a signal 0 to the group still
    finds until that parent ends (on macOS it answers EPERM). A capture keeps its outputs,
    names the group after its closing lines, and exits 4, whether or not a step's proof
    failed. A run that fails reports its own error and then the group, and exits 1. A
    terminal's session is tested the same way. Each test then ends the process that left
    the group.
  - An app the run did not start: a server already answering, which `--serve` uses, one
    at `--base-url` and one at a source's `base-url`, the address a `base-url-command`
    prints, and a server on the port a source's `serve` refuses each still answers after
    the run.

## Designs weighed against this one

Beyond the calls in the opening table:

- **A run option that names the source**, such as `--source web`. The caller would say
  something on every run, and a script would not say what it shows.
- **A source chosen for a script that names none**, when the file has one source of the
  script's surface. sprintshow would work out what to run, and adding a second source
  would change what an old script runs.
- **The file found beside the script, or in each parent directory.** Both are searches,
  and the second finds a different file from different directories.
- **`sprintshow sources` as text for a person, with `--json` for a caller.** Two forms to
  keep true, where `sprintshow surface` prints JSON alone and a person reads it.
- **`kind` in place of `surface`.** A second word for the same values, page, terminal and
  iOS.
- **The file winning over the options.** A caller that passes options today would get
  something else once a repository's scripts name their sources.
- **`shell-wrapper` as a list of words that sprintshow runs without `sh`.** The file's
  commands would then be written two ways.
- **The first address anywhere in `base-url-command`'s output.** A banner the command
  prints first can hold another URL.
- **SIGKILL to a command's group at once, as Playwright does without
  `gracefulShutdown`.** A command that ends something outside its group once told to
  stop, such as the device an iOS app's command deletes, would leave it behind.
- **A shorter wait for a page's command than an iOS app's.** It would save time only for a
  command that ignores SIGTERM, since the wait ends once the group is empty, and it would
  kill a page's command that is still ending what it started.
