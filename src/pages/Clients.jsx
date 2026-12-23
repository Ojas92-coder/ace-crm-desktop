import React, { useEffect, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Building2,
  Plus,
  Search,
  RefreshCw,
  CalendarDays,
  Briefcase,
  X,
  Sparkles,
  CheckCircle2,
  Clock,
  PauseCircle,
  ExternalLink,
  ChevronRight,
  Filter
} from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import ClientCard from '../components/ClientCard'
import ClientWork from '../components/ClientWork'
import ContentCalendar from '../components/ContentCalendar'
import AddClientForm from '../components/AddClientForm'
import '../components/clients.css'

export default function Clients({ collapsed }) {
  const navigate = useNavigate()
  const [clients, setClients] = useState([])
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [editingClient, setEditingClient] = useState(undefined)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all') // 'all', 'active', 'inactive'
  const [selected, setSelected] = useState(null)
  const [sidebarTab, setSidebarTab] = useState('calendar') // 'calendar' or 'work'

  async function load() {
    setLoading(true)
    try {
      const res = await authFetch('/api/clients')
      if (!res.ok) throw new Error('Failed to load clients')
      const data = await res.json()
      const list = Array.isArray(data) ? data : (data?.clients || [])
      setClients(list)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const handleRefresh = async () => {
    setRefreshing(true)
    await load()
  }

  function onCreated() {
    setEditingClient(undefined)
    load()
  }

  function onUpdated() {
    setEditingClient(undefined)
    load()
  }

  const total = clients.length
  const active = clients.filter(c => c.status === 'active').length
  const inactive = clients.filter(c => c.status && c.status !== 'active').length
  const withCompany = clients.filter(c => c.company && c.company.trim()).length

  const current = auth.getUser()
  const currentRoles = current?.roles || (current?.role ? [current.role] : [])
  const isAdmin = currentRoles.some(r => typeof r === 'string' && ['admin', 'superadmin'].includes(r.toLowerCase()))

  const filteredClients = useMemo(() => {
    return clients.filter(c => {
      // Status Filter
      if (statusFilter === 'active' && c.status !== 'active') return false
      if (statusFilter === 'inactive' && c.status === 'active') return false

      // Search Query
      if (!search.trim()) return true
      const s = search.toLowerCase()
      return (
        (c.name || '').toLowerCase().includes(s) ||
        (c.email || '').toLowerCase().includes(s) ||
        (c.company || '').toLowerCase().includes(s) ||
        (c.phone || '').toLowerCase().includes(s)
      )
    })
  }, [clients, search, statusFilter])

  return (
    <div className={`clients-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* 1. Executive Operations Header */}
      <header className="page-header-v2">
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Clients Directory</h1>
            <span className="page-count-badge">{total} ACCOUNTS</span>
          </div>
          <p className="page-subtitle">
            Manage corporate profiles, brand assets, active contracts, and client workspaces
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-dash-action"
            onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))}
            title="Ask Ace AI about clients"
          >
            <Sparkles size={15} strokeWidth={2.4} color="#f59e0b" />
            <span>✦ Ask Ace AI</span>
          </button>

          <button
            type="button"
            className="btn-dash-action"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Refresh clients list"
          >
            <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
            <span>Refresh</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              className="btn-dash-primary"
              onClick={() => setEditingClient({})}
            >
              <Plus size={16} strokeWidth={2.5} />
              <span>Add Client</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. Top Metric KPI Ribbon */}
      <section className="dash-kpi-ribbon" style={{ marginBottom: 24 }}>
        <div className="kpi-card card-indigo">
          <div className="kpi-icon-wrap icon-indigo">
            <Building2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Total Portfolios</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{total}</span>
              <span className="kpi-sub-badge badge-active">{active} active</span>
            </div>
            <span className="kpi-footer-note">All registered client accounts</span>
          </div>
        </div>

        <div className="kpi-card card-emerald">
          <div className="kpi-icon-wrap icon-emerald">
            <CheckCircle2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Active Relationships</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{active}</span>
              <span className="kpi-sub-badge badge-emerald">Synced & Live</span>
            </div>
            <span className="kpi-footer-note">Ongoing deliverable pipelines</span>
          </div>
        </div>

        <div className="kpi-card card-purple">
          <div className="kpi-icon-wrap icon-purple">
            <Briefcase size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Corporate Entities</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{withCompany}</span>
              <span className="kpi-sub-badge badge-purple">Verified Brand</span>
            </div>
            <span className="kpi-footer-note">With formal company profile</span>
          </div>
        </div>

        <div className="kpi-card card-rose">
          <div className="kpi-icon-wrap icon-rose">
            <PauseCircle size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Paused / Inactive</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{inactive}</span>
              {inactive > 0 ? (
                <span className="kpi-sub-badge badge-danger">Needs Review</span>
              ) : (
                <span className="kpi-sub-badge badge-success">0 On Hold</span>
              )}
            </div>
            <span className="kpi-footer-note">Contracts awaiting renewal or onboarding</span>
          </div>
        </div>
      </section>

      {/* 3. Search & Status Filter Bar */}
      <div className="clients-filter-bar">
        <div className="clients-search-box">
          <Search size={16} className="search-icon" />
          <input
            placeholder="Search by client name, email, company or contact info..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {search && (
            <button type="button" className="btn-clear-search" onClick={() => setSearch('')}>
              <X size={14} />
            </button>
          )}
        </div>

        <div className="clients-status-tabs">
          <button
            type="button"
            className={`filter-pill ${statusFilter === 'all' ? 'active' : ''}`}
            onClick={() => setStatusFilter('all')}
          >
            <span>All Clients</span>
            <span className="pill-count">{total}</span>
          </button>
          <button
            type="button"
            className={`filter-pill ${statusFilter === 'active' ? 'active' : ''}`}
            onClick={() => setStatusFilter('active')}
          >
            <span>Active</span>
            <span className="pill-count">{active}</span>
          </button>
          <button
            type="button"
            className={`filter-pill ${statusFilter === 'inactive' ? 'active' : ''}`}
            onClick={() => setStatusFilter('inactive')}
          >
            <span>Inactive</span>
            <span className="pill-count">{inactive}</span>
          </button>
        </div>
      </div>

      {/* 4. Clients Layout Grid & Quick Workspace Drawer */}
      <div className="clients-layout-v2">
        <div className="clients-main-grid-wrap">
          {loading ? (
            <div className="dash-loading-card" style={{ padding: '60px 20px' }}>
              <div className="dash-spinner"></div>
              <p>Loading client workspaces...</p>
            </div>
          ) : filteredClients.length > 0 ? (
            <div className="clients-cards-grid">
              {filteredClients.map(c => (
                <div
                  key={c._id}
                  className={`client-card-clickable ${selected?._id === c._id ? 'is-selected' : ''}`}
                  onClick={() => navigate(`/clients/${c._id || c.id}`)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      navigate(`/clients/${c._id || c.id}`)
                    }
                  }}
                >
                  <ClientCard client={c} onUpdated={load} onEdit={() => setEditingClient(c)} />
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-sub-state" style={{ padding: '60px 20px', background: 'var(--panel)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)' }}>
              <Building2 size={36} color="var(--muted)" />
              <h4>No clients found</h4>
              <p>{search ? `No accounts matched "${search}".` : 'No clients in this category.'}</p>
            </div>
          )}
        </div>

        {/* Selected Client Quick Panel */}
        {selected && (
          <aside className="clients-quick-panel">
            <div className="quick-panel-header">
              <div className="quick-panel-title">
                <h3>{selected.name}</h3>
                <span className="quick-panel-sub">{selected.company || 'Private Client'}</span>
              </div>
              <div className="quick-panel-actions">
                <button
                  type="button"
                  className="btn-open-workspace"
                  onClick={() => navigate(`/clients/${selected._id}`)}
                  title="Open full dedicated dashboard"
                >
                  <span>Dashboard</span>
                  <ExternalLink size={13} />
                </button>
                <button
                  type="button"
                  className="btn-close-quick"
                  onClick={() => setSelected(null)}
                  aria-label="Close quick panel"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="quick-panel-tabs">
              <button
                type="button"
                className={`panel-tab ${sidebarTab === 'calendar' ? 'active' : ''}`}
                onClick={() => setSidebarTab('calendar')}
              >
                <CalendarDays size={14} />
                <span>Calendar</span>
              </button>
              <button
                type="button"
                className={`panel-tab ${sidebarTab === 'work' ? 'active' : ''}`}
                onClick={() => setSidebarTab('work')}
              >
                <Briefcase size={14} />
                <span>Deliverables</span>
              </button>
            </div>

            <div className="quick-panel-content">
              {sidebarTab === 'calendar' ? (
                <ContentCalendar clientId={selected._id} clientName={selected.name} />
              ) : (
                <ClientWork clientId={selected._id} />
              )}
            </div>
          </aside>
        )}
      </div>

      {typeof editingClient !== 'undefined' && (
        <AddClientForm
          client={editingClient && editingClient._id ? editingClient : undefined}
          onClose={() => setEditingClient(undefined)}
          onCreated={onCreated}
          onUpdated={onUpdated}
        />
      )}
    </div>
  )
}
