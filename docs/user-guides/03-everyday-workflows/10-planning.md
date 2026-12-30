# Planning: breakthroughs and projects

**Planning** shows what your company is trying to do and how it's going. It's in the sidebar for everyone.
You see the Systems you're in.

| | Breakthrough | Project |
|---|---|---|
| **What it is** | One of the few big changes you want this quarter | A piece of work that helps get there |
| **How you know it worked** | A number and a target, or a question with an answer | What's in its plan is done |
| **Who starts one** | Admins | Managers and admins |

---

## The Planning page

- **Breakthroughs** are at the top. Click one to open it. Click its number of projects to see only those.
  They're in the order their files say. Point at one to see which System it's about.
- **Projects** are below. **Show as** changes how they look: a list, cards, a board or a timeline. **Group by** puts
  them together by System, status, breakthrough or owner.
- **A line at the top** says what to do first: this week's leadership brief for admins, or a project of yours that
  needs an update. While the next brief is being written, admins can open that one too.

A project also says when it's at risk, stuck or past its end date, next to its status.

**Not set up** lists older folders that don't say who owns them or how they're going. Open one and press
**Make edits** to fill that in, and it moves to the right list.

---

## Start one

1. Press **New project** or **New breakthrough**.
2. Give it a name, and say in a sentence what it's for. You can leave the rest for later.
3. Press **Create**. Its page opens with the headings to fill in.

It's your own Draft until you push it, so nobody else sees it yet.

### How a breakthrough is measured

Choose a number that one of your Systems already sends Atlas. The breakthrough then **keeps itself up to date**, and
says where the number comes from. If you leave the target empty, it uses the metric's own goal.

If it's a question instead, leave the metric out. It shows its **answer** so far, such as "Looks like yes".

### Where the projects come from

Atlas doesn't keep its own list. It reads every folder inside a `projects` folder in a System's `work` files, and
shows each one. So a project shows up as soon as its folder is published, and older folders are there too. To take one
off the list, finish it, or move it to a folder such as `_archive`, in a Draft.

---

## A project's page

| Tab | What's there |
|---|---|
| **Overview** | The latest update, the tasks, and the Drafts that are part of the project |
| **Pitch** | What problem it solves |
| **Plan** | How you'll do it |
| **Tasks** | What has to get done, with owners, dates and a status for each |
| **Updates** | Everything that was said about how it's going |

**Properties** and **Links** are on the right.

### Change something

1. Press **Make edits**. Atlas makes your own copy, and the page says you're editing.
2. Change a property, a task, the pitch, the plan or an update, right on the page. **Each change is saved as you go.**
3. Press **Push your changes**.

| Who pushes, and what | What happens |
|---|---|
| **An admin or manager**, only work files | It's published right away, and everyone sees it |
| **A user**, or anything outside the `work` folder, such as a playbook or reference guide | It goes to review first |
| Something your company protects with a gate | It goes to whoever the gate names |

**Want a yes first?** Press **Ask for a review** instead, such as for a pitch. Admins and managers have this next to
**Push your changes**. If you push while nobody has answered, Atlas asks whether to add to the review or publish anyway.

A manager's changes are published by your company's server. If it isn't set up for that yet, Atlas says so, and
someone reviews them instead.

| You have | What the page shows |
|---|---|
| No open Draft on this project | The Live Version |
| An open Draft | Your Draft. A bar says which one you're editing. |
| Several open Drafts | The newest one. Your others are under **Drafts**. |

**See the Live Version** in the bar shows what everyone else sees, and **View your draft** takes you back.

You can do these things from the page:

- **Start another draft**, for work that's more than the project's own page, such as a new playbook.
- **Open a Draft** in the list: **Open in editor** shows its files in Atlas, and **Open in GitHub** shows its pull
  request. You can still change it if it isn't published. A published Draft is only for reading.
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
2. **Press Make edits** to change the pitch, the plan, the tasks or a property.
3. **For other work**, such as a playbook, press **Start another draft**. Do the work in the editor, by yourself or with
   Claude, and press **Submit for review**.
4. **Bring the project up to date**, so the page always matches the work. Add an update, and change the properties if
   something moved.
5. **Press Push your changes.**

### Keep the tasks

The **Overview** lists the project's tasks with their due dates and owners. Complete ones are crossed off.

On the **Tasks** tab you see each one's status and dates too. **Sort by** changes the order you see. **List order** is
the order they have in the file.

**Click a task to open it.** It has everything about it: status, owners, dates, details and notes. While you're
editing, you can change any of it there. **Add note** puts today's date and your name on what you write.

The tasks are in the project's `tasks.md`, so Claude can read and change them too. **Markdown** on the Tasks tab shows
the file, and it looks like this:

```markdown
## Ask two suppliers for prices

**Status:** In progress
**Owner:** Riley Ash
**Start:** 2027-01-04
**Due:** 2027-01-08

We need enough flour for 200 loaves a week.

### Notes

- **2027-01-05, Riley Ash:** The first supplier can deliver on Mondays.
```

A status is **To shape**, **To do**, **In progress**, **Needs help**, **Needs changes**, **In review** or **Complete**,
the same as in ClickUp.

### Write an update

Press **Make edits**, then add yours on the **Updates** tab. In the file, it looks like this:

```markdown
## 2027-01-05

**Status:** At risk
**What changed:** The first two loaves are ready. The third needs a new supplier.
**Next:** Riley calls two suppliers this week.
```

- **Status** is **On track**, **At risk** or **Stuck**.
- The newest one shows on the project's page and in Planning.

### Ask for more time, finish or stop

Ask first, because an admin's or manager's change is published as soon as they push it.

1. **Say what you want and why** in an update, and push it.
2. **Tell your leadership team** the way you normally do. They look at it when they go through the projects.
3. **Once they agree, change the property** and push that:

| You want to | Change this property |
|---|---|
| **More time** | **End**, to the new date |
| **Finish it** | **Status**, to **Complete** |
| **Stop it** | **Status**, to **Stopped** |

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

Breakthroughs are kept at `work/breakthroughs/(name)/breakthrough.md` in the System you choose. `order` says which one
comes first, and `metric` names the number it's about, such as `orders/new-customers`.

---

**You should now know** how to start a project, work on it in a Draft, say how it's going, and end it.
