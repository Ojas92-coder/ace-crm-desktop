import React, { useState, useEffect, useRef } from 'react'
import { Hash, Building2, RefreshCw, Sparkles, MessageSquare, Download } from 'lucide-react'
import MessageInput from './MessageInput'
import api, { resolveUrl } from '../utils/api'
import { getUser } from '../utils/auth'
import { buildAuthenticatedDbStreamUrl, buildAuthenticatedDriveStreamUrl, downloadFileInChunks } from '../utils/driveUpload'
import { extractDriveFileId, formatFileSize } from './TaskAttachmentsBar'
import ChatVideoPlayer from './ChatVideoPlayer'

function getAttachmentUrl(attachment) {
  const driveFileId = String(attachment?.driveFileId || attachment?.fileId || '').trim()
  const filename = attachment?.originalName || attachment?.filename || 'Chat attachment'
  const mediaUid = String(attachment?.dbMediaUid || '').trim()
  if (mediaUid) return buildAuthenticatedDbStreamUrl(mediaUid, filename)
  if (driveFileId) return buildAuthenticatedDriveStreamUrl(driveFileId, filename)
  const url = String(attachment?.url || '').trim()
  if (/^\/uploads\/[a-zA-Z0-9._-]+$/.test(url)) return resolveUrl(url)
  if (/^https:\/\/drive\.google\.com\//i.test(url)) return url
  return ''
}

function isImageAttachment(attachment) {
  const type = String(attachment?.mimetype || attachment?.mimeType || '').toLowerCase()
  return type.startsWith('image/')
}

function isVideoAttachment(attachment) {
  const type = String(attachment?.mimetype || attachment?.mimeType || '').toLowerCase()
  return type.startsWith('video/')
}

function renderMessageText(text) {
  return String(text || '').split(/(@[A-Za-z0-9_.-]+)/g).map((part, index) =>
    part.startsWith('@') && part.length > 1
      ? <strong key={index} className="portal-msg-mention">{part}</strong>
      : <React.Fragment key={index}>{part}</React.Fragment>
  )
}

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
  const [error, setError] = useState('')
  const [downloadState, setDownloadState] = useState(null)
  const messagesEndRef = useRef(null)
  const currentUser = getUser()
  const isClient = conversation.type === 'client'
  const clientId = conversation.client?.id || conversation.client?._id || conversation.client_id

  useEffect(() => {
    let mounted = true
    setMessages([])
    setError('')
    load(mounted)
    const timer = setInterval(() => {
      if (mounted && (conversation?._id || (isClient && clientId))) load(true, true)
    }, 4000)
    return () => {
      mounted = false
      clearInterval(timer)
    }
  }, [conversation?._id, conversation?.type, clientId])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function load(mounted = true, silent = false){
    if (!conversation || (!conversation._id && !(isClient && clientId))) return
    if (!silent) setLoading(true)
    try{
      const endpoint = isClient
        ? `/api/clients/${clientId}/portal-messages/thread`
        : `/api/messages/conversations/${conversation._id}/messages`
      const res = await api.authFetch(endpoint)
      if (!res.ok) {
        const result = await res.json().catch(() => ({}))
        throw new Error(result.message || 'Unable to load this conversation')
      }
      const data = await res.json()
      if (mounted) {
        setMessages(Array.isArray(data) ? data : (data?.messages || []))
        setError('')
      }
    }catch(e){
      if (mounted) setError(e.message || 'Unable to load this conversation')
      console.error('Conversation load error:', e)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await load(true)
  }

  async function handleSend(text, attachments = []){
    if (!conversation || (!conversation._id && !(isClient && clientId))) return
    setError('')
    try{
      const endpoint = isClient
        ? `/api/clients/${clientId}/portal-messages`
        : `/api/messages/conversations/${conversation._id}/messages`
      const res = await api.authFetch(endpoint, {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify(isClient ? { message: text, attachments } : { text })
      })
      if (!res.ok) {
        const result = await res.json().catch(() => ({}))
        throw new Error(result.message || 'Unable to send this message')
      }
      const m = await res.json()
      if (isClient) {
        void load(true, true)
        return { messageId: m.id }
      }
      setMessages(prev => [...prev, m])
      return true
    }catch(e){
      setError(e.message || 'Unable to send this message')
      console.error('Conversation send error:', e)
      return false
    }
  }

  async function handleDownloadAttachment(attachment, key) {
    const fileName = attachment.originalName || attachment.filename || 'Chat attachment'
    const driveId = attachment.driveFileId || attachment.fileId || extractDriveFileId(attachment)
    const url = getAttachmentUrl(attachment)
    if (!driveId && !url) {
      setError(`Download is unavailable for ${fileName}.`)
      return
    }

    setError('')
    setDownloadState({ key, pct: 0 })
    try {
      await downloadFileInChunks({
        driveId,
        url: driveId ? undefined : url,
        fileName,
        onProgress: (progress) => {
          setDownloadState({ key, pct: Number(progress?.pct || 0) })
        },
      })
    } catch (downloadError) {
      setError(`Could not download ${fileName}: ${downloadError.message || 'Please try again.'}`)
    } finally {
      setDownloadState(null)
    }
  }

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
        {error && !messages.length ? (
          <div className="empty-chat-state">
            <div className="empty-chat-icon">
              <MessageSquare size={28} />
            </div>
            <h4>Chat unavailable</h4>
            <p>{error}</p>
          </div>
        ) : loading ? (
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
            const isMe = isClient
              ? Number(m.sender_id) === Number(currentUser?.id)
              : m.sender?._id === currentUser?.id ||
                m.sender?.username === currentUser?.username ||
                m.sender?.username === 'You'
            const senderName = isMe
              ? 'You'
              : (isClient ? (m.sender_name || 'Client dealer') : (m.sender?.username || 'Team Member'))
            const time = isClient ? m.created_at : m.createdAt
            const text = isClient ? m.message_text : m.text
            const attachments = Array.isArray(m.attachments) ? m.attachments : []
            const timeStr = time
              ? new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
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
                    {text && <div className="msg-text">{renderMessageText(text)}</div>}
                    {attachments.length > 0 && (
                      <div className="portal-msg-media">
                        {attachments.map((attachment, index) => {
                          const url = getAttachmentUrl(attachment)
                          const name = attachment.originalName || attachment.filename || 'Chat media'
                          const sizeLabel = formatFileSize(attachment.size || attachment.fileSize || attachment.file_size_bytes)
                          if (attachment.status === 'uploading' || attachment.status === 'failed') {
                            return (
                              <div className="portal-msg-pending" key={`${m._id || m.id}-media-${index}`}>
                                <span>{name}{sizeLabel ? ` · ${sizeLabel}` : ''}</span>
                                <small>{attachment.status === 'uploading'
                                  ? (isMe ? 'Sending file…' : 'File is being sent…')
                                  : 'Could not send file; retry from the composer'}</small>
                              </div>
                            )
                          }
                          if (!url) return null
                          return (
                            <div key={`${m._id || m.id}-media-${index}`}>
                              {isVideoAttachment(attachment) ? (
                                <ChatVideoPlayer attachment={attachment} src={url} name={name} />
                              ) : isImageAttachment(attachment) ? (
                                <img src={url} alt={name} loading="lazy" />
                              ) : (
                                <a href={url} target="_blank" rel="noreferrer">{name}</a>
                              )}
                              <div className="portal-msg-media-actions">
                                <small>{name}{sizeLabel ? ` · ${sizeLabel}` : ''}</small>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadAttachment(attachment, `${m._id || m.id}-${index}`)}
                                  disabled={Boolean(downloadState)}
                                  aria-label={`Download ${name}`}
                                >
                                  <Download size={13} />
                                  {downloadState?.key === `${m._id || m.id}-${index}`
                                    ? `${downloadState.pct}%`
                                    : 'Download'}
                                </button>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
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
      {error && messages.length > 0 && <p className="conv-error-message" role="alert">{error}</p>}
      <MessageInput
        onSend={handleSend}
        allowAttachments={isClient}
        clientName={conversation.client?.name || ''}
        conversationTitle={conversation.title || 'Client conversation'}
        clientId={conversation.client?.id || conversation.client?._id || (isClient ? clientId : null)}
      />
    </div>
  )
}
