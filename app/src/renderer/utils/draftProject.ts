/** The project a draft is for, when the draft is in another system and can't hold the project's own record of it. */
export interface DraftProject { system: string; path: string; title: string }

/** The line a review says it with, so it shows up on the project for everyone. */
const line = ({ system, path, title }: DraftProject): string => `Project: ${title.replace(/\s+/g, ' ')} (${system}/${path})`

export const withProject = (description: string, project: DraftProject | undefined): string =>
  !project || projectIn(description) ? description : `${description.trim()}\n\n${line(project)}`.trim()

/** The project a review's text says it's for, as its system and path. */
export const projectIn = (description: string): string | null => /^Project: .+ \(([^/\s()]+\/work\/[^()]+)\)\s*$/m.exec(description)?.[1] ?? null

export const keyOf = ({ system, path }: Pick<DraftProject, 'system' | 'path'>): string => `${system}/${path}`
