import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Compass,
  Download,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  Clock,
  Layers,
  Building2,
  Calendar,
  X,
  Search,
  Check,
  Lock,
  AlertCircle
} from 'lucide-react'
import api from '../utils/api'
import AddApprovalForm from '../components/AddApprovalForm'
import './onboarding.css'
import '../components/dashboard.css'

const columns = [
  'Assets And Details',
  'Submission 1',
  'Meta Page Creation',
  'Submission 2',
  'Content Creation',
  'Submission 3',
  'Content Shared',
  'Submission 4',
  'Content Team Meeting With Client',
  'Submission 5',
  'Reached To Production',
  'Submission 6'
]

function formatDate(value, withTime = false) {
  if (!value) return '—'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return '—'
  return parsed.toLocaleString([], withTime
    ? { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { month: 'short', day: 'numeric', year: 'numeric' })
}

function toneForStep(step) {
  if (step?.completed) return 'success'
  if (step?.workflowStatus === 'rejected' || step?.approvalStatus === 'rejected') return 'danger'
  if (step?.workflowStatus === 'submitted' || step?.submittedBy) return 'warning'
  if (step?.active) return 'info'
  return 'neutral'
}

function labelForStep(step) {
  if (step?.completed) return 'Approved'
  if (step?.workflowStatus === 'rejected' || step?.approvalStatus === 'rejected') return 'Rejected'
  if (step?.workflowStatus === 'submitted' || step?.submittedBy) return 'Submitted'
  if (step?.active) return 'Active'
  return 'Locked'
}

function getInitials(name) {
  if (!name) return 'CL'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

export default function Onboarding({ collapsed }) {
  const navigate = useNavigate()
  const [onboards, setOnboards] = useState([])
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'in_progress' | 'completed'
  const [assetModal, setAssetModal] = useState({ open: false, onboardingId: null, stepIndex: null })
  const [assetScript, setAssetScript] = useState('')
  const [assetReferences, setAssetReferences] = useState('')
  const [assetNotes, setAssetNotes] = useState('')
  const [assetFiles, setAssetFiles] = useState([])
  const [clients, setClients] = useState([])
  const [showApprovalForm, setShowApprovalForm] = useState({ open: false, initial: {} })

  useEffect(() => {
    load()
  }, [])

  async function load() {
    setLoading(true)
    try {
      const [onbRes, clientsRes] = await Promise.all([
        api.authFetch('/api/onboarding'),
        api.authFetch('/api/clients')
      ])
      if (clientsRes?.ok) setClients(await clientsRes.json())
      if (onbRes?.ok) {
        const data = await onbRes.json()
        setOnboards(data)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await load()
  }

  async function toggleStep(onboardingId, stepIndex, changes) {
    try {
      const ob = onboards.find(o => o._id === onboardingId)
      if (!ob) return
      const target = ob.steps && ob.steps[stepIndex]

      if (target && changes && typeof changes.completed !== 'undefined') {
        if (target.active === false && changes.completed === true) {
          if (String(target.title).toLowerCase().includes('assets')) {
            setAssetModal({ open: true, onboardingId, stepIndex })
            return
          }
          return alert('This step is not active yet')
        }
      }

      if (changes && changes.completed) {
        setAssetModal({ open: true, onboardingId, stepIndex })
        return
      }

      const newSteps = (ob.steps || []).map((s, i) => i === stepIndex ? { ...s, ...changes } : s)
      const res = await api.authFetch(`/api/onboarding/${onboardingId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ steps: newSteps })
      })
      if (!res.ok) return
      const updated = await res.json()
      setOnboards(prev => prev.map(o => o._id === updated._id ? updated : o))
    } catch (e) {
      console.error(e)
    }
  }

  async function submitAssets() {
    if (!assetModal.open) return
    try {
      const fd = new FormData()
      fd.append('script', assetScript)
      fd.append('references', assetReferences)
      fd.append('notes', assetNotes)
      for (const f of assetFiles) fd.append('files', f)
      const url = `/api/onboarding/${assetModal.onboardingId}/steps/${assetModal.stepIndex}/submit`
      const res = await api.authFetch(url, { method: 'POST', body: fd })
      if (!res.ok) {
        const text = await res.text()
        console.error('submit failed', text)
        alert('Submission failed')
        return
      }
      const updated = await res.json()
      setOnboards(prev => prev.map(o => o._id === updated._id ? updated : o))
      setAssetModal({ open: false, onboardingId: null, stepIndex: null })
      setAssetScript('')
      setAssetReferences('')
      setAssetNotes('')
      setAssetFiles([])
    } catch (e) {
      console.error(e)
      alert('Submission failed')
    }
  }

  const stats = useMemo(() => {
    const totalAccounts = onboards.length
    const totalSteps = onboards.reduce((sum, ob) => sum + (ob.steps?.length || 0), 0)
    const completedSteps = onboards.reduce((sum, ob) => sum + (ob.steps || []).filter(step => step.completed).length, 0)
    const activeSteps = onboards.reduce((sum, ob) => sum + (ob.steps || []).filter(step => step.active && !step.completed).length, 0)
    const completionRate = totalSteps ? Math.round((completedSteps / totalSteps) * 100) : 0
    return { totalAccounts, totalSteps, completedSteps, activeSteps, completionRate }
  }, [onboards])

  const filteredOnboards = useMemo(() => {
    return onboards.filter(ob => {
      const name = (ob.projectName || ob.client?.name || '').toLowerCase()
      const matchesSearch = !search || name.includes(search.toLowerCase())
      if (!matchesSearch) return false

      const total = ob.steps?.length || 0
      const completed = (ob.steps || []).filter(s => s.completed).length
      const isCompleted = total > 0 && completed === total

      if (statusFilter === 'completed') return isCompleted
      if (statusFilter === 'in_progress') return !isCompleted
      return true
    })
  }, [onboards, search, statusFilter])

  const filterCounts = useMemo(() => {
    const completed = onboards.filter(ob => {
      const total = ob.steps?.length || 0
      const done = (ob.steps || []).filter(s => s.completed).length
      return total > 0 && done === total
    }).length
    const inProgress = onboards.length - completed
    return { all: onboards.length, completed, inProgress }
  }, [onboards])

  return (
    <div className={`onboarding-crm-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* 1. Executive Page Header */}
      <header className="page-header-v2">
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Client Onboarding Pipeline</h1>
            <span className="page-count-badge">{stats.totalAccounts} PIPELINES</span>
          </div>
          <p className="page-subtitle">
            Track multi-stage client onboarding milestones, creative submissions, due dates, and production gates
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-dash-action"
            onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))}
            title="Ask Ace AI about onboarding progress"
          >
            <Sparkles size={15} strokeWidth={2.4} color="#f59e0b" />
            <span>✦ Ask Ace AI</span>
          </button>

          <button
            type="button"
            className="btn-dash-action"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Refresh onboarding data"
          >
            <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            className="btn-dash-primary"
            onClick={() => exportCSV(onboards)}
            title="Export CSV report"
          >
            <Download size={15} strokeWidth={2.4} />
            <span>Export CSV</span>
          </button>
        </div>
      </header>

      {/* 2. Top Executive KPI Ribbon */}
      <section className="dash-kpi-ribbon" style={{ marginBottom: 24 }}>
        <div className="kpi-card card-indigo">
          <div className="kpi-icon-wrap icon-indigo">
            <CheckCircle2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Overall Completion</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{stats.completionRate}%</span>
              <span className="kpi-sub-badge badge-active">{stats.completedSteps}/{stats.totalSteps}</span>
            </div>
            <span className="kpi-footer-note">Milestones locked in across all accounts</span>
          </div>
        </div>

        <div className="kpi-card card-emerald">
          <div className="kpi-icon-wrap icon-emerald">
            <Clock size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Active Workflows</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{stats.activeSteps}</span>
              <span className="kpi-sub-badge badge-emerald">Actionable</span>
            </div>
            <span className="kpi-footer-note">Steps currently open for submissions</span>
          </div>
        </div>

        <div className="kpi-card card-purple">
          <div className="kpi-icon-wrap icon-purple">
            <Building2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Tracked Accounts</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{stats.totalAccounts}</span>
              <span className="kpi-sub-badge badge-purple">Portals</span>
            </div>
            <span className="kpi-footer-note">Active onboarding client projects</span>
          </div>
        </div>

        <div className="kpi-card card-rose">
          <div className="kpi-icon-wrap icon-rose">
            <Layers size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Stages Per Pipeline</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{columns.length}</span>
              <span className="kpi-sub-badge badge-danger">Quality Milestones</span>
            </div>
            <span className="kpi-footer-note">From asset collection to production</span>
          </div>
        </div>
      </section>

      {/* 3. Pipeline Matrix Section */}
      <section className="onboarding-crm-panel">
        <div className="onboarding-crm-panel-head">
          <div>
            <h2>Milestone Execution Matrix</h2>
            <p>Each row represents a client portfolio. Scroll horizontally across all 12 quality stages.</p>
          </div>
          <span className="pill-count">{filteredOnboards.length} of {onboards.length} Pipelines</span>
        </div>

        {/* Search, Filter Tabs & Status Legend Bar */}
        <div className="onboarding-filter-toolbar">
          <div className="filter-pills-row">
            <button
              type="button"
              className={`filter-tab-btn ${statusFilter === 'all' ? 'active' : ''}`}
              onClick={() => setStatusFilter('all')}
            >
              <span>All Pipelines</span>
              <span className="badge-pill">{filterCounts.all}</span>
            </button>
            <button
              type="button"
              className={`filter-tab-btn ${statusFilter === 'in_progress' ? 'active' : ''}`}
              onClick={() => setStatusFilter('in_progress')}
            >
              <span>In Progress</span>
              <span className="badge-pill">{filterCounts.inProgress}</span>
            </button>
            <button
              type="button"
              className={`filter-tab-btn ${statusFilter === 'completed' ? 'active' : ''}`}
              onClick={() => setStatusFilter('completed')}
            >
              <span>Completed</span>
              <span className="badge-pill">{filterCounts.completed}</span>
            </button>
          </div>

          <div className="search-box-wrap">
            <Search size={14} className="text-muted" />
            <input
              type="text"
              placeholder="Search client or project..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                className="btn-clear-search"
                onClick={() => setSearch('')}
                title="Clear search"
              >
                <X size={12} />
              </button>
            )}
          </div>

          <div className="onboarding-legend-bar">
            <div className="legend-item">
              <span className="legend-dot dot-approved" />
              <span>Approved</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot dot-active" />
              <span>Active</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot dot-review" />
              <span>In Review</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot dot-locked" />
              <span>Locked</span>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="dash-loading-card" style={{ padding: '60px 20px' }}>
            <div className="dash-spinner"></div>
            <p>Loading onboarding pipelines...</p>
          </div>
        ) : filteredOnboards.length === 0 ? (
          <div className="empty-sub-state" style={{ padding: '60px 20px' }}>
            <Compass size={36} color="var(--muted)" />
            <h4>No matching onboarding records</h4>
            <p>Try adjusting your search query or filter criteria.</p>
          </div>
        ) : (
          <div className="onboarding-table-shell">
            <table className="onboarding-table">
              <thead>
                <tr>
                  <th className="onboard-th-client">Client Account</th>
                  <th className="onboard-th-date">Start Date</th>
                  {columns.map((col, idx) => (
                    <th key={col} className="onboard-th-step">
                      <div className="onboard-step-th-content">
                        <span className="step-number-tag">{String(idx + 1).padStart(2, '0')}</span>
                        <span className="step-col-name">{col}</span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredOnboards.map(onboard => {
                  const clientName = onboard.projectName || onboard.client?.name || 'Client'
                  const totalSteps = onboard.steps?.length || columns.length
                  const completedSteps = (onboard.steps || []).filter(s => s.completed).length
                  const pct = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0
                  const isAllDone = totalSteps > 0 && completedSteps === totalSteps

                  return (
                    <tr key={onboard._id} className="onboard-row">
                      {/* 📌 Pinned Sticky Client Account Cell */}
                      <td className="onboard-td-client">
                        <div className="onboard-client-profile">
                          <div className={`onboard-avatar-circle ${isAllDone ? 'avatar-complete' : ''}`}>
                            {getInitials(clientName)}
                          </div>
                          <div className="onboard-client-meta">
                            <div className="onboard-client-header-line">
                              <strong className="onboard-client-name" title={clientName}>{clientName}</strong>
                              <span className={`onboard-pct-chip ${isAllDone ? 'chip-complete' : ''}`}>
                                {isAllDone ? 'Done' : `${pct}%`}
                              </span>
                            </div>
                            <div className="onboard-progress-bar-container">
                              <div className="onboard-progress-track">
                                <div
                                  className={`onboard-progress-fill ${isAllDone ? 'fill-complete' : ''}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <div className="onboard-progress-stats">
                                <span>{completedSteps}/{totalSteps} milestones</span>
                                <span>{pct}%</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Start Date Cell */}
                      <td className="onboard-td-date">
                        <div className="onboard-date-badge">
                          <Calendar size={12} className="text-muted" />
                          <span>{formatDate(onboard.createdAt)}</span>
                        </div>
                      </td>

                      {/* 12 Milestone Steps */}
                      {columns.map((col, idx) => {
                        const step = (onboard.steps || []).find(s => s.title === col) || (onboard.steps && onboard.steps[idx])
                        const stepIndex = onboard.steps ? onboard.steps.indexOf(step) : -1

                        if (!step) {
                          return (
                            <td key={col} className="onboard-td-step step-empty-cell">
                              <div className="no-step-box">—</div>
                            </td>
                          )
                        }

                        const tone = toneForStep(step)
                        const isApproved = !!step.completed
                        const isSubmitted = step.workflowStatus === 'submitted' || !!step.submittedBy
                        const isActive = !!step.active && !isApproved
                        const isLocked = !isApproved && !isActive && !isSubmitted

                        return (
                          <td key={col} className={`onboard-td-step step-tone-${tone}`}>
                            <div className={`step-card-box card-tone-${tone}`}>
                              {/* Step Top Row with Status Pill & Actions */}
                              <div className="step-card-top">
                                <span className={`step-badge-pill badge-tone-${tone}`}>
                                  {isApproved && <CheckCircle2 size={11} strokeWidth={2.6} />}
                                  {isSubmitted && <Clock size={11} strokeWidth={2.4} />}
                                  {isActive && <span className="step-live-dot" />}
                                  {isLocked && <Lock size={10} />}
                                  <span>{labelForStep(step)}</span>
                                </span>

                                {isActive && (
                                  <button
                                    type="button"
                                    className="btn-step-action-trigger"
                                    title="Submit / Advance Step"
                                    onClick={() => toggleStep(onboard._id, stepIndex, { completed: true })}
                                  >
                                    <Check size={11} strokeWidth={2.6} />
                                    <span>Submit</span>
                                  </button>
                                )}

                                {isApproved && (
                                  <button
                                    type="button"
                                    className="btn-step-reopen"
                                    title="Reopen Step"
                                    onClick={() => {
                                      if (window.confirm(`Reopen milestone "${step.title || col}" for ${clientName}?`)) {
                                        toggleStep(onboard._id, stepIndex, { completed: false })
                                      }
                                    }}
                                  >
                                    <RefreshCw size={10} />
                                  </button>
                                )}
                              </div>

                              {/* Step Title / Description */}
                              <div className="step-card-desc" title={step.description || step.title}>
                                {step.description || step.title}
                              </div>

                              {/* Step Footer / Meta / Controls */}
                              <div className="step-card-footer">
                                {isApproved ? (
                                  <div className="step-completed-info">
                                    <span className="step-approved-timestamp" title={`Approved ${formatDate(step.completedAt, true)}`}>
                                      ✓ {formatDate(step.completedAt, false)}
                                    </span>
                                  </div>
                                ) : isSubmitted ? (
                                  <div className="step-submitted-info">
                                    <Clock size={11} />
                                    <span>Awaiting review</span>
                                  </div>
                                ) : isActive ? (
                                  <div className="step-due-badge-wrap" title="Click to set target due date">
                                    <Calendar size={11} className="step-cal-icon" />
                                    <span className="step-due-label">
                                      {step?.dueDate ? `Due ${formatDate(step.dueDate, false)}` : 'Set target date'}
                                    </span>
                                    <input
                                      type="date"
                                      className="step-date-overlay-input"
                                      value={step?.dueDate ? new Date(step.dueDate).toISOString().slice(0, 10) : ''}
                                      onChange={event => toggleStep(onboard._id, stepIndex, { dueDate: event.target.value })}
                                    />
                                  </div>
                                ) : (
                                  <div className="step-locked-info">
                                    <span>Upcoming gate</span>
                                  </div>
                                )}

                                {step.rejectionNotes && (
                                  <div className="step-rejection-note" title={step.rejectionNotes}>
                                    Rejected: {step.rejectionNotes}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 4. Asset Submission Modal */}
      {assetModal.open && (
        <div className="onboarding-modal-overlay">
          <div className="onboarding-modal">
            <div className="onboarding-modal-head">
              <div>
                <h3>Submit Onboarding Step</h3>
                <p>Upload scripts, reference links, notes, and media files for quality gate approval.</p>
              </div>
              <button
                type="button"
                className="btn-close-quick"
                onClick={() => setAssetModal({ open: false, onboardingId: null, stepIndex: null })}
              >
                <X size={18} />
              </button>
            </div>

            <div className="onboarding-form-grid">
              <label>
                <span>Script / Deliverable Details</span>
                <textarea
                  value={assetScript}
                  onChange={event => setAssetScript(event.target.value)}
                  placeholder="Outline copy, guidelines, or requirements..."
                  rows={3}
                />
              </label>
              <label>
                <span>References & Cloud Links</span>
                <textarea
                  value={assetReferences}
                  onChange={event => setAssetReferences(event.target.value)}
                  placeholder="Drive links, Figma files, or inspiration..."
                  rows={2}
                />
              </label>
              <label>
                <span>Internal Notes</span>
                <textarea
                  value={assetNotes}
                  onChange={event => setAssetNotes(event.target.value)}
                  placeholder="Additional context for reviewer..."
                  rows={2}
                />
              </label>
              <label>
                <span>Upload Assets</span>
                <input
                  type="file"
                  multiple
                  onChange={event => setAssetFiles(Array.from(event.target.files || []))}
                />
              </label>
            </div>

            <div className="onboarding-modal-actions">
              <button
                type="button"
                className="btn-dash-action"
                onClick={() => setAssetModal({ open: false, onboardingId: null, stepIndex: null })}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-dash-primary"
                onClick={submitAssets}
              >
                <span>Submit for Approval</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showApprovalForm.open && (
        <AddApprovalForm
          clients={clients}
          onClose={() => setShowApprovalForm({ open: false, initial: {} })}
          onCreated={() => {
            setShowApprovalForm({ open: false, initial: {} })
            load()
          }}
          {...showApprovalForm.initial}
        />
      )}
    </div>
  )
}

function exportCSV(onboards) {
  if (!Array.isArray(onboards) || onboards.length === 0) return

  const header = ['Client', 'OB Date']
  for (const col of columns) header.push(`${col} Completed`, `${col} Date`)

  const rows = onboards.map(o => {
    const base = [o.projectName || o.client?.name || '', o.createdAt ? new Date(o.createdAt).toLocaleDateString() : '']
    const cells = []
    for (const col of columns) {
      const step = (o.steps || []).find(s => s.title === col) || (o.steps && o.steps[columns.indexOf(col)])
      cells.push(step ? (step.completed ? 'TRUE' : 'FALSE') : '')
      cells.push(step && step.dueDate ? new Date(step.dueDate).toLocaleDateString() : '')
    }
    return base.concat(cells)
  })

  const csv = [header.join(','), ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `onboarding_export_${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
