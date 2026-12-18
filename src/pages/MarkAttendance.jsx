import React, { useEffect, useState } from 'react'
import { CheckCircle2, Clock, LogOut, Calendar, RefreshCw, Send } from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import '../components/dashboard.css'

function formatTime(raw) {
  if (!raw) return '—'
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
}

function formatDuration(inAt, outAt) {
  if (!inAt || !outAt) return ''
  const diffMin = Math.max(0, Math.round((new Date(outAt).getTime() - new Date(inAt).getTime()) / 60000))
  const h = Math.floor(diffMin / 60)
  const m = diffMin % 60
  return `${h}h ${m}m`
}

export default function MarkAttendance({ collapsed }) {
  const user = auth.getUser()
  const [todayRecord, setTodayRecord] = useState(null)
  const [records, setRecords] = useState([])
  const [leaves, setLeaves] = useState([])
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [leaveForm, setLeaveForm] = useState({ leaveType: 'casual', startDate: '', endDate: '', reason: '' })
  const [leaveSuccess, setLeaveSuccess] = useState('')

  async function loadMyAttendance() {
    setLoading(true)
    try {
      const res = await authFetch(`/api/hr/my-attendance?monthKey=${month}`)
      if (res.ok) {
        const d = await res.json()
        setTodayRecord(d.today || null)
        setRecords(Array.isArray(d.records) ? d.records : [])
        setLeaves(Array.isArray(d.leaves) ? d.leaves : [])
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadMyAttendance()
  }, [month])

  async function handleMarkPresent() {
    setBusy(true)
    try {
      const res = await authFetch('/api/hr/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: 'manual' }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) {
        alert(d.error || 'Could not mark attendance')
      } else {
        await loadMyAttendance()
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleCheckOut() {
    setBusy(true)
    try {
      const res = await authFetch('/api/hr/check-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) {
        alert(d.error || 'Check-out failed')
      } else {
        await loadMyAttendance()
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleApplyLeave(e) {
    e.preventDefault()
    if (!leaveForm.startDate || !leaveForm.endDate) return
    setLeaveSuccess('')
    const res = await authFetch('/api/hr/leaves', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(leaveForm),
    })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) {
      alert(d.error || 'Failed to submit leave request')
      return
    }
    setLeaveForm({ leaveType: 'casual', startDate: '', endDate: '', reason: '' })
    setLeaveSuccess('Leave request sent to HR!')
    loadMyAttendance()
  }

  const todayDisplay = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })

  return (
    <div className={`dash-page-wrapper ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px' }}>
      <header className="page-header-v2" style={{ marginBottom: 20 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Mark Attendance</h1>
            <span className="page-count-badge" style={{ background: todayRecord ? 'var(--success-bg)' : 'var(--warning-bg)', color: todayRecord ? 'var(--success)' : 'var(--warning)' }}>
              {todayRecord ? 'PRESENT TODAY' : 'NOT MARKED YET'}
            </span>
          </div>
          <p className="page-subtitle">
            {user?.full_name || user?.name} {user?.email ? `(${user.email})` : ''} • {todayDisplay}
          </p>
        </div>
        <div className="page-header-actions" style={{ display: 'flex', gap: 10 }}>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)' }}
          />
          <button type="button" className="btn-dash-action" onClick={loadMyAttendance}>
            <RefreshCw size={14} /> <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* Today's 1-Click Present Card */}
      <div className="card" style={{ padding: 20, marginBottom: 20, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 48, height: 48, borderRadius: 12, background: todayRecord ? 'var(--success-bg)' : 'var(--accent-light)', color: todayRecord ? 'var(--success)' : 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <CheckCircle2 size={24} />
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>
              {todayRecord?.check_out_at
                ? 'Day Completed (In & Out Recorded)'
                : todayRecord
                ? 'Today’s Attendance Marked (In-Time Saved)'
                : 'Mark Your Attendance for Today'}
            </div>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>
              {todayRecord
                ? `In-Time: ${formatTime(todayRecord.check_in_at)}${
                    todayRecord.check_out_at
                      ? ` • Out-Time: ${formatTime(todayRecord.check_out_at)} • Total: ${formatDuration(todayRecord.check_in_at, todayRecord.check_out_at)}`
                      : ' • Click "Check Out" when leaving office'
                  }`
                : 'Click "Mark Present" once to log your name, email, date, and office In-Time.'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="btn-primary"
            disabled={busy || Boolean(todayRecord)}
            onClick={handleMarkPresent}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, opacity: todayRecord ? 0.55 : 1, cursor: todayRecord ? 'not-allowed' : 'pointer' }}
          >
            <CheckCircle2 size={15} />
            <span>{todayRecord ? 'Marked Present ✓' : busy ? 'Marking...' : 'Mark Present (In)'}</span>
          </button>
          <button
            type="button"
            className="btn-dash-action"
            disabled={busy || !todayRecord || Boolean(todayRecord?.check_out_at)}
            onClick={handleCheckOut}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              opacity: !todayRecord || todayRecord?.check_out_at ? 0.55 : 1,
              cursor: !todayRecord || todayRecord?.check_out_at ? 'not-allowed' : 'pointer',
            }}
          >
            <LogOut size={14} />
            <span>{todayRecord?.check_out_at ? 'Checked Out ✓' : 'Check Out (Out)'}</span>
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
        {/* Personal Attendance History */}
        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ marginTop: 0, fontSize: 15, fontWeight: 700 }}>My Attendance Log ({month})</h3>
          {loading ? (
            <div style={{ padding: 24, color: 'var(--muted)' }}>Loading...</div>
          ) : records.length === 0 ? (
            <div style={{ padding: 24, color: 'var(--muted)', fontSize: 13 }}>No attendance records for {month} yet.</div>
          ) : (
            <div style={{ maxHeight: 340, overflowY: 'auto' }}>
              {records.map((r) => (
                <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--border-subtle)', fontSize: 13 }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{String(r.work_date || '').slice(0, 10)}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                      In: {formatTime(r.check_in_at)} • Out: {formatTime(r.check_out_at)}
                    </div>
                  </div>
                  <span style={{ padding: '3px 9px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: 'var(--success-bg)', color: 'var(--success)', textTransform: 'uppercase' }}>
                    {r.status || 'present'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Apply for Leave */}
        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ marginTop: 0, fontSize: 15, fontWeight: 700 }}>Apply for Leave</h3>
          {leaveSuccess && (
            <div style={{ padding: '8px 12px', borderRadius: 8, background: 'var(--success-bg)', color: 'var(--success)', fontSize: 12, fontWeight: 600, marginBottom: 10 }}>
              {leaveSuccess}
            </div>
          )}
          <form onSubmit={handleApplyLeave} style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16, paddingBottom: 14, borderBottom: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              <select
                value={leaveForm.leaveType}
                onChange={(e) => setLeaveForm((f) => ({ ...f, leaveType: e.target.value }))}
                style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card-2)', color: 'var(--text)', fontSize: 12 }}
              >
                <option value="casual">Casual Leave</option>
                <option value="sick">Sick Leave</option>
                <option value="paid">Paid Leave</option>
                <option value="unpaid">Unpaid Leave</option>
              </select>
              <input
                type="date"
                required
                value={leaveForm.startDate}
                onChange={(e) => setLeaveForm((f) => ({ ...f, startDate: e.target.value }))}
                style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card-2)', color: 'var(--text)', fontSize: 12 }}
              />
              <input
                type="date"
                required
                value={leaveForm.endDate}
                onChange={(e) => setLeaveForm((f) => ({ ...f, endDate: e.target.value }))}
                style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card-2)', color: 'var(--text)', fontSize: 12 }}
              />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                placeholder="Reason for leave..."
                value={leaveForm.reason}
                onChange={(e) => setLeaveForm((f) => ({ ...f, reason: e.target.value }))}
                style={{ flex: 1, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card-2)', color: 'var(--text)', fontSize: 12 }}
              />
              <button type="submit" className="btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Send size={13} /> <span>Request Leave</span>
              </button>
            </div>
          </form>

          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginBottom: 8 }}>MY LEAVE REQUESTS</div>
          {leaves.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>No leave requests yet.</div>
          ) : (
            leaves.map((l) => (
              <div key={l.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border-subtle)', fontSize: 12 }}>
                <div>
                  <strong style={{ textTransform: 'capitalize' }}>{l.leave_type}</strong> ({String(l.start_date || '').slice(0, 10)} → {String(l.end_date || '').slice(0, 10)})
                  {l.reason && <div style={{ color: 'var(--muted)' }}>{l.reason}</div>}
                </div>
                <span style={{ fontWeight: 700, textTransform: 'uppercase', color: l.status === 'approved' ? 'var(--success)' : l.status === 'rejected' ? 'var(--danger)' : 'var(--warning)' }}>
                  {l.status}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
