import { useState } from 'react'

export interface Confirmation {
  title: string
  message: string
  confirmLabel: string
  danger?: boolean
  onConfirm: () => void | Promise<void>
}
export type AskToConfirm = (question: Confirmation) => void

/** One "are you sure?" question at a time, shared by every action on the screen. */
export function useConfirm() {
  const [question, ask] = useState<Confirmation | null>(null)
  const answer = (yes: boolean) => {
    ask(null)
    if (yes) void question?.onConfirm()
  }
  return { question, ask: ask as AskToConfirm, answer }
}
