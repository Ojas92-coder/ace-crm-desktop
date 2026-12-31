import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, KeyRound } from 'lucide-react'
import UserTable from '../components/UserTable'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import '../components/users.css'

export default function Users({ collapsed }) {
  const navigate = useNavigate()
  const [refresh, setRefresh] = useState(0)
  const [focusFormNonce, setFocusFormNonce] = useState(0)
  const [clientCreds, setClientCreds] = React.useState([])

  React.useEffect(() => {
    authFetch('/api/clients/portal-credentials')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.credentials) setClientCreds(d.credentials)
      })
      .catch(() => {})
  }, [refresh])

  const current = auth.getUser()
  const currentRoles = current?.roles || (current?.role ? [current.role] : [])
  const canManageTeam =
    currentRoles.some(
      (r) => typeof r === 'string' && ['admin', 'superadmin', 'founder', 'department_head', 'dept_manager'].includes(r.toLowerCase())
    ) || current?.featurePermissions?.users === 'write'

  return (
    <div className={`te-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* Header */}
      <header className="te-header">
        <div>
          <h1 className="te-title">Team &amp; employees</h1>
          <p className="te-subtitle">
            Add, update and offboard team members. Access, boards and WhatsApp alerts are set up automatically.
          </p>
        </div>

        {canManageTeam && (
          <button
            type="button"
            className="te-btn-primary"
            onClick={() => setFocusFormNonce((n) => n + 1)}
          >
            <Plus size={16} strokeWidth={2.5} />
            <span>Add employee</span>
          </button>
        )}
      </header>

      {/* Main Team & Employees Grid */}
      <UserTable
        refresh={refresh}
        onChange={() => setRefresh((r) => r + 1)}
        openNewTrigger={focusFormNonce}
      />

      {/* Client Portal Logins Section */}
      <section
        style={{
          marginTop: 22,
          background: '#ffffff',
          border: '1px solid #e5e7eb',
          borderRadius: 16,
          padding: '18px 20px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <KeyRound size={17} color="#2563eb" />
            <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 750 }}>
              Client Portal Logins ({clientCreds.length})
            </h3>
          </div>
          <button
            type="button"
            className="te-btn-cancel"
            style={{ padding: '7px 14px', fontSize: 13 }}
            onClick={() => navigate('/clients-connections')}
          >
            Manage Connections in Clients →
          </button>
        </div>
        {clientCreds.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>
            No client portal logins configured yet.
          </p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
            {clientCreds.map((c) => (
              <div
                key={c.id || c.clientId}
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: '1px solid #e5e7eb',
                  background: '#f9fafb',
                  fontSize: 13,
                }}
              >
                <div style={{ fontWeight: 700, color: '#111827' }}>{c.clientName || c.name}</div>
                <div style={{ color: '#6b7280', fontSize: 12.5 }}>
                  {c.phone || (c.email && !c.email.endsWith('@client.aceos.local') ? c.email : (c.username || 'Mobile login'))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
