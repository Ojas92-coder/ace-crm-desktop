import React, { useState, useEffect } from 'react'
import { Eye, EyeOff, X } from 'lucide-react'
import { authFetch } from '../utils/api'

function personLabel(user) {
  return user?.fullName || user?.username || user?.email || 'User'
}

function departmentHeadId(user) {
  if (!user?.departmentHead) return ''
  return typeof user.departmentHead === 'object' ? user.departmentHead._id : user.departmentHead
}

const ROLE_OPTIONS = [
  { value: 'superadmin', label: 'Super Admin' },
  { value: 'admin', label: 'Admin' },
  { value: 'department_head', label: 'Department Head' },
  { value: 'employee', label: 'Employee' }
]

function normalizeRole(role) {
  const value = String(role || '').toLowerCase().trim().replace(/\s+/g, '_').replace(/-/g, '_')
  if (value === 'departmenthead' || value === 'dept_manager') return 'department_head'
  if (value === 'user') return 'employee'
  return value
}

function primaryRole(user) {
  const roles = (user?.roles || [user?.role || 'employee']).map(normalizeRole)
  if (roles.includes('superadmin') || roles.includes('founder')) return 'superadmin'
  if (roles.includes('admin') || roles.includes('operations')) return 'admin'
  if (roles.includes('department_head')) return 'department_head'
  if (roles.includes('client')) return 'client'
  return 'employee'
}

function roleLabel(role) {
  return ROLE_OPTIONS.find(option => option.value === role)?.label || role
}

export default function UserForm({ user, users = [], currentUser, mode = 'member', onClose }) {
  const isClientMode = mode === 'client' || (user && primaryRole(user) === 'client')
  const initialRole = isClientMode ? 'client' : (primaryRole(user) === 'client' ? 'employee' : primaryRole(user))
  const [name, setName] = useState(user?.fullName || user?.username || '')
  const [email, setEmail] = useState(user?.email || '')
  const [role, setRole] = useState(initialRole)
  const [department, setDepartment] = useState(user?.department || '')
  const [headId, setHeadId] = useState(departmentHeadId(user))
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [error, setError] = useState(null)

  const [departments, setDepartments] = useState([])
  const [newDeptName, setNewDeptName] = useState('')
  const [creatingDept, setCreatingDept] = useState(false)
  const [deletingDeptId, setDeletingDeptId] = useState(null)
  const [deptFeedback, setDeptFeedback] = useState(null)

  const currentRoles = (currentUser?.roles || []).map(normalizeRole)
  const isSuperAdmin = currentRoles.includes('superadmin') || currentRoles.includes('founder')
  const allowedRoles = isSuperAdmin
    ? ROLE_OPTIONS
    : ROLE_OPTIONS.filter(option => ['department_head', 'employee'].includes(option.value))

  const headOptions = users.filter(item => item._id !== user?._id && primaryRole(item) === 'department_head')
  const isEmployeeRole = role === 'employee'
  const mustSelectHead = isEmployeeRole && headOptions.length > 0
  const selectedHead = headOptions.find(item => String(item._id) === String(headId))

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

  useEffect(() => {
    loadDepartments()
  }, [])

  async function handleCreateDepartment() {
    const clean = newDeptName.trim()
    if (!clean) return
    setCreatingDept(true)
    setError(null)
    setDeptFeedback(null)
    try {
      const res = await authFetch('/api/team/departments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: clean })
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || `Failed to create department (${res.status})`)
      const created = data.department || { id: Date.now(), slug: clean.toLowerCase(), name: clean }
      setDepartments(prev => {
        const exists = prev.some(d => String(d.name).toLowerCase() === String(created.name).toLowerCase())
        return exists ? prev : [...prev, created]
      })
      setNewDeptName('')
      setDepartment(created.name || clean)
      setDeptFeedback({ type: 'ok', text: `Added "${created.name || clean}"` })
      await loadDepartments()
    } catch (err) {
      const msg = err.message || 'Failed to create department'
      setError(msg)
      setDeptFeedback({ type: 'err', text: msg })
    } finally {
      setCreatingDept(false)
    }
  }

  async function handleDeleteDepartment(dept) {
    if (!dept?.id) return
    if (!window.confirm(`Are you sure you want to delete the "${dept.name}" department?`)) return
    setDeletingDeptId(dept.id)
    setError(null)
    try {
      const res = await authFetch(`/api/team/departments/${dept.id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to delete department')
      if (department === dept.name) setDepartment('')
      await loadDepartments()
    } catch (err) {
      setError(err.message || 'Failed to delete department')
    } finally {
      setDeletingDeptId(null)
    }
  }

  async function submit(e) {
    e.preventDefault()
    setError(null)
    const roleList = [role]

    if (!isSuperAdmin && ['admin', 'superadmin'].includes(role)) {
      return setError('Only super admins can assign admin roles')
    }
    if (role === 'department_head' && !department.trim()) {
      return setError('Department is required for department heads')
    }
    if (mustSelectHead && !headId) {
      return setError('Select a department head for employee accounts')
    }
    if (isEmployeeRole && headId && !(department.trim() || selectedHead?.department)) {
      return setError('Selected department head must have a department')
    }

    if (!user) {
      if (!password) return setError('Password is required for new users')
      if (password.length < 8) return setError('Password must be at least 8 characters')
      if (password !== confirm) return setError('Passwords do not match')
    } else if (password) {
      if (password.length < 8) return setError('Password must be at least 8 characters')
      if (password !== confirm) return setError('Passwords do not match')
    }

    const payload = {
      username: name,
      fullName: name,
      email,
      roles: roleList,
      department:
        role === 'client'
          ? ''
          : isEmployeeRole && selectedHead?.department
          ? selectedHead.department
          : department.trim(),
      departmentHead: isEmployeeRole && headId ? headId : ''
    }
    if (password) payload.password = password

    try {
      const url = user ? '/api/users/' + user._id : '/api/users'
      const method = user ? 'PUT' : 'POST'
      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error || data?.message || 'Save failed')
      }
      onClose && onClose()
    } catch (e) {
      setError(e.message || 'Error')
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal user-form-modal">
        <h3>{user ? 'Edit user' : 'Invite / Create user'}</h3>
        <form onSubmit={submit}>
          <div className="user-form-grid">
            <label>
              <span>Full name</span>
              <input value={name} onChange={e => setName(e.target.value)} required />
            </label>
            <label>
              <span>Email</span>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} required />
            </label>
            <label>
              <span>Access level</span>
              <select
                value={role}
                onChange={e => {
                  const nextRole = e.target.value
                  setRole(nextRole)
                  if (nextRole !== 'employee') setHeadId('')
                  if (nextRole === 'client') setDepartment('')
                }}
              >
                {allowedRoles.map(option => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>

            <label>
              <span>
                {role === 'department_head' ? 'Head of Department *' : 'Department / Team'}
              </span>
              <input
                value={role === 'client' ? 'Client Portal Account' : department}
                onChange={e => setDepartment(e.target.value)}
                disabled={role === 'client'}
                placeholder={
                  role === 'department_head'
                    ? 'Select which department this Head leads'
                    : 'Select or create a department below'
                }
              />
              {role !== 'client' && (
                <>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                    {departments.map(d => {
                      const active = department === d.name
                      return (
                        <div
                          key={d.id || d.slug}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '3px 6px 3px 8px',
                            borderRadius: 6,
                            border: active
                              ? '1px solid var(--accent, #0284c7)'
                              : '1px solid var(--border, rgba(148,163,184,0.3))',
                            background: active ? 'rgba(2, 132, 199, 0.18)' : 'transparent',
                            color: active ? 'var(--accent, #38bdf8)' : 'var(--text-muted, #64748b)',
                            fontSize: 11,
                            fontWeight: 600
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => setDepartment(d.name)}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              padding: 0,
                              color: 'inherit',
                              fontSize: 'inherit',
                              fontWeight: 'inherit',
                              cursor: 'pointer'
                            }}
                          >
                            {d.name}
                          </button>
                          {d.id && (
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation()
                                handleDeleteDepartment(d)
                              }}
                              disabled={deletingDeptId === d.id}
                              title={`Delete ${d.name} department`}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                padding: 1,
                                color: '#ef4444',
                                display: 'inline-flex',
                                alignItems: 'center',
                                cursor: 'pointer',
                                opacity: deletingDeptId === d.id ? 0.4 : 0.75
                              }}
                            >
                              <X size={11} />
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                    <input
                      type="text"
                      value={newDeptName}
                      onChange={e => setNewDeptName(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          e.stopPropagation()
                          handleCreateDepartment()
                        }
                      }}
                      placeholder="+ New department name..."
                      style={{ flex: 1, fontSize: 12, padding: '6px 8px' }}
                    />
                    <button
                      type="button"
                      onClick={handleCreateDepartment}
                      disabled={creatingDept || !newDeptName.trim()}
                      className="btn-secondary"
                      style={{ fontSize: 12, padding: '6px 10px', whiteSpace: 'nowrap' }}
                    >
                      {creatingDept ? 'Adding...' : '+ Add Dept'}
                    </button>
                  </div>
                  {deptFeedback && (
                    <div
                      style={{
                        marginTop: 6,
                        fontSize: 11.5,
                        fontWeight: 600,
                        color: deptFeedback.type === 'err' ? '#ef4444' : '#10b981'
                      }}
                    >
                      {deptFeedback.text}
                    </div>
                  )}
                </>
              )}
            </label>

            <label>
              <span>{isEmployeeRole ? 'Reporting Department Head *' : 'Department head'}</span>
              <select value={headId} onChange={e => setHeadId(e.target.value)} disabled={!isEmployeeRole}>
                <option value="">
                  {role === 'department_head'
                    ? `Heading: ${department || 'Select department on the right'}`
                    : !isEmployeeRole
                    ? `${roleLabel(role)} does not report to a head`
                    : headOptions.length
                      ? 'Select reporting department head'
                      : 'No department heads created yet'}
                </option>
                {headOptions.map(item => (
                  <option key={item._id} value={item._id}>
                    {personLabel(item)}{item.department ? ` - ${item.department}` : ''}
                  </option>
                ))}
              </select>
            </label>

            {isEmployeeRole && selectedHead?.department && (
              <label>
                <span>Assigned department</span>
                <input value={selectedHead.department} disabled />
              </label>
            )}

            <label>
              <span>Password{user ? ' (leave blank to keep)' : ''}</span>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  style={{ paddingRight: 38 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(s => !s)}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: 10,
                    background: 'transparent',
                    border: 'none',
                    padding: 4,
                    display: 'inline-flex',
                    alignItems: 'center',
                    color: 'var(--muted, #64748b)',
                    cursor: 'pointer'
                  }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
            <label>
              <span>Confirm password</span>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  type={showConfirm ? 'text' : 'password'}
                  value={confirm}
                  onChange={e => setConfirm(e.target.value)}
                  style={{ paddingRight: 38 }}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm(s => !s)}
                  title={showConfirm ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: 10,
                    background: 'transparent',
                    border: 'none',
                    padding: 4,
                    display: 'inline-flex',
                    alignItems: 'center',
                    color: 'var(--muted, #64748b)',
                    cursor: 'pointer'
                  }}
                >
                  {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
          </div>

          {isEmployeeRole && !headOptions.length && (
            <div className="form-hint">
              Create a Department Head first to place this employee under a reporting head. This employee can still be saved without a head for now.
            </div>
          )}
          {error && <div className="error">{error}</div>}
          <div className="user-form-actions">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button className="btn-primary" type="submit">Save</button>
          </div>
        </form>
      </div>
    </div>
  )
}
