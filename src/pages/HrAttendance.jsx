import React, { useEffect, useMemo, useState } from 'react'
import {
  RefreshCw,
  CheckCircle2,
  XCircle,
  Download,
  Users,
  Calendar,
  Search,
  Clock,
  UserCheck,
  UserX,
  FileText,
  Bell,
} from 'lucide-react'
import { authFetch, resolveUrl } from '../utils/api'
import auth from '../utils/auth'
import '../components/dashboard.css'

function getLocalDateStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatTime(raw) {
  if (!raw) return '—'
  const dt = new Date(raw)
  if (Number.isNaN(dt.getTime())) return '—'
  return dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
}

function formatDuration(inAt, outAt) {
  if (!inAt || !outAt) return '—'
  const diffMin = Math.max(0, Math.round((new Date(outAt).getTime() - new Date(inAt).getTime()) / 60000))
  return `${Math.floor(diffMin / 60)}h ${diffMin % 60}m`
}

export default function HrAttendance({ collapsed }) {
  const todayStr = useMemo(() => getLocalDateStr(), [])
  const [month, setMonth] = useState(todayStr.slice(0, 7))
  const [dateFilter, setDateFilter] = useState('') // '' = entire month, or 'YYYY-MM-DD'
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [activeTab, setActiveTab] = useState('logs') // 'logs' | 'monthly' | 'leaves'

  const [records, setRecords] = useState([])
  const [register, setRegister] = useState([])
  const [leaves, setLeaves] = useState([])
  const [hrAlerts, setHrAlerts] = useState([])
  const [loading, setLoading] = useState(true)

  async function loadHr() {
    setLoading(true)
    try {
      const [aRes, lRes, nRes] = await Promise.all([
        authFetch(`/api/hr/attendance?monthKey=${month}`),
        authFetch('/api/hr/leaves'),
        authFetch('/api/hr/notifications'),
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
      if (nRes.ok) {
        const n = await nRes.json()
        setHrAlerts(Array.isArray(n.notifications) ? n.notifications : [])
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadHr()
  }, [month])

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

  function handleExport() {
    const token = auth.getAuth()?.token
    const url = resolveUrl(`/api/hr/attendance/export?monthKey=${month}`)
    fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => r.blob())
      .then((blob) => {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = `attendance-${month}.xlsx`
        a.click()
      })
      .catch(() => alert('Export failed'))
  }

  // Compute elapsed days in selected month for Absent calculation
  const elapsedDaysInMonth = useMemo(() => {
    const [y, m] = month.split('-').map(Number)
    const currentMonth = todayStr.slice(0, 7)
    if (month === currentMonth) return Number(todayStr.slice(8, 10))
    if (month > currentMonth) return 0
    return new Date(y, m, 0).getDate()
  }, [month, todayStr])

  const todayPresentCount = useMemo(
    () => records.filter((r) => String(r.work_date || '').slice(0, 10) === todayStr).length,
    [records, todayStr]
  )
  const pendingLeavesCount = useMemo(
    () => leaves.filter((l) => l.status === 'pending').length,
    [leaves]
  )
  const totalTeam = register.length
  const todayAbsentCount = Math.max(0, totalTeam - todayPresentCount)

  // Filtered daily logs (if specific date selected, also include Absent employees for that date!)
  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase()
    let rows = records.map((r) => ({
      ...r,
      workDateStr: String(r.work_date || '').slice(0, 10),
    }))

    if (dateFilter) {
      const onDate = rows.filter((r) => r.workDateStr === dateFilter)
      const presentIds = new Set(onDate.map((r) => Number(r.user_id)))
      const absentRows = register
        .filter((emp) => !presentIds.has(Number(emp.user_id)))
        .map((emp) => ({
          id: `absent-${emp.user_id}-${dateFilter}`,
          user_id: emp.user_id,
          user_name: emp.name,
          user_email: emp.email,
          department: emp.department || emp.designation || 'Team',
          workDateStr: dateFilter,
          check_in_at: null,
          check_out_at: null,
          is_late: 0,
          status: 'absent',
        }))
      rows = [...onDate, ...absentRows]
    }

    return rows.filter((r) => {
      if (statusFilter !== 'all') {
        if (statusFilter === 'late' && !r.is_late) return false
        if (statusFilter !== 'late' && String(r.status || '').toLowerCase() !== statusFilter) return false
      }
      if (q) {
        return [r.user_name, r.user_email, r.department]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      }
      return true
    })
  }, [records, register, dateFilter, statusFilter, search])

  const filteredMonthly = useMemo(() => {
    const q = search.trim().toLowerCase()
    return register
      .map((emp) => {
        const present = Number(emp.present_days || 0)
        const half = Number(emp.half_days || 0)
        const paidLeaves = Number(emp.approved_paid_leaves || 0)
        const absent = Math.max(0, elapsedDaysInMonth - (present + half + paidLeaves))
        return { ...emp, present, half, paidLeaves, absent }
      })
      .filter((emp) => {
        if (!q) return true
        return [emp.name, emp.email, emp.department, emp.designation]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      })
  }, [register, elapsedDaysInMonth, search])

  const filteredLeaves = useMemo(() => {
    const q = search.trim().toLowerCase()
    return leaves.filter((l) => {
      if (!q) return true
      return [l.user_name, l.user_email, l.leave_type, l.reason]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    })
  }, [leaves, search])

  return (
    <div className={`dash-page-wrapper ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px' }}>
      <header className="page-header-v2" style={{ marginBottom: 20 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>HR &amp; Attendance Management</h1>
            <span className="page-count-badge" style={{ background: 'var(--info-bg)', color: 'var(--info)' }}>
              {pendingLeavesCount} PENDING LEAVES
            </span>
          </div>
          <p className="page-subtitle">
            Monitor employee daily In/Out attendance, monthly present/absent/leave counts &amp; approve leave requests
          </p>
        </div>

        <div className="page-header-actions" style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn-dash-action" onClick={loadHr}>
            <RefreshCw size={14} /> <span>Refresh</span>
          </button>
          <button type="button" className="btn-primary" onClick={handleExport} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Download size={14} /> <span>Export .xlsx</span>
          </button>
        </div>
      </header>

      {/* Top KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, marginBottom: 18 }}>
        <div className="card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--info-bg)', color: 'var(--info)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Users size={19} />
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>TOTAL TEAM</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{totalTeam}</div>
          </div>
        </div>

        <div className="card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--success-bg)', color: 'var(--success)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <UserCheck size={19} />
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>PRESENT TODAY</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--success)' }}>{todayPresentCount}</div>
          </div>
        </div>

        <div className="card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--danger-bg)', color: 'var(--danger)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <UserX size={19} />
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>NOT MARKED TODAY</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--danger)' }}>{todayAbsentCount}</div>
          </div>
        </div>

        <div className="card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--warning-bg)', color: 'var(--warning)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FileText size={19} />
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>PENDING LEAVES</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--warning)' }}>{pendingLeavesCount}</div>
          </div>
        </div>
      </div>

      {/* Tabs + Smart Filters */}
      <div className="card" style={{ padding: '12px 16px', marginBottom: 16, display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[
            { id: 'logs', label: `Daily Attendance Logs (${filteredLogs.length})` },
            { id: 'monthly', label: `Monthly Summary (${filteredMonthly.length})` },
            { id: 'leaves', label: `Leave Approvals (${filteredLeaves.length})` },
            { id: 'alerts', label: `Notifications (${hrAlerts.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: '7px 14px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                background: activeTab === tab.id ? 'var(--accent)' : 'var(--card-2)',
                color: activeTab === tab.id ? '#fff' : 'var(--text)',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <input
            type="month"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value)
              setDateFilter('')
            }}
            style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card-2)', color: 'var(--text)', fontSize: 12 }}
            title="Select Month"
          />

          {activeTab === 'logs' && (
            <>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 8px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card-2)' }}>
                <Calendar size={13} className="text-muted" />
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => {
                    setDateFilter(e.target.value)
                    if (e.target.value) setMonth(e.target.value.slice(0, 7))
                  }}
                  style={{ border: 'none', background: 'transparent', color: 'var(--text)', fontSize: 12, outline: 'none' }}
                  title="Filter by exact date (includes Absent list)"
                />
                {dateFilter && (
                  <button type="button" onClick={() => setDateFilter('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontSize: 11 }}>
                    Clear
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setMonth(todayStr.slice(0, 7))
                  setDateFilter(dateFilter === todayStr ? '' : todayStr)
                }}
                style={{
                  padding: '6px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                  background: dateFilter === todayStr ? 'var(--accent)' : 'var(--card-2)',
                  color: dateFilter === todayStr ? '#fff' : 'var(--text)',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Today
              </button>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card-2)', color: 'var(--text)', fontSize: 12 }}
              >
                <option value="all">All Status</option>
                <option value="present">Present</option>
                <option value="half_day">Half Day</option>
                <option value="late">Late Only</option>
                <option value="absent">Absent (Selected Date)</option>
              </select>
            </>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card-2)' }}>
            <Search size={13} className="text-muted" />
            <input
              type="text"
              placeholder="Search employee or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ border: 'none', background: 'transparent', color: 'var(--text)', fontSize: 12, outline: 'none', width: 170 }}
            />
          </div>
        </div>
      </div>

      {/* Tab Content */}
      <div className="card" style={{ overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>Loading HR &amp; attendance data...</div>
        ) : activeTab === 'logs' ? (
          filteredLogs.length === 0 ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
              No attendance logs found. Pick a specific date (like <strong>Today</strong>) to also view who hasn&apos;t marked attendance.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--card-2)' }}>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>EMPLOYEE</th>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>DEPARTMENT</th>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>DATE</th>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>IN-TIME</th>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>OUT-TIME</th>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>HOURS</th>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.map((r) => {
                    const st = String(r.status || 'present').toLowerCase()
                    const badgeStyle =
                      st === 'absent'
                        ? { bg: 'var(--danger-bg)', color: 'var(--danger)' }
                        : st === 'half_day'
                        ? { bg: 'var(--warning-bg)', color: 'var(--warning)' }
                        : { bg: 'var(--success-bg)', color: 'var(--success)' }
                    return (
                      <tr key={r.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>{r.user_name}</div>
                          <div style={{ fontSize: 11, color: 'var(--muted)' }}>{r.user_email || '—'}</div>
                        </td>
                        <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>{r.department || 'Team'}</td>
                        <td style={{ padding: '12px 16px', fontSize: 12 }}>{r.workDateStr}</td>
                        <td style={{ padding: '12px 16px', fontSize: 12, fontWeight: 600 }}>
                          {formatTime(r.check_in_at)}
                          {r.is_late ? <span style={{ marginLeft: 6, fontSize: 10, color: 'var(--warning)', fontWeight: 700 }}>LATE</span> : null}
                        </td>
                        <td style={{ padding: '12px 16px', fontSize: 12 }}>{formatTime(r.check_out_at)}</td>
                        <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>{formatDuration(r.check_in_at, r.check_out_at)}</td>
                        <td style={{ padding: '12px 16px' }}>
                          <span style={{ padding: '3px 9px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: badgeStyle.bg, color: badgeStyle.color, textTransform: 'uppercase' }}>
                            {st.replace('_', ' ')}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === 'monthly' ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--card-2)' }}>
                  <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>EMPLOYEE</th>
                  <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>DEPARTMENT</th>
                  <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>PRESENT</th>
                  <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>HALF DAY</th>
                  <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>LATE</th>
                  <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>PAID LEAVES</th>
                  <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>ABSENT</th>
                  <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>PAID DAYS</th>
                </tr>
              </thead>
              <tbody>
                {filteredMonthly.map((emp) => (
                  <tr key={emp.user_id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{emp.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--muted)' }}>{emp.email || '—'}</div>
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>{emp.department || emp.designation || emp.role}</td>
                    <td style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--success)' }}>{emp.present}</td>
                    <td style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--warning)' }}>{emp.half}</td>
                    <td style={{ padding: '12px 16px', fontSize: 12, color: emp.late_count > 0 ? 'var(--warning)' : 'var(--muted)' }}>{emp.late_count || 0}</td>
                    <td style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--info)' }}>{emp.paidLeaves}</td>
                    <td style={{ padding: '12px 16px', fontWeight: 600, color: emp.absent > 0 ? 'var(--danger)' : 'var(--muted)' }}>{emp.absent}</td>
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: 12, fontWeight: 700, background: 'var(--success-bg)', color: 'var(--success)' }}>
                        {emp.paid_days || 0} days
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : activeTab === 'alerts' ? (
          hrAlerts.length === 0 ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
              <Bell size={28} style={{ marginBottom: 8, opacity: 0.5 }} />
              <div>No attendance or leave notifications yet.</div>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--card-2)' }}>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>TYPE</th>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>EVENT</th>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>DETAILS</th>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>TIME</th>
                  </tr>
                </thead>
                <tbody>
                  {hrAlerts.map((n) => (
                    <tr key={n.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{ padding: '3px 9px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: n.type === 'hr_leave' ? 'var(--warning-bg)' : 'var(--info-bg)', color: n.type === 'hr_leave' ? 'var(--warning)' : 'var(--info)', textTransform: 'uppercase' }}>
                          {n.type === 'hr_leave' ? 'LEAVE' : 'ATTENDANCE'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px', fontWeight: 700, fontSize: 13 }}>{n.title}</td>
                      <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>{n.body}</td>
                      <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                        {new Date(n.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          filteredLeaves.length === 0 ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>No leave requests submitted yet.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--card-2)' }}>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>EMPLOYEE</th>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>TYPE</th>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>DATES</th>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>DAYS</th>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>REASON</th>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>STATUS</th>
                    <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLeaves.map((l) => {
                    const lStyle =
                      l.status === 'approved'
                        ? { bg: 'var(--success-bg)', color: 'var(--success)' }
                        : l.status === 'rejected'
                        ? { bg: 'var(--danger-bg)', color: 'var(--danger)' }
                        : { bg: 'var(--warning-bg)', color: 'var(--warning)' }
                    return (
                      <tr key={l.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>{l.user_name || 'Employee'}</div>
                          <div style={{ fontSize: 11, color: 'var(--muted)' }}>{l.user_email || '—'}</div>
                        </td>
                        <td style={{ padding: '12px 16px', fontSize: 12, textTransform: 'uppercase', fontWeight: 600 }}>{l.leave_type}</td>
                        <td style={{ padding: '12px 16px', fontSize: 12 }}>
                          {String(l.start_date || '').slice(0, 10)} → {String(l.end_date || '').slice(0, 10)}
                        </td>
                        <td style={{ padding: '12px 16px', fontSize: 12, fontWeight: 700 }}>{l.days_count || 1}</td>
                        <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>{l.reason || '—'}</td>
                        <td style={{ padding: '12px 16px' }}>
                          <span style={{ padding: '3px 9px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: lStyle.bg, color: lStyle.color, textTransform: 'uppercase' }}>
                            {l.status}
                          </span>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          {l.status === 'pending' ? (
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button type="button" className="btn-dash-action" onClick={() => handleReviewLeave(l.id, 'approved')} style={{ color: 'var(--success)' }}>
                                <CheckCircle2 size={14} /> Approve
                              </button>
                              <button type="button" className="btn-dash-action" onClick={() => handleReviewLeave(l.id, 'rejected')} style={{ color: 'var(--danger)' }}>
                                <XCircle size={14} /> Reject
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: 11, color: 'var(--muted)' }}>Reviewed</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>
    </div>
  )
}
