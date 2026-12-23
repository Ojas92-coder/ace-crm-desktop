import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Upload, Download } from 'lucide-react'
import { authFetch } from '../utils/api'
import TaskAttachmentsBar from '../components/TaskAttachmentsBar'
import './content-calendar-sheet.css'

const FORMAT_OPTIONS = ['Reel', 'Post', 'Carousel', 'UGC', 'Story']

const CORE_DEPT_VIEWS = [
  { key: 'ad_run', label: 'Ad run', match: /ad[\s_-]*run|paid[\s_-]*media/i, tone: 'tone-orange' },
  { key: 'video', label: 'Video', match: /video/i, tone: 'tone-purple' },
  { key: 'graphics', label: 'Graphics', match: /graphic/i, tone: 'tone-pink' },
  { key: 'social_media', label: 'Social media', match: /social/i, tone: 'tone-blue' },
  { key: 'website', label: 'Website', match: /web|it[\s_&-]*tech|tech/i, tone: 'tone-green' },
]

function getDeptKeyForItem(item) {
  const team = String(item?.team_name || '')
  const fmt = String(item?.format_label || '')
  const ctype = String(item?.content_type || '')
  for (const d of CORE_DEPT_VIEWS) {
    if (d.match.test(team)) return d.key
  }
  if (ctype === 'video' || /reel|ugc|video/i.test(fmt)) return 'video'
  if (['graphics', 'carousel', 'story'].includes(ctype) || /post|carousel/i.test(fmt)) return 'graphics'
  return 'other'
}

function getTeamToneClass(item) {
  const key = getDeptKeyForItem(item)
  if (key === 'ad_run') return 'ad_run'
  if (key === 'video') return 'video'
  if (key === 'graphics') return 'graphics'
  if (key === 'social_media') return 'social_media'
  if (key === 'website') return 'website'
  return 'video'
}

function getMonthSheets() {
  const now = new Date()
  const sheets = []
  for (let i = 0; i < 3; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const label = d.toLocaleString('en-US', { month: 'short', year: 'numeric' })
    const longLabel = d.toLocaleString('en-US', { month: 'long', year: 'numeric' })
    sheets.push({ key, label, longLabel })
  }
  sheets.push({ key: 'ideas', label: 'Ideas bank', longLabel: 'Ideas bank' })
  return sheets
}

function formatDayShort(val) {
  if (!val) return '—'
  const d = new Date(val)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' })
}

function extractDomain(url = '') {
  try {
    const u = new URL(url.startsWith('http') ? url : `https://${url}`)
    return u.hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

function isMediaOrDriveRef(url = '', att = null) {
  if (att && (att.driveFileId || att.mimetype === 'link/drive')) return true
  const s = String(url || '').toLowerCase()
  return (
    s.includes('drive.google.com') ||
    s.includes('/api/drive/') ||
    /\.(mp4|mov|webm|mkv|avi|m4v|png|jpe?g|gif|webp|svg|pdf)(\?|$)/i.test(s)
  )
}

function isDoneStatus(item) {
  const st = String(item?.status || '').toLowerCase()
  const col = String(item?.linked_task_column || '').toLowerCase()
  return st === 'approved' || st === 'published' || col === 'done'
}

function isVideoItem(item) {
  return (
    String(item?.team_name || '').toLowerCase() === 'video' ||
    String(item?.content_type || '').toLowerCase() === 'video' ||
    /reel|ugc|video/i.test(String(item?.format_label || ''))
  )
}

export default function Campaigns({ collapsed }) {
  const sheets = useMemo(() => getMonthSheets(), [])
  const [clients, setClients] = useState([])
  const [teamUsers, setTeamUsers] = useState([])
  const [selectedClientId, setSelectedClientId] = useState('all')
  const [activeMonthKey, setActiveMonthKey] = useState(sheets[0].key)
  const [viewMode, setViewMode] = useState('full') // 'full' | 'ad_run' | 'video' | 'graphics' | 'social_media' | 'website'
  const [items, setItems] = useState([])
  const [allDeptItems, setAllDeptItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [syncState, setSyncState] = useState('Google Sheet · synced')
  const [editingCell, setEditingCell] = useState(null) // { id, field }
  const [editValue, setEditValue] = useState('')
  const [addingRow, setAddingRow] = useState(false)
  const [newRow, setNewRow] = useState({
    shootOrPostDate: new Date().toISOString().slice(0, 10),
    formatLabel: 'Reel',
    title: '',
    captionNotes: '',
    referenceUrl: '',
    teamName: 'Video',
    assigneeId: '',
  })

  const importInputRef = useRef(null)

  useEffect(() => {
    async function initMeta() {
      try {
        const [clRes, usrRes] = await Promise.all([
          authFetch('/api/clients'),
          authFetch('/api/users'),
        ])
        if (clRes.ok) {
          const clData = await clRes.json()
          const list = Array.isArray(clData) ? clData : clData?.clients || []
          setClients(list)
        }
        if (usrRes.ok) {
          const uData = await usrRes.json()
          const uList = Array.isArray(uData) ? uData : uData?.users || []
          setTeamUsers(uList.filter((u) => String(u.role || '').toLowerCase() !== 'client'))
        }
      } catch (err) {
        console.error('ContentCalendar init error:', err)
      }
    }
    initMeta()
  }, [])

  async function loadSheet(silent = false) {
    if (!selectedClientId) return
    if (!silent) setLoading(true)
    try {
      const [viewRes, fullRes] = await Promise.all([
        authFetch(
          `/api/content-calendar?clientId=${encodeURIComponent(selectedClientId)}&monthKey=${encodeURIComponent(
            activeMonthKey
          )}&view=${encodeURIComponent(viewMode)}`
        ),
        viewMode === 'full'
          ? Promise.resolve(null)
          : authFetch(
              `/api/content-calendar?clientId=${encodeURIComponent(selectedClientId)}&monthKey=${encodeURIComponent(
                activeMonthKey
              )}&view=full`
            ),
      ])
      if (!viewRes.ok) throw new Error('Failed to load sheet')
      const data = await viewRes.json()
      const viewList = Array.isArray(data?.items) ? data.items : []
      setItems(viewList)
      if (viewMode === 'full') {
        setAllDeptItems(viewList)
      } else if (fullRes && fullRes.ok) {
        const fData = await fullRes.json()
        setAllDeptItems(Array.isArray(fData?.items) ? fData.items : [])
      }
    } catch (err) {
      console.error('Load content calendar error:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadSheet()
  }, [selectedClientId, activeMonthKey, viewMode])

  const stats = useMemo(() => {
    const source = allDeptItems.length > 0 || viewMode === 'full' ? allDeptItems : items
    const total = source.length
    const done = source.filter(isDoneStatus).length
    const byDept = {}
    for (const d of CORE_DEPT_VIEWS) {
      const deptList = source.filter((it) => getDeptKeyForItem(it) === d.key)
      byDept[d.key] = {
        done: deptList.filter(isDoneStatus).length,
        total: deptList.length,
      }
    }
    return {
      total,
      done,
      pct: total > 0 ? Math.round((done / total) * 100) : 0,
      byDept,
    }
  }, [allDeptItems, items, viewMode])

  async function patchRow(item, patch) {
    setSyncState('Syncing...')
    try {
      let res
      if (item.source === 'task' && item.task_id) {
        const taskBody = {}
        if (patch.title !== undefined) taskBody.title = patch.title
        if (patch.captionNotes !== undefined) taskBody.description = patch.captionNotes
        if (patch.shootOrPostDate !== undefined) taskBody.dueDate = patch.shootOrPostDate
        if (patch.assigneeId !== undefined) taskBody.assigneeId = patch.assigneeId
        if (patch.status !== undefined) {
          taskBody.status = patch.status === 'approved' ? 'completed' : 'new'
          taskBody.boardColumn = patch.status === 'approved' ? 'done' : 'todo'
        }
        res = await authFetch(`/api/tasks/${item.task_id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(taskBody),
        })
      } else {
        res = await authFetch(`/api/content-calendar/${item.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        })
      }
      if (!res.ok) throw new Error('Update failed')
      setSyncState('Google Sheet · synced')
      await loadSheet(true)
    } catch (err) {
      setSyncState('Sync error')
      alert(err.message || 'Could not update row')
    }
  }

  async function handleToggleStatus(item) {
    const currentlyDone = isDoneStatus(item)
    if (!currentlyDone) {
      const output = window.prompt('Optional output / Drive link for this item (or leave blank):', item.output_link || '')
      if (output === null) return
      await patchRow(item, { status: 'approved', outputLink: output.trim() || item.output_link || null })
    } else {
      await patchRow(item, { status: 'planned' })
    }
  }

  async function handleSaveInline(item, field, value) {
    setEditingCell(null)
    const trimmed = String(value ?? '').trim()
    if (field === 'title' && !trimmed) return
    const patch = {}
    if (field === 'title') patch.title = trimmed
    else if (field === 'caption_notes') patch.captionNotes = trimmed
    else if (field === 'shoot_or_post_date') patch.shootOrPostDate = trimmed || null
    else if (field === 'format_label') {
      patch.formatLabel = trimmed
      const isVid = /reel|ugc|video/i.test(trimmed)
      patch.contentType = isVid ? 'video' : /carousel/i.test(trimmed) ? 'carousel' : 'graphics'
      patch.teamName = isVid ? 'Video' : 'Graphics'
    } else if (field === 'reference_url') {
      patch.referenceUrl = trimmed || null
      patch.referenceLabel = trimmed ? item.reference_label || 'Reference' : null
    } else if (field === 'assignee_id') {
      patch.assigneeId = trimmed ? Number(trimmed) : null
    }
    await patchRow(item, patch)
  }

  async function handleAddRow(e) {
    e.preventDefault()
    const targetClientId =
      selectedClientId && selectedClientId !== 'all'
        ? Number(selectedClientId)
        : Number(clients[0]?.id || clients[0]?._id || 0)
    if (!targetClientId || !newRow.title.trim()) return
    setSyncState('Syncing...')
    try {
      const isVid = /reel|ugc|video/i.test(newRow.formatLabel) || newRow.teamName === 'Video'
      const res = await authFetch('/api/content-calendar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: targetClientId,
          monthKey: activeMonthKey,
          shootOrPostDate: newRow.shootOrPostDate || null,
          title: newRow.title.trim(),
          contentType: isVid ? 'video' : /carousel/i.test(newRow.formatLabel) ? 'carousel' : 'graphics',
          formatLabel: newRow.formatLabel,
          captionNotes: newRow.captionNotes.trim() || null,
          referenceUrl: newRow.referenceUrl.trim() || null,
          referenceLabel: newRow.referenceUrl.trim() ? 'Reference' : null,
          teamName: newRow.teamName,
          assigneeId: newRow.assigneeId ? Number(newRow.assigneeId) : null,
          status: 'planned',
        }),
      })
      if (!res.ok) throw new Error('Failed to add row')
      setNewRow({
        shootOrPostDate: new Date().toISOString().slice(0, 10),
        formatLabel: 'Reel',
        title: '',
        captionNotes: '',
        referenceUrl: '',
        teamName: 'Video',
        assigneeId: '',
      })
      setAddingRow(false)
      setSyncState('Google Sheet · synced')
      await loadSheet(true)
    } catch (err) {
      setSyncState('Sync error')
      alert(err.message || 'Failed to add row')
    }
  }

  async function handleExportXlsx() {
    if (!selectedClientId) return
    try {
      const res = await authFetch(
        `/api/content-calendar/export?clientId=${encodeURIComponent(selectedClientId)}&monthKey=${encodeURIComponent(
          activeMonthKey
        )}`
      )
      if (!res.ok) throw new Error('Export failed')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `content-calendar-${activeMonthKey}.xlsx`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      alert(err.message || 'Export failed')
    }
  }

  async function handleImportXlsx(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !selectedClientId) return
    setSyncState('Importing...')
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('clientId', selectedClientId)
      fd.append('monthKey', activeMonthKey)
      const res = await authFetch('/api/content-calendar/import', {
        method: 'POST',
        body: fd,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || 'Import failed')
      setSyncState('Google Sheet · synced')
      await loadSheet(true)
    } catch (err) {
      setSyncState('Sync error')
      alert(err.message || 'Import failed')
    }
  }

  const activeSheetObj = sheets.find((s) => s.key === activeMonthKey) || sheets[0]

  return (
    <div className={`cc-sheet-page ${collapsed ? 'collapsed-main' : ''}`}>
      <header className="cc-header">
        <h1>Content calendar</h1>
        <p className="cc-subtitle">
          Planned by the Social media team · produced by the Video and Graphics teams · works like an Excel sheet
        </p>

        <span className="cc-controls-label">Client</span>
        <div className="cc-controls-row">
          <select
            className="cc-client-select"
            value={selectedClientId}
            onChange={(e) => setSelectedClientId(e.target.value)}
          >
            <option value="all">All Clients</option>
            {clients.map((c) => (
              <option key={c.id || c._id} value={c.id || c._id}>
                {c.name}
              </option>
            ))}
          </select>

          <input
            ref={importInputRef}
            type="file"
            accept=".xlsx"
            style={{ display: 'none' }}
            onChange={handleImportXlsx}
          />
          <button
            type="button"
            className="cc-btn-outline"
            onClick={() => importInputRef.current?.click()}
          >
            <Upload size={13} />
            <span>Import .xlsx</span>
          </button>

          <button type="button" className="cc-btn-outline" onClick={handleExportXlsx}>
            <Download size={13} />
            <span>Export .xlsx</span>
          </button>

          <span className="cc-sync-pill">{syncState}</span>
        </div>
      </header>

      {/* Progress + All 5 Team Summary Cards */}
      <section className="cc-stats-grid">
        <div className="cc-progress-card">
          <div className="cc-progress-top">
            <span>{activeSheetObj.longLabel} progress</span>
            <span>
              {stats.done} of {stats.total} done
            </span>
          </div>
          <div className="cc-progress-track">
            <div className="cc-progress-fill" style={{ width: `${stats.pct}%` }} />
          </div>
        </div>

        <div className="cc-team-cards-row">
          {CORE_DEPT_VIEWS.map((dept) => {
            const dStat = stats.byDept[dept.key] || { done: 0, total: 0 }
            const isSelected = viewMode === dept.key
            return (
              <button
                key={dept.key}
                type="button"
                className={`cc-team-card ${dept.key} ${isSelected ? 'is-selected' : ''}`}
                onClick={() => setViewMode((prev) => (prev === dept.key ? 'full' : dept.key))}
              >
                <div className="cc-team-card-label">{dept.label}</div>
                <div className="cc-team-card-val">
                  {dStat.done}/{dStat.total}
                </div>
                <div className="cc-team-card-sub">done</div>
              </button>
            )
          })}
        </div>
      </section>

      {/* Department & View Switcher */}
      <div className="cc-view-bar">
        <div className="cc-view-pills">
          <button
            type="button"
            className={`cc-view-pill ${viewMode === 'full' ? 'is-active' : ''}`}
            onClick={() => setViewMode('full')}
          >
            Full sheet ({allDeptItems.length})
          </button>
          {CORE_DEPT_VIEWS.map((dept) => {
            const count = allDeptItems.filter((it) => getDeptKeyForItem(it) === dept.key).length
            return (
              <button
                key={dept.key}
                type="button"
                className={`cc-dept-pill ${dept.tone} ${viewMode === dept.key ? 'is-active' : ''}`}
                onClick={() => setViewMode((prev) => (prev === dept.key ? 'full' : dept.key))}
              >
                <span>{dept.label}</span>
                <span className="cc-dept-count">{count}</span>
              </button>
            )
          })}
        </div>
        <span className="cc-view-hint">
          Video and Graphics teams mark items Done and add the output link · Social media team edits the plan
        </span>
      </div>

      {/* Excel Spreadsheet Table */}
      <div className="cc-sheet-box">
        <div className="cc-fx-bar">
          <span className="cc-fx-badge">fx</span>
          <span>
            Status updates sync to the department boards and the client&apos;s deliverables count (click any cell to edit)
          </span>
        </div>

        <div className="cc-table-wrap">
          <table className="cc-excel-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Date</th>
                <th>Format</th>
                <th>Topic &amp; hook</th>
                <th>Script / caption brief</th>
                <th>Reference</th>
                <th>Team</th>
                <th>Assignee</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: 32, color: 'var(--muted)' }}>
                    Loading sheet...
                  </td>
                </tr>
              ) : items.length === 0 && !addingRow ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: 32, color: 'var(--muted)' }}>
                    No rows in {activeSheetObj.label} yet. Click <strong>+ Add row</strong> below or{' '}
                    <strong>Import .xlsx</strong>.
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => {
                  const done = isDoneStatus(item)
                  const isVid = isVideoItem(item)
                  const formatLbl =
                    item.format_label || (item.content_type === 'carousel' ? 'Carousel' : isVid ? 'Reel' : 'Post')
                  const isEditing = (f) => editingCell?.id === item.id && editingCell?.field === f

                  return (
                    <tr key={item.id}>
                      <td className="cc-cell-idx">{idx + 1}</td>

                      {/* Date */}
                      <td
                        className="cc-cell-editable"
                        style={{ whiteSpace: 'nowrap' }}
                        onClick={() => {
                          setEditingCell({ id: item.id, field: 'shoot_or_post_date' })
                          setEditValue(
                            item.shoot_or_post_date ? String(item.shoot_or_post_date).slice(0, 10) : ''
                          )
                        }}
                      >
                        {isEditing('shoot_or_post_date') ? (
                          <input
                            type="date"
                            autoFocus
                            className="cc-inline-input"
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onBlur={() => handleSaveInline(item, 'shoot_or_post_date', editValue)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveInline(item, 'shoot_or_post_date', editValue)
                              if (e.key === 'Escape') setEditingCell(null)
                            }}
                          />
                        ) : (
                          formatDayShort(item.shoot_or_post_date)
                        )}
                      </td>

                      {/* Format */}
                      <td
                        className="cc-cell-editable"
                        onClick={() => {
                          setEditingCell({ id: item.id, field: 'format_label' })
                          setEditValue(formatLbl)
                        }}
                      >
                        {isEditing('format_label') ? (
                          <select
                            autoFocus
                            className="cc-inline-select"
                            value={editValue}
                            onChange={(e) => handleSaveInline(item, 'format_label', e.target.value)}
                            onBlur={() => setEditingCell(null)}
                          >
                            {FORMAT_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div>
                            <span className="cc-format-badge">{formatLbl}</span>
                            {selectedClientId === 'all' && item.client_name && (
                              <div style={{ fontSize: 10.5, color: 'var(--muted)', marginTop: 3, fontWeight: 600 }}>
                                {item.client_name}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Topic & hook */}
                      <td
                        className="cc-cell-editable"
                        style={{ fontWeight: 650, minWidth: 190 }}
                        onClick={() => {
                          setEditingCell({ id: item.id, field: 'title' })
                          setEditValue(item.title || '')
                        }}
                      >
                        {isEditing('title') ? (
                          <input
                            type="text"
                            autoFocus
                            className="cc-inline-input"
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onBlur={() => handleSaveInline(item, 'title', editValue)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveInline(item, 'title', editValue)
                              if (e.key === 'Escape') setEditingCell(null)
                            }}
                          />
                        ) : (
                          item.title
                        )}
                      </td>

                      {/* Script / caption brief */}
                      <td
                        className="cc-cell-editable"
                        style={{ minWidth: 230, color: 'var(--text-dim)' }}
                        onClick={() => {
                          setEditingCell({ id: item.id, field: 'caption_notes' })
                          setEditValue(item.caption_notes || '')
                        }}
                      >
                        {isEditing('caption_notes') ? (
                          <input
                            type="text"
                            autoFocus
                            className="cc-inline-input"
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onBlur={() => handleSaveInline(item, 'caption_notes', editValue)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveInline(item, 'caption_notes', editValue)
                              if (e.key === 'Escape') setEditingCell(null)
                            }}
                          />
                        ) : (
                          item.caption_notes || <span style={{ opacity: 0.45 }}>Add brief...</span>
                        )}
                      </td>

                      {/* Reference */}
                      <td
                        className="cc-cell-editable"
                        style={{ minWidth: 180 }}
                        onClick={() => {
                          if (!isMediaOrDriveRef(item.reference_url, item.reference_attachment)) {
                            setEditingCell({ id: item.id, field: 'reference_url' })
                            setEditValue(item.reference_url || '')
                          }
                        }}
                      >
                        {isEditing('reference_url') ? (
                          <input
                            type="url"
                            autoFocus
                            className="cc-inline-input"
                            placeholder="https://..."
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onBlur={() => handleSaveInline(item, 'reference_url', editValue)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveInline(item, 'reference_url', editValue)
                              if (e.key === 'Escape') setEditingCell(null)
                            }}
                          />
                        ) : item.reference_attachment || isMediaOrDriveRef(item.reference_url, item.reference_attachment) ? (
                          <div onClick={(e) => e.stopPropagation()}>
                            <TaskAttachmentsBar
                              attachments={[
                                item.reference_attachment || {
                                  url: item.reference_url,
                                  filename: item.reference_label || 'Media file',
                                  originalName: item.reference_label || 'Media file',
                                },
                              ]}
                              compact
                            />
                          </div>
                        ) : item.reference_url ? (
                          <div onClick={(e) => e.stopPropagation()}>
                            <a
                              href={item.reference_url}
                              target="_blank"
                              rel="noreferrer"
                              className="cc-ref-link"
                            >
                              {item.reference_label || 'Website link'}
                            </a>
                            <span className="cc-ref-domain">{extractDomain(item.reference_url)}</span>
                          </div>
                        ) : (
                          <span style={{ opacity: 0.45, fontSize: 11.5 }}>+ Add link</span>
                        )}
                      </td>

                      {/* Team */}
                      <td>
                        <span className={`cc-team-pill ${getTeamToneClass(item)}`}>
                          {item.team_name || (isVid ? 'Video' : 'Graphics')}
                        </span>
                      </td>

                      {/* Assignee */}
                      <td
                        className="cc-cell-editable"
                        style={{ minWidth: 115 }}
                        onClick={() => {
                          setEditingCell({ id: item.id, field: 'assignee_id' })
                          setEditValue(item.effective_assignee_id ? String(item.effective_assignee_id) : '')
                        }}
                      >
                        {isEditing('assignee_id') ? (
                          <select
                            autoFocus
                            className="cc-inline-select"
                            value={editValue}
                            onChange={(e) => handleSaveInline(item, 'assignee_id', e.target.value)}
                            onBlur={() => setEditingCell(null)}
                          >
                            <option value="">Unassigned</option>
                            {teamUsers.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.full_name || u.name || u.username}
                              </option>
                            ))}
                          </select>
                        ) : (
                          item.assignee_name || <span style={{ opacity: 0.45 }}>Assign...</span>
                        )}
                      </td>

                      {/* Status */}
                      <td>
                        {(() => {
                          const col = String(item.board_column || item.linked_task_column || '').toLowerCase()
                          let statusLabel = done ? 'Done' : 'Not done'
                          let extraCls = done ? 'is-done' : ''
                          if (!done && col === 'in_review') {
                            statusLabel = 'In review'
                            extraCls = 'is-review'
                          } else if (!done && col === 'changes_needed') {
                            statusLabel = 'Changes'
                            extraCls = 'is-changes'
                          } else if (!done && col === 'in_progress') {
                            statusLabel = 'In progress'
                            extraCls = 'is-progress'
                          }
                          return (
                            <button
                              type="button"
                              className={`cc-status-btn ${extraCls}`}
                              onClick={() => handleToggleStatus(item)}
                            >
                              {statusLabel}
                            </button>
                          )
                        })()}
                      </td>
                    </tr>
                  )
                })
              )}

              {/* Inline Add Row */}
              {addingRow && (
                <tr style={{ background: '#f8fafc' }}>
                  <td className="cc-cell-idx">+</td>
                  <td>
                    <input
                      type="date"
                      className="cc-inline-input"
                      value={newRow.shootOrPostDate}
                      onChange={(e) => setNewRow((p) => ({ ...p, shootOrPostDate: e.target.value }))}
                    />
                  </td>
                  <td>
                    <select
                      className="cc-inline-select"
                      value={newRow.formatLabel}
                      onChange={(e) => {
                        const fmt = e.target.value
                        setNewRow((p) => ({
                          ...p,
                          formatLabel: fmt,
                          teamName: /reel|ugc|video/i.test(fmt) ? 'Video' : 'Graphics',
                        }))
                      }}
                    >
                      {FORMAT_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input
                      type="text"
                      className="cc-inline-input"
                      placeholder="Topic & hook..."
                      value={newRow.title}
                      onChange={(e) => setNewRow((p) => ({ ...p, title: e.target.value }))}
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      className="cc-inline-input"
                      placeholder="Script / caption brief..."
                      value={newRow.captionNotes}
                      onChange={(e) => setNewRow((p) => ({ ...p, captionNotes: e.target.value }))}
                    />
                  </td>
                  <td>
                    <input
                      type="url"
                      className="cc-inline-input"
                      placeholder="https://..."
                      value={newRow.referenceUrl}
                      onChange={(e) => setNewRow((p) => ({ ...p, referenceUrl: e.target.value }))}
                    />
                  </td>
                  <td>
                    <span className={`cc-team-pill ${newRow.teamName === 'Video' ? 'video' : 'graphics'}`}>
                      {newRow.teamName}
                    </span>
                  </td>
                  <td>
                    <select
                      className="cc-inline-select"
                      value={newRow.assigneeId}
                      onChange={(e) => setNewRow((p) => ({ ...p, assigneeId: e.target.value }))}
                    >
                      <option value="">Assign...</option>
                      {teamUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.full_name || u.name || u.username}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button
                      type="button"
                      className="cc-status-btn is-done"
                      onClick={handleAddRow}
                      style={{ marginRight: 4 }}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      className="cc-status-btn"
                      onClick={() => setAddingRow(false)}
                    >
                      ×
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Bottom Excel Sheet Tabs */}
        <div className="cc-sheet-tabs">
          {sheets.map((s) => (
            <button
              key={s.key}
              type="button"
              className={`cc-sheet-tab ${activeMonthKey === s.key ? 'is-active' : ''}`}
              onClick={() => setActiveMonthKey(s.key)}
            >
              {s.label}
            </button>
          ))}
          <button
            type="button"
            className="cc-add-row-btn"
            onClick={() => setAddingRow(true)}
            title="Add new row to this sheet"
          >
            <Plus size={14} />
            <span>Add row</span>
          </button>
        </div>
      </div>
    </div>
  )
}
