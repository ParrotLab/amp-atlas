# Bring a new teammate into Atlas

This guide has two parts: **what an admin does**, then **what the new person does**. The examples
use Larkspur Bakery, a made-up company, where Riley is adding Casey.

---

# Part 1: What the admin does

You need to be an **admin** in Atlas, and to be able to invite people to your company's repos on
GitHub.

## 1. Decide their role and their Systems

| | User | Manager | Admin |
|---|---|---|---|
| Read their Systems, run playbooks, make Drafts | Yes | Yes | Yes |
| Publish their own Drafts | After approval | After approval | Yes |
| Approve and publish other people's Drafts, and approve what agents ask to do | No | Yes | Yes |
| See metrics, runs and the action log | No | Yes | Yes |
| See what AI costs, and the scorecard | No | No | Yes |
| Start or pause a job | No | No | Yes |
| Add or change a job | No | As a Draft | Yes |
| Change people, roles and limits | No | No | Yes |

- **Start with User if you're not sure.** You can change it at any time.
- **A Manager's rights only cover the Systems on their list.**
- **Some changes always need an admin**, or someone your company named. Your company chooses which
  ones.

## 2. Give them access on GitHub

Atlas can't do this step for you. Ask for the username of the GitHub account they'll use for work,
then invite it to:

| Repo | User or Manager | Admin |
|---|---|---|
| `company_system`, your company's settings | **Read** | **Admin** |
| Each System they'll work in | **Write** | **Admin** |

On GitHub, open the repo, then **Settings → Collaborators and teams → Add people**. If you add people
often, make a team on GitHub with this access, and add each new person to the team instead.

They'll get an email from GitHub for each invitation. **They have to accept it before Atlas can find
your company.**

## 3. Add them in Atlas

1. Open **Settings → People & roles** and press **Add a person**.
2. Type their **name** and **GitHub username**.
3. Choose their **role**.
4. Tick their **Systems**, or choose **All, including new ones**.
5. Press **Add**.

Tick the same Systems you gave them on GitHub. If the two don't match, a System they're missing on
GitHub says "Not ready" on their computer.

## 4. Give them Claude

If your company has a Claude plan, invite them to that too. They need it to
[work on a Draft with Claude](../03-everyday-workflows/02-coworking-with-claude.md).
**Ask Claude** inside Atlas works without it.

## 5. Send them this

> Hi Casey! You're set up in Atlas, where we keep how Larkspur Bakery works.
>
> 1. Accept the GitHub invitations in your email, with your work account. Do this first.
> 2. Install Atlas: *(your installer, or a link to "Get Atlas on your computer")*
> 3. Open it and sign in with GitHub. It finds us by itself.
>
> You're a User in Kitchen. Riley approves your drafts. Tell me if anything looks wrong.

---

# Part 2: What the new person does

## Get in

1. **Accept every GitHub invitation** in your email, using your work account.
2. **[Get Atlas on your computer](./02-l3-early-access.md).**
3. **[Sign in and join your company](./04-account-and-first-system.md).** Check that your role and
   your Systems look right before you press **Join**.
4. **Get the Claude app** when Atlas offers it, and sign in with your company's Claude account.

## Look around

5. **Take [the tour](./05-app-tour.md)**, then open **Company map** to see how the company fits
   together.
6. **Open one of your Systems.** Read its **Overview**, and one playbook you'll use.
7. **Press Ask Claude** and ask something you'd normally ask a teammate, such as "How do we handle a
   late delivery?" It shows where each answer comes from. The button only shows if your company has an
   Atlas server.

## Make your first change

8. **Fix something small**, like a typo or an unclear step. Press **+ New draft**, choose **Edit it
   myself**, and name it. Make the change, then **Submit for review**.
9. **Watch your Inbox.** When the Draft is approved, open it there and press **Publish**. You may find
   that whoever approved it has published it already.

That small change is the whole rhythm of Atlas:
[Draft → Review → Publish](./01-welcome.md#the-one-big-idea-draft--review--publish).

---

# Later on

## Change what someone can do

In **Settings → People & roles**, press **Change** next to their name, then change their role or their
Systems. If you add a System, give them access to its repo on GitHub too.

You can't change your own role. Another admin has to do that.

## When someone leaves

1. **If they manage a System or a sub-system**, choose a new manager first. That's in your company's
   settings files, in `config/systems`. Atlas won't take them out until it's done.
2. **If they own a job**, give it a new owner: open it in **People & agents → Jobs**, press **Change it**, and
   publish the change. A job stops running if its owner isn't on the team.
3. In **People & roles**, press **Change** next to their name, then **Take out of Atlas**.
4. **Take away their access on GitHub.** Do this the same day. Until you do, they can still open the
   files there.
5. Take them off your company's Claude plan.

Questions and approvals that were waiting for them move to the manager or the admins by themselves.

Taking someone out doesn't delete the copies already on their computer.

---

# If something doesn't work

| What they see | What to check |
|---|---|
| "You're signed in, but not on a team yet" | Did they accept the invitation to `company_system`? Is the username in **People & roles** the account they signed in with? If your company has an organization on GitHub, has an owner allowed AMP Atlas there? |
| A System says "Not ready" | Can they open that repo on GitHub? |
| "(name) isn't shared with you" | Add the System to their list in **People & roles**, and give them the repo on GitHub |
| "Your company's settings need a fix" | The message names the file and what's wrong with it |
| They can't submit a Draft | They need **Write** on that System's repo, not **Read** |
| An approver "can't open this system on GitHub yet" | Give the approver access to the repo |

---

**You should now have** a new teammate in Atlas, with the right role, who has made their first change.
