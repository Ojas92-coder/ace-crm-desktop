import React, { useEffect, useMemo, useState } from 'react'
import { authFetch, resolveUrl } from '../utils/api'
import auth from '../utils/auth'
import './hr-attendance.css'

function getLocalDateStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function toDateKey(raw) {
  if (!raw) return ''
  const s = String(raw)
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const dt = new Date(s)
  if (Number.isNaN(dt.getTime())) return s.slice(0, 10)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

function formatTime(raw) {
  if (!raw) return '—'
  const dt = new Date(raw)
  if (Number.isNaN(dt.getTime())) return '—'
  return dt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
}

function isWeeklyOff(year, month1, day) {
  const d = new Date(year, month1 - 1, day)
  const dow = d.getDay()
  if (dow === 0) return true // Sunday
  if (dow === 6) {
    const satIndex = Math.ceil(day / 7)
    if (satIndex === 1 || satIndex === 3) return true // 1st & 3rd Saturday off
  }
  return false
}

const STATUS_BUTTONS = [
  { key: 'present', label: 'Present' },
  { key: 'late', label: 'Late' },
  { key: 'half_day', label: 'Half day' },
  { key: 'leave', label: 'Leave' },
  { key: 'absent', label: 'Absent' },
]

export default function HrAttendance({ collapsed }) {
  const todayStr = useMemo(() => getLocalDateStr(), [])
  const [month] = useState(todayStr.slice(0, 7))
  const [records, setRecords] = useState([])
  const [register, setRegister] = useState([])
  const [leaves, setLeaves] = useState([])
  const [loading, setLoading] = useState(true)
  const [updatingId, setUpdatingId] = useState(null)

  const currentUser = auth.getUser()
  const userRoles = (currentUser?.roles || (currentUser?.role ? [currentUser.role] : []))
    .map((r) => String(r).toLowerCase())
  const canEditAttendance = userRoles.some((r) => ['hr', 'superadmin', 'founder'].includes(r))

  async function loadHr() {
    setLoading(true)
    try {
      const [aRes, lRes] = await Promise.all([
        authFetch(`/api/hr/attendance?monthKey=${month}`),
        authFetch('/api/hr/leaves'),
      ])
      if (aRes.ok) {
        const d = await aRes.json()
        setRecords(Array.isArray(d.records) ? d.records : [])
        setRegister(Array.isArray(d.register) ? d.register : [])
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

  async function handleMarkStatus(userId, nextStatus) {
    if (!canEditAttendance) return
    setUpdatingId(`${userId}-${nextStatus}`)
    try {
      const res = await authFetch('/api/hr/attendance/mark', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, workDate: todayStr, status: nextStatus }),
      })
      if (res.ok) {
        await loadHr()
      } else {
        const d = await res.json().catch(() => ({}))
        alert(d.message || d.error || 'Only HR or Super Admin (Palash) can change attendance status')
      }
    } finally {
      setUpdatingId(null)
    }
  }

  async function handleReviewLeave(id, status) {
    const res = await authFetch(`/api/hr/leaves/${id}/review`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    if (res.ok) {
      loadHr()
    } else {
      const d = await res.json().catch(() => ({}))
      alert(d.error || 'Could not update leave status')
    }
  }

  function handleExport(onlyToday = false) {
    const token = auth.getAuth()?.token
    const queryStr = onlyToday ? `workDate=${todayStr}` : `monthKey=${month}`
    const url = resolveUrl(`/api/hr/attendance/export?${queryStr}`)
    fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => r.blob())
      .then((blob) => {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = onlyToday ? `attendance-${todayStr}.xlsx` : `attendance-${month}.xlsx`
        a.click()
      })
      .catch(() => alert('Export failed'))
  }

  const todayRows = useMemo(() => {
    const todayRecMap = new Map()
    records.forEach((r) => {
      if (toDateKey(r.work_date) === todayStr) {
        todayRecMap.set(Number(r.user_id), r)
      }
    })

    const approvedLeaveToday = new Set()
    leaves.forEach((l) => {
      if (l.status === 'approved') {
        const s = toDateKey(l.start_date)
        const e = toDateKey(l.end_date || l.start_date)
        if (todayStr >= s && todayStr <= e) approvedLeaveToday.add(Number(l.user_id))
      }
    })

    return register.map((emp) => {
      const uid = Number(emp.user_id)
      const rec = todayRecMap.get(uid)
      let currentStatus = 'absent'
      if (rec) {
        if (rec.status === 'half_day' || rec.is_half_day) currentStatus = 'half_day'
        else if (rec.status === 'leave') currentStatus = 'leave'
        else if (rec.status === 'absent') currentStatus = 'absent'
        else if (rec.is_late) currentStatus = 'late'
        else currentStatus = 'present'
      } else if (approvedLeaveToday.has(uid)) {
        currentStatus = 'present'
      }

      const notesStr = String(rec?.notes || '')
      const isOvertime = /\b(ot|overtime)\b/i.test(notesStr)
      const isApprovedLeave = /approved leave/i.test(notesStr) || (!rec && approvedLeaveToday.has(uid))

      return {
        userId: uid,
        name: emp.name,
        department: emp.department || emp.designation || 'Operations',
        inTime: rec?.check_in_at ? formatTime(rec.check_in_at) : '—',
        outTime: rec?.check_in_at ? (rec.check_out_at ? formatTime(rec.check_out_at) : 'Not yet') : '—',
        status: currentStatus,
        isOvertime,
        isApprovedLeave,
      }
    })
  }, [register, records, leaves, todayStr])

  const kpis = useMemo(() => {
    return {
      present: todayRows.filter((r) => r.status === 'present').length,
      late: todayRows.filter((r) => r.status === 'late').length,
      halfDay: todayRows.filter((r) => r.status === 'half_day').length,
      onLeave: todayRows.filter((r) => r.status === 'leave').length,
      absent: todayRows.filter((r) => r.status === 'absent').length,
    }
  }, [todayRows])

  const pendingLeaves = useMemo(() => leaves.filter((l) => l.status === 'pending'), [leaves])

  const [yearNum, monthNum] = month.split('-').map(Number)
  const monthName = new Date(yearNum, monthNum - 1, 1).toLocaleDateString('en-GB', { month: 'long' })
  const daysElapsed = Number(todayStr.slice(8, 10))
  const dayNumbers = useMemo(() => Array.from({ length: Math.min(daysElapsed, 31) }, (_, i) => i + 1), [daysElapsed])

  const recordLookup = useMemo(() => {
    const map = new Map()
    records.forEach((r) => {
      const dStr = toDateKey(r.work_date)
      map.set(`${r.user_id}-${dStr}`, r)
    })
    return map
  }, [records])

  const todayFormatted = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  const lastDayOfMonth = new Date(yearNum, monthNum, 0).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  })

  return (
    <div className={`hr-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* Header */}
      <header className="hr-header">
        <div>
          <h1 className="hr-title">HR &amp; attendance</h1>
          <p className="hr-subtitle">
            {todayFormatted} · Office hours 10:00 AM – 7:00 PM, Monday to Saturday (1st and 3rd Saturdays off)
          </p>
        </div>

        <div className="hr-header-actions">
          <button type="button" className="hr-btn-export" onClick={() => handleExport(true)}>
            Export today (.xlsx)
          </button>
          <button type="button" className="hr-btn-export" onClick={() => handleExport(false)}>
            Export month (.xlsx)
          </button>
          <span className="hr-sync-pill">Syncs to payroll on {lastDayOfMonth}</span>
        </div>
      </header>

      {/* 5 KPI Cards */}
      <section className="hr-kpi-grid">
        <div className="hr-kpi-card is-present">
          <span className="hr-kpi-label">Present</span>
          <span className="hr-kpi-value">{kpis.present}</span>
        </div>

        <div className="hr-kpi-card is-late">
          <span className="hr-kpi-label">Late</span>
          <span className="hr-kpi-value">{kpis.late}</span>
        </div>

        <div className="hr-kpi-card is-half">
          <span className="hr-kpi-label">Half day</span>
          <span className="hr-kpi-value">{kpis.halfDay}</span>
        </div>

        <div className="hr-kpi-card is-leave">
          <span className="hr-kpi-label">On leave</span>
          <span className="hr-kpi-value">{kpis.onLeave}</span>
        </div>

        <div className="hr-kpi-card is-absent">
          <span className="hr-kpi-label">Absent</span>
          <span className="hr-kpi-value">{kpis.absent}</span>
        </div>
      </section>

      {/* Main 2-Column Layout */}
      <div className="hr-main-grid">
        {/* Left: Today's Attendance */}
        <section className="hr-panel">
          <div className="hr-panel-head">
            <h2>Today&apos;s attendance</h2>
            <span className="hr-head-hint">Auto-login 10 AM–7 PM · 10:15 grace (3rd day = Half day) · After 7 PM = OT</span>
          </div>

          <div className="hr-table-wrap">
            <table className="hr-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>In</th>
                  <th>Out</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: 32, color: '#6b7280' }}>
                      Loading attendance...
                    </td>
                  </tr>
                ) : todayRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: 32, color: '#6b7280' }}>
                      No active employees found.
                    </td>
                  </tr>
                ) : (
                  todayRows.map((row) => (
                    <tr key={row.userId}>
                      <td>
                        <div className="hr-emp-name">
                          {row.name}
                          {row.isOvertime && (
                            <span className="hr-ot-badge" title="Worked Overtime after 7:00 PM">OT</span>
                          )}
                          {row.isApprovedLeave && (
                            <span className="hr-leave-present-badge" title="Approved Leave marked Present">Approved Leave</span>
                          )}
                        </div>
                        <div className="hr-emp-dept">{row.department}</div>
                      </td>
                      <td>{row.inTime}</td>
                      <td style={{ color: row.outTime === 'Not yet' ? '#6b7280' : '#111827' }}>
                        {row.outTime}
                      </td>
                      <td>
                        <div className="hr-status-pills">
                          {STATUS_BUTTONS.map((sb) => (
                            <button
                              key={sb.key}
                              type="button"
                              disabled={!canEditAttendance || updatingId === `${row.userId}-${sb.key}`}
                              title={!canEditAttendance ? 'Only HR or Super Admin (Palash) can change attendance status' : undefined}
                              className={`hr-st-btn st-${sb.key} ${row.status === sb.key ? 'active' : ''}`}
                              onClick={() => handleMarkStatus(row.userId, sb.key)}
                            >
                              {sb.label}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right: Leave Requests + How Check-in Works + Holidays */}
        <aside className="hr-right-col">
          <section className="hr-panel">
            <div className="hr-panel-head" style={{ marginBottom: 10 }}>
              <h2>Leave requests</h2>
            </div>

            <div className="hr-leave-list">
              {pendingLeaves.length === 0 ? (
                <div style={{ fontSize: 13, color: '#6b7280', padding: '6px 0' }}>
                  No pending leave requests.
                </div>
              ) : (
                pendingLeaves.map((lv) => (
                  <div key={lv.id} className="hr-leave-card">
                    <div className="hr-leave-top">
                      <span className="hr-leave-name">{lv.user_name}</span>
                      <span className="hr-leave-type">
                        {lv.leave_type ? `${lv.leave_type.charAt(0).toUpperCase()}${lv.leave_type.slice(1)} leave` : 'Leave'}
                      </span>
                    </div>
                    <div className="hr-leave-meta">
                      {String(lv.start_date || '').slice(0, 10)}
                      {lv.end_date && lv.end_date !== lv.start_date ? ` – ${String(lv.end_date).slice(0, 10)}` : ''}
                      {lv.reason ? ` · ${lv.reason}` : ''}
                    </div>
                    <div className="hr-leave-actions">
                      <button
                        type="button"
                        className="hr-btn-approve"
                        disabled={!canEditAttendance}
                        title={!canEditAttendance ? 'Only HR or Super Admin (Palash) can review leaves' : undefined}
                        onClick={() => handleReviewLeave(lv.id, 'approved')}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="hr-btn-reject"
                        disabled={!canEditAttendance}
                        title={!canEditAttendance ? 'Only HR or Super Admin (Palash) can review leaves' : undefined}
                        onClick={() => handleReviewLeave(lv.id, 'rejected')}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <div className="hr-dark-card">
            <h4>How check-in works</h4>
            <p>
              Employees check in from Ace OS on the office Wi-Fi, or send &quot;IN&quot; to the Ace WhatsApp
              number. Check-out works the same way. Missing check-out by 7 PM sends a reminder. Policy: 6
              sick leaves per year, 1-month notice period.
            </p>
          </div>

          <section className="hr-panel" style={{ padding: '14px 18px' }}>
            <div className="hr-panel-head" style={{ marginBottom: 6 }}>
              <h2 style={{ fontSize: 15 }}>Holidays &amp; weekly offs — {monthName}</h2>
            </div>
            <div style={{ fontSize: 13, color: '#4b5563' }}>
              Sundays · 1st &amp; 3rd Saturdays off
            </div>
          </section>
        </aside>
      </div>

      {/* Bottom: Monthly Register */}
      <section className="hr-panel">
        <div className="hr-panel-head">
          <h2>{monthName} register (1–{daysElapsed} {monthName.slice(0, 3)})</h2>
          <div className="hr-legend-pills">
            <span className="hr-leg-pill p">P present</span>
            <span className="hr-leg-pill l">L late</span>
            <span className="hr-leg-pill h">H half day</span>
            <span className="hr-leg-pill v">V leave</span>
            <span className="hr-leg-pill a">A absent</span>
            <span className="hr-leg-pill off">- off</span>
          </div>
        </div>

        <div className="hr-table-wrap">
          <table className="hr-reg-table">
            <thead>
              <tr>
                <th>Employee</th>
                {dayNumbers.map((d) => (
                  <th key={d}>{d}</th>
                ))}
                <th>Paid days</th>
              </tr>
            </thead>
            <tbody>
              {register.map((emp) => {
                const workingDaysCount = dayNumbers.filter((d) => !isWeeklyOff(yearNum, monthNum, d)).length
                return (
                  <tr key={emp.user_id}>
                    <td style={{ fontWeight: 700, color: '#111827' }}>{emp.name}</td>
                    {dayNumbers.map((d) => {
                      const dStr = `${month}-${String(d).padStart(2, '0')}`
                      if (isWeeklyOff(yearNum, monthNum, d)) {
                        return (
                          <td key={d}>
                            <span className="hr-reg-cell c-off">-</span>
                          </td>
                        )
                      }
                      const rec = recordLookup.get(`${emp.user_id}-${dStr}`)
                      let code = 'A'
                      let cls = 'c-a'
                      if (rec) {
                        if (rec.status === 'half_day' || rec.is_half_day) {
                          code = 'H'
                          cls = 'c-h'
                        } else if (rec.status === 'leave') {
                          code = 'V'
                          cls = 'c-v'
                        } else if (rec.status === 'absent') {
                          code = 'A'
                          cls = 'c-a'
                        } else if (rec.is_late) {
                          code = 'L'
                          cls = 'c-l'
                        } else {
                          code = 'P'
                          cls = 'c-p'
                        }
                      }
                      return (
                        <td key={d}>
                          <span className={`hr-reg-cell ${cls}`}>{code}</span>
                        </td>
                      )
                    })}
                    <td style={{ fontWeight: 800, color: '#111827', whiteSpace: 'nowrap' }}>
                      {emp.paidDays ?? emp.present_days ?? 0} / {workingDaysCount}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <p className="hr-reg-foot">
          Paid days = present + approved leave + half days × 0.5 (late counts as present; 3 lates = half day).
          These numbers feed the salary calculation in the Founder portal.
        </p>
      </section>
    </div>
  )
}
