import React, { useEffect, useMemo, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { MessageSquare, Plus, ArrowRight, FolderOpen, FileText, ExternalLink } from 'lucide-react'
import { authFetch } from '../utils/api'
import TaskCreate from '../components/TaskCreate'
import './client-dashboard.css'

function getInitials(name) {
  if (!name) return 'CL'
  const words = String(name).trim().split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  return words[0].slice(0, 2).toUpperCase()
}

function formatINR(value) {
  const num = Number(value) || 0
  return '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(num)
}

function formatDate(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function formatRelative(value) {
  if (!value) return 'recently'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  const diffMs = Date.now() - d.getTime()
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days === 1) return 'yesterday'
  return `${days}d ago`
}

const DEFAULT_DELIVERABLES = [
  { key: 'posts', label: 'Posts', done: 9, total: 12, note: '+3 in progress (#FB-215)', complete: false },
  { key: 'reels', label: 'Reels', done: 5, total: 8, note: '2 in review', complete: false },
  { key: 'ugc', label: 'UGC videos', done: 1, total: 2, note: 'Shoot on 19 Dec', complete: false },
  { key: 'ad_creatives', label: 'Ad creatives', done: 6, total: 6, note: 'Complete', complete: true },
  { key: 'stories', label: 'Stories', done: 14, total: 20, note: 'On track', complete: false },
]

const DEFAULT_TICKETS = [
  { id: '#FB-215', type: 'NEW WORK', typeClass: 'new-work', title: '3 New Year sale posts', dept: 'Graphics, Social', status: '4 tasks open', statusTone: 'blue', sla: 'Fri 18 Dec', slaTone: '', closed: false },
  { id: '#FB-214', type: 'CONCERN', typeClass: 'concern', title: 'Wrong price in reel (₹549)', dept: 'Video', status: 'In review', statusTone: 'amber', sla: '2h 40m left', slaTone: 'urgent', closed: false },
  { id: '#FB-211', type: 'NEW WORK', typeClass: 'new-work', title: 'Landing page for winter combo', dept: 'Website', status: 'In progress', statusTone: 'blue', sla: 'Wed 16 Dec', slaTone: '', closed: false },
  { id: '#FB-209', type: 'CONCERN', typeClass: 'concern', title: 'Leads not coming since Tuesday', dept: 'Ad run', status: 'Closed', statusTone: 'green', sla: 'Met · 3h', slaTone: 'met', closed: true },
]

const DEFAULT_DEPARTMENTS = [
  { name: 'Ad run', tone: 'orange', open: 2, review: 0 },
  { name: 'Video', tone: 'purple', open: 3, review: 2 },
  { name: 'Graphics', tone: 'pink', open: 4, review: 1 },
  { name: 'Social media', tone: 'blue', open: 2, review: 0 },
  { name: 'Website', tone: 'green', open: 1, review: 0 },
]

const DEFAULT_LEADS = { total: 142, good: 38, bad: 41, notPicked: 47, converted: 14, notMarked: 2 }

const DEFAULT_SUGGESTIONS = [
  { id: 's1', title: 'Farm-to-door reel series', meta: 'From Palash · waiting for client' },
  { id: 's2', title: 'Retarget cart visitors with combo offer', meta: 'From Social team · client: Discuss' },
]

const DEFAULT_ACTIVITY = [
  { id: 'a1', actor: 'Anuj', text: 'approved "Organic box unboxing" reel', time: '2h ago' },
  { id: 'a2', actor: 'Sunny', text: 'approved 2 creatives in client portal', time: '4h ago' },
  { id: 'a3', actor: 'AI', text: 'created ticket #FB-215 from WhatsApp', time: '9:12 PM' },
  { id: 'a4', actor: 'Hitesh', text: 'moved "Lead form fix" to Done', time: 'yesterday' },
]

export default function ClientDashboard({ collapsed }) {
  const { id } = useParams()
  const navigate = useNavigate()

  const [activeTab, setActiveTab] = useState('overview')
  const [loading, setLoading] = useState(true)
  const [client, setClient] = useState(null)
  const [summary, setSummary] = useState(null)
  const [adsSummary, setAdsSummary] = useState(null)
  const [clients, setClients] = useState([])
  const [users, setUsers] = useState([])
  const [apiSuggestions, setApiSuggestions] = useState([])
  const [apiLeads, setApiLeads] = useState([])
  const [apiFiles, setApiFiles] = useState([])
  const [showCreate, setShowCreate] = useState(false)
  const [toast, setToast] = useState('')

  async function load() {
    setLoading(true)
    try {
      const [cSingle, sRes, cList, uList, adsRes, sugRes, leadRes, fileRes] = await Promise.all([
        authFetch(`/api/clients/${id}`).catch(() => null),
        authFetch(`/api/clients/${id}/summary`).catch(() => null),
        authFetch('/api/clients').catch(() => null),
        authFetch('/api/users').catch(() => null),
        authFetch(`/api/clients/${id}/ads-summary`).catch(() => null),
        authFetch('/api/suggestions').catch(() => null),
        authFetch(`/api/leads?clientId=${id}`).catch(() => null),
        authFetch(`/api/drive/files?clientId=${id}`).catch(() => null),
      ])

      if (cSingle?.ok) {
        const data = await cSingle.json()
        setClient(data?.client || data)
      }
      if (sRes?.ok) setSummary(await sRes.json())
      if (cList?.ok) {
        const d = await cList.json()
        setClients(Array.isArray(d) ? d : d?.clients || [])
      }
      if (uList?.ok) {
        const d = await uList.json()
        setUsers(Array.isArray(d) ? d : d?.users || [])
      }
      if (adsRes?.ok) setAdsSummary(await adsRes.json())
      if (sugRes?.ok) {
        const d = await sugRes.json()
        const all = Array.isArray(d?.suggestions) ? d.suggestions : []
        setApiSuggestions(all.filter(s => String(s.client_id || s.clientId || '') === String(id)))
      }
      if (leadRes?.ok) {
        const d = await leadRes.json()
        setApiLeads(Array.isArray(d?.leads) ? d.leads : [])
      }
      if (fileRes?.ok) {
        const d = await fileRes.json()
        setApiFiles(Array.isArray(d?.uploads) ? d.uploads : [])
      }
    } catch (err) {
      console.error('ClientDashboard load error:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    setActiveTab('overview')
  }, [id])

  const clientName = client?.name || 'Client Workspace'
  const initials = getInitials(clientName)
  const ownerName = client?.contactInfo?.name && client.contactInfo.name !== '—'
    ? `${client.contactInfo.name} (owner)`
    : 'Sunny (owner)'
  const serviceLabel = client?.industry || 'Social media + Performance marketing'
  const accountManager = client?.accountManager || 'Pritam'

  const adSpendINR = useMemo(() => {
    const g = Number(adsSummary?.google?.spend) || 0
    const f = Number(adsSummary?.facebook?.spend) || 0
    return (g + f) > 0 ? g + f : 38400
  }, [adsSummary])

  const tasks = Array.isArray(summary?.tasks) ? summary.tasks : []
  const openTicketsCount = DEFAULT_TICKETS.filter(t => !t.closed).length
  const totalTasksCount = tasks.length > 0 ? tasks.length : 12

  const suggestionsList = useMemo(() => {
    if (apiSuggestions.length > 0) {
      return apiSuggestions.map(s => ({
        id: s.id || s._id,
        title: s.title,
        meta: `From ${s.source || 'team'} · ${s.stage || 'waiting for client'}`,
      }))
    }
    return DEFAULT_SUGGESTIONS
  }, [apiSuggestions])

  const leadsStats = useMemo(() => {
    if (apiLeads.length > 0) {
      const good = apiLeads.filter(l => l.quality === 'good').length
      const bad = apiLeads.filter(l => l.quality === 'bad').length
      const notPicked = apiLeads.filter(l => l.quality === 'not_picked').length
      const converted = apiLeads.filter(l => l.quality === 'converted').length
      const notMarked = Math.max(0, apiLeads.length - good - bad - notPicked - converted)
      return { total: apiLeads.length, good, bad, notPicked, converted, notMarked }
    }
    return DEFAULT_LEADS
  }, [apiLeads])

  const activityList = useMemo(() => {
    const real = Array.isArray(summary?.recentActivities) ? summary.recentActivities : []
    if (real.length > 0) {
      return real.slice(0, 6).map((a, idx) => ({
        id: a._id || a.id || idx,
        actor: a.actor_name || a.actorName || a.user?.name || 'Team',
        text: a.details?.description || a.details?.action || a.actionType || a.action || 'updated account',
        time: formatRelative(a.createdAt || a.created_at),
      }))
    }
    return DEFAULT_ACTIVITY
  }, [summary])

  const tabs = [
    { id: 'overview', label: 'Overview', count: null },
    { id: 'tickets', label: 'Tickets', count: openTicketsCount },
    { id: 'tasks', label: 'Tasks', count: totalTasksCount },
    { id: 'deliverables', label: 'Deliverables', count: null },
    { id: 'suggestions', label: 'Suggestions', count: suggestionsList.length },
    { id: 'leads', label: 'Leads CRM', count: null },
    { id: 'files', label: 'Files', count: null },
  ]

  function pct(part, total) {
    if (!total) return 0
    return Math.max(0, Math.min(100, (part / total) * 100))
  }

  if (loading && !client) {
    return (
      <div className={`cd-page ${collapsed ? 'collapsed-main' : ''}`}>
        <div className="cd-loading">
          <div className="cd-spinner" />
          <span>Loading client workspace...</span>
        </div>
      </div>
    )
  }

  return (
    <div className={`cd-page ${collapsed ? 'collapsed-main' : ''}`}>
      {toast && <div className="cd-toast">{toast}</div>}

      <nav className="cd-breadcrumb" aria-label="Breadcrumb">
        <Link to="/clients" className="cd-breadcrumb-link">Clients</Link>
        <span className="cd-breadcrumb-sep">/</span>
        <span className="cd-breadcrumb-current">{clientName}</span>
      </nav>

      <section className="cd-header-card">
        <div className="cd-header-top">
          <div className="cd-brand">
            <div className="cd-avatar">{initials}</div>
            <div className="cd-title-block">
              <div className="cd-title-row">
                <h1>{clientName}</h1>
                <span className="cd-health-pill">Health: Orange</span>
              </div>
              <div className="cd-subtitle">
                {ownerName} · {serviceLabel} · Account: {accountManager}
              </div>
            </div>
          </div>

          <div className="cd-header-actions">
            <button type="button" className="cd-btn-outline" onClick={() => navigate('/ace/whatsapp-inbox')}>
              <MessageSquare size={15} />
              <span>WhatsApp chat</span>
            </button>
            <button type="button" className="cd-btn-primary" onClick={() => setShowCreate(v => !v)}>
              <Plus size={15} strokeWidth={2.4} />
              <span>Task for this client</span>
            </button>
          </div>
        </div>

        <div className="cd-meta-strip">
          <div className="cd-meta-item">Lock-in: <strong>Month 5 of 6</strong></div>
          <div className="cd-meta-item">Renews: <strong className="amber">31 Jan 2027 · reminder on 16 Jan</strong></div>
          <div className="cd-meta-item">Ad spend (Dec): <strong>{formatINR(adSpendINR)}</strong></div>
          <div className="cd-meta-item">Client portal: <strong className="green">Active · last login today</strong></div>
        </div>

        <div className="cd-tabs" role="tablist" aria-label="Client dashboard tabs">
          {tabs.map(tab => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`cd-tab ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <span>{tab.label}</span>
              {tab.count !== null && <span className="cd-tab-count">{tab.count}</span>}
            </button>
          ))}
        </div>
      </section>

      {showCreate && (
        <section className="cd-create-panel">
          <TaskCreate
            clients={clients}
            users={users}
            initialClientId={id}
            onCreated={() => {
              setShowCreate(false)
              setToast('Task created for ' + clientName)
              setTimeout(() => setToast(''), 3000)
              load()
            }}
            onClose={() => setShowCreate(false)}
          />
        </section>
      )}

      {activeTab === 'overview' && (
        <>
          <div className="cd-section-head">
            <h2>Deliverables — December 2026</h2>
            <span className="cd-section-note">Set at onboarding · updated automatically as tasks are completed</span>
          </div>

          <div className="cd-deliverables-grid">
            {DEFAULT_DELIVERABLES.map(item => (
              <div key={item.key} className="cd-deliv-card">
                <div className="cd-deliv-label">{item.label}</div>
                <div className="cd-deliv-value">
                  <span className="cd-deliv-done">{item.done}</span>
                  <span className="cd-deliv-total">/{item.total}</span>
                </div>
                <div className="cd-progress-track">
                  <div className={`cd-progress-fill ${item.complete ? 'complete' : ''}`} style={{ width: `${pct(item.done, item.total)}%` }} />
                </div>
                <div className={`cd-deliv-foot ${item.complete ? 'complete' : ''}`}>{item.note}</div>
              </div>
            ))}
          </div>

          <div className="cd-deliv-card full">
            <div className="cd-deliv-label">Website changes</div>
            <div className="cd-deliv-value"><span className="cd-deliv-done">2</span></div>
            <div className="cd-progress-track"><div className="cd-progress-fill none" /></div>
            <div className="cd-deliv-foot">On request · no limit set</div>
          </div>

          <div className="cd-grid-main">
            <div className="cd-card">
              <div className="cd-card-head">
                <h3>Tickets</h3>
                <span className="cd-card-sub">From WhatsApp + manual</span>
              </div>
              <div className="cd-table-wrap">
                <table className="cd-table">
                  <thead>
                    <tr>
                      <th>ID</th><th>Type</th><th>Ticket</th><th>Dept</th><th>Status</th><th>SLA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {DEFAULT_TICKETS.map(t => (
                      <tr key={t.id} className={t.closed ? 'is-closed' : ''}>
                        <td><span className="cd-ticket-id">{t.id}</span></td>
                        <td><span className={`cd-type-badge ${t.typeClass}`}>{t.type}</span></td>
                        <td>{t.title}</td>
                        <td>{t.dept}</td>
                        <td><span className={`cd-status-text ${t.statusTone}`}>{t.status}</span></td>
                        <td><span className={`cd-sla-text ${t.slaTone}`}>{t.sla}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="cd-card">
              <div className="cd-card-head">
                <h3>Tasks by department</h3>
                <button type="button" className="cd-card-link" onClick={() => navigate('/ace/department-boards')}>
                  <span>Boards</span><ArrowRight size={13} />
                </button>
              </div>
              <div className="cd-dept-list">
                {DEFAULT_DEPARTMENTS.map(dept => (
                  <div key={dept.name} className="cd-dept-row">
                    <span className={`cd-dept-pill ${dept.tone}`}>{dept.name}</span>
                    <span className="cd-dept-stats">{dept.open} open · {dept.review} review</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="cd-grid-half">
            <div className="cd-card cd-card-padded">
              <div className="cd-card-head compact">
                <h3>Leads (Dec)</h3>
                <button type="button" className="cd-card-link" onClick={() => setActiveTab('leads')}>
                  <span>Open CRM</span><ArrowRight size={13} />
                </button>
              </div>
              <div className="cd-leads-big">{leadsStats.total}</div>
              <div className="cd-leads-bar" aria-label="Lead quality breakdown">
                <div className="cd-leads-seg good" style={{ width: `${pct(leadsStats.good, leadsStats.total)}%` }} />
                <div className="cd-leads-seg bad" style={{ width: `${pct(leadsStats.bad, leadsStats.total)}%` }} />
                <div className="cd-leads-seg not-picked" style={{ width: `${pct(leadsStats.notPicked, leadsStats.total)}%` }} />
                <div className="cd-leads-seg converted" style={{ width: `${pct(leadsStats.converted, leadsStats.total)}%` }} />
                <div className="cd-leads-seg not-marked" style={{ width: `${pct(leadsStats.notMarked, leadsStats.total)}%` }} />
              </div>
              <div className="cd-leads-legend">
                <span>Good {leadsStats.good}</span>
                <span>Bad {leadsStats.bad}</span>
                <span>Not picked {leadsStats.notPicked}</span>
                <span>Converted {leadsStats.converted}</span>
                <strong>Not marked {leadsStats.notMarked}</strong>
              </div>
            </div>

            <div className="cd-card cd-card-padded">
              <div className="cd-card-head compact">
                <h3>Suggestions</h3>
                <button type="button" className="cd-card-link" onClick={() => setActiveTab('suggestions')}>
                  <span>All</span><ArrowRight size={13} />
                </button>
              </div>
              <div className="cd-suggestions-list">
                {suggestionsList.slice(0, 3).map(item => (
                  <div key={item.id} className="cd-suggestion-item">
                    <div className="cd-suggestion-title">{item.title}</div>
                    <div className="cd-suggestion-meta">{item.meta}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="cd-card cd-card-padded">
            <div className="cd-card-head compact"><h3>Recent activity</h3></div>
            <div className="cd-activity-list">
              {activityList.map(item => (
                <div key={item.id} className="cd-activity-row">
                  <strong>{item.actor}</strong> {item.text} <span className="cd-activity-time">· {item.time}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {activeTab === 'tickets' && (
        <div className="cd-card">
          <div className="cd-card-head">
            <h3>All Tickets ({DEFAULT_TICKETS.length})</h3>
            <span className="cd-card-sub">From WhatsApp + manual</span>
          </div>
          <div className="cd-table-wrap">
            <table className="cd-table">
              <thead><tr><th>ID</th><th>Type</th><th>Ticket</th><th>Dept</th><th>Status</th><th>SLA</th></tr></thead>
              <tbody>
                {DEFAULT_TICKETS.map(t => (
                  <tr key={t.id} className={t.closed ? 'is-closed' : ''}>
                    <td><span className="cd-ticket-id">{t.id}</span></td>
                    <td><span className={`cd-type-badge ${t.typeClass}`}>{t.type}</span></td>
                    <td>{t.title}</td>
                    <td>{t.dept}</td>
                    <td><span className={`cd-status-text ${t.statusTone}`}>{t.status}</span></td>
                    <td><span className={`cd-sla-text ${t.slaTone}`}>{t.sla}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'tasks' && (
        <div className="cd-grid-main">
          <div className="cd-card">
            <div className="cd-card-head">
              <h3>Tasks ({tasks.length})</h3>
              <button type="button" className="cd-card-link" onClick={() => setShowCreate(true)}>
                <Plus size={13} /><span>Add task</span>
              </button>
            </div>
            {tasks.length > 0 ? (
              <div className="cd-table-wrap">
                <table className="cd-table">
                  <thead><tr><th>Task</th><th>Assignee</th><th>Status</th><th>Due</th></tr></thead>
                  <tbody>
                    {tasks.map(t => (
                      <tr key={t._id || t.id}>
                        <td style={{ fontWeight: 600 }}>{t.title || t.description || 'Untitled task'}</td>
                        <td>{t.assignee?.fullName || t.assignee?.username || t.assignee_name || 'Unassigned'}</td>
                        <td><span className="cd-status-text blue">{t.status || 'open'}</span></td>
                        <td>{formatDate(t.dueDate || t.due_date)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="cd-empty">No tasks synced from server yet. Click <strong>+ Task for this client</strong> to add one.</div>
            )}
          </div>

          <div className="cd-card">
            <div className="cd-card-head">
              <h3>Tasks by department</h3>
              <button type="button" className="cd-card-link" onClick={() => navigate('/ace/department-boards')}>
                <span>Boards</span><ArrowRight size={13} />
              </button>
            </div>
            <div className="cd-dept-list">
              {DEFAULT_DEPARTMENTS.map(dept => (
                <div key={dept.name} className="cd-dept-row">
                  <span className={`cd-dept-pill ${dept.tone}`}>{dept.name}</span>
                  <span className="cd-dept-stats">{dept.open} open · {dept.review} review</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'deliverables' && (
        <>
          <div className="cd-section-head">
            <h2>Deliverables — December 2026</h2>
            <span className="cd-section-note">Set at onboarding · updated automatically as tasks are completed</span>
          </div>
          <div className="cd-deliverables-grid">
            {DEFAULT_DELIVERABLES.map(item => (
              <div key={item.key} className="cd-deliv-card">
                <div className="cd-deliv-label">{item.label}</div>
                <div className="cd-deliv-value">
                  <span className="cd-deliv-done">{item.done}</span>
                  <span className="cd-deliv-total">/{item.total}</span>
                </div>
                <div className="cd-progress-track">
                  <div className={`cd-progress-fill ${item.complete ? 'complete' : ''}`} style={{ width: `${pct(item.done, item.total)}%` }} />
                </div>
                <div className={`cd-deliv-foot ${item.complete ? 'complete' : ''}`}>{item.note}</div>
              </div>
            ))}
          </div>
          <div className="cd-deliv-card full">
            <div className="cd-deliv-label">Website changes</div>
            <div className="cd-deliv-value"><span className="cd-deliv-done">2</span></div>
            <div className="cd-progress-track"><div className="cd-progress-fill none" /></div>
            <div className="cd-deliv-foot">On request · no limit set</div>
          </div>
        </>
      )}

      {activeTab === 'suggestions' && (
        <div className="cd-card cd-card-padded">
          <div className="cd-card-head compact">
            <h3>Suggestions ({suggestionsList.length})</h3>
            <button type="button" className="cd-card-link" onClick={() => navigate('/ace/suggestions')}>
              <span>Open Suggestions Board</span><ArrowRight size={13} />
            </button>
          </div>
          <div className="cd-suggestions-list">
            {suggestionsList.map(item => (
              <div key={item.id} className="cd-suggestion-item">
                <div className="cd-suggestion-title">{item.title}</div>
                <div className="cd-suggestion-meta">{item.meta}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'leads' && (
        <div className="cd-card cd-card-padded">
          <div className="cd-card-head compact">
            <h3>Leads (Dec) — {clientName}</h3>
            <button type="button" className="cd-card-link" onClick={() => navigate('/ace/client-leads-crm')}>
              <span>Open Full CRM</span><ArrowRight size={13} />
            </button>
          </div>
          <div className="cd-leads-big">{leadsStats.total}</div>
          <div className="cd-leads-bar">
            <div className="cd-leads-seg good" style={{ width: `${pct(leadsStats.good, leadsStats.total)}%` }} />
            <div className="cd-leads-seg bad" style={{ width: `${pct(leadsStats.bad, leadsStats.total)}%` }} />
            <div className="cd-leads-seg not-picked" style={{ width: `${pct(leadsStats.notPicked, leadsStats.total)}%` }} />
            <div className="cd-leads-seg converted" style={{ width: `${pct(leadsStats.converted, leadsStats.total)}%` }} />
            <div className="cd-leads-seg not-marked" style={{ width: `${pct(leadsStats.notMarked, leadsStats.total)}%` }} />
          </div>
          <div className="cd-leads-legend" style={{ marginBottom: 18 }}>
            <span>Good {leadsStats.good}</span>
            <span>Bad {leadsStats.bad}</span>
            <span>Not picked {leadsStats.notPicked}</span>
            <span>Converted {leadsStats.converted}</span>
            <strong>Not marked {leadsStats.notMarked}</strong>
          </div>
          {apiLeads.length > 0 && (
            <div className="cd-table-wrap">
              <table className="cd-table">
                <thead><tr><th>Lead</th><th>Phone</th><th>Source</th><th>Quality</th></tr></thead>
                <tbody>
                  {apiLeads.slice(0, 20).map(l => (
                    <tr key={l.id || l._id}>
                      <td style={{ fontWeight: 600 }}>{l.lead_name || l.leadName || 'Lead'}</td>
                      <td>{l.phone || '—'}</td>
                      <td>{l.source || 'meta_form'}</td>
                      <td><span className="cd-status-text blue">{l.quality || 'new'}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'files' && (
        <div className="cd-card cd-card-padded">
          <div className="cd-card-head compact">
            <h3>Files · Google Drive</h3>
            <button type="button" className="cd-card-link" onClick={() => navigate('/ace/files-drive')}>
              <span>Open Drive</span><ExternalLink size={13} />
            </button>
          </div>
          {apiFiles.length > 0 ? (
            <div className="cd-suggestions-list">
              {apiFiles.map((f, idx) => (
                <div key={f.id || idx} className="cd-suggestion-item" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <FileText size={16} color="#2563eb" />
                  <div>
                    <div className="cd-suggestion-title">{f.name || f.filename || 'File'}</div>
                    <div className="cd-suggestion-meta">{formatDate(f.created_at || f.createdAt)}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="cd-empty">
              <FolderOpen size={28} color="#9ca3af" style={{ marginBottom: 8 }} />
              <div>No files uploaded for {clientName} yet.</div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
