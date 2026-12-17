import React, { useState, useEffect, useRef } from 'react'
import { Hash, Building2, RefreshCw, Sparkles, MessageSquare } from 'lucide-react'
import MessageInput from './MessageInput'
import api from '../utils/api'
import { getUser } from '../utils/auth'

function getInitials(name) {
  if (!name) return 'U'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

export default function ConversationView({ conversation }){
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const messagesEndRef = useRef(null)
  const currentUser = getUser()

  useEffect(() => {
    let mounted = true
    load(mounted)
    const timer = setInterval(() => {
      if (mounted && conversation?._id) load(true, true)
    }, 4000)
    return () => {
      mounted = false
      clearInterval(timer)
    }
  }, [conversation?._id])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function load(mounted = true, silent = false){
    if(!conversation || !conversation._id) return
    if (!silent) setLoading(true)
    try{
      const res = await api.authFetch(`/api/messages/conversations/${conversation._id}/messages`)
      if(!res.ok) return
      const data = await res.json()
      if(mounted) setMessages(data)
    }catch(e){
      console.error(e)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await load(true)
  }

  async function handleSend(text){
    if(!conversation || !conversation._id) return
    try{
      const res = await api.authFetch(`/api/messages/conversations/${conversation._id}/messages`, {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ text })
      })
      if(!res.ok) return
      const m = await res.json()
      setMessages(prev => [...prev, m])
    }catch(e){
      console.error(e)
    }
  }

  const isClient = conversation.type === 'client'

  return (
    <div className="conv-view">
      {/* Conversation Header */}
      <div className="conv-header">
        <div className="conv-header-left">
          <div className={`conv-header-avatar ${isClient ? 'avatar-client' : 'avatar-team'}`}>
            {isClient ? <Building2 size={16} /> : <Hash size={16} />}
          </div>
          <div className="conv-header-meta">
            <div className="conv-header-title-row">
              <h3>{conversation.title}</h3>
              <span className={`conv-type-badge ${isClient ? 'badge-client' : 'badge-team'}`}>
                {isClient ? 'CLIENT PORTAL' : 'TEAM CHANNEL'}
              </span>
            </div>
            <p>
              {isClient
                ? (conversation.client?.name ? `Client: ${conversation.client.name}` : 'Client Discussion')
                : (conversation.members && conversation.members.length > 0
                    ? `${conversation.members.length} members: ${conversation.members.map(m => m.username).join(', ')}`
                    : 'Active Team Standup')}
            </p>
          </div>
        </div>

        <div className="conv-header-actions">
          <button
            type="button"
            className="btn-conv-tool"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Refresh messages"
          >
            <RefreshCw size={13} className={refreshing ? 'spin-icon' : ''} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* Messages Stream */}
      <div className="conv-messages">
        {loading ? (
          <div className="dash-loading-card" style={{ margin: 'auto', background: 'transparent' }}>
            <div className="dash-spinner"></div>
            <p>Loading discussion stream...</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="empty-chat-state">
            <div className="empty-chat-icon">
              <MessageSquare size={28} />
            </div>
            <h4>No messages in this channel yet</h4>
            <p>Type a note or message below to start the discussion.</p>
          </div>
        ) : (
          messages.map(m => {
            const isMe = m.sender?._id === currentUser?.id ||
                         m.sender?.username === currentUser?.username ||
                         m.sender?.username === 'You'
            const senderName = isMe ? 'You' : (m.sender?.username || 'Team Member')
            const timeStr = m.createdAt
              ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : ''

            return (
              <div key={m._id || m.id} className={`msg-row ${isMe ? 'msg-out' : 'msg-in'}`}>
                {!isMe && (
                  <div className="msg-sender-avatar" title={senderName}>
                    {getInitials(senderName)}
                  </div>
                )}
                <div className="msg-bubble-wrap">
                  <div className="msg-bubble">
                    {!isMe && <div className="msg-from">{senderName}</div>}
                    <div className="msg-text">{m.text}</div>
                    {timeStr && <span className="msg-time">{timeStr}</span>}
                  </div>
                </div>
              </div>
            )
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Message Input Bar */}
      <MessageInput onSend={handleSend} />
    </div>
  )
}
