import React, { useState } from 'react'
import { authFetch } from '../utils/api'

export default function WhatsAppChat({ messages = [] }) {
  const [selectedConversation, setSelectedConversation] = useState(null)
  const [messageText, setMessageText] = useState('')
  const [sendingMessage, setSendingMessage] = useState(false)

  const conversations = [
    ...new Map(
      messages.map(m => [
        m.conversationId || m.sender,
        { id: m.conversationId || m.sender, name: m.senderName || m.sender, unread: 0 }
      ])
    ).values(),
  ]

  const selectedMessages = selectedConversation
    ? messages.filter(m => (m.conversationId || m.sender) === selectedConversation)
    : []

  const handleSendMessage = async () => {
    if (!messageText.trim() || !selectedConversation) return

    setSendingMessage(true)
    try {
      const res = await authFetch('/api/integrations/whatsapp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: selectedConversation,
          message: messageText,
        }),
      })

      if (res.ok) {
        setMessageText('')
      }
    } catch (e) {
      console.error('Failed to send message:', e)
    } finally {
      setSendingMessage(false)
    }
  }

  return (
    <div className="whatsapp-chat">
      <div className="chat-sidebar">
        <div className="chat-header">
          <h3>💬 WhatsApp</h3>
          <button className="btn-new-chat" title="New chat">+</button>
        </div>
        <div className="chat-list">
          {conversations.length > 0 ? (
            conversations.map(conv => (
              <div
                key={conv.id}
                className={`chat-item ${selectedConversation === conv.id ? 'active' : ''}`}
                onClick={() => setSelectedConversation(conv.id)}
              >
                <div className="chat-avatar">{conv.name.charAt(0)}</div>
                <div className="chat-preview">
                  <div className="chat-name">{conv.name}</div>
                  <div className="chat-last-msg">Last message...</div>
                </div>
                {conv.unread > 0 && <span className="unread-badge">{conv.unread}</span>}
              </div>
            ))
          ) : (
            <p className="empty-state">No conversations yet</p>
          )}
        </div>
      </div>

      <div className="chat-main">
        {selectedConversation ? (
          <>
            <div className="chat-header-main">
              <h3>
                {conversations.find(c => c.id === selectedConversation)?.name || 'Chat'}
              </h3>
            </div>

            <div className="messages-container">
              {selectedMessages.length > 0 ? (
                selectedMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`message ${msg.isOwn ? 'sent' : 'received'}`}
                  >
                    <div className="message-bubble">
                      {msg.text}
                      <span className="message-time">
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="empty-state">No messages yet</p>
              )}
            </div>

            <div className="message-input-area">
              <input
                type="text"
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                placeholder="Type a message..."
                disabled={sendingMessage}
              />
              <button
                onClick={handleSendMessage}
                disabled={!messageText.trim() || sendingMessage}
                className="btn-send"
              >
                {sendingMessage ? '...' : '📤'}
              </button>
            </div>
          </>
        ) : (
          <div className="no-conversation">
            <p>Select a conversation to get started</p>
          </div>
        )}
      </div>
    </div>
  )
}
