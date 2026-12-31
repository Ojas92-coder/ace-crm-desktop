import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ShieldAlert,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Users,
  Activity,
  Search,
  Clock,
  Calendar,
  User,
  Briefcase,
  Mail,
  Phone,
  Globe,
  Eye,
  ChevronDown,
  ChevronRight,
  Radio,
  ArrowLeft
} from 'lucide-react'
import { authFetch } from '../utils/api'
import MetricsChart from '../components/MetricsChart'
import './security-logs.css'
import '../components/dashboard.css'

function formatDateTime(value) {
  if (!value) return '-'
  try {
    return new Date(value).toLocaleString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  } catch {
    return String(value)
  }
}

function formatRelative(value) {
  if (!value) return 'Never'
  const diffMs = Date.now() - new Date(value).getTime()
  if (Number.isNaN(diffMs) || diffMs < 0) return 'Just now'
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  return `${days}d ago`
}

function shortDate(value) {
  const date = new Date(value)
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function toLocalInputValue(date) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function userDisplayName(u) {
  if (!u) return 'System / Anonymous'
  return u.full_name || u.name || u.username || u.email || `User #${u.id}`
}

function initialsOf(name) {
  const parts = String(name || 'U').trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  return String(name || 'U').slice(0, 2).toUpperCase()
}

function cleanRoleLabel(role) {
  if (!role) return 'User'
  return String(role)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function formatEventSummary(event) {
  if (event.summary) return event.summary
  if (event.details?.summary) return event.details.summary
  if (event.action === 'auth.login') return 'Signed into Ace OS'
  if (event.action === 'auth.login_failed') return 'Failed login attempt'
  if (event.method && event.path) return `${event.method} ${event.path}`
  return event.action || 'Activity recorded'
}

export default function SecurityLogs({ collapsed }) {
  const [users, setUsers] = useState([])
  const [events, setEvents] = useState([])
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [loadingEvents, setLoadingEvents] = useState(true)
  const [usersError, setUsersError] = useState('')
  const [eventsError, setEventsError] = useState('')

  // Directory filters
  const [userTypeTab, setUserTypeTab] = useState('all') // 'all' | 'employee' | 'client'
  const [personSearch, setPersonSearch] = useState('')
  const [selectedUserId, setSelectedUserId] = useState(null)

  // Timeline / event filters
  const [datePreset, setDatePreset] = useState('all') // 'today' | 'yesterday' | '24h' | '7d' | 'all' | 'custom'
  const [fromDt, setFromDt] = useState('')
  const [toDt, setToDt] = useState('')
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'success' | 'failed' | 'login' | 'visits'
  const [eventSearch, setEventSearch] = useState('')
  const [expandedEventId, setExpandedEventId] = useState(null)
  const [liveRefresh, setLiveRefresh] = useState(true)

  const applyDatePreset = (preset) => {
    setDatePreset(preset)
    const now = new Date()
    if (preset === 'all') {
      setFromDt('')
      setToDt('')
      return
    }
    if (preset === 'today') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0)
      setFromDt(toLocalInputValue(start))
      setToDt(toLocalInputValue(now))
      return
    }
    if (preset === 'yesterday') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0)
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59)
      setFromDt(toLocalInputValue(start))
      setToDt(toLocalInputValue(end))
      return
    }
    if (preset === '24h') {
      const start = new Date(now.getTime() - 24 * 60 * 60 * 1000)
      setFromDt(toLocalInputValue(start))
      setToDt(toLocalInputValue(now))
      return
    }
    if (preset === '7d') {
      const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
      setFromDt(toLocalInputValue(start))
      setToDt(toLocalInputValue(now))
    }
  }

  const loadUsers = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoadingUsers(true)
      setUsersError('')
    }
    try {
      const res = await authFetch('/api/security/users-activity')
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.message || `Directory API ${res.status}`)
      setUsers(Array.isArray(data.users) ? data.users : [])
      setUsersError('')
    } catch (err) {
      if (!silent) setUsersError(err.message || 'Unable to load users')
    } finally {
      if (!silent) setLoadingUsers(false)
    }
  }, [])

  const loadEvents = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoadingEvents(true)
      setEventsError('')
    }
    try {
      const params = new URLSearchParams()
      params.set('limit', '500')
      if (selectedUserId) params.set('userId', String(selectedUserId))
      if (!selectedUserId && userTypeTab !== 'all') params.set('userType', userTypeTab)
      if (statusFilter === 'success') params.set('success', '1')
      if (statusFilter === 'failed') params.set('success', '0')
      if (statusFilter === 'login') params.set('resource', 'auth')
      if (statusFilter === 'visits') params.set('action', 'page.visit')
      if (statusFilter === 'security') params.set('resource', 'security')
      if (fromDt) {
        const d = new Date(fromDt)
        if (!Number.isNaN(d.getTime())) params.set('from', d.toISOString())
      }
      if (toDt) {
        const d = new Date(toDt)
        if (!Number.isNaN(d.getTime())) params.set('to', d.toISOString())
      }
      if (eventSearch.trim()) params.set('search', eventSearch.trim())

      const res = await authFetch(`/api/security/events?${params.toString()}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.message || `Events API ${res.status}`)
      setEvents(Array.isArray(data.events) ? data.events : [])
      setEventsError('')
    } catch (err) {
      if (!silent) setEventsError(err.message || 'Unable to load activity logs')
      if (!silent) setEvents([])
    } finally {
      if (!silent) setLoadingEvents(false)
    }
  }, [selectedUserId, userTypeTab, statusFilter, fromDt, toDt, eventSearch])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  useEffect(() => {
    loadEvents()
  }, [loadEvents])

  useEffect(() => {
    if (!liveRefresh) return undefined
    const timer = setInterval(() => {
      loadUsers({ silent: true })
      loadEvents({ silent: true })
    }, 15000)
    return () => clearInterval(timer)
  }, [liveRefresh, loadUsers, loadEvents])

  const filteredUsers = useMemo(() => {
    const q = personSearch.trim().toLowerCase()
    return users.filter((u) => {
      if (userTypeTab !== 'all' && u.accountType !== userTypeTab) return false
      if (!q) return true
      const hay = [
        u.name,
        u.full_name,
        u.username,
        u.email,
        u.phone,
        u.department,
        u.designation,
        u.role,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [users, userTypeTab, personSearch])

  const selectedUser = useMemo(
    () => users.find((u) => Number(u.id) === Number(selectedUserId)) || null,
    [users, selectedUserId]
  )

  const totalEvents = events.length
  const successEvents = events.filter((e) => Number(e.success) === 1).length
  const failedEvents = events.filter((e) => Number(e.success) === 0).length
  const onlineCount = users.filter((u) => u.isOnline).length

  const performanceData = useMemo(() => {
    const days = new Map()
    const today = new Date()
    for (let i = 6; i >= 0; i -= 1) {
      const date = new Date(today)
      date.setDate(today.getDate() - i)
      const label = shortDate(date)
      days.set(label, { ok: 0, fail: 0 })
    }
    events.forEach((event) => {
      const label = shortDate(event.created_at)
      if (days.has(label)) {
        const entry = days.get(label)
        if (Number(event.success) === 1) entry.ok += 1
        else entry.fail += 1
      }
    })
    const labels = Array.from(days.keys())
    return {
      labels,
      datasets: [
        {
          label: 'Authorized Actions',
          data: labels.map((l) => days.get(l).ok),
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.14)',
        },
        {
          label: 'Failed / Violations',
          data: labels.map((l) => days.get(l).fail),
          borderColor: '#ef4444',
          backgroundColor: 'rgba(239, 68, 68, 0.16)',
        },
      ],
    }
  }, [events])

  return (
    <div className={`security-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* Tech SOC Command Header */}
      <header className="sec-tech-header">
        <div className="sec-tech-title-block">
          <div className="sec-tech-eyebrow">
            <span className="sec-tech-chip">
              <ShieldAlert size={12} /> SOC TELEMETRY · LIVE AUDIT
            </span>
            <span className="sec-tech-chip sec-tech-chip-cyan">
              ENGINE: ACTIVE · 401/403 + MUTATIONS + ROUTE TRACKING
            </span>
          </div>
          <h1>Security &amp; User Activity Command Center</h1>
          <p>
            Real-time security violation monitoring, employee &amp; client behavioral audit, live active screen, and exact date/time timeline
          </p>
        </div>

        <div className="sec-tech-actions">
          <button
            type="button"
            className={`sec-tech-btn ${liveRefresh ? 'is-live-on' : ''}`}
            onClick={() => setLiveRefresh((v) => !v)}
            title="Auto-refresh every 15 seconds"
          >
            <Radio size={14} className={liveRefresh ? 'pulse-dot' : ''} />
            <span>{liveRefresh ? 'LIVE STREAM · 15S' : 'STREAM PAUSED'}</span>
          </button>
          <button
            type="button"
            className="sec-tech-btn"
            onClick={() => {
              loadUsers()
              loadEvents()
            }}
            disabled={loadingEvents}
          >
            <RefreshCw size={14} className={loadingEvents ? 'spin' : ''} />
            <span>SYNC TELEMETRY</span>
          </button>
        </div>
      </header>

      {/* KPI Ribbon */}
      <section className="dash-kpi-ribbon" style={{ marginBottom: 20 }}>
        <div className="kpi-card card-indigo">
          <div className="kpi-icon-wrap icon-indigo">
            <Activity size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">{selectedUser ? 'User Events (Filtered)' : 'Recorded Events'}</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{totalEvents}</span>
              <span className="kpi-sub-badge badge-active">
                {totalEvents ? Math.round((successEvents / totalEvents) * 100) : 100}% OK
              </span>
            </div>
            <span className="kpi-footer-note">Actions, logins & page visits</span>
          </div>
        </div>

        <div className="kpi-card card-emerald">
          <div className="kpi-icon-wrap icon-emerald">
            <CheckCircle2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Successful Actions</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{successEvents}</span>
              <span className="kpi-sub-badge badge-emerald">Verified</span>
            </div>
            <span className="kpi-footer-note">Completed without error</span>
          </div>
        </div>

        <div className={`kpi-card card-rose ${failedEvents > 0 ? 'kpi-alert-pulse' : ''}`}>
          <div className="kpi-icon-wrap icon-rose">
            <AlertTriangle size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Failed / Violations</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{failedEvents}</span>
              <span className={`kpi-sub-badge ${failedEvents > 0 ? 'badge-danger' : 'badge-success'}`}>
                {failedEvents > 0 ? 'Review' : 'Clean'}
              </span>
            </div>
            <span className="kpi-footer-note">Failed logins & 4xx/5xx blocks</span>
          </div>
        </div>

        <div className="kpi-card card-purple">
          <div className="kpi-icon-wrap icon-purple">
            <Users size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Tracked Identities</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{users.length}</span>
              <span className="kpi-sub-badge badge-purple">{onlineCount} Online Now</span>
            </div>
            <span className="kpi-footer-note">Employees & Clients monitored</span>
          </div>
        </div>
      </section>

      {(usersError || eventsError) && (
        <div className="security-error" style={{ marginBottom: 16 }}>
          {usersError || eventsError}
        </div>
      )}

      {/* Main Split Workspace: Left Person Directory + Right Person Profile & Timeline */}
      <div className="sec-split-layout">
        {/* LEFT: Person Directory */}
        <aside className="sec-directory-panel">
          <div className="sec-directory-head">
            <h4>People ({filteredUsers.length})</h4>
            {selectedUserId && (
              <button
                type="button"
                className="sec-link-btn"
                onClick={() => setSelectedUserId(null)}
              >
                <ArrowLeft size={12} /> All Users
              </button>
            )}
          </div>

          <div className="sec-type-tabs">
            {[
              { id: 'all', label: 'All' },
              { id: 'employee', label: 'Employees' },
              { id: 'client', label: 'Clients' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`sec-type-tab ${userTypeTab === tab.id ? 'active' : ''}`}
                onClick={() => setUserTypeTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="sec-search-box">
            <Search size={14} />
            <input
              type="text"
              value={personSearch}
              onChange={(e) => setPersonSearch(e.target.value)}
              placeholder="Search name, email, dept..."
            />
          </div>

          <div className="sec-person-list">
            <button
              type="button"
              className={`sec-person-item ${!selectedUserId ? 'active' : ''}`}
              onClick={() => setSelectedUserId(null)}
            >
              <div className="sec-avatar sec-avatar-all">ALL</div>
              <div className="sec-person-meta">
                <strong>All Employees & Clients</strong>
                <span>Global live activity stream</span>
              </div>
            </button>

            {loadingUsers && users.length === 0 && (
              <div className="sec-muted-note">Loading directory...</div>
            )}

            {filteredUsers.map((u) => {
              const isSelected = Number(selectedUserId) === Number(u.id)
              const name = userDisplayName(u)
              return (
                <button
                  key={u.id}
                  type="button"
                  className={`sec-person-item ${isSelected ? 'active' : ''}`}
                  onClick={() => setSelectedUserId(u.id)}
                >
                  <div className="sec-avatar-wrap">
                    <div className={`sec-avatar ${u.accountType === 'client' ? 'is-client' : ''}`}>
                      {initialsOf(name)}
                    </div>
                    <span
                      className={`sec-status-dot ${u.isOnline ? 'online' : u.isRecentlyActive ? 'recent' : 'offline'}`}
                      title={u.isOnline ? 'Online now' : u.isRecentlyActive ? 'Recently active' : 'Offline'}
                    />
                  </div>
                  <div className="sec-person-meta">
                    <div className="sec-person-top">
                      <strong>{name}</strong>
                      <span className={`sec-role-pill ${u.accountType === 'client' ? 'client' : 'emp'}`}>
                        {u.accountType === 'client' ? 'Client' : cleanRoleLabel(u.role)}
                      </span>
                    </div>
                    <span className="sec-person-sub">
                      {u.isOnline && u.currentPage
                        ? `Live: ${u.currentPage}`
                        : u.department || u.email || 'No department'}
                    </span>
                    <span className="sec-person-stats">
                      {u.total_events} actions · Last seen {formatRelative(u.last_seen_at)}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        </aside>

        {/* RIGHT: Person Personal Details + Smart Date/Time Filters + Activity Timeline */}
        <section className="sec-main-panel">
          {/* Selected Person Personal Details Card */}
          {selectedUser && (
            <div className="sec-profile-card">
              <div className="sec-profile-top">
                <div className="sec-profile-identity">
                  <div className={`sec-avatar sec-avatar-lg ${selectedUser.accountType === 'client' ? 'is-client' : ''}`}>
                    {initialsOf(userDisplayName(selectedUser))}
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <h2>{userDisplayName(selectedUser)}</h2>
                      <span className={`sec-live-badge ${selectedUser.isOnline ? 'online' : selectedUser.isRecentlyActive ? 'recent' : 'offline'}`}>
                        {selectedUser.isOnline ? 'Online Now' : selectedUser.isRecentlyActive ? 'Recently Active' : 'Offline'}
                      </span>
                      <span className={`sec-role-pill ${selectedUser.accountType === 'client' ? 'client' : 'emp'}`}>
                        {selectedUser.accountType === 'client' ? 'Client Account' : cleanRoleLabel(selectedUser.role)}
                      </span>
                    </div>
                    <p className="sec-live-activity-line">
                      <Eye size={13} />
                      <span>
                        {selectedUser.currentPage || selectedUser.currentAction
                          ? `Currently on: ${selectedUser.currentPage || 'Workspace'}${selectedUser.currentAction ? ` — ${selectedUser.currentAction}` : ''}`
                          : `Last seen ${formatRelative(selectedUser.last_seen_at)} (${formatDateTime(selectedUser.last_seen_at)})`}
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              <div className="sec-profile-grid">
                <div>
                  <span><User size={12} /> Username</span>
                  <strong>{selectedUser.username || '-'}</strong>
                </div>
                <div>
                  <span><Mail size={12} /> Email</span>
                  <strong>{selectedUser.email || '-'}</strong>
                </div>
                <div>
                  <span><Phone size={12} /> Mobile</span>
                  <strong>{selectedUser.phone || '-'}</strong>
                </div>
                <div>
                  <span><Briefcase size={12} /> Department / Role</span>
                  <strong>
                    {selectedUser.department || '—'} ({cleanRoleLabel(selectedUser.role)})
                  </strong>
                </div>
                <div>
                  <span><Clock size={12} /> Last Login</span>
                  <strong>{formatDateTime(selectedUser.last_login_at)}</strong>
                </div>
                <div>
                  <span><Activity size={12} /> Last Seen</span>
                  <strong>{formatDateTime(selectedUser.last_seen_at)}</strong>
                </div>
                <div>
                  <span>Total Logins</span>
                  <strong>{selectedUser.login_count ?? 0}</strong>
                </div>
                <div>
                  <span>Failed Logins / Errors</span>
                  <strong style={{ color: (selectedUser.failed_events > 0 || selectedUser.failed_login_attempts > 0) ? '#ef4444' : 'inherit' }}>
                    {selectedUser.failed_login_attempts ?? 0} logins · {selectedUser.failed_events ?? 0} errors
                  </strong>
                </div>
              </div>
            </div>
          )}

          {/* Smart Date, Time & Activity Filter Bar */}
          <div className="sec-filter-card">
            <div className="sec-filter-row">
              <div className="sec-preset-pills">
                {[
                  { id: 'all', label: 'All Time' },
                  { id: 'today', label: 'Today' },
                  { id: 'yesterday', label: 'Yesterday' },
                  { id: '24h', label: 'Last 24h' },
                  { id: '7d', label: 'Last 7 Days' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`filter-pill ${datePreset === p.id ? 'active' : ''}`}
                    onClick={() => applyDatePreset(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="sec-status-pills">
                {[
                  { id: 'all', label: 'All Telemetry' },
                  { id: 'security', label: 'Security Alerts' },
                  { id: 'failed', label: 'Failed / 4xx' },
                  { id: 'login', label: 'Logins' },
                  { id: 'visits', label: 'Page Visits' },
                  { id: 'success', label: 'Success' },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`filter-pill ${statusFilter === s.id ? 'active' : ''}`}
                    onClick={() => setStatusFilter(s.id)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="sec-datetime-row">
              <label className="sec-dt-field">
                <span><Calendar size={12} /> From Date & Time</span>
                <input
                  type="datetime-local"
                  value={fromDt}
                  onChange={(e) => {
                    setDatePreset('custom')
                    setFromDt(e.target.value)
                  }}
                />
              </label>
              <label className="sec-dt-field">
                <span><Clock size={12} /> To Date & Time</span>
                <input
                  type="datetime-local"
                  value={toDt}
                  onChange={(e) => {
                    setDatePreset('custom')
                    setToDt(e.target.value)
                  }}
                />
              </label>
              <div className="sec-dt-search">
                <span><Search size={12} /> Search Activity</span>
                <input
                  type="text"
                  value={eventSearch}
                  onChange={(e) => setEventSearch(e.target.value)}
                  placeholder="Task, chat, page, route, IP..."
                />
              </div>
            </div>
          </div>

          {/* Global 7-Day Chart when viewing All Users */}
          {!selectedUser && events.length > 0 && (
            <div className="security-performance" style={{ marginBottom: 16 }}>
              <div className="security-section-title">
                <h4>7-Day Activity & Security Stream</h4>
                <span className="card-badge-soft">All Employees & Clients</span>
              </div>
              <div className="security-chart" style={{ height: 210 }}>
                <MetricsChart labels={performanceData.labels} datasets={performanceData.datasets} />
              </div>
            </div>
          )}

          {/* Activity Timeline / Stream */}
          <div className="sec-timeline-card">
            <div className="security-section-title" style={{ marginBottom: 12 }}>
              <h4>
                {selectedUser
                  ? `${userDisplayName(selectedUser)} — Complete Activity Timeline`
                  : 'Live CRM Activity Stream (All Users)'}
              </h4>
              <span className="pill-count">{events.length} records</span>
            </div>

            {loadingEvents && events.length === 0 ? (
              <div className="dash-loading-card" style={{ padding: '48px 20px' }}>
                <div className="dash-spinner"></div>
                <p>Loading activity timeline...</p>
              </div>
            ) : events.length === 0 ? (
              <div className="empty-sub-state" style={{ padding: '48px 20px' }}>
                <CheckCircle2 size={34} color="#10b981" />
                <h4>No matching activity found</h4>
                <p>Try expanding the date/time range or clearing search filters.</p>
              </div>
            ) : (
              <div className="sec-timeline-list">
                {events.map((ev) => {
                  const isOk = Number(ev.success) === 1
                  const isExpanded = expandedEventId === ev.id
                  const actorName = ev.user_full_name || ev.user_name || ev.user_email || (ev.user_id ? `User #${ev.user_id}` : 'System')
                  const ip = ev.ip || ev.ip_address || '-'
                  return (
                    <div key={ev.id} className={`sec-timeline-item ${isOk ? '' : 'is-fail'}`}>
                      <div className="sec-tl-time">
                        <strong>{formatDateTime(ev.created_at)}</strong>
                        <span>{formatRelative(ev.created_at)}</span>
                      </div>

                      <div className="sec-tl-body">
                        <div className="sec-tl-top">
                          <span className="security-action">{ev.action}</span>
                          {ev.resource && <span className="security-resource">{ev.resource}</span>}
                          <span className={isOk ? 'status-ok' : 'status-fail'}>
                            {isOk ? 'Success' : 'Failed'} {ev.status_code ? `(${ev.status_code})` : ''}
                          </span>
                          {!selectedUser && ev.user_id && (
                            <button
                              type="button"
                              className="sec-actor-chip"
                              onClick={() => setSelectedUserId(ev.user_id)}
                              title="Inspect this person's full activity"
                            >
                              {actorName}
                              {ev.user_role ? ` · ${cleanRoleLabel(ev.user_role)}` : ''}
                            </button>
                          )}
                        </div>

                        <p className="sec-tl-summary">{formatEventSummary(ev)}</p>

                        <div className="sec-tl-meta">
                          <span><Globe size={11} /> {ev.method || 'EVENT'} {ev.path || ''}</span>
                          <span>IP: {ip}</span>
                          {ev.details && (
                            <button
                              type="button"
                              className="sec-expand-btn"
                              onClick={() => setExpandedEventId(isExpanded ? null : ev.id)}
                            >
                              {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                              Details
                            </button>
                          )}
                        </div>

                        {isExpanded && ev.details && (
                          <pre className="sec-tl-json">{JSON.stringify(ev.details, null, 2)}</pre>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
