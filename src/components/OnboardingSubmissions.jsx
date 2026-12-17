import React, { useContext, useState } from 'react'
import { AuthContext } from '../context/AuthProvider'
import { authFetch } from '../utils/api'
import './onboarding-submissions.css'

export default function OnboardingSubmissions({ submissions = [], onActionComplete }){
  const { user } = useContext(AuthContext)
  const [expandedId, setExpandedId] = useState(null)
  const [actioningId, setActioningId] = useState(null)
  const [rejectionNotes, setRejectionNotes] = useState({})

  const isSuperAdmin = user?.roles?.some(r => ['superadmin', 'admin'].includes(r))

  const getStatusColor = (status) => {
    switch(status){
      case 'approved': return '#22c55e'
      case 'rejected': return '#ef4444'
      case 'pending': return '#f59e0b'
      default: return '#6b7280'
    }
  }

  const getStatusLabel = (status) => {
    return status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Unknown'
  }

  const formatDate = (date) => {
    if(!date) return ''
    return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })
  }

  async function handleApprove(sub) {
    setActioningId(sub._id)
    try {
      const res = await authFetch(`/api/onboarding/${sub.onboardingId}/steps/${sub.stepIndex}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      })
      if (!res.ok) throw new Error('Approval failed')
      alert('Submission approved!')
      onActionComplete && onActionComplete()
    } catch (err) {
      alert(err.message || 'Error approving submission')
    } finally {
      setActioningId(null)
    }
  }

  async function handleReject(sub) {
    if (!rejectionNotes[sub._id]) {
      alert('Please enter rejection notes')
      return
    }
    setActioningId(sub._id)
    try {
      const res = await authFetch(`/api/onboarding/${sub.onboardingId}/steps/${sub.stepIndex}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rejectionNotes: rejectionNotes[sub._id] })
      })
      if (!res.ok) throw new Error('Rejection failed')
      alert('Submission rejected!')
      setRejectionNotes(prev => ({ ...prev, [sub._id]: '' }))
      onActionComplete && onActionComplete()
    } catch (err) {
      alert(err.message || 'Error rejecting submission')
    } finally {
      setActioningId(null)
    }
  }

  if (!submissions || submissions.length === 0) {
    return (
      <div className="onboarding-tracker">
        <h4>Onboarding Submissions</h4>
        <p style={{ color: 'var(--muted)', textAlign: 'center', padding: '20px' }}>No submissions yet</p>
      </div>
    )
  }

  return (
    <div className="onboarding-tracker">
      <h4>Onboarding Submissions Tracker</h4>
      <div className="submissions-grid">
        {submissions.map((sub) => (
          <div key={sub._id} className="submission-card">
            <div className="submission-header">
              <div>
                <div className="client-name">{sub.clientName}</div>
                <div className="step-title">{sub.stepTitle}</div>
                {sub.projectName && <div className="project-name">{sub.projectName}</div>}
              </div>
              <div
                className="status-badge"
                style={{ backgroundColor: getStatusColor(sub.approvalStatus) }}
                title={getStatusLabel(sub.approvalStatus)}
              >
                {getStatusLabel(sub.approvalStatus)}
              </div>
            </div>

            <div className="submission-details">
              {sub.submittedAt && (
                <div className="detail-row">
                  <span className="label">Submitted:</span>
                  <span className="value">{formatDate(sub.submittedAt)}</span>
                </div>
              )}
              {sub.approvalStatus === 'approved' && sub.approvedAt && (
                <div className="detail-row approved">
                  <span className="label">✓ Approved:</span>
                  <span className="value">{formatDate(sub.approvedAt)}</span>
                </div>
              )}
              {sub.approvalStatus === 'rejected' && sub.approvedAt && (
                <div className="detail-row rejected">
                  <span className="label">✗ Rejected:</span>
                  <span className="value">{formatDate(sub.approvedAt)}</span>
                </div>
              )}
              {sub.approvalStatus === 'pending' && (
                <div className="detail-row pending">
                  <span className="label" style={{ color: '#f59e0b' }}>⏳ Awaiting Approval</span>
                </div>
              )}
            </div>

            {sub.attachments && sub.attachments.length > 0 && (
              <div className="attachments-preview">
                <span className="attachments-count">📎 {sub.attachments.length} file(s)</span>
              </div>
            )}

            {/* Admin approval actions */}
            {isSuperAdmin && sub.approvalStatus === 'pending' && (
              <div className="action-section">
                <button
                  className="btn-approve"
                  onClick={() => handleApprove(sub)}
                  disabled={actioningId === sub._id}
                >
                  {actioningId === sub._id ? 'Approving...' : '✓ Approve'}
                </button>
                {expandedId === sub._id ? (
                  <div className="reject-form">
                    <textarea
                      placeholder="Rejection notes..."
                      value={rejectionNotes[sub._id] || ''}
                      onChange={(e) => setRejectionNotes(prev => ({ ...prev, [sub._id]: e.target.value }))}
                      rows="2"
                    />
                    <button
                      className="btn-reject"
                      onClick={() => handleReject(sub)}
                      disabled={actioningId === sub._id}
                    >
                      {actioningId === sub._id ? 'Rejecting...' : '✗ Reject'}
                    </button>
                    <button
                      className="btn-cancel"
                      onClick={() => setExpandedId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    className="btn-reject"
                    onClick={() => setExpandedId(sub._id)}
                  >
                    ✗ Reject
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
