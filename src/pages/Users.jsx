import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Users as UsersIcon, Plus, Sparkles, RefreshCw, ShieldAlert, Building2 } from 'lucide-react'
import UserTable from '../components/UserTable'
import auth from '../utils/auth'
import '../components/users.css'
import '../components/dashboard.css'

export default function Users({ collapsed }) {
  const navigate = useNavigate()
  const [refresh, setRefresh] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [triggerNewUser, setTriggerNewUser] = useState(false)

  const current = auth.getUser()
  const currentRoles = current?.roles || (current?.role ? [current.role] : [])
  const isAdmin = currentRoles.some(r => typeof r === 'string' && ['admin', 'superadmin'].includes(r.toLowerCase()))

  const handleRefresh = () => {
    setRefreshing(true)
    setRefresh(r => r + 1)
    setTimeout(() => setRefreshing(false), 500)
  }

  return (
    <div className={`users-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* 1. Executive Page Header */}
      <header className="page-header-v2">
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>User & Workforce Management</h1>
            <span className="page-count-badge">ACCESS CONTROL</span>
          </div>
          <p className="page-subtitle">
            Manage team members, department hierarchy, reporting heads, roles, and platform permissions
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-dash-action"
            onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))}
            title="Ask Ace AI about team workforce"
          >
            <Sparkles size={15} strokeWidth={2.4} color="#f59e0b" />
            <span>✦ Ask Ace AI</span>
          </button>

          <button
            type="button"
            className="btn-dash-action"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Refresh team members"
          >
            <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
            <span>Refresh</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              className="btn-dash-primary"
              onClick={() => setTriggerNewUser(true)}
            >
              <Plus size={16} strokeWidth={2.5} />
              <span>Invite Member</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. Main Content & User Table */}
      <main>
        <UserTable
          onChange={() => setRefresh(r => r + 1)}
          refresh={refresh}
          openNewTrigger={triggerNewUser}
          onResetNewTrigger={() => setTriggerNewUser(false)}
        />
      </main>
    </div>
  )
}
