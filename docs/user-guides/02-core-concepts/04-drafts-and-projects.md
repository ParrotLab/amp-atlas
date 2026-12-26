# Drafts and projects: how it all fits together

Everything in AMP Atlas moves through **drafts**. Longer work is organized in **projects**.
They're two different things, and this page explains each one, how it moves, and where you'll
see it.

| | Draft | Project |
|---|---|---|
| **What it is** | One set of changes to a System's files | A longer piece of work, with a goal and an owner |
| **Where it lives** | In your own private copy, until it's published | In the System's `work` folder, where everyone can see it |
| **How long it lasts** | Usually hours or days | Often weeks |
| **How it ends** | It's published, and becomes part of the Live Version | Its page says it's done |

A project usually needs several drafts. A draft doesn't need a project: fixing a typo is a
draft on its own.

---

## How a draft moves

1. **Draft.** You start one, and Atlas makes a private copy of the System for it. Nothing you
   change there affects anyone else.
2. **In review.** You submit it. Atlas works out who has to approve it, from the files it
   changes: the manager of that part of the System, or an admin for things the company always
   wants an admin to see. It shows up in their Inbox.
3. **Changes asked.** They may send it back with a note. You fix it in the same draft and send
   it again.
4. **Ready to publish.** Everyone who had to approve it has. If you change it after that, the
   new version needs a new approval.
5. **Published.** It becomes the Live Version for the whole team.

A draft that hasn't changed for a while is marked **Stalled**. That's after 7 days, unless
your company chose another number. Nothing happens to it. It's a reminder to finish it or let
it go.

### What gets checked before it's published

- **Atlas's own checks** look for properties that can't be read, links that lead nowhere,
  playbooks with unusual names, and anything that looks like a password or a private detail.
  If your company asks for it, they also look for new agents and jobs without an owner or an
  approved project. A password, or a missing owner or project, has to be fixed before the draft
  can go on. The rest are there to help.
- **Claude's notes** compare the draft with the Live Version, and point out what a reviewer
  should look at, such as a step that's gone or a limit that changed. They're only advice, and
  never stop a draft from being published. You see them if your company has an Atlas server.

---

## How a project moves

A project is a folder inside `work`, with a page that says what it's for:

```
kitchen_system/
└── work/
    └── baking/
        └── projects/
            └── holiday-bread/
                ├── README.md      ← the page Atlas reads
                ├── pitch.md       ← what problem it solves
                ├── plan.md        ← what has to get done
                ├── updates.md     ← how it's going, newest first
                └── drafts/        ← one small file for each Draft that's part of it
```

Atlas reads the **owner** and **status** at the top of that page:

```yaml
---
owner: Riley Ash
status: In progress
---
```

| If the status starts with | Atlas shows | New agents and jobs can be part of it |
|---|---|---|
| In progress, Active, or nothing at all | In progress | Yes |
| Draft, Pitch, Proposed, Waiting or In review | In progress | No, it isn't approved yet |
| Planned, Queued, Later or Not started | Planned | No, it isn't approved yet |
| Paused, On hold or Parked | Paused | No |
| Done, Complete or Shipped | Done | No |

- **A project has its own page, and it's for reading.** Open it from **Work** or **Planning** to see how it's going.
  It shows your open draft if you have one, and the Live Version if you don't.
- **Changing a project is a draft too.** Press **Start a draft** on its page, and change its files and properties in
  the editor. That includes updates, a new end date and finishing it. Everyone else sees the change once it's approved
  and published, so they know it was agreed. The steps are in
  [Work on a project, from start to finish](../03-everyday-workflows/10-planning.md#work-on-a-project-from-start-to-finish).
- **Planning is stricter than the table.** A project that isn't approved yet is under **Planned** there.
- **New agents and jobs need an approved project**, if your company turned that on. It keeps
  anything that runs by itself tied to work somebody said yes to.
- **Finished projects** can move to a folder whose name starts with `_` or `.`, such as
  `_archive`. Atlas stops listing them.

---

## An example

Riley, who runs Baking at Larkspur Bakery, wants a holiday bread line.

1. Riley writes the **project** page in a draft, with the status "Proposed". Sam approves it,
   and Riley publishes it.
2. They agree to go ahead. Riley changes the status to "In progress" in another draft and
   publishes that.
3. Casey writes the new recipe playbook in a **draft**, and Morgan updates the ordering guide
   in a different one. The two never get in each other's way, and each is published when it's
   ready.
4. Riley adds a **job** that counts the loaves each night. It names the holiday bread project,
   so everyone can see why it exists.
5. In January, Riley marks the project "Done" in one last draft.

---

## Where to see it all

- **Work** has every draft in review, your own drafts, what was published this week, and all
  projects. Drafts that other people haven't sent yet stay on their computers, so you won't
  see those.
- **Planning** has every project by System, status or breakthrough, for managers and admins.
- **Inbox** has only what needs *you*: drafts to approve, and your own to publish or fix.
- **A System's Overview tab** has the same for that System. "Waiting in an inbox" lists what
  someone has to approve or answer, and "Active projects" says how many drafts each one has open.
- **You only see the Systems you have access to**, in all of these places.

If you know GitHub: a draft is a branch, and a draft in review is a pull request. Managers and
admins get a **View on GitHub** link on every review.

---

**You should now know** what to start when you have something to change (a draft), what to
start when it's bigger than one change (a project), and where each one is on its way to the
Live Version.
