import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readCompany, type Files } from '../../shared/company/readCompany'
import type { Person } from '../../shared/company/schema'
import { FIRST_GUARDRAILS } from '../../shared/company/settingsEditor'
import { makeCompanySettings } from '../companySettings'

const REPO = 'larkspur-bakery/company_system'
const PEOPLE = 'config/people.yaml'
const LIMITS = 'config/guardrails.yaml'
let dir: string
let me: string
const put = vi.fn<(path: string, body: object) => Promise<unknown>>()
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'settings-'))
  cpSync(join(process.cwd(), 'templates/company'), dir, { recursive: true })
  me = 'larkspur-riley'
})
afterEach(() => { rmSync(dir, { recursive: true, force: true }) })

const files = (): Files => Object.fromEntries(['config', 'config/systems'].flatMap((folder) => readdirSync(join(dir, folder))
  .filter((n) => n.endsWith('.yaml')).map((n) => [`${folder}/${n}`, readFileSync(join(dir, folder, n), 'utf-8')])))

function service(known: string[] = ['larkspur-jo']) {
  put.mockReset()
  return makeCompanySettings({
    admin: async () => ({ repo: REPO, login: me, company: readCompany(files()).company! }),
    settings: async () => files(),
    put,
    get: async (path) => {
      if (path.startsWith('/users/')) return known.includes(path.slice(7)) ? {} : null
      if (path.includes('/commits')) return [{ commit: { message: 'feat: add Orders\n\nmore', author: { name: 'Riley Ash', date: '2026-01-05T10:00:00Z' } } }]
      try { return { sha: 'abc', content: readFileSync(join(dir, path.split('/contents/')[1])).toString('base64') } } catch { return null }
    },
  })
}
const lines = (text: string) => text.split('\n')
/** The lines the last save took out and put in. */
function saved(file = PEOPLE) {
  const [path, body] = put.mock.calls[0] as [string, { content: string; sha: string }]
  expect(path).toBe(`/repos/${REPO}/contents/${file}`)
  expect(body.sha).toBe('abc')
  const before = lines(files()[file])
  const text = Buffer.from(body.content, 'base64').toString('utf-8')
  const after = lines(text)
  return { text, out: before.filter((l) => !after.includes(l)), in: after.filter((l) => !before.includes(l)) }
}
const casey: Person = { github: 'larkspur-casey', name: 'Casey Lin', role: 'user', systems: ['kitchen'] }
const jo: Person = { github: 'larkspur-jo', name: 'Jo Park', role: 'user', systems: ['kitchen', 'orders'] }

describe('the company’s settings', () => {
  it('shows what is on GitHub now', async () => {
    rmSync(join(dir, 'company/brand.md'))
    const settings = await service().read()
    expect(settings).toMatchObject({ repo: REPO, server: null, systems: [{ id: 'kitchen', name: 'Kitchen' }, { id: 'orders' }], lastChange: { what: 'Add Orders', who: 'Riley Ash' } })
    expect(settings.people).toHaveLength(3)
    expect(settings.written).toEqual(['company/mission.md', 'company/instructions.md', 'config/standards/playbook.md'])
  })

  it('changes only the lines that changed, and keeps the notes', async () => {
    await service().changePerson({ ...casey, role: 'manager' })
    expect(saved().out).toEqual(['    role: user'])
    expect(saved().text).toContain('github: larkspur-casey\n    name: Casey Lin\n    role: manager\n    systems: [kitchen]\n')
    await service().changePerson({ ...casey, systems: ['kitchen', 'orders'] })
    expect(saved()).toMatchObject({ out: ['    systems: [kitchen]'], in: ['    systems: [kitchen, orders]'] })
    await service().changePerson(casey)
    expect(put).not.toHaveBeenCalled()
  })

  it('adds someone GitHub knows, once', async () => {
    await service().addPerson(jo)
    expect(saved()).toMatchObject({ out: [], in: ['  - github: larkspur-jo', '    name: Jo Park', '    systems: [kitchen, orders]'] })
    await expect(service([]).addPerson(jo)).rejects.toThrow(/nobody on GitHub called “larkspur-jo”/)
    await expect(service().addPerson({ ...jo, github: '../../repos' })).rejects.toThrow(/nobody on GitHub/)
    await expect(service().addPerson({ ...casey, github: 'Larkspur-Casey' })).rejects.toThrow(/already in Atlas/)
    await expect(service().addPerson({ ...jo, systems: ['garden'] })).rejects.toThrow(/no system called “garden”/)
  })

  it('takes someone out', async () => {
    await service().removePerson('larkspur-casey')
    expect(saved()).toMatchObject({ out: ['  - github: larkspur-casey', '    name: Casey Lin', '    role: user', '    systems: [kitchen]'], in: [] })
  })

  it('protects the last way in, and what people run', async () => {
    const riley: Person = { github: 'larkspur-riley', name: 'Riley Ash', role: 'manager', systems: 'all' }
    await expect(service().changePerson(riley)).rejects.toThrow(/your own role/)
    await expect(service().removePerson('larkspur-riley')).rejects.toThrow(/take yourself out/)
    await expect(service().removePerson('larkspur-morgan')).rejects.toThrow(/Morgan Vale runs Stock in Kitchen/)
    await expect(service().changePerson({ github: 'larkspur-morgan', name: 'Morgan Vale', role: 'user', systems: ['orders'] })).rejects.toThrow(/Morgan Vale runs Stock in Kitchen/)
    me = 'larkspur-morgan' // Their role changed since this computer's copy was made.
    await expect(service().removePerson('larkspur-casey')).rejects.toThrow('Only an admin can do this.')
    expect(put).not.toHaveBeenCalled()
  })

  it('changes a limit and keeps the notes', async () => {
    await service().changeGuardrails({ ...FIRST_GUARDRAILS, spending: { ...FIRST_GUARDRAILS.spending, monthlyLimit: 350.5 } })
    expect(saved(LIMITS)).toMatchObject({ out: ['  monthly-limit: 200'], in: ['  monthly-limit: 350.5'] })
    await service().changeGuardrails(FIRST_GUARDRAILS)
    expect(put).not.toHaveBeenCalled()
    await expect(service().changeGuardrails({ ...FIRST_GUARDRAILS, sending: { ...FIRST_GUARDRAILS.sending, mostPeople: 50 } })).rejects.toThrow(/always needs an admin/)
    await expect(service().changeGuardrails({ ...FIRST_GUARDRAILS, spending: { ...FIRST_GUARDRAILS.spending, monthlyLimit: -1 } })).rejects.toThrow(/monthly-limit/)
  })

  it('writes the limits when there are none', async () => {
    rmSync(join(dir, LIMITS))
    await service().changeGuardrails(FIRST_GUARDRAILS)
    const [path, body] = put.mock.calls[0] as [string, { content: string; sha?: string }]
    expect(body.sha).toBeUndefined()
    const { company } = readCompany({ ...files(), [path.split('/contents/')[1]]: Buffer.from(body.content, 'base64').toString('utf-8') })
    expect(company?.guardrails).toEqual(FIRST_GUARDRAILS)
  })

  it('says when someone else saved first', async () => {
    const editing = service()
    put.mockRejectedValue(new Error('GitHub 409 for people.yaml'))
    await expect(editing.changePerson({ ...casey, role: 'manager' })).rejects.toThrow(/Someone else changed/)
  })

  it.each([
    'GitHub 409 for people.yaml: {"message":"Repository rule violations found\\n\\nChanges must be made through a pull request."}',
    'GitHub 422 for people.yaml: {"message":"Repository rule violations found"}',
    'GitHub 404 for people.yaml: {"message":"Not Found"}',
  ])('says what an Atlas admin needs on GitHub when it refuses: %s', async (answer) => {
    const editing = service()
    put.mockRejectedValue(new Error(answer))
    await expect(editing.changePerson({ ...casey, role: 'manager' })).rejects.toThrow(`needs the Admin role on ${REPO}`)
  })

  it('doesn’t blame access when GitHub is only busy', async () => {
    const editing = service()
    put.mockRejectedValue(new Error('GitHub 403 for people.yaml: {"message":"API rate limit exceeded"}'))
    await expect(editing.changePerson({ ...casey, role: 'manager' })).rejects.toThrow(/rate limit/)
  })
})
