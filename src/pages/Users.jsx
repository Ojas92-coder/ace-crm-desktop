import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Users as UsersIcon, Plus, Sparkles, RefreshCw, ShieldAlert, Building2, KeyRound } from 'lucide-react'
import UserTable from '../components/UserTable'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import '../components/users.css'
import '../components/dashboard.css'

export default function Users({ collapsed }) {
  const navigate = useNavigate()
  const [refresh, setRefresh] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [triggerNewUser, setTriggerNewUser] = useState(false)
  const [clientCreds, setClientCreds] = useState([])

  useEffect(() => {
    authFetch('/api/clients/portal-credentials')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.credentials) setClientCreds(d.credentials)
      })
      .catch(() => {})
  }, [refresh])

  const current = auth.getUser()
  const currentRoles = current?.roles || (current?.role ? [current.role] : [])
  const isAdmin = currentRoles.some(r => typeof r === 'string' && ['admin', 'superadmin'].includes(r.toLowerCase()))

  const handleRefresh = () => {
    setRefreshing(true)
    setRefresh(r => r + 1)
    setTimeout(() => setRefreshing(false), 500)
  }

  return (
    <div className={`users-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* 1. Executive Page Header */}
      <header className="page-header-v2">
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>User & Workforce Management</h1>
            <span className="page-count-badge">ACCESS CONTROL</span>
          </div>
          <p className="page-subtitle">
            Manage team members, department hierarchy, reporting heads, roles, and platform permissions
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-dash-action"
            onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))}
            title="Ask Ace AI about team workforce"
          >
            <Sparkles size={15} strokeWidth={2.4} color="#f59e0b" />
            <span>✦ Ask Ace AI</span>
          </button>

          <button
            type="button"
            className="btn-dash-action"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Refresh team members"
          >
            <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
            <span>Refresh</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              className="btn-dash-primary"
              onClick={() => setTriggerNewUser(true)}
            >
              <Plus size={16} strokeWidth={2.5} />
              <span>Invite Member</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. Main Content & User Table */}
      <main>
        <UserTable
          onChange={() => setRefresh(r => r + 1)}
          refresh={refresh}
          openNewTrigger={triggerNewUser}
          onResetNewTrigger={() => setTriggerNewUser(false)}
        />

        {/* 3. Separate Client Portal Logins Section */}
        <section
          style={{
            marginTop: 24,
            background: 'var(--card)',
            border: '1px solid var(--border)',
            borderRadius: 16,
            padding: 20,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <KeyRound size={17} color="#2563eb" />
              <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 750 }}>
                Client Portal Logins ({clientCreds.length})
              </h3>
            </div>
            <button
              type="button"
              className="btn-dash-action"
              onClick={() => navigate('/clients')}
            >
              Manage Connections in Clients →
            </button>
          </div>
          {clientCreds.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
              No client portal accounts registered yet.
            </p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>
                    <th style={{ padding: '8px 10px' }}>Client Contact</th>
                    <th style={{ padding: '8px 10px' }}>Login Email</th>
                    <th style={{ padding: '8px 10px' }}>Signed Up</th>
                    <th style={{ padding: '8px 10px' }}>Last Session</th>
                    <th style={{ padding: '8px 10px' }}>Connected Brand</th>
                  </tr>
                </thead>
                <tbody>
                  {clientCreds.map(c => (
                    <tr key={c.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '9px 10px', fontWeight: 650 }}>{c.name}</td>
                      <td style={{ padding: '9px 10px' }}>{c.email}</td>
                      <td style={{ padding: '9px 10px' }}>{c.created_at ? new Date(c.created_at).toLocaleDateString() : '—'}</td>
                      <td style={{ padding: '9px 10px' }}>{c.last_login_at ? new Date(c.last_login_at).toLocaleString() : 'Active / New'}</td>
                      <td style={{ padding: '9px 10px', fontWeight: 650, color: c.linked_client_name ? '#15803d' : '#c2410c' }}>
                        {c.linked_client_name || 'Pending Onboarding'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
