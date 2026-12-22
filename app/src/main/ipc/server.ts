import { BrowserWindow, Notification } from 'electron'
import type { ServerCalls } from '../../shared/api/calls'
import type { InboxItem, LiveEvent } from '../../shared/api/types'
import { listenLive } from '../live'
import { showPage } from '../openLink'
import type { Server } from '../server'
import { createWindow } from '../window'
import { handle } from './handle'

/** The page asks by name, so it never sees the server's address or the person's session. */
export function registerServerHandlers(server: Server, getWindow: () => BrowserWindow | null): { stopListening: () => void } {
  handle('server:ask', (call: string, ...args: unknown[]) => {
    if (!server.knows(call)) throw new Error('Refused')
    return server.ask(call, ...args as Parameters<ServerCalls[typeof call]>)
  })

  /** Tell the person when Atlas isn't what they're looking at. The inbox shows it otherwise. */
  const notify = (item: InboxItem): void => {
    if (BrowserWindow.getFocusedWindow() || !Notification.isSupported()) return
    const note = new Notification({ title: item.title, body: item.from.name ? `From ${item.from.name}` : 'In your Atlas inbox' })
    note.on('click', () => showPage(`/inbox/${encodeURIComponent(item.id)}`, getWindow, createWindow))
    note.show()
  }
  const hear = (event: LiveEvent): void => {
    getWindow()?.webContents.send('server:live', event.event, event.event === 'changed' ? event.data.what : undefined)
    if (event.event === 'inbox' && event.data.arrived) notify(event.data.arrived)
  }

  let listening: ReturnType<typeof listenLive> | null = null
  handle('server:listen', () => {
    if (listening) listening.tryNow()
    else listening = listenLive({ connect: server.live, onEvent: hear })
  })
  return { stopListening: () => { listening?.stop(); listening = null } }
}
