import { useEffect, useRef } from 'react'

interface Shortcuts {
  onSearch: () => void
  onSave: () => void
  onSubmit: () => void
  /** Off on the read-only Live Version, where there is nothing to save or submit. */
  editing: boolean
}

/** ⌘P searches this system's files in any version (⌘K searches everything). On a draft: ⌘S save, ⌘↵ submit for review. */
export function useShortcuts(shortcuts: Shortcuts) {
  const latest = useRef(shortcuts)
  useEffect(() => { latest.current = shortcuts })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return
      const { onSearch, onSave, onSubmit, editing } = latest.current
      const key = e.key.toLowerCase()
      const run = key === 'p' ? onSearch
        : editing && key === 's' ? onSave
        : editing && key === 'enter' ? onSubmit
        : null
      if (!run) return
      e.preventDefault()
      run()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

/** Focus mode: dim the app chrome (nav rail) via a body class; Esc leaves. */
export function useFocusMode(on: boolean, leave: () => void) {
  const latest = useRef(leave)
  useEffect(() => { latest.current = leave })

  useEffect(() => {
    document.body.classList.toggle('focus-mode', on)
    if (!on) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') latest.current() }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.classList.remove('focus-mode')
      window.removeEventListener('keydown', onKey)
    }
  }, [on])
}
