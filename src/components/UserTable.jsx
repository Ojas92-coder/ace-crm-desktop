import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Pencil, Trash2, Eye, EyeOff, X, Plus, Search, SlidersHorizontal, Check } from 'lucide-react'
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
  if (d.includes('founder') || d.includes('super')) return 'te-dept-pill d-founder'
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
  const [confirmDeleteDept, setConfirmDeleteDept] = useState(null)
  const [confirmDeleteUser, setConfirmDeleteUser] = useState(null)
  const [deletingUser, setDeletingUser] = useState(false)
  const [editingDept, setEditingDept] = useState(null)
  const [renamingDept, setRenamingDept] = useState(false)
  const [manageDepts, setManageDepts] = useState(false)
  const [deptFeedback, setDeptFeedback] = useState(null)
  const [dismissedDepts, setDismissedDepts] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('ace_dismissed_depts') || '[]')
      return Array.isArray(saved) ? saved : []
    } catch {
      return []
    }
  })

  const current = auth.getUser()
  const currentRoles = (current?.roles || (current?.role ? [current.role] : [])).map(normalizeRole)
  const isSuperAdmin = currentRoles.includes('superadmin') || currentRoles.includes('founder')
  const hasUsersWrite = current?.featurePermissions?.users === 'write'
  const isAdmin = currentRoles.some((r) => ['admin', 'superadmin', 'founder'].includes(r)) || hasUsersWrite
  const isDeptHead =
    !isAdmin && currentRoles.some((r) => ['department_head', 'dept_manager'].includes(r))
  const canManageTeam = isAdmin || isDeptHead
  const actorDept = String(current?.department || '').trim()

  function canManageRow(u) {
    if (isSuperAdmin) return true
    const targetRole = primaryRole(u)
    if (isAdmin) return !['superadmin', 'founder'].includes(targetRole)
    if (isDeptHead) {
      return (
        targetRole === 'user' &&
        Boolean(actorDept) &&
        String(u.department || '').trim().toLowerCase() === actorDept.toLowerCase()
      )
    }
    return false
  }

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
    setDepartment(isDeptHead ? actorDept : (departments[0]?.name || ''))
    setDesignation('')
    setAccessRole('user')
    setReportsToId('')
    setJoiningDate(todayStr)
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setShowConfirm(false)
    setManageDepts(false)
    setDeptFeedback(null)
    setErrorMsg('')
  }

  function closeModal() {
    setShowModal(false)
    resetForm()
  }

  function startEdit(u) {
    if (!canManageRow(u)) return
    setEditingUser(u)
    setFullName(personLabel(u))
    setPhone(u.phone || u.contact_number || '')
    setEmail(u.email || '')
    setDepartment(isDeptHead ? actorDept : (u.department || ''))
    setDesignation(u.designation || '')
    const r = primaryRole(u)
    setAccessRole(isDeptHead ? 'user' : (ACCESS_OPTIONS.some((o) => o.value === r) ? r : 'user'))
    setReportsToId(['superadmin', 'founder'].includes(r) ? '' : (u.departmentHead?.id || u.department_head_id || ''))
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setShowConfirm(false)
    setManageDepts(false)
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
      setDismissedDepts((prev) => {
        const targetLower = String(created.name || clean).toLowerCase()
        const next = prev.filter((n) => String(n).toLowerCase() !== targetLower)
        try { localStorage.setItem('ace_dismissed_depts', JSON.stringify(next)) } catch {}
        return next
      })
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

  function handleOpenRenameDepartment(dept) {
    if (!dept?.name) return
    setDeptFeedback(null)
    setErrorMsg('')
    setEditingDept({ id: dept.id || null, name: dept.name, newName: dept.name })
  }

  async function confirmRenameDepartmentAction(e) {
    if (e) e.preventDefault()
    if (!editingDept) return
    const oldName = String(editingDept.name || '').trim()
    const newName = String(editingDept.newName || '').trim()
    if (!newName) {
      setDeptFeedback({ type: 'err', text: 'Department name cannot be empty' })
      return
    }
    if (oldName === newName) {
      setEditingDept(null)
      return
    }
    setRenamingDept(true)
    setErrorMsg('')
    setDeptFeedback(null)
    try {
      const res = editingDept.id
        ? await authFetch(`/api/team/departments/${editingDept.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: newName }),
          })
        : await authFetch('/api/team/departments/by-name', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ oldName, newName }),
          })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to rename department')

      if (department.toLowerCase() === oldName.toLowerCase()) {
        setDepartment(newName)
      }
      if (deptFilter.toLowerCase() === oldName.toLowerCase()) {
        setDeptFilter(newName)
      }
      setDismissedDepts((prev) => {
        const next = prev.filter((n) => ![oldName.toLowerCase(), newName.toLowerCase()].includes(String(n).toLowerCase()))
        try { localStorage.setItem('ace_dismissed_depts', JSON.stringify(next)) } catch {}
        return next
      })
      setEditingDept(null)
      setDeptFeedback({ type: 'ok', text: `Renamed "${oldName}" → "${newName}"` })
      await Promise.all([loadDepartments(), load()])
      onChange && onChange()
    } catch (err) {
      const msg = err.message || 'Failed to rename department'
      setDeptFeedback({ type: 'err', text: msg })
      setErrorMsg(msg)
    } finally {
      setRenamingDept(false)
    }
  }

  function handleDeleteDepartment(dept) {
    if (!dept?.name) return
    setDeptFeedback(null)
    setConfirmDeleteDept(dept)
  }

  async function confirmDeleteDepartmentAction() {
    const dept = confirmDeleteDept
    if (!dept?.name) return
    const key = dept.id || dept.name
    setDeletingDeptId(key)
    setErrorMsg('')
    setDeptFeedback(null)
    try {
      const endpoint = dept.id
        ? `/api/team/departments/${dept.id}`
        : `/api/team/departments/by-name?name=${encodeURIComponent(dept.name)}`
      const res = await authFetch(endpoint, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to delete department')
      if (!dept.id) {
        setDismissedDepts((prev) => {
          const next = Array.from(new Set([...prev, String(dept.name).toLowerCase()]))
          try { localStorage.setItem('ace_dismissed_depts', JSON.stringify(next)) } catch {}
          return next
        })
      }
      if (department.toLowerCase() === String(dept.name || '').toLowerCase()) setDepartment('')
      setDeptFeedback({ type: 'ok', text: `Department "${dept.name}" deleted` })
      setConfirmDeleteDept(null)
      await Promise.all([loadDepartments(), load()])
    } catch (err) {
      const msg = err.message || 'Failed to delete department'
      setErrorMsg(msg)
      setDeptFeedback({ type: 'err', text: msg })
      setConfirmDeleteDept(null)
    } finally {
      setDeletingDeptId(null)
    }
  }

  const departmentList = useMemo(() => {
    const filterFounder = (list) =>
      isSuperAdmin
        ? list
        : list.filter((d) => String(d?.name || '').trim().toLowerCase() !== 'founder')

    if (departments.length > 0) {
      return filterFounder(departments)
    }
    const dismissed = new Set(dismissedDepts.map((n) => String(n).toLowerCase()))
    const seen = new Set()
    const list = []
    users.forEach((u) => {
      const d = String(u.department || '').trim()
      if (d && !seen.has(d.toLowerCase()) && !dismissed.has(d.toLowerCase())) {
        seen.add(d.toLowerCase())
        list.push({ id: null, name: d })
      }
    })
    DEPARTMENTS.forEach((d) => {
      if (!seen.has(d.label.toLowerCase()) && !dismissed.has(d.label.toLowerCase())) {
        seen.add(d.label.toLowerCase())
        list.push({ id: null, name: d.label })
      }
    })
    return filterFounder(list)
  }, [departments, users, dismissedDepts, isSuperAdmin])

  const allowedAccessOptions = useMemo(() => {
    if (isDeptHead && !isAdmin) {
      return [{ value: 'user', label: 'Employee' }]
    }
    const opts = []
    if (isSuperAdmin) {
      opts.push({ value: 'superadmin', label: 'Super Admin' })
    }
    if (isAdmin) {
      opts.push({ value: 'admin', label: 'Admin' })
      departmentList.forEach((d) => {
        if (d?.name && String(d.name).trim().toLowerCase() !== 'founder') {
          opts.push({
            value: `head::${d.name}`,
            label: `Head of ${d.name}`,
            deptName: d.name,
          })
        }
      })
    }
    opts.push({ value: 'user', label: 'Employee' })
    return opts
  }, [isSuperAdmin, isAdmin, isDeptHead, departmentList])

  const accessSelectValue = useMemo(() => {
    if (isDeptHead && !isAdmin) return 'user'
    if (accessRole === 'department_head') {
      const matched = departmentList.find(
        (d) => String(d.name || '').toLowerCase() === String(department || '').trim().toLowerCase()
      )
      if (matched) return `head::${matched.name}`
      if (department.trim()) return `head::${department.trim()}`
      return allowedAccessOptions[0]?.value || 'user'
    }
    if (allowedAccessOptions.some((o) => o.value === accessRole)) return accessRole
    return 'user'
  }, [accessRole, department, departmentList, allowedAccessOptions, isDeptHead, isAdmin])

  const managerOptions = useMemo(() => {
    const editingId = editingUser?._id || editingUser?.id
    return users
      .filter((u) => (u._id || u.id) !== editingId && u.is_active !== 0)
      .sort((a, b) => personLabel(a).localeCompare(personLabel(b)))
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
    if (!canManageTeam) return setErrorMsg('Admin or Department Head rights required to add or update employees')
    if (!fullName.trim() || !email.trim()) return setErrorMsg('Full name and work email are required')
    if (!isSuperAdmin && ['admin', 'superadmin', 'founder'].includes(accessRole) && !(isAdmin && accessRole === 'admin')) {
      return setErrorMsg('Only Super Admin can assign Super Admin access')
    }
    if (isDeptHead && !isAdmin && accessRole !== 'user') {
      return setErrorMsg('Department Heads can only onboard Employees')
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
      isDeptHead && !isAdmin
        ? actorDept
        : accessRole === 'user' && !department.trim() && selectedHead?.department
        ? selectedHead.department
        : department.trim()
    const resolvedReportsTo = ['superadmin', 'founder'].includes(accessRole)
      ? null
      : (reportsToId ? Number(reportsToId) : null)

    setSaving(true)
    setErrorMsg('')
    setFeedback('')
    try {
      const payload = {
        fullName: fullName.trim(),
        email: email.trim(),
        username: email.trim().split('@')[0],
        phone: phone.trim() || null,
        contactNumber: phone.trim() || null,
        designation: designation.trim() || null,
        department: resolvedDept || null,
        roles: [accessRole],
        departmentHeadId: resolvedReportsTo,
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

  function handleRemoveUser() {
    if (!editingUser || !isAdmin) return
    setConfirmDeleteUser({ user: editingUser, closeEditModal: true })
  }

  function handleDeleteRow(u) {
    if (!isAdmin) return
    setConfirmDeleteUser({ user: u, closeEditModal: false })
  }

  async function confirmDeleteUserAction() {
    const target = confirmDeleteUser?.user
    if (!target || !isAdmin) return
    const name = personLabel(target)
    setDeletingUser(true)
    setErrorMsg('')
    setFeedback('')
    try {
      const res = await authFetch(`/api/users/${target._id || target.id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErrorMsg(data.message || data.error || 'Failed to delete employee')
        setConfirmDeleteUser(null)
        return
      }
      if (confirmDeleteUser.closeEditModal || (editingUser && (editingUser._id || editingUser.id) === (target._id || target.id))) {
        setShowModal(false)
        resetForm()
      }
      setConfirmDeleteUser(null)
      setFeedback(`${name} deleted!`)
      await load()
      onChange && onChange()
      setTimeout(() => setFeedback(''), 3000)
    } finally {
      setDeletingUser(false)
    }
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
                  <th>Email</th>
                  <th>Mobile</th>
                  <th>Department</th>
                  <th>Access</th>
                  <th>Reports to</th>
                  <th>Status</th>
                  {canManageTeam && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={canManageTeam ? 8 : 7} style={{ textAlign: 'center', padding: 32, color: '#6b7280' }}>
                      Loading team members...
                    </td>
                  </tr>
                ) : visibleUsers.length === 0 ? (
                  <tr>
                    <td colSpan={canManageTeam ? 8 : 7} style={{ textAlign: 'center', padding: 32, color: '#6b7280' }}>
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
                        <td style={{ whiteSpace: 'nowrap', fontSize: 12.5, color: u.email ? '#374151' : '#9ca3af', fontWeight: 500 }}>
                          {u.email || '—'}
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
                        {canManageTeam && (
                          <td>
                            {canManageRow(u) ? (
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
                            ) : (
                              <span style={{ fontSize: 11.5, color: '#9ca3af' }}>View only</span>
                            )}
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
                <div className="te-dept-section-head">
                  <label style={{ margin: 0 }}>
                    {accessRole === 'department_head'
                      ? 'Head of Department *'
                      : isDeptHead && !isAdmin
                      ? `Department / Team (Locked to ${actorDept || 'your department'})`
                      : 'Department / Team'}
                  </label>
                  {isAdmin && (
                    <button
                      type="button"
                      className={`te-dept-manage-btn ${manageDepts ? 'is-open' : ''}`}
                      onClick={() => setManageDepts((v) => !v)}
                    >
                      <SlidersHorizontal size={12} />
                      <span>{manageDepts ? 'Done' : 'Manage departments'}</span>
                    </button>
                  )}
                </div>
                <div className="te-dept-choices">
                  {departmentList.map((d) => {
                    const active = department.toLowerCase() === d.name.toLowerCase()
                    const lockedForDeptHead = isDeptHead && !isAdmin && d.name.toLowerCase() !== actorDept.toLowerCase()
                    return (
                      <button
                        key={d.id || d.name}
                        type="button"
                        disabled={lockedForDeptHead}
                        className={`te-dept-choice ${deptPillClass(d.name).replace('te-dept-pill ', '')} ${active ? 'active' : ''}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          cursor: lockedForDeptHead ? 'not-allowed' : 'pointer',
                          opacity: lockedForDeptHead ? 0.42 : 1,
                        }}
                        title={lockedForDeptHead ? `Department Heads can only onboard in ${actorDept}` : d.name}
                        onClick={() => {
                          if (!lockedForDeptHead) setDepartment(d.name)
                        }}
                      >
                        {active && <Check size={12} strokeWidth={3} />}
                        <span>{d.name}</span>
                      </button>
                    )
                  })}
                </div>
                {isAdmin && manageDepts && (
                  <div className="te-dept-manager">
                    <div className="te-dept-mgr-add">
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
                        placeholder="New department name..."
                      />
                      <button
                        type="button"
                        onClick={handleCreateDepartment}
                        disabled={creatingDept || !newDeptName.trim()}
                        className="te-btn-primary"
                        style={{ padding: '7px 13px', fontSize: 12, borderRadius: 8 }}
                      >
                        <Plus size={13} />
                        <span>{creatingDept ? 'Adding...' : 'Add'}</span>
                      </button>
                    </div>
                    <div className="te-dept-mgr-list">
                      {departmentList.map((d) => (
                        <div key={`mgr-${d.id || d.name}`} className="te-dept-mgr-row">
                          <span className={deptPillClass(d.name)}>{d.name}</span>
                          {isSuperAdmin && (
                            <div className="te-dept-mgr-actions">
                              <button
                                type="button"
                                className="te-dept-mgr-btn is-edit"
                                onClick={() => handleOpenRenameDepartment(d)}
                                disabled={renamingDept}
                                title={`Rename ${d.name}`}
                              >
                                <Pencil size={11} />
                                <span>Rename</span>
                              </button>
                              <button
                                type="button"
                                className="te-dept-mgr-btn is-del"
                                onClick={() => handleDeleteDepartment(d)}
                                disabled={deletingDeptId === (d.id || d.name)}
                                title={`Delete ${d.name}`}
                              >
                                <Trash2 size={11} />
                                <span>Delete</span>
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {deptFeedback && (
                  <div
                    style={{
                      marginTop: 6,
                      padding: '5px 10px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 600,
                      background: deptFeedback.type === 'err' ? '#fef2f2' : '#ecfdf5',
                      color: deptFeedback.type === 'err' ? '#dc2626' : '#059669',
                      border: `1px solid ${deptFeedback.type === 'err' ? '#fecaca' : '#a7f3d0'}`,
                    }}
                  >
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
                    value={accessSelectValue}
                    onChange={(e) => {
                      const nextVal = e.target.value
                      if (nextVal.startsWith('head::')) {
                        const deptName = nextVal.slice(6)
                        setAccessRole('department_head')
                        setDepartment(deptName)
                      } else {
                        setAccessRole(nextVal)
                        if (nextVal === 'superadmin' || nextVal === 'founder') {
                          setReportsToId('')
                        }
                      }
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
                  <label>
                    {['superadmin', 'founder'].includes(accessRole)
                      ? 'Reports to (Super Admin / Founder has no reporting)'
                      : 'Reports to'}
                  </label>
                  <select
                    value={['superadmin', 'founder'].includes(accessRole) ? '' : reportsToId}
                    disabled={['superadmin', 'founder'].includes(accessRole)}
                    onChange={(e) => {
                      const nextId = e.target.value
                      setReportsToId(nextId)
                    }}
                  >
                    <option value="">
                      {['superadmin', 'founder'].includes(accessRole)
                        ? 'None (Founder / Top — No reporting)'
                        : 'Select reporting person...'}
                    </option>
                    {!['superadmin', 'founder'].includes(accessRole) &&
                      managerOptions.map((m) => (
                        <option key={m._id || m.id} value={m._id || m.id}>
                          {personLabel(m)}
                          {m.department ? ` · ${m.department}` : ''}
                          {` (${accessLabel(primaryRole(m))})`}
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

      {editingDept && (
        <div
          className="te-modal-overlay"
          style={{ zIndex: 1350 }}
          onClick={() => !renamingDept && setEditingDept(null)}
        >
          <div
            className="te-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="te-rename-dept-title"
            style={{ maxWidth: 420, padding: '22px 24px', background: 'var(--card, #ffffff)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  background: '#eef2ff',
                  border: '1px solid #c7d2fe',
                  color: '#4f46e5',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Pencil size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <h3 id="te-rename-dept-title" style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700, color: 'var(--text, #111827)' }}>
                  Rename &ldquo;{editingDept.name}&rdquo;
                </h3>
                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted, #6b7280)', lineHeight: 1.45 }}>
                  All employees, tasks, and boards in this department will update automatically.
                </p>
              </div>
            </div>
            <form onSubmit={confirmRenameDepartmentAction}>
              <div className="te-field" style={{ marginBottom: 16 }}>
                <label>New department name</label>
                <input
                  type="text"
                  autoFocus
                  value={editingDept.newName}
                  onChange={(e) => setEditingDept((prev) => (prev ? { ...prev, newName: e.target.value } : prev))}
                  placeholder="Enter department name..."
                  disabled={renamingDept}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="te-btn-cancel"
                  disabled={renamingDept}
                  onClick={() => setEditingDept(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="te-btn-primary"
                  disabled={renamingDept || !String(editingDept.newName || '').trim()}
                >
                  {renamingDept ? 'Saving...' : 'Save Name'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmDeleteUser && (
        <div
          className="te-modal-overlay"
          style={{ zIndex: 1350 }}
          onClick={() => !deletingUser && setConfirmDeleteUser(null)}
        >
          <div
            className="te-modal"
            role="dialog"
            aria-modal="true"
            style={{ maxWidth: 420, padding: '22px 24px', background: 'var(--card, #ffffff)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#dc2626',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Trash2 size={18} />
              </div>
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700, color: 'var(--text, #111827)' }}>
                  Delete {personLabel(confirmDeleteUser.user)}?
                </h3>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--muted, #6b7280)', lineHeight: 1.5 }}>
                  This will remove their login and payroll access.
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
              <button
                type="button"
                className="te-btn-cancel"
                disabled={deletingUser}
                onClick={() => setConfirmDeleteUser(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingUser}
                onClick={confirmDeleteUserAction}
                style={{
                  padding: '8px 15px',
                  borderRadius: 8,
                  border: 'none',
                  background: '#dc2626',
                  color: '#ffffff',
                  fontSize: 13,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: deletingUser ? 'not-allowed' : 'pointer',
                  opacity: deletingUser ? 0.65 : 1,
                }}
              >
                <Trash2 size={14} />
                <span>{deletingUser ? 'Deleting...' : 'Delete Employee'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteDept && (
        <div
          className="te-modal-overlay"
          style={{ zIndex: 1350 }}
          onClick={() => !deletingDeptId && setConfirmDeleteDept(null)}
        >
          <div
            className="te-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="te-delete-dept-title"
            style={{ maxWidth: 420, padding: '22px 24px', background: 'var(--card, #ffffff)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#dc2626',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Trash2 size={18} />
              </div>
              <div style={{ flex: 1 }}>
                <h3 id="te-delete-dept-title" style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700, color: 'var(--text, #111827)' }}>
                  Delete &ldquo;{confirmDeleteDept.name}&rdquo; department?
                </h3>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--muted, #6b7280)', lineHeight: 1.5 }}>
                  This department will be removed from the team list. Existing tasks will keep their names intact.
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
              <button
                type="button"
                className="te-btn-cancel"
                disabled={Boolean(deletingDeptId)}
                onClick={() => setConfirmDeleteDept(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingDeptId)}
                onClick={confirmDeleteDepartmentAction}
                style={{
                  padding: '8px 15px',
                  borderRadius: 8,
                  border: 'none',
                  background: '#dc2626',
                  color: '#ffffff',
                  fontSize: 13,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: deletingDeptId ? 'not-allowed' : 'pointer',
                  opacity: deletingDeptId ? 0.65 : 1,
                }}
              >
                <Trash2 size={14} />
                <span>{deletingDeptId ? 'Deleting...' : 'Delete Department'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
