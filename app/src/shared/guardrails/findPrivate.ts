/** Something in a draft that shouldn't be there. What was found is never repeated in full. */
export interface PrivateThing {
  file: string
  line: number
  /** What it looks like, such as “a GitHub key”. */
  what: string
  /** Keys stop a draft from being sent. The rest is worth a look, because it might be fine. */
  level: 'key' | 'check'
  /** The first few characters, so the person can find it. */
  starts: string
}

/** Keys that can be recognized for certain, by how each company writes them. */
const KEYS: [what: string, pattern: RegExp][] = [
  ['a private key', /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/g],
  ['a Claude key', /\bsk-ant-[\w-]{20,}/g],
  ['an OpenAI key', /\bsk-(?:proj|svcacct|admin)-[\w-]{20,}|\bsk-[A-Za-z0-9]{40,}\b/g],
  ['a GitHub key', /\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bgithub_pat_\w{40,}/g],
  ['a Slack key', /\bxox[abeoprs]-[\w-]{12,}|\bxapp-\d-[\w-]{20,}/g],
  ['a Slack posting address', /https:\/\/hooks\.slack\.com\/(?:services|workflows|triggers)\/\w+\/\w+\/\w{8,}/g],
  ['an Airtable key', /\bpat[A-Za-z0-9]{14}\.[a-f0-9]{64}\b/g],
  ['an Amazon key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g],
  ['a Google key', /\bAIza[\w-]{35}|\bGOCSPX-[\w-]{20,}|\bya29\.[\w-]{30,}/g],
  ['a Stripe key', /\b[rs]k_live_[A-Za-z0-9]{16,}|\bwhsec_[A-Za-z0-9+/]{24,}/g],
  ['a SendGrid key', /\bSG\.[\w-]{16,}\.[\w-]{32,}/g],
  ['a HighLevel key', /\bpit-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\b/g],
  ['a ClickUp key', /\bpk_\d{5,}_[A-Z0-9]{32}\b/g],
  ['a Notion key', /\bntn_[A-Za-z0-9]{40,}\b|\bsecret_[A-Za-z0-9]{43}\b/g],
  ['a sign-in token', /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{20,}/g],
  ['a database address with its password', /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s:/@]+:(?!\*|<|\$|\[|password@|pass@)[^\s@]{6,}@/gi],
]

/** Samples in instructions, such as xoxb-your-token-here. */
const SAMPLE = /EXAMPLE|your[-_]|x{4}|placeholder|user:password/i

/** Something named like a password, given a value. */
const NAMED = /(?:password|passwd|secret|api[_ -]?key|access[_ -]?token|auth[_ -]?token|private[_ -]?key)["'`*]*\s*[:=]\s*["'`]?([^\s"'`,;)]{12,})/gi
/** Stand-ins, and code that reads the real value from somewhere safer. */
const STAND_IN = /[<>{}$[\]()]|\.\.\.|…|xxx|\*\*|example|placeholder|your[-_ ]|generate|change[-_ ]?me|replace|process\.|environ|getenv|^https?:|\//i
const looksRandom = (value: string): boolean => /\d/.test(value) && /[a-z]/i.test(value) && new Set(value).size >= 8

const SOCIAL_SECURITY = /(?<![\d-])(?!000|666|9)\d{3}-(?!00)\d{2}-(?!0000)\d{4}(?![\d-])/g
const CARD = /(?<![\w.-])(?:\d[ -]?){12,18}\d(?![\w.-])/g
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g
/** One address is usually a teammate or a contact. A list of them is usually customers. */
const MANY_EMAILS = 15

/** The check every real card number passes. */
function isCard(text: string): boolean {
  const digits = text.replace(/\D/g, '')
  if (!/^(?:4|5[1-5]|2[2-7]|3[47]|6(?:011|5))/.test(digits) || digits.length < 13 || digits.length > 16) return false
  if (new Set(digits).size < 4) return false
  const sum = [...digits].reverse().reduce((total, digit, i) => {
    const n = Number(digit) * (i % 2 ? 2 : 1)
    return total + (n > 9 ? n - 9 : n)
  }, 0)
  return sum % 10 === 0
}

export interface AddedLine { file: string; line: number; text: string }

/** Look for keys and private details in lines someone added. */
export function findPrivate(added: AddedLine[]): PrivateThing[] {
  const found: PrivateThing[] = []
  const emails = new Map<string, { line: number; addresses: Set<string> }>()
  for (const { file, line, text } of added) {
    const add = (what: string, level: PrivateThing['level'], value: string, show = 6): void => {
      found.push({ file, line, what, level, starts: `${value.slice(0, show)}…` })
    }
    let rest = text
    for (const [what, pattern] of KEYS) {
      rest = rest.replace(pattern, (value) => {
        if (what === 'a private key' || (/\d/.test(value) && !SAMPLE.test(value))) add(what, 'key', value)
        return ' '
      })
    }
    for (const [, value] of rest.matchAll(NAMED)) {
      if (!STAND_IN.test(value) && looksRandom(value)) add('a password or key', 'check', value, 3)
    }
    for (const [value] of rest.matchAll(SOCIAL_SECURITY)) add('a Social Security number', 'check', value, 1)
    for (const [value] of rest.matchAll(CARD)) if (isCard(value)) add('a card number', 'check', value, 4)
    for (const [address] of rest.matchAll(EMAIL)) {
      const seen = emails.get(file) ?? { line, addresses: new Set() }
      seen.addresses.add(address.toLowerCase())
      emails.set(file, seen)
    }
  }
  for (const [file, { line, addresses }] of emails) {
    if (addresses.size >= MANY_EMAILS) found.push({ file, line, what: `a list of ${addresses.size} email addresses`, level: 'check', starts: '' })
  }
  return found
}

/** “a GitHub key on line 12 of tools/send.py” */
export const describePrivate = (t: PrivateThing): string => `${t.what} on line ${t.line} of ${t.file}`
