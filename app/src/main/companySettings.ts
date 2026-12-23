import { PlainError, settingsRefused } from './plainError'
import { ALWAYS_ASK_AT, COMPANY_FILES, editGuardrails, editPeople, GUARDRAILS_FILE, PEOPLE_FILE, runsNow, type CompanySettings } from '../shared/company/settingsEditor'
import { findPerson, readCompany, type Files } from '../shared/company/readCompany'
import type { Company, Guardrails, Person } from '../shared/company/schema'

export interface CompanySettingsDeps {
  /** The company and its settings repo. Throws unless the person is one of its admins. */
  admin: () => Promise<{ repo: string; login: string; company: Company }>
  /** The settings files as they are on GitHub now. */
  settings: (repo: string) => Promise<Files>
  get: (path: string) => Promise<unknown>
  put: (path: string, body: object) => Promise<unknown>
}

interface CommitInfo { commit: { message: string; author: { name: string; date: string } | null } }

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

/** “feat: add Orders” is “Add Orders” to people. */
const plainMessage = (message: string): string => {
  const first = message.split('\n')[0].replace(/^[a-z]+(\([^)]*\))?!?: /, '')
  return first.charAt(0).toUpperCase() + first.slice(1)
}

/** An admin's changes to the company's settings files. */
export function makeCompanySettings(deps: CompanySettingsDeps) {
  /** Settings that don't make sense can't be changed from here, because the result couldn't be checked. */
  const understood = (files: Files): Company => {
    const { company, problems } = readCompany(files)
    if (company) return company
    const wrong = problems.find((p) => p.level === 'error')
    throw new PlainError(`Your company’s settings need a fix first. ${wrong?.file}: ${wrong?.message}`)
  }

  const read = async (): Promise<CompanySettings> => {
    const { repo } = await deps.admin()
    const [files, commits, ...found] = await Promise.all([
      deps.settings(repo),
      deps.get(`/repos/${repo}/commits?per_page=1`) as Promise<CommitInfo[] | null>,
      ...COMPANY_FILES.map((f) => deps.get(`/repos/${repo}/contents/${f.path}`)),
    ])
    const company = understood(files)
    const last = commits?.[0]?.commit
    return {
      repo,
      server: company.server ?? null,
      people: company.people,
      systems: company.systems.map(({ id, name }) => ({ id, name })),
      guardrails: company.guardrails,
      written: COMPANY_FILES.filter((_, i) => found[i]).map((f) => f.path),
      lastChange: last?.author ? { what: plainMessage(last.message), who: last.author.name, when: last.author.date } : null,
    }
  }

  /** Change one settings file, after checking that they all still make sense with it. */
  const save = async (path: string, message: string, change: (source: string | null, company: Company, me: string) => Promise<string> | string): Promise<void> => {
    const { repo, login: me } = await deps.admin()
    const [files, file] = await Promise.all([
      deps.settings(repo),
      deps.get(`/repos/${repo}/contents/${path}`) as Promise<{ content: string; sha: string } | null>,
    ])
    const source = file && Buffer.from(file.content, 'base64').toString('utf-8')
    const now = source === null ? files : { ...files, [path]: source }
    const company = understood(now)
    if (findPerson(company.people, me)?.role !== 'admin') throw new PlainError('Only an admin can do this.')

    const content = await change(source, company, me)
    if (content === source) return
    const wrong = readCompany({ ...now, [path]: content }).problems.find((p) => p.level === 'error')
    if (wrong) throw new PlainError(wrong.file === path ? wrong.message : `${wrong.file}: ${wrong.message}`)
    try {
      await deps.put(`/repos/${repo}/contents/${path}`, {
        message,
        content: Buffer.from(content, 'utf-8').toString('base64'),
        // GitHub refuses the change if someone else saved the file since it was read.
        ...file && { sha: file.sha },
      })
    } catch (error) {
      // Checked first, because GitHub can answer a broken rule with the same number as a newer file.
      const refused = settingsRefused(error, repo)
      if (refused) throw refused
      if (/GitHub (409|422)/.test(String(error))) throw new PlainError('Someone else changed these settings just now. Try again.')
      throw error
    }
  }

  /** Change one person in people.yaml, or take them out with null. */
  const savePerson = (login: string, change: (company: Company, me: string) => Promise<Person | null> | Person | null, message: string): Promise<void> =>
    save(PEOPLE_FILE, message, async (source, company, me) => editPeople(source ?? '', login, await change(company, me)))

  const stillRuns = (company: Company, person: Person): void => {
    const runs = runsNow(company, person.github)
    if (runs.length) throw new PlainError(`${person.name} runs ${runs.join(', ')}. Choose a new manager for that in the company’s settings files first.`)
  }

  const addPerson = (person: Person): Promise<void> => savePerson(person.github, async (company) => {
    if (findPerson(company.people, person.github)) throw new PlainError(`@${person.github} is already in Atlas.`)
    if (!/^[a-z\d-]+$/i.test(person.github) || !await deps.get(`/users/${person.github}`)) {
      throw new PlainError(`There’s nobody on GitHub called “${person.github}”. Check the username.`)
    }
    return person
  }, `feat: add ${person.name}`)

  const changePerson = (person: Person): Promise<void> => savePerson(person.github, (company, me) => {
    const now = findPerson(company.people, person.github)
    if (!now) throw new PlainError(`${person.name} isn’t in the people list anymore.`)
    if (same(me, person.github) && person.role !== 'admin') throw new PlainError('You can’t change your own role. Ask another admin.')
    if (person.role === 'user') stillRuns(company, now)
    return person
  }, `feat: change ${person.name}`)

  const removePerson = (login: string): Promise<void> => savePerson(login, (company, me) => {
    const now = findPerson(company.people, login)
    if (same(me, login)) throw new PlainError('You can’t take yourself out. Ask another admin.')
    if (now) stillRuns(company, now)
    return null
  }, `feat: remove ${login}`)

  const changeGuardrails = (wanted: Guardrails): Promise<void> => save(GUARDRAILS_FILE, 'feat: change the guardrails', (source) => {
    if (wanted.sending.mostPeople >= ALWAYS_ASK_AT) throw new PlainError(`A message to ${ALWAYS_ASK_AT} or more people always needs an admin, so the most is ${ALWAYS_ASK_AT - 1}.`)
    return editGuardrails(source, wanted)
  })

  return { read, changeGuardrails, addPerson, changePerson, removePerson }
}
