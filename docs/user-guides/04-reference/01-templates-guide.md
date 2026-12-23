# Templates guide

When you add something new, Atlas starts you off with the right headings and prompts. Replace the parts in
[square brackets], and delete what you don't need.

To add one, open a System and press **Add something new** above the file list, or use the **+** next to a section's
name.

---

## Which one do I need?

| You want to | Use |
|---|---|
| Write down a process that an agent runs, or a person runs with Claude | **Playbook** |
| Write down a process that a person follows by hand | **SOP** |
| Start a longer piece of work, with a goal and an end | **Project** |
| Carve out a new area in a System | **Sub-system** |
| Anything else | **Blank file** |

---

## Playbook

It has the **trigger** (what starts it), the **inputs** (what it needs), the **steps**, the **outputs** (what it
makes) and the **rules** (what it must always or never do).

Atlas also asks for its **run mode**. Choose Interactive if a person is there while it runs, or Autonomous if it runs
by itself and a person looks at the result. If the System has agents, you can choose which one runs it.

A good playbook is clear enough that someone who has never done the task gets a good result.

## SOP

It has the **goal**, **what you need**, the **steps**, and how you know it's **done**. Write it for a person, with
nothing technical in it. Jobs can't run SOPs.

## Project

You get two files:

- **Braindump:** rough thoughts, links and notes, in any order.
- **Pitch:** the case for doing it. It covers the problem, what you'd do, why now, what success looks like, what's in
  and out, and open questions.

See [Drafts and projects](../02-core-concepts/04-drafts-and-projects.md) for how a project moves along.

## Sub-system

You get a README that says why the area exists, what it owns and doesn't own, who it works with, and its main
processes. Use the **+** next to **Reference** in the file list.

---

## A playbook's status

The status is a grade that tells people and Claude how much to trust it:

| Status | What it means |
|---|---|
| **Not yet graded** | Nobody has judged it yet |
| **A (great)** | Proven |
| **B (useful)** | Works, with room to improve |
| **C (not useful)** | Doesn't help much |
| **F (not usable)** | Don't run it |
| **Future** | Planned, not built |

Change it under **All properties** at the top of the playbook.

---

## Use your company's own templates

An admin can replace any of these for the whole company. They're four files in the settings repo, in `config/standards`:
`playbook.md`, `sop.md`, `project-pitch.md` and `project-braindump.md`. Atlas uses its own version for any that are
missing.

---

**You should now know** which template to pick, and what a playbook's status tells you.
