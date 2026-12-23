import type { ChatAbout } from '../../shared/api/ask'
import Button from '../components/Button'
import { SparkleIcon } from '../components/SystemIcons'
import { useServer } from '../hooks/useServer'
import { askClaudeAbout } from './open'

/** Opens the panel with this page as what it's about. Left out until the company has a server that can answer. */
export default function AskClaudeButton({ name, about }: { name?: string; about?: ChatAbout }) {
  const { failure } = useServer('chats', [])
  if (failure?.reason === 'not_connected' || failure?.reason === 'not_found') return null
  return <Button icon={<SparkleIcon size={14} />} onClick={() => askClaudeAbout(name && about ? { name, about } : null)}>Ask Claude</Button>
}
