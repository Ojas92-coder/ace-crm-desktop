import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import './escalations.css'

function formatSlaDisplay(slaDueAt, nowMs, isResolved) {
  if (isResolved) return { text: 'Resolved', breached: false, sub: 'Closed' }
  if (!slaDueAt) return { text: '4h 00m', breached: false, sub: 'SLA left' }
  const dueMs = new Date(slaDueAt).getTime()
  if (!dueMs || Number.isNaN(dueMs)) return { text: '4h 00m', breached: false, sub: 'SLA left' }

  const diffSec = Math.floor((dueMs - nowMs) / 1000)
  if (diffSec <= 0) {
    const over = Math.abs(diffSec)
    const h = Math.floor(over / 3600)
    const m = Math.floor((over % 3600) / 60)
    return {
      text: `+${h}h ${String(m).padStart(2, '0')}m`,
      breached: true,
      sub: 'SLA breached',
    }
  }
  const h = Math.floor(diffSec / 3600)
  const m = Math.floor((diffSec % 3600) / 60)
  return {
    text: `${h}h ${String(m).padStart(2, '0')}m`,
    breached: false,
    sub: 'SLA left',
  }
}

function formatResolvedDuration(task) {
  const start = task.created_at ? new Date(task.created_at).getTime() : 0
  const end = (task.completed_at || task.updated_at) ? new Date(task.completed_at || task.updated_at).getTime() : 0
  if (!start || !end || end <= start) return 'Resolved'
  const mins = Math.max(1, Math.round((end - start) / 60000))
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return `Resolved in ${h}h ${String(m).padStart(2, '0')}m`
}

function parseEscalationMeta(task) {
  const desc = String(task.description || '')
  const sourceMatch = desc.match(/Source:\s*([^\n·]+)/i)
  const sevMatch = desc.match(/Severity:\s*([^\n·]+)/i)
  const source = sourceMatch ? sourceMatch[1].trim() : 'CRM / WhatsApp'
  const severityRaw = sevMatch ? sevMatch[1].trim() : (task.priority === 'P0' ? 'Critical' : 'High')
  const isCritical = /critical|urgent|p0/i.test(severityRaw)
  return { source, severityLabel: isCritical ? 'CRITICAL' : 'HIGH', isCritical }
}

export default function Escalations({ collapsed }) {
  const currentUser = auth.getUser()
  const currentUserName = currentUser?.fullName || currentUser?.name || currentUser?.username || 'Manager'

  const [escalations, setEscalations] = useState([])
  const [stats, setStats] = useState({ activeCount: 0, breachedCount: 0, unacknowledgedCount: 0, resolvedCount: 0 })
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [search, setSearch] = useState('')
  const [openFilter, setOpenFilter] = useState('all')
  const [busyId, setBusyId] = useState(null)
  const [remindedMap, setRemindedMap] = useState({})
  const [nowMs, setNowMs] = useState(Date.now())
  const [error, setError] = useState('')
  const [formNotice, setFormNotice] = useState(null)

  // Right-side Escalation Reminder Form
  const [clients, setClients] = useState([])
  const [users, setUsers] = useState([])
  const [departments, setDepartments] = useState([])
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({
    clientId: '',
    issue: '',
    source: 'Call',
    severity: 'High — 4h SLA',
    departmentId: '',
    assigneeId: '',
    remindOwner: true,
    remindManagers: true,
    remindFounder: true,
    remindClient: true,
  })

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  async function loadEscalations(silent = false) {
    if (!silent) setLoading(true)
    setError('')
    try {
      const res = await authFetch('/api/tasks/escalations?includeResolved=true')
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

  async function loadLookups() {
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
        const depts = Array.isArray(dData) ? dData : dData?.departments || []
        setDepartments(depts)
        if (depts[0]?.id) {
          setForm((prev) => (prev.departmentId ? prev : { ...prev, departmentId: String(depts[0].id) }))
        }
      }
    } catch {
      // ignore lookup errors
    }
  }

  useEffect(() => {
    loadEscalations()
    loadLookups()
    const poll = setInterval(() => loadEscalations(true), 15000)
    return () => clearInterval(poll)
  }, [])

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
      setError(err.message || 'Acknowledge failed')
    } finally {
      setBusyId(null)
    }
  }

  async function handleRemindNow(task) {
    setBusyId(task.id)
    try {
      const res = await authFetch(`/api/tasks/${task.id}/remind`, { method: 'POST' })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || 'Could not send reminder')
      setRemindedMap((prev) => ({ ...prev, [task.id]: (prev[task.id] || 0) + 1 }))
      setTimeout(() => {
        setRemindedMap((prev) => {
          const next = { ...prev }
          return next
        })
      }, 3000)
    } catch (err) {
      setError(err.message || 'Reminder failed')
    } finally {
      setBusyId(null)
    }
  }

  async function handleMarkResolved(task) {
    setBusyId(task.id)
    try {
      const res = await authFetch(`/api/tasks/${task.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'completed',
          boardColumn: 'done',
          completionRemark: 'P0 Escalation resolved',
        }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.error || 'Could not resolve escalation')
      }
      await loadEscalations(true)
      window.dispatchEvent(new Event('ace-mywork-updated'))
    } catch (err) {
      setError(err.message || 'Resolve failed')
    } finally {
      setBusyId(null)
    }
  }

  async function handleCreateEscalation(e) {
    e.preventDefault()
    if (!form.issue.trim()) {
      setFormNotice({ type: 'err', text: 'Please describe the client issue.' })
      return
    }
    setCreating(true)
    setFormNotice(null)
    try {
      const slaHours = /1h/i.test(form.severity) ? 1 : /2h/i.test(form.severity) ? 2 : 4
      const remindersSummary = [
        form.remindOwner && 'Owner (30m)',
        form.remindManagers && 'Managers (1h)',
        form.remindFounder && 'Founder SLA breach',
        form.remindClient && 'Client update',
      ]
        .filter(Boolean)
        .join(', ')

      const res = await authFetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: form.issue.trim(),
          clientId: form.clientId || null,
          departmentId: form.departmentId || null,
          assigneeId: form.assigneeId || null,
          autoAssign: !form.assigneeId,
          slaHours,
          description: `Source: ${form.source} · Severity: ${form.severity}${remindersSummary ? ` · Reminders: ${remindersSummary}` : ''}`,
          isEscalation: true,
          priority: 'P0',
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to raise escalation')

      setForm((prev) => ({ ...prev, issue: '', assigneeId: '' }))
      setFormNotice({ type: 'ok', text: 'P0 escalation raised & managers notified!' })
      await loadEscalations(true)
      window.dispatchEvent(new Event('ace-mywork-updated'))
      setTimeout(() => setFormNotice(null), 3500)
    } catch (err) {
      setFormNotice({ type: 'err', text: err.message || 'Failed to raise escalation' })
    } finally {
      setCreating(false)
    }
  }

  const { openList, resolvedList } = useMemo(() => {
    const q = search.trim().toLowerCase()
    const matches = (t) =>
      !q ||
      [t.title, t.client_name, t.assignee_name, t.department_name, t.description]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))

    const open = []
    const resolved = []
    for (const t of escalations) {
      if (!matches(t)) continue
      if (t.isResolved) {
        resolved.push(t)
      } else {
        if (openFilter === 'breached' && !t.isBreached) continue
        if (openFilter === 'unack' && t.acknowledgedAt) continue
        if (openFilter === 'critical' && !parseEscalationMeta(t).isCritical) continue
        open.push(t)
      }
    }
    return { openList: open, resolvedList: resolved }
  }, [escalations, search, openFilter])

  return (
    <div className={`esc-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* Clean Page Header */}
      <header className="esc-header">
        <div>
          <div className="esc-title-row">
            <h1>Escalations</h1>
            <span className="esc-sla-pill">P0 FAST LANE · 4H SLA</span>
          </div>
          <p className="esc-subtitle">
            Urgent client issues pinned to top of all boards with live SLA countdown &amp; manager alerts
          </p>
        </div>

        <button
          type="button"
          className="esc-refresh-btn"
          onClick={() => {
            setRefreshing(true)
            loadEscalations(true)
          }}
          disabled={refreshing}
        >
          <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
          <span>{refreshing ? 'Syncing...' : 'Refresh'}</span>
        </button>
      </header>

      {/* Subtle Policy Strip */}
      <div className="esc-policy-strip">
        <div className="esc-policy-icon">
          <AlertTriangle size={16} />
        </div>
        <div>
          <strong>Escalations are P0.</strong> They appear ahead of all other work on department boards.
          Reminders go to the owner every 30 min and to managers every hour until acknowledged &amp; resolved.
          If SLA is breached, Super Admin / Founder receives an instant alert.
        </div>
      </div>

      {/* 4 Balanced KPI Cards */}
      <section className="esc-kpi-grid">
        <div className="esc-kpi-card">
          <div>
            <div className="esc-kpi-label">Open P0</div>
            <div className="esc-kpi-val">{stats.activeCount || 0}</div>
          </div>
          <div className="esc-kpi-icon" style={{ background: 'rgba(234, 88, 12, 0.12)', color: '#ea580c' }}>
            <AlertTriangle size={18} />
          </div>
        </div>

        <div className="esc-kpi-card">
          <div>
            <div className="esc-kpi-label">SLA Breached</div>
            <div className="esc-kpi-val" style={{ color: stats.breachedCount > 0 ? '#dc2626' : 'var(--text)' }}>
              {stats.breachedCount || 0}
            </div>
          </div>
          <div className="esc-kpi-icon" style={{ background: 'rgba(220, 38, 38, 0.12)', color: '#dc2626' }}>
            <ShieldAlert size={18} />
          </div>
        </div>

        <div className="esc-kpi-card">
          <div>
            <div className="esc-kpi-label">Needs Ack</div>
            <div className="esc-kpi-val">{stats.unacknowledgedCount || 0}</div>
          </div>
          <div className="esc-kpi-icon" style={{ background: 'rgba(245, 158, 11, 0.14)', color: '#d97706' }}>
            <Clock size={18} />
          </div>
        </div>

        <div className="esc-kpi-card">
          <div>
            <div className="esc-kpi-label">Resolved</div>
            <div className="esc-kpi-val" style={{ color: '#059669' }}>{stats.resolvedCount || 0}</div>
          </div>
          <div className="esc-kpi-icon" style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#10b981' }}>
            <CheckCircle2 size={18} />
          </div>
        </div>
      </section>

      {error && (
        <div style={{ padding: '10px 14px', borderRadius: 10, background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', color: '#dc2626', fontSize: 13, fontWeight: 600 }}>
          {error}
        </div>
      )}

      <div className="esc-grid">
        {/* Left: Open Escalations + Resolved */}
        <div className="esc-left-col">
          <div className="esc-panel-card">
            <div className="esc-section-head">
              <h2 className="esc-section-title">
                <span>Open Escalations</span>
                <span className="esc-count-chip">{openList.length}</span>
              </h2>
              <div className="esc-head-tools">
                <div className="esc-filter-pills">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'critical', label: 'Critical' },
                    { id: 'breached', label: 'Breached' },
                    { id: 'unack', label: 'Unack' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={`esc-filter-pill ${openFilter === f.id ? 'active' : ''}`}
                      onClick={() => setOpenFilter(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="esc-search">
                  <Search size={13} className="text-muted" />
                  <input
                    type="text"
                    placeholder="Search client, owner, issue..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {loading ? (
              <div className="esc-empty-state" style={{ color: 'var(--muted)' }}>
                Loading P0 escalations...
              </div>
            ) : openList.length === 0 ? (
              <div className="esc-empty-state">
                <div className="esc-empty-icon">
                  <CheckCircle2 size={24} />
                </div>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>
                  No open P0 escalations
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4 }}>
                  All urgent client issues are resolved. Use the form on the right if a new issue comes in.
                </div>
              </div>
            ) : (
              openList.map((task) => {
                const sla = formatSlaDisplay(task.slaDueAt, nowMs, task.isResolved)
                const meta = parseEscalationMeta(task)
                const isBusy = busyId === task.id
                const raisedTime = task.created_at
                  ? new Date(task.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
                  : ''
                const remindCount = remindedMap[task.id] || 0

                return (
                  <div key={task.id} className={`esc-card ${sla.breached ? 'is-breached' : ''}`}>
                    <div className="esc-card-top">
                      <div>
                        <div className="esc-card-badges">
                          <span className={`esc-sev-badge ${meta.isCritical ? 'is-critical' : 'is-high'}`}>
                            {meta.severityLabel}
                          </span>
                          <span className="esc-client-name">{task.client_name || 'Internal Client'}</span>
                          <span className="esc-meta-muted">
                            ESC-{String(task.id).padStart(3, '0')} · via {meta.source}
                          </span>
                        </div>
                        <h3 className="esc-issue-title">&ldquo;{task.title}&rdquo;</h3>
                        <div className="esc-owner-line">
                          Owner: <strong>{task.assignee_name || 'Unassigned'}</strong>
                          {task.department_name ? ` · ${task.department_name}` : ''}
                          {task.createdByName ? ` · raised by ${task.createdByName}` : ''}
                          {raisedTime ? ` at ${raisedTime}` : ''}
                        </div>
                      </div>

                      <div className="esc-sla-box">
                        <div className={`esc-sla-time ${sla.breached ? 'is-breached' : ''}`}>
                          {sla.text}
                        </div>
                        <div className="esc-sla-sub">{sla.sub}</div>
                      </div>
                    </div>

                    <div className="esc-ack-row">
                      <span>Acknowledged by:</span>
                      {task.acknowledgedAt ? (
                        <span className="esc-ack-pill is-done">
                          ✓ {task.acknowledgedByName || 'Manager'}
                        </span>
                      ) : (
                        <span className="esc-ack-pill">Pending acknowledgement</span>
                      )}
                      {task.assignee_name && (!task.acknowledgedByName || task.acknowledgedByName !== task.assignee_name) && (
                        <span className="esc-ack-pill">• {task.assignee_name}</span>
                      )}
                    </div>

                    <div className="esc-card-footer">
                      <span className="esc-meta-muted">
                        {remindCount > 0
                          ? `${remindCount} manual reminder${remindCount > 1 ? 's' : ''} sent just now`
                          : 'Auto-reminders active until resolved'}
                      </span>

                      <div className="esc-actions">
                        {!task.acknowledgedAt && (
                          <button
                            type="button"
                            className="esc-btn-ack"
                            disabled={isBusy}
                            onClick={() => handleAcknowledge(task)}
                          >
                            Acknowledge as {currentUserName.split(' ')[0]}
                          </button>
                        )}
                        <button
                          type="button"
                          className="esc-btn-remind"
                          disabled={isBusy}
                          onClick={() => handleRemindNow(task)}
                        >
                          <BellRing size={12} />
                          <span>Remind now</span>
                        </button>
                        <button
                          type="button"
                          className="esc-btn-resolve"
                          disabled={isBusy}
                          onClick={() => handleMarkResolved(task)}
                        >
                          Mark resolved
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {/* Resolved Section */}
          <div className="esc-panel-card">
            <div className="esc-section-head">
              <h2 className="esc-section-title">
                <span>Resolved</span>
                <span className="esc-count-chip">{resolvedList.length}</span>
              </h2>
            </div>
            {resolvedList.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>No resolved escalations yet.</div>
            ) : (
              resolvedList.slice(0, 6).map((task) => (
                <div key={task.id} className="esc-resolved-row">
                  <div>
                    <strong style={{ color: 'var(--text)' }}>{task.client_name || 'Client'}</strong>
                    <span style={{ color: 'var(--muted)' }}> · {task.title}</span>
                  </div>
                  <span className="esc-resolved-time">{formatResolvedDuration(task)}</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Escalation Reminder Form */}
        <aside className="esc-form-card">
          <div className="esc-form-head">
            <div className="esc-form-icon">
              <ShieldAlert size={18} />
            </div>
            <div>
              <h3 className="esc-form-title">Raise escalation</h3>
              <p className="esc-form-sub">Log call, WhatsApp, or meeting escalations</p>
            </div>
          </div>

          {formNotice && (
            <div
              style={{
                marginBottom: 12,
                padding: '8px 11px',
                borderRadius: 8,
                fontSize: 12.5,
                fontWeight: 600,
                background: formNotice.type === 'err' ? 'rgba(220,38,38,0.1)' : 'rgba(16,185,129,0.12)',
                color: formNotice.type === 'err' ? '#dc2626' : '#059669',
              }}
            >
              {formNotice.text}
            </div>
          )}

          <form className="esc-form" onSubmit={handleCreateEscalation}>
            <div className="esc-field">
              <label>Client</label>
              <select value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })}>
                <option value="">Choose client</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div className="esc-field">
              <label>What the client said *</label>
              <textarea
                placeholder="Describe the issue in the client's words..."
                value={form.issue}
                onChange={(e) => setForm({ ...form, issue: e.target.value })}
                required
              />
            </div>

            <div className="esc-field-grid">
              <div className="esc-field">
                <label>Source</label>
                <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
                  <option value="Call">Call</option>
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Meeting">Meeting</option>
                  <option value="Email">Email</option>
                </select>
              </div>

              <div className="esc-field">
                <label>Severity</label>
                <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
                  <option value="High — 4h SLA">High — 4h SLA</option>
                  <option value="Critical — 2h SLA">Critical — 2h SLA</option>
                  <option value="Urgent — 1h SLA">Urgent — 1h SLA</option>
                </select>
              </div>
            </div>

            <div className="esc-field-grid">
              <div className="esc-field">
                <label>Department</label>
                <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
                  <option value="">All / Auto</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>

              <div className="esc-field">
                <label>Owner</label>
                <select value={form.assigneeId} onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}>
                  <option value="">Auto (least busy)</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>{u.fullName || u.name || u.username}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="esc-reminders-box">
              <div className="esc-reminders-title">Reminders</div>
              <div className="esc-reminders-grid">
                <label className="esc-check-item">
                  <input
                    type="checkbox"
                    checked={form.remindOwner}
                    onChange={(e) => setForm({ ...form, remindOwner: e.target.checked })}
                  />
                  <span>Owner (30m)</span>
                </label>
                <label className="esc-check-item">
                  <input
                    type="checkbox"
                    checked={form.remindManagers}
                    onChange={(e) => setForm({ ...form, remindManagers: e.target.checked })}
                  />
                  <span>Managers (1h)</span>
                </label>
                <label className="esc-check-item">
                  <input
                    type="checkbox"
                    checked={form.remindFounder}
                    onChange={(e) => setForm({ ...form, remindFounder: e.target.checked })}
                  />
                  <span>Founder SLA alert</span>
                </label>
                <label className="esc-check-item">
                  <input
                    type="checkbox"
                    checked={form.remindClient}
                    onChange={(e) => setForm({ ...form, remindClient: e.target.checked })}
                  />
                  <span>Client update</span>
                </label>
              </div>
            </div>

            <button type="submit" className="esc-btn-submit" disabled={creating}>
              {creating ? 'Raising escalation...' : 'Raise escalation & notify managers'}
            </button>
          </form>
        </aside>
      </div>
    </div>
  )
}
