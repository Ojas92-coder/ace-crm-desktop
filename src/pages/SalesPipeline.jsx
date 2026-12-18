import React, { useEffect, useState } from 'react'
import { TrendingUp, Plus, RefreshCw, PhoneCall, X } from 'lucide-react'
import { authFetch } from '../utils/api'
import '../components/dashboard.css'

const STAGES = [
  { id: 'new', label: 'New', color: '#6366f1' },
  { id: 'contacted', label: 'Contacted', color: '#3b82f6' },
  { id: 'proposal', label: 'Proposal', color: '#8b5cf6' },
  { id: 'negotiation', label: 'Negotiation', color: '#f59e0b' },
  { id: 'won', label: 'Won', color: '#10b981' },
  { id: 'lost', label: 'Lost', color: '#ef4444' },
]

export default function SalesPipeline({ collapsed }) {
  const [deals, setDeals] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState({ leadName: '', companyName: '', phone: '', serviceInterest: 'SMM + Ads', monthlyValue: 25000, oneTimeValue: 0 })

  async function loadDeals() {
    setLoading(true)
    try {
      const res = await authFetch('/api/sales/deals')
      if (res.ok) {
        const d = await res.json()
        setDeals(Array.isArray(d.deals) ? d.deals : [])
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDeals()
  }, [])

  async function handleCreate(e) {
    e.preventDefault()
    if (!form.leadName.trim()) return
    const res = await authFetch('/api/sales/deals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    if (res.ok) {
      setShowModal(false)
      setForm({ leadName: '', companyName: '', phone: '', serviceInterest: 'SMM + Ads', monthlyValue: 25000, oneTimeValue: 0 })
      loadDeals()
    }
  }

  async function handleMove(id, stage) {
    await authFetch(`/api/sales/deals/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage, markCalled: stage !== 'new' }),
    })
    loadDeals()
  }

  return (
    <div className={`dash-page-wrapper ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px' }}>
      <header className="page-header-v2" style={{ marginBottom: 20 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Sales Pipeline</h1>
            <span className="page-count-badge" style={{ background: 'rgba(16, 185, 129, 0.14)', color: '#10b981' }}>
              5-MIN SLA + WON → ONBOARDING
            </span>
          </div>
          <p className="page-subtitle">Track agency deals from New lead → Contacted → Proposal → Negotiation → Won</p>
        </div>
        <div className="page-header-actions" style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn-dash-action" onClick={loadDeals}><RefreshCw size={14} /> <span>Refresh</span></button>
          <button type="button" className="btn-primary" onClick={() => setShowModal(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Plus size={15} /> <span>Add Deal</span>
          </button>
        </div>
      </header>

      {loading ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>Loading sales pipeline...</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, alignItems: 'start' }}>
          {STAGES.map((st) => {
            const list = deals.filter((d) => d.stage === st.id)
            const sum = list.reduce((a, b) => a + Number(b.monthly_value || 0), 0)
            return (
              <div key={st.id} className="card" style={{ padding: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, paddingBottom: 8, borderBottom: '1px solid var(--border)' }}>
                  <span style={{ fontWeight: 700, fontSize: 13 }}>{st.label} ({list.length})</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: st.color }}>₹{sum.toLocaleString('en-IN')}/mo</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {list.map((d) => (
                    <div key={d.id} style={{ padding: 10, borderRadius: 8, background: 'var(--bg-elevated)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{d.company_name || d.lead_name}</div>
                      <div style={{ fontSize: 11, color: 'var(--muted)' }}>{d.service_interest} • {d.owner_name || 'Unassigned'}</div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#10b981' }}>
                        ₹{Number(d.monthly_value || 0).toLocaleString('en-IN')}/mo
                        {Number(d.one_time_value || 0) > 0 ? ` + ₹${Number(d.one_time_value).toLocaleString('en-IN')}` : ''}
                      </div>
                      <select
                        value={d.stage}
                        onChange={(e) => handleMove(d.id, e.target.value)}
                        style={{ marginTop: 4, fontSize: 11, padding: '4px 6px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)' }}
                      >
                        {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                      </select>
                    </div>
                  ))}
                  {list.length === 0 && <div style={{ padding: 16, textAlign: 'center', fontSize: 12, color: 'var(--muted)' }}>Empty</div>}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
          <div className="card" style={{ width: '100%', maxWidth: 460, padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>New Sales Deal</h3>
              <button type="button" onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}><X size={18} /></button>
            </div>
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input type="text" required placeholder="Lead / Contact Name *" value={form.leadName} onChange={(e) => setForm((f) => ({ ...f, leadName: e.target.value }))} style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }} />
              <input type="text" placeholder="Company / Brand Name" value={form.companyName} onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))} style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <input type="number" placeholder="Monthly Value (₹)" value={form.monthlyValue} onChange={(e) => setForm((f) => ({ ...f, monthlyValue: e.target.value }))} style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }} />
                <input type="number" placeholder="One-Time Value (₹)" value={form.oneTimeValue} onChange={(e) => setForm((f) => ({ ...f, oneTimeValue: e.target.value }))} style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }} />
              </div>
              <input type="text" placeholder="Service Interest (e.g. SMM + Website)" value={form.serviceInterest} onChange={(e) => setForm((f) => ({ ...f, serviceInterest: e.target.value }))} style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }} />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                <button type="button" className="btn-dash-action" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Create Deal</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
