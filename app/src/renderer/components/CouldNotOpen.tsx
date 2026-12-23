import { Component, type ReactNode } from 'react'
import Button from './Button'

/** Shown in place of Atlas when it can't draw itself, so the window is never just blank. */
export default class CouldNotOpen extends Component<{ children: ReactNode }, { error: unknown }> {
  state: { error: unknown } = { error: null }
  static getDerivedStateFromError(error: unknown): { error: unknown } { return { error: error ?? 'Unknown' } }

  render(): ReactNode {
    const { error } = this.state
    if (error === null) return this.props.children
    return (
      <main className="opening" role="alert">
        <h1>Something went wrong</h1>
        <p>Atlas couldn’t show this page. Anything you saved is safe.</p>
        <p>{error instanceof Error ? error.message : String(error)}</p>
        <Button onClick={() => location.reload()}>Try again</Button>
      </main>
    )
  }
}

/** Shown while Atlas waits for something before its first page. */
export const Opening = ({ children }: { children: ReactNode }): ReactNode => <main className="opening" role="status">{children}</main>
