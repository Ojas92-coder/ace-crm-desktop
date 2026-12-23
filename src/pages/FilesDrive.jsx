import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Folder, Lock, RefreshCw, FolderPlus } from 'lucide-react'
import { authFetch } from '../utils/api'
import { uploadFileToCrmDrive } from '../utils/driveUpload'
import TaskAttachmentsBar from '../components/TaskAttachmentsBar'
import './files-drive.css'

const STAGE_FOLDERS = [
  { key: 'raw_footage', label: 'Raw footage', access: 'Video team, managers and founder' },
  { key: 'in_review', label: 'In review', access: 'Client team, managers and founder' },
  { key: 'finals', label: 'Finals', access: 'Client portal and team' },
  { key: 'documents', label: 'Documents', access: 'Managers and founder' },
]

function normalizeStage(stage) {
  const s = String(stage || 'in_review').toLowerCase().trim()
  if (['raw', 'raw_footage', 'raw footage', 'footage'].includes(s)) return 'raw_footage'
  if (['final', 'finals', 'approved', 'done', 'published'].includes(s)) return 'finals'
  if (['doc', 'docs', 'document', 'documents', 'report', 'proposal'].includes(s)) return 'documents'
  return 'in_review'
}

function getExtInfo(filename) {
  const parts = String(filename || '').split('.')
  const raw = parts.length > 1 ? parts.pop().toUpperCase().slice(0, 3) : 'FILE'
  if (['MP4', 'MOV', 'AVI', 'MKV', 'WEBM'].includes(raw)) return { ext: raw, extClass: 'mp4' }
  if (['PNG', 'JPG', 'JPEG', 'WEBP', 'SVG'].includes(raw)) return { ext: raw, extClass: 'png' }
  if (raw === 'PDF') return { ext: 'PDF', extClass: 'pdf' }
  if (['DOC', 'DOCX', 'XLS', 'XLSX', 'CSV'].includes(raw)) return { ext: raw.slice(0, 3), extClass: 'doc' }
  return { ext: raw, extClass: 'file' }
}

function formatModified(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startOfDate = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const diffDays = Math.round((startOfToday - startOfDate) / 86400000)
  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
}

function formatMonthLabel(monthKey) {
  if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return monthKey || 'Current'
  const [y, m] = monthKey.split('-').map(Number)
  const d = new Date(y, m - 1, 1)
  return `${monthKey} ${d.toLocaleString('en-US', { month: 'long' })}`
}

function stageLabel(stage) {
  const norm = normalizeStage(stage)
  if (norm === 'raw_footage') return { text: 'Raw', tone: 'draft' }
  if (norm === 'finals') return { text: 'Approved', tone: 'approved' }
  if (norm === 'documents') return { text: 'Document', tone: 'draft' }
  return { text: 'In review', tone: 'review' }
}

function fileMonthKey(u) {
  if (u.month_key) return u.month_key
  const dt = u.created_at || u.updated_at
  if (dt) {
    const d = new Date(dt)
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 7)
  }
  return new Date().toISOString().slice(0, 7)
}

export default function FilesDrive({ collapsed }) {
  const fileInputRef = useRef(null)
  const [mode, setMode] = useState('virtual')
  const [uploads, setUploads] = useState([])
  const [folders, setFolders] = useState([])
  const [clients, setClients] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [toast, setToast] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  // Selection: { kind: 'all' | 'client' | 'month' | 'stage' | 'sales' | 'hr' | 'finance', clientId?, clientName?, monthKey?, stage? }
  const [selection, setSelection] = useState({ kind: 'all' })
  const [expandedClients, setExpandedClients] = useState({})

  async function loadDrive() {
    setLoading(true)
    setErrorMsg('')
    try {
      const [dRes, cRes] = await Promise.all([
        authFetch('/api/drive/files'),
        authFetch('/api/clients'),
      ])
      let loadedClients = []
      if (cRes.ok) {
        const cData = await cRes.json()
        loadedClients = Array.isArray(cData) ? cData : cData?.clients || []
        setClients(loadedClients)
      }
      if (dRes.ok) {
        const dData = await dRes.json()
        setMode(dData.mode || 'virtual')
        const loadedUploads = Array.isArray(dData.uploads) ? dData.uploads : []
        const loadedFolders = Array.isArray(dData.folders) ? dData.folders : []
        setUploads(loadedUploads)
        setFolders(loadedFolders)

        // Expand the first client that has folders/uploads (or the first real client) by default
        const firstWithData =
          loadedFolders[0]?.client_id ||
          loadedUploads.find(u => u.client_id)?.client_id ||
          loadedClients[0]?.id ||
          loadedClients[0]?._id
        if (firstWithData) {
          const cid = String(firstWithData)
          setExpandedClients(prev => (Object.keys(prev).length ? prev : { [cid]: true }))
          const firstMonth =
            loadedFolders.find(f => String(f.client_id) === cid)?.month_key ||
            fileMonthKey(loadedUploads.find(u => String(u.client_id) === cid) || {})
          const matchedClient = loadedClients.find(c => String(c.id || c._id) === cid)
          setSelection(prev =>
            prev.kind === 'all' && loadedClients.length > 0
              ? {
                  kind: 'stage',
                  clientId: cid,
                  clientName: matchedClient?.name || loadedFolders.find(f => String(f.client_id) === cid)?.client_name || `Client #${cid}`,
                  monthKey: firstMonth,
                  stage: 'in_review',
                }
              : prev
          )
        }
      } else {
        setErrorMsg(`Failed to load Google Drive files (HTTP ${dRes.status})`)
      }
    } catch (err) {
      setErrorMsg(err.message || 'Could not reach Google Drive API')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDrive()
  }, [])

  function showToast(msg) {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  // Build dynamic real client tree from /api/clients + /api/drive/files folders & uploads
  const clientTree = useMemo(() => {
    const map = new Map()
    const ensureClient = (id, name) => {
      const key = String(id)
      if (!map.has(key)) {
        map.set(key, { id: key, name: name || `Client #${key}`, months: new Set() })
      } else if (name && map.get(key).name.startsWith('Client #')) {
        map.get(key).name = name
      }
      return map.get(key)
    }

    clients.forEach(c => ensureClient(c.id || c._id, c.name))
    folders.forEach(f => {
      if (f.client_id) {
        const node = ensureClient(f.client_id, f.client_name)
        if (f.month_key) node.months.add(f.month_key)
      }
    })
    uploads.forEach(u => {
      if (u.client_id) {
        const node = ensureClient(u.client_id, u.client_name)
        node.months.add(fileMonthKey(u))
      }
    })

    const currentMonth = new Date().toISOString().slice(0, 7)
    return Array.from(map.values())
      .map(c => ({
        ...c,
        months: Array.from(c.months.size ? c.months : new Set([currentMonth])).sort().reverse(),
      }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [clients, folders, uploads])

  // Compute filtered real files for the active selection
  const visibleFiles = useMemo(() => {
    if (selection.kind === 'hr' || selection.kind === 'finance') return []
    if (selection.kind === 'sales') {
      return uploads.filter(u => !u.client_id || String(u.drive_stage || '').toLowerCase().includes('proposal'))
    }
    if (selection.kind === 'client') {
      return uploads.filter(u => String(u.client_id || '') === String(selection.clientId))
    }
    if (selection.kind === 'month') {
      return uploads.filter(
        u =>
          String(u.client_id || '') === String(selection.clientId) &&
          fileMonthKey(u) === selection.monthKey
      )
    }
    if (selection.kind === 'stage') {
      return uploads.filter(
        u =>
          String(u.client_id || '') === String(selection.clientId) &&
          fileMonthKey(u) === selection.monthKey &&
          normalizeStage(u.drive_stage) === selection.stage
      )
    }
    return uploads
  }, [uploads, selection])

  // Breadcrumb / header metadata
  const headerMeta = useMemo(() => {
    if (selection.kind === 'hr') return { path: 'Ace OS', title: 'HR', access: 'HR and founder access only', locked: true }
    if (selection.kind === 'finance') return { path: 'Ace OS', title: 'Finance', access: 'HR and founder access only', locked: true }
    if (selection.kind === 'sales') return { path: 'Ace OS', title: 'Sales · Proposals', access: 'Sales team and founder', locked: false }
    if (selection.kind === 'client') return { path: 'Ace OS / Clients', title: selection.clientName, access: 'Client team, managers and founder', locked: false }
    if (selection.kind === 'month') return { path: `Ace OS / Clients / ${selection.clientName}`, title: formatMonthLabel(selection.monthKey), access: 'Client team, managers and founder', locked: false }
    if (selection.kind === 'stage') {
      const meta = STAGE_FOLDERS.find(s => s.key === selection.stage) || STAGE_FOLDERS[1]
      return {
        path: `Ace OS / Clients / ${selection.clientName} / ${selection.monthKey}`,
        title: meta.label,
        access: meta.access,
        locked: false,
      }
    }
    return { path: 'Ace OS', title: 'Clients', access: 'Client team, managers and founder', locked: false }
  }, [selection])

  async function handleFileChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      if (selection.clientId) fd.append('clientId', selection.clientId)
      if (selection.monthKey) fd.append('monthKey', selection.monthKey)
      if (selection.stage) fd.append('stage', selection.stage)
      const res = await authFetch('/api/drive/upload', { method: 'POST', body: fd })
      const data = await res.json().catch(() => ({}))
      if (res.ok && (data.file || data.ok !== false)) {
        showToast(`Uploaded "${file.name}"`)
        await loadDrive()
      } else {
        alert(data.error || 'Upload failed')
      }
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  async function handleProvisionMonth() {
    const cid = selection.clientId
    if (!cid) {
      alert('Select a client folder first to provision monthly Drive folders.')
      return
    }
    const monthKey = selection.monthKey || new Date().toISOString().slice(0, 7)
    const res = await authFetch(`/api/drive/clients/${cid}/ensure-month`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ monthKey }),
    })
    if (res.ok) {
      showToast(`Month folders ready for ${selection.clientName} (${monthKey})`)
      await loadDrive()
    } else {
      alert('Could not provision month folders.')
    }
  }

  function isActiveItem(check) {
    return (
      selection.kind === check.kind &&
      String(selection.clientId || '') === String(check.clientId || '') &&
      String(selection.monthKey || '') === String(check.monthKey || '') &&
      String(selection.stage || '') === String(check.stage || '')
    )
  }

  return (
    <div className={`fd-page ${collapsed ? 'collapsed-main' : ''}`}>
      {toast && <div className="fd-toast">{toast}</div>}
      <input ref={fileInputRef} type="file" style={{ display: 'none' }} onChange={handleFileChange} disabled={uploading} />

      {/* Header */}
      <header className="fd-header">
        <div className="fd-header-left">
          <h1>Files · Google Drive</h1>
          <p>Every file in Ace OS is stored in Google Drive and organised by client, month and type automatically</p>
        </div>

        <div className="fd-header-right">
          <span
            className="fd-connected-pill"
            style={
              mode === 'google_drive'
                ? undefined
                : { background: '#fef6d8', color: '#92400e' }
            }
          >
            {mode === 'google_drive'
              ? 'Google Drive connected · Ace Marketing Solutions'
              : 'Virtual / local Drive mode'}
          </span>

          <button
            type="button"
            className="fd-upload-btn"
            style={{ background: '#ffffff', color: '#111827', border: '1px solid #dedcd5', padding: '8px 12px' }}
            onClick={loadDrive}
            title="Refresh Drive files"
          >
            <RefreshCw size={14} />
          </button>

          {selection.clientId && (
            <button
              type="button"
              className="fd-upload-btn"
              style={{ background: '#ffffff', color: '#111827', border: '1px solid #dedcd5', padding: '8px 12px', gap: 6 }}
              onClick={handleProvisionMonth}
              title="Ensure monthly folders in Drive"
            >
              <FolderPlus size={14} />
              <span>Ensure Month</span>
            </button>
          )}

          <button
            type="button"
            className="fd-upload-btn"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploading ? 'Uploading...' : 'Upload'}
          </button>
        </div>
      </header>

      {errorMsg && (
        <div style={{ background: '#feecec', border: '1px solid #f5c6c6', color: '#b91c1c', padding: '10px 14px', borderRadius: 10, marginBottom: 14, fontSize: 13 }}>
          {errorMsg}
        </div>
      )}

      {/* 3-Column Layout */}
      <div className="fd-layout">
        {/* Left: Real Dynamic Folder Tree */}
        <aside className="fd-tree-card">
          <div className="fd-tree-label">ACE OS DRIVE</div>
          <div className="fd-tree-list" role="tree" aria-label="Ace OS Drive folders">
            <button
              type="button"
              className={`fd-tree-item bold ${isActiveItem({ kind: 'all' }) ? 'active' : ''}`}
              onClick={() => setSelection({ kind: 'all' })}
            >
              <Folder size={15} strokeWidth={2} className="fd-folder-icon" />
              <span>Clients</span>
            </button>

            {clientTree.map(c => {
              const isExpanded = !!expandedClients[c.id]
              return (
                <React.Fragment key={c.id}>
                  <button
                    type="button"
                    className={`fd-tree-item indent-1 ${isActiveItem({ kind: 'client', clientId: c.id }) ? 'active' : ''}`}
                    onClick={() => {
                      setExpandedClients(prev => ({ ...prev, [c.id]: !prev[c.id] }))
                      setSelection({ kind: 'client', clientId: c.id, clientName: c.name })
                    }}
                  >
                    <Folder size={15} strokeWidth={2} className="fd-folder-icon" />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</span>
                  </button>

                  {isExpanded &&
                    c.months.map(monthKey => (
                      <React.Fragment key={`${c.id}-${monthKey}`}>
                        <button
                          type="button"
                          className={`fd-tree-item indent-2 ${isActiveItem({ kind: 'month', clientId: c.id, monthKey }) ? 'active' : ''}`}
                          onClick={() => setSelection({ kind: 'month', clientId: c.id, clientName: c.name, monthKey })}
                        >
                          <Folder size={14} strokeWidth={2} className="fd-folder-icon" />
                          <span>{formatMonthLabel(monthKey)}</span>
                        </button>

                        {STAGE_FOLDERS.map(stage => (
                          <button
                            key={`${c.id}-${monthKey}-${stage.key}`}
                            type="button"
                            className={`fd-tree-item indent-3 ${isActiveItem({ kind: 'stage', clientId: c.id, monthKey, stage: stage.key }) ? 'active' : ''}`}
                            onClick={() =>
                              setSelection({
                                kind: 'stage',
                                clientId: c.id,
                                clientName: c.name,
                                monthKey,
                                stage: stage.key,
                              })
                            }
                          >
                            <Folder size={14} strokeWidth={2} className="fd-folder-icon" />
                            <span>{stage.label}</span>
                          </button>
                        ))}
                      </React.Fragment>
                    ))}
                </React.Fragment>
              )
            })}

            <button
              type="button"
              className={`fd-tree-item ${isActiveItem({ kind: 'sales' }) ? 'active' : ''}`}
              onClick={() => setSelection({ kind: 'sales' })}
            >
              <Folder size={15} strokeWidth={2} className="fd-folder-icon" />
              <span>Sales · Proposals</span>
            </button>

            <button
              type="button"
              className={`fd-tree-item ${isActiveItem({ kind: 'hr' }) ? 'active' : ''}`}
              onClick={() => setSelection({ kind: 'hr' })}
            >
              <Folder size={15} strokeWidth={2} className="fd-folder-icon" />
              <span>HR</span>
              <Lock size={13} className="fd-lock-icon" />
            </button>

            <button
              type="button"
              className={`fd-tree-item ${isActiveItem({ kind: 'finance' }) ? 'active' : ''}`}
              onClick={() => setSelection({ kind: 'finance' })}
            >
              <Folder size={15} strokeWidth={2} className="fd-folder-icon" />
              <span>Finance</span>
              <Lock size={13} className="fd-lock-icon" />
            </button>
          </div>
        </aside>

        {/* Center: Real Files Table */}
        <section className="fd-main-card">
          <div className="fd-main-head">
            <div>
              <div className="fd-path">{headerMeta.path}</div>
              <h2>{headerMeta.title}</h2>
            </div>
            <div className="fd-access-note">{headerMeta.access}</div>
          </div>

          {loading ? (
            <div className="fd-empty">Loading real files from Google Drive...</div>
          ) : headerMeta.locked ? (
            <div className="fd-empty">
              <Lock size={26} color="#9ca3af" style={{ marginBottom: 8 }} />
              <div>This folder is locked — {headerMeta.access}.</div>
            </div>
          ) : visibleFiles.length > 0 ? (
            <div className="fd-table-wrap">
              <table className="fd-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Added by</th>
                    <th>Modified</th>
                    <th>Status</th>
                    <th>Open</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleFiles.map(u => {
                    const { ext, extClass } = getExtInfo(u.file_name)
                    const badge = stageLabel(u.drive_stage)
                    const mediaAtt = {
                      url: u.drive_url || (u.local_path ? `/uploads/${u.local_path.split(/[\\/]/).pop()}` : ''),
                      originalName: u.file_name,
                      filename: u.file_name,
                      size: u.file_size_bytes || 0,
                    }
                    return (
                      <tr key={u.id || u._id || u.file_name}>
                        <td>
                          <div className="fd-name-cell">
                            <span className={`fd-ext-badge ${extClass}`}>{ext}</span>
                            <div>
                              <div className="fd-file-title">{u.file_name}</div>
                              {u.task_title && (
                                <div style={{ fontSize: 11.5, color: '#6b7280' }}>{u.task_title}</div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>{u.uploaded_by_name || '—'}</td>
                        <td>{formatModified(u.updated_at || u.created_at)}</td>
                        <td>
                          <span className={`fd-status-pill ${badge.tone}`}>{badge.text}</span>
                        </td>
                        <td>
                          <TaskAttachmentsBar attachments={[mediaAtt]} compact />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="fd-empty">
              No files uploaded in <strong>{headerMeta.title}</strong> yet. Click <strong>Upload</strong> to add one.
            </div>
          )}
        </section>

        {/* Right: Info Panels */}
        <aside className="fd-side">
          <div className="fd-dark-card">
            <h3>How Drive is linked</h3>
            <div className="fd-link-list">
              <div><strong>My work uploads</strong> → saved to the client&apos;s month folder, under &quot;In review&quot;</div>
              <div><strong>Client approval</strong> → file moves to &quot;Finals&quot; automatically</div>
              <div><strong>Team chat attachments</strong> → shared as Drive links, never copies</div>
              <div><strong>Content calendar</strong> → a Google Sheet per client per month</div>
              <div><strong>Proposals &amp; reports</strong> → Sales and client Documents folders</div>
              <div><strong>HR and Finance</strong> → locked folders, HR and founder access only</div>
            </div>
          </div>

          <div className="fd-template-card">
            <h3>New client folder template</h3>
            <p>
              Created on onboarding: Brand kit · Raw footage · In review · Finals · Graphics · Documents · Ads creatives
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
