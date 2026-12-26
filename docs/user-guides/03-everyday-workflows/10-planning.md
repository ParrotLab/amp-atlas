# Planning: breakthroughs and projects

**Planning** shows what your company is trying to do and how it's going. It's in the sidebar for managers and
admins. Managers see the Systems they're in. Everyone can open a project's page from **Work**.

| | Breakthrough | Project |
|---|---|---|
| **What it is** | One of the few big changes you want this quarter | A piece of work that helps get there |
| **How you know it worked** | A number and a target, or a question with an answer | What's in its plan is done |
| **Who starts one** | Admins | Managers and admins |

---

## The Planning page

- **Breakthroughs** are at the top. Click one to open it. Click its number of projects to see only those.
- **Projects** are below. **Show as** changes how they look: a list, cards or a board. **Group by** puts them
  together by System, status or breakthrough.
- **A line at the top** says what to do first: the newest leadership brief for admins, or a project of yours that
  needs an update.

A project is red when it's stuck or past its end date. The board puts those in **Needs attention**.

**Not set up** lists older folders that don't say who owns them or how they're going. Open one and start a
Draft to fill that in, and it moves to the right list.

---

## Start one

1. Press **New project** or **New breakthrough**.
2. Give it a name, and say in a sentence what it's for. You can leave the rest for later.
3. Press **Create**. Its page opens with the headings to fill in.

It's your own Draft until it's approved, so nobody else sees it yet.

### Where the projects come from

Atlas doesn't keep its own list. It reads every folder inside a `projects` folder in a System's `work` files, and
shows each one. So a project shows up as soon as its folder is published, and older folders are there too. To take one
off the list, finish it, or move it to a folder such as `_archive`, in a Draft.

---

## A project's page

| Tab | What's there |
|---|---|
| **Overview** | The latest update, and the Drafts that are part of the project |
| **Pitch** | What problem it solves |
| **Plan** | How you'll do it, and what has to get done |
| **Updates** | Everything that was said about how it's going |

**Properties** and **Links** are on the right.

**The page is for reading.** You change the project's files in a Draft, in the editor. If you point at a property or
click it, the page says "Make edits in a draft".

| You have | What the page shows |
|---|---|
| No open Draft on this project | The Live Version |
| An open Draft | Your Draft. A bar says "You have an open draft, and you're viewing it". |
| Several open Drafts | The newest one. Your others are under **Drafts**. |

**See the Live Version** in the bar shows what everyone else sees, and **View your draft** takes you back.

You can do these things from the page:

- **Start a draft**, or **Start another draft** if you have one. It opens in the editor.
- **Open** any Draft in the list. Your own open in the editor.
- **Link a draft** that you started somewhere else.
- **Add a link** to something outside Atlas, such as a design or a spreadsheet. It goes in your open Draft. If you don't
  have one, Atlas starts one. Everyone sees the link once that Draft is published.

### The project's Drafts

**A Draft you start from a project is part of it by itself.** You don't have to link it. If the files you want to
change are in another System, pick that System when you start.

Each Draft stays in the list after it's published, so the list is a record of the work. You see your own Drafts, and
other people's once they send them for approval.

---

## Work on a project, from start to finish

1. **Read the project's page.** It shows what was agreed, how it's going and what's next.
2. **Press Start a draft** and say what you're changing. The project opens in the editor. If you already have a Draft,
   press **Open in the editor**.
3. **Do the work in the Draft.** Change the pitch, the plan, or any other file the work needs. You can do it yourself or
   with Claude.
4. **Bring the project up to date in the same Draft**, so the page always matches the work. Add an update, and change the
   properties if something moved.
5. **Press Submit for review.** The person who approves it sees the work and the update together.
6. **It's published once it's approved.** Everyone sees the new version, and the Draft stays in the project's list.

### Write an update

Open `updates.md` in your Draft and add yours at the top, under the title:

```markdown
## 2027-01-05

**Status:** At risk
**What changed:** The first two loaves are ready. The third needs a new supplier.
**Next:** Riley calls two suppliers this week.
```

- **Status** is **On track**, **At risk** or **Stuck**.
- The newest one shows on the project's page and in Planning.
- If there's no `updates.md` yet, open the **Updates** tab while you're viewing your Draft and press **Start the updates**.

### Change the status, owner or dates

In the editor, open the project's main page (`README.md`, or its pitch if it doesn't have one) and press
**All properties**. The status, owner, breakthrough, stage and dates are all there.

### Ask for more time, finish or stop

There's no special button for these. They're a normal change, in a Draft:

| You want to | Change this property | Say this in the update |
|---|---|---|
| **Ask for more time** | **Ends**, to the new date | Why it needs longer |
| **Finish it** | **Status**, to **Done** | What came out of it |
| **Stop it** | **Status**, to **Done, stopped early** | Why you're stopping |

Then submit the Draft, and tell your leadership team the way you normally do, such as in your usual update or a message.
They look at it when they go through the projects in their meeting. If they agree, the Draft is approved and the new date
or status goes live. If not, they tell you why, and the project stays as it was. **Until then, everyone else sees the old
date or status.**

---

## Work on it with Claude

- **Copy for Claude** copies everything Claude needs to know about the project: where it is, what to read, what's
  next and how your company works. Paste it into Claude to start.
- **Highlight part of a plan** to copy just that part.

Ask Claude to put its work in your Draft. In the editor, **Copy for Claude** at the bottom copies where that Draft is.

---

## For admins: the settings

These are in `config/planning.yaml` in your company's settings. You don't need the file for Planning to work.

| Setting | What it does |
|---|---|
| `most-active-projects` | Owning more than this shows a note. It never stops anyone. |
| `briefs` | The System and folder with your leadership meeting's briefs. Name each file by its date, such as `2027-01-05.md`. |

Breakthroughs are kept at `work/breakthroughs/(name)/breakthrough.md` in the System you choose.

---

**You should now know** how to start a project, work on it in a Draft, say how it's going, and end it.
