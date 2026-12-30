import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Sparkles,
  Calendar,
  Upload,
  CheckCircle2,
  Play,
  Square,
  ArrowRight,
  Trash2,
  Globe
} from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import { uploadFileToCrmDrive } from '../utils/driveUpload'
import TaskAttachmentsBar, { formatFileSize } from '../components/TaskAttachmentsBar'
import './my-work.css'

function formatDueText(task) {
  if (!task) return 'No due date'
  if (task.is_escalation && task.sla_due_at) {
    const diffMs = new Date(task.sla_due_at).getTime() - Date.now()
    if (diffMs <= 0) return 'Escalation · Overdue'
    const hrs = Math.floor(diffMs / 3600000)
    const mins = Math.floor((diffMs % 3600000) / 60000)
    return `Escalation · ${hrs}h ${mins}m left`
  }
  if (task.is_escalation) {
    return 'Escalation · Priority action'
  }
  const raw = task.due_date || task.dueDate
  if (!raw) return 'No due date'
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return 'No due date'
  const todayStr = new Date().toISOString().slice(0, 10)
  const taskStr = d.toISOString().slice(0, 10)
  const timeStr = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (taskStr === todayStr) {
    return `Due today, ${timeStr}`
  }
  return d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
}

function isUrgentDue(task) {
  if (!task) return false
  if (task.is_escalation) return true
  const raw = task.due_date || task.dueDate
  if (!raw) return false
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return false
  const todayStr = new Date().toISOString().slice(0, 10)
  return d.toISOString().slice(0, 10) <= todayStr && task.board_column !== 'done'
}

function getTaskStatusMeta(task) {
  const st = String(task?.status || '').toLowerCase()
  const col = String(task?.board_column || '').toLowerCase()
  if (col === 'done' || ['completed', 'done', 'approved', 'published'].includes(st)) {
    return { key: 'done', label: 'Done', cls: 'st-done' }
  }
  if (col === 'in_review' || st === 'in_review') {
    return { key: 'in_review', label: 'In review', cls: 'st-review' }
  }
  if (col === 'changes_needed' || st === 'rejected' || st === 'changes_requested' || st === 'changes') {
    return { key: 'changes', label: 'Changes', cls: 'st-changes' }
  }
  if (col === 'in_progress' || st === 'in_progress') {
    return { key: 'in_progress', label: 'In progress', cls: 'st-progress' }
  }
  return { key: 'todo', label: 'To do', cls: 'st-todo' }
}

function shortenLink(url) {
  if (!url) return ''
  return String(url).replace(/^https?:\/\//i, '').slice(0, 34) + (url.length > 42 ? '…' : '')
}

export default function MyWork({ collapsed }) {
  const navigate = useNavigate()
  const currentUser = auth.getUser()

  const [tasks, setTasks] = useState([])
  const [meta, setMeta] = useState({
    managerName: 'Operations Lead',
    departmentName: currentUser?.department || '',
    contentCalendar: null,
  })
  const [loading, setLoading] = useState(true)
  const [kpiFilter, setKpiFilter] = useState('all') // 'all' | 'assigned' | 'escalation' | 'due_today' | 'in_review' | 'done_today'
  const [selectedTaskId, setSelectedTaskId] = useState(null)

  const [aiPrompt, setAiPrompt] = useState('')
  const [driveLinkInput, setDriveLinkInput] = useState('')
  const [changeNotes, setChangeNotes] = useState({})
  const [includeOldMap, setIncludeOldMap] = useState({})
  const [submissionQueue, setSubmissionQueue] = useState([])
  const [dragOver, setDragOver] = useState(false)
  const [uploadFeedback, setUploadFeedback] = useState('')
  const [busyId, setBusyId] = useState(null)

  const fileInputRef = useRef(null)
  const driveInputRef = useRef(null)
  const queueRef = useRef([])
  queueRef.current = submissionQueue

  async function loadMyWork(silent = false) {
    if (!silent) setLoading(true)
    try {
      const res = await authFetch('/api/tasks/my-work')
      if (!res.ok) throw new Error('Failed to load My Work')
      const data = await res.json()
      const list = data?.sections?.tasks || data?.tasks || []
      const arr = Array.isArray(list) ? list : []
      setTasks(arr)
      setMeta({
        managerName: data?.managerName || 'Operations Lead',
        departmentName: data?.departmentName || currentUser?.department || '',
        contentCalendar: data?.contentCalendar || null,
      })

      const activeCount = Array.isArray(data?.assigned)
        ? data.assigned.length
        : arr.filter((t) => {
            const st = getTaskStatusMeta(t).key
            return st !== 'done' && st !== 'in_review'
          }).length
      window.dispatchEvent(new CustomEvent('ace-mywork-updated', { detail: { count: activeCount } }))

      setSelectedTaskId((prev) => {
        if (
          prev &&
          arr.some((t) => {
            const st = getTaskStatusMeta(t).key
            return (t._id || t.id) === prev && (kpiFilter === 'in_review' ? st === 'in_review' : st !== 'done' && st !== 'in_review')
          })
        ) {
          return prev
        }
        const firstActive =
          arr.find((t) => {
            const st = getTaskStatusMeta(t).key
            return st !== 'done' && st !== 'in_review'
          }) || null
        return firstActive ? firstActive._id || firstActive.id : null
      })
    } catch (err) {
      console.error('MyWork load error:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadMyWork()
    const timer = setInterval(() => loadMyWork(true), 15000)
    return () => clearInterval(timer)
  }, [])

  const kpis = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10)
    let assigned = 0
    let escalation = 0
    let dueToday = 0
    let inReview = 0
    let doneToday = 0

    for (const t of tasks) {
      const st = getTaskStatusMeta(t).key
      if (st !== 'done' && st !== 'in_review') assigned += 1
      if (t.is_escalation && st !== 'done' && st !== 'in_review') escalation += 1
      if (st === 'in_review') inReview += 1
      const rawDue = t.due_date || t.dueDate
      if (rawDue && !Number.isNaN(new Date(rawDue).getTime())) {
        if (
          new Date(rawDue).toISOString().slice(0, 10) === todayStr &&
          st !== 'done' &&
          st !== 'in_review'
        ) {
          dueToday += 1
        }
      }
      const doneAt = t.completed_at || t.approved_at
      if (doneAt && !Number.isNaN(new Date(doneAt).getTime())) {
        if (new Date(doneAt).toISOString().slice(0, 10) === todayStr) {
          doneToday += 1
        }
      }
    }
    return { assigned, escalation, dueToday, inReview, doneToday }
  }, [tasks])

  const sortedAndFilteredTasks = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10)
    const filtered = tasks.filter((t) => {
      const st = getTaskStatusMeta(t).key
      if (kpiFilter === 'assigned') return st !== 'done' && st !== 'in_review'
      if (kpiFilter === 'escalation') return Boolean(t.is_escalation) && st !== 'done' && st !== 'in_review'
      if (kpiFilter === 'due_today') {
        const raw = t.due_date || t.dueDate
        return (
          raw &&
          new Date(raw).toISOString().slice(0, 10) === todayStr &&
          st !== 'done' &&
          st !== 'in_review'
        )
      }
      if (kpiFilter === 'in_review') return st === 'in_review'
      if (kpiFilter === 'done_today') {
        const doneAt = t.completed_at || t.approved_at
        return doneAt && new Date(doneAt).toISOString().slice(0, 10) === todayStr
      }
      return st !== 'done' && st !== 'in_review'
    })

    return [...filtered].sort((a, b) => {
      const aEsc = a.is_escalation ? 1 : 0
      const bEsc = b.is_escalation ? 1 : 0
      if (aEsc !== bEsc) return bEsc - aEsc
      return (b.id || 0) - (a.id || 0)
    })
  }, [tasks, kpiFilter])

  const selectedTask = useMemo(() => {
    return (
      tasks.find((t) => (t._id || t.id) === selectedTaskId) ||
      sortedAndFilteredTasks[0] ||
      null
    )
  }, [tasks, selectedTaskId, sortedAndFilteredTasks])

  function handleAskAiSubmit(e) {
    e.preventDefault()
    const q = aiPrompt.trim()
    if (!q) {
      window.dispatchEvent(new CustomEvent('ace-ai:open'))
      return
    }
    window.dispatchEvent(
      new CustomEvent('ace-ai:open', { detail: { prompt: q, autoSubmit: true } })
    )
    setAiPrompt('')
  }

  async function submitDeliverableToTask(
    task,
    { driveUrl, driveFileId, mediaUid, fileName, fileSizeBytes, changeNote, includeOldVideo }
  ) {
    const tid = task._id || task.id
    const res = await authFetch(`/api/tasks/${tid}/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        driveUrl,
        driveFileId: driveFileId || null,
        mediaUid: mediaUid || null,
        fileName: fileName || 'Deliverable',
        fileSizeBytes: Number(fileSizeBytes || 0),
        changeNote: changeNote || '',
        includeOldVideo: includeOldVideo !== false,
        driveStage: 'in_review',
        moveToReview: true,
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(data.error || data.message || 'Failed to attach upload to task')
    }
    window.dispatchEvent(new Event('ace-approvals-updated'))
    return data
  }

  async function handleDeleteUploadedVideo(taskId, uploadId, fileName) {
    if (!window.confirm(`Delete "${fileName}" from this task?`)) return
    setBusyId(taskId)
    try {
      const res = await authFetch(`/api/tasks/${taskId}/uploads/${uploadId}`, {
        method: 'DELETE',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to delete video')
      await loadMyWork(true)
    } catch (err) {
      setUploadFeedback(`Error: ${err.message || 'Delete failed'}`)
    } finally {
      setBusyId(null)
    }
  }

  function updateQueueJob(jobId, patch) {
    setSubmissionQueue((prev) => prev.map((j) => (j.id === jobId ? { ...j, ...patch } : j)))
  }

  async function handleFileSelected(file) {
    if (!file || !selectedTask) return
    const taskSnapshot = selectedTask
    const tid = taskSnapshot._id || taskSnapshot.id
    const jobId = `${tid}-${Date.now()}`

    const newJob = {
      id: jobId,
      taskId: tid,
      taskTitle: taskSnapshot.title || 'Untitled Task',
      clientName: taskSnapshot.clientId?.name || taskSnapshot.client_name || 'Internal',
      fileName: file.name,
      fileSize: file.size,
      pct: 2,
      status: 'uploading', // 'uploading' | 'uploaded' | 'submitting' | 'done' | 'failed'
      queuedSubmit: false,
      changeNote: '',
      driveUrl: '',
      driveFileId: null,
      error: '',
    }

    setSubmissionQueue((prev) => [
      newJob,
      ...prev.filter((j) => !(j.taskId === tid && j.status === 'uploaded' && !j.queuedSubmit)),
    ])
    setUploadFeedback('')

    try {
      const uploaded = await uploadFileToCrmDrive(
        file,
        {
          clientId: taskSnapshot.clientId?.id || taskSnapshot.client_id || null,
          clientName: newJob.clientName,
          taskTitle: newJob.taskTitle,
          driveStage: 'in_review',
        },
        (pct) => updateQueueJob(jobId, { pct })
      )

      const driveUrl = uploaded.webViewLink || uploaded.previewUrl || uploaded.url
      const fileName = uploaded.originalName || uploaded.filename || file.name
      const driveFileId = uploaded.driveFileId || uploaded.id || null
      const mediaUid = uploaded.mediaUid || null

      const latestJob = queueRef.current.find((j) => j.id === jobId)
      if (latestJob?.queuedSubmit) {
        updateQueueJob(jobId, { status: 'submitting', pct: 100, driveUrl, driveFileId, mediaUid, fileName })
        await submitDeliverableToTask(taskSnapshot, {
          driveUrl,
          driveFileId,
          mediaUid,
          fileName,
          fileSizeBytes: newJob.fileSize,
          changeNote: latestJob.changeNote || '',
          includeOldVideo: latestJob.includeOldVideo,
        })
        updateQueueJob(jobId, { status: 'done', pct: 100 })
        await loadMyWork(true)
        setTimeout(() => {
          setSubmissionQueue((prev) => prev.filter((x) => x.id !== jobId))
        }, 5000)
      } else {
        updateQueueJob(jobId, { status: 'uploaded', pct: 100, driveUrl, driveFileId, mediaUid, fileName })
      }
    } catch (err) {
      updateQueueJob(jobId, { status: 'failed', error: err.message || 'Upload failed' })
    }
  }

  async function handleSubmitForApproval(e) {
    if (e) e.preventDefault()
    if (!selectedTask) return
    const tid = selectedTask._id || selectedTask.id
    const note = (changeNotes[tid] || '').trim()

    const activeUploadJob = submissionQueue.find(
      (j) => j.taskId === tid && j.status === 'uploading'
    )
    const finishedUploadJob = submissionQueue.find(
      (j) => j.taskId === tid && j.status === 'uploaded'
    )
    const manualLink = driveLinkInput.trim()

    if (!note) {
      setUploadFeedback('Error: Please describe what you updated or changed in this task.')
      return
    }

    // If still uploading in background, queue it so user doesn't have to wait!
    const includeOldVideo = includeOldMap[tid] !== false
    if (activeUploadJob) {
      updateQueueJob(activeUploadJob.id, {
        queuedSubmit: true,
        changeNote: note,
        includeOldVideo,
      })
      setChangeNotes((prev) => ({ ...prev, [tid]: '' }))
      setDriveLinkInput('')
      setUploadFeedback(
        `Queued! "${activeUploadJob.fileName}" is uploading in the background and will auto-send to Approvals at 100%.`
      )
      return
    }

    const url = finishedUploadJob?.driveUrl || manualLink || null
    const fileId = finishedUploadJob?.driveFileId || null
    const fileName = url
      ? finishedUploadJob?.fileName || `${selectedTask.title || 'Work'} (Deliverable)`
      : null

    setBusyId(tid)
    setUploadFeedback('')
    try {
      if (finishedUploadJob) {
        updateQueueJob(finishedUploadJob.id, { status: 'submitting', changeNote: note })
      }
      await submitDeliverableToTask(selectedTask, {
        driveUrl: url,
        driveFileId: fileId,
        mediaUid: finishedUploadJob?.mediaUid || null,
        fileName,
        fileSizeBytes: finishedUploadJob?.fileSize || 0,
        changeNote: note,
        includeOldVideo,
      })
      if (finishedUploadJob) {
        updateQueueJob(finishedUploadJob.id, { status: 'done' })
        setTimeout(() => {
          setSubmissionQueue((prev) => prev.filter((x) => x.id !== finishedUploadJob.id))
        }, 5000)
      }
      setDriveLinkInput('')
      setChangeNotes((prev) => ({ ...prev, [tid]: '' }))
      setUploadFeedback('Submitted! Moved to Creative Approvals (Step 1 · Manager Review).')
      await loadMyWork(true)
    } catch (err) {
      if (finishedUploadJob) {
        updateQueueJob(finishedUploadJob.id, { status: 'failed', error: err.message })
      }
      setUploadFeedback(`Error: ${err.message || 'Failed to send for approval'}`)
    } finally {
      setBusyId(null)
    }
  }

  async function handleStatusChange(task, nextStatus, nextColumn) {
    const tid = task._id || task.id
    setBusyId(tid)
    try {
      const res = await authFetch(`/api/tasks/${tid}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          boardColumn: nextColumn,
          ...(nextColumn === 'done' ? { completionRemark: 'Completed from My Work' } : {}),
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || err.message || 'Update failed')
      }
      await loadMyWork(true)
    } catch (err) {
      alert(err.message || 'Failed to update task')
    } finally {
      setBusyId(null)
    }
  }

  const userName = currentUser?.name || currentUser?.username || 'Team Member'
  const deptLabel = meta.departmentName ? `${meta.departmentName} department` : 'Operations department'
  const cc = meta.contentCalendar
  const ccMonth = cc?.monthLabel || new Date().toLocaleString('en-US', { month: 'long' })
  const ccNextDate = cc?.nextItem?.shoot_or_post_date
    ? new Date(cc.nextItem.shoot_or_post_date).toLocaleDateString([], { weekday: 'short', day: 'numeric' })
    : ''

  return (
    <div className={`mw-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* Header Row */}
      <header className="mw-header">
        <div className="mw-header-left">
          <h1>My work</h1>
          <p className="mw-subtitle">
            {userName} · {deptLabel} · Manager: {meta.managerName} · showing your assigned tasks only
          </p>
        </div>

        <form className="mw-ask-ai-bar" onSubmit={handleAskAiSubmit}>
          <Sparkles size={15} color="#7c3aed" />
          <input
            type="text"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder='Ask AI — "Send the Bressan reel for review"'
          />
          <button type="submit" className="mw-ask-ai-btn">
            Ask
          </button>
        </form>
      </header>

      {/* 5 KPI Cards */}
      <section className="mw-kpi-row">
        <button
          type="button"
          className={`mw-kpi-card ${kpiFilter === 'assigned' ? 'is-active' : ''}`}
          onClick={() => setKpiFilter((p) => (p === 'assigned' ? 'all' : 'assigned'))}
        >
          <span className="mw-kpi-label">Assigned</span>
          <div className="mw-kpi-value-row">
            <span className="mw-kpi-value">{kpis.assigned}</span>
            {kpis.assigned > 0 && <span className="mw-kpi-dot" />}
          </div>
        </button>

        <button
          type="button"
          className={`mw-kpi-card kpi-escalation ${kpiFilter === 'escalation' ? 'is-active' : ''}`}
          onClick={() => setKpiFilter((p) => (p === 'escalation' ? 'all' : 'escalation'))}
        >
          <span className="mw-kpi-label">Escalation</span>
          <div className="mw-kpi-value-row">
            <span className="mw-kpi-value">{kpis.escalation}</span>
          </div>
        </button>

        <button
          type="button"
          className={`mw-kpi-card ${kpiFilter === 'due_today' ? 'is-active' : ''}`}
          onClick={() => setKpiFilter((p) => (p === 'due_today' ? 'all' : 'due_today'))}
        >
          <span className="mw-kpi-label">Due today</span>
          <div className="mw-kpi-value-row">
            <span className="mw-kpi-value">{kpis.dueToday}</span>
          </div>
        </button>

        <button
          type="button"
          className={`mw-kpi-card ${kpiFilter === 'in_review' ? 'is-active' : ''}`}
          onClick={() => setKpiFilter((p) => (p === 'in_review' ? 'all' : 'in_review'))}
        >
          <span className="mw-kpi-label">In review</span>
          <div className="mw-kpi-value-row">
            <span className="mw-kpi-value">{kpis.inReview}</span>
          </div>
        </button>

        <button
          type="button"
          className={`mw-kpi-card kpi-done ${kpiFilter === 'done_today' ? 'is-active' : ''}`}
          onClick={() => setKpiFilter((p) => (p === 'done_today' ? 'all' : 'done_today'))}
        >
          <span className="mw-kpi-label">Done today</span>
          <div className="mw-kpi-value-row">
            <span className="mw-kpi-value">{kpis.doneToday}</span>
          </div>
        </button>
      </section>

      {/* Content Calendar Banner */}
      <div className="mw-calendar-banner">
        <div className="mw-calendar-left">
          <Calendar size={16} />
          <span>
            <strong>Client reports</strong>{' '}
            {cc && cc.total > 0 ? (
              <>
                {cc.total} items assigned to you in {ccMonth} · {cc.notDone} not done
                {cc.nextItem ? ` (${ccNextDate} · ${cc.nextItem.title})` : ''}
              </>
            ) : (
              <>No client report items scheduled for {ccMonth} yet</>
            )}
          </span>
        </div>
        <button
          type="button"
          className="mw-calendar-link"
          onClick={() => navigate('/ace/content-calendar')}
        >
          <span>Open sheet</span>
          <ArrowRight size={14} />
        </button>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="mw-workspace">
        {/* Left Column: My tasks */}
        <div>
          <div className="mw-tasks-header">
            <h2>
              {kpiFilter === 'in_review'
                ? 'In review (Sent to Approvals)'
                : kpiFilter === 'done_today'
                ? 'Done today'
                : 'My tasks'}
            </h2>
            <span className="mw-tasks-hint">
              {kpiFilter === 'in_review'
                ? 'Currently in approval pipeline'
                : 'Escalations always appear first'}
            </span>
          </div>

          {loading ? (
            <div className="mw-task-card" style={{ justifyContent: 'center', padding: 36 }}>
              <span className="mw-client-name">Loading your assigned tasks...</span>
            </div>
          ) : sortedAndFilteredTasks.length === 0 ? (
            <div className="mw-task-card" style={{ justifyContent: 'center', padding: 36 }}>
              <span className="mw-client-name">
                {kpiFilter === 'all'
                  ? 'No active tasks assigned to you right now.'
                  : 'No tasks match this filter. Click the KPI card again to show all.'}
              </span>
            </div>
          ) : (
            <div className="mw-task-list">
              {sortedAndFilteredTasks.map((task) => {
                const tid = task._id || task.id
                const isSelected = (selectedTask?._id || selectedTask?.id) === tid
                const stMeta = getTaskStatusMeta(task)
                const clientName = task.clientId?.name || task.client_name || 'Internal'
                const dueText = formatDueText(task)
                const urgent = isUrgentDue(task)
                const hasUpload = Boolean(task.latest_upload_url || Number(task.upload_count) > 0)

                let actionLabel = 'Upload work'
                if (isSelected) actionLabel = 'Selected'
                else if (stMeta.key === 'in_review' || hasUpload) actionLabel = 'View / re-upload'

                return (
                  <div
                    key={tid}
                    className={`mw-task-card ${task.is_escalation ? 'is-escalation' : ''} ${
                      isSelected ? 'is-selected' : ''
                    }`}
                    onClick={() => {
                      setSelectedTaskId(tid)
                      setUploadFeedback('')
                    }}
                  >
                    <div className="mw-task-main">
                      <div className="mw-task-meta-top">
                        {task.is_escalation ? (
                          <span className="mw-esc-badge">
                            ESCALATION · {String(task.priority || 'P0').toUpperCase()}
                          </span>
                        ) : null}
                        <span className="mw-client-name">{clientName}</span>
                        {(task.client_website || task.clientWebsite) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              window.open(task.client_website || task.clientWebsite, '_blank', 'noopener,noreferrer')
                            }}
                            title={task.client_website || task.clientWebsite}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '2px 8px',
                              borderRadius: 999,
                              border: '1px solid rgba(14, 165, 233, 0.3)',
                              background: 'rgba(14, 165, 233, 0.1)',
                              color: '#0284c7',
                              fontSize: 11,
                              fontWeight: 650,
                              cursor: 'pointer',
                            }}
                          >
                            <Globe size={10} />
                            <span>Website</span>
                          </button>
                        )}
                        <span className={`mw-status-pill ${stMeta.cls}`}>{stMeta.label}</span>
                      </div>

                      <h3 className="mw-task-title">{task.title || 'Untitled Task'}</h3>

                      <div className={`mw-task-due ${urgent ? 'is-urgent' : ''}`}>
                        <span>{dueText}</span>
                      </div>

                      {stMeta.key === 'changes' && task.rejection_note && (
                        <div className="mw-rejection-pill">
                          <strong>Changes ({task.rejected_by_name || 'Reviewer'}):</strong> {task.rejection_note}
                        </div>
                      )}

                      {task.latest_upload_url && (
                        <span className="mw-task-link">
                          New upload: {shortenLink(task.latest_upload_name || task.latest_upload_url)}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      className={`mw-card-btn ${isSelected ? 'is-selected' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedTaskId(tid)
                        setUploadFeedback('')
                      }}
                    >
                      {actionLabel}
                    </button>
                  </div>
                )
              })}
            </div>
          )}

          {submissionQueue.length > 0 && (
            <div className="mw-queue-box">
              <div className="mw-tasks-header" style={{ marginTop: 18 }}>
                <h2>Upload & Approval Queue ({submissionQueue.length})</h2>
                <span className="mw-tasks-hint">Auto-submits to Approvals when upload finishes</span>
              </div>
              <div className="mw-queue-list">
                {submissionQueue.map((job) => (
                  <div key={job.id} className={`mw-queue-item st-${job.status}`}>
                    <div className="mw-queue-top">
                      <div>
                        <div className="mw-queue-title">
                          {job.taskTitle} · <span style={{ fontWeight: 500, color: 'var(--muted)' }}>{job.clientName}</span>
                        </div>
                        <div className="mw-queue-file">
                          {job.fileName} ({formatFileSize(job.fileSize)})
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className={`mw-queue-badge st-${job.status}`}>
                          {job.status === 'uploading' && job.queuedSubmit
                            ? `Queued · Uploading ${job.pct}%`
                            : job.status === 'uploading'
                            ? `Uploading ${job.pct}%`
                            : job.status === 'uploaded'
                            ? 'Ready to submit'
                            : job.status === 'submitting'
                            ? 'Sending to Approvals...'
                            : job.status === 'done'
                            ? 'Sent to Approvals ✓'
                            : 'Failed'}
                        </span>
                        {(job.status === 'done' || job.status === 'failed') && (
                          <button
                            type="button"
                            className="mw-queue-dismiss"
                            onClick={() =>
                              setSubmissionQueue((prev) => prev.filter((x) => x.id !== job.id))
                            }
                            title="Dismiss"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </div>
                    {(job.status === 'uploading' || job.status === 'submitting') && (
                      <div className="mw-progress-bar-track" style={{ marginTop: 8 }}>
                        <div className="mw-progress-bar-fill" style={{ width: `${job.pct}%` }} />
                      </div>
                    )}
                    {job.error && (
                      <div style={{ fontSize: 11.5, color: '#dc2626', marginTop: 6 }}>{job.error}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Sticky Upload Panel */}
        <aside className="mw-upload-panel">
          {!selectedTask ? (
            <div style={{ padding: '24px 8px', textAlign: 'center', color: 'var(--muted)' }}>
              Select a task on the left to start work, download assets, or upload your deliverable.
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div>
                  <div className="mw-upload-eyebrow">UPLOAD FOR</div>
                  <h3 className="mw-upload-title">{selectedTask.title || 'Untitled Task'}</h3>
                  <p className="mw-upload-sub">
                    {selectedTask.clientId?.name || selectedTask.client_name || 'Internal'} ·{' '}
                    {formatDueText(selectedTask)}
                  </p>
                </div>

                <div className="mw-panel-actions" style={{ flexShrink: 0 }}>
                  {getTaskStatusMeta(selectedTask).key === 'todo' && (
                    <button
                      type="button"
                      className="mw-btn-choose"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                      disabled={busyId === (selectedTask._id || selectedTask.id)}
                      onClick={() => handleStatusChange(selectedTask, 'in_progress', 'in_progress')}
                    >
                      <Play size={13} />
                      <span>Start task</span>
                    </button>
                  )}
                  {getTaskStatusMeta(selectedTask).key === 'in_progress' && (
                    <button
                      type="button"
                      className="mw-btn-stop"
                      disabled={busyId === (selectedTask._id || selectedTask.id)}
                      onClick={() => handleStatusChange(selectedTask, 'new', 'todo')}
                    >
                      <Square size={12} />
                      <span>Stop task</span>
                    </button>
                  )}
                </div>
              </div>

              {getTaskStatusMeta(selectedTask).key === 'changes' && selectedTask.rejection_note && (
                <div className="mw-rejection-box">
                  <div className="mw-rejection-box-title">
                    Changes Requested by {selectedTask.rejected_by_name || 'Reviewer'}
                  </div>
                  <div>{selectedTask.rejection_note}</div>
                </div>
              )}

              {getTaskStatusMeta(selectedTask).key === 'changes' && selectedTask.original_assignee_id && (
                <div
                  style={{
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    borderRadius: 12,
                    padding: '12px 14px',
                    marginBottom: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ fontSize: 12.5, color: '#1e40af' }}>
                    <strong>Client Change Request:</strong> Forward this back to the assigned specialist employee to make updates.
                  </div>
                  <button
                    type="button"
                    className="mw-btn-choose"
                    style={{ background: '#2563eb', color: '#ffffff', border: 'none' }}
                    disabled={busyId === (selectedTask._id || selectedTask.id)}
                    onClick={async () => {
                      const tid = selectedTask._id || selectedTask.id
                      setBusyId(tid)
                      try {
                        const res = await authFetch(`/api/tasks/${tid}/forward-client-changes`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ assigneeId: selectedTask.original_assignee_id }),
                        })
                        if (res.ok) await loadTasks()
                      } finally {
                        setBusyId(null)
                      }
                    }}
                  >
                    Forward Changes to Specialist
                  </button>
                </div>
              )}

              {(selectedTask.attachments?.length > 0 || selectedTask.attachments_json?.length > 0) && (
                <div style={{ marginBottom: 12 }}>
                  <div className="mw-video-section-hdr">
                    <span>ORIGINAL / BRIEF VIDEO</span>
                    <span className="mw-ver-tag old">OLD / BRIEF</span>
                  </div>
                  <TaskAttachmentsBar
                    attachments={selectedTask.attachments || selectedTask.attachments_json}
                  />
                  <label className="mw-include-old-toggle">
                    <input
                      type="checkbox"
                      checked={includeOldMap[selectedTask._id || selectedTask.id] !== false}
                      onChange={(e) => {
                        const tid = selectedTask._id || selectedTask.id
                        setIncludeOldMap((prev) => ({ ...prev, [tid]: e.target.checked }))
                      }}
                    />
                    <span>Send Old / Original video to next process (Approvals)</span>
                  </label>
                </div>
              )}

              {Array.isArray(selectedTask.uploads) && selectedTask.uploads.length > 0 && (
                <div style={{ marginBottom: 12 }}>
                  <div className="mw-video-section-hdr">
                    <span>SUBMITTED / EDITED VIDEOS ({selectedTask.uploads.length})</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {selectedTask.uploads.map((up, idx) => {
                      const verNum = selectedTask.uploads.length - idx
                      const att = {
                        url: up.drive_url,
                        playUrl: up.drive_file_id
                          ? `https://drive.google.com/uc?export=view&id=${up.drive_file_id}`
                          : up.drive_url,
                        driveFileId: up.drive_file_id,
                        filename: up.file_name,
                        originalName: up.file_name,
                        size: up.file_size_bytes || 0,
                        mimetype: 'link/drive',
                      }
                      return (
                        <div key={up.id} className="mw-upload-ver-row">
                          <span className={`mw-ver-tag ${idx === 0 ? 'new' : 'old'}`}>
                            {idx === 0 ? `NEW · v${verNum}` : `OLD · v${verNum}`}
                          </span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <TaskAttachmentsBar attachments={[att]} compact />
                          </div>
                          <button
                            type="button"
                            className="mw-del-upload-btn"
                            title="Delete this uploaded video"
                            disabled={busyId === (selectedTask._id || selectedTask.id)}
                            onClick={() =>
                              handleDeleteUploadedVideo(
                                selectedTask._id || selectedTask.id,
                                up.id,
                                up.file_name
                              )
                            }
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="video/*,image/*,.pdf,.zip"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) handleFileSelected(file)
                  e.target.value = ''
                }}
              />

              <div
                className={`mw-dropzone ${dragOver ? 'is-dragover' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragOver(true)
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragOver(false)
                  const file = e.dataTransfer?.files?.[0]
                  if (file) handleFileSelected(file)
                }}
              >
                <div className="mw-dropzone-icon">
                  <Upload size={22} />
                </div>
                <p className="mw-dropzone-title">Drag your edited video, image or PDF here (optional)</p>
                <p className="mw-dropzone-hint">Up to 2 GB · or paste a Drive link · or send text response below</p>

                <div className="mw-dropzone-actions">
                  <button
                    type="button"
                    className="mw-btn-choose"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Choose file
                  </button>
                  <button
                    type="button"
                    className="mw-btn-drive"
                    onClick={() => driveInputRef.current?.focus()}
                  >
                    From Google Drive
                  </button>
                </div>

                {(() => {
                  const tid = selectedTask._id || selectedTask.id
                  const activeJob = submissionQueue.find(
                    (j) =>
                      j.taskId === tid &&
                      !j.queuedSubmit &&
                      (j.status === 'uploading' || j.status === 'uploaded')
                  )
                  if (!activeJob) return null
                  return (
                    <div className="mw-upload-progress">
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {activeJob.fileName} ({formatFileSize(activeJob.fileSize)})
                        </span>
                        <span>
                          {activeJob.status === 'uploaded' ? '100% Ready' : `${activeJob.pct}%`}
                        </span>
                      </div>
                      <div className="mw-progress-bar-track">
                        <div
                          className="mw-progress-bar-fill"
                          style={{
                            width: `${activeJob.pct}%`,
                            background: activeJob.status === 'uploaded' ? '#16a34a' : '#2563eb',
                          }}
                        />
                      </div>
                    </div>
                  )
                })()}
              </div>

              <form onSubmit={handleSubmitForApproval}>
                <label className="mw-change-note-label">
                  What did you update / changes made? *
                </label>
                <textarea
                  className="mw-change-note-input"
                  value={changeNotes[selectedTask._id || selectedTask.id] || ''}
                  onChange={(e) => {
                    const tid = selectedTask._id || selectedTask.id
                    setChangeNotes((prev) => ({ ...prev, [tid]: e.target.value }))
                  }}
                  placeholder="Describe the edits, price updates, cuts, or work completed..."
                />

                <div className="mw-drive-input-row">
                  <input
                    ref={driveInputRef}
                    type="url"
                    className="mw-drive-input"
                    value={driveLinkInput}
                    onChange={(e) => setDriveLinkInput(e.target.value)}
                    placeholder="https://drive.google.com/..."
                  />
                </div>

                {(() => {
                  const tid = selectedTask._id || selectedTask.id
                  const hasJob = submissionQueue.some(
                    (j) =>
                      j.taskId === tid &&
                      !j.queuedSubmit &&
                      (j.status === 'uploading' || j.status === 'uploaded')
                  )
                  const isUploadingNow = submissionQueue.some(
                    (j) => j.taskId === tid && !j.queuedSubmit && j.status === 'uploading'
                  )
                  const hasNote = Boolean((changeNotes[tid] || '').trim())
                  return (
                    <button
                      type="submit"
                      className="mw-btn-submit-approval"
                      disabled={busyId === tid || (!hasJob && !driveLinkInput.trim() && !hasNote)}
                    >
                      <CheckCircle2 size={15} />
                      <span>
                        {busyId === tid
                          ? 'Sending...'
                          : isUploadingNow
                          ? 'Queue & Send to Approvals'
                          : 'Done · Send to Approvals'}
                      </span>
                    </button>
                  )
                })()}
              </form>

              {uploadFeedback && (
                <div
                  style={{
                    marginTop: 10,
                    fontSize: 12,
                    fontWeight: 600,
                    color: uploadFeedback.startsWith('Error') ? '#dc2626' : '#15803d',
                  }}
                >
                  {uploadFeedback}
                </div>
              )}

              {selectedTask.description && (
                <>
                  <hr className="mw-panel-divider" />
                  <div style={{ fontSize: 12.5, color: 'var(--text-dim)', lineHeight: 1.45 }}>
                    {selectedTask.description}
                  </div>
                </>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  )
}
