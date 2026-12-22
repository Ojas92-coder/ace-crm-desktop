import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ShieldAlert,
  Lock,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Users,
  X,
  Activity,
  UserCheck
} from 'lucide-react'
import { authFetch } from '../utils/api'
import MetricsChart from '../components/MetricsChart'
import './security-logs.css'
import '../components/dashboard.css'

function formatDate(value) {
  if (!value) return '-'
  try {
    return new Date(value).toLocaleString()
  } catch (e) {
    return value
  }
}

function userLabel(user) {
  if (!user) return 'System / Anonymous'
  return user.username || user.email || user._id || 'User'
}

function userKey(user) {
  return user?._id || user?.email || 'system'
}

function shortDate(value) {
  const date = new Date(value)
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function buildUserGroups(events) {
  const groups = new Map()

  events.forEach(event => {
    const key = userKey(event.userId)
    const existing = groups.get(key) || {
      key,
      user: event.userId,
      total: 0,
      success: 0,
      failed: 0,
      logins: 0,
      lastEventAt: null,
      recentEvents: []
    }

    existing.total += 1
    if (event.success) existing.success += 1
    else existing.failed += 1
    if (event.action === 'auth.login') existing.logins += 1
    if (!existing.lastEventAt || new Date(event.createdAt) > new Date(existing.lastEventAt)) {
      existing.lastEventAt = event.createdAt
    }
    existing.recentEvents.push(event)
    groups.set(key, existing)
  })

  return Array.from(groups.values())
    .map(group => ({
      ...group,
      recentEvents: group.recentEvents.slice(0, 3),
      successRate: group.total ? Math.round((group.success / group.total) * 100) : 0
    }))
    .sort((a, b) => b.total - a.total)
}

function buildPerformanceData(events) {
  const days = []
  const today = new Date()

  for (let i = 6; i >= 0; i -= 1) {
    const date = new Date(today)
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() - i)
    days.push({
      key: date.toISOString().slice(0, 10),
      label: shortDate(date),
      total: 0,
      failed: 0
    })
  }

  const lookup = new Map(days.map(day => [day.key, day]))
  events.forEach(event => {
    if (!event.createdAt) return
    const key = new Date(event.createdAt).toISOString().slice(0, 10)
    const day = lookup.get(key)
    if (!day) return
    day.total += 1
    if (!event.success) day.failed += 1
  })

  return {
    labels: days.map(day => day.label),
    datasets: [
      {
        label: 'Total Events',
        data: days.map(day => day.total),
        borderColor: '#0284c7',
        backgroundColor: 'rgba(2, 132, 199, 0.12)',
        borderWidth: 2,
        tension: 0.35,
        fill: true,
        pointRadius: 3
      },
      {
        label: 'Security Failures',
        data: days.map(day => day.failed),
        borderColor: '#ef4444',
        backgroundColor: 'rgba(239, 68, 68, 0.1)',
        borderWidth: 2,
        tension: 0.35,
        fill: true,
        pointRadius: 3
      }
    ]
  }
}

function visibleSecurityEvents(items) {
  return items.filter(event => event.action !== 'auth.refresh')
}

export default function SecurityLogs({ collapsed }) {
  const navigate = useNavigate()
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [selectedUser, setSelectedUser] = useState(null)
  const [selectedUserEvents, setSelectedUserEvents] = useState([])
  const [userLoading, setUserLoading] = useState(false)
  const [userError, setUserError] = useState('')

  async function loadEvents() {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({ limit: '200' })
      if (filter === 'failed') params.set('success', 'false')
      if (filter === 'login') params.set('action', 'auth.login')
      if (filter === 'failed-login') params.set('action', 'auth.login_failed')

      const res = await authFetch(`/api/security/events?${params.toString()}`)
      if (!res.ok) {
        const text = await res.text()
        throw new Error(text || 'Failed to load security logs')
      }
      const data = await res.json()
      setEvents(visibleSecurityEvents(data))
    } catch (err) {
      setError(err.message || 'Failed to load security logs')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadEvents()
  }, [filter])

  const handleRefresh = async () => {
    setRefreshing(true)
    await loadEvents()
  }

  const userGroups = useMemo(() => buildUserGroups(events), [events])
  const performanceData = useMemo(() => buildPerformanceData(events), [events])

  const totalEvents = events.length
  const successEvents = events.filter(e => e.success).length
  const failedEvents = events.filter(e => !e.success).length
  const successRate = totalEvents ? Math.round((successEvents / totalEvents) * 100) : 100

  async function openUserDetails(user) {
    if (!user?._id) return
    setSelectedUser(user)
    setSelectedUserEvents([])
    setUserError('')
    setUserLoading(true)

    try {
      const [userRes, eventsRes] = await Promise.all([
        authFetch(`/api/users/${user._id}`),
        authFetch(`/api/security/events?userId=${user._id}&limit=500`)
      ])

      if (!userRes.ok) {
        const text = await userRes.text()
        throw new Error(text || 'Failed to load user details')
      }
      if (!eventsRes.ok) {
        const text = await eventsRes.text()
        throw new Error(text || 'Failed to load user events')
      }

      setSelectedUser(await userRes.json())
      const events = await eventsRes.json()
      setSelectedUserEvents(visibleSecurityEvents(events))
    } catch (err) {
      setUserError(err.message || 'Failed to load user activity')
    } finally {
      setUserLoading(false)
    }
  }

  function closeUserDetails() {
    setSelectedUser(null)
    setSelectedUserEvents([])
    setUserError('')
  }

  return (
    <div className={`security-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* 1. Modern Page Header */}
      <header className="page-header-v2">
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Security Audit & Access Logs</h1>
            <span className="page-count-badge">SUPERADMIN CONSOLE</span>
          </div>
          <p className="page-subtitle">
            Cryptographic audit trail for authentication events, protected actions, and API permission failures
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-dash-action"
            onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))}
            title="Ask Ace AI to analyze security telemetry"
          >
            <Sparkles size={15} strokeWidth={2.4} color="#f59e0b" />
            <span>✦ Ask Ace AI</span>
          </button>

          <button
            type="button"
            className="btn-dash-action"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Refresh security telemetry"
          >
            <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* 2. Top Executive KPI Ribbon */}
      <section className="dash-kpi-ribbon" style={{ marginBottom: 24 }}>
        <div className="kpi-card card-indigo">
          <div className="kpi-icon-wrap icon-indigo">
            <Activity size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Recorded Events</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{totalEvents}</span>
              <span className="kpi-sub-badge badge-active">{successRate}% Verified</span>
            </div>
            <span className="kpi-footer-note">Telemetry ingested in audit buffer</span>
          </div>
        </div>

        <div className="kpi-card card-emerald">
          <div className="kpi-icon-wrap icon-emerald">
            <CheckCircle2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Authorized Access</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{successEvents}</span>
              <span className="kpi-sub-badge badge-emerald">Allowed</span>
            </div>
            <span className="kpi-footer-note">Passed permission verification</span>
          </div>
        </div>

        <div className={`kpi-card card-rose ${failedEvents > 0 ? 'kpi-alert-pulse' : ''}`}>
          <div className="kpi-icon-wrap icon-rose">
            <AlertTriangle size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Security Violations</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{failedEvents}</span>
              {failedEvents > 0 ? (
                <span className="kpi-sub-badge badge-danger">Investigate</span>
              ) : (
                <span className="kpi-sub-badge badge-success">0 Breaches</span>
              )}
            </div>
            <span className="kpi-footer-note">Failed logins and 401/403 rejections</span>
          </div>
        </div>

        <div className="kpi-card card-purple">
          <div className="kpi-icon-wrap icon-purple">
            <Users size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Monitored Identities</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{userGroups.length}</span>
              <span className="kpi-sub-badge badge-purple">Active Principals</span>
            </div>
            <span className="kpi-footer-note">User and service accounts traced</span>
          </div>
        </div>
      </section>

      {/* 3. Filter Toolbar */}
      <div className="clients-filter-bar">
        <div className="clients-status-tabs">
          <button
            type="button"
            className={`filter-pill ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            <span>All Telemetry</span>
          </button>
          <button
            type="button"
            className={`filter-pill ${filter === 'failed' ? 'active' : ''}`}
            onClick={() => setFilter('failed')}
          >
            <span>Failed Events</span>
          </button>
          <button
            type="button"
            className={`filter-pill ${filter === 'login' ? 'active' : ''}`}
            onClick={() => setFilter('login')}
          >
            <span>All Logins</span>
          </button>
          <button
            type="button"
            className={`filter-pill ${filter === 'failed-login' ? 'active' : ''}`}
            onClick={() => setFilter('failed-login')}
          >
            <span>Failed Logins</span>
          </button>
        </div>
      </div>

      {error && <div className="security-error">{error}</div>}

      {loading && (
        <div className="dash-loading-card" style={{ padding: '60px 20px' }}>
          <div className="dash-spinner"></div>
          <p>Querying security log buffer...</p>
        </div>
      )}

      {!loading && !events.length && !error && (
        <div className="empty-sub-state" style={{ padding: '60px 20px', background: 'var(--panel)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)' }}>
          <CheckCircle2 size={36} color="#10b981" />
          <h4>No security incidents found</h4>
          <p>The audit pipeline reports zero warnings or failed requests for this criteria.</p>
        </div>
      )}

      {!loading && events.length > 0 && (
        <>
          <section className="security-overview">
            <div className="security-user-cards">
              <div className="security-section-title">
                <h4>Principal Security Cards</h4>
                <span className="pill-count">{userGroups.length} users</span>
              </div>

              <div className="security-card-grid">
                {userGroups.map(group => (
                  <article className="security-user-card" key={group.key}>
                    <div className="security-card-head">
                      <div>
                        <h3>{userLabel(group.user)}</h3>
                        <p>{group.user?.email || 'System or anonymous activity'}</p>
                      </div>
                      {group.user?._id && (
                        <button
                          type="button"
                          className="btn-dash-action"
                          style={{ padding: '4px 10px', fontSize: 11 }}
                          onClick={() => openUserDetails(group.user)}
                        >
                          Audit Details
                        </button>
                      )}
                    </div>

                    <div className="security-card-metrics">
                      <div>
                        <span>Total</span>
                        <strong>{group.total}</strong>
                      </div>
                      <div>
                        <span>Success</span>
                        <strong>{group.successRate}%</strong>
                      </div>
                      <div>
                        <span>Failed</span>
                        <strong style={{ color: group.failed > 0 ? '#ef4444' : 'inherit' }}>{group.failed}</strong>
                      </div>
                      <div>
                        <span>Logins</span>
                        <strong>{group.logins}</strong>
                      </div>
                    </div>

                    <div className="security-card-progress" aria-label={`${group.successRate}% successful events`}>
                      <span style={{ width: `${group.successRate}%` }} />
                    </div>

                    <div className="security-card-events">
                      <span>Recent audit entries</span>
                      {group.recentEvents.map(event => (
                        <div key={event._id}>
                          <strong>{event.action}</strong>
                          <em>{formatDate(event.createdAt)}</em>
                        </div>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            </div>

            <aside className="security-performance">
              <div className="security-section-title">
                <h4>7-Day Threat & Event Timeline</h4>
                <span className="card-badge-soft">Activity Stream</span>
              </div>
              <div className="security-chart">
                <MetricsChart labels={performanceData.labels} datasets={performanceData.datasets} />
              </div>
            </aside>
          </section>

          <div className="security-section-title security-table-title">
            <h4>Live Security Event Stream</h4>
            <span className="pill-count">{events.length} records</span>
          </div>

          <div className="security-table-wrap">
            <table className="security-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Action</th>
                  <th>Identity</th>
                  <th>Status</th>
                  <th>Route / Endpoint</th>
                  <th>IP Address</th>
                </tr>
              </thead>
              <tbody>
                {events.map(event => (
                  <tr key={event._id}>
                    <td>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{formatDate(event.createdAt)}</span>
                    </td>
                    <td>
                      <span className="security-action">{event.action}</span>
                      {event.resource && <span className="security-resource">{event.resource}</span>}
                    </td>
                    <td>
                      {event.userId?._id ? (
                        <button
                          type="button"
                          className="btn-dash-action"
                          style={{ padding: '2px 8px', fontSize: 11.5 }}
                          onClick={() => openUserDetails(event.userId)}
                        >
                          {userLabel(event.userId)}
                        </button>
                      ) : (
                        <span style={{ color: 'var(--muted)', fontSize: 12 }}>{userLabel(event.userId)}</span>
                      )}
                    </td>
                    <td>
                      <span className={event.success ? 'status-ok' : 'status-fail'}>
                        {event.success ? 'Success' : 'Failed'} {event.statusCode ? `(${event.statusCode})` : ''}
                      </span>
                    </td>
                    <td className="security-path">
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>{event.method || ''} {event.path || ''}</span>
                    </td>
                    <td>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>{event.ip || '-'}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {selectedUser && (
        <div className="security-drawer-backdrop" onClick={closeUserDetails}>
          <aside className="security-drawer" onClick={e => e.stopPropagation()}>
            <div className="security-drawer-header">
              <div>
                <h3>{userLabel(selectedUser)}</h3>
                <p>{selectedUser.email || 'No email available'}</p>
              </div>
              <button
                type="button"
                className="btn-close-quick"
                onClick={closeUserDetails}
                aria-label="Close user details"
              >
                <X size={18} />
              </button>
            </div>

            {userLoading && (
              <div className="dash-loading-card" style={{ padding: '40px 20px' }}>
                <div className="dash-spinner"></div>
                <p>Loading user activity...</p>
              </div>
            )}
            {userError && <div className="security-error">{userError}</div>}

            {!userLoading && !userError && (
              <>
                <section className="security-user-grid">
                  <div>
                    <span>Username</span>
                    <strong>{selectedUser.username || '-'}</strong>
                  </div>
                  <div>
                    <span>Full Name</span>
                    <strong>{selectedUser.fullName || '-'}</strong>
                  </div>
                  <div>
                    <span>Email</span>
                    <strong>{selectedUser.email || '-'}</strong>
                  </div>
                  <div>
                    <span>Contact</span>
                    <strong>{selectedUser.contactNumber || '-'}</strong>
                  </div>
                  <div>
                    <span>Roles</span>
                    <strong>{(selectedUser.roles || []).join(', ') || '-'}</strong>
                  </div>
                  <div>
                    <span>User Type</span>
                    <strong>{selectedUser.type || '-'}</strong>
                  </div>
                  <div>
                    <span>Last Login</span>
                    <strong>{formatDate(selectedUser.lastLoginAt)}</strong>
                  </div>
                  <div>
                    <span>Last Seen</span>
                    <strong>{formatDate(selectedUser.lastSeenAt)}</strong>
                  </div>
                  <div>
                    <span>Login Count</span>
                    <strong>{selectedUser.loginCount ?? 0}</strong>
                  </div>
                  <div>
                    <span>Failed Logins</span>
                    <strong>{selectedUser.failedLoginAttempts ?? 0}</strong>
                  </div>
                </section>

                <section className="security-user-events">
                  <div className="security-section-title">
                    <h4>All Recorded CRM Events</h4>
                    <span className="pill-count">{selectedUserEvents.length} events</span>
                  </div>

                  {selectedUserEvents.length === 0 ? (
                    <div className="empty-sub-state" style={{ padding: '30px 10px' }}>
                      <p>No recorded events for this user yet.</p>
                    </div>
                  ) : (
                    <div className="security-event-list">
                      {selectedUserEvents.map(event => (
                        <div className="security-event-item" key={event._id}>
                          <div>
                            <strong>{event.action}</strong>
                            <span>{formatDate(event.createdAt)}</span>
                          </div>
                          <div className="security-event-meta">
                            <span className={event.success ? 'status-ok' : 'status-fail'}>
                              {event.success ? 'Success' : 'Failed'} {event.statusCode ? `(${event.statusCode})` : ''}
                            </span>
                            <span>{event.method || ''} {event.path || ''}</span>
                            <span>IP: {event.ip || '-'}</span>
                          </div>
                          {event.details && (
                            <pre>{JSON.stringify(event.details, null, 2)}</pre>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  )
}
