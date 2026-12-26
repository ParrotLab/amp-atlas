# Agents, jobs and runs

Some playbooks can be run by AI, without anyone sitting there. This guide explains how that works, how
to follow it, and how to stop it.

It's all in **People & agents**. Everything about runs and jobs needs your company to have an Atlas server.

| Tab | What it shows | Who sees it |
|---|---|---|
| **People** | Who runs what, what they're working on, and what they approve | Everyone. Only admins see what's waiting on each person |
| **Agents** | What each agent does, where it works, and who looks after it | Everyone. Managers and admins also see what it's doing now |
| **Runs**, **Jobs**, **Action log** | The work agents do, for the Systems you can open | Managers and admins |
| **Cost and usage** | What AI work costs | Admins |

---

## Three words to know

- **An agent** is an AI helper with its own instructions and a list of playbooks it can run.
- **A job** is planned work: which agent, which playbooks, when it starts, and who owns it.
- **A run** is one time that AI did some work. A job that starts every day has a run every day.

---

## Plan a job

1. Open **People & agents → Jobs** and press **+ New job**.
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

**People & agents → Jobs** lists them all. Group them by System, by next run or by agent. Click one to open its
page, with its next run, its last run, the playbooks it runs and everything it did before.

- **Change it** opens the job's file. Changing it is a Draft, like any other change.
- **The on and off switch** works right away. Only admins have it. A run that already started keeps going.
- **Run now** starts it once, right away. Only admins have it.

---

## Follow a run

**People & agents → Runs** has three parts:

1. **Needs you:** runs that are waiting for your answer.
2. **In progress:** what's going on now.
3. **Finished runs**, grouped by day, System or job. Use the filters to find an older one.

Click a run to see what happened:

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
- **Agent issue:** something failed. Read what went wrong, then run it again or close it.

Some actions can only be approved by an admin, such as a message with sensitive information. Atlas says
so when that's the case.

---

## Stop something

| To stop | Do this | Who can |
|---|---|---|
| One run | Open it and press **Stop this run** | Admins |
| One job | Turn off its switch in **People & agents → Jobs** | Admins |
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
