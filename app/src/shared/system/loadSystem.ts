import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import type { Files } from '../company/readCompany'
import type { SystemConfig } from '../company/schema'
import { readSystem, usedForSystem, type System } from './readSystem'

/** Read a system from its folder. Links are skipped, so nothing outside the folder is ever read. */
export function loadSystem(folder: string, config?: Pick<SystemConfig, 'subSystems'>): System {
  const files: Files = {}
  const entries = (part: string) => {
    try { return readdirSync(join(folder, part), { withFileTypes: true }) } catch { return [] }
  }
  const add = (path: string): void => {
    if (!usedForSystem(path)) return
    try { files[path] = readFileSync(join(folder, path), 'utf-8') } catch { /* removed a moment ago */ }
  }
  for (const part of ['readmes', '.claude/agents']) {
    for (const e of entries(part)) if (e.isFile()) add(`${part}/${e.name}`)
  }
  for (const skill of entries('.claude/skills')) {
    if (!skill.isDirectory()) continue
    const file = entries(`.claude/skills/${skill.name}`).find((e) => e.name === 'SKILL.md')
    if (file?.isFile()) add(`.claude/skills/${skill.name}/SKILL.md`)
  }
  return readSystem(files, config)
}
