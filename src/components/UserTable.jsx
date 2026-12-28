import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Pencil, Trash2, Eye, EyeOff, X, Plus, Search } from 'lucide-react'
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
  { value: 'superadmin', label: 'Super Admin', superOnly: true },
  { value: 'admin', label: 'Admin', superOnly: true },
  { value: 'department_head', label: 'Department Head' },
  { value: 'operations', label: 'Operations' },
  { value: 'sales', label: 'Sales' },
  { value: 'hr', label: 'HR' },
  { value: 'user', label: 'Employee' },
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
  if (value === 'employee') return 'user'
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
  if (roles.includes('hr')) return 'hr'
  if (roles.includes('client')) return 'client'
  return 'user'
}

function accessLabel(role) {
  if (role === 'superadmin') return 'Super Admin'
  if (role === 'founder') return 'Founder'
  if (role === 'admin') return 'Admin'
  if (role === 'operations') return 'Operations'
  if (role === 'department_head') return 'Department Head'
  if (role === 'sales') return 'Sales'
  if (role === 'hr') return 'HR'
  return 'Employee'
}

function deptPillClass(dept) {
  const d = String(dept || '').toLowerCase()
  if (d.includes('social')) return 'te-dept-pill d-social'
  if (d.includes('op') || d.includes('manage')) return 'te-dept-pill d-ops'
  if (d.includes('ad')) return 'te-dept-pill d-ad'
  if (d.includes('video') || d.includes('reel')) return 'te-dept-pill d-video'
  if (d.includes('graphic')) return 'te-dept-pill d-graphics'
  if (d.includes('web') || d.includes('it') || d.includes('tech')) return 'te-dept-pill d-website'
  if (d.includes('sales')) return 'te-dept-pill d-sales'
  if (d.includes('hr')) return 'te-dept-pill d-hr'
  return 'te-dept-pill'
}

export default function UserTable({ refresh, onChange, openNewTrigger }) {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [deptFilter, setDeptFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editingUser, setEditingUser] = useState(null)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const nameInputRef = useRef(null)

  const todayStr = new Date().toISOString().slice(0, 10)
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [department, setDepartment] = useState('')
  const [designation, setDesignation] = useState('')
  const [accessRole, setAccessRole] = useState('user')
  const [reportsToId, setReportsToId] = useState('')
  const [joiningDate, setJoiningDate] = useState(todayStr)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [sendWhatsAppInvite, setSendWhatsAppInvite] = useState(true)
  const [addDailyDigest, setAddDailyDigest] = useState(true)

  const [departments, setDepartments] = useState([])
  const [newDeptName, setNewDeptName] = useState('')
  const [creatingDept, setCreatingDept] = useState(false)
  const [deletingDeptId, setDeletingDeptId] = useState(null)
  const [deptFeedback, setDeptFeedback] = useState(null)

  const current = auth.getUser()
  const currentRoles = (current?.roles || (current?.role ? [current.role] : [])).map(normalizeRole)
  const isSuperAdmin = currentRoles.includes('superadmin') || currentRoles.includes('founder')
  const isAdmin = currentRoles.some((r) => ['admin', 'superadmin', 'founder'].includes(r))
  const allowedAccessOptions = useMemo(
    () => (isSuperAdmin ? ACCESS_OPTIONS : ACCESS_OPTIONS.filter((o) => !o.superOnly)),
    [isSuperAdmin]
  )

  async function loadDepartments() {
    try {
      const res = await authFetch('/api/team/departments')
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data.departments)) {
          setDepartments(data.departments)
        }
      }
    } catch {}
  }

  async function load() {
    setLoading(true)
    try {
      const [res] = await Promise.all([authFetch('/api/users'), loadDepartments()])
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
      setShowModal(true)
      setTimeout(() => nameInputRef.current?.focus(), 60)
    }
  }, [openNewTrigger])

  function resetForm() {
    setEditingUser(null)
    setFullName('')
    setPhone('')
    setEmail('')
    setDepartment(departments[0]?.name || '')
    setDesignation('')
    setAccessRole('user')
    setReportsToId('')
    setJoiningDate(todayStr)
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setShowConfirm(false)
    setDeptFeedback(null)
    setErrorMsg('')
  }

  function closeModal() {
    setShowModal(false)
    resetForm()
  }

  function startEdit(u) {
    setEditingUser(u)
    setFullName(personLabel(u))
    setPhone(u.phone || u.contact_number || '')
    setEmail(u.email || '')
    setDepartment(u.department || '')
    setDesignation(u.designation || '')
    const r = primaryRole(u)
    setAccessRole(ACCESS_OPTIONS.some((o) => o.value === r) ? r : 'user')
    setReportsToId(u.departmentHead?.id || u.department_head_id || '')
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setShowConfirm(false)
    setDeptFeedback(null)
    setErrorMsg('')
    setFeedback('')
    setShowModal(true)
  }

  async function handleCreateDepartment() {
    const clean = newDeptName.trim()
    if (!clean) return
    setCreatingDept(true)
    setErrorMsg('')
    setDeptFeedback(null)
    try {
      const res = await authFetch('/api/team/departments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: clean }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || `Failed to create department (${res.status})`)
      const created = data.department || { id: Date.now(), slug: clean.toLowerCase(), name: clean }
      setDepartments((prev) => {
        const exists = prev.some((d) => String(d.name).toLowerCase() === String(created.name).toLowerCase())
        return exists ? prev : [...prev, created]
      })
      setNewDeptName('')
      setDepartment(created.name || clean)
      setDeptFeedback({ type: 'ok', text: `Added "${created.name || clean}"` })
      await loadDepartments()
    } catch (err) {
      const msg = err.message || 'Failed to create department'
      setDeptFeedback({ type: 'err', text: msg })
    } finally {
      setCreatingDept(false)
    }
  }

  async function handleDeleteDepartment(dept) {
    if (!dept?.id) return
    if (!window.confirm(`Delete the "${dept.name}" department?`)) return
    setDeletingDeptId(dept.id)
    setErrorMsg('')
    try {
      const res = await authFetch(`/api/team/departments/${dept.id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to delete department')
      if (department === dept.name) setDepartment('')
      await loadDepartments()
    } catch (err) {
      setErrorMsg(err.message || 'Failed to delete department')
    } finally {
      setDeletingDeptId(null)
    }
  }

  const departmentList = useMemo(() => {
    if (departments.length > 0) return departments
    const seen = new Set()
    const list = []
    users.forEach((u) => {
      const d = String(u.department || '').trim()
      if (d && !seen.has(d.toLowerCase())) {
        seen.add(d.toLowerCase())
        list.push({ id: null, name: d })
      }
    })
    DEPARTMENTS.forEach((d) => {
      if (!seen.has(d.label.toLowerCase())) {
        seen.add(d.label.toLowerCase())
        list.push({ id: null, name: d.label })
      }
    })
    return list
  }, [departments, users])

  const managerOptions = useMemo(() => {
    const editingId = editingUser?._id || editingUser?.id
    return users.filter(
      (u) =>
        (u._id || u.id) !== editingId &&
        ['superadmin', 'founder', 'admin', 'department_head', 'operations'].includes(primaryRole(u))
    )
  }, [users, editingUser])

  const kpis = useMemo(() => {
    const depts = new Set(users.map((u) => u.department).filter(Boolean)).size
    const managers = users.filter((u) =>
      ['department_head', 'admin', 'superadmin', 'founder'].includes(primaryRole(u))
    ).length
    const invitesPending = users.filter((u) => u.is_active === 0).length
    return { total: users.length, depts, managers, invitesPending }
  }, [users])

  const visibleUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return users.filter((u) => {
      if (deptFilter !== 'all' && String(u.department || '').toLowerCase() !== deptFilter.toLowerCase()) {
        return false
      }
      if (!q) return true
      return [
        personLabel(u),
        u.phone,
        u.contact_number,
        u.email,
        u.department,
        u.designation,
        accessLabel(primaryRole(u)),
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    })
  }, [users, deptFilter, searchQuery])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!isAdmin) return setErrorMsg('Admin rights required to add or update employees')
    if (!fullName.trim() || !email.trim()) return setErrorMsg('Full name and work email are required')
    if (!isSuperAdmin && ['admin', 'superadmin'].includes(accessRole)) {
      return setErrorMsg('Only Super Admin can assign Admin or Super Admin access')
    }
    if (accessRole === 'department_head' && !department.trim()) {
      return setErrorMsg('Department is required for Department Head')
    }
    if (!editingUser) {
      if (!password) return setErrorMsg('Password is required for new employees')
      if (password.length < 8) return setErrorMsg('Password must be at least 8 characters')
      if (password !== confirmPassword) return setErrorMsg('Passwords do not match')
    } else if (password) {
      if (password.length < 8) return setErrorMsg('Password must be at least 8 characters')
      if (password !== confirmPassword) return setErrorMsg('Passwords do not match')
    }

    const selectedHead = managerOptions.find((m) => String(m._id || m.id) === String(reportsToId))
    const resolvedDept =
      accessRole === 'user' && !department.trim() && selectedHead?.department
        ? selectedHead.department
        : department.trim()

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
        department: resolvedDept,
        roles: [accessRole],
        departmentHeadId: reportsToId ? Number(reportsToId) : null,
      }
      if (password) payload.password = password

      const res = editingUser
        ? await authFetch(`/api/users/${editingUser._id || editingUser.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        : await authFetch('/api/users', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })

      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErrorMsg(data.message || data.error || 'Failed to save employee')
        return
      }

      setFeedback(editingUser ? 'Employee updated!' : 'Employee added & access configured!')
      setShowModal(false)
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
    setShowModal(false)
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
        {/* Team Directory Table (Full Width) */}
        <section className="te-table-card">
          {feedback && (
            <div style={{ marginBottom: 12, padding: '9px 12px', borderRadius: 9, background: '#ecfdf5', color: '#059669', fontSize: 13, fontWeight: 600 }}>
              {feedback}
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
            <div className="te-filter-pills" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className={`te-filter-pill ${deptFilter === 'all' ? 'active' : ''}`}
                onClick={() => setDeptFilter('all')}
              >
                All {users.length}
              </button>
              {departmentList.map((d) => (
                <button
                  key={d.id || d.name}
                  type="button"
                  className={`te-filter-pill ${deptFilter.toLowerCase() === d.name.toLowerCase() ? 'active' : ''}`}
                  onClick={() => setDeptFilter(deptFilter.toLowerCase() === d.name.toLowerCase() ? 'all' : d.name)}
                >
                  {d.name}
                </button>
              ))}
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                height: 36,
                padding: '0 11px',
                borderRadius: 10,
                border: '1px solid #d1d5db',
                background: '#f9fafb',
                minWidth: 240,
              }}
            >
              <Search size={14} color="#6b7280" style={{ flexShrink: 0 }} />
              <input
                type="text"
                placeholder="Search name, mobile, role..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  border: 'none',
                  outline: 'none',
                  boxShadow: 'none',
                  background: 'transparent',
                  fontSize: 13,
                  color: '#111827',
                  width: '100%',
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{ background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <div className="te-table-wrap">
            <table className="te-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Mobile</th>
                  <th>Department</th>
                  <th>Access</th>
                  <th>Reports to</th>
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
                        <td style={{ whiteSpace: 'nowrap', fontSize: 13, color: (u.phone || u.contact_number) ? '#111827' : '#9ca3af', fontWeight: 500 }}>
                          {u.phone || u.contact_number || '—'}
                        </td>
                        <td>
                          <span className={deptPillClass(dept)}>{dept}</span>
                        </td>
                        <td>{accessLabel(role)}</td>
                        <td>{headName}</td>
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
                              {primaryRole(u) !== 'superadmin' && (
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
                              )}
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
      </div>

      {/* Centered Add / Edit Employee Popup Modal */}
      {showModal && (
        <div className="te-modal-overlay" onClick={() => !saving && closeModal()}>
          <div className="te-modal" onClick={(e) => e.stopPropagation()}>
            <div className="te-modal-head">
              <div>
                <h2 className="te-form-title">{editingUser ? 'Edit employee' : 'Add employee'}</h2>
                <p className="te-modal-sub">
                  {editingUser
                    ? 'Update role, department, reporting head or reset password'
                    : 'Set up login credentials, access level & department'}
                </p>
              </div>
              <button
                type="button"
                className="te-modal-close"
                onClick={closeModal}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className="te-modal-body">
              {errorMsg && (
                <div style={{ marginBottom: 12, padding: '8px 10px', borderRadius: 8, background: '#fef2f2', color: '#dc2626', fontSize: 12.5, fontWeight: 600 }}>
                  {errorMsg}
                </div>
              )}

              <form className="te-form" onSubmit={handleSubmit}>
              <div className="te-field-grid">
                <div className="te-field">
                  <label>Full name</label>
                  <input
                    ref={nameInputRef}
                    type="text"
                    placeholder="Enter full name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>

                <div className="te-field">
                  <label>WhatsApp number</label>
                  <input
                    type="text"
                    placeholder="Enter WhatsApp number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="te-field">
                <label>Work email</label>
                <input
                  type="email"
                  placeholder="Enter work email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="te-field">
                <label>{accessRole === 'department_head' ? 'Head of Department *' : 'Department / Team'}</label>
                <div className="te-dept-choices">
                  {departmentList.map((d) => {
                    const active = department.toLowerCase() === d.name.toLowerCase()
                    return (
                      <div
                        key={d.id || d.name}
                        className={`te-dept-choice ${deptPillClass(d.name).replace('te-dept-pill ', '')} ${active ? 'active' : ''}`}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}
                        onClick={() => setDepartment(d.name)}
                      >
                        <span>{d.name}</span>
                        {d.id && isAdmin && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleDeleteDepartment(d)
                            }}
                            disabled={deletingDeptId === d.id}
                            title={`Delete ${d.name} department`}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              padding: 0,
                              color: '#ef4444',
                              display: 'inline-flex',
                              alignItems: 'center',
                              cursor: 'pointer',
                              opacity: deletingDeptId === d.id ? 0.4 : 0.75,
                            }}
                          >
                            <X size={11} />
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
                {isAdmin && (
                  <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                    <input
                      type="text"
                      value={newDeptName}
                      onChange={(e) => setNewDeptName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          e.stopPropagation()
                          handleCreateDepartment()
                        }
                      }}
                      placeholder="+ New department name..."
                      style={{ flex: 1, fontSize: 12, padding: '6px 9px' }}
                    />
                    <button
                      type="button"
                      onClick={handleCreateDepartment}
                      disabled={creatingDept || !newDeptName.trim()}
                      className="te-btn-cancel"
                      style={{ fontSize: 12, padding: '6px 10px', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      <Plus size={12} />
                      <span>{creatingDept ? 'Adding...' : 'Add Dept'}</span>
                    </button>
                  </div>
                )}
                {deptFeedback && (
                  <div style={{ fontSize: 11.5, fontWeight: 600, color: deptFeedback.type === 'err' ? '#ef4444' : '#10b981' }}>
                    {deptFeedback.text}
                  </div>
                )}
              </div>

              <div className="te-field-grid">
                <div className="te-field">
                  <label>Job title</label>
                  <input
                    type="text"
                    placeholder="Enter job title"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                  />
                </div>

                <div className="te-field">
                  <label>Access level</label>
                  <select
                    value={accessRole}
                    onChange={(e) => {
                      const nextRole = e.target.value
                      setAccessRole(nextRole)
                      if (nextRole !== 'user') setReportsToId('')
                    }}
                  >
                    {allowedAccessOptions.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="te-field-grid">
                <div className="te-field">
                  <label>{accessRole === 'user' ? 'Reporting Dept Head' : 'Reports to'}</label>
                  <select
                    value={reportsToId}
                    onChange={(e) => {
                      const nextId = e.target.value
                      setReportsToId(nextId)
                      const head = managerOptions.find((m) => String(m._id || m.id) === String(nextId))
                      if (head?.department && accessRole === 'user') {
                        setDepartment(head.department)
                      }
                    }}
                  >
                    <option value="">None (Top)</option>
                    {managerOptions.map((m) => (
                      <option key={m._id || m.id} value={m._id || m.id}>
                        {personLabel(m)}{m.department ? ` (${m.department})` : ''}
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

              <div className="te-field-grid">
                <div className="te-field">
                  <label>{editingUser ? 'New password (optional)' : 'Password *'}</label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder={editingUser ? 'Leave blank to keep' : 'Min 8 characters'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required={!editingUser}
                      style={{ width: '100%', paddingRight: 32 }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      style={{ position: 'absolute', right: 8, background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>

                <div className="te-field">
                  <label>Confirm password {!editingUser ? '*' : ''}</label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      placeholder="Re-enter password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required={!editingUser || Boolean(password)}
                      style={{ width: '100%', paddingRight: 32 }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      style={{ position: 'absolute', right: 8, background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                      aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirm ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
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
                <button type="button" className="te-btn-cancel" onClick={closeModal}>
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
          </div>
        </div>
      )}
    </div>
  )
}
