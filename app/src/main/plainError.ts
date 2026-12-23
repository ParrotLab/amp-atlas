/** An error whose message is already written for the person using Atlas. */
export class PlainError extends Error {}

const NO_ACCESS = 'You don’t have access to do this. Ask your admin to give you access.'

/** GitHub's refusal of a change to the settings repo, in words an admin of Atlas can act on. Null when it's about something else. */
export function settingsRefused(error: unknown, repo: string): PlainError | null {
  const text = String(error)
  if (/rate limit/i.test(text) || !/rule violations|protected branch|GH0(06|13)|GitHub (403|404)/i.test(text)) return null
  return new PlainError(`GitHub didn’t let you change the company’s settings. Your GitHub account needs the Admin role on ${repo}. Someone who has it can give it to you on GitHub.`)
}

/** What Git, GitHub and the computer say, and what it means for the person. The first match wins. */
const MEANINGS: [RegExp, string][] = [
  // Codes from the computer come first, because the rest of the text is a file name that could say anything.
  [/\bENOSPC\b|no space left/i, 'This computer is out of space. Free some up and try again.'],
  [/\b(ENOENT|ENOTDIR)\b/, 'That file or folder isn’t there anymore.'],
  [/\b(EACCES|EPERM|EBUSY)\b/, 'This computer won’t let Atlas change that file. Close it in other apps and try again.'],
  [/\b(EEXIST|ENOTEMPTY)\b/, 'Something with that name already exists there.'],
  [/\.lock'?:? File exists|another git process/i, 'Another app is using this system right now. Wait a moment and try again.'],
  [/a branch named .* already exists/i, 'There’s already a draft with that name. Pick another name.'],
  [/pathspec .* did not match|not a valid ref|unknown revision/i, 'That draft isn’t there anymore.'],
  [/would be overwritten|commit your changes or stash/i, 'You have edits that aren’t saved. Save your draft, then try again.'],

  [/rate limit/i, 'Atlas has asked for too much in a short time. Wait a few minutes and try again.'],
  [/(approve|request changes on) your own/i, 'You can’t review your own draft. Ask someone else to review it.'],
  [/not mergeable|merge conflict|head branch was modified/i, 'Someone changed this while it was in review. Open the draft to bring it up to date, then try again.'],
  [/approving review|review is required|review required/i, 'This needs an approval before it can be published.'],
  [/rule violations|protected branch|status check|GH0(06|13)|GitHub 405/i, 'Your company’s rules don’t allow this yet. Ask your admin for help.'],
  [/non-fast-forward|fetch first|\[rejected\]/i, 'This draft was also changed on another computer. Ask your admin to help bring the two together.'],
  [/authentication failed|could not read username|GitHub (403|404)|error: 403|permission to .* denied|repository .*not found/i, NO_ACCESS],
  [/could not resolve|could not read from remote|unable to access|fetch failed|timed? ?out|connection|network|ECONN|ENOTFOUND|GitHub (GraphQL )?5\d\d/i, 'Atlas couldn’t connect. Check your internet connection and try again.'],
]

/** Say what went wrong in words the person can act on. The original belongs in the log. */
export function plainError(error: unknown, otherwise = 'Something went wrong. Try again, and report it from Settings if it keeps happening.'): string {
  if (error instanceof PlainError) return error.message
  const text = String(error)
  return MEANINGS.find(([sign]) => sign.test(text))?.[1] ?? otherwise
}
