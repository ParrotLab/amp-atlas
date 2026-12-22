/** What a new file can start from. Each is a Markdown file in the company's `config/standards` folder. */
export const STANDARDS = ['playbook', 'sop', 'project-pitch', 'project-braindump'] as const
export type Standard = (typeof STANDARDS)[number]

/** The ones a company wrote itself. Atlas uses its own for the rest. */
export type Standards = Partial<Record<Standard, string>>
