# Troubleshooting and FAQ

Quick answers to what most often trips people up.

---

## Getting in

**"Atlas can't find my company."**
Most often, you haven't accepted the GitHub invitation yet, or GitHub hasn't been allowed to share your company's
repos with Atlas. See [Trouble signing in?](../01-getting-started/04-account-and-first-system.md#trouble-signing-in)

**"Atlas asks me to sign in again."**
Your connection to GitHub ran out. Your work is safe. Open **Settings → Account** and sign in again.

**"I can't see a page that my teammate has."**
What you see depends on your role and your Systems. The
[tour](../01-getting-started/05-app-tour.md#the-sidebar) says who has what. An admin can change it in
**Settings → People & roles**.

**"A page says Atlas isn't connected."**
Jobs, runs, costs, the scorecard and Ask Claude need your company's Atlas server. Reading, Drafts and reviews work
without it. If your company has one, tell an admin.

**"Do I need to know GitHub?"**
No. You need an account to sign in, and Atlas does the rest.

---

## Editing and saving

**"The editor won't let me type."**
You're looking at the Live Version, which is read only. Start a Draft from the version menu in the bar at the bottom.

**"I made changes. Why doesn't my team see them?"**
They're in your Draft, which is private. Your team sees them once it's approved and published. See
[Submitting your work for review](../03-everyday-workflows/03-submit-for-review.md).

**"What's the difference between Save, Submit and Publish?"**
**Save** records your changes in your Draft. **Submit for review** asks for approval. **Publish** makes it live for
everyone.

---

## Drafts

**"Where did my Draft go after I published it?"**
It's part of the Live Version now, so the Draft is cleared away. Start a new one to change more.

**"I archived a Draft and want it back."**
Open the version menu in the bar at the bottom and choose **Add existing work…**.

**"It says someone changed the same part."**
Press **Choose what to keep** and pick for each place. Nothing is lost. See
[When the Live Version changes](../03-everyday-workflows/06-updates-and-conflicts.md).

**"Can I start a Draft from another Draft?"**
No. Drafts start from the Live Version. Publish the first one, then start the next.

---

## Reviews

**"How do I know when something needs me?"**
It's in your **Inbox**, and the sidebar shows how many there are.

**"I approved it. Is it live?"**
Only if you chose **Approve and publish**. After **Approve**, somebody still has to publish it.

**"They asked for changes. Do I start over?"**
No. Fix it in the same Draft, save, and choose **Add to review**.

**"It was approved, but now it needs approval again."**
It changed after it was approved. Reviewers approve the version they read.

**"It's approved, but I can't publish it."**
GitHub may have stricter rules for that System. An admin can check them on GitHub, under **Settings → Rules**.

**"Should I just fix my teammate's Draft myself?"**
No. Say what should change and let them do it. See
[Reviewing someone else's work](../03-everyday-workflows/04-review-someones-work.md).

---

## Agents and jobs

**"I made a job, but nothing runs."**
A job starts working once its Draft is published. Also check that it's switched on in **Work Log → Jobs**, that this
month's limit isn't used up, and that nobody pressed **Stop all agents**.

**"An agent is waiting."**
Look in your **Inbox** or in **Work Log → Runs**, under **Needs you**.

**"A run failed. Can I fix it without starting over?"**
Yes. Press **Send a fix and resume**. See
[When a run fails](../03-everyday-workflows/07-agents-jobs-and-runs.md#when-a-run-fails).

**"How do I stop it?"**
See [Stop something](../03-everyday-workflows/07-agents-jobs-and-runs.md#stop-something).

**"The scorecard shows a dash."**
Atlas doesn't know that number. It doesn't mean zero. Open the number to see why.

---

## Claude

**"Can Claude change the Live Version?"**
Not by itself. Its work goes into a Draft, and somebody has to approve and publish it.

**"Are my chats with Ask Claude kept?"**
Yes. Your newest ones are under **Earlier**.

**"Can Ask Claude tell me something I'm not allowed to see?"**
No. It only reads what you can open.

---

## Systems

**"How do I add a System?"**
An admin adds it for everyone. You can also open a folder just for yourself. See
[Add a System to Atlas](../01-getting-started/03-getting-your-system-folder.md).

**"Atlas won't add my folder."**
It has to be a copy of a GitHub repo. See
[Open a folder of your own](../01-getting-started/03-getting-your-system-folder.md#open-a-folder-of-your-own).

---

## Still stuck?

- Ask an admin at your company.
- Use **Report a problem** in **Settings → Account**.
- Look through the [open issues](https://github.com/ParrotLab/amp-atlas/issues), or
  [report a bug](https://github.com/ParrotLab/amp-atlas/issues/new?template=bug_report.yml). Issues are public, so leave
  out anything private.
