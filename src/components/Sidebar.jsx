import React, { useEffect, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Sparkles,
  Users,
  ShieldAlert,
  Building2,
  CheckSquare,
  MessageSquare,
  Compass,
  CalendarDays,
  TrendingUp,
  Video,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Zap,
  UserCheck,
  Inbox,
  AlertTriangle,
  PlusSquare,
  Kanban,
  CheckCircle2,
  Lightbulb,
  Target,
  FolderOpen,
  PhoneCall,
  FileText,
  Crown,
  Clock,
  UserPlus,
  Settings,
  Bot
} from 'lucide-react'
import './sidebar.css'
import aceLogo from '../assets/ace-logo.png'
import api from '../utils/api'
import auth from '../utils/auth'
import ThemeToggle from './ThemeToggle'
import { ACE_OS_TOP_AI, ACE_OS_SECTIONS } from '../config/aceOsMenu'

const ICON_MAP = {
  sparkles: Sparkles,
  dashboard: LayoutDashboard,
  usercheck: UserCheck,
  messages: MessageSquare,
  inbox: Inbox,
  alert: AlertTriangle,
  plus: PlusSquare,
  kanban: Kanban,
  check: CheckSquare,
  checkcircle: CheckCircle2,
  calendar: CalendarDays,
  video: Video,
  building: Building2,
  compass: Compass,
  lightbulb: Lightbulb,
  target: Target,
  trending: TrendingUp,
  folder: FolderOpen,
  phone: PhoneCall,
  filetext: FileText,
  users: Users,
  crown: Crown,
  clock: Clock,
  userplus: UserPlus,
  shield: ShieldAlert,
  settings: Settings,
}

export default function Sidebar({ collapsed = false, onToggle }) {
  const navigate = useNavigate()
  const location = useLocation()
  const user = auth.getUser()
  const [unreadChatCount, setUnreadChatCount] = useState(0)
  const [myWorkCount, setMyWorkCount] = useState(0)
  const [approvalsCount, setApprovalsCount] = useState(0)
  const [doneTodayUnseen, setDoneTodayUnseen] = useState(0)
  const [routeNotifyCounts, setRouteNotifyCounts] = useState({})
  const [escalationsCount, setEscalationsCount] = useState(0)
  const [salesDealsCount, setSalesDealsCount] = useState(0)

  // Clear route-specific unread notifications when user opens that feature page
  useEffect(() => {
    if (!user || !location.pathname) return
    const currentPath = location.pathname
    setRouteNotifyCounts((prev) => {
      if (!prev[currentPath]) return prev
      const next = { ...prev }
      delete next[currentPath]
      return next
    })
    api.post('/api/notifications/mark-route-read', { route: currentPath }).catch(() => {})
  }, [location.pathname, user?.id])

  useEffect(() => {
    if (!user) return undefined
    let mounted = true
    const getTodayKey = () => {
      const d = new Date()
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    const fetchCounts = async () => {
      try {
        const todayStr = getTodayKey()
        const [chatRes, workRes, doneRes, notifRes, escRes, salesRes, appRes] = await Promise.allSettled([
          api.get('/api/teams/status'),
          api.get('/api/tasks/my-work'),
          api.get(`/api/tasks/done-today?date=${todayStr}`),
          api.get('/api/notifications/sidebar-counts'),
          api.get('/api/escalations'),
          api.get('/api/sales/deals'),
          api.get('/api/approvals'),
        ])
        if (mounted && chatRes.status === 'fulfilled' && typeof chatRes.value?.unreadTotal === 'number') {
          setUnreadChatCount(chatRes.value.unreadTotal)
        }
        if (mounted && escRes.status === 'fulfilled') {
          const escVal = escRes.value
          const activeEsc = Number(escVal?.stats?.activeCount ?? (Array.isArray(escVal?.escalations) ? escVal.escalations.length : 0))
          setEscalationsCount(activeEsc)
        }
        if (mounted && salesRes.status === 'fulfilled') {
          const deals = Array.isArray(salesRes.value?.deals) ? salesRes.value.deals : []
          setSalesDealsCount(deals.filter((d) => String(d.stage || '').toLowerCase() !== 'lost').length)
        }
        if (mounted && workRes.status === 'fulfilled') {
          const sections = workRes.value?.sections
          const assignedList = Array.isArray(sections?.assigned)
            ? sections.assigned
            : (Array.isArray(sections?.tasks)
                ? sections.tasks.filter(
                    (t) =>
                      t.board_column !== 'done' &&
                      !['completed', 'done', 'published', 'approved', 'cancelled'].includes(String(t.status || '').toLowerCase())
                  )
                : [])
          setMyWorkCount(assignedList.length)
        }
        if (mounted && doneRes.status === 'fulfilled') {
          const totalDone = Number(doneRes.value?.stats?.tasksDone ?? doneRes.value?.tasks?.length ?? 0)
          const seenKey = `ace_done_today_seen_${user?.id || 'u'}_${todayStr}`
          const seenCount = Number(localStorage.getItem(seenKey) || 0)
          if (totalDone < seenCount) {
            localStorage.setItem(seenKey, String(totalDone))
            setDoneTodayUnseen(0)
          } else {
            setDoneTodayUnseen(Math.max(0, totalDone - seenCount))
          }
        }
        if (mounted && notifRes.status === 'fulfilled' && notifRes.value?.routeCounts) {
          setRouteNotifyCounts(notifRes.value.routeCounts)
        }
        if (mounted && appRes.status === 'fulfilled') {
          const alist = Array.isArray(appRes.value?.approvals) ? appRes.value.approvals : []
          const routes = Array.isArray(appRes.value?.approvalRoutes) ? appRes.value.approvalRoutes : []
          const role = String(user?.role || '').toLowerCase()
          const isTop = role === 'superadmin' || role === 'founder'
          const pendingForMe = alist.filter((item) => {
            const st = item.current_stage
            if (!st || ['approved', 'returned', 'rejected'].includes(st)) return false
            if (isTop) return true
            const deptRoute =
              routes.find(
                (r) => item.department_id && r.departmentId && Number(r.departmentId) === Number(item.department_id)
              ) ||
              routes.find(
                (r) =>
                  item.department_name &&
                  r.departmentName &&
                  String(r.departmentName).trim().toLowerCase() === String(item.department_name).trim().toLowerCase()
              )
            const ids =
              deptRoute?.stages?.[st] || (st === 'step_1_dept_manager' ? deptRoute?.approverHeadIds : null) || []
            if (ids.length > 0) return ids.map(Number).includes(Number(user?.id))
            return role === 'admin'
          })
          setApprovalsCount(pendingForMe.length)
        }
      } catch {
        // ignore background polling errors
      }
    }
    fetchCounts()
    const timer = setInterval(fetchCounts, 8000)
    const onUnreadChanged = (ev) => {
      if (typeof ev?.detail?.unreadTotal === 'number') {
        setUnreadChatCount(ev.detail.unreadTotal)
      } else {
        fetchCounts()
      }
    }
    const onMyWorkChanged = (ev) => {
      if (typeof ev?.detail?.count === 'number') {
        setMyWorkCount(ev.detail.count)
      } else {
        fetchCounts()
      }
    }
    const onDoneTodayChanged = (ev) => {
      if (typeof ev?.detail?.count === 'number') {
        setDoneTodayUnseen(ev.detail.count)
      } else {
        fetchCounts()
      }
    }
    const onApprovalsChanged = (ev) => {
      if (typeof ev?.detail?.count === 'number') {
        setApprovalsCount(ev.detail.count)
      } else {
        fetchCounts()
      }
    }
    window.addEventListener('ace-chat-unread-updated', onUnreadChanged)
    window.addEventListener('ace-mywork-updated', onMyWorkChanged)
    window.addEventListener('ace-donetoday-updated', onDoneTodayChanged)
    window.addEventListener('ace-approvals-updated', onApprovalsChanged)
    return () => {
      mounted = false
      clearInterval(timer)
      window.removeEventListener('ace-chat-unread-updated', onUnreadChanged)
      window.removeEventListener('ace-mywork-updated', onMyWorkChanged)
      window.removeEventListener('ace-donetoday-updated', onDoneTodayChanged)
      window.removeEventListener('ace-approvals-updated', onApprovalsChanged)
    }
  }, [user?.id])
  let roles = user?.roles || (user?.role ? [user.role] : [])
  if (typeof roles === 'string') {
    try { roles = JSON.parse(roles) } catch (e) { roles = [roles] }
  }
  if (!Array.isArray(roles)) roles = roles ? [roles] : []
  const normalizedRoles = roles.map((r) => String(r).toLowerCase())

  const canSeeItem = (item) => {
    if (!item.roles || item.roles.length === 0) return true
    const effectiveRoles = [...normalizedRoles]
    const isHead = effectiveRoles.some((r) => ['department_head', 'dept_manager'].includes(r))
    const deptText = `${user?.department || ''} ${user?.designation || ''} ${user?.name || ''}`.toLowerCase()
    if (isHead && /\b(tech|it|developer|website)\b/.test(deptText)) {
      effectiveRoles.push('tech_head')
    }
    return item.roles.some((r) => effectiveRoles.includes(r.toLowerCase()))
  }

  const getBadgeMeta = (path) => {
    if (path === '/messages') {
      const n = Math.max(unreadChatCount, Number(routeNotifyCounts['/messages'] || 0))
      return n > 0 ? { count: n, bg: '#f97316', color: '#ffffff' } : null
    }
    if (path === '/ace/whatsapp-inbox') {
      const n = Number(routeNotifyCounts['/ace/whatsapp-inbox'] || 0)
      return n > 0 ? { count: n, bg: '#f97316', color: '#ffffff' } : null
    }
    if (path === '/ace/escalations') {
      const n = Math.max(escalationsCount, Number(routeNotifyCounts['/ace/escalations'] || 0))
      return n > 0 ? { count: n, bg: '#e11d48', color: '#ffffff' } : null
    }
    if (path === '/approvals' || path === '/ace/approvals') {
      const n = Math.max(approvalsCount, Number(routeNotifyCounts[path] || 0))
      return n > 0 ? { count: n, bg: '#f97316', color: '#ffffff' } : null
    }
    if (path === '/ace/done-today') {
      const n = Math.max(doneTodayUnseen, Number(routeNotifyCounts['/ace/done-today'] || 0))
      return n > 0 ? { count: n, bg: '#3f3f46', color: '#f4f4f5' } : null
    }
    if (path === '/ace/my-work') {
      const n = Math.max(myWorkCount, Number(routeNotifyCounts['/ace/my-work'] || 0))
      return n > 0 ? { count: n, bg: '#f97316', color: '#ffffff' } : null
    }
    if (path === '/ace/calls-followups') {
      const n = Number(routeNotifyCounts['/ace/calls-followups'] || 0)
      return n > 0 ? { count: n, bg: '#f97316', color: '#ffffff' } : null
    }
    if (path === '/ace/sales-leads-team') {
      const n = Math.max(salesDealsCount, Number(routeNotifyCounts['/ace/sales-leads-team'] || 0))
      return n > 0 ? { count: n, bg: '#27272a', color: '#e4e4e7' } : null
    }
    const n = Number(routeNotifyCounts[path] || 0)
    return n > 0 ? { count: n, bg: '#f97316', color: '#ffffff' } : null
  }

  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-brand-row">
        <div className="brand" title="Ace Marketing Solutions">
          {collapsed ? (
            <span className="brand-mini-a">A</span>
          ) : (
            <img src={aceLogo} alt="Ace Marketing Solutions" className="brand-logo-img" />
          )}
        </div>
        <button
          type="button"
          className="collapse-btn-top"
          onClick={onToggle}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      <nav className="menu">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))}
          className="nav-claude"
          title="Ask Ace AI Copilot (Ctrl+K)"
        >
          <div className="claude-icon-wrap">
            <Bot size={16} strokeWidth={2.3} className="menu-icon claude-sparkle" />
          </div>
          <span className="label">{ACE_OS_TOP_AI.label}</span>
          <span className="ai-status-pill">AI</span>
        </button>

        {ACE_OS_SECTIONS.map((group) => {
          const visibleItems = group.items.filter(canSeeItem)
          if (visibleItems.length === 0) return null
          return (
            <React.Fragment key={group.section}>
              <div className="menu-section-label">{group.section}</div>
              {visibleItems.map((item) => {
                const Icon = ICON_MAP[item.icon] || LayoutDashboard
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === '/'}
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    title={item.label}
                    style={{ position: 'relative' }}
                  >
                    <Icon size={18} strokeWidth={2.2} className="menu-icon" />
                    <span className="label">{item.label}</span>
                    {(() => {
                      const badge = getBadgeMeta(item.path)
                      if (!badge) return null
                      return (
                        <span
                          className="nav-unread-badge"
                          style={{
                            marginLeft: 'auto',
                            minWidth: 22,
                            height: 19,
                            padding: '0 7px',
                            borderRadius: 999,
                            background: badge.bg,
                            color: badge.color,
                            fontSize: 10.5,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            lineHeight: 1,
                            flexShrink: 0,
                            ...(collapsed
                              ? { position: 'absolute', top: 4, right: 4, minWidth: 16, height: 16, padding: '0 4px', fontSize: 9.5 }
                              : {}),
                          }}
                        >
                          {badge.count > 99 ? '99+' : badge.count}
                        </span>
                      )
                    })()}
                  </NavLink>
                )
              })}
            </React.Fragment>
          )
        })}
      </nav>

      <button
        className="collapse-btn"
        onClick={onToggle}
        aria-label="Toggle sidebar"
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
      </button>

      <div className="sidebar-footer">
        <div className="avatar">{(user?.name || user?.username || 'U').charAt(0).toUpperCase()}</div>
        <div className="user-info">
          <div className="name">{user?.name || user?.username || 'Guest'}</div>
          <div className="role">{String(roles[0] || 'guest').toUpperCase()}</div>
        </div>
        <div style={{ marginLeft: collapsed ? 0 : 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <button
            onClick={() => {
              const r = auth.getAuth()?.refresh
              api.logout(r)
              navigate('/login')
            }}
            className="btn-logout"
            title="Sign Out"
            aria-label="Sign Out"
          >
            <LogOut size={16} strokeWidth={2} />
          </button>
        </div>
      </div>
    </aside>
  )
}
