import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, X } from 'lucide-react'
import { authFetch } from '../utils/api'
import './sales-pipeline.css'

const STAGES = [
  { id: 'new', label: 'New', dot: '#9ca3af' },
  { id: 'contacted', label: 'Contacted', dot: '#3b82f6' },
  { id: 'meeting_set', label: 'Meeting set', dot: '#8b5cf6' },
  { id: 'proposal', label: 'Proposal sent', dot: '#f97316' },
  { id: 'negotiation', label: 'Negotiation', dot: '#ec4899' },
  { id: 'won', label: 'Won', dot: '#16a34a' },
]

function normalizeStage(stage) {
  const s = String(stage || 'new').toLowerCase().trim()
  if (s === 'meeting' || s === 'meeting_set' || s === 'meeting scheduled') return 'meeting_set'
  if (s === 'proposal' || s === 'proposal_sent' || s === 'proposal sent') return 'proposal'
  if (s === 'contacted') return 'contacted'
  if (s === 'negotiation') return 'negotiation'
  if (s === 'won' || s === 'closed_won') return 'won'
  return 'new'
}

function serviceTagClass(service) {
  const s = String(service || '').toLowerCase()
  if (s.includes('web')) return 'website'
  if (s.includes('video') || s.includes('reel') || s.includes('shoot')) return 'video'
  if (s.includes('lead') || s.includes('ad') || s.includes('perf')) return 'leadgen'
  return 'smm'
}

function getInitials(name) {
  if (!name) return 'UN'
  const parts = String(name).trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return parts[0].slice(0, 2).toUpperCase()
}

function formatCompactINR(val) {
  const n = Number(val) || 0
  if (n >= 1000) {
    const k = n / 1000
    return `₹${Number.isInteger(k) ? k : k.toFixed(1)}k`
  }
  return `₹${n.toLocaleString('en-IN')}`
}

function formatINR(val) {
  return `₹${(Number(val) || 0).toLocaleString('en-IN')}`
}

export default function SalesPipeline({ collapsed }) {
  const navigate = useNavigate()
  const [deals, setDeals] = useState([])
  const [loading, setLoading] = useState(true)
  const [ownerFilter, setOwnerFilter] = useState('all')
  const [draggingId, setDraggingId] = useState(null)
  const [overStage, setOverStage] = useState(null)
  const [showModal, setShowModal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    leadName: '',
    companyName: '',
    phone: '',
    source: 'Meta form',
    serviceInterest: 'SMM',
    monthlyValue: 25000,
    oneTimeValue: 0,
  })

  async function loadDeals() {
    setLoading(true)
    try {
      const res = await authFetch('/api/sales/deals')
      if (res.ok) {
        const data = await res.json()
        const list = Array.isArray(data?.deals) ? data.deals : []
        setDeals(list.filter(d => String(d.stage || '').toLowerCase() !== 'lost'))
      }
    } catch (err) {
      console.error('SalesPipeline load error:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDeals()
  }, [])

  // Owner pills computed from REAL deals
  const ownerCounts = useMemo(() => {
    const map = new Map()
    deals.forEach(d => {
      const owner = d.owner_name || d.ownerName || 'Unassigned'
      map.set(owner, (map.get(owner) || 0) + 1)
    })
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1])
  }, [deals])

  const filteredDeals = useMemo(() => {
    if (ownerFilter === 'all') return deals
    return deals.filter(d => (d.owner_name || d.ownerName || 'Unassigned') === ownerFilter)
  }, [deals, ownerFilter])

  // Real KPI stats computed from deals
  const kpis = useMemo(() => {
    const sourceSet = new Set(deals.map(d => d.source).filter(Boolean))
    const meetings = deals.filter(d => normalizeStage(d.stage) === 'meeting_set').length
    const conversion = deals.filter(d => ['proposal', 'negotiation'].includes(normalizeStage(d.stage))).length
    const wonList = deals.filter(d => normalizeStage(d.stage) === 'won')
    const wonValue = wonList.reduce((acc, d) => acc + (Number(d.monthly_value) || 0), 0)
    const openValue = deals
      .filter(d => normalizeStage(d.stage) !== 'won')
      .reduce((acc, d) => acc + (Number(d.monthly_value) || 0), 0)

    return {
      totalDeals: deals.length,
      sourcesCount: sourceSet.size,
      meetings,
      conversion,
      wonCount: wonList.length,
      wonValue,
      openValue,
    }
  }, [deals])

  async function handleMove(dealId, nextStage) {
    const target = deals.find(d => String(d.id || d._id) === String(dealId))
    if (!target || normalizeStage(target.stage) === nextStage) return

    // Optimistic UI update
    setDeals(prev =>
      prev.map(d => (String(d.id || d._id) === String(dealId) ? { ...d, stage: nextStage } : d))
    )

    try {
      const res = await authFetch(`/api/sales/deals/${dealId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: nextStage, markCalled: nextStage !== 'new' }),
      })
      if (!res.ok) await loadDeals()
    } catch {
      await loadDeals()
    }
  }

  async function handleCreate(e) {
    e.preventDefault()
    if (!form.leadName.trim()) return
    setSaving(true)
    try {
      const res = await authFetch('/api/sales/deals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          monthlyValue: Number(form.monthlyValue) || 0,
          oneTimeValue: Number(form.oneTimeValue) || 0,
        }),
      })
      if (res.ok) {
        setShowModal(false)
        setForm({
          leadName: '',
          companyName: '',
          phone: '',
          source: 'Meta form',
          serviceInterest: 'SMM',
          monthlyValue: 25000,
          oneTimeValue: 0,
        })
        await loadDeals()
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={`sp-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* Header */}
      <header className="sp-header">
        <div className="sp-header-left">
          <h1>Sales pipeline</h1>
          <p>Ace&apos;s own leads, separate from client CRMs · drag cards to change stage</p>
        </div>

        <div className="sp-header-right">
          <button
            type="button"
            className="sp-btn-outline"
            onClick={() => navigate('/ace/sales-leads-team')}
          >
            Leads inbox &amp; team
          </button>
          <button
            type="button"
            className="sp-btn-primary"
            onClick={() => setShowModal(true)}
          >
            <Plus size={15} strokeWidth={2.5} />
            <span>Add lead</span>
          </button>
        </div>
      </header>

      {/* 5 KPI Summary Cards */}
      <section className="sp-kpi-row">
        <div className="sp-kpi-card">
          <span className="sp-kpi-label">New leads</span>
          <span className="sp-kpi-num">{kpis.totalDeals}</span>
          <span className="sp-kpi-sub">
            {kpis.sourcesCount > 0 ? `from ${kpis.sourcesCount} source${kpis.sourcesCount === 1 ? '' : 's'}` : 'active pipeline'}
          </span>
        </div>

        <div className="sp-kpi-card">
          <span className="sp-kpi-label">Meetings scheduled</span>
          <span className="sp-kpi-num">{kpis.meetings}</span>
          <span className="sp-kpi-sub">in pipeline now</span>
        </div>

        <div className="sp-kpi-card peach">
          <span className="sp-kpi-label">Conversion stage</span>
          <span className="sp-kpi-num">{kpis.conversion}</span>
          <span className="sp-kpi-sub">proposal + negotiation</span>
        </div>

        <div className="sp-kpi-card mint">
          <span className="sp-kpi-label">Won</span>
          <span className="sp-kpi-num">{kpis.wonCount}</span>
          <span className="sp-kpi-sub">{formatINR(kpis.wonValue)}/mo added</span>
        </div>

        <div className="sp-kpi-card">
          <span className="sp-kpi-label">Open pipeline value</span>
          <span className="sp-kpi-num">{formatINR(kpis.openValue)}</span>
          <span className="sp-kpi-sub">per month</span>
        </div>
      </section>

      {/* Owner Filter Pills */}
      <div className="sp-filter-row">
        <div className="sp-owner-pills">
          <button
            type="button"
            className={`sp-owner-pill ${ownerFilter === 'all' ? 'active' : ''}`}
            onClick={() => setOwnerFilter('all')}
          >
            All {deals.length}
          </button>
          {ownerCounts.map(([owner, count]) => (
            <button
              key={owner}
              type="button"
              className={`sp-owner-pill ${ownerFilter === owner ? 'active' : ''}`}
              onClick={() => setOwnerFilter(owner)}
            >
              {owner} · {count}
            </button>
          ))}
        </div>
        <div className="sp-tip">Tip: drag a card to the next stage</div>
      </div>

      {/* Kanban Board */}
      {loading ? (
        <div className="sp-kpi-card" style={{ padding: 48, textAlign: 'center', color: '#6b7280' }}>
          Loading real sales pipeline...
        </div>
      ) : (
        <section className="sp-board">
          {STAGES.map(stage => {
            const list = filteredDeals.filter(d => normalizeStage(d.stage) === stage.id)
            const sum = list.reduce((acc, d) => acc + (Number(d.monthly_value) || 0), 0)
            const isOver = overStage === stage.id
            return (
              <div
                key={stage.id}
                className={`sp-col ${isOver ? 'is-over' : ''}`}
                onDragOver={e => {
                  e.preventDefault()
                  setOverStage(stage.id)
                }}
                onDragLeave={() => setOverStage(prev => (prev === stage.id ? null : prev))}
                onDrop={e => {
                  e.preventDefault()
                  setOverStage(null)
                  const droppedId = e.dataTransfer.getData('text/plain') || draggingId
                  if (droppedId) handleMove(droppedId, stage.id)
                  setDraggingId(null)
                }}
              >
                <div className="sp-col-head">
                  <div className="sp-col-title-row">
                    <span className="sp-col-name">
                      <span className="sp-col-dot" style={{ background: stage.dot }} />
                      <span>{stage.label}</span>
                    </span>
                    <span className="sp-col-count">{list.length}</span>
                  </div>
                  <div className="sp-col-sum">{formatINR(sum)}/mo</div>
                </div>

                {list.map(deal => {
                  const dealId = deal.id || deal._id
                  const title = deal.company_name || deal.lead_name || 'Untitled Lead'
                  const service = deal.service_interest || 'SMM'
                  const source = deal.source || ''
                  const owner = deal.owner_name || deal.ownerName || 'Unassigned'
                  const footText = deal.next_action || deal.notes || deal.phone || ''
                  return (
                    <article
                      key={dealId}
                      draggable
                      className={`sp-card ${String(draggingId) === String(dealId) ? 'is-dragging' : ''}`}
                      onDragStart={e => {
                        setDraggingId(dealId)
                        e.dataTransfer.setData('text/plain', String(dealId))
                      }}
                      onDragEnd={() => {
                        setDraggingId(null)
                        setOverStage(null)
                      }}
                    >
                      <div className="sp-card-title">{title}</div>
                      <div className="sp-tags">
                        <span className={`sp-tag ${serviceTagClass(service)}`}>{service}</span>
                        {source && <span className="sp-tag source">{source}</span>}
                      </div>
                      <div className="sp-card-owner-row">
                        <span className="sp-owner">
                          <span className="sp-owner-avatar">{getInitials(owner)}</span>
                          <span>{owner}</span>
                        </span>
                        <span className="sp-value">{formatCompactINR(deal.monthly_value)}</span>
                      </div>
                      {footText && (
                        <div className={`sp-card-foot ${stage.id === 'new' && !deal.called_at ? 'urgent' : ''}`}>
                          {footText}
                        </div>
                      )}
                    </article>
                  )
                })}

                {list.length === 0 && <div className="sp-empty">Drop lead here</div>}
              </div>
            )
          })}
        </section>
      )}

      {/* Add Lead Modal */}
      {showModal && (
        <div className="sp-modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="sp-modal-card" onClick={e => e.stopPropagation()}>
            <div className="sp-modal-head">
              <h3>New Sales Lead</h3>
              <button type="button" className="sp-modal-close" onClick={() => setShowModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form className="sp-modal-form" onSubmit={handleCreate}>
              <input
                type="text"
                required
                className="sp-input"
                placeholder="Lead / Contact Name *"
                value={form.leadName}
                onChange={e => setForm(f => ({ ...f, leadName: e.target.value }))}
              />
              <input
                type="text"
                className="sp-input"
                placeholder="Company / Brand Name"
                value={form.companyName}
                onChange={e => setForm(f => ({ ...f, companyName: e.target.value }))}
              />
              <input
                type="text"
                className="sp-input"
                placeholder="Phone Number"
                value={form.phone}
                onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
              />
              <div className="sp-modal-grid">
                <input
                  type="number"
                  className="sp-input"
                  placeholder="Monthly Value (₹)"
                  value={form.monthlyValue}
                  onChange={e => setForm(f => ({ ...f, monthlyValue: e.target.value }))}
                />
                <input
                  type="number"
                  className="sp-input"
                  placeholder="One-Time Value (₹)"
                  value={form.oneTimeValue}
                  onChange={e => setForm(f => ({ ...f, oneTimeValue: e.target.value }))}
                />
              </div>
              <div className="sp-modal-grid">
                <input
                  type="text"
                  className="sp-input"
                  placeholder="Service (SMM, Website, Video)"
                  value={form.serviceInterest}
                  onChange={e => setForm(f => ({ ...f, serviceInterest: e.target.value }))}
                />
                <input
                  type="text"
                  className="sp-input"
                  placeholder="Source (Meta form, Website)"
                  value={form.source}
                  onChange={e => setForm(f => ({ ...f, source: e.target.value }))}
                />
              </div>
              <div className="sp-modal-actions">
                <button type="button" className="sp-btn-outline" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="sp-btn-primary" disabled={saving}>
                  {saving ? 'Adding...' : 'Create Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
