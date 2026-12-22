import { useState, useEffect, useRef, useCallback } from 'react'
import { parseDocument, composeDocument, propertiesText } from '../utils/fileDocument'
import { keepBoth, reconcileDecision } from '../utils/reconcile'

export type WriteStatus = 'idle' | 'writing' | 'written'

/** Adjusts the properties on every edit, such as the date it was last updated. */
type Stamp = (data: Record<string, unknown>) => Record<string, unknown>
const keep: Stamp = data => data

/**
 * Owns one file's frontmatter `data` + markdown `body`, and is the ONLY writer to disk.
 * Both the editor (body) and the Properties panel (data) feed changes here so they can't
 * clobber each other — every write re-attaches the full frontmatter.
 */
export function useFileDocument(filePath: string | undefined, readOnly: boolean, stamp: Stamp = keep) {
  const [data, setData] = useState<Record<string, unknown>>({})
  const [body, setBody] = useState('')
  const [problem, setProblem] = useState<string>()   // what's wrong with the properties, if anything
  const [status, setStatus] = useState<WriteStatus>('idle')
  /** The file changed somewhere else while this person was typing. `both` is set when the two changes fit together. */
  const [clash, setClash] = useState<{ before: string; disk: string; both: string | null } | null>(null)
  /** Why the last save didn't work. What was typed is still on the screen. */
  const [saveError, setSaveError] = useState('')
  const lastWritten = useRef<string>('')
  const head = useRef<string | undefined>(undefined)   // frontmatter as written in the file
  const openFile = useRef<string | undefined>(undefined)
  const loading = useRef(false)
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const waiting = useRef<(() => Promise<void>) | null>(null)   // the write the timer will do
  const writing = useRef<Promise<void>>(Promise.resolve())   // one write at a time, so each knows what the last one left

  // Load on file change.
  useEffect(() => {
    if (!filePath) {
      setData({})
      setBody('')
      setProblem(undefined)
      head.current = undefined
      lastWritten.current = ''
      return
    }
    openFile.current = filePath
    loading.current = true
    window.api.fs.readFile(filePath).then(res => {
      if (openFile.current !== filePath) return   // another file was opened before this one was read
      if (res.ok && res.content !== undefined) {
        const doc = parseDocument(res.content)
        lastWritten.current = res.content
        head.current = doc.head
        setData(doc.data)
        setBody(doc.body)
        setProblem(doc.problem)
      }
      // allow writes again on next tick
      setTimeout(() => { loading.current = false }, 0)
    })
    // Moving to another file, or closing the window, saves what was typed in the last moment.
    const leave = () => { if (debounce.current) clearTimeout(debounce.current); void waiting.current?.(); waiting.current = null }
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      leave()
      openFile.current = undefined
      setClash(null)
      setSaveError('')
      setStatus('idle')
    }
  }, [filePath])

  const write = useCallback((nextData: Record<string, unknown>, nextBody: string) => {
    if (!filePath || readOnly || loading.current) return
    const composed = composeDocument(nextData, nextBody, head.current)
    if (composed === lastWritten.current) return
    if (debounce.current) clearTimeout(debounce.current)
    setStatus('writing')
    const save = async () => {
      // Something else, such as a published update, may have changed the file since the last write.
      // Writing now would undo it, so the file is only written if it's as we left it.
      const expected = lastWritten.current
      const result = await window.api.fs.writeFile(filePath, composed, expected)
      if (openFile.current !== filePath) return
      setSaveError(result.ok || result.changed !== undefined || result.gone ? '' : result.error ?? 'Atlas couldn’t save this file.')
      if (result.changed !== undefined) {
        setClash({ before: expected, disk: result.changed, both: keepBoth(expected, result.changed, composed) })
        setStatus('idle')
        return
      }
      if (result.ok) {
        lastWritten.current = composed
        setStatus('written')
        setTimeout(() => setStatus('idle'), 1500)
      } else {
        setStatus('idle')
      }
    }
    const run = () => {
      waiting.current = null
      return writing.current = writing.current.then(save, save)
    }
    waiting.current = run
    debounce.current = setTimeout(run, 600)
  }, [filePath, readOnly])

  /** Write what was just typed now, for actions that can't wait for autosave. */
  const flush = useCallback(async () => {
    if (debounce.current) clearTimeout(debounce.current)
    await (waiting.current?.() ?? writing.current)
  }, [])

  const updateBody = useCallback((nextBody: string) => {
    const nextData = problem ? data : stamp(data)
    setData(nextData)
    setBody(nextBody)
    write(nextData, nextBody)
  }, [data, problem, stamp, write])

  const updateData = useCallback((changed: Record<string, unknown>) => {
    const nextData = stamp(changed)
    setData(nextData)
    write(nextData, body)
  }, [body, stamp, write])

  /** Replace the properties with text someone typed. `next` comes from `readPropertiesText`. */
  const updateHead = useCallback((next: { data: Record<string, unknown>; head?: string }) => {
    if (!filePath || readOnly || loading.current) return
    head.current = next.head
    setData(next.data)
    setProblem(undefined)
    write(next.data, body)
  }, [filePath, readOnly, body, write])
  const headText = useCallback(() => propertiesText(data, head.current), [data])

  const adoptDisk = (raw: string) => {
    waiting.current = null   // what was typed is being replaced, so it mustn't be written later
    if (debounce.current) clearTimeout(debounce.current)
    const doc = parseDocument(raw)
    loading.current = true
    lastWritten.current = raw
    head.current = doc.head
    setData(doc.data)
    setBody(doc.body)
    setProblem(doc.problem)
    setTimeout(() => { loading.current = false }, 0)
  }

  // Called when the open file may have changed on disk.
  const reconcile = useCallback(async () => {
    if (!filePath) return
    await writing.current
    const res = await window.api.fs.readFile(filePath)
    if (!res.ok || res.content === undefined || openFile.current !== filePath) return // deletion handled by the caller
    const disk = res.content
    const mine = composeDocument(data, body, head.current)
    const decision = reconcileDecision(disk, lastWritten.current, mine)
    if (decision === 'ignore') return
    if (decision === 'reload') { adoptDisk(disk); return }
    setClash({ before: lastWritten.current, disk, both: keepBoth(lastWritten.current, disk, mine) })
  }, [filePath, data, body])

  const settleClash = useCallback(async (keep: 'theirs' | 'mine' | 'both') => {
    if (!clash || !filePath) return
    setClash(null)
    if (keep === 'theirs') { adoptDisk(clash.disk); return }
    lastWritten.current = clash.disk
    if (keep === 'mine') { write(data, body); return }
    // Typing may have gone on since the question came up, so put the two together again.
    const both = keepBoth(clash.before, clash.disk, composeDocument(data, body, head.current))
    if (both === null) { setClash({ ...clash, both }); return }
    const result = await window.api.fs.writeFile(filePath, both, clash.disk)
    if (openFile.current !== filePath) return
    if (result.ok) adoptDisk(both)
    else if (result.changed !== undefined) setClash({ ...clash, disk: result.changed, both: keepBoth(clash.before, result.changed, both) })
    else setSaveError(result.error ?? 'Atlas couldn’t save this file.')
  }, [clash, filePath, data, body, write])

  const saveAgain = useCallback(() => { write(data, body) }, [data, body, write])

  return { data, body, problem, status, updateBody, updateData, updateHead, headText, flush, clash, settleClash, saveError, saveAgain, reconcile }
}
