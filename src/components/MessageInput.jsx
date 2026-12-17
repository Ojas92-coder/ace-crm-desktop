import React, { useState } from 'react'
import { Send } from 'lucide-react'

export default function MessageInput({ onSend = () => {} }){
  const [text, setText] = useState('')

  function submit(e){
    e.preventDefault()
    if(!text.trim()) return
    onSend(text.trim())
    setText('')
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit(e)
    }
  }

  return (
    <form className="msg-input" onSubmit={submit}>
      <input
        type="text"
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Type your message... (Press Enter to send)"
      />
      <button type="submit" disabled={!text.trim()} className="btn-msg-send" title="Send message">
        <Send size={15} strokeWidth={2.4} />
        <span>Send</span>
      </button>
    </form>
  )
}
