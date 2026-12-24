import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'

const DEPARTMENTS = [
  { label: 'Operations', pillCls: 'd-ops' },
  { label: 'Social media', pillCls: 'd-social' },
  { label: 'Ad run', pillCls: 'd-ad' },
  { label: 'Video', pillCls: 'd-video' },
  { label: 'Graphics', pillCls: 'd-graphics' },
  { label: 'Website', pillCls: 'd-website' },
  { label: 'Sales', pillCls: 'd-sales' },
]

const ACCESS_OPTIONS = [
  { value: 'user', label: 'Employee' },
  { value: 'department_head', label: 'Manager' },
  { value: 'operations', label: 'Ops' },
  { value: 'sales', label: 'Sales' },
  { value: 'admin', label: 'Admin' },
]

function getInitials(name) {
  const clean = String(name || 'U').trim()
  const parts = clean.split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

function personLabel(user) {
  return user?.fullName || user?.full_name || user?.name || user?.username || 'User'
}

function normalizeRole(role) {
  const value = String(role || '').toLowerCase().trim().replace(/\s+/g, '_').replace(/-/g, '_')
  if (value === 'departmenthead' || value === 'dept_manager') return 'department_head'
  return value
}

function primaryRole(user) {
  const roles = (user?.roles || [user?.role || 'user']).map(normalizeRole)
  if (roles.includes('superadmin')) return 'superadmin'
  if (roles.includes('founder')) return 'founder'
  if (roles.includes('admin')) return 'admin'
  if (roles.includes('operations')) return 'operations'
  if (roles.includes('department_head')) return 'department_head'
  if (roles.includes('sales')) return 'sales'
  if (roles.includes('client')) return 'client'
  return 'user'
}

function accessLabel(role) {
  if (role === 'superadmin') return 'Super Admin'
  if (role === 'founder') return 'Founder'
  if (role === 'admin') return 'Admin'
  if (role === 'operations') return 'Ops'
  if (role === 'department_head') return 'Manager'
  if (role === 'sales') return 'Sales'
  return 'Employee'
}

function deptPillClass(dept) {
  const d = String(dept || '').toLowerCase()
  if (d.includes('social')) return 'te-dept-pill d-social'
  if (d.includes('op')) return 'te-dept-pill d-ops'
  if (d.includes('ad')) return 'te-dept-pill d-ad'
  if (d.includes('video') || d.includes('reel')) return 'te-dept-pill d-video'
  if (d.includes('graphic')) return 'te-dept-pill d-graphics'
  if (d.includes('web')) return 'te-dept-pill d-website'
  if (d.includes('sales')) return 'te-dept-pill d-sales'
  return 'te-dept-pill'
}

export default function UserTable({ refresh, onChange, openNewTrigger }) {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [deptFilter, setDeptFilter] = useState('all')
  const [editingUser, setEditingUser] = useState(null)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const nameInputRef = useRef(null)

  const todayStr = new Date().toISOString().slice(0, 10)
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [department, setDepartment] = useState('Video')
  const [designation, setDesignation] = useState('')
  const [accessRole, setAccessRole] = useState('user')
  const [reportsToId, setReportsToId] = useState('')
  const [joiningDate, setJoiningDate] = useState(todayStr)
  const [sendWhatsAppInvite, setSendWhatsAppInvite] = useState(true)
  const [addDailyDigest, setAddDailyDigest] = useState(true)

  const current = auth.getUser()
  const currentRoles = current?.roles || (current?.role ? [current.role] : [])
  const isAdmin = currentRoles.some((r) => typeof r === 'string' && ['admin', 'superadmin', 'founder'].includes(r.toLowerCase()))

  async function load() {
    setLoading(true)
    try {
      const res = await authFetch('/api/users')
      if (res.ok) {
        const data = await res.json()
        const arr = Array.isArray(data) ? data : Array.isArray(data?.users) ? data.users : []
        setUsers(arr.filter((u) => primaryRole(u) !== 'client'))
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [refresh])

  useEffect(() => {
    if (openNewTrigger > 0) {
      resetForm()
      setTimeout(() => nameInputRef.current?.focus(), 60)
    }
  }, [openNewTrigger])

  function resetForm() {
    setEditingUser(null)
    setFullName('')
    setPhone('')
    setEmail('')
    setDepartment('Video')
    setDesignation('')
    setAccessRole('user')
    setReportsToId('')
    setJoiningDate(todayStr)
    setErrorMsg('')
  }

  function startEdit(u) {
    setEditingUser(u)
    setFullName(personLabel(u))
    setPhone(u.phone || u.contact_number || '')
    setEmail(u.email || '')
    setDepartment(u.department || 'Operations')
    setDesignation(u.designation || '')
    const r = primaryRole(u)
    setAccessRole(ACCESS_OPTIONS.some((o) => o.value === r) ? r : 'user')
    setReportsToId(u.departmentHead?.id || u.department_head_id || '')
    setErrorMsg('')
    setFeedback('')
  }

  const managerOptions = useMemo(() => {
    return users.filter((u) =>
      ['superadmin', 'founder', 'admin', 'department_head', 'operations'].includes(primaryRole(u))
    )
  }, [users])

  const kpis = useMemo(() => {
    const depts = new Set(users.map((u) => u.department).filter(Boolean)).size
    const managers = users.filter((u) =>
      ['department_head', 'admin', 'superadmin', 'founder'].includes(primaryRole(u))
    ).length
    const invitesPending = users.filter((u) => u.is_active === 0).length
    return { total: users.length, depts, managers, invitesPending }
  }, [users])

  const visibleUsers = useMemo(() => {
    if (deptFilter === 'all') return users
    return users.filter((u) => String(u.department || '').toLowerCase() === deptFilter.toLowerCase())
  }, [users, deptFilter])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!isAdmin) return setErrorMsg('Admin rights required to add or update employees')
    if (!fullName.trim() || !email.trim()) return setErrorMsg('Full name and work email are required')

    setSaving(true)
    setErrorMsg('')
    setFeedback('')
    try {
      const payload = {
        fullName: fullName.trim(),
        email: email.trim(),
        username: email.trim().split('@')[0],
        phone: phone.trim(),
        contactNumber: phone.trim(),
        designation: designation.trim(),
        department,
        roles: [accessRole],
        departmentHeadId: reportsToId ? Number(reportsToId) : null,
      }

      const res = editingUser
        ? await authFetch(`/api/users/${editingUser._id || editingUser.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        : await authFetch('/api/users', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, password: 'AceTeam@123' }),
          })

      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErrorMsg(data.message || data.error || 'Failed to save employee')
        return
      }

      setFeedback(editingUser ? 'Employee updated!' : 'Employee added & access configured!')
      resetForm()
      await load()
      onChange && onChange()
      setTimeout(() => setFeedback(''), 3000)
    } finally {
      setSaving(false)
    }
  }

  async function handleRemoveUser() {
    if (!editingUser || !isAdmin) return
    if (!window.confirm(`Delete ${personLabel(editingUser)}? This will remove their login and payroll access.`)) return
    setErrorMsg('')
    const res = await authFetch(`/api/users/${editingUser._id || editingUser.id}`, { method: 'DELETE' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setErrorMsg(data.message || data.error || 'Failed to delete employee')
      return
    }
    setFeedback('Employee offboarded!')
    resetForm()
    await load()
    onChange && onChange()
    setTimeout(() => setFeedback(''), 3000)
  }

  async function handleDeleteRow(u) {
    if (!isAdmin) return
    const name = personLabel(u)
    if (!window.confirm(`Delete ${name}? This will remove their login and payroll access.`)) return
    setErrorMsg('')
    setFeedback('')
    const res = await authFetch(`/api/users/${u._id || u.id}`, { method: 'DELETE' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setErrorMsg(data.message || data.error || 'Failed to delete employee')
      return
    }
    if (editingUser && (editingUser._id || editingUser.id) === (u._id || u.id)) {
      resetForm()
    }
    setFeedback(`${name} deleted!`)
    await load()
    onChange && onChange()
    setTimeout(() => setFeedback(''), 3000)
  }

  return (
    <div>
      {/* 4 KPI Summary Cards */}
      <section className="te-kpi-grid">
        <div className="te-kpi-card">
          <span className="te-kpi-label">Team members</span>
          <span className="te-kpi-value">{kpis.total}</span>
        </div>

        <div className="te-kpi-card">
          <span className="te-kpi-label">Departments</span>
          <span className="te-kpi-value">{kpis.depts}</span>
        </div>

        <div className="te-kpi-card">
          <span className="te-kpi-label">Managers</span>
          <span className="te-kpi-value">{kpis.managers}</span>
        </div>

        <div className="te-kpi-card is-peach">
          <span className="te-kpi-label">Invites pending</span>
          <span className="te-kpi-value">{kpis.invitesPending}</span>
        </div>
      </section>

      {/* Main 2-Column Layout */}
      <div className="te-main-grid">
        {/* Left: Team Directory Table */}
        <section className="te-table-card">
          <div className="te-filter-pills">
            <button
              type="button"
              className={`te-filter-pill ${deptFilter === 'all' ? 'active' : ''}`}
              onClick={() => setDeptFilter('all')}
            >
              All {users.length}
            </button>
            {DEPARTMENTS.map((d) => (
              <button
                key={d.label}
                type="button"
                className={`te-filter-pill ${deptFilter === d.label ? 'active' : ''}`}
                onClick={() => setDeptFilter(deptFilter === d.label ? 'all' : d.label)}
              >
                {d.label}
              </button>
            ))}
          </div>

          <div className="te-table-wrap">
            <table className="te-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Department</th>
                  <th>Access</th>
                  <th>Reports to</th>
                  <th>Open tasks</th>
                  <th>Status</th>
                  {isAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={isAdmin ? 7 : 6} style={{ textAlign: 'center', padding: 32, color: '#6b7280' }}>
                      Loading team members...
                    </td>
                  </tr>
                ) : visibleUsers.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 7 : 6} style={{ textAlign: 'center', padding: 32, color: '#6b7280' }}>
                      No team members in this department.
                    </td>
                  </tr>
                ) : (
                  visibleUsers.map((u) => {
                    const name = personLabel(u)
                    const role = primaryRole(u)
                    const dept = u.department || 'Operations'
                    const headName = u.departmentHead?.name || '—'
                    const isActive = u.is_active !== 0
                    const isSelected = editingUser && (editingUser._id || editingUser.id) === (u._id || u.id)

                    return (
                      <tr
                        key={u._id || u.id}
                        className={isSelected ? 'is-editing' : ''}
                        onClick={() => startEdit(u)}
                        title="Click to edit"
                      >
                        <td>
                          <div className="te-name-cell">
                            <span className="te-avatar">{getInitials(name)}</span>
                            <div>
                              <div className="te-emp-name">{name}</div>
                              <div className="te-emp-sub">{u.designation || accessLabel(role)}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className={deptPillClass(dept)}>{dept}</span>
                        </td>
                        <td>{accessLabel(role)}</td>
                        <td>{headName}</td>
                        <td>{u.openTasks ?? 0}</td>
                        <td>
                          <span className={isActive ? 'te-status-active' : 'te-status-pending'}>
                            {isActive ? 'Active' : 'Pending'}
                          </span>
                        </td>
                        {isAdmin && (
                          <td>
                            <div className="te-row-actions">
                              <button
                                type="button"
                                className="te-icon-btn"
                                title="Edit employee"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  startEdit(u)
                                  setTimeout(() => nameInputRef.current?.focus(), 40)
                                }}
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                className="te-icon-btn is-delete"
                                title="Delete employee"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleDeleteRow(u)
                                }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right: Add Employee Form + What Happens Automatically */}
        <aside className="te-right-col">
          <div className="te-form-card">
            <h2 className="te-form-title">{editingUser ? 'Edit employee' : 'Add employee'}</h2>

            {errorMsg && (
              <div style={{ marginBottom: 10, padding: '8px 10px', borderRadius: 8, background: '#fef2f2', color: '#dc2626', fontSize: 12.5, fontWeight: 600 }}>
                {errorMsg}
              </div>
            )}
            {feedback && (
              <div style={{ marginBottom: 10, padding: '8px 10px', borderRadius: 8, background: '#ecfdf5', color: '#059669', fontSize: 12.5, fontWeight: 600 }}>
                {feedback}
              </div>
            )}

            <form className="te-form" onSubmit={handleSubmit}>
              <div className="te-field">
                <label>Full name</label>
                <input
                  ref={nameInputRef}
                  type="text"
                  placeholder="e.g. Kunal Verma"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>

              <div className="te-field">
                <label>WhatsApp number</label>
                <input
                  type="text"
                  placeholder="+91 98xxx xxxxx"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <div className="te-field">
                <label>Work email</label>
                <input
                  type="email"
                  placeholder="name@acemarketingsol.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="te-field">
                <label>Department</label>
                <div className="te-dept-choices">
                  {DEPARTMENTS.map((d) => (
                    <button
                      key={d.label}
                      type="button"
                      className={`te-dept-choice ${d.pillCls} ${department === d.label ? 'active' : ''}`}
                      onClick={() => setDepartment(d.label)}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="te-field-grid">
                <div className="te-field">
                  <label>Job title</label>
                  <input
                    type="text"
                    placeholder="e.g. Video editor"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                  />
                </div>

                <div className="te-field">
                  <label>Access level</label>
                  <select value={accessRole} onChange={(e) => setAccessRole(e.target.value)}>
                    {ACCESS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="te-field-grid">
                <div className="te-field">
                  <label>Reports to</label>
                  <select value={reportsToId} onChange={(e) => setReportsToId(e.target.value)}>
                    <option value="">None (Top)</option>
                    {managerOptions.map((m) => (
                      <option key={m._id || m.id} value={m._id || m.id}>
                        {personLabel(m)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="te-field">
                  <label>Joining date</label>
                  <input
                    type="date"
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="te-checks">
                <label className="te-check-row">
                  <input
                    type="checkbox"
                    checked={sendWhatsAppInvite}
                    onChange={(e) => setSendWhatsAppInvite(e.target.checked)}
                  />
                  <span>Send login invite on WhatsApp</span>
                </label>
                <label className="te-check-row">
                  <input
                    type="checkbox"
                    checked={addDailyDigest}
                    onChange={(e) => setAddDailyDigest(e.target.checked)}
                  />
                  <span>Add to daily 9:30 AM task digest</span>
                </label>
              </div>

              <div className="te-form-actions">
                <button type="submit" className="te-btn-primary" style={{ flex: 1, justifyContent: 'center' }} disabled={saving}>
                  {saving ? 'Saving...' : editingUser ? 'Save changes' : 'Add employee'}
                </button>
                <button type="button" className="te-btn-cancel" onClick={resetForm}>
                  Cancel
                </button>
              </div>

              {editingUser && isAdmin && (
                <button
                  type="button"
                  onClick={handleRemoveUser}
                  style={{
                    marginTop: 4,
                    padding: '7px 10px',
                    borderRadius: 8,
                    border: '1px solid #fecaca',
                    background: '#fef2f2',
                    color: '#dc2626',
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Offboard / Remove employee
                </button>
              )}
            </form>
          </div>

          <div className="te-auto-card">
            <h4>What happens automatically</h4>
            <p>
              <strong>On joining:</strong> login invite, access by role, added to the department board, task digest and escalation alerts (managers).
            </p>
            <p>
              <strong>On leaving:</strong> login disabled, open tasks reassigned to the manager, files stay in client folders.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
