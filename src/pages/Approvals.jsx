import React, { useEffect, useMemo, useState } from 'react'
import { RefreshCw, Film, Image as ImageIcon } from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import TaskAttachmentsBar from '../components/TaskAttachmentsBar'
import './creative-approvals.css'

const VIEW_ROLES = [
  { id: 'all', label: 'All stages', stage: 'all' },
  { id: 'anuj', label: 'Anuj · Video mgr', stage: 'step_1_dept_manager' },
  { id: 'shivam', label: 'Shivam · Graphics mgr', stage: 'step_1_dept_manager' },
  { id: 'deepanshi', label: 'Deepanshi · SM assistant', stage: 'step_2_sm_assistant' },
  { id: 'pritam', label: 'Pritam', stage: 'step_3_final_check' },
  { id: 'twinkle', label: 'Twinkle', stage: 'all' },
]

function formatRelativeOrTime(value) {
  if (!value) return 'recently'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return 'recently'
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000)
  if (diffMin < 1) return 'just now'
  if (diffMin < 60) return `${diffMin} min ago`
  if (diffMin < 24 * 60) {
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  }
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' })
}

function getStageMeta(stage) {
  if (stage === 'step_1_dept_manager') {
    return { idx: 0, label: 'Step 1 · Manager review', badgeCls: 'st-1' }
  }
  if (stage === 'step_2_sm_assistant') {
    return { idx: 1, label: 'Step 2 · SM assistant review', badgeCls: 'st-2' }
  }
  if (stage === 'step_3_final_check') {
    return { idx: 2, label: 'Step 3 · Final check', badgeCls: 'st-3' }
  }
  if (stage === 'client_approval' || stage === 'approved') {
    return {
      idx: 3,
      label: stage === 'approved' ? 'Client approved' : 'With client',
      badgeCls: 'st-4',
    }
  }
  return { idx: -1, label: 'Returned · Changes needed', badgeCls: 'st-5' }
}

export default function Approvals({ collapsed }) {
  const currentUser = auth.getUser()
  const [approvals, setApprovals] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [stageFilter, setStageFilter] = useState('all')
  const [viewAs, setViewAs] = useState('all')
  const [noteDrafts, setNoteDrafts] = useState({})
  const [busyId, setBusyId] = useState(null)
  const [previewItem, setPreviewItem] = useState(null)

  async function loadApprovals(silent = false) {
    if (!silent) setLoading(true)
    try {
      const res = await authFetch('/api/approvals')
      if (!res.ok) throw new Error('Failed to load creative approvals')
      const data = await res.json()
      const list = Array.isArray(data?.approvals)
        ? data.approvals
        : Array.isArray(data)
        ? data
        : []
      setApprovals(list)
    } catch (err) {
      console.error('Approvals load error:', err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadApprovals()
    const timer = setInterval(() => loadApprovals(true), 15000)
    return () => clearInterval(timer)
  }, [])

  const counts = useMemo(() => {
    const map = {
      step_1_dept_manager: 0,
      step_2_sm_assistant: 0,
      step_3_final_check: 0,
      client_approval: 0,
      returned: 0,
    }
    for (const a of approvals) {
      const st = a.current_stage || 'step_1_dept_manager'
      if (st === 'approved') continue
      if (st === 'rejected' || st === 'returned') {
        map.returned += 1
      } else if (map[st] !== undefined) {
        map[st] += 1
      }
    }
    return map
  }, [approvals])

  const filteredApprovals = useMemo(() => {
    return approvals.filter((a) => {
      const st = a.current_stage || 'step_1_dept_manager'
      if (st === 'approved' && stageFilter !== 'client_approval') return false
      if (stageFilter === 'returned') {
        if (st !== 'returned' && st !== 'rejected') return false
      } else if (stageFilter !== 'all' && st !== stageFilter) {
        return false
      }
      if (viewAs === 'anuj' && !String(a.department_name || '').toLowerCase().includes('video')) {
        return false
      }
      if (viewAs === 'shivam' && !String(a.department_name || '').toLowerCase().includes('graphic')) {
        return false
      }
      return true
    })
  }, [approvals, stageFilter, viewAs])

  async function handleApprove(item) {
    setBusyId(item.id)
    try {
      const note = (noteDrafts[item.id] || '').trim()
      const res = await authFetch(`/api/approvals/${item.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comment: note || 'Approved & advanced' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Could not approve stage')
      }
      setNoteDrafts((prev) => ({ ...prev, [item.id]: '' }))
      await loadApprovals(true)
      window.dispatchEvent(new Event('ace-mywork-updated'))
      window.dispatchEvent(new Event('ace-donetoday-updated'))
    } catch (err) {
      alert(err.message || 'Approve failed')
    } finally {
      setBusyId(null)
    }
  }

  async function handleReject(item) {
    const note = (noteDrafts[item.id] || '').trim()
    if (!note) {
      alert('Please enter a note explaining the required changes or rejection reason.')
      return
    }
    setBusyId(item.id)
    try {
      const res = await authFetch(`/api/approvals/${item.id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comment: note }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Could not reject stage')
      }
      setNoteDrafts((prev) => ({ ...prev, [item.id]: '' }))
      await loadApprovals(true)
      window.dispatchEvent(new Event('ace-mywork-updated'))
    } catch (err) {
      alert(err.message || 'Reject failed')
    } finally {
      setBusyId(null)
    }
  }

  function buildBriefAttachments(item) {
    if (Array.isArray(item.attachments_json)) return item.attachments_json
    try {
      return item.attachments_json ? JSON.parse(item.attachments_json) : []
    } catch {
      return []
    }
  }

  function buildUploadedVersions(item) {
    if (Array.isArray(item.uploads) && item.uploads.length > 0) {
      return item.uploads.map((up, idx) => ({
        id: up.id,
        verNum: item.uploads.length - idx,
        isLatest: idx === 0,
        attachment: {
          url: up.drive_url,
          playUrl: up.drive_file_id
            ? `https://drive.google.com/uc?export=view&id=${up.drive_file_id}`
            : up.drive_url,
          driveFileId: up.drive_file_id,
          filename: up.file_name || 'Deliverable',
          originalName: up.file_name || 'Deliverable',
          size: up.file_size_bytes || 0,
          mimetype: 'link/drive',
        },
      }))
    }
    if (item.latest_drive_url) {
      return [
        {
          id: 'latest',
          verNum: 1,
          isLatest: true,
          attachment: {
            url: item.latest_drive_url,
            playUrl: item.latest_drive_file_id
              ? `https://drive.google.com/uc?export=view&id=${item.latest_drive_file_id}`
              : item.latest_drive_url,
            driveFileId: item.latest_drive_file_id,
            filename: item.latest_file_name || 'Deliverable',
            originalName: item.latest_file_name || 'Deliverable',
            size: item.latest_file_size || 0,
            mimetype: 'link/drive',
          },
        },
      ]
    }
    return []
  }

  const activeTotal =
    counts.step_1_dept_manager +
    counts.step_2_sm_assistant +
    counts.step_3_final_check +
    counts.client_approval +
    counts.returned

  return (
    <div className={`ca-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* Header */}
      <header className="ca-header">
        <div>
          <h1>Creative approvals</h1>
          <p className="ca-subtitle">
            Every creative passes three internal checks before it reaches the client
          </p>
        </div>
        <button
          type="button"
          className="ca-role-pill"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          onClick={() => {
            setRefreshing(true)
            loadApprovals(true)
          }}
          disabled={refreshing}
        >
          <RefreshCw size={13} className={refreshing ? 'spin-icon' : ''} />
          <span>Refresh</span>
        </button>
      </header>

      {/* Viewing as row */}
      <div className="ca-viewing-row">
        <span className="ca-viewing-label">Viewing as</span>
        {VIEW_ROLES.map((r) => (
          <button
            key={r.id}
            type="button"
            className={`ca-role-pill ${viewAs === r.id ? 'is-active' : ''}`}
            onClick={() => {
              setViewAs(r.id)
              setStageFilter(r.stage)
            }}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* 5-Step Pipeline Summary Box */}
      <section className="ca-pipeline-box">
        <div className="ca-step-grid">
          <button
            type="button"
            className="ca-step-card st-1"
            onClick={() => setStageFilter('step_1_dept_manager')}
          >
            <div className="ca-step-eyebrow">STEP 1</div>
            <div className="ca-step-title">Department manager</div>
            <div className="ca-step-desc">Anuj (Video) · Shivam (Graphics)</div>
            <div className="ca-step-count">{counts.step_1_dept_manager}</div>
          </button>

          <button
            type="button"
            className="ca-step-card st-2"
            onClick={() => setStageFilter('step_2_sm_assistant')}
          >
            <div className="ca-step-eyebrow">STEP 2</div>
            <div className="ca-step-title">Social media assistant</div>
            <div className="ca-step-desc">Deepanshi</div>
            <div className="ca-step-count">{counts.step_2_sm_assistant}</div>
          </button>

          <button
            type="button"
            className="ca-step-card st-3"
            onClick={() => setStageFilter('step_3_final_check')}
          >
            <div className="ca-step-eyebrow">STEP 3</div>
            <div className="ca-step-title">Final check</div>
            <div className="ca-step-desc">Pritam sends · Pritam and Twinkle can reject</div>
            <div className="ca-step-count">{counts.step_3_final_check}</div>
          </button>

          <button
            type="button"
            className="ca-step-card st-4"
            onClick={() => setStageFilter('client_approval')}
          >
            <div className="ca-step-eyebrow">CLIENT</div>
            <div className="ca-step-title">Client approval</div>
            <div className="ca-step-desc">In the client portal + WhatsApp link</div>
            <div className="ca-step-count">{counts.client_approval}</div>
          </button>

          <button
            type="button"
            className="ca-step-card st-5"
            onClick={() => setStageFilter('returned')}
          >
            <div className="ca-step-eyebrow">RETURNED</div>
            <div className="ca-step-title">Changes or rejected</div>
            <div className="ca-step-desc">Back with the employee</div>
            <div className="ca-step-count">{counts.returned}</div>
          </button>
        </div>

        <div className="ca-rules-row">
          <span className="ca-rule-chip purple">Only Pritam can send a creative to the client</span>
          <span className="ca-rule-chip red">Pritam and Twinkle can reject a creative at any stage</span>
          <span className="ca-rule-chip gray">
            Changes or rejection → back to the employee, review restarts at step 1
          </span>
        </div>
      </section>

      {/* Filter Tabs */}
      <div className="ca-filter-row">
        {[
          { key: 'all', label: `All (${activeTotal})` },
          { key: 'step_1_dept_manager', label: `Manager review · ${counts.step_1_dept_manager}` },
          { key: 'step_2_sm_assistant', label: `SM assistant review · ${counts.step_2_sm_assistant}` },
          { key: 'step_3_final_check', label: `Final check · ${counts.step_3_final_check}` },
          { key: 'client_approval', label: `With client · ${counts.client_approval}` },
          { key: 'returned', label: `Returned · ${counts.returned}` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`ca-filter-pill ${stageFilter === tab.key ? 'is-active' : ''}`}
            onClick={() => setStageFilter(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main 2-Column Workspace */}
      <div className="ca-workspace">
        <div className="ca-list">
          {loading ? (
            <div className="ca-card" style={{ justifyContent: 'center', padding: 36 }}>
              <span style={{ color: 'var(--muted)' }}>Loading creative approvals...</span>
            </div>
          ) : filteredApprovals.length === 0 ? (
            <div className="ca-card" style={{ justifyContent: 'center', padding: 36 }}>
              <span style={{ color: 'var(--muted)' }}>
                No creative deliverables in this stage right now. Employees can submit work from My work.
              </span>
            </div>
          ) : (
            filteredApprovals.map((item) => {
              const stMeta = getStageMeta(item.current_stage)
              const isVideo =
                String(item.task_type || '').toLowerCase().includes('video') ||
                String(item.department_name || '').toLowerCase().includes('video') ||
                String(item.latest_file_name || '').toLowerCase().endsWith('.mp4')
              const typeLabel = isVideo ? 'Video' : 'Graphics'
              const briefAtts = buildBriefAttachments(item)
              const uploadedVersions = buildUploadedVersions(item)
              const versionNum = Math.max(uploadedVersions.length, Number(item.rejection_count || 0) + 1)
              const isPreviewOpen = previewItem === item.id

              const isReturned = item.current_stage === 'returned' || item.current_stage === 'rejected'

              return (
                <article
                  key={item.id}
                  className={`ca-card ${isReturned ? 'is-returned' : ''}`}
                >
                  <button
                    type="button"
                    className={`ca-thumb ${isVideo ? 'video' : 'graphics'}`}
                    onClick={() => setPreviewItem(isPreviewOpen ? null : item.id)}
                    title="Click to play / view file"
                  >
                    {isVideo ? <Film size={20} style={{ marginBottom: 8 }} /> : <ImageIcon size={20} style={{ marginBottom: 8 }} />}
                    <span>{isVideo ? '9:16 reel' : 'Post / asset'}</span>
                  </button>

                  <div className="ca-card-body">
                    <div className="ca-card-top">
                      <div className="ca-card-meta">
                        <span className={`ca-type-badge ${isVideo ? 'video' : 'graphics'}`}>
                          {typeLabel}
                        </span>
                        <span>
                          {item.client_name || 'Internal'} · v{versionNum} · by{' '}
                          {item.assignee_name || 'Team'}
                        </span>
                      </div>
                      <span className={`ca-stage-badge ${stMeta.badgeCls}`}>{stMeta.label}</span>
                    </div>

                    <h3 className="ca-card-title">{item.task_title}</h3>

                    {/* 4-Stage Progress Bar */}
                    <div className="ca-progress-grid">
                      {['Manager', 'SM assistant', 'Final check', 'Client'].map((label, idx) => {
                        let barCls = ''
                        let lblCls = ''
                        if (item.current_stage === 'returned' || item.current_stage === 'rejected') {
                          barCls = idx === 0 ? 'is-rejected' : ''
                        } else if (idx < stMeta.idx) {
                          barCls = 'is-done'
                        } else if (idx === stMeta.idx) {
                          barCls = 'is-active'
                          lblCls = 'is-active'
                        }
                        return (
                          <div key={label} className="ca-prog-step">
                            <div className={`ca-prog-bar ${barCls}`} />
                            <span className={`ca-prog-label ${lblCls}`}>{label}</span>
                          </div>
                        )
                      })}
                    </div>

                    <div className="ca-file-line">
                      <span>File:</span>
                      <button
                        type="button"
                        className="ca-file-link"
                        onClick={() => setPreviewItem(isPreviewOpen ? null : item.id)}
                      >
                        {item.latest_file_name || 'View attached file'}
                      </button>
                      <span>
                        ·{' '}
                        {item.last_actor_name
                          ? `${item.last_action === 'approved' ? 'Approved' : 'Updated'} by ${
                              item.last_actor_name
                            } · ${formatRelativeOrTime(item.last_stage_changed_at)}`
                          : `Uploaded ${formatRelativeOrTime(item.latest_uploaded_at || item.last_stage_changed_at)}`}
                      </span>
                    </div>

                    {(item.completion_remark || item.last_comment) && (
                      <div className="ca-update-note">
                        <strong>Update note:</strong> {item.completion_remark || item.last_comment}
                      </div>
                    )}

                    {(uploadedVersions.length > 0 || briefAtts.length > 0) && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                        {uploadedVersions.map((v) => (
                          <div
                            key={v.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              padding: '6px 8px',
                              borderRadius: 8,
                              background: v.isLatest ? '#f0fdf4' : 'var(--bg-subtle, #f8fafc)',
                              border: `1px solid ${v.isLatest ? '#bbf7d0' : 'var(--border, #e5e7eb)'}`,
                            }}
                          >
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 750,
                                padding: '2px 7px',
                                borderRadius: 5,
                                background: v.isLatest ? '#16a34a' : '#e2e8f0',
                                color: v.isLatest ? '#ffffff' : '#475569',
                                flexShrink: 0,
                              }}
                            >
                              {v.isLatest ? `NEW · v${v.verNum}` : `OLD · v${v.verNum}`}
                            </span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <TaskAttachmentsBar attachments={[v.attachment]} compact />
                            </div>
                          </div>
                        ))}

                        {briefAtts.length > 0 && item.include_brief_in_approval !== 0 && (
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              padding: '6px 8px',
                              borderRadius: 8,
                              background: 'var(--bg-subtle, #f8fafc)',
                              border: '1px solid var(--border, #e5e7eb)',
                            }}
                          >
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 750,
                                padding: '2px 7px',
                                borderRadius: 5,
                                background: '#e2e8f0',
                                color: '#475569',
                                flexShrink: 0,
                              }}
                            >
                              OLD / BRIEF
                            </span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <TaskAttachmentsBar attachments={briefAtts} compact />
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {item.current_stage === 'client_approval' ? (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          flexWrap: 'wrap',
                        }}
                      >
                        <span style={{ fontSize: 12, fontWeight: 650, color: '#15803d' }}>
                          Waiting for the client's approval · reminder after 24 hours
                        </span>
                        <button
                          type="button"
                          className="ca-btn-approve"
                          style={{ background: '#16a34a' }}
                          disabled={busyId === item.id}
                          onClick={() => handleApprove(item)}
                        >
                          Mark client approved
                        </button>
                      </div>
                    ) : item.current_stage === 'returned' || item.current_stage === 'rejected' ? (
                      <div style={{ fontSize: 12, fontWeight: 650, color: '#dc2626' }}>
                        Returned to {item.assignee_name || 'employee'} for changes · waiting for re-upload
                      </div>
                    ) : (
                      <div className="ca-action-row">
                        <input
                          type="text"
                          className="ca-note-input"
                          value={noteDrafts[item.id] || ''}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="Note (required for changes or rejection)"
                        />
                        <button
                          type="button"
                          className="ca-btn-reject"
                          disabled={busyId === item.id}
                          onClick={() => handleReject(item)}
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          className="ca-btn-approve"
                          disabled={busyId === item.id}
                          onClick={() => handleApprove(item)}
                        >
                          {item.current_stage === 'step_3_final_check'
                            ? 'Send to client'
                            : 'Approve'}
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              )
            })
          )}
        </div>

        {/* Right Info Sidebar */}
        <aside className="ca-side-col">
          <div className="ca-who-card">
            <h3>Who can do what</h3>
            <p>
              <strong>Department manager</strong> — approve or request changes for their own team's work
            </p>
            <p>
              <strong>Social media assistant</strong> — second review for brand fit, captions and calendar; approve or request changes
            </p>
            <p>
              <strong>Pritam</strong> — final check; the only person who can send to the client; can reject
            </p>
            <p>
              <strong>Twinkle</strong> — can reject at any stage; cannot send to the client
            </p>
          </div>

          <div className="ca-reminders-card">
            <h3>Reminders</h3>
            <p>
              Any stage pending for 2 hours → WhatsApp reminder to the reviewer. With the client for 24 hours → reminder to the client and Pritam. 3 rejections on one creative → Palash is notified.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
