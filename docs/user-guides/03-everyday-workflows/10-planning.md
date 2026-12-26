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

---

## A project's page

| Tab | What's there |
|---|---|
| **Overview** | The latest update, and the Drafts that are part of the project |
| **Pitch** | What problem it solves |
| **Plan** | How you'll do it, and what has to get done |
| **Updates** | Everything that was said about how it's going |

**Drafts** are the record of the work. **Start a draft** makes a new one that's part of the project. **Link a
draft** adds one that's already going. Each stays in the list after it's published.

**Properties** and **Links** are on the right. Click a property to change it.

### Changing something

Atlas makes a Draft the first time you change something on the page, and keeps using it. To type in the pitch or
the plan, press **Edit**. When you're done, press **Review and send for approval**. Everyone else sees your changes
once they're published.

### Updates, and ending a project

Press **Write an update** to say how it's going and what's next. If someone else wrote one about your project, such
as an AI teammate, read it and press **Looks right**.

When a project passes its end date, its page asks what should happen: **Finish it**, **Ask for more time** or
**Stop it**. **Each one needs a reason.** It's saved with the project's updates, so everyone can see why.

---

## Work on it with Claude

- **Copy for Claude** copies everything Claude needs to know about the project: where it is, what to read, what's
  next and how your company works. Paste it into Claude to start.
- **Ask Claude to change the plan** opens the Claude app on your Draft with your request. What Claude changes
  shows up on the page.
- **Highlight part of a plan** to copy just that part.

If your company has an AI teammate, some people can also send it part of a plan. Atlas copies the message and opens
the chat, and you paste it there.

---

## For admins: the settings

These are in `config/planning.yaml` in your company's settings. You don't need the file for Planning to work.

| Setting | What it does |
|---|---|
| `most-active-projects` | Owning more than this shows a note. It never stops anyone. |
| `briefs` | The System and folder with your leadership meeting's briefs. Name each file by its date, such as `2027-01-05.md`. |
| `assistant` | Your AI teammate's name, a link to its chat, and who can send it work |

Breakthroughs are kept at `work/breakthroughs/(name)/breakthrough.md` in the System you choose.

---

**You should now know** how to start a project, say how it's going, and end it.
