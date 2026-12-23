import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SyncProgress } from '../../shared/company/membership'
import { makeAddSystem } from '../addSystem'
import { makeCompanyService, type CompanyDeps } from '../company'
import { openRepo, setAuthor } from '../git'
import { explainFailure } from '../systemCopies'

vi.mock('../logger', () => ({ logError: () => {}, logInfo: () => {} }))

const SETTINGS = 'larkspur-bakery/company_system'
const TEMPLATE = join(process.cwd(), 'templates/company')

let dir: string
let home: string
let allowed: string[]
let deps: CompanyDeps
const remote = (repo: string): string => join(dir, 'github', `${repo}.git`)
const work = (repo: string): string => join(dir, 'work', repo)

/** Save every change in a repo's working folder and send it to the pretend GitHub. */
async function send(repo: string): Promise<void> {
  const git = openRepo(work(repo))
  await git.add('-A')
  await git.commit('change')
  await git.raw(['push', remote(repo), 'main'])
}

async function makeRepo(repo: string, fill: (folder: string) => void): Promise<void> {
  mkdirSync(work(repo), { recursive: true })
  mkdirSync(remote(repo), { recursive: true })
  await openRepo(remote(repo)).init(['--bare', '-b', 'main'])
  await openRepo(work(repo)).init(['-b', 'main'])
  fill(work(repo))
  await send(repo)
}

/** GitHub's file listing, answered from the settings repo's working folder. */
const answer = (repos: object[]) => async (path: string): Promise<unknown> => {
  if (path.startsWith('/user/repos')) return repos
  const file = join(work(SETTINGS), path.split('/contents/')[1])
  if (!existsSync(file)) return null
  if (/\.ya?ml$/.test(file)) return { content: readFileSync(file).toString('base64') }
  return readdirSync(file, { withFileTypes: true }).map((e) => ({ name: e.name, type: e.isFile() ? 'file' : 'dir' }))
}
const REPO = { full_name: SETTINGS, name: 'company_system', private: true, archived: false }

const people = (): string => join(work(SETTINGS), 'config/people.yaml')
const edit = (file: string, from: string, to: string): void => writeFileSync(file, readFileSync(file, 'utf-8').replace(from, to))

beforeEach(async () => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'atlas company ')))
  home = join(dir, 'AMP Atlas')
  allowed = []
  setAuthor({ id: 1, login: 'larkspur-casey', name: 'Casey Lin' })
  deps = {
    home,
    dataDir: join(dir, 'data'),
    token: () => 'token',
    login: async () => 'Larkspur-Casey', // GitHub usernames ignore capitals
    get: answer([REPO]),
    allowFolder: (folder) => { allowed.push(folder) },
    addedFolder: (folder) => folder,
    urlOf: remote,
  }
  await makeRepo(SETTINGS, (folder) => cpSync(TEMPLATE, folder, { recursive: true }))
  for (const name of ['kitchen', 'orders']) {
    const repo = /repo: (.*)/.exec(readFileSync(join(TEMPLATE, `config/systems/${name}.yaml`), 'utf-8'))![1]
    await makeRepo(repo, (folder) => writeFileSync(join(folder, 'README.md'), `# ${name}`))
  }
})
afterEach(() => { setAuthor(null); rmSync(dir, { recursive: true, force: true }) })

const KITCHEN = 'larkspur-bakery/kitchen_system'

async function joined(service = makeCompanyService(deps)) {
  await service.status()
  expect(await service.join(SETTINGS)).toBe(true)
  return service
}

describe('finding a company', () => {
  it('shows the person’s role and only their systems', async () => {
    const status = await makeCompanyService(deps).status()
    expect(status).toMatchObject({
      state: 'found',
      memberships: [{ repo: SETTINGS, company: 'Larkspur Bakery', person: { name: 'Casey Lin', role: 'user' }, systems: [{ id: 'kitchen', repo: KITCHEN }], closed: [{ id: 'orders', name: 'Orders' }] }],
    })
  })

  it('says so when nobody has added the person', async () => {
    expect(await makeCompanyService({ ...deps, login: async () => 'stranger' }).status()).toEqual({ state: 'none', login: 'stranger' })
  })

  it('ignores a public repo with the same name', async () => {
    const service = makeCompanyService({ ...deps, get: answer([{ ...REPO, private: false }]) })
    expect(await service.status()).toMatchObject({ state: 'none' })
    expect(await service.join(SETTINGS)).toBe(false)
  })

  it('points at the mistake when the settings can’t be read', async () => {
    edit(people(), 'role: user', 'role: owner')
    const status = await makeCompanyService(deps).status()
    expect(status).toMatchObject({ state: 'broken', repo: SETTINGS })
    expect(status.state === 'broken' && status.problems[0]).toMatch(/^config\/people\.yaml, line \d+: /)
  })

  it('says GitHub can’t be reached instead of “not on a team”', async () => {
    expect(await makeCompanyService({ ...deps, get: async () => { throw new Error('offline') } }).status()).toEqual({ state: 'offline' })
  })

  it('opens without GitHub once joined, and never for somebody else', async () => {
    const service = await joined()
    await service.sync([], () => {})
    const offline = { ...deps, get: async () => { throw new Error('offline') } }
    expect(await makeCompanyService(offline).status()).toMatchObject({ state: 'joined', membership: { company: 'Larkspur Bakery' } })
    expect(await makeCompanyService({ ...offline, login: async () => 'larkspur-riley' }).status()).toEqual({ state: 'offline' })
  })
})

describe('keeping systems on this computer', () => {
  it('downloads the settings and the person’s systems, and allows only those folders', async () => {
    const service = await joined()
    const seen: SyncProgress[] = []
    expect(await service.sync([], (p) => seen.push(p))).toMatchObject({ ok: true })
    const folder = join(home, KITCHEN)
    expect(seen.at(-1)).toMatchObject({ settings: { state: 'ready' }, systems: [{ id: 'kitchen', state: 'ready', folder }] })
    expect(seen.at(-1)!.systems).toHaveLength(1)
    expect(existsSync(join(folder, 'README.md'))).toBe(true)
    expect(allowed).toEqual([folder])
    // The sign-in must never be written into the copy.
    expect(readFileSync(join(folder, '.git/config'), 'utf-8')).not.toMatch(/extraheader/i)
  })

  it('brings in what was published since', async () => {
    const service = await joined()
    await service.sync([], () => {})
    writeFileSync(join(work(KITCHEN), 'new.md'), 'new')
    await send(KITCHEN)
    await service.sync([], () => {})
    expect(existsSync(join(home, KITCHEN, 'new.md'))).toBe(true)
  })

  it('replaces a copy that stopped working and keeps the old files', async () => {
    const service = await joined()
    await service.sync([], () => {})
    const folder = join(home, KITCHEN)
    writeFileSync(join(folder, 'unsaved.md'), 'mine')
    rmSync(join(folder, '.git/HEAD'))
    const seen: SyncProgress[] = []
    await service.sync([], (p) => seen.push(p))
    expect(seen.at(-1)!.systems[0].state).toBe('ready')
    expect(existsSync(join(folder, 'README.md'))).toBe(true)
    const [aside] = readdirSync(join(home, 'Replaced copies'))
    expect(readFileSync(join(home, 'Replaced copies', aside, 'unsaved.md'), 'utf-8')).toBe('mine')
  })

  it('leaves a broken copy where it is when the new one can’t be downloaded', async () => {
    const service = await joined()
    await service.sync([], () => {})
    const folder = join(home, KITCHEN)
    rmSync(join(folder, '.git/HEAD'))
    rmSync(remote(KITCHEN), { recursive: true })
    const seen: SyncProgress[] = []
    await service.sync([], (p) => seen.push(p))
    expect(seen.at(-1)!.systems[0]).toMatchObject({ state: 'failed', message: expect.any(String) })
    expect(existsSync(join(folder, 'README.md'))).toBe(true)
    expect(readdirSync(dirname(folder)).filter((f) => f.endsWith('.downloading'))).toEqual([])
  })

  it('uses a copy the person already had instead of downloading a second one', async () => {
    const mine = join(dir, 'my kitchen')
    await openRepo(dir).clone(remote(KITCHEN), mine)
    const service = await joined()
    const seen: SyncProgress[] = []
    await service.sync([join(dir, 'gone'), mine], (p) => seen.push(p))
    expect(seen.at(-1)!.systems[0]).toMatchObject({ state: 'ready', folder: mine })
    expect(existsSync(join(home, KITCHEN))).toBe(false)
  })

  it('stops when the person is taken off the list', async () => {
    const service = await joined()
    await service.sync([], () => {})
    edit(people(), 'github: larkspur-casey', 'github: somebody-else')
    await send(SETTINGS)
    expect(await service.sync([], () => {})).toEqual({ ok: false, reason: 'removed' })
    expect(await service.status()).toEqual({ state: 'none', login: 'Larkspur-Casey' })
  })

  it('does nothing before a company is joined', async () => {
    expect(await makeCompanyService(deps).sync([], () => {})).toEqual({ ok: false, reason: 'not-joined' })
    expect(existsSync(home)).toBe(false)
  })
})

describe('adding a system', () => {
  const SHOP = 'larkspur-bakery/shop_system'
  const wanted = { repo: SHOP, name: 'Shop: front', summary: '', color: '#2563eb', manager: 'larkspur-morgan' }
  const listed = (full_name: string, more = {}) => ({ full_name, private: true, archived: false, pushed_at: '2026-01-05T10:00:00Z', ...more })

  async function asAdmin(login = 'larkspur-riley') {
    deps.login = async () => login
    deps.get = answer([REPO, listed(SHOP), listed(KITCHEN), listed('larkspur-bakery/old', { archived: true }), listed('someone-else/notes')])
    const service = await joined()
    await service.sync([], () => {})
    const put = vi.fn(async (path: string, body: object) => {
      const file = join(work(SETTINGS), path.split('/contents/')[1])
      if (existsSync(file)) throw new Error('GitHub 422')
      writeFileSync(file, Buffer.from((body as { content: string }).content, 'base64'))
      await send(SETTINGS)
    })
    const adding = makeAddSystem({ admin: service.admin, settings: service.fetchSettings, get: deps.get, put, copy: () => ({ home, token: 'token', urlOf: remote }) })
    return { service, adding, put }
  }
  const makeShop = () => makeRepo(SHOP, (folder) => {
    mkdirSync(join(folder, 'readmes'))
    writeFileSync(join(folder, 'README.md'), '# Shop')
    writeFileSync(join(folder, 'readmes/SYSTEM.md'), '# Shop')
    writeFileSync(join(folder, 'readmes/counter.md'), '# Counter')
    const playbook = join(folder, '.claude/skills/counter__open-the-shop-playbook')
    mkdirSync(playbook, { recursive: true })
    writeFileSync(join(playbook, 'SKILL.md'), '---\nname: counter__open-the-shop-playbook\n---\n# Steps\n')
  })

  it('offers only the company’s repos that aren’t systems yet, looks inside, and adds one for everyone', async () => {
    await makeShop()
    const { service, adding, put } = await asAdmin()
    expect((await adding.repos()).map((r) => r.repo)).toEqual([SHOP])

    const look = await adding.look(SHOP)
    expect(look.subSystems).toEqual([{ id: 'counter', name: 'Counter' }])
    expect(look.checks[0].problems.map((p) => p.message).join()).toContain('CLAUDE.md')
    expect(look.managers).toEqual([{ login: 'larkspur-riley', name: 'Riley Ash', sees: true }, { login: 'larkspur-morgan', name: 'Morgan Vale', sees: false }])
    expect(look.seenBy).toEqual(['Riley Ash'])
    expect(put).not.toHaveBeenCalled()

    expect(await adding.add(wanted)).toEqual({ id: 'shop' })
    const result = await service.sync([], () => {})
    expect(result.ok && result.membership.systems.find((s) => s.id === 'shop')).toMatchObject({ name: 'Shop: front', repo: SHOP, subSystems: 1, manager: 'Morgan Vale' })
  })

  it('says what the admin needs when GitHub refuses the change', async () => {
    await makeShop()
    const { adding, put } = await asAdmin()
    await adding.repos()
    await adding.look(SHOP)
    put.mockRejectedValue(new Error('GitHub 409 for x: {"message":"Repository rule violations found"}'))
    await expect(adding.add(wanted)).rejects.toThrow(/needs the Admin role on/)
  })

  it('is only for admins', async () => {
    const { adding } = await asAdmin('larkspur-morgan')
    await expect(adding.repos()).rejects.toThrow('Only an admin can do this.')
    await expect(adding.add(wanted)).rejects.toThrow('Only an admin can do this.')
  })

  it('refuses repos it didn’t offer, ones it hasn’t looked at, and settings that wouldn’t work', async () => {
    await makeShop()
    const { adding, put } = await asAdmin()
    await adding.repos()
    await expect(adding.look('larkspur-bakery/../../secrets')).rejects.toThrow(/can’t be added/)
    await expect(adding.add(wanted)).rejects.toThrow(/look at that repo first/)
    await adding.look(SHOP)
    await expect(adding.add({ ...wanted, manager: 'larkspur-casey' })).rejects.toThrow(/can’t be a manager/)
    expect(put).not.toHaveBeenCalled()
  })

  it('says when a repo is empty', async () => {
    mkdirSync(remote(SHOP), { recursive: true })
    await openRepo(remote(SHOP)).init(['--bare', '-b', 'main'])
    const { adding } = await asAdmin()
    await adding.repos()
    await expect(adding.look(SHOP)).rejects.toThrow(/empty/)
  })
})

describe('explaining a failed download', () => {
  it.each([
    ['remote: Repository not found.', /ask your admin/i],
    ['Could not resolve host: github.com', /connection/i],
    ['write error: No space left on device', /out of space/i],
    ['something else', /try again/i],
  ])('%s', (error, words) => { expect(explainFailure(new Error(error))).toMatch(words) })
})

describe('what the settings say about a folder', () => {
  it('finds the system by where it was downloaded from', async () => {
    const service = await joined()
    await service.sync([], () => {})
    expect(await service.settingsFor(join(home, KITCHEN))).toMatchObject({ id: 'kitchen', repo: KITCHEN })
    expect(await service.settingsFor(work(KITCHEN))).toBeUndefined()
    expect(await makeCompanyService({ ...deps, dataDir: join(dir, 'new') }).settingsFor(join(home, KITCHEN))).toBeUndefined()
  })

  it('gives the company’s own starting points, for its systems only', async () => {
    const service = await joined()
    await service.sync([], () => {})
    const standards = await service.standardsFor(join(home, KITCHEN))
    expect(standards.playbook).toContain('{{id}}')
    expect(Object.keys(standards)).toHaveLength(4)
    expect(await service.standardsFor(work(KITCHEN))).toEqual({})
  })
})
