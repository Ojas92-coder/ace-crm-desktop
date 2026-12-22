import React, { useEffect, useState, useContext } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  FileSpreadsheet,
  CheckSquare,
  ShieldCheck,
  Bell,
  CalendarDays,
  Files,
  Activity,
  Sparkles,
  RefreshCw,
  Calendar,
  Clock,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Flame,
  Send,
  UserCheck,
  LogOut
} from 'lucide-react'
import UpcomingDeadlines from '../components/UpcomingDeadlines'
import MetricsChart from '../components/MetricsChart'
import DailyLog from '../components/DailyLog'
import ActivityFeed from '../components/ActivityFeed'
import ApprovalCenter from '../components/ApprovalCenter'
import MeetingsSchedule from '../components/MeetingsSchedule'
import ArtifactsLibrary from '../components/ArtifactsLibrary'
import JobNotifications from '../components/JobNotifications'
import { AuthContext } from '../context/AuthProvider'
import '../components/dashboard.css'
import { authFetch } from '../utils/api'
import { mergeOrFallbackAlerts } from '../utils/jobAlerts'

const DONE_STATUSES = ['completed', 'approved', 'published']

function isDone(item) {
  return DONE_STATUSES.includes(String(item?.status || '').toLowerCase())
}

function isOverdue(item) {
  if (!item?.dueDate || isDone(item)) return false
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return new Date(item.dueDate).getTime() < today.getTime()
}

function isDueToday(item) {
  if (!item?.dueDate || isDone(item)) return false
  return new Date(item.dueDate).toDateString() === new Date().toDateString()
}

function isUpcomingDeadline(item) {
  if (!item?.dueDate || isDone(item)) return false
  const due = new Date(item.dueDate)
  if (Number.isNaN(due.getTime())) return false
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return due.getTime() >= today.getTime()
}

export default function UserDashboard({ collapsed, onToggle }) {
  const navigate = useNavigate()
  const { user } = useContext(AuthContext)

  const [activeTab, setActiveTab] = useState('overview')
  const [tasks, setTasks] = useState([])
  const [deadlines, setDeadlines] = useState([])
  const [approvals, setApprovals] = useState([])
  const [activities, setActivities] = useState([])
  const [meetings, setMeetings] = useState([])
  const [artifacts, setArtifacts] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [summary, setSummary] = useState(null)
  const [jobAlerts, setJobAlerts] = useState(null)
  const [integrationStatus, setIntegrationStatus] = useState({
    googleAds: false,
    googleCalendar: false,
    googleDrive: false,
    googleGmail: false
  })
  const [connectingProduct, setConnectingProduct] = useState(null)
  const [notification, setNotification] = useState(null)
  const [completionRemarks, setCompletionRemarks] = useState({})
  const [submittingDone, setSubmittingDone] = useState({})

  const handleTabChange = (tab) => {
    setActiveTab(tab)
  }

  // Load user dashboard data
  useEffect(() => {
    loadDashboard()
  }, [])

  async function loadDashboard() {
    try {
      setLoading(true)
      const [
        tres,
        ares,
        mres,
        artres,
        sres,
        alertres
      ] = await Promise.all([
        authFetch('/api/tasks'),
        authFetch('/api/activities'),
        authFetch('/api/meetings'),
        authFetch('/api/artifacts'),
        authFetch('/api/dashboard/summary'),
        authFetch('/api/dashboard/job-alerts')
      ])

      let tasksList = []
      if (tres.ok) {
        tasksList = await tres.json()
        setTasks(tasksList)

        // Filter upcoming deadlines
        const upcoming = (tasksList || [])
          .filter(isUpcomingDeadline)
          .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
          .slice(0, 8)
        setDeadlines(upcoming)

        // Filter approvals assigned to user
        const pendingApprovals = (tasksList || [])
          .filter(t => t.type === 'approval' && ['new', 'in_progress'].includes(t.status))
        setApprovals(pendingApprovals)
      }

      if (ares.ok) setActivities(await ares.json())
      if (mres.ok) setMeetings(await mres.json())
      if (artres.ok) setArtifacts(await artres.json())
      if (sres.ok) setSummary(await sres.json())
      if (alertres.ok) setJobAlerts(await alertres.json())
      
      const integrationsRes = await authFetch('/api/integrations/google-status')
      if (integrationsRes.ok) {
        setIntegrationStatus(await integrationsRes.json())
      }
    } catch (e) {
      console.error('Dashboard load error:', e)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await loadDashboard()
  }

  const getTimeGreeting = () => {
    const hour = new Date().getHours()
    if (hour < 12) return 'Good morning'
    if (hour < 18) return 'Good afternoon'
    return 'Good evening'
  }

  // Build sparkline data from recent activities (last 7 days)
  const sparkData = (() => {
    const days = Array.from({ length: 7 }).map(() => 0)
    const now = new Date()
    activities.forEach(a => {
      const d = new Date(a.createdAt)
      const diff = Math.floor((now - d) / (1000 * 60 * 60 * 24))
      if (diff >= 0 && diff < 7) days[6 - diff] += 1
    })
    return days
  })()

  const myAnalytics = (() => {
    const done = tasks.filter(isDone)
    const pending = tasks.filter(task => !isDone(task))
    const overdue = tasks.filter(isOverdue)
    const dueToday = tasks.filter(isDueToday)
    const completionRate = tasks.length ? Math.round((done.length / tasks.length) * 100) : 0
    const highPriorityPending = pending.filter(task => ['high', 'urgent'].includes(String(task.priority || '').toLowerCase()))
    return { done, pending, overdue, dueToday, completionRate, highPriorityPending }
  })()

  const visibleJobAlerts = mergeOrFallbackAlerts(jobAlerts, tasks, 'user')
  const notificationCount = visibleJobAlerts?.summary?.total || 0

  const handleApprovalStatusChange = async () => {
    try {
      const res = await authFetch('/api/tasks')
      if (res.ok) {
        const tasksList = await res.json()
        setTasks(tasksList)
        
        const pendingApprovals = (tasksList || [])
          .filter(t => t.type === 'approval' && ['new', 'in_progress'].includes(t.status))
        setApprovals(pendingApprovals)
      }
    } catch (e) {
      console.error('Failed to refresh approvals:', e)
    }
  }

  async function markTaskDone(task) {
    const remark = (completionRemarks[task._id] || '').trim()
    if (!remark) {
      alert('Please add a short completion remark before submitting.')
      return
    }

    setSubmittingDone(prev => ({ ...prev, [task._id]: true }))
    try {
      const res = await authFetch(`/api/tasks/${task._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'completed',
          completionRemark: remark
        })
      })
      if (!res.ok) throw new Error('Failed to mark work done')
      const updated = await res.json()

      setTasks(prev => {
        const nextTasks = prev.map(item => item._id === updated._id ? updated : item)
        const upcoming = nextTasks
          .filter(isUpcomingDeadline)
          .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
          .slice(0, 8)
        setDeadlines(upcoming)
        const pendingApprovals = nextTasks
          .filter(t => t.type === 'approval' && ['new', 'in_progress'].includes(t.status))
        setApprovals(pendingApprovals)
        return nextTasks
      })

      setCompletionRemarks(prev => ({ ...prev, [task._id]: '' }))

      const alertRes = await authFetch('/api/dashboard/job-alerts')
      if (alertRes.ok) setJobAlerts(await alertRes.json())

      setNotification({
        title: 'Job Completed',
        message: `Task "${updated.title || updated.description || 'Untitled'}" was marked done successfully.`
      })
      window.setTimeout(() => setNotification(null), 8000)
    } catch (e) {
      alert(e.message || 'Error submitting completion remark')
    } finally {
      setSubmittingDone(prev => ({ ...prev, [task._id]: false }))
    }
  }

  if (loading) {
    return (
      <div className={`dashboard-container ${collapsed ? 'collapsed-main' : ''}`}>
        <div className="dash-loading-card">
          <div className="dash-spinner"></div>
          <p>Syncing your workspace data...</p>
        </div>
      </div>
    )
  }

  const dateString = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })

  let roles = user?.roles || (user?.role ? [user.role] : [])
  if (typeof roles === 'string') {
    try { roles = JSON.parse(roles) } catch (e) { roles = [roles] }
  }
  if (!Array.isArray(roles)) roles = roles ? [roles] : []
  const roleDisplay = roles.length > 0 ? roles.join(', ').toUpperCase() : 'TEAM MEMBER'

  return (
    <div className={`dashboard-container ${collapsed ? 'collapsed-main' : ''}`}>
      {/* 1. Modern Executive Top Header */}
      <header className="dash-header-v2">
        <div className="dash-header-left">
          <div className="greeting-row">
            <h1>{getTimeGreeting()}, {user?.username || 'Team Member'}</h1>
            <span className="role-chip">{roleDisplay}</span>
          </div>
          <p className="greeting-sub">
            <Calendar size={13} strokeWidth={2.2} />
            <span>{dateString}</span>
            <span className="dot-divider">•</span>
            <span>Personal Task Center & Workspace</span>
          </p>
        </div>

        <div className="dash-header-right">
          <button
            type="button"
            className="btn-dash-action"
            onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))}
            title="Open Ask Ace AI"
          >
            <Sparkles size={15} strokeWidth={2.4} color="#f59e0b" />
            <span>✦ Ask Ace AI</span>
          </button>

          <button
            type="button"
            className="btn-dash-action"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Refresh dashboard data"
          >
            <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
            <span>Refresh</span>
          </button>

          <HeaderLogout />
        </div>
      </header>

      {/* 2. Top KPI Ribbon */}
      <section className="dash-kpi-ribbon">
        <div className="kpi-card card-indigo">
          <div className="kpi-icon-wrap icon-indigo">
            <CheckSquare size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Assigned Tasks</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{tasks.length}</span>
              <span className="kpi-sub-badge badge-active">{myAnalytics.pending.length} pending</span>
            </div>
            <span className="kpi-footer-note">{myAnalytics.done.length} completed to date</span>
          </div>
        </div>

        <div className="kpi-card card-emerald">
          <div className="kpi-icon-wrap icon-emerald">
            <CheckCircle2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Work Health</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{myAnalytics.completionRate}%</span>
              <span className="kpi-sub-badge badge-emerald">Target: 85%+</span>
            </div>
            <span className="kpi-footer-note">{myAnalytics.done.length} of {tasks.length} tasks closed</span>
          </div>
        </div>

        <div className="kpi-card card-purple">
          <div className="kpi-icon-wrap icon-purple">
            <Clock size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Upcoming Deadlines</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{deadlines.length}</span>
              {myAnalytics.dueToday.length > 0 ? (
                <span className="kpi-sub-badge badge-danger">{myAnalytics.dueToday.length} Due Today</span>
              ) : (
                <span className="kpi-sub-badge badge-purple">On Track</span>
              )}
            </div>
            <span className="kpi-footer-note">Prioritized by urgency cutoff</span>
          </div>
        </div>

        <div className={`kpi-card card-rose ${myAnalytics.overdue.length > 0 ? 'kpi-alert-pulse' : ''}`}>
          <div className="kpi-icon-wrap icon-rose">
            <ShieldCheck size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Pending Approvals</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{approvals.length}</span>
              {myAnalytics.overdue.length > 0 ? (
                <span className="kpi-sub-badge badge-danger">{myAnalytics.overdue.length} overdue</span>
              ) : (
                <span className="kpi-sub-badge badge-success">Quality Gate Clear</span>
              )}
            </div>
            <span className="kpi-footer-note">Deliverables awaiting client sign-off</span>
          </div>
        </div>
      </section>

      {/* 3. Smart Dashboard Navigation Tabs */}
      <nav className="dashboard-smart-tabs">
        <button
          type="button"
          className={`smart-tab ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => handleTabChange('overview')}
        >
          <LayoutDashboard size={15} strokeWidth={2.2} />
          <span>Overview</span>
        </button>

        <button
          type="button"
          className={`smart-tab ${activeTab === 'daily-log' ? 'active' : ''}`}
          onClick={() => handleTabChange('daily-log')}
        >
          <FileSpreadsheet size={15} strokeWidth={2.2} />
          <span>Daily Work Log</span>
        </button>

        <button
          type="button"
          className={`smart-tab ${activeTab === 'tasks' ? 'active' : ''}`}
          onClick={() => handleTabChange('tasks')}
        >
          <CheckSquare size={15} strokeWidth={2.2} />
          <span>My Tasks</span>
          <span className="smart-tab-badge">{tasks.length}</span>
        </button>

        <button
          type="button"
          className={`smart-tab ${activeTab === 'approvals' ? 'active' : ''}`}
          onClick={() => handleTabChange('approvals')}
        >
          <ShieldCheck size={15} strokeWidth={2.2} />
          <span>Approvals</span>
          {approvals.length > 0 && <span className="smart-tab-badge badge-alert">{approvals.length}</span>}
        </button>

        <button
          type="button"
          className={`smart-tab ${activeTab === 'notifications' ? 'active' : ''}`}
          onClick={() => handleTabChange('notifications')}
        >
          <Bell size={15} strokeWidth={2.2} />
          <span>Notifications</span>
          {notificationCount > 0 && <span className="smart-tab-badge badge-alert">{notificationCount}</span>}
        </button>

        <button
          type="button"
          className={`smart-tab ${activeTab === 'meetings' ? 'active' : ''}`}
          onClick={() => handleTabChange('meetings')}
        >
          <CalendarDays size={15} strokeWidth={2.2} />
          <span>Meetings</span>
          <span className="smart-tab-badge">{meetings.length}</span>
        </button>

        <button
          type="button"
          className={`smart-tab ${activeTab === 'files' ? 'active' : ''}`}
          onClick={() => handleTabChange('files')}
        >
          <Files size={15} strokeWidth={2.2} />
          <span>Files & Artifacts</span>
          <span className="smart-tab-badge">{artifacts.length}</span>
        </button>

        <button
          type="button"
          className={`smart-tab ${activeTab === 'activity' ? 'active' : ''}`}
          onClick={() => handleTabChange('activity')}
        >
          <Activity size={15} strokeWidth={2.2} />
          <span>Activity Log</span>
        </button>
      </nav>

      {/* 4. Tab Content */}
      <div className="dashboard-content">
        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="tab-content overview-tab">
            {notification && (
              <div className="overview-alert-banner" style={{ borderColor: '#10b981', backgroundColor: 'rgba(16, 185, 129, 0.1)', color: '#10b981' }}>
                <div className="overview-alert-copy">
                  <h4>{notification.title}</h4>
                  <p>{notification.message}</p>
                </div>
              </div>
            )}

            {visibleJobAlerts?.alerts?.length > 0 && (
              <JobNotifications data={visibleJobAlerts} title="My Job Notifications" />
            )}

            {/* 2-Column Balanced Dashboard Grid */}
            <div className="overview-grid-v2">
              {/* Left Column: Output & Deadlines & Daily Log Bridge */}
              <div className="overview-col-main">
                {/* 1. Activity Trend Chart */}
                <div className="dash-card">
                  <div className="dash-card-header">
                    <div className="header-title-group">
                      <Activity size={18} className="card-header-icon" />
                      <h3>Activity & Output Trend (7 Days)</h3>
                    </div>
                    <span className="card-badge-soft">Live Output</span>
                  </div>
                  <div className="dash-card-body">
                    <MetricsChart title="" data={sparkData} />
                  </div>
                </div>

                {/* 2. Upcoming Deadlines */}
                <div className="dash-card">
                  <div className="dash-card-header">
                    <div className="header-title-group">
                      <Clock size={18} className="card-header-icon" />
                      <h3>Upcoming Deadlines</h3>
                    </div>
                    <span className="card-badge-soft">{deadlines.length} scheduled</span>
                  </div>
                  <div className="dash-card-body">
                    <UpcomingDeadlines items={deadlines} />
                  </div>
                </div>

                {/* 3. Daily Work Log Bridge Card */}
                <div className="dash-card daily-log-bridge-card">
                  <div className="daily-bridge-left">
                    <div className="daily-bridge-icon">
                      <FileSpreadsheet size={22} strokeWidth={2.2} />
                    </div>
                    <div className="daily-bridge-text">
                      <h4>Client Daily Work Log Ready</h4>
                      <p>Record your daily hours, deliverables, and progress reports in full-screen view.</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-open-daily-tab"
                    onClick={() => setActiveTab('daily-log')}
                  >
                    <span>Open Full Work Log</span>
                    <ArrowUpRight size={15} strokeWidth={2.4} />
                  </button>
                </div>
              </div>

              {/* Right Column: Ask Ace AI, Approvals Preview, Recent Activity */}
              <div className="overview-col-sidebar">
                {/* 1. Ask Ace AI Assistant */}
                <div className="dash-card card-ai-copilot">
                  <div className="ai-copilot-header">
                    <div className="ai-icon-badge">
                      <Sparkles size={18} strokeWidth={2.4} color="#f59e0b" />
                    </div>
                    <div>
                      <h4>Ask Ace AI Assistant</h4>
                      <p>Intelligent agent for tasks, briefings & insights</p>
                    </div>
                  </div>
                  <div className="ai-copilot-body">
                    <p className="ai-description">
                      Need assistance drafting deliverables, generating meeting recaps, or summarizing progress?
                    </p>
                    <div className="ai-quick-prompts">
                      <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))} className="ai-prompt-pill">
                        Draft completion remark ↗
                      </button>
                      <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))} className="ai-prompt-pill">
                        Plan today's deliverables ↗
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))}
                      className="btn-open-claude"
                    >
                      <Sparkles size={15} strokeWidth={2.4} />
                      <span>Launch Ask Ace AI</span>
                    </button>
                  </div>
                </div>

                {/* 2. Pending Approvals Preview Card */}
                <div className="dash-card">
                  <div className="dash-card-header">
                    <div className="card-header-title">
                      <ShieldCheck size={16} strokeWidth={2.2} />
                      <h3>Pending Approvals</h3>
                    </div>
                    <span className="badge-meta">{approvals.length} pending</span>
                  </div>
                  <div className="dash-card-body">
                    {approvals.length > 0 ? (
                      <div className="approvals-preview-list">
                        {approvals.slice(0, 4).map(approval => (
                          <div key={approval._id} className="approval-preview-item">
                            <div className="approval-preview-main">
                              <h5>{approval.title || approval.description}</h5>
                              <span className="approval-preview-type">{approval.type || 'Deliverable'}</span>
                            </div>
                            <button
                              type="button"
                              className="btn-view-approval"
                              onClick={() => setActiveTab('approvals')}
                            >
                              Review
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="empty-sub-state">
                        <CheckCircle2 size={22} color="#10b981" />
                        <p>No approvals waiting for review</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. Recent Activity Feed */}
                <div className="dash-card">
                  <div className="dash-card-header">
                    <div className="card-header-title">
                      <Activity size={16} strokeWidth={2.2} />
                      <h3>Recent Activity</h3>
                    </div>
                  </div>
                  <div className="dash-card-body">
                    <ActivityFeed activities={activities} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* DAILY WORK LOG TAB */}
        {activeTab === 'daily-log' && (
          <div className="dash-full-tab-view">
            <div className="full-tab-header">
              <div>
                <h2>Daily Work Log & Timesheet</h2>
                <p>Record your working hours, deliverable checkpoints, and project notes</p>
              </div>
            </div>
            <DailyLog adminScrollable={false} />
          </div>
        )}

        {/* MY TASKS TAB */}
        {activeTab === 'tasks' && (
          <div className="dash-full-tab-view">
            <div className="full-tab-header">
              <div>
                <h2>My Assigned Deliverables & Tasks</h2>
                <p>{tasks.length} total tasks assigned to your queue</p>
              </div>
            </div>

            <div className="user-task-grid">
              {tasks && tasks.length > 0 ? (
                tasks.map(task => (
                  <div key={task._id} className="user-task-card">
                    <div className="user-task-card-header">
                      <h4>{task.title || 'Untitled Task'}</h4>
                      <span className={`status-pill-v2 status-${task.status}`}>
                        {task.status}
                      </span>
                    </div>

                    {task.description && (
                      <p className="user-task-card-desc">{task.description}</p>
                    )}

                    <div className="user-task-card-meta">
                      {task.dueDate && (
                        <span className="meta-chip">
                          <Clock size={12} />
                          <span>Due: {new Date(task.dueDate).toLocaleDateString()}</span>
                        </span>
                      )}
                      {task.priority && (
                        <span className={`meta-chip priority-${task.priority.toLowerCase()}`}>
                          <Flame size={12} />
                          <span>{task.priority.toUpperCase()}</span>
                        </span>
                      )}
                    </div>

                    <div className="user-task-remark-area">
                      {isDone(task) ? (
                        <div className="completion-remark-done">
                          <strong>Work submitted & verified</strong>
                          <p>{task.completionRemark || 'No remark added.'}</p>
                          {task.completedAt && (
                            <span>Delivered on {new Date(task.completedAt).toLocaleString()}</span>
                          )}
                        </div>
                      ) : (
                        <div className="completion-remark-box">
                          <label>Completion Remarks & Deliverable Proof</label>
                          <textarea
                            value={completionRemarks[task._id] || ''}
                            onChange={(event) =>
                              setCompletionRemarks(prev => ({ ...prev, [task._id]: event.target.value }))
                            }
                            placeholder="Write deliverable summary, links/files delivered, or final notes..."
                            rows={2}
                          />
                          <button
                            className="btn-dash-primary"
                            style={{ justifySelf: 'start', padding: '6px 14px', fontSize: '12px' }}
                            onClick={() => markTaskDone(task)}
                            disabled={!!submittingDone[task._id]}
                          >
                            <Send size={13} strokeWidth={2.4} />
                            <span>{submittingDone[task._id] ? 'Submitting...' : 'Submit Work Done'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="empty-sub-state" style={{ gridColumn: '1 / -1', padding: '60px 20px' }}>
                  <CheckCircle2 size={36} color="#10b981" />
                  <h4>No tasks assigned to your queue</h4>
                  <p>All your tasks and deliverables are up to date.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* APPROVALS TAB */}
        {activeTab === 'approvals' && (
          <div className="dash-full-tab-view">
            <div className="full-tab-header">
              <div>
                <h2>Quality Gate & Deliverable Approvals</h2>
                <p>Review deliverable sign-offs and client submissions</p>
              </div>
            </div>
            <ApprovalCenter approvals={approvals} onStatusChange={handleApprovalStatusChange} />
          </div>
        )}

        {/* NOTIFICATIONS TAB */}
        {activeTab === 'notifications' && (
          <div className="dash-full-tab-view">
            <div className="full-tab-header">
              <div>
                <h2>Job & Operational Alerts</h2>
                <p>System alerts, deadline notifications, and pending reminders</p>
              </div>
            </div>
            <JobNotifications data={visibleJobAlerts} title="My Job Notifications" />
          </div>
        )}

        {/* MEETINGS TAB */}
        {activeTab === 'meetings' && (
          <div className="dash-full-tab-view">
            <div className="full-tab-header">
              <div>
                <h2>Meetings & Briefings</h2>
                <p>Scheduled syncs, client consultations, and team standups</p>
              </div>
            </div>
            <MeetingsSchedule meetings={meetings} />
          </div>
        )}

        {/* FILES TAB */}
        {activeTab === 'files' && (
          <div className="dash-full-tab-view">
            <div className="full-tab-header">
              <div>
                <h2>Artifacts & Asset Library</h2>
                <p>Deliverables, reports, contracts, and shared files</p>
              </div>
            </div>
            <ArtifactsLibrary artifacts={artifacts} />
          </div>
        )}

        {/* ACTIVITY TAB */}
        {activeTab === 'activity' && (
          <div className="dash-full-tab-view">
            <div className="full-tab-header">
              <div>
                <h2>Audit & Activity Log</h2>
                <p>Chronological feed of actions and updates across your account</p>
              </div>
            </div>
            <ActivityFeed activities={activities} />
          </div>
        )}
      </div>
    </div>
  )
}

function HeaderLogout() {
  const { logout, user } = useContext(AuthContext)
  const roles = user?.roles || (user?.role ? [user.role] : [])
  const [showRolesTip, setShowRolesTip] = useState(false)

  return (
    <div className="header-logout" style={{ display: 'flex', alignItems: 'center', gap: 10, position: 'relative' }}>
      <button
        onClick={() => logout()}
        className="btn-dash-action"
        title="Sign out of your session"
        style={{ color: '#ef4444' }}
      >
        <LogOut size={14} />
        <span>Logout</span>
      </button>

      {showRolesTip && roles && roles.length > 0 && (
        <div
          style={{
            position: 'absolute',
            right: 0,
            top: '46px',
            background: 'var(--panel)',
            border: '1px solid var(--border)',
            color: 'var(--text)',
            boxShadow: 'var(--shadow-lg)',
            padding: 12,
            borderRadius: 8,
            minWidth: 180,
            zIndex: 60
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 8, fontSize: '13px' }}>Roles</div>
          {roles.map((r, i) => (
            <div
              key={i}
              style={{
                padding: '6px 0',
                borderBottom: i < roles.length - 1 ? '1px solid var(--border)' : 'none',
                fontSize: '12px'
              }}
            >
              {String(r)}
            </div>
          ))}
          <div style={{ marginTop: 8, textAlign: 'right' }}>
            <button
              onClick={() => setShowRolesTip(false)}
              className="btn-dash-action"
              style={{ padding: '4px 8px', fontSize: '11px' }}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
