import React, { useEffect, useMemo, useState } from 'react'
import {
  Lightbulb,
  Plus,
  RefreshCw,
  CheckCircle2,
  Lock,
  Globe,
  Building2,
  User,
  Link2,
  ExternalLink,
  Upload,
  Search,
  Send,
  X,
  Clock,
  Tag,
  UploadCloud,
  FileVideo,
} from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import { useUploadQueue } from '../context/UploadQueueProvider'
import TaskAttachmentsBar from '../components/TaskAttachmentsBar'
import '../components/dashboard.css'

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024 // 2 GB

const CATEGORIES = [
  'Content & Campaign',
  'Video / Reel',
  'Design / Creative',
  'Ad Strategy',
  'Website / Tech',
  'Process / Internal',
  'Client Feedback',
]

function formatShortDate(val) {
  if (!val) return ''
  const d = new Date(val)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function Suggestions({ collapsed }) {
  const currentUser = auth.getUser()
  const myId = Number(currentUser?.id || 0)

  const [items, setItems] = useState([])
  const [employees, setEmployees] = useState([])
  const [clients, setClients] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // Composer states
  const [showComposer, setShowComposer] = useState(false)
  const [keepFormOpen, setKeepFormOpen] = useState(false)
  const [targetType, setTargetType] = useState('employee') // 'employee' | 'public' | 'client'
  const [targetUserId, setTargetUserId] = useState('')
  const [clientId, setClientId] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [referenceUrl, setReferenceUrl] = useState('')
  const [category, setCategory] = useState('Content & Campaign')
  const [pendingFiles, setPendingFiles] = useState([])
  const [feedback, setFeedback] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const uploadQueue = useUploadQueue()
  const activeSugQueue = useMemo(
    () => (uploadQueue?.sugQueue || []).filter((q) => q.kind === 'team_suggestion'),
    [uploadQueue?.sugQueue]
  )

  // Personalized tabs & filters
  const [scopeTab, setScopeTab] = useState('all') // 'all' | 'sent_to_me' | 'sent_by_me' | 'public' | 'clients'
  const [searchTerm, setSearchTerm] = useState('')
  const [personFilter, setPersonFilter] = useState('all')

  async function loadData(silent = false) {
    if (silent) setRefreshing(true)
    else setLoading(true)
    try {
      const [sRes, rRes] = await Promise.all([
        authFetch('/api/suggestions'),
        authFetch('/api/suggestions/recipients'),
      ])
      if (sRes.ok) {
        const d = await sRes.json()
        setItems(Array.isArray(d.suggestions) ? d.suggestions : [])
      }
      if (rRes.ok) {
        const r = await rRes.json()
        setEmployees(Array.isArray(r.employees) ? r.employees : [])
        setClients(Array.isArray(r.clients) ? r.clients : [])
      }
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    if (uploadQueue?.queueVersion > 0) {
      loadData(true)
    }
  }, [uploadQueue?.queueVersion])

  function handleFileSelect(e) {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (!files.length) return
    setErrorMsg('')
    const valid = []
    for (const file of files) {
      if (file.size > MAX_UPLOAD_BYTES) {
        setErrorMsg(`"${file.name}" exceeds the 2 GB limit.`)
        continue
      }
      valid.push(file)
    }
    if (valid.length > 0) {
      setPendingFiles((prev) => [...prev, ...valid])
    }
  }

  function resetForm() {
    setTitle('')
    setDescription('')
    setReferenceUrl('')
    setPendingFiles([])
    setErrorMsg('')
  }

  function handleCreate(e) {
    e.preventDefault()
    setErrorMsg('')
    setFeedback('')
    if (!title.trim()) {
      setErrorMsg('Suggestion title / heading is required.')
      return
    }
    if (targetType === 'employee' && !targetUserId) {
      setErrorMsg('Please select an employee to send this suggestion to.')
      return
    }
    if (targetType === 'client' && !clientId) {
      setErrorMsg('Please select a client.')
      return
    }

    const clientName = clients.find((c) => String(c.id) === String(clientId))?.name || 'Suggestions'
    const hasFiles = pendingFiles.length > 0

    uploadQueue.enqueueTeamSuggestion({
      targetType,
      targetUserId: targetType === 'employee' ? Number(targetUserId) : null,
      clientId: targetType === 'client' ? Number(clientId) : null,
      clientName,
      visibility: targetType === 'employee' ? 'private' : 'public',
      title: title.trim(),
      description: description.trim(),
      referenceUrl: referenceUrl.trim(),
      category,
      source: 'internal',
      pendingFiles: [...pendingFiles],
    })

    resetForm()
    setFeedback(
      hasFiles
        ? 'Suggestion added to upload queue — video is uploading in background and will auto-send when complete!'
        : 'Suggestion queued and sending now!'
    )
    setTimeout(() => setFeedback(''), 4500)
    if (!keepFormOpen) setShowComposer(false)
  }

  const scopeCounts = useMemo(() => {
    const sentToMe = items.filter((i) => Number(i.target_user_id) === myId).length
    const sentByMe = items.filter((i) => Number(i.created_by) === myId).length
    const pub = items.filter((i) => i.target_type === 'public' || (i.target_type === 'employee' && i.visibility === 'public')).length
    const cli = items.filter((i) => i.target_type === 'client').length
    return { all: items.length, sentToMe, sentByMe, pub, cli }
  }, [items, myId])

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return items.filter((it) => {
      if (scopeTab === 'sent_to_me' && Number(it.target_user_id) !== myId) return false
      if (scopeTab === 'sent_by_me' && Number(it.created_by) !== myId) return false
      if (scopeTab === 'public' && !(it.target_type === 'public' || (it.target_type === 'employee' && it.visibility === 'public'))) return false
      if (scopeTab === 'clients' && it.target_type !== 'client') return false
      if (personFilter !== 'all') {
        const pid = Number(personFilter)
        if (Number(it.created_by) !== pid && Number(it.target_user_id) !== pid) return false
      }
      if (q) {
        const hay = `${it.title || ''} ${it.description || ''} ${it.created_by_name || ''} ${it.target_user_name || ''} ${it.client_name || ''} ${it.category || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [items, scopeTab, personFilter, searchTerm, myId])

  const formOpen = showComposer || keepFormOpen

  const inputStyle = {
    width: '100%',
    height: 38,
    boxSizing: 'border-box',
    padding: '0 12px',
    borderRadius: 10,
    border: '1px solid var(--border)',
    background: 'var(--bg)',
    color: 'var(--text)',
    fontSize: 13,
    outline: 'none',
  }

  return (
    <div className={`dash-page-wrapper ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <header className="page-header-v2" style={{ marginBottom: 0 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Suggestions</h1>
            <span className="page-count-badge" style={{ background: 'rgba(124, 58, 237, 0.12)', color: '#7c3aed' }}>
              TEAM &amp; CLIENT IDEAS
            </span>
          </div>
          <p className="page-subtitle">
            Send direct private suggestions to employees, open ideas to the team, or suggestions to clients
          </p>
        </div>

        <div className="page-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'nowrap' }}>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              height: 36,
              fontSize: 12.5,
              fontWeight: 650,
              padding: '0 13px',
              borderRadius: 10,
              border: `1px solid ${keepFormOpen ? 'rgba(124, 58, 237, 0.4)' : 'var(--border)'}`,
              background: keepFormOpen ? 'rgba(124, 58, 237, 0.08)' : 'var(--card)',
              color: keepFormOpen ? '#7c3aed' : 'var(--text)',
              whiteSpace: 'nowrap',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <input
              type="checkbox"
              checked={keepFormOpen}
              onChange={(e) => setKeepFormOpen(e.target.checked)}
              style={{ margin: 0, accentColor: '#7c3aed' }}
            />
            <span>Keep Form Open</span>
          </label>
          <button
            type="button"
            className="btn-dash-action"
            onClick={() => loadData(true)}
            disabled={refreshing}
            style={{ height: 36, whiteSpace: 'nowrap', flexShrink: 0 }}
          >
            <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} /> <span>{refreshing ? 'Syncing...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              if (formOpen) {
                setShowComposer(false)
                setKeepFormOpen(false)
              } else {
                setShowComposer(true)
              }
            }}
            style={{ height: 36, display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', flexShrink: 0 }}
          >
            <Plus size={15} /> <span>{formOpen ? 'Hide Form' : 'New Suggestion'}</span>
          </button>
        </div>
      </header>

      {(feedback || uploadQueue?.lastDoneNotice?.kind === 'team_suggestion') && (
        <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', padding: '11px 15px', borderRadius: 12, fontSize: 13, fontWeight: 650, display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle2 size={16} />
          <span>{uploadQueue?.lastDoneNotice?.kind === 'team_suggestion' ? uploadQueue.lastDoneNotice.text : feedback}</span>
        </div>
      )}

      {/* Active Upload & Send Queue Banner */}
      {activeSugQueue.length > 0 && (
        <div
          style={{
            background: 'linear-gradient(90deg, rgba(37, 99, 235, 0.08) 0%, rgba(124, 58, 237, 0.06) 100%)',
            border: '1px solid rgba(37, 99, 235, 0.28)',
            borderRadius: 14,
            padding: '12px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 750, color: '#2563eb' }}>
            <UploadCloud size={15} />
            <span>Sending Queue ({activeSugQueue.length}) — Uploading media &amp; auto-sending in background</span>
          </div>
          {activeSugQueue.map((q) => (
            <div
              key={q.id}
              style={{
                background: 'var(--card)',
                border: `1px solid ${q.status === 'failed' ? 'rgba(239,68,68,0.4)' : 'var(--border)'}`,
                borderRadius: 10,
                padding: '9px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)' }}>
                  {q.title} {q.fileName ? <span style={{ color: 'var(--muted)', fontWeight: 500 }}>· {q.fileName}</span> : null}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 750, color: q.status === 'failed' ? '#dc2626' : '#2563eb' }}>
                    {q.status === 'failed' ? `Failed: ${q.error}` : q.status === 'uploading' ? `Uploading ${q.pct}%` : 'Sending...'}
                  </span>
                  {q.status === 'failed' && (
                    <button
                      type="button"
                      onClick={() => uploadQueue.dismissSuggestionQueueItem(q.id)}
                      style={{ border: 'none', background: 'transparent', color: '#dc2626', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
              {q.status !== 'failed' && (
                <div style={{ height: 5, borderRadius: 999, background: 'var(--border)', overflow: 'hidden' }}>
                  <div style={{ width: `${q.pct}%`, height: '100%', background: 'linear-gradient(90deg, #2563eb, #7c3aed)', transition: 'width 0.2s ease' }} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Advanced 2-Panel Suggestion Composer */}
      {formOpen && (
        <form
          onSubmit={handleCreate}
          style={{
            background: 'var(--card)',
            border: '1.5px solid rgba(124, 58, 237, 0.28)',
            borderRadius: 18,
            overflow: 'hidden',
            boxShadow: '0 10px 28px rgba(15, 23, 42, 0.06)',
          }}
        >
          {/* Form Top Header Bar */}
          <div
            style={{
              padding: '14px 20px',
              background: 'linear-gradient(90deg, rgba(124, 58, 237, 0.09) 0%, rgba(37, 99, 235, 0.05) 100%)',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 34, height: 34, borderRadius: 10, background: 'rgba(124, 58, 237, 0.14)', color: '#7c3aed', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Lightbulb size={18} />
              </div>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 800, color: 'var(--text)' }}>Send a Suggestion</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                  Choose who receives it — video &amp; reference link are completely optional
                </div>
              </div>
            </div>

            {/* Segmented Audience Control */}
            <div
              style={{
                display: 'inline-flex',
                padding: 4,
                borderRadius: 12,
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                gap: 4,
                flexWrap: 'wrap',
              }}
            >
              {[
                { id: 'employee', label: 'Employee (Private)', icon: Lock, color: '#2563eb' },
                { id: 'public', label: 'All Team (Public)', icon: Globe, color: '#059669' },
                { id: 'client', label: 'Client', icon: Building2, color: '#7c3aed' },
              ].map((m) => {
                const Icon = m.icon
                const active = targetType === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTargetType(m.id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 12px',
                      borderRadius: 9,
                      border: 'none',
                      background: active ? m.color : 'transparent',
                      color: active ? '#ffffff' : 'var(--muted)',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <Icon size={13} />
                    <span>{m.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 2-Column Body */}
          <div
            style={{
              padding: '18px 20px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: 18,
              alignItems: 'start',
            }}
          >
            {/* Left Column: Core Details */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
                <span>Title / Heading *</span>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Short UGC hook idea for next reel"
                  style={inputStyle}
                />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: targetType === 'public' ? '1fr' : '1.2fr 1fr', gap: 10 }}>
                {targetType === 'employee' && (
                  <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
                    <span>Recipient Employee *</span>
                    <select value={targetUserId} onChange={(e) => setTargetUserId(e.target.value)} style={inputStyle}>
                      <option value="">Choose employee...</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name}{emp.department ? ` (${emp.department})` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {targetType === 'client' && (
                  <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
                    <span>Select Client *</span>
                    <select value={clientId} onChange={(e) => setClientId(e.target.value)} style={inputStyle}>
                      <option value="">Choose client...</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </label>
                )}

                <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
                  <span>Category</span>
                  <select value={category} onChange={(e) => setCategory(e.target.value)} style={inputStyle}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
              </div>

              <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
                <span>Description / Notes</span>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Write your suggestion details or key points..."
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                    background: 'var(--bg)',
                    color: 'var(--text)',
                    fontSize: 13,
                    resize: 'vertical',
                    outline: 'none',
                  }}
                />
              </label>
            </div>

            {/* Right Column: Optional Link + Optional 2 GB Media */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
                <span>Reference / Reel / Website Link <span style={{ color: 'var(--muted)', fontWeight: 500 }}>(Optional)</span></span>
                <div style={{ position: 'relative' }}>
                  <Link2 size={14} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
                  <input
                    type="text"
                    value={referenceUrl}
                    onChange={(e) => setReferenceUrl(e.target.value)}
                    placeholder="https://instagram.com/... or any URL"
                    style={{ ...inputStyle, paddingLeft: 34 }}
                  />
                </div>
              </label>

              <div
                style={{
                  borderRadius: 12,
                  border: '1.5px dashed rgba(37, 99, 235, 0.35)',
                  background: 'linear-gradient(180deg, rgba(37, 99, 235, 0.04) 0%, var(--card-2) 100%)',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 750, color: 'var(--text)' }}>
                      Attach Image or Video <span style={{ color: 'var(--muted)', fontWeight: 500 }}>(Optional · Up to 2 GB)</span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
                      Stored in Google Drive with CRM metadata and client mapping
                    </div>
                  </div>
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '8px 14px',
                      borderRadius: 10,
                      background: '#2563eb',
                      color: '#ffffff',
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                      boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)',
                    }}
                  >
                    <Upload size={14} />
                    <span>{pendingFiles.length > 0 ? 'Add More Files' : 'Choose File'}</span>
                    <input
                      type="file"
                      multiple
                      accept="image/*,video/*,.pdf,.doc,.docx"
                      onChange={handleFileSelect}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>

                {pendingFiles.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 4 }}>
                    {pendingFiles.map((file, idx) => (
                      <div
                        key={`${file.name}-${idx}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '7px 10px',
                          borderRadius: 8,
                          background: 'var(--card)',
                          border: '1px solid var(--border)',
                          fontSize: 12,
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 650, color: 'var(--text)' }}>
                          <FileVideo size={14} color="#2563eb" style={{ flexShrink: 0 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{file.name}</span>
                          <span style={{ color: 'var(--muted)', fontWeight: 500, flexShrink: 0 }}>
                            ({(file.size / (1024 * 1024)).toFixed(1)} MB)
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setPendingFiles((prev) => prev.filter((_, i) => i !== idx))}
                          style={{ border: 'none', background: 'transparent', color: '#dc2626', cursor: 'pointer', padding: 2, display: 'inline-flex' }}
                          title="Remove file"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                    <span style={{ fontSize: 11, color: '#2563eb', fontWeight: 600 }}>
                      Click &quot;Send Suggestion&quot; anytime — upload runs smoothly in the background queue!
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {errorMsg && (
            <div style={{ margin: '0 20px 14px', background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', padding: '9px 12px', borderRadius: 10, fontSize: 12.5, fontWeight: 600 }}>
              {errorMsg}
            </div>
          )}

          {/* Clean Footer Action Bar */}
          <div
            style={{
              padding: '12px 20px',
              borderTop: '1px solid var(--border)',
              background: 'var(--card-2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>
              {targetType === 'employee'
                ? 'Private: Only you and the selected employee can view this suggestion.'
                : targetType === 'client'
                ? 'Client Suggestion: Visible to all employees and in the client portal.'
                : 'Public: Every employee in the workspace can view this suggestion.'}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                onClick={resetForm}
                className="btn-dash-action"
                style={{ height: 36, padding: '0 14px' }}
              >
                Clear
              </button>
              <button
                type="submit"
                className="btn-primary"
                style={{ height: 36, padding: '0 18px', display: 'inline-flex', alignItems: 'center', gap: 7 }}
              >
                <Send size={14} />
                <span>{pendingFiles.length > 0 ? 'Queue & Send Suggestion' : 'Send Suggestion'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Personalized Tabs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 10 }}>
        {[
          { id: 'all', label: 'All Visible', count: scopeCounts.all, color: '#4f46e5' },
          { id: 'sent_to_me', label: 'Sent to Me', count: scopeCounts.sentToMe, color: '#059669' },
          { id: 'sent_by_me', label: 'Sent by Me', count: scopeCounts.sentByMe, color: '#7c3aed' },
          { id: 'public', label: 'Open Team Ideas', count: scopeCounts.pub, color: '#0284c7' },
          { id: 'clients', label: 'To Clients', count: scopeCounts.cli, color: '#d97706' },
        ].map((tab) => {
          const active = scopeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScopeTab(tab.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '11px 14px',
                borderRadius: 12,
                border: `1.5px solid ${active ? tab.color : 'var(--border)'}`,
                background: active ? `${tab.color}14` : 'var(--card)',
                color: active ? tab.color : 'var(--text)',
                fontWeight: 700,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              <span>{tab.label}</span>
              <span style={{ padding: '2px 9px', borderRadius: 999, fontSize: 12, fontWeight: 800, background: active ? tab.color : 'var(--card-2)', color: active ? '#fff' : tab.color }}>
                {tab.count}
              </span>
            </button>
          )
        })}
      </div>

      {/* Compact Single-Row Filter Toolbar */}
      <div
        style={{
          display: 'flex',
          gap: 10,
          flexWrap: 'wrap',
          alignItems: 'center',
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: 12,
          padding: '8px 12px',
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 260px', minWidth: 200 }}>
          <Search size={14} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search title, person, client..."
            style={{ width: '100%', height: 36, boxSizing: 'border-box', padding: '0 12px 0 32px', borderRadius: 9, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13 }}
          />
        </div>
        <select
          value={personFilter}
          onChange={(e) => setPersonFilter(e.target.value)}
          style={{ width: 'auto', minWidth: 175, height: 36, padding: '0 12px', borderRadius: 9, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 12.5, fontWeight: 600 }}
        >
          <option value="all">All Employees</option>
          {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
        {(searchTerm || personFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setSearchTerm('')
              setPersonFilter('all')
            }}
            style={{ height: 36, padding: '0 12px', borderRadius: 9, border: '1px solid rgba(239,68,68,0.35)', background: 'rgba(239,68,68,0.08)', color: '#dc2626', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
          >
            Reset
          </button>
        )}
      </div>

      {/* Direct Suggestions Feed Grid (No Kanban Stages) */}
      {loading ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>Loading suggestions...</div>
      ) : filteredItems.length === 0 ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
          <Lightbulb size={28} style={{ opacity: 0.5, marginBottom: 8 }} />
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>No suggestions found</div>
          <div style={{ fontSize: 12.5, marginTop: 4 }}>Click &quot;New Suggestion&quot; above to send one to a teammate, the whole team, or a client.</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: 14, alignItems: 'start' }}>
          {filteredItems.map((it) => {
            const isPrivateEmp = it.target_type === 'employee' && it.visibility === 'private'
            const isClientSug = it.target_type === 'client'
            const accentColor = isPrivateEmp ? '#2563eb' : isClientSug ? '#7c3aed' : '#059669'

            return (
              <div
                key={it.id}
                className="card"
                style={{
                  padding: 16,
                  borderRadius: 14,
                  borderTop: `3px solid ${accentColor}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 750,
                      padding: '3px 9px',
                      borderRadius: 999,
                      background: `${accentColor}16`,
                      color: accentColor,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    {isPrivateEmp ? <Lock size={11} /> : isClientSug ? <Building2 size={11} /> : <Globe size={11} />}
                    {isPrivateEmp ? 'Private 1-on-1' : isClientSug ? (it.client_name || 'Client') : 'Open Team'}
                  </span>
                  {it.created_at && (
                    <span style={{ fontSize: 11, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <Clock size={11} /> {formatShortDate(it.created_at)}
                    </span>
                  )}
                </div>

                {/* Sender -> Recipient line */}
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--muted)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    flexWrap: 'wrap',
                    padding: '6px 10px',
                    borderRadius: 8,
                    background: 'var(--card-2)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <User size={12} />
                  <strong style={{ color: 'var(--text)' }}>{it.created_by_name || 'Team'}</strong>
                  <span>→</span>
                  <strong style={{ color: accentColor }}>
                    {isClientSug ? (it.client_name || 'Client') : it.target_user_name || 'All Team'}
                  </strong>
                </div>

                <div>
                  <div style={{ fontSize: 15, fontWeight: 750, color: 'var(--text)', lineHeight: 1.35 }}>
                    {it.title}
                  </div>
                  {it.category && (
                    <span style={{ marginTop: 4, display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>
                      <Tag size={10} /> {it.category}
                    </span>
                  )}
                </div>

                {it.description && (
                  <div style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                    {it.description}
                  </div>
                )}

                {it.reference_url && (
                  <a
                    href={it.reference_url.startsWith('http') ? it.reference_url : `https://${it.reference_url}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 12,
                      fontWeight: 650,
                      color: '#2563eb',
                      textDecoration: 'none',
                      padding: '6px 10px',
                      borderRadius: 8,
                      background: 'rgba(37, 99, 235, 0.08)',
                      border: '1px solid rgba(37, 99, 235, 0.2)',
                    }}
                  >
                    <ExternalLink size={12} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {it.reference_url}
                    </span>
                  </a>
                )}

                {Array.isArray(it.attachments) && it.attachments.length > 0 && (
                  <TaskAttachmentsBar attachments={it.attachments} compact />
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
