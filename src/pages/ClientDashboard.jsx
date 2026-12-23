import React, { useEffect, useMemo, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { MessageSquare, Plus, ArrowRight, ArrowLeft } from 'lucide-react'
import { authFetch } from '../utils/api'
import TaskCreate from '../components/TaskCreate'
import TaskAttachmentsBar from '../components/TaskAttachmentsBar'
import './client-detail.css'

const CORE_DEPTS = [
  { key: 'ad_run', label: 'Ad run', match: /ad[\s_-]*run|paid[\s_-]*media/i },
  { key: 'video', label: 'Video', match: /video/i },
  { key: 'graphics', label: 'Graphics', match: /graphic/i },
  { key: 'social_media', label: 'Social media', match: /social/i },
  { key: 'website', label: 'Website', match: /web|it[\s_&-]*tech|tech/i },
]

function getInitials(name = 'CL') {
  const parts = String(name || 'CL').trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

function formatShortDate(val) {
  if (!val) return '—'
  const d = new Date(val)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })
}

function formatRelative(val) {
  if (!val) return ''
  const d = new Date(val)
  if (Number.isNaN(d.getTime())) return ''
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000)
  if (diffMin < 1) return 'just now'
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
}

export default function ClientDashboard({ collapsed }) {
  const { id } = useParams()
  const navigate = useNavigate()

  const [activeTab, setActiveTab] = useState('overview')
  const [data, setData] = useState(null)
  const [adsSummary, setAdsSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)

  const monthKey = useMemo(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  }, [])

  const monthLabel = useMemo(
    () => new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' }),
    []
  )
  const monthShort = useMemo(() => new Date().toLocaleString('en-US', { month: 'short' }), [])

  async function loadDashboard() {
    try {
      const [dashRes, adsRes] = await Promise.all([
        authFetch(`/api/clients/${id}/dashboard?monthKey=${monthKey}`),
        authFetch(`/api/clients/${id}/ads-summary`),
      ])
      if (dashRes.ok) {
        setData(await dashRes.json())
      }
      if (adsRes.ok) {
        setAdsSummary(await adsRes.json())
      }
    } catch (err) {
      console.error('ClientDashboard load error:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDashboard()
  }, [id])

  const client = data?.client || {}
  const tasks = data?.tasks || []
  const tickets = data?.tickets || []
  const deliverablesRows = data?.deliverables || []
  const suggestions = data?.suggestions || []
  const leads = data?.leadsSummary || { total: 0, good: 0, bad: 0, not_picked: 0, converted: 0, unmarked: 0 }
  const files = data?.files || []
  const recentActivity = data?.recentActivity || []

  // Compute Deliverable Cards (combine client_deliverables targets with real task counts)
  const deliverables = useMemo(() => {
    const findRow = (cat) =>
      deliverablesRows.find((d) => String(d.category || '').toLowerCase().includes(cat.toLowerCase()))

    const countTasks = (matcher) => {
      const matched = tasks.filter(matcher)
      const done = matched.filter(
        (t) => t.board_column === 'done' || ['completed', 'approved'].includes(String(t.status || '').toLowerCase())
      ).length
      const inReview = matched.filter((t) => t.board_column === 'in_review').length
      const inProgress = matched.filter((t) => t.board_column === 'in_progress').length
      return { total: matched.length, done, inReview, inProgress }
    }

    const postsStats = countTasks((t) => /post|static|carousel/i.test(t.title || '') || String(t.task_type) === 'graphic')
    const reelsStats = countTasks((t) => /reel/i.test(t.title || '') && !/ugc/i.test(t.title || ''))
    const ugcStats = countTasks((t) => /ugc/i.test(t.title || ''))
    const adStats = countTasks((t) => /ad|creative|meta/i.test(t.title || '') || /ad/i.test(t.department_name || ''))
    const storyStats = countTasks((t) => /story|stories/i.test(t.title || ''))
    const webStats = countTasks((t) => /web|site|landing/i.test(t.title || '') || /web|it/i.test(t.department_name || ''))

    const buildCard = (label, catKey, stats, defaultTarget) => {
      const row = findRow(catKey)
      const target = row ? Number(row.target_count || 0) : Math.max(defaultTarget, stats.total)
      const done = row ? Math.max(Number(row.completed_count || 0), stats.done) : stats.done
      const pct = target > 0 ? Math.min(100, Math.round((done / target) * 100)) : 0
      const note =
        done >= target && target > 0
          ? 'Complete'
          : stats.inReview > 0
          ? `${stats.inReview} in review`
          : stats.inProgress > 0
          ? `${stats.inProgress} in progress`
          : 'On track'
      return { label, done, target, pct, note, complete: done >= target && target > 0 }
    }

    return {
      cards: [
        buildCard('Posts', 'post', postsStats, 12),
        buildCard('Reels', 'reel', reelsStats, 8),
        buildCard('UGC videos', 'ugc', ugcStats, 2),
        buildCard('Ad creatives', 'ad', adStats, 6),
        buildCard('Stories', 'stor', storyStats, 20),
      ],
      websiteChanges: webStats.total,
    }
  }, [deliverablesRows, tasks])

  // Tasks by Department
  const deptCounts = useMemo(() => {
    return CORE_DEPTS.map((d) => {
      const deptTasks = tasks.filter(
        (t) =>
          d.match.test(String(t.department_name || '')) ||
          (d.key === 'website' && ['website', 'tech'].includes(String(t.task_type || '').toLowerCase()))
      )
      const open = deptTasks.filter((t) => !['done', 'in_review'].includes(t.board_column)).length
      const review = deptTasks.filter((t) => t.board_column === 'in_review').length
      return { ...d, open, review }
    })
  }, [tasks])

  const healthText = client.health_status || client.health || 'Green'
  const healthCls = /red/i.test(healthText) ? 'red' : /orange|amber|yellow/i.test(healthText) ? 'orange' : 'green'
  const totalAdSpend =
    Number(adsSummary?.combined?.spend || 0) ||
    Number(client.monthly_ad_budget || client.ad_spend || 0)

  if (loading) {
    return (
      <div className={`cld-page ${collapsed ? 'collapsed-main' : ''}`}>
        <div className="cld-card" style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
          Loading client dashboard...
        </div>
      </div>
    )
  }

  return (
    <div className={`cld-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* Breadcrumb + Back Button */}
      <div className="cld-breadcrumb" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="cld-btn-outline"
            style={{ padding: '5px 10px', fontSize: 12, color: 'var(--text)', textDecoration: 'none' }}
            onClick={() => navigate('/clients')}
          >
            <ArrowLeft size={13} />
            <span>Back</span>
          </button>
          <button type="button" onClick={() => navigate('/clients')}>
            Clients
          </button>
          <span>/</span>
          <span>{client.name || 'Client'}</span>
        </div>
      </div>

      {/* Hero Header Card */}
      <section className="cld-hero-card">
        <div className="cld-hero-top">
          <div className="cld-hero-left">
            <div className="cld-avatar">{getInitials(client.name)}</div>
            <div>
              <div className="cld-title-row">
                <h1>{client.name || 'Client'}</h1>
                <span className={`cld-health-pill ${healthCls}`}>Health: {healthText}</span>
              </div>
              <p className="cld-hero-sub">
                {client.contact_name || client.owner_name || 'Client Owner'} ·{' '}
                {client.services || client.industry || 'Social media + Performance marketing'} · Account:{' '}
                {client.account_manager_name || 'Operations'}
              </p>
            </div>
          </div>

          <div className="cld-hero-actions">
            <button
              type="button"
              className="cld-btn-outline"
              onClick={() => navigate('/ace/whatsapp-inbox')}
            >
              <MessageSquare size={14} />
              <span>WhatsApp chat</span>
            </button>
            <button
              type="button"
              className="cld-btn-primary"
              onClick={() => setShowCreate(true)}
            >
              <Plus size={14} />
              <span>Task for this client</span>
            </button>
          </div>
        </div>

        <div className="cld-meta-strip">
          <span>
            Lock-in: <strong>{client.lock_in_period || 'Active retainer'}</strong>
          </span>
          <span>
            Renews: <strong style={{ color: '#c2410c' }}>{client.renewal_date ? formatShortDate(client.renewal_date) : 'Ongoing'}</strong>
          </span>
          <span>
            Ad spend ({monthShort}): <strong>₹{new Intl.NumberFormat('en-IN').format(totalAdSpend)}</strong>
          </span>
          <span>
            Client portal: <strong style={{ color: '#15803d' }}>Active</strong>
          </span>
        </div>

        {/* Navigation Tabs */}
        <div className="cld-tabs">
          {[
            { key: 'overview', label: 'Overview' },
            { key: 'tickets', label: `Tickets ${tickets.length}` },
            { key: 'tasks', label: `Tasks ${tasks.length}` },
            { key: 'deliverables', label: 'Deliverables' },
            { key: 'suggestions', label: `Suggestions ${suggestions.length}` },
            { key: 'leads', label: 'Leads CRM' },
            { key: 'files', label: `Files (${files.length})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`cld-tab ${activeTab === tab.key ? 'is-active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* OVERVIEW TAB */}
      {activeTab === 'overview' && (
        <>
          <div className="cld-section-hdr">
            <h2>Deliverables — {monthLabel}</h2>
            <span className="cld-section-note">
              Set at onboarding · updated automatically as tasks are completed
            </span>
          </div>

          <div className="cld-deliv-grid">
            {deliverables.cards.map((c) => (
              <div key={c.label} className="cld-deliv-card">
                <div className="cld-deliv-label">{c.label}</div>
                <div className="cld-deliv-val">
                  {c.done}
                  <span>/{c.target}</span>
                </div>
                <div className="cld-bar-track">
                  <div
                    className={`cld-bar-fill ${c.complete ? 'is-complete' : ''}`}
                    style={{ width: `${c.pct}%` }}
                  />
                </div>
                <div
                  className="cld-deliv-sub"
                  style={{ color: c.complete ? '#15803d' : undefined, fontWeight: c.complete ? 700 : 500 }}
                >
                  {c.note}
                </div>
              </div>
            ))}
          </div>

          <div className="cld-web-card">
            <div className="cld-deliv-label">Website changes</div>
            <div className="cld-deliv-val">{deliverables.websiteChanges}</div>
            <div className="cld-bar-track">
              <div className="cld-bar-fill" style={{ width: deliverables.websiteChanges > 0 ? '35%' : '0%' }} />
            </div>
            <div className="cld-deliv-sub">On request · no limit set</div>
          </div>

          {/* Row 1: Tickets + Tasks by Department */}
          <div className="cld-two-col">
            <div className="cld-card">
              <div className="cld-card-head">
                <h3>Tickets</h3>
                <span className="cld-section-note">From WhatsApp + manual</span>
              </div>
              {tickets.length === 0 ? (
                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)' }}>
                  No open WhatsApp or manual tickets for this client.
                </p>
              ) : (
                <table className="cld-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Type</th>
                      <th>Ticket</th>
                      <th>Dept</th>
                      <th>Status</th>
                      <th>SLA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tickets.slice(0, 6).map((tk) => {
                      const isConcern = /concern|issue|bug|urgent/i.test(String(tk.type || tk.ticket_type || ''))
                      return (
                        <tr key={tk.id}>
                          <td style={{ fontWeight: 700 }}>#{tk.ticket_code || tk.id}</td>
                          <td>
                            <span className={`cld-ticket-type ${isConcern ? 'concern' : 'new'}`}>
                              {isConcern ? 'CONCERN' : 'NEW WORK'}
                            </span>
                          </td>
                          <td style={{ fontWeight: 600 }}>{tk.subject || tk.title || 'Ticket'}</td>
                          <td>{tk.department_name || 'Ops'}</td>
                          <td style={{ fontWeight: 650, color: '#2563eb' }}>{tk.status || 'Open'}</td>
                          <td>{formatShortDate(tk.sla_due_at || tk.created_at)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="cld-card">
              <div className="cld-card-head">
                <h3>Tasks by department</h3>
                <button
                  type="button"
                  className="cld-link-btn"
                  onClick={() => navigate('/ace/department-boards')}
                >
                  Boards →
                </button>
              </div>
              {deptCounts.map((d) => (
                <div key={d.key} className="cld-dept-row">
                  <span className={`cld-dept-pill ${d.key}`}>{d.label}</span>
                  <span style={{ color: 'var(--muted)', fontWeight: 600 }}>
                    {d.open} open · {d.review} review
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Row 2: Leads + Suggestions */}
          <div className="cld-two-col even">
            <div className="cld-card">
              <div className="cld-card-head">
                <h3>Leads ({monthShort})</h3>
                <button
                  type="button"
                  className="cld-link-btn"
                  onClick={() => navigate('/ace/client-leads-crm')}
                >
                  Open CRM →
                </button>
              </div>
              <div style={{ fontSize: 26, fontWeight: 750 }}>{leads.total}</div>
              <div className="cld-leads-bar">
                {leads.total > 0 && (
                  <>
                    <div style={{ width: `${(leads.good / leads.total) * 100}%`, background: '#16a34a' }} />
                    <div style={{ width: `${(leads.bad / leads.total) * 100}%`, background: '#dc2626' }} />
                    <div style={{ width: `${(leads.not_picked / leads.total) * 100}%`, background: '#eab308' }} />
                    <div style={{ width: `${(leads.converted / leads.total) * 100}%`, background: '#2563eb' }} />
                  </>
                )}
              </div>
              <div className="cld-leads-legend">
                <span>Good {leads.good}</span>
                <span>Bad {leads.bad}</span>
                <span>Not picked {leads.not_picked}</span>
                <span>Converted {leads.converted}</span>
                <span style={{ color: '#c2410c', fontWeight: 700 }}>Not marked {leads.unmarked}</span>
              </div>
            </div>

            <div className="cld-card">
              <div className="cld-card-head">
                <h3>Suggestions</h3>
                <button
                  type="button"
                  className="cld-link-btn"
                  onClick={() => navigate('/ace/suggestions')}
                >
                  All →
                </button>
              </div>
              {suggestions.length === 0 ? (
                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)' }}>
                  No suggestions logged for this client yet.
                </p>
              ) : (
                suggestions.slice(0, 3).map((s) => (
                  <div key={s.id} className="cld-sug-item">
                    <div style={{ fontSize: 13, fontWeight: 700 }}>{s.title}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
                      Status: {s.status || 'waiting for client'}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Recent Activity */}
          <div className="cld-card">
            <div className="cld-card-head">
              <h3>Recent activity</h3>
            </div>
            {recentActivity.length === 0 ? (
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)' }}>
                No recent activity recorded yet.
              </p>
            ) : (
              recentActivity.slice(0, 8).map((act) => (
                <div key={act.id} className="cld-act-item">
                  <strong>{act.actor_name || 'Team'}</strong>{' '}
                  {String(act.action || 'updated').replace(/_/g, ' ')}{' '}
                  {act.task_title ? `"${act.task_title}"` : ''} ·{' '}
                  <span style={{ color: 'var(--muted)' }}>{formatRelative(act.created_at)}</span>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {/* TICKETS TAB */}
      {activeTab === 'tickets' && (
        <div className="cld-card">
          <div className="cld-card-head">
            <h3>All Tickets ({tickets.length})</h3>
          </div>
          {tickets.length === 0 ? (
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>No tickets for this client.</p>
          ) : (
            <table className="cld-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Type</th>
                  <th>Ticket</th>
                  <th>Status</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((tk) => (
                  <tr key={tk.id}>
                    <td>#{tk.ticket_code || tk.id}</td>
                    <td>{tk.type || 'Work'}</td>
                    <td style={{ fontWeight: 650 }}>{tk.subject || tk.title}</td>
                    <td>{tk.status}</td>
                    <td>{formatShortDate(tk.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* TASKS TAB */}
      {activeTab === 'tasks' && (
        <div className="cld-card">
          <div className="cld-card-head">
            <h3>All Tasks ({tasks.length})</h3>
            <button type="button" className="cld-btn-primary" onClick={() => setShowCreate(true)}>
              <Plus size={13} />
              <span>New Task</span>
            </button>
          </div>
          {tasks.length === 0 ? (
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>No tasks created for this client yet.</p>
          ) : (
            <table className="cld-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Department</th>
                  <th>Assignee</th>
                  <th>Due</th>
                  <th>Status</th>
                  <th>Assets</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => (
                  <tr key={t.id}>
                    <td style={{ fontWeight: 650 }}>{t.title}</td>
                    <td>{t.department_name || 'Operations'}</td>
                    <td>{t.assignee_name || 'Unassigned'}</td>
                    <td>{formatShortDate(t.due_date || t.created_at)}</td>
                    <td style={{ fontWeight: 650 }}>{t.board_column || t.status}</td>
                    <td>
                      <TaskAttachmentsBar attachments={t.attachments_json} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* DELIVERABLES TAB */}
      {activeTab === 'deliverables' && (
        <div className="cld-card">
          <div className="cld-card-head">
            <h3>Deliverables Breakdown — {monthLabel}</h3>
          </div>
          <div className="cld-deliv-grid">
            {deliverables.cards.map((c) => (
              <div key={c.label} className="cld-deliv-card">
                <div className="cld-deliv-label">{c.label}</div>
                <div className="cld-deliv-val">
                  {c.done}
                  <span>/{c.target}</span>
                </div>
                <div className="cld-bar-track">
                  <div className={`cld-bar-fill ${c.complete ? 'is-complete' : ''}`} style={{ width: `${c.pct}%` }} />
                </div>
                <div className="cld-deliv-sub">{c.note}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUGGESTIONS TAB */}
      {activeTab === 'suggestions' && (
        <div className="cld-card">
          <div className="cld-card-head">
            <h3>Client Suggestions ({suggestions.length})</h3>
            <button type="button" className="cld-link-btn" onClick={() => navigate('/ace/suggestions')}>
              Open Suggestions Hub <ArrowRight size={13} />
            </button>
          </div>
          {suggestions.length === 0 ? (
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>No suggestions for this client.</p>
          ) : (
            suggestions.map((s) => (
              <div key={s.id} className="cld-sug-item">
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>{s.title}</div>
                {s.description && <div style={{ fontSize: 12.5, color: 'var(--text-dim)', marginTop: 4 }}>{s.description}</div>}
              </div>
            ))
          )}
        </div>
      )}

      {/* LEADS CRM TAB */}
      {activeTab === 'leads' && (
        <div className="cld-card">
          <div className="cld-card-head">
            <h3>Leads CRM Summary</h3>
            <button type="button" className="cld-link-btn" onClick={() => navigate('/ace/client-leads-crm')}>
              Open Full Leads CRM →
            </button>
          </div>
          <div style={{ fontSize: 28, fontWeight: 750 }}>{leads.total} Total Leads</div>
          <div className="cld-leads-legend" style={{ marginTop: 10 }}>
            <span>Good: <strong>{leads.good}</strong></span>
            <span>Bad: <strong>{leads.bad}</strong></span>
            <span>Not picked: <strong>{leads.not_picked}</strong></span>
            <span>Converted: <strong>{leads.converted}</strong></span>
            <span>Not marked: <strong>{leads.unmarked}</strong></span>
          </div>
        </div>
      )}

      {/* FILES TAB */}
      {activeTab === 'files' && (
        <div className="cld-card">
          <div className="cld-card-head">
            <h3>Client Files & Deliverables ({files.length})</h3>
          </div>
          {files.length === 0 ? (
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>No files uploaded for this client yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {files.map((f) => (
                <div
                  key={f.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{f.task_title || f.file_name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                      Uploaded by {f.uploaded_by_name || 'Team'} · {formatRelative(f.created_at)}
                    </div>
                  </div>
                  <TaskAttachmentsBar
                    attachments={[
                      {
                        url: f.drive_url,
                        driveFileId: f.drive_file_id,
                        filename: f.file_name,
                        originalName: f.file_name,
                        size: f.file_size_bytes || 0,
                        mimetype: 'link/drive',
                      },
                    ]}
                    compact
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showCreate && (
        <TaskCreate
          defaultClientId={id}
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false)
            loadDashboard()
          }}
        />
      )}
    </div>
  )
}
