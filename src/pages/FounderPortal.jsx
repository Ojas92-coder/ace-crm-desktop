import React, { useEffect, useState } from 'react'
import { Crown, RefreshCw, Plus, CheckCircle2, X } from 'lucide-react'
import { authFetch } from '../utils/api'
import '../components/dashboard.css'

export default function FounderPortal({ collapsed }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState({ entryType: 'expense', title: '', amount: '', dueDate: '' })

  async function loadOverview() {
    setLoading(true)
    try {
      const res = await authFetch('/api/founder/overview')
      if (res.ok) setData(await res.json())
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadOverview()
  }, [])

  async function handleAdd(e) {
    e.preventDefault()
    if (!form.title.trim()) return
    const res = await authFetch('/api/founder/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    if (res.ok) {
      setShowModal(false)
      setForm({ entryType: 'expense', title: '', amount: '', dueDate: '' })
      loadOverview()
    }
  }

  async function markPaid(id) {
    await authFetch(`/api/founder/entries/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'paid' }),
    })
    loadOverview()
  }

  const s = data?.summary || {}

  return (
    <div className={`dash-page-wrapper ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px' }}>
      <header className="page-header-v2" style={{ marginBottom: 20 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Founder Portal</h1>
            <span className="page-count-badge" style={{ background: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b' }}>
              EXECUTIVE FINANCE &amp; P&amp;L
            </span>
          </div>
          <p className="page-subtitle">Balance sheet, monthly expenses, upcoming salary/rent payouts &amp; agency MRR</p>
        </div>
        <div className="page-header-actions" style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn-dash-action" onClick={loadOverview}><RefreshCw size={14} /> <span>Refresh</span></button>
          <button type="button" className="btn-primary" onClick={() => setShowModal(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Plus size={15} /> <span>Add Finance Entry</span>
          </button>
        </div>
      </header>

      {loading ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>Loading Founder Portal...</div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, marginBottom: 20 }}>
            <div className="card" style={{ padding: 16 }}><div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>TOTAL ASSETS</div><div style={{ fontSize: 22, fontWeight: 700, color: '#10b981' }}>₹{Number(s.totalAssets || 0).toLocaleString('en-IN')}</div></div>
            <div className="card" style={{ padding: 16 }}><div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>MONTHLY EXPENSES</div><div style={{ fontSize: 22, fontWeight: 700, color: '#ef4444' }}>₹{Number(s.totalExpenses || 0).toLocaleString('en-IN')}</div></div>
            <div className="card" style={{ padding: 16 }}><div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>UPCOMING PAYMENTS</div><div style={{ fontSize: 22, fontWeight: 700, color: '#f59e0b' }}>₹{Number(s.totalUpcoming || 0).toLocaleString('en-IN')}</div></div>
            <div className="card" style={{ padding: 16 }}><div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>ACTIVE CLIENTS / MRR</div><div style={{ fontSize: 22, fontWeight: 700, color: 'var(--accent)' }}>{s.activeClients || 0} • ₹{Number(s.monthlyRetainer || 0).toLocaleString('en-IN')}</div></div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
            <div className="card" style={{ padding: 18 }}>
              <h3 style={{ marginTop: 0, fontSize: 15, fontWeight: 700 }}>Balance Sheet — Assets</h3>
              {(data?.assets || []).map((a) => (
                <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                  <span>{a.title}</span>
                  <strong>₹{Number(a.amount || 0).toLocaleString('en-IN')}</strong>
                </div>
              ))}
            </div>

            <div className="card" style={{ padding: 18 }}>
              <h3 style={{ marginTop: 0, fontSize: 15, fontWeight: 700 }}>Monthly Expenses</h3>
              {(data?.expenses || []).map((ex) => (
                <div key={ex.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                  <span>{ex.title}</span>
                  <strong style={{ color: '#ef4444' }}>₹{Number(ex.amount || 0).toLocaleString('en-IN')}</strong>
                </div>
              ))}
            </div>

            <div className="card" style={{ padding: 18 }}>
              <h3 style={{ marginTop: 0, fontSize: 15, fontWeight: 700 }}>Upcoming Payments</h3>
              {(data?.upcomingPayments || []).map((p) => (
                <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{p.title}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>{p.due_date ? String(p.due_date).slice(0, 10) : 'Scheduled'}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong>₹{Number(p.amount || 0).toLocaleString('en-IN')}</strong>
                    {p.status !== 'paid' ? (
                      <button type="button" className="btn-dash-action" onClick={() => markPaid(p.id)}>Pay</button>
                    ) : (
                      <CheckCircle2 size={15} style={{ color: '#10b981' }} />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
          <div className="card" style={{ width: '100%', maxWidth: 440, padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Add Finance Entry</h3>
              <button type="button" onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}><X size={18} /></button>
            </div>
            <form onSubmit={handleAdd} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <select value={form.entryType} onChange={(e) => setForm((f) => ({ ...f, entryType: e.target.value }))} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}>
                <option value="expense">Monthly Expense</option>
                <option value="upcoming_payment">Upcoming Payment</option>
                <option value="asset">Asset</option>
                <option value="liability">Liability</option>
              </select>
              <input type="text" required placeholder="Title *" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }} />
              <input type="number" required placeholder="Amount (₹)" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }} />
              {form.entryType === 'upcoming_payment' && (
                <input type="date" value={form.dueDate} onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))} style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }} />
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                <button type="button" className="btn-dash-action" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
