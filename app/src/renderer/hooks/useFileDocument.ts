import { useState, useEffect, useRef, useCallback } from 'react'
import { parseDocument, composeDocument } from '../utils/fileDocument'
import { reconcileDecision } from '../utils/reconcile'

export type WriteStatus = 'idle' | 'writing' | 'written'

/**
 * Owns one file's frontmatter `data` + markdown `body`, and is the ONLY writer to disk.
 * Both the editor (body) and the Properties panel (data) feed changes here so they can't
 * clobber each other — every write re-attaches the full frontmatter.
 */
export function useFileDocument(filePath: string | undefined, readOnly: boolean) {
  const [data, setData] = useState<Record<string, unknown>>({})
  const [body, setBody] = useState('')
  const [status, setStatus] = useState<WriteStatus>('idle')
  const [externalPrompt, setExternalPrompt] = useState(false)
  const pendingDisk = useRef<string>('')
  const lastWritten = useRef<string>('')
  const head = useRef<string | undefined>(undefined)   // frontmatter as written in the file
  const loading = useRef(false)
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const waiting = useRef<(() => Promise<void>) | null>(null)   // the write the timer will do

  // Load on file change.
  useEffect(() => {
    if (!filePath) {
      setData({})
      setBody('')
      head.current = undefined
      lastWritten.current = ''
      return
    }
    loading.current = true
    window.api.fs.readFile(filePath).then(res => {
      if (res.ok && res.content !== undefined) {
        const doc = parseDocument(res.content)
        lastWritten.current = res.content
        head.current = doc.head
        setData(doc.data)
        setBody(doc.body)
      }
      // allow writes again on next tick
      setTimeout(() => { loading.current = false }, 0)
    })
    return () => { waiting.current = null; if (debounce.current) clearTimeout(debounce.current) }
  }, [filePath])

  const write = useCallback((nextData: Record<string, unknown>, nextBody: string) => {
    if (!filePath || readOnly || loading.current) return
    const composed = composeDocument(nextData, nextBody, head.current)
    if (composed === lastWritten.current) return
    if (debounce.current) clearTimeout(debounce.current)
    setStatus('writing')
    const run = async () => {
      waiting.current = null
      // Something else, such as a published update, may have changed the file since the last write.
      // Writing now would undo it, so ask first.
      const now = await window.api.fs.readFile(filePath)
      if (now.ok && now.content !== undefined && now.content !== lastWritten.current && now.content !== composed) {
        pendingDisk.current = now.content
        setExternalPrompt(true)
        setStatus('idle')
        return
      }
      const result = await window.api.fs.writeFile(filePath, composed)
      if (result.ok) {
        lastWritten.current = composed
        setStatus('written')
        setTimeout(() => setStatus('idle'), 1500)
      } else {
        setStatus('idle')
      }
    }
    waiting.current = run
    debounce.current = setTimeout(run, 600)
  }, [filePath, readOnly])

  /** Write what was just typed now, for actions that can't wait for autosave. */
  const flush = useCallback(async () => {
    if (debounce.current) clearTimeout(debounce.current)
    await waiting.current?.()
  }, [])

  const updateBody = useCallback((nextBody: string) => {
    setBody(nextBody)
    write(data, nextBody)
  }, [data, write])

  const updateData = useCallback((nextData: Record<string, unknown>) => {
    setData(nextData)
    write(nextData, body)
  }, [body, write])

  const adoptDisk = (raw: string) => {
    waiting.current = null   // what was typed is being replaced, so it mustn't be written later
    if (debounce.current) clearTimeout(debounce.current)
    const doc = parseDocument(raw)
    loading.current = true
    lastWritten.current = raw
    head.current = doc.head
    setData(doc.data)
    setBody(doc.body)
    setTimeout(() => { loading.current = false }, 0)
  }

  // Called when the open file may have changed on disk.
  const reconcile = useCallback(async () => {
    if (!filePath) return
    const res = await window.api.fs.readFile(filePath)
    if (!res.ok || res.content === undefined) return // deletion handled by the caller
    const disk = res.content
    const decision = reconcileDecision(disk, lastWritten.current, composeDocument(data, body, head.current))
    if (decision === 'ignore') return
    if (decision === 'reload') { adoptDisk(disk); return }
    pendingDisk.current = disk
    setExternalPrompt(true)
  }, [filePath, data, body])

  const resolveExternal = useCallback((mode: 'reload' | 'keep') => {
    setExternalPrompt(false)
    const disk = pendingDisk.current
    pendingDisk.current = ''
    if (!disk) return
    if (mode === 'reload') adoptDisk(disk)
    else { lastWritten.current = disk; write(data, body) }   // the person's text wins, so save it
  }, [data, body, write])

  return { data, body, status, updateBody, updateData, flush, externalPrompt, resolveExternal, reconcile }
}
