import React, { useEffect, useMemo, useState } from 'react'
import {
  Users as UsersIcon,
  Shield,
  UserCheck,
  Building2,
  Search,
  Plus,
  Trash2,
  Edit3,
  X,
  Layers,
  List
} from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import UserForm from './UserForm'
import './dashboard.css'

function personLabel(user) {
  return user?.fullName || user?.username || user?.email || 'User'
}

function departmentHeadId(user) {
  if (!user?.departmentHead) return ''
  return typeof user.departmentHead === 'object' ? user.departmentHead._id : user.departmentHead
}

function normalizeRole(role) {
  const value = String(role || '').toLowerCase().trim().replace(/\s+/g, '_').replace(/-/g, '_')
  return value === 'departmenthead' ? 'department_head' : value
}

function primaryRole(user) {
  const roles = (user?.roles || ['user']).map(normalizeRole)
  if (roles.includes('superadmin')) return 'superadmin'
  if (roles.includes('admin')) return 'admin'
  if (roles.includes('department_head')) return 'department_head'
  return 'user'
}

function roleLabel(role) {
  if (role === 'superadmin') return 'Super Admin'
  if (role === 'admin') return 'Admin'
  if (role === 'department_head') return 'Dept Head'
  return 'Specialist'
}

export default function UserTable({ refresh, onChange, openNewTrigger, onResetNewTrigger }) {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [search, setSearch] = useState('')
  const [viewMode, setViewMode] = useState('table') // 'table' or 'departments'

  async function load() {
    setLoading(true)
    try {
      const res = await authFetch('/api/users')
      if (!res.ok) throw new Error('Failed to load users')
      const list = await res.json()
      setUsers(list)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [refresh])

  useEffect(() => {
    if (openNewTrigger) {
      openNew()
      onResetNewTrigger && onResetNewTrigger()
    }
  }, [openNewTrigger])

  const current = auth.getUser()
  const currentRoles = current?.roles || (current?.role ? [current.role] : [])
  const isSuperAdmin = currentRoles.some(r => String(r).toLowerCase() === 'superadmin')
  const isAdmin = currentRoles.some(r => typeof r === 'string' && ['admin', 'superadmin'].includes(r.toLowerCase()))

  const departmentGroups = useMemo(() => {
    const grouped = new Map()
    users.forEach(user => {
      const name = user.department || 'General Operations'
      const group = grouped.get(name) || { name, heads: [], members: [] }
      if (primaryRole(user) === 'user' && departmentHeadId(user)) group.members.push(user)
      else group.heads.push(user)
      grouped.set(name, group)
    })

    return Array.from(grouped.values()).sort((a, b) => {
      if (a.name === 'General Operations') return 1
      if (b.name === 'General Operations') return -1
      return a.name.localeCompare(b.name)
    })
  }, [users])

  const adminCount = users.filter(user => ['admin', 'superadmin'].includes(primaryRole(user))).length
  const headCount = users.filter(user => primaryRole(user) === 'department_head').length
  const subUserCount = users.filter(user => primaryRole(user) === 'user').length
  const canManageUser = user => isSuperAdmin || ['department_head', 'user'].includes(primaryRole(user))

  function openNew() {
    if (!isAdmin) return alert('You need admin rights to invite users')
    setSelected(null)
    setShowForm(true)
  }

  function openEdit(u) {
    if (!isAdmin) return alert('You need admin rights to edit users')
    setSelected(u)
    setShowForm(true)
  }

  async function doDelete(id) {
    if (!confirm('Are you sure you want to delete this user?')) return
    try {
      const res = await authFetch('/api/users/' + id, { method: 'DELETE' })
      if (!res.ok) throw new Error('Delete failed')
      await load()
      onChange && onChange()
    } catch (e) {
      alert(e.message || 'Error deleting user')
    }
  }

  const [teamFilter, setTeamFilter] = useState('all') // 'all' | 'video' | 'graphic'

  const filteredUsers = useMemo(() => {
    return users.filter(u => {
      const dept = String(u.department || '').toLowerCase()
      if (teamFilter === 'video') {
        if (!dept.includes('video') && !dept.includes('reel') && !dept.includes('motion') && !dept.includes('edit')) return false
      } else if (teamFilter === 'graphic') {
        if (!dept.includes('graphic') && !dept.includes('visual') && !dept.includes('design') && !dept.includes('carousel') && !dept.includes('art')) return false
      }

      if (!search.trim()) return true
      const s = search.toLowerCase()
      const name = (u.fullName || u.username || '').toLowerCase()
      const email = (u.email || '').toLowerCase()
      const role = roleLabel(primaryRole(u)).toLowerCase()
      return name.includes(s) || email.includes(s) || dept.includes(s) || role.includes(s)
    })
  }, [users, search, teamFilter])

  return (
    <div className="user-management-container">
      {/* 1. Top Executive KPI Ribbon */}
      <section className="dash-kpi-ribbon" style={{ marginBottom: 24 }}>
        <div className="kpi-card card-indigo">
          <div className="kpi-icon-wrap icon-indigo">
            <UsersIcon size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Workforce Roster</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{users.length}</span>
              <span className="kpi-sub-badge badge-active">{subUserCount} Specialists</span>
            </div>
            <span className="kpi-footer-note">Active profiles in directory</span>
          </div>
        </div>

        <div className="kpi-card card-emerald">
          <div className="kpi-icon-wrap icon-emerald">
            <Building2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Departments</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{departmentGroups.length}</span>
              <span className="kpi-sub-badge badge-emerald">Structured Units</span>
            </div>
            <span className="kpi-footer-note">Cross-department workflows</span>
          </div>
        </div>

        <div className="kpi-card card-purple">
          <div className="kpi-icon-wrap icon-purple">
            <UserCheck size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Department Heads</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{headCount}</span>
              <span className="kpi-sub-badge badge-purple">Team Leads</span>
            </div>
            <span className="kpi-footer-note">Reporting & review managers</span>
          </div>
        </div>

        <div className="kpi-card card-rose">
          <div className="kpi-icon-wrap icon-rose">
            <Shield size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Platform Admins</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{adminCount}</span>
              <span className="kpi-sub-badge badge-danger">Elevated Access</span>
            </div>
            <span className="kpi-footer-note">Admin & security controllers</span>
          </div>
        </div>
      </section>

      {/* 2. Control Toolbar */}
      <div className="clients-filter-bar">
        <div className="clients-search-box">
          <Search size={16} className="search-icon" />
          <input
            placeholder="Search team members by name, email, department or role..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {search && (
            <button type="button" className="btn-clear-search" onClick={() => setSearch('')}>
              <X size={14} />
            </button>
          )}
        </div>

        <div className="clients-status-tabs" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`filter-pill ${teamFilter === 'all' && viewMode === 'table' ? 'active' : ''}`}
            onClick={() => { setTeamFilter('all'); setViewMode('table') }}
          >
            <span>All Members ({users.length})</span>
          </button>
          <button
            type="button"
            className={`filter-pill ${teamFilter === 'video' ? 'active' : ''}`}
            onClick={() => { setTeamFilter('video'); setViewMode('table') }}
            style={{ borderColor: teamFilter === 'video' ? '#06b6d4' : undefined }}
          >
            <span>🎬 Video Team</span>
          </button>
          <button
            type="button"
            className={`filter-pill ${teamFilter === 'graphic' ? 'active' : ''}`}
            onClick={() => { setTeamFilter('graphic'); setViewMode('table') }}
            style={{ borderColor: teamFilter === 'graphic' ? '#ec4899' : undefined }}
          >
            <span>🎨 Graphic Team</span>
          </button>
          <button
            type="button"
            className={`filter-pill ${viewMode === 'departments' ? 'active' : ''}`}
            onClick={() => setViewMode('departments')}
          >
            <Layers size={14} />
            <span>Groups ({departmentGroups.length})</span>
          </button>
        </div>
      </div>

      {/* 3. Main Content: Table or Department View */}
      {viewMode === 'departments' ? (
        <div className="department-grid" style={{ marginTop: 0 }}>
          {departmentGroups.map(group => (
            <section className="department-card" key={group.name}>
              <div className="department-card-head">
                <div>
                  <h4>{group.name}</h4>
                  <p>
                    {group.heads.length} head{group.heads.length === 1 ? '' : 's'} · {group.members.length} member{group.members.length === 1 ? '' : 's'}
                  </p>
                </div>
                <span className="pill-count">{group.heads.length + group.members.length}</span>
              </div>
              <div className="department-users">
                {group.heads.map(head => (
                  <div className="department-user head" key={head._id}>
                    <div className="user-avatar-tiny">
                      {(personLabel(head) || 'U').charAt(0).toUpperCase()}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong>{personLabel(head)}</strong>
                      <span>{roleLabel(primaryRole(head))}</span>
                    </div>
                  </div>
                ))}
                {group.members.map(member => (
                  <div className="department-user" key={member._id}>
                    <div className="user-avatar-tiny member">
                      {(personLabel(member) || 'U').charAt(0).toUpperCase()}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong>{personLabel(member)}</strong>
                      <span>Under {personLabel(member.departmentHead)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="user-table-card">
          <div className="user-table">
            {loading ? (
              <div className="dash-loading-card" style={{ padding: '60px 20px' }}>
                <div className="dash-spinner"></div>
                <p>Loading team directory...</p>
              </div>
            ) : filteredUsers.length > 0 ? (
              <table>
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Email Address</th>
                    <th>Department</th>
                    <th>Reporting Lead</th>
                    <th>Access Role</th>
                    <th>Client Deal Access</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map(u => {
                    const role = primaryRole(u)
                    const initial = (personLabel(u) || 'U').charAt(0).toUpperCase()
                    return (
                      <tr key={u._id}>
                        <td>
                          <div className="user-name-cell" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div className="user-avatar-circle">
                              {initial}
                            </div>
                            <div>
                              <strong>{personLabel(u)}</strong>
                              <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                                @{u.username || 'user'}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5 }}>{u.email}</span>
                        </td>
                        <td>
                          {(() => {
                            const d = String(u.department || '').toLowerCase()
                            const isVid = d.includes('video') || d.includes('reel') || d.includes('motion')
                            const isGfx = d.includes('graphic') || d.includes('visual') || d.includes('design') || d.includes('carousel')
                            return (
                              <span
                                className="dept-chip"
                                style={{
                                  background: isVid ? 'rgba(6, 182, 212, 0.12)' : isGfx ? 'rgba(236, 72, 153, 0.12)' : undefined,
                                  color: isVid ? '#06b6d4' : isGfx ? '#ec4899' : undefined,
                                  borderColor: isVid ? 'rgba(6, 182, 212, 0.3)' : isGfx ? 'rgba(236, 72, 153, 0.3)' : undefined
                                }}
                              >
                                {isVid ? '🎬 ' : isGfx ? '🎨 ' : ''}{u.department || 'General'}
                              </span>
                            )
                          })()}
                        </td>
                        <td>
                          {u.departmentHead ? (
                            <span style={{ fontSize: 13, fontWeight: 550 }}>
                              {personLabel(u.departmentHead)}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--muted)', fontSize: 12 }}>None (Lead)</span>
                          )}
                        </td>
                        <td>
                          <span className={`role-pill role-${role}`}>
                            {roleLabel(role)}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            disabled={!isAdmin || !canManageUser(u)}
                            onClick={async () => {
                              try {
                                const res = await authFetch(`/api/users/${u._id}`, {
                                  method: 'PUT',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ canDealClients: !u.canDealClients }),
                                })
                                if (res.ok) {
                                  setUsers((prev) =>
                                    prev.map((item) =>
                                      item._id === u._id ? { ...item, canDealClients: !u.canDealClients } : item
                                    )
                                  )
                                }
                              } catch {}
                            }}
                            title="Toggle whether clients can assign tasks to this employee"
                            style={{
                              padding: '4px 10px',
                              borderRadius: 999,
                              fontSize: 11.5,
                              fontWeight: 700,
                              border: '1px solid',
                              cursor: isAdmin && canManageUser(u) ? 'pointer' : 'default',
                              background: u.canDealClients ? '#dcfce7' : 'var(--bg-subtle, #f1f5f9)',
                              borderColor: u.canDealClients ? '#86efac' : 'var(--border, #e2e8f0)',
                              color: u.canDealClients ? '#15803d' : 'var(--muted, #64748b)',
                            }}
                          >
                            {u.canDealClients ? 'Allowed' : 'No Access'}
                          </button>
                        </td>
                        <td className="actions" style={{ textAlign: 'right' }}>
                          {isAdmin && canManageUser(u) ? (
                            <div style={{ display: 'inline-flex', gap: 8 }}>
                              <button
                                type="button"
                                onClick={() => openEdit(u)}
                                className="btn-dash-action"
                                style={{ padding: '5px 10px', fontSize: 12 }}
                                title="Edit user settings"
                              >
                                <Edit3 size={13} />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => doDelete(u._id)}
                                className="btn-dash-action"
                                style={{ padding: '5px 10px', fontSize: 12, color: '#ef4444' }}
                                title="Delete user"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: 11, color: 'var(--muted)' }}>Restricted</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            ) : (
              <div className="empty-sub-state" style={{ padding: '60px 20px' }}>
                <UsersIcon size={36} color="var(--muted)" />
                <h4>No members found</h4>
                <p>{search ? `No team members matched "${search}".` : 'No users registered yet.'}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {showForm && (
        <UserForm
          user={selected}
          users={users}
          currentUser={current}
          onClose={() => {
            setShowForm(false)
            load()
            onChange && onChange()
          }}
        />
      )}
    </div>
  )
}
