import React, { useEffect, useMemo, useState, useRef } from 'react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import CreateDailyLogForm from './CreateDailyLogForm'
import CreateContentForm from './CreateContentForm'
import './daily-log.css'

function formatDate(value, options = {}) {
  if (!value) return 'Not set'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return 'Not set'
  return parsed.toLocaleString([], options)
}

function joinParts(parts) {
  return parts.filter(Boolean).join(' • ')
}

export default function DailyLog({ adminScrollable = true }) {
  const currentUser = auth.getUser()
  const roleList = Array.isArray(currentUser?.roles) && currentUser.roles.length > 0
    ? currentUser.roles
    : currentUser?.role
      ? [currentUser.role]
      : []

  const isSuperAdmin = roleList.some(role => String(role).toLowerCase() === 'superadmin')
  const isAdmin = roleList.some(role => ['admin', 'superadmin'].includes(String(role).toLowerCase()))

  const [workLog, setWorkLog] = useState(null)
  const [users, setUsers] = useState([])
  const [clients, setClients] = useState([])
  const [loading, setLoading] = useState(true)
  const [assigningItem, setAssigningItem] = useState(null)
  const [showCreateTask, setShowCreateTask] = useState(false)
  const [showCreateContent, setShowCreateContent] = useState(false)
  const [selectedPreviewKey, setSelectedPreviewKey] = useState('')
  const [completionRemarks, setCompletionRemarks] = useState({})
  const [submittingDone, setSubmittingDone] = useState({})
  const [isScrollable, setIsScrollable] = useState(adminScrollable)
  const [teamFilter, setTeamFilter] = useState('all') // 'all', 'video', 'graphic'

  const containerRef = useRef(null)
  const previewRef = useRef(null)

  // Only scroll when explicitly initiated by user interaction (not on initial mount/data load)
  const handleSelectPreview = (previewKey) => {
    setSelectedPreviewKey(previewKey)
    setTimeout(() => {
      if (previewRef.current) {
        previewRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      }
    }, 60)
  }

  const scrollToTop = () => {
    if (containerRef.current) {
      containerRef.current.scrollTo({ top: 0, behavior: 'smooth' })
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  useEffect(() => {
    loadDailyLog()
    loadUsers()
    loadClients()
  }, [])

  async function loadDailyLog() {
    setLoading(true)
    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      const res = await authFetch(`/api/dashboard/daily-work-log?timeZone=${encodeURIComponent(timeZone)}`)
      if (!res.ok) throw new Error(await res.text())
      const data = await res.json()
      setWorkLog(data)

      const firstDateGroup = data?.byDate?.find(group => Array.isArray(group.byClient) && group.byClient.length > 0)
      const firstClient = firstDateGroup?.byClient?.[0]
      if (firstDateGroup && firstClient) {
        setSelectedPreviewKey(`${firstDateGroup.date}:${firstClient.clientId}`)
      } else {
        setSelectedPreviewKey('')
      }
    } catch (err) {
      console.error('Error loading daily log:', err)
      setWorkLog(null)
      setSelectedPreviewKey('')
    } finally {
      setLoading(false)
    }
  }

  async function loadUsers() {
    try {
      const res = await authFetch('/api/users')
      if (res.ok) setUsers(await res.json())
    } catch (err) {
      console.error('Error loading users:', err)
    }
  }

  async function loadClients() {
    try {
      const res = await authFetch('/api/clients')
      if (res.ok) setClients(await res.json())
    } catch (err) {
      console.error('Error loading clients:', err)
    }
  }

  async function assignUser(itemId, itemType, userId) {
    try {
      let endpoint = ''
      if (itemType === 'task') endpoint = `/api/tasks/${itemId}`
      if (itemType === 'content') endpoint = `/api/content/${itemId}`
      if (!endpoint) return

      const res = await authFetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignedTo: userId })
      })

      if (res.ok) {
        setAssigningItem(null)
        await loadDailyLog()
      }
    } catch (err) {
      console.error('Error assigning user:', err)
    }
  }

  async function markTaskDone(task) {
    const remark = (completionRemarks[task._id] || '').trim()
    if (!remark) {
      alert('Please add a short completion remark before submitting.')
      return
    }

    setSubmittingDone(prev => ({ ...prev, [task._id]: true }))
    try {
      const res = await authFetch(`/api/tasks/${task._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'completed', completionRemark: remark })
      })
      if (!res.ok) throw new Error('Failed to submit work done')
      setCompletionRemarks(prev => ({ ...prev, [task._id]: '' }))
      await loadDailyLog()
    } catch (err) {
      alert(err.message || 'Error submitting work done')
    } finally {
      setSubmittingDone(prev => ({ ...prev, [task._id]: false }))
    }
  }

  const rawSummary = workLog?.summary || { taskCount: 0, contentCount: 0, approvalCount: 0, activityCount: 0 }
  const rawDateGroups = Array.isArray(workLog?.byDate) ? workLog.byDate : []

  const dateGroups = useMemo(() => {
    if (teamFilter === 'all') return rawDateGroups

    const isMatch = (item, defaultType = '') => {
      const assignedId = item.assignedTo?._id || item.assignedTo?.id || item.assignedTo || item.ownerUserId
      const user = users.find(u => String(u._id || u.id) === String(assignedId))
      const dept = (user?.department || item.assignedTo?.department || '').toLowerCase()
      const text = `${item.title || ''} ${item.description || ''} ${item.type || defaultType} ${dept}`.toLowerCase()

      if (teamFilter === 'video') {
        return item.type === 'video' || /video|motion|editor/.test(dept) || /video|reel|reels|tiktok|motion|animation|edit/.test(text)
      }
      if (teamFilter === 'graphic') {
        return item.type === 'graphic' || /graphic|design|visual|art/.test(dept) || /graphic|banner|thumbnail|poster|carousel|flyer|design|figma|brand/.test(text)
      }
      return true
    }

    return rawDateGroups.map(group => {
      const filteredByClient = (group.byClient || []).map(client => {
        const tasks = (client.tasks || []).filter(t => isMatch(t, 'task'))
        const content = (client.content || []).filter(c => isMatch(c, 'content'))
        const approvals = (client.approvals || []).filter(a => isMatch(a, 'approval'))
        const activities = (client.activities || []).filter(act => isMatch(act, 'activity'))

        return {
          ...client,
          tasks,
          content,
          approvals,
          activities,
          totalCount: tasks.length + content.length + approvals.length + activities.length
        }
      }).filter(client => client.totalCount > 0)

      return {
        ...group,
        byClient: filteredByClient,
        summary: {
          taskCount: filteredByClient.reduce((acc, c) => acc + c.tasks.length, 0),
          contentCount: filteredByClient.reduce((acc, c) => acc + c.content.length, 0),
          approvalCount: filteredByClient.reduce((acc, c) => acc + c.approvals.length, 0),
          activityCount: filteredByClient.reduce((acc, c) => acc + c.activities.length, 0)
        }
      }
    }).filter(group => group.byClient.length > 0)
  }, [rawDateGroups, teamFilter, users])

  const summary = useMemo(() => {
    if (teamFilter === 'all') return rawSummary
    return {
      taskCount: dateGroups.reduce((acc, g) => acc + (g.summary?.taskCount || 0), 0),
      contentCount: dateGroups.reduce((acc, g) => acc + (g.summary?.contentCount || 0), 0),
      approvalCount: dateGroups.reduce((acc, g) => acc + (g.summary?.approvalCount || 0), 0),
      activityCount: dateGroups.reduce((acc, g) => acc + (g.summary?.activityCount || 0), 0)
    }
  }, [dateGroups, rawSummary, teamFilter])

  const hasItems = dateGroups.some(group => Array.isArray(group.byClient) && group.byClient.length > 0)

  const previewLookup = useMemo(() => {
    const lookup = {}
    dateGroups.forEach(group => {
      ;(group.byClient || []).forEach(clientGroup => {
        lookup[`${group.date}:${clientGroup.clientId}`] = {
          date: group.date,
          dateLabel: group.dateLabel || group.date,
          clientGroup
        }
      })
    })
    return lookup
  }, [dateGroups])

  const selectedPreview = previewLookup[selectedPreviewKey] || null

  function getStatusTone(status) {
    const tones = {
      draft: 'warning',
      scheduled: 'info',
      published: 'success',
      rejected: 'danger',
      completed: 'success',
      new: 'danger',
      in_progress: 'warning',
      approved: 'success',
      pending: 'warning'
    }
    return tones[status] || 'neutral'
  }

  function getTypeIcon(type) {
    const icons = {
      graphic: '🖼️',
      video: '🎥',
      post: '📝',
      story: '📖',
      approval: '⏳',
      content: '📦',
      generic: '📋',
      task: '✓'
    }
    return icons[type] || '📌'
  }

  function getPreviewRows(clientGroup) {
    const approvals = (clientGroup.approvals || []).map(item => ({
      id: item._id,
      category: 'Approval',
      title: item.title || item.description || 'Approval request',
      status: item.status || 'new',
      when: item.dueDate || item.createdAt,
      meta: joinParts([
        item.assignedTo?.username ? `Owner: ${item.assignedTo.username}` : null,
        item.priority ? `Priority: ${item.priority}` : null
      ]),
      raw: item
    }))

    const tasks = (clientGroup.tasks || []).map(item => ({
      id: item._id,
      category: 'Task',
      title: item.title || item.description || 'Task',
      status: item.status || 'new',
      when: item.dueDate || item.createdAt,
      meta: joinParts([
        item.assignedTo?.username ? `Owner: ${item.assignedTo.username}` : 'Unassigned',
        item.priority ? `Priority: ${item.priority}` : null
      ]),
      raw: item
    }))

    const content = (clientGroup.content || []).map(item => ({
      id: item._id,
      category: 'Content',
      title: item.title || 'Untitled content',
      status: item.status || 'draft',
      when: item.scheduledDate || item.createdAt,
      meta: joinParts([
        item.type ? `Type: ${item.type}` : null,
        item.assignedTo?.username ? `Owner: ${item.assignedTo.username}` : null,
        item.approvalTaskId ? 'Approval linked' : null
      ]),
      raw: item
    }))

    const activities = (clientGroup.activities || []).map(item => ({
      id: item._id,
      category: 'Activity',
      title: item.details?.description || item.details?.action || item.actionType || 'Activity',
      status: item.actionType || 'system',
      when: item.createdAt,
      meta: item.taskId?.title ? `Task: ${item.taskId.title}` : '',
      raw: item
    }))

    return [...approvals, ...tasks, ...content, ...activities].sort((a, b) => {
      const left = a.when ? new Date(a.when).getTime() : 0
      const right = b.when ? new Date(b.when).getTime() : 0
      return right - left
    })
  }

  function renderPreviewSection(title, items, type) {
    if (!Array.isArray(items) || items.length === 0) return null

    return (
      <div className="daily-preview-section">
        <div className="daily-preview-section-header">
          <h5>{title}</h5>
          <span>{items.length}</span>
        </div>
        <div className="daily-preview-list">
          {items.map(item => (
            <div key={item._id} className="daily-preview-card">
              <div className="daily-preview-card-top">
                <div>
                  <div className="daily-preview-title">{item.title || item.description || 'Untitled'}</div>
                  <div className="daily-preview-subtitle">
                    {type === 'activity'
                      ? joinParts([
                          item.actionType || 'Activity',
                          formatDate(item.createdAt, { hour: '2-digit', minute: '2-digit' })
                        ])
                      : type === 'content'
                        ? joinParts([
                            item.type || 'content',
                            item.scheduledDate ? `Scheduled ${formatDate(item.scheduledDate, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : null
                          ])
                        : joinParts([
                            item.assignedTo?.username ? `Owner: ${item.assignedTo.username}` : null,
                            item.dueDate ? `Due ${formatDate(item.dueDate, { month: 'short', day: 'numeric' })}` : null
                          ])}
                  </div>
                </div>
                <span className={`status-pill tone-${getStatusTone(item.status || item.actionType)}`}>
                  {item.status || item.actionType || 'open'}
                </span>
              </div>

              {item.description && item.description !== item.title && (
                <div className="daily-preview-text">{item.description}</div>
              )}

              {type === 'activity' && (
                <div className="daily-preview-text">
                  {item.details?.description || item.details?.action || 'Recent activity recorded for this client.'}
                </div>
              )}

              {(type === 'task' || type === 'approval') && isAdmin && (
                <div className="daily-preview-actions">
                  <button
                    className="assign-btn"
                    onClick={() => setAssigningItem({ id: item._id, type: 'task', name: item.title || item.description || 'Task' })}
                  >
                    Assign
                  </button>
                  {type === 'approval' && (
                    <a href="/approvals" className="quick-link">Review</a>
                  )}
                </div>
              )}

              {type === 'content' && isAdmin && (
                <div className="daily-preview-actions">
                  <button
                    className="assign-btn"
                    onClick={() => setAssigningItem({ id: item._id, type: 'content', name: item.title || 'Content' })}
                  >
                    Assign
                  </button>
                </div>
              )}

              {type === 'approval' && !isAdmin && (
                <div className="daily-preview-actions">
                  <a href="/approvals" className="quick-link">Review</a>
                </div>
              )}

              {type === 'task' && !isAdmin && (
                item.status === 'completed' ? (
                  <div className="completion-remark-done">
                    <strong>Work submitted</strong>
                    <p>{item.completionRemark || 'No remark added.'}</p>
                    {item.completedAt && <span>Submitted {formatDate(item.completedAt, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>}
                  </div>
                ) : (
                  <div className="completion-remark-box">
                    <label>Completion remark</label>
                    <textarea
                      value={completionRemarks[item._id] || ''}
                      onChange={(event) => setCompletionRemarks(prev => ({ ...prev, [item._id]: event.target.value }))}
                      placeholder="Write what you completed, delivery links, or final notes."
                      rows={2}
                    />
                    <button
                      className="assign-btn"
                      onClick={() => markTaskDone(item)}
                      disabled={!!submittingDone[item._id]}
                    >
                      {submittingDone[item._id] ? 'Submitting...' : 'Submit Work Done'}
                    </button>
                  </div>
                )
              )}
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className={`daily-log-container ${isScrollable ? 'admin-scrollable' : ''}`}>
        <div className="daily-log-empty">Loading daily log...</div>
      </div>
    )
  }

  return (
    <div className={`daily-log-container ${isScrollable ? 'admin-scrollable' : ''}`} ref={containerRef}>
      <div className="daily-log-header">
        <div>
          <h3>📋 Daily Work Log by Client</h3>
          <p className="daily-log-subtitle">
            {isAdmin
              ? 'Date-wise view of all tasks, content, approvals, and activity by client'
              : 'Date-wise client work log for your dashboard with click-to-preview details'}
          </p>

          <div className="daily-log-controls">
            <button
              type="button"
              className={`scroll-toggle-btn ${isScrollable ? 'is-active' : ''}`}
              onClick={() => setIsScrollable(!isScrollable)}
              title={isScrollable ? 'Switch to full height view' : 'Switch to scrollable view'}
            >
              {isScrollable ? '📜 Scroll View On' : '📄 Full Height View'}
            </button>
            {isScrollable && (
              <button
                type="button"
                className="scroll-top-btn"
                onClick={scrollToTop}
                title="Scroll to top of log"
              >
                ⬆ Top
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--muted)' }}>Team:</span>
            <button
              type="button"
              onClick={() => setTeamFilter('all')}
              style={{
                padding: '4px 12px',
                borderRadius: '20px',
                fontSize: '12px',
                fontWeight: 600,
                border: '1px solid var(--border)',
                background: teamFilter === 'all' ? 'var(--accent, #6366f1)' : 'transparent',
                color: teamFilter === 'all' ? '#fff' : 'var(--muted)',
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            >
              All Teams
            </button>
            <button
              type="button"
              onClick={() => setTeamFilter('video')}
              style={{
                padding: '4px 12px',
                borderRadius: '20px',
                fontSize: '12px',
                fontWeight: 600,
                border: '1px solid rgba(239, 68, 68, 0.4)',
                background: teamFilter === 'video' ? 'rgba(239, 68, 68, 0.2)' : 'transparent',
                color: teamFilter === 'video' ? '#f87171' : 'var(--muted)',
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            >
              🎬 Video Team
            </button>
            <button
              type="button"
              onClick={() => setTeamFilter('graphic')}
              style={{
                padding: '4px 12px',
                borderRadius: '20px',
                fontSize: '12px',
                fontWeight: 600,
                border: '1px solid rgba(59, 130, 246, 0.4)',
                background: teamFilter === 'graphic' ? 'rgba(59, 130, 246, 0.2)' : 'transparent',
                color: teamFilter === 'graphic' ? '#60a5fa' : 'var(--muted)',
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            >
              🎨 Graphic Team
            </button>
          </div>

          {isSuperAdmin && (
            <div className="admin-actions">
              <button className="action-btn create-task-btn" onClick={() => setShowCreateTask(true)}>
                + Create Task
              </button>
              <button className="action-btn create-content-btn" onClick={() => setShowCreateContent(true)}>
                + Create Content
              </button>
            </div>
          )}
        </div>

        <div className="log-summary">
          <div className="log-stat">
            <span className="stat-badge">{summary.taskCount}</span>
            <span className="stat-label">Tasks</span>
          </div>
          <div className="log-stat">
            <span className="stat-badge">{summary.contentCount}</span>
            <span className="stat-label">Content</span>
          </div>
          <div className="log-stat approval-badge-stat">
            <span className="stat-badge approval-badge">{summary.approvalCount}</span>
            <span className="stat-label">Approvals</span>
          </div>
          <div className="log-stat">
            <span className="stat-badge">{summary.activityCount}</span>
            <span className="stat-label">Activities</span>
          </div>
        </div>
      </div>

      {hasItems ? (
        <div className="daily-table-sections">
          {dateGroups.map(dateGroup => {
            const previewForDate = selectedPreview?.date === dateGroup.date ? selectedPreview : null

            return (
              <section key={dateGroup.date} className="date-log-section">
                <div className="date-log-header">
                  <div>
                    <h4>{dateGroup.dateLabel || dateGroup.date}</h4>
                    <p>Click any client row to open a clean daily log preview.</p>
                  </div>
                  <div className="date-log-summary">
                    <span>{dateGroup.summary?.taskCount || 0} tasks</span>
                    <span>{dateGroup.summary?.contentCount || 0} content</span>
                    <span>{dateGroup.summary?.approvalCount || 0} approvals</span>
                    <span>{dateGroup.summary?.activityCount || 0} activities</span>
                  </div>
                </div>

                <div className="daily-table-shell">
                  <table className="daily-log-table">
                    <thead>
                      <tr>
                        <th>Client</th>
                        <th>Tasks</th>
                        <th>Content</th>
                        <th>Approvals</th>
                        <th>Activities</th>
                        <th>Latest Item</th>
                        <th>Open</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(dateGroup.byClient || []).map(clientGroup => {
                        const previewKey = `${dateGroup.date}:${clientGroup.clientId}`
                        const latestItem = getPreviewRows(clientGroup)[0]
                        const isSelected = selectedPreviewKey === previewKey

                        return (
                          <tr
                            key={previewKey}
                            className={isSelected ? 'is-selected' : ''}
                            onClick={() => handleSelectPreview(previewKey)}
                          >
                            <td data-label="Client">
                              <div className="client-cell">
                                <strong>{clientGroup.clientName}</strong>
                                <span>{clientGroup.clientId === 'unassigned' ? 'No linked client' : 'Client daily summary'}</span>
                              </div>
                            </td>
                            <td data-label="Tasks">{clientGroup.tasks?.length || 0}</td>
                            <td data-label="Content">{clientGroup.content?.length || 0}</td>
                            <td data-label="Approvals">{clientGroup.approvals?.length || 0}</td>
                            <td data-label="Activities">{clientGroup.activities?.length || 0}</td>
                            <td data-label="Latest Item">
                              {latestItem ? (
                                <div className="latest-item-cell">
                                  <span className="latest-item-category">{latestItem.category}</span>
                                  <span>{latestItem.title}</span>
                                </div>
                              ) : (
                                'No items'
                              )}
                            </td>
                            <td data-label="Open">
                              <button
                                type="button"
                                className="preview-btn"
                                onClick={(event) => {
                                  event.stopPropagation()
                                  handleSelectPreview(previewKey)
                                }}
                              >
                                {isSelected ? 'Viewing' : 'Preview'}
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {previewForDate && (
                  <div className="daily-preview-panel" ref={previewRef}>
                    <div className="daily-preview-header">
                      <div>
                        <h5>{previewForDate.clientGroup.clientName}</h5>
                        <p>{previewForDate.dateLabel} daily log preview</p>
                      </div>
                      <div className="daily-preview-stats">
                        <span>{previewForDate.clientGroup.tasks.length} tasks</span>
                        <span>{previewForDate.clientGroup.content.length} content</span>
                        <span>{previewForDate.clientGroup.approvals.length} approvals</span>
                        <span>{previewForDate.clientGroup.activities.length} activities</span>
                      </div>
                    </div>

                    <div className="daily-preview-timeline">
                      {getPreviewRows(previewForDate.clientGroup).length > 0 ? (
                        getPreviewRows(previewForDate.clientGroup).map(row => (
                          <div key={`${row.category}-${row.id}`} className="daily-timeline-item">
                            <div className="daily-timeline-icon">{getTypeIcon(row.raw?.type || row.category.toLowerCase())}</div>
                            <div className="daily-timeline-content">
                              <div className="daily-timeline-top">
                                <strong>{row.title}</strong>
                                <span className={`status-pill tone-${getStatusTone(row.status)}`}>{row.category}</span>
                              </div>
                              <div className="daily-timeline-meta">
                                {joinParts([
                                  row.meta,
                                  row.when ? formatDate(row.when, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : null
                                ])}
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="daily-log-empty">No detailed items available for this client.</div>
                      )}
                    </div>

                    <div className="daily-preview-grid">
                      {renderPreviewSection('Approvals', previewForDate.clientGroup.approvals, 'approval')}
                      {renderPreviewSection('Tasks', previewForDate.clientGroup.tasks, 'task')}
                      {renderPreviewSection('Content', previewForDate.clientGroup.content, 'content')}
                      {renderPreviewSection('Activities', previewForDate.clientGroup.activities, 'activity')}
                    </div>
                  </div>
                )}
              </section>
            )
          })}
        </div>
      ) : (
        <div className="daily-log-empty">
          <p>{isAdmin ? 'No daily work log items found' : 'No daily work log items found for your account yet.'}</p>
          {isAdmin && <p>Use the buttons above to create tasks and content.</p>}
        </div>
      )}

      {assigningItem && (
        <div className="modal-overlay" onClick={() => setAssigningItem(null)}>
          <div className="assign-modal" onClick={(event) => event.stopPropagation()}>
            <h4>Assign User to: {assigningItem.name}</h4>
            <div className="users-list">
              {users.map(user => (
                <button
                  key={user._id}
                  className="user-option"
                  onClick={() => assignUser(assigningItem.id, assigningItem.type, user._id)}
                >
                  <span className="user-avatar">👤</span>
                  <div className="user-info">
                    <div className="user-name">{user.username}</div>
                    <div className="user-email">{user.email}</div>
                  </div>
                </button>
              ))}
            </div>
            <button className="modal-close-btn" onClick={() => setAssigningItem(null)}>
              Close
            </button>
          </div>
        </div>
      )}

      {showCreateTask && (
        <div className="create-form-modal">
          <CreateDailyLogForm
            clients={clients}
            users={users}
            onCreated={() => {
              setShowCreateTask(false)
              loadDailyLog()
            }}
            onClose={() => setShowCreateTask(false)}
          />
        </div>
      )}

      {showCreateContent && (
        <div className="create-form-modal">
          <CreateContentForm
            clients={clients}
            users={users}
            onCreated={() => {
              setShowCreateContent(false)
              loadDailyLog()
            }}
            onClose={() => setShowCreateContent(false)}
          />
        </div>
      )}
    </div>
  )
}
