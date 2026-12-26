import type { ChatProposal } from '../../shared/api/ask'

/** Where to get the Claude app. */
export const GET_CLAUDE_URL = 'https://claude.ai/download'

const RULES = 'Never change the Live Version (the main branch) directly. Ask me before you send anything for approval, and never publish it yourself.'

/** What a person's own Claude needs to help with the draft they have open. */
export const draftForClaude = ({ title, branch, folder, file }: { title: string; branch: string; folder: string; file?: string }): string => [
  `Help me with my draft “${title}”.`,
  [`Folder on this computer: ${folder}`, `Branch: ${branch}`, ...(file ? [`The file I have open: ${file}`] : [])].join('\n'),
  `Read the README.md and CLAUDE.md in that folder first, and make every change in that folder. ${RULES}`,
  'What I want to change: ',
].join('\n\n')

/** Something Claude suggested in Ask Claude, to take to a draft. */
export const proposalForClaude = ({ title, why, system, files }: ChatProposal): string => [
  `Make this change in the ${system} system: ${title}`,
  why,
  `Start a new draft for it: a new branch from main, in its own folder. ${RULES}`,
  ...files.map(f => `${f.before === null ? 'New file' : 'All of the file'} ${f.path}:\n\n~~~~\n${f.after.trimEnd()}\n~~~~`),
].join('\n\n')
