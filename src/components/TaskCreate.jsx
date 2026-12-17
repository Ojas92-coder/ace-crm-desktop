import React, { useState, useEffect, useContext, useRef } from 'react'
import { authFetch } from '../utils/api'
import { AuthContext } from '../context/AuthProvider'
import './taskcreate.css'

export default function TaskCreate({
  clients = [],
  users = [],
  onCreated,
  onClose,
  initialClientId = '',
  initialAssigneeId = '',
  initialTeam = 'all'
}) {
  const { user: currentUser } = useContext(AuthContext)
  const titleInputRef = useRef(null)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [clientId, setClientId] = useState(initialClientId || clients[0]?._id || '')
  const [assigneeId, setAssigneeId] = useState(initialAssigneeId || users[0]?._id || '')
  const [type, setType] = useState('generic')
  const [priority, setPriority] = useState('medium')
  const [dueDate, setDueDate] = useState('')
  const [attachmentUrl, setAttachmentUrl] = useState('')
  const [isFestivalPost, setIsFestivalPost] = useState(false)
  const [createAnother, setCreateAnother] = useState(false)
  const [teamFilter, setTeamFilter] = useState(initialTeam || 'all') // 'all' | 'video' | 'graphic'

  const [submitting, setSubmitting] = useState(false)
  const [notification, setNotification] = useState(null) // { type: 'success' | 'error', text: '' }

  // Determine if current user is superadmin/admin
  const isSuperAdmin = currentUser?.roles?.some(r => ['superadmin', 'admin'].includes(r))

  // Helper to classify team
  const getUserTeam = (u) => {
    const dept = String(u.department || '').toLowerCase().trim()
    if (dept.includes('video') || dept.includes('reel') || dept.includes('motion') || dept.includes('edit')) return 'video'
    if (dept.includes('graphic') || dept.includes('visual') || dept.includes('design') || dept.includes('carousel') || dept.includes('art')) return 'graphic'
    return 'other'
  }

  // Filter users based on role
  const baseUsers = isSuperAdmin
    ? users
    : users.filter(u => !u.roles?.some(r => ['superadmin', 'admin'].includes(r)))

  const videoUsers = baseUsers.filter(u => getUserTeam(u) === 'video')
  const graphicUsers = baseUsers.filter(u => getUserTeam(u) === 'graphic')

  const availableUsers = React.useMemo(() => {
    if (teamFilter === 'video') return videoUsers
    if (teamFilter === 'graphic') return graphicUsers
    return baseUsers
  }, [baseUsers, videoUsers, graphicUsers, teamFilter])

  useEffect(() => {
    if (!clientId && clients[0]) setClientId(clients[0]._id)
  }, [clients, clientId])

  useEffect(() => {
    if (initialAssigneeId) {
      setAssigneeId(initialAssigneeId)
      const targetUser = users.find(u => String(u._id || u.id) === String(initialAssigneeId))
      if (targetUser) {
        const t = getUserTeam(targetUser)
        if (t === 'video' || t === 'graphic') setTeamFilter(t)
      }
    }
  }, [initialAssigneeId, users])

  useEffect(() => {
    // If selected assignee is no longer in availableUsers, pick the first available
    if (availableUsers.length > 0) {
      const exists = availableUsers.some(u => String(u._id || u.id) === String(assigneeId))
      if (!exists && !initialAssigneeId) {
        setAssigneeId(availableUsers[0]._id || availableUsers[0].id)
      }
    } else if (!isSuperAdmin && currentUser?.id) {
      setAssigneeId(currentUser.id)
    }
  }, [availableUsers, isSuperAdmin, currentUser, assigneeId, initialAssigneeId])

  // Focus title on mount
  useEffect(() => {
    const timer = setTimeout(() => {
      titleInputRef.current?.focus()
    }, 80)
    return () => clearTimeout(timer)
  }, [])

  // Keyboard shortcut listener (Cmd/Ctrl + Enter to submit, Escape to close)
  useEffect(() => {
    function handleKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault()
        submitTask()
      } else if (e.key === 'Escape' && onClose) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [title, description, clientId, assigneeId, type, priority, dueDate, attachmentUrl, isFestivalPost, createAnother])

  // Preset date string calculator (YYYY-MM-DD)
  const getPresetDateString = (daysAhead) => {
    const d = new Date()
    d.setDate(d.getDate() + daysAhead)
    const yyyy = d.getFullYear()
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    return `${yyyy}-${mm}-${dd}`
  }

  // Quick Date Helpers (toggles preset if already selected)
  const setQuickDate = (daysAhead) => {
    const targetDate = getPresetDateString(daysAhead)
    setDueDate(prev => (prev === targetDate ? '' : targetDate))
  }

  // Insert Checklist helper into description
  const addChecklist = () => {
    const snippet = description.trim() ? '\n- [ ] ' : '- [ ] '
    setDescription(prev => prev + snippet)
  }

  // Insert Deliverables template
  const addDeliverablesTemplate = () => {
    const template = `\n\n### Deliverables\n- [ ] Creative / Content draft\n- [ ] Internal review & feedback\n- [ ] Client review & final sign-off`
    setDescription(prev => (prev.trim() ? prev + template : template.trim()))
  }

  // Insert Creative Brief template
  const addBriefTemplate = () => {
    const template = `\n\n### Creative Brief\n- Objective: \n- Target Audience: \n- Specifications/Dimensions: \n- Key Message: `
    setDescription(prev => (prev.trim() ? prev + template : template.trim()))
  }

  // Insert Video Reel Brief
  const addVideoBriefTemplate = () => {
    setTeamFilter('video')
    const template = `\n\n### 🎬 Video / Reel Brief\n- Video Format: 9:16 Reel / TikTok (1080x1920)\n- Hook (First 3s): \n- Core Story / Value Delivery: \n- Call To Action (CTA): \n- Audio / Track: Trending Commercial Audio\n- Subtitles / Captions: Dynamic animated typography`
    setDescription(prev => (prev.trim() ? prev + template : template.trim()))
  }

  // Insert Graphic Carousel Brief
  const addGraphicBriefTemplate = () => {
    setTeamFilter('graphic')
    const template = `\n\n### 🎨 Graphic / Carousel Brief\n- Asset Type: 1080x1350 4:5 Carousel / Ad Banner\n- Slide 1 (Hook / Title Cover): \n- Slide 2-4 (Value Breakdown): \n- Slide 5 (Summary & Save Call): \n- Brand Colors & Assets: Client Brand Kit`
    setDescription(prev => (prev.trim() ? prev + template : template.trim()))
  }

  async function submitTask(e) {
    if (e) e.preventDefault()
    if (!title.trim()) {
      setNotification({ type: 'error', text: 'Please enter a task title.' })
      titleInputRef.current?.focus()
      return
    }

    setSubmitting(true)
    setNotification(null)

    try {
      const body = {
        title: title.trim(),
        description: description.trim() || title.trim(),
        clientId: clientId ? Number(clientId) : null,
        assigneeId: assigneeId ? Number(assigneeId) : null,
        type,
        dueDate: dueDate || undefined,
        priority,
        isFestivalPost
      }

      if (attachmentUrl.trim()) {
        body.attachments = [
          {
            type: 'link',
            url: attachmentUrl.trim(),
            filename: attachmentUrl.trim().split('/').pop() || 'Attachment Link'
          }
        ]
      }

      const res = await authFetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}))
        throw new Error(errorData.error || errorData.message || 'Failed to create task')
      }

      // Notify parent to refresh tasks
      onCreated && onCreated()

      if (createAnother) {
        // Reset fields for the next task
        setTitle('')
        setDescription('')
        setAttachmentUrl('')
        setNotification({ type: 'success', text: 'Task created! Ready for next task.' })
        titleInputRef.current?.focus()
      } else {
        setNotification({ type: 'success', text: 'Task created successfully!' })
        setTimeout(() => {
          onClose && onClose()
        }, 350)
      }
    } catch (err) {
      setNotification({ type: 'error', text: err.message || 'Error creating task' })
    } finally {
      setSubmitting(false)
    }
  }

  const selectedClient = clients.find(c => c._id === clientId)

  return (
    <div className="task-modal-container">
      {/* Header Bar */}
      <div className="task-modal-header">
        <div className="task-modal-header-left">
          <span className="task-scope-badge">
            <span className="status-beacon pulsing" style={{ width: 6, height: 6 }}></span>
            NEW TASK
          </span>
          {selectedClient && (
            <span className="task-client-breadcrumb">
              / {selectedClient.name || selectedClient.businessName}
            </span>
          )}
        </div>
        <div className="task-modal-header-right">
          {onClose && <span className="keyboard-esc-hint">ESC</span>}
          {onClose && (
            <button
              type="button"
              className="task-modal-close-btn"
              onClick={onClose}
              aria-label="Close modal"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Inline Feedback Toast */}
      {notification && (
        <div className={`task-status-banner ${notification.type}`}>
          <span>{notification.type === 'success' ? '✓' : '⚠️'}</span>
          <span>{notification.text}</span>
          <button
            type="button"
            className="task-status-dismiss"
            onClick={() => setNotification(null)}
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Form Body */}
      <form className="task-modal-body" onSubmit={submitTask}>
        {/* Title Field (Hero Input) */}
        <div className="task-title-group">
          <input
            ref={titleInputRef}
            type="text"
            className="task-title-input"
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Task title or deliverable summary..."
            disabled={submitting}
            required
          />
        </div>

        {/* Description Field */}
        <div className="task-desc-group">
          <textarea
            className="task-desc-textarea"
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder="Add detailed specifications, deliverables, or checklist..."
            rows={3}
            disabled={submitting}
          />
          <div className="task-desc-tools">
            <button
              type="button"
              className="desc-tool-btn"
              onClick={addChecklist}
              title="Add a checklist checkbox"
            >
              ☑️ Checklist
            </button>
            <button
              type="button"
              className="desc-tool-btn"
              onClick={addDeliverablesTemplate}
              title="Insert standard deliverables template"
            >
              📋 Deliverables
            </button>
            <button
              type="button"
              className="desc-tool-btn"
              onClick={addVideoBriefTemplate}
              title="Insert 9:16 Video / Reel creative brief"
              style={{ color: '#06b6d4', borderColor: 'rgba(6,182,212,0.4)' }}
            >
              🎬 Video Reel Brief
            </button>
            <button
              type="button"
              className="desc-tool-btn"
              onClick={addGraphicBriefTemplate}
              title="Insert 4:5 Carousel / Ad creative brief"
              style={{ color: '#ec4899', borderColor: 'rgba(236,72,153,0.4)' }}
            >
              🎨 Graphic Brief
            </button>
            <button
              type="button"
              className="desc-tool-btn"
              onClick={addBriefTemplate}
              title="Insert generic creative brief template"
            >
              🎯 General Brief
            </button>
          </div>
        </div>

        {/* Properties Grid */}
        <div className="task-properties-grid">
          {/* Client Selector */}
          <div className="task-prop-item">
            <label className="prop-label">
              <span className="prop-icon">🏢</span> Client
            </label>
            <div className="prop-field-wrap">
              <select
                className="prop-select"
                value={clientId}
                onChange={e => setClientId(e.target.value)}
                disabled={submitting}
              >
                {clients.map(c => (
                  <option key={c._id} value={c._id}>
                    {c.name || c.businessName || 'Unnamed Client'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Assignee Selector with Team Allocation Tabs */}
          <div className="task-prop-item">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <label className="prop-label" style={{ margin: 0 }}>
                <span className="prop-icon">👤</span> Assignee
              </label>
            </div>

            {/* Team Allocation Filter Pills */}
            <div className="team-allocation-tabs">
              <button
                type="button"
                className={`alloc-tab-btn ${teamFilter === 'all' ? 'active' : ''}`}
                onClick={() => setTeamFilter('all')}
              >
                All ({baseUsers.length})
              </button>
              <button
                type="button"
                className={`alloc-tab-btn video ${teamFilter === 'video' ? 'active' : ''}`}
                onClick={() => setTeamFilter('video')}
              >
                🎬 Video ({videoUsers.length})
              </button>
              <button
                type="button"
                className={`alloc-tab-btn graphic ${teamFilter === 'graphic' ? 'active' : ''}`}
                onClick={() => setTeamFilter('graphic')}
              >
                🎨 Graphic ({graphicUsers.length})
              </button>
            </div>

            <div className="prop-field-wrap">
              <select
                className="prop-select"
                value={assigneeId}
                onChange={e => setAssigneeId(e.target.value)}
                disabled={submitting}
              >
                {availableUsers.length === 0 ? (
                  <option disabled value="">No specialists found in this team</option>
                ) : (
                  availableUsers.map(u => {
                    const t = getUserTeam(u)
                    const prefix = t === 'video' ? '🎬' : t === 'graphic' ? '🎨' : '👤'
                    const deptLabel = u.department ? ` • ${u.department}` : ''
                    return (
                      <option key={u._id || u.id} value={u._id || u.id}>
                        {prefix} {u.fullName || u.username || u.email}{deptLabel}
                      </option>
                    )
                  })
                )}
              </select>
            </div>
          </div>

          {/* Type Segmented Control */}
          <div className="task-prop-item">
            <label className="prop-label">
              <span className="prop-icon">⚡</span> Task Type
            </label>
            <div className="type-segment-control">
              <button
                type="button"
                className={`segment-btn ${type === 'generic' ? 'active' : ''}`}
                onClick={() => setType('generic')}
              >
                Generic
              </button>
              <button
                type="button"
                className={`segment-btn ${type === 'approval' ? 'active' : ''}`}
                onClick={() => setType('approval')}
              >
                🛡️ Approval
              </button>
            </div>
          </div>

          {/* Priority Pill Selector */}
          <div className="task-prop-item">
            <label className="prop-label">
              <span className="prop-icon">🎯</span> Priority
            </label>
            <div className="priority-pills-row">
              {[
                { id: 'low', label: 'Low', color: '#3b82f6', dot: '🔵' },
                { id: 'medium', label: 'Med', color: '#f59e0b', dot: '🟡' },
                { id: 'high', label: 'High', color: '#f97316', dot: '🟠' },
                { id: 'urgent', label: 'Urgent', color: '#f43f5e', dot: '🔴' }
              ].map(p => (
                <button
                  key={p.id}
                  type="button"
                  className={`priority-pill-btn ${priority === p.id ? 'active' : ''} ${p.id}`}
                  onClick={() => setPriority(p.id)}
                  title={`${p.label} Priority`}
                >
                  <span className="priority-dot" style={{ backgroundColor: p.color }}></span>
                  <span>{p.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Due Date Row with Quick Presets */}
        <div className="task-date-section">
          <div className="prop-label-row">
            <label className="prop-label">
              <span className="prop-icon">📅</span> Due Date
            </label>
            <div className="quick-date-pills">
              <button
                type="button"
                className={`quick-date-btn ${dueDate === getPresetDateString(0) ? 'active' : ''}`}
                onClick={() => setQuickDate(0)}
              >
                Today
              </button>
              <button
                type="button"
                className={`quick-date-btn ${dueDate === getPresetDateString(1) ? 'active' : ''}`}
                onClick={() => setQuickDate(1)}
              >
                Tomorrow
              </button>
              <button
                type="button"
                className={`quick-date-btn ${dueDate === getPresetDateString(3) ? 'active' : ''}`}
                onClick={() => setQuickDate(3)}
              >
                +3 Days
              </button>
              <button
                type="button"
                className={`quick-date-btn ${dueDate === getPresetDateString(7) ? 'active' : ''}`}
                onClick={() => setQuickDate(7)}
              >
                +1 Week
              </button>
              {dueDate && (
                <button
                  type="button"
                  className="quick-date-btn clear-btn"
                  onClick={() => setDueDate('')}
                  title="Clear due date"
                >
                  ✕ Clear
                </button>
              )}
            </div>
          </div>
          <input
            type="date"
            className="prop-date-input"
            value={dueDate}
            onChange={e => setDueDate(e.target.value)}
            disabled={submitting}
          />
        </div>

        {/* Broadcast / Festival Post Toggle */}
        <label className="task-toggle-card">
          <div className="toggle-switch-wrap">
            <input
              type="checkbox"
              checked={isFestivalPost}
              onChange={e => setIsFestivalPost(e.target.checked)}
              disabled={submitting}
            />
            <span className="toggle-slider"></span>
          </div>
          <div className="toggle-card-content">
            <span className="toggle-card-title">🎆 Festival / Global Broadcast</span>
            <span className="toggle-card-sub">Broadcast this task and deliverables to all client portals</span>
          </div>
        </label>

        {/* Attachment URL */}
        <div className="task-attachment-group">
          <label className="prop-label">
            <span className="prop-icon">📎</span> Attachment URL (Optional)
          </label>
          <div className="attachment-input-wrap">
            <span className="attachment-protocol">🔗</span>
            <input
              type="url"
              className="attachment-input"
              value={attachmentUrl}
              onChange={e => setAttachmentUrl(e.target.value)}
              placeholder="https://drive.google.com/..., figma.com/..."
              disabled={submitting}
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="task-modal-footer">
          <div className="footer-left">
            <label className="create-more-checkbox-label">
              <input
                type="checkbox"
                checked={createAnother}
                onChange={e => setCreateAnother(e.target.checked)}
                disabled={submitting}
              />
              <span>Create more</span>
            </label>
            <span className="keyboard-shortcut-hint">
              <kbd>⌘</kbd> + <kbd>Enter</kbd>
            </span>
          </div>

          <div className="footer-right">
            {onClose && (
              <button
                type="button"
                className="btn-modal-cancel"
                onClick={onClose}
                disabled={submitting}
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              className="btn-primary btn-modal-submit"
              disabled={submitting || !title.trim()}
            >
              {submitting ? (
                <>
                  <span className="btn-spinner"></span>
                  <span>Creating...</span>
                </>
              ) : (
                'Create Task'
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
