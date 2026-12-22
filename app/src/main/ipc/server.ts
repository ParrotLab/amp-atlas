import type { ServerCalls } from '../../shared/api/calls'
import type { Server } from '../server'
import { handle } from './handle'

/** The page asks by name, so it never sees the server's address or the person's session. */
export function registerServerHandlers(server: Server): void {
  handle('server:ask', (call: string, ...args: unknown[]) => {
    if (!server.knows(call)) throw new Error('Refused')
    return server.ask(call, ...args as Parameters<ServerCalls[typeof call]>)
  })
}
