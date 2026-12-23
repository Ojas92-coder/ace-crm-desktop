import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RefreshCw, Users, AlertTriangle, CheckCircle2, ArrowLeft } from 'lucide-react'
import { authFetch } from '../utils/api'

export default function SalesLeadsTeam({ collapsed }) {
  const navigate = useNavigate()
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

  const stats = useMemo(() => {
    const totalReps = team.length
    const totalLeads = team.reduce((s, r) => s + Number(r.assigned_count || r.deals_count || 0), 0)
    const breached = team.reduce((s, r) => s + Number(r.sla_breached || 0), 0)
    return { totalReps, totalLeads, breached }
  }, [team])

  return (
    <div
      className={collapsed ? 'collapsed-main' : ''}
      style={{
        minHeight: '100vh',
        padding: '24px 28px 48px',
        background: 'var(--bg, #f4f3ef)',
        color: '#111827',
        boxSizing: 'border-box',
        width: '100%',
        marginLeft: 0,
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
          marginBottom: 18,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 4 }}>
            <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: '-0.025em' }}>
              Sales Leads &amp; Team
            </h1>
            <span
              style={{
                padding: '3px 10px',
                borderRadius: 999,
                background: '#fef6da',
                color: '#9a6700',
                fontSize: 11,
                fontWeight: 700,
              }}
            >
              5-MIN ROUND-ROBIN SLA
            </span>
          </div>
          <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>
            Incoming sales leads auto-assigned by service; no call within 5 minutes re-assigns &amp; alerts manager
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            onClick={() => navigate('/ace/sales-pipeline')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              borderRadius: 9,
              border: '1px solid #dedcd5',
              background: '#ffffff',
              color: '#111827',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <ArrowLeft size={14} />
            <span>Pipeline</span>
          </button>
          <button
            type="button"
            onClick={loadTeam}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              borderRadius: 9,
              border: '1px solid #dedcd5',
              background: '#ffffff',
              color: '#111827',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* Summary KPI Row */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div style={{ background: '#ffffff', border: '1px solid #e5e3dc', borderRadius: 12, padding: '14px 16px' }}>
          <div style={{ fontSize: 12, color: '#6b7280', fontWeight: 500 }}>Active sales reps</div>
          <div style={{ fontSize: 24, fontWeight: 800, marginTop: 3 }}>{stats.totalReps}</div>
        </div>
        <div style={{ background: '#e7f6ee', border: '1px solid #d0ecdd', borderRadius: 12, padding: '14px 16px' }}>
          <div style={{ fontSize: 12, color: '#166534', fontWeight: 500 }}>Assigned leads</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: '#146c43', marginTop: 3 }}>{stats.totalLeads}</div>
        </div>
        <div style={{ background: stats.breached > 0 ? '#fcecec' : '#ffffff', border: `1px solid ${stats.breached > 0 ? '#f6d8d8' : '#e5e3dc'}`, borderRadius: 12, padding: '14px 16px' }}>
          <div style={{ fontSize: 12, color: stats.breached > 0 ? '#991b1b' : '#6b7280', fontWeight: 500 }}>5-min SLA breaches</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: stats.breached > 0 ? '#b42318' : '#111827', marginTop: 3 }}>{stats.breached}</div>
        </div>
      </section>

      {/* Team Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
        {loading ? (
          <div style={{ gridColumn: '1 / -1', background: '#ffffff', border: '1px solid #e5e3dc', borderRadius: 14, padding: 40, textAlign: 'center', color: '#6b7280' }}>
            Loading sales team...
          </div>
        ) : team.length === 0 ? (
          <div style={{ gridColumn: '1 / -1', background: '#ffffff', border: '1px solid #e5e3dc', borderRadius: 14, padding: 48, textAlign: 'center', color: '#6b7280' }}>
            <Users size={28} style={{ marginBottom: 8, opacity: 0.5 }} />
            <div>No sales team members found.</div>
          </div>
        ) : (
          team.map((rep) => {
            const name = rep.full_name || rep.name || 'Rep'
            const initials = name.trim().split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase()
            const breached = Number(rep.sla_breached || 0)
            return (
              <div
                key={rep.id}
                style={{
                  background: '#ffffff',
                  border: '1px solid #e5e3dc',
                  borderRadius: 14,
                  padding: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 10,
                        background: '#e8f0fe',
                        color: '#1d4ed8',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 14,
                        fontWeight: 800,
                      }}
                    >
                      {initials}
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14.5, color: '#111827' }}>{name}</div>
                      <div style={{ fontSize: 12, color: '#6b7280' }}>{rep.department || rep.role || 'Sales'}</div>
                    </div>
                  </div>
                  {breached > 0 ? (
                    <AlertTriangle size={16} color="#b42318" />
                  ) : (
                    <CheckCircle2 size={16} color="#146c43" />
                  )}
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 8,
                    paddingTop: 10,
                    borderTop: '1px solid #f0efe9',
                    fontSize: 12,
                  }}
                >
                  <div>
                    <div style={{ color: '#6b7280' }}>Assigned</div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{rep.assigned_count || rep.deals_count || 0}</div>
                  </div>
                  <div>
                    <div style={{ color: '#6b7280' }}>SLA breaches</div>
                    <div style={{ fontWeight: 700, fontSize: 15, color: breached > 0 ? '#b42318' : '#146c43' }}>
                      {breached}
                    </div>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
