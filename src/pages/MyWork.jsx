import React, { useEffect, useMemo, useState } from 'react'
import {
  UserCheck,
  Play,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  X,
  Building2,
  Calendar,
  User,
  AlertTriangle,
  Sparkles
} from 'lucide-react'
import { authFetch, resolveUrl } from '../utils/api'
import auth from '../utils/auth'
import '../components/dashboard.css'

function formatDateTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function normalizeStatus(task) {
  const s = String(task?.status || 'new').toLowerCase()
  const col = String(task?.board_column || '').toLowerCase()
  if (s === 'completed' || s === 'approved' || col === 'done') return 'done'
  if (s === 'in_progress' || col === 'in_progress') return 'in_progress'
  return 'new'
}

export default function MyWork({ collapsed }) {
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'new' | 'in_progress' | 'done'
  const [search, setSearch] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [remarkDrafts, setRemarkDrafts] = useState({})
  const [completingId, setCompletingId] = useState(null)

  const currentUser = auth.getUser()

  async function loadMyWork(silent = false) {
    if (!silent) setLoading(true)
    try {
      const res = await authFetch('/api/tasks/my-work')
      if (!res.ok) throw new Error('Failed to load My Work')
      const data = await res.json()
      const list = data?.sections?.tasks || data?.tasks || []
      const arr = Array.isArray(list) ? list : []
      setTasks(arr)
      const activeCount = Array.isArray(data?.sections?.assigned)
        ? data.sections.assigned.length
        : arr.filter(
            (t) =>
              t.board_column !== 'done' &&
              !['completed', 'done', 'published', 'approved', 'cancelled'].includes(String(t.status || '').toLowerCase())
          ).length
      window.dispatchEvent(new CustomEvent('ace-mywork-updated', { detail: { count: activeCount } }))
    } catch (err) {
      console.error('MyWork load error:', err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadMyWork()
    const timer = setInterval(() => loadMyWork(true), 15000)
    return () => clearInterval(timer)
  }, [])

  async function handleStartTask(task) {
    const tid = task._id || task.id
    setBusyId(tid)
    try {
      const res = await authFetch(`/api/tasks/${tid}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'in_progress',
          boardColumn: 'in_progress'
        })
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || err.message || 'Could not start task')
      }
      await loadMyWork(true)
    } catch (err) {
      alert(err.message || 'Failed to start task')
    } finally {
      setBusyId(null)
    }
  }

  async function handleCompleteTask(task) {
    const tid = task._id || task.id
    setBusyId(tid)
    try {
      const remark = (remarkDrafts[tid] || '').trim()
      const res = await authFetch(`/api/tasks/${tid}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'completed',
          boardColumn: 'done',
          completionRemark: remark || 'Completed from My Work'
        })
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || err.message || 'Could not complete task')
      }
      setCompletingId(null)
      await loadMyWork(true)
    } catch (err) {
      alert(err.message || 'Failed to mark task done')
    } finally {
      setBusyId(null)
    }
  }

  const counts = useMemo(() => {
    let pending = 0
    let inProcess = 0
    let done = 0
    for (const t of tasks) {
      const st = normalizeStatus(t)
      if (st === 'done') done += 1
      else if (st === 'in_progress') inProcess += 1
      else pending += 1
    }
    return { total: tasks.length, pending, inProcess, done }
  }, [tasks])

  const filteredTasks = useMemo(() => {
    return tasks.filter(t => {
      const st = normalizeStatus(t)
      if (statusFilter !== 'all' && st !== statusFilter) return false
      if (!search.trim()) return true
      const q = search.toLowerCase()
      const title = String(t.title || '').toLowerCase()
      const desc = String(t.description || '').toLowerCase()
      const client = String(t.clientId?.name || t.client_name || '').toLowerCase()
      const assigner = String(t.created_by_name || '').toLowerCase()
      return title.includes(q) || desc.includes(q) || client.includes(q) || assigner.includes(q)
    })
  }, [tasks, statusFilter, search])

  return (
    <div className={`dashboard-container ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px 48px' }}>
      {/* Header */}
      <header className="page-header-v2">
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>My Work Queue</h1>
            <span className="page-count-badge">{counts.total} ASSIGNED</span>
          </div>
          <p className="page-subtitle">
            Tasks assigned to {currentUser?.name || currentUser?.username || 'you'} from Task Builder & Operations — live status syncs with Super Admin
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-dash-action"
            onClick={() => {
              setRefreshing(true)
              loadMyWork(true)
            }}
            disabled={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* KPI Cards */}
      <section className="dash-kpi-ribbon" style={{ marginBottom: 22 }}>
        <div className="kpi-card card-indigo">
          <div className="kpi-icon-wrap icon-indigo">
            <UserCheck size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Total Assigned</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{counts.total}</span>
              <span className="kpi-sub-badge badge-active">My Queue</span>
            </div>
            <span className="kpi-footer-note">All tasks assigned to you</span>
          </div>
        </div>

        <div className="kpi-card card-amber">
          <div className="kpi-icon-wrap icon-amber">
            <Clock size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">New / Pending</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{counts.pending}</span>
              <span className="kpi-sub-badge badge-warning">Ready to Start</span>
            </div>
            <span className="kpi-footer-note">Click Start Task to begin</span>
          </div>
        </div>

        <div className="kpi-card card-purple">
          <div className="kpi-icon-wrap icon-purple">
            <Sparkles size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">In Process</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{counts.inProcess}</span>
              <span className="kpi-sub-badge badge-purple">Working Live</span>
            </div>
            <span className="kpi-footer-note">Visible live to Super Admin</span>
          </div>
        </div>

        <div className="kpi-card card-emerald">
          <div className="kpi-icon-wrap icon-emerald">
            <CheckCircle2 size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Completed / Done</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{counts.done}</span>
              <span className="kpi-sub-badge badge-emerald">Finished</span>
            </div>
            <span className="kpi-footer-note">Delivered & logged</span>
          </div>
        </div>
      </section>

      {/* Filter Toolbar */}
      <div className="clients-filter-bar" style={{ marginBottom: 20 }}>
        <div className="clients-search-box">
          <Search size={16} className="search-icon" />
          <input
            placeholder="Search by task title, client, or assigned by..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {search && (
            <button type="button" className="btn-clear-search" onClick={() => setSearch('')}>
              <X size={14} />
            </button>
          )}
        </div>

        <div className="clients-status-tabs" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {[
            { key: 'all', label: `All (${counts.total})` },
            { key: 'new', label: `New (${counts.pending})` },
            { key: 'in_progress', label: `In Process (${counts.inProcess})` },
            { key: 'done', label: `Done (${counts.done})` }
          ].map(tab => (
            <button
              key={tab.key}
              type="button"
              className={`filter-pill ${statusFilter === tab.key ? 'active' : ''}`}
              onClick={() => setStatusFilter(tab.key)}
            >
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Tasks List */}
      {loading ? (
        <div className="dash-loading-card" style={{ padding: '60px 20px', textAlign: 'center' }}>
          <div className="dash-spinner" style={{ margin: '0 auto 12px' }} />
          <p>Loading your assigned tasks...</p>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div
          style={{
            background: 'var(--card)',
            border: '1px solid var(--border)',
            borderRadius: 16,
            padding: '54px 20px',
            textAlign: 'center',
            color: 'var(--muted)'
          }}
        >
          <UserCheck size={36} style={{ opacity: 0.5, marginBottom: 10 }} />
          <h3 style={{ margin: '0 0 6px', color: 'var(--text)' }}>No tasks in this view</h3>
          <p style={{ margin: 0, fontSize: 13 }}>
            {search ? `No assigned tasks matched "${search}".` : 'Tasks assigned to you from Task Builder will appear here automatically.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          {filteredTasks.map(task => {
            const tid = task._id || task.id
            const st = normalizeStatus(task)
            const clientName = task.clientId?.name || task.client_name || 'General / Internal'
            const assignedBy = task.created_by_name || 'Operations'
            const assignedAt = formatDateTime(task.created_at || task.createdAt)
            const isBusy = busyId === tid
            const isCompleting = completingId === tid

            const statusBadge =
              st === 'done'
                ? { label: 'Done ✓', bg: 'var(--success-bg)', color: 'var(--success-text)' }
                : st === 'in_progress'
                ? { label: 'In Process', bg: 'var(--info-bg)', color: 'var(--info-text)' }
                : { label: 'New / Pending', bg: 'var(--warning-bg)', color: 'var(--warning-text)' }

            return (
              <div
                key={tid}
                style={{
                  background: 'var(--card)',
                  border: '1px solid var(--border)',
                  borderRadius: 16,
                  padding: '18px 20px',
                  boxShadow: 'var(--shadow-sm)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14, flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 240 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '3px 9px',
                          borderRadius: 999,
                          background: statusBadge.bg,
                          color: statusBadge.color
                        }}
                      >
                        {statusBadge.label}
                      </span>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 650,
                          padding: '3px 8px',
                          borderRadius: 6,
                          background: 'var(--bg-subtle)',
                          color: 'var(--text-dim)',
                          textTransform: 'uppercase'
                        }}
                      >
                        {task.type || task.task_type || 'task'}
                      </span>
                      {task.is_escalation ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontSize: 11,
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: 6,
                            background: 'var(--danger-bg)',
                            color: 'var(--danger-text)'
                          }}
                        >
                          <AlertTriangle size={12} /> Escalation
                        </span>
                      ) : null}
                      {task.priority && (
                        <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>
                          Priority: {String(task.priority).toUpperCase()}
                        </span>
                      )}
                    </div>

                    <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>
                      {task.title || 'Untitled Task'}
                    </h3>

                    {task.description && (
                      <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text-dim)', lineHeight: 1.5 }}>
                        {task.description}
                      </p>
                    )}

                    {Array.isArray(task.attachments) && task.attachments.length > 0 && (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                        {task.attachments.map((att, idx) => {
                          const rawUrl = att.url || att.path || ''
                          const fullUrl = rawUrl.startsWith('http')
                            ? rawUrl
                            : resolveUrl(rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`)
                          return (
                            <a
                              key={idx}
                              href={fullUrl}
                              target="_blank"
                              rel="noreferrer"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '4px 10px',
                                borderRadius: 8,
                                fontSize: 12,
                                fontWeight: 500,
                                background: 'var(--accent-light)',
                                color: 'var(--accent)',
                                textDecoration: 'none'
                              }}
                            >
                              <span>{att.mimetype === 'link/drive' ? '▶ Drive / Media:' : '📎'}</span>
                              <span>{att.originalName || att.filename || 'Open Attachment'}</span>
                            </a>
                          )
                        })}
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12, color: 'var(--muted)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Building2 size={13} />
                        <strong>{clientName}</strong>
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <User size={13} />
                        Assigned by <strong style={{ color: 'var(--text)' }}>{assignedBy}</strong>
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Calendar size={13} />
                        Assigned on <strong style={{ color: 'var(--text)' }}>{assignedAt}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    {st === 'new' && (
                      <button
                        type="button"
                        className="btn-dash-primary"
                        onClick={() => handleStartTask(task)}
                        disabled={isBusy}
                        style={{ padding: '8px 14px', fontSize: 13 }}
                      >
                        <Play size={14} />
                        <span>{isBusy ? 'Starting...' : 'Start Task'}</span>
                      </button>
                    )}

                    {st !== 'done' && (
                      <button
                        type="button"
                        className="btn-dash-action"
                        onClick={() => setCompletingId(isCompleting ? null : tid)}
                        disabled={isBusy}
                        style={{
                          padding: '8px 14px',
                          fontSize: 13,
                          borderColor: 'var(--success)',
                          color: 'var(--success-text)',
                          fontWeight: 650
                        }}
                      >
                        <CheckCircle2 size={14} />
                        <span>Mark Done</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Optional Completion Remark Drawer */}
                {isCompleting && st !== 'done' && (
                  <div
                    style={{
                      display: 'flex',
                      gap: 8,
                      alignItems: 'center',
                      paddingTop: 10,
                      borderTop: '1px solid var(--border-subtle)',
                      flexWrap: 'wrap'
                    }}
                  >
                    <input
                      type="text"
                      value={remarkDrafts[tid] || ''}
                      onChange={e => setRemarkDrafts(prev => ({ ...prev, [tid]: e.target.value }))}
                      placeholder="Optional completion note / deliverable link..."
                      style={{
                        flex: 1,
                        minWidth: 220,
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: 'var(--bg)',
                        color: 'var(--text)',
                        fontSize: 13
                      }}
                    />
                    <button
                      type="button"
                      className="btn-dash-primary"
                      onClick={() => handleCompleteTask(task)}
                      disabled={isBusy}
                      style={{ padding: '8px 14px', fontSize: 13 }}
                    >
                      {isBusy ? 'Saving...' : 'Confirm Done ✓'}
                    </button>
                    <button
                      type="button"
                      className="btn-dash-action"
                      onClick={() => setCompletingId(null)}
                      style={{ padding: '8px 12px', fontSize: 13 }}
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {st === 'done' && (task.completion_remark || task.completionRemark) && (
                  <div
                    style={{
                      fontSize: 12.5,
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: 'var(--success-bg)',
                      color: 'var(--success-text)'
                    }}
                  >
                    <strong>Completion Note:</strong> {task.completion_remark || task.completionRemark}
                    {task.completed_at ? ` · Done at ${formatDateTime(task.completed_at)}` : ''}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
