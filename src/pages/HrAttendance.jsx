import React, { useEffect, useMemo, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { authFetch } from '../utils/api'
import { saveAttendancePaidDays } from '../utils/attendancePayrollSync'
import './hr-attendance.css'

const STATUS_OPTIONS = [
  { id: 'present', label: 'Present', code: 'P' },
  { id: 'late', label: 'Late', code: 'L' },
  { id: 'half_day', label: 'Half day', code: 'H' },
  { id: 'leave', label: 'Leave', code: 'V' },
  { id: 'absent', label: 'Absent', code: 'A' },
]

function formatTime(val) {
  if (!val) return '—'
  const d = new Date(val)
  if (Number.isNaN(d.getTime())) return String(val)
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
}

function normalizeStatus(st) {
  const s = String(st || 'present').toLowerCase()
  if (['present', 'late', 'half_day', 'leave', 'absent'].includes(s)) return s
  if (s === 'half') return 'half_day'
  if (s === 'on_leave') return 'leave'
  return 'present'
}

export default function HrAttendance({ collapsed }) {
  const [rows, setRows] = useState([])
  const [leaves, setLeaves] = useState([])
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')

  function showToast(msg) {
    setToast(msg)
    setTimeout(() => setToast(''), 2800)
  }

  async function loadAll() {
    setLoading(true)
    try {
      const [aRes, lRes, uRes] = await Promise.all([
        authFetch('/api/hr/attendance').catch(() => null),
        authFetch('/api/hr/leaves').catch(() => null),
        authFetch('/api/users').catch(() => null),
      ])

      let usersList = []
      if (uRes?.ok) {
        const uData = await uRes.json()
        usersList = (Array.isArray(uData) ? uData : uData?.users || []).filter(
          u => String(u.role || '').toLowerCase() !== 'client'
        )
      }

      if (aRes?.ok) {
        const aData = await aRes.json()
        const records = Array.isArray(aData?.records)
          ? aData.records
          : Array.isArray(aData?.attendance)
          ? aData.attendance
          : []
        if (records.length > 0) {
          setRows(
            records.map(r => ({
              id: r.user_id || r.id,
              name: r.user_name || r.full_name || r.name || 'Employee',
              dept: r.department || r.role || 'Team',
              inTime: formatTime(r.check_in_at),
              outTime: r.check_out_at ? formatTime(r.check_out_at) : 'Not yet',
              status: normalizeStatus(r.status),
            }))
          )
        } else {
          setRows(
            usersList.map(u => ({
              id: u.id || u._id,
              name: u.full_name || u.name || u.username || 'Employee',
              dept: u.department || u.role || 'Team',
              inTime: '—',
              outTime: '—',
              status: 'absent',
            }))
          )
        }
      }

      if (lRes?.ok) {
        const lData = await lRes.json()
        const list = Array.isArray(lData?.leaves) ? lData.leaves : []
        setLeaves(list.filter(lv => String(lv.status || 'pending').toLowerCase() === 'pending'))
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  const counts = useMemo(() => ({
    present: rows.filter(r => r.status === 'present').length,
    late: rows.filter(r => r.status === 'late').length,
    half_day: rows.filter(r => r.status === 'half_day').length,
    leave: rows.filter(r => r.status === 'leave').length,
    absent: rows.filter(r => r.status === 'absent').length,
  }), [rows])

  useEffect(() => {
    if (rows.length === 0) return
    const map = {}
    rows.forEach(emp => {
      const delta = emp.status === 'absent' ? -1 : emp.status === 'half_day' ? -0.5 : 0
      map[emp.name] = Math.max(0, 24 + delta)
    })
    saveAttendancePaidDays(map)
  }, [rows])

  function handleStatusChange(empId, nextStatus) {
    setRows(prev => prev.map(r => (r.id === empId ? { ...r, status: nextStatus } : r)))
  }

  async function handleLeaveAction(leave, decision) {
    const res = await authFetch(`/api/hr/leaves/${leave.id}/review`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: decision }),
    })
    if (res.ok) {
      showToast(`${decision === 'approved' ? 'Approved' : 'Rejected'}: ${leave.user_name || 'Employee'}`)
      loadAll()
    } else {
      showToast('Could not review leave request')
    }
  }

  function handleExport() {
    const header = ['Employee', 'Department', 'In', 'Out', 'Status']
    const lines = rows.map(r => [`"${r.name}"`, `"${r.dept}"`, `"${r.inTime}"`, `"${r.outTime}"`, `"${r.status}"`].join(','))
    const csv = [header.join(','), ...lines].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `attendance-${new Date().toISOString().slice(0, 7)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className={`hr-page ${collapsed ? 'collapsed-main' : ''}`}>
      {toast && <div className="hr-toast">{toast}</div>}

      <header className="hr-header">
        <div className="hr-header-left">
          <h1>HR &amp; attendance</h1>
          <p>{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })} · Live MySQL attendance &amp; leaves</p>
        </div>
        <div className="hr-header-right">
          <button type="button" className="hr-export-btn" onClick={loadAll}><RefreshCw size={13} /></button>
          <button type="button" className="hr-export-btn" onClick={handleExport}>Export month (.csv)</button>
          <span className="hr-sync-pill">Syncs live to Founder payroll</span>
        </div>
      </header>

      <section className="hr-kpi-row">
        <div className="hr-kpi-card present"><span className="hr-kpi-label">Present</span><span className="hr-kpi-num">{counts.present}</span></div>
        <div className="hr-kpi-card late"><span className="hr-kpi-label">Late</span><span className="hr-kpi-num">{counts.late}</span></div>
        <div className="hr-kpi-card half_day"><span className="hr-kpi-label">Half day</span><span className="hr-kpi-num">{counts.half_day}</span></div>
        <div className="hr-kpi-card leave"><span className="hr-kpi-label">On leave</span><span className="hr-kpi-num">{counts.leave}</span></div>
        <div className="hr-kpi-card absent"><span className="hr-kpi-label">Absent</span><span className="hr-kpi-num">{counts.absent}</span></div>
      </section>

      <div className="hr-layout">
        <section className="hr-card">
          <div className="hr-card-head">
            <h2>Today&apos;s attendance</h2>
            <span className="hr-card-sub">Live team roster · HR corrections sync straight to Payroll</span>
          </div>

          <div className="hr-table-wrap">
            {loading ? (
              <div style={{ padding: 36, textAlign: 'center', color: '#6b7280', fontSize: 13 }}>Loading real attendance...</div>
            ) : rows.length === 0 ? (
              <div style={{ padding: 36, textAlign: 'center', color: '#6b7280', fontSize: 13 }}>No active employees found.</div>
            ) : (
              <table className="hr-table">
                <thead><tr><th>Employee</th><th>In</th><th>Out</th><th>Status</th></tr></thead>
                <tbody>
                  {rows.map(emp => (
                    <tr key={emp.id}>
                      <td>
                        <div className="hr-emp-name">{emp.name}</div>
                        <div className="hr-emp-dept">{emp.dept}</div>
                      </td>
                      <td className="hr-time">{emp.inTime}</td>
                      <td className="hr-out">{emp.outTime}</td>
                      <td>
                        <div className="hr-status-group">
                          {STATUS_OPTIONS.map(opt => (
                            <button
                              key={opt.id}
                              type="button"
                              className={`hr-status-btn ${emp.status === opt.id ? `active ${opt.id}` : ''}`}
                              onClick={() => handleStatusChange(emp.id, opt.id)}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <aside className="hr-side">
          <div className="hr-card hr-card-padded">
            <div className="hr-card-head" style={{ padding: '0 0 12px' }}>
              <h3>Leave requests ({leaves.length})</h3>
            </div>
            <div className="hr-leave-list">
              {leaves.length > 0 ? leaves.map(lv => (
                <div key={lv.id} className="hr-leave-item">
                  <div className="hr-leave-top">
                    <span className="hr-leave-name">{lv.user_name || 'Employee'}</span>
                    <span className="hr-leave-tag">{lv.leave_type || 'Leave'}</span>
                  </div>
                  <div className="hr-leave-meta">{lv.start_date || ''} {lv.end_date ? `– ${lv.end_date}` : ''}</div>
                  <div className="hr-leave-note">{lv.reason || 'Requested leave'}</div>
                  <div className="hr-leave-actions">
                    <button type="button" className="hr-approve-btn" onClick={() => handleLeaveAction(lv, 'approved')}>Approve</button>
                    <button type="button" className="hr-reject-btn" onClick={() => handleLeaveAction(lv, 'rejected')}>Reject</button>
                  </div>
                </div>
              )) : (
                <div style={{ fontSize: 12.5, color: '#6b7280', padding: '8px 0' }}>No pending leave requests.</div>
              )}
            </div>
          </div>

          <div className="hr-dark-card">
            <h3>How check-in works</h3>
            <p>
              Employees check in from Mark Attendance on office Wi-Fi, or via WhatsApp &quot;IN&quot;. Paid days feed straight into the Founder portal salary calculation.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
