import { useCallback, useEffect, useState } from 'react'
import Button from '../components/Button'
import Pill from '../ui/Pill'
import { GET_CLAUDE_URL } from '../utils/claude'

/**
 * The setup step for the person's own Claude. Atlas can see whether Claude is on this computer, but
 * not which account it uses, so it says which one to pick.
 */
export default function ConnectClaude({ company }: { company: string }) {
  const [here, setHere] = useState<boolean>()
  const look = useCallback(async () => {
    const { desktop, terminal } = await window.api.claude.installed()
    setHere(desktop || terminal)
  }, [])
  useEffect(() => {
    void look()
    window.addEventListener('focus', look)   // so it notices when the person comes back from installing
    return () => window.removeEventListener('focus', look)
  }, [look])

  if (here === undefined) return null
  return (
    <section className="welcome-card welcome-company">
      <span>
        <b>{here ? 'Claude is on this computer' : 'Get Claude'}</b>
        <small>
          {here
            ? `“Work with Claude” opens your drafts in it. Use your ${company} Claude account.`
            : `Install the Claude app and sign in with your ${company} account, so “Work with Claude” can open your drafts. You can also do this later.`}
        </small>
      </span>
      {here ? <Pill tone="good">Ready</Pill> : <Button variant="outline" onClick={() => window.open(GET_CLAUDE_URL)}>Get Claude</Button>}
    </section>
  )
}
