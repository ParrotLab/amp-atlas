import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadCompany } from '../loadCompany'
import { findPerson, readCompany, systemsFor, type Files } from '../readCompany'

const TEMPLATE = join(process.cwd(), 'templates/company')

function template(): Files {
  const files: Files = {}
  for (const part of ['config', 'config/systems']) {
    for (const e of readdirSync(join(TEMPLATE, part), { withFileTypes: true })) {
      if (e.isFile()) files[`${part}/${e.name}`] = readFileSync(join(TEMPLATE, part, e.name), 'utf-8')
    }
  }
  return files
}

/** The template with one piece of text swapped, and what Atlas says about it. */
function change(file: string, from: string, to: string) {
  const files = template()
  if (!files[file].includes(from)) throw new Error(`“${from}” isn’t in ${file}`)
  files[file] = files[file].replace(from, to)
  const { company, problems } = readCompany(files)
  return { company, problems, first: problems[0] && `${problems[0].file}:${problems[0].line} ${problems[0].message}` }
}

const people = 'config/people.yaml'
const orders = 'config/systems/orders.yaml'

describe('the made-up company', () => {
  it('reads with nothing to fix', () => {
    const { company, problems } = readCompany(template())
    expect(problems).toEqual([])
    expect(company).toMatchObject({ name: 'Larkspur Bakery', timeZone: 'America/Chicago', stalledAfterDays: 7 })
    expect(company!.systems.map((s) => s.id)).toEqual(['kitchen', 'orders'])
    expect(company!.systems[1].subSystems[1]).toEqual({ id: 'customer-care', name: 'Customer care', alsoCalled: ['support'] })
    expect(company!.systems[1].kpis[1]).toMatchObject({ better: 'lower', target: 4, subSystem: 'customer-care' })
    expect(company!.approvals.gates[1]).toMatchObject({ name: 'Allergies', systems: 'all', approvers: ['larkspur-riley'] })
    expect(company!.guardrails!.sending).toEqual({ alwaysAskWhenSensitive: true })
    expect(company!.inbox!.agentIssue).toEqual({ goesTo: 'manager', dueInDays: 1, slack: true })
  })

  it('finds a person whatever the capital letters, and only their systems', () => {
    const { company } = readCompany(template())
    const casey = findPerson(company!.people, 'Larkspur-Casey')!
    expect(casey.name).toBe('Casey Lin')
    expect(systemsFor(company!, casey).map((s) => s.id)).toEqual(['kitchen'])
    expect(systemsFor(company!, company!.people[0])).toHaveLength(2)
    expect(findPerson(company!.people, 'stranger')).toBeUndefined()
  })

  it('works without the files that can wait, and never invents guardrails', () => {
    const files = template()
    for (const f of ['gates', 'inbox', 'guardrails']) delete files[`config/${f}.yaml`]
    const { company, problems } = readCompany(files)
    expect(problems).toEqual([])
    expect(company).toMatchObject({ approvals: { default: 'manager', gates: [] }, inbox: null, guardrails: null })
  })
})

describe('what Atlas says about a mistake', () => {
  it.each([
    [people, 'role: manager', 'role: boss', `${people}:16 “role” should be “user”, “manager” or “admin”. It says “boss”.`],
    [people, '    role: manager\n', '', `${people}:14 “role” is missing.`],
    [people, 'name: Morgan Vale', 'name:', `${people}:15 “name” is empty.`],
    [people, 'github: larkspur-casey', 'github: "@casey"', `${people}:19 “github” should be a GitHub username, without the @. It says “@casey”.`],
    [people, 'github: larkspur-casey', 'github: 1234', `${people}:19 “github” should be text. It says “1234”.`],
    [people, 'systems: all', 'systems: orders', `${people}:12 “systems” should be “all” or a list of systems. It says “orders”.`],
    [people, 'systems: [kitchen]', 'systems: [kichen]', `${people}:22 There’s no system called “kichen”. Did you mean “kitchen”?`],
    [orders, 'manager: larkspur-morgan', 'manager: larkspur-morgen', `${orders}:6 “larkspur-morgen” isn’t in people.yaml. Did you mean “larkspur-morgan”?`],
    [orders, 'manager: larkspur-morgan', 'manager: larkspur-casey', `${orders}:6 Casey Lin can’t be a manager here because their role is “user”.`],
    [orders, 'target: 4', 'owner: larkspur-morgen', `${orders}:26 “larkspur-morgen” isn’t in people.yaml. Did you mean “larkspur-morgan”?`],
    [people, 'github: larkspur-casey', 'github: Larkspur-Morgan', `${people}:19 “Larkspur-Morgan” is here twice. Keep one.`],
    [people, 'role: admin', 'role: manager', `${people}:8 At least one person needs the role “admin”.`],
    [people, 'name: Riley Ash', 'name: Riley: Ash', `${people}:10 Atlas can’t read this line. Check the spacing, and put quotes around text that has a colon in it.`],
    [orders, 'name: Orders\n', 'name: Orders\nname: Sales\n', `${orders}:3 The same setting is here twice. Keep one.`],
    [orders, 'color: "#8B2BFF"', 'color: #8B2BFF', `${orders}:4 “color” is empty.`],
    [orders, 'larkspur-bakery/orders_system', 'https://github.com/larkspur-bakery/orders_system', `${orders}:3 “repo” should be the owner and name of a GitHub repo, like “bakery/orders_system”. It says “https://github.com/larkspur-bakery/orders_system”.`],
    [orders, 'larkspur-bakery/orders_system', 'larkspur-bakery/kitchen_system', `${orders}:3 “larkspur-bakery/kitchen_system” is already used by Kitchen.`],
    [orders, 'sub-system: customer-care', 'sub-system: customer-car', `${orders}:25 Orders has no sub-system called “customer-car”. Did you mean “customer-care”?`],
    [orders, 'also-called: [support]', 'also-called: [order-desk]', `${orders}:12 “order-desk” is used by two sub-systems.`],
    [orders, 'version: 1', 'version: 2', `${orders}:1 This file needs a newer version of Atlas. Update Atlas to use it.`],
    ['config/company.yaml', 'America/Chicago', 'Chicago', 'config/company.yaml:3 “time-zone” should be a time zone, like “America/Chicago”. It says “Chicago”.'],
    ['config/company.yaml', '# server: https:', 'server: http:', 'config/company.yaml:6 “server” should be a web address that starts with https://. It says “http://atlas.example.com”.'],
    ['config/company.yaml', 'stalled-after-days: 7', 'logo: ../secret.png', 'config/company.yaml:4 “logo” should be a file inside this repo, like “company/logo.svg”. It says “../secret.png”.'],
    ['config/gates.yaml', '[larkspur-riley]', '[larkspur-rily]', 'config/gates.yaml:16 “larkspur-rily” isn’t in people.yaml. Did you mean “larkspur-riley”?'],
    ['config/inbox.yaml', 'goes-to: manager', 'goes-to: owner', 'config/inbox.yaml:9 “goes-to” should be “user”, “manager” or “admin”. It says “owner”.'],
    ['config/guardrails.yaml', 'can-delete: false', 'can-delete: "no"', 'config/guardrails.yaml:13 “can-delete” should be “true” or “false”. It says “no”.'],
  ])('%s: %s', (file, from, to, says) => {
    const { company, first } = change(file, from, to)
    expect(first).toBe(says)
    expect(company).toBeNull()
  })

  it('still reads guardrails with the limits Atlas no longer uses', () => {
    const { company, problems } = change('config/guardrails.yaml', 'sending:\n', 'sending:\n  most-people: 20\n  most-per-hour: 10\n')
    expect(problems).toEqual([])
    expect(company!.guardrails).not.toBeNull()
  })

  it('ignores a setting it doesn’t know, and says so', () => {
    const { company, problems, first } = change(orders, 'also-called: [support]', 'also-caled: [support]')
    expect(first).toBe(`${orders}:15 Atlas doesn’t know the setting “also-caled”, so it’s ignored. Did you mean “also-called”?`)
    expect(problems).toHaveLength(1)
    expect(problems[0].level).toBe('warning')
    expect(company!.systems[1].subSystems[1].alsoCalled).toEqual([])
  })

  it('names a missing file, an empty one, and a company with no systems', () => {
    const files = template()
    delete files[people]
    expect(readCompany(files).problems[0]).toMatchObject({ file: people, message: 'This file is missing. Atlas can’t open the company without it.' })
    expect(readCompany({ ...template(), [people]: '' }).problems[0].message).toBe('This file is empty.')
    const none = Object.fromEntries(Object.entries(template()).filter(([f]) => !f.includes('systems/')))
    expect(readCompany(none).problems[0].message).toBe('There are no systems yet. Add one file for each system.')
  })
})

describe('loading from a folder', () => {
  let dir: string
  const lastGood = () => join(dir, 'state', 'last-good.json')
  const repo = () => join(dir, 'repo')
  const put = (file: string, text: string) => writeFileSync(join(repo(), file), text)

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'atlas-company-'))
    mkdirSync(join(repo(), 'config/systems'), { recursive: true })
    for (const [file, text] of Object.entries(template())) put(file, text)
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  it('keeps the last good settings when a file breaks, then uses the fixed one', () => {
    expect(loadCompany(repo(), lastGood())).toMatchObject({ company: { name: 'Larkspur Bakery' }, problems: [], usingLastGood: null })
    expect(statSync(lastGood()).mode & 0o077).toBe(0)

    put('config/company.yaml', 'version: 1\nname: Broken\n')
    const broken = loadCompany(repo(), lastGood())
    expect(broken.company!.name).toBe('Larkspur Bakery')
    expect(broken.usingLastGood!.savedAt).toMatch(/^\d{4}-/)
    expect(broken.problems[0].message).toBe('“time-zone” is missing.')

    put('config/company.yaml', 'version: 1\nname: Fixed\ntime-zone: Europe/Paris\n')
    expect(loadCompany(repo(), lastGood())).toMatchObject({ company: { name: 'Fixed' }, usingLastGood: null })
  })

  it('has no company when the settings never worked', () => {
    put('config/company.yaml', 'version: 1\n')
    expect(loadCompany(repo(), lastGood())).toMatchObject({ company: null, usingLastGood: null })
  })

  it('doesn’t follow a link out of the folder', () => {
    writeFileSync(join(dir, 'outside.yaml'), template()[orders])
    symlinkSync(join(dir, 'outside.yaml'), join(repo(), 'config/systems/linked.yaml'))
    expect(loadCompany(repo(), lastGood()).company!.systems.map((s) => s.id)).toEqual(['kitchen', 'orders'])
  })
})
