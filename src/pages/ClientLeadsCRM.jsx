import React, { useEffect, useMemo, useState } from 'react'
import { authFetch } from '../utils/api'
import './client-leads-crm.css'

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'not_marked', label: 'Not marked' },
  { id: 'good', label: 'Good' },
  { id: 'bad', label: 'Bad' },
  { id: 'not_picked', label: 'Not picked' },
  { id: 'converted', label: 'Converted' },
]

const QUALITY_ACTIONS = [
  { id: 'good', label: 'Good' },
  { id: 'bad', label: 'Bad' },
  { id: 'not_picked', label: 'Not picked' },
  { id: 'converted', label: 'Converted' },
]

function normalizeQuality(q) {
  const s = String(q || '').toLowerCase()
  if (['good', 'bad', 'not_picked', 'converted'].includes(s)) return s
  return 'not_marked'
}

function formatReceived(val) {
  if (!val) return '—'
  const d = new Date(val)
  if (Number.isNaN(d.getTime())) return String(val)
  const mins = Math.floor((Date.now() - d.getTime()) / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days === 1) return 'Yesterday'
  return `${days} days ago`
}

export default function ClientLeadsCRM({ collapsed }) {
  const [clients, setClients] = useState([])
  const [selectedClientId, setSelectedClientId] = useState('')
  const [filter, setFilter] = useState('all')
  const [leads, setLeads] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadClients() {
      try {
        const res = await authFetch('/api/clients')
        if (res.ok) {
          const data = await res.json()
          const list = Array.isArray(data) ? data : data?.clients || []
          setClients(list)
        }
      } catch {
        // ignore
      }
    }
    loadClients()
  }, [])

  async function loadLeads() {
    setLoading(true)
    try {
      const q = selectedClientId ? `?clientId=${selectedClientId}` : ''
      const res = await authFetch(`/api/leads${q}`)
      if (res.ok) {
        const data = await res.json()
        const apiList = Array.isArray(data?.leads) ? data.leads : []
        setLeads(
          apiList.map(l => ({
            id: l.id || l._id,
            name: l.lead_name || l.leadName || 'Lead',
            phone: l.phone || '—',
            campaign: l.campaign_name || l.campaignName || 'General campaign',
            source: l.source || 'meta_form',
            received: formatReceived(l.created_at || l.received_at),
            quality: normalizeQuality(l.quality),
          }))
        )
      } else {
        setLeads([])
      }
    } catch {
      setLeads([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadLeads()
  }, [selectedClientId])

  const stats = useMemo(() => ({
    total: leads.length,
    good: leads.filter(l => l.quality === 'good').length,
    bad: leads.filter(l => l.quality === 'bad').length,
    not_picked: leads.filter(l => l.quality === 'not_picked').length,
    converted: leads.filter(l => l.quality === 'converted').length,
    not_marked: leads.filter(l => l.quality === 'not_marked').length,
  }), [leads])

  // Real campaign quality % computed strictly from fetched leads
  const campaignQuality = useMemo(() => {
    const map = new Map()
    leads.forEach(l => {
      if (!map.has(l.campaign)) map.set(l.campaign, { total: 0, good: 0 })
      const entry = map.get(l.campaign)
      entry.total += 1
      if (l.quality === 'good' || l.quality === 'converted') entry.good += 1
    })
    return Array.from(map.entries())
      .map(([name, v]) => {
        const pct = v.total ? Math.round((v.good / v.total) * 100) : 0
        return {
          name,
          pct,
          color: pct >= 50 ? 'green' : pct >= 30 ? 'blue' : 'red',
          low: pct < 25,
        }
      })
      .sort((a, b) => b.pct - a.pct)
  }, [leads])

  const visibleLeads = useMemo(
    () => (filter === 'all' ? leads : leads.filter(l => l.quality === filter)),
    [leads, filter]
  )

  async function handleMark(leadId, nextQuality) {
    setLeads(prev => prev.map(l => (l.id === leadId ? { ...l, quality: nextQuality } : l)))
    const res = await authFetch(`/api/leads/${leadId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quality: nextQuality }),
    })
    if (!res.ok) loadLeads()
  }

  function handleExportCSV() {
    const headers = ['Lead', 'Phone', 'Campaign', 'Source', 'Received', 'Quality']
    const rows = visibleLeads.map(l => [`"${l.name}"`, `"${l.phone}"`, `"${l.campaign}"`, `"${l.source}"`, `"${l.received}"`, `"${l.quality}"`])
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'client-leads.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const lowCamp = campaignQuality.find(c => c.low)

  return (
    <div className={`lc-page ${collapsed ? 'collapsed-main' : ''}`}>
      <header className="lc-header">
        <div className="lc-header-left">
          <h1>Leads CRM</h1>
          <p>Meta Lead Ads, Google lead forms and website forms — live MySQL sync</p>
        </div>
        <div className="lc-header-right">
          <div className="lc-client-select-wrap">
            <label htmlFor="lc-client-select">Client</label>
            <select
              id="lc-client-select"
              className="lc-select"
              value={selectedClientId}
              onChange={e => setSelectedClientId(e.target.value)}
            >
              <option value="">All Clients</option>
              {clients.map(c => (
                <option key={c.id || c._id} value={c.id || c._id}>{c.name}</option>
              ))}
            </select>
          </div>
          <button type="button" className="lc-export-btn" onClick={handleExportCSV}>Export CSV</button>
        </div>
      </header>

      <section className="lc-kpi-row">
        <div className="lc-kpi-card"><span className="lc-kpi-label">Total leads</span><span className="lc-kpi-num">{stats.total}</span></div>
        <div className="lc-kpi-card good"><span className="lc-kpi-label">Good</span><span className="lc-kpi-num">{stats.good}</span></div>
        <div className="lc-kpi-card bad"><span className="lc-kpi-label">Bad</span><span className="lc-kpi-num">{stats.bad}</span></div>
        <div className="lc-kpi-card not_picked"><span className="lc-kpi-label">Not picked</span><span className="lc-kpi-num">{stats.not_picked}</span></div>
        <div className="lc-kpi-card converted"><span className="lc-kpi-label">Converted</span><span className="lc-kpi-num">{stats.converted}</span></div>
        <div className="lc-kpi-card not_marked"><span className="lc-kpi-label">Not marked yet</span><span className="lc-kpi-num">{stats.not_marked}</span></div>
      </section>

      <div className="lc-layout">
        <section className="lc-table-card">
          <div className="lc-filters-head">
            <div className="lc-filters" role="tablist" aria-label="Filter leads">
              {FILTER_TABS.map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  className={`lc-filter-pill ${filter === tab.id ? 'active' : ''}`}
                  onClick={() => setFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="lc-filters-note">Live client leads · changes save directly to MySQL</div>
          </div>

          <div className="lc-table-wrap">
            {loading ? (
              <div className="lc-empty">Loading real leads...</div>
            ) : visibleLeads.length > 0 ? (
              <table className="lc-table">
                <thead><tr><th>Lead</th><th>Campaign</th><th>Received</th><th>Mark lead</th></tr></thead>
                <tbody>
                  {visibleLeads.map(lead => (
                    <tr key={lead.id}>
                      <td><div className="lc-lead-name">{lead.name}</div><div className="lc-lead-phone">{lead.phone}</div></td>
                      <td><div className="lc-camp-name">{lead.campaign}</div><div className="lc-camp-source">{lead.source}</div></td>
                      <td className="lc-received">{lead.received}</td>
                      <td>
                        <div className="lc-mark-group">
                          {QUALITY_ACTIONS.map(action => (
                            <button
                              key={action.id}
                              type="button"
                              className={`lc-mark-btn ${lead.quality === action.id ? `active ${action.id}` : ''}`}
                              onClick={() => handleMark(lead.id, action.id)}
                            >
                              {action.label}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="lc-empty">No real leads found for this filter yet.</div>
            )}
          </div>
        </section>

        <aside className="lc-side">
          <div className="lc-side-card">
            <h3>Lead quality by campaign</h3>
            <p className="lc-side-sub">Share of Good + Converted leads calculated live from database.</p>
            {campaignQuality.length > 0 ? (
              <div className="lc-camp-bars">
                {campaignQuality.map(item => (
                  <div key={item.name} className="lc-camp-bar-item">
                    <div className="lc-camp-bar-top">
                      <span>{item.name}</span>
                      <span className={`lc-camp-pct ${item.low ? 'low' : ''}`}>{item.pct}%</span>
                    </div>
                    <div className="lc-bar-track"><div className={`lc-bar-fill ${item.color}`} style={{ width: `${item.pct}%` }} /></div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 12 }}>No campaign data yet.</div>
            )}
            {lowCamp && (
              <div className="lc-auto-alert">
                <strong>Review budget:</strong> &quot;{lowCamp.name}&quot; is at {lowCamp.pct}% good/converted leads.
              </div>
            )}
          </div>

          <div className="lc-sharing-card">
            <h3>Client sharing</h3>
            <p>The client portal and mobile view show the same live list. Marking a lead here updates the database immediately.</p>
          </div>
        </aside>
      </div>
    </div>
  )
}
