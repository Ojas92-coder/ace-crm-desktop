import React, { useContext, useEffect, useRef, useState } from 'react'
import { Routes, Route, Outlet, useLocation } from 'react-router-dom'
import Dashboard from './pages/Dashboard'
import Clients from './pages/Clients'
import ClientsConnections from './pages/ClientsConnections'
import Approvals from './pages/Approvals'
import Users from './pages/Users'
import Messages from './pages/Messages'
import Onboarding from './pages/Onboarding'
import SecurityLogs from './pages/SecurityLogs'
import Login from './pages/Login'
import Register from './pages/Register'
import SSOCallback from './pages/SSOCallback'
import RequireAuth from './components/RequireAuth'
import auth from './utils/auth'
import { AuthContext, AuthProvider } from './context/AuthProvider'
import { UploadQueueProvider } from './context/UploadQueueProvider'
import { authFetch } from './utils/api'
import Sidebar from './components/Sidebar'
import ClientDashboard from './pages/ClientDashboard'
import MyWork from './pages/MyWork'
import DoneToday from './pages/DoneToday'
import Escalations from './pages/Escalations'
import WhatsAppInbox from './pages/WhatsAppInbox'
import Suggestions from './pages/Suggestions'
import ClientLeadsCRM from './pages/ClientLeadsCRM'
import FilesDrive from './pages/FilesDrive'
import SalesPipeline from './pages/SalesPipeline'
import CallsFollowups from './pages/CallsFollowups'
import Proposals from './pages/Proposals'
import SalesLeadsTeam from './pages/SalesLeadsTeam'
import FounderPortal from './pages/FounderPortal'
import HrAttendance from './pages/HrAttendance'
import MarkAttendance from './pages/MarkAttendance'
import BuildApprovalTeamPage from './pages/BuildApprovalTeamPage'
import DepartmentBoards from './pages/DepartmentBoards'
import AccessLevel from './pages/AccessLevel'
import ClaudeCopilotDrawer from './components/ClaudeCopilotDrawer'
import NotificationPoller from './components/NotificationPoller'
import Campaigns from './pages/Campaigns'
import ContentCalendarPage from './pages/ContentCalendarPage'
import TaskBuilder from './pages/TaskBuilder'
import Analytics from './pages/Analytics'
import Meetings from './pages/Meetings'
import AceOsSamplePage from './pages/AceOsSamplePage'
import SettingsIntegrationsPage from './pages/SettingsIntegrationsPage'
import AppUpdatesPage from './pages/AppUpdatesPage'
import { ACE_OS_SECTIONS } from './config/aceOsMenu'

const ROUTE_PAGE_NAMES = {
  '/': 'Dashboard',
  '/ace/my-work': 'My Work',
  '/ace/done-today': 'Done Today',
  '/ace/escalations': 'Escalations',
  '/ace/whatsapp-inbox': 'WhatsApp Inbox',
  '/ace/suggestions': 'Suggestions',
  '/ace/client-leads-crm': 'Client Leads CRM',
  '/ace/files-drive': 'Files & Google Drive',
  '/ace/sales-pipeline': 'Sales Pipeline',
  '/ace/calls-followups': 'Calls & Follow-ups',
  '/ace/proposals': 'Proposals',
  '/ace/sales-leads-team': 'Sales Leads Team',
  '/ace/founder-portal': 'Founder Portal',
  '/ace/hr-attendance': 'HR & Attendance',
  '/ace/mark-attendance': 'Mark Attendance',
  '/ace/department-boards': 'Department Boards',
  '/ace/content-calendar': 'Content Calendar',
  '/clients': 'Clients',
  '/clients-connections': 'Clients Connections',
  '/campaigns': 'Campaigns',
  '/approvals': 'Approvals',
  '/worklogs': 'Task Builder',
  '/analytics': 'Analytics',
  '/meetings': 'Meetings',
  '/messages': 'Team Chat & Messages',
  '/onboarding': 'Onboarding',
  '/users': 'Users & Team',
  '/security': 'Security & Activity Logs',
  '/access-level': 'Access & Permissions',
  '/integrations': 'Integrations Hub',
  '/settings': 'Settings',
  '/app-updates': 'App Updates',
}

function resolvePageName(pathname) {
  if (ROUTE_PAGE_NAMES[pathname]) return ROUTE_PAGE_NAMES[pathname]
  if (pathname.startsWith('/clients/')) return 'Client Workspace'
  const clean = pathname.replace(/^\/ace\//, '/').replace(/^\/+/, '')
  if (!clean) return 'Dashboard'
  return clean
    .split(/[/-]/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

function RouteActivityTracker({ activeUser }) {
  const location = useLocation()
  const lastSentRef = useRef({ path: '', ts: 0 })

  useEffect(() => {
    if (!activeUser?.id) return
    const path = location.pathname || '/'
    const now = Date.now()
    if (lastSentRef.current.path === path && now - lastSentRef.current.ts < 30000) return
    lastSentRef.current = { path, ts: now }
    const pageName = resolvePageName(path)
    authFetch('/api/security/track-visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, pageName }),
    }).catch(() => {})
  }, [location.pathname, activeUser?.id])

  return null
}

export default function App(){
  const [collapsed, setCollapsed] = useState(true)
  const authCtx = useContext(AuthContext)
  const activeUser = authCtx?.user || auth.getUser()
  const isClientUser = String(activeUser?.role || '').toLowerCase() === 'client'

  useEffect(() => {
    function handleInputPointerDown(e) {
      const target = e.target?.closest?.('input, textarea, select, [contenteditable="true"]')
      if (!target) return
      if (!document.hasFocus()) {
        try { window.focus() } catch {}
        try { window.aceDesktop?.refocusWindow?.() } catch {}
        setTimeout(() => {
          try { target.focus() } catch {}
        }, 10)
      }
    }
    window.addEventListener('mousedown', handleInputPointerDown, true)
    return () => window.removeEventListener('mousedown', handleInputPointerDown, true)
  }, [])
  return (
    <UploadQueueProvider>
    <div className="app-container">
      <Routes>
        {/* Public Routes (No Sidebar) */}
        <Route path="/login" element={<Login/>} />
        <Route path="/register" element={<Register/>} />
        <Route path="/sso-callback" element={<SSOCallback/>} />

        {/* Protected Routes (With Sidebar) */}
        <Route element={
          <div className={`app-shell ${isClientUser ? 'is-client-portal' : ''}`}>
            <Sidebar
              collapsed={collapsed}
              onToggle={() => setCollapsed(s => !s)}
              onHoverExpand={() => setCollapsed(false)}
              onHoverCollapse={() => setCollapsed(true)}
            />
            <main className={`main-viewport ${collapsed ? 'collapsed' : ''}`}>
              <Outlet/>
            </main>
            {/* ✦ Omnipresent Ask Ace AI Copilot (hidden for client portal users) */}
            {!isClientUser && <ClaudeCopilotDrawer />}
            <NotificationPoller />
            <RouteActivityTracker activeUser={activeUser} />
          </div>
        }>
          <Route path="/" element={<RequireAuth><Dashboard collapsed={collapsed} onToggle={() => setCollapsed(s => !s)} /></RequireAuth>} />
          <Route path="/ace/my-work" element={<RequireAuth><MyWork collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/done-today" element={<RequireAuth><DoneToday collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/escalations" element={<RequireAuth><Escalations collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/whatsapp-inbox" element={<RequireAuth><WhatsAppInbox collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/suggestions" element={<RequireAuth featureKey="suggestions"><Suggestions collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/client-leads-crm" element={<RequireAuth featureKey="client_leads_crm"><ClientLeadsCRM collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/files-drive" element={<RequireAuth featureKey="files_drive"><FilesDrive collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/sales-pipeline" element={<RequireAuth><SalesPipeline collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/calls-followups" element={<RequireAuth><CallsFollowups collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/proposals" element={<RequireAuth><Proposals collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/sales-leads-team" element={<RequireAuth><SalesLeadsTeam collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/founder-portal" element={<RequireAuth roles={["superadmin","founder","admin","hr","tech_head"]} featureKey="founder_portal"><FounderPortal collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/hr-attendance" element={<RequireAuth roles={["superadmin","founder","admin","hr","operations","department_head","dept_manager","tech_head"]} featureKey="hr_attendance"><HrAttendance collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/mark-attendance" element={<RequireAuth><MarkAttendance collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/department-boards" element={<RequireAuth><DepartmentBoards collapsed={collapsed} /></RequireAuth>} />
          <Route path="/clients" element={<RequireAuth featureKey="clients"><Clients collapsed={collapsed} /></RequireAuth>} />
          <Route path="/clients-connections" element={<RequireAuth roles={["superadmin","founder","admin","operations","hr","tech_head"]} featureKey="clients_connections"><ClientsConnections collapsed={collapsed} /></RequireAuth>} />
          <Route path="/clients/:id" element={<RequireAuth featureKey="clients"><ClientDashboard collapsed={collapsed} /></RequireAuth>} />
          <Route path="/campaigns" element={<RequireAuth><Campaigns collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/content-calendar" element={<RequireAuth><ContentCalendarPage collapsed={collapsed} /></RequireAuth>} />
          <Route path="/approvals" element={<RequireAuth><Approvals collapsed={collapsed} /></RequireAuth>} />
          <Route path="/worklogs" element={<RequireAuth><TaskBuilder collapsed={collapsed} /></RequireAuth>} />
          <Route path="/analytics" element={<RequireAuth featureKey="analytics"><Analytics collapsed={collapsed} /></RequireAuth>} />
          <Route path="/meetings" element={<RequireAuth><Meetings collapsed={collapsed} /></RequireAuth>} />
          <Route path="/messages" element={<RequireAuth><Messages collapsed={collapsed} /></RequireAuth>} />
          <Route path="/onboarding" element={<RequireAuth featureKey="onboarding"><Onboarding collapsed={collapsed} /></RequireAuth>} />
          <Route path="/users" element={<RequireAuth roles={["superadmin","founder","admin","hr","tech_head"]} featureKey="users"><Users collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/access-level" element={<RequireAuth roles={["superadmin","founder"]}><AccessLevel collapsed={collapsed} /></RequireAuth>} />
          <Route path="/security" element={<RequireAuth roles={["superadmin","founder","admin","hr","tech_head"]} featureKey="security"><SecurityLogs collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/approval-team" element={<RequireAuth roles={["superadmin","founder","admin","hr","tech_head"]} featureKey="approval_team"><BuildApprovalTeamPage collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/settings" element={<RequireAuth><SettingsIntegrationsPage collapsed={collapsed} pageMode="settings" /></RequireAuth>} />
          <Route path="/ace/integrations" element={<RequireAuth roles={["superadmin","founder","admin","hr","tech_head"]} featureKey="integrations"><SettingsIntegrationsPage collapsed={collapsed} pageMode="integrations" /></RequireAuth>} />
          <Route path="/ace/settings-integrations" element={<RequireAuth roles={["superadmin","founder","admin","hr","tech_head"]} featureKey="integrations"><SettingsIntegrationsPage collapsed={collapsed} pageMode="integrations" /></RequireAuth>} />
          <Route path="/ace/app-updates" element={<RequireAuth roles={["superadmin","founder"]} featureKey="app_updates"><AppUpdatesPage collapsed={collapsed} /></RequireAuth>} />

          {ACE_OS_SECTIONS.flatMap((group) =>
            group.items
              .filter((item) => !item.implemented)
              .map((item) => (
                <Route
                  key={item.path}
                  path={item.path}
                  element={
                    <RequireAuth roles={item.roles}>
                      <AceOsSamplePage
                        title={item.label}
                        section={group.section}
                        description={item.description}
                        routePath={item.path}
                        highlights={item.highlights}
                      />
                    </RequireAuth>
                  }
                />
              ))
          )}
        </Route>
      </Routes>
    </div>
    </UploadQueueProvider>
  )
}
