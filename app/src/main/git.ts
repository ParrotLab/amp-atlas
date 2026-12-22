import { resolveGitDir, setupEnvironment } from 'dugite'
import { delimiter, join } from 'path'
import { simpleGit, type SimpleGit, type SimpleGitOptions } from 'simple-git'

/** The signed-in GitHub person. Everything saved in Atlas carries their name. */
export interface Author {
  id: number
  login: string
  name: string | null
}

let author: Author | null = null
export function setAuthor(person: Author | null): void { author = person }

/** GitHub's private address for a person, so nobody's real email ends up in a repo's history. */
const privateEmail = ({ id, login }: Author): string => `${id}+${login}@users.noreply.github.com`

/** Variables that change which programs Git starts, or which settings it reads. */
const TAKES_OVER_GIT = /^(GIT_(?!SSL_CAINFO$).*|EDITOR|VISUAL|PAGER|SSH_ASKPASS|LOCAL_GIT_DIRECTORY|PREFIX)$/

/** What Git runs with: the copy that comes with Atlas, whatever this computer has installed. */
export function gitEnvironment(from: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const own = Object.fromEntries(Object.entries(from).filter(([key, value]) => value !== undefined && !TAKES_OVER_GIT.test(key)))
  const { env } = setupEnvironment({
    // Never wait for a password nobody can see a prompt for.
    GIT_TERMINAL_PROMPT: '0',
    ...(author && {
      GIT_AUTHOR_NAME: author.name || author.login,
      GIT_AUTHOR_EMAIL: privateEmail(author),
      GIT_COMMITTER_NAME: author.name || author.login,
      GIT_COMMITTER_EMAIL: privateEmail(author),
    }),
  }, own)
  const programs = join(resolveGitDir(undefined), process.platform === 'win32' ? 'cmd' : 'bin')
  return { ...env, PATH: [programs, env.PATH].filter(Boolean).join(delimiter) } as Record<string, string>
}

/** Work with the files in a folder. Everything Atlas does with Git goes through here. */
export function openRepo(folder: string, options: Partial<SimpleGitOptions> = {}): SimpleGit {
  return simpleGit(folder, {
    ...options,
    // simple-git refuses these variables because they could come from anywhere. Here they only
    // ever come from `gitEnvironment`, which drops any that were already set.
    unsafe: { allowUnsafeConfigPaths: true, allowUnsafeTemplateDir: true },
  }).env(gitEnvironment())
}
