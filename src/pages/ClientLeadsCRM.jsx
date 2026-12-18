import React, { useEffect, useState } from 'react'
import { Target, Plus, RefreshCw, Search, Phone, MessageCircle, X } from 'lucide-react'
import { authFetch } from '../utils/api'
import '../components/dashboard.css'

const QUALITY_META = {
  new: { label: 'NEW', bg: 'rgba(79, 70, 229, 0.14)', color: 'var(--accent)' },
  good: { label: 'GOOD', bg: 'rgba(16, 185, 129, 0.14)', color: '#10b981' },
  bad: { label: 'BAD', bg: 'rgba(239, 68, 68, 0.14)', color: '#ef4444' },
  not_picked: { label: 'NOT PICKED', bg: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b' },
  converted: { label: 'CONVERTED', bg: 'rgba(139, 92, 246, 0.16)', color: '#8b5cf6' },
}

export default function ClientLeadsCRM({ collapsed }) {
  const [leads, setLeads] = useState([])
  const [stats, setStats] = useState({ total: 0, newCount: 0, goodCount: 0, badCount: 0, notPickedCount: 0, convertedCount: 0, qualityRate: 0 })
  const [clients, setClients] = useState([])
  const [qualityFilter, setQualityFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState({ clientId: '', leadName: '', phone: '', source: 'meta_form', campaignName: '' })

  async function loadLeads() {
    setLoading(true)
    try {
      const p = new URLSearchParams()
      if (qualityFilter !== 'all') p.set('quality', qualityFilter)
      if (search.trim()) p.set('search', search.trim())
      const [lRes, cRes] = await Promise.all([authFetch(`/api/leads?${p.toString()}`), authFetch('/api/clients')])
      if (lRes.ok) {
        const d = await lRes.json()
        setLeads(Array.isArray(d.leads) ? d.leads : [])
        if (d.stats) setStats(d.stats)
      }
      if (cRes.ok) {
        const c = await cRes.json()
        setClients(Array.isArray(c) ? c : c?.clients || [])
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadLeads()
  }, [qualityFilter, search])

  async function handleMarkQuality(id, quality) {
    await authFetch(`/api/leads/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quality }),
    })
    loadLeads()
  }

  async function handleAddLead(e) {
    e.preventDefault()
    if (!form.leadName.trim()) return
    const res = await authFetch('/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    if (res.ok) {
      setShowModal(false)
      setForm({ clientId: '', leadName: '', phone: '', source: 'meta_form', campaignName: '' })
      loadLeads()
    }
  }

  return (
    <div className={`dash-page-wrapper ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px' }}>
      <header className="page-header-v2" style={{ marginBottom: 20 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Client Leads CRM</h1>
            <span className="page-count-badge" style={{ background: 'rgba(16, 185, 129, 0.14)', color: '#10b981' }}>
              {stats.qualityRate}% GOOD + CONVERTED
            </span>
          </div>
          <p className="page-subtitle">
            Meta &amp; Google ad leads synced into client CRM with Good / Bad / Not Picked / Converted quality tracking
          </p>
        </div>
        <div className="page-header-actions" style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn-dash-action" onClick={loadLeads}><RefreshCw size={14} /> <span>Refresh</span></button>
          <button type="button" className="btn-primary" onClick={() => setShowModal(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Plus size={15} /> <span>Add Lead</span>
          </button>
        </div>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 18 }}>
        <div className="card" style={{ padding: 14 }}><div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>TOTAL LEADS</div><div style={{ fontSize: 22, fontWeight: 700 }}>{stats.total}</div></div>
        <div className="card" style={{ padding: 14 }}><div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>GOOD</div><div style={{ fontSize: 22, fontWeight: 700, color: '#10b981' }}>{stats.goodCount}</div></div>
        <div className="card" style={{ padding: 14 }}><div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>CONVERTED</div><div style={{ fontSize: 22, fontWeight: 700, color: '#8b5cf6' }}>{stats.convertedCount}</div></div>
        <div className="card" style={{ padding: 14 }}><div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>NOT PICKED</div><div style={{ fontSize: 22, fontWeight: 700, color: '#f59e0b' }}>{stats.notPickedCount}</div></div>
        <div className="card" style={{ padding: 14 }}><div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>BAD</div><div style={{ fontSize: 22, fontWeight: 700, color: '#ef4444' }}>{stats.badCount}</div></div>
      </div>

      <div className="card" style={{ padding: '12px 16px', marginBottom: 16, display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {['all', 'new', 'good', 'converted', 'not_picked', 'bad'].map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setQualityFilter(q)}
              style={{
                padding: '6px 12px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                background: qualityFilter === q ? 'var(--accent)' : 'var(--bg-elevated)',
                color: qualityFilter === q ? '#fff' : 'var(--text)',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                textTransform: 'capitalize',
              }}
            >
              {q.replace('_', ' ')}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)' }}>
          <Search size={14} className="text-muted" />
          <input
            type="text"
            placeholder="Search lead, phone, campaign..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ border: 'none', background: 'transparent', color: 'var(--text)', fontSize: 13, outline: 'none' }}
          />
        </div>
      </div>

      <div className="card" style={{ overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>Loading leads...</div>
        ) : leads.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
            <Target size={28} style={{ marginBottom: 8, opacity: 0.5 }} />
            <div>No leads found. Click &quot;Add Lead&quot; to log or test Meta/Google form leads.</div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-elevated)' }}>
                  <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>LEAD</th>
                  <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>CLIENT</th>
                  <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>CAMPAIGN / SOURCE</th>
                  <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>QUALITY</th>
                  <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>MARK QUALITY</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((l) => {
                  const qm = QUALITY_META[l.quality] || QUALITY_META.new
                  return (
                    <tr key={l.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontWeight: 700, fontSize: 13 }}>{l.lead_name}</div>
                        <div style={{ fontSize: 12, color: 'var(--muted)', display: 'flex', gap: 10 }}>
                          {l.phone && <span><Phone size={11} /> {l.phone}</span>}
                        </div>
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: 13 }}>{l.client_name || 'Agency'}</td>
                      <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>
                        <div>{l.campaign_name || 'Direct'}</div>
                        <div style={{ textTransform: 'uppercase', fontSize: 10 }}>{String(l.source || '').replace('_', ' ')}</div>
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{ padding: '3px 9px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: qm.bg, color: qm.color }}>
                          {qm.label}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {['good', 'bad', 'not_picked', 'converted'].map((q) => (
                            <button
                              key={q}
                              type="button"
                              onClick={() => handleMarkQuality(l.id, q)}
                              style={{
                                padding: '4px 9px',
                                borderRadius: 6,
                                border: '1px solid var(--border)',
                                background: l.quality === q ? 'var(--accent)' : 'var(--bg-elevated)',
                                color: l.quality === q ? '#fff' : 'var(--text)',
                                fontSize: 11,
                                fontWeight: 600,
                                cursor: 'pointer',
                                textTransform: 'capitalize',
                              }}
                            >
                              {q.replace('_', ' ')}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
          <div className="card" style={{ width: '100%', maxWidth: 460, padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Add Client Lead</h3>
              <button type="button" onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}><X size={18} /></button>
            </div>
            <form onSubmit={handleAddLead} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input type="text" required placeholder="Lead Name *" value={form.leadName} onChange={(e) => setForm((f) => ({ ...f, leadName: e.target.value }))} style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }} />
              <input type="text" placeholder="Phone Number" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <select value={form.clientId} onChange={(e) => setForm((f) => ({ ...f, clientId: e.target.value }))} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}>
                  <option value="">Select Client...</option>
                  {clients.map((c) => <option key={c.id || c._id} value={c.id || c._id}>{c.name}</option>)}
                </select>
                <select value={form.source} onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}>
                  <option value="meta_form">Meta Lead Form</option>
                  <option value="google_form">Google Lead Form</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="website">Website</option>
                  <option value="manual">Manual</option>
                </select>
              </div>
              <input type="text" placeholder="Campaign Name (e.g. Winter combo LP)" value={form.campaignName} onChange={(e) => setForm((f) => ({ ...f, campaignName: e.target.value }))} style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }} />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn-dash-action" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Save Lead</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
