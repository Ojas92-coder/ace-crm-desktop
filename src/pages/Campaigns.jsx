import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CalendarDays,
  Plus,
  RefreshCw,
  Sparkles,
  Building2,
  Filter,
  Search,
  CheckCircle2,
  Clock,
  Send,
  Share2,
  Eye,
  Camera,
  Globe,
  Radio,
  Smartphone,
  Video,
  FileText,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Layers
} from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import CreateContentForm from '../components/CreateContentForm'
import '../components/content-calendar.css'
import '../components/dashboard.css'

function formatDate(val) {
  if (!val) return ''
  try {
    const d = new Date(val)
    if (isNaN(d.getTime())) return ''
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  } catch {
    return ''
  }
}

export default function Campaigns({ collapsed }) {
  const navigate = useNavigate()
  const [contentList, setContentList] = useState([])
  const [clients, setClients] = useState([])
  const [selectedClientId, setSelectedClientId] = useState('all')
  const [filterType, setFilterType] = useState('all')
  const [filterStatus, setFilterStatus] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [viewMode, setViewMode] = useState('grid') // 'grid' | 'calendar'

  const user = auth.getUser()
  const roles = user?.roles || (user?.role ? [user.role] : [])
  const isAdmin = roles.some(r => typeof r === 'string' && ['admin', 'superadmin'].includes(r.toLowerCase()))

  async function loadData() {
    setLoading(true)
    try {
      const [contentRes, clientsRes] = await Promise.all([
        authFetch('/api/content'),
        authFetch('/api/clients')
      ])
      if (contentRes.ok) {
        const cData = await contentRes.json()
        setContentList(Array.isArray(cData) ? cData : [])
      }
      if (clientsRes.ok) {
        const clData = await clientsRes.json()
        setClients(Array.isArray(clData) ? clData : [])
      }
    } catch (e) {
      console.error('Failed to load campaigns:', e)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleRefresh = async () => {
    setRefreshing(true)
    await loadData()
  }

  // Filter content
  const filteredContent = useMemo(() => {
    return contentList.filter(item => {
      // Client filter
      if (selectedClientId !== 'all') {
        const cId = item.clientId?._id || item.clientId
        if (String(cId) !== String(selectedClientId)) return false
      }
      // Type filter
      if (filterType !== 'all') {
        if (String(item.type || '').toLowerCase() !== filterType.toLowerCase()) return false
      }
      // Status filter
      if (filterStatus !== 'all') {
        const st = String(item.status || 'draft').toLowerCase()
        if (filterStatus === 'published' && !['published', 'completed', 'posted'].includes(st)) return false
        if (filterStatus === 'scheduled' && st !== 'scheduled') return false
        if (filterStatus === 'draft' && st !== 'draft') return false
        if (filterStatus === 'in_review' && !['in_review', 'pending', 'new'].includes(st)) return false
      }
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const titleMatch = (item.title || '').toLowerCase().includes(q)
        const descMatch = (item.description || '').toLowerCase().includes(q)
        const clientMatch = (item.clientId?.name || '').toLowerCase().includes(q)
        if (!titleMatch && !descMatch && !clientMatch) return false
      }
      return true
    })
  }, [contentList, selectedClientId, filterType, filterStatus, searchQuery])

  // Top KPI Metrics
  const totalPosts = contentList.length
  const scheduledCount = contentList.filter(c => (c.status || '').toLowerCase() === 'scheduled').length
  const publishedCount = contentList.filter(c => ['published', 'completed', 'posted'].includes((c.status || '').toLowerCase())).length
  const inReviewCount = contentList.filter(c => ['in_review', 'pending', 'new'].includes((c.status || '').toLowerCase())).length
  const clientCount = clients.length || 1

  async function handleShareClientCalendar() {
    if (selectedClientId === 'all') {
      alert('Please select a specific client from the dropdown to generate their shareable calendar link.')
      return
    }
    try {
      const res = await authFetch(`/api/content/client/${selectedClientId}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expiresInDays: 30 })
      })
      if (!res.ok) throw new Error('Failed to create shareable link')
      const data = await res.json()
      const link = `${window.location.origin}/api/content/share/${data.token}`
      window.prompt('Client Review Calendar Link (Copy to clipboard):', link)
    } catch (e) {
      alert(e.message || 'Error generating link')
    }
  }

  function getTypeIcon(type) {
    const t = String(type || '').toLowerCase()
    if (t.includes('reel') || t.includes('video')) return <Video size={14} color="#ec4899" />
    if (t.includes('story')) return <Camera size={14} color="#f43f5e" />
    if (t.includes('carousel')) return <Layers size={14} color="#0284c7" />
    if (t.includes('ad') || t.includes('paid')) return <Radio size={14} color="#059669" />
    if (t.includes('social')) return <Globe size={14} color="#0077b5" />
    return <FileText size={14} color="#8b5cf6" />
  }

  return (
    <div className={`approvals-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* 1. Header */}
      <header className="page-header-v2">
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Campaigns & Content Calendar</h1>
            <span className="page-count-badge">{totalPosts} SCHEDULED DELIVERABLES</span>
          </div>
          <p className="page-subtitle">
            Centralized multi-client content publishing pipeline, festival creatives, social posts & ad drops across {clientCount} active accounts
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-dash-action"
            onClick={handleShareClientCalendar}
            title="Generate Client Read-Only Calendar Link"
          >
            <Share2 size={14} strokeWidth={2.2} />
            <span>Client Share Link</span>
          </button>

          <button
            type="button"
            className="btn-dash-action"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Refresh Campaigns"
          >
            <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
            <span>Refresh</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              className="btn-dash-primary"
              onClick={() => setShowCreateModal(true)}
            >
              <Plus size={16} strokeWidth={2.5} />
              <span>Schedule Content</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. Top Executive KPI Ribbon */}
      <section className="dash-kpi-ribbon" style={{ marginBottom: 24, padding: 0 }}>
        <div className="kpi-card card-purple">
          <div className="kpi-icon-wrap icon-purple">
            <CalendarDays size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Scheduled Deliverables</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{scheduledCount}</span>
              <span className="kpi-sub-badge badge-purple">Ready to Publish</span>
            </div>
            <span className="kpi-footer-note">Scheduled across client channels</span>
          </div>
        </div>

        <div className="kpi-card card-rose">
          <div className="kpi-icon-wrap icon-rose">
            <Clock size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">In Review / Pending Sign-off</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{inReviewCount}</span>
              <span className="kpi-sub-badge badge-danger">Awaiting Approval</span>
            </div>
            <span className="kpi-footer-note">Client feedback or QA review required</span>
          </div>
        </div>

        <div className="kpi-card card-emerald">
          <div className="kpi-icon-wrap icon-emerald">
            <CheckCircle2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Published Deliverables</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{publishedCount}</span>
              <span className="kpi-sub-badge badge-emerald">Live on Socials</span>
            </div>
            <span className="kpi-footer-note">Successfully dispatched this cycle</span>
          </div>
        </div>

        <div className="kpi-card card-indigo">
          <div className="kpi-icon-wrap icon-indigo">
            <Building2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Active Client Roster</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{clients.length}</span>
              <span className="kpi-sub-badge badge-active">Marketing Accounts</span>
            </div>
            <span className="kpi-footer-note">Managed in single daily workflow</span>
          </div>
        </div>
      </section>

      {/* 3. Filter & Controls Bar */}
      <section className="approvals-panel" style={{ marginTop: 0 }}>
        <div className="approvals-panel-head" style={{ marginBottom: 18, borderBottom: '1px solid var(--border)', paddingBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            {/* Client Selector (Switch across 100 clients) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Building2 size={16} color="var(--accent)" />
              <select
                value={selectedClientId}
                onChange={e => setSelectedClientId(e.target.value)}
                style={{
                  padding: '7px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border)',
                  background: 'var(--card-2)',
                  color: 'var(--text)',
                  fontSize: 13,
                  fontWeight: 650,
                  cursor: 'pointer'
                }}
              >
                <option value="all">⚡ All Clients (Consolidated Stream)</option>
                {clients.map(c => (
                  <option key={c._id} value={c._id}>
                    {c.name} {c.tier ? `(${c.tier})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Platform / Post Type Filter */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {['all', 'reel', 'carousel', 'story', 'static', 'ad'].map(t => (
                <button
                  key={t}
                  type="button"
                  className={`filter-tab ${filterType === t ? 'active' : ''}`}
                  onClick={() => setFilterType(t)}
                  style={{ textTransform: 'capitalize', fontSize: 12, padding: '5px 12px' }}
                >
                  {t === 'all' ? 'All Formats' : t}
                </button>
              ))}
            </div>
          </div>

          <div className="approvals-controls-row">
            {/* Real-time search */}
            <div className="approvals-search-box">
              <Search size={14} color="var(--muted)" />
              <input
                type="text"
                placeholder="Search campaigns, captions..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', padding: 0 }}
                >
                  ✕
                </button>
              )}
            </div>

            {/* Status Tabs */}
            <div className="approval-filters">
              {[
                { key: 'all', label: 'All Status' },
                { key: 'scheduled', label: 'Scheduled' },
                { key: 'in_review', label: 'In Review' },
                { key: 'published', label: 'Published' }
              ].map(st => (
                <button
                  key={st.key}
                  type="button"
                  className={`filter-tab ${filterStatus === st.key ? 'active' : ''}`}
                  onClick={() => setFilterStatus(st.key)}
                  style={{ fontSize: 12, padding: '5px 12px' }}
                >
                  <span>{st.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4. Content Cards Grid */}
        {loading ? (
          <div className="dash-loading-card" style={{ padding: '60px 20px', textAlign: 'center' }}>
            <div className="dash-spinner"></div>
            <p>Loading multi-client campaign pipeline...</p>
          </div>
        ) : filteredContent.length > 0 ? (
          <div className="client-approvals-container" style={{ padding: 0 }}>
            {filteredContent.map(item => {
              const status = (item.status || 'draft').toLowerCase()
              const clientName = item.clientId?.name || 'Assigned Client'
              const scheduledDate = formatDate(item.scheduledDate)
              const hasFiles = item.files && item.files.length > 0

              return (
                <div key={item._id} className="approval-card">
                  {/* Top Bar: Client Badge & Status */}
                  <div className="approval-card-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="approval-meta-chip" style={{ fontWeight: 750, color: 'var(--accent)', background: 'var(--accent-light)' }}>
                        <Building2 size={12} />
                        <span>{clientName}</span>
                      </span>
                      <span className="approval-meta-chip">
                        {getTypeIcon(item.type)}
                        <span style={{ textTransform: 'capitalize' }}>{item.type || 'Post'}</span>
                      </span>
                    </div>

                    <span className={`approval-status-badge ${status}`}>
                      {status === 'published' && <CheckCircle2 size={12} />}
                      {status === 'scheduled' && <Clock size={12} />}
                      <span>{status}</span>
                    </span>
                  </div>

                  {/* Title & Description */}
                  <h4 className="approval-card-title" style={{ marginTop: 8, marginBottom: 8 }}>
                    {item.title || 'Untitled Campaign Post'}
                  </h4>

                  {item.description && (
                    <div className="approval-notes-box" style={{ marginBottom: 12, fontSize: 12.5 }}>
                      {item.description}
                    </div>
                  )}

                  {/* Scheduled Date */}
                  <div className="approval-metadata-row" style={{ marginBottom: 12, borderBottom: 'none' }}>
                    <span className="approval-meta-chip">
                      <CalendarDays size={12} color="var(--accent)" />
                      <span>Scheduled: {scheduledDate || 'Flexible'}</span>
                    </span>

                    {item.assignedTo?.fullName && (
                      <span className="approval-meta-chip">
                        <span>Assignee: {item.assignedTo.fullName}</span>
                      </span>
                    )}
                  </div>

                  {/* Deliverable Media Preview if attached */}
                  {hasFiles && (
                    <div className="approval-media-grid" style={{ marginBottom: 14 }}>
                      {item.files.slice(0, 2).map((f, i) => (
                        <div key={i} className="approval-media-card" style={{ height: 100 }}>
                          <div className="approval-media-thumb-wrap" style={{ height: '100%' }}>
                            {f.url && f.url.match(/\.(png|jpe?g|webp|gif)/i) ? (
                              <img src={f.url} alt={f.filename || 'media'} className="approval-media" />
                            ) : (
                              <div style={{ padding: 10, textAlign: 'center', fontSize: 11, color: '#fff' }}>
                                <FileText size={20} style={{ margin: '0 auto 4px' }} />
                                <div>{f.filename || 'Attachment'}</div>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Quick Action Footer */}
                  <div className="approval-actions" style={{ marginTop: 'auto' }}>
                    <button
                      type="button"
                      className="btn-dash-action"
                      style={{ fontSize: 12, padding: '5px 12px' }}
                      onClick={() => navigate('/approvals')}
                    >
                      <Eye size={13} />
                      <span>Review in Approvals</span>
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="empty-sub-state" style={{ padding: '60px 20px', textAlign: 'center' }}>
            <CalendarDays size={38} color="#0284c7" style={{ margin: '0 auto 12px', display: 'block' }} />
            <h4 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>
              {searchQuery ? `No campaigns matching "${searchQuery}"` : 'No content scheduled for this filter'}
            </h4>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
              Schedule daily posts, festival drops, and video ad creatives across all 100 client accounts.
            </p>
            {isAdmin && (
              <button
                type="button"
                className="btn-dash-primary"
                onClick={() => setShowCreateModal(true)}
                style={{ marginTop: 16 }}
              >
                <Plus size={15} />
                <span>Create Campaign Deliverable</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* 5. Create Content Modal */}
      {showCreateModal && (
        <CreateContentForm
          clients={clients}
          initialClientId={selectedClientId !== 'all' ? selectedClientId : clients[0]?._id}
          onClose={() => setShowCreateModal(false)}
          onCreated={() => {
            setShowCreateModal(false)
            loadData()
          }}
        />
      )}
    </div>
  )
}
