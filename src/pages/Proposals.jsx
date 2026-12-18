import React, { useEffect, useState } from 'react'
import { FileText, Plus, RefreshCw, Send, CheckCircle2, X } from 'lucide-react'
import { authFetch } from '../utils/api'
import '../components/dashboard.css'

export default function Proposals({ collapsed }) {
  const [proposals, setProposals] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState({
    clientOrLeadName: '',
    title: 'Growth Retainer + Landing Page Proposal',
    durationMonths: 4,
    items: [
      { name: 'SMM, Ads & Weekly Optimisation', billing: 'monthly', amount: 25000 },
      { name: 'Landing Page Website', billing: 'one_time', amount: 10000 },
    ],
  })

  async function loadProposals() {
    setLoading(true)
    try {
      const res = await authFetch('/api/sales/proposals')
      if (res.ok) {
        const d = await res.json()
        setProposals(Array.isArray(d.proposals) ? d.proposals : [])
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadProposals()
  }, [])

  async function handleCreate(e) {
    e.preventDefault()
    if (!form.clientOrLeadName.trim() || !form.title.trim()) return
    const res = await authFetch('/api/sales/proposals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    if (res.ok) {
      setShowModal(false)
      loadProposals()
    }
  }

  async function handleStatus(id, status) {
    await authFetch(`/api/sales/proposals/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    loadProposals()
  }

  return (
    <div className={`dash-page-wrapper ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px' }}>
      <header className="page-header-v2" style={{ marginBottom: 20 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Proposals</h1>
            <span className="page-count-badge" style={{ background: 'rgba(139, 92, 246, 0.14)', color: '#8b5cf6' }}>
              MONTHLY + ONE-TIME BUILDER
            </span>
          </div>
          <p className="page-subtitle">Build agency proposals with monthly retainer &amp; one-time line items (prices exclude GST)</p>
        </div>
        <div className="page-header-actions" style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn-dash-action" onClick={loadProposals}><RefreshCw size={14} /> <span>Refresh</span></button>
          <button type="button" className="btn-primary" onClick={() => setShowModal(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Plus size={15} /> <span>New Proposal</span>
          </button>
        </div>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
        {loading ? (
          <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--muted)' }}>Loading proposals...</div>
        ) : proposals.length === 0 ? (
          <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
            <FileText size={28} style={{ marginBottom: 8, opacity: 0.5 }} />
            <div>No proposals created yet. Click &quot;New Proposal&quot; to build one.</div>
          </div>
        ) : (
          proposals.map((p) => {
            const grandTotal = Number(p.monthly_total || 0) * Number(p.duration_months || 4) + Number(p.one_time_total || 0)
            return (
              <div key={p.id} className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: 15 }}>{p.client_or_lead_name}</strong>
                  <span style={{ padding: '3px 9px', borderRadius: 999, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', background: p.status === 'approved' ? 'rgba(16,185,129,0.14)' : 'rgba(79,70,229,0.14)', color: p.status === 'approved' ? '#10b981' : 'var(--accent)' }}>
                    {p.status}
                  </span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>{p.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text)', background: 'var(--bg-elevated)', padding: 10, borderRadius: 8 }}>
                  <div>Monthly: <strong>₹{Number(p.monthly_total || 0).toLocaleString('en-IN')}/mo</strong></div>
                  <div>One-time: <strong>₹{Number(p.one_time_total || 0).toLocaleString('en-IN')}</strong></div>
                  <div style={{ marginTop: 4, color: '#10b981', fontWeight: 700 }}>
                    {p.duration_months || 4}-Month Total: ₹{grandTotal.toLocaleString('en-IN')} + GST
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                  {p.status === 'draft' && (
                    <button type="button" className="btn-dash-action" onClick={() => handleStatus(p.id, 'sent')}>
                      <Send size={13} /> Mark Sent
                    </button>
                  )}
                  {p.status !== 'approved' && (
                    <button type="button" className="btn-primary" style={{ background: '#10b981', borderColor: '#059669' }} onClick={() => handleStatus(p.id, 'approved')}>
                      <CheckCircle2 size={13} /> Approve
                    </button>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>

      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
          <div className="card" style={{ width: '100%', maxWidth: 500, padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Build Proposal</h3>
              <button type="button" onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}><X size={18} /></button>
            </div>
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input type="text" required placeholder="Client / Lead Name *" value={form.clientOrLeadName} onChange={(e) => setForm((f) => ({ ...f, clientOrLeadName: e.target.value }))} style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }} />
              <input type="text" required placeholder="Proposal Title *" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }} />
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginTop: 4 }}>LINE ITEMS</div>
              {form.items.map((it, idx) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 110px 100px', gap: 8 }}>
                  <input type="text" value={it.name} onChange={(e) => setForm((f) => ({ ...f, items: f.items.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)) }))} style={{ padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)', fontSize: 12 }} />
                  <select value={it.billing} onChange={(e) => setForm((f) => ({ ...f, items: f.items.map((x, i) => (i === idx ? { ...x, billing: e.target.value } : x)) }))} style={{ padding: '7px 6px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)', fontSize: 12 }}>
                    <option value="monthly">Monthly</option>
                    <option value="one_time">One-time</option>
                  </select>
                  <input type="number" value={it.amount} onChange={(e) => setForm((f) => ({ ...f, items: f.items.map((x, i) => (i === idx ? { ...x, amount: Number(e.target.value) } : x)) }))} style={{ padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)', fontSize: 12 }} />
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button type="button" className="btn-dash-action" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Create Proposal</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
