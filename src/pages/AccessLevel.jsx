import React, { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Check, RefreshCw, Search, ShieldCheck, X } from 'lucide-react'
import { authFetch } from '../utils/api'
import './access-level.css'

const ADMIN_FEATURES = [
  { key: 'integrations', label: 'Integrations', desc: 'Google Drive, Gemini, Claude & WhatsApp APIs' },
  { key: 'settings', label: 'Settings', desc: 'Workspace configuration & rules' },
  { key: 'security', label: 'Security logs', desc: 'Audit trail, login history & DB sync' },
  { key: 'users', label: 'Employee & clients', desc: 'Team directory & onboarding access' },
  { key: 'hr_attendance', label: 'HR & attendance', desc: 'Attendance register, late & leave logs' },
  { key: 'founder_portal', label: 'Founder portal', desc: 'Balance sheet, P&L & payroll' },
  { key: 'approval_team', label: 'Build approval team', desc: 'Approval stages & manager routing' },
  { key: 'app_updates', label: 'App updates (.exe)', desc: 'Upload desktop .exe releases & manage app versions' },
]

const CLIENT_FEATURES = [
  { key: 'clients', label: 'Clients', desc: 'Client accounts, deliverables & workspace view' },
  { key: 'clients_connections', label: 'Clients connections', desc: 'Client portal credentials & workspace links' },
  { key: 'onboarding', label: 'Onboarding matrix', desc: 'Client onboarding checklists & setup progress' },
  { key: 'suggestions', label: 'Suggestions', desc: 'Client content/ad ideas & approval requests' },
  { key: 'client_leads_crm', label: 'Client leads CRM', desc: 'Meta, Google & Website lead quality tracking' },
  { key: 'analytics', label: 'Ad analytics & spend', desc: 'Ad spend, ROAS & campaign performance metrics' },
  { key: 'files_drive', label: 'Files · Google Drive', desc: 'Client Google Drive folders & media assets' },
]

const ALL_FEATURES = [...ADMIN_FEATURES, ...CLIENT_FEATURES]

function isDeptHeadUser(u) {
  const roles = (u?.roles || [u?.role || '']).map((r) => String(r).toLowerCase())
  return roles.includes('department_head') || roles.includes('dept_manager')
}

function isItTechUser(u) {
  const txt = `${u?.department || ''} ${u?.designation || ''}`.toLowerCase()
  return /\b(it|tech|website|web|dev|developer|software)\b/i.test(txt) || /it\s*&?\s*tech/i.test(txt)
}

function getInitials(name) {
  const parts = String(name || 'U').trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

export default function AccessLevel({ collapsed }) {
  const [users, setUsers] = useState([])
  const [drafts, setDrafts] = useState({})
  const [selectedId, setSelectedId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState(null)
  const [savedId, setSavedId] = useState(null)
  const [confirmUser, setConfirmUser] = useState(null)
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')

  async function loadMatrix() {
    setLoading(true)
    setError('')
    try {
      let list = null
      const res = await authFetch('/api/users/access-matrix')
      const data = await res.json().catch(() => ({}))
      if (res.ok && Array.isArray(data.users)) {
        list = data.users
      } else {
        // Fallback to /api/users if backend hasn't restarted yet
        const fallbackRes = await authFetch('/api/users')
        const fallbackData = await fallbackRes.json().catch(() => ({}))
        if (!fallbackRes.ok) {
          throw new Error(data.error || fallbackData.error || 'Failed to load access matrix')
        }
        const all = Array.isArray(fallbackData) ? fallbackData : fallbackData?.users || []
        list = all.filter((u) => {
          const roles = (u?.roles || [u?.role || '']).map((r) => String(r).toLowerCase())
          if (roles.includes('client') || roles.includes('superadmin') || roles.includes('founder')) return false
          return isDeptHeadUser(u) || isItTechUser(u)
        })
      }
      setUsers(list)
      const nextDrafts = {}
      list.forEach((u) => {
        nextDrafts[u.id] = { ...(u.featurePermissions || {}) }
      })
      setDrafts(nextDrafts)
      setSelectedId((prev) => (prev && list.some((u) => u.id === prev) ? prev : list[0]?.id || null))
    } catch (err) {
      setError(err.message || 'Could not load access levels')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadMatrix()
  }, [])

  function setPerm(userId, featureKey, level) {
    setDrafts((prev) => {
      const current = { ...(prev[userId] || {}) }
      if (level === 'none') delete current[featureKey]
      else current[featureKey] = level
      return { ...prev, [userId]: current }
    })
  }

  function applyDevPreset(userId) {
    setDrafts((prev) => ({
      ...prev,
      [userId]: {
        ...(prev[userId] || {}),
        integrations: 'write',
        settings: 'read',
        security: 'read',
      },
    }))
  }

  function clearUserPerms(userId) {
    setDrafts((prev) => ({ ...prev, [userId]: {} }))
  }

  function getDiffs(u) {
    if (!u) return []
    const orig = u.featurePermissions || {}
    const draft = drafts[u.id] || {}
    return ALL_FEATURES
      .map((f) => ({
        key: f.key,
        label: f.label,
        from: orig[f.key] || 'none',
        to: draft[f.key] || 'none',
      }))
      .filter((d) => d.from !== d.to)
  }

  function isDirty(u) {
    return getDiffs(u).length > 0
  }

  async function handleSave(u) {
    setSavingId(u.id)
    setError('')
    try {
      const res = await authFetch(`/api/users/${u.id}/feature-permissions`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ featurePermissions: drafts[u.id] || {} }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to save permissions')
      const updatedUser = data.user
      if (updatedUser && updatedUser.id) {
        setUsers((prev) => prev.map((x) => (x?.id === u.id ? updatedUser : x)).filter(Boolean))
        setDrafts((prev) => ({ ...prev, [u.id]: { ...(updatedUser.featurePermissions || {}) } }))
      } else {
        await loadMatrix()
      }
      setConfirmUser(null)
      setSavedId(u.id)
      setTimeout(() => setSavedId((cur) => (cur === u.id ? null : cur)), 2500)
    } catch (err) {
      setError(err.message || 'Save failed')
    } finally {
      setSavingId(null)
    }
  }

  const visibleUsers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return users.filter((u) => {
      if (filter === 'it_tech' && !isItTechUser(u)) return false
      if (filter === 'heads' && !isDeptHeadUser(u)) return false
      if (!q) return true
      return [u.fullName, u.name, u.email, u.department, u.designation]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    })
  }, [users, filter, search])

  const selectedUser = useMemo(() => {
    return visibleUsers.find((u) => u.id === selectedId) || visibleUsers[0] || null
  }, [visibleUsers, selectedId])

  return (
    <div className={`al-page ${collapsed ? 'collapsed-main' : ''}`}>
      <header className="al-header">
        <div>
          <div className="al-title-row">
            <h1>Access &amp; permission</h1>
            <span className="al-super-pill">SUPER ADMIN CONTROL</span>
          </div>
          <p className="al-subtitle">
            Grant granular Admin &amp; Clients feature access (Read only or Read &amp; write) to IT &amp; Tech employees and Department Heads
          </p>
        </div>

        <button type="button" className="al-refresh-btn" onClick={loadMatrix} disabled={loading}>
          <RefreshCw size={13} className={loading ? 'spin' : ''} />
          <span>{loading ? 'Loading...' : 'Refresh'}</span>
        </button>
      </header>

      {error && (
        <div style={{ padding: '10px 14px', borderRadius: 10, background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', color: '#dc2626', fontSize: 13, fontWeight: 600 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div className="al-empty">Loading IT &amp; Tech employees and Department Heads...</div>
      ) : users.length === 0 ? (
        <div className="al-empty">No eligible IT &amp; Tech employees or Department Heads found.</div>
      ) : (
        <div className="al-workspace">
          {/* Left: Eligible Members List */}
          <aside className="al-sidebar-card">
            <div className="al-filters">
              <button
                type="button"
                className={`al-filter-btn ${filter === 'all' ? 'active' : ''}`}
                onClick={() => setFilter('all')}
              >
                All ({users.length})
              </button>
              <button
                type="button"
                className={`al-filter-btn ${filter === 'it_tech' ? 'active' : ''}`}
                onClick={() => setFilter('it_tech')}
              >
                IT &amp; Tech ({users.filter(isItTechUser).length})
              </button>
              <button
                type="button"
                className={`al-filter-btn ${filter === 'heads' ? 'active' : ''}`}
                onClick={() => setFilter('heads')}
              >
                Dept Heads ({users.filter(isDeptHeadUser).length})
              </button>
            </div>

            <div className="al-search">
              <Search size={13} className="text-muted" />
              <input
                type="text"
                placeholder="Search name or department..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="al-member-list">
              {visibleUsers.length === 0 ? (
                <div style={{ padding: 16, fontSize: 12.5, color: 'var(--muted)', textAlign: 'center' }}>
                  No matching team members
                </div>
              ) : (
                visibleUsers.map((u) => {
                  const name = u.fullName || u.name || u.username || 'User'
                  const count = Object.keys(drafts[u.id] || {}).length
                  const active = selectedUser?.id === u.id
                  return (
                    <button
                      key={u.id}
                      type="button"
                      className={`al-member-item ${active ? 'is-active' : ''}`}
                      onClick={() => setSelectedId(u.id)}
                    >
                      <div className="al-avatar">{getInitials(name)}</div>
                      <div className="al-member-meta">
                        <div className="al-member-name">{name}</div>
                        <div className="al-member-sub">
                          {u.department || 'General'} · {isDeptHeadUser(u) ? 'Dept Head' : 'IT & Tech'}
                        </div>
                      </div>
                      {count > 0 && <span className="al-member-badge">{count}</span>}
                    </button>
                  )
                })
              )}
            </div>
          </aside>

          {/* Right: Selected User Feature Permissions */}
          {selectedUser ? (
            <section className="al-detail-card">
              {(() => {
                const u = selectedUser
                const name = u.fullName || u.name || u.username || 'User'
                const isHead = isDeptHeadUser(u)
                const isTech = isItTechUser(u)
                const userDraft = drafts[u.id] || {}
                const grantedCount = Object.keys(userDraft).length
                const dirty = isDirty(u)
                const isSaving = savingId === u.id
                const isSaved = savedId === u.id

                return (
                  <>
                    <div className="al-detail-head">
                      <div className="al-user-info">
                        <div className="al-avatar-lg">{getInitials(name)}</div>
                        <div>
                          <div className="al-user-name">
                            <span>{name}</span>
                            {isHead && <span className="al-role-tag is-head">Department Head</span>}
                            {isTech && <span className="al-role-tag">IT &amp; Tech</span>}
                          </div>
                          <div className="al-user-sub">
                            {u.department || 'General'} · {u.email} · {grantedCount} feature{grantedCount === 1 ? '' : 's'} enabled
                          </div>
                        </div>
                      </div>

                      <div className="al-user-actions">
                        <button
                          type="button"
                          className="al-preset-btn"
                          onClick={() => applyDevPreset(u.id)}
                          title="Grant Integrations (Read & Write), Settings & Security Logs (Read Only)"
                        >
                          Developer Preset
                        </button>
                        {grantedCount > 0 && (
                          <button
                            type="button"
                            className="al-preset-btn"
                            onClick={() => clearUserPerms(u.id)}
                          >
                            Clear All
                          </button>
                        )}
                        <button
                          type="button"
                          className="al-save-btn"
                          disabled={!dirty || isSaving}
                          onClick={() => setConfirmUser(u)}
                        >
                          {isSaved ? <Check size={14} /> : <ShieldCheck size={14} />}
                          <span>{isSaving ? 'Saving...' : isSaved ? 'Saved' : 'Save changes'}</span>
                        </button>
                      </div>
                    </div>

                    {[
                      { title: 'Admin Section Features', list: ADMIN_FEATURES, isClients: false },
                      { title: 'Clients Section Features', list: CLIENT_FEATURES, isClients: true },
                    ].map((section) => (
                      <div key={section.title} className="al-section-block">
                        <div className="al-group-label">
                          <span className={`al-group-dot ${section.isClients ? 'is-clients' : ''}`} />
                          <span>{section.title}</span>
                        </div>
                        <div className="al-features-grid">
                          {section.list.map((feat) => {
                            const level = userDraft[feat.key] || 'none'
                            return (
                              <div key={feat.key} className={`al-feature-row level-${level}`}>
                                <div className="al-feature-meta">
                                  <div className="al-feature-title">{feat.label}</div>
                                  <div className="al-feature-desc">{feat.desc}</div>
                                </div>

                                <div className="al-seg" role="group" aria-label={`${feat.label} access`}>
                                  <button
                                    type="button"
                                    className={`al-seg-btn ${level === 'none' ? 'is-none' : ''}`}
                                    onClick={() => setPerm(u.id, feat.key, 'none')}
                                  >
                                    None
                                  </button>
                                  <button
                                    type="button"
                                    className={`al-seg-btn ${level === 'read' ? 'is-read' : ''}`}
                                    onClick={() => setPerm(u.id, feat.key, 'read')}
                                  >
                                    Read
                                  </button>
                                  <button
                                    type="button"
                                    className={`al-seg-btn ${level === 'write' ? 'is-write' : ''}`}
                                    onClick={() => setPerm(u.id, feat.key, 'write')}
                                  >
                                    Read &amp; Write
                                  </button>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                  </>
                )
              })()}
            </section>
          ) : (
            <div className="al-empty">Select a team member from the left to manage their feature permissions.</div>
          )}
        </div>
      )}

      {/* Save Confirmation Modal */}
      {confirmUser && (
        <div className="al-confirm-overlay" onClick={() => !savingId && setConfirmUser(null)}>
          <div className="al-confirm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="al-confirm-head">
              <div className="al-confirm-head-left">
                <div className="al-confirm-icon">
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <h3>Confirm access update</h3>
                  <p>
                    {confirmUser.fullName || confirmUser.name} · {confirmUser.department || 'General'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="al-preset-btn"
                style={{ width: 30, height: 30, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                onClick={() => setConfirmUser(null)}
                disabled={Boolean(savingId)}
              >
                <X size={15} />
              </button>
            </div>

            <div className="al-confirm-body">
              <div className="al-diff-list">
                {getDiffs(confirmUser).map((d) => {
                  const fmt = (v) => (v === 'write' ? 'Read & Write' : v === 'read' ? 'Read Only' : 'None')
                  return (
                    <div key={d.key} className="al-diff-row">
                      <span className="al-diff-name">{d.label}</span>
                      <span className="al-diff-levels">
                        <span className={`al-lv-tag ${d.from !== 'none' ? `is-${d.from}` : ''}`}>{fmt(d.from)}</span>
                        <ArrowRight size={12} />
                        <span className={`al-lv-tag ${d.to !== 'none' ? `is-${d.to}` : ''}`}>{fmt(d.to)}</span>
                      </span>
                    </div>
                  )
                })}
              </div>
              <div className="al-confirm-note">
                Updated permissions are logged to Security Logs and take effect immediately for this user.
              </div>
            </div>

            <div className="al-confirm-footer">
              <button
                type="button"
                className="al-confirm-cancel"
                onClick={() => setConfirmUser(null)}
                disabled={Boolean(savingId)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="al-confirm-apply"
                onClick={() => handleSave(confirmUser)}
                disabled={Boolean(savingId)}
              >
                {savingId === confirmUser.id ? 'Applying...' : 'Confirm & Apply Access'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
