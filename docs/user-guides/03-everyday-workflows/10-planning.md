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
- **A line at the top** says what to do first: the newest leadership brief for admins, or an update of your own to
  check or write.

A project is red when it's stuck or past its end date. The board puts those in **Needs attention**.

**Not set up** lists older folders that don't say who owns them or how they're going. Open one and fill that in,
and it moves to the right list.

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

The page shows the **Live Version**, and it's read only. Everything on it, properties too, is kept in the project's
files, so it only changes when a Draft is published.

### Change something: use a Draft

| The button at the top says | When | What it does |
|---|---|---|
| **Start a draft** | You have no open Draft on this project | Asks what you're changing, and makes a Draft for it |
| **Edit in draft** | You have one | Goes back to it. If you have several, you pick one or start another. |

In a Draft, a bar at the top of the page says so. Now you can click a property to change it, add links, and press
**Edit** on the pitch or the plan. The bar has the rest:

- **See the Live Version** goes back to what everyone sees. Your Draft is kept.
- **Open in the editor** shows all of the Draft's files.
- **Send for approval** sends it to the person who approves it.

### The project's Drafts

**A Draft you start from a project is part of it by itself.** You don't have to link it. If the files you want to
change are in another System, pick that System when you start.

**Link a draft** adds one that you started somewhere else. Each stays in the list after it's published, so the list is
a record of the work. You see your own Drafts, and other people's once they send them for approval.

### Updates, and ending a project

Press **Write an update** to say how it's going and what's next, then **Send update**. You don't need a Draft for it.
Atlas adds the update to the top of the project's `updates.md` and sends it by itself, so nothing else goes with it.

| What you send | What happens |
|---|---|
| An update, or **Looks right** on someone else's | If you own the project, it goes live right away. If not, it waits for approval. |
| **Finish it**, **Ask for more time** or **Stop it** | It always waits for approval |

While one is waiting, the page says who it's waiting for. If your company doesn't have an Atlas server, or the server
can't publish it, every update waits for approval.

When a project passes its end date, its page asks what should happen. **Finishing, more time and stopping each need a
reason.** It's saved with the project's updates, so everyone can see why.

**Every update looks the same to the person who approves it.** The title says what it is, the project and the date,
such as "Update: Holiday bread, Jan 5". Below it are the project, its status, what changed or was decided, why,
what's next, who it's from, and which files it changes.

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

**You should now know** how to start a project, say how it's going, and end it.
