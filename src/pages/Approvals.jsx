import React, { useEffect, useMemo, useState } from 'react'
import { RefreshCw, Film, Image as ImageIcon, EyeOff, Eye, ShieldCheck, X, Play } from 'lucide-react'
import { authFetch, resolveUrl } from '../utils/api'
import auth from '../utils/auth'
import { buildAuthenticatedDriveStreamUrl } from '../utils/driveUpload'
import TaskAttachmentsBar from '../components/TaskAttachmentsBar'
import './creative-approvals.css'

const CORE_DEPT_PILLS = [
  { key: 'ad_run', label: 'Ad run', match: /ad[\s_-]*run|paid[\s_-]*media/i, tone: 'tone-orange' },
  { key: 'video', label: 'Video', match: /video/i, tone: 'tone-purple' },
  { key: 'graphics', label: 'Graphics', match: /graphic/i, tone: 'tone-pink' },
  { key: 'social_media', label: 'Social media', match: /social/i, tone: 'tone-blue' },
  { key: 'website', label: 'Website', match: /web|it[\s_&-]*tech/i, tone: 'tone-green' },
]

function extractDriveId(rawUrl = '') {
  const s = String(rawUrl || '')
  const m1 = s.match(/\/file\/d\/([a-zA-Z0-9_-]+)/)
  if (m1) return m1[1]
  const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]+)/)
  if (m2) return m2[1]
  return ''
}

function resolvePreviewMedia(att) {
  if (!att) return { url: '', kind: 'none' }
  const name = String(att.originalName || att.filename || att.name || att.url || '').toLowerCase()
  const mime = String(att.mimetype || '').toLowerCase()
  const isVideo =
    mime.startsWith('video/') || /\.(mp4|mov|webm|m4v|mkv|avi)(\?|#|$)/i.test(name)
  const isImage =
    mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg|bmp|avif)(\?|#|$)/i.test(name)
  const kind = isVideo ? 'video' : isImage ? 'image' : 'none'
  if (kind === 'none') return { url: '', kind: 'none' }

  const driveId = att.driveFileId || extractDriveId(att.url || att.playUrl)
  if (driveId) {
    return {
      url: buildAuthenticatedDriveStreamUrl(driveId, att.originalName || att.filename || ''),
      kind,
    }
  }
  const raw = att.dbStreamUrl || att.playUrl || att.url || ''
  if (!raw) return { url: '', kind: 'none' }
  if (raw.startsWith('/api/')) {
    const token = auth.getToken() || ''
    const sep = raw.includes('?') ? '&' : '?'
    return { url: resolveUrl(token ? `${raw}${sep}token=${encodeURIComponent(token)}` : raw), kind }
  }
  return { url: raw.startsWith('http') ? raw : resolveUrl(raw), kind }
}

function formatRelativeOrTime(value) {
  if (!value) return 'recently'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return 'recently'
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000)
  if (diffMin < 1) return 'just now'
  if (diffMin < 60) return `${diffMin} min ago`
  if (diffMin < 24 * 60) {
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  }
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' })
}

function getStageMeta(stage) {
  if (stage === 'step_1_dept_manager') {
    return { idx: 0, label: 'Step 1 · Manager review', badgeCls: 'st-1' }
  }
  if (stage === 'step_2_sm_assistant') {
    return { idx: 1, label: 'Step 2 · Level 2 Check', badgeCls: 'st-2' }
  }
  if (stage === 'step_3_final_check') {
    return { idx: 2, label: 'Step 3 · Final check', badgeCls: 'st-3' }
  }
  if (stage === 'client_approval' || stage === 'approved') {
    return {
      idx: 3,
      label: stage === 'approved' ? 'Client approved' : 'With client',
      badgeCls: 'st-4',
    }
  }
  return { idx: -1, label: 'Returned · Changes needed', badgeCls: 'st-5' }
}

export default function Approvals({ collapsed }) {
  const currentUser = auth.getUser()
  const [approvals, setApprovals] = useState([])
  const [approvalRoutes, setApprovalRoutes] = useState([])
  const [userMap, setUserMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const isTopRole = ['superadmin', 'founder'].includes(String(currentUser?.role || '').toLowerCase())
  const [stageFilter, setStageFilter] = useState('all')
  const [deptFilter, setDeptFilter] = useState('all')
  const [hideOtherDepts, setHideOtherDepts] = useState(() => !isTopRole)
  const [confirmTargetMode, setConfirmTargetMode] = useState(null) // 'all' | 'hide' | null
  const [viewAs, setViewAs] = useState('all')
  const [noteDrafts, setNoteDrafts] = useState({})
  const [busyId, setBusyId] = useState(null)
  const [previewItem, setPreviewItem] = useState(null)

  async function loadApprovals(silent = false) {
    if (!silent) setLoading(true)
    try {
      const res = await authFetch('/api/approvals')
      if (!res.ok) throw new Error('Failed to load creative approvals')
      const data = await res.json()
      const list = Array.isArray(data?.approvals)
        ? data.approvals
        : Array.isArray(data)
        ? data
        : []
      setApprovals(list)
      setApprovalRoutes(Array.isArray(data?.approvalRoutes) ? data.approvalRoutes : [])
      setUserMap(data?.userMap && typeof data.userMap === 'object' ? data.userMap : {})
    } catch (err) {
      console.error('Approvals load error:', err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadApprovals()
    const onTeamUpdated = () => loadApprovals(true)
    window.addEventListener('ace-approval-team-updated', onTeamUpdated)
    const timer = setInterval(() => loadApprovals(true), 15000)
    return () => {
      window.removeEventListener('ace-approval-team-updated', onTeamUpdated)
      clearInterval(timer)
    }
  }, [])

  function getStageIdsForItem(item, stageKey) {
    const route =
      approvalRoutes.find(
        (r) => item.department_id && r.departmentId && Number(r.departmentId) === Number(item.department_id)
      ) ||
      approvalRoutes.find(
        (r) =>
          item.department_name &&
          r.departmentName &&
          String(r.departmentName).trim().toLowerCase() === String(item.department_name).trim().toLowerCase()
      )
    return route?.stages?.[stageKey] || (stageKey === 'step_1_dept_manager' ? route?.approverHeadIds : null) || []
  }

  function getStageNamesForItem(item, stageKey) {
    return getStageIdsForItem(item, stageKey).map((id) => userMap[id]?.name).filter(Boolean)
  }

  function canUserActOnItem(item) {
    const role = String(currentUser?.role || '').toLowerCase()
    if (role === 'superadmin' || role === 'founder') {
      return item.current_stage && !['approved', 'returned', 'rejected'].includes(item.current_stage)
    }
    const stageKey = item.current_stage
    if (!stageKey || stageKey === 'approved' || stageKey === 'returned' || stageKey === 'rejected') {
      return false
    }
    const assignedIds = getStageIdsForItem(item, stageKey).map(Number).filter(Boolean)
    if (assignedIds.length > 0) {
      return assignedIds.includes(Number(currentUser?.id))
    }
    return role === 'admin'
  }

  function getStageSummaryDesc(stageKey, fallback) {
    const names = new Set()
    for (const r of approvalRoutes) {
      const ids = r?.stages?.[stageKey] || (stageKey === 'step_1_dept_manager' ? r?.approverHeadIds : null) || []
      for (const id of ids) {
        if (userMap[id]?.name) names.add(userMap[id].name)
      }
    }
    return names.size > 0 ? Array.from(names).join(' · ') : fallback
  }

  function normalizeDeptKey(name = '') {
    const spec = CORE_DEPT_PILLS.find((d) => d.match.test(String(name || '')))
    return spec ? spec.key : String(name || '').trim().toLowerCase()
  }

  const resolvedUserDept = String(userMap[currentUser?.id]?.department || currentUser?.department || '').trim()

  const dynamicViewRoles = useMemo(() => {
    const roles = [{ id: 'all', label: 'All stages', stage: 'all', userId: null, department: null }]
    const seenUserIds = new Set()
    const stageMeta = [
      { key: 'step_1_dept_manager', tag: 'Dept mgr' },
      { key: 'step_2_sm_assistant', tag: 'Level 2 Check' },
      { key: 'step_3_final_check', tag: 'Final check' },
      { key: 'client_approval', tag: 'Client lead' },
    ]

    for (const r of approvalRoutes) {
      for (const st of stageMeta) {
        const ids = r?.stages?.[st.key] || (st.key === 'step_1_dept_manager' ? r?.approverHeadIds : null) || []
        for (const rawId of ids) {
          const uid = Number(rawId)
          const u = userMap[uid]
          if (!uid || !u?.name || seenUserIds.has(uid)) continue
          seenUserIds.add(uid)
          const deptShort = u.department ? `${u.department}` : st.tag
          roles.push({
            id: `user_${uid}`,
            label: `${u.name} · ${deptShort}`,
            stage: st.key,
            userId: uid,
            department: u.department || r.departmentName || null,
          })
        }
      }
    }

    // Also include active Department Heads from userMap if not already listed
    Object.values(userMap).forEach((u) => {
      const uid = Number(u?.id)
      const r = String(u?.role || '').toLowerCase()
      if (!uid || !u?.name || seenUserIds.has(uid)) return
      if (['department_head', 'dept_manager'].includes(r)) {
        seenUserIds.add(uid)
        roles.push({
          id: `user_${uid}`,
          label: `${u.name}${u.department ? ` · ${u.department}` : ' · Dept Head'}`,
          stage: 'step_1_dept_manager',
          userId: uid,
          department: u.department || null,
        })
      }
    })

    return roles
  }, [approvalRoutes, userMap])

  const superAdminNames = useMemo(() => {
    const names = Object.values(userMap)
      .filter((u) => ['superadmin', 'founder'].includes(String(u?.role || '').toLowerCase()))
      .map((u) => u.name)
      .filter(Boolean)
    return names.length > 0 ? names.join(', ') : 'Super Admin'
  }, [userMap])

  const deptScopedApprovals = useMemo(() => {
    const userDeptKey =
      resolvedUserDept && !/management|operations|super\s*admin|admin/i.test(resolvedUserDept)
        ? normalizeDeptKey(resolvedUserDept)
        : ''
    const activeViewRole = dynamicViewRoles.find((r) => r.id === viewAs)

    return approvals.filter((a) => {
      if (deptFilter !== 'all') {
        const spec = CORE_DEPT_PILLS.find((d) => d.key === deptFilter)
        if (spec && !spec.match.test(String(a.department_name || ''))) return false
      } else if (hideOtherDepts) {
        if (userDeptKey) {
          const itemDeptKey = normalizeDeptKey(a.department_name || '')
          if (itemDeptKey !== userDeptKey) return false
        }
      }
      if (activeViewRole?.userId && activeViewRole.stage === 'step_1_dept_manager' && activeViewRole.department) {
        const itemDept = String(a.department_name || '').trim().toLowerCase()
        const roleDept = String(activeViewRole.department || '').trim().toLowerCase()
        if (itemDept && roleDept && itemDept !== roleDept) return false
      }
      return true
    })
  }, [approvals, deptFilter, hideOtherDepts, viewAs, resolvedUserDept, dynamicViewRoles])

  const counts = useMemo(() => {
    const map = {
      step_1_dept_manager: 0,
      step_2_sm_assistant: 0,
      step_3_final_check: 0,
      client_approval: 0,
      returned: 0,
    }
    for (const a of deptScopedApprovals) {
      const st = a.current_stage || 'step_1_dept_manager'
      if (st === 'approved') continue
      if (st === 'rejected' || st === 'returned') {
        map.returned += 1
      } else if (map[st] !== undefined) {
        map[st] += 1
      }
    }
    return map
  }, [deptScopedApprovals])

  const filteredApprovals = useMemo(() => {
    return deptScopedApprovals.filter((a) => {
      const st = a.current_stage || 'step_1_dept_manager'
      if (st === 'approved' && stageFilter !== 'client_approval') return false
      if (stageFilter === 'returned') {
        if (st !== 'returned' && st !== 'rejected') return false
      } else if (stageFilter !== 'all' && st !== stageFilter) {
        return false
      }
      return true
    })
  }, [deptScopedApprovals, stageFilter])

  async function handleApprove(item) {
    setBusyId(item.id)
    try {
      const note = (noteDrafts[item.id] || '').trim()
      const res = await authFetch(`/api/approvals/${item.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comment: note || 'Approved & advanced' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Could not approve stage')
      }
      setNoteDrafts((prev) => ({ ...prev, [item.id]: '' }))
      await loadApprovals(true)
      window.dispatchEvent(new Event('ace-mywork-updated'))
      window.dispatchEvent(new Event('ace-donetoday-updated'))
      window.dispatchEvent(new Event('ace-approvals-updated'))
    } catch (err) {
      alert(err.message || 'Approve failed')
    } finally {
      setBusyId(null)
    }
  }

  async function handleReject(item) {
    const note = (noteDrafts[item.id] || '').trim()
    if (!note) {
      alert('Please enter a note explaining the required changes or rejection reason.')
      return
    }
    setBusyId(item.id)
    try {
      const res = await authFetch(`/api/approvals/${item.id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comment: note }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Could not reject stage')
      }
      setNoteDrafts((prev) => ({ ...prev, [item.id]: '' }))
      await loadApprovals(true)
      window.dispatchEvent(new Event('ace-mywork-updated'))
      window.dispatchEvent(new Event('ace-approvals-updated'))
    } catch (err) {
      alert(err.message || 'Reject failed')
    } finally {
      setBusyId(null)
    }
  }

  function buildBriefAttachments(item) {
    if (Array.isArray(item.attachments_json)) return item.attachments_json
    try {
      return item.attachments_json ? JSON.parse(item.attachments_json) : []
    } catch {
      return []
    }
  }

  function buildUploadedVersions(item) {
    if (Array.isArray(item.uploads) && item.uploads.length > 0) {
      return item.uploads.map((up, idx) => ({
        id: up.id,
        verNum: item.uploads.length - idx,
        isLatest: idx === 0,
        attachment: {
          url: up.drive_url,
          playUrl: up.drive_file_id
            ? `https://drive.google.com/uc?export=view&id=${up.drive_file_id}`
            : up.drive_url,
          driveFileId: up.drive_file_id,
          filename: up.file_name || 'Deliverable',
          originalName: up.file_name || 'Deliverable',
          size: up.file_size_bytes || 0,
          mimetype: 'link/drive',
        },
      }))
    }
    if (item.latest_drive_url) {
      return [
        {
          id: 'latest',
          verNum: 1,
          isLatest: true,
          attachment: {
            url: item.latest_drive_url,
            playUrl: item.latest_drive_file_id
              ? `https://drive.google.com/uc?export=view&id=${item.latest_drive_file_id}`
              : item.latest_drive_url,
            driveFileId: item.latest_drive_file_id,
            filename: item.latest_file_name || 'Deliverable',
            originalName: item.latest_file_name || 'Deliverable',
            size: item.latest_file_size || 0,
            mimetype: 'link/drive',
          },
        },
      ]
    }
    return []
  }

  const activeTotal =
    counts.step_1_dept_manager +
    counts.step_2_sm_assistant +
    counts.step_3_final_check +
    counts.client_approval +
    counts.returned

  return (
    <div className={`ca-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* Header */}
      <header className="ca-header">
        <div>
          <h1>Creative approvals</h1>
          <p className="ca-subtitle">
            Every creative passes three internal checks before it reaches the client
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`ca-smart-vis-btn ${hideOtherDepts ? 'is-hidden-mode' : 'is-all-mode'}`}
            onClick={() => setConfirmTargetMode(hideOtherDepts ? 'all' : 'hide')}
            title={
              hideOtherDepts
                ? 'Showing only your department. Click to switch to all departments.'
                : 'Showing all departments. Click to hide other departments.'
            }
          >
            <span className="ca-vis-icon">
              {hideOtherDepts ? <EyeOff size={14} /> : <Eye size={14} />}
            </span>
            <span className="ca-vis-text">
              {hideOtherDepts ? 'Other depts: Hidden' : 'Showing all depts'}
            </span>
            <span className="ca-vis-tag">{hideOtherDepts ? 'MY DEPT' : 'ALL'}</span>
          </button>

          <button
            type="button"
            className="ca-role-pill"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            onClick={() => {
              setRefreshing(true)
              loadApprovals(true)
            }}
            disabled={refreshing}
          >
            <RefreshCw size={13} className={refreshing ? 'spin-icon' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* 5 Core Department Pills */}
      <div className="ca-dept-pills">
        {CORE_DEPT_PILLS.map((dept) => {
          const count = approvals.filter(
            (a) => a.current_stage !== 'approved' && dept.match.test(String(a.department_name || ''))
          ).length
          const isActive = deptFilter === dept.key
          const role = String(currentUser?.role || '').toLowerCase()
          const isTop = role === 'superadmin' || role === 'founder'
          const isOwnDept =
            !resolvedUserDept ||
            /management|operations|super\s*admin|admin/i.test(resolvedUserDept) ||
            dept.match.test(resolvedUserDept)
          const isDisabled = hideOtherDepts && !isTop && !isOwnDept

          return (
            <button
              key={dept.key}
              type="button"
              disabled={isDisabled}
              className={`ca-dept-pill ${dept.tone} ${isActive ? 'is-active' : ''} ${isDisabled ? 'is-disabled' : ''}`}
              onClick={() => {
                if (!isDisabled) setDeptFilter((prev) => (prev === dept.key ? 'all' : dept.key))
              }}
              title={isDisabled ? 'Disabled while Other depts: Hidden is active' : `Filter ${dept.label}`}
            >
              <span>{dept.label}</span>
              <span className="ca-dept-count">{count}</span>
            </button>
          )
        })}
      </div>

      {/* Viewing as row */}
      <div className="ca-viewing-row">
        <span className="ca-viewing-label">Viewing as</span>
        {dynamicViewRoles.map((r) => (
          <button
            key={r.id}
            type="button"
            className={`ca-role-pill ${viewAs === r.id ? 'is-active' : ''}`}
            onClick={() => {
              setViewAs(r.id)
              setStageFilter(r.stage)
            }}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* 5-Step Pipeline Summary Box */}
      <section className="ca-pipeline-box">
        <div className="ca-step-grid">
          <button
            type="button"
            className="ca-step-card st-1"
            onClick={() => setStageFilter('step_1_dept_manager')}
          >
            <div className="ca-step-eyebrow">STEP 1</div>
            <div className="ca-step-title">Department manager</div>
            <div className="ca-step-desc">{getStageSummaryDesc('step_1_dept_manager', 'Not assigned')}</div>
            <div className="ca-step-count">{counts.step_1_dept_manager}</div>
          </button>

          <button
            type="button"
            className="ca-step-card st-2"
            onClick={() => setStageFilter('step_2_sm_assistant')}
          >
            <div className="ca-step-eyebrow">STEP 2</div>
            <div className="ca-step-title">Level 2 Check</div>
            <div className="ca-step-desc">{getStageSummaryDesc('step_2_sm_assistant', 'Not assigned')}</div>
            <div className="ca-step-count">{counts.step_2_sm_assistant}</div>
          </button>

          <button
            type="button"
            className="ca-step-card st-3"
            onClick={() => setStageFilter('step_3_final_check')}
          >
            <div className="ca-step-eyebrow">STEP 3</div>
            <div className="ca-step-title">Final check</div>
            <div className="ca-step-desc">{getStageSummaryDesc('step_3_final_check', 'Not assigned')}</div>
            <div className="ca-step-count">{counts.step_3_final_check}</div>
          </button>

          <button
            type="button"
            className="ca-step-card st-4"
            onClick={() => setStageFilter('client_approval')}
          >
            <div className="ca-step-eyebrow">CLIENT</div>
            <div className="ca-step-title">Client approval</div>
            <div className="ca-step-desc">{getStageSummaryDesc('client_approval', 'In the client portal + WhatsApp link')}</div>
            <div className="ca-step-count">{counts.client_approval}</div>
          </button>

          <button
            type="button"
            className="ca-step-card st-5"
            onClick={() => setStageFilter('returned')}
          >
            <div className="ca-step-eyebrow">RETURNED</div>
            <div className="ca-step-title">Changes or rejected</div>
            <div className="ca-step-desc">Back with the employee</div>
            <div className="ca-step-count">{counts.returned}</div>
          </button>
        </div>

        <div className="ca-rules-row">
          <span className="ca-rule-chip purple">
            Only{' '}
            {getStageSummaryDesc(
              'step_3_final_check',
              getStageSummaryDesc('client_approval', 'configured Final check / Client approvers')
            )}{' '}
            can send a creative to the client
          </span>
          <span className="ca-rule-chip red">
            {getStageSummaryDesc('client_approval', 'Configured Client approvers')} deal with client approvals · assigned reviewers can reject at their stage
          </span>
          <span className="ca-rule-chip gray">
            Changes or rejection → back to the employee, review restarts at step 1
          </span>
        </div>
      </section>

      {/* Filter Tabs */}
      <div className="ca-filter-row">
        {[
          { key: 'all', label: `All (${activeTotal})` },
          { key: 'step_1_dept_manager', label: `Manager review · ${counts.step_1_dept_manager}` },
          { key: 'step_2_sm_assistant', label: `Level 2 Check · ${counts.step_2_sm_assistant}` },
          { key: 'step_3_final_check', label: `Final check · ${counts.step_3_final_check}` },
          { key: 'client_approval', label: `With client · ${counts.client_approval}` },
          { key: 'returned', label: `Returned · ${counts.returned}` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`ca-filter-pill ${stageFilter === tab.key ? 'is-active' : ''}`}
            onClick={() => setStageFilter(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main 2-Column Workspace */}
      <div className="ca-workspace">
        <div className="ca-list">
          {loading ? (
            <div className="ca-card" style={{ justifyContent: 'center', padding: 36 }}>
              <span style={{ color: 'var(--muted)' }}>Loading creative approvals...</span>
            </div>
          ) : filteredApprovals.length === 0 ? (
            <div className="ca-card" style={{ justifyContent: 'center', padding: 36 }}>
              <span style={{ color: 'var(--muted)' }}>
                No creative deliverables in this stage right now. Employees can submit work from My work.
              </span>
            </div>
          ) : (
            filteredApprovals.map((item) => {
              const stMeta = getStageMeta(item.current_stage)
              const isVideo =
                String(item.task_type || '').toLowerCase().includes('video') ||
                String(item.department_name || '').toLowerCase().includes('video') ||
                String(item.latest_file_name || '').toLowerCase().endsWith('.mp4')
              const typeLabel = isVideo ? 'Video' : 'Graphics'
              const briefAtts = buildBriefAttachments(item)
              const uploadedVersions = buildUploadedVersions(item)
              const versionNum = Math.max(uploadedVersions.length, Number(item.rejection_count || 0) + 1)
              const isPreviewOpen = previewItem === item.id
              const primaryAtt =
                uploadedVersions[0]?.attachment ||
                briefAtts.find((a) => resolvePreviewMedia(a).kind !== 'none') ||
                briefAtts[0] ||
                null
              const previewMedia = resolvePreviewMedia(primaryAtt)

              const isReturned = item.current_stage === 'returned' || item.current_stage === 'rejected'

              return (
                <article
                  key={item.id}
                  className={`ca-card ${isReturned ? 'is-returned' : ''}`}
                >
                  <button
                    type="button"
                    className={`ca-thumb ${isVideo ? 'video' : 'graphics'} ${previewMedia.url ? 'has-media' : ''}`}
                    onClick={() => setPreviewItem(isPreviewOpen ? null : item.id)}
                    title="Click to play / view file"
                  >
                    {previewMedia.url && previewMedia.kind === 'video' && (
                      <video
                        src={`${previewMedia.url}#t=0.5`}
                        muted
                        playsInline
                        preload="metadata"
                        className="ca-thumb-media"
                      />
                    )}
                    {previewMedia.url && previewMedia.kind === 'image' && (
                      <img
                        src={previewMedia.url}
                        alt={item.task_title || 'Creative preview'}
                        className="ca-thumb-media"
                      />
                    )}
                    {!previewMedia.url ? (
                      <div className="ca-thumb-empty">
                        <div className="ca-thumb-empty-icon">
                          {isVideo ? <Film size={22} /> : <ImageIcon size={22} />}
                        </div>
                        <span className="ca-thumb-empty-title">
                          {isVideo ? '9:16 Reel' : 'Post / Asset'}
                        </span>
                        <span className="ca-thumb-empty-sub">No media yet</span>
                      </div>
                    ) : (
                      <span className="ca-thumb-label">
                        {previewMedia.kind === 'video' && <Play size={11} fill="currentColor" />}
                        {isVideo ? '9:16 reel' : 'Post / asset'}
                      </span>
                    )}
                  </button>

                  <div className="ca-card-body">
                    <div className="ca-card-top">
                      <div className="ca-card-meta">
                        <span className={`ca-type-badge ${isVideo ? 'video' : 'graphics'}`}>
                          {typeLabel}
                        </span>
                        <span>
                          {item.client_name || 'Internal'} · v{versionNum} · by{' '}
                          {item.assignee_name || 'Team'}
                        </span>
                      </div>
                      <span className={`ca-stage-badge ${stMeta.badgeCls}`}>{stMeta.label}</span>
                    </div>

                    <h3 className="ca-card-title">{item.task_title}</h3>

                    {/* 4-Stage Progress Bar */}
                    <div className="ca-progress-grid">
                      {[
                        { key: 'step_1_dept_manager', label: 'Manager' },
                        { key: 'step_2_sm_assistant', label: 'Level 2 Check' },
                        { key: 'step_3_final_check', label: 'Final check' },
                        { key: 'client_approval', label: 'Client' },
                      ].map((stageObj, idx) => {
                        let barCls = ''
                        let lblCls = ''
                        if (item.current_stage === 'returned' || item.current_stage === 'rejected') {
                          barCls = idx === 0 ? 'is-rejected' : ''
                        } else if (idx < stMeta.idx) {
                          barCls = 'is-done'
                        } else if (idx === stMeta.idx) {
                          barCls = 'is-active'
                          lblCls = 'is-active'
                        }
                        const names = getStageNamesForItem(item, stageObj.key)
                        return (
                          <div key={stageObj.key} className="ca-prog-step">
                            <div className={`ca-prog-bar ${barCls}`} />
                            <span className={`ca-prog-label ${lblCls}`}>
                              {stageObj.label}
                              {names.length > 0 ? ` (${names.join(', ')})` : ''}
                            </span>
                          </div>
                        )
                      })}
                    </div>

                    <div className="ca-file-line">
                      {item.latest_file_name || briefAtts.length > 0 ? (
                        <>
                          <span>File:</span>
                          <button
                            type="button"
                            className="ca-file-link"
                            onClick={() => setPreviewItem(isPreviewOpen ? null : item.id)}
                          >
                            {item.latest_file_name || 'View attached file'}
                          </button>
                          <span>
                            ·{' '}
                            {item.last_actor_name
                              ? `${item.last_action === 'approved' ? 'Approved' : 'Updated'} by ${
                                  item.last_actor_name
                                } · ${formatRelativeOrTime(item.last_stage_changed_at)}`
                              : `Uploaded ${formatRelativeOrTime(item.latest_uploaded_at || item.last_stage_changed_at)}`}
                          </span>
                        </>
                      ) : (
                        <span>
                          Response submitted by {item.last_actor_name || item.assignee_name || 'Team'} ·{' '}
                          {formatRelativeOrTime(item.last_stage_changed_at)}
                        </span>
                      )}
                    </div>

                    {(item.completion_remark || item.last_comment) && (
                      <div className="ca-update-note">
                        <strong>Update note:</strong> {item.completion_remark || item.last_comment}
                      </div>
                    )}

                    {(uploadedVersions.length > 0 || briefAtts.length > 0) && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                        {uploadedVersions.map((v) => (
                          <div
                            key={v.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              padding: '6px 8px',
                              borderRadius: 8,
                              background: v.isLatest ? '#f0fdf4' : 'var(--bg-subtle, #f8fafc)',
                              border: `1px solid ${v.isLatest ? '#bbf7d0' : 'var(--border, #e5e7eb)'}`,
                            }}
                          >
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 750,
                                padding: '2px 7px',
                                borderRadius: 5,
                                background: v.isLatest ? '#16a34a' : '#e2e8f0',
                                color: v.isLatest ? '#ffffff' : '#475569',
                                flexShrink: 0,
                              }}
                            >
                              {v.isLatest ? `NEW · v${v.verNum}` : `OLD · v${v.verNum}`}
                            </span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <TaskAttachmentsBar attachments={[v.attachment]} compact />
                            </div>
                          </div>
                        ))}

                        {briefAtts.length > 0 && item.include_brief_in_approval !== 0 && (
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              padding: '6px 8px',
                              borderRadius: 8,
                              background: 'var(--bg-subtle, #f8fafc)',
                              border: '1px solid var(--border, #e5e7eb)',
                            }}
                          >
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 750,
                                padding: '2px 7px',
                                borderRadius: 5,
                                background: '#e2e8f0',
                                color: '#475569',
                                flexShrink: 0,
                              }}
                            >
                              OLD / BRIEF
                            </span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <TaskAttachmentsBar attachments={briefAtts} compact />
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {item.current_stage === 'returned' || item.current_stage === 'rejected' ? (
                      <div style={{ fontSize: 12, fontWeight: 650, color: '#dc2626' }}>
                        Returned to {item.assignee_name || 'employee'} for changes · waiting for re-upload
                      </div>
                    ) : !canUserActOnItem(item) ? (
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: 'var(--muted)',
                          background: 'var(--bg-subtle, #f8fafc)',
                          border: '1px solid var(--border, #e5e7eb)',
                          borderRadius: 8,
                          padding: '7px 11px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <span>
                          Read-only · Approval access assigned to:{' '}
                          <strong style={{ color: 'var(--text)' }}>
                            {getStageNamesForItem(item, item.current_stage).join(', ') || 'Configured Admin / Manager'}
                          </strong>
                        </span>
                      </div>
                    ) : item.current_stage === 'client_approval' ? (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          flexWrap: 'wrap',
                        }}
                      >
                        <span style={{ fontSize: 12, fontWeight: 650, color: '#15803d' }}>
                          Waiting for the client&apos;s approval · reminder after 24 hours
                        </span>
                        <span
                          style={{
                            padding: '6px 13px',
                            borderRadius: 9,
                            background: '#dcfce7',
                            border: '1px solid #86efac',
                            color: '#15803d',
                            fontSize: 12.5,
                            fontWeight: 700,
                          }}
                        >
                          Sent to client
                        </span>
                      </div>
                    ) : (
                      <div className="ca-action-row">
                        <input
                          type="text"
                          className="ca-note-input"
                          value={noteDrafts[item.id] || ''}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="Note (required for changes or rejection)"
                        />
                        <button
                          type="button"
                          className="ca-btn-reject"
                          disabled={busyId === item.id}
                          onClick={() => handleReject(item)}
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          className="ca-btn-approve"
                          disabled={busyId === item.id}
                          onClick={() => handleApprove(item)}
                        >
                          {item.current_stage === 'step_3_final_check'
                            ? 'Send to client'
                            : 'Approve'}
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              )
            })
          )}
        </div>

        {/* Right Info Sidebar */}
        <aside className="ca-side-col">
          <div className="ca-who-card">
            <h3>Who can do what</h3>
            <p>
              <strong>Department manager ({getStageSummaryDesc('step_1_dept_manager', 'Not assigned')})</strong> — approve or request changes for their own team's work
            </p>
            <p>
              <strong>Level 2 Check ({getStageSummaryDesc('step_2_sm_assistant', 'Not assigned')})</strong> — second-level quality, brand &amp; deliverable review; approve or request changes
            </p>
            <p>
              <strong>Final check ({getStageSummaryDesc('step_3_final_check', 'Not assigned')})</strong> — final check; sends approved creatives to the client
            </p>
            <p>
              <strong>Client access ({getStageSummaryDesc('client_approval', 'Not assigned')})</strong> — sent to client portal; moves to Done when client approves
            </p>
          </div>

          <div className="ca-reminders-card">
            <h3>Reminders</h3>
            <p>
              Any stage pending for 2 hours → WhatsApp reminder to the reviewer. With the client for 24 hours → reminder to the client and {getStageSummaryDesc('step_3_final_check', 'Final check lead')}. 3 rejections on one creative → {superAdminNames} is notified.
            </p>
          </div>
        </aside>
      </div>

      {/* Smart Two-Way Confirmation Modal for Department Visibility Toggle */}
      {confirmTargetMode && (
        <div
          className="ca-confirm-overlay"
          onClick={() => setConfirmTargetMode(null)}
        >
          <div
            className="ca-confirm-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ca-confirm-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  className="ca-confirm-icon"
                  style={{
                    background: confirmTargetMode === 'all' ? '#eff6ff' : '#f3f4f6',
                    color: confirmTargetMode === 'all' ? '#2563eb' : '#111827',
                  }}
                >
                  {confirmTargetMode === 'all' ? <Eye size={18} /> : <EyeOff size={18} />}
                </div>
                <div>
                  <h3>
                    {confirmTargetMode === 'all'
                      ? 'Switch to All Departments?'
                      : 'Hide Other Departments?'}
                  </h3>
                  <p>
                    {confirmTargetMode === 'all'
                      ? 'MY DEPT → ALL DEPTS'
                      : 'ALL DEPTS → MY DEPT ONLY'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="ca-confirm-close"
                onClick={() => setConfirmTargetMode(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="ca-confirm-body">
              {confirmTargetMode === 'all' ? (
                <>
                  <div className="ca-confirm-point">
                    <ShieldCheck size={15} color="#2563eb" />
                    <span>
                      <strong>All 5 Departments Visible:</strong> Approvals from Ad run, Video, Graphics, Social media, and Website will be shown.
                    </span>
                  </div>
                  <div className="ca-confirm-point">
                    <ShieldCheck size={15} color="#16a34a" />
                    <span>
                      <strong>Read-Only Protection:</strong> Stages where you are not assigned in Settings stay strictly read-only.
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="ca-confirm-point">
                    <ShieldCheck size={15} color="#111827" />
                    <span>
                      <strong>Focused Department View:</strong> Only{' '}
                      <strong>{resolvedUserDept || 'your department'}</strong> approvals will be shown.
                    </span>
                  </div>
                  <div className="ca-confirm-point">
                    <ShieldCheck size={15} color="#dc2626" />
                    <span>
                      <strong>Other Departments Disabled:</strong> Other department pills and counts will be hidden &amp; disabled to keep your queue clean.
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="ca-confirm-actions">
              <button
                type="button"
                className="ca-role-pill"
                onClick={() => setConfirmTargetMode(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ca-btn-approve"
                style={{
                  background: confirmTargetMode === 'all' ? '#2563eb' : '#111827',
                }}
                onClick={() => {
                  if (confirmTargetMode === 'all') {
                    setHideOtherDepts(false)
                  } else {
                    setHideOtherDepts(true)
                    setDeptFilter('all')
                  }
                  setConfirmTargetMode(null)
                }}
              >
                {confirmTargetMode === 'all' ? 'Confirm · Show All Depts' : 'Confirm · Hide Other Depts'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
