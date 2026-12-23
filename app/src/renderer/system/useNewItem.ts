import { useState } from 'react'
import { updatedToday } from '../../shared/system/updated'
import { useToast } from '../components/Toast'
import { logCrumb } from '../utils/breadcrumb'
import { describeFile } from '../utils/describeFile'
import { addToAgent, askClaudeFor, draftNameFor, filesFor, type NewItemKind } from '../utils/newItem'
import type { NewItemAnswers } from './NewItemDialog'
import { useAskClaude } from './useAskClaude'
import type { DraftActions } from './useDraftActions'
import type { SystemContents } from './useSystemContents'
import type { Tabs } from './useTabs'

interface Options {
  rootPath: string
  isMain: boolean
  contents: SystemContents | null
  systemName: string
  /** Who's adding it. */
  by: string
  tabs: Tabs
  drafts: DraftActions
  flush: () => Promise<void>
  onChanged: () => Promise<void>
}

/** Adding a playbook, SOP or project, in the open draft or in a new one of its own. */
export function useNewItem({ rootPath, isMain, contents, systemName, by, tabs, drafts, flush, onChanged }: Options) {
  const { showToast } = useToast()
  const askClaude = useAskClaude()
  const [asking, setAsking] = useState<{ kind: NewItemKind; subSystem: string } | null>(null)

  /** Start with the sub-system of the file that's open, because that's usually the one. */
  const start = (kind: NewItemKind, subSystem?: string) => {
    const open = tabs.selectedFile?.slice(rootPath.length + 1)
    setAsking({ kind, subSystem: subSystem || (open && describeFile(open, contents?.system).subSystem?.id) || '' })
  }

  /** Write the new files. Returns the one to open, or null when that didn't work. */
  const write = async (folder: string, item: NewItemAnswers): Promise<string | null> => {
    const { standards = {} } = await window.api.system.standards(rootPath)
    const files = filesFor(item, {
      system: contents?.id ?? systemName.toLowerCase().replace(/\s+system$/, '').replace(/[^a-z0-9]+/g, '-'),
      updated: updatedToday(by),
      standards,
    })
    for (const file of files) {
      const r = await window.api.fs.createFile(`${folder}/${file.path}`, file.content)
      if (!r.ok) { showToast(r.error || 'Couldn’t create it. Try again.'); return null }
    }
    const agent = contents?.system.agents.find(a => a.id === item.agent)
    if (agent) {
      const path = `${folder}/${agent.path}`
      const { content } = await window.api.fs.readFile(path)
      const next = content ? addToAgent(content, files[0].path.split('/').slice(-2)[0]) : null
      const added = next !== null && (await window.api.fs.writeFile(path, next)).ok
      if (!added) showToast(`Created, but Atlas couldn’t add it to ${agent.name}. Add it to that agent’s skills yourself.`)
    }
    return files[0].path
  }

  const create = async (item: NewItemAnswers): Promise<boolean> => {
    let folder = rootPath
    let path: string | null = null
    if (isMain) {
      const draft = await drafts.createWith(draftNameFor(item.name), async newFolder => (path = await write(newFolder, item)))
      if (!draft) return false
      folder = draft
    } else {
      await flush()
      path = await write(folder, item)
      if (!path) return false
      await onChanged()
      tabs.open(`${folder}/${path}`)
    }
    logCrumb(`added a ${item.kind}`)
    if (path && item.askClaude) await askClaude(folder, 'desktop', askClaudeFor(item, path))
    return true
  }

  return { asking, start, create, close: () => setAsking(null) }
}
