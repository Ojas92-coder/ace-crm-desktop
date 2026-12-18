import React, { useEffect, useState } from 'react'
import { Clock, LogIn, LogOut, RefreshCw, Calendar, CheckCircle2, XCircle } from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import '../components/dashboard.css'

export default function HrAttendance({ collapsed }) {
  const [records, setRecords] = useState([])
  const [leaves, setLeaves] = useState([])
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [leaveForm, setLeaveForm] = useState({ startDate: '', endDate: '', reason: '' })
  const user = auth.getUser()

  async function loadHr() {
    setLoading(true)
    try {
      const [aRes, lRes] = await Promise.all([
        authFetch(`/api/hr/attendance?month=${month}`),
        authFetch('/api/hr/leaves'),
      ])
      if (aRes.ok) {
        const d = await aRes.json()
        setRecords(Array.isArray(d.records) ? d.records : Array.isArray(d.attendance) ? d.attendance : [])
      }
      if (lRes.ok) {
        const l = await lRes.json()
        setLeaves(Array.isArray(l.leaves) ? l.leaves : [])
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadHr()
  }, [month])

  async function handleCheckIn() {
    setBusy(true)
    try {
      const res = await authFetch('/api/hr/check-in', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) alert(d.error || 'Check-in failed')
      else loadHr()
    } finally {
      setBusy(false)
    }
  }

  async function handleCheckOut() {
    setBusy(true)
    try {
      const res = await authFetch('/api/hr/check-out', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) alert(d.error || 'Check-out failed')
      else loadHr()
    } finally {
      setBusy(false)
    }
  }

  async function handleApplyLeave(e) {
    e.preventDefault()
    if (!leaveForm.startDate || !leaveForm.endDate) return
    const res = await authFetch('/api/hr/leaves', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(leaveForm),
    })
    if (res.ok) {
      setLeaveForm({ startDate: '', endDate: '', reason: '' })
      loadHr()
    }
  }

  async function handleReviewLeave(id, status) {
    await authFetch(`/api/hr/leaves/${id}/review`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    loadHr()
  }

  return (
    <div className={`dash-page-wrapper ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px' }}>
      <header className="page-header-v2" style={{ marginBottom: 20 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>HR &amp; Attendance</h1>
            <span className="page-count-badge" style={{ background: 'rgba(16, 185, 129, 0.14)', color: '#10b981' }}>
              LIVE CHECK-IN / LEAVES
            </span>
          </div>
          <p className="page-subtitle">Daily check-in/out, monthly attendance log &amp; leave approvals</p>
        </div>
        <div className="page-header-actions" style={{ display: 'flex', gap: 10 }}>
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }} />
          <button type="button" className="btn-dash-action" onClick={loadHr}><RefreshCw size={14} /> <span>Refresh</span></button>
          <button type="button" className="btn-primary" disabled={busy} onClick={handleCheckIn} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: '#10b981', borderColor: '#059669' }}>
            <LogIn size={14} /> <span>Check In</span>
          </button>
          <button type="button" className="btn-dash-action" disabled={busy} onClick={handleCheckOut} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <LogOut size={14} /> <span>Check Out</span>
          </button>
        </div>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ marginTop: 0, fontSize: 15, fontWeight: 700 }}>Attendance Log ({month})</h3>
          {loading ? (
            <div style={{ padding: 24, color: 'var(--muted)' }}>Loading attendance...</div>
          ) : records.length === 0 ? (
            <div style={{ padding: 24, color: 'var(--muted)' }}>No attendance records for {month} yet.</div>
          ) : (
            <div style={{ maxHeight: 380, overflowY: 'auto' }}>
              {records.map((r, i) => (
                <div key={r.id || i} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{r.user_name || r.name || user?.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>{String(r.work_date || r.date || '').slice(0, 10)}</div>
                  </div>
                  <div style={{ textAlign: 'right', fontSize: 12 }}>
                    <span style={{ padding: '2px 8px', borderRadius: 999, background: 'rgba(16,185,129,0.14)', color: '#10b981', fontWeight: 700 }}>
                      {r.status || 'Present'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ marginTop: 0, fontSize: 15, fontWeight: 700 }}>Leave Requests</h3>
          <form onSubmit={handleApplyLeave} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14, paddingBottom: 14, borderBottom: '1px solid var(--border)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <input type="date" required value={leaveForm.startDate} onChange={(e) => setLeaveForm((f) => ({ ...f, startDate: e.target.value }))} style={{ padding: '7px 9px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)', fontSize: 12 }} />
              <input type="date" required value={leaveForm.endDate} onChange={(e) => setLeaveForm((f) => ({ ...f, endDate: e.target.value }))} style={{ padding: '7px 9px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)', fontSize: 12 }} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input type="text" placeholder="Leave reason..." value={leaveForm.reason} onChange={(e) => setLeaveForm((f) => ({ ...f, reason: e.target.value }))} style={{ flex: 1, padding: '7px 9px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)', fontSize: 12 }} />
              <button type="submit" className="btn-primary">Apply Leave</button>
            </div>
          </form>

          {leaves.length === 0 ? (
            <div style={{ color: 'var(--muted)', fontSize: 13 }}>No leave requests.</div>
          ) : (
            leaves.map((l) => (
              <div key={l.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border)', fontSize: 12 }}>
                <div>
                  <strong>{l.user_name || 'Employee'}</strong> ({String(l.start_date || '').slice(0, 10)} → {String(l.end_date || '').slice(0, 10)})
                  <div style={{ color: 'var(--muted)' }}>{l.reason}</div>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span style={{ fontWeight: 700, textTransform: 'uppercase', color: l.status === 'approved' ? '#10b981' : l.status === 'rejected' ? '#ef4444' : '#f59e0b' }}>{l.status}</span>
                  {l.status === 'pending' && (
                    <>
                      <button type="button" onClick={() => handleReviewLeave(l.id, 'approved')} style={{ background: 'none', border: 'none', color: '#10b981', cursor: 'pointer' }}><CheckCircle2 size={16} /></button>
                      <button type="button" onClick={() => handleReviewLeave(l.id, 'rejected')} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}><XCircle size={16} /></button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
