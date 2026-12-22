import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { DocIcon, SearchIcon } from '../components/SystemIcons'
import { useEverySystem } from '../hooks/useEverySystem'
import { AgentShape, PersonShape, PlaybookShape, SubSystemShape, SystemShape } from '../ui/Shapes'
import { describeFile } from '../utils/describeFile'
import { fileLink } from '../utils/links'
import { searchEverything, type Found, type FoundGroup } from '../utils/searchEverything'
import './SearchEverything.css'

const WAIT = 200
const MOST_TEXT = 8

function shapeFor(item: Found): ReactNode {
  switch (item.kind) {
    case 'playbook': return <PlaybookShape runBy="system" size={12} />
    case 'sop': return <PlaybookShape runBy="person" size={12} />
    case 'agent': return <AgentShape state="idle" size={18} />
    case 'person': return <PersonShape name={item.title} size={20} />
    case 'system': return <SystemShape color={item.color ?? '#7A6F86'} icon={item.icon ?? 'layers'} size={18} />
    case 'sub-system': return <SubSystemShape color={item.color} size={18} />
    case 'file': return <DocIcon size={16} />
  }
}

/** Search names and text across every system the person can see. Opens with ⌘K. */
export default function SearchEverything({ onClose }: { onClose: () => void }) {
  const whole = useEverySystem()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [inText, setInText] = useState<{ query: string; items: Found[] }>({ query: '', items: [] })
  const list = useRef<HTMLDivElement>(null)

  const wanted = query.trim()
  useEffect(() => {
    if (wanted.length < 3 || !whole) return
    let cancelled = false
    const timer = setTimeout(() => {
      void Promise.all(whole.systems.map(async s => {
        const r = await window.api.system.search(s.folder, wanted).catch(() => null)
        return (r?.hits ?? []).map((hit): Found => {
          const { title, subSystem } = describeFile(hit.path, s.contents)
          return {
            key: `t ${s.id} ${hit.path}`, kind: 'file', title, to: fileLink(s.id, hit.path),
            detail: `${[s.name, subSystem?.name].filter(Boolean).join(' › ')} · ${hit.line}`,
          }
        })
      })).then(perSystem => { if (!cancelled) setInText({ query: wanted, items: perSystem.flat() }) })
    }, WAIT)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [wanted, whole])

  const groups = useMemo((): FoundGroup[] => {
    if (!whole) return []
    const named = searchEverything(wanted, whole)
    const already = new Set(named.flatMap(g => g.items.map(i => i.to)))
    const text = inText.query === wanted ? inText.items.filter(i => !already.has(i.to)).slice(0, MOST_TEXT) : []
    return text.length ? [...named, { name: 'In the text', items: text }] : named
  }, [whole, wanted, inText])
  const items = groups.flatMap(g => g.items)
  const at = Math.min(active, items.length - 1)

  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }) }, [at])

  const choose = (item: Found | undefined) => {
    if (!item) return
    onClose()
    void navigate(item.to)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const move = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (move) setActive(Math.max(0, Math.min(at + move, items.length - 1)))
    else if (e.key === 'Enter') choose(items[at])
    else if (e.key === 'Escape') onClose()
    else return
    e.preventDefault()
  }

  const searching = wanted.length >= 3 && inText.query !== wanted
  return (
    <div className="find-back" onClick={onClose}>
      <div className="find" role="dialog" aria-modal="true" aria-label="Search" onClick={e => e.stopPropagation()}>
        <div className="find-box">
          <SearchIcon size={18} />
          <input
            autoFocus
            role="combobox"
            aria-expanded={items.length > 0}
            aria-controls="find-results"
            aria-activedescendant={items[at] ? `find-${at}` : undefined}
            aria-label="Search every system"
            placeholder="Search playbooks, agents, people and text"
            value={query}
            onChange={e => { setQuery(e.target.value); setActive(0) }}
            onKeyDown={onKeyDown}
            spellCheck={false}
          />
          <span className="find-scope">All systems</span>
        </div>
        <div className="find-list" id="find-results" role="listbox" aria-label="Results" ref={list}>
          {groups.map(group => (
            <div key={group.name} role="group" aria-label={group.name}>
              <div className="find-group" aria-hidden="true">{group.name}</div>
              {group.items.map(item => {
                const index = items.indexOf(item)
                return (
                  <div
                    key={item.key} id={`find-${index}`} role="option" aria-selected={index === at} className="find-item"
                    onMouseMove={() => setActive(index)} onClick={() => choose(item)}
                  >
                    <span className="find-shape">{shapeFor(item)}</span>
                    <span className="find-text"><b>{item.title}</b><small>{item.detail}</small></span>
                    {index === at && <span className="find-open" aria-hidden="true">↵ open</span>}
                  </div>
                )
              })}
            </div>
          ))}
          {!items.length && (
            <p className="find-none" role="status">
              {!wanted ? 'Search by name, or by words inside a document.' : searching || !whole ? 'Searching…' : `Nothing matches “${wanted}”.`}
            </p>
          )}
        </div>
        <div className="find-keys" aria-hidden="true"><span>↑↓ move</span><span>↵ open</span><span>esc close</span></div>
      </div>
    </div>
  )
}
