import React, { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Play, Download, Maximize2, X, FileText, GripHorizontal, Minus, Eye, Volume2, ExternalLink } from 'lucide-react'
import { resolveUrl } from '../utils/api'
import { buildAuthenticatedDbStreamUrl, buildAuthenticatedDriveStreamUrl, downloadFileInChunks } from '../utils/driveUpload'

export function extractDriveFileId(att) {
  if (att?.driveFileId || att?.driveId) return String(att.driveFileId || att.driveId).trim()
  const raw = String(att?.url || att?.playUrl || att?.webViewLink || att?.path || '')
  const m1 = raw.match(/\/file\/d\/([a-zA-Z0-9_-]+)/)
  if (m1) return m1[1]
  const m2 = raw.match(/[?&]id=([a-zA-Z0-9_-]+)/)
  if (m2) return m2[1]
  return null
}

export function normalizeAttachments(raw) {
  if (!raw) return []
  if (Array.isArray(raw)) return raw
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
  return []
}

export function formatFileSize(bytes) {
  const n = Number(bytes || 0)
  if (!Number.isFinite(n) || n <= 0) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export function getAttachmentUrls(att) {
  const mediaUid = String(att?.dbMediaUid || '').trim()
  const rawUrl = String(att?.url || att?.playUrl || att?.webViewLink || att?.path || att?.dbStreamUrl || '')
  const dbStreamUrl = mediaUid ? buildAuthenticatedDbStreamUrl(mediaUid, att?.originalName || att?.filename || '') : ''
  const fullUrl = dbStreamUrl || (rawUrl.startsWith('http')
    ? rawUrl
    : rawUrl
    ? resolveUrl(rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`)
    : '')
  const driveId = extractDriveFileId(att)
  const name = att?.originalName || att?.filename || att?.name || 'Attachment'
  const mime = String(att?.mimetype || att?.mimeType || '').toLowerCase()
  const isImage =
    mime.startsWith('image/') ||
    /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif|heic|tiff?|jfif)(\?|$)/i.test(name) ||
    /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif|heic|tiff?|jfif)(\?|$)/i.test(rawUrl)
  const isPdf = mime === 'application/pdf' || /\.pdf(\?|$)/i.test(name) || /\.pdf(\?|$)/i.test(rawUrl)
  const isAudio =
    !isImage &&
    !isPdf &&
    (mime.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|aac|flac|opus)(\?|$)/i.test(name))
  const isTextCode =
    !isImage &&
    !isPdf &&
    !isAudio &&
    (mime.startsWith('text/') ||
      mime === 'application/json' ||
      /\.(txt|csv|json|md|log|xml)(\?|$)/i.test(name))
  const hasKnownNonVideoExt = /\.(pdf|docx?|xlsx?|pptx?|csv|txt|json|zip|rar|7z|psd|ai|fig|sketch|eps|mp3|wav|m4a|ogg|aac|flac)(\?|$)/i.test(
    name
  )
  const isVideo =
    att?.type !== 'external_link' &&
    !isImage &&
    !isPdf &&
    !isAudio &&
    !isTextCode &&
    (mime.startsWith('video/') ||
      mime === 'link/drive' ||
      att?.type === 'drive_link' ||
      /\.(mp4|mov|webm|mkv|avi|m4v)(\?|$)/i.test(name) ||
      (Boolean(driveId) && !hasKnownNonVideoExt))

  const isExternalLink =
    att?.type === 'external_link' ||
    (!driveId && !isImage && !isPdf && !isAudio && !isTextCode && !isVideo && /^https?:\/\//i.test(rawUrl))

  const originalStreamUrl = driveId
    ? buildAuthenticatedDriveStreamUrl(driveId, name)
    : mediaUid
    ? buildAuthenticatedDbStreamUrl(mediaUid, name)
    : fullUrl
  const adaptivePreviewUrl = driveId ? `https://drive.google.com/file/d/${driveId}/preview` : fullUrl
  const sizeBytes = Number(att?.size || att?.file_size_bytes || 0)

  return {
    name,
    driveId,
    mediaUid,
    isImage,
    isPdf,
    isAudio,
    isTextCode,
    isVideo,
    isExternalLink,
    sizeBytes,
    sizeLabel: formatFileSize(sizeBytes),
    fullUrl,
    originalStreamUrl,
    adaptivePreviewUrl,
  }
}

export default function TaskAttachmentsBar({ attachments, compact = false }) {
  const [activeMedia, setActiveMedia] = useState(null)
  const [qualityMode, setQualityMode] = useState('original') // 'original' | 'adaptive'
  const [imgFallbackStage, setImgFallbackStage] = useState(0) // 0: stream, 1: fullUrl, 2: drivePreview, 3: failed
  const [videoFailed, setVideoFailed] = useState(false)
  const [downloadingKey, setDownloadingKey] = useState(null)
  const [downloadState, setDownloadState] = useState({ name: '', pct: 0, loadedBytes: 0, totalBytes: 0 })
  const [downloadError, setDownloadError] = useState('')
  const [minimized, setMinimized] = useState(false)
  const [playerPos, setPlayerPos] = useState(() => ({
    x: typeof window !== 'undefined' ? Math.max(24, Math.floor((window.innerWidth - 660) / 2)) : 120,
    y: 56,
  }))
  const playerContainerRef = useRef(null)

  function handlePlayerDragStart(e) {
    if (e.target.closest('button, select, input, a')) return
    e.preventDefault()
    const startX = e.clientX
    const startY = e.clientY
    const originX = playerPos.x
    const originY = playerPos.y

    const onMove = (moveEvt) => {
      const nextX = Math.min(Math.max(8, originX + (moveEvt.clientX - startX)), Math.max(8, window.innerWidth - 220))
      const nextY = Math.min(Math.max(8, originY + (moveEvt.clientY - startY)), Math.max(8, window.innerHeight - 60))
      setPlayerPos({ x: nextX, y: nextY })
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const list = normalizeAttachments(attachments)
  if (list.length === 0) return null

  async function handleChunkedDownload(info, key) {
    setDownloadError('')
    setDownloadingKey(key)
    setDownloadState({ name: info.name, pct: 0, loadedBytes: 0, totalBytes: info.sizeBytes || 0 })
    try {
      await downloadFileInChunks({
        driveId: info.driveId,
        url: info.fullUrl,
        fileName: info.name,
        onProgress: (prog) => {
          const pct = typeof prog === 'object' ? prog.pct : prog
          const loadedBytes = typeof prog === 'object' ? prog.loadedBytes : 0
          const totalBytes = typeof prog === 'object' ? prog.totalBytes : info.sizeBytes || 0
          setDownloadState({ name: info.name, pct, loadedBytes, totalBytes })
        },
      })
    } catch (err) {
      setDownloadError(err.message || 'Download failed')
    } finally {
      setDownloadingKey(null)
      setDownloadState({ name: '', pct: 0, loadedBytes: 0, totalBytes: 0 })
    }
  }

  function handleFullscreen() {
    const el = playerContainerRef.current
    if (!el) return
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {})
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {})
    }
  }

  return (
    <>
      <div
        style={{
          display: 'flex',
          gap: 6,
          flexWrap: 'wrap',
          marginTop: compact ? 6 : 0,
          marginBottom: compact ? 6 : 10,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {list.map((att, idx) => {
          const info = getAttachmentUrls(att)
          const rowKey = `${idx}_${info.name}`
          const isDownloading = downloadingKey === rowKey
          return (
            <div
              key={idx}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: compact ? '3px 8px' : '5px 10px',
                borderRadius: 9,
                background: 'var(--card-2, rgba(99, 102, 241, 0.08))',
                border: '1px solid var(--border, rgba(99, 102, 241, 0.22))',
                fontSize: compact ? 11.5 : 12,
                maxWidth: '100%',
              }}
            >
              <span
                style={{
                  fontWeight: 600,
                  color: 'var(--text)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  maxWidth: compact ? 120 : 200,
                }}
                title={info.name}
              >
                {info.isExternalLink ? '🔗' : info.isVideo ? '🎬' : info.isImage ? '🖼️' : info.isPdf ? '📄' : info.isAudio ? '🎵' : '📎'} {info.name}
              </span>

              {info.sizeLabel && (
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 600,
                    color: 'var(--muted)',
                    background: 'var(--card)',
                    padding: '1px 6px',
                    borderRadius: 999,
                    border: '1px solid var(--border)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {info.sizeLabel}
                </span>
              )}

              {info.isExternalLink && info.fullUrl ? (
                <button
                  type="button"
                  onClick={() => window.open(info.fullUrl, '_blank', 'noopener,noreferrer')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '3px 9px',
                    borderRadius: 6,
                    border: 'none',
                    background: '#2563eb',
                    color: '#ffffff',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                  title={info.fullUrl}
                >
                  <ExternalLink size={10} />
                  <span>Open Link</span>
                </button>
              ) : (
                <>
                  {(info.originalStreamUrl || info.adaptivePreviewUrl) && (
                    <button
                      type="button"
                      onClick={() => {
                        setQualityMode('original')
                        setImgFallbackStage(0)
                        setVideoFailed(false)
                        setDownloadError('')
                        setMinimized(false)
                        setPlayerPos({
                          x: Math.max(24, Math.floor((window.innerWidth - 660) / 2)),
                          y: 56,
                        })
                        setActiveMedia(info)
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '2px 8px',
                        borderRadius: 6,
                        border: 'none',
                        background: '#6366f1',
                        color: '#ffffff',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                      title="Play / View inside CRM"
                    >
                      {info.isVideo ? (
                        <Play size={10} fill="currentColor" />
                      ) : info.isAudio ? (
                        <Volume2 size={10} />
                      ) : (
                        <Eye size={10} />
                      )}
                      <span>{info.isVideo || info.isAudio ? 'Play' : 'View'}</span>
                    </button>
                  )}

                  {(info.driveId || info.fullUrl) && (
                    <button
                      type="button"
                      disabled={Boolean(downloadingKey)}
                      onClick={() => handleChunkedDownload(info, rowKey)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '2px 8px',
                        borderRadius: 6,
                        border: '1px solid var(--border)',
                        background: 'var(--card)',
                        color: 'var(--text)',
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: downloadingKey ? 'wait' : 'pointer',
                      }}
                      title="Download"
                    >
                      <Download size={10} />
                      <span>{isDownloading ? `${downloadState.pct}%` : !compact ? 'Download' : ''}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          )
        })}
      </div>

      {downloadingKey && !activeMedia && (
        <div
          style={{
            marginBottom: 8,
            padding: '8px 12px',
            borderRadius: 10,
            background: 'var(--card-2)',
            border: '1px solid var(--border)',
            display: 'grid',
            gap: 5,
            maxWidth: 420,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 600, color: 'var(--text)' }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 200 }}>
              Downloading {downloadState.name}
            </span>
            <span style={{ color: '#6366f1', fontWeight: 700 }}>
              {downloadState.loadedBytes > 0
                ? `${formatFileSize(downloadState.loadedBytes)} / ${formatFileSize(downloadState.totalBytes)} · `
                : ''}
              {downloadState.pct}%
            </span>
          </div>
          <div style={{ height: 6, borderRadius: 999, background: 'var(--border)', overflow: 'hidden' }}>
            <div
              style={{
                height: '100%',
                width: `${downloadState.pct}%`,
                background: 'linear-gradient(90deg, #6366f1, #10b981)',
                transition: 'width 0.2s ease',
              }}
            />
          </div>
        </div>
      )}

      {downloadError && !activeMedia && (
        <div style={{ fontSize: 11.5, color: '#ef4444', marginTop: 2 }}>{downloadError}</div>
      )}

      {/* Floating, Draggable, Non-Blocking Media Player Window */}
      {activeMedia &&
        createPortal(
          <div
            ref={playerContainerRef}
            style={{
              position: 'fixed',
              left: playerPos.x,
              top: playerPos.y,
              width: minimized ? 360 : 660,
              maxWidth: '94vw',
              maxHeight: '90vh',
              background: '#0f172a',
              border: '1px solid rgba(148, 163, 184, 0.28)',
              borderRadius: 14,
              overflow: 'hidden',
              boxShadow: '0 22px 55px rgba(2, 6, 23, 0.55)',
              display: 'flex',
              flexDirection: 'column',
              zIndex: 99999,
              resize: minimized ? 'none' : 'both',
            }}
          >
            {/* Top-Right Cross & Draggable Title Bar */}
            <div
              onMouseDown={handlePlayerDragStart}
              title="Drag to move player anywhere"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '10px 12px',
                background: '#1e293b',
                borderBottom: minimized ? 'none' : '1px solid rgba(148, 163, 184, 0.18)',
                cursor: 'grab',
                userSelect: 'none',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                <GripHorizontal size={15} color="#94a3b8" style={{ flexShrink: 0 }} />
                <strong
                  style={{
                    fontSize: 13.5,
                    color: '#f8fafc',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {activeMedia.name}
                </strong>
                {activeMedia.sizeLabel && (
                  <span
                    style={{
                      fontSize: 10.5,
                      fontWeight: 700,
                      padding: '2px 7px',
                      borderRadius: 999,
                      background: 'rgba(148, 163, 184, 0.16)',
                      color: '#cbd5e1',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {activeMedia.sizeLabel}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={() => setMinimized((m) => !m)}
                  title={minimized ? 'Expand player' : 'Minimize player'}
                  style={{
                    background: 'rgba(148, 163, 184, 0.15)',
                    border: 'none',
                    borderRadius: 7,
                    color: '#e2e8f0',
                    width: 28,
                    height: 28,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <Minus size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMedia(null)}
                  title="Close player"
                  style={{
                    background: 'rgba(239, 68, 68, 0.18)',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    borderRadius: 7,
                    color: '#fca5a5',
                    width: 28,
                    height: 28,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Clean Action Toolbar */}
            {!minimized && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '8px 12px',
                  background: '#111827',
                  borderBottom: '1px solid rgba(148, 163, 184, 0.15)',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  {activeMedia.isVideo && activeMedia.driveId && (
                    <select
                      value={qualityMode}
                      onChange={(e) => setQualityMode(e.target.value)}
                      title="Switch Video Quality"
                      style={{
                        background: '#1e293b',
                        color: '#f8fafc',
                        border: '1px solid rgba(148, 163, 184, 0.28)',
                        borderRadius: 7,
                        padding: '5px 10px',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <option value="original">Original Quality (Full HD / 4K)</option>
                      <option value="adaptive">Auto / Multi-Quality (1080p / 720p / 480p)</option>
                    </select>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    disabled={Boolean(downloadingKey)}
                    onClick={() => handleChunkedDownload(activeMedia, 'modal')}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '5px 11px',
                      borderRadius: 7,
                      border: 'none',
                      background: '#2563eb',
                      color: '#ffffff',
                      fontSize: 12,
                      fontWeight: 650,
                      cursor: 'pointer',
                    }}
                  >
                    <Download size={13} />
                    <span>{downloadingKey === 'modal' ? `Downloading ${downloadState.pct}%` : 'Download'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleFullscreen}
                    title="Fullscreen"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '5px 10px',
                      borderRadius: 7,
                      border: '1px solid rgba(148, 163, 184, 0.28)',
                      background: '#1e293b',
                      color: '#f8fafc',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <Maximize2 size={13} />
                    <span>Fullscreen</span>
                  </button>
                </div>
              </div>
            )}

            {downloadingKey === 'modal' && (
              <div style={{ padding: '8px 18px', background: 'var(--card-2)', borderBottom: '1px solid var(--border)', display: 'grid', gap: 5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>
                  <span>Downloading in 4 MB chunks...</span>
                  <span style={{ color: '#6366f1', fontWeight: 700 }}>
                    {downloadState.loadedBytes > 0
                      ? `${formatFileSize(downloadState.loadedBytes)} / ${formatFileSize(downloadState.totalBytes)} · `
                      : ''}
                    {downloadState.pct}%
                  </span>
                </div>
                <div style={{ height: 6, borderRadius: 999, background: 'var(--border)', overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${downloadState.pct}%`,
                      background: 'linear-gradient(90deg, #6366f1, #10b981)',
                      transition: 'width 0.2s ease',
                    }}
                  />
                </div>
              </div>
            )}

            {downloadError && (
              <div style={{ padding: '8px 18px', background: 'rgba(239,68,68,0.12)', color: '#ef4444', fontSize: 12.5 }}>
                {downloadError}
              </div>
            )}

            {!minimized && (
              <div style={{ background: '#0b0f19', minHeight: 340, flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden' }}>
                {activeMedia.isImage ? (
                  imgFallbackStage === 2 && activeMedia.driveId ? (
                    <>
                      <iframe
                        src={activeMedia.adaptivePreviewUrl}
                        title={activeMedia.name}
                        allow="autoplay; fullscreen"
                        allowFullScreen
                        style={{ width: '100%', height: '58vh', border: 'none', background: '#0b0f19' }}
                      />
                      <div
                        style={{
                          position: 'absolute',
                          top: 0,
                          right: 0,
                          width: 56,
                          height: 56,
                          background: 'rgba(0, 0, 0, 0.92)',
                          zIndex: 10,
                          pointerEvents: 'auto',
                        }}
                      />
                    </>
                  ) : imgFallbackStage >= 3 ? (
                    <div style={{ color: '#fff', padding: 32, textAlign: 'center', display: 'grid', gap: 12 }}>
                      <FileText size={36} style={{ margin: '0 auto', color: '#94a3b8' }} />
                      <span>Could not render image preview inline. Use Download above to open it.</span>
                    </div>
                  ) : (
                    <img
                      key={`${activeMedia.originalStreamUrl}-${imgFallbackStage}`}
                      src={
                        imgFallbackStage === 1 && activeMedia.fullUrl && !activeMedia.fullUrl.includes('drive.google.com/file/')
                          ? activeMedia.fullUrl
                          : activeMedia.originalStreamUrl
                      }
                      alt={activeMedia.name}
                      onError={() => {
                        if (imgFallbackStage === 0 && activeMedia.fullUrl && activeMedia.fullUrl !== activeMedia.originalStreamUrl && !activeMedia.fullUrl.includes('drive.google.com/file/')) {
                          setImgFallbackStage(1)
                        } else if (activeMedia.driveId && imgFallbackStage < 2) {
                          setImgFallbackStage(2)
                        } else {
                          setImgFallbackStage(3)
                        }
                      }}
                      style={{ maxWidth: '100%', maxHeight: '62vh', objectFit: 'contain', display: 'block' }}
                    />
                  )
                ) : activeMedia.isPdf ? (
                  <>
                    <iframe
                      src={activeMedia.driveId ? activeMedia.adaptivePreviewUrl : activeMedia.originalStreamUrl}
                      title={activeMedia.name}
                      allow="autoplay; fullscreen"
                      allowFullScreen
                      style={{ width: '100%', height: '62vh', border: 'none', background: '#1e293b' }}
                    />
                    {activeMedia.driveId && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 0,
                          right: 0,
                          width: 56,
                          height: 56,
                          background: 'rgba(0, 0, 0, 0.92)',
                          zIndex: 10,
                          pointerEvents: 'auto',
                        }}
                      />
                    )}
                  </>
                ) : activeMedia.isAudio ? (
                  <div style={{ padding: 36, width: '100%', maxWidth: 460, display: 'grid', gap: 16, textAlign: 'center' }}>
                    <div style={{ width: 64, height: 64, borderRadius: 18, background: 'rgba(99,102,241,0.16)', color: '#818cf8', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto' }}>
                      <Volume2 size={30} />
                    </div>
                    <div style={{ color: '#f8fafc', fontSize: 14, fontWeight: 700, wordBreak: 'break-word' }}>{activeMedia.name}</div>
                    <audio
                      key={activeMedia.originalStreamUrl}
                      src={activeMedia.originalStreamUrl}
                      controls
                      autoPlay
                      style={{ width: '100%' }}
                    />
                  </div>
                ) : activeMedia.isVideo ? (
                  qualityMode === 'adaptive' && activeMedia.driveId ? (
                    <>
                      <iframe
                        src={activeMedia.adaptivePreviewUrl}
                        title={activeMedia.name}
                        allow="autoplay; fullscreen"
                        allowFullScreen
                        style={{ width: '100%', height: '58vh', border: 'none' }}
                      />
                      {/* Cover Google Drive's top-right pop-out icon so users cannot open Drive */}
                      <div
                        style={{
                          position: 'absolute',
                          top: 0,
                          right: 0,
                          width: 56,
                          height: 56,
                          background: 'rgba(0, 0, 0, 0.92)',
                          zIndex: 10,
                          pointerEvents: 'auto',
                        }}
                      />
                    </>
                  ) : (
                    videoFailed ? (
                      <div style={{ color: '#fff', padding: 32, textAlign: 'center', display: 'grid', gap: 12 }}>
                        <FileText size={36} style={{ margin: '0 auto', color: '#94a3b8' }} />
                        <span>Could not play video inline. Use Download above to save and view it.</span>
                      </div>
                    ) : (
                      <video
                        key={activeMedia.originalStreamUrl}
                        src={activeMedia.originalStreamUrl}
                        controls
                        autoPlay
                        playsInline
                        preload="metadata"
                        controlsList="nodownload"
                        onError={() => {
                          if (activeMedia.driveId && qualityMode !== 'adaptive') {
                            setQualityMode('adaptive')
                          } else {
                            setVideoFailed(true)
                          }
                        }}
                        style={{ width: '100%', maxHeight: '62vh', outline: 'none' }}
                      />
                    )
                  )
                ) : activeMedia.driveId ? (
                  <>
                    <iframe
                      src={activeMedia.adaptivePreviewUrl}
                      title={activeMedia.name}
                      allow="autoplay; fullscreen"
                      allowFullScreen
                      style={{ width: '100%', height: '62vh', border: 'none', background: '#1e293b' }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        top: 0,
                        right: 0,
                        width: 56,
                        height: 56,
                        background: 'rgba(0, 0, 0, 0.92)',
                        zIndex: 10,
                        pointerEvents: 'auto',
                      }}
                    />
                  </>
                ) : activeMedia.isTextCode && activeMedia.originalStreamUrl ? (
                  <iframe
                    src={activeMedia.originalStreamUrl}
                    title={activeMedia.name}
                    style={{ width: '100%', height: '62vh', border: 'none', background: '#ffffff' }}
                  />
                ) : (
                  <div style={{ color: '#fff', padding: 32, textAlign: 'center', display: 'grid', gap: 12 }}>
                    <FileText size={36} style={{ margin: '0 auto', color: '#94a3b8' }} />
                    <span>Preview not available inline for this file format. Use Download above to save inside CRM.</span>
                  </div>
                )}
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  )
}
