# Get Atlas on your computer

Atlas is an app that runs on your own computer. This guide gets it there and keeps it up to
date. It works on **macOS, Windows, and Linux**.

- **Are you an L3 Mastery student?** You use Atlas v1. Go to [If you're an L3 student](#if-youre-an-l3-student).
- **Did your company send you an installer?** Use that.
- **Anyone else** can run Atlas from its code, for free.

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
- **Nobody has set up your company yet:**
  [Set up Atlas for your company](./07-set-up-your-company.md). Atlas needs a company to open.

---

## If you're an L3 student

Students use **Atlas v1**, which doesn't need a company to be set up first. It has its own guides, because its
screens look different from the ones described here.

You'll need [Node.js](https://nodejs.org) 22.12 or newer and [git](https://git-scm.com/downloads). Run
these in your terminal, one line at a time.

**If you don't have Atlas yet:**

```bash
git clone -b v1 https://github.com/ParrotLab/amp-atlas.git
cd amp-atlas/app
npm install
npm run dev
```

**If you already have Atlas,** go to your `amp-atlas` folder first, then run:

```bash
git fetch origin
git checkout v1
cd app
npm install
npm run dev
```

You only need to do that once. After that, `git pull` keeps you on v1.

Then carry on with the v1 guides:

1. [Set up your account and first System](https://github.com/ParrotLab/amp-atlas/blob/v1/docs/user-guides/01-getting-started/04-account-and-first-system.md)
2. [A tour of the app](https://github.com/ParrotLab/amp-atlas/blob/v1/docs/user-guides/01-getting-started/05-app-tour.md)
3. [All the v1 guides](https://github.com/ParrotLab/amp-atlas/tree/v1/docs/user-guides)

---

## Make it yours

Atlas is open source. You can **use it, copy it and change it, or help improve it**. Your work
stays in your own GitHub repos, in plain documents, so you're never locked in. If you'd like to
help, start with
[CONTRIBUTING](https://github.com/ParrotLab/amp-atlas/blob/main/CONTRIBUTING.md).

---

**You should now have** Atlas open on your computer.
