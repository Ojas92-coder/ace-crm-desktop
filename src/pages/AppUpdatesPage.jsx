import React, { useEffect, useState } from 'react'
import {
  Download,
  Upload,
  RefreshCw,
  CheckCircle2,
  Trash2,
  Sparkles,
  Calendar,
  HardDrive,
  FileCode2,
  ShieldCheck,
} from 'lucide-react'
import { authFetch, resolveUrl } from '../utils/api'
import auth from '../utils/auth'
import '../components/dashboard.css'

const CHUNK_SIZE = 8 * 1024 * 1024 // 8 MB chunks

function formatBytes(bytes) {
  const n = Number(bytes || 0)
  if (!n) return '0 B'
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

function guessVersionFromName(name = '') {
  const m = String(name).match(/(\d+\.\d+\.\d+)/)
  return m ? m[1] : ''
}

export default function AppUpdatesPage({ collapsed }) {
  const user = auth.getUser()
  const role = String(user?.role || '').toLowerCase()
  const isTopAdmin = role === 'superadmin' || role === 'founder'
  const canWrite = isTopAdmin || user?.featurePermissions?.app_updates === 'write'
  const currentVersion = window.aceDesktop?.appVersion || '1.0.0'

  const [releases, setReleases] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // Upload form states
  const [selectedFile, setSelectedFile] = useState(null)
  const [version, setVersion] = useState('')
  const [releaseDate, setReleaseDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [releaseNotes, setReleaseNotes] = useState('')
  const [isMandatory, setIsMandatory] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadPct, setUploadPct] = useState(0)
  const [uploadStage, setUploadStage] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  async function loadReleases(silent = false) {
    if (silent) setRefreshing(true)
    else setLoading(true)
    try {
      const res = await authFetch('/api/app-updates')
      const data = await res.json().catch(() => ({}))
      if (res.ok && Array.isArray(data.releases)) {
        setReleases(data.releases)
      }
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadReleases()
  }, [])

  function handleFilePick(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setErrorMsg('')
    setSelectedFile(f)
    if (!version.trim()) {
      const guessed = guessVersionFromName(f.name)
      if (guessed) setVersion(guessed)
    }
  }

  async function handlePublish(e) {
    e.preventDefault()
    setErrorMsg('')
    setSuccessMsg('')
    if (!canWrite) {
      setErrorMsg('You only have Read access. Write permission is required to publish updates.')
      return
    }
    if (!selectedFile) {
      setErrorMsg('Please choose an .exe installer file first.')
      return
    }
    const cleanVer = version.trim().replace(/^v/i, '')
    if (!cleanVer) {
      setErrorMsg('Please enter a release version (e.g. 1.0.1).')
      return
    }

    setUploading(true)
    setUploadPct(1)
    setUploadStage('Initializing Primary & Backup DB storage...')

    try {
      const initRes = await authFetch('/api/app-updates/upload-init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: selectedFile.name,
          fileSize: selectedFile.size,
          mimeType: selectedFile.type || 'application/octet-stream',
        }),
      })
      const initData = await initRes.json().catch(() => ({}))
      if (!initRes.ok || !initData.mediaUid) {
        throw new Error(initData.error || initData.message || 'Failed to initialize upload')
      }

      const totalSize = selectedFile.size
      let offset = 0
      setUploadStage('Uploading .exe chunks to Primary & Backup DB...')

      while (offset < totalSize) {
        const end = Math.min(offset + CHUNK_SIZE, totalSize)
        const chunkBlob = selectedFile.slice(offset, end)
        const contentRange = `bytes ${offset}-${end - 1}/${totalSize}`

        let lastErr = null
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const chunkRes = await authFetch('/api/app-updates/upload-chunk', {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/octet-stream',
                'Content-Range': contentRange,
                'x-media-uid': initData.mediaUid,
              },
              body: chunkBlob,
            })
            const cData = await chunkRes.json().catch(() => ({}))
            if (!chunkRes.ok) throw new Error(cData.error || `Chunk upload failed (${chunkRes.status})`)
            lastErr = null
            break
          } catch (err) {
            lastErr = err
          }
        }
        if (lastErr) throw lastErr

        offset = end
        setUploadPct(Math.min(96, Math.round((offset / totalSize) * 100)))
      }

      setUploadStage('Publishing release & notifying all users...')
      const pubRes = await authFetch('/api/app-updates/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mediaUid: initData.mediaUid,
          version: cleanVer,
          releaseDate,
          fileName: selectedFile.name,
          sizeBytes: selectedFile.size,
          releaseNotes: releaseNotes.trim(),
          isMandatory,
        }),
      })
      const pubData = await pubRes.json().catch(() => ({}))
      if (!pubRes.ok) throw new Error(pubData.error || pubData.message || 'Failed to publish release')

      setUploadPct(100)
      setSelectedFile(null)
      setVersion('')
      setReleaseNotes('')
      setIsMandatory(false)
      setSuccessMsg(`Release v${cleanVer} published! All desktop users will see the Update button in their left sidebar.`)
      window.dispatchEvent(new Event('ace-app-release-updated'))
      await loadReleases(true)
    } catch (err) {
      setErrorMsg(err.message || 'Failed to upload .exe release')
    } finally {
      setUploading(false)
      setUploadStage('')
    }
  }

  async function handleActivate(id) {
    const res = await authFetch(`/api/app-updates/${id}/activate`, { method: 'PATCH' })
    if (res.ok) {
      window.dispatchEvent(new Event('ace-app-release-updated'))
      loadReleases(true)
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this release from release history?')) return
    const res = await authFetch(`/api/app-updates/${id}`, { method: 'DELETE' })
    if (res.ok) {
      window.dispatchEvent(new Event('ace-app-release-updated'))
      loadReleases(true)
    }
  }

  function buildDownloadUrl(rel) {
    const token = auth.getToken() || ''
    return resolveUrl(`/api/app-updates/download/${rel.id}?token=${encodeURIComponent(token)}`)
  }

  const activeRelease = releases.find((r) => Number(r.is_active) === 1) || releases[0] || null

  return (
    <div className={`dash-page-wrapper ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <header className="page-header-v2" style={{ marginBottom: 0 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>App Updates &amp; Releases</h1>
            <span className="page-count-badge" style={{ background: 'rgba(37, 99, 235, 0.12)', color: '#2563eb' }}>
              DESKTOP .EXE MANAGER
            </span>
          </div>
          <p className="page-subtitle">
            Upload new Windows <code>.exe</code> builds to Primary &amp; Backup DB — users get instant 1-click Update in the left sidebar
          </p>
        </div>
        <div className="page-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              height: 36,
              padding: '0 13px',
              borderRadius: 10,
              border: '1px solid var(--border)',
              background: 'var(--card)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12.5,
              fontWeight: 700,
              color: 'var(--text)',
            }}
          >
            <ShieldCheck size={14} color="#10b981" />
            <span>Installed: v{currentVersion}</span>
          </span>
          <button type="button" className="btn-dash-action" onClick={() => loadReleases(true)} disabled={refreshing} style={{ height: 36 }}>
            <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} /> <span>{refreshing ? 'Syncing...' : 'Refresh'}</span>
          </button>
        </div>
      </header>

      {successMsg && (
        <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', padding: '12px 16px', borderRadius: 12, fontSize: 13, fontWeight: 650, display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', padding: '12px 16px', borderRadius: 12, fontSize: 13, fontWeight: 650 }}>
          {errorMsg}
        </div>
      )}

      {/* Upload New .exe Release Form */}
      {canWrite && (
        <form
          onSubmit={handlePublish}
          style={{
            background: 'var(--card)',
            border: '1.5px solid rgba(37, 99, 235, 0.28)',
            borderRadius: 18,
            overflow: 'hidden',
            boxShadow: '0 10px 26px rgba(15, 23, 42, 0.06)',
          }}
        >
          <div
            style={{
              padding: '14px 20px',
              background: 'linear-gradient(90deg, rgba(37, 99, 235, 0.09) 0%, rgba(124, 58, 237, 0.05) 100%)',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(37, 99, 235, 0.14)', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Sparkles size={18} />
              </div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>Publish New Desktop Update (.exe)</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                  Saved in Primary DB + Backup DB (chunked) with instant rollout to all users
                </div>
              </div>
            </div>
            {activeRelease && (
              <span style={{ fontSize: 12, fontWeight: 700, padding: '4px 11px', borderRadius: 999, background: 'rgba(16, 185, 129, 0.12)', color: '#059669' }}>
                Live Release: v{activeRelease.version}
              </span>
            )}
          </div>

          <div style={{ padding: '18px 20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
                  <span>Version *</span>
                  <input
                    type="text"
                    required
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                    placeholder="e.g. 1.0.1"
                    style={{ height: 38, padding: '0 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13 }}
                  />
                </label>

                <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
                  <span>Update Date *</span>
                  <input
                    type="date"
                    required
                    value={releaseDate}
                    onChange={(e) => setReleaseDate(e.target.value)}
                    style={{ height: 38, padding: '0 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13 }}
                  />
                </label>
              </div>

              <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
                <span>What&apos;s New / Release Notes</span>
                <textarea
                  rows={3}
                  value={releaseNotes}
                  onChange={(e) => setReleaseNotes(e.target.value)}
                  placeholder="Describe new features, bug fixes, and improvements..."
                  style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13, resize: 'vertical' }}
                />
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 650, color: 'var(--text)', cursor: 'pointer' }}>
                <input type="checkbox" checked={isMandatory} onChange={(e) => setIsMandatory(e.target.checked)} />
                <span>Mark as Recommended / Important Update</span>
              </label>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
              <div
                style={{
                  borderRadius: 14,
                  border: '1.5px dashed rgba(37, 99, 235, 0.4)',
                  background: 'linear-gradient(180deg, rgba(37, 99, 235, 0.04) 0%, var(--card-2) 100%)',
                  padding: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 750, color: 'var(--text)' }}>Select Windows Installer (.exe) *</div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
                      Stored chunked in Primary DB &amp; Backup DB
                    </div>
                  </div>
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '8px 14px',
                      borderRadius: 10,
                      background: '#2563eb',
                      color: '#fff',
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: uploading ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <Upload size={14} />
                    <span>{selectedFile ? 'Change .exe' : 'Choose .exe'}</span>
                    <input type="file" accept=".exe" onChange={handleFilePick} disabled={uploading} style={{ display: 'none' }} />
                  </label>
                </div>

                {selectedFile && (
                  <div style={{ padding: '9px 12px', borderRadius: 10, background: 'var(--card)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 12.5 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 700, color: 'var(--text)' }}>
                      <FileCode2 size={15} color="#2563eb" />
                      {selectedFile.name}
                    </span>
                    <span style={{ color: 'var(--muted)', fontWeight: 600 }}>{formatBytes(selectedFile.size)}</span>
                  </div>
                )}

                {uploading && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 700, color: '#2563eb' }}>
                      <span>{uploadStage}</span>
                      <span>{uploadPct}%</span>
                    </div>
                    <div style={{ height: 6, borderRadius: 999, background: 'var(--border)', overflow: 'hidden' }}>
                      <div style={{ width: `${uploadPct}%`, height: '100%', background: 'linear-gradient(90deg, #2563eb, #10b981)', transition: 'width 0.2s ease' }} />
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={uploading || !selectedFile}
                  style={{ height: 38, padding: '0 20px', display: 'inline-flex', alignItems: 'center', gap: 7 }}
                >
                  <Upload size={14} />
                  <span>{uploading ? `Publishing (${uploadPct}%)...` : 'Upload & Publish Update'}</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Release History */}
      <div className="card" style={{ padding: 18 }}>
        <h3 style={{ margin: '0 0 14px', fontSize: 15.5, fontWeight: 800, color: 'var(--text)' }}>
          Release History ({releases.length})
        </h3>
        {loading ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--muted)' }}>Loading releases...</div>
        ) : releases.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--muted)' }}>
            No desktop <code>.exe</code> releases uploaded yet.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {releases.map((rel) => {
              const isActive = Number(rel.is_active) === 1
              return (
                <div
                  key={rel.id}
                  style={{
                    padding: '13px 16px',
                    borderRadius: 12,
                    border: `1.5px solid ${isActive ? 'rgba(16, 185, 129, 0.45)' : 'var(--border)'}`,
                    background: isActive ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-elevated)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 15, color: 'var(--text)' }}>v{rel.version}</strong>
                      {isActive && (
                        <span style={{ fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 999, background: '#10b981', color: '#fff' }}>
                          ACTIVE LIVE
                        </span>
                      )}
                      {Number(rel.is_mandatory) === 1 && (
                        <span style={{ fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 999, background: 'rgba(245,158,11,0.16)', color: '#d97706' }}>
                          RECOMMENDED
                        </span>
                      )}
                      <span style={{ fontSize: 11.5, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Calendar size={11} /> {String(rel.release_date || '').slice(0, 10)}
                      </span>
                      <span style={{ fontSize: 11.5, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <HardDrive size={11} /> {formatBytes(rel.size_bytes)}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      File: <strong>{rel.file_name}</strong> · Uploaded by {rel.uploaded_by_name || 'Super Admin'}
                    </div>
                    {rel.release_notes && (
                      <div style={{ fontSize: 12.5, color: 'var(--text)', marginTop: 2 }}>{rel.release_notes}</div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <a
                      href={buildDownloadUrl(rel)}
                      download={rel.file_name}
                      className="btn-dash-action"
                      style={{ textDecoration: 'none', height: 34, display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                    >
                      <Download size={13} /> <span>Download .exe</span>
                    </a>
                    {canWrite && !isActive && (
                      <button
                        type="button"
                        className="btn-dash-action"
                        onClick={() => handleActivate(rel.id)}
                        style={{ height: 34, fontSize: 12, color: '#059669', borderColor: 'rgba(16,185,129,0.4)' }}
                      >
                        Set Active
                      </button>
                    )}
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => handleDelete(rel.id)}
                        style={{ width: 34, height: 34, borderRadius: 9, border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.08)', color: '#dc2626', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                        title="Delete release"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
