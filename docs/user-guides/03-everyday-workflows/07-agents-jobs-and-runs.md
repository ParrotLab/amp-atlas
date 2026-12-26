# Agents, jobs and runs

Some playbooks can be run by AI, without anyone sitting there. This guide explains how that works, how
to follow it, and how to stop it.

**People & agents** says who the agents are. **Work** has what they do, next to what people are making.
Everything about runs and jobs needs your company to have an Atlas server.

| Where | What it shows | Who sees it |
|---|---|---|
| **People & agents → People** | Who runs what, what they're working on, and what they approve | Everyone. Only admins see what's waiting on each person |
| **People & agents → Agents** | What each agent does, where it works, and who looks after it | Everyone. Managers and admins also see what it's doing now |
| **Work → Runs**, **Jobs**, **Action log** | The work agents do, for the Systems you can open | Managers and admins |
| **Work → Cost and usage** | What AI work costs | Admins |

---

## Three words to know

- **An agent** is an AI helper with its own instructions and a list of playbooks it can run.
- **A job** is planned work: which agent, which playbooks, when it starts, and who owns it.
- **A run** is one time that AI did some work. A job that starts every day has a run every day.

---

## Plan a job

1. Open **Work → Jobs** and press **+ New job**.
2. Say what it does, and choose the **System**, the **agent** and the **playbooks it runs**.
3. Choose **when it starts**: every day, on weekdays, once a week, when someone starts it, or when another
   app asks for it.
4. Choose an **owner**, who hears about it when something goes wrong, and the **project** it's for.
5. Fill in **Minutes a run saves**, and what an hour of that person's time costs. Atlas uses these to work
   out [the hours it saves](./08-scorecard-and-hours-saved.md).
6. Press **Create draft**, then submit it for review like any other change.

**Nothing runs until the Draft is published.** Your company may ask for every job to have an owner and an
approved project.

---

## See and change a job

**Work → Jobs** lists them all. Group them by System, by next run or by agent. Click one to open its
page, with its next run, its last run, the playbooks it runs and everything it did before.

- **Change it** opens the job's file. Changing it is a Draft, like any other change.
- **The on and off switch** works right away. Only admins have it. A run that already started keeps going.
- **Run now** starts it once, right away. Only admins have it.

---

## Follow a run

**Work → Runs** has three parts:

1. **Needs you:** runs that are waiting for your answer.
2. **In progress:** what's going on now.
3. **Finished runs**, grouped by day, System or job. Use the filters to find an older one.

Click a run to see what happened:

- **It needs you:** what went wrong, and what you can do about it. Only on a run that failed.
- **In the inbox:** what it asked a person, who has it, and what they decided.
- **What came out of it:** the result. **Open the result** takes you to it.
- **What it changed outside Atlas:** anything it sent or changed in another app.
- **Step by step:** everything it did, in order.

**The Action log** has every change agents made outside Atlas, in one list. Nobody can edit it.

**A playbook's own history** is on its sub-system's page and on the pages of the agents that run it: how
its last run went, and a small bar for each of its last 14. Managers and admins see it.

---

## When an agent needs you

Agents stop and ask when they need a person. You'll find it in your **Inbox**.

- **Approve action:** you see exactly what it wants to do, such as the email and who gets it. **Approve**,
  use **Edit first** to change it, or **Send back with a note** that says what to do instead.
- **Question:** pick an answer or write your own. The agent carries on with it.
- **Yours to do:** do the step, then press **Done, carry on**. If you can't, press **I can't do this** and
  say why.
- **Agent issue:** something failed. See [When a run fails](#when-a-run-fails).

Under the title are links to the run, its job, its playbook and its sub-system.

Some actions can only be approved by an admin, such as a message with sensitive information. Atlas says
so when that's the case.

---

## When a run fails

It shows up in the **Inbox** of whoever owns the job. The run's own page has the same buttons.

Press the button for the usual choice, or the arrow beside it for all of them.

| Choice | What it does |
|---|---|
| **Send a fix and resume** | You write what the agent should do differently, such as the right link. The same run picks up where it stopped, and the agent still knows what it did so far |
| **Restart the run** | A new run does it all from the beginning, with the same instructions. Good when an app was only down for a while |
| **Mark the run as complete** | The run counts as done, with your name on it. Use it when it's fine, or when you finished it yourself |
| **Do nothing** | Marks it as done in the inbox. The run stays failed |
| **Pause the agent** | The agent won't start anything new, in any job, until an admin turns it back on. Only admins have it |

None of these change the job. It keeps its schedule.

If a resumed run fails again, you get a new item. If a run can't be resumed, the menu says why.

**Open the run first if it might have sent something.** What it already changed is under
**What it changed outside Atlas**.

You only see the choices that would work. For example, a run from another app can't be resumed from here.

---

## Stop something

| To stop | Do this | Who can |
|---|---|---|
| One run | Open it and press **Stop this run** | Admins |
| One job | Turn off its switch in **Work → Jobs** | Admins |
| Everything | **Settings → Guardrails → Stop all agents** | Admins |

What an agent already did stays done. After **Stop all agents**, nothing starts until an admin presses
**Start again**.

---

## Limits that always apply

Admins set these in **Settings → Guardrails**. The server enforces them, whatever a playbook says.

- **Spending:** a limit for each month, and one for each run.
- **Sending:** whether an admin has to say yes before a message with sensitive information goes out.
- **Changing things:** whether agents can delete, and whether new jobs need an owner and an approved
  project. Agents can never buy or pay.

---

**You should now be able to** plan a job, follow what it does, answer an agent, and stop it if you need to.
Next: [The scorecard and hours saved](./08-scorecard-and-hours-saved.md).
