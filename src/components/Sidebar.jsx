import React from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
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
  Settings
} from 'lucide-react'
import './sidebar.css'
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
  const user = auth.getUser()
  let roles = user?.roles || (user?.role ? [user.role] : [])
  if (typeof roles === 'string') {
    try { roles = JSON.parse(roles) } catch (e) { roles = [roles] }
  }
  if (!Array.isArray(roles)) roles = roles ? [roles] : []
  const normalizedRoles = roles.map((r) => String(r).toLowerCase())

  const canSeeItem = (item) => {
    if (!item.roles || item.roles.length === 0) return true
    return item.roles.some((r) => normalizedRoles.includes(r.toLowerCase()))
  }

  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <div className="brand" title="Ace OS // Ace Marketing Solutions">
        <Zap size={20} strokeWidth={2.6} className="brand-icon-zap" />
        <span className="brand-text">Ace OS</span>
      </div>

      <nav className="menu">
        <NavLink
          to={ACE_OS_TOP_AI.path}
          className={({ isActive }) => (isActive ? 'active nav-claude' : 'nav-claude')}
          title="Ask Ace AI Copilot"
        >
          <div className="claude-icon-wrap">
            <Sparkles size={18} strokeWidth={2.4} className="menu-icon claude-sparkle" />
          </div>
          <span className="label">{ACE_OS_TOP_AI.label}</span>
          <span className="ai-status-pill">{ACE_OS_TOP_AI.badge}</span>
        </NavLink>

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
                  >
                    <Icon size={18} strokeWidth={2.2} className="menu-icon" />
                    <span className="label">{item.label}</span>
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
        <div style={{ marginLeft: 'auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <ThemeToggle />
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
      </div>
    </aside>
  )
}
