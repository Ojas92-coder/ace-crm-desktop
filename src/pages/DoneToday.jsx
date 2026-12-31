import React, { useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Calendar,
  RefreshCw,
  Search,
  Users,
  Building2,
  AlertTriangle,
  Clock,
  Filter,
} from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import '../components/dashboard.css'

function getLocalDateStr(offsetDays = 0) {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function formatDateTime(raw) {
  if (!raw) return '—'
  const dt = new Date(raw)
  if (Number.isNaN(dt.getTime())) return '—'
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
}

export default function DoneToday({ collapsed }) {
  const todayStr = useMemo(() => getLocalDateStr(0), [])
  const yesterdayStr = useMemo(() => getLocalDateStr(-1), [])

  const [dateFilter, setDateFilter] = useState(todayStr) // 'YYYY-MM-DD' | 'all'
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [tasks, setTasks] = useState([])
  const [stats, setStats] = useState({ tasksDone: 0, escalationsClosed: 0, clientsServed: 0 })
  const [byPerson, setByPerson] = useState({})
  const [error, setError] = useState('')

  async function loadDoneTasks(targetDate = dateFilter, silent = false) {
    if (!silent) setLoading(true)
    setError('')
    try {
      const res = await authFetch(`/api/tasks/done-today?date=${encodeURIComponent(targetDate)}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Failed to load completed tasks')
      }
      const list = Array.isArray(data.tasks) ? data.tasks : []
      setTasks(list)
      setStats(data.stats || { tasksDone: 0, escalationsClosed: 0, clientsServed: 0 })
      setByPerson(data.byPerson || {})
      if (targetDate === todayStr) {
        const currentUser = auth.getUser()
        const seenKey = `ace_done_today_seen_${currentUser?.id || 'u'}_${todayStr}`
        const totalDone = Number(data?.stats?.tasksDone ?? list.length ?? 0)
        localStorage.setItem(seenKey, String(totalDone))
        window.dispatchEvent(new CustomEvent('ace-donetoday-updated', { detail: { count: 0 } }))
      }
    } catch (err) {
      setError(err.message || 'Could not load completed tasks')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadDoneTasks(dateFilter)
  }, [dateFilter])

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return tasks
    return tasks.filter((t) =>
      [t.title, t.client_name, t.assignee_name, t.department_name, t.approved_by_name, t.completion_remark]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    )
  }, [tasks, search])

  const personEntries = useMemo(
    () => Object.entries(byPerson).sort((a, b) => b[1] - a[1]),
    [byPerson]
  )

  const activeLabel =
    dateFilter === 'all'
      ? 'All Completed Records'
      : dateFilter === todayStr
      ? `Today (${todayStr})`
      : dateFilter === yesterdayStr
      ? `Yesterday (${yesterdayStr})`
      : dateFilter

  return (
    <div className={`dash-page-wrapper ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px' }}>
      <header className="page-header-v2" style={{ marginBottom: 20 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Done Today</h1>
            <span className="page-count-badge" style={{ background: 'rgba(16, 185, 129, 0.14)', color: '#10b981' }}>
              {activeLabel}
            </span>
          </div>
          <p className="page-subtitle">
            Completed & approved deliverables for today, with date filter to inspect any previous day&apos;s output
          </p>
        </div>

        <div className="page-header-actions" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button
            type="button"
            className="btn-dash-action"
            onClick={() => {
              setRefreshing(true)
              loadDoneTasks(dateFilter, true)
            }}
            disabled={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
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
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              background: 'rgba(16, 185, 129, 0.14)',
              color: '#10b981',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CheckCircle2 size={20} />
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>TASKS COMPLETED</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--text)' }}>{stats.tasksDone || 0}</div>
          </div>
        </div>

        <div className="card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              background: 'rgba(79, 70, 229, 0.14)',
              color: 'var(--accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Building2 size={20} />
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>CLIENTS SERVED</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--text)' }}>{stats.clientsServed || 0}</div>
          </div>
        </div>

        <div className="card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              background: 'rgba(245, 158, 11, 0.14)',
              color: '#f59e0b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AlertTriangle size={20} />
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>ESCALATIONS CLOSED</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--text)' }}>{stats.escalationsClosed || 0}</div>
          </div>
        </div>

        <div className="card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              background: 'rgba(139, 92, 246, 0.14)',
              color: '#8b5cf6',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Users size={20} />
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>TEAM CONTRIBUTORS</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--text)' }}>{personEntries.length}</div>
          </div>
        </div>
      </div>

      {/* Date Filter & Search Bar */}
      <div
        className="card"
        style={{
          padding: '14px 16px',
          marginBottom: 18,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>
            <Filter size={14} /> Date:
          </span>
          <button
            type="button"
            onClick={() => setDateFilter(todayStr)}
            style={{
              padding: '7px 13px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: dateFilter === todayStr ? 'var(--accent)' : 'var(--bg-elevated)',
              color: dateFilter === todayStr ? '#ffffff' : 'var(--text)',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setDateFilter(yesterdayStr)}
            style={{
              padding: '7px 13px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: dateFilter === yesterdayStr ? 'var(--accent)' : 'var(--bg-elevated)',
              color: dateFilter === yesterdayStr ? '#ffffff' : 'var(--text)',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Yesterday
          </button>
          <button
            type="button"
            onClick={() => setDateFilter('all')}
            style={{
              padding: '7px 13px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: dateFilter === 'all' ? 'var(--accent)' : 'var(--bg-elevated)',
              color: dateFilter === 'all' ? '#ffffff' : 'var(--text)',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            All Dates
          </button>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--bg-elevated)',
            }}
          >
            <Calendar size={14} className="text-muted" />
            <input
              type="date"
              value={dateFilter === 'all' ? '' : dateFilter}
              max={todayStr}
              onChange={(e) => {
                if (e.target.value) setDateFilter(e.target.value)
              }}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--text)',
                fontSize: 13,
                outline: 'none',
                cursor: 'pointer',
              }}
              title="Pick any date to view completed tasks"
            />
          </div>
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
            minWidth: 250,
          }}
        >
          <Search size={14} className="text-muted" />
          <input
            type="text"
            placeholder="Search task, client, or assignee..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              border: 'none',
              background: 'transparent',
              color: 'var(--text)',
              fontSize: 13,
              outline: 'none',
              width: '100%',
            }}
          />
        </div>
      </div>

      {/* Contributor Breakdown */}
      {personEntries.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {personEntries.map(([name, count]) => (
            <span
              key={name}
              style={{
                padding: '5px 11px',
                borderRadius: 999,
                border: '1px solid var(--border)',
                background: 'var(--card)',
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--text)',
              }}
            >
              {name}: <strong style={{ color: '#10b981' }}>{count}</strong>
            </span>
          ))}
        </div>
      )}

      {error && (
        <div className="card" style={{ padding: 14, marginBottom: 16, borderColor: '#ef4444', color: '#ef4444' }}>
          {error}
        </div>
      )}

      {/* Completed Tasks Table */}
      <div className="card" style={{ overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
            Loading completed tasks...
          </div>
        ) : filteredTasks.length === 0 ? (
          <div style={{ padding: 52, textAlign: 'center', color: 'var(--muted)' }}>
            <CheckCircle2 size={32} style={{ marginBottom: 10, opacity: 0.45 }} />
            <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
              No completed tasks found for {activeLabel}
            </div>
            <div style={{ fontSize: 13 }}>
              Try choosing another date from the date picker or switch to &quot;All Dates&quot;.
            </div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-elevated)' }}>
                  <th style={{ padding: '12px 16px', fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>CLIENT</th>
                  <th style={{ padding: '12px 16px', fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>DELIVERABLE / TASK</th>
                  <th style={{ padding: '12px 16px', fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>DEPARTMENT</th>
                  <th style={{ padding: '12px 16px', fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>ASSIGNEE</th>
                  <th style={{ padding: '12px 16px', fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>STATUS</th>
                  <th style={{ padding: '12px 16px', fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>COMPLETED AT</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.map((t) => (
                  <tr key={t.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '13px 16px', fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
                      {t.client_name || 'Internal'}
                    </td>
                    <td style={{ padding: '13px 16px', fontSize: 13, color: 'var(--text)' }}>
                      <div style={{ fontWeight: 600 }}>{t.title}</div>
                      {t.completion_remark && (
                        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                          {t.completion_remark}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '13px 16px', fontSize: 13, color: 'var(--muted)' }}>
                      {t.department_name || 'General'}
                    </td>
                    <td style={{ padding: '13px 16px', fontSize: 13, color: 'var(--text)' }}>
                      {t.assignee_name || 'Unassigned'}
                      {t.approved_by_name && (
                        <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                          Approved by {t.approved_by_name}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '13px 16px' }}>
                      <span
                        style={{
                          padding: '4px 10px',
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 700,
                          background: 'rgba(16, 185, 129, 0.14)',
                          color: '#10b981',
                          textTransform: 'uppercase',
                        }}
                      >
                        {t.board_column === 'done'
                          ? (t.approved_by || t.approved_by_name ? 'Approved' : 'Completed')
                          : (t.status || 'Done')}
                      </span>
                    </td>
                    <td style={{ padding: '13px 16px', fontSize: 12, color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Clock size={12} />
                        {formatDateTime(t.done_at || t.approved_at || t.completed_at || t.updated_at)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
