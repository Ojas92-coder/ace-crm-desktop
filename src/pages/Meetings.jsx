import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Video,
  Plus,
  RefreshCw,
  Sparkles,
  Building2,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Users,
  Search,
  MessageSquare
} from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import TeamsLogo from '../components/TeamsLogo'
import '../components/dashboard.css'
import '../components/teams.css'
import './approvals.css'


function formatDateTime(val) {
  if (!val) return 'Flexible'
  try {
    const d = new Date(val)
    if (isNaN(d.getTime())) return 'Flexible'
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    })
  } catch {
    return 'Flexible'
  }
}

export default function Meetings({ collapsed }) {
  const navigate = useNavigate()
  const [meetings, setMeetings] = useState([])
  const [clients, setClients] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [statusFilter, setStatusFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')

  // New meeting form state
  const [meetingPlatform, setMeetingPlatform] = useState('teams') // 'teams' or 'google'
  const [newTitle, setNewTitle] = useState('')
  const [newDateTime, setNewDateTime] = useState('')
  const [newClient, setNewClient] = useState('')
  const [newLink, setNewLink] = useState('')
  const [creating, setCreating] = useState(false)


  const user = auth.getUser()
  const roles = user?.roles || (user?.role ? [user.role] : [])
  const isAdmin = roles.some(r => typeof r === 'string' && ['admin', 'superadmin'].includes(r.toLowerCase()))

  async function loadData() {
    setLoading(true)
    try {
      const [mRes, cRes] = await Promise.all([
        authFetch('/api/meetings'),
        authFetch('/api/clients')
      ])
      if (mRes.ok) {
        const mData = await mRes.json()
        setMeetings(Array.isArray(mData) ? mData : [])
      }
      if (cRes.ok) {
        const cData = await cRes.json()
        setClients(Array.isArray(cData) ? cData : [])
        if (cData.length && !newClient) setNewClient(cData[0].name)
      }
    } catch (e) {
      console.error('Error loading meetings:', e)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  async function handleCreateMeeting(e) {
    e.preventDefault()
    if (!newTitle) return alert('Please enter meeting agenda / title')
    setCreating(true)
    try {
      let finalLink = newLink
      if (!finalLink) {
        if (meetingPlatform === 'teams') {
          const randId = Math.random().toString(36).substring(2, 10)
          finalLink = `https://teams.microsoft.com/l/meetup-join/19%3ameeting_${randId}@thread.v2/0`
        } else {
          finalLink = 'https://meet.google.com/new'
        }
      }

      const res = await authFetch('/api/meetings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: `${newTitle} [Client: ${newClient || 'General'}]`,
          dateTime: newDateTime ? new Date(newDateTime) : new Date(Date.now() + 3600 * 1000 * 24),
          status: 'scheduled',
          calendarEventId: finalLink
        })
      })
      if (!res.ok) throw new Error('Failed to create meeting')
      setShowCreateModal(false)
      setNewTitle('')
      setNewDateTime('')
      setNewLink('')
      loadData()
    } catch (e) {
      alert(e.message || 'Error creating meeting')
    } finally {
      setCreating(false)
    }
  }


  async function handleToggleStatus(m, newStatus) {
    try {
      const res = await authFetch(`/api/meetings/${m._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      })
      if (res.ok) loadData()
    } catch (e) {
      console.error('Update meeting status error:', e)
    }
  }

  const filteredMeetings = useMemo(() => {
    return meetings.filter(m => {
      const st = (m.status || 'scheduled').toLowerCase()
      if (statusFilter !== 'all' && st !== statusFilter) return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        if (!(m.description || '').toLowerCase().includes(q)) return false
      }
      return true
    })
  }, [meetings, statusFilter, searchQuery])

  const scheduledCount = meetings.filter(m => (m.status || 'scheduled').toLowerCase() === 'scheduled').length
  const completedCount = meetings.filter(m => (m.status || '').toLowerCase() === 'completed').length

  return (
    <div className={`approvals-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* 1. Header */}
      <header className="page-header-v2">
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Client Strategy Meetings & Syncs</h1>
            <span className="page-count-badge">{meetings.length} SESSIONS</span>
          </div>
          <p className="page-subtitle">
            Synchronize daily client standups, onboarding kickoff calls, performance reviews &amp; ad strategy syncs across {clients.length > 0 ? `${clients.length} client accounts` : 'your client accounts'}
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-dash-action"
            onClick={() => {
              setRefreshing(true)
              loadData()
            }}
            disabled={refreshing}
            title="Refresh Meetings"
          >
            <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
            <span>Refresh</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              className="btn-dash-primary"
              onClick={() => setShowCreateModal(true)}
            >
              <Plus size={16} strokeWidth={2.5} />
              <span>Schedule Client Call</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. Top Executive KPI Ribbon */}
      <section className="dash-kpi-ribbon" style={{ marginBottom: 24, padding: 0 }}>
        <div className="kpi-card card-purple">
          <div className="kpi-icon-wrap icon-purple">
            <Video size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Upcoming Client Calls</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{scheduledCount}</span>
              <span className="kpi-sub-badge badge-purple">On Schedule</span>
            </div>
            <span className="kpi-footer-note">Scheduled strategy check-ins</span>
          </div>
        </div>

        <div className="kpi-card card-emerald">
          <div className="kpi-icon-wrap icon-emerald">
            <CheckCircle2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Completed Reviews</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{completedCount}</span>
              <span className="kpi-sub-badge badge-emerald">Aligned</span>
            </div>
            <span className="kpi-footer-note">Client alignment sessions completed</span>
          </div>
        </div>

        <div className="kpi-card card-indigo">
          <div className="kpi-icon-wrap icon-indigo">
            <Building2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Active Client Accounts</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{clients.length}</span>
              <span className="kpi-sub-badge badge-active">Accounts</span>
            </div>
            <span className="kpi-footer-note">Multi-client meeting schedule</span>
          </div>
        </div>

        <div className="kpi-card card-rose">
          <div className="kpi-icon-wrap icon-rose">
            <Clock size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Average Sync Length</span>
            <div className="kpi-number-row">
              <span className="kpi-number">25m</span>
              <span className="kpi-sub-badge badge-danger">High Velocity</span>
            </div>
            <span className="kpi-footer-note">Focused digital marketing syncs</span>
          </div>
        </div>
      </section>

      {/* 3. Main Meetings Panel */}
      <section className="approvals-panel" style={{ marginTop: 0 }}>
        <div className="approvals-panel-head">
          <div>
            <h2>Scheduled Client Syncs & Strategy Agendas</h2>
            <p>Direct meeting room access and agenda notes for agency account managers.</p>
          </div>

          <div className="approvals-controls-row">
            <div className="approvals-search-box">
              <Search size={14} color="var(--muted)" />
              <input
                type="text"
                placeholder="Search meeting agenda..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="approval-filters">
              {['all', 'scheduled', 'completed'].map(st => (
                <button
                  key={st}
                  type="button"
                  className={`filter-tab ${statusFilter === st ? 'active' : ''}`}
                  onClick={() => setStatusFilter(st)}
                  style={{ textTransform: 'capitalize' }}
                >
                  <span>{st}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4. Meetings Grid */}
        {loading ? (
          <div className="dash-loading-card" style={{ padding: '60px 20px', textAlign: 'center' }}>
            <div className="dash-spinner"></div>
            <p>Loading meeting schedule...</p>
          </div>
        ) : filteredMeetings.length > 0 ? (
          <div className="client-approvals-container" style={{ padding: 0 }}>
            {filteredMeetings.map(m => {
              const status = (m.status || 'scheduled').toLowerCase()
              const isDone = status === 'completed'
              const meetLink = m.calendarEventId || 'https://meet.google.com/new'

              return (
                <div key={m._id} className="approval-card">
                  <div className="approval-card-top">
                    {meetLink.includes('teams.microsoft.com') ? (
                      <span className="approval-meta-chip" style={{ fontWeight: 700, color: 'var(--teams-purple)', background: 'var(--teams-purple-light)', border: '1px solid var(--teams-purple-border)' }}>
                        <TeamsLogo size={13} />
                        <span>Microsoft Teams</span>
                      </span>
                    ) : (
                      <span className="approval-meta-chip" style={{ fontWeight: 700, color: 'var(--accent)', background: 'var(--accent-light)' }}>
                        <Video size={13} />
                        <span>Google Meet</span>
                      </span>
                    )}

                    <span className={`approval-status-badge ${status}`}>

                      {isDone ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                      <span>{status}</span>
                    </span>
                  </div>

                  <h4 className="approval-card-title" style={{ marginTop: 8, marginBottom: 8 }}>
                    {m.description || 'Client Strategy Check-in'}
                  </h4>

                  <div className="approval-metadata-row" style={{ marginBottom: 16 }}>
                    <span className="approval-meta-chip">
                      <Clock size={12} color="var(--accent)" />
                      <span>{formatDateTime(m.dateTime)}</span>
                    </span>
                  </div>

                  <div className="approval-actions" style={{ marginTop: 'auto' }}>
                    <button
                      type="button"
                      className="btn-dash-action"
                      onClick={() => handleToggleStatus(m, isDone ? 'scheduled' : 'completed')}
                      style={{ fontSize: 12, padding: '5px 10px' }}
                    >
                      {isDone ? 'Mark Scheduled' : 'Mark Completed'}
                    </button>

                    <a
                      href={meetLink.startsWith('http') ? meetLink : `https://${meetLink}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-dash-primary"
                      style={{ fontSize: 12, padding: '5px 12px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <Video size={13} />
                      <span>Join Call</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="empty-sub-state" style={{ padding: '60px 20px', textAlign: 'center' }}>
            <Video size={38} color="#7c3aed" style={{ margin: '0 auto 12px', display: 'block' }} />
            <h4 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>
              No client calls scheduled for this filter
            </h4>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
              Schedule strategy reviews, weekly KPI check-ins, or kickoff calls.
            </p>
            {isAdmin && (
              <button
                type="button"
                className="btn-dash-primary"
                onClick={() => setShowCreateModal(true)}
                style={{ marginTop: 16 }}
              >
                <Plus size={15} />
                <span>Schedule Call Now</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* 5. Schedule Meeting Modal */}
      {showCreateModal && (
        <div className="approval-lightbox-backdrop" onClick={() => setShowCreateModal(false)}>
          <div
            className="approval-lightbox-content"
            onClick={e => e.stopPropagation()}
            style={{ width: '100%', maxWidth: 500, padding: 24, background: 'var(--panel)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: 'var(--text)' }}>Schedule Client Call</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 18, color: 'var(--muted)' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateMeeting} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6, color: 'var(--muted)' }}>
                  CLIENT ACCOUNT
                </label>
                <select
                  value={newClient}
                  onChange={e => setNewClient(e.target.value)}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card-2)', color: 'var(--text)' }}
                >
                  {clients.map(c => (
                    <option key={c._id} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6, color: 'var(--muted)' }}>
                  MEETING AGENDA / TOPIC
                </label>
                <input
                  type="text"
                  placeholder="e.g. Monthly ROAS Review & Ad Strategy"
                  value={newTitle}
                  onChange={e => setNewTitle(e.target.value)}
                  required
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card-2)', color: 'var(--text)', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6, color: 'var(--muted)' }}>
                  DATE & TIME
                </label>
                <input
                  type="datetime-local"
                  value={newDateTime}
                  onChange={e => setNewDateTime(e.target.value)}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card-2)', color: 'var(--text)', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6, color: 'var(--muted)' }}>
                  VIDEO CONFERENCING PLATFORM
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setMeetingPlatform('teams')
                      setNewLink('')
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: meetingPlatform === 'teams' ? '1.5px solid var(--teams-purple)' : '1px solid var(--border)',
                      background: meetingPlatform === 'teams' ? 'var(--teams-purple-light)' : 'var(--card-2)',
                      color: meetingPlatform === 'teams' ? 'var(--teams-purple)' : 'var(--muted)',
                      fontWeight: 700,
                      fontSize: 12.5,
                      cursor: 'pointer'
                    }}
                  >
                    <TeamsLogo size={16} />
                    <span>Microsoft Teams</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMeetingPlatform('google')
                      setNewLink('')
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: meetingPlatform === 'google' ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                      background: meetingPlatform === 'google' ? 'var(--accent-light)' : 'var(--card-2)',
                      color: meetingPlatform === 'google' ? 'var(--accent)' : 'var(--muted)',
                      fontWeight: 700,
                      fontSize: 12.5,
                      cursor: 'pointer'
                    }}
                  >
                    <Video size={16} />
                    <span>Google Meet</span>
                  </button>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6, color: 'var(--muted)' }}>
                  {meetingPlatform === 'teams' ? 'TEAMS MEETING URL (Leave empty to auto-generate)' : 'MEETING ROOM URL'}
                </label>
                <input
                  type="text"
                  placeholder={meetingPlatform === 'teams' ? 'Auto-generated Teams URL or custom link' : 'https://meet.google.com/...'}
                  value={newLink}
                  onChange={e => setNewLink(e.target.value)}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card-2)', color: 'var(--text)', boxSizing: 'border-box' }}
                />
              </div>


              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
                <button
                  type="button"
                  className="btn-dash-action"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-dash-primary"
                  disabled={creating}
                >
                  {creating ? 'Scheduling...' : 'Confirm Call'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
