import { app, type BrowserWindow } from 'electron'

/** The page a link like atlas://inbox/abc123 opens. Null for anything else, because any website can make one. */
export function pageFor(link: string): string | null {
  const id = /^atlas:\/\/inbox\/([\w-]{1,100})\/?$/i.exec(link)?.[1]
  return id ? `/inbox/${id}` : null
}

let waiting: string | null = null
/** The page a link asked for, once. It waits here while Atlas starts or the person signs in. */
export const takeWaitingPage = (): string | null => { const page = waiting; waiting = null; return page }

/** Bring Atlas to the front on one of its pages. */
export function showPage(page: string, getWindow: () => BrowserWindow | null, openWindow: () => void): void {
  waiting = page
  const window = getWindow()
  if (!window) { if (app.isReady()) openWindow(); return }
  if (window.isMinimized()) window.restore()
  window.focus()
  window.webContents.send('app:pageWaiting')
}

/** Let links in messages open a page in Atlas. A link only ever shows something. It never decides anything. */
export function listenForLinks(getWindow: () => BrowserWindow | null, openWindow: () => void): void {
  if (app.isPackaged) app.setAsDefaultProtocolClient('atlas')
  app.on('open-url', (event, link) => {
    event.preventDefault()
    const page = pageFor(link)
    if (page) showPage(page, getWindow, openWindow)
  })
}
