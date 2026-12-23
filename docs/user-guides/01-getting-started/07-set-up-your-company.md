# Set up Atlas for your company

Do this once, if nobody at your company uses Atlas yet. It also works if you're on your own. In
that case your company has one person in it.

**L3 Mastery students don't need this.** They use
[Atlas v1](./02-l3-early-access.md#if-youre-an-l3-student) for now.

**If your company already uses Atlas, you don't need this.**
[Sign in and join your company](./04-account-and-first-system.md) instead.

---

## How it works

Atlas reads everything about your company from one **private GitHub repo** named `company_system`: its
people, their roles, its Systems and its rules. When someone signs in, Atlas looks for that repo and
checks whether they're on the list.

**Never put passwords, keys, pay or anyone's performance in it.** Everyone who uses Atlas can read it.

---

## 1. Make two repos on GitHub

Make both in the same GitHub account, and make both **Private**.

1. **Your settings repo.** Name it exactly `company_system`.
2. **Your first System**, such as `kitchen_system`. Tick **Add a README** when you make it, because
   Atlas can't use an empty repo. If you already have a repo for it, use that one.

Then copy Atlas's
[starting files](https://github.com/ParrotLab/amp-atlas/tree/main/app/templates/company) into
`company_system`. If you run Atlas from the code, they're already on your computer, in
`amp-atlas/app/templates/company`. On your new repo's page, choose **Add file → Upload files** and drag
in the `company` and `config` folders.

The files describe Larkspur Bakery, a made-up company, so the next step is to make them yours.

## 2. Make it yours

Open each file on GitHub and press the pencil to edit it.

1. **`config/company.yaml`:** put in your company's name and time zone.
2. **`config/people.yaml`:** take out the bakery's people and add yourself as an admin. You'll add
   everyone else in Atlas.

   ```yaml
   version: 1
   people:
     - github: your-username
       name: Your Name
       role: admin
       systems: all
   ```

3. **`config/systems/kitchen.yaml`:** describe your first System. Take out the bakery's sub-systems. Atlas
   needs at least one System to open.

   ```yaml
   version: 1
   name: Kitchen
   repo: your-company/kitchen_system
   color: "#E2572B"
   summary: One sentence about what it does.
   manager: your-username
   ```

4. **Delete** `config/systems/orders.yaml` and `config/gates.yaml`. They're about the bakery.
5. **The `company` folder:** your mission, your brand voice, and what every agent should know. This can
   wait.

## 3. Join it

Open Atlas and [sign in](./04-account-and-first-system.md). It finds your company, and you press
**Join**. If Atlas says the settings need a fix, it tells you which file and what's wrong.

## 4. Add the rest of your Systems

For each one, follow
[Add a System for the whole company](./03-getting-your-system-folder.md#add-a-system-for-the-whole-company).

## 5. Protect the Live Version

If other people work with you, add a rule on GitHub to each System's repo, so nothing goes live without
an approval. Atlas shows who has to approve, but it's GitHub that enforces it.

On GitHub, open the repo, then **Settings → Rules → Rulesets**. Make a branch ruleset for the default
branch that requires a **pull request** with **one approval**. If admins should be able to publish
without waiting, add them to the bypass list.

## 6. Set your limits

In **Settings → Guardrails**, check what agents may spend and send, change what doesn't fit your
company, and press **Save**.

## 7. Invite your team

Follow [Bring a new teammate into Atlas](./06-onboard-a-teammate.md) for each person.

---

## What needs a server

Reading, Drafts, reviews and publishing work without anything else. These need your company to run an
**Atlas server** as well:

- Jobs, runs, the action log, costs and hours saved
- The scorecard
- Ask Claude, and Claude's notes on a review
- Questions and approvals from agents in the Inbox

Without one, those pages say that Atlas isn't connected. The code for the server isn't part of this
repo.

---

**You should now have** your company in Atlas, with you as its admin.
