import React, { useState } from 'react'
import {
  CheckCircle2,
  XCircle,
  Clock,
  Calendar,
  AlertTriangle,
  Eye,
  ExternalLink,
  Download,
  FileText,
  Image as ImageIcon,
  Film,
  RotateCcw,
  Check,
  X
} from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import TaskAttachmentsBar from './TaskAttachmentsBar'
import '../pages/approvals.css'

function formatDate(d) {
  if (!d) return ''
  try {
    const date = new Date(d)
    if (isNaN(date.getTime())) return ''
    return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
  } catch {
    return ''
  }
}

function getPriorityInfo(priority = 'medium') {
  const p = String(priority).toLowerCase()
  if (p === 'urgent') return { label: 'Urgent', class: 'priority-urgent', dot: '#ef4444' }
  if (p === 'high') return { label: 'High', class: 'priority-high', dot: '#f59e0b' }
  if (p === 'low') return { label: 'Low', class: 'priority-low', dot: '#64748b' }
  return { label: 'Medium', class: 'priority-medium', dot: '#0284c7' }
}

export default function ApprovalCard({ task, onUpdated }) {
  const [lightboxMedia, setLightboxMedia] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)

  const current = auth.getUser()
  const roles = current?.roles || (current?.role ? [current.role] : [])
  const isTaskCreator = Boolean(current?.id && task?.created_by && Number(current.id) === Number(task.created_by))
  const isAdmin =
    isTaskCreator ||
    roles.some(
      r =>
        typeof r === 'string' &&
        ['admin', 'superadmin', 'founder', 'operations', 'department_head', 'dept_manager'].includes(r.toLowerCase())
    )

  const status = String(task.status || '').toLowerCase()
  const isApproved = status === 'approved'
  const isRejected = status === 'rejected'
  const isPending = !isApproved && !isRejected

  // Extract latest rejection reason if available
  const latestRejection = Array.isArray(task.history)
    ? task.history.filter(h => h.status === 'rejected').pop()
    : null
  const rejectionReason = latestRejection?.reason || task.completionRemark || ''

  async function doApprove() {
    setActionLoading(true)
    try {
      const res = await authFetch('/api/tasks/' + task._id + '/approve', { method: 'POST' })
      if (!res.ok) {
        const text = await res.text()
        throw new Error(text || 'Approve failed')
      }
      onUpdated && onUpdated()
    } catch (e) {
      alert(e.message || 'Error approving deliverable')
    } finally {
      setActionLoading(false)
    }
  }

  async function doReject() {
    const reason = prompt('Please enter revision notes or reason for changes (optional):')
    if (reason === null) return // User cancelled prompt

    setActionLoading(true)
    try {
      const res = await authFetch('/api/tasks/' + task._id + '/reject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason || 'Revision requested' })
      })
      if (!res.ok) {
        const text = await res.text()
        throw new Error(text || 'Reject failed')
      }
      onUpdated && onUpdated()
    } catch (e) {
      alert(e.message || 'Error submitting rejection')
    } finally {
      setActionLoading(false)
    }
  }

  // Admin capability to re-open or reset approval status
  async function doReopen() {
    if (!window.confirm('Reset this approval back to Pending Review?')) return
    setActionLoading(true)
    try {
      const res = await authFetch('/api/tasks/' + task._id, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'new' })
      })
      if (!res.ok) throw new Error('Status reset failed')
      onUpdated && onUpdated()
    } catch (e) {
      alert(e.message || 'Error updating status')
    } finally {
      setActionLoading(false)
    }
  }

  const attachments = task.attachments || []
  const hasMedia = attachments.length > 0
  const createdDate = formatDate(task.createdAt)
  const dueDate = formatDate(task.dueDate)
  const priorityInfo = getPriorityInfo(task.priority)

  const cardTitle = task.description || task.title || 'Deliverable Approval Request'
  const hasSeparateNotes = task.title && task.description && task.title !== task.description

  function renderDeliverableThumb(a, idx) {
    const url = String(a.url || '').trim()
    if (!url) return null
    if (a.driveFileId || a.mimetype === 'link/drive' || /drive\.google\.com/i.test(url)) {
      return null
    }
    const lower = url.toLowerCase()
    const isImage = lower.match(/\.(png|jpe?g|gif|webp|svg)(\?|$)/)
    const isVideo = lower.match(/\.(mp4|webm|ogg)(\?|$)/)
    const filename = a.filename || `Deliverable_${idx + 1}`

    if (isImage) {
      return (
        <div
          key={idx}
          className="approval-media-card"
          onClick={() => setLightboxMedia({ url, filename, type: 'image' })}
          title="Click to preview full size"
        >
          <div className="approval-media-thumb-wrap">
            <img
              src={url}
              alt={filename}
              className="approval-media"
              onError={e => {
                e.target.src =
                  'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="100"%3E%3Crect fill="%23e2e8f0" width="100" height="100"/%3E%3Ctext x="50" y="50" text-anchor="middle" dy=".3em" fill="%2364748b" font-size="11"%3EImage Error%3C/text%3E%3C/svg%3E'
              }}
            />
            <div className="approval-media-overlay">
              <Eye size={16} />
              <span>Preview</span>
            </div>
          </div>
          <div className="approval-filename" title={filename}>{filename}</div>
        </div>
      )
    }

    if (isVideo) {
      return (
        <div key={idx} className="approval-media-card">
          <div className="approval-media-thumb-wrap">
            <video src={url} controls className="approval-media" preload="metadata" />
          </div>
          <div className="approval-filename" title={filename}>{filename}</div>
        </div>
      )
    }

    return (
      <div key={idx} className="approval-media-card">
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="approval-file-link"
          title="Open document"
        >
          <FileText size={24} />
          <span>{filename}</span>
        </a>
      </div>
    )
  }

  return (
    <>
      <div className="approval-card">
        {/* 1. Card Top: Title on left, Status Badge on right (Zero Overlap Guaranteed) */}
        <div className="approval-card-top">
          <h4 className="approval-card-title">{cardTitle}</h4>
          <span className={`approval-status-badge ${status}`}>
            {isApproved && <CheckCircle2 size={13} strokeWidth={2.5} />}
            {isRejected && <XCircle size={13} strokeWidth={2.5} />}
            {isPending && <Clock size={13} strokeWidth={2.5} />}
            <span>
              {isApproved
                ? 'Approved'
                : isRejected
                ? 'Rejected'
                : status === 'completed'
                ? 'Pending Checkup'
                : 'Pending Review'}
            </span>
          </span>
        </div>

        {/* 2. Metadata Ribbon: Priority, Due Date, Created Date */}
        <div className="approval-metadata-row">
          <span className={`approval-meta-chip ${priorityInfo.class}`}>
            <span className="priority-dot" style={{ backgroundColor: priorityInfo.dot }} />
            <span>Priority: {priorityInfo.label}</span>
          </span>

          {dueDate && (
            <span className="approval-meta-chip">
              <Calendar size={12} color="var(--accent)" />
              <span>Due: {dueDate}</span>
            </span>
          )}

          {createdDate && (
            <span className="approval-meta-chip">
              <Clock size={12} color="var(--muted)" />
              <span>Created: {createdDate}</span>
            </span>
          )}
        </div>

        {/* 3. Optional Separate Description or Notes */}
        {hasSeparateNotes && (
          <div className="approval-notes-box">
            {task.description}
          </div>
        )}

        {/* 4. Deliverables Media Section */}
        {hasMedia && (
          <div className="approval-media-section">
            <div className="media-section-head">
              <span className="media-label">
                <ImageIcon size={13} color="var(--accent)" />
                <span>Deliverables ({attachments.length})</span>
              </span>
            </div>
            <div className="approval-media-grid">
              {attachments.map((a, idx) => renderDeliverableThumb(a, idx))}
            </div>
            <div style={{ marginTop: 10 }}>
              <TaskAttachmentsBar attachments={attachments} />
            </div>
          </div>
        )}

        {/* 5. Clean Context-Aware Action Row */}
        <div className="approval-actions">
          {isApproved ? (
            <div className="approval-decision-banner approved">
              <div className="approval-decision-left">
                <CheckCircle2 size={16} strokeWidth={2.5} />
                <span>Deliverable Approved & Published</span>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  className="btn-reevaluate-ghost"
                  onClick={doReopen}
                  disabled={actionLoading}
                  title="Re-open approval for review"
                >
                  <RotateCcw size={11} style={{ marginRight: 4 }} />
                  Re-evaluate
                </button>
              )}
            </div>
          ) : isRejected ? (
            <div className="approval-decision-banner rejected">
              <div className="approval-decision-left">
                <XCircle size={16} strokeWidth={2.5} />
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span>Changes Requested</span>
                  {rejectionReason && (
                    <span className="approval-decision-note" title={rejectionReason}>
                      "{rejectionReason}"
                    </span>
                  )}
                </div>
              </div>
              {isAdmin && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn-reevaluate-ghost"
                    onClick={doReopen}
                    disabled={actionLoading}
                    title="Re-open for review"
                  >
                    Re-open
                  </button>
                  <button
                    type="button"
                    className="btn-reevaluate-ghost"
                    onClick={doApprove}
                    disabled={actionLoading}
                    style={{ borderColor: 'var(--success)', color: 'var(--success)' }}
                    title="Approve deliverable now"
                  >
                    Approve
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <button
                type="button"
                className="btn-reject-action"
                onClick={doReject}
                disabled={actionLoading}
                title="Request changes or reject this approval"
              >
                <X size={15} strokeWidth={2.2} />
                <span>Reject</span>
              </button>
              <button
                type="button"
                className="btn-approve-action"
                onClick={doApprove}
                disabled={actionLoading}
                title="Sign off and approve this deliverable"
              >
                <Check size={15} strokeWidth={2.5} />
                <span>Approve</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 6. Lightbox Preview Modal for Deliverable Assets */}
      {lightboxMedia && (
        <div
          className="approval-lightbox-backdrop"
          onClick={() => setLightboxMedia(null)}
        >
          <div
            className="approval-lightbox-content"
            onClick={e => e.stopPropagation()}
          >
            <div className="approval-lightbox-header">
              <span className="approval-lightbox-filename">{lightboxMedia.filename}</span>
              <button
                type="button"
                className="btn-dash-action"
                onClick={() => setLightboxMedia(null)}
                style={{ padding: '4px 8px' }}
              >
                <X size={16} />
              </button>
            </div>
            <div className="approval-lightbox-body">
              {lightboxMedia.type === 'image' && (
                <img src={lightboxMedia.url} alt={lightboxMedia.filename} />
              )}
            </div>
            <div className="approval-lightbox-footer">
              <a
                href={lightboxMedia.url}
                target="_blank"
                rel="noreferrer"
                className="btn-dash-action"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <ExternalLink size={14} />
                <span>Open in New Tab</span>
              </a>
              <button
                type="button"
                className="btn-dash-primary"
                onClick={() => setLightboxMedia(null)}
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
