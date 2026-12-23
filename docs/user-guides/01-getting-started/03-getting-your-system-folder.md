# Add a System to Atlas

**Most people can skip this guide.** When you join your company, Atlas downloads your Systems
for you and keeps them up to date. You never need to download files yourself.

Read on if you're an **admin** adding a new System for the company, or if you want to open a
**folder of your own**.

---

## Add a System for the whole company

Only admins can do this.

1. **Make the repo on GitHub first**, in the same GitHub account as
   your company's settings. Keep it private if it has
   company information in it, and tick **Add a README**, because Atlas can't add an empty repo.
2. In Atlas, open **Settings → Systems** and choose **+ Add a company system**.
3. **Repo:** pick it from the list and press **Check it**.
4. **Check:** Atlas shows the sub-systems, playbooks and agents it found, and anything that needs
   fixing. You can add it now and fix those later. The list stays on the System's **Overview**.
5. **Details:** give it a name, a sentence about what it does, a manager and a color. The manager
   is who approves its Drafts.
6. Press **Add to Atlas**.

People whose Systems are set to **All, including new ones** get it too, as long as they can open
the repo on GitHub. For everyone else, add it to their list in **Settings → People & roles**. See
[Bring a new teammate into Atlas](./06-onboard-a-teammate.md#change-what-someone-can-do).

---

## Open a folder of your own

Anyone can add a folder that only they see, such as a System you're trying out.

1. Open **Settings → Systems**. Choose **+ Add a folder of your own** if you're an admin, or
   **+ Add System** if you're not.
2. Give it a name, a color and an icon.
3. Choose the folder and save.

The folder has to be a copy of a GitHub repo, and you need to pick its **top folder**, not one
inside it. The free app [GitHub Desktop](https://desktop.github.com) can make that copy for you:
choose **File → Clone repository**, pick the repo, and press **Clone**.

To take it out again, press **Remove** next to it in **Settings → Systems**. Your files stay where
they are. A company System can't be removed there, because your company chooses those.

---

### Trouble here?

- **The repo isn't in the list.** Your GitHub account can't open it yet, or it's already in Atlas.
- **It says the repo is public.** Anyone on the internet can read a public repo. Make it private on
  GitHub if it has company information in it.
- **A teammate can't open the new System.** Check both places: their list in **People & roles**, and
  their access to the repo on GitHub.
