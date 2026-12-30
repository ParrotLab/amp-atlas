# The scorecard and hours saved

These two pages show how the company is doing, and what AI is worth to it. Both are **only for admins**,
and both need your company to have an Atlas server.

---

## The scorecard

Open **Scorecard** in the sidebar. It shows your company's numbers, one week at a time.

- **The north star** is at the top. It's the one number that matters most, with its goal and a bar for each
  week.
- **Supporting metrics** are below it. Each one shows the newest full week, the week before, and the quarter
  so far. Click one to see **how it's counted** and **where it comes from**.
- **Week by week** has every number in one table.
- **System metrics** are at the bottom: the numbers each System sends Atlas, and where each one comes from.

Use **Quarter** to look back at an earlier one.

**The words next to a number** say how it's going:

| | How far it is from its goal |
|---|---|
| **On target** | It's there, or past it |
| **Close to target** | Up to 25% off |
| **At risk** | 25% to 50% off |
| **Off target** | More than 50% off |

**No goal set** means there's nothing to compare it with.

**A dash means Atlas doesn't know the number.** It never means zero. If a number couldn't be updated, open it
to see why.

Atlas reads the numbers by itself **every hour**. **Check again** reads them right away. To understand why one moved, press
**Ask Claude**.

---

## Hours saved

Open **Work Log → Cost and usage** and find **Time saved by jobs**. It compares what AI did with what it
would have taken a person:

| | How Atlas works it out |
|---|---|
| **Hours saved** | Finished runs × the minutes each run saves |
| **Human cost** | Hours saved × what an hour of that person's time costs |
| **AI cost** | What those runs really cost |

For example, a job at Larkspur Bakery answers order questions. Each run saves 30 minutes, for a person who
costs $40 an hour. After 20 finished runs, it has saved 10 hours, worth $400.

**The minutes and the hourly cost are estimates that a person fills in.** If a job doesn't have them, it says
**Not set** and doesn't count. To add them, open the job, press **Change it**, and publish the change.

---

## What AI costs

The rest of **Cost and usage** shows what was spent, and how much is left this month. **Cost by** splits it by
playbook, agent, System or model.

**New runs stop when the month's limit is reached.** Admins change the limit in **Settings → Guardrails**.

---

**You should now know** how to read the scorecard, and where the hours saved come from. Next:
[Ask Claude](./09-ask-claude.md).
