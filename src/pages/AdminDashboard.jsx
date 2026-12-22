import React, { useEffect, useState, useContext } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  CalendarDays,
  CheckSquare,
  ShieldCheck,
  Building2,
  FolderGit2,
  Bell,
  Files,
  MessageCircle,
  Activity,
  Sparkles,
  Plus,
  RefreshCw,
  Clock,
  ArrowUpRight,
  Users,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Flame,
  Calendar,
  FileSpreadsheet
} from 'lucide-react'
import ActivityFeed from '../components/ActivityFeed'
import UpcomingDeadlines from '../components/UpcomingDeadlines'
import MetricsChart from '../components/MetricsChart'
import DailyLog from '../components/DailyLog'
import ProjectsOverview from '../components/ProjectsOverview'
import ClientsQuickAccess from '../components/ClientsQuickAccess'
import ApprovalCenter from '../components/ApprovalCenter'
import MeetingsSchedule from '../components/MeetingsSchedule'
import ArtifactsLibrary from '../components/ArtifactsLibrary'
import TaskCreate from '../components/TaskCreate'
import WhatsAppChat from '../components/WhatsAppChat'
import JobNotifications from '../components/JobNotifications'
import { AuthContext } from '../context/AuthProvider'
import '../components/dashboard.css'
import { authFetch } from '../utils/api'
import { mergeOrFallbackAlerts } from '../utils/jobAlerts'

const DONE_STATUSES = ['completed', 'approved', 'published']
const PENDING_STATUSES = ['new', 'in_progress', 'draft']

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
  const today = new Date()
  const due = new Date(item.dueDate)
  return today.toDateString() === due.toDateString()
}

function isUpcomingDeadline(item) {
  if (!item?.dueDate || isDone(item)) return false
  const due = new Date(item.dueDate)
  if (Number.isNaN(due.getTime())) return false
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return due.getTime() >= today.getTime()
}

export default function AdminDashboard({ collapsed, onToggle }) {
  const navigate = useNavigate()
  const { user } = useContext(AuthContext)

  // Dashboard State
  const [activeTab, setActiveTab] = useState('overview')
  const [summary, setSummary] = useState(null)
  const [activities, setActivities] = useState([])
  const [deadlines, setDeadlines] = useState([])
  const [clients, setClients] = useState([])
  const [projects, setProjects] = useState([])
  const [tasks, setTasks] = useState([])
  const [approvals, setApprovals] = useState([])
  const [meetings, setMeetings] = useState([])
  const [artifacts, setArtifacts] = useState([])
  const [messages, setMessages] = useState([])
  const [users, setUsers] = useState([])
  const [jobAlerts, setJobAlerts] = useState(null)
  const [showTaskForm, setShowTaskForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [refreshing, setRefreshing] = useState(false)

  // Load all dashboard data
  useEffect(() => {
    loadDashboard()
  }, [])

  async function loadDashboard() {
    try {
      setLoading(true)
      const [
        sres,
        ares,
        tres,
        cres,
        pres,
        ures,
        mres,
        artres,
        msgres,
        alertres
      ] = await Promise.all([
        authFetch('/api/dashboard/summary'),
        authFetch('/api/activities'),
        authFetch('/api/tasks'),
        authFetch('/api/clients'),
        authFetch('/api/projects'),
        authFetch('/api/users'),
        authFetch('/api/meetings'),
        authFetch('/api/artifacts'),
        authFetch('/api/messages'),
        authFetch('/api/dashboard/job-alerts')
      ])

      if (sres.ok) setSummary(await sres.json())
      if (ares.ok) setActivities(await ares.json())

      let tasksList = []
      if (tres.ok) tasksList = await tres.json()
      setTasks(tasksList)

      if (cres.ok) setClients(await cres.json())
      if (pres.ok) setProjects(await pres.json())
      if (ures.ok) setUsers(await ures.json())
      if (mres.ok) setMeetings(await mres.json())
      if (artres.ok) setArtifacts(await artres.json())
      if (msgres.ok) setMessages(await msgres.json())
      if (alertres.ok) setJobAlerts(await alertres.json())

      // Filter upcoming deadlines and approvals
      const upcoming = (tasksList || [])
        .filter(isUpcomingDeadline)
        .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
        .slice(0, 8)
      setDeadlines(upcoming)

      const pendingApprovals = (tasksList || [])
        .filter(t => t.type === 'approval' && ['new', 'in_progress'].includes(t.status))
      setApprovals(pendingApprovals)
    } catch (e) {
      console.error('Dashboard load error:', e)
      setError('Failed to load dashboard data: ' + e.message)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const handleRefresh = () => {
    setRefreshing(true)
    loadDashboard()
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

  const completedTasksCount = tasks.filter(isDone).length
  const activeTasksCount = tasks.length - completedTasksCount
  const overdueTasksCount = tasks.filter(isOverdue).length

  const visibleJobAlerts = mergeOrFallbackAlerts(jobAlerts, tasks, 'all')
  const notificationCount = visibleJobAlerts?.summary?.total || 0

  const getTimeGreeting = () => {
    const hour = new Date().getHours()
    if (hour < 12) return 'Good morning'
    if (hour < 18) return 'Good afternoon'
    return 'Good evening'
  }

  const handleTaskCreated = async () => {
    setShowTaskForm(false)
    try {
      const res = await authFetch('/api/tasks')
      if (res.ok) {
        const tasksList = await res.json()
        setTasks(tasksList)
        const upcoming = (tasksList || [])
          .filter(isUpcomingDeadline)
          .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
          .slice(0, 8)
        setDeadlines(upcoming)

        const pendingApprovals = (tasksList || [])
          .filter(t => t.type === 'approval' && ['new', 'in_progress'].includes(t.status))
        setApprovals(pendingApprovals)
      }
    } catch (e) {
      console.error('Failed to refresh tasks:', e)
    }
  }

  if (error) {
    return (
      <div className={`dashboard-container ${collapsed ? 'collapsed-main' : ''}`}>
        <div className="loading-state" style={{ color: 'var(--danger)' }}>
          <p>⚠️ Error: {error}</p>
          <button onClick={() => window.location.reload()} className="btn-primary" style={{ marginTop: '10px' }}>
            Retry Loading
          </button>
        </div>
      </div>
    )
  }

  if (loading && !refreshing) {
    return (
      <div className={`dashboard-container ${collapsed ? 'collapsed-main' : ''}`}>
        <div className="loading-state">
          <div className="spinner"></div>
          <p>Loading AgencyFlow Executive Dashboard...</p>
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

  return (
    <div className={`dashboard-container ${collapsed ? 'collapsed-main' : ''}`}>
      {/* 1. Executive Top Header */}
      <header className="dash-header-v2">
        <div className="dash-header-left">
          <div className="greeting-row">
            <h1>{getTimeGreeting()}, {user?.username || 'Executive'}</h1>
            <span className="role-chip">ADMIN COMMAND</span>
          </div>
          <p className="greeting-sub">
            <Calendar size={13} strokeWidth={2.2} />
            <span>{dateString}</span>
            <span className="dot-divider">•</span>
            <span>AgencyFlow SaaS Operations Hub</span>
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

          <button
            type="button"
            onClick={() => setShowTaskForm(true)}
            className="btn-dash-primary"
          >
            <Plus size={16} strokeWidth={2.5} />
            <span>New Task</span>
          </button>
        </div>
      </header>

      {/* 2. Top Executive KPI Ribbon */}
      <section className="dash-kpi-ribbon">
        <div className="kpi-card card-indigo">
          <div className="kpi-icon-wrap icon-indigo">
            <CheckSquare size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Tasks & Deliverables</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{tasks.length}</span>
              <span className="kpi-sub-badge badge-active">{activeTasksCount} active</span>
            </div>
            <span className="kpi-footer-note">{completedTasksCount} completed to date</span>
          </div>
        </div>

        <div className="kpi-card card-emerald">
          <div className="kpi-icon-wrap icon-emerald">
            <Building2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Client Portfolio</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{clients.length}</span>
              <span className="kpi-sub-badge badge-emerald">Managed Accounts</span>
            </div>
            <span className="kpi-footer-note">All portals active & synced</span>
          </div>
        </div>

        <div className="kpi-card card-purple">
          <div className="kpi-icon-wrap icon-purple">
            <FolderGit2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Active Projects</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{projects.length}</span>
              <span className="kpi-sub-badge badge-purple">In Flight</span>
            </div>
            <span className="kpi-footer-note">Cross-department workflows</span>
          </div>
        </div>

        <div className={`kpi-card card-rose ${overdueTasksCount > 0 ? 'kpi-alert-pulse' : ''}`}>
          <div className="kpi-icon-wrap icon-rose">
            <ShieldCheck size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Approvals & Quality Gate</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{approvals.length}</span>
              {overdueTasksCount > 0 ? (
                <span className="kpi-sub-badge badge-danger">{overdueTasksCount} overdue</span>
              ) : (
                <span className="kpi-sub-badge badge-success">On Schedule</span>
              )}
            </div>
            <span className="kpi-footer-note">Pending client deliverable sign-offs</span>
          </div>
        </div>
      </section>

      {/* 3. Smart Dashboard Navigation Tabs */}
      <nav className="dashboard-smart-tabs">
        <button
          type="button"
          className={`smart-tab ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          <LayoutDashboard size={15} strokeWidth={2.2} />
          <span>Executive Overview</span>
        </button>

        <button
          type="button"
          className={`smart-tab ${activeTab === 'daily-log' ? 'active' : ''}`}
          onClick={() => setActiveTab('daily-log')}
        >
          <CalendarDays size={15} strokeWidth={2.2} />
          <span>Daily Work Log</span>
        </button>

        <button
          type="button"
          className={`smart-tab ${activeTab === 'tasks' ? 'active' : ''}`}
          onClick={() => setActiveTab('tasks')}
        >
          <CheckSquare size={15} strokeWidth={2.2} />
          <span>Tasks ({tasks.length})</span>
        </button>

        <button
          type="button"
          className={`smart-tab ${activeTab === 'approvals' ? 'active' : ''}`}
          onClick={() => setActiveTab('approvals')}
        >
          <ShieldCheck size={15} strokeWidth={2.2} />
          <span>Approvals ({approvals.length})</span>
        </button>

        <button
          type="button"
          className={`smart-tab ${activeTab === 'clients' ? 'active' : ''}`}
          onClick={() => setActiveTab('clients')}
        >
          <Building2 size={15} strokeWidth={2.2} />
          <span>Clients ({clients.length})</span>
        </button>

        <button
          type="button"
          className={`smart-tab ${activeTab === 'projects' ? 'active' : ''}`}
          onClick={() => setActiveTab('projects')}
        >
          <FolderGit2 size={15} strokeWidth={2.2} />
          <span>Projects ({projects.length})</span>
        </button>

        <button
          type="button"
          className={`smart-tab ${activeTab === 'notifications' ? 'active' : ''}`}
          onClick={() => setActiveTab('notifications')}
        >
          <Bell size={15} strokeWidth={2.2} />
          <span>Alerts ({notificationCount})</span>
        </button>

        <button
          type="button"
          className={`smart-tab ${activeTab === 'files' ? 'active' : ''}`}
          onClick={() => setActiveTab('files')}
        >
          <Files size={15} strokeWidth={2.2} />
          <span>Files ({artifacts.length})</span>
        </button>

        <button
          type="button"
          className={`smart-tab ${activeTab === 'whatsapp' ? 'active' : ''}`}
          onClick={() => setActiveTab('whatsapp')}
        >
          <MessageCircle size={15} strokeWidth={2.2} />
          <span>WhatsApp</span>
        </button>

        <button
          type="button"
          className={`smart-tab ${activeTab === 'activity' ? 'active' : ''}`}
          onClick={() => setActiveTab('activity')}
        >
          <Activity size={15} strokeWidth={2.2} />
          <span>Activity Log</span>
        </button>
      </nav>

      {/* 4. Create Task Modal */}
      {showTaskForm && (
        <div className="modal-overlay" onClick={() => setShowTaskForm(false)}>
          <div className="modal-content task-modal-wrapper" onClick={(e) => e.stopPropagation()}>
            <TaskCreate
              clients={clients}
              users={users}
              onCreated={handleTaskCreated}
              onClose={() => setShowTaskForm(false)}
            />
          </div>
        </div>
      )}

      {/* 5. Main Content Views */}
      <div className="dashboard-content-v2">
        {/* VIEW A: Executive Overview */}
        {activeTab === 'overview' && (
          <div className="overview-tab-flow">
            {/* Notifications Callout if alerts exist - full width above the grid */}
            {notificationCount > 0 && (
              <div className="overview-alerts-wrapper">
                <JobNotifications data={visibleJobAlerts} title="Operational Job Notifications" showUsers />
              </div>
            )}

            <div className="overview-grid-v2">
              {/* Left Column (Primary Operations Analytics & Deliverables) */}
              <div className="overview-col-main">
                {/* Card 1: Team Activity & Throughput Trend */}
                <div className="dash-card">
                  <div className="dash-card-header">
                    <div className="header-title-group">
                      <Activity size={18} className="card-header-icon" />
                      <h3>Team Activity & Throughput</h3>
                    </div>
                    <span className="card-badge-soft">Last 7 Days</span>
                  </div>
                  <div className="dash-card-body">
                    <MetricsChart data={sparkData} height={210} title="Actions Logged" />
                  </div>
                </div>

                {/* Card 2: Upcoming Priority Deliverables */}
                <div className="dash-card">
                  <div className="dash-card-header">
                    <div className="header-title-group">
                      <Clock size={18} className="card-header-icon" />
                      <h3>Upcoming Priority Deliverables</h3>
                    </div>
                    <button
                      type="button"
                      className="btn-card-action"
                      onClick={() => setActiveTab('tasks')}
                    >
                      <span>View All Tasks</span>
                      <ChevronRight size={14} />
                    </button>
                  </div>
                  <UpcomingDeadlines items={deadlines} />
                </div>

                {/* Card 3: Daily Work Log Fast Bridge */}
                <div className="dash-card daily-log-bridge-card">
                  <div className="daily-bridge-left">
                    <div className="daily-bridge-icon">
                      <FileSpreadsheet size={22} strokeWidth={2.2} />
                    </div>
                    <div className="daily-bridge-text">
                      <h4>Client Daily Work Log Ready</h4>
                      <p>Track client-wise deliverables, content drafts, reviews, and completed items in a structured timeline.</p>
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

            {/* Right Column (AI Copilot, Workforce & Real-time Stream) */}
            <div className="overview-col-sidebar">
              {/* Ace AI Quick Launchpad */}
              <div className="dash-card copilot-quick-card">
                <div className="dash-card-header">
                  <div className="header-title-group">
                    <Sparkles size={18} color="#f59e0b" />
                    <h3>✦ Ask Ace AI Copilot</h3>
                  </div>
                  <span className="badge-ai-pill">READY</span>
                </div>
                <p className="card-sub-copy">
                  Ask Ace AI to run audits, reassign tasks, or generate briefings across your database.
                </p>
                <div className="copilot-action-buttons">
                  <button
                    type="button"
                    className="btn-copilot-quick"
                    onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))}
                  >
                    <span>📊 Executive Standup Briefing</span>
                    <ArrowUpRight size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn-copilot-quick"
                    onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))}
                  >
                    <span>🚨 Audit Overdue Bottlenecks</span>
                    <ArrowUpRight size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn-copilot-quick"
                    onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))}
                  >
                    <span>👥 Workforce Capacity Check</span>
                    <ArrowUpRight size={13} />
                  </button>
                </div>
              </div>

              {/* Workforce & Team Capacity Card */}
              <div className="dash-card">
                <div className="dash-card-header">
                  <div className="header-title-group">
                    <Users size={18} className="card-header-icon" />
                    <h3>Team Workforce</h3>
                  </div>
                  <span className="card-badge-soft">{users.length} Specialists</span>
                </div>
                <div className="workforce-list-v2">
                  {users.length > 0 ? (
                    users.slice(0, 6).map(u => {
                      const uTasks = tasks.filter(t => (t.assigneeId?._id || t.assigneeId) === u._id && !isDone(t))
                      const initial = (u.username || u.fullName || 'U').charAt(0).toUpperCase()
                      return (
                        <div key={u._id} className="workforce-row-v2">
                          <div className="workforce-avatar">{initial}</div>
                          <div className="workforce-info">
                            <span className="workforce-name">{u.fullName || u.username}</span>
                            <span className="workforce-role">{u.role || 'Team Member'}</span>
                          </div>
                          <div className="workforce-load">
                            <span className={`load-badge ${uTasks.length > 3 ? 'load-busy' : 'load-ok'}`}>
                              {uTasks.length} active
                            </span>
                          </div>
                        </div>
                      )
                    })
                  ) : (
                    <div className="empty-workforce">No team members registered yet.</div>
                  )}
                </div>
              </div>

              {/* Real-Time Activity Feed Card */}
              <div className="dash-card">
                <div className="dash-card-header">
                  <div className="header-title-group">
                    <Activity size={18} className="card-header-icon" />
                    <h3>Recent Operations Feed</h3>
                  </div>
                </div>
                <div className="activity-feed-wrapper-v2">
                  <ActivityFeed activities={activities.slice(0, 8)} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

        {/* VIEW B: Dedicated Full-Width Daily Work Log */}
        {activeTab === 'daily-log' && (
          <div className="dash-full-tab-view">
            <div className="full-tab-header">
              <div>
                <h2>Daily Client Work Log</h2>
                <p>Comprehensive date-wise activity, deliverables, content items, and reviews by client.</p>
              </div>
            </div>
            <div className="daily-log-full-container">
              <DailyLog adminScrollable={true} />
            </div>
          </div>
        )}

        {/* VIEW C: Tasks */}
        {activeTab === 'tasks' && (
          <div className="dash-full-tab-view">
            <div className="full-tab-header">
              <div>
                <h2>Tasks & Deliverables Roster</h2>
                <p>{tasks.length} total tasks tracked across all clients and assignees.</p>
              </div>
              <button onClick={() => setShowTaskForm(true)} className="btn-dash-primary">
                <Plus size={16} />
                <span>Create Task</span>
              </button>
            </div>
            <div className="tasks-list-grid">
              {tasks && tasks.length > 0 ? (
                tasks.map(task => (
                  <div key={task._id} className="task-card-v2">
                    <div className="task-card-top">
                      <h4>{task.title}</h4>
                      <span className={`status-pill-v2 status-${task.status}`}>{task.status}</span>
                    </div>
                    {task.description && <p className="task-card-desc">{task.description}</p>}
                    <div className="task-card-footer">
                      {task.dueDate && (
                        <span className="task-due-chip">
                          <Calendar size={12} />
                          <span>Due: {new Date(task.dueDate).toLocaleDateString()}</span>
                        </span>
                      )}
                      <span className="task-priority-chip">{task.priority || 'medium'}</span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="empty-state">No tasks created yet.</p>
              )}
            </div>
          </div>
        )}

        {/* VIEW D: Approvals */}
        {activeTab === 'approvals' && (
          <div className="dash-full-tab-view">
            <ApprovalCenter approvals={approvals} onStatusChange={handleTaskCreated} />
          </div>
        )}

        {/* VIEW E: Clients */}
        {activeTab === 'clients' && (
          <div className="dash-full-tab-view">
            <ClientsQuickAccess clients={clients} />
          </div>
        )}

        {/* VIEW F: Projects */}
        {activeTab === 'projects' && (
          <div className="dash-full-tab-view">
            <ProjectsOverview projects={projects} clients={clients} />
          </div>
        )}

        {/* VIEW G: Notifications */}
        {activeTab === 'notifications' && (
          <div className="dash-full-tab-view">
            <JobNotifications data={visibleJobAlerts} title="Operational Job Alerts" showUsers />
          </div>
        )}

        {/* VIEW H: Files */}
        {activeTab === 'files' && (
          <div className="dash-full-tab-view">
            <ArtifactsLibrary artifacts={artifacts} />
          </div>
        )}

        {/* VIEW I: WhatsApp */}
        {activeTab === 'whatsapp' && (
          <div className="dash-full-tab-view">
            <WhatsAppChat messages={messages} />
          </div>
        )}

        {/* VIEW J: Activity Log */}
        {activeTab === 'activity' && (
          <div className="dash-full-tab-view">
            <div className="full-tab-header">
              <div>
                <h2>System Activity Audit Log</h2>
                <p>{activities.length} total events recorded.</p>
              </div>
            </div>
            <ActivityFeed activities={activities} />
          </div>
        )}
      </div>
    </div>
  )
}
