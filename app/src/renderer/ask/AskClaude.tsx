import { useEffect, useRef, useState } from 'react'
import type { Chat } from '../../shared/api/ask'
import { SparkleIcon } from '../components/SystemIcons'
import { useUntilDone } from '../hooks/useDraftRead'
import { useEverySystem } from '../hooks/useEverySystem'
import { useServer } from '../hooks/useServer'
import Pill from '../ui/Pill'
import { when } from '../utils/when'
import Answer from './Answer'
import { onAskClaude, type AskedFrom } from './open'
import './AskClaude.css'

/** Newer of the two, because the answer to a question can arrive before or after the next look. */
const newest = (a: Chat | null, b: Chat | null): Chat | null => !a || !b ? a ?? b : b.messages.length >= a.messages.length ? b : a

function Panel({ from, onClose }: { from: AskedFrom | null; onClose: () => void }) {
  const systems = useEverySystem()?.systems ?? []
  const [chatId, setChatId] = useState<string | null>(null)
  const [sent, setSent] = useState<Chat | null>(null)
  const [text, setText] = useState('')
  const [asking, setAsking] = useState<string | null>(null)
  const [problem, setProblem] = useState('')
  const looked = useUntilDone(chatId ? 'chat' : null, [chatId ?? ''])
  const earlier = useServer(chatId ? null : 'chats', [])
  const chat = newest(sent, looked.value)
  const working = !!asking || !!chat?.working
  const end = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const said = (chat?.messages.length ?? 0) + (asking ? 1 : 0)

  useEffect(() => { box.current?.focus() }, [chatId])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [said, working])

  const start = (id: string | null) => { setChatId(id); setSent(null); setProblem('') }
  const send = async () => {
    const question = text.trim()
    if (!question || working) return
    setText('')
    setAsking(question)
    setProblem('')
    const answer = await window.api.server.ask('askClaude', chatId, { question, ...(from && { about: from.about }) })
    setAsking(null)
    if (!answer.ok) { setProblem(answer.error); setText(question); return }
    setSent(answer.value)
    setChatId(answer.value.id)
    void looked.reload()
  }

  return (
    <aside className="ask-panel" role="dialog" aria-label="Ask Claude" onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
      <header>
        <SparkleIcon size={18} /><h2>Ask Claude</h2>
        {from && <Pill tone="brand">{from.name}</Pill>}
        <span />
        {chatId && <button type="button" className="quiet-link" onClick={() => start(null)}>New chat</button>}
        <button type="button" className="ask-close" aria-label="Close" onClick={onClose}>✕</button>
      </header>
      <div className="ask-body" aria-live="polite">
        {!chatId && !asking && (
          <>
            <p className="ask-start">Ask how something works, what changed, or why a number moved{from && ` in ${from.name}`}.</p>
            {!!earlier.value?.items.length && (
              <section className="ask-earlier" aria-label="Earlier chats">
                <h3>Earlier</h3>
                {earlier.value.items.slice(0, 8).map(c => <button type="button" key={c.id} onClick={() => start(c.id)}><b>{c.title}</b><small>{when(c.at)}</small></button>)}
              </section>
            )}
          </>
        )}
        {chat?.messages.map(m => <Answer key={m.id} message={m} systems={systems} onLeave={onClose} />)}
        {asking && <p className="ask-question">{asking}</p>}
        {working && <p className="ask-working" role="status">{chat?.doing ?? 'Thinking…'}</p>}
        {(problem || (looked.failure && !chat)) && <p className="ask-error" role="alert">{problem || looked.failure!.error}</p>}
        <div ref={end} />
      </div>
      <footer>
        <small>Claude reads only what you can open. Anything it changes opens as a draft for review.</small>
        <form onSubmit={e => { e.preventDefault(); void send() }}>
          <textarea
            ref={box} rows={1} aria-label={chatId ? 'Ask a follow-up' : 'Ask Claude'} placeholder={chatId ? 'Ask a follow-up…' : 'Ask Claude…'} maxLength={4000}
            value={text} onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send() } }}
          />
          <button type="submit" aria-label="Send" disabled={!text.trim() || working}>↑</button>
        </form>
      </footer>
    </aside>
  )
}

/** The Ask Claude panel. It stays open while the person moves between pages, so they can follow a source and come back. */
export default function AskClaude() {
  const [shown, setShown] = useState<{ from: AskedFrom | null } | null>(null)
  useEffect(() => onAskClaude(from => setShown({ from })), [])
  return shown && <Panel key={JSON.stringify(shown.from)} from={shown.from} onClose={() => setShown(null)} />
}
