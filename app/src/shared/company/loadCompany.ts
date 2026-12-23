import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import type { Problem } from './readFile'
import { readCompany, type Files } from './readCompany'
import type { Company } from './schema'

export interface LoadedCompany {
  company: Company | null
  /** What needs fixing in the files as they are now, even while the last good settings are in use. */
  problems: Problem[]
  /** Set when the current files are broken and these settings are older. */
  usingLastGood: { savedAt: string } | null
}

/** The settings files in a company's folder. Links are skipped, so nothing outside the folder is ever read. */
function collect(folder: string): Files {
  const files: Files = {}
  for (const part of ['config', 'config/systems']) {
    let entries
    try { entries = readdirSync(join(folder, part), { withFileTypes: true }) } catch { continue }
    for (const entry of entries) {
      if (entry.isFile() && /\.ya?ml$/.test(entry.name)) files[`${part}/${entry.name}`] = readFileSync(join(folder, part, entry.name), 'utf-8')
    }
  }
  return files
}

/**
 * Read a company's settings from its folder. Good settings are remembered in `lastGoodFile`, so a
 * mistake in a file never locks people out. The files are kept as written, not as read, so a newer
 * Atlas can read them again its own way.
 */
export function loadCompany(folder: string, lastGoodFile: string): LoadedCompany {
  const files = collect(folder)
  const { company, problems } = readCompany(files)
  if (company) {
    try {
      mkdirSync(dirname(lastGoodFile), { recursive: true })
      writeFileSync(`${lastGoodFile}.tmp`, JSON.stringify({ savedAt: new Date().toISOString(), files }), { mode: 0o600 })
      renameSync(`${lastGoodFile}.tmp`, lastGoodFile)
    } catch { /* a full disk shouldn't stop good settings from being used */ }
    return { company, problems, usingLastGood: null }
  }
  try {
    const saved = JSON.parse(readFileSync(lastGoodFile, 'utf-8')) as { savedAt: string; files: Files }
    const last = readCompany(saved.files).company
    if (last) return { company: last, problems, usingLastGood: { savedAt: saved.savedAt } }
  } catch { /* nothing good was ever saved */ }
  return { company: null, problems, usingLastGood: null }
}
