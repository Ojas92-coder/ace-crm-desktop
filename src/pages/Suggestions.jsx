import React, { useEffect, useState } from 'react'
import { Lightbulb, Plus, RefreshCw, ArrowRight, CheckCircle2, Sparkles, X } from 'lucide-react'
import { authFetch } from '../utils/api'
import '../components/dashboard.css'

const STAGES = [
  { id: 'received', label: 'Received', color: '#6366f1' },
  { id: 'in_progress', label: 'In progress', color: '#f59e0b' },
  { id: 'review', label: 'Review', color: '#8b5cf6' },
  { id: 'done', label: 'Done', color: '#10b981' },
]

export default function Suggestions({ collapsed }) {
  const [items, setItems] = useState([])
  const [clients, setClients] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState({ clientId: '', title: '', description: '', source: 'internal', category: 'Content & Campaign' })
  const [saving, setSaving] = useState(false)

  async function loadData() {
    setLoading(true)
    try {
      const [sRes, cRes] = await Promise.all([authFetch('/api/suggestions'), authFetch('/api/clients')])
      if (sRes.ok) {
        const d = await sRes.json()
        setItems(Array.isArray(d.suggestions) ? d.suggestions : [])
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
    loadData()
  }, [])

  async function handleCreate(e) {
    e.preventDefault()
    if (!form.title.trim()) return
    setSaving(true)
    try {
      const res = await authFetch('/api/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (res.ok) {
        setShowModal(false)
        setForm({ clientId: '', title: '', description: '', source: 'internal', category: 'Content & Campaign' })
        await loadData()
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleMoveStage(id, stage) {
    await authFetch(`/api/suggestions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage }),
    })
    loadData()
  }

  async function handleConvertTask(item) {
    const res = await authFetch(`/api/suggestions/${item.id}/convert-task`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: item.client_id }),
    })
    if (res.ok) {
      await loadData()
      window.dispatchEvent(new Event('ace-mywork-updated'))
    }
  }

  return (
    <div className={`dash-page-wrapper ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px' }}>
      <header className="page-header-v2" style={{ marginBottom: 20 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Suggestions</h1>
            <span className="page-count-badge" style={{ background: 'rgba(139, 92, 246, 0.14)', color: '#8b5cf6' }}>
              ACE AI + TEAM IDEAS
            </span>
          </div>
          <p className="page-subtitle">
            Client &amp; Ace AI content suggestions tracked from Received → In progress → Review → Done
          </p>
        </div>
        <div className="page-header-actions" style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn-dash-action" onClick={loadData}>
            <RefreshCw size={14} /> <span>Refresh</span>
          </button>
          <button type="button" className="btn-primary" onClick={() => setShowModal(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Plus size={15} /> <span>Add Suggestion</span>
          </button>
        </div>
      </header>

      {loading ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>Loading suggestions...</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 14, alignItems: 'start' }}>
          {STAGES.map((st) => {
            const colItems = items.filter((i) => i.stage === st.id)
            return (
              <div key={st.id} className="card" style={{ padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, paddingBottom: 8, borderBottom: '1px solid var(--border)' }}>
                  <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--text)' }}>{st.label}</span>
                  <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: 'var(--bg-elevated)', color: st.color }}>
                    {colItems.length}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {colItems.length === 0 ? (
                    <div style={{ padding: 20, textAlign: 'center', fontSize: 12, color: 'var(--muted)' }}>No items</div>
                  ) : (
                    colItems.map((it) => (
                      <div key={it.id} style={{ padding: 12, borderRadius: 10, background: 'var(--bg-elevated)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: st.color }}>{it.client_name || 'All Clients'}</span>
                          {it.source === 'ace_ai' && (
                            <span style={{ fontSize: 10, fontWeight: 700, color: '#8b5cf6', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <Sparkles size={10} /> Ace AI
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>{it.title}</div>
                        {it.description && <div style={{ fontSize: 12, color: 'var(--muted)' }}>{it.description}</div>}

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                          <select
                            value={it.stage}
                            onChange={(e) => handleMoveStage(it.id, e.target.value)}
                            style={{ fontSize: 11, padding: '4px 6px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)' }}
                          >
                            {STAGES.map((s) => (
                              <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                          </select>

                          {!it.linked_task_id ? (
                            <button
                              type="button"
                              onClick={() => handleConvertTask(it)}
                              style={{ fontSize: 11, padding: '4px 8px', borderRadius: 6, border: 'none', background: 'var(--accent)', color: '#fff', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                              <span>To Task</span> <ArrowRight size={11} />
                            </button>
                          ) : (
                            <span style={{ fontSize: 11, color: '#10b981', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <CheckCircle2 size={12} /> Task #{it.linked_task_id}
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
          <div className="card" style={{ width: '100%', maxWidth: 480, padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>New Suggestion</h3>
              <button type="button" onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}><X size={18} /></button>
            </div>
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input
                type="text"
                required
                placeholder="e.g. Farm-to-door reel series (4 episodes)"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <select
                  value={form.clientId}
                  onChange={(e) => setForm((f) => ({ ...f, clientId: e.target.value }))}
                  style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
                >
                  <option value="">All Clients</option>
                  {clients.map((c) => <option key={c.id || c._id} value={c.id || c._id}>{c.name}</option>)}
                </select>
                <select
                  value={form.source}
                  onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
                  style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
                >
                  <option value="internal">Internal Team</option>
                  <option value="ace_ai">Ace AI</option>
                  <option value="client">Client Request</option>
                </select>
              </div>
              <textarea
                rows={3}
                placeholder="Idea notes & expected impact..."
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn-dash-action" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Suggestion'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
