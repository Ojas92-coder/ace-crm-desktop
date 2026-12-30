import React, { useRef, useState } from 'react'
import { Film, Image as ImageIcon, Paperclip, Send, X } from 'lucide-react'
import { authFetch } from '../utils/api'
import { uploadFileToCrmDrive } from '../utils/driveUpload'

function getMediaMimeType(file) {
  if (file.type.startsWith('image/') || file.type.startsWith('video/')) return file.type
  const extension = file.name.split('.').pop()?.toLowerCase()
  const types = {
    avif: 'image/avif',
    bmp: 'image/bmp',
    gif: 'image/gif',
    jpeg: 'image/jpeg',
    jpg: 'image/jpeg',
    m4v: 'video/x-m4v',
    mkv: 'video/x-matroska',
    mov: 'video/quicktime',
    mp4: 'video/mp4',
    png: 'image/png',
    webm: 'video/webm',
    webp: 'image/webp',
  }
  return types[extension] || ''
}

function getUploadFile(file) {
  const mimeType = getMediaMimeType(file)
  return file.type === mimeType ? file : new File([file], file.name, { type: mimeType })
}

function createUploadId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

export default function MessageInput({
  onSend = () => {},
  allowAttachments = false,
  clientName = '',
  conversationTitle = 'Client conversation',
  clientId = null,
}) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [attachments, setAttachments] = useState([])
  const [uploadJobs, setUploadJobs] = useState([])
  const [error, setError] = useState('')
  const fileInputRef = useRef(null)

  function handleFilesSelected(event) {
    const selectedFiles = Array.from(event.target.files || [])
    event.target.value = ''
    if (selectedFiles.length === 0) return
    const validFiles = selectedFiles.filter((file) => getMediaMimeType(file))
    const availableSlots = Math.max(0, 10 - attachments.length)
    setAttachments((prev) => [
      ...prev,
      ...validFiles.slice(0, availableSlots).map((file) => ({ file, uploadId: createUploadId() })),
    ])
    if (validFiles.length !== selectedFiles.length) setError('Only image and video files can be attached.')
    else if (validFiles.length > availableSlots) setError('You can attach up to 10 media files per message.')
    else setError('')
  }

  async function uploadMessageAttachment(job) {
    setUploadJobs((prev) =>
      prev.map((item) => item.uploadId === job.uploadId
        ? { ...item, status: 'uploading', pct: 0, error: '' }
        : item)
    )
    try {
      const file = getUploadFile(job.file)
      let uploaded = job.uploaded
      if (!uploaded) {
        const result = await uploadFileToCrmDrive(
          file,
          {
            clientId,
            clientName: job.clientName || clientName,
            taskTitle: job.taskTitle || `Chat - ${conversationTitle}`,
          },
          (progress) => {
            const pct = typeof progress === 'number' ? progress : Number(progress?.pct || 0)
            setUploadJobs((prev) =>
              prev.map((item) => item.uploadId === job.uploadId ? { ...item, pct } : item)
            )
          }
        )
        const driveFileId = result?.driveFileId || result?.fileId || null
        const dbMediaUid = result?.dbMediaUid || null
        const dbStreamUrl = result?.dbStreamUrl || null
        const url = dbStreamUrl || result?.url || result?.driveUrl || null
        if (!driveFileId && !url) throw new Error(`Drive upload did not return a file reference for ${file.name}`)
        uploaded = {
          uploadId: job.uploadId,
          status: 'complete',
          driveFileId,
          mediaUid: result?.mediaUid || null,
          dbMediaUid,
          dbStreamUrl,
          url,
          filename: result.originalName || result.filename || file.name,
          originalName: file.name,
          size: result.size || file.size,
          mimetype: getMediaMimeType(file),
        }
        setUploadJobs((prev) =>
          prev.map((item) => item.uploadId === job.uploadId ? { ...item, uploaded } : item)
        )
      }
      const response = await authFetch(
        `/api/clients/${job.clientId}/portal-messages/${job.messageId}/attachments/${encodeURIComponent(job.uploadId)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            attachment: uploaded,
          }),
        }
      )
      if (!response.ok) {
        const body = await response.json().catch(() => ({}))
        throw new Error(body.message || `Could not finish uploading ${file.name}`)
      }
      setUploadJobs((prev) => prev.filter((item) => item.uploadId !== job.uploadId))
    } catch (uploadError) {
      try {
        const statusResponse = await authFetch(
          `/api/clients/${job.clientId}/portal-messages/${job.messageId}/attachments/${encodeURIComponent(job.uploadId)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'failed' }),
          }
        )
        if (!statusResponse.ok) throw new Error('The server could not save the failed upload status')
      } catch (statusError) {
        console.error('Unable to update failed chat upload status:', statusError)
      }
      setUploadJobs((prev) =>
        prev.map((item) => item.uploadId === job.uploadId
          ? { ...item, status: 'failed', error: uploadError.message || 'Upload failed' }
          : item)
      )
    }
  }

  function retryMessageAttachment(uploadId) {
    const job = uploadJobs.find((item) => item.uploadId === uploadId)
    if (job?.status === 'failed') void uploadMessageAttachment(job)
  }

  async function uploadMessageAttachmentBatch(jobs) {
    for (const job of jobs) {
      await uploadMessageAttachment(job)
    }
  }

  async function submit(event) {
    event.preventDefault()
    if ((!text.trim() && attachments.length === 0) || sending) return
    setSending(true)
    setError('')
    try {
      const pendingAttachments = attachments.map(({ file, uploadId }) => ({
        uploadId,
        filename: file.name,
        originalName: file.name,
        size: file.size,
        mimetype: getMediaMimeType(file),
        status: 'uploading',
      }))
      const sent = await onSend(text.trim(), pendingAttachments)
      if (attachments.length > 0 && !sent?.messageId) {
        throw new Error('The chat message was sent without an upload reference; please refresh before retrying.')
      }
      if (sent !== false) {
        const messageId = sent?.messageId
        const jobs = attachments.map(({ file, uploadId }) => ({
          file,
          uploadId,
          messageId,
          clientId,
          clientName,
          taskTitle: `Chat - ${conversationTitle}`,
        }))
        setText('')
        setAttachments([])
        if (messageId && clientId && jobs.length > 0) {
          setUploadJobs((prev) => [...prev, ...jobs.map((job) => ({ ...job, status: 'queued', pct: 0 }))])
          void uploadMessageAttachmentBatch(jobs)
        }
      }
    } catch (sendError) {
      setError(sendError.message || 'Unable to send this message')
      console.error('Message send failed:', sendError)
    } finally {
      setSending(false)
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey && !sending) {
      event.preventDefault()
      submit(event)
    }
  }

  return (
    <form className={`msg-input${allowAttachments ? ' msg-input-with-media' : ''}`} onSubmit={submit}>
      {allowAttachments && (
        <>
          {error && <p className="msg-input-error" role="alert">{error}</p>}
          {attachments.length > 0 && (
            <div className="msg-input-attachments">
              {attachments.map((item, index) => (
                <div key={`${item.file.name}-${index}`}>
                  {getMediaMimeType(item.file).startsWith('video/') ? <Film size={14} /> : <ImageIcon size={14} />}
                  <span title={item.file.name}>{item.file.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((_, itemIndex) => itemIndex !== index))}
                    disabled={sending}
                    aria-label={`Remove ${item.file.name}`}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {uploadJobs.length > 0 && (
            <div className="msg-input-upload-progress" role="status">
              {uploadJobs.map((job) => (
                <div key={job.uploadId}>
                  <span>
                    {job.status === 'failed'
                      ? `Could not send: ${job.file.name}`
                      : job.status === 'queued'
                      ? `Waiting to send: ${job.file.name}`
                      : `Sending ${job.file.name}`}
                  </span>
                  {job.status === 'failed' ? (
                    <button type="button" onClick={() => retryMessageAttachment(job.uploadId)}>Retry</button>
                  ) : <strong>{job.status === 'queued' ? 'Queued' : `${job.pct}%`}</strong>}
                </div>
              ))}
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            multiple
            hidden
            onChange={handleFilesSelected}
          />
        </>
      )}
      <div className="msg-input-row">
        {allowAttachments && (
          <button
            type="button"
            className="msg-input-attach"
            onClick={() => fileInputRef.current?.click()}
            disabled={sending || attachments.length >= 10}
            title="Attach images or videos"
            aria-label="Attach images or videos"
          >
            <Paperclip size={17} />
          </button>
        )}
        <input
          type="text"
          value={text}
          onChange={event => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={allowAttachments ? 'Message the client... (Press Enter to send)' : 'Type your message... (Press Enter to send)'}
          disabled={sending}
        />
        <button
          type="submit"
          disabled={(!text.trim() && attachments.length === 0) || sending}
          className="btn-msg-send"
          title="Send message"
        >
          <Send size={15} strokeWidth={2.4} />
          <span>{sending ? 'Sending' : 'Send'}</span>
        </button>
      </div>
    </form>
  )
}
