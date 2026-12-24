import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Plus, Trash2, X } from 'lucide-react'
import { authFetch } from '../utils/api'
import './sales-leads-team.css'

const SPECIALTIES = [
  'SMM',
  'Lead gen',
  'Website & e-commerce',
  'Video, shoots & UGC',
  'International & Enterprise',
]

const DEFAULT_SALES_TEAM = [
  { id: 'rep-harshita', full_name: 'Harshita', designation: 'SMM · calling lead', role: 'sales' },
  { id: 'rep-ojash', full_name: 'Ojash Sharma', designation: 'Website & e-commerce', role: 'sales' },
  { id: 'rep-riya', full_name: 'Riya', designation: 'SMM · manufacturers', role: 'sales' },
  { id: 'rep-karan', full_name: 'Karan', designation: 'Lead gen · real estate, clinics', role: 'sales' },
  { id: 'rep-dhruv', full_name: 'Dhruv', designation: 'Video, shoots & UGC', role: 'sales' },
]

function getInitials(name) {
  const clean = String(name || 'U').trim()
  const parts = clean.split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

function formatTimeAgo(dateStr) {
  if (!dateStr) return 'Recently'
  const diffMs = Date.now() - new Date(dateStr).getTime()
  const mins = Math.max(1, Math.floor(diffMs / 60000))
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  return `${days}d ago`
}

function interestClass(service) {
  const s = String(service || '').toLowerCase()
  if (s.includes('lead')) return 'slt-interest-pill int-lead'
  if (s.includes('web')) return 'slt-interest-pill int-web'
  if (s.includes('video') || s.includes('shoot') || s.includes('ugc')) return 'slt-interest-pill int-video'
  return 'slt-interest-pill'
}

function statusMeta(lead) {
  if (lead.stage === 'won') return { text: 'Won', cls: 'st-won' }
  if (lead.stage === 'meeting_set') return { text: 'Meeting set', cls: 'st-meeting' }
  if (lead.stage === 'proposal') return { text: 'Proposal sent', cls: 'st-contacted' }
  if (lead.stage === 'negotiation') return { text: 'Negotiation', cls: 'st-contacted' }
  if (lead.stage === 'contacted') return { text: 'Contacted', cls: 'st-contacted' }
  if (lead.stage === 'new' && !lead.sla_called_at && lead.sla_due_at) {
    const minsLeft = Math.ceil((new Date(lead.sla_due_at).getTime() - Date.now()) / 60000)
    if (minsLeft > 0) return { text: `Call due in ${minsLeft} min`, cls: 'st-urgent' }
    return { text: 'SLA overdue', cls: 'st-urgent' }
  }
  return { text: 'New lead', cls: '' }
}

export default function SalesLeadsTeam({ collapsed }) {
  const navigate = useNavigate()
  const [team, setTeam] = useState([])
  const [leads, setLeads] = useState([])
  const [sources, setSources] = useState({ meta: 0, website: 0, whatsapp: 0, googleAds: 0, sheet: 0 })
  const [rules, setRules] = useState([])
  const [loading, setLoading] = useState(true)

  const [repName, setRepName] = useState('')
  const [repSpecialty, setRepSpecialty] = useState('SMM')
  const [addingRep, setAddingRep] = useState(false)
  const [repFeedback, setRepFeedback] = useState('')

  const [showRuleModal, setShowRuleModal] = useState(false)
  const [ruleCondition, setRuleCondition] = useState('Interest = SMM')
  const [ruleMatch, setRuleMatch] = useState('smm')
  const [ruleAssigneeId, setRuleAssigneeId] = useState('')
  const [ruleAssigneeText, setRuleAssigneeText] = useState('')

  async function loadData() {
    setLoading(true)
    try {
      const [sumRes, dealsRes] = await Promise.all([
        authFetch('/api/sales/team-summary'),
        authFetch('/api/sales/deals'),
      ])

      let leadList = []
      let rawTeam = []
      let loadedSources = { meta: 0, website: 0, whatsapp: 0, googleAds: 0, sheet: 0 }
      let loadedRules = []

      if (sumRes.ok) {
        const d = await sumRes.json()
        rawTeam = Array.isArray(d.team) ? d.team : []
        leadList = Array.isArray(d.leads) ? d.leads : []
        if (d.sources) loadedSources = d.sources
        if (Array.isArray(d.rules)) loadedRules = d.rules
      }

      if (leadList.length === 0 && dealsRes.ok) {
        const dd = await dealsRes.json()
        if (Array.isArray(dd.deals)) {
          leadList = dd.deals
          loadedSources = {
            meta: leadList.filter((x) => /meta|facebook|fb/i.test(x.source || '')).length,
            website: leadList.filter((x) => /website|web/i.test(x.source || '')).length,
            whatsapp: leadList.filter((x) => /whatsapp|instagram|dm/i.test(x.source || '')).length,
            googleAds: leadList.filter((x) => /google\s*ads|adwords/i.test(x.source || '')).length,
            sheet: leadList.filter((x) => /sheet/i.test(x.source || '')).length,
          }
        }
      }

      const salesOnlyTeam = rawTeam.filter(
        (m) =>
          String(m.role || '').toLowerCase() === 'sales' ||
          String(m.department || '').toLowerCase().includes('sales')
      )

      const finalTeam = (salesOnlyTeam.length > 0 ? salesOnlyTeam : DEFAULT_SALES_TEAM).map((rep) => {
        if (salesOnlyTeam.length > 0) return rep
        const repName = String(rep.full_name || rep.name || '').toLowerCase()
        const myDeals = leadList.filter((l) => String(l.owner_name || '').toLowerCase().includes(repName))
        return {
          ...rep,
          totalLeads: myDeals.length,
          meetsCount: myDeals.filter((l) => l.stage === 'meeting_set').length,
          wonCount: myDeals.filter((l) => l.stage === 'won').length,
        }
      })

      setTeam(finalTeam)
      setLeads(leadList)
      setSources(loadedSources)
      setRules(loadedRules)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  async function handleAddSalesperson(e) {
    e.preventDefault()
    if (!repName.trim() || addingRep) return
    setAddingRep(true)
    setRepFeedback('')
    try {
      const res = await authFetch('/api/sales/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: repName.trim(), specialty: repSpecialty }),
      })
      if (res.ok) {
        setRepName('')
        setRepFeedback('Salesperson added')
        await loadData()
      } else {
        const err = await res.json().catch(() => ({}))
        setRepFeedback(err.message || 'Failed to add salesperson')
      }
    } finally {
      setAddingRep(false)
    }
  }

  async function handleCreateRule(e) {
    e.preventDefault()
    if (!ruleCondition.trim()) return
    const res = await authFetch('/api/sales/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conditionText: ruleCondition.trim(),
        serviceMatch: ruleMatch.trim(),
        assigneeId: ruleAssigneeId ? Number(ruleAssigneeId) : null,
        assigneeText: ruleAssigneeText.trim(),
      }),
    })
    if (res.ok) {
      setShowRuleModal(false)
      setRuleAssigneeText('')
      loadData()
    }
  }

  async function handleDeleteRule(id) {
    const res = await authFetch(`/api/sales/rules/${id}`, { method: 'DELETE' })
    if (res.ok) loadData()
  }

  return (
    <div className={`slt-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* Header */}
      <header className="slt-header">
        <div>
          <h1 className="slt-title">Sales leads &amp; team</h1>
          <p className="slt-subtitle">
            Leads from every source in one place · auto-assigned to the right salesperson by service
          </p>
        </div>

        <button
          type="button"
          className="slt-btn-primary"
          onClick={() => navigate('/ace/sales-pipeline')}
        >
          <span>Open pipeline</span>
          <ArrowRight size={15} />
        </button>
      </header>

      {/* Ace Sales Flow Banner */}
      <section className="slt-flow-banner">
        <div className="slt-flow-head">
          <strong>Ace sales leads</strong>
          <span>Ace&apos;s own CRM, separate from client CRMs</span>
        </div>
        <div className="slt-flow-steps">
          <span className="slt-flow-pill">Meta forms · website · Google · WhatsApp · Sheet</span>
          <span className="slt-flow-arrow">›</span>
          <span className="slt-flow-pill">Auto-assigned by service</span>
          <span className="slt-flow-arrow">›</span>
          <span className="slt-flow-pill">Auto WhatsApp within 1 min, call within 5 min</span>
          <span className="slt-flow-arrow">›</span>
          <span className="slt-flow-pill is-won">Won → onboarding handed to Operations</span>
        </div>
      </section>

      {/* 5 Source Cards */}
      <section className="slt-sources-grid">
        <div className="slt-source-card">
          <span className="slt-source-label">Meta lead forms</span>
          <span className="slt-source-value">{sources.meta || 0}</span>
          <span className="slt-source-status">
            <span className="slt-live-dot" />
            <span>Live</span>
          </span>
        </div>

        <div className="slt-source-card">
          <span className="slt-source-label">Website forms</span>
          <span className="slt-source-value">{sources.website || 0}</span>
          <span className="slt-source-status">
            <span className="slt-live-dot" />
            <span>Live</span>
          </span>
        </div>

        <div className="slt-source-card">
          <span className="slt-source-label">WhatsApp</span>
          <span className="slt-source-value">{sources.whatsapp || 0}</span>
          <span className="slt-source-status">
            <span className="slt-live-dot" />
            <span>Live · AI filters non-clients</span>
          </span>
        </div>

        <div className="slt-source-card">
          <span className="slt-source-label">Google Ads forms</span>
          <span className="slt-source-value">{sources.googleAds || 0}</span>
          <span className="slt-source-status">
            <span className="slt-live-dot" />
            <span>Live</span>
          </span>
        </div>

        <div className="slt-source-card">
          <span className="slt-source-label">Google Sheet</span>
          <span className="slt-source-value">{sources.sheet || 0}</span>
          <span className="slt-source-status">
            <span className="slt-live-dot" />
            <span>2-way sync · 5 min</span>
          </span>
        </div>
      </section>

      {/* Main 2-Column Layout */}
      <div className="slt-main-grid">
        {/* Left Column: Latest Leads + Auto-routing rules */}
        <div className="slt-left-col">
          <section className="slt-card">
            <div className="slt-card-head">
              <h2>Latest leads — auto-assigned</h2>
              <span className="slt-head-hint">First WhatsApp reply within 1 min · call within 5 min</span>
            </div>

            <div className="slt-table-wrap">
              <table className="slt-table">
                <thead>
                  <tr>
                    <th>Lead</th>
                    <th>Source</th>
                    <th>Interest</th>
                    <th>Assigned to · why</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: 28, color: '#6b7280' }}>
                        Loading leads...
                      </td>
                    </tr>
                  ) : leads.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: 28, color: '#6b7280' }}>
                        No leads in pipeline yet.
                      </td>
                    </tr>
                  ) : (
                    leads.map((lead) => {
                      const st = statusMeta(lead)
                      return (
                        <tr key={lead.id}>
                          <td>
                            <div className="slt-lead-name">{lead.company_name || lead.lead_name}</div>
                            <div className="slt-lead-time">{formatTimeAgo(lead.created_at)}</div>
                          </td>
                          <td>{lead.source || 'Direct'}</td>
                          <td>
                            <span className={interestClass(lead.service_interest)}>
                              {lead.service_interest || 'SMM'}
                            </span>
                          </td>
                          <td>
                            <div className="slt-assignee-name">{lead.owner_name || 'Unassigned'}</div>
                            <div className="slt-assignee-why">{lead.routing_reason}</div>
                          </td>
                          <td>
                            <span className={`slt-status-text ${st.cls}`}>{st.text}</span>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="slt-card">
            <div className="slt-card-head">
              <h2>Auto-routing rules</h2>
              <button
                type="button"
                className="slt-btn-outline"
                onClick={() => setShowRuleModal(true)}
              >
                <Plus size={14} />
                <span>Add rule</span>
              </button>
            </div>

            <div className="slt-rules-list">
              {rules.map((r) => (
                <div key={r.id} className="slt-rule-row">
                  <div className="slt-rule-main">
                    <span className="slt-if-badge">If</span>
                    <strong>{r.condition_text}</strong>
                    <span style={{ color: '#6b7280' }}>→</span>
                    <span>{r.assignee_name || r.assignee_text}</span>
                  </div>
                  <button
                    type="button"
                    className="slt-rule-del"
                    title="Delete rule"
                    onClick={() => handleDeleteRule(r.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              {rules.length === 0 && (
                <div style={{ padding: '12px 4px', color: '#6b7280', fontSize: 13 }}>
                  No custom routing rules configured.
                </div>
              )}
            </div>

            <div className="slt-rules-note">
              No matching rule → assigned to whoever has the fewest open leads. Salesperson absent → next
              available person. No call within 5 minutes → the lead moves to the next person and the manager is
              alerted.
            </div>
          </section>
        </div>

        {/* Right Column: Sales Team + Add Salesperson */}
        <aside className="slt-card">
          <div className="slt-card-head">
            <h2>Sales team · {team.length}</h2>
            <span className="slt-head-hint">This month</span>
          </div>

          <div className="slt-team-list">
            {team.map((rep) => {
              const repLabel = rep.full_name || rep.name || 'Salesperson'
              return (
                <div key={rep.id} className="slt-team-row">
                  <div className="slt-team-left">
                    <span className="slt-team-avatar">{getInitials(repLabel)}</span>
                    <div style={{ minWidth: 0 }}>
                      <div className="slt-team-name">{repLabel}</div>
                      <div className="slt-team-role">
                        {rep.designation || rep.department || rep.role}
                      </div>
                    </div>
                  </div>

                  <div className="slt-team-metrics">
                    <div className="slt-metric-col">
                      <strong>{rep.totalLeads || 0}</strong>
                      <span>leads</span>
                    </div>
                    <div className="slt-metric-col">
                      <strong>{rep.meetsCount || 0}</strong>
                      <span>meets</span>
                    </div>
                    <div className="slt-metric-col is-won">
                      <strong>{rep.wonCount || 0}</strong>
                      <span>won</span>
                    </div>
                  </div>
                </div>
              )
            })}
            {!loading && team.length === 0 && (
              <div style={{ padding: '18px 0', color: '#6b7280', fontSize: 13.5 }}>
                No sales team members yet.
              </div>
            )}
          </div>

          <div className="slt-add-rep-box">
            <div className="slt-add-rep-title">Add salesperson</div>
            <form className="slt-add-rep-form" onSubmit={handleAddSalesperson}>
              <input
                type="text"
                className="slt-input"
                placeholder="Name"
                value={repName}
                onChange={(e) => setRepName(e.target.value)}
                required
              />
              <div className="slt-add-rep-row">
                <select
                  className="slt-select"
                  value={repSpecialty}
                  onChange={(e) => setRepSpecialty(e.target.value)}
                >
                  {SPECIALTIES.map((sp) => (
                    <option key={sp} value={sp}>{sp}</option>
                  ))}
                </select>
                <button type="submit" className="slt-btn-dark" disabled={addingRep}>
                  {addingRep ? 'Adding...' : '+ Add'}
                </button>
              </div>
              {repFeedback && (
                <div style={{ fontSize: 12.5, color: '#059669', fontWeight: 600 }}>{repFeedback}</div>
              )}
            </form>
            <p className="slt-add-rep-hint">
              New team members automatically receive a login, WhatsApp alerts and a place in the routing rules.
            </p>
          </div>
        </aside>
      </div>

      {/* Add Routing Rule Modal */}
      {showRuleModal && (
        <div className="slt-modal-backdrop" onClick={() => setShowRuleModal(false)}>
          <div className="slt-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="slt-modal-head">
              <h3>Add auto-routing rule</h3>
              <button
                type="button"
                onClick={() => setShowRuleModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateRule} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 5 }}>
                  Condition *
                </label>
                <input
                  type="text"
                  className="slt-input"
                  placeholder="e.g. Interest = SMM (₹15k plan)"
                  value={ruleCondition}
                  onChange={(e) => setRuleCondition(e.target.value)}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 5 }}>
                  Service keyword match
                </label>
                <input
                  type="text"
                  className="slt-input"
                  placeholder="e.g. smm, website, lead, video"
                  value={ruleMatch}
                  onChange={(e) => setRuleMatch(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 5 }}>
                  Assign to salesperson
                </label>
                <select
                  className="slt-select"
                  value={ruleAssigneeId}
                  onChange={(e) => setRuleAssigneeId(e.target.value)}
                >
                  <option value="">Round robin / custom note</option>
                  {team.map((t) => (
                    <option key={t.id} value={t.id}>{t.full_name || t.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 5 }}>
                  Routing note (optional)
                </label>
                <input
                  type="text"
                  className="slt-input"
                  placeholder="e.g. Website dept CC"
                  value={ruleAssigneeText}
                  onChange={(e) => setRuleAssigneeText(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button type="button" className="slt-btn-outline" onClick={() => setShowRuleModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="slt-btn-primary">
                  Save rule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
