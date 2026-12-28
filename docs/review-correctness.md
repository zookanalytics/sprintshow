---
name: The correctness check on sprintshow
description: Use when you run the correctness check on a sprintshow change, when you want to know what that check will look for in your own change, or when you have a defect class particular to sprintshow to add to it.
---

# The correctness check on sprintshow

## A claim about what the city does

A line that a change adds to a README.md, wherever it sits, or to a file under `docs/` is a
finding when it claims what the city does. Such a line says, for example, what reports a
publish run on main that fails, how soon a bug is filed for it, or what becomes of that bug.
A line makes the claim when the city does what it describes, whether or not the line names
the city. A line that points to where the city states what it does, such as a command's help
or a file in one of the city's repositories, makes the claim as well. A line about what
sprintshow's users do with it, agents among them, is about the product and makes no such
claim.

It is a finding even while the claim is true, and even when the change was asked to add the
line. The repository cannot keep such a claim true. The city is outside it, so when the city
stops doing what the line says, nothing in the repository changes and no check here runs. A
reader who acts on the line from then on, such as someone cutting a release who waits for a
failed publish run to be reported, is misled by a wrong record that nothing shows, so the
finding blocks. Its fix removes the line, or cuts it to what the repository itself does, such
as what its workflows under `.github/` run.

A record of how work got done, such as a spec or a design record under `specs/`,
`review-checks.toml`, or a bead id in a commit subject or a PR title, is not one of these
documents, and it draws no finding however much of the city it names.
