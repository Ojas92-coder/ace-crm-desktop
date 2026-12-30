import React, { createContext, useContext, useState } from 'react'
import { UploadCloud, X } from 'lucide-react'
import { authFetch } from '../utils/api'
import { uploadFileToCrmDrive } from '../utils/driveUpload'

const UploadQueueContext = createContext(null)

function formatSize(bytes) {
  const n = Number(bytes || 0)
  if (!Number.isFinite(n) || n <= 0) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export function UploadQueueProvider({ children }) {
  const [tktQueue, setTktQueue] = useState([])
  const [sugQueue, setSugQueue] = useState([])
  const [queueVersion, setQueueVersion] = useState(0)
  const [lastDoneNotice, setLastDoneNotice] = useState(null)

  function makeId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  }

  function enqueueTicket({ clientId, clientName, title, description, assignedDealerId, tag, priority, pendingFile }) {
    const qid = makeId()
    setTktQueue((prev) => [
      {
        id: qid,
        kind: 'ticket',
        title,
        fileName: pendingFile ? pendingFile.name : null,
        fileSize: pendingFile ? pendingFile.size : 0,
        pct: pendingFile ? 0 : 100,
        status: pendingFile ? 'uploading' : 'creating',
        error: null,
      },
      ...prev,
    ])

    ;(async () => {
      try {
        const attachments = []
        if (pendingFile) {
          const uploaded = await uploadFileToCrmDrive(
            pendingFile,
            { clientId, clientName: clientName || '', taskTitle: `Ticket - ${title}` },
            (pct) => {
              setTktQueue((prev) => prev.map((it) => (it.id === qid ? { ...it, pct } : it)))
            }
          )
          attachments.push({
            url: uploaded.url || uploaded.driveUrl,
            driveFileId: uploaded.driveFileId || uploaded.fileId,
            mediaUid: uploaded.mediaUid || null,
            dbMediaUid: uploaded.dbMediaUid || null,
            dbStreamUrl: uploaded.dbStreamUrl || null,
            filename: uploaded.originalName || uploaded.filename || pendingFile.name,
            originalName: uploaded.originalName || pendingFile.name,
            size: uploaded.size || pendingFile.size,
            mimetype: uploaded.mimetype || pendingFile.type || 'application/octet-stream',
          })
        }

        setTktQueue((prev) => prev.map((it) => (it.id === qid ? { ...it, pct: 100, status: 'creating' } : it)))
        const res = await authFetch(`/api/clients/${clientId}/portal-tickets`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            description,
            assignedDealerId,
            tag,
            priority,
            attachments: attachments.length > 0 ? attachments : undefined,
          }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || data.message || 'Could not raise ticket')

        setTktQueue((prev) => prev.filter((it) => it.id !== qid))
        setQueueVersion((v) => v + 1)
        const notice = { id: qid, kind: 'ticket', text: `Ticket "${title}" raised successfully!` }
        setLastDoneNotice(notice)
        setTimeout(() => {
          setLastDoneNotice((cur) => (cur?.id === qid ? null : cur))
        }, 3000)
      } catch (err) {
        setTktQueue((prev) =>
          prev.map((it) => (it.id === qid ? { ...it, status: 'failed', error: err.message || 'Failed' } : it))
        )
      }
    })()

    return qid
  }

  function enqueueSuggestion({ clientId, clientName, title, description, category, referenceUrl, pendingFile }) {
    const qid = makeId()
    setSugQueue((prev) => [
      {
        id: qid,
        kind: 'suggestion',
        title,
        fileName: pendingFile ? pendingFile.name : null,
        fileSize: pendingFile ? pendingFile.size : 0,
        pct: pendingFile ? 0 : 100,
        status: pendingFile ? 'uploading' : 'creating',
        error: null,
      },
      ...prev,
    ])

    ;(async () => {
      try {
        const attachments = []
        if (pendingFile) {
          const uploaded = await uploadFileToCrmDrive(
            pendingFile,
            { clientId, clientName: clientName || '', taskTitle: `Suggestion - ${title}` },
            (pct) => {
              setSugQueue((prev) => prev.map((it) => (it.id === qid ? { ...it, pct } : it)))
            }
          )
          attachments.push({
            url: uploaded.url || uploaded.driveUrl,
            driveFileId: uploaded.driveFileId || uploaded.fileId,
            mediaUid: uploaded.mediaUid || null,
            dbMediaUid: uploaded.dbMediaUid || null,
            dbStreamUrl: uploaded.dbStreamUrl || null,
            filename: uploaded.originalName || uploaded.filename || pendingFile.name,
            originalName: uploaded.originalName || pendingFile.name,
            size: uploaded.size || pendingFile.size,
            mimetype: uploaded.mimetype || pendingFile.type || 'application/octet-stream',
          })
        }

        setSugQueue((prev) => prev.map((it) => (it.id === qid ? { ...it, pct: 100, status: 'creating' } : it)))
        const res = await authFetch(`/api/clients/${clientId}/portal-suggestions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            description,
            category,
            referenceUrl: referenceUrl || null,
            attachments: attachments.length > 0 ? attachments : undefined,
          }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || data.message || 'Could not submit suggestion')

        setSugQueue((prev) => prev.filter((it) => it.id !== qid))
        setQueueVersion((v) => v + 1)
        const notice = { id: qid, kind: 'suggestion', text: `Suggestion "${title}" shared successfully!` }
        setLastDoneNotice(notice)
        setTimeout(() => {
          setLastDoneNotice((cur) => (cur?.id === qid ? null : cur))
        }, 3000)
      } catch (err) {
        setSugQueue((prev) =>
          prev.map((it) => (it.id === qid ? { ...it, status: 'failed', error: err.message || 'Failed' } : it))
        )
      }
    })()

    return qid
  }

  function enqueueTeamSuggestion({
    targetType,
    targetUserId,
    clientId,
    clientName,
    visibility,
    title,
    description,
    referenceUrl,
    category,
    source = 'internal',
    existingAttachments = [],
    pendingFiles = [],
  }) {
    const qid = makeId()
    const totalBytes = pendingFiles.reduce((acc, f) => acc + Number(f?.size || 0), 0)
    const firstFile = pendingFiles[0] || null
    setSugQueue((prev) => [
      {
        id: qid,
        kind: 'team_suggestion',
        title,
        fileName: pendingFiles.length > 1 ? `${firstFile?.name || 'File'} (+${pendingFiles.length - 1} more)` : firstFile?.name || null,
        fileSize: totalBytes,
        pct: pendingFiles.length > 0 ? 0 : 100,
        status: pendingFiles.length > 0 ? 'uploading' : 'creating',
        error: null,
      },
      ...prev,
    ])

    ;(async () => {
      try {
        const uploadedList = [...existingAttachments]
        if (pendingFiles.length > 0) {
          let completedBytes = 0
          for (const file of pendingFiles) {
            const uploaded = await uploadFileToCrmDrive(
              file,
              { clientId, clientName: clientName || 'Suggestions', taskTitle: title || 'Suggestion Media' },
              (filePct) => {
                const overallPct =
                  totalBytes > 0
                    ? Math.min(99, Math.round(((completedBytes + (Number(file.size || 0) * filePct) / 100) / totalBytes) * 100))
                    : filePct
                setSugQueue((prev) => prev.map((it) => (it.id === qid ? { ...it, pct: overallPct } : it)))
              }
            )
            completedBytes += Number(file.size || 0)
            if (uploaded) uploadedList.push(uploaded)
          }
        }

        setSugQueue((prev) => prev.map((it) => (it.id === qid ? { ...it, pct: 100, status: 'creating' } : it)))
        const res = await authFetch('/api/suggestions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetType,
            targetUserId,
            clientId,
            visibility,
            title,
            description,
            referenceUrl,
            attachments: uploadedList,
            category,
            source,
          }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || data.message || 'Failed to send suggestion')

        setSugQueue((prev) => prev.filter((it) => it.id !== qid))
        setQueueVersion((v) => v + 1)
        const notice = { id: qid, kind: 'team_suggestion', text: `Suggestion "${title}" sent & delivered!` }
        setLastDoneNotice(notice)
        setTimeout(() => {
          setLastDoneNotice((cur) => (cur?.id === qid ? null : cur))
        }, 3500)
      } catch (err) {
        setSugQueue((prev) =>
          prev.map((it) => (it.id === qid ? { ...it, status: 'failed', error: err.message || 'Failed' } : it))
        )
      }
    })()

    return qid
  }

  function dismissTicketQueueItem(id) {
    setTktQueue((prev) => prev.filter((it) => it.id !== id))
  }

  function dismissSuggestionQueueItem(id) {
    setSugQueue((prev) => prev.filter((it) => it.id !== id))
  }

  const activeItems = [...tktQueue, ...sugQueue].filter(
    (q) => q.status === 'uploading' || q.status === 'creating'
  )

  return (
    <UploadQueueContext.Provider
      value={{
        tktQueue,
        sugQueue,
        queueVersion,
        lastDoneNotice,
        enqueueTicket,
        enqueueSuggestion,
        enqueueTeamSuggestion,
        dismissTicketQueueItem,
        dismissSuggestionQueueItem,
      }}
    >
      {children}

      {activeItems.length > 0 && (
        <div
          style={{
            position: 'fixed',
            right: 20,
            bottom: 20,
            zIndex: 9990,
            width: 320,
            maxWidth: '90vw',
            background: '#0f172a',
            color: '#f8fafc',
            borderRadius: 14,
            padding: '12px 14px',
            boxShadow: '0 14px 36px rgba(15, 23, 42, 0.35)',
            border: '1px solid rgba(148, 163, 184, 0.25)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            pointerEvents: 'auto',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#93c5fd' }}>
              <UploadCloud size={14} />
              <span>Background Queue ({activeItems.length})</span>
            </span>
            <span style={{ fontSize: 10.5, color: '#94a3b8' }}>Runs across pages</span>
          </div>
          {activeItems.slice(0, 2).map((q) => (
            <div key={q.id} style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 8, padding: '7px 9px', fontSize: 11.5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {q.fileName || q.title}
                </span>
                <span style={{ fontWeight: 700, color: '#60a5fa', flexShrink: 0 }}>
                  {q.status === 'uploading' ? `${q.pct}%` : 'Saving...'}
                </span>
              </div>
              {q.fileSize > 0 && (
                <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 2 }}>
                  {formatSize((q.fileSize * (q.pct || 0)) / 100)} / {formatSize(q.fileSize)}
                </div>
              )}
              <div style={{ height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.12)', marginTop: 5, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${q.pct}%`, background: '#3b82f6', transition: 'width 0.2s ease' }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </UploadQueueContext.Provider>
  )
}

export function useUploadQueue() {
  return useContext(UploadQueueContext)
}
