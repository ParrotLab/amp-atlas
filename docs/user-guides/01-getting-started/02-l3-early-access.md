# Get Atlas on your computer

Atlas is an app that runs on your own computer. This guide gets it there and keeps it up to
date. It works on **macOS, Windows, and Linux**.

There are two ways to get it. **If your company sent you an installer, use that.** If not, run
Atlas from its code. That's free, and it's what **L3 Mastery** students do.

---

## If your company sent you an installer

1. Open the file your admin sent you, and install it like any other app.
2. Open **AMP Atlas**.
3. Go on to [Sign in and join your company](./04-account-and-first-system.md).

Atlas looks for a new version each time it opens. When one is ready, it asks you to restart.

> The installer for this version comes with the Atlas v2 release. Earlier installers are for v1, which
> looks different from these guides. Until the new one is out, run Atlas from the code.

---

## If you run it from the code

You'll need two free tools first:

- **[Node.js](https://nodejs.org)**, version 22.12 or newer. The **LTS** download is the right one.
- **[git](https://git-scm.com/downloads)**, which gets the code.

Then open your terminal and run these one line at a time:

```bash
git clone https://github.com/ParrotLab/amp-atlas.git
cd amp-atlas/app
npm install
npm run dev
```

The last command opens Atlas. Keep that terminal window open while you use it.

**To open it again later,** go back to the `amp-atlas/app` folder in your terminal and run
`npm run dev`.

**To update it,** press **Control+C** in that window, then run:

```bash
git pull
npm install
npm run dev
```

> **New to the terminal?** That's okay. Install the two tools above, then run the commands in
> order. If one of them fails, [open an issue](https://github.com/ParrotLab/amp-atlas/issues)
> and say which one, so we can make it easier for the next person.

---

## What to do next

- **Your company already uses Atlas:** [Sign in and join your company](./04-account-and-first-system.md).
- **You're the first one, or you're an L3 student working on your own:**
  [Set up Atlas for your company](./07-set-up-your-company.md). Atlas needs a company to open,
  even if that company is only you.

---

## Make it yours

Atlas is open source. You can **use it, copy it and change it, or help improve it**. Your work
stays in your own GitHub repos, in plain documents, so you're never locked in. If you'd like to
help, start with
[CONTRIBUTING](https://github.com/ParrotLab/amp-atlas/blob/main/CONTRIBUTING.md).

---

**You should now have** Atlas open on your computer, on a screen that says **Sign in with GitHub**.
