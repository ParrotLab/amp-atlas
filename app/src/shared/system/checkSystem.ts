import type { System } from './readSystem'

export interface HealthProblem {
  /** What to open to fix it, by its path inside the system. Null when something is missing altogether. */
  file: string | null
  message: string
}

/** One thing Atlas looked at in a system, with whatever it found. */
export interface HealthCheck { about: string; problems: HealthProblem[] }

/** Another system, to find playbooks that live in both. */
export interface OtherSystem { name: string; system: Pick<System, 'playbooks' | 'agents'> }

/** What every system has, so people and agents know where to look. */
const STANDARD = [
  { path: 'README.md', why: 'people start there' },
  { path: 'CLAUDE.md', why: 'Claude starts there' },
  { path: 'readmes/SYSTEM.md', why: 'it says how the system works' },
]
const FOLDERS = [
  { path: 'reference', why: 'finished guides live there' },
  { path: 'work', why: 'projects live there' },
]

const KEEP_ONE = 'Keep one, so a change only has to be made once.'

/** A playbook's name without its sub-system or ending, which older ones may not have. */
const plainName = (id: string): string => id.replace(/^.*?__/, '').replace(/-(?:playbook|sop)$/, '').toLowerCase()

const listed = (items: string[]): string => items.length < 3 ? items.join(' and ') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`

/**
 * Look a whole system over: missing files, playbooks with two homes, and agents that name playbooks
 * that aren't there. `files` is every file in the system.
 */
export function checkSystem(system: System, files: string[], others: OtherSystem[] = []): HealthCheck[] {
  const have = new Set(files.map((f) => f.toLowerCase()))
  const playbooks = new Map(system.playbooks.map((p) => [p.id, p]))
  const loose = system.playbooks.filter((p) => !p.subSystem)

  const standard: HealthProblem[] = [
    ...STANDARD.filter((s) => !have.has(s.path.toLowerCase())).map((s) => ({ file: null, message: `There’s no ${s.path}. Every system has one, because ${s.why}.` })),
    ...FOLDERS.filter((s) => !files.some((f) => f.startsWith(`${s.path}/`))).map((s) => ({ file: null, message: `There’s no ${s.path} folder. Every system has one, because ${s.why}.` })),
    ...system.subSystems.filter((s) => !s.readme).map((s) => ({ file: null, message: `${s.name} has no page in readmes that explains it.` })),
  ]

  const alsoIn = (has: (o: OtherSystem) => boolean): string[] => others.filter(has).map((o) => o.name)
  const twice = [
    ...system.playbooks.flatMap((p, i): HealthProblem[] => {
      const name = plainName(p.id)
      // Two sub-systems can each have their own “Draft answer”. One of them without a sub-system is a leftover.
      const copy = system.playbooks.slice(i + 1).find((o) => plainName(o.id) === name && (o.subSystem === p.subSystem || !o.subSystem || !p.subSystem))
      const elsewhere = alsoIn((o) => o.system.playbooks.some((q) => plainName(q.id) === name))
      return [
        ...copy ? [{ file: p.path, message: `${p.name} is here twice, as ${p.id} and ${copy.id}. ${KEEP_ONE}` }] : [],
        ...elsewhere.length ? [{ file: p.path, message: `${p.name} is in ${listed(elsewhere)} too. ${KEEP_ONE}` }] : [],
      ]
    }),
    ...system.agents.flatMap((a): HealthProblem[] => {
      const elsewhere = alsoIn((o) => o.system.agents.some((b) => b.id === a.id))
      return elsewhere.length ? [{ file: a.path, message: `${a.name} is in ${listed(elsewhere)} too. ${KEEP_ONE}` }] : []
    }),
  ]

  return [
    { about: 'The standard files are there', problems: standard },
    { about: 'Every playbook and agent has one home', problems: twice },
    {
      about: 'Agents only name playbooks that exist',
      problems: system.agents.flatMap((a) => {
        const gone = [...new Set(a.playbooks)].filter((id) => !playbooks.has(id))
        return gone.length ? [{ file: a.path, message: `${a.name} runs ${listed(gone)}, which ${gone.length > 1 ? 'aren’t' : 'isn’t'} in this system.` }] : []
      }),
    },
    { about: 'Playbooks say which sub-system they’re in', problems: loose.map((p) => ({ file: p.path, message: `${p.name} doesn’t say which sub-system it’s part of.` })) },
    {
      about: 'Playbooks say if they run by themselves',
      problems: system.playbooks.filter((p) => p.kind === 'playbook' && !p.runMode).map((p) => ({ file: p.path, message: `${p.name} has no run mode.` })),
    },
    { about: 'Properties can be read', problems: system.needsFixing.map((file) => ({ file, message: 'The properties aren’t written correctly. Often it’s a colon in a line that needs quotes.' })) },
  ]
}
