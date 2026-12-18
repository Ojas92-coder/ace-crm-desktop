import React, { useEffect, useMemo, useState } from 'react'
import {
  MessageCircle,
  Mic,
  Sparkles,
  Ticket,
  Send,
  Plus,
  RefreshCw,
  Search,
  AlertTriangle,
  CheckCircle2,
  Split,
  X,
  Check,
} from 'lucide-react'
import { authFetch } from '../utils/api'
import '../components/dashboard.css'

const TAG_META = {
  concern: { label: 'Concern', bg: 'rgba(239, 68, 68, 0.14)', color: '#ef4444' },
  new_work: { label: 'New work', bg: 'rgba(79, 70, 229, 0.14)', color: 'var(--accent)' },
  approval: { label: 'Approval', bg: 'rgba(16, 185, 129, 0.14)', color: '#10b981' },
  general: { label: 'General', bg: 'rgba(100, 116, 139, 0.14)', color: 'var(--muted)' },
}

function formatTime(raw) {
  if (!raw) return ''
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true })
}

export default function WhatsAppInbox({ collapsed }) {
  const [messages, setMessages] = useState([])
  const [stats, setStats] = useState({ total: 0, unread: 0, concern: 0, newWork: 0, approval: 0, ticketed: 0 })
  const [selectedId, setSelectedId] = useState(null)
  const [tagFilter, setTagFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const [clients, setClients] = useState([])
  const [departments, setDepartments] = useState([])
  const [users, setUsers] = useState([])

  // Right-pane triage state
  const [splitItems, setSplitItems] = useState([])
  const [newSplitText, setNewSplitText] = useState('')
  const [replyDraft, setReplyDraft] = useState('')
  const [ticketForm, setTicketForm] = useState({ clientId: '', departmentId: '', assigneeId: '', isEscalation: false })
  const [creatingTicket, setCreatingTicket] = useState(false)
  const [sendingReply, setSendingReply] = useState(false)

  // Log/Simulate incoming message modal
  const [showNewModal, setShowNewModal] = useState(false)
  const [newMsg, setNewMsg] = useState({ clientId: '', senderName: '', senderPhone: '', messageType: 'text', body: '' })
  const [submittingNew, setSubmittingNew] = useState(false)

  async function loadLookups() {
    try {
      const [cRes, dRes, uRes] = await Promise.all([
        authFetch('/api/clients'),
        authFetch('/api/team/departments'),
        authFetch('/api/users'),
      ])
      if (cRes.ok) {
        const cData = await cRes.json()
        setClients(Array.isArray(cData) ? cData : cData?.clients || [])
      }
      if (dRes.ok) {
        const dData = await dRes.json()
        setDepartments(Array.isArray(dData) ? dData : dData?.departments || [])
      }
      if (uRes.ok) {
        const uData = await uRes.json()
        const list = Array.isArray(uData) ? uData : uData?.users || []
        setUsers(list.filter((u) => String(u.role || '').toLowerCase() !== 'client'))
      }
    } catch {
      // ignore lookup errors
    }
  }

  async function loadMessages(silent = false) {
    if (!silent) setLoading(true)
    try {
      const params = new URLSearchParams()
      if (tagFilter !== 'all') params.set('tag', tagFilter)
      if (search.trim()) params.set('search', search.trim())
      const res = await authFetch(`/api/whatsapp/messages?${params.toString()}`)
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        const list = Array.isArray(data.messages) ? data.messages : []
        setMessages(list)
        if (data.stats) setStats(data.stats)
        if (!selectedId && list.length > 0) {
          setSelectedId(list[0].id)
        }
      }
    } catch (err) {
      console.error('WhatsApp load error:', err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadLookups()
  }, [])

  useEffect(() => {
    loadMessages()
    const t = setInterval(() => loadMessages(true), 12000)
    return () => clearInterval(t)
  }, [tagFilter, search])

  const selected = useMemo(
    () => messages.find((m) => m.id === selectedId) || null,
    [messages, selectedId]
  )

  useEffect(() => {
    if (!selected) return
    setSplitItems(
      Array.isArray(selected.splitRequests) && selected.splitRequests.length > 0
        ? selected.splitRequests
        : [{ id: 'req-1', title: selected.transcript || selected.body, selected: true }]
    )
    setReplyDraft(selected.auto_reply_draft || '')
    setTicketForm({
      clientId: selected.client_id ? String(selected.client_id) : '',
      departmentId: '',
      assigneeId: '',
      isEscalation: selected.ai_tag === 'concern',
    })
  }, [selected?.id])

  async function handleUpdateTag(newTag) {
    if (!selected) return
    try {
      const res = await authFetch(`/api/whatsapp/messages/${selected.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aiTag: newTag }),
      })
      if (res.ok) {
        await loadMessages(true)
      }
    } catch {
      // ignore
    }
  }

  async function handleCreateTicket() {
    if (!selected) return
    const activeItems = splitItems.filter((s) => s.selected !== false && String(s.title || '').trim())
    if (activeItems.length === 0) {
      alert('Select at least one request item to create a ticket')
      return
    }
    setCreatingTicket(true)
    try {
      const res = await authFetch(`/api/whatsapp/messages/${selected.id}/create-ticket`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: ticketForm.clientId || selected.client_id || null,
          departmentId: ticketForm.departmentId || null,
          assigneeId: ticketForm.assigneeId || null,
          isEscalation: ticketForm.isEscalation,
          splitItems: activeItems,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || 'Could not create ticket')
      await loadMessages(true)
      window.dispatchEvent(new Event('ace-mywork-updated'))
    } catch (err) {
      alert(err.message || 'Failed to create ticket')
    } finally {
      setCreatingTicket(false)
    }
  }

  async function handleSendReply() {
    if (!selected || !replyDraft.trim()) return
    setSendingReply(true)
    try {
      const res = await authFetch(`/api/whatsapp/messages/${selected.id}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ replyText: replyDraft.trim() }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.error || 'Failed to send reply')
      }
      await loadMessages(true)
    } catch (err) {
      alert(err.message || 'Reply failed')
    } finally {
      setSendingReply(false)
    }
  }

  async function handleLogNewMessage(e) {
    e.preventDefault()
    if (!newMsg.body.trim()) return
    setSubmittingNew(true)
    try {
      const res = await authFetch('/api/whatsapp/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: newMsg.clientId || null,
          senderName: newMsg.senderName.trim() || undefined,
          senderPhone: newMsg.senderPhone.trim(),
          messageType: newMsg.messageType,
          body: newMsg.body.trim(),
          transcript: newMsg.messageType === 'voice_note' ? newMsg.body.trim() : null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Failed to log message')
      setShowNewModal(false)
      setNewMsg({ clientId: '', senderName: '', senderPhone: '', messageType: 'text', body: '' })
      await loadMessages(true)
      if (data?.message?.id) setSelectedId(data.message.id)
    } catch (err) {
      alert(err.message || 'Failed to log message')
    } finally {
      setSubmittingNew(false)
    }
  }

  return (
    <div className={`dash-page-wrapper ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '22px 26px' }}>
      <header className="page-header-v2" style={{ marginBottom: 18 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>WhatsApp Inbox</h1>
            <span className="page-count-badge" style={{ background: 'rgba(16, 185, 129, 0.14)', color: '#10b981' }}>
              AI TRIAGE + 1-CLICK TICKET
            </span>
          </div>
          <p className="page-subtitle">
            Client WhatsApp messages &amp; voice-note transcripts with AI tagging, multi-request splitting, auto-reply preview &amp; 1-click ticket creation
          </p>
        </div>

        <div className="page-header-actions" style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="btn-dash-action"
            onClick={() => {
              setRefreshing(true)
              loadMessages(true)
            }}
            disabled={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
            <span>{refreshing ? 'Syncing...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            className="btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            onClick={() => setShowNewModal(true)}
          >
            <Plus size={15} />
            <span>Log WhatsApp Message</span>
          </button>
        </div>
      </header>

      {/* Summary KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: 12, marginBottom: 18 }}>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>TOTAL MESSAGES</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--text)' }}>{stats.total}</div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>CONCERNS</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#ef4444' }}>{stats.concern}</div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>NEW WORK</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--accent)' }}>{stats.newWork}</div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>APPROVALS</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#10b981' }}>{stats.approval}</div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>TICKETED</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--text)' }}>{stats.ticketed}</div>
        </div>
      </div>

      {/* Main Split Pane */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 380px) 1fr', gap: 16, alignItems: 'start' }}>
        {/* Left List */}
        <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: 'All' },
              { id: 'concern', label: 'Concern' },
              { id: 'new_work', label: 'New work' },
              { id: 'approval', label: 'Approval' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTagFilter(tab.id)}
                style={{
                  padding: '6px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                  background: tagFilter === tab.id ? 'var(--accent)' : 'var(--bg-elevated)',
                  color: tagFilter === tab.id ? '#fff' : 'var(--text)',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '7px 10px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--bg-elevated)',
            }}
          >
            <Search size={14} className="text-muted" />
            <input
              type="text"
              placeholder="Search client or message..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ border: 'none', background: 'transparent', color: 'var(--text)', fontSize: 13, outline: 'none', width: '100%' }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 560, overflowY: 'auto' }}>
            {loading ? (
              <div style={{ padding: 28, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>Loading messages...</div>
            ) : messages.length === 0 ? (
              <div style={{ padding: 32, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>
                <MessageCircle size={24} style={{ marginBottom: 8, opacity: 0.5 }} />
                <div>No WhatsApp messages yet.</div>
                <div style={{ fontSize: 12, marginTop: 4 }}>Click &quot;Log WhatsApp Message&quot; to test AI tagging &amp; splitting.</div>
              </div>
            ) : (
              messages.map((m) => {
                const tagInfo = TAG_META[m.ai_tag] || TAG_META.general
                const isActive = m.id === selectedId
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedId(m.id)}
                    style={{
                      textAlign: 'left',
                      padding: '11px 12px',
                      borderRadius: 10,
                      border: `1px solid ${isActive ? 'var(--accent)' : 'var(--border)'}`,
                      background: isActive ? 'rgba(79, 70, 229, 0.08)' : 'var(--bg-elevated)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 5,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 13, color: 'var(--text)' }}>
                        {m.client_name || m.sender_name}
                      </strong>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 999,
                          fontSize: 10,
                          fontWeight: 700,
                          background: tagInfo.bg,
                          color: tagInfo.color,
                        }}
                      >
                        {tagInfo.label}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      {m.message_type === 'voice_note' ? `🎤 ${m.transcript || m.body}` : m.body}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--muted)' }}>
                      <span>{formatTime(m.received_at)}</span>
                      {m.ticket_id ? (
                        <span style={{ color: '#10b981', fontWeight: 700 }}>Ticket #{m.ticket_id}</span>
                      ) : m.autoReplySent ? (
                        <span style={{ color: 'var(--accent)', fontWeight: 600 }}>Replied</span>
                      ) : null}
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* Right Triage Workbench */}
        <div className="card" style={{ padding: 20 }}>
          {!selected ? (
            <div style={{ padding: 64, textAlign: 'center', color: 'var(--muted)' }}>
              <MessageCircle size={32} style={{ marginBottom: 10, opacity: 0.45 }} />
              <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)' }}>Select a WhatsApp message</div>
              <div style={{ fontSize: 13, marginTop: 4 }}>
                Inspect AI tags, voice-note transcripts, split multi-requests, and create tickets in 1 click.
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* Header */}
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, borderBottom: '1px solid var(--border)', paddingBottom: 14 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--text)' }}>
                      {selected.client_name || selected.sender_name}
                    </h3>
                    {selected.message_type === 'voice_note' && (
                      <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 600, background: 'rgba(139, 92, 246, 0.14)', color: '#8b5cf6', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Mic size={11} /> Voice Note
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                    {selected.sender_phone || 'WhatsApp'} • {formatTime(selected.received_at)} • AI Confidence {selected.ai_confidence}%
                  </div>
                </div>

                {/* AI Tag Switcher */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {Object.entries(TAG_META).map(([key, meta]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleUpdateTag(key)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: 999,
                        border: `1px solid ${selected.ai_tag === key ? meta.color : 'var(--border)'}`,
                        background: selected.ai_tag === key ? meta.bg : 'transparent',
                        color: selected.ai_tag === key ? meta.color : 'var(--muted)',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {meta.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Message Body / Transcript */}
              <div style={{ padding: 14, borderRadius: 10, background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', marginBottom: 6 }}>
                  {selected.message_type === 'voice_note' ? 'VOICE-NOTE TRANSCRIPT' : 'CLIENT MESSAGE'}
                </div>
                <div style={{ fontSize: 14, color: 'var(--text)', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
                  {selected.transcript || selected.body}
                </div>
              </div>

              {/* Multi-Request Splitting */}
              <div style={{ padding: 14, borderRadius: 10, background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
                    <Split size={14} style={{ color: 'var(--accent)' }} />
                    Multi-Request Split ({splitItems.filter((s) => s.selected !== false).length} selected)
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {splitItems.map((item, idx) => (
                    <label
                      key={item.id || idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: 'var(--card)',
                        border: '1px solid var(--border)',
                        cursor: 'pointer',
                        fontSize: 13,
                        color: 'var(--text)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={item.selected !== false}
                        onChange={(e) => {
                          const checked = e.target.checked
                          setSplitItems((prev) => prev.map((x, i) => (i === idx ? { ...x, selected: checked } : x)))
                        }}
                      />
                      <span style={{ flex: 1 }}>{item.title}</span>
                    </label>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <input
                    type="text"
                    placeholder="Add another split task item..."
                    value={newSplitText}
                    onChange={(e) => setNewSplitText(e.target.value)}
                    style={{ flex: 1, padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 12 }}
                  />
                  <button
                    type="button"
                    className="btn-dash-action"
                    onClick={() => {
                      if (!newSplitText.trim()) return
                      setSplitItems((prev) => [...prev, { id: `req-${Date.now()}`, title: newSplitText.trim(), selected: true }])
                      setNewSplitText('')
                    }}
                  >
                    + Add Split
                  </button>
                </div>
              </div>

              {/* 1-Click Ticket & Task Creation */}
              <div style={{ padding: 14, borderRadius: 10, background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Ticket size={14} style={{ color: 'var(--accent)' }} />
                  1-Click Ticket &amp; Task Dispatch
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 12 }}>
                  <select
                    value={ticketForm.clientId}
                    onChange={(e) => setTicketForm((f) => ({ ...f, clientId: e.target.value }))}
                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 12 }}
                  >
                    <option value="">Select Client Account...</option>
                    {clients.map((c) => (
                      <option key={c.id || c._id} value={c.id || c._id}>{c.name}</option>
                    ))}
                  </select>

                  <select
                    value={ticketForm.departmentId}
                    onChange={(e) => setTicketForm((f) => ({ ...f, departmentId: e.target.value }))}
                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 12 }}
                  >
                    <option value="">Department (Optional)</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>

                  <select
                    value={ticketForm.assigneeId}
                    onChange={(e) => setTicketForm((f) => ({ ...f, assigneeId: e.target.value }))}
                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 12 }}
                  >
                    <option value="">Assign Specialist (Optional)</option>
                    {users.map((u) => (
                      <option key={u.id || u._id} value={u.id || u._id}>{u.full_name || u.name}</option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: ticketForm.isEscalation ? '#ef4444' : 'var(--muted)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={ticketForm.isEscalation}
                      onChange={(e) => setTicketForm((f) => ({ ...f, isEscalation: e.target.checked }))}
                    />
                    <AlertTriangle size={13} /> Flag as P0 Escalation (4h SLA)
                  </label>

                  {selected.ticket_id ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: '#10b981' }}>
                      <CheckCircle2 size={15} /> Ticket #{selected.ticket_id} Created
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={creatingTicket}
                      onClick={handleCreateTicket}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <Ticket size={14} />
                      <span>
                        {creatingTicket
                          ? 'Creating...'
                          : `Create Ticket & ${splitItems.filter((s) => s.selected !== false).length} Task(s)`}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Auto-Reply Preview */}
              <div style={{ padding: 14, borderRadius: 10, background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
                    <Sparkles size={14} style={{ color: 'var(--accent)' }} />
                    Auto-Reply Preview
                  </span>
                  {selected.autoReplySent && (
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#10b981', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Check size={12} /> Reply Sent
                    </span>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  style={{ width: '100%', padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 13 }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                  <button
                    type="button"
                    className="btn-dash-action"
                    disabled={sendingReply || !replyDraft.trim()}
                    onClick={handleSendReply}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <Send size={13} />
                    <span>{sendingReply ? 'Sending...' : 'Send Auto-Reply'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Log / Simulate WhatsApp Message Modal */}
      {showNewModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16,
          }}
        >
          <div className="card" style={{ width: '100%', maxWidth: 500, padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--text)' }}>
                Log / Test Client WhatsApp Message
              </h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleLogNewMessage} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 4 }}>
                    CLIENT ACCOUNT
                  </label>
                  <select
                    value={newMsg.clientId}
                    onChange={(e) => setNewMsg((m) => ({ ...m, clientId: e.target.value }))}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
                  >
                    <option value="">Select Client...</option>
                    {clients.map((c) => (
                      <option key={c.id || c._id} value={c.id || c._id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 4 }}>
                    MESSAGE TYPE
                  </label>
                  <select
                    value={newMsg.messageType}
                    onChange={(e) => setNewMsg((m) => ({ ...m, messageType: e.target.value }))}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
                  >
                    <option value="text">Text Message</option>
                    <option value="voice_note">Voice Note (Transcript)</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <input
                  type="text"
                  placeholder="Sender Name (optional)"
                  value={newMsg.senderName}
                  onChange={(e) => setNewMsg((m) => ({ ...m, senderName: e.target.value }))}
                  style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
                />
                <input
                  type="text"
                  placeholder="WhatsApp Phone (optional)"
                  value={newMsg.senderPhone}
                  onChange={(e) => setNewMsg((m) => ({ ...m, senderPhone: e.target.value }))}
                  style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 4 }}>
                  {newMsg.messageType === 'voice_note' ? 'VOICE-NOTE TRANSCRIPT *' : 'WHATSAPP MESSAGE *'}
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="e.g. 1. Please update landing page banner; 2. Fix checkout button urgent issue"
                  value={newMsg.body}
                  onChange={(e) => setNewMsg((m) => ({ ...m, body: e.target.value }))}
                  style={{ width: '100%', padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn-dash-action" onClick={() => setShowNewModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={submittingNew}>
                  {submittingNew ? 'Analyzing...' : 'Save & AI Triage'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
