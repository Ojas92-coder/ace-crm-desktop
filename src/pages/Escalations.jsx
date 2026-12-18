import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Clock,
  CheckCircle2,
  ShieldAlert,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  X,
  Play,
} from 'lucide-react'
import { authFetch } from '../utils/api'
import '../components/dashboard.css'

function formatCountdown(slaDueAt, nowMs, isResolved) {
  if (isResolved) return { text: 'Resolved', breached: false, urgent: false }
  if (!slaDueAt) return { text: '4h SLA', breached: false, urgent: false }
  const dueMs = new Date(slaDueAt).getTime()
  if (!dueMs || Number.isNaN(dueMs)) return { text: '4h SLA', breached: false, urgent: false }

  const diffSec = Math.floor((dueMs - nowMs) / 1000)
  if (diffSec <= 0) {
    const over = Math.abs(diffSec)
    const h = Math.floor(over / 3600)
    const m = Math.floor((over % 3600) / 60)
    const s = over % 60
    return {
      text: `BREACHED +${h > 0 ? `${h}h ` : ''}${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`,
      breached: true,
      urgent: true,
    }
  }
  const h = Math.floor(diffSec / 3600)
  const m = Math.floor((diffSec % 3600) / 60)
  const s = diffSec % 60
  return {
    text: `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s left`,
    breached: false,
    urgent: diffSec <= 30 * 60,
  }
}

export default function Escalations({ collapsed }) {
  const [escalations, setEscalations] = useState([])
  const [stats, setStats] = useState({ activeCount: 0, breachedCount: 0, unacknowledgedCount: 0, resolvedCount: 0 })
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [includeResolved, setIncludeResolved] = useState(false)
  const [search, setSearch] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [nowMs, setNowMs] = useState(Date.now())
  const [error, setError] = useState('')

  // Raise Escalation modal state
  const [showCreate, setShowCreate] = useState(false)
  const [clients, setClients] = useState([])
  const [users, setUsers] = useState([])
  const [departments, setDepartments] = useState([])
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({
    title: '',
    clientId: '',
    departmentId: '',
    assigneeId: '',
    description: '',
  })

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  async function loadEscalations(silent = false) {
    if (!silent) setLoading(true)
    setError('')
    try {
      const res = await authFetch(`/api/tasks/escalations?includeResolved=${includeResolved}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to load escalations')
      setEscalations(Array.isArray(data.escalations) ? data.escalations : [])
      setStats(data.stats || { activeCount: 0, breachedCount: 0, unacknowledgedCount: 0, resolvedCount: 0 })
    } catch (err) {
      setError(err.message || 'Could not load escalations')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  async function loadModalLookups() {
    try {
      const [cRes, uRes, dRes] = await Promise.all([
        authFetch('/api/clients'),
        authFetch('/api/users'),
        authFetch('/api/team/departments'),
      ])
      if (cRes.ok) {
        const cData = await cRes.json()
        setClients(Array.isArray(cData) ? cData : cData?.clients || [])
      }
      if (uRes.ok) {
        const uData = await uRes.json()
        const list = Array.isArray(uData) ? uData : uData?.users || []
        setUsers(list.filter((u) => String(u.role || '').toLowerCase() !== 'client'))
      }
      if (dRes.ok) {
        const dData = await dRes.json()
        setDepartments(Array.isArray(dData) ? dData : dData?.departments || [])
      }
    } catch {
      // ignore lookup errors
    }
  }

  useEffect(() => {
    loadEscalations()
    const poll = setInterval(() => loadEscalations(true), 15000)
    return () => clearInterval(poll)
  }, [includeResolved])

  async function handleAcknowledge(task) {
    setBusyId(task.id)
    try {
      const res = await authFetch(`/api/tasks/${task.id}/acknowledge`, { method: 'POST' })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.error || 'Could not acknowledge escalation')
      }
      await loadEscalations(true)
    } catch (err) {
      alert(err.message || 'Acknowledge failed')
    } finally {
      setBusyId(null)
    }
  }

  async function handleUpdateStatus(task, status, boardColumn) {
    setBusyId(task.id)
    try {
      const res = await authFetch(`/api/tasks/${task.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          boardColumn,
          completionRemark: status === 'completed' ? 'P0 Escalation resolved' : undefined,
        }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.error || 'Could not update escalation')
      }
      await loadEscalations(true)
      window.dispatchEvent(new Event('ace-mywork-updated'))
    } catch (err) {
      alert(err.message || 'Update failed')
    } finally {
      setBusyId(null)
    }
  }

  async function handleCreateEscalation(e) {
    e.preventDefault()
    if (!form.title.trim()) return
    setCreating(true)
    try {
      const res = await authFetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: form.title.trim(),
          clientId: form.clientId || null,
          departmentId: form.departmentId || null,
          assigneeId: form.assigneeId || null,
          description: form.description.trim(),
          isEscalation: true,
          priority: 'P0',
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to create escalation')
      setShowCreate(false)
      setForm({ title: '', clientId: '', departmentId: '', assigneeId: '', description: '' })
      await loadEscalations(true)
      window.dispatchEvent(new Event('ace-mywork-updated'))
    } catch (err) {
      alert(err.message || 'Failed to create escalation')
    } finally {
      setCreating(false)
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return escalations
    return escalations.filter((t) =>
      [t.title, t.client_name, t.assignee_name, t.department_name, t.description]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    )
  }, [escalations, search])

  return (
    <div className={`dash-page-wrapper ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px' }}>
      <header className="page-header-v2" style={{ marginBottom: 20 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Escalations (P0 Fast Lane)</h1>
            <span className="page-count-badge" style={{ background: 'rgba(239, 68, 68, 0.14)', color: '#ef4444' }}>
              4H SLA MONITOR
            </span>
          </div>
          <p className="page-subtitle">
            P0 urgent issues pinned to top of all boards with live 4-hour SLA countdown, manager acknowledgement &amp; founder breach alerts
          </p>
        </div>

        <div className="page-header-actions" style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="btn-dash-action"
            onClick={() => {
              setRefreshing(true)
              loadEscalations(true)
            }}
            disabled={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
            <span>{refreshing ? 'Syncing...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            className="btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#ef4444', borderColor: '#dc2626' }}
            onClick={() => {
              setShowCreate(true)
              if (clients.length === 0) loadModalLookups()
            }}
          >
            <Plus size={15} />
            <span>Raise P0 Escalation</span>
          </button>
        </div>
      </header>

      {/* Summary KPIs */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 14,
          marginBottom: 20,
        }}
      >
        <div className="card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 42, height: 42, borderRadius: 12, background: 'rgba(239, 68, 68, 0.14)', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <AlertTriangle size={20} />
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>ACTIVE P0 ESCALATIONS</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--text)' }}>{stats.activeCount || 0}</div>
          </div>
        </div>

        <div className="card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 42, height: 42, borderRadius: 12, background: 'rgba(220, 38, 38, 0.18)', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ShieldAlert size={20} />
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>SLA BREACHED</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: stats.breachedCount > 0 ? '#ef4444' : 'var(--text)' }}>
              {stats.breachedCount || 0}
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 42, height: 42, borderRadius: 12, background: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Clock size={20} />
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>NEEDS ACKNOWLEDGEMENT</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--text)' }}>{stats.unacknowledgedCount || 0}</div>
          </div>
        </div>

        <div className="card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 42, height: 42, borderRadius: 12, background: 'rgba(16, 185, 129, 0.14)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <CheckCircle2 size={20} />
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>RESOLVED</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--text)' }}>{stats.resolvedCount || 0}</div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div
        className="card"
        style={{
          padding: '12px 16px',
          marginBottom: 18,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            onClick={() => setIncludeResolved(false)}
            style={{
              padding: '7px 14px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: !includeResolved ? 'var(--accent)' : 'var(--bg-elevated)',
              color: !includeResolved ? '#ffffff' : 'var(--text)',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Active Escalations
          </button>
          <button
            type="button"
            onClick={() => setIncludeResolved(true)}
            style={{
              padding: '7px 14px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: includeResolved ? 'var(--accent)' : 'var(--bg-elevated)',
              color: includeResolved ? '#ffffff' : 'var(--text)',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Include Resolved
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '7px 12px',
            borderRadius: 8,
            border: '1px solid var(--border)',
            background: 'var(--bg-elevated)',
            minWidth: 260,
          }}
        >
          <Search size={14} className="text-muted" />
          <input
            type="text"
            placeholder="Search escalation, client, assignee..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ border: 'none', background: 'transparent', color: 'var(--text)', fontSize: 13, outline: 'none', width: '100%' }}
          />
        </div>
      </div>

      {error && (
        <div className="card" style={{ padding: 14, marginBottom: 16, borderColor: '#ef4444', color: '#ef4444' }}>
          {error}
        </div>
      )}

      {/* Escalations List */}
      {loading ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
          Loading P0 escalations...
        </div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ padding: 52, textAlign: 'center', color: 'var(--muted)' }}>
          <CheckCircle2 size={32} style={{ marginBottom: 10, color: '#10b981', opacity: 0.7 }} />
          <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
            No active P0 escalations
          </div>
          <div style={{ fontSize: 13 }}>
            All urgent issues are under control. Use &quot;Raise P0 Escalation&quot; if an urgent client issue arises.
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filtered.map((task) => {
            const sla = formatCountdown(task.slaDueAt, nowMs, task.isResolved)
            const isBusy = busyId === task.id
            return (
              <div
                key={task.id}
                className="card"
                style={{
                  padding: '16px 20px',
                  borderLeft: `4px solid ${task.isResolved ? '#10b981' : sla.breached ? '#dc2626' : '#f59e0b'}`,
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 16,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ flex: '1 1 360px', minWidth: 260 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                    <span
                      style={{
                        padding: '3px 9px',
                        borderRadius: 999,
                        fontSize: 11,
                        fontWeight: 700,
                        background: 'rgba(239, 68, 68, 0.14)',
                        color: '#ef4444',
                      }}
                    >
                      P0 ESCALATION
                    </span>
                    <span
                      style={{
                        padding: '3px 10px',
                        borderRadius: 999,
                        fontSize: 11,
                        fontWeight: 700,
                        background: task.isResolved
                          ? 'rgba(16, 185, 129, 0.14)'
                          : sla.breached
                          ? 'rgba(220, 38, 38, 0.16)'
                          : sla.urgent
                          ? 'rgba(245, 158, 11, 0.16)'
                          : 'rgba(79, 70, 229, 0.12)',
                        color: task.isResolved ? '#10b981' : sla.breached ? '#ef4444' : sla.urgent ? '#f59e0b' : 'var(--accent)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                      }}
                    >
                      <Clock size={11} />
                      {sla.text}
                    </span>
                    {task.acknowledgedAt ? (
                      <span
                        style={{
                          padding: '3px 9px',
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 600,
                          background: 'rgba(16, 185, 129, 0.12)',
                          color: '#10b981',
                        }}
                      >
                        Ack by {task.acknowledgedByName || 'Manager'}
                      </span>
                    ) : (
                      <span
                        style={{
                          padding: '3px 9px',
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 600,
                          background: 'rgba(245, 158, 11, 0.14)',
                          color: '#f59e0b',
                        }}
                      >
                        Unacknowledged
                      </span>
                    )}
                  </div>

                  <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>
                    {task.title}
                  </div>
                  {task.description && (
                    <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 6 }}>
                      {task.description}
                    </div>
                  )}
                  <div style={{ fontSize: 12, color: 'var(--muted)', display: 'flex', flexWrap: 'wrap', gap: 14 }}>
                    <span>Client: <strong style={{ color: 'var(--text)' }}>{task.client_name || 'Internal'}</strong></span>
                    <span>Department: <strong style={{ color: 'var(--text)' }}>{task.department_name || 'General'}</strong></span>
                    <span>Assignee: <strong style={{ color: 'var(--text)' }}>{task.assignee_name || 'Unassigned'}</strong></span>
                    <span>Stage: <strong style={{ color: 'var(--text)' }}>{task.board_column || task.status}</strong></span>
                  </div>
                </div>

                {!task.isResolved && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    {!task.acknowledgedAt && (
                      <button
                        type="button"
                        className="btn-dash-action"
                        disabled={isBusy}
                        onClick={() => handleAcknowledge(task)}
                      >
                        <UserCheck size={14} />
                        <span>Acknowledge</span>
                      </button>
                    )}
                    {task.board_column === 'todo' && (
                      <button
                        type="button"
                        className="btn-dash-action"
                        disabled={isBusy}
                        onClick={() => handleUpdateStatus(task, 'in_progress', 'in_progress')}
                      >
                        <Play size={14} />
                        <span>Start</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ background: '#10b981', borderColor: '#059669', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                      disabled={isBusy}
                      onClick={() => handleUpdateStatus(task, 'completed', 'done')}
                    >
                      <CheckCircle2 size={14} />
                      <span>Resolve</span>
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Create P0 Escalation Modal */}
      {showCreate && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16,
          }}
        >
          <div className="card" style={{ width: '100%', maxWidth: 520, padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--text)' }}>
                Raise P0 Escalation (4-Hour SLA)
              </h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateEscalation} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 5 }}>
                  ESCALATION TITLE *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Client ad account suspended — urgent fix"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 5 }}>
                    CLIENT ACCOUNT
                  </label>
                  <select
                    value={form.clientId}
                    onChange={(e) => setForm((f) => ({ ...f, clientId: e.target.value }))}
                    style={{ width: '100%', padding: '9px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
                  >
                    <option value="">Internal / General</option>
                    {clients.map((c) => (
                      <option key={c.id || c._id} value={c.id || c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 5 }}>
                    DEPARTMENT
                  </label>
                  <select
                    value={form.departmentId}
                    onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value }))}
                    style={{ width: '100%', padding: '9px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
                  >
                    <option value="">Auto / General</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 5 }}>
                  ASSIGN SPECIALIST *
                </label>
                <select
                  required
                  value={form.assigneeId}
                  onChange={(e) => setForm((f) => ({ ...f, assigneeId: e.target.value }))}
                  style={{ width: '100%', padding: '9px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
                >
                  <option value="">Select employee or dept head...</option>
                  {users.map((u) => (
                    <option key={u.id || u._id} value={u.id || u._id}>
                      {u.full_name || u.name} ({u.department || u.role})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 5 }}>
                  ISSUE DETAILS / ACTION REQUIRED
                </label>
                <textarea
                  rows={3}
                  placeholder="Describe the urgent issue and expected fix..."
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                <button type="button" className="btn-dash-action" onClick={() => setShowCreate(false)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={creating}
                  style={{ background: '#ef4444', borderColor: '#dc2626' }}
                >
                  {creating ? 'Dispatching...' : 'Dispatch P0 Escalation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
