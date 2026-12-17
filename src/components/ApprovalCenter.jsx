import React, { useState } from 'react'
import { authFetch } from '../utils/api'

export default function ApprovalCenter({ approvals = [], onStatusChange }) {
  const [updating, setUpdating] = useState(null)

  const handleApprove = async (taskId) => {
    setUpdating(taskId)
    try {
      const res = await authFetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'approved' }),
      })
      if (res.ok && onStatusChange) {
        onStatusChange()
      }
    } catch (e) {
      console.error('Failed to approve:', e)
    } finally {
      setUpdating(null)
    }
  }

  const handleReject = async (taskId) => {
    if (!window.confirm('Are you sure you want to reject this approval?')) return
    setUpdating(taskId)
    try {
      const res = await authFetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'rejected' }),
      })
      if (res.ok && onStatusChange) {
        onStatusChange()
      }
    } catch (e) {
      console.error('Failed to reject:', e)
    } finally {
      setUpdating(null)
    }
  }

  return (
    <div className="approval-center">
      <div className="section-header">
        <h3>Approval Center</h3>
        <span className="count">{approvals.length} pending</span>
      </div>

      {approvals && approvals.length > 0 ? (
        <div className="approvals-list">
          {approvals.map(task => (
            <div key={task._id} className="approval-item">
              <div className="approval-icon">⚡</div>
              <div className="approval-content">
                <h4>{task.title}</h4>
                {task.description && <p>{task.description}</p>}
                <div className="approval-meta">
                  <span>Status: {task.status}</span>
                  {task.dueDate && (
                    <span>Due: {new Date(task.dueDate).toLocaleDateString()}</span>
                  )}
                </div>
              </div>
              <div className="approval-actions">
                <button
                  onClick={() => handleApprove(task._id)}
                  disabled={updating === task._id}
                  className="btn-approve"
                >
                  {updating === task._id ? '...' : 'Approve'}
                </button>
                <button
                  onClick={() => handleReject(task._id)}
                  disabled={updating === task._id}
                  className="btn-reject"
                >
                  {updating === task._id ? '...' : 'Reject'}
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="empty-state">No pending approvals</p>
      )}
    </div>
  )
}
