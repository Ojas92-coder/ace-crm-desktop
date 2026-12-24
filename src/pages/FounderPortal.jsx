import React, { useEffect, useMemo, useState } from 'react'
import { Check, Lock, Pencil, Trash2, X } from 'lucide-react'
import { authFetch, resolveUrl } from '../utils/api'
import auth from '../utils/auth'
import './founder-portal.css'

export default function FounderPortal({ collapsed }) {
  const [monthKey, setMonthKey] = useState(new Date().toISOString().slice(0, 7))
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [bulkDate, setBulkDate] = useState('')
  const [editingUserId, setEditingUserId] = useState(null)
  const [editDraft, setEditDraft] = useState({ monthlySalary: '', incentive: '', deductions: '' })
  const [savingRow, setSavingRow] = useState(false)
  const [actionError, setActionError] = useState('')

  async function loadOverview() {
    setLoading(true)
    try {
      const res = await authFetch(`/api/founder/overview?monthKey=${monthKey}`)
      if (res.ok) setData(await res.json())
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadOverview()
  }, [monthKey])

  async function updatePayrollRow(userId, patch) {
    setActionError('')
    const res = await authFetch(`/api/founder/payroll/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ monthKey, ...patch }),
    })
    if (res.ok) {
      loadOverview()
    } else {
      const err = await res.json().catch(() => ({}))
      setActionError(err.message || err.error || 'Failed to update payroll')
    }
  }

  function startEditSalary(row) {
    setActionError('')
    setEditingUserId(row.userId)
    setEditDraft({
      monthlySalary: String(row.monthlySalary ?? 0),
      incentive: String(row.incentive ?? 0),
      deductions: String(row.deductions ?? 0),
    })
  }

  function cancelEditSalary() {
    setEditingUserId(null)
    setEditDraft({ monthlySalary: '', incentive: '', deductions: '' })
  }

  async function saveEditSalary(userId) {
    setSavingRow(true)
    setActionError('')
    try {
      const res = await authFetch(`/api/founder/payroll/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthKey,
          monthlySalary: Math.max(0, Number(editDraft.monthlySalary || 0)),
          incentive: Math.max(0, Number(editDraft.incentive || 0)),
          deductions: Math.max(0, Number(editDraft.deductions || 0)),
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        setActionError(err.message || err.error || 'Failed to save salary')
        return
      }
      setEditingUserId(null)
      await loadOverview()
    } finally {
      setSavingRow(false)
    }
  }

  async function handleDeleteEmployee(row) {
    if (!window.confirm(`Remove ${row.name} from company employees and payroll?`)) return
    setActionError('')
    const res = await authFetch(`/api/founder/employees/${row.userId}`, {
      method: 'DELETE',
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      setActionError(err.message || err.error || 'Failed to delete employee')
      return
    }
    if (editingUserId === row.userId) setEditingUserId(null)
    await loadOverview()
  }

  async function updateUpcomingDate(entryId, dueDate) {
    setActionError('')
    const res = await authFetch(`/api/founder/entries/${entryId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dueDate }),
    })
    if (res.ok) {
      loadOverview()
    } else {
      const err = await res.json().catch(() => ({}))
      setActionError(err.message || err.error || 'Failed to update payment date')
    }
  }

  async function handleBulk(action) {
    if (action === 'apply_date' && !bulkDate) return
    const res = await authFetch('/api/founder/payroll/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ monthKey, action, paymentDate: bulkDate }),
    })
    if (res.ok) loadOverview()
  }

  function handleExportCa() {
    const token = auth.getAuth()?.token
    const url = resolveUrl(`/api/founder/export?monthKey=${monthKey}`)
    fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => r.blob())
      .then((blob) => {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = `founder-ca-${monthKey}.xlsx`
        a.click()
      })
      .catch(() => alert('Export failed'))
  }

  const s = data?.summary || {}
  const payroll = data?.payroll || []
  const income = data?.income || []
  const expenses = data?.expenses || []
  const assets = data?.assets || []
  const liabilities = data?.liabilities || []
  const upcomingPayments = data?.upcomingPayments || []

  const [yNum, mNum] = monthKey.split('-').map(Number)
  const monthLabel = new Date(yNum, mNum - 1, 1).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  })
  const monthShort = new Date(yNum, mNum - 1, 1).toLocaleDateString('en-GB', { month: 'long' })
  const asOnDate = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

  const totals = useMemo(() => {
    return {
      salary: payroll.reduce((a, b) => a + Number(b.monthlySalary || 0), 0),
      incentive: payroll.reduce((a, b) => a + Number(b.incentive || 0), 0),
      deductions: payroll.reduce((a, b) => a + Number(b.deductions || 0), 0),
      net: payroll.reduce((a, b) => a + Number(b.netPayable || 0), 0),
    }
  }, [payroll])

  return (
    <div className={`fp-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* Header */}
      <header className="fp-header">
        <div>
          <div className="fp-title-row">
            <h1 className="fp-title">Founder portal</h1>
            <span className="fp-access-badge">
              <Lock size={12} />
              <span>Founder access only</span>
            </span>
          </div>
          <p className="fp-subtitle">
            Balance sheet, monthly P&amp;L, payroll and payment dates · {monthLabel}
          </p>
        </div>

        <div className="fp-header-actions">
          <input
            type="month"
            className="fp-month-input"
            value={monthKey}
            onChange={(e) => setMonthKey(e.target.value)}
          />
          <button type="button" className="fp-btn-outline" onClick={handleExportCa}>
            Export for CA (.xlsx)
          </button>
        </div>
      </header>

      {/* 5 KPI Summary Cards */}
      <section className="fp-kpi-grid">
        <div className="fp-kpi-card">
          <span className="fp-kpi-label">Billed revenue</span>
          <span className="fp-kpi-value">₹{Number(s.billedRevenue || 0).toLocaleString('en-IN')}</span>
        </div>

        <div className="fp-kpi-card">
          <span className="fp-kpi-label">Total expenses</span>
          <span className="fp-kpi-value">₹{Number(s.totalExpenses || 0).toLocaleString('en-IN')}</span>
        </div>

        <div className="fp-kpi-card is-green">
          <span className="fp-kpi-label">Net profit</span>
          <span className="fp-kpi-value">₹{Number(s.netProfit || 0).toLocaleString('en-IN')}</span>
          <span className="fp-kpi-sub">{s.profitMargin || 0}% margin</span>
        </div>

        <div className="fp-kpi-card">
          <span className="fp-kpi-label">Payroll this month</span>
          <span className="fp-kpi-value">₹{Number(s.payrollTotal || 0).toLocaleString('en-IN')}</span>
          <span className="fp-kpi-sub">{s.paidCount || 0} of {s.totalEmployees || 0} paid</span>
        </div>

        <div className="fp-kpi-card is-peach">
          <span className="fp-kpi-label">Client dues pending</span>
          <span className="fp-kpi-value">₹{Number(s.clientDuesPending || 0).toLocaleString('en-IN')}</span>
          <span className="fp-kpi-sub">{s.activeClients || 0} active clients</span>
        </div>
      </section>

      {/* Payroll — calculated automatically */}
      <section className="fp-panel">
        <h2 className="fp-panel-title">Payroll — calculated automatically</h2>
        <p className="fp-panel-sub">
          Net pay = monthly salary ÷ {data?.workingDays || 25} working days × paid days (from HR) + incentives − deductions. Payment dates are entered by the founder.
        </p>

        <div className="fp-bulk-bar">
          <span className="fp-bulk-label">Pay date for all</span>
          <input
            type="date"
            className="fp-date-input"
            value={bulkDate}
            onChange={(e) => setBulkDate(e.target.value)}
          />
          <button type="button" className="fp-btn-outline" style={{ padding: '6px 12px', fontSize: 13 }} onClick={() => handleBulk('apply_date')}>
            Apply to all
          </button>
          <button type="button" className="fp-btn-dark" onClick={() => handleBulk('mark_all_paid')}>
            Mark all paid
          </button>
        </div>

        {actionError && (
          <div className="fp-error-banner">
            <span>{actionError}</span>
            <button type="button" onClick={() => setActionError('')}>×</button>
          </div>
        )}

        <div className="fp-table-wrap">
          <table className="fp-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Monthly salary</th>
                <th>Paid days</th>
                <th>Incentive</th>
                <th>Deductions</th>
                <th>Net payable</th>
                <th>Payment date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: 32, color: '#6b7280' }}>
                    Loading payroll...
                  </td>
                </tr>
              ) : (
                payroll.map((row) => {
                  const isEditing = editingUserId === row.userId
                  return (
                    <tr key={row.userId} className={isEditing ? 'is-editing' : ''}>
                      <td>
                        <div className="fp-emp-name">{row.name}</div>
                        <div className="fp-emp-sub">{row.subtitle}</div>
                      </td>
                      <td>
                        {isEditing ? (
                          <input
                            type="number"
                            min="0"
                            className="fp-num-input"
                            value={editDraft.monthlySalary}
                            onChange={(e) => setEditDraft((d) => ({ ...d, monthlySalary: e.target.value }))}
                          />
                        ) : (
                          `₹${Number(row.monthlySalary || 0).toLocaleString('en-IN')}`
                        )}
                      </td>
                      <td>{row.paidDays} / {row.workingDays}</td>
                      <td style={{ color: row.incentive > 0 ? '#059669' : '#9ca3af', fontWeight: 600 }}>
                        {isEditing ? (
                          <input
                            type="number"
                            min="0"
                            className="fp-num-input"
                            value={editDraft.incentive}
                            onChange={(e) => setEditDraft((d) => ({ ...d, incentive: e.target.value }))}
                          />
                        ) : row.incentive > 0 ? (
                          `+₹${row.incentive.toLocaleString('en-IN')}`
                        ) : (
                          '—'
                        )}
                      </td>
                      <td style={{ color: row.deductions > 0 ? '#dc2626' : '#9ca3af', fontWeight: 600 }}>
                        {isEditing ? (
                          <input
                            type="number"
                            min="0"
                            className="fp-num-input"
                            value={editDraft.deductions}
                            onChange={(e) => setEditDraft((d) => ({ ...d, deductions: e.target.value }))}
                          />
                        ) : row.deductions > 0 ? (
                          `−₹${row.deductions.toLocaleString('en-IN')}`
                        ) : (
                          '—'
                        )}
                      </td>
                      <td style={{ fontWeight: 800 }}>₹{Number(row.netPayable || 0).toLocaleString('en-IN')}</td>
                      <td>
                        <input
                          type="date"
                          className="fp-date-input"
                          value={row.paymentDate || ''}
                          onChange={(e) => updatePayrollRow(row.userId, { paymentDate: e.target.value })}
                        />
                      </td>
                      <td>
                        {row.status === 'paid' ? (
                          <button
                            type="button"
                            className="fp-btn-status is-paid"
                            onClick={() => updatePayrollRow(row.userId, { status: 'pending' })}
                          >
                            Paid ✓
                          </button>
                        ) : row.paymentDate ? (
                          <button
                            type="button"
                            className="fp-btn-status is-ready"
                            onClick={() => updatePayrollRow(row.userId, { status: 'paid' })}
                          >
                            Mark paid
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="fp-btn-status"
                            onClick={() => updatePayrollRow(row.userId, { status: 'paid', paymentDate: new Date().toISOString().slice(0, 10) })}
                          >
                            Set date first
                          </button>
                        )}
                      </td>
                      <td>
                        <div className="fp-row-actions">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                className="fp-icon-btn is-save"
                                title="Save salary"
                                disabled={savingRow}
                                onClick={() => saveEditSalary(row.userId)}
                              >
                                <Check size={14} />
                              </button>
                              <button
                                type="button"
                                className="fp-icon-btn"
                                title="Cancel"
                                onClick={cancelEditSalary}
                              >
                                <X size={14} />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="fp-icon-btn"
                                title="Edit salary / incentive / deductions"
                                onClick={() => startEditSalary(row)}
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                className="fp-icon-btn is-delete"
                                title="Delete employee"
                                onClick={() => handleDeleteEmployee(row)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
            {payroll.length > 0 && (
              <tfoot>
                <tr>
                  <td>Total · {payroll.length} people</td>
                  <td>₹{totals.salary.toLocaleString('en-IN')}</td>
                  <td></td>
                  <td style={{ color: '#059669' }}>₹{totals.incentive.toLocaleString('en-IN')}</td>
                  <td style={{ color: '#dc2626' }}>₹{totals.deductions.toLocaleString('en-IN')}</td>
                  <td>₹{totals.net.toLocaleString('en-IN')}</td>
                  <td style={{ color: '#6b7280', fontWeight: 600 }}>{s.datesSetCount || 0} dates set</td>
                  <td style={{ color: '#059669' }}>{s.paidCount || 0} paid</td>
                  <td></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {/* Bottom 2-Column P&L and Balance Sheet */}
      <div className="fp-fin-grid">
        <section className="fp-panel" style={{ marginBottom: 0 }}>
          <h2 className="fp-panel-title">Profit &amp; loss — {monthShort}</h2>

          <div className="fp-fin-group-head">
            <span>Income</span>
            <span>Amount</span>
          </div>
          {income.length === 0 ? (
            <div className="fp-fin-row">
              <span>No income entries recorded</span>
              <strong>₹0</strong>
            </div>
          ) : (
            income.map((i) => (
              <div key={i.id} className="fp-fin-row">
                <span>{i.title}</span>
                <strong>₹{Number(i.amount || 0).toLocaleString('en-IN')}</strong>
              </div>
            ))
          )}
          <div className="fp-fin-total">
            <span>Total income</span>
            <span>₹{Number(s.billedRevenue || 0).toLocaleString('en-IN')}</span>
          </div>

          <div className="fp-fin-group-head" style={{ marginTop: 18 }}>
            <span>Expenses</span>
            <span>Amount</span>
          </div>
          {expenses.map((ex) => (
            <div key={ex.id} className="fp-fin-row">
              <span>{ex.title}</span>
              <strong>₹{Number(ex.amount || 0).toLocaleString('en-IN')}</strong>
            </div>
          ))}
          <div className="fp-fin-total">
            <span>Total expenses</span>
            <span>₹{Number(s.totalExpenses || 0).toLocaleString('en-IN')}</span>
          </div>
        </section>

        <section className="fp-panel" style={{ marginBottom: 0 }}>
          <h2 className="fp-panel-title">Balance sheet — as on {asOnDate}</h2>

          <div className="fp-fin-group-head">
            <span>Assets</span>
            <span>Amount</span>
          </div>
          {assets.map((a) => (
            <div key={a.id} className="fp-fin-row">
              <span>{a.title}</span>
              <strong>₹{Number(a.amount || 0).toLocaleString('en-IN')}</strong>
            </div>
          ))}
          <div className="fp-fin-total">
            <span>Total assets</span>
            <span>₹{Number(s.totalAssets || 0).toLocaleString('en-IN')}</span>
          </div>

          <div className="fp-fin-group-head" style={{ marginTop: 18 }}>
            <span>Liabilities &amp; equity</span>
            <span>Amount</span>
          </div>
          {liabilities.map((l) => (
            <div key={l.id} className="fp-fin-row">
              <span>{l.title}</span>
              <strong>₹{Number(l.amount || 0).toLocaleString('en-IN')}</strong>
            </div>
          ))}
          <div className="fp-fin-row">
            <span>Owner&apos;s equity (balancing figure)</span>
            <strong>₹{Number(s.ownersEquity || 0).toLocaleString('en-IN')}</strong>
          </div>
          <div className="fp-fin-total">
            <span>Total liabilities &amp; equity</span>
            <span>₹{Number(s.totalAssets || 0).toLocaleString('en-IN')}</span>
          </div>
        </section>
      </div>

      {/* Upcoming payments — dates set by founder */}
      <section className="fp-panel" style={{ marginTop: 18 }}>
        <h2 className="fp-panel-title">Upcoming payments — dates set by founder</h2>

        <div className="fp-upcoming-list">
          {upcomingPayments.map((item) => (
            <div key={item.id} className="fp-upcoming-row">
              <div>
                <div className="fp-upcoming-title">{item.title}</div>
                <div className="fp-upcoming-amount">₹{Number(item.amount || 0).toLocaleString('en-IN')}</div>
              </div>
              <input
                type="date"
                className="fp-date-input"
                value={item.dueDate || ''}
                onChange={(e) => updateUpcomingDate(item.id, e.target.value)}
              />
            </div>
          ))}
        </div>

        <p className="fp-upcoming-note">
          Palash gets a WhatsApp reminder 2 days before each date.
        </p>
      </section>
    </div>
  )
}
