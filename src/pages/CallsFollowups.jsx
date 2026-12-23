import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PhoneCall, RefreshCw } from 'lucide-react'
import { authFetch } from '../utils/api'
import './calls-followups.css'

function parseAttempt(notes) {
  const m = String(notes || '').match(/\[ATTEMPT:(\d+)\]/)
  return m ? Math.min(3, Number(m[1])) : 1
}

function withAttemptTag(notes, attempt) {
  const clean = String(notes || '').replace(/\s*\[ATTEMPT:\d+\]/g, '').trim()
  return `${clean} [ATTEMPT:${attempt}]`.trim()
}

function formatTimeShort(val) {
  if (!val) return '—'
  const d = new Date(val)
  if (Number.isNaN(d.getTime())) return String(val)
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
}

function formatDateHeading(val) {
  if (!val) return 'Today'
  const d = new Date(val)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

function toSqlDateTime(dateObj) {
  return dateObj.toISOString().slice(0, 19).replace('T', ' ')
}

export default function CallsFollowups({ collapsed }) {
  const navigate = useNavigate()
  const [deals, setDeals] = useState([])
  const [followups, setFollowups] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState('')
  const [form, setForm] = useState({
    dealId: '',
    leadName: '',
    channel: 'Call',
    date: new Date().toISOString().slice(0, 10),
    time: '15:30',
    notes: '',
  })

  function showToast(msg) {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  async function loadAll() {
    setLoading(true)
    try {
      const [dRes, fRes] = await Promise.all([
        authFetch('/api/sales/deals'),
        authFetch('/api/sales/followups'),
      ])
      if (dRes.ok) {
        const dData = await dRes.json()
        const list = Array.isArray(dData?.deals) ? dData.deals : []
        setDeals(list)
        if (list.length > 0 && !form.leadName) {
          setForm(prev => ({
            ...prev,
            dealId: list[0].id,
            leadName: list[0].company_name || list[0].lead_name || '',
          }))
        }
      }
      if (fRes.ok) {
        const fData = await fRes.json()
        setFollowups(Array.isArray(fData?.followups) ? fData.followups : [])
      }
    } catch (err) {
      showToast(err.message || 'Failed to load calls & follow-ups')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  // Real uncalled / retry queue from sales_deals
  const queue = useMemo(() => {
    return deals
      .filter(d => ['new', 'contacted'].includes(String(d.stage || '').toLowerCase()) && !d.sla_called_at)
      .map(d => {
        const attempt = parseAttempt(d.notes)
        const nurture = String(d.notes || '').includes('[NURTURE]')
        return {
          ...d,
          displayName: d.company_name || d.lead_name || 'Lead',
          attempt,
          nurture,
          retryNote: nurture
            ? 'In WhatsApp nurture · weekly call follow-up scheduled'
            : attempt === 1
            ? 'Attempt 1 · Call immediately (5-min SLA)'
            : attempt === 2
            ? 'Retry scheduled in 2 hours · send WhatsApp'
            : 'Attempt 3 · Next day 11:00 AM',
        }
      })
  }, [deals])

  // Real pending reminders grouped by Overdue / Today / Upcoming
  const grouped = useMemo(() => {
    const now = Date.now()
    const endOfToday = new Date()
    endOfToday.setHours(23, 59, 59, 999)
    const pending = followups.filter(f => f.status !== 'done')
    return {
      overdue: pending.filter(f => new Date(f.scheduled_at).getTime() < now),
      dueToday: pending.filter(f => {
        const t = new Date(f.scheduled_at).getTime()
        return t >= now && t <= endOfToday.getTime()
      }),
      upcoming: pending.filter(f => new Date(f.scheduled_at).getTime() > endOfToday.getTime()),
    }
  }, [followups])

  const kpis = useMemo(() => {
    const calledCount = deals.filter(d => Boolean(d.sla_called_at)).length
    const doneFollowups = followups.filter(f => f.status === 'done').length
    return {
      callsToday: calledCount + queue.length,
      connected: calledCount,
      notPicked: queue.length,
      followUpsToday: grouped.dueToday.length + doneFollowups,
      overdue: grouped.overdue.length,
    }
  }, [deals, followups, queue, grouped])

  function handleCallNow(item) {
    const cleanPhone = String(item.phone || '').replace(/[^\d+]/g, '')
    if (cleanPhone && cleanPhone.length >= 6) {
      window.location.href = `tel:${cleanPhone}`
      showToast(`Dialing ${item.displayName} (${item.phone})...`)
    } else {
      showToast(`No valid phone number saved for ${item.displayName}.`)
    }
  }

  async function handlePicked(item) {
    try {
      const res = await authFetch(`/api/sales/deals/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: 'contacted', markCalled: true }),
      })
      if (res.ok) {
        showToast(`${item.displayName} marked Picked → moved to Contacted`)
        loadAll()
      }
    } catch {
      showToast('Could not update deal status')
    }
  }

  async function handleNotPicked(item) {
    const nextAttempt = item.attempt + 1
    let retryAt = new Date(Date.now() + 2 * 3600 * 1000) // +2 hours
    let noteMsg = `Retry Attempt 2 (+2h) · send WhatsApp`
    let updatedNotes = withAttemptTag(item.notes, Math.min(3, nextAttempt))

    if (nextAttempt === 3) {
      retryAt = new Date()
      retryAt.setDate(retryAt.getDate() + 1)
      retryAt.setHours(11, 0, 0, 0)
      noteMsg = `Retry Attempt 3 (Next day 11:00 AM)`
    } else if (nextAttempt > 3) {
      retryAt = new Date(Date.now() + 7 * 24 * 3600 * 1000)
      noteMsg = `WhatsApp nurture · weekly call (week 1 of 3)`
      if (!updatedNotes.includes('[NURTURE]')) updatedNotes += ' [NURTURE]'
    }

    try {
      await Promise.all([
        authFetch(`/api/sales/deals/${item.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notes: updatedNotes }),
        }),
        authFetch('/api/sales/followups', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dealId: item.id,
            leadName: item.displayName,
            channel: 'Call',
            scheduledAt: toSqlDateTime(retryAt),
            notes: noteMsg,
          }),
        }),
      ])
      showToast(`Auto-retry saved: ${noteMsg}`)
      loadAll()
    } catch {
      showToast('Failed to schedule retry')
    }
  }

  async function handleDoneReminder(rem) {
    const res = await authFetch(`/api/sales/followups/${rem.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'done' }),
    })
    if (res.ok) {
      showToast(`Completed: ${rem.lead_name}`)
      loadAll()
    }
  }

  async function handleSnoozeReminder(rem) {
    const nextTime = new Date(Math.max(Date.now(), new Date(rem.scheduled_at).getTime()) + 3600 * 1000)
    await Promise.all([
      authFetch(`/api/sales/followups/${rem.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'done' }),
      }),
      authFetch('/api/sales/followups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dealId: rem.deal_id || null,
          leadName: rem.lead_name,
          channel: rem.channel || 'Call',
          scheduledAt: toSqlDateTime(nextTime),
          notes: rem.notes || 'Snoozed +1 hour',
        }),
      }),
    ])
    showToast(`Snoozed ${rem.lead_name} by +1 hour`)
    loadAll()
  }

  async function handleSetReminder(e) {
    e.preventDefault()
    if (!form.leadName.trim()) {
      showToast('Select or enter a lead name')
      return
    }
    setSaving(true)
    try {
      const scheduledAt = `${form.date} ${form.time || '15:30'}:00`
      const res = await authFetch('/api/sales/followups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dealId: form.dealId || null,
          leadName: form.leadName.trim(),
          channel: form.channel,
          scheduledAt,
          notes: form.notes.trim() || `${form.channel} follow-up`,
        }),
      })
      if (res.ok) {
        setForm(f => ({ ...f, notes: '' }))
        showToast(`Reminder saved for ${form.leadName}`)
        loadAll()
      } else {
        showToast('Failed to save follow-up reminder')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={`cf-page ${collapsed ? 'collapsed-main' : ''}`}>
      {toast && <div className="cf-toast">{toast}</div>}

      {/* Header */}
      <header className="cf-header">
        <div className="cf-header-left">
          <h1>Calls &amp; follow-ups</h1>
          <p>Live MySQL queue — real click-to-call dialer, automatic retry scheduling &amp; reminders</p>
        </div>

        <div className="cf-header-right">
          <button type="button" className="cf-btn-outline" onClick={loadAll} title="Refresh">
            <RefreshCw size={14} />
          </button>
          <button type="button" className="cf-btn-outline" onClick={() => navigate('/ace/sales-pipeline')}>
            Pipeline
          </button>
          <button type="button" className="cf-btn-primary" onClick={() => navigate('/ace/proposals')}>
            Create proposal
          </button>
        </div>
      </header>

      {/* 5 Live KPI Cards */}
      <section className="cf-kpi-row">
        <div className="cf-kpi-card">
          <span className="cf-kpi-label">Total tracked</span>
          <span className="cf-kpi-num">{kpis.callsToday}</span>
        </div>
        <div className="cf-kpi-card mint">
          <span className="cf-kpi-label">Connected</span>
          <span className="cf-kpi-num">{kpis.connected}</span>
        </div>
        <div className="cf-kpi-card yellow">
          <span className="cf-kpi-label">Not picked — in retry</span>
          <span className="cf-kpi-num">{kpis.notPicked}</span>
        </div>
        <div className="cf-kpi-card">
          <span className="cf-kpi-label">Follow-ups today</span>
          <span className="cf-kpi-num">{kpis.followUpsToday}</span>
        </div>
        <div className="cf-kpi-card rose">
          <span className="cf-kpi-label">Overdue</span>
          <span className="cf-kpi-num">{kpis.overdue}</span>
        </div>
      </section>

      {/* Main 2-Column Layout */}
      <div className="cf-layout">
        {/* Left: Real Not-picked queue */}
        <section>
          <div className="cf-section-head">
            <h2>Not-picked queue</h2>
            <span className="cf-section-note">Live from Sales Deals</span>
          </div>

          <div className="cf-rules">
            <span className="cf-rule-pill">Attempt 1 · instant call</span>
            <span className="cf-rule-pill">Attempt 2 · after 2 hours + WhatsApp</span>
            <span className="cf-rule-pill">Attempt 3 · next day, 11 AM</span>
            <span className="cf-rule-pill nurture">Then · WhatsApp nurture, weekly call for 3 weeks</span>
          </div>

          <div className="cf-queue-list">
            {loading ? (
              <div className="cf-queue-card" style={{ textAlign: 'center', color: '#6b7280' }}>
                Loading real call queue...
              </div>
            ) : queue.length === 0 ? (
              <div className="cf-queue-card" style={{ textAlign: 'center', color: '#6b7280' }}>
                No uncalled leads right now. Add a lead in <strong>Sales pipeline</strong> to start calling.
              </div>
            ) : (
              queue.map(item => (
                <article key={item.id} className="cf-queue-card">
                  <div className="cf-queue-top">
                    <div>
                      <div className="cf-queue-title">{item.displayName}</div>
                      <div className="cf-queue-sub">
                        {item.lead_name}
                        {item.phone ? ` · ${item.phone}` : ' · No phone'}
                        {item.service_interest ? ` · ${item.service_interest}` : ''}
                        {item.source ? ` · ${item.source}` : ''}
                      </div>
                    </div>
                    <span className={`cf-attempt-pill ${item.nurture ? 'nurture' : ''}`}>
                      {item.nurture ? 'Nurture' : `Attempt ${item.attempt} of 3`}
                    </span>
                  </div>

                  <div className="cf-step-bar">
                    {[1, 2, 3].map(step => (
                      <div
                        key={step}
                        className={`cf-step-seg ${item.nurture ? 'nurture' : step <= item.attempt ? 'filled' : ''}`}
                      />
                    ))}
                  </div>

                  <div className="cf-retry-text">{item.retryNote}</div>

                  <div className="cf-queue-actions">
                    <button type="button" className="cf-call-btn" onClick={() => handleCallNow(item)}>
                      <PhoneCall size={13} />
                      <span>Call now</span>
                    </button>
                    <button type="button" className="cf-picked-btn" onClick={() => handlePicked(item)}>
                      Picked
                    </button>
                    <button type="button" className="cf-notpicked-btn" onClick={() => handleNotPicked(item)}>
                      Not picked
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>

        {/* Right: Live Reminders + Schedule Form */}
        <aside className="cf-side">
          <div className="cf-card">
            <div className="cf-card-head">
              <h3>Follow-up reminders</h3>
              <span className="cf-card-date">{formatDateHeading(new Date())}</span>
            </div>

            {grouped.overdue.length === 0 && grouped.dueToday.length === 0 && grouped.upcoming.length === 0 ? (
              <div style={{ fontSize: 12.5, color: '#6b7280', padding: '12px 0' }}>
                No pending follow-ups. Schedule one below.
              </div>
            ) : (
              <>
                {grouped.overdue.length > 0 && (
                  <>
                    <div className="cf-group-label overdue">OVERDUE</div>
                    {grouped.overdue.map(r => (
                      <div key={r.id} className="cf-rem-card overdue">
                        <span className="cf-rem-time">{formatTimeShort(r.scheduled_at)}</span>
                        <div className="cf-rem-body">
                          <div className="cf-rem-title">{r.lead_name}</div>
                          <div className="cf-rem-note">{r.channel} · {r.notes || 'Follow up'}</div>
                        </div>
                        <div className="cf-rem-actions">
                          <button type="button" className="cf-done-btn" onClick={() => handleDoneReminder(r)}>Done</button>
                          <button type="button" className="cf-snooze-btn" onClick={() => handleSnoozeReminder(r)}>+1 hour</button>
                        </div>
                      </div>
                    ))}
                  </>
                )}

                {grouped.dueToday.length > 0 && (
                  <>
                    <div className="cf-group-label due">DUE TODAY</div>
                    {grouped.dueToday.map(r => (
                      <div key={r.id} className="cf-rem-card due">
                        <span className="cf-rem-time">{formatTimeShort(r.scheduled_at)}</span>
                        <div className="cf-rem-body">
                          <div className="cf-rem-title">{r.lead_name}</div>
                          <div className="cf-rem-note">{r.channel} · {r.notes || 'Follow up'}</div>
                        </div>
                        <div className="cf-rem-actions">
                          <button type="button" className="cf-done-btn" onClick={() => handleDoneReminder(r)}>Done</button>
                          <button type="button" className="cf-snooze-btn" onClick={() => handleSnoozeReminder(r)}>+1 hour</button>
                        </div>
                      </div>
                    ))}
                  </>
                )}

                {grouped.upcoming.length > 0 && (
                  <>
                    <div className="cf-group-label tomorrow">UPCOMING</div>
                    {grouped.upcoming.map(r => (
                      <div key={r.id} className="cf-rem-card tomorrow">
                        <span className="cf-rem-time">{formatTimeShort(r.scheduled_at)}</span>
                        <div className="cf-rem-body">
                          <div className="cf-rem-title">{r.lead_name}</div>
                          <div className="cf-rem-note">{r.channel} · {r.notes || 'Follow up'}</div>
                        </div>
                        <div className="cf-rem-actions">
                          <button type="button" className="cf-done-btn" onClick={() => handleDoneReminder(r)}>Done</button>
                          <button type="button" className="cf-snooze-btn" onClick={() => handleSnoozeReminder(r)}>+1 hour</button>
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </>
            )}
          </div>

          <form className="cf-card" onSubmit={handleSetReminder}>
            <div className="cf-card-head" style={{ marginBottom: 10 }}>
              <h3>Schedule a follow-up</h3>
            </div>

            <div className="cf-form-grid">
              <div className="cf-field" style={{ marginBottom: 0 }}>
                <label htmlFor="cf-lead">Lead</label>
                {deals.length > 0 ? (
                  <select
                    id="cf-lead"
                    className="cf-select"
                    value={form.dealId}
                    onChange={e => {
                      const d = deals.find(x => String(x.id) === String(e.target.value))
                      setForm(f => ({
                        ...f,
                        dealId: e.target.value,
                        leadName: d ? (d.company_name || d.lead_name) : '',
                      }))
                    }}
                  >
                    {deals.map(d => (
                      <option key={d.id} value={d.id}>{d.company_name || d.lead_name}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="cf-lead"
                    type="text"
                    className="cf-input"
                    placeholder="Lead name"
                    value={form.leadName}
                    onChange={e => setForm(f => ({ ...f, leadName: e.target.value }))}
                    required
                  />
                )}
              </div>
              <div className="cf-field" style={{ marginBottom: 0 }}>
                <label htmlFor="cf-channel">Channel</label>
                <select
                  id="cf-channel"
                  className="cf-select"
                  value={form.channel}
                  onChange={e => setForm(f => ({ ...f, channel: e.target.value }))}
                >
                  <option value="Call">Call</option>
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Meeting">Meeting</option>
                  <option value="Email">Email</option>
                </select>
              </div>
            </div>

            <div className="cf-form-grid">
              <div className="cf-field" style={{ marginBottom: 0 }}>
                <label htmlFor="cf-date">Date</label>
                <input
                  id="cf-date"
                  type="date"
                  className="cf-input"
                  value={form.date}
                  onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                  required
                />
              </div>
              <div className="cf-field" style={{ marginBottom: 0 }}>
                <label htmlFor="cf-time">Time</label>
                <input
                  id="cf-time"
                  type="time"
                  className="cf-input"
                  value={form.time}
                  onChange={e => setForm(f => ({ ...f, time: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div className="cf-field">
              <input
                type="text"
                className="cf-input"
                placeholder="Purpose — e.g. confirm budget and start date"
                value={form.notes}
                onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
              />
            </div>

            <div className="cf-form-note">
              Saved directly to MySQL (`sales_followups`). Shows live across all sales reps.
            </div>

            <button type="submit" className="cf-submit-btn" disabled={saving}>
              {saving ? 'Saving...' : 'Set reminder'}
            </button>
          </form>

          {grouped.overdue.length > 0 && (
            <div className="cf-ace-callout" style={{ background: '#fef2f2', borderColor: '#f9d7d7', color: '#991b1b' }}>
              <strong style={{ color: '#b42318' }}>Action needed</strong>
              {grouped.overdue.length} overdue follow-up{grouped.overdue.length === 1 ? '' : 's'} — next up: <strong>{grouped.overdue[0].lead_name}</strong>.
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
