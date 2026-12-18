import React, { useEffect, useState } from 'react'
import { Users, RefreshCw, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { authFetch } from '../utils/api'
import '../components/dashboard.css'

export default function SalesLeadsTeam({ collapsed }) {
  const [team, setTeam] = useState([])
  const [loading, setLoading] = useState(true)

  async function loadTeam() {
    setLoading(true)
    try {
      const res = await authFetch('/api/sales/team-summary')
      if (res.ok) {
        const d = await res.json()
        setTeam(Array.isArray(d.team) ? d.team : [])
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadTeam()
  }, [])

  return (
    <div className={`dash-page-wrapper ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px' }}>
      <header className="page-header-v2" style={{ marginBottom: 20 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Sales Leads &amp; Team</h1>
            <span className="page-count-badge" style={{ background: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b' }}>
              5-MIN ROUND-ROBIN SLA
            </span>
          </div>
          <p className="page-subtitle">
            Incoming sales leads auto-assigned round-robin; no call within 5 minutes re-assigns &amp; alerts manager
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn-dash-action" onClick={loadTeam}><RefreshCw size={14} /> <span>Refresh</span></button>
        </div>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
        {loading ? (
          <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--muted)' }}>Loading sales team...</div>
        ) : team.length === 0 ? (
          <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
            <Users size={28} style={{ marginBottom: 8, opacity: 0.5 }} />
            <div>No sales team members found.</div>
          </div>
        ) : (
          team.map((rep) => (
            <div key={rep.id} className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{rep.full_name || rep.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>{rep.department || rep.role}</div>
                </div>
                {rep.slaBreached > 0 ? (
                  <span style={{ padding: '3px 9px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: 'rgba(239,68,68,0.14)', color: '#ef4444', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <AlertTriangle size={11} /> {rep.slaBreached} SLA Missed
                  </span>
                ) : (
                  <span style={{ padding: '3px 9px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: 'rgba(16,185,129,0.14)', color: '#10b981', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <CheckCircle2 size={11} /> On SLA
                  </span>
                )}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, background: 'var(--bg-elevated)', padding: 10, borderRadius: 8, fontSize: 12 }}>
                <div>Active Deals: <strong>{rep.totalLeads}</strong></div>
                <div>Won: <strong style={{ color: '#10b981' }}>{rep.wonCount}</strong></div>
                <div style={{ gridColumn: '1 / -1' }}>Won Monthly MRR: <strong style={{ color: 'var(--accent)' }}>₹{Number(rep.wonMonthlyValue || 0).toLocaleString('en-IN')}/mo</strong></div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
