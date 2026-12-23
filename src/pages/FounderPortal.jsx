import React, { useEffect, useMemo, useState } from 'react'
import { Lock, RefreshCw } from 'lucide-react'
import { authFetch } from '../utils/api'
import { loadAttendancePaidDays } from '../utils/attendancePayrollSync'
import './founder-portal.css'

const WORKING_DAYS = 24

function formatINR(val) {
  return '₹' + Math.round(Number(val) || 0).toLocaleString('en-IN')
}

export default function FounderPortal({ collapsed }) {
  const [loading, setLoading] = useState(true)
  const [summary, setSummary] = useState({
    activeClients: 0,
    monthlyRetainer: 0,
    activeTeam: 0,
    tasksTotal: 0,
    tasksDone: 0,
    totalAssets: 0,
    totalExpenses: 0,
    totalUpcoming: 0,
  })
  const [assets, setAssets] = useState([])
  const [liabilities, setLiabilities] = useState([])
  const [expenses, setExpenses] = useState([])
  const [upcomingPayments, setUpcomingPayments] = useState([])
  const [team, setTeam] = useState([])
  const [hrSyncedAt, setHrSyncedAt] = useState(() => loadAttendancePaidDays()?.updatedAt || null)
  const [toast, setToast] = useState('')

  function showToast(msg) {
    setToast(msg)
    setTimeout(() => setToast(''), 2800)
  }

  async function loadAll() {
    setLoading(true)
    try {
      const [fRes, uRes] = await Promise.all([
        authFetch('/api/founder/overview'),
        authFetch('/api/users'),
      ])
      if (fRes.ok) {
        const d = await fRes.json()
        if (d.summary) setSummary(d.summary)
        setAssets(Array.isArray(d.assets) ? d.assets : [])
        setLiabilities(Array.isArray(d.liabilities) ? d.liabilities : [])
        setExpenses(Array.isArray(d.expenses) ? d.expenses : [])
        setUpcomingPayments(Array.isArray(d.upcomingPayments) ? d.upcomingPayments : [])
      }
      if (uRes.ok) {
        const uData = await uRes.json()
        const synced = loadAttendancePaidDays()?.paidDaysByName || {}
        const list = (Array.isArray(uData) ? uData : uData?.users || [])
          .filter(u => String(u.role || '').toLowerCase() !== 'client')
          .map(u => {
            const name = u.full_name || u.name || u.username || 'Employee'
            const salary = Number(u.monthly_salary || u.salary || 0)
            const paidDays = synced[name] !== undefined ? synced[name] : WORKING_DAYS
            return {
              id: u.id || u._id,
              name,
              role: u.designation || u.department || u.role || 'Team',
              salary,
              paidDays,
            }
          })
        setTeam(list)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
    const onHrSync = ev => {
      const map = ev?.detail?.paidDaysByName
      if (!map) return
      setTeam(prev => prev.map(r => (map[r.name] !== undefined ? { ...r, paidDays: map[r.name] } : r)))
      setHrSyncedAt(ev.detail.updatedAt || new Date().toISOString())
    }
    window.addEventListener('ace-hr-payroll-updated', onHrSync)
    return () => window.removeEventListener('ace-hr-payroll-updated', onHrSync)
  }, [])

  const payrollTotal = useMemo(
    () => team.reduce((s, r) => s + Math.round((r.salary / WORKING_DAYS) * r.paidDays), 0),
    [team]
  )

  async function handleMarkPaymentPaid(entry) {
    const res = await authFetch(`/api/founder/entries/${entry.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: entry.status === 'paid' ? 'pending' : 'paid' }),
    })
    if (res.ok) {
      showToast(`${entry.title} updated!`)
      loadAll()
    }
  }

  function handleExportCA() {
    const header = ['Type', 'Title', 'Amount', 'Status']
    const allEntries = [...assets, ...expenses, ...liabilities, ...upcomingPayments]
    const lines = allEntries.map(e => [`"${e.entry_type}"`, `"${e.title}"`, e.amount, `"${e.status}"`].join(','))
    const csv = [header.join(','), ...lines].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `founder-report-${new Date().toISOString().slice(0, 7)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const netProfit = summary.monthlyRetainer - summary.totalExpenses
  const marginPct = summary.monthlyRetainer > 0 ? Math.round((netProfit / summary.monthlyRetainer) * 100) : 0

  return (
    <div className={`fp-page ${collapsed ? 'collapsed-main' : ''}`}>
      {toast && <div className="fp-toast">{toast}</div>}

      <header className="fp-header">
        <div>
          <div className="fp-title-row">
            <h1>Founder portal</h1>
            <span className="fp-lock-pill"><Lock size={11} /><span>Founder access only</span></span>
          </div>
          <p className="fp-subtitle">
            Live MySQL balance sheet, monthly P&amp;L, team payroll &amp; payment dates
            {hrSyncedAt && <strong style={{ marginLeft: 8, color: '#146c43' }}>• HR attendance synced</strong>}
          </p>
        </div>

        <div className="fp-header-right">
          <button type="button" className="fp-export-btn" onClick={loadAll}><RefreshCw size={13} /></button>
          <button type="button" className="fp-export-btn" onClick={handleExportCA}>Export for CA (.csv)</button>
        </div>
      </header>

      <section className="fp-kpi-row">
        <div className="fp-kpi-card">
          <span className="fp-kpi-label">Monthly retainer</span>
          <span className="fp-kpi-num">{formatINR(summary.monthlyRetainer)}</span>
          <span className="fp-kpi-sub">{summary.activeClients} active clients</span>
        </div>
        <div className="fp-kpi-card">
          <span className="fp-kpi-label">Total expenses</span>
          <span className="fp-kpi-num">{formatINR(summary.totalExpenses)}</span>
        </div>
        <div className="fp-kpi-card mint">
          <span className="fp-kpi-label">Net profit</span>
          <span className="fp-kpi-num">{formatINR(netProfit)}</span>
          <span className="fp-kpi-sub">{marginPct}% margin</span>
        </div>
        <div className="fp-kpi-card">
          <span className="fp-kpi-label">Team payroll</span>
          <span className="fp-kpi-num">{formatINR(payrollTotal)}</span>
          <span className="fp-kpi-sub">{summary.activeTeam} active team</span>
        </div>
        <div className="fp-kpi-card peach">
          <span className="fp-kpi-label">Upcoming dues</span>
          <span className="fp-kpi-num">{formatINR(summary.totalUpcoming)}</span>
          <span className="fp-kpi-sub">{upcomingPayments.filter(p => p.status !== 'paid').length} pending</span>
        </div>
      </section>

      <section className="fp-card">
        <div className="fp-card-head">
          <h2>Team roster &amp; HR-synced paid days</h2>
          <p>Paid days flow directly from HR &amp; Attendance.</p>
        </div>
        <div className="fp-table-wrap">
          {loading ? (
            <div style={{ padding: 32, textAlign: 'center', color: '#6b7280', fontSize: 13 }}>Loading real founder data...</div>
          ) : (
            <table className="fp-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th className="num">Monthly salary</th>
                  <th className="num">Paid days</th>
                  <th className="num">Net payable</th>
                </tr>
              </thead>
              <tbody>
                {team.map(emp => (
                  <tr key={emp.id}>
                    <td>
                      <div className="fp-emp-name">{emp.name}</div>
                      <div className="fp-emp-role">{emp.role}</div>
                    </td>
                    <td className="num">{emp.salary > 0 ? formatINR(emp.salary) : <span className="fp-muted">Not set</span>}</td>
                    <td className="num">{emp.paidDays} / {WORKING_DAYS}</td>
                    <td className="num">
                      <span className="fp-net">
                        {emp.salary > 0 ? formatINR((emp.salary / WORKING_DAYS) * emp.paidDays) : '—'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <div className="fp-bottom-grid">
        <section className="fp-card" style={{ marginBottom: 0 }}>
          <div className="fp-card-head"><h2>Expenses &amp; upcoming payments</h2></div>
          <table className="fp-fin-table">
            <thead><tr><th>Expense</th><th>Amount</th></tr></thead>
            <tbody>
              {expenses.map(e => (
                <tr key={e.id}><td>{e.title}</td><td>{formatINR(e.amount)}</td></tr>
              ))}
              <tr className="total"><td>Total expenses</td><td>{formatINR(summary.totalExpenses)}</td></tr>
            </tbody>
            <thead><tr><th>Upcoming payment</th><th>Action</th></tr></thead>
            <tbody>
              {upcomingPayments.map(p => (
                <tr key={p.id}>
                  <td>{p.title} ({formatINR(p.amount)})</td>
                  <td>
                    <button
                      type="button"
                      className={`fp-status-btn ${p.status === 'paid' ? 'paid' : 'ready'}`}
                      onClick={() => handleMarkPaymentPaid(p)}
                    >
                      {p.status === 'paid' ? 'Paid' : 'Mark paid'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="fp-card" style={{ marginBottom: 0 }}>
          <div className="fp-card-head"><h2>Balance sheet — live</h2></div>
          <table className="fp-fin-table">
            <thead><tr><th>Assets</th><th>Amount</th></tr></thead>
            <tbody>
              {assets.map(a => (
                <tr key={a.id}><td>{a.title}</td><td>{formatINR(a.amount)}</td></tr>
              ))}
              <tr className="total"><td>Total assets</td><td>{formatINR(summary.totalAssets)}</td></tr>
            </tbody>
            {liabilities.length > 0 && (
              <>
                <thead><tr><th>Liabilities</th><th>Amount</th></tr></thead>
                <tbody>
                  {liabilities.map(l => (
                    <tr key={l.id}><td>{l.title}</td><td>{formatINR(l.amount)}</td></tr>
                  ))}
                </tbody>
              </>
            )}
          </table>
        </section>
      </div>
    </div>
  )
}
