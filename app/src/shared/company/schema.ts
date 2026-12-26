import { z } from 'zod'

/** The newest settings format this version of Atlas understands. Raise it only for a change old versions would misread. */
export const FORMAT_VERSION = 1

const text = z.string().trim().min(1, { error: 'can’t be empty' })
const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { error: 'should be lowercase words joined with dashes, like “customer-support”' })
const login = z.string().regex(/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i, { error: 'should be a GitHub username, without the @' })
const repo = z.string().regex(/^[a-z\d][a-z\d-]*\/(?!\.{1,2}$)[\w.-]+$/i, { error: 'should be the owner and name of a GitHub repo, like “bakery/orders_system”' })
/** What a system can look like. Atlas has a drawing for each. */
export const SYSTEM_ICONS = [
  'anchor', 'bolt', 'book', 'briefcase', 'camera', 'chart', 'chat', 'clock', 'code', 'crown', 'diamond', 'doc', 'flask', 'folder', 'gear', 'globe', 'heart', 'home',
  'layers', 'leaf', 'light', 'map', 'megaphone', 'monitor', 'music', 'pencil', 'puzzle', 'rocket', 'shield', 'sparkle', 'star', 'target', 'trophy', 'users', 'wrench',
] as const
export type SystemIcon = (typeof SYSTEM_ICONS)[number]
const color = z.string().regex(/^#[0-9a-f]{6}$/i, { error: 'should be a color code in quotes, like “#8B2BFF”' })
/** A file inside the same repo. Never a way out of it. */
const file = z.string().regex(/^(?!\/)(?!.*(^|\/)\.\.(\/|$))[^\\]+$/, { error: 'should be a file inside this repo, like “company/logo.svg”' })
const secureUrl = z.url({ protocol: /^https$/, error: 'should be a web address that starts with https://' })
const timeZone = z.string().refine((zone) => {
  try { return !!new Intl.DateTimeFormat('en', { timeZone: zone }) } catch { return false }
}, { error: 'should be a time zone, like “America/Chicago”' })
const amount = z.number().min(0, { error: 'can’t be less than 0' })
const whole = amount.int({ error: 'should be a whole number' })

const version = z.literal(FORMAT_VERSION)

export const ROLES = ['user', 'manager', 'admin'] as const
const approver = z.enum(['manager', 'admin'])

const companyFile = z.strictObject({
  version,
  name: text,
  'time-zone': timeZone,
  logo: file.optional(),
  /** Where the Atlas server runs. Left out until there is one. */
  server: secureUrl.optional(),
  'stalled-after-days': whole.min(1, { error: 'should be at least 1' }).default(7),
})

const peopleFile = z.strictObject({
  version,
  people: z.array(z.strictObject({
    github: login,
    name: text,
    role: z.enum(ROLES),
    systems: z.union([z.literal('all'), z.array(id)], { error: 'should be “all” or a list of systems' }),
    /** Their Slack member ID, for inbox types that also send a message. Without it, none is sent. */
    slack: z.string().regex(/^[UW][A-Z0-9]{5,}$/, { error: 'should be a Slack member ID, like “U0123ABCD”' }).optional(),
  })).min(1, { error: 'needs at least one person' }),
})

const systemFile = z.strictObject({
  version,
  name: text,
  repo,
  color,
  /** Left out, Atlas gives it one that no other system has. */
  icon: z.enum(SYSTEM_ICONS, { error: `should be one of ${SYSTEM_ICONS.join(', ')}` }).optional(),
  summary: text.optional(),
  /** Who runs it: approves its drafts and gets its inbox items. */
  manager: login,
  'sub-systems': z.array(z.strictObject({
    id,
    name: text,
    /** Left out when the system's manager runs this too. */
    manager: login.optional(),
    /** Other names playbooks use for this sub-system. */
    'also-called': z.array(text).default([]),
  })).default([]),
  /** Where this system's own numbers can be read. Left out until it has some. */
  results: z.strictObject({
    url: secureUrl.optional(),
    file: file.optional(),
    /** After this many hours a number is shown as old. */
    'old-after-hours': whole.min(1, { error: 'should be at least 1' }).default(48),
  })
    .refine((r) => !!r.url !== !!r.file, { error: 'needs either a url or a file, not both' }).optional(),
  kpis: z.array(z.strictObject({
    metric: id,
    name: text,
    'sub-system': id.optional(),
    /** Left out when the sub-system's manager owns it. */
    owner: login.optional(),
    target: z.number().optional(),
    unit: z.enum(['number', 'percent', 'dollars', 'hours']).default('number'),
    better: z.enum(['higher', 'lower']).default('higher'),
  })).default([]),
})

const gatesFile = z.strictObject({
  version,
  /** Who can approve a draft when no gate below covers it. */
  default: approver.default('manager'),
  gates: z.array(z.strictObject({
    name: text,
    why: text.optional(),
    systems: z.union([z.literal('all'), z.array(id)], { error: 'should be “all” or a list of systems' }).default('all'),
    files: z.array(text).min(1, { error: 'needs at least one file or folder' }),
    /** A role, or the only people who can approve. */
    approvers: z.union([approver, z.array(login).min(1)], { error: 'should be “manager”, “admin” or a list of GitHub usernames' }),
  })).default([]),
})

const inboxRule = z.strictObject({
  /**
   * user: whoever made the draft or started the run. manager: whoever runs that sub-system, or
   * the system when it has no manager of its own. admin: every admin.
   */
  'goes-to': z.enum(ROLES),
  'due-in-days': amount.optional(),
  slack: z.boolean().default(false),
})
const inboxFile = z.strictObject({
  version,
  types: z.strictObject({
    approve: inboxRule,
    'take-action': inboxRule,
    question: inboxRule,
    'agent-issue': inboxRule,
  }),
})

/** Atlas doesn't use these anymore. A file can keep them, because older versions can't read it without them. */
const notUsed = z.unknown().optional()

const guardrailsFile = z.strictObject({
  version,
  spending: z.strictObject({
    'monthly-limit': amount,
    'one-run-limit': amount,
    /** What Ask Claude can use of the monthly limit. Left out, only the monthly limit applies. */
    'ask-claude-monthly-limit': amount.optional(),
    'alert-at-percent': notUsed,
  }),
  sending: z.strictObject({
    'most-people': notUsed,
    'most-per-hour': notUsed,
    'always-ask-when-sensitive': z.boolean(),
  }),
  agents: z.strictObject({
    'can-delete': z.boolean(),
    'can-pay': z.boolean(),
    'jobs-need-approved-project': z.boolean(),
  }),
})

/** How the company plans. Older versions of Atlas pass over this file. */
const planningFile = z.strictObject({
  version,
  /** Owning more projects in progress than this shows a note. It never stops anyone. */
  'most-active-projects': whole.min(1, { error: 'should be at least 1' }).default(5),
  /** Where the leadership meeting's briefs are kept. Only admins see them. Each one is named by its date. */
  briefs: z.strictObject({ system: id, folder: file }).optional(),
  /** An AI teammate outside Atlas that can take on part of a plan. */
  assistant: z.strictObject({
    name: text,
    /** Where to ask it, such as a Slack channel. */
    link: secureUrl,
    /** The only people who can send it work. */
    people: z.array(login).min(1, { error: 'needs at least one GitHub username' }),
  }).optional(),
})

export const SCHEMAS = {
  planning: planningFile,
  company: companyFile,
  people: peopleFile,
  system: systemFile,
  gates: gatesFile,
  inbox: inboxFile,
  guardrails: guardrailsFile,
}

type CamelKey<S> = S extends `${infer A}-${infer B}` ? `${A}${Capitalize<CamelKey<B>>}` : S
export type Camel<T> = T extends (infer I)[] ? Camel<I>[]
  : T extends object ? { [K in keyof T as CamelKey<K>]: Camel<T[K]> } : T

/** Settings files use dashes because people write them. Code uses camelCase. */
export function camel<T>(value: T): Camel<T> {
  if (Array.isArray(value)) return value.map(camel) as Camel<T>
  if (value === null || typeof value !== 'object') return value as Camel<T>
  return Object.fromEntries(Object.entries(value).map(([key, v]) => [
    key.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()), camel(v),
  ])) as Camel<T>
}

type FileOf<K extends keyof typeof SCHEMAS> = Omit<Camel<z.output<(typeof SCHEMAS)[K]>>, 'version'>

export type Role = (typeof ROLES)[number]
export type Person = FileOf<'people'>['people'][number]
/** `id` is the file's name, and what every other settings file calls the system. */
export type SystemConfig = FileOf<'system'> & { id: string }
export type Guardrails = FileOf<'guardrails'>
export type Company = FileOf<'company'> & {
  people: Person[]
  systems: SystemConfig[]
  approvals: FileOf<'gates'>
  /** Null when the company hasn't set them. Nothing may run by itself without guardrails. */
  inbox: FileOf<'inbox'>['types'] | null
  guardrails: Guardrails | null
  /** Left out when the company hasn't set any of it. */
  planning?: FileOf<'planning'>
}
