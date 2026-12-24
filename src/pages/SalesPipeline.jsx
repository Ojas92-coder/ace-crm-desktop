import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Pencil, Trash2, X } from 'lucide-react'
import { authFetch } from '../utils/api'
import './sales-pipeline.css'

const STAGES = [
  { id: 'new', label: 'New', dot: '#9ca3af' },
  { id: 'contacted', label: 'Contacted', dot: '#0ea5e9' },
  { id: 'meeting_set', label: 'Meeting set', dot: '#8b5cf6' },
  { id: 'proposal', label: 'Proposal sent', dot: '#f59e0b' },
  { id: 'negotiation', label: 'Negotiation', dot: '#ec4899' },
  { id: 'won', label: 'Won', dot: '#10b981' },
]

const SERVICES = ['SMM', 'Website', 'Lead gen', 'Video', 'SMM + Ads']
const SOURCES = ['Meta form', 'Website', 'WhatsApp', 'Instagram DM', 'Google Ads', 'Sheet import', 'Referral']

function getInitials(name) {
  const clean = String(name || 'U').trim()
  const parts = clean.split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

function formatCompactMoney(val) {
  const num = Number(val || 0)
  if (!num) return '₹0'
  if (num >= 1000 && num % 1000 === 0) return `₹${num / 1000}k`
  return `₹${num.toLocaleString('en-IN')}`
}

function serviceChipClass(service) {
  const s = String(service || '').toLowerCase()
  if (s.includes('web')) return 'sp-service-chip svc-website'
  if (s.includes('lead')) return 'sp-service-chip svc-leadgen'
  if (s.includes('video') || s.includes('reel')) return 'sp-service-chip svc-video'
  return 'sp-service-chip'
}

function isUrgentNote(note) {
  const t = String(note || '').toLowerCase()
  return t.includes('call within') || t.includes('today') || t.includes('overdue') || t.includes('urgent')
}

export default function SalesPipeline({ collapsed }) {
  const navigate = useNavigate()
  const [deals, setDeals] = useState([])
  const [owners, setOwners] = useState([])
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [ownerFilter, setOwnerFilter] = useState('all')
  const [draggedId, setDraggedId] = useState(null)
  const [dragOverStage, setDragOverStage] = useState(null)

  const [showModal, setShowModal] = useState(false)
  const [editingDeal, setEditingDeal] = useState(null)
  const [form, setForm] = useState({
    leadName: '',
    companyName: '',
    phone: '',
    serviceInterest: 'SMM',
    source: 'Meta form',
    stage: 'new',
    monthlyValue: 15000,
    ownerId: '',
    notes: '',
  })

  async function loadDeals() {
    setLoading(true)
    try {
      const res = await authFetch('/api/sales/deals')
      if (res.ok) {
        const d = await res.json()
        setDeals(Array.isArray(d.deals) ? d.deals : [])
        setOwners(Array.isArray(d.owners) ? d.owners : [])
        setSummary(d.summary || null)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDeals()
  }, [])

  const ownerPills = useMemo(() => {
    const map = new Map()
    deals.forEach((d) => {
      const name = d.owner_name || 'Unassigned'
      const key = String(d.owner_id || 'unassigned')
      if (!map.has(key)) map.set(key, { key, name, count: 0 })
      map.get(key).count += 1
    })
    return Array.from(map.values())
  }, [deals])

  const visibleDeals = useMemo(() => {
    if (ownerFilter === 'all') return deals
    return deals.filter((d) => String(d.owner_id || 'unassigned') === ownerFilter)
  }, [deals, ownerFilter])

  const kpis = useMemo(() => {
    if (summary && ownerFilter === 'all') return summary
    const list = visibleDeals
    const sourcesCount = new Set(list.map((r) => r.source).filter(Boolean)).size
    const meetingsCount = list.filter((r) => r.stage === 'meeting_set').length
    const conversionCount = list.filter((r) => r.stage === 'proposal' || r.stage === 'negotiation').length
    const wonDeals = list.filter((r) => r.stage === 'won')
    const wonMonthlyValue = wonDeals.reduce((a, b) => a + Number(b.monthly_value || 0), 0)
    const openPipelineValue = list
      .filter((r) => r.stage !== 'won' && r.stage !== 'lost')
      .reduce((a, b) => a + Number(b.monthly_value || 0), 0)
    return {
      totalLeads: list.length,
      sourcesCount,
      meetingsCount,
      conversionCount,
      wonCount: wonDeals.length,
      wonMonthlyValue,
      openPipelineValue,
    }
  }, [summary, visibleDeals, ownerFilter])

  function openAddModal() {
    setEditingDeal(null)
    setForm({
      leadName: '',
      companyName: '',
      phone: '',
      serviceInterest: 'SMM',
      source: 'Meta form',
      stage: 'new',
      monthlyValue: 15000,
      ownerId: '',
      notes: '',
    })
    setShowModal(true)
  }

  function openEditModal(deal) {
    setEditingDeal(deal)
    setForm({
      leadName: deal.lead_name || '',
      companyName: deal.company_name || '',
      phone: deal.phone || '',
      serviceInterest: deal.service_interest || 'SMM',
      source: deal.source || 'Meta form',
      stage: deal.stage || 'new',
      monthlyValue: Number(deal.monthly_value || 0),
      ownerId: deal.owner_id ? String(deal.owner_id) : '',
      notes: deal.notes || '',
    })
    setShowModal(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    if (!form.leadName.trim() && !form.companyName.trim()) return
    const payload = {
      ...form,
      leadName: form.leadName.trim() || form.companyName.trim(),
      monthlyValue: Number(form.monthlyValue || 0),
      ownerId: form.ownerId ? Number(form.ownerId) : null,
    }

    const res = editingDeal
      ? await authFetch(`/api/sales/deals/${editingDeal.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      : await authFetch('/api/sales/deals', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })

    if (res.ok) {
      setShowModal(false)
      loadDeals()
    }
  }

  async function handleDelete() {
    if (!editingDeal) return
    const res = await authFetch(`/api/sales/deals/${editingDeal.id}`, { method: 'DELETE' })
    if (res.ok) {
      setShowModal(false)
      loadDeals()
    }
  }

  async function handleMoveStage(dealId, nextStage) {
    const deal = deals.find((d) => Number(d.id) === Number(dealId))
    if (!deal || deal.stage === nextStage) return

    setDeals((prev) => prev.map((d) => (Number(d.id) === Number(dealId) ? { ...d, stage: nextStage } : d)))
    setSummary(null)

    const res = await authFetch(`/api/sales/deals/${dealId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage: nextStage, markCalled: nextStage !== 'new' }),
    })
    if (res.ok) {
      loadDeals()
    }
  }

  return (
    <div className={`sp-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* Header */}
      <header className="sp-header">
        <div>
          <h1 className="sp-title">Sales pipeline</h1>
          <p className="sp-subtitle">
            Ace&apos;s own leads, separate from client CRMs · drag cards to change stage
          </p>
        </div>

        <div className="sp-header-actions">
          <button
            type="button"
            className="sp-btn-secondary"
            onClick={() => navigate('/ace/sales-leads-team')}
          >
            Leads inbox &amp; team
          </button>
          <button type="button" className="sp-btn-primary" onClick={openAddModal}>
            <Plus size={16} strokeWidth={2.5} />
            <span>Add lead</span>
          </button>
        </div>
      </header>

      {/* Ace Sales Flow Banner */}
      <section className="sp-flow-banner">
        <div className="sp-flow-head">
          <strong>Ace sales leads</strong>
          <span>Ace&apos;s own CRM, separate from client CRMs</span>
        </div>
        <div className="sp-flow-steps">
          <span className="sp-flow-pill">Meta forms · website · Google · WhatsApp · Sheet</span>
          <span className="sp-flow-arrow">›</span>
          <span className="sp-flow-pill">Auto-assigned by service</span>
          <span className="sp-flow-arrow">›</span>
          <span className="sp-flow-pill">Auto WhatsApp within 1 min, call within 5 min</span>
          <span className="sp-flow-arrow">›</span>
          <span className="sp-flow-pill is-won">Won → onboarding handed to Operations</span>
        </div>
      </section>

      {/* 5 KPI Summary Cards */}
      <section className="sp-kpi-grid">
        <div className="sp-kpi-card">
          <span className="sp-kpi-label">New leads</span>
          <span className="sp-kpi-value">{kpis.totalLeads}</span>
          <span className="sp-kpi-sub">
            from {kpis.sourcesCount} {kpis.sourcesCount === 1 ? 'source' : 'sources'}
          </span>
        </div>

        <div className="sp-kpi-card">
          <span className="sp-kpi-label">Meetings scheduled</span>
          <span className="sp-kpi-value">{kpis.meetingsCount}</span>
          <span className="sp-kpi-sub">in pipeline now</span>
        </div>

        <div className="sp-kpi-card is-conversion">
          <span className="sp-kpi-label">Conversion stage</span>
          <span className="sp-kpi-value">{kpis.conversionCount}</span>
          <span className="sp-kpi-sub">proposal + negotiation</span>
        </div>

        <div className="sp-kpi-card is-won">
          <span className="sp-kpi-label">Won</span>
          <span className="sp-kpi-value">{kpis.wonCount}</span>
          <span className="sp-kpi-sub">₹{Number(kpis.wonMonthlyValue || 0).toLocaleString('en-IN')}/mo added</span>
        </div>

        <div className="sp-kpi-card">
          <span className="sp-kpi-label">Open pipeline value</span>
          <span className="sp-kpi-value">₹{Number(kpis.openPipelineValue || 0).toLocaleString('en-IN')}</span>
          <span className="sp-kpi-sub">per month</span>
        </div>
      </section>

      {/* Filter Pills + Tip */}
      <div className="sp-filter-row">
        <div className="sp-filter-pills">
          <button
            type="button"
            className={`sp-filter-pill ${ownerFilter === 'all' ? 'active' : ''}`}
            onClick={() => setOwnerFilter('all')}
          >
            All {deals.length}
          </button>
          {ownerPills.map((op) => (
            <button
              key={op.key}
              type="button"
              className={`sp-filter-pill ${ownerFilter === op.key ? 'active' : ''}`}
              onClick={() => setOwnerFilter(ownerFilter === op.key ? 'all' : op.key)}
            >
              {op.name} · {op.count}
            </button>
          ))}
        </div>

        <span className="sp-tip-text">Tip: drag a card to the next stage</span>
      </div>

      {/* 6-Column Kanban Board */}
      {loading ? (
        <div className="sp-kpi-card" style={{ padding: 48, textAlign: 'center', color: '#6b7280' }}>
          Loading sales pipeline...
        </div>
      ) : (
        <div className="sp-board">
          {STAGES.map((st) => {
            const list = visibleDeals.filter((d) => d.stage === st.id)
            const colSum = list.reduce((acc, d) => acc + Number(d.monthly_value || 0), 0)
            const isOver = dragOverStage === st.id

            return (
              <div
                key={st.id}
                className={`sp-column ${isOver ? 'is-drag-over' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault()
                  if (dragOverStage !== st.id) setDragOverStage(st.id)
                }}
                onDragLeave={() => {
                  if (dragOverStage === st.id) setDragOverStage(null)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragOverStage(null)
                  const id = draggedId || e.dataTransfer.getData('text/plain')
                  setDraggedId(null)
                  if (id) handleMoveStage(id, st.id)
                }}
              >
                <div className="sp-col-header">
                  <div className="sp-col-title-row">
                    <span className="sp-col-title-left">
                      <span className="sp-col-dot" style={{ background: st.dot }} />
                      <span>{st.label}</span>
                    </span>
                    <span className="sp-col-count">{list.length}</span>
                  </div>
                  <span className="sp-col-sum">₹{colSum.toLocaleString('en-IN')}/mo</span>
                </div>

                <div className="sp-cards-list">
                  {list.map((deal) => {
                    const title = deal.company_name || deal.lead_name
                    const owner = deal.owner_name || 'Unassigned'
                    return (
                      <div
                        key={deal.id}
                        className="sp-card"
                        draggable
                        onDragStart={(e) => {
                          setDraggedId(deal.id)
                          e.dataTransfer.setData('text/plain', String(deal.id))
                        }}
                        onDragEnd={() => {
                          setDraggedId(null)
                          setDragOverStage(null)
                        }}
                      >
                        <div className="sp-card-top">
                          <h4 className="sp-card-title">{title}</h4>
                          <button
                            type="button"
                            className="sp-card-edit-btn"
                            title="Edit lead"
                            onClick={() => openEditModal(deal)}
                          >
                            <Pencil size={13} />
                          </button>
                        </div>

                        <div className="sp-chips-row">
                          <span className={serviceChipClass(deal.service_interest)}>
                            {deal.service_interest || 'SMM'}
                          </span>
                          <span className="sp-source-chip">{deal.source || 'Direct'}</span>
                        </div>

                        <div className="sp-owner-row">
                          <div className="sp-owner-info">
                            <span className="sp-owner-avatar">{getInitials(owner)}</span>
                            <span className="sp-owner-name">{owner}</span>
                          </div>
                          <span className="sp-deal-value">{formatCompactMoney(deal.monthly_value)}</span>
                        </div>

                        {deal.notes && (
                          <div className={`sp-card-note ${isUrgentNote(deal.notes) ? 'is-urgent' : ''}`}>
                            {deal.notes}
                          </div>
                        )}
                      </div>
                    )
                  })}

                  {list.length === 0 && <div className="sp-empty-col">No leads</div>}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Add / Edit Lead Modal */}
      {showModal && (
        <div className="sp-modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="sp-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="sp-modal-head">
              <h3>{editingDeal ? 'Edit lead' : 'Add new lead'}</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280' }}
              >
                <X size={18} />
              </button>
            </div>

            <form className="sp-modal-form" onSubmit={handleSave}>
              <div className="sp-field-grid">
                <div className="sp-field">
                  <label>Business / Company *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Sharma Sweets, Noida"
                    value={form.companyName}
                    onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                  />
                </div>
                <div className="sp-field">
                  <label>Contact Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rohit Sharma"
                    value={form.leadName}
                    onChange={(e) => setForm((f) => ({ ...f, leadName: e.target.value }))}
                  />
                </div>
              </div>

              <div className="sp-field-grid">
                <div className="sp-field">
                  <label>Service</label>
                  <select
                    value={form.serviceInterest}
                    onChange={(e) => setForm((f) => ({ ...f, serviceInterest: e.target.value }))}
                  >
                    {SERVICES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div className="sp-field">
                  <label>Source</label>
                  <select
                    value={form.source}
                    onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
                  >
                    {SOURCES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="sp-field-grid">
                <div className="sp-field">
                  <label>Monthly Value (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.monthlyValue}
                    onChange={(e) => setForm((f) => ({ ...f, monthlyValue: e.target.value }))}
                  />
                </div>
                <div className="sp-field">
                  <label>Stage</label>
                  <select
                    value={form.stage}
                    onChange={(e) => setForm((f) => ({ ...f, stage: e.target.value }))}
                  >
                    {STAGES.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="sp-field-grid">
                <div className="sp-field">
                  <label>Assignee</label>
                  <select
                    value={form.ownerId}
                    onChange={(e) => setForm((f) => ({ ...f, ownerId: e.target.value }))}
                  >
                    <option value="">Auto-assign by category</option>
                    {owners.map((o) => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                  </select>
                </div>
                <div className="sp-field">
                  <label>Phone</label>
                  <input
                    type="text"
                    placeholder="+91 98..."
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  />
                </div>
              </div>

              <div className="sp-field">
                <label>Next step / Note</label>
                <input
                  type="text"
                  placeholder="e.g. Call within 5 min / Meeting Tue 15, 4 PM"
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                />
              </div>

              <div className="sp-modal-actions">
                {editingDeal ? (
                  <button
                    type="button"
                    className="sp-btn-secondary"
                    style={{ color: '#dc2626', borderColor: '#fecaca', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    onClick={handleDelete}
                  >
                    <Trash2 size={14} />
                    <span>Delete</span>
                  </button>
                ) : (
                  <span />
                )}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="sp-btn-secondary" onClick={() => setShowModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="sp-btn-primary">
                    {editingDeal ? 'Save changes' : 'Add lead'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
