import React from 'react'
import { Calendar, Clock, AlertCircle, CheckCircle2 } from 'lucide-react'
import './dashboard.css'

export default function UpcomingDeadlines({ items = [] }) {
  const getPriorityBadge = (priority) => {
    const p = (priority || 'medium').toLowerCase()
    switch (p) {
      case 'urgent':
        return { label: 'URGENT', bg: 'rgba(239, 68, 68, 0.12)', color: '#ef4444', border: 'rgba(239, 68, 68, 0.3)' }
      case 'high':
        return { label: 'HIGH', bg: 'rgba(249, 115, 22, 0.12)', color: '#f97316', border: 'rgba(249, 115, 22, 0.3)' }
      case 'medium':
        return { label: 'MED', bg: 'rgba(234, 179, 8, 0.12)', color: '#eab308', border: 'rgba(234, 179, 8, 0.3)' }
      case 'low':
        return { label: 'LOW', bg: 'rgba(34, 197, 94, 0.12)', color: '#22c55e', border: 'rgba(34, 197, 94, 0.3)' }
      default:
        return { label: 'NORMAL', bg: 'var(--bg-subtle)', color: 'var(--muted)', border: 'var(--border)' }
    }
  }

  return (
    <div className="deadlines-card-body">
      {items.length > 0 ? (
        <div className="deadlines-list-v2">
          {items.map((it, i) => {
            const taskTitle = it.title || it.description || 'Deliverable'
            const assignee = it.assigneeId?.username || it.assigneeId?.fullName || 'Unassigned'
            const clientName = it.clientId?.name || ''
            const dateStr = it.dueDate
              ? new Date(it.dueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
              : 'No date'
            const pBadge = getPriorityBadge(it.priority)

            const isPastDue = it.dueDate && new Date(it.dueDate).getTime() < new Date().setHours(0, 0, 0, 0)

            return (
              <div key={i} className={`deadline-item-v2 ${isPastDue ? 'past-due' : ''}`}>
                <div className="deadline-item-left">
                  <div className="deadline-badge-row">
                    <span
                      className="priority-pill"
                      style={{
                        backgroundColor: pBadge.bg,
                        color: pBadge.color,
                        borderColor: pBadge.border
                      }}
                    >
                      {pBadge.label}
                    </span>
                    {clientName && <span className="client-pill">{clientName}</span>}
                  </div>
                  <div className="deadline-title-text" title={taskTitle}>
                    {taskTitle}
                  </div>
                  <div className="deadline-assignee">
                    <span>Assignee: <strong>{assignee}</strong></span>
                  </div>
                </div>

                <div className="deadline-item-right">
                  <div className={`date-chip ${isPastDue ? 'date-overdue' : ''}`}>
                    <Calendar size={12} strokeWidth={2.2} />
                    <span>{dateStr}</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="empty-deadlines-v2">
          <CheckCircle2 size={28} className="empty-check-icon" />
          <p>All deadlines cleared! No pending deliverables due soon.</p>
        </div>
      )}
    </div>
  )
}
