import React, { useState, useEffect } from 'react'
import { authFetch } from '../utils/api'
import './worklog.css'

export default function TodayWorkLog() {
  const [workLog, setWorkLog] = useState(null)
  const [approvals, setApprovals] = useState([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('all') // all, tasks, activities, content, approvals
  const [teamFilter, setTeamFilter] = useState('all') // all, video, graphic

  useEffect(() => {
    loadTodayWorkLog()
    loadPendingApprovals()
  }, [])

  async function loadTodayWorkLog() {
    setLoading(true)
    try {
      const res = await authFetch('/api/dashboard/today-work-log')
      if (res.ok) {
        const data = await res.json()
        setWorkLog(data)
      }
    } catch (err) {
      console.error('Error loading today work log:', err)
    } finally {
      setLoading(false)
    }
  }

  async function loadPendingApprovals() {
    try {
      const res = await authFetch('/api/tasks?type=approval')
      if (res.ok) {
        const tasks = await res.json()
        const pending = tasks.filter(t => 
          ['new', 'in_progress'].includes((t.status || '').toLowerCase())
        )
        setApprovals(pending)
      }
    } catch (err) {
      console.error('Error loading pending approvals:', err)
    }
  }

  if (loading) {
    return (
      <div className="today-worklog-card">
        <div style={{ padding: '20px', textAlign: 'center', color: 'var(--muted)' }}>
          Loading today's work log...
        </div>
      </div>
    )
  }

  if (!workLog) {
    return (
      <div className="today-worklog-card">
        <div style={{ padding: '20px', textAlign: 'center', color: 'var(--muted)' }}>
          No data available
        </div>
      </div>
    )
  }

  const { tasks = [], activities = [], content = [], summary = {} } = workLog

  const isVideoItem = (item) => {
    const text = `${item.title || ''} ${item.description || ''} ${item.type || ''} ${item.actionType || ''} ${item.assignedTo?.department || ''} ${item.assignedTo?.username || ''}`.toLowerCase()
    return item.type === 'video' || /video|reel|reels|tiktok|motion|animation|edit|render/.test(text)
  }

  const isGraphicItem = (item) => {
    const text = `${item.title || ''} ${item.description || ''} ${item.type || ''} ${item.actionType || ''} ${item.assignedTo?.department || ''} ${item.assignedTo?.username || ''}`.toLowerCase()
    return item.type === 'graphic' || /graphic|banner|thumbnail|poster|carousel|flyer|design|figma|brand|visual/.test(text)
  }

  const filterList = (list) => {
    if (teamFilter === 'video') return list.filter(isVideoItem)
    if (teamFilter === 'graphic') return list.filter(isGraphicItem)
    return list
  }

  const displayTasks = filterList(tasks)
  const displayContent = filterList(content)
  const displayApprovals = filterList(approvals)
  const displayActivities = filterList(activities)

  const getStatusColor = (status) => {
    const colors = {
      'draft': '#ffa500',
      'scheduled': '#0066cc',
      'published': '#008000',
      'rejected': '#cc0000',
      'completed': '#008000',
      'active': '#0066cc',
      'pending': '#ffa500'
    }
    return colors[status] || '#666'
  }

  const getTypeIcon = (type) => {
    const icons = {
      'graphic': '🖼️',
      'video': '🎥',
      'post': '📝',
      'story': '📖',
      'task_update': '✏️',
      'approval': '✅',
      'message': '💬',
      'meeting_update': '📅'
    }
    return icons[type] || '📌'
  }

  const renderContent = () => {
    switch (activeTab) {
      case 'tasks':
        return (
          <div className="worklog-section">
            {displayTasks.length === 0 ? (
              <p style={{ color: 'var(--muted)', textAlign: 'center' }}>No tasks found for selected team</p>
            ) : (
              <div className="worklog-items">
                {displayTasks.map((task, idx) => (
                  <div key={idx} className="worklog-item">
                    <div className="worklog-icon" style={{ backgroundColor: getStatusColor(task.status) }}>
                      {task.type === 'approval' ? '✅' : '📋'}
                    </div>
                    <div className="worklog-content">
                      <div className="worklog-title">{task.title}</div>
                      <div className="worklog-meta">
                        {task.clientId && <span className="meta-tag">{task.clientId.name}</span>}
                        <span className="meta-tag" style={{ color: getStatusColor(task.status) }}>
                          {task.status}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      case 'activities':
        return (
          <div className="worklog-section">
            {displayActivities.length === 0 ? (
              <p style={{ color: 'var(--muted)', textAlign: 'center' }}>No activities found for selected team</p>
            ) : (
              <div className="worklog-items">
                {displayActivities.map((activity, idx) => (
                  <div key={idx} className="worklog-item">
                    <div className="worklog-icon">{getTypeIcon(activity.actionType)}</div>
                    <div className="worklog-content">
                      <div className="worklog-title">
                        {activity.actionType.replace(/_/g, ' ').toUpperCase()}
                      </div>
                      <div className="worklog-meta">
                        {activity.taskId && <span className="meta-tag">{activity.taskId.title}</span>}
                        <span className="meta-time">
                          {new Date(activity.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      case 'content':
        return (
          <div className="worklog-section">
            {displayContent.length === 0 ? (
              <p style={{ color: 'var(--muted)', textAlign: 'center' }}>No content found for selected team</p>
            ) : (
              <div className="worklog-items">
                {displayContent.map((item, idx) => (
                  <div key={idx} className="worklog-item">
                    <div className="worklog-icon">{getTypeIcon(item.type)}</div>
                    <div className="worklog-content">
                      <div className="worklog-title">{item.title || 'Untitled'}</div>
                      <div className="worklog-meta">
                        {item.clientId && <span className="meta-tag">{item.clientId.name}</span>}
                        <span className="meta-tag" style={{ color: getStatusColor(item.status) }}>
                          {item.type}
                        </span>
                      </div>
                      {item.scheduledDate && (
                        <div className="worklog-scheduled">
                          📅 {new Date(item.scheduledDate).toLocaleDateString()}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      case 'approvals':
        return (
          <div className="worklog-section">
            {displayApprovals.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', color: 'var(--muted)' }}>
                <p>✅ No pending approvals for this team</p>
                <p style={{ fontSize: 12 }}>
                  <a href="/approvals" style={{ color: 'var(--accent-2)', textDecoration: 'none' }}>
                    View all approvals →
                  </a>
                </p>
              </div>
            ) : (
              <div className="worklog-items">
                {displayApprovals.map((approval, idx) => (
                  <div key={idx} className="worklog-item approval-item">
                    <div className="worklog-icon" style={{ backgroundColor: '#ea4335', fontSize: '20px' }}>
                      ⏳
                    </div>
                    <div className="worklog-content">
                      <div className="worklog-title">{approval.title || approval.description}</div>
                      <div className="worklog-meta">
                        {approval.clientId && <span className="meta-tag">{approval.clientId.name}</span>}
                        <span className="meta-tag" style={{ color: '#ea4335' }}>
                          {approval.status || 'pending'}
                        </span>
                      </div>
                    </div>
                    <div style={{ marginLeft: '12px' }}>
                      <a 
                        href="/approvals" 
                        style={{
                          padding: '6px 10px',
                          background: '#ea4335',
                          color: 'white',
                          borderRadius: '4px',
                          textDecoration: 'none',
                          fontSize: '12px',
                          fontWeight: 500,
                          cursor: 'pointer',
                          display: 'inline-block',
                          transition: 'opacity 0.2s'
                        }}
                        onMouseOver={(e) => e.target.style.opacity = '0.8'}
                        onMouseOut={(e) => e.target.style.opacity = '1'}
                      >
                        Review
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      default:
        return (
          <div className="worklog-section">
            <div className="worklog-items">
              {/* Combined view */}
              {displayTasks.length > 0 && (
                <>
                  <div style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600, margin: '8px 0' }}>
                    TASKS ({displayTasks.length})
                  </div>
                  {displayTasks.slice(0, 3).map((task, idx) => (
                    <div key={`t-${idx}`} className="worklog-item">
                      <div className="worklog-icon" style={{ backgroundColor: getStatusColor(task.status) }}>
                        📋
                      </div>
                      <div className="worklog-content">
                        <div className="worklog-title">{task.title}</div>
                        <div className="worklog-meta">
                          {task.clientId && <span className="meta-tag">{task.clientId.name}</span>}
                        </div>
                      </div>
                    </div>
                  ))}
                </>
              )}

              {displayApprovals.length > 0 && (
                <>
                  <div style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600, margin: '12px 0 8px 0' }}>
                    ⏳ PENDING APPROVALS ({displayApprovals.length})
                  </div>
                  {displayApprovals.slice(0, 2).map((approval, idx) => (
                    <div key={`a-${idx}`} className="worklog-item approval-item">
                      <div className="worklog-icon" style={{ backgroundColor: '#ea4335', fontSize: '18px' }}>
                        ⏳
                      </div>
                      <div className="worklog-content">
                        <div className="worklog-title">{approval.title || approval.description}</div>
                        <div className="worklog-meta">
                          {approval.clientId && <span className="meta-tag">{approval.clientId.name}</span>}
                        </div>
                      </div>
                    </div>
                  ))}
                </>
              )}

              {displayContent.length > 0 && (
                <>
                  <div style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600, margin: '12px 0 8px 0' }}>
                    CONTENT ({displayContent.length})
                  </div>
                  {displayContent.slice(0, 3).map((item, idx) => (
                    <div key={`c-${idx}`} className="worklog-item">
                      <div className="worklog-icon">{getTypeIcon(item.type)}</div>
                      <div className="worklog-content">
                        <div className="worklog-title">{item.title || 'Untitled'}</div>
                        <div className="worklog-meta">
                          {item.clientId && <span className="meta-tag">{item.clientId.name}</span>}
                          <span className="meta-tag">{item.type}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </>
              )}

              {displayActivities.length > 0 && (
                <>
                  <div style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600, margin: '12px 0 8px 0' }}>
                    ACTIVITIES ({displayActivities.length})
                  </div>
                  {displayActivities.slice(0, 2).map((activity, idx) => (
                    <div key={`a-${idx}`} className="worklog-item">
                      <div className="worklog-icon">{getTypeIcon(activity.actionType)}</div>
                      <div className="worklog-content">
                        <div className="worklog-title">
                          {activity.actionType.replace(/_/g, ' ')}
                        </div>
                      </div>
                    </div>
                  ))}
                </>
              )}

              {displayTasks.length === 0 && displayApprovals.length === 0 && displayContent.length === 0 && displayActivities.length === 0 && (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--muted)', fontSize: '13px' }}>
                  No creative items found for the selected team today.
                </div>
              )}
            </div>
          </div>
        )
    }
  }

  return (
    <div className="today-worklog-card">
      <div className="worklog-header">
        <h3 style={{ margin: 0 }}>📅 Today's Work Log</h3>
        <div className="worklog-summary">
          <div className="summary-stat">
            <div className="stat-value">{displayTasks.length}</div>
            <div className="stat-label">Tasks</div>
          </div>
          <div className="summary-stat">
            <div className="stat-value">{displayContent.length}</div>
            <div className="stat-label">Content</div>
          </div>
          <div className="summary-stat">
            <div className="stat-value">{displayActivities.length}</div>
            <div className="stat-label">Activities</div>
          </div>
          <div className="summary-stat approval-stat">
            <div className="stat-value" style={{ color: '#ea4335' }}>{displayApprovals.length}</div>
            <div className="stat-label">Pending</div>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--muted)' }}>Team Allocation:</span>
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
          All Creative Work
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
          🎬 Video Team ({tasks.filter(isVideoItem).length + content.filter(isVideoItem).length})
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
          🎨 Graphic Team ({tasks.filter(isGraphicItem).length + content.filter(isGraphicItem).length})
        </button>
      </div>

      <div className="worklog-tabs">
        <button
          className={`tab-btn ${activeTab === 'all' ? 'active' : ''}`}
          onClick={() => setActiveTab('all')}
        >
          All
        </button>
        <button
          className={`tab-btn ${activeTab === 'tasks' ? 'active' : ''}`}
          onClick={() => setActiveTab('tasks')}
        >
          Tasks {displayTasks.length > 0 && `(${displayTasks.length})`}
        </button>
        <button
          className={`tab-btn ${activeTab === 'content' ? 'active' : ''}`}
          onClick={() => setActiveTab('content')}
        >
          Content {displayContent.length > 0 && `(${displayContent.length})`}
        </button>
        <button
          className={`tab-btn ${activeTab === 'activities' ? 'active' : ''}`}
          onClick={() => setActiveTab('activities')}
        >
          Activities {displayActivities.length > 0 && `(${displayActivities.length})`}
        </button>
        <button
          className={`tab-btn ${activeTab === 'approvals' ? 'active' : ''}`}
          onClick={() => setActiveTab('approvals')}
        >
          ✅ Approvals {displayApprovals.length > 0 && `(${displayApprovals.length})`}
        </button>
        <a href="/approvals" className="tab-link-btn" title="View all approvals">
          → All Approvals
        </a>
      </div>

      {renderContent()}
    </div>
  )
}
