import React, { Suspense, lazy, useState } from 'react'
import { Routes, Route, Outlet, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import Login from './pages/Login'
import Register from './pages/Register'
import SSOCallback from './pages/SSOCallback'
import RequireAuth from './components/RequireAuth'
import Sidebar from './components/Sidebar'
import ThemeToggle from './components/ThemeToggle'
import NotificationPoller from './components/NotificationPoller'
import { ACE_OS_SECTIONS } from './config/aceOsMenu'

// Lazy-loaded pages for instant startup and route-level code splitting
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Clients = lazy(() => import('./pages/Clients'))
const ClientDashboard = lazy(() => import('./pages/ClientDashboard'))
const Approvals = lazy(() => import('./pages/Approvals'))
const Users = lazy(() => import('./pages/Users'))
const Messages = lazy(() => import('./pages/Messages'))
const Onboarding = lazy(() => import('./pages/Onboarding'))
const SecurityLogs = lazy(() => import('./pages/SecurityLogs'))
const ClaudeAIAgent = lazy(() => import('./pages/ClaudeAIAgent'))
const MyWork = lazy(() => import('./pages/MyWork'))
const DoneToday = lazy(() => import('./pages/DoneToday'))
const Escalations = lazy(() => import('./pages/Escalations'))
const WhatsAppInbox = lazy(() => import('./pages/WhatsAppInbox'))
const Suggestions = lazy(() => import('./pages/Suggestions'))
const ClientLeadsCRM = lazy(() => import('./pages/ClientLeadsCRM'))
const FilesDrive = lazy(() => import('./pages/FilesDrive'))
const SalesPipeline = lazy(() => import('./pages/SalesPipeline'))
const CallsFollowups = lazy(() => import('./pages/CallsFollowups'))
const Proposals = lazy(() => import('./pages/Proposals'))
const SalesLeadsTeam = lazy(() => import('./pages/SalesLeadsTeam'))
const FounderPortal = lazy(() => import('./pages/FounderPortal'))
const HrAttendance = lazy(() => import('./pages/HrAttendance'))
const MarkAttendance = lazy(() => import('./pages/MarkAttendance'))
const BuildApprovalTeamPage = lazy(() => import('./pages/BuildApprovalTeamPage'))
const DepartmentBoards = lazy(() => import('./pages/DepartmentBoards'))
const Campaigns = lazy(() => import('./pages/Campaigns'))
const WorkLogs = lazy(() => import('./pages/WorkLogs'))
const Analytics = lazy(() => import('./pages/Analytics'))
const Meetings = lazy(() => import('./pages/Meetings'))
const AceOsSamplePage = lazy(() => import('./pages/AceOsSamplePage'))
const SettingsIntegrationsPage = lazy(() => import('./pages/SettingsIntegrationsPage'))
const ClaudeCopilotDrawer = lazy(() => import('./components/ClaudeCopilotDrawer'))

function PageFallback() {
  return (
    <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted, #6b7280)', fontSize: 13, fontWeight: 500 }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        <div className="cd-spinner" />
        <span>Loading...</span>
      </div>
    </div>
  )
}

export default function App() {
  const [collapsed, setCollapsed] = useState(false)
  const navigate = useNavigate()

  return (
    <div className="app-container">
      <Routes>
        {/* Public Routes (No Sidebar) */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/sso-callback" element={<SSOCallback />} />

        {/* Protected Routes (With Sidebar) */}
        <Route
          element={
            <div className="app-shell">
              <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((s) => !s)} />
              <main className={`main-viewport ${collapsed ? 'collapsed' : ''}`} style={{ position: 'relative' }}>
                <div className="ace-floating-nav-pill">
                  <button
                    type="button"
                    onClick={() => navigate(-1)}
                    title="Go Back"
                    aria-label="Go Back"
                    className="ace-nav-arrow-btn"
                  >
                    <ArrowLeft size={15} strokeWidth={2.2} />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(1)}
                    title="Go Forward"
                    aria-label="Go Forward"
                    className="ace-nav-arrow-btn"
                  >
                    <ArrowRight size={15} strokeWidth={2.2} />
                  </button>
                  <div className="ace-nav-divider" />
                  <div style={{ display: 'flex', alignItems: 'center', transform: 'scale(1.06)' }} title="Toggle dark / light mode">
                    <ThemeToggle />
                  </div>
                </div>
                <Suspense fallback={<PageFallback />}>
                  <Outlet />
                </Suspense>
              </main>
              <Suspense fallback={null}>
                <ClaudeCopilotDrawer />
              </Suspense>
              <NotificationPoller />
            </div>
          }
        >
          <Route path="/" element={<RequireAuth><Dashboard collapsed={collapsed} onToggle={() => setCollapsed((s) => !s)} /></RequireAuth>} />
          <Route path="/claude" element={<RequireAuth><ClaudeAIAgent collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/my-work" element={<RequireAuth><MyWork collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/done-today" element={<RequireAuth><DoneToday collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/escalations" element={<RequireAuth><Escalations collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/whatsapp-inbox" element={<RequireAuth><WhatsAppInbox collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/suggestions" element={<RequireAuth><Suggestions collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/client-leads-crm" element={<RequireAuth><ClientLeadsCRM collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/files-drive" element={<RequireAuth><FilesDrive collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/sales-pipeline" element={<RequireAuth><SalesPipeline collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/calls-followups" element={<RequireAuth><CallsFollowups collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/proposals" element={<RequireAuth><Proposals collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/sales-leads-team" element={<RequireAuth><SalesLeadsTeam collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/founder-portal" element={<RequireAuth roles={['superadmin', 'founder', 'admin', 'hr', 'tech_head']}><FounderPortal collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/hr-attendance" element={<RequireAuth roles={['superadmin', 'founder', 'admin', 'hr', 'operations', 'department_head', 'dept_manager', 'tech_head']}><HrAttendance collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/mark-attendance" element={<RequireAuth><MarkAttendance collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/department-boards" element={<RequireAuth><DepartmentBoards collapsed={collapsed} /></RequireAuth>} />
          <Route path="/clients" element={<RequireAuth><Clients collapsed={collapsed} /></RequireAuth>} />
          <Route path="/clients/:id" element={<RequireAuth><ClientDashboard collapsed={collapsed} /></RequireAuth>} />
          <Route path="/campaigns" element={<RequireAuth><Campaigns collapsed={collapsed} /></RequireAuth>} />
          <Route path="/approvals" element={<RequireAuth><Approvals collapsed={collapsed} /></RequireAuth>} />
          <Route path="/worklogs" element={<RequireAuth><WorkLogs collapsed={collapsed} /></RequireAuth>} />
          <Route path="/analytics" element={<RequireAuth><Analytics collapsed={collapsed} /></RequireAuth>} />
          <Route path="/meetings" element={<RequireAuth><Meetings collapsed={collapsed} /></RequireAuth>} />
          <Route path="/messages" element={<RequireAuth><Messages collapsed={collapsed} /></RequireAuth>} />
          <Route path="/onboarding" element={<RequireAuth><Onboarding collapsed={collapsed} /></RequireAuth>} />
          <Route path="/users" element={<RequireAuth roles={['superadmin', 'founder', 'admin', 'hr', 'tech_head']}><Users collapsed={collapsed} /></RequireAuth>} />
          <Route path="/security" element={<RequireAuth roles={['superadmin', 'founder', 'admin', 'hr', 'tech_head']}><SecurityLogs collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/approval-team" element={<RequireAuth roles={['superadmin', 'founder', 'admin', 'hr', 'tech_head']}><BuildApprovalTeamPage collapsed={collapsed} /></RequireAuth>} />
          <Route path="/ace/settings" element={<RequireAuth roles={['superadmin', 'founder', 'admin', 'hr', 'tech_head']}><SettingsIntegrationsPage collapsed={collapsed} pageMode="settings" /></RequireAuth>} />
          <Route path="/ace/integrations" element={<RequireAuth roles={['superadmin', 'founder', 'admin', 'hr', 'tech_head']}><SettingsIntegrationsPage collapsed={collapsed} pageMode="integrations" /></RequireAuth>} />
          <Route path="/ace/settings-integrations" element={<RequireAuth roles={['superadmin', 'founder', 'admin', 'hr', 'tech_head']}><SettingsIntegrationsPage collapsed={collapsed} pageMode="integrations" /></RequireAuth>} />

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
  )
}
