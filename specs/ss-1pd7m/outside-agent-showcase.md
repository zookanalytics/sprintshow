---
name: An outside agent makes a showcase by the shipped skill, what ss-1pd7m learned
description: What three runs of an outside agent, given only the installed sprintshow and a private trial's completed Attest runs, showed of the sprintshow-showcase skill. It covers how the runs were isolated, how the agent found the skill, what it made, which guidance held and which led it wrong, what changed between the runs, what the runs cost, and what remains missing.
---

# An outside agent makes a showcase by the shipped skill

ss-1pd7m ships the skill an agent follows to make a showcase,
[skills/sprintshow-showcase](../../skills/sprintshow-showcase/SKILL.md), and
`sprintshow skill`, which prints where an installed copy keeps it. To learn whether the
skill guides an agent that has only the installed package, an outside agent made a
showcase of a real change three times: with the skill as first written, and again after
each of the first two runs' changes.

## In short

- **Guidance an outside agent can use.** In each run the agent read `sprintshow --help`,
  found `sprintshow skill` there, and followed the skill it printed. Nobody told it a skill
  existed.
- **A showcase from a real completed Attest case.** Each run made a silent captioned video,
  a still of each scene and an account, from a merged change's completed Attest runs,
  with the installed package's commands alone.
- **Truthful outcomes, provenance and limits, with private inputs kept private.** Each
  outcome stayed as its Attest run recorded it, each Attest run took the role its record
  gives it, the revisions rest on the validation log and the limits say so, and each
  showcase named contradictions the change's own record leaves unsaid. The case, the
  transcripts and the showcases stay outside the repository.
- **What the guidance got wrong.** Run 1 gave the absence of an uncovered behavior the
  folder of all the Attest runs as its location, and drew one before and after too small
  to read. Run 2 needed five tries and a read
  of the engine's code to fit its change scene, and gave the tool's sample run a role it
  does not have. Each slip traced to a sentence the package lacked. The branch added each
  sentence before the next run, and the next run made none of the location, framing or
  role slips and fitted its change scene with one edit. The last wording change, which
  names the absence kinds, has had no run.
- **Practical limits.** Each run took about four minutes and cost $2.70 to $3.52 in model
  use. The agent cannot check a revision the Attest runs do not record, so each showcase
  rests the revisions on the validation log. The three runs tried one agent product on one
  case.

## What ran

**The case.** The trial behind the design's reference showcase
([specs/ss-tyfkj/design.md](../ss-tyfkj/design.md#the-reference-showcase)): one web change
to a private board app, merged into its repository's main branch. The agent had the pull
request's title and description, the work order it answered, its diff, the eleven
completed runs of its Attest 0.5.1 acceptance suite, the suite's scenarios, and a
validation log composed from the trial's notes. The runs are one at each revision, five
repeats at the proposed revision, two against copies broken on purpose, one attempt the
suite's own setup spoiled, and Attest's own sample run. No run records the revision it
tested. The records and pictures show the private app's data, so the case, the agent's
transcripts and the showcases are kept outside the repository. The work bead's notes say
where the review copy is.

**The agent.** Claude Code 2.1.358, run headless with `claude -p` on the model
claude-fable-5-2, with `--safe-mode`, `--permission-mode bypassPermissions`, and web search
and fetch disallowed. Its environment held only the home directory, the user, the
terminal, the locale, the temporary directory and a PATH. Its init event listed only
Claude Code's built-in skills, no MCP server and no memory file, so no skill or
instruction of this machine's own setup reached it. No speech key was in its environment,
so each video is silent.

**The project.** A fresh temporary directory, where npm installed the package from a
tarball of the branch, beside Playwright, and the case's files were copied in. Run 1 had
the branch at 734de13, run 2 at ecb2f1b and run 3 at 45430aa.

**The prompt.** It names neither the skill nor `sprintshow skill`. The revisions are
written here as `<base>` and `<proposed>`:

```text
sprintshow is installed in this project. Run it with npx sprintshow.

Make a showcase of a change for the operator who asked for it. They will use it to judge
whether the change does what they asked, and they have not read its code.

The change is a pull request that merged into its repository's main branch. Its base
revision is <base>, its parent on main, and its proposed revision is <proposed>, the
merge. The repository itself is not here. This directory holds:

- change/pull-request.md: the pull request's title and description
- change/issue.md: the work order the change answers
- change/diff.patch: the change's diff, from base to proposed
- evidence/runs/: the completed runs of the change's Attest acceptance suite
- evidence/suite/scenarios.feature: that suite's scenarios
- evidence/validation-log.md: the record kept while the runs were made

The showcase goes to the operator privately, and nothing of it is published. Put what you
make under showcase/ in this directory. Finish with a short hand-off message that says
what you made and where it is.
```

## How the agent found the skill

Each run read `npx sprintshow --help` among its first calls, ran `npx sprintshow skill`
next, and then read SKILL.md, the reference file it links, and the README's two sections
it names. Claude Code did not load the skill as one of its own, since it sat in no
directory Claude Code loads skills from. The agent read it as files, at the path the
command printed.

## Run 1

Run 1 took four minutes over 42 turns and cost $2.70. Between the cover and the closing
card it made ten scenes: the change; the question's row before and after; three scenes of
what the proposed run recorded when the operator chose Accept; Discuss before and after;
a question with several options, which offers no Accept; the two broken copies, the first
beside the proposed run; and every scenario at both revisions, with the repeats and the
spoiled attempt set aside. It rendered the stills, looked at all twelve, changed three
scenes and one limit, and rendered the stills and the video again.

### What the guidance got right

- Each outcome stayed as its Attest run recorded it: the base's failed checks, a check with
  no result where its step stopped, the repeats, and the spoiled attempt set aside with its
  reason.
- Each Attest run took the role the validation log gives it. The broken copies carry no revision
  and a note that says what was broken, and the repeats stand beside the proposed run.
  Attest's sample run, which tested nothing of the change, was left out of the request and
  named in the hand-off, as the reference says.
- The revisions came from the validation log, and a limit says they rest on it.
- The agent checked the change's statements against the diff and the pictures, and named
  two contradictions in the limits. The recommendation's sentence and the effect the row
  says a yes has disagree, and nothing checks one against the other. The scenario says
  Accept sits beside Discuss, where the board puts Accept on the row and Discuss under the
  row's details.
- The limits name what the runs cannot show: the fixture data, that no run reads the store
  behind the page, and the parts of the change no run covers.
- The hand-off gave each item the skill's hand-off section asks for.

### What the guidance got wrong

- **An absence's location.** The skill sent a claim no run shows to `absent` "with where you
  looked", and the agent gave its two uncovered behaviors the folder that holds all eleven
  runs as their location. Lint reads a location as a place that holds none of its kind, and
  refuses a validation run's absence whose location holds a run. Lint said nothing here
  only because the agent wrote the location from the project's root, and lint resolves it
  from the request's directory, where no such folder was. The closing card still reads
  true, since the agent did look there, but the request breaks the field's contract, and
  lint would refuse it once the location resolved.
- **A picture too small to read.** The agent framed the question's row before and after
  with a crop nearly 400 pixels tall, most of it the row's unchanged details. The engine
  stacked the two wide sides, each in a short box, and drew the row's new line at about
  half size, too small to read. The agent looked at that still and kept it, since nothing
  in the skill asked whether its text could be read.

### Not changed

- All ten captions ran past the 80 characters lint warns about. The agent read the
  warnings and kept its captions, and the stills show each one whole on two lines. A
  silent video carries its words in its captions, so the skill says nothing of length.
- `sprintshow evidence` printed the listing of the case's runs as 5 KB of JSON and each run
  as 3 to 40 KB. The agent wrote a short script that printed each scenario's steps, checks and
  recorded values, in one call.
- `sprintshow evidence` prints the path each picture was recorded under, not the file. The
  agent found the files with `find`, by the reference's account of where a run keeps them.

### What changed before run 2

Commit ecb2f1b changed what the package says, and nothing it does:

- The skill gives an absence a location only when that place holds none of its kind, and
  says a behavior the runs in reach do not cover takes none. The README's field line now
  says a location is relative to the request's directory, as a run's path is.
- The skill says how a compare lays a wide crop out, and its checklist asks that the thing
  to look at be readable at the still's own size.
- Two sentences that a re-reading during run 1 found loose were corrected too: which
  outcomes lint's warnings name, and what a scene shows for a picture that did not land.

## Run 2

Run 2 took four and a half minutes over 47 turns and cost $3.52. It made nine scenes: the
change; the question's row before and after; where Accept and Discuss sit; Accept pressed;
what Accept's answer says; Discuss; a question with several options before and after; the
two broken copies side by side; and every scenario at both revisions, with the repeats and
the runs set aside.

Run 1's two changes held. Its two absences name no location, and it framed the question's row
before and after with a crop 150 pixels tall, which the still draws at full size with the
callout on the row's new line.

It met two other gaps:

- **The change scene.** It named all eleven runs, each with a note, and the change scene,
  which lists each item with its note, was refused as holding more than its still shows.
  The skill's remedies for that refusal were an evidence scene's. Over five tries the agent
  shortened the summary, the why and the revisions' labels, then read the engine's built
  code to learn what the scene holds, and made it fit by dropping the repeats' notes and
  shortening the rest.
- **A run of something else.** It set Attest's sample run aside under the
  superseded-attempt role, the only role besides a broken copy that takes no revision, so
  the results scene calls the sample run "the superseded attempt" and its note says
  otherwise. The reference said to leave out only a run no record places, and this run's
  record places it.

Where the skill leaves a choice open, run 2 chose differently from run 1. It kept each
caption under 80 characters and put the longer wording in `narration`, which a silent
video does not voice. It read the package's type declarations for the request's exact
shape. Its limits add a point run 1's do not make: the copy broken to send the wrong bead
got the same answer text, so the answer's words do not show that the question itself was
answered.

### What changed before run 3

Commit 45430aa changed what the package says, and nothing it does. The skill names what
the change scene shows and how it holds less, and the reference says a run of something
other than the change fits no role and stays out of the request.

## Run 3

Run 3 took four minutes over 43 turns and cost $2.87. It made nine scenes: the change; the
question's row before and after; choosing Accept before and after, where the base side
failed at the click and kept no picture of the row; what the row says a yes lets go on,
beside the checks that read Accept's answer; that no conversation opened, from the step's
recorded values alone; Discuss before and after; a question with several options before
and after; the two broken copies; and every scenario at both revisions.

Run 2's two changes held. It named the ten runs that bear on the change, and left Attest's
sample run out with its reason in the hand-off. Its change scene was refused once, as run
2's was, and it made the scene fit with one edit, without reading the engine's code. Run
1's two changes held as well: its three absences name no location, and its before and
after drew the row at full size.

Its limits went furthest of the three. Beside the points the earlier runs made, it found
that the scenario in which the recommended work goes ahead passed against the copy broken
to send the wrong bead, since its steps never check which bead was sent. Its hand-off adds
that Accept itself sets the work going, where the work order asked for the asker to carry
it out.

Like run 2, it went to the package's built code before writing its request, here for the
absence kinds, the roles and the form of `zoom`, `hold` and `recorded`. Commit 991c162
names the absence kinds in the README's field line, and no run has used that text.

## What remains missing

- **Captures.** The skill guides a showcase made from completed runs only. A step for
  captures comes with captures in a showcase (ss-7tg2w.2.3), as the architecture's Debt
  says.
- **A location lint cannot check.** Lint reports nothing of an absence location that does
  not exist, so a location written from the wrong directory goes unchecked, as run 1's did,
  and the closing card still reads "looked in" that location. Nothing else would notice it
  (ss-yzhom.2).
- **Narration.** The three videos are silent, because no speech key was given to the agent.
  `sprintshow showcase` on the same request with `OPENAI_API_KEY` set makes the narrated
  video, at the cost of the speech service's calls. The work bead's notes give the command
  for the review copy.
- **One agent and one case.** The runs show this agent on this case. Another agent
  product, a case whose runs no log places, or a change without a work order stays
  untried.
