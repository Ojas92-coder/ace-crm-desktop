import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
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
  Link2,
  Plug,
  Lock,
  Download,
} from 'lucide-react'
import './sidebar.css'
import api from '../utils/api'
import auth from '../utils/auth'
import ThemeToggle from './ThemeToggle'
import aceAppLogo from '../assets/ace-app-logo.png'
import { ACE_OS_TOP_AI, ACE_OS_SECTIONS } from '../config/aceOsMenu'

const ICON_MAP = {
  sparkles: Sparkles,
  plug: Plug,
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
  lock: Lock,
  settings: Settings,
  link: Link2,
  download: Download,
}

function compareSemver(a = '0.0.0', b = '0.0.0') {
  const pa = String(a).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0)
  const pb = String(b).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0)
  const len = Math.max(pa.length, pb.length, 3)
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] || 0
    const vb = pb[i] || 0
    if (va > vb) return 1
    if (va < vb) return -1
  }
  return 0
}

export default function Sidebar({ collapsed = false, onToggle, onHoverExpand, onHoverCollapse }) {
  const navigate = useNavigate()
  const location = useLocation()
  const user = auth.getUser()
  const [avatarFailed, setAvatarFailed] = useState(false)
  const [unreadChatCount, setUnreadChatCount] = useState(0)
  const [myWorkCount, setMyWorkCount] = useState(0)
  const [approvalsCount, setApprovalsCount] = useState(0)
  const [doneTodayUnseen, setDoneTodayUnseen] = useState(0)
  const [routeNotifyCounts, setRouteNotifyCounts] = useState({})
  const [portalUnreadChatCount, setPortalUnreadChatCount] = useState(0)

  // Desktop App Version & Update Bar
  const currentAppVersion = window.aceDesktop?.appVersion || '1.0.0'
  const [latestRelease, setLatestRelease] = useState(null)
  const [updatingApp, setUpdatingApp] = useState(false)
  const [updatePct, setUpdatePct] = useState(0)
  const [updateStage, setUpdateStage] = useState('')

  useEffect(() => {
    if (!user) return undefined
    let mounted = true
    const checkLatestRelease = async () => {
      try {
        const res = await api.authFetch('/api/app-updates/latest')
        if (!res.ok) return
        const d = await res.json()
        if (mounted && d?.release) {
          setLatestRelease(d.release)
        } else if (mounted) {
          setLatestRelease(null)
        }
      } catch {}
    }
    checkLatestRelease()
    const timer = setInterval(checkLatestRelease, 60000)
    window.addEventListener('ace-app-release-updated', checkLatestRelease)
    let unsubProgress = null
    if (window.aceDesktop?.onUpdateProgress) {
      unsubProgress = window.aceDesktop.onUpdateProgress((info) => {
        if (!mounted) return
        if (typeof info?.pct === 'number') setUpdatePct(info.pct)
        if (info?.status === 'downloading') setUpdateStage('Downloading...')
        else if (info?.status === 'installing') setUpdateStage('Installing...')
      })
    }
    return () => {
      mounted = false
      clearInterval(timer)
      window.removeEventListener('ace-app-release-updated', checkLatestRelease)
      if (unsubProgress) unsubProgress()
    }
  }, [user?.id])

  const hasNewUpdate = Boolean(
    latestRelease?.version && compareSemver(latestRelease.version, currentAppVersion) > 0
  )

  const handleInstallUpdate = async () => {
    if (!latestRelease || updatingApp) return
    const token = auth.getToken() || ''
    const downloadUrl = api.resolveUrl(
      `/api/app-updates/download/${latestRelease.id}?token=${encodeURIComponent(token)}`
    )
    if (window.aceDesktop?.installAppUpdate) {
      setUpdatingApp(true)
      setUpdatePct(0)
      setUpdateStage('Starting...')
      try {
        await window.aceDesktop.installAppUpdate({
          downloadUrl,
          fileName: latestRelease.file_name || `Ace-OS-Setup-${latestRelease.version}.exe`,
          version: latestRelease.version,
        })
      } catch (err) {
        setUpdatingApp(false)
        setUpdateStage('')
        window.alert(err?.message || 'Update download failed')
      }
    } else {
      window.open(downloadUrl, '_blank', 'noopener')
    }
  }

  const isClientUser = String(user?.role || '').toLowerCase() === 'client'

  useEffect(() => {
    if (!user || !isClientUser) return undefined
    let mounted = true
    const fetchPortalUnreadCount = async () => {
      try {
        const clientsRes = await api.authFetch('/api/clients')
        if (!clientsRes.ok) throw new Error('Failed to load client account for chat notifications')
        const clientsData = await clientsRes.json()
        const clients = Array.isArray(clientsData) ? clientsData : (clientsData?.clients || [])
        const clientId = clients[0]?.id
        if (!clientId) {
          if (mounted) setPortalUnreadChatCount(0)
          return
        }
        const countRes = await api.authFetch(`/api/clients/${clientId}/portal-messages/unread-count`)
        if (!countRes.ok) throw new Error('Failed to load client chat notification count')
        const countData = await countRes.json()
        if (mounted) setPortalUnreadChatCount(Number(countData?.unreadCount || 0))
      } catch (error) {
        console.error('Client chat notification count error:', error)
      }
    }

    fetchPortalUnreadCount()
    const timer = setInterval(fetchPortalUnreadCount, 15000)
    const onPortalUnreadChanged = (event) => {
      if (typeof event?.detail?.unreadCount === 'number') {
        setPortalUnreadChatCount(event.detail.unreadCount)
      } else {
        fetchPortalUnreadCount()
      }
    }
    window.addEventListener('ace-client-chat-unread-updated', onPortalUnreadChanged)
    return () => {
      mounted = false
      clearInterval(timer)
      window.removeEventListener('ace-client-chat-unread-updated', onPortalUnreadChanged)
    }
  }, [user?.id, isClientUser])

  // Clear route-specific unread notifications when user opens that feature page
  useEffect(() => {
    if (!user || isClientUser || !location.pathname) return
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
    if (!user || isClientUser) return undefined
    let mounted = true
    const getTodayKey = () => {
      const d = new Date()
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    const fetchCounts = async () => {
      try {
        const todayStr = getTodayKey()
        const [chatRes, workRes, doneRes, notifRes, appRes] = await Promise.allSettled([
          api.get('/api/teams/status'),
          api.get('/api/tasks/my-work'),
          api.get(`/api/tasks/done-today?date=${todayStr}`),
          api.get('/api/notifications/sidebar-counts'),
          api.get('/api/approvals'),
        ])
        if (mounted && chatRes.status === 'fulfilled' && typeof chatRes.value?.unreadTotal === 'number') {
          setUnreadChatCount(chatRes.value.unreadTotal)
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
    window.addEventListener('ace-notifications-updated', fetchCounts)
    return () => {
      mounted = false
      clearInterval(timer)
      window.removeEventListener('ace-chat-unread-updated', onUnreadChanged)
      window.removeEventListener('ace-mywork-updated', onMyWorkChanged)
      window.removeEventListener('ace-donetoday-updated', onDoneTodayChanged)
      window.removeEventListener('ace-approvals-updated', onApprovalsChanged)
      window.removeEventListener('ace-notifications-updated', fetchCounts)
    }
  }, [user?.id])
  let roles = user?.roles || (user?.role ? [user.role] : [])
  if (typeof roles === 'string') {
    try { roles = JSON.parse(roles) } catch (e) { roles = [roles] }
  }
  if (!Array.isArray(roles)) roles = roles ? [roles] : []
  const normalizedRoles = roles.map((r) => String(r).toLowerCase())

  const canSeeItem = (item) => {
    if (item.featureKey) {
      const fp = user?.featurePermissions?.[item.featureKey]
      if (fp === 'read' || fp === 'write') return true
    }
    if (!item.roles || item.roles.length === 0) return true
    const effectiveRoles = [...normalizedRoles]
    const isHead = effectiveRoles.some((r) => ['department_head', 'dept_manager'].includes(r))
    const deptText = `${user?.department || ''} ${user?.designation || ''} ${user?.name || ''}`.toLowerCase()
    if (isHead && /\b(tech|it|developer|website)\b/.test(deptText)) {
      effectiveRoles.push('tech_head')
    }
    return item.roles.some((r) => effectiveRoles.includes(r.toLowerCase()))
  }

  useEffect(() => {
    if (!user || isClientUser) return
    const path = location.pathname
    if (!path) return
    if (Number(routeNotifyCounts[path] || 0) > 0) {
      setRouteNotifyCounts((prev) => ({ ...prev, [path]: 0 }))
      api.authFetch('/api/notifications/mark-route-read', {
        method: 'POST',
        body: JSON.stringify({ route: path }),
      }).catch(() => {})
    }
  }, [location.pathname, routeNotifyCounts, user?.id, isClientUser])

  const getBadgeCount = (path) => {
    if (path === '/messages') return Math.max(unreadChatCount, Number(routeNotifyCounts['/messages'] || 0))
    if (path === '/ace/my-work') return Math.max(myWorkCount, Number(routeNotifyCounts['/ace/my-work'] || 0))
    if (path === '/ace/approvals') return Math.max(approvalsCount, Number(routeNotifyCounts['/ace/approvals'] || 0))
    if (path === '/ace/done-today') return doneTodayUnseen
    return Number(routeNotifyCounts[path] || 0)
  }

  const avatarRaw = user?.avatar || user?.avatar_url || user?.profile_image || user?.picture || ''
  const avatarUrl = avatarRaw ? api.resolveUrl(avatarRaw) : ''
  const [hoverTip, setHoverTip] = useState(null)

  useEffect(() => {
    if (!collapsed) setHoverTip(null)
  }, [collapsed])

  const showTip = (e, label) => {
    if (!collapsed || !label) return
    const rect = e.currentTarget.getBoundingClientRect()
    setHoverTip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 12,
    })
  }

  const hideTip = () => setHoverTip(null)

  return (
    <aside
      className={`sidebar ${collapsed ? 'collapsed' : ''}`}
      onMouseEnter={() => onHoverExpand && onHoverExpand()}
      onMouseLeave={() => onHoverCollapse && onHoverCollapse()}
    >
      <div className="brand">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <div className="brand-logo-wrap">
            <img src="./ace-logo.png" alt="Ace Marketing Solutions" className="brand-logo-img" />
          </div>
          <img src="./ace-mark.png" alt="Ace OS" className="brand-mark-img" />
        </div>
        {!collapsed && (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '3px 9px',
              borderRadius: 999,
              background: 'rgba(148, 163, 184, 0.16)',
              border: '1px solid rgba(148, 163, 184, 0.3)',
              color: '#e2e8f0',
              fontSize: 11,
              fontWeight: 750,
              letterSpacing: '0.02em',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981' }} />
            v{currentAppVersion}
          </span>
        )}
      </div>

      {/* Update Available Button (only shown when a newer version is published, or compact version when collapsed) */}
      {(hasNewUpdate || collapsed) && (
        <div
          style={{
            padding: collapsed ? '0 8px 8px' : '0 14px 10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {!collapsed ? (
            <button
              type="button"
              onClick={handleInstallUpdate}
              disabled={updatingApp}
              title={latestRelease?.release_notes || `Update to v${latestRelease?.version}`}
              style={{
                width: '100%',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                padding: '7px 12px',
                borderRadius: 10,
                border: 'none',
                background: 'linear-gradient(135deg, #2563eb 0%, #10b981 100%)',
                color: '#ffffff',
                fontSize: 12,
                fontWeight: 800,
                cursor: updatingApp ? 'wait' : 'pointer',
                boxShadow: '0 4px 12px rgba(37, 99, 235, 0.4)',
              }}
            >
              <Download size={13} />
              <span>
                {updatingApp
                  ? `${updateStage || 'Updating'} ${updatePct}%`
                  : `Update to v${latestRelease.version}`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={hasNewUpdate ? handleInstallUpdate : undefined}
              onMouseEnter={(e) =>
                showTip(
                  e,
                  hasNewUpdate
                    ? updatingApp
                      ? `Updating (${updatePct}%)...`
                      : `New Update v${latestRelease.version} — Click to Install`
                    : `Ace OS v${currentAppVersion}`
                )
              }
              onMouseLeave={hideTip}
              style={{
                padding: '3px 6px',
                borderRadius: 999,
                border: hasNewUpdate ? 'none' : '1px solid rgba(148, 163, 184, 0.28)',
                background: hasNewUpdate
                  ? 'linear-gradient(135deg, #2563eb 0%, #10b981 100%)'
                  : 'rgba(148, 163, 184, 0.14)',
                color: '#ffffff',
                fontSize: 9.5,
                fontWeight: 800,
                cursor: hasNewUpdate ? 'pointer' : 'default',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
              }}
            >
              {hasNewUpdate ? <Download size={10} /> : null}
              <span>{hasNewUpdate ? (updatingApp ? `${updatePct}%` : 'UPD') : `v${currentAppVersion}`}</span>
            </button>
          )}
        </div>
      )}

      <nav className="menu" onScroll={hideTip}>
        {isClientUser ? (
          <>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))}
              className="nav-claude"
              onMouseEnter={(e) => showTip(e, 'Ask Ace AI')}
              onMouseLeave={hideTip}
              style={{ marginBottom: 10 }}
            >
              <div className="claude-icon-wrap">
                <Sparkles size={15} strokeWidth={2.4} className="menu-icon claude-sparkle" />
              </div>
              <span className="label">Ask Ace AI</span>
              <span className="ai-status-pill">AI</span>
            </button>
            <div className="menu-section-label">Client Portal</div>
            {[
              { path: '/', label: 'Home', icon: 'dashboard' },
              { path: '/?tab=chat', label: 'Team Chat', icon: 'messages' },
              { path: '/?tab=requests', label: 'Raise Tickets', icon: 'filetext' },
              { path: '/?tab=approvals', label: 'Approvals', icon: 'check' },
              { path: '/?tab=suggestions', label: 'Reference & Suggestion', icon: 'lightbulb' },
              { path: '/?tab=leads', label: 'Leads', icon: 'target' },
              { path: '/?tab=reports', label: 'Reports', icon: 'trending' },
              { path: '/ace/settings', label: 'Settings', icon: 'settings' },
            ].map((item) => {
              const Icon = ICON_MAP[item.icon] || LayoutDashboard
              const currentFull = `${location.pathname}${location.search || ''}`
              const active =
                item.path === '/'
                  ? location.pathname === '/' && (!location.search || location.search === '?tab=overview')
                  : currentFull === item.path
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={() => (active ? 'active' : '')}
                  onMouseEnter={(e) => showTip(e, item.label)}
                  onMouseLeave={hideTip}
                >
                  <Icon size={18} strokeWidth={2.2} className="menu-icon" />
                  <span className="label">{item.label}</span>
                  {item.path === '/?tab=chat' && portalUnreadChatCount > 0 && (
                    <span
                      className="nav-unread-badge"
                      style={{
                        marginLeft: 'auto',
                        minWidth: 20,
                        height: 20,
                        padding: '0 6px',
                        borderRadius: 999,
                        background: '#ef4444',
                        color: '#ffffff',
                        fontSize: 11,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        lineHeight: 1,
                      }}
                    >
                      {portalUnreadChatCount > 99 ? '99+' : portalUnreadChatCount}
                    </span>
                  )}
                </NavLink>
              )
            })}
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))}
              className="nav-claude"
              onMouseEnter={(e) => showTip(e, ACE_OS_TOP_AI.label)}
              onMouseLeave={hideTip}
            >
              <div className="claude-icon-wrap">
                <Sparkles size={15} strokeWidth={2.4} className="menu-icon claude-sparkle" />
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
                        onMouseEnter={(e) => showTip(e, item.label)}
                        onMouseLeave={hideTip}
                        style={{ position: 'relative' }}
                      >
                        <Icon size={18} strokeWidth={2.2} className="menu-icon" />
                        <span className="label">{item.label}</span>
                        {getBadgeCount(item.path) > 0 && (
                          <span
                            className="nav-unread-badge"
                            style={{
                              marginLeft: 'auto',
                              minWidth: 20,
                              height: 20,
                              padding: '0 6px',
                              borderRadius: 999,
                              background: '#ef4444',
                              color: '#ffffff',
                              fontSize: 11,
                              fontWeight: 700,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              lineHeight: 1,
                              boxShadow: '0 2px 6px rgba(239, 68, 68, 0.35)',
                              ...(collapsed
                                ? { position: 'absolute', top: 6, right: 6, minWidth: 16, height: 16, padding: '0 4px', fontSize: 10 }
                                : {}),
                            }}
                          >
                            {getBadgeCount(item.path) > 99 ? '99+' : getBadgeCount(item.path)}
                          </span>
                        )}
                      </NavLink>
                    )
                  })}
                </React.Fragment>
              )
            })}
          </>
        )}
      </nav>

      <div className="sidebar-footer">
        <div className="avatar" style={{ overflow: 'hidden' }}>
          {avatarUrl && !avatarFailed ? (
            <img
              src={avatarUrl}
              alt={user?.name || user?.username || 'Profile'}
              onError={() => setAvatarFailed(true)}
              style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit', display: 'block' }}
            />
          ) : (
            (user?.name || user?.username || 'U').charAt(0).toUpperCase()
          )}
        </div>
        <div className="user-info">
          <div className="name">{user?.name || user?.username || 'Guest'}</div>
          <div className="role">{String(roles[0] || 'guest').toUpperCase()}</div>
        </div>
        <div className="footer-actions">
          <div className="footer-actions-row">
            <ThemeToggle />
            <button
              onClick={() => {
                const r = auth.getAuth()?.refresh
                api.logout(r)
                navigate('/login')
              }}
              className="btn-logout"
              onMouseEnter={(e) => showTip(e, 'Sign Out')}
              onMouseLeave={hideTip}
              aria-label="Sign Out"
            >
              <LogOut size={16} strokeWidth={2} />
            </button>
          </div>
        </div>
      </div>

      {collapsed &&
        hoverTip &&
        createPortal(
          <div
            className="sidebar-floating-tooltip"
            style={{ top: hoverTip.top, left: hoverTip.left }}
            role="tooltip"
          >
            {hoverTip.label}
          </div>,
          document.body
        )}
    </aside>
  )
}
