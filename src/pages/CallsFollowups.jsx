import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PhoneCall } from 'lucide-react'
import { authFetch } from '../utils/api'
import './calls-followups.css'

function formatTimeShort(dateStr) {
  if (!dateStr) return 'Soon'
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return 'Soon'
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function formatRetryText(deal) {
  if (deal.call_status === 'nurture') {
    return 'In WhatsApp nurture · weekly call (week 1 of 3)'
  }
  if (!deal.next_retry_at) {
    return 'Ready for instant first call'
  }
  const d = new Date(deal.next_retry_at)
  if (Number.isNaN(d.getTime())) return 'Retry scheduled'
  const diffMins = Math.round((d.getTime() - Date.now()) / 60000)
  const timeStr = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (diffMins > 0 && diffMins <= 180) {
    const hrs = Math.ceil(diffMins / 60)
    return `Next retry ${timeStr} · in ${hrs} hour${hrs > 1 ? 's' : ''}`
  }
  return `Next retry ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} ${timeStr}`
}

export default function CallsFollowups({ collapsed }) {
  const navigate = useNavigate()
  const [followups, setFollowups] = useState([])
  const [retryQueue, setRetryQueue] = useState([])
  const [leads, setLeads] = useState([])
  const [stats, setStats] = useState({
    callsToday: 0,
    connectedCount: 0,
    notPickedCount: 0,
    followupsToday: 0,
    overdueCount: 0,
  })
  const [loading, setLoading] = useState(true)

  const todayDefault = new Date().toISOString().slice(0, 10)
  const [schedLeadId, setSchedLeadId] = useState('')
  const [schedChannel, setSchedChannel] = useState('Call')
  const [schedDate, setSchedDate] = useState(todayDefault)
  const [schedTime, setSchedTime] = useState('15:30')
  const [schedNotes, setSchedNotes] = useState('')
  const [savingSched, setSavingSched] = useState(false)

  async function loadData() {
    setLoading(true)
    try {
      const res = await authFetch('/api/sales/followups')
      if (res.ok) {
        const d = await res.json()
        setFollowups(Array.isArray(d.followups) ? d.followups : [])
        setRetryQueue(Array.isArray(d.retryQueue) ? d.retryQueue : [])
        const leadList = Array.isArray(d.leads) ? d.leads : []
        setLeads(leadList)
        if (!schedLeadId && leadList[0]?.id) setSchedLeadId(String(leadList[0].id))
        if (d.stats) setStats(d.stats)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  async function handleCallOutcome(dealId, outcome) {
    const res = await authFetch(`/api/sales/deals/${dealId}/call-outcome`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ outcome }),
    })
    if (res.ok) loadData()
  }

  async function handleReminderDone(id) {
    const res = await authFetch(`/api/sales/followups/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'done' }),
    })
    if (res.ok) loadData()
  }

  async function handleReminderSnooze(id) {
    const res = await authFetch(`/api/sales/followups/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snoozeMinutes: 60 }),
    })
    if (res.ok) loadData()
  }

  async function handleSetReminder(e) {
    e.preventDefault()
    if (!schedDate || !schedTime || savingSched) return
    const selectedLead = leads.find((l) => String(l.id) === String(schedLeadId)) || leads[0]
    const leadName = selectedLead?.name || 'Sales Lead'
    setSavingSched(true)
    try {
      const res = await authFetch('/api/sales/followups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dealId: selectedLead?.id || null,
          leadName,
          channel: schedChannel,
          scheduledAt: `${schedDate} ${schedTime}:00`,
          notes: schedNotes.trim() || `${schedChannel} follow-up`,
        }),
      })
      if (res.ok) {
        setSchedNotes('')
        await loadData()
      }
    } finally {
      setSavingSched(false)
    }
  }

  const groupedReminders = useMemo(() => {
    const now = Date.now()
    const twoHoursMs = 2 * 60 * 60 * 1000
    const pending = followups.filter((f) => f.status !== 'done')
    const overdue = []
    const dueNow = []
    const upcoming = []

    pending.forEach((f) => {
      const t = new Date(f.scheduled_at).getTime()
      if (t < now) overdue.push(f)
      else if (t - now <= twoHoursMs) dueNow.push(f)
      else upcoming.push(f)
    })

    return { overdue, dueNow, upcoming, nextUp: pending[0] || null }
  }, [followups])

  const todayHeaderLabel = new Date().toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })

  return (
    <div className={`cf-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* Header */}
      <header className="cf-header">
        <div>
          <h1 className="cf-title">Calls &amp; follow-ups</h1>
          <p className="cf-subtitle">
            Not-picked calls are retried automatically and every follow-up gets a timed reminder
          </p>
        </div>

        <div className="cf-header-actions">
          <button
            type="button"
            className="cf-btn-secondary"
            onClick={() => navigate('/ace/sales-pipeline')}
          >
            Pipeline
          </button>
          <button
            type="button"
            className="cf-btn-primary"
            onClick={() => navigate('/ace/proposals')}
          >
            Create proposal
          </button>
        </div>
      </header>

      {/* Not-picked Calls & Follow-ups Flow Banner */}
      <section className="cf-flow-banner">
        <div className="cf-flow-head">
          <strong>Not-picked calls &amp; follow-ups</strong>
          <span>No lead is lost to a missed call</span>
        </div>
        <div className="cf-flow-steps">
          <span className="cf-flow-pill">Call not picked</span>
          <span className="cf-flow-arrow">›</span>
          <span className="cf-flow-pill">Retry after 2 hours + WhatsApp</span>
          <span className="cf-flow-arrow">›</span>
          <span className="cf-flow-pill">Retry next day 11 AM</span>
          <span className="cf-flow-arrow">›</span>
          <span className="cf-flow-pill">3 misses → WhatsApp nurture, weekly call</span>
          <span className="cf-flow-arrow">›</span>
          <span className="cf-flow-pill is-reminder">Every follow-up: reminder 15 min before</span>
        </div>
      </section>

      {/* 5 KPI Summary Cards */}
      <section className="cf-kpi-grid">
        <div className="cf-kpi-card">
          <span className="cf-kpi-label">Calls today</span>
          <span className="cf-kpi-value">{stats.callsToday}</span>
        </div>

        <div className="cf-kpi-card is-green">
          <span className="cf-kpi-label">Connected</span>
          <span className="cf-kpi-value">{stats.connectedCount}</span>
        </div>

        <div className="cf-kpi-card is-yellow">
          <span className="cf-kpi-label">Not picked — in retry</span>
          <span className="cf-kpi-value">{stats.notPickedCount}</span>
        </div>

        <div className="cf-kpi-card">
          <span className="cf-kpi-label">Follow-ups today</span>
          <span className="cf-kpi-value">{stats.followupsToday}</span>
        </div>

        <div className="cf-kpi-card is-red">
          <span className="cf-kpi-label">Overdue</span>
          <span className="cf-kpi-value">{stats.overdueCount}</span>
        </div>
      </section>

      {/* Main 2-Column Layout */}
      <div className="cf-main-grid">
        {/* Left Column: Not-picked queue */}
        <div>
          <div className="cf-section-head">
            <h2>Not-picked queue</h2>
            <span className="cf-head-hint">Sorted by next retry time</span>
          </div>

          <div className="cf-attempt-pills">
            <span className="cf-attempt-pill">Attempt 1 · instant call</span>
            <span className="cf-attempt-pill">Attempt 2 · after 2 hours + WhatsApp</span>
            <span className="cf-attempt-pill">Attempt 3 · next day, 11 AM</span>
            <span className="cf-attempt-pill is-nurture">Then · WhatsApp nurture, weekly call for 3 weeks</span>
          </div>

          <div className="cf-queue-list">
            {loading ? (
              <div className="cf-queue-card" style={{ textAlign: 'center', color: '#6b7280', padding: 36 }}>
                Loading call queue...
              </div>
            ) : retryQueue.length === 0 ? (
              <div className="cf-queue-card" style={{ textAlign: 'center', color: '#6b7280', padding: 36 }}>
                All active leads have been connected!
              </div>
            ) : (
              retryQueue.map((deal) => {
                const attempts = Number(deal.call_attempts || 0)
                const displayAttempt = Math.min(3, Math.max(1, attempts || 1))
                const isNurture = deal.call_status === 'nurture'

                return (
                  <div key={deal.id} className="cf-queue-card">
                    <div className="cf-q-top">
                      <div>
                        <h3 className="cf-q-title">{deal.company_name || deal.lead_name}</h3>
                        <p className="cf-q-sub">
                          {deal.lead_name}
                          {deal.phone ? ` · ${deal.phone}` : ''}
                          {deal.service_interest ? ` · ${deal.service_interest}` : ''}
                          {deal.source ? ` · ${deal.source}` : ''}
                        </p>
                      </div>
                      <span className={`cf-attempt-badge ${isNurture ? 'is-nurture' : ''}`}>
                        {isNurture ? 'Nurture' : `Attempt ${displayAttempt} of 3`}
                      </span>
                    </div>

                    <div className="cf-progress-bars">
                      <span className={`cf-seg ${displayAttempt >= 1 ? 'filled' : ''}`} />
                      <span className={`cf-seg ${displayAttempt >= 2 || isNurture ? 'filled' : ''}`} />
                      <span className={`cf-seg ${displayAttempt >= 3 || isNurture ? 'filled' : ''}`} />
                    </div>

                    <div className="cf-q-next">{formatRetryText(deal)}</div>

                    {!isNurture && (
                      <div className="cf-q-actions">
                        {deal.phone ? (
                          <a
                            href={`tel:${deal.phone}`}
                            className="cf-btn-call"
                            style={{ textDecoration: 'none' }}
                          >
                            <PhoneCall size={14} />
                            <span>Call now</span>
                          </a>
                        ) : (
                          <button
                            type="button"
                            className="cf-btn-call"
                            onClick={() => handleCallOutcome(deal.id, 'picked')}
                          >
                            <PhoneCall size={14} />
                            <span>Call now</span>
                          </button>
                        )}
                        <button
                          type="button"
                          className="cf-btn-picked"
                          onClick={() => handleCallOutcome(deal.id, 'picked')}
                        >
                          Picked
                        </button>
                        <button
                          type="button"
                          className="cf-btn-notpicked"
                          onClick={() => handleCallOutcome(deal.id, 'not_picked')}
                        >
                          Not picked
                        </button>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* Right Column: Follow-up reminders + Schedule a follow-up + Ace OS reminder */}
        <div className="cf-right-col">
          <section className="cf-panel">
            <div className="cf-section-head" style={{ marginBottom: 4 }}>
              <h2>Follow-up reminders</h2>
              <span className="cf-head-hint">{todayHeaderLabel}</span>
            </div>

            {groupedReminders.overdue.length > 0 && (
              <div className="cf-rem-group">
                <div className="cf-rem-group-label is-overdue">OVERDUE</div>
                <div className="cf-rem-list">
                  {groupedReminders.overdue.map((f) => (
                    <div key={f.id} className="cf-rem-card is-overdue">
                      <div className="cf-rem-left">
                        <span className="cf-rem-time">{formatTimeShort(f.scheduled_at)}</span>
                        <div>
                          <div className="cf-rem-lead">{f.lead_name}</div>
                          <div className="cf-rem-desc">{f.channel} · {f.notes || 'Follow-up'}</div>
                        </div>
                      </div>
                      <div className="cf-rem-btns">
                        <button type="button" className="cf-btn-done-sm" onClick={() => handleReminderDone(f.id)}>
                          Done
                        </button>
                        <button type="button" className="cf-btn-snooze-sm" onClick={() => handleReminderSnooze(f.id)}>
                          +1 hour
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {groupedReminders.dueNow.length > 0 && (
              <div className="cf-rem-group">
                <div className="cf-rem-group-label is-duenow">DUE NOW</div>
                <div className="cf-rem-list">
                  {groupedReminders.dueNow.map((f) => (
                    <div key={f.id} className="cf-rem-card is-duenow">
                      <div className="cf-rem-left">
                        <span className="cf-rem-time">{formatTimeShort(f.scheduled_at)}</span>
                        <div>
                          <div className="cf-rem-lead">{f.lead_name}</div>
                          <div className="cf-rem-desc">{f.channel} · {f.notes || 'Follow-up'}</div>
                        </div>
                      </div>
                      <div className="cf-rem-btns">
                        <button type="button" className="cf-btn-done-sm" onClick={() => handleReminderDone(f.id)}>
                          Done
                        </button>
                        <button type="button" className="cf-btn-snooze-sm" onClick={() => handleReminderSnooze(f.id)}>
                          +1 hour
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {groupedReminders.upcoming.length > 0 && (
              <div className="cf-rem-group">
                <div className="cf-rem-group-label is-upcoming">UPCOMING</div>
                <div className="cf-rem-list">
                  {groupedReminders.upcoming.map((f) => (
                    <div key={f.id} className="cf-rem-card is-upcoming">
                      <div className="cf-rem-left">
                        <span className="cf-rem-time">{formatTimeShort(f.scheduled_at)}</span>
                        <div>
                          <div className="cf-rem-lead">{f.lead_name}</div>
                          <div className="cf-rem-desc">{f.channel} · {f.notes || 'Follow-up'}</div>
                        </div>
                      </div>
                      <div className="cf-rem-btns">
                        <button type="button" className="cf-btn-done-sm" onClick={() => handleReminderDone(f.id)}>
                          Done
                        </button>
                        <button type="button" className="cf-btn-snooze-sm" onClick={() => handleReminderSnooze(f.id)}>
                          +1 hour
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!loading &&
              groupedReminders.overdue.length === 0 &&
              groupedReminders.dueNow.length === 0 &&
              groupedReminders.upcoming.length === 0 && (
                <div style={{ padding: '18px 0 6px', fontSize: 13, color: '#6b7280' }}>
                  No pending follow-up reminders.
                </div>
              )}
          </section>

          <section className="cf-panel">
            <div className="cf-section-head" style={{ marginBottom: 4 }}>
              <h2>Schedule a follow-up</h2>
            </div>

            <form className="cf-sched-form" onSubmit={handleSetReminder}>
              <div className="cf-sched-grid">
                <div className="cf-field">
                  <label>Lead</label>
                  <select value={schedLeadId} onChange={(e) => setSchedLeadId(e.target.value)}>
                    {leads.length === 0 && <option value="">No leads yet</option>}
                    {leads.map((l) => (
                      <option key={l.id} value={l.id}>{l.name}</option>
                    ))}
                  </select>
                </div>

                <div className="cf-field">
                  <label>Channel</label>
                  <select value={schedChannel} onChange={(e) => setSchedChannel(e.target.value)}>
                    <option value="Call">Call</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Meeting">Meeting</option>
                    <option value="Email">Email</option>
                  </select>
                </div>
              </div>

              <div className="cf-sched-grid">
                <div className="cf-field">
                  <label>Date</label>
                  <input type="date" value={schedDate} onChange={(e) => setSchedDate(e.target.value)} required />
                </div>

                <div className="cf-field">
                  <label>Time</label>
                  <input type="time" value={schedTime} onChange={(e) => setSchedTime(e.target.value)} required />
                </div>
              </div>

              <div className="cf-field">
                <input
                  type="text"
                  placeholder="Purpose — e.g. confirm budget and start date"
                  value={schedNotes}
                  onChange={(e) => setSchedNotes(e.target.value)}
                />
              </div>

              <p className="cf-sched-hint">
                Reminder 15 minutes before, in Ace OS and on WhatsApp. Missed follow-ups alert the sales manager after 1 hour.
              </p>

              <button type="submit" className="cf-btn-submit" disabled={savingSched}>
                {savingSched ? 'Setting reminder...' : 'Set reminder'}
              </button>
            </form>
          </section>

          {groupedReminders.nextUp && (
            <div className="cf-ace-reminder">
              <strong>Ace OS reminder</strong>
              <span>
                {groupedReminders.nextUp.channel} {groupedReminders.nextUp.lead_name} at{' '}
                {formatTimeShort(groupedReminders.nextUp.scheduled_at)}
                {groupedReminders.nextUp.notes ? ` — ${groupedReminders.nextUp.notes}` : ''}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
