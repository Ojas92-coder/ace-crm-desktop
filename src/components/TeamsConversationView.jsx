import React, { useState, useEffect, useRef } from 'react'
import {
  RefreshCw,
  Send,
  MessageSquare,
  User,
  Hash,
  Paperclip,
  Reply,
  Trash2,
  X,
  FileText,
  AtSign,
  Users,
  ThumbsUp,
  Heart,
  Flame,
  CheckCircle2,
} from 'lucide-react'
import api, { resolveUrl } from '../utils/api'
import { getUser } from '../utils/auth'

const QUICK_REACTIONS = [
  { key: '👍', label: 'Like', Icon: ThumbsUp, color: '#2563eb' },
  { key: '❤️', label: 'Love', Icon: Heart, color: '#e11d48' },
  { key: '🔥', label: 'Fire', Icon: Flame, color: '#ea580c' },
  { key: '✅', label: 'Done', Icon: CheckCircle2, color: '#059669' },
]

function renderReactionIcon(emoji) {
  const match = QUICK_REACTIONS.find((r) => r.key === emoji)
  if (!match) return emoji
  const Icon = match.Icon
  return <Icon size={12} strokeWidth={2.2} style={{ color: match.color }} />
}

function getInitials(name) {
  if (!name) return 'TM'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

function renderMessageText(text, isMe) {
  if (!text) return null
  const parts = String(text).split(/(@[A-Za-z0-9_.\-]+)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('@') && part.length > 1) {
      return (
        <span
          key={idx}
          style={{
            fontWeight: 700,
            padding: '1px 5px',
            borderRadius: 4,
            background: isMe ? 'rgba(255,255,255,0.22)' : 'rgba(99,102,241,0.14)',
            color: isMe ? '#fff' : '#4f46e5',
          }}
        >
          {part}
        </span>
      )
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>
  })
}

export default function TeamsConversationView({
  conversation,
  employeeMeta,
  employees = [],
  onRefresh,
  onChannelUpdated,
  onChannelDeleted,
}) {
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [sending, setSending] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [inputText, setInputText] = useState('')
  const [attachments, setAttachments] = useState([])
  const [mentions, setMentions] = useState([])
  const [mentionQuery, setMentionQuery] = useState(null)
  const [replyTo, setReplyTo] = useState(null)
  const [showMembersModal, setShowMembersModal] = useState(false)
  const [groupTitleDraft, setGroupTitleDraft] = useState('')
  const [groupMembersDraft, setGroupMembersDraft] = useState([])
  const [savingGroup, setSavingGroup] = useState(false)
  const messagesEndRef = useRef(null)
  const fileInputRef = useRef(null)
  const currentUser = getUser()
  const userRoles = (Array.isArray(currentUser?.roles) ? currentUser.roles : [currentUser?.role])
    .filter(Boolean)
    .map((r) => String(r).toLowerCase())
  const isSuperAdmin = userRoles.includes('superadmin') || userRoles.includes('founder')

  useEffect(() => {
    let mounted = true
    loadMessages(mounted)
    setReplyTo(null)
    setAttachments([])
    setMentions([])
    setMentionQuery(null)
    const timer = setInterval(() => {
      if (mounted && conversation?._id) loadMessages(true, true)
    }, 4000)
    return () => {
      mounted = false
      clearInterval(timer)
    }
  }, [conversation?._id])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function loadMessages(mounted = true, silent = false) {
    if (!conversation?._id) return
    if (!silent) setLoading(true)
    try {
      const res = await api.authFetch(`/api/teams/conversations/${conversation._id}/messages`)
      if (res.ok) {
        const data = await res.json()
        if (mounted) setMessages(data)
        window.dispatchEvent(new Event('ace-chat-unread-updated'))
      }
    } catch (err) {
      console.error('Error fetching messages:', err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  async function handleRefresh() {
    setRefreshing(true)
    await loadMessages(true)
    if (onRefresh) onRefresh()
  }

  function handleInputChange(e) {
    const val = e.target.value
    setInputText(val)
    const match = val.match(/(?:^|\s)@([A-Za-z0-9_.\-]*)$/)
    if (match) {
      setMentionQuery(match[1].toLowerCase())
    } else {
      setMentionQuery(null)
    }
  }

  function insertMention(emp) {
    const tag = (emp.username || emp.fullName || emp.name || 'user').replace(/\s+/g, '')
    const updated = inputText.replace(/(?:^|\s)@([A-Za-z0-9_.\-]*)$/, (m) => {
      const prefix = m.startsWith(' ') ? ' ' : ''
      return `${prefix}@${tag} `
    })
    setInputText(updated)
    setMentions((prev) => {
      const id = emp.id || emp._id
      if (prev.some((p) => p.id === id)) return prev
      return [...prev, { id, name: emp.fullName || emp.username }]
    })
    setMentionQuery(null)
  }

  async function handleFileSelect(e) {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return
    setUploading(true)
    try {
      const form = new FormData()
      files.forEach((f) => form.append('files', f))
      const res = await api.authFetch('/api/uploads', { method: 'POST', body: form })
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data.files)) {
          setAttachments((prev) => [...prev, ...data.files])
        }
      }
    } catch (err) {
      console.error('File upload failed:', err)
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleSend(e) {
    if (e) e.preventDefault()
    if ((!inputText.trim() && attachments.length === 0) || !conversation?._id) return

    const textToSend = inputText.trim()
    const filesToSend = [...attachments]
    const mentionsToSend = [...mentions]
    const replyId = replyTo?.id || replyTo?._id || null

    setInputText('')
    setAttachments([])
    setMentions([])
    setReplyTo(null)
    setMentionQuery(null)
    setSending(true)

    try {
      const res = await api.authFetch(`/api/teams/conversations/${conversation._id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: textToSend,
          attachments: filesToSend,
          mentions: mentionsToSend,
          replyToId: replyId,
        }),
      })
      if (res.ok) {
        const newMsg = await res.json()
        setMessages((prev) => [...prev, newMsg])
        if (onRefresh) onRefresh(true)
        window.dispatchEvent(new Event('ace-chat-unread-updated'))
      }
    } catch (err) {
      console.error('Error sending message:', err)
    } finally {
      setSending(false)
    }
  }

  async function handleReact(msgId, emoji) {
    try {
      const res = await api.authFetch(`/api/teams/messages/${msgId}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emoji }),
      })
      if (res.ok) {
        const data = await res.json()
        setMessages((prev) =>
          prev.map((m) => ((m._id || m.id) === msgId ? { ...m, reactions: data.reactions } : m))
        )
      }
    } catch (err) {
      console.error('Reaction error:', err)
    }
  }

  async function handleDelete(msgId) {
    try {
      const res = await api.authFetch(`/api/teams/messages/${msgId}`, { method: 'DELETE' })
      if (res.ok) {
        setMessages((prev) => prev.filter((m) => (m._id || m.id) !== msgId))
      }
    } catch (err) {
      console.error('Delete message error:', err)
    }
  }

  const mentionCandidates =
    mentionQuery !== null
      ? employees
          .filter((e) =>
            `${e.fullName || ''} ${e.username || ''} ${e.department || ''}`
              .toLowerCase()
              .includes(mentionQuery)
          )
          .slice(0, 6)
      : []

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (mentionCandidates.length > 0 && mentionQuery !== null) {
        insertMention(mentionCandidates[0])
      } else {
        handleSend()
      }
    }
  }

  const isDirect = conversation.teamsChatType === 'direct' || conversation.teams_chat_type === 'direct'
  const isGroup = conversation.isGroup || (Array.isArray(conversation.members) && conversation.members.length > 0 && !isDirect)
  const isOnline = Boolean(employeeMeta?.isOnline || employeeMeta?.presence === 'online')
  const lastSeenRaw = employeeMeta?.lastSeenAt || employeeMeta?.last_seen_at
  const lastSeenText = (() => {
    if (isOnline) return 'Online'
    if (!lastSeenRaw) return 'Offline'
    const ts = new Date(lastSeenRaw).getTime()
    if (!ts || Number.isNaN(ts)) return 'Offline'
    const diffMin = Math.floor((Date.now() - ts) / 60000)
    if (diffMin < 5) return 'Online'
    if (diffMin < 60) return `Last seen ${diffMin}m ago`
    const diffHrs = Math.floor(diffMin / 60)
    if (diffHrs < 24) return `Last seen ${diffHrs}h ago`
    const diffDays = Math.floor(diffHrs / 24)
    if (diffDays < 7) return `Last seen ${diffDays}d ago`
    return `Last seen ${new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
  })()

  function openMembersModal() {
    setGroupTitleDraft(conversation.title || '')
    setGroupMembersDraft(
      Array.isArray(conversation.members) ? conversation.members.map(Number) : []
    )
    setShowMembersModal(true)
  }

  async function handleSaveGroup(e) {
    e.preventDefault()
    if (!conversation?._id) return
    setSavingGroup(true)
    try {
      const res = await api.authFetch(`/api/teams/channels/${conversation._id}/members`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: groupTitleDraft.trim() || conversation.title,
          members: groupMembersDraft,
        }),
      })
      if (res.ok) {
        const updated = await res.json()
        setShowMembersModal(false)
        if (onChannelUpdated) onChannelUpdated(updated)
      }
    } catch (err) {
      console.error('Failed to update group:', err)
    } finally {
      setSavingGroup(false)
    }
  }

  async function handleDeleteGroup() {
    if (!conversation?._id) return
    setSavingGroup(true)
    try {
      const res = await api.authFetch(`/api/teams/channels/${conversation._id}`, {
        method: 'DELETE',
      })
      if (res.ok) {
        setShowMembersModal(false)
        if (onChannelDeleted) onChannelDeleted(conversation._id)
      }
    } catch (err) {
      console.error('Failed to delete group:', err)
    } finally {
      setSavingGroup(false)
    }
  }

  return (
    <div className="conv-view" style={{ position: 'relative' }}>
      {/* 1. Conversation Header */}
      <div className="conv-header">
        <div className="conv-header-left">
          <div className="conv-header-avatar avatar-teams" style={{ position: 'relative' }}>
            {isDirect ? (
              <User size={18} />
            ) : (
              <span style={{ fontSize: 15, fontWeight: 600 }}>
                {String(conversation.title || 'C').replace(/^#+/, '').trim().charAt(0).toUpperCase()}
              </span>
            )}
            {isDirect && isOnline && (
              <span className="presence-dot available" style={{ bottom: -2, right: -2 }} />
            )}
          </div>
          <div className="conv-header-meta">
            <div className="conv-header-title-row">
              <h3>{String(conversation.title || '').replace(/^#+/, '').trim()}</h3>
              <span className="conv-type-badge badge-teams">
                <span>{isDirect ? 'DIRECT CHAT' : isGroup ? `GROUP (${conversation.memberCount || conversation.members?.length || 0})` : 'CHANNEL'}</span>
              </span>
            </div>
            <p>
              {isDirect
                ? `${employeeMeta?.department || 'Team'} • ${lastSeenText}`
                : isGroup
                ? 'Private multi-member group chat'
                : 'Internal Ace OS team channel'}
            </p>
          </div>
        </div>

        <div className="conv-header-actions" style={{ display: 'flex', gap: 8 }}>
          {!isDirect && (
            <button
              type="button"
              className="btn-conv-tool"
              onClick={openMembersModal}
              title="View & manage group members"
            >
              <Users size={13} />
              <span>
                {isGroup
                  ? `Members (${conversation.memberCount || conversation.members?.length || 0})`
                  : 'Members (All)'}
              </span>
            </button>
          )}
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

      {/* 2. Messages Stream */}
      <div className="conv-messages">
        {loading ? (
          <div className="dash-loading-card" style={{ margin: 'auto', background: 'transparent' }}>
            <div className="dash-spinner small-spinner"></div>
            <p style={{ marginTop: 8, fontSize: 13, color: 'var(--muted)' }}>
              Loading messages...
            </p>
          </div>
        ) : messages.length === 0 ? (
          <div className="empty-chat-state">
            <div className="empty-chat-icon" style={{ background: 'var(--teams-purple-light)', color: 'var(--teams-purple)' }}>
              <MessageSquare size={28} />
            </div>
            <h4>Start the conversation</h4>
            <p>
              Use <strong>@</strong> to mention teammates, attach files, or react to messages.
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const msgId = m._id || m.id
            const isMe =
              m.sender?._id === currentUser?.id ||
              m.senderId === currentUser?.id ||
              m.sender?.username === currentUser?.username ||
              m.senderName === currentUser?.name
            const senderName = isMe ? 'You' : (m.senderName || m.sender?.username || 'Colleague')
            const timeStr = m.createdAt
              ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : ''
            const reactions = m.reactions && typeof m.reactions === 'object' ? Object.entries(m.reactions) : []

            return (
              <div key={msgId} className={`msg-row ${isMe ? 'msg-out' : 'msg-in'}`}>
                {!isMe && (
                  <div className="msg-sender-avatar" title={senderName} style={{ background: 'var(--teams-purple-light)', color: 'var(--teams-purple)' }}>
                    {getInitials(senderName)}
                  </div>
                )}
                <div className="msg-bubble-wrap">
                  <div className="msg-bubble" style={isMe ? { background: 'var(--teams-purple)' } : {}}>
                    {!isMe && (
                      <div className="msg-from" style={{ display: 'flex', alignItems: 'center' }}>
                        <span>{senderName}</span>
                      </div>
                    )}

                    {m.replyTo && (
                      <div
                        style={{
                          fontSize: 11,
                          padding: '4px 8px',
                          marginBottom: 6,
                          borderLeft: `3px solid ${isMe ? '#fff' : '#6366f1'}`,
                          background: isMe ? 'rgba(255,255,255,0.14)' : 'rgba(99,102,241,0.08)',
                          borderRadius: 4,
                        }}
                      >
                        <strong>{m.replyTo.senderName}:</strong> {String(m.replyTo.text || '').slice(0, 80)}
                      </div>
                    )}

                    <div className="msg-text">{renderMessageText(m.text, isMe)}</div>

                    {Array.isArray(m.attachments) && m.attachments.length > 0 && (
                      <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                        {m.attachments.map((att, idx) => {
                          const fileUrl = resolveUrl(att.url || '')
                          const isImage = String(att.mimetype || '').startsWith('image/')
                          return isImage ? (
                            <a key={idx} href={fileUrl} target="_blank" rel="noopener noreferrer">
                              <img
                                src={fileUrl}
                                alt={att.originalName || att.filename}
                                style={{ maxWidth: 240, maxHeight: 160, borderRadius: 8, objectFit: 'cover' }}
                              />
                            </a>
                          ) : (
                            <a
                              key={idx}
                              href={fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '6px 10px',
                                borderRadius: 6,
                                background: isMe ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.05)',
                                color: isMe ? '#fff' : 'inherit',
                                fontSize: 12,
                                textDecoration: 'none',
                              }}
                            >
                              <FileText size={14} />
                              <span>{att.originalName || att.filename}</span>
                            </a>
                          )
                        })}
                      </div>
                    )}

                    {timeStr && (
                      <span className="msg-time" style={isMe ? { color: 'rgba(255,255,255,0.75)' } : {}}>
                        {timeStr}
                      </span>
                    )}
                  </div>

                  {/* Reactions + Premium Hover Action Pill */}
                  <div className="msg-actions-row" style={{ justifyContent: isMe ? 'flex-end' : 'flex-start' }}>
                    {reactions.map(([emoji, users]) => (
                      <button
                        key={emoji}
                        type="button"
                        className={`msg-reaction-chip ${users.includes(currentUser?.id) ? 'is-mine' : ''}`}
                        onClick={() => handleReact(msgId, emoji)}
                      >
                        {renderReactionIcon(emoji)}
                        <span>{users.length}</span>
                      </button>
                    ))}

                    <div className="msg-react-bar">
                      {QUICK_REACTIONS.map(({ key, label, Icon, color }) => (
                        <button
                          key={key}
                          type="button"
                          className="msg-react-btn"
                          onClick={() => handleReact(msgId, key)}
                          title={label}
                          aria-label={label}
                          style={{ '--react-color': color }}
                        >
                          <Icon size={13} strokeWidth={2.1} />
                        </button>
                      ))}
                      <span className="msg-react-divider" />
                      <button
                        type="button"
                        className="msg-react-btn"
                        onClick={() => setReplyTo(m)}
                        title="Reply"
                        aria-label="Reply"
                      >
                        <Reply size={13} strokeWidth={2.1} />
                      </button>
                      {isMe && (
                        <button
                          type="button"
                          className="msg-react-btn danger"
                          onClick={() => handleDelete(msgId)}
                          title="Delete"
                          aria-label="Delete"
                        >
                          <Trash2 size={13} strokeWidth={2.1} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* @mention autocomplete popup */}
      {mentionCandidates.length > 0 && (
        <div
          style={{
            position: 'absolute',
            bottom: 68,
            left: 16,
            right: 16,
            maxWidth: 320,
            background: 'var(--card, #fff)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            boxShadow: '0 10px 24px rgba(0,0,0,0.14)',
            zIndex: 20,
            overflow: 'hidden',
          }}
        >
          {mentionCandidates.map((emp) => (
            <button
              key={emp.id || emp._id}
              type="button"
              onClick={() => insertMention(emp)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 12px',
                border: 'none',
                borderBottom: '1px solid var(--border)',
                background: 'transparent',
                color: 'var(--text)',
                textAlign: 'left',
                cursor: 'pointer',
                fontSize: 13,
              }}
            >
              <AtSign size={13} color="#6366f1" />
              <span style={{ fontWeight: 600 }}>{emp.fullName || emp.username}</span>
              <span style={{ fontSize: 11, color: 'var(--muted)', marginLeft: 'auto' }}>{emp.department}</span>
            </button>
          ))}
        </div>
      )}

      {/* Reply & Attachment Preview Bars */}
      {(replyTo || attachments.length > 0) && (
        <div style={{ padding: '6px 14px', borderTop: '1px solid var(--border)', background: 'var(--card-2)', display: 'grid', gap: 6 }}>
          {replyTo && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
              <span>
                Replying to <strong>{replyTo.senderName || 'Colleague'}</strong>: {String(replyTo.text || '').slice(0, 60)}
              </span>
              <button type="button" onClick={() => setReplyTo(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}>
                <X size={14} />
              </button>
            </div>
          )}
          {attachments.length > 0 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {attachments.map((att, idx) => (
                <span
                  key={idx}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 8px',
                    borderRadius: 6,
                    background: 'var(--teams-purple-light)',
                    color: 'var(--teams-purple)',
                    fontSize: 12,
                  }}
                >
                  <FileText size={12} />
                  <span>{att.originalName || att.filename}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. Message Input */}
      <form className="msg-input" onSubmit={handleSend} style={{ borderTopColor: 'var(--teams-purple-border)' }}>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          style={{ display: 'none' }}
          onChange={handleFileSelect}
        />
        <button
          type="button"
          className="btn-conv-tool"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          title="Attach files"
        >
          <Paperclip size={15} />
        </button>
        <input
          type="text"
          value={inputText}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={`Message ${String(conversation.title || '').replace(/^#+/, '').trim()}... (Type @ to mention, Enter to send)`}
          disabled={sending}
        />
        <button
          type="submit"
          disabled={(!inputText.trim() && attachments.length === 0) || sending || uploading}
          className="btn-msg-send"
          style={{ background: 'var(--teams-purple)' }}
        >
          <Send size={15} strokeWidth={2.4} />
          <span>{uploading ? 'Uploading...' : 'Send'}</span>
        </button>
      </form>

      {/* Group Members & Super Admin Manage Modal */}
      {showMembersModal && (
        <div className="onboarding-modal-overlay">
          <div className="onboarding-modal" style={{ maxWidth: 460 }}>
            <div className="onboarding-modal-head">
              <div>
                <h3 style={{ margin: 0, fontSize: 15 }}>
                  {conversation.title} — Members
                </h3>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
                  {isSuperAdmin
                    ? 'Super Admin: View, add/remove members, rename, or delete group'
                    : 'Members in this group/channel'}
                </p>
              </div>
              <button
                type="button"
                className="btn-close-quick"
                onClick={() => setShowMembersModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveGroup}>
              <div style={{ display: 'grid', gap: 12, margin: '14px 0' }}>
                {isSuperAdmin && (
                  <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
                    <span>Group / Channel Name</span>
                    <input
                      type="text"
                      value={groupTitleDraft}
                      onChange={(e) => setGroupTitleDraft(e.target.value)}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border)',
                        background: 'var(--card-2)',
                        color: 'var(--text)',
                        font: 'inherit',
                      }}
                    />
                  </label>
                )}

                <div style={{ fontSize: 13, fontWeight: 600 }}>
                  {isGroup
                    ? `Current Members (${(conversation.memberDetails || []).length})`
                    : 'Public Channel (Visible to all team members)'}
                </div>

                {!isSuperAdmin ? (
                  <div style={{ maxHeight: 200, overflowY: 'auto', display: 'grid', gap: 6 }}>
                    {(conversation.memberDetails || []).map((m) => (
                      <div
                        key={m.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          padding: '6px 10px',
                          borderRadius: 6,
                          border: '1px solid var(--border)',
                          fontSize: 13,
                        }}
                      >
                        <span>{m.name}</span>
                        <span style={{ fontSize: 11, color: 'var(--muted)' }}>{m.department}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    style={{
                      maxHeight: 210,
                      overflowY: 'auto',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                      padding: 8,
                      display: 'grid',
                      gap: 6,
                    }}
                  >
                    {[
                      ...(currentUser?.id
                        ? [{ id: currentUser.id, fullName: `${currentUser.name || currentUser.username} (You)`, department: currentUser.role }]
                        : []),
                      ...employees.filter((e) => !e.isClient),
                    ].map((emp) => {
                      const empId = Number(emp.id || emp._id)
                      const checked = groupMembersDraft.includes(empId)
                      return (
                        <label
                          key={empId}
                          style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setGroupMembersDraft((prev) =>
                                checked ? prev.filter((id) => id !== empId) : [...prev, empId]
                              )
                            }}
                          />
                          <span>{emp.fullName || emp.username}</span>
                          <span style={{ fontSize: 11, color: 'var(--muted)', marginLeft: 'auto' }}>
                            {emp.department}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="onboarding-modal-actions" style={{ justifyContent: 'space-between' }}>
                {isSuperAdmin ? (
                  <button
                    type="button"
                    className="btn-dash-action"
                    onClick={handleDeleteGroup}
                    disabled={savingGroup}
                    style={{ color: '#ef4444', borderColor: '#fecaca' }}
                  >
                    Delete Group
                  </button>
                ) : (
                  <span />
                )}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn-dash-action"
                    onClick={() => setShowMembersModal(false)}
                  >
                    Close
                  </button>
                  {isSuperAdmin && (
                    <button
                      type="submit"
                      className="btn-dash-primary"
                      disabled={savingGroup}
                      style={{ background: 'var(--teams-purple)', borderColor: 'var(--teams-purple-dark)' }}
                    >
                      {savingGroup ? 'Saving...' : 'Save Changes'}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
