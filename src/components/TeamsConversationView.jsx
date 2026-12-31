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
  Film,
  AtSign,
  Users,
  Download,
  Forward,
  Check,
  Search,
} from 'lucide-react'
import api, { resolveUrl } from '../utils/api'
import { getUser, getAuth } from '../utils/auth'
import {
  uploadFileToCrmDrive,
  buildAuthenticatedDriveStreamUrl,
  buildAuthenticatedDbStreamUrl,
  downloadFileInChunks,
} from '../utils/driveUpload'

const isVideoAtt = (att) => {
  const mime = String(att?.mimetype || att?.mimeType || '').toLowerCase()
  const name = String(att?.originalName || att?.filename || att?.name || '').toLowerCase()
  return mime.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv|avi)$/i.test(name)
}

const isImageAtt = (att) => {
  const mime = String(att?.mimetype || att?.mimeType || '').toLowerCase()
  const name = String(att?.originalName || att?.filename || att?.name || '').toLowerCase()
  return mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(name)
}

const resolveAttStreamUrl = (att) => {
  const mediaUid = String(att?.dbMediaUid || '').trim()
  if (mediaUid) return buildAuthenticatedDbStreamUrl(mediaUid, att.originalName || att.filename || att.name || 'file')
  if (att?.driveId) {
    const auth = getAuth()
    const token = auth?.token || ''
    return buildAuthenticatedDriveStreamUrl(att.driveId, att.originalName || att.filename || att.name || 'file', token)
  }
  return resolveUrl(att?.url || '')
}

const QUICK_EMOJIS = ['👍', '❤️', '🔥', '✅']

function getInitials(name) {
  if (!name) return 'TM'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

function renderMessageText(text) {
  if (!text) return null
  const parts = String(text).split(/(@[A-Za-z0-9_.\-]+)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('@') && part.length > 1) {
      return (
        <span key={idx} className="tcv-mention-tag">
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
  const [uploadPct, setUploadPct] = useState(0)
  const [uploadJobs, setUploadJobs] = useState([])
  const [inputText, setInputText] = useState('')
  const [attachments, setAttachments] = useState([])
  const [mentions, setMentions] = useState([])
  const [mentionQuery, setMentionQuery] = useState(null)
  const [mentionActiveIdx, setMentionActiveIdx] = useState(0)
  const [replyTo, setReplyTo] = useState(null)
  const [showMembersModal, setShowMembersModal] = useState(false)
  const [groupTitleDraft, setGroupTitleDraft] = useState('')
  const [groupMembersDraft, setGroupMembersDraft] = useState([])
  const [memberSearch, setMemberSearch] = useState('')
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState(false)
  const [groupModalError, setGroupModalError] = useState('')
  const [savingGroup, setSavingGroup] = useState(false)
  const [dragReply, setDragReply] = useState({ msgId: null, offsetX: 0 })
  const [forwardMsg, setForwardMsg] = useState(null)
  const [forwardConversations, setForwardConversations] = useState([])
  const [forwardSearch, setForwardSearch] = useState('')
  const [forwardSelected, setForwardSelected] = useState([]) // [{ kind: 'employee'|'conv', id, label, item }]
  const [forwarding, setForwarding] = useState(false)
  const [forwardNotice, setForwardNotice] = useState('')
  const messagesEndRef = useRef(null)
  const fileInputRef = useRef(null)
  const messageInputRef = useRef(null)
  const dragStartRef = useRef({ msgId: null, startX: 0, startY: 0, active: false })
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
    setDragReply({ msgId: null, offsetX: 0 })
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
        if (mounted) setMessages(Array.isArray(data) ? data : (Array.isArray(data?.messages) ? data.messages : []))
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
      setMentionActiveIdx(0)
    } else {
      setMentionQuery(null)
      setMentionActiveIdx(0)
    }
  }

  function insertMention(emp) {
    const rawName = emp.username || emp.fullName || emp.name || 'user'
    const tag = rawName.replace(/\s+/g, '')
    const updated = inputText.replace(/(?:^|\s)@([A-Za-z0-9_.\-]*)$/, (m) => {
      const prefix = m.startsWith(' ') ? ' ' : ''
      return `${prefix}@${tag} `
    })
    setInputText(updated)
    setMentions((prev) => {
      const id = emp.id || emp._id
      if (prev.some((p) => p.id === id)) return prev
      return [...prev, { id, name: emp.fullName || emp.name || emp.username }]
    })
    setMentionQuery(null)
  }

  async function handleFileSelect(e) {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return
    const supported = files.filter((file) => file.type.startsWith('image/') || file.type.startsWith('video/'))
    const slots = Math.max(0, 10 - attachments.length)
    setAttachments((prev) => [...prev, ...supported.slice(0, slots).map((file) => ({
      file,
      uploadId: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      filename: file.name,
      originalName: file.name,
      mimetype: file.type,
      size: file.size,
    }))])
    if (supported.length !== files.length) setGroupModalError('Only image and video files can be attached.')
    else if (supported.length > slots) setGroupModalError('You can attach up to 10 media files per message.')
  }

  async function uploadTeamAttachment(job) {
    setUploadJobs((prev) => prev.map((item) => item.uploadId === job.uploadId ? { ...item, status: 'uploading', pct: 0 } : item))
    try {
      const up = await uploadFileToCrmDrive(job.file, { scope: 'team-group-chat' }, (progress) => {
        const pct = typeof progress === 'number' ? progress : Number(progress?.pct || 0)
        setUploadJobs((prev) => prev.map((item) => item.uploadId === job.uploadId ? { ...item, pct } : item))
      })
      const driveId = up?.driveId || up?.driveFileId || up?.fileId || null
      const dbMediaUid = up?.dbMediaUid || null
      const uploaded = {
        uploadId: job.uploadId,
        status: 'complete',
        driveId,
        mediaUid: up?.mediaUid || null,
        url: up?.url || (driveId ? `/api/drive/stream/${driveId}` : ''),
        dbMediaUid,
        dbStreamUrl: up?.dbStreamUrl || null,
        filename: up?.name || job.file.name,
        originalName: job.file.name,
        mimetype: job.file.type,
        size: up?.size || job.file.size,
      }
      if (!uploaded.driveId && !uploaded.url) throw new Error(`Drive upload did not return a file reference for ${job.file.name}`)
      const response = await api.authFetch(`/api/teams/messages/${job.messageId}/attachments/${encodeURIComponent(job.uploadId)}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ attachment: uploaded }),
      })
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message || `Could not finish uploading ${job.file.name}`)
      setUploadJobs((prev) => prev.filter((item) => item.uploadId !== job.uploadId))
      void loadMessages(true, true)
    } catch (error) {
      await api.authFetch(`/api/teams/messages/${job.messageId}/attachments/${encodeURIComponent(job.uploadId)}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'failed' }),
      }).catch(() => {})
      setUploadJobs((prev) => prev.map((item) => item.uploadId === job.uploadId ? { ...item, status: 'failed', error: error.message || 'Upload failed' } : item))
      void loadMessages(true, true)
    }
  }

  async function handleSend(e) {
    if (e) e.preventDefault()
    if ((!inputText.trim() && attachments.length === 0) || !conversation?._id) return

    const textToSend = inputText.trim()
    const filesToSend = [...attachments]
    const mentionsToSend = [...mentions]
    const replyId = replyTo?.id || replyTo?._id || null

    setSending(true)

    try {
      const res = await api.authFetch(`/api/teams/conversations/${conversation._id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: textToSend,
          attachments: filesToSend.map((item) => ({
            uploadId: item.uploadId,
            filename: item.file.name,
            originalName: item.file.name,
            mimetype: item.file.type,
            size: item.file.size,
            status: 'uploading',
          })),
          mentions: mentionsToSend,
          replyToId: replyId,
        }),
      })
      if (res.ok) {
        const responseData = await res.json()
        const newMsg = responseData.message || responseData
        setMessages((prev) => [...prev, newMsg])
        setInputText('')
        setAttachments([])
        setMentions([])
        setReplyTo(null)
        setMentionQuery(null)
        if (filesToSend.length > 0) {
          const jobs = filesToSend.map((item) => ({ file: item.file, uploadId: item.uploadId, messageId: newMsg.id || newMsg._id }))
          setUploadJobs((prev) => [...prev, ...jobs.map((job) => ({ ...job, status: 'queued', pct: 0 }))])
          for (const job of jobs) void uploadTeamAttachment(job)
        }
        if (onRefresh) onRefresh(true)
        window.dispatchEvent(new Event('ace-chat-unread-updated'))
      } else {
        const result = await res.json().catch(() => ({}))
        throw new Error(result.message || result.error || 'Unable to send this message')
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

  async function openForwardModal(msg) {
    setForwardMsg(msg)
    setForwardSearch('')
    setForwardSelected([])
    try {
      const res = await api.authFetch('/api/teams/conversations')
      if (res.ok) {
        const data = await res.json().catch(() => ({}))
        const list = Array.isArray(data) ? data : data.conversations || []
        setForwardConversations(list.filter((c) => c.teamsChatType !== 'direct' && c.teams_chat_type !== 'direct'))
      }
    } catch {
      // non-fatal; employees list is still available
    }
  }

  function toggleForwardTarget(target) {
    setForwardSelected((prev) => {
      const exists = prev.some((t) => t.kind === target.kind && String(t.id) === String(target.id))
      if (exists) return prev.filter((t) => !(t.kind === target.kind && String(t.id) === String(target.id)))
      return [...prev, target]
    })
  }

  async function handleConfirmForward() {
    if (!forwardMsg || forwardSelected.length === 0 || forwarding) return
    setForwarding(true)
    try {
      const rawAtts = Array.isArray(forwardMsg.attachments) ? forwardMsg.attachments : []
      const cleanAtts = rawAtts
        .filter((a) => a && a.status !== 'uploading' && a.status !== 'failed')
        .map((a) => ({
          url: a.url || (a.driveFileId || a.driveId ? `/api/drive/stream/${a.driveFileId || a.driveId}` : ''),
          driveFileId: a.driveFileId || a.driveId || null,
          driveId: a.driveId || a.driveFileId || null,
          filename: a.filename || a.originalName || 'file',
          originalName: a.originalName || a.filename || 'file',
          size: a.size || 0,
          mimetype: a.mimetype || a.mimeType || 'application/octet-stream',
        }))
      const textBody = String(forwardMsg.text || '').trim() || (cleanAtts.length > 0 ? 'Forwarded media' : '')

      for (const target of forwardSelected) {
        let targetConvId = target.kind === 'conv' ? target.id : null
        if (target.kind === 'employee') {
          const emp = target.item
          const dmRes = await api.authFetch('/api/teams/direct-chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              targetUserId: emp.isClient ? null : (emp.id || emp._id),
              targetClientId: emp.isClient ? emp.clientId : null,
              targetUsername: emp.username,
              targetFullName: emp.fullName || emp.name,
            }),
          })
          if (dmRes.ok) {
            const dmData = await dmRes.json()
            targetConvId = dmData?._id || dmData?.id
          }
        }
        if (targetConvId) {
          await api.authFetch(`/api/teams/conversations/${targetConvId}/messages`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: textBody,
              attachments: cleanAtts,
            }),
          })
        }
      }

      const count = forwardSelected.length
      setForwardMsg(null)
      setForwardSelected([])
      setForwardNotice(`Forwarded to ${count} ${count === 1 ? 'chat' : 'chats'}`)
      setTimeout(() => setForwardNotice(''), 2600)
      if (onRefresh) onRefresh(true)
    } catch (err) {
      console.error('Forward failed:', err)
    } finally {
      setForwarding(false)
    }
  }

  function handleBubblePointerDown(e, msgId) {
    if (e.button && e.button !== 0) return
    if (e.target?.closest?.('button, a, video, audio, input, textarea')) return
    dragStartRef.current = { msgId, startX: e.clientX, startY: e.clientY, active: true }
  }

  function handleBubblePointerMove(e, msgId) {
    const st = dragStartRef.current
    if (!st.active || st.msgId !== msgId) return
    const dx = e.clientX - st.startX
    const dy = e.clientY - st.startY
    if (Math.abs(dy) > 28 && Math.abs(dx) < 15) {
      dragStartRef.current = { msgId: null, startX: 0, startY: 0, active: false }
      setDragReply({ msgId: null, offsetX: 0 })
      return
    }
    if (Math.abs(dx) > 8) {
      const clamped = Math.max(-72, Math.min(72, dx))
      setDragReply({ msgId, offsetX: clamped })
    }
  }

  function handleBubblePointerEnd(m) {
    const st = dragStartRef.current
    const currentOffset = dragReply.msgId === (m._id || m.id) ? dragReply.offsetX : 0
    dragStartRef.current = { msgId: null, startX: 0, startY: 0, active: false }
    if (st.active && Math.abs(currentOffset) >= 42) {
      setReplyTo(m)
      setTimeout(() => messageInputRef.current?.focus(), 20)
    }
    setDragReply({ msgId: null, offsetX: 0 })
  }

  const isDirect =
    conversation.teamsChatType === 'direct' ||
    conversation.teams_chat_type === 'direct' ||
    conversation.type === 'direct'
  const isGroup =
    !isDirect &&
    Boolean(
      conversation.isGroup ||
      conversation.teamsChatType === 'group' ||
      conversation.teams_chat_type === 'group'
    )

  const mentionPool = (() => {
    const byId = new Map()
    if (isGroup) {
      // Group chat: ONLY members added to this group can be @mentioned
      const groupMembers = Array.isArray(conversation?.memberDetails) ? conversation.memberDetails : []
      if (groupMembers.length > 0) {
        for (const m of groupMembers) {
          const id = Number(m?.id || m?._id)
          if (!id || id === Number(currentUser?.id)) continue
          byId.set(id, {
            ...m,
            id,
            fullName: m.fullName || m.name || m.username,
            department: String(m.role || '').toLowerCase() === 'client' ? 'Client' : m.department || 'Team',
          })
        }
      } else if (Array.isArray(conversation?.members)) {
        const memberIds = new Set(conversation.members.map((id) => Number(id)).filter(Boolean))
        for (const e of employees) {
          const id = Number(e?.id || e?._id)
          if (!id || id === Number(currentUser?.id) || !memberIds.has(id) || byId.has(id)) continue
          byId.set(id, e)
        }
      }
      return Array.from(byId.values())
    }

    // Personal (direct) chat or Channel: any employee can be @mentioned
    for (const e of employees) {
      const id = Number(e?.id || e?._id)
      if (!id || id === Number(currentUser?.id) || byId.has(id)) continue
      byId.set(id, e)
    }
    if (isDirect && employeeMeta) {
      const peerId = Number(employeeMeta?.id || employeeMeta?._id || 0)
      if (peerId && peerId !== Number(currentUser?.id) && !byId.has(peerId)) {
        byId.set(peerId, employeeMeta)
      }
    }
    return Array.from(byId.values())
  })()

  const mentionCandidates =
    mentionQuery !== null
      ? mentionPool
          .filter((e) =>
            `${e.fullName || ''} ${e.name || ''} ${e.username || ''} ${e.department || ''} ${e.role || ''}`
              .toLowerCase()
              .includes(mentionQuery)
          )
          .slice(0, 20)
      : []

  function handleKeyDown(e) {
    if (mentionCandidates.length > 0 && mentionQuery !== null) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setMentionActiveIdx((idx) => (idx + 1) % mentionCandidates.length)
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setMentionActiveIdx((idx) => (idx - 1 + mentionCandidates.length) % mentionCandidates.length)
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        setMentionQuery(null)
        return
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        const picked = mentionCandidates[mentionActiveIdx] || mentionCandidates[0]
        if (picked) insertMention(picked)
        return
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }
  const groupCreatorId = Number(conversation.createdBy || conversation.created_by || 0)
  const isGroupAdmin = Boolean(groupCreatorId && groupCreatorId === Number(currentUser?.id))
  const canManageGroup = isSuperAdmin || isGroupAdmin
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
    setMemberSearch('')
    setConfirmDeleteGroup(false)
    setGroupModalError('')
    setShowMembersModal(true)
  }

  async function handleSaveGroup(e) {
    e.preventDefault()
    if (!conversation?._id) return
    setSavingGroup(true)
    setGroupModalError('')
    try {
      const res = await api.authFetch(`/api/teams/channels/${conversation._id}/members`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: groupTitleDraft.trim() || conversation.title,
          members: groupMembersDraft,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setGroupModalError(data.error || data.message || 'Could not update group')
        return
      }
      const updated = data.conversation || data
      setShowMembersModal(false)
      if (onChannelUpdated) onChannelUpdated(updated)
    } catch (err) {
      setGroupModalError(err.message || 'Failed to update group')
    } finally {
      setSavingGroup(false)
    }
  }

  async function handleDeleteGroup() {
    if (!conversation?._id) return
    setSavingGroup(true)
    setGroupModalError('')
    try {
      const res = await api.authFetch(`/api/teams/channels/${conversation._id}`, {
        method: 'DELETE',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setGroupModalError(data.error || data.message || 'Could not delete group')
        return
      }
      setShowMembersModal(false)
      if (onChannelDeleted) onChannelDeleted(conversation._id)
    } catch (err) {
      setGroupModalError(err.message || 'Failed to delete group')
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

            const isDragged = dragReply.msgId === msgId
            const dragX = isDragged ? dragReply.offsetX : 0
            const dragReady = Math.abs(dragX) >= 42

            return (
              <div key={msgId} className={`msg-row ${isMe ? 'msg-out' : 'msg-in'}`}>
                {!isMe && (
                  <div className="msg-sender-avatar" title={senderName} style={{ background: 'var(--teams-purple-light)', color: 'var(--teams-purple)' }}>
                    {getInitials(senderName)}
                  </div>
                )}
                <div
                  className="msg-bubble-wrap"
                  onPointerDown={(e) => handleBubblePointerDown(e, msgId)}
                  onPointerMove={(e) => handleBubblePointerMove(e, msgId)}
                  onPointerUp={() => handleBubblePointerEnd(m)}
                  onPointerCancel={() => handleBubblePointerEnd(m)}
                  style={{
                    transform: dragX ? `translateX(${dragX}px)` : undefined,
                    transition: isDragged ? 'none' : 'transform 0.18s ease',
                    cursor: 'grab',
                    userSelect: isDragged ? 'none' : undefined,
                  }}
                  title="Drag left/right to reply"
                >
                  {isDragged && Math.abs(dragX) > 14 && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '50%',
                        [dragX > 0 ? 'left' : 'right']: -32,
                        transform: 'translateY(-50%)',
                        width: 24,
                        height: 24,
                        borderRadius: 999,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: dragReady ? 'var(--teams-purple, #5b5fc7)' : 'rgba(148,163,184,0.25)',
                        color: dragReady ? '#fff' : 'var(--muted)',
                        pointerEvents: 'none',
                      }}
                    >
                      <Reply size={13} />
                    </div>
                  )}
                  {/* Hover-Only Floating Reaction & Action Toolbar */}
                  <div className={`msg-hover-toolbar ${isMe ? 'is-mine' : 'is-theirs'}`}>
                    {QUICK_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => handleReact(msgId, em)}
                        title={`React ${em}`}
                        className="msg-hover-emoji-btn"
                      >
                        {em}
                      </button>
                    ))}
                    <span className="msg-hover-sep" />
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTo(m)
                        setTimeout(() => messageInputRef.current?.focus(), 20)
                      }}
                      title="Reply"
                      className="msg-hover-act-btn"
                    >
                      <Reply size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void openForwardModal(m)}
                      title="Forward / Share"
                      className="msg-hover-act-btn"
                    >
                      <Forward size={13} />
                    </button>
                    {isMe && (
                      <button
                        type="button"
                        onClick={() => handleDelete(msgId)}
                        title="Delete"
                        className="msg-hover-act-btn is-danger"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>

                  <div className={`msg-bubble${Array.isArray(m.attachments) && m.attachments.length > 0 && (!m.text || /attachment/i.test(m.text)) ? ' media-only' : ''}`}>
                    {!isMe && (
                      <div className="msg-from" style={{ display: 'flex', alignItems: 'center' }}>
                        <span>{senderName}</span>
                      </div>
                    )}

                    {m.replyTo && (
                      <div
                        className="msg-reply-quote"
                        style={{
                          fontSize: 11,
                          padding: '4px 8px',
                          marginBottom: 6,
                          borderLeft: '3px solid #5b5fc7',
                          background: 'rgba(91, 95, 199, 0.08)',
                          borderRadius: 4,
                        }}
                      >
                        <strong>{m.replyTo.senderName}:</strong> {String(m.replyTo.text || '').slice(0, 80)}
                      </div>
                    )}

                    {!(Array.isArray(m.attachments) && m.attachments.length > 0 && (!m.text || /attachment/i.test(m.text))) && (
                      <div className="msg-text">{renderMessageText(m.text, isMe)}</div>
                    )}

                    {Array.isArray(m.attachments) && m.attachments.length > 0 && (
                      <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
                        {m.attachments.map((att, idx) => {
                          const fileUrl = resolveAttStreamUrl(att)
                          const fileName = att.originalName || att.filename || att.name || 'attachment'
                          const isVid = isVideoAtt(att)
                          const isImg = !isVid && isImageAtt(att)
                          if (att.status === 'uploading' || att.status === 'failed') {
                            const job = uploadJobs.find((item) => item.uploadId === att.uploadId)
                            const pct = job?.pct ?? 0
                            const isFailed = att.status === 'failed' || job?.status === 'failed'
                            return (
                              <div
                                key={idx}
                                style={{
                                  display: 'grid',
                                  gap: 6,
                                  minWidth: 210,
                                  maxWidth: 270,
                                  padding: '8px 10px',
                                  borderRadius: 10,
                                  background: isMe ? 'rgba(255,255,255,0.16)' : 'rgba(91, 95, 199, 0.08)',
                                  border: `1px solid ${isFailed ? 'rgba(239, 68, 68, 0.45)' : isMe ? 'rgba(255,255,255,0.24)' : 'rgba(91, 95, 199, 0.22)'}`,
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 12 }}>
                                  <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {fileName}
                                  </span>
                                  <span style={{ fontWeight: 700, fontSize: 11, whiteSpace: 'nowrap', color: isFailed ? '#fca5a5' : 'inherit' }}>
                                    {isFailed ? 'Failed' : job?.status === 'queued' ? 'Queued' : `${pct}%`}
                                  </span>
                                </div>
                                <div style={{ height: 5, borderRadius: 999, background: isMe ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.08)', overflow: 'hidden' }}>
                                  <div
                                    style={{
                                      width: `${isFailed ? 100 : Math.max(4, Math.min(100, pct))}%`,
                                      height: '100%',
                                      background: isFailed ? '#ef4444' : isMe ? '#ffffff' : 'var(--teams-purple, #5b5fc7)',
                                      transition: 'width 0.2s ease',
                                    }}
                                  />
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 10.5, opacity: 0.85 }}>
                                  <span>{isFailed ? 'Could not send file' : isMe ? 'Uploading to Drive…' : 'Sending file…'}</span>
                                  {isFailed && job && (
                                    <button
                                      type="button"
                                      onClick={() => void uploadTeamAttachment(job)}
                                      style={{
                                        border: 'none',
                                        borderRadius: 5,
                                        padding: '2px 7px',
                                        background: '#ef4444',
                                        color: '#fff',
                                        fontSize: 10.5,
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                      }}
                                    >
                                      Retry
                                    </button>
                                  )}
                                </div>
                              </div>
                            )
                          }
                          if (!fileUrl) return null
                          return (
                            <div
                              key={idx}
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 4,
                                maxWidth: 280,
                              }}
                            >
                              {isVid ? (
                                <video
                                  controls
                                  preload="metadata"
                                  playsInline
                                  src={fileUrl}
                                  style={{
                                    width: '100%',
                                    maxWidth: 280,
                                    maxHeight: 200,
                                    borderRadius: 8,
                                    background: '#000',
                                  }}
                                />
                              ) : isImg ? (
                                <a href={fileUrl} target="_blank" rel="noopener noreferrer">
                                  <img
                                    src={fileUrl}
                                    alt={fileName}
                                    style={{ maxWidth: 260, maxHeight: 180, borderRadius: 8, objectFit: 'cover', display: 'block' }}
                                  />
                                </a>
                              ) : (
                                <a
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
                                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fileName}</span>
                                </a>
                              )}
                              {(!isVid && !isImg) && <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                <span
                                  style={{
                                    fontSize: 11,
                                    opacity: 0.8,
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                  title={fileName}
                                >
                                  {fileName}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadFileInChunks({
                                      driveId: att.driveId,
                                      url: fileUrl,
                                      fileName,
                                    })
                                  }
                                  title={`Download ${fileName}`}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    padding: '2px 7px',
                                    borderRadius: 5,
                                    border: 'none',
                                    cursor: 'pointer',
                                    fontSize: 11,
                                    fontWeight: 500,
                                    background: isMe ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.08)',
                                    color: isMe ? '#fff' : 'inherit',
                                  }}
                                >
                                  <Download size={12} />
                                  <span>Download</span>
                                </button>
                              </div>}
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {timeStr && (
                      <span className="msg-time">
                        {timeStr}
                      </span>
                    )}
                  </div>

                  {/* Applied Reactions (shown only when message has reactions) */}
                  {reactions.length > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4, flexWrap: 'wrap', justifyContent: isMe ? 'flex-end' : 'flex-start' }}>
                      {reactions.map(([emoji, users]) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => handleReact(msgId, emoji)}
                          style={{
                            fontSize: 11,
                            padding: '2px 7px',
                            borderRadius: 999,
                            border: '1px solid var(--border)',
                            background: users.includes(currentUser?.id) ? 'var(--teams-purple-light)' : 'var(--card)',
                            cursor: 'pointer',
                          }}
                        >
                          {emoji} {users.length}
                        </button>
                      ))}
                    </div>
                  )}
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
            maxWidth: 340,
            maxHeight: 260,
            overflowY: 'auto',
            background: 'var(--card, #fff)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            boxShadow: '0 10px 24px rgba(0,0,0,0.18)',
            zIndex: 20,
          }}
        >
          <div
            style={{
              padding: '6px 12px',
              fontSize: 11,
              fontWeight: 600,
              color: 'var(--muted)',
              borderBottom: '1px solid var(--border)',
              background: 'var(--card-2, rgba(0,0,0,0.03))',
              position: 'sticky',
              top: 0,
            }}
          >
            {isGroup ? `Group Members Only (${mentionPool.length})` : `All Employees (${mentionPool.length})`}
          </div>
          {mentionCandidates.map((emp, idx) => (
            <button
              key={emp.id || emp._id}
              type="button"
              onClick={() => insertMention(emp)}
              onMouseEnter={() => setMentionActiveIdx(idx)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 12px',
                border: 'none',
                borderBottom: '1px solid var(--border)',
                background: idx === mentionActiveIdx ? 'rgba(99, 102, 241, 0.12)' : 'transparent',
                color: 'var(--text)',
                textAlign: 'left',
                cursor: 'pointer',
                fontSize: 13,
              }}
            >
              <AtSign size={13} color="#6366f1" />
              <span style={{ fontWeight: 600 }}>{emp.fullName || emp.name || emp.username}</span>
              <span style={{ fontSize: 11, color: 'var(--muted)', marginLeft: 'auto' }}>
                {emp.department || emp.role || 'Team'}
              </span>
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
                  {att.file?.type?.startsWith('video/') ? <Film size={12} /> : <FileText size={12} />}
                  <span>{att.file?.name || att.originalName || att.filename}</span>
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
          disabled={sending || attachments.length >= 10}
          title="Attach files"
        >
          <Paperclip size={15} />
        </button>
        <input
          ref={messageInputRef}
          type="text"
          value={inputText}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={`Message ${String(conversation.title || '').replace(/^#+/, '').trim()}... (Type @ to mention, Enter to send)`}
          disabled={sending}
        />
        <button
          type="submit"
          disabled={(!inputText.trim() && attachments.length === 0) || sending}
          className="btn-msg-send"
          style={{ background: 'var(--teams-purple)' }}
        >
          <Send size={15} strokeWidth={2.4} />
          <span>{sending ? 'Sending...' : 'Send'}</span>
        </button>
      </form>

      {/* Group Members & Group Admin Manage Modal */}
      {showMembersModal && (
        <div className="tcv-modal-overlay" onClick={() => !savingGroup && setShowMembersModal(false)}>
          <div className="tcv-modal" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="tcv-modal-head">
              <div className="tcv-modal-head-left">
                <div className="tcv-modal-badge">
                  <Users size={18} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <h3 className="tcv-modal-title">{conversation.title} — Members</h3>
                  <p className="tcv-modal-sub">
                    {canManageGroup
                      ? 'Group Admin: Add/remove members, rename, or delete this group'
                      : 'Members in this group (only Group Admin can edit or delete)'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn-close-quick"
                onClick={() => setShowMembersModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="tcv-modal-body">

            {groupModalError && (
              <div style={{ marginTop: 12, padding: '9px 12px', borderRadius: 9, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', color: '#ef4444', fontSize: 12.5, fontWeight: 600 }}>
                {groupModalError}
              </div>
            )}

            <form onSubmit={handleSaveGroup}>
              <div style={{ display: 'grid', gap: 12, margin: '14px 0' }}>
                {canManageGroup && (
                  <label style={{ display: 'grid', gap: 6, fontSize: 12.5, fontWeight: 700 }}>
                    <span>Group Name</span>
                    <input
                      type="text"
                      value={groupTitleDraft}
                      onChange={(e) => setGroupTitleDraft(e.target.value)}
                      style={{
                        padding: '9px 12px',
                        borderRadius: 10,
                        border: '1px solid var(--border)',
                        background: 'var(--card-2)',
                        color: 'var(--text)',
                        font: 'inherit',
                      }}
                    />
                  </label>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700 }}>
                    {canManageGroup
                      ? `Manage Members (${groupMembersDraft.length} selected)`
                      : `Current Members (${(conversation.memberDetails || []).length})`}
                  </span>
                </div>

                {!canManageGroup ? (
                  <div style={{ maxHeight: 220, overflowY: 'auto', display: 'grid', gap: 6 }}>
                    {(conversation.memberDetails || []).map((m) => (
                      <div
                        key={m.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 10px',
                          borderRadius: 8,
                          border: '1px solid var(--border)',
                          background: 'var(--card-2)',
                          fontSize: 13,
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>{m.name}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {Number(m.id) === groupCreatorId && (
                            <span style={{ fontSize: 10, fontWeight: 750, padding: '2px 7px', borderRadius: 999, background: 'var(--accent-light)', color: 'var(--accent)' }}>
                              Admin
                            </span>
                          )}
                          <span style={{ fontSize: 11, color: 'var(--muted)' }}>{m.department}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <>
                    <input
                      type="text"
                      placeholder="Search colleagues to add or remove..."
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      style={{
                        padding: '8px 11px',
                        borderRadius: 9,
                        border: '1px solid var(--border)',
                        background: 'var(--card-2)',
                        color: 'var(--text)',
                        fontSize: 12.5,
                      }}
                    />
                    <div
                      style={{
                        maxHeight: 210,
                        overflowY: 'auto',
                        border: '1px solid var(--border)',
                        borderRadius: 10,
                        padding: 6,
                        display: 'grid',
                        gap: 4,
                        background: 'var(--card-2)',
                      }}
                    >
                      {[
                        ...(currentUser?.id
                          ? [{ id: currentUser.id, fullName: `${currentUser.name || currentUser.username} (You)`, department: currentUser.role }]
                          : []),
                        ...employees.filter((e) => e && !e.isClient),
                        ...(conversation?.memberDetails || []).filter(
                          (m) =>
                            m &&
                            Number(m.id) !== Number(currentUser?.id) &&
                            !employees.some((e) => e && Number(e.id || e._id) === Number(m.id))
                        ).map((m) => ({ id: m.id, fullName: m.name, department: m.department || m.role })),
                      ]
                        .filter((emp) => {
                          const q = memberSearch.trim().toLowerCase()
                          if (!q) return true
                          return (
                            String(emp.fullName || emp.username || '').toLowerCase().includes(q) ||
                            String(emp.department || '').toLowerCase().includes(q)
                          )
                        })
                        .map((emp) => {
                          const empId = Number(emp.id || emp._id)
                          const checked = groupMembersDraft.includes(empId)
                          return (
                            <button
                              key={empId}
                              type="button"
                              onClick={() => {
                                setGroupMembersDraft((prev) =>
                                  checked ? prev.filter((id) => id !== empId) : [...prev, empId]
                                )
                              }}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                                padding: '7px 10px',
                                borderRadius: 8,
                                border: `1px solid ${checked ? 'var(--accent)' : 'transparent'}`,
                                background: checked ? 'var(--accent-light)' : 'transparent',
                                color: 'var(--text)',
                                fontSize: 12.5,
                                cursor: 'pointer',
                                textAlign: 'left',
                                width: '100%',
                              }}
                            >
                              <span style={{ fontWeight: 650, flex: 1 }}>
                                {emp.fullName || emp.username}
                              </span>
                              <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                                {emp.department}
                              </span>
                              <span
                                style={{
                                  fontSize: 10.5,
                                  fontWeight: 750,
                                  padding: '2px 8px',
                                  borderRadius: 999,
                                  background: checked ? 'rgba(239,68,68,0.12)' : 'var(--accent-light)',
                                  color: checked ? '#dc2626' : 'var(--accent)',
                                }}
                              >
                                {checked ? 'Remove' : '+ Add'}
                              </span>
                            </button>
                          )
                        })}
                    </div>
                  </>
                )}
              </div>

              <div className="onboarding-modal-actions" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                {canManageGroup ? (
                  confirmDeleteGroup ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button
                        type="button"
                        className="btn-dash-action"
                        onClick={handleDeleteGroup}
                        disabled={savingGroup}
                        style={{ background: '#dc2626', color: '#ffffff', borderColor: '#dc2626' }}
                      >
                        {savingGroup ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        className="btn-dash-action"
                        onClick={() => setConfirmDeleteGroup(false)}
                        disabled={savingGroup}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn-dash-action"
                      onClick={() => setConfirmDeleteGroup(true)}
                      disabled={savingGroup}
                      style={{ color: '#ef4444', borderColor: '#fecaca' }}
                    >
                      Delete Group
                    </button>
                  )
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
                  {canManageGroup && (
                    <button
                      type="submit"
                      className="btn-dash-primary"
                      disabled={savingGroup}
                    >
                      {savingGroup ? 'Saving...' : 'Save Changes'}
                    </button>
                  )}
                </div>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* Forward / Share Toast */}
      {forwardNotice && (
        <div
          style={{
            position: 'absolute',
            bottom: 76,
            right: 20,
            zIndex: 30,
            padding: '8px 14px',
            borderRadius: 10,
            background: '#059669',
            color: '#fff',
            fontSize: 12.5,
            fontWeight: 600,
            boxShadow: '0 8px 20px rgba(0,0,0,0.18)',
          }}
        >
          {forwardNotice}
        </div>
      )}

      {/* Forward / Share Message & Media Modal */}
      {forwardMsg && (() => {
        const q = forwardSearch.trim().toLowerCase()
        const colleagueTargets = employees
          .filter((e) => Number(e?.id || e?._id) !== Number(currentUser?.id))
          .map((e) => ({
            kind: 'employee',
            id: e.id || e._id,
            label: e.fullName || e.name || e.username,
            sub: e.isClient ? 'Client' : e.department || 'Employee',
            item: e,
          }))
        const groupChannelTargets = forwardConversations
          .filter((c) => String(c._id || c.id) !== String(conversation?._id || conversation?.id))
          .map((c) => ({
            kind: 'conv',
            id: c._id || c.id,
            label: c.title || 'Channel / Group',
            sub: c.isGroup ? `Group (${c.members?.length || 0})` : 'Channel',
            item: c,
          }))
        const allTargets = [...colleagueTargets, ...groupChannelTargets].filter(
          (t) => !q || `${t.label} ${t.sub}`.toLowerCase().includes(q)
        )
        const readyAtts = Array.isArray(forwardMsg.attachments)
          ? forwardMsg.attachments.filter((a) => a && a.status !== 'uploading' && a.status !== 'failed')
          : []
        const attCount = readyAtts.length
        const firstAttName = readyAtts[0]?.originalName || readyAtts[0]?.filename || ''
        return (
          <div className="tcv-modal-overlay" onClick={() => !forwarding && setForwardMsg(null)}>
            <div className="tcv-modal" onClick={(e) => e.stopPropagation()}>
              <div className="tcv-modal-head">
                <div className="tcv-modal-head-left">
                  <div className="tcv-modal-badge">
                    <Forward size={18} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h3 className="tcv-modal-title">Forward / Share Message</h3>
                    <p className="tcv-modal-sub">
                      Send directly to colleagues, groups, or channels
                    </p>
                  </div>
                </div>
                <button type="button" className="btn-close-quick" onClick={() => setForwardMsg(null)} disabled={forwarding}>
                  <X size={16} />
                </button>
              </div>

              <div className="tcv-modal-body">
                <div className="tcv-forward-preview">
                  {attCount > 0 ? <Film size={15} color="var(--teams-purple, #5b5fc7)" /> : <MessageSquare size={15} color="var(--teams-purple, #5b5fc7)" />}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {attCount > 0 && (
                      <div style={{ fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {attCount === 1 ? firstAttName : `${attCount} attachments (${firstAttName}…)`}
                      </div>
                    )}
                    {forwardMsg.text && !/^(Attachment|Forwarded media)$/i.test(String(forwardMsg.text).trim()) && (
                      <div style={{ fontSize: 12, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {String(forwardMsg.text).slice(0, 90)}
                      </div>
                    )}
                  </div>
                </div>

                <div className="tcv-forward-search-wrap">
                  <Search size={14} />
                  <input
                    type="text"
                    className="tcv-forward-search"
                    value={forwardSearch}
                    onChange={(e) => setForwardSearch(e.target.value)}
                    placeholder="Search colleague, group, or channel..."
                    autoFocus
                  />
                </div>

                <div className="tcv-forward-list">
                  {allTargets.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: 24, fontSize: 12.5, color: 'var(--muted)' }}>
                      No matching chats found
                    </div>
                  ) : (
                    allTargets.map((t) => {
                      const checked = forwardSelected.some(
                        (s) => s.kind === t.kind && String(s.id) === String(t.id)
                      )
                      return (
                        <button
                          key={`${t.kind}-${t.id}`}
                          type="button"
                          className={`tcv-forward-item ${checked ? 'is-selected' : ''}`}
                          onClick={() => toggleForwardTarget(t)}
                        >
                          <div className="tcv-forward-avatar">{getInitials(t.label)}</div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 650, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {t.label}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--muted)' }}>{t.sub}</div>
                          </div>
                          <div className="tcv-forward-check">
                            {checked && <Check size={12} strokeWidth={3} />}
                          </div>
                        </button>
                      )
                    })
                  )}
                </div>
              </div>

              <div className="tcv-modal-foot">
                <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>
                  {forwardSelected.length > 0
                    ? `${forwardSelected.length} selected`
                    : 'Select one or more chats'}
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn-dash-action"
                    onClick={() => setForwardMsg(null)}
                    disabled={forwarding}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn-dash-primary"
                    disabled={forwardSelected.length === 0 || forwarding}
                    onClick={() => void handleConfirmForward()}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--teams-purple, #5b5fc7)' }}
                  >
                    <Forward size={14} />
                    <span>
                      {forwarding
                        ? 'Forwarding...'
                        : `Forward${forwardSelected.length > 0 ? ` (${forwardSelected.length})` : ''}`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}
