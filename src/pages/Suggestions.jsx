import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { authFetch } from '../utils/api'
import './suggestions.css'

const SUGGESTION_TYPES = ['Content idea', 'Ad / offer idea', 'Trend to use', 'Strategy change']

function mapApiSuggestion(s) {
  const rawStage = String(s.stage || s.status || 'received').toLowerCase()
  let status = 'waiting'
  if (rawStage === 'done' || rawStage === 'approved') status = 'approved'
  else if (rawStage === 'in_progress' || rawStage === 'discuss' || rawStage === 'review') status = 'discuss'
  else if (rawStage === 'not_now' || rawStage === 'rejected') status = 'not_now'
  return {
    id: s.id || s._id,
    clientId: s.client_id || s.clientId || null,
    from: s.source === 'palash' ? 'Palash' : (s.source || 'Social media team'),
    clientName: s.client_name || s.clientName || 'General',
    type: s.category || 'Content idea',
    when: s.created_at ? new Date(s.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : 'today',
    status,
    title: s.title,
    description: s.description || '',
  }
}

export default function Suggestions({ collapsed }) {
  const navigate = useNavigate()
  const [clients, setClients] = useState([])
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState('')

  const [form, setForm] = useState({
    from: 'Palash',
    clientId: '',
    type: 'Content idea',
    title: '',
    description: '',
    referenceLink: '',
    sendWhatsApp: true,
  })

  function showToast(msg) {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  async function loadData() {
    setLoading(true)
    try {
      const [sRes, cRes] = await Promise.all([
        authFetch('/api/suggestions'),
        authFetch('/api/clients'),
      ])
      if (cRes.ok) {
        const cData = await cRes.json()
        const list = Array.isArray(cData) ? cData : cData?.clients || []
        setClients(list)
        if (list.length > 0 && !form.clientId) {
          setForm(prev => ({ ...prev, clientId: String(list[0].id || list[0]._id) }))
        }
      }
      if (sRes.ok) {
        const sData = await sRes.json()
        const apiList = Array.isArray(sData?.suggestions) ? sData.suggestions : []
        setItems(apiList.map(mapApiSuggestion))
      } else {
        setItems([])
      }
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const counts = useMemo(() => ({
    all: items.length,
    waiting: items.filter(i => i.status === 'waiting').length,
    approved: items.filter(i => i.status === 'approved').length,
    discuss: items.filter(i => i.status === 'discuss').length,
    not_now: items.filter(i => i.status === 'not_now').length,
  }), [items])

  const visibleItems = useMemo(
    () => (filter === 'all' ? items : items.filter(i => i.status === filter)),
    [items, filter]
  )

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.title.trim()) return
    setSaving(true)
    try {
      const res = await authFetch('/api/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: form.clientId || null,
          title: form.title.trim(),
          description: [form.description.trim(), form.referenceLink.trim()].filter(Boolean).join('\nRef: '),
          source: form.from,
          category: form.type,
        }),
      })
      if (res.ok) {
        showToast('Suggestion saved & sent to client!')
        setForm(prev => ({ ...prev, title: '', description: '', referenceLink: '' }))
        await loadData()
      } else {
        showToast('Failed to save suggestion')
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleConvertTask(item) {
    const res = await authFetch(`/api/suggestions/${item.id}/convert-task`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: item.clientId }),
    })
    if (res.ok) {
      showToast('Approved & task auto-created on board!')
      await loadData()
      window.dispatchEvent(new Event('ace-mywork-updated'))
    }
  }

  async function handleMoveStage(id, stage) {
    const res = await authFetch(`/api/suggestions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage }),
    })
    if (res.ok) loadData()
  }

  return (
    <div className={`sg-page ${collapsed ? 'collapsed-main' : ''}`}>
      {toast && <div className="sg-toast">{toast}</div>}
      <header className="sg-header">
        <h1>Suggestions</h1>
        <p>Live MySQL suggestions — when a client approves, click Approve to auto-create a task.</p>
      </header>

      <div className="sg-layout">
        <form className="sg-form-card" onSubmit={handleSubmit}>
          <h2>New suggestion</h2>
          <div className="sg-field">
            <span className="sg-label">From</span>
            <div className="sg-from-toggle">
              <button type="button" className={`sg-from-btn ${form.from === 'Social media team' ? 'active' : 'team-outline'}`} onClick={() => setForm(f => ({ ...f, from: 'Social media team' }))}>Social media team</button>
              <button type="button" className={`sg-from-btn ${form.from === 'Palash' ? 'active' : ''}`} onClick={() => setForm(f => ({ ...f, from: 'Palash' }))}>Palash</button>
            </div>
          </div>
          <div className="sg-row-2">
            <div className="sg-field">
              <label className="sg-label" htmlFor="sg-client">Client</label>
              <select id="sg-client" className="sg-select" value={form.clientId} onChange={e => setForm(f => ({ ...f, clientId: e.target.value }))}>
                <option value="">General</option>
                {clients.map(c => <option key={c.id || c._id} value={c.id || c._id}>{c.name}</option>)}
              </select>
            </div>
            <div className="sg-field">
              <label className="sg-label" htmlFor="sg-type">Type</label>
              <select id="sg-type" className="sg-select" value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}>
                {SUGGESTION_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <div className="sg-field">
            <label className="sg-label" htmlFor="sg-title">Title</label>
            <input id="sg-title" type="text" className="sg-input" placeholder="Suggestion title" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} required />
          </div>
          <div className="sg-field">
            <label className="sg-label" htmlFor="sg-desc">Rationale and plan</label>
            <textarea id="sg-desc" className="sg-textarea" placeholder="Explain why this idea matters and how to execute it..." value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
          </div>
          <div className="sg-field">
            <label className="sg-label" htmlFor="sg-link">Reference link</label>
            <input id="sg-link" type="text" className="sg-input" placeholder="Instagram / YouTube link" value={form.referenceLink} onChange={e => setForm(f => ({ ...f, referenceLink: e.target.value }))} />
          </div>
          <button type="submit" className="sg-submit-btn" disabled={saving}>{saving ? 'Sending...' : 'Send to client'}</button>
        </form>

        <section className="sg-right">
          <div className="sg-filters" role="tablist" aria-label="Filter suggestions">
            <button type="button" className={`sg-filter-pill ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>All {counts.all}</button>
            <button type="button" className={`sg-filter-pill ${filter === 'waiting' ? 'active' : ''}`} onClick={() => setFilter('waiting')}>Waiting for client {counts.waiting}</button>
            <button type="button" className={`sg-filter-pill ${filter === 'approved' ? 'active' : ''}`} onClick={() => setFilter('approved')}>Approved {counts.approved}</button>
            <button type="button" className={`sg-filter-pill ${filter === 'discuss' ? 'active' : ''}`} onClick={() => setFilter('discuss')}>Discuss {counts.discuss}</button>
            <button type="button" className={`sg-filter-pill ${filter === 'not_now' ? 'active' : ''}`} onClick={() => setFilter('not_now')}>Not now {counts.not_now}</button>
          </div>

          {loading ? (
            <div className="sg-empty">Loading real suggestions...</div>
          ) : visibleItems.length > 0 ? visibleItems.map(item => (
            <article key={item.id} className="sg-card">
              <div className="sg-card-top">
                <div className="sg-card-meta"><strong>{item.from}</strong> → {item.clientName} · {item.type} · {item.when}</div>
                {item.status === 'waiting' && <span className="sg-status-pill waiting">Waiting for client</span>}
                {item.status === 'discuss' && <span className="sg-status-pill discuss">Discuss</span>}
                {item.status === 'approved' && <span className="sg-status-pill approved">Approved → task created</span>}
                {item.status === 'not_now' && <span className="sg-status-pill not_now">Not now</span>}
              </div>
              <h3 className="sg-card-title">{item.title}</h3>
              {item.description && <p className="sg-card-desc">{item.description}</p>}
              {item.status !== 'approved' && (
                <div className="sg-card-actions">
                  <button type="button" className="sg-action-btn" onClick={() => handleConvertTask(item)}>Approve → Create task</button>
                  <button type="button" className="sg-action-btn" onClick={() => handleMoveStage(item.id, 'in_progress')}>Discuss</button>
                  <button type="button" className="sg-action-btn" onClick={() => navigate('/meetings')}>Schedule call</button>
                </div>
              )}
              {item.status === 'approved' && (
                <div className="sg-task-line">
                  <button type="button" className="sg-task-link" onClick={() => navigate('/ace/department-boards')}>View on Department Boards →</button>
                </div>
              )}
            </article>
          )) : <div className="sg-empty">No real suggestions saved yet. Submit one on the left!</div>}
        </section>
      </div>
    </div>
  )
}
