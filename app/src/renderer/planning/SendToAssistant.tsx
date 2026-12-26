import { useState } from 'react'
import Button from '../components/Button'
import Modal from '../components/Modal'
import { useCopy } from './PlanParts'

/** Hand part of a plan to the company's AI teammate. Atlas can't send it yet, so it gets the message ready and opens the chat. */
export default function SendToAssistant({ assistant, message, onClose }: { assistant: { name: string; link: string }; message: string; onClose: () => void }) {
  const [text, setText] = useState(message)
  const copy = useCopy()
  const send = async () => {
    await copy(text, `Copied. Paste it to ${assistant.name} to send it.`)
    window.open(assistant.link)
    onClose()
  }
  return (
    <Modal
      isOpen onClose={onClose} maxWidth={600} title={`Send to ${assistant.name}`} subtitle={`Atlas copies this and opens your chat with ${assistant.name}. Paste it there to send it.`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!text.trim()} onClick={() => void send()}>Copy and open {assistant.name}</Button></>}
    >
      <textarea autoFocus className="plan-message" rows={12} aria-label="Message" value={text} onChange={e => setText(e.target.value)} />
    </Modal>
  )
}
