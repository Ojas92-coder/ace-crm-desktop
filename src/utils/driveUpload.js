import { authFetch, resolveUrl } from './api'
import { getAuth } from './auth'

const CHUNK_SIZE = 8 * 1024 * 1024 // 8 MB (exact multiple of 256 KB for Google Drive resumable upload)
const DOWNLOAD_CHUNK_SIZE = 4 * 1024 * 1024 // 4 MB chunks for break-free in-CRM downloads

export function buildAuthenticatedDriveStreamUrl(driveId, fileName = '') {
  const token = getAuth()?.accessToken || getAuth()?.token || ''
  const path = `/api/drive/stream/${encodeURIComponent(driveId)}?token=${encodeURIComponent(token)}${
    fileName ? `&name=${encodeURIComponent(fileName)}` : ''
  }`
  return resolveUrl(path)
}

export function buildAuthenticatedDbStreamUrl(mediaUid, fileName = '') {
  const token = getAuth()?.accessToken || getAuth()?.token || ''
  const path = `/api/drive/db-stream/${encodeURIComponent(mediaUid)}?token=${encodeURIComponent(token)}${
    fileName ? `&name=${encodeURIComponent(fileName)}` : ''
  }`
  return resolveUrl(path)
}

async function cancelUploadSession(mediaUid) {
  if (!mediaUid) return
  try {
    await authFetch(`/api/drive/resumable/${encodeURIComponent(mediaUid)}`, { method: 'DELETE' })
  } catch {
    // The upload is already cancelled locally; cleanup is best effort.
  }
}

/**
 * Download a file directly inside the CRM in 4 MB Range chunks with automatic retries,
 * avoiding redirects to Google Drive and preventing broken large-file downloads.
 */
export async function downloadFileInChunks({ driveId, url, fileName = 'download', onProgress = null }) {
  const endpoint = driveId
    ? `/api/drive/stream/${encodeURIComponent(driveId)}?name=${encodeURIComponent(fileName)}`
    : url

  if (!endpoint) throw new Error('Download URL not available')

  // Probe first chunk (bytes 0 - 4MB) to discover total file size from Content-Range
  const probeFirstChunk = async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await authFetch(endpoint, {
          headers: { Range: `bytes=0-${DOWNLOAD_CHUNK_SIZE - 1}` },
        })
        if (!res.ok && res.status !== 206) {
          const errJson = await res.json().catch(() => ({}))
          throw new Error(errJson.message || errJson.error || `Download failed (${res.status})`)
        }
        return res
      } catch (err) {
        if (attempt === 2) throw err
      }
    }
  }

  const firstRes = await probeFirstChunk()
  const contentRange = firstRes.headers.get('content-range') || ''
  const totalMatch = contentRange.match(/\/(\d+)$/)
  const totalBytes = totalMatch ? Number(totalMatch[1]) : 0
  const firstBlob = await firstRes.blob()

  const chunks = [firstBlob]

  if (firstRes.status === 206 && totalBytes > firstBlob.size) {
    let offset = firstBlob.size
    if (onProgress) {
      onProgress({
        pct: Math.min(99, Math.round((offset / totalBytes) * 100)),
        loadedBytes: offset,
        totalBytes,
      })
    }

    while (offset < totalBytes) {
      const end = Math.min(offset + DOWNLOAD_CHUNK_SIZE - 1, totalBytes - 1)
      let partBlob = null
      let lastErr = null

      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await authFetch(endpoint, {
            headers: { Range: `bytes=${offset}-${end}` },
          })
          if (!res.ok && res.status !== 206) {
            throw new Error(`Chunk download failed (${res.status})`)
          }
          partBlob = await res.blob()
          lastErr = null
          break
        } catch (err) {
          lastErr = err
        }
      }
      if (lastErr) throw lastErr

      chunks.push(partBlob)
      offset += partBlob.size || (end - offset + 1)
      if (onProgress) {
        onProgress({
          pct: Math.min(99, Math.round((offset / totalBytes) * 100)),
          loadedBytes: offset,
          totalBytes,
        })
      }
    }
  }

  const finalBlob = new Blob(chunks, { type: firstBlob.type || 'application/octet-stream' })
  const objectUrl = URL.createObjectURL(finalBlob)
  const a = document.createElement('a')
  a.href = objectUrl
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10000)
  if (onProgress) {
    const finalSize = totalBytes || finalBlob.size
    onProgress({ pct: 100, loadedBytes: finalSize, totalBytes: finalSize })
  }
}

/**
 * Upload through Google Drive resumable chunks when Apps Script is configured;
 * the CRM database stores only metadata and Drive references.
 */
export async function uploadFileToCrmDrive(file, meta = {}, onProgress = null, options = {}) {
  const mimeType = file.type || 'application/octet-stream'
  const signal = options?.signal

  // 1. Initialize upload session
  const initRes = await authFetch('/api/drive/resumable/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: file.name,
      mimeType,
      fileSize: file.size,
      clientName: meta.clientName || '',
      taskTitle: meta.taskTitle || '',
      clientId: meta.clientId || null,
      driveStage: meta.driveStage || 'raw_footage',
    }),
    signal,
  })
  const initData = await initRes.json().catch(() => ({}))
  if (!initRes.ok) {
    throw new Error(initData.error || initData.message || 'Failed to initialize upload')
  }

  // Never fall back to storing file bytes in MySQL.
  if (initData.mode === 'local' && initData.mediaUid) {
    await cancelUploadSession(initData.mediaUid)
    throw new Error('Google Drive is not configured for file uploads')
  }

  // If Apps Script resumable upload is unavailable, use the service-account Drive route.
  if (initData.mode !== 'apps_script_resumable' || !initData.uploadUrl) {
    const fd = new FormData()
    fd.append('file', file)
    if (initData.mediaUid) fd.append('mediaUid', initData.mediaUid)
    if (meta.clientId) fd.append('clientId', String(meta.clientId))
    fd.append('driveStage', meta.driveStage || 'raw_footage')
    try {
      const upRes = await authFetch('/api/drive/upload', { method: 'POST', body: fd, signal })
      const upData = await upRes.json().catch(() => ({}))
      if (!upRes.ok) throw new Error(upData.error || upData.message || 'File upload failed')
      if (!upData.file?.driveFileId && !upData.file?.fileId) {
        throw new Error('Google Drive did not return a file ID')
      }
      if (onProgress) onProgress(100)
      return upData.file
    } catch (uploadError) {
      await cancelUploadSession(initData.mediaUid)
      throw uploadError
    }
  }

  // 2. Upload 8 MB chunks via backend proxy to Google Drive Resumable Session
  try {
  const totalSize = file.size
  let offset = 0
  let completedFileId = null

  while (offset < totalSize) {
    const end = Math.min(offset + CHUNK_SIZE, totalSize)
    const chunkBlob = file.slice(offset, end)
    const contentRange = `bytes ${offset}-${end - 1}/${totalSize}`

    let chunkJson = null
    let lastErr = null
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const chunkRes = await authFetch('/api/drive/resumable/chunk', {
          method: 'PUT',
          headers: {
            'Content-Type': mimeType,
            'Content-Range': contentRange,
            'x-upload-url': initData.uploadUrl,
            ...(initData.mediaUid ? { 'x-media-uid': initData.mediaUid } : {}),
          },
          body: chunkBlob,
          signal,
        })
        chunkJson = await chunkRes.json().catch(() => ({}))
        if (!chunkRes.ok) {
          throw new Error(chunkJson.error || chunkJson.message || `Chunk upload failed (${chunkRes.status})`)
        }
        lastErr = null
        break
      } catch (err) {
        lastErr = err
        if (signal?.aborted || err.name === 'AbortError') break
      }
    }
    if (lastErr) throw lastErr

    if (chunkJson?.done && chunkJson?.fileId) {
      completedFileId = chunkJson.fileId
    }

    offset = end
    if (onProgress) {
      onProgress(Math.min(99, Math.round((offset / totalSize) * 100)))
    }
  }

  if (!completedFileId) {
    throw new Error('Upload finished without Google Drive file ID')
  }

  // 3. Finalize sharing & log to Google Sheet via Apps Script
  const completeRes = await authFetch('/api/drive/resumable/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileId: completedFileId,
      fileName: file.name,
      fileSize: file.size,
      mimeType,
      clientName: meta.clientName || '',
      taskTitle: meta.taskTitle || '',
      clientId: meta.clientId || null,
      driveStage: meta.driveStage || 'raw_footage',
      mediaUid: initData.mediaUid || '',
    }),
    signal,
  })
  const completeData = await completeRes.json().catch(() => ({}))
  if (!completeRes.ok) {
    throw new Error(completeData.error || completeData.message || 'Failed to finalize Drive upload')
  }
  if (onProgress) onProgress(100)
  return completeData.file
  } catch (driveError) {
    if (signal?.aborted || driveError.name === 'AbortError') {
      await cancelUploadSession(initData.mediaUid)
      throw driveError
    }
    await cancelUploadSession(initData.mediaUid)
    throw driveError
  }
}
