# Company settings

Atlas reads this folder to learn about your company: which systems it has, who works on them, and who approves what. It lives in its own **private** repo.

Everything here describes **Larkspur Bakery**, a made-up company. Copy the folder into a new private repo, then replace the bakery with your own company. Replace every username in `config/people.yaml` first, because the ones here may belong to real people on GitHub.

| Folder or file | What it holds |
|---|---|
| `company/` | What every person and agent should know: mission, shared instructions, brand voice |
| `config/company.yaml` | Name, time zone, and when a draft counts as stalled |
| `config/people.yaml` | Each person's GitHub username, role and systems |
| `config/systems/` | One file for each system: its repo, color, sub-systems, managers and KPIs |
| `config/standards/` | What a new playbook, SOP or project starts with. Atlas fills in the words in `{{double braces}}` |
| `config/gates.yaml` | Which files need a certain person or role to approve them |
| `config/inbox.yaml` | Who gets each type of inbox item, and when it's due |
| `config/guardrails.yaml` | Spending limits, sending limits, and what agents may never do |
| `config/planning.yaml` | How many projects one person should own at once, where the leadership briefs are, and the AI teammate that can take on part of a plan |

`config/gates.yaml`, `config/inbox.yaml`, `config/guardrails.yaml` and `config/planning.yaml` can wait. Without gates, any manager can approve any draft. Without guardrails, no agent can run by itself.

If a file has a mistake, Atlas says which line to fix and keeps using the last settings that worked.

**Never put passwords, keys, pay or anyone's performance in this folder.**
