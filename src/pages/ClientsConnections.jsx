import React, { useEffect, useMemo, useState } from 'react'
import {
  Link2,
  RefreshCw,
  Search,
  CheckCircle2,
  Clock,
  KeyRound,
  X,
  Building2,
  Trash2,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react'
import { authFetch } from '../utils/api'
import '../components/clients.css'

export default function ClientsConnections({ collapsed }) {
  const [creds, setCreds] = useState([])
  const [clients, setClients] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'connected' | 'pending'

  // Confirmation modal states
  const [pendingLink, setPendingLink] = useState(null) // { cred, client }
  const [pendingDelete, setPendingDelete] = useState(null) // cred

  async function loadData(isManual = false) {
    if (isManual) setRefreshing(true)
    else setLoading(true)
    try {
      const [credsRes, clientsRes] = await Promise.all([
        authFetch('/api/clients/portal-credentials'),
        authFetch('/api/clients'),
      ])
      const credsData = await credsRes.json().catch(() => ({}))
      const clientsData = await clientsRes.json().catch(() => ({}))
      if (credsRes.ok) {
        setCreds(Array.isArray(credsData.credentials) ? credsData.credentials : [])
      }
      if (clientsRes.ok) {
        const list = Array.isArray(clientsData) ? clientsData : clientsData?.clients || []
        setClients(list)
      }
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadData(false)
  }, [])

  function requestLinkBrand(cred, clientId) {
    if (!clientId) return
    const target = clients.find((c) => String(c._id || c.id) === String(clientId))
    if (!target) return
    if (String(cred.linked_client_id || '') === String(clientId)) return
    setPendingLink({ cred, client: target })
  }

  async function confirmLinkBrand() {
    if (!pendingLink) return
    const { cred, client } = pendingLink
    const cid = client._id || client.id
    setBusyId(cred.id)
    try {
      const res = await authFetch(`/api/clients/${cid}/link-portal-user`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ portalUserId: cred.id }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        alert(err.error || err.message || 'Failed to connect brand')
        return
      }
      setPendingLink(null)
      await loadData(true)
    } finally {
      setBusyId(null)
    }
  }

  async function confirmDeleteCredential() {
    if (!pendingDelete) return
    const cred = pendingDelete
    setBusyId(cred.id)
    try {
      const res = await authFetch(`/api/clients/portal-credentials/${cred.id}`, {
        method: 'DELETE',
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        alert(err.error || err.message || 'Failed to delete credential')
        return
      }
      setPendingDelete(null)
      await loadData(true)
    } finally {
      setBusyId(null)
    }
  }

  const totalCount = creds.length
  const connectedCount = creds.filter((u) => Boolean(u.linked_client_id)).length
  const pendingCount = totalCount - connectedCount

  const filteredCreds = useMemo(() => {
    return creds.filter((u) => {
      const isConnected = Boolean(u.linked_client_id)
      if (statusFilter === 'connected' && !isConnected) return false
      if (statusFilter === 'pending' && isConnected) return false
      if (!search.trim()) return true
      const q = search.toLowerCase()
      return (
        (u.name || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.linked_client_name || '').toLowerCase().includes(q)
      )
    })
  }, [creds, search, statusFilter])

  return (
    <div className={`clients-page ${collapsed ? 'collapsed-main' : ''}`}>
      <header className="page-header-v2">
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Clients Connections</h1>
            <span className="page-count-badge">{totalCount} CREDENTIALS</span>
          </div>
          <p className="page-subtitle">
            Manage signed-up client portal credentials, login sessions, and brand workspace connections
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-dash-action"
            onClick={() => loadData(true)}
            disabled={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      <section className="dash-kpi-ribbon" style={{ marginBottom: 22 }}>
        <div className="kpi-card card-indigo">
          <div className="kpi-icon-wrap icon-indigo">
            <KeyRound size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Client Portal Logins</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{totalCount}</span>
            </div>
            <span className="kpi-footer-note">Registered client accounts</span>
          </div>
        </div>

        <div className="kpi-card card-emerald">
          <div className="kpi-icon-wrap icon-emerald">
            <CheckCircle2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Connected Brands</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{connectedCount}</span>
              <span className="kpi-sub-badge badge-emerald">Synced</span>
            </div>
            <span className="kpi-footer-note">Live client dashboards active</span>
          </div>
        </div>

        <div className="kpi-card card-rose">
          <div className="kpi-icon-wrap icon-rose">
            <Clock size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Pending Connection</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{pendingCount}</span>
              <span className={`kpi-sub-badge ${pendingCount > 0 ? 'badge-danger' : 'badge-success'}`}>
                {pendingCount > 0 ? 'Needs link' : 'All linked'}
              </span>
            </div>
            <span className="kpi-footer-note">Awaiting brand assignment</span>
          </div>
        </div>
      </section>

      <div className="clients-filter-bar" style={{ marginBottom: 18 }}>
        <div className="clients-search-box">
          <Search size={16} className="search-icon" />
          <input
            placeholder="Search by client name, login email, or connected brand..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button type="button" className="btn-clear-search" onClick={() => setSearch('')}>
              <X size={14} />
            </button>
          )}
        </div>

        <div className="filter-pills">
          <button
            type="button"
            className={`filter-pill ${statusFilter === 'all' ? 'active' : ''}`}
            onClick={() => setStatusFilter('all')}
          >
            All ({totalCount})
          </button>
          <button
            type="button"
            className={`filter-pill ${statusFilter === 'connected' ? 'active' : ''}`}
            onClick={() => setStatusFilter('connected')}
          >
            Connected ({connectedCount})
          </button>
          <button
            type="button"
            className={`filter-pill ${statusFilter === 'pending' ? 'active' : ''}`}
            onClick={() => setStatusFilter('pending')}
          >
            Pending ({pendingCount})
          </button>
        </div>
      </div>

      <section
        style={{
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: 16,
          overflow: 'hidden',
        }}
      >
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)', fontSize: 13.5 }}>
            Loading client portal connections...
          </div>
        ) : filteredCreds.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)', fontSize: 13.5 }}>
            {totalCount === 0
              ? 'No client portal signups yet. Clients can register from the Client Login tab.'
              : 'No matching client connections found.'}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, textAlign: 'left' }}>
              <thead>
                <tr
                  style={{
                    borderBottom: '1px solid var(--border)',
                    background: 'var(--bg-subtle, #f8fafc)',
                    color: 'var(--muted)',
                    fontSize: 11.5,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                  }}
                >
                  <th style={{ padding: '12px 16px' }}>Client Contact</th>
                  <th style={{ padding: '12px 16px' }}>Mobile / Login</th>
                  <th style={{ padding: '12px 16px' }}>Signed Up</th>
                  <th style={{ padding: '12px 16px' }}>Last Session</th>
                  <th style={{ padding: '12px 16px' }}>Status</th>
                  <th style={{ padding: '12px 16px' }}>Connected Client Brand</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCreds.map((u) => {
                  const isConnected = Boolean(u.linked_client_id)
                  const initials = String(u.name || 'C').trim().slice(0, 2).toUpperCase()
                  return (
                    <tr key={u.id} style={{ borderBottom: '1px solid var(--border-subtle, #f1f5f9)' }}>
                      <td style={{ padding: '13px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: 10,
                              background: '#eff6ff',
                              color: '#1d4ed8',
                              fontWeight: 750,
                              fontSize: 12,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {initials}
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, color: 'var(--text)' }}>{u.name}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>ID #{u.id}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '13px 16px', fontWeight: 600 }}>
                        {u.phone || (u.email && !u.email.endsWith('@client.aceos.local') ? u.email : '—')}
                      </td>
                      <td style={{ padding: '13px 16px', color: 'var(--muted)' }}>
                        {u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}
                      </td>
                      <td style={{ padding: '13px 16px', color: 'var(--muted)' }}>
                        {u.last_login_at ? new Date(u.last_login_at).toLocaleString() : 'Active / New'}
                      </td>
                      <td style={{ padding: '13px 16px' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '4px 10px',
                            borderRadius: 999,
                            fontSize: 11.5,
                            fontWeight: 700,
                            background: isConnected ? '#dcfce7' : '#fef3c7',
                            color: isConnected ? '#15803d' : '#b45309',
                          }}
                        >
                          {isConnected ? <Link2 size={12} /> : <Clock size={12} />}
                          <span>{isConnected ? 'Connected' : 'Pending'}</span>
                        </span>
                      </td>
                      <td style={{ padding: '13px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Building2 size={14} color="#64748b" />
                          <select
                            disabled={busyId === u.id}
                            value={u.linked_client_id || ''}
                            onChange={(e) => requestLinkBrand(u, e.target.value)}
                            style={{
                              padding: '7px 11px',
                              borderRadius: 9,
                              border: '1px solid var(--border)',
                              background: 'var(--card)',
                              color: 'var(--text)',
                              fontSize: 12.5,
                              minWidth: 210,
                            }}
                          >
                            <option value="">Not connected (select brand)</option>
                            {clients.map((cl) => (
                              <option key={cl._id || cl.id} value={cl._id || cl.id}>
                                {cl.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                      <td style={{ padding: '13px 16px', textAlign: 'right' }}>
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() => setPendingDelete(u)}
                          title="Delete client login credential (keeps all client data safe)"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '6px 11px',
                            borderRadius: 8,
                            border: '1px solid #fecaca',
                            background: '#fef2f2',
                            color: '#dc2626',
                            fontSize: 12,
                            fontWeight: 650,
                            cursor: 'pointer',
                          }}
                        >
                          <Trash2 size={13} />
                          <span>Delete</span>
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Connect Brand Confirmation Modal */}
      {pendingLink && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            zIndex: 1000,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 460,
              background: 'var(--card, #ffffff)',
              border: '1px solid var(--border, #e5e7eb)',
              borderRadius: 18,
              padding: '26px 28px',
              boxShadow: '0 20px 50px rgba(15, 23, 42, 0.18)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  background: '#eff6ff',
                  color: '#2563eb',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Link2 size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 750 }}>Confirm Brand Connection</h3>
                <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                  Link client login to brand workspace
                </span>
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-subtle, #f8fafc)',
                border: '1px solid var(--border, #e5e7eb)',
                borderRadius: 12,
                padding: '13px 15px',
                marginBottom: 14,
                fontSize: 13,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <span style={{ color: 'var(--muted)' }}>Client Login</span>
                <strong>
                  {pendingLink.cred.name} (
                  {pendingLink.cred.phone ||
                    (pendingLink.cred.email && !pendingLink.cred.email.endsWith('@client.aceos.local')
                      ? pendingLink.cred.email
                      : 'Mobile login')}
                  )
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <span style={{ color: 'var(--muted)' }}>Target Brand</span>
                <strong style={{ color: '#2563eb' }}>{pendingLink.client.name}</strong>
              </div>
            </div>

            <p style={{ margin: '0 0 20px', fontSize: 12.5, lineHeight: 1.55, color: 'var(--muted)' }}>
              Once connected, this client will immediately see live deliverables, tasks, files, and
              chat for <strong>{pendingLink.client.name}</strong>.
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn-dash-action"
                disabled={busyId === pendingLink.cred.id}
                onClick={() => setPendingLink(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-dash-primary"
                disabled={busyId === pendingLink.cred.id}
                onClick={confirmLinkBrand}
              >
                {busyId === pendingLink.cred.id ? 'Connecting...' : 'Confirm & Connect'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Credential Confirmation Modal */}
      {pendingDelete && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            zIndex: 1000,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 460,
              background: 'var(--card, #ffffff)',
              border: '1px solid var(--border, #e5e7eb)',
              borderRadius: 18,
              padding: '26px 28px',
              boxShadow: '0 20px 50px rgba(15, 23, 42, 0.18)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  background: '#fef2f2',
                  color: '#dc2626',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 750 }}>Delete Client Credential?</h3>
                <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                  {pendingDelete.name} ·{' '}
                  {pendingDelete.phone ||
                    (pendingDelete.email && !pendingDelete.email.endsWith('@client.aceos.local')
                      ? pendingDelete.email
                      : 'Mobile login')}
                </span>
              </div>
            </div>

            <p style={{ margin: '0 0 14px', fontSize: 13, lineHeight: 1.55, color: 'var(--text)' }}>
              This will permanently remove the client&apos;s portal login credential so they can no
              longer sign in with this account.
            </p>

            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 9,
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                color: '#166534',
                padding: '10px 12px',
                borderRadius: 10,
                fontSize: 12.5,
                lineHeight: 1.5,
                marginBottom: 20,
              }}
            >
              <ShieldCheck size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                <strong>Client data stays safe:</strong> Brand profile, tasks, files, deliverables,
                and chat history will <strong>not</strong> be deleted.
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn-dash-action"
                disabled={busyId === pendingDelete.id}
                onClick={() => setPendingDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === pendingDelete.id}
                onClick={confirmDeleteCredential}
                style={{
                  padding: '9px 16px',
                  borderRadius: 10,
                  border: 'none',
                  background: '#dc2626',
                  color: '#ffffff',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {busyId === pendingDelete.id ? 'Deleting...' : 'Delete Credential'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
