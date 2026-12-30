import React, { useEffect, useState } from 'react'
import { FolderOpen, Upload, RefreshCw, FolderPlus, FileText } from 'lucide-react'
import { authFetch } from '../utils/api'
import { uploadFileToCrmDrive } from '../utils/driveUpload'
import TaskAttachmentsBar from '../components/TaskAttachmentsBar'
import '../components/dashboard.css'

export default function FilesDrive({ collapsed }) {
  const [mode, setMode] = useState('virtual')
  const [uploads, setUploads] = useState([])
  const [folders, setFolders] = useState([])
  const [clients, setClients] = useState([])
  const [clientFilter, setClientFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [lastLink, setLastLink] = useState(null)
  const [uploadQueue, setUploadQueue] = useState([])

  async function loadDrive() {
    setLoading(true)
    try {
      const q = clientFilter ? `?clientId=${clientFilter}` : ''
      const [dRes, cRes] = await Promise.all([authFetch(`/api/drive/files${q}`), authFetch('/api/clients')])
      if (dRes.ok) {
        const d = await dRes.json()
        setMode(d.mode || 'virtual')
        setUploads(Array.isArray(d.uploads) ? d.uploads : [])
        setFolders(Array.isArray(d.folders) ? d.folders : [])
      }
      if (cRes.ok) {
        const c = await cRes.json()
        setClients(Array.isArray(c) ? c : c?.clients || [])
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDrive()
  }, [clientFilter])

  async function handleUploadFile(e) {
    const files = Array.from(e.target.files || [])
    if (!files.length) return
    e.target.value = ''
    const clientName = clients.find((c) => String(c.id || c._id) === String(clientFilter))?.name || 'General'

    for (const file of files) {
      const qid = `fd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      setUploadQueue((prev) => [{ id: qid, name: file.name, pct: 2, status: 'uploading', error: '' }, ...prev])
      uploadFileToCrmDrive(
        file,
        { clientId: clientFilter || null, clientName, taskTitle: 'Drive Library Upload' },
        (pct) => setUploadQueue((prev) => prev.map((x) => (x.id === qid ? { ...x, pct } : x)))
      )
        .then((uploaded) => {
          setUploadQueue((prev) => prev.map((x) => (x.id === qid ? { ...x, pct: 100, status: 'done' } : x)))
          if (uploaded) setLastLink(uploaded)
          loadDrive()
        })
        .catch((err) => {
          setUploadQueue((prev) =>
            prev.map((x) => (x.id === qid ? { ...x, status: 'error', error: err.message || 'Upload failed' } : x))
          )
        })
    }
  }

  async function handleProvisionFolders() {
    if (!clientFilter) {
      alert('Please select a Client first to provision monthly Drive folders')
      return
    }
    const res = await authFetch(`/api/drive/clients/${clientFilter}/ensure-month`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ monthKey: new Date().toISOString().slice(0, 7) }),
    })
    if (res.ok) loadDrive()
  }

  return (
    <div className={`dash-page-wrapper ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px' }}>
      <header className="page-header-v2" style={{ marginBottom: 20 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Files · Google Drive</h1>
            <span className="page-count-badge" style={{ background: mode === 'google_drive' ? 'rgba(16,185,129,0.14)' : 'rgba(245,158,11,0.14)', color: mode === 'google_drive' ? '#10b981' : '#f59e0b' }}>
              {mode === 'google_drive' ? 'GOOGLE DRIVE LIVE' : 'VIRTUAL / LOCAL MODE'}
            </span>
          </div>
          <p className="page-subtitle">
            Client Drive folders (Brand kit · Raw footage · In review · Finals) &amp; fast streaming links
          </p>
        </div>

        <div className="page-header-actions" style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn-dash-action" onClick={loadDrive}><RefreshCw size={14} /> <span>Refresh</span></button>
          <button type="button" className="btn-dash-action" onClick={handleProvisionFolders}>
            <FolderPlus size={14} /> <span>Provision Month Folders</span>
          </button>
          <label className="btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <Upload size={14} /> <span>Upload File</span>
            <input type="file" multiple hidden onChange={handleUploadFile} />
          </label>
        </div>
      </header>

      {uploadQueue.length > 0 && (
        <div className="card" style={{ padding: 12, marginBottom: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {uploadQueue.map((q) => (
            <div key={q.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 12.5 }}>
              <span style={{ fontWeight: 600 }}>{q.name}</span>
              <span style={{ color: q.status === 'error' ? '#dc2626' : q.status === 'done' ? '#16a34a' : '#2563eb', fontWeight: 700 }}>
                {q.status === 'uploading' ? `Uploading ${q.pct}%` : q.status === 'done' ? 'Uploaded ✓' : q.error}
              </span>
            </div>
          ))}
        </div>
      )}

      {lastLink && (
        <div className="card" style={{ padding: 14, marginBottom: 16, borderColor: '#10b981', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <span style={{ fontSize: 13 }}>Uploaded <strong>{lastLink.originalName}</strong></span>
          <TaskAttachmentsBar attachments={[lastLink]} compact />
        </div>
      )}

      <div className="card" style={{ padding: 14, marginBottom: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>Filter by Client:</span>
        <select
          value={clientFilter}
          onChange={(e) => setClientFilter(e.target.value)}
          style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text)', minWidth: 220 }}
        >
          <option value="">All Clients</option>
          {clients.map((c) => <option key={c.id || c._id} value={c.id || c._id}>{c.name}</option>)}
        </select>
      </div>

      {/* Client Drive Folders */}
      {folders.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, marginBottom: 20 }}>
          {folders.map((f) => (
            <div key={f.id} className="card" style={{ padding: 14, display: 'flex', alignItems: 'center', gap: 12 }}>
              <FolderOpen size={24} style={{ color: 'var(--accent)' }} />
              <div>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{f.client_name || `Client #${f.client_id}`}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>Month: {f.month_key}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Uploaded Files & Links */}
      <div className="card" style={{ overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)' }}>Loading files...</div>
        ) : uploads.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
            <FileText size={28} style={{ marginBottom: 8, opacity: 0.5 }} />
            <div>No task or Drive files uploaded yet.</div>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-elevated)' }}>
                <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>FILE NAME</th>
                <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>CLIENT / TASK</th>
                <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>STAGE</th>
                <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>UPLOADED BY</th>
                <th style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>PLAY / DOWNLOAD</th>
              </tr>
            </thead>
            <tbody>
              {uploads.map((u) => {
                const mediaAtt = {
                  url: u.drive_url || (u.local_path ? `/uploads/${u.local_path.split(/[\\/]/).pop()}` : ''),
                  driveFileId: u.drive_file_id || null,
                  originalName: u.file_name,
                  filename: u.file_name,
                  size: u.file_size_bytes || 0,
                }
                return (
                  <tr key={u.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 600, fontSize: 13 }}>
                      <div>{u.file_name}</div>
                      {u.drive_sync_status && (
                        <small style={{ color: u.drive_sync_status === 'synced' ? '#059669' : u.drive_sync_status === 'failed' ? '#dc2626' : 'var(--muted)' }}>
                          Drive status: {u.drive_sync_status}
                        </small>
                      )}
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--muted)' }}>
                      <div>{u.client_name || 'General'}</div>
                      <div>{u.task_title || ''}</div>
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: 12 }}>{u.drive_stage || 'in_review'}</td>
                    <td style={{ padding: '12px 16px', fontSize: 12 }}>{u.uploaded_by_name || '—'}</td>
                    <td style={{ padding: '12px 16px' }}>
                      <TaskAttachmentsBar attachments={[mediaAtt]} compact />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
