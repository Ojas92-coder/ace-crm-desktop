import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ShieldCheck,
  Plus,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Building2,
  XCircle,
  FileCheck,
  Search,
  SlidersHorizontal,
  ChevronRight
} from 'lucide-react'
import { authFetch } from '../utils/api'
import ApprovalCard from '../components/ApprovalCard'
import AddApprovalForm from '../components/AddApprovalForm'
import auth from '../utils/auth'
import './approvals.css'
import '../components/dashboard.css'

function formatNumber(value) {
  if (value === null || value === undefined || value === '') return '0'
  return new Intl.NumberFormat().format(Number(value) || 0)
}

export default function Approvals({ collapsed }) {
  const navigate = useNavigate()
  const [tasks, setTasks] = useState([])
  const [creativeApprovals, setCreativeApprovals] = useState([])
  const [clients, setClients] = useState([])
  const [stageFilter, setStageFilter] = useState('all')
  const [busyApprovalId, setBusyApprovalId] = useState(null)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [filterStatus, setFilterStatus] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')

  async function load() {
    setLoading(true)
    try {
      const [tres, cres, ares] = await Promise.all([
        authFetch('/api/tasks?scope=approvals'),
        authFetch('/api/clients'),
        authFetch('/api/approvals'),
      ])
      if (!tres.ok) throw new Error('Failed to load tasks')
      if (!cres.ok) throw new Error('Failed to load clients')
      const rawT = await tres.json()
      const rawC = await cres.json()
      const rawA = ares.ok ? await ares.json() : {}
      const tlist = Array.isArray(rawT) ? rawT : (rawT?.tasks || [])
      const clist = Array.isArray(rawC) ? rawC : (rawC?.clients || [])
      const alist = Array.isArray(rawA?.approvals) ? rawA.approvals : (Array.isArray(rawA) ? rawA : [])
      setTasks(tlist)
      setClients(clist)
      setCreativeApprovals(alist)
    } catch (e) {
      console.error('Approvals fetch error:', e)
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

  const current = auth.getUser()
  const roles = current?.roles || (current?.role ? [current.role] : [])
  const isAdmin = roles.some(r => typeof r === 'string' && ['admin', 'superadmin', 'founder', 'operations'].includes(r.toLowerCase()))

  const stepCounts = useMemo(() => {
    const map = {
      step_1_dept_manager: 0,
      step_2_sm_assistant: 0,
      step_3_final_check: 0,
      client_approval: 0,
      rejected: 0,
      approved: 0,
    }
    creativeApprovals.forEach((a) => {
      const st = a.current_stage || 'step_1_dept_manager'
      if (map[st] !== undefined) map[st] += 1
    })
    return map
  }, [creativeApprovals])

  const filteredCreative = useMemo(() => {
    return creativeApprovals.filter((a) => {
      if (stageFilter !== 'all' && a.current_stage !== stageFilter) return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const match = [a.task_title, a.client_name, a.assignee_name, a.file_name]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
        if (!match) return false
      }
      return true
    })
  }, [creativeApprovals, stageFilter, searchQuery])

  async function handleAdvanceStage(approvalId) {
    setBusyApprovalId(approvalId)
    try {
      const res = await authFetch(`/api/approvals/${approvalId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comment: 'Approved & advanced stage' }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.error || d.message || 'Could not approve stage')
      }
      await load()
      window.dispatchEvent(new Event('ace-mywork-updated'))
      window.dispatchEvent(new Event('ace-donetoday-updated'))
    } catch (err) {
      alert(err.message || 'Approve failed')
    } finally {
      setBusyApprovalId(null)
    }
  }

  async function handleRejectStage(approvalId) {
    const reason = window.prompt('Enter changes needed / rejection reason:')
    if (!reason || !reason.trim()) return
    setBusyApprovalId(approvalId)
    try {
      const res = await authFetch(`/api/approvals/${approvalId}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comment: reason.trim() }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.error || d.message || 'Could not reject stage')
      }
      await load()
      window.dispatchEvent(new Event('ace-mywork-updated'))
    } catch (err) {
      alert(err.message || 'Reject failed')
    } finally {
      setBusyApprovalId(null)
    }
  }

  const pendingCount = tasks.filter(t => ['new', 'in_progress', 'completed'].includes((t.status || '').toLowerCase())).length
  const approvedCount = tasks.filter(t => (t.status || '').toLowerCase() === 'approved').length
  const rejectedCount = tasks.filter(t => (t.status || '').toLowerCase() === 'rejected').length
  const approvalRate = tasks.length ? Math.round((approvedCount / tasks.length) * 100) : 0
  const activeClientCount = new Set(tasks.map(t => t.clientId?._id || t.clientId || 'unassigned')).size

  // Filter tasks by status tab and search term
  const filteredTasks = useMemo(() => {
    return tasks.filter(t => {
      // Status filter
      const st = (t.status || '').toLowerCase()
      if (filterStatus === 'pending') {
        if (!['new', 'in_progress', 'completed'].includes(st)) return false
      } else if (filterStatus === 'approved') {
        if (st !== 'approved') return false
      } else if (filterStatus === 'rejected') {
        if (st !== 'rejected') return false
      }

      // Search filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim()
        const titleMatch = (t.title || '').toLowerCase().includes(query)
        const descMatch = (t.description || '').toLowerCase().includes(query)
        const clientMatch = (t.clientId?.name || '').toLowerCase().includes(query)
        const fileMatch = (t.attachments || []).some(a => (a.filename || a.url || '').toLowerCase().includes(query))
        if (!titleMatch && !descMatch && !clientMatch && !fileMatch) return false
      }

      return true
    })
  }, [tasks, filterStatus, searchQuery])

  // Group tasks by client
  const clientGroups = useMemo(() => {
    const grouped = {}
    filteredTasks.forEach(t => {
      const clientId = t.clientId?._id || t.clientId || 'unassigned'
      const clientName = t.clientId?.name || 'Unassigned'
      if (!grouped[clientId]) {
        grouped[clientId] = { id: clientId, name: clientName, tasks: [] }
      }
      grouped[clientId].tasks.push(t)
    })
    return Object.values(grouped).sort((a, b) => a.name.localeCompare(b.name))
  }, [filteredTasks])

  const filterTabs = useMemo(() => ([
    { key: 'all', label: 'All Reviews', icon: FileCheck, count: tasks.length },
    { key: 'pending', label: 'Pending', icon: Clock, count: pendingCount },
    { key: 'approved', label: 'Approved', icon: CheckCircle2, count: approvedCount },
    { key: 'rejected', label: 'Rejected', icon: XCircle, count: rejectedCount }
  ]), [tasks.length, pendingCount, approvedCount, rejectedCount])

  return (
    <div className={`approvals-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* 1. Universal Page Header */}
      <header className="page-header-v2">
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Quality Gate & Approvals</h1>
            <span className="page-count-badge">{tasks.length} SUBMISSIONS</span>
          </div>
          <p className="page-subtitle">
            Review creative deliverables, scripts, and production assets with client-level sign-offs
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-dash-action"
            onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))}
            title="Ask Ace AI to audit approvals"
          >
            <Sparkles size={15} strokeWidth={2.4} color="#f59e0b" />
            <span>✦ Ask Ace AI</span>
          </button>

          <button
            type="button"
            className="btn-dash-action"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Refresh approvals"
          >
            <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
            <span>Refresh</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              className="btn-dash-primary"
              onClick={() => setShowForm(true)}
            >
              <Plus size={16} strokeWidth={2.5} />
              <span>Add Approval</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. Top Executive KPI Ribbon (Zero Double-Padding) */}
      <section className="dash-kpi-ribbon" style={{ marginBottom: 24 }}>
        <div className={`kpi-card card-rose ${pendingCount > 0 ? 'kpi-alert-pulse' : ''}`}>
          <div className="kpi-icon-wrap icon-rose">
            <Clock size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Pending Review Queue</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{pendingCount}</span>
              {pendingCount > 0 ? (
                <span className="kpi-sub-badge badge-danger">Action Required</span>
              ) : (
                <span className="kpi-sub-badge badge-success">Queue Clear</span>
              )}
            </div>
            <span className="kpi-footer-note">Waiting for team or client feedback</span>
          </div>
        </div>

        <div className="kpi-card card-emerald">
          <div className="kpi-icon-wrap icon-emerald">
            <CheckCircle2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Approved Deliverables</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{approvedCount}</span>
              <span className="kpi-sub-badge badge-emerald">{approvalRate}% Pass Rate</span>
            </div>
            <span className="kpi-footer-note">Signed-off & approved for publish</span>
          </div>
        </div>

        <div className="kpi-card card-purple">
          <div className="kpi-icon-wrap icon-purple">
            <Building2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Active Client Accounts</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{activeClientCount}</span>
              <span className="kpi-sub-badge badge-purple">In Review Flow</span>
            </div>
            <span className="kpi-footer-note">Clients with live approval items</span>
          </div>
        </div>

        <div className="kpi-card card-indigo">
          <div className="kpi-icon-wrap icon-indigo">
            <XCircle size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Revisions Requested</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{rejectedCount}</span>
              <span className="kpi-sub-badge badge-active">{tasks.length} total</span>
            </div>
            <span className="kpi-footer-note">Deliverables requiring redrafts</span>
          </div>
        </div>
      </section>

      {/* 2b. PDF Page 10: 4-Step Creative Approval Pipeline Stepper */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
          gap: 10,
          marginBottom: 18,
        }}
      >
        {[
          { key: 'step_1_dept_manager', step: 'STEP 1', title: 'Department manager', sub: 'Manager review', color: '#6366f1' },
          { key: 'step_2_sm_assistant', step: 'STEP 2', title: 'Social media assistant', sub: 'Brand & captions', color: '#8b5cf6' },
          { key: 'step_3_final_check', step: 'STEP 3', title: 'Final check', sub: 'Send to client gate', color: '#f59e0b' },
          { key: 'client_approval', step: 'CLIENT', title: 'Client approval', sub: 'Portal + WhatsApp', color: '#10b981' },
          { key: 'rejected', step: 'RETURNED', title: 'Changes or rejected', sub: 'Back with employee', color: '#ef4444' },
        ].map((st) => {
          const active = stageFilter === st.key
          return (
            <button
              key={st.key}
              type="button"
              onClick={() => setStageFilter(active ? 'all' : st.key)}
              className="card"
              style={{
                textAlign: 'left',
                padding: '12px 14px',
                cursor: 'pointer',
                borderColor: active ? st.color : 'var(--border)',
                background: active ? 'rgba(79, 70, 229, 0.08)' : 'var(--card)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, color: st.color }}>{st.step}</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>{st.title}</div>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>{st.sub}</div>
              </div>
              <span style={{ fontSize: 18, fontWeight: 800, color: st.color }}>{stepCounts[st.key] || 0}</span>
            </button>
          )
        })}
      </div>

      {/* Creative Approvals Queue (if any items in creative_approvals) */}
      {filteredCreative.length > 0 && (
        <div className="card" style={{ padding: 18, marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
              Multi-Step Creative Approvals ({filteredCreative.length})
            </h3>
            {stageFilter !== 'all' && (
              <button type="button" className="btn-dash-action" onClick={() => setStageFilter('all')}>
                Show All Steps
              </button>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {filteredCreative.map((a) => {
              const stages = ['step_1_dept_manager', 'step_2_sm_assistant', 'step_3_final_check', 'client_approval']
              const curIdx = stages.indexOf(a.current_stage)
              const isDone = a.current_stage === 'approved'
              const isRet = a.current_stage === 'rejected'
              return (
                <div
                  key={a.id}
                  style={{
                    padding: 14,
                    borderRadius: 10,
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <div style={{ flex: '1 1 320px' }}>
                    <div style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 700 }}>
                      {a.client_name || 'Client'} • {a.assignee_name || 'Team'}
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', marginTop: 2 }}>
                      {a.task_title || `Approval #${a.id}`}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                      {['Manager', 'SM assistant', 'Final check', 'Client'].map((lbl, idx) => {
                        const passed = isDone || (curIdx > idx)
                        const currentStep = !isDone && !isRet && curIdx === idx
                        return (
                          <span
                            key={lbl}
                            style={{
                              padding: '3px 8px',
                              borderRadius: 999,
                              fontSize: 10,
                              fontWeight: 700,
                              background: passed
                                ? 'rgba(16,185,129,0.14)'
                                : currentStep
                                ? 'rgba(79,70,229,0.16)'
                                : 'var(--card)',
                              color: passed ? '#10b981' : currentStep ? 'var(--accent)' : 'var(--muted)',
                              border: '1px solid var(--border)',
                            }}
                          >
                            {passed ? '✓ ' : ''}{lbl}
                          </span>
                        )
                      })}
                    </div>
                  </div>
                  {!isDone && !isRet && (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="btn-dash-action"
                        disabled={busyApprovalId === a.id}
                        onClick={() => handleRejectStage(a.id)}
                        style={{ color: '#ef4444' }}
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        className="btn-dash-primary"
                        disabled={busyApprovalId === a.id}
                        onClick={() => handleAdvanceStage(a.id)}
                      >
                        {a.current_stage === 'step_3_final_check' ? 'Send to client' : 'Approve Step →'}
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* 3. Main Approvals Panel */}
      <section className="approvals-panel">
        <div className="approvals-panel-head">
          <div>
            <h2>Client Deliverable Approval Queue</h2>
            <p>Grouped by client for quick review, status scanning, and approval action.</p>
          </div>

          <div className="approvals-controls-row">
            {/* Real-time search */}
            <div className="approvals-search-box">
              <Search size={14} color="var(--muted)" />
              <input
                type="text"
                placeholder="Search reviews or deliverables..."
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

            {/* Filter Tabs */}
            <div className="approval-filters">
              {filterTabs.map(tab => {
                const IconComponent = tab.icon
                return (
                  <button
                    key={tab.key}
                    className={`filter-tab ${filterStatus === tab.key ? 'active' : ''}`}
                    onClick={() => setFilterStatus(tab.key)}
                  >
                    <IconComponent size={13} strokeWidth={2.2} />
                    <span>{tab.label}</span>
                    <span className="pill-count">{formatNumber(tab.count)}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <div className="approvals-list">
          {loading ? (
            <div className="dash-loading-card" style={{ padding: '60px 20px' }}>
              <div className="dash-spinner"></div>
              <p>Loading approvals pipeline...</p>
            </div>
          ) : clientGroups.length > 0 ? (
            clientGroups.map(group => {
              const openCount = group.tasks.filter(t => ['new', 'in_progress'].includes((t.status || '').toLowerCase())).length
              return (
                <div key={group.id} className="client-approval-section">
                  <div className="client-section-header">
                    <div className="client-section-header-left">
                      <div className="client-avatar-badge">
                        <Building2 size={18} />
                      </div>
                      <div>
                        <h3 className="client-section-title">{group.name}</h3>
                        <p>
                          {openCount} open review item{openCount !== 1 ? 's' : ''}
                          {openCount === 0 && ' — all up to date'}
                        </p>
                      </div>
                    </div>
                    <span className="client-task-count">
                      {group.tasks.length} item{group.tasks.length !== 1 ? 's' : ''}
                    </span>
                  </div>

                  <div className="client-approvals-container">
                    {group.tasks.map(t => (
                      <ApprovalCard
                        key={t._id}
                        task={t}
                        onUpdated={load}
                      />
                    ))}
                  </div>
                </div>
              )
            })
          ) : (
            <div className="empty-sub-state" style={{ padding: '60px 20px', textAlign: 'center' }}>
              <CheckCircle2 size={38} color="#10b981" style={{ margin: '0 auto 12px', display: 'block' }} />
              <h4 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>
                {searchQuery
                  ? `No deliverables matching "${searchQuery}"`
                  : filterStatus === 'all'
                  ? 'All approvals completed'
                  : `No ${filterStatus} approvals found`}
              </h4>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
                {searchQuery
                  ? 'Try searching with a different term or clearing the search box.'
                  : 'The approval queue is completely clear and on schedule.'}
              </p>
              {searchQuery && (
                <button
                  type="button"
                  className="btn-dash-action"
                  onClick={() => setSearchQuery('')}
                  style={{ marginTop: 14 }}
                >
                  Clear Search Filter
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 4. Review Pipeline Snapshot Breakdown Bar */}
      <section className="approvals-panel compact" style={{ marginTop: 24 }}>
        <div className="approvals-panel-head">
          <div>
            <h2>Review Pipeline Snapshot</h2>
            <p>Live percentage distribution across pending, approved, and revision statuses.</p>
          </div>
        </div>
        <div className="approval-breakdown">
          {filterTabs.slice(1).map(tab => {
            const width = tasks.length ? Math.round((tab.count / tasks.length) * 100) : 0
            return (
              <div key={tab.key} className="approval-breakdown-row">
                <div className="approval-breakdown-name">{tab.label}</div>
                <div className="approval-breakdown-bar">
                  <div className={`approval-breakdown-fill ${tab.key}`} style={{ width: `${width}%` }} />
                </div>
                <div className="approval-breakdown-count">{formatNumber(tab.count)} ({width}%)</div>
              </div>
            )
          })}
        </div>
      </section>

      {showForm && (
        <AddApprovalForm
          clients={clients}
          onClose={() => setShowForm(false)}
          onCreated={() => {
            setShowForm(false)
            load()
          }}
        />
      )}
    </div>
  )
}
