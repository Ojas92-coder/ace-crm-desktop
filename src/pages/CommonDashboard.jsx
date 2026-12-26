import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import { authFetch } from '../utils/api'
import './common-dashboard.css'

const DEPT_COLORS = ['#ea580c', '#7c3aed', '#db2777', '#0284c7', '#16a34a', '#6366f1']

export default function CommonDashboard({ collapsed }) {
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [workFilter, setWorkFilter] = useState('today')
  const [searchTerm, setSearchTerm] = useState('')

  async function loadCommonDashboard() {
    try {
      const res = await authFetch('/api/dashboard/common')
      if (res.ok) {
        setData(await res.json())
      }
    } catch {
      // keep existing data on transient network issue
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadCommonDashboard()
    const onFocus = () => loadCommonDashboard()
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadCommonDashboard()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    const timer = setInterval(loadCommonDashboard, 15000)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
      clearInterval(timer)
    }
  }, [])

  const kpis = data?.kpis || {}
  const escalations = data?.escalations || []
  const q = searchTerm.trim().toLowerCase()
  const clientsDeliverables = (data?.clientsDeliverables || []).filter(
    (c) => !q || String(c.name || '').toLowerCase().includes(q)
  )
  const departmentLoad = data?.departmentLoad || []
  const latestWhatsapp = data?.latestWhatsapp || []
  const workRows = (data?.commonWork?.[workFilter] || []).filter(
    (r) =>
      !q ||
      String(r.clientName || '').toLowerCase().includes(q) ||
      String(r.title || '').toLowerCase().includes(q) ||
      String(r.department || '').toLowerCase().includes(q) ||
      String(r.assignee || '').toLowerCase().includes(q)
  )

  const todayFormatted = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

  const maxDeptOpen = Math.max(1, ...departmentLoad.map((d) => Number(d.openCount || 0)))

  return (
    <div className={`cd-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* 0. Top Executive Header */}
      <header className="cd-header">
        <div>
          <h1>Common dashboard</h1>
          <p>All clients · {todayFormatted}</p>
        </div>
        <div className="cd-header-actions">
          <div className="cd-search-box">
            <Search size={14} className="cd-search-icon" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search client, ticket, task"
              aria-label="Search client, ticket, task"
            />
          </div>
          <button
            type="button"
            className="cd-btn-outline"
            onClick={() => navigate('/worklogs')}
          >
            + Ticket
          </button>
          <button
            type="button"
            className="cd-btn-primary"
            onClick={() => navigate('/worklogs')}
          >
            + New task
          </button>
        </div>
      </header>
      {/* 1. Top Red Escalation Alert Banner */}
      <div className="cd-escalation-banner">
        <div className="cd-esc-left">
          <span className="cd-esc-count">
            {escalations.length} open {escalations.length === 1 ? 'escalation' : 'escalations'}
          </span>
          <span className="cd-esc-items">
            {escalations.length > 0
              ? `${escalations
                  .slice(0, 3)
                  .map((e) => `${e.clientName} ${e.elapsed}`)
                  .join(' · ')} — all managers are reminded every hour`
              : 'All P0 client escalations appear here · SLA: 4h · all managers are reminded every hour'}
          </span>
        </div>
        <button
          type="button"
          className="cd-esc-open-btn"
          onClick={() => navigate('/ace/escalations')}
        >
          Open →
        </button>
      </div>

      {/* 2. Top 5 KPI Cards */}
      <section className="cd-kpi-grid">
        <div className="cd-kpi-card" onClick={() => navigate('/ace/department-boards')}>
          <span className="cd-kpi-label">Open tickets</span>
          <div className="cd-kpi-value">{loading && !data ? '—' : kpis.openTickets ?? 0}</div>
          <span className="cd-kpi-sub green">
            {kpis.whatsappToday ?? 0} new from WhatsApp today
          </span>
        </div>

        <div className="cd-kpi-card" onClick={() => navigate('/ace/my-work')}>
          <span className="cd-kpi-label">Tasks due today</span>
          <div className="cd-kpi-value">{loading && !data ? '—' : kpis.tasksDueToday ?? 0}</div>
          <span className="cd-kpi-sub">across {kpis.activeDepartments ?? 0} departments</span>
        </div>

        <div className="cd-kpi-card" onClick={() => navigate('/approvals')}>
          <span className="cd-kpi-label">Waiting approval</span>
          <div className="cd-kpi-value">{loading && !data ? '—' : kpis.waitingApproval ?? 0}</div>
          <span className="cd-kpi-sub amber">
            {kpis.waitingOver2h ?? 0} with managers 2h+
          </span>
        </div>

        <div className="cd-kpi-card danger" onClick={() => navigate('/ace/escalations')}>
          <span className="cd-kpi-label">Overdue</span>
          <div className="cd-kpi-value">{loading && !data ? '—' : kpis.overdueCount ?? 0}</div>
          <span className="cd-kpi-sub red">
            {escalations.length > 0 ? 'Escalated to management' : 'Needs immediate focus'}
          </span>
        </div>

        <div className="cd-kpi-card" onClick={() => navigate('/ace/done-today')}>
          <span className="cd-kpi-label">Deliverables ({data?.monthLabel || 'Month'})</span>
          <div className="cd-kpi-value">
            {loading && !data ? '—' : kpis.deliverablesDone ?? 0}
            <small>/{kpis.deliverablesTotal ?? 0}</small>
          </div>
          <span className="cd-kpi-sub">
            {kpis.deliverablesPct ?? 0}% done, {kpis.daysLeftInMonth ?? 0} days left
          </span>
        </div>
      </section>

      {/* New Leads (7 days) Full-Width Strip */}
      <div className="cd-leads-strip" onClick={() => navigate('/ace/client-leads-crm')}>
        <span className="cd-kpi-label">New leads (7 days)</span>
        <div className="cd-kpi-value">{loading && !data ? '—' : kpis.newLeads7d ?? 0}</div>
        <span className="cd-kpi-sub">{kpis.goodLeadsPct ?? 0}% marked Good by clients</span>
      </div>

      {/* 3. Middle Two-Column Workspace */}
      <section className="cd-mid-grid">
        {/* Left: Clients — deliverables this month */}
        <div className="cd-panel">
          <div className="cd-panel-head">
            <h2>Clients — deliverables this month</h2>
            <button type="button" className="cd-link-btn" onClick={() => navigate('/clients')}>
              Open a client →
            </button>
          </div>

          <div className="cd-table-wrap">
            <table className="cd-table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Health</th>
                  <th>Posts</th>
                  <th>Reels</th>
                  <th>UGC</th>
                  <th>Open tickets</th>
                  <th>Month progress</th>
                </tr>
              </thead>
              <tbody>
                {clientsDeliverables.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ color: 'var(--muted)', textAlign: 'center', padding: 24 }}>
                      {loading ? 'Loading client deliverables...' : 'No active clients found.'}
                    </td>
                  </tr>
                ) : (
                  clientsDeliverables.map((c) => {
                    const healthClass = String(c.health || 'Green').toLowerCase()
                    return (
                      <tr
                        key={c.id}
                        className="clickable"
                        onClick={() => navigate(`/clients/${c.id}`)}
                      >
                        <td style={{ fontWeight: 700 }}>{c.name}</td>
                        <td>
                          <span className={`cd-health-pill ${healthClass}`}>{c.health}</span>
                        </td>
                        <td>{c.posts?.total ? `${c.posts.done}/${c.posts.total}` : '—'}</td>
                        <td>{c.reels?.total ? `${c.reels.done}/${c.reels.total}` : '—'}</td>
                        <td>{c.ugc?.total ? `${c.ugc.done}/${c.ugc.total}` : '—'}</td>
                        <td style={{ color: c.openTickets >= 5 ? '#dc2626' : 'inherit', fontWeight: c.openTickets >= 5 ? 700 : 500 }}>
                          {c.openTickets}
                        </td>
                        <td>
                          <div className="cd-progress-cell">
                            <div className="cd-progress-track">
                              <div
                                className={`cd-progress-fill ${c.monthProgress < 35 ? 'low' : ''}`}
                                style={{ width: `${Math.min(100, c.monthProgress)}%` }}
                              />
                            </div>
                            <span className="cd-progress-pct">{c.monthProgress}%</span>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Stack: Department Load + Latest from WhatsApp */}
        <div className="cd-right-stack">
          <div className="cd-panel">
            <div className="cd-panel-head">
              <h2>Department load</h2>
              <button
                type="button"
                className="cd-link-btn"
                onClick={() => navigate('/ace/department-boards')}
              >
                Boards →
              </button>
            </div>
            <div className="cd-dept-list">
              {departmentLoad.map((d, idx) => {
                const color = DEPT_COLORS[idx % DEPT_COLORS.length]
                const widthPct = d.openCount > 0 ? Math.max(10, Math.round((d.openCount / maxDeptOpen) * 100)) : 4
                return (
                  <div key={d.id || d.name} className="cd-dept-row">
                    <div className="cd-dept-meta">
                      <span className="cd-dept-name" style={{ color }}>
                        {d.name}
                      </span>
                      <span className="cd-dept-counts">
                        {d.openCount} open · {d.inReviewCount} in review
                      </span>
                    </div>
                    <div className="cd-dept-track">
                      <div
                        className="cd-dept-fill"
                        style={{ width: `${widthPct}%`, background: color }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="cd-panel">
            <div className="cd-panel-head">
              <h2>Latest from WhatsApp</h2>
              <button
                type="button"
                className="cd-link-btn"
                onClick={() => navigate('/ace/whatsapp-inbox')}
              >
                Inbox →
              </button>
            </div>
            {latestWhatsapp.length === 0 ? (
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)' }}>
                No recent WhatsApp client messages.
              </p>
            ) : (
              <div className="cd-wa-list">
                {latestWhatsapp.map((w) => {
                  const tagLower = String(w.tag || '').toLowerCase()
                  const tagClass = tagLower.includes('concern')
                    ? 'concern'
                    : tagLower.includes('approv')
                    ? 'approval'
                    : 'new-work'
                  return (
                    <div
                      key={w.id}
                      className="cd-wa-row"
                      onClick={() => navigate('/ace/whatsapp-inbox')}
                    >
                      <span className={`cd-wa-tag ${tagClass}`}>{w.tag}</span>
                      <span>
                        <strong>{w.clientName}</strong> — {w.body}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4. Bottom Full-Width: Common work — today, all clients */}
      <section className="cd-panel">
        <div className="cd-panel-head">
          <div>
            <h2>Common work — today, all clients</h2>
            <p className="cd-panel-sub">Today&apos;s work across all clients in one list</p>
          </div>
          <div className="cd-work-tabs">
            {[
              { key: 'today', label: 'Today' },
              { key: 'week', label: 'This week' },
              { key: 'overdue', label: 'Overdue' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`cd-work-tab ${workFilter === tab.key ? 'active' : ''}`}
                onClick={() => setWorkFilter(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="cd-table-wrap">
          <table className="cd-table">
            <thead>
              <tr>
                <th>Due</th>
                <th>Client</th>
                <th>Task</th>
                <th>Department</th>
                <th>Assignee</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {workRows.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: 'var(--muted)', textAlign: 'center', padding: 24 }}>
                    No tasks found in this view.
                  </td>
                </tr>
              ) : (
                workRows.map((row) => {
                  const statusCls = String(row.status || 'To do')
                    .toLowerCase()
                    .replace(/\s+/g, '-')
                  return (
                    <tr
                      key={row.id}
                      className="clickable"
                      onClick={() => navigate('/ace/my-work')}
                    >
                      <td style={{ color: row.isOverdue ? '#dc2626' : 'var(--muted)', fontWeight: row.isOverdue ? 700 : 500, whiteSpace: 'nowrap' }}>
                        {row.isOverdue ? `Overdue (${row.dueLabel})` : row.dueLabel}
                      </td>
                      <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{row.clientName}</td>
                      <td>{row.title}</td>
                      <td>
                        <span className="cd-dept-pill">{row.department}</span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{row.assignee}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span className={`cd-status-text ${statusCls}`}>{row.status}</span>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
