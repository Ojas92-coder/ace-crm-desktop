import React, { useState, useRef } from 'react'
import './dashboard.css'

function formatDate(value) {
  if (!value) return 'No date'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return 'No date'
  return parsed.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
}

function labelForKind(kind) {
  const labels = {
    overdue: 'Overdue',
    due_today: 'Due today',
    priority: 'Priority',
    pending_approval: 'Approval pending',
    unassigned: 'Unassigned',
    assigned: 'Assigned',
    completed: 'Completed'
  }
  return labels[kind] || 'Alert'
}

export default function JobNotifications({ data, title = 'Job Notifications', showUsers = false, scrollable = true }) {
  const alerts = Array.isArray(data?.alerts) ? data.alerts : []
  const byUser = Array.isArray(data?.byUser) ? data.byUser : []
  const summary = data?.summary || { total: 0, critical: 0, warning: 0, success: 0, info: 0 }

  const [isScrollable, setIsScrollable] = useState(scrollable)
  const listRef = useRef(null)

  const scrollToTop = () => {
    if (listRef.current) {
      listRef.current.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const displayedAlerts = isScrollable ? alerts : alerts.slice(0, 12)

  return (
    <section className="job-notifications-panel">
      <div className="job-notifications-head">
        <div>
          <h3>{title}</h3>
          <p>Live alerts for pending jobs, overdue work, due-today items, approvals, and unassigned work.</p>

          <div className="daily-log-controls" style={{ marginTop: '8px' }}>
            <button
              type="button"
              className={`scroll-toggle-btn ${isScrollable ? 'is-active' : ''}`}
              onClick={() => setIsScrollable(!isScrollable)}
              title={isScrollable ? 'Switch to fixed height view' : 'Switch to scrollable view'}
            >
              {isScrollable ? '📜 Scroll View On' : '📄 Compact View'}
            </button>
            {isScrollable && alerts.length > 4 && (
              <button
                type="button"
                className="scroll-top-btn"
                onClick={scrollToTop}
                title="Scroll to top of notifications"
              >
                ⬆ Top
              </button>
            )}
          </div>
        </div>
        <div className="job-notification-counts">
          <span className="critical">{summary.critical || 0} critical</span>
          <span className="warning">{summary.warning || 0} warning</span>
          {summary.success > 0 && <span className="success">{summary.success} completed</span>}
          <strong>{summary.total || 0} total</strong>
        </div>
      </div>

      {showUsers && byUser.length > 0 && (
        <div className="notification-user-strip">
          {byUser.map(user => (
            <div key={user.userId} className="notification-user-card">
              <strong>{user.name}</strong>
              <span>{user.total} alerts</span>
              {user.critical > 0 && <small>{user.critical} critical</small>}
            </div>
          ))}
        </div>
      )}

      {displayedAlerts.length > 0 ? (
        <div
          ref={listRef}
          className={`job-notification-list ${isScrollable ? 'is-scrollable' : ''}`}
        >
          {displayedAlerts.map(alert => (
            <div key={alert.id} className={`job-notification-item ${alert.severity}`}>
              <div className="job-notification-main">
                <div className="job-notification-top">
                  <span>{labelForKind(alert.kind)}</span>
                  <strong>{alert.title}</strong>
                </div>
                <p>{alert.message}</p>
                <div className="job-notification-meta">
                  <span>{alert.client?.name || 'No client'}</span>
                  <span>{alert.owner?.name || 'Unassigned'}</span>
                  <span>{formatDate(alert.dueDate)}</span>
                </div>
              </div>
              <div className="job-notification-type">{alert.jobType}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="job-notification-empty">No active job alerts right now.</div>
      )}
    </section>
  )
}
