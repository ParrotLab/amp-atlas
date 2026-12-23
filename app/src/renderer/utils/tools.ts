const BUILT_IN: Record<string, string> = {
  Read: 'Read files', Glob: 'Read files', Grep: 'Read files', LS: 'Read files', Edit: 'Change files', Write: 'Change files', MultiEdit: 'Change files',
  Bash: 'Run commands', WebSearch: 'Search the web', WebFetch: 'Read web pages', Agent: 'Start other agents', Task: 'Start other agents',
}

/** An agent's tools in words, once each: “mcp__desk_mail__send” becomes “Desk mail”. */
export function toolNames(tools: string[]): string[] {
  return [...new Set(tools.map(tool => {
    const connector = /^mcp__(?:claude_ai_)?(.+?)(?:__.*)?$/.exec(tool)?.[1]
    if (!connector) return BUILT_IN[tool.replace(/\(.*$/, '')] ?? tool
    const words = connector.replace(/[-_]+/g, ' ').replace(/ mcp$/i, '').trim()
    return words.charAt(0).toUpperCase() + words.slice(1)
  }))]
}

/** Only the tools outside this computer, such as Slack. */
export const connectedTools = (tools: string[]): string[] => toolNames(tools.filter(t => t.startsWith('mcp__')))
