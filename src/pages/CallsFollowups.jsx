import React, { useEffect, useState } from 'react'
import { PhoneCall, Plus, RefreshCw, CheckCircle2, Clock, X } from 'lucide-react'
import { authFetch } from '../utils/api'
import '../components/dashboard.css'

export default function CallsFollowups({ collapsed }) {
  const [followups, setFollowups] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState({ leadName: '', channel: 'Call', scheduledAt: '', notes: '' })

  async function loadFollowups() {
    setLoading(true)
    try {
      const res = await authFetch('/api/sales/followups')
      if (res.ok) {
        const d = await res.json()
        setFollowups(Array.isArray(d.followups) ? d.followups : [])
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadFollowups()
  }, [])

  async function handleSchedule(e) {
    e.preventDefault()
    if (!form.leadName.trim() || !form.scheduledAt) return
    const res = await authFetch('/api/sales/followups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    if (res.ok) {
      setShowModal(false)
      setForm({ leadName: '', channel: 'Call', scheduledAt: '', notes: '' })
      loadFollowups()
    }
  }

  async function handleStatus(id, status) {
    await authFetch(`/api/sales/followups/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    loadFollowups()
  }

  return (
    <div className={`dash-page-wrapper ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px' }}>
      <header className="page-header-v2" style={{ marginBottom: 20 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Calls &amp; Follow-ups</h1>
            <span className="page-count-badge" style={{ background: 'rgba(79, 70, 229, 0.14)', color: 'var(--accent)' }}>
              15-MIN REMINDERS
            </span>
          </div>
          <p className="page-subtitle">Schedule Call, WhatsApp, or Meeting follow-ups and track missed callbacks</p>
        </div>
        <div className="page-header-actions" style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn-dash-action" onClick={loadFollowups}><RefreshCw size={14} /> <span>Refresh</span></button>
          <button type="button" className="btn-primary" onClick={() => setShowModal(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Plus size={15} /> <span>Schedule Follow-up</span>
          </button>
        </div>
      </header>

      <div className="card" style={{ overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>Loading follow-ups...</div>
        ) : followups.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
            <PhoneCall size={28} style={{ marginBottom: 8, opacity: 0.5 }} />
            <div>No follow-ups scheduled yet.</div>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-elevated)' }}>
                <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>LEAD</th>
                <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>CHANNEL</th>
                <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>SCHEDULED</th>
                <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>STATUS</th>
                <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {followups.map((f) => (
                <tr key={f.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{f.lead_name}</div>
                    {f.notes && <div style={{ fontSize: 12, color: 'var(--muted)' }}>{f.notes}</div>}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13 }}>{f.channel}</td>
                  <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>
                    <Clock size={12} /> {new Date(f.scheduled_at).toLocaleString('en-IN')}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ padding: '3px 9px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: f.status === 'done' ? 'rgba(16,185,129,0.14)' : f.status === 'missed' ? 'rgba(239,68,68,0.14)' : 'rgba(245,158,11,0.14)', color: f.status === 'done' ? '#10b981' : f.status === 'missed' ? '#ef4444' : '#f59e0b', textTransform: 'uppercase' }}>
                      {f.status}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    {f.status !== 'done' && (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="btn-dash-action" onClick={() => handleStatus(f.id, 'done')}>
                          <CheckCircle2 size={13} /> Done
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
          <div className="card" style={{ width: '100%', maxWidth: 440, padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Schedule Follow-up</h3>
              <button type="button" onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}><X size={18} /></button>
            </div>
            <form onSubmit={handleSchedule} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input type="text" required placeholder="Lead Name *" value={form.leadName} onChange={(e) => setForm((f) => ({ ...f, leadName: e.target.value }))} style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <select value={form.channel} onChange={(e) => setForm((f) => ({ ...f, channel: e.target.value }))} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}>
                  <option value="Call">Call</option>
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Meeting">Meeting</option>
                  <option value="Email">Email</option>
                </select>
                <input type="datetime-local" required value={form.scheduledAt} onChange={(e) => setForm((f) => ({ ...f, scheduledAt: e.target.value }))} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }} />
              </div>
              <textarea rows={3} placeholder="Call agenda / notes..." value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }} />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn-dash-action" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Schedule</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
