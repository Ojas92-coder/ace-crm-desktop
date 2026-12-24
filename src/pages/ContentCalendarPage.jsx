import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Sparkles,
  Trash2,
  Clock,
  CheckCircle2,
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  User,
  Building2,
} from 'lucide-react'
import { authFetch } from '../utils/api'
import { uploadFileToCrmDrive } from '../utils/driveUpload'
import TaskAttachmentsBar, { formatFileSize } from '../components/TaskAttachmentsBar'
import './task-builder.css'
import './content-calendar-page.css'

const DEFAULT_DEPARTMENTS = ['Ad run', 'Video', 'Graphics', 'Social media', 'Website']

const STATUS_LABELS = {
  todo: 'Scheduled',
  in_progress: 'In Progress',
  in_review: 'In Review',
  changes_needed: 'Changes Needed',
  done: 'Done',
}

function toDateKey(val) {
  if (!val) return null
  const s = String(val).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const d = new Date(s)
  if (Number.isNaN(d.getTime())) return null
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function normalizeColumn(t) {
  const col = String(t?.board_column || '').toLowerCase()
  const st = String(t?.status || '').toLowerCase()
  if (col === 'done' || st === 'done' || st === 'completed') return 'done'
  if (col === 'in_review' || st === 'in_review' || st === 'review') return 'in_review'
  if (col === 'changes_needed' || st === 'changes_needed') return 'changes_needed'
  if (col === 'in_progress' || st === 'in_progress') return 'in_progress'
  return 'todo'
}

export default function ContentCalendarPage({ collapsed }) {
  const [mode, setMode] = useState('ai') // 'ai' | 'manual'
  const [clients, setClients] = useState([])
  const [users, setUsers] = useState([])
  const [departments, setDepartments] = useState([])
  const [whatsappTickets, setWhatsappTickets] = useState([])
  const [existingTasks, setExistingTasks] = useState([])

  // Calendar state
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [dragTaskId, setDragTaskId] = useState(null)
  const [dragOverDate, setDragOverDate] = useState(null)
  const [calClientFilter, setCalClientFilter] = useState('all')
  const [calDeptFilter, setCalDeptFilter] = useState('all')
  const [calAssigneeFilter, setCalAssigneeFilter] = useState('all')
  const [calStatusFilter, setCalStatusFilter] = useState('all')
  const [refreshing, setRefreshing] = useState(false)

  // With AI state (exact TaskBuilder parity)
  const [clientId, setClientId] = useState('')
  const [source, setSource] = useState('Manual brief / New ticket')
  const [brief, setBrief] = useState('')
  const [aiUploads, setAiUploads] = useState([])
  const [uploadProgressMap, setUploadProgressMap] = useState({})
  const aiUploadPromisesRef = useRef({})
  const [dispatchQueue, setDispatchQueue] = useState([])
  const [generating, setGenerating] = useState(false)
  const [suggestedTasks, setSuggestedTasks] = useState([])
  const [submittingAi, setSubmittingAi] = useState(false)

  // Manual mode state (exact TaskBuilder parity)
  const [manualTitle, setManualTitle] = useState('')
  const [manualDesc, setManualDesc] = useState('')
  const [manualClientId, setManualClientId] = useState('')
  const [manualDept, setManualDept] = useState('Social media')
  const [manualFormat, setManualFormat] = useState('Carousel')
  const [manualPlatform, setManualPlatform] = useState('Instagram')
  const [manualAssigneeId, setManualAssigneeId] = useState('')
  const [manualDueDate, setManualDueDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [manualScheduledSlot, setManualScheduledSlot] = useState('')
  const [manualPriority, setManualPriority] = useState('P1')
  const [manualApproval, setManualApproval] = useState('Manager')
  const [manualDriveUrl, setManualDriveUrl] = useState('')
  const [manualAttachments, setManualAttachments] = useState([])
  const [manualUploadQueue, setManualUploadQueue] = useState([])
  const manualUploadPromisesRef = useRef({})
  const [submittingManual, setSubmittingManual] = useState(false)

  const [notice, setNotice] = useState(null)

  async function loadTasksList(silent = false) {
    if (silent) setRefreshing(true)
    try {
      const tRes = await authFetch('/api/tasks?scope=calendar')
      if (tRes.ok) {
        const tData = await tRes.json()
        const list = Array.isArray(tData) ? tData : tData.tasks || []
        setExistingTasks(list)
      }
    } catch {
      // non-fatal
    } finally {
      if (silent) setRefreshing(false)
    }
  }

  useEffect(() => {
    async function loadMeta() {
      try {
        const [cRes, uRes, wRes, dRes] = await Promise.all([
          authFetch('/api/clients'),
          authFetch('/api/users'),
          authFetch('/api/whatsapp/messages?limit=20').catch(() => null),
          authFetch('/api/dashboard/common').catch(() => null),
        ])
        if (cRes.ok) {
          const cData = await cRes.json()
          const list = Array.isArray(cData) ? cData : cData.clients || []
          setClients(list)
          if (list[0]) {
            setClientId(String(list[0].id))
            setManualClientId(String(list[0].id))
          }
        }
        if (uRes.ok) {
          const uData = await uRes.json()
          const list = Array.isArray(uData) ? uData : uData.users || []
          setUsers(list.filter((u) => u.is_active !== 0 && String(u.role || '').toLowerCase() !== 'client'))
        }
        if (wRes && wRes.ok) {
          const wData = await wRes.json()
          const msgs = wData.messages || []
          setWhatsappTickets(msgs)
          if (msgs[0]) {
            setSource(
              `${msgs[0].ticket_id ? `Ticket #${msgs[0].ticket_id}` : `WhatsApp #${msgs[0].id}`} (${msgs[0].client_name || msgs[0].sender_name || 'Client'})`
            )
          }
        }
        if (dRes && dRes.ok) {
          const dData = await dRes.json()
          if (Array.isArray(dData.departmentLoad) && dData.departmentLoad.length > 0) {
            setDepartments(dData.departmentLoad)
          }
        }
      } catch {
        // non-fatal
      }
    }
    loadMeta()
    loadTasksList()
  }, [])

  const deptNames = departments.length ? departments.map((d) => d.name) : DEFAULT_DEPARTMENTS
  const selectedClientName = clients.find((c) => String(c.id) === String(clientId))?.name || ''

  function resolveDepartmentId(deptName) {
    const found = departments.find(
      (d) => String(d.name || '').toLowerCase() === String(deptName || '').toLowerCase()
    )
    return found?.id || null
  }

  function handleAiFileUpload(e) {
    const files = Array.from(e.target.files || [])
    if (!files.length) return
    setNotice(null)

    files.forEach((file, idx) => {
      const uploadId = `up_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`
      const job = {
        id: uploadId,
        name: file.name,
        size: file.size || 0,
        pct: 0,
        status: 'uploading',
        uploadedFile: null,
        error: null,
      }
      setAiUploads((prev) => [...prev, job])

      const promise = uploadFileToCrmDrive(
        file,
        { clientName: selectedClientName, taskTitle: brief.trim().slice(0, 80) },
        (pct) => {
          setUploadProgressMap((prev) => ({ ...prev, [uploadId]: pct }))
          setAiUploads((prev) => prev.map((u) => (u.id === uploadId ? { ...u, pct } : u)))
        }
      )
        .then((uploaded) => {
          setUploadProgressMap((prev) => ({ ...prev, [uploadId]: 100 }))
          setAiUploads((prev) =>
            prev.map((u) => (u.id === uploadId ? { ...u, pct: 100, status: 'done', uploadedFile: uploaded } : u))
          )
          return uploaded
        })
        .catch((err) => {
          setAiUploads((prev) =>
            prev.map((u) => (u.id === uploadId ? { ...u, status: 'error', error: err.message || 'Upload failed' } : u))
          )
          throw err
        })

      aiUploadPromisesRef.current[uploadId] = promise
    })

    e.target.value = ''
  }

  async function createTasksBatch({ tasksPayload, targetClientId, descriptionText, attachmentsList }) {
    await Promise.all(
      tasksPayload.map((t) =>
        authFetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clientId: targetClientId || null,
            departmentId: resolveDepartmentId(t.department),
            assigneeId: t.assigneeId || null,
            title: t.title.trim(),
            description: descriptionText || null,
            dueDate: t.dueDate || selectedDate || null,
            taskType: t.approval === 'Manager → Client' ? 'approval' : t.taskType || 'generic',
            requiresCreativeApproval: t.approval !== 'None',
            priority: t.priority || 'P1',
            isEscalation: t.priority === 'P0',
            attachments: attachmentsList.length ? attachmentsList : null,
          }),
        }).then(async (r) => {
          if (!r.ok) {
            const e = await r.json().catch(() => ({}))
            throw new Error(e.error || e.message || 'Failed to create task')
          }
        })
      )
    )
  }

  async function handleGenerateAi() {
    if (!brief.trim()) {
      setNotice({ type: 'error', text: 'Please enter a command or brief for AI.' })
      return
    }

    const snapshotClientId = clientId
    const snapshotClientName = selectedClientName || 'Internal'
    const snapshotSource = source
    const snapshotBrief = brief.trim()
    const snapshotUploads = aiUploads.filter((u) => u.status !== 'error')
    const uploadIds = snapshotUploads.map((u) => u.id)
    const attachmentNames = snapshotUploads.map((u) => u.name).filter(Boolean)

    const queueId = `q_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`
    setDispatchQueue((prev) => [
      {
        id: queueId,
        clientName: snapshotClientName,
        taskCount: 0,
        titles: [snapshotBrief.slice(0, 72)],
        uploadIds,
        status: 'analyzing_ai',
        error: null,
      },
      ...prev,
    ])

    setBrief('')
    setSuggestedTasks([])
    setAiUploads([])
    setNotice(null)

    try {
      const res = await authFetch('/api/claude/task-breakdown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName: snapshotClientName,
          source: snapshotSource,
          brief: snapshotBrief,
          attachmentNames,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to generate tasks')

      const generated = (data.tasks || []).map((t) => ({
        title: t.title || 'New task',
        department: t.department || deptNames[0],
        assigneeId: t.assigneeId ? String(t.assigneeId) : '',
        assigneeName: t.assigneeName || 'Unassigned',
        dueDate: t.dueDate || selectedDate || new Date().toISOString().slice(0, 10),
        approval: t.approval || 'Manager',
        priority: t.priority || 'P1',
        taskType: t.taskType || 'generic',
      }))

      if (generated.length === 0) {
        throw new Error('AI could not extract any tasks from this command.')
      }

      const hasPendingUploads = snapshotUploads.some((u) => u.status === 'uploading')
      setDispatchQueue((prev) =>
        prev.map((q) =>
          q.id === queueId
            ? {
                ...q,
                taskCount: generated.length,
                titles: generated.map((g) => `${g.title} → ${g.assigneeName} (${g.department})`),
                status: hasPendingUploads ? 'waiting_upload' : 'creating',
              }
            : q
        )
      )

      const uploadedFiles = uploadIds.length
        ? await Promise.all(uploadIds.map((id) => aiUploadPromisesRef.current[id]).filter(Boolean))
        : []

      setDispatchQueue((prev) =>
        prev.map((q) => (q.id === queueId ? { ...q, status: 'creating' } : q))
      )

      await createTasksBatch({
        tasksPayload: generated,
        targetClientId: snapshotClientId,
        descriptionText: snapshotBrief,
        attachmentsList: uploadedFiles.filter(Boolean),
      })

      setDispatchQueue((prev) =>
        prev.map((q) => (q.id === queueId ? { ...q, status: 'done' } : q))
      )
      if (generated[0]?.dueDate) setSelectedDate(generated[0].dueDate)
      loadTasksList()
    } catch (err) {
      setDispatchQueue((prev) =>
        prev.map((q) =>
          q.id === queueId ? { ...q, status: 'error', error: err.message || 'Task generation failed' } : q
        )
      )
    }
  }

  function updateSuggestedRow(localId, field, value) {
    setSuggestedTasks((prev) =>
      prev.map((row) => (row.localId === localId ? { ...row, [field]: value } : row))
    )
  }

  function addBlankSuggestedRow() {
    setSuggestedTasks((prev) => [
      ...prev,
      {
        localId: `${Date.now()}_new`,
        title: '',
        department: deptNames[0],
        assigneeId: users[0]?.id ? String(users[0].id) : '',
        dueDate: selectedDate || new Date().toISOString().slice(0, 10),
        priority: 'P1',
        approval: 'Manager',
        taskType: 'generic',
      },
    ])
  }

  async function handleAddAllToBoards() {
    const valid = suggestedTasks.filter((t) => String(t.title || '').trim())
    if (valid.length === 0) return

    const activeUploads = aiUploads.filter((u) => u.status !== 'error')
    const hasUploading = activeUploads.some((u) => u.status === 'uploading')
    const snapshotClientId = clientId
    const snapshotClientName = selectedClientName || 'Internal'
    const snapshotBrief = brief.trim()

    if (!hasUploading) {
      setSubmittingAi(true)
      setNotice(null)
      try {
        const readyFiles = activeUploads.map((u) => u.uploadedFile).filter(Boolean)
        await createTasksBatch({
          tasksPayload: valid,
          targetClientId: snapshotClientId,
          descriptionText: snapshotBrief,
          attachmentsList: readyFiles,
        })
        setNotice({
          type: 'success',
          text: `Mapped ${valid.length} ${valid.length === 1 ? 'task' : 'tasks'} to Content Calendar & assigned team members.`,
        })
        setSuggestedTasks([])
        setBrief('')
        setAiUploads([])
        loadTasksList()
      } catch (err) {
        setNotice({ type: 'error', text: err.message })
      } finally {
        setSubmittingAi(false)
      }
      return
    }

    const queueId = `q_${Date.now()}`
    const uploadIds = activeUploads.map((u) => u.id)
    setDispatchQueue((prev) => [
      {
        id: queueId,
        clientName: snapshotClientName,
        taskCount: valid.length,
        titles: valid.map((t) => t.title.trim()),
        uploadIds,
        status: 'waiting_upload',
        error: null,
      },
      ...prev,
    ])
    setSuggestedTasks([])
    setBrief('')

    try {
      const uploadedFiles = await Promise.all(
        uploadIds.map((id) => aiUploadPromisesRef.current[id]).filter(Boolean)
      )
      setDispatchQueue((prev) => prev.map((q) => (q.id === queueId ? { ...q, status: 'creating' } : q)))
      await createTasksBatch({
        tasksPayload: valid,
        targetClientId: snapshotClientId,
        descriptionText: snapshotBrief,
        attachmentsList: uploadedFiles.filter(Boolean),
      })
      setDispatchQueue((prev) => prev.map((q) => (q.id === queueId ? { ...q, status: 'done' } : q)))
      setAiUploads((prev) => prev.filter((u) => !uploadIds.includes(u.id)))
      loadTasksList()
    } catch (err) {
      setDispatchQueue((prev) =>
        prev.map((q) => (q.id === queueId ? { ...q, status: 'error', error: err.message || 'Task creation failed' } : q))
      )
    }
  }

  function handleManualFileUpload(e) {
    const files = Array.from(e.target.files || [])
    if (!files.length) return
    setNotice(null)
    const manualClientName = clients.find((c) => String(c.id) === String(manualClientId))?.name || ''
    const taskTitleSnap = manualTitle.trim()

    for (const file of files) {
      const uid = `mu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      setManualUploadQueue((prev) => [...prev, { id: uid, name: file.name, pct: 2, status: 'uploading' }])

      const p = uploadFileToCrmDrive(
        file,
        { clientName: manualClientName, taskTitle: taskTitleSnap },
        (pct) => {
          setManualUploadQueue((prev) => prev.map((x) => (x.id === uid ? { ...x, pct } : x)))
        }
      )
        .then((uploaded) => {
          if (uploaded) {
            setManualAttachments((prev) => [...prev, uploaded])
          }
          setManualUploadQueue((prev) => prev.filter((x) => x.id !== uid))
          delete manualUploadPromisesRef.current[uid]
          return uploaded
        })
        .catch((err) => {
          setManualUploadQueue((prev) => prev.filter((x) => x.id !== uid))
          delete manualUploadPromisesRef.current[uid]
          setNotice({ type: 'error', text: err.message || `Upload failed for ${file.name}` })
          return null
        })

      manualUploadPromisesRef.current[uid] = p
    }
    e.target.value = ''
  }

  function inferTaskTypeFromFormat(fmt) {
    if (/reel|video/i.test(fmt)) return 'video'
    if (/static|carousel|ui\/ux|wireframe|graphic/i.test(fmt)) return 'graphic'
    if (/landing|frontend|cms|seo/i.test(fmt)) return 'website'
    if (/backend|database|full-stack|mobile|integration|qa|security|devops|crm/i.test(fmt)) return 'tech'
    return 'generic'
  }

  async function handleCreateManual(e) {
    e.preventDefault()
    if (!manualTitle.trim()) {
      setNotice({ type: 'error', text: 'Deliverable / Task title is required.' })
      return
    }
    setNotice(null)

    const pendingPromises = Object.values(manualUploadPromisesRef.current)
    const snapTitle = manualTitle.trim()
    const snapClientId = manualClientId && manualClientId !== 'custom' ? manualClientId : null
    const snapDeptId = resolveDepartmentId(manualDept)
    const snapAssigneeId = manualAssigneeId || null
    const snapDueDate = manualDueDate || selectedDate || null
    const snapPriority = manualPriority
    const snapApproval = manualApproval
    const snapFormat = manualFormat
    const snapPlatform = manualPlatform
    const snapSlot = manualScheduledSlot.trim()
    const snapDesc = manualDesc.trim()
    const snapDriveUrl = manualDriveUrl.trim()
    const snapAttachments = [...manualAttachments]

    setManualTitle('')
    setManualDesc('')
    setManualScheduledSlot('')
    setManualDriveUrl('')
    setManualAttachments([])

    setSubmittingManual(true)
    try {
      const uploadedList = pendingPromises.length > 0 ? (await Promise.all(pendingPromises)).filter(Boolean) : []
      const attachmentsPayload = [
        ...snapAttachments,
        ...uploadedList,
        ...(snapDriveUrl ? [{ url: snapDriveUrl, originalName: 'Google Drive Link', type: 'drive_link' }] : []),
      ]
      const metaSummary = [
        snapDesc,
        `Format: ${snapFormat} | Platform: ${snapPlatform}${snapSlot ? ` | Slot: ${snapSlot}` : ''}`,
      ]
        .filter(Boolean)
        .join('\n\n')

      const res = await authFetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: snapClientId,
          departmentId: snapDeptId,
          assigneeId: snapAssigneeId,
          title: snapTitle,
          description: metaSummary || null,
          dueDate: snapDueDate,
          priority: snapPriority,
          isEscalation: snapPriority === 'P0',
          taskType: snapApproval === 'Manager → Client' ? 'approval' : inferTaskTypeFromFormat(snapFormat),
          requiresCreativeApproval: snapApproval !== 'None',
          attachments: attachmentsPayload.length ? attachmentsPayload : null,
        }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || d.message || 'Failed to create task')
      if (snapDueDate) setSelectedDate(snapDueDate)
      setNotice({ type: 'success', text: `Task "${snapTitle}" mapped to calendar (${snapDueDate}) & assigned!` })
      loadTasksList()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setSubmittingManual(false)
    }
  }

  // Calendar computed data
  const clientNameMap = useMemo(() => {
    const m = {}
    clients.forEach((c) => {
      m[String(c.id)] = c.name
    })
    return m
  }, [clients])

  const filteredCalendarTasks = useMemo(() => {
    return existingTasks.filter((t) => {
      if (calClientFilter !== 'all' && String(t.client_id || '') !== String(calClientFilter)) return false
      if (calDeptFilter !== 'all' && String(t.department_name || '').toLowerCase() !== String(calDeptFilter).toLowerCase()) {
        return false
      }
      if (calAssigneeFilter !== 'all' && String(t.assignee_id || '') !== String(calAssigneeFilter)) return false
      if (calStatusFilter !== 'all' && normalizeColumn(t) !== calStatusFilter) return false
      return true
    })
  }, [existingTasks, calClientFilter, calDeptFilter, calAssigneeFilter, calStatusFilter])

  const tasksByDate = useMemo(() => {
    const map = {}
    filteredCalendarTasks.forEach((t) => {
      const dk = toDateKey(t.due_date || t.dueDate || t.created_at)
      if (!dk) return
      if (!map[dk]) map[dk] = []
      map[dk].push(t)
    })
    return map
  }, [filteredCalendarTasks])

  const year = monthCursor.getFullYear()
  const monthIdx = monthCursor.getMonth()
  const monthLabel = monthCursor.toLocaleString('en-US', { month: 'long', year: 'numeric' })
  const firstDay = new Date(year, monthIdx, 1).getDay()
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate()
  const todayKey = toDateKey(new Date())

  const calendarCells = useMemo(() => {
    const list = []
    for (let i = 0; i < firstDay; i += 1) list.push(null)
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dk = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      list.push({ day, dateKey: dk, items: tasksByDate[dk] || [] })
    }
    return list
  }, [firstDay, daysInMonth, year, monthIdx, tasksByDate])

  const selectedDayTasks = tasksByDate[selectedDate] || []
  const selectedDateFormatted = selectedDate
    ? new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-IN', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : 'Select a date'

  async function handleDropOnDate(targetDateKey) {
    setDragOverDate(null)
    if (!dragTaskId || !targetDateKey) return
    const task = existingTasks.find((t) => Number(t.id) === Number(dragTaskId))
    setDragTaskId(null)
    if (!task) return
    const currentKey = toDateKey(task.due_date || task.dueDate || task.created_at)
    if (currentKey === targetDateKey) return

    setExistingTasks((prev) =>
      prev.map((t) => (Number(t.id) === Number(task.id) ? { ...t, due_date: targetDateKey, dueDate: targetDateKey } : t))
    )
    setSelectedDate(targetDateKey)

    try {
      const res = await authFetch(`/api/tasks/${task.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dueDate: targetDateKey }),
      })
      if (!res.ok) throw new Error('Failed to reschedule task')
      setNotice({ type: 'success', text: `Rescheduled "${task.title}" to ${targetDateKey}` })
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Could not reschedule task' })
      loadTasksList(true)
    }
  }

  return (
    <div className={`tb-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* Header matching Task Builder */}
      <header className="tb-header">
        <div>
          <div className="ccp-title-row">
            <h1>Content calendar</h1>
            <span className="ccp-pill-badge">Shared Delivery Roadmap</span>
          </div>
          <p className="tb-subtitle">
            Build &amp; map tasks with AI or manually — assign deadline, priority &amp; employee directly on the calendar
          </p>
        </div>

        <div className="tb-mode-toggle">
          <button
            type="button"
            className={`tb-mode-btn ${mode === 'ai' ? 'active' : ''}`}
            onClick={() => {
              setMode('ai')
              setNotice(null)
            }}
          >
            <Sparkles size={14} />
            <span>With AI</span>
          </button>
          <button
            type="button"
            className={`tb-mode-btn ${mode === 'manual' ? 'active' : ''}`}
            onClick={() => {
              setMode('manual')
              setNotice(null)
            }}
          >
            <span>Manual</span>
          </button>
        </div>
      </header>

      {notice && <div className={`tb-notice ${notice.type}`}>{notice.text}</div>}

      {/* MODE 1: WITH AI (Exact TaskBuilder) */}
      {mode === 'ai' && (
        <>
          <section className="tb-card">
            <div className="tb-grid-2">
              <div className="tb-field">
                <label>Client</label>
                <select className="tb-select" value={clientId} onChange={(e) => setClientId(e.target.value)}>
                  <option value="">Internal / All Clients</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div className="tb-field">
                <label>Source</label>
                <select
                  className="tb-select"
                  value={source}
                  onChange={(e) => {
                    const val = e.target.value
                    setSource(val)
                    const found = whatsappTickets.find(
                      (m) =>
                        `${m.ticket_id ? `Ticket #${m.ticket_id}` : `WhatsApp #${m.id}`} (${m.client_name || m.sender_name || 'Client'})` ===
                        val
                    )
                    if (found?.body && !brief.trim()) setBrief(found.body)
                  }}
                >
                  <option value="Manual brief / New ticket">Manual brief / New ticket</option>
                  {whatsappTickets.map((m) => {
                    const label = `${m.ticket_id ? `Ticket #${m.ticket_id}` : `WhatsApp #${m.id}`} (${m.client_name || m.sender_name || 'Client'})`
                    return <option key={m.id} value={label}>{label}</option>
                  })}
                </select>
              </div>
            </div>

            <div className="tb-field">
              <label>Upload Video / File (Starts in background — no wait for AI command)</label>
              <input
                type="file"
                multiple
                className="tb-input"
                style={{ padding: '7px 10px', fontSize: 12.5 }}
                onChange={handleAiFileUpload}
              />
            </div>

            {aiUploads.length > 0 && (
              <div style={{ display: 'grid', gap: 8 }}>
                {aiUploads.map((u) => (
                  <div
                    key={u.id}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 10,
                      background: 'var(--card-2)',
                      border: `1px solid ${u.status === 'error' ? 'rgba(239,68,68,0.4)' : 'var(--border)'}`,
                      display: 'grid',
                      gap: 5,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, gap: 8 }}>
                      <span style={{ fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        🎬 {u.name} {u.size ? `(${formatFileSize(u.size)})` : ''}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        <span
                          style={{
                            fontWeight: 700,
                            fontSize: 11.5,
                            color: u.status === 'done' ? '#10b981' : u.status === 'error' ? '#ef4444' : '#6366f1',
                          }}
                        >
                          {u.status === 'done' ? 'Uploaded 100%' : u.status === 'error' ? u.error || 'Failed' : `Uploading ${u.pct}%`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setAiUploads((prev) => prev.filter((item) => item.id !== u.id))}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', padding: 0, fontWeight: 700 }}
                          title="Remove"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                    {u.status === 'uploading' && (
                      <div style={{ height: 5, borderRadius: 999, background: 'var(--border)', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${u.pct}%`, background: 'linear-gradient(90deg, #6366f1, #10b981)', transition: 'width 0.2s ease' }} />
                      </div>
                    )}
                  </div>
                ))}
                {aiUploads.some((u) => u.uploadedFile) && (
                  <TaskAttachmentsBar attachments={aiUploads.map((u) => u.uploadedFile).filter(Boolean)} />
                )}
              </div>
            )}

            <div className="tb-field">
              <label>AI Command / Brief (Selected calendar date: {selectedDate})</label>
              <textarea
                className="tb-textarea"
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
              />
            </div>

            <div className="tb-action-row">
              <button type="button" className="tb-btn-ai" onClick={handleGenerateAi} disabled={generating}>
                <Sparkles size={15} />
                <span>{generating ? 'Generating tasks...' : 'Generate tasks with AI'}</span>
              </button>
              <span className="tb-helper">
                AI suggests the department, assignee, deadline and priority — tasks map directly to the calendar below.
              </span>
            </div>
          </section>

          {suggestedTasks.length > 0 && (
            <section className="tb-card">
              <div className="tb-suggest-head">
                <div>
                  <h2>{suggestedTasks.length} tasks suggested</h2>
                  <p className="tb-suggest-sub">Linked to {source}</p>
                </div>
                <span className="tb-edit-hint">Click any cell to edit</span>
              </div>

              <div className="tb-table-wrap">
                <table className="tb-table">
                  <thead>
                    <tr>
                      <th style={{ width: 32 }}>#</th>
                      <th>Task</th>
                      <th style={{ width: 140 }}>Department</th>
                      <th style={{ width: 155 }}>Assignee</th>
                      <th style={{ width: 135 }}>Deadline</th>
                      <th style={{ width: 95 }}>Priority</th>
                      <th style={{ width: 145 }}>Approval</th>
                      <th style={{ width: 36 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {suggestedTasks.map((row, idx) => (
                      <tr key={row.localId}>
                        <td style={{ color: 'var(--muted)', fontWeight: 600 }}>{idx + 1}</td>
                        <td>
                          <input
                            type="text"
                            className="tb-cell-input"
                            value={row.title}
                            placeholder="Task title..."
                            onChange={(e) => updateSuggestedRow(row.localId, 'title', e.target.value)}
                          />
                        </td>
                        <td>
                          <select
                            className="tb-dept-select"
                            value={row.department}
                            onChange={(e) => updateSuggestedRow(row.localId, 'department', e.target.value)}
                          >
                            {deptNames.map((dn) => <option key={dn} value={dn}>{dn}</option>)}
                          </select>
                        </td>
                        <td>
                          <select
                            className="tb-cell-select"
                            value={row.assigneeId}
                            onChange={(e) => updateSuggestedRow(row.localId, 'assigneeId', e.target.value)}
                          >
                            <option value="">Unassigned</option>
                            {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                          </select>
                        </td>
                        <td>
                          <input
                            type="date"
                            className="tb-cell-input"
                            value={row.dueDate}
                            onChange={(e) => updateSuggestedRow(row.localId, 'dueDate', e.target.value)}
                          />
                        </td>
                        <td>
                          <select
                            className="tb-cell-select"
                            value={row.priority || 'P1'}
                            onChange={(e) => updateSuggestedRow(row.localId, 'priority', e.target.value)}
                          >
                            <option value="P0">P0</option>
                            <option value="P1">P1</option>
                            <option value="P2">P2</option>
                          </select>
                        </td>
                        <td>
                          <select
                            className="tb-cell-select"
                            value={row.approval}
                            onChange={(e) => updateSuggestedRow(row.localId, 'approval', e.target.value)}
                          >
                            <option value="Manager">Manager</option>
                            <option value="Manager → Client">Manager → Client</option>
                            <option value="None">None</option>
                          </select>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="tb-del-btn"
                            onClick={() => setSuggestedTasks((prev) => prev.filter((r) => r.localId !== row.localId))}
                            title="Remove row"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="tb-action-row">
                <button type="button" className="tb-btn-primary" onClick={handleAddAllToBoards} disabled={submittingAi}>
                  {submittingAi ? 'Mapping to calendar...' : `Add all ${suggestedTasks.length} to calendar & boards`}
                </button>
                <button type="button" className="tb-btn-outline" onClick={addBlankSuggestedRow}>
                  + Add row
                </button>
              </div>
            </section>
          )}

          {dispatchQueue.length > 0 && (
            <section className="tb-card">
              <div className="tb-suggest-head">
                <div>
                  <h2>Background Dispatch Queue ({dispatchQueue.length})</h2>
                  <p className="tb-suggest-sub">Tasks &amp; videos auto-create and appear on the calendar</p>
                </div>
                <button
                  type="button"
                  className="tb-btn-outline"
                  onClick={() => setDispatchQueue((prev) => prev.filter((q) => q.status !== 'done'))}
                >
                  Clear completed
                </button>
              </div>

              <div style={{ display: 'grid', gap: 10 }}>
                {dispatchQueue.map((q) => {
                  const uploadPcts = q.uploadIds.map((uid) => uploadProgressMap[uid] ?? 0)
                  const avgPct = uploadPcts.length
                    ? Math.round(uploadPcts.reduce((a, b) => a + b, 0) / uploadPcts.length)
                    : 100
                  return (
                    <div
                      key={q.id}
                      style={{
                        padding: '10px 14px',
                        borderRadius: 12,
                        background: 'var(--card-2)',
                        border: `1px solid ${
                          q.status === 'done' ? 'rgba(16,185,129,0.4)' : q.status === 'error' ? 'rgba(239,68,68,0.4)' : 'var(--border)'
                        }`,
                        display: 'grid',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {q.status === 'done' ? (
                            <CheckCircle2 size={16} color="#10b981" />
                          ) : q.status === 'error' ? (
                            <AlertTriangle size={16} color="#ef4444" />
                          ) : (
                            <Clock size={16} color="#6366f1" />
                          )}
                          <strong style={{ fontSize: 13 }}>{q.clientName}</strong>
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 700, color: q.status === 'done' ? '#10b981' : q.status === 'error' ? '#ef4444' : '#6366f1' }}>
                          {q.status === 'analyzing_ai'
                            ? 'AI analyzing...'
                            : q.status === 'waiting_upload'
                            ? `Uploading video ${avgPct}%...`
                            : q.status === 'creating'
                            ? 'Mapping to calendar...'
                            : q.status === 'done'
                            ? 'Mapped & Dispatched!'
                            : q.error || 'Failed'}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>{q.titles.join(' · ')}</div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}
        </>
      )}

      {/* MODE 2: MANUAL (Exact TaskBuilder) */}
      {mode === 'manual' && (
        <form className="tb-card" onSubmit={handleCreateManual}>
          <div className="tb-grid-2">
            <div className="tb-field">
              <label>Deliverable / Task Title *</label>
              <input
                type="text"
                className="tb-input"
                placeholder="e.g. Summer Launch Carousel (5 slides)"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                required
              />
            </div>

            <div className="tb-field">
              <label>Client</label>
              <select className="tb-select" value={manualClientId} onChange={(e) => setManualClientId(e.target.value)}>
                <option value="">Internal / No client</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          </div>

          <div className="tb-grid-2">
            <div className="tb-field">
              <label>Format</label>
              <select
                className="tb-select"
                value={manualFormat}
                onChange={(e) => {
                  const fmt = e.target.value
                  setManualFormat(fmt)
                  if (/reel|video|ugc/i.test(fmt)) setManualDept('Video')
                  else if (/static|carousel|story|graphic/i.test(fmt)) setManualDept('Graphics')
                  else if (/landing|frontend|backend|website/i.test(fmt)) setManualDept('Website')
                }}
              >
                <option value="Reel">Reel</option>
                <option value="Carousel">Carousel</option>
                <option value="Static Post">Static Post</option>
                <option value="UGC Video">UGC Video</option>
                <option value="Ad Creative">Ad Creative</option>
                <option value="Story">Story</option>
                <option value="Landing Page">Landing Page</option>
                <option value="Frontend UI">Frontend UI</option>
                <option value="Backend / API">Backend / API</option>
              </select>
            </div>

            <div className="tb-field">
              <label>Platform</label>
              <select className="tb-select" value={manualPlatform} onChange={(e) => setManualPlatform(e.target.value)}>
                <option value="Instagram">Instagram</option>
                <option value="Facebook">Facebook</option>
                <option value="YouTube">YouTube</option>
                <option value="LinkedIn">LinkedIn</option>
                <option value="Google Ads">Google Ads</option>
                <option value="Website">Website</option>
              </select>
            </div>
          </div>

          <div className="tb-grid-2">
            <div className="tb-field">
              <label>Assigned Specialist (Employees &amp; Dept Heads)</label>
              <select className="tb-select" value={manualAssigneeId} onChange={(e) => setManualAssigneeId(e.target.value)}>
                <option value="">Select employee or department head...</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{u.name} {u.role ? `(${u.role})` : ''}</option>
                ))}
              </select>
            </div>

            <div className="tb-field">
              <label>Department</label>
              <select className="tb-select" value={manualDept} onChange={(e) => setManualDept(e.target.value)}>
                {deptNames.map((dn) => <option key={dn} value={dn}>{dn}</option>)}
              </select>
            </div>
          </div>

          <div className="tb-grid-2">
            <div className="tb-field">
              <label>Deadline / Calendar Date *</label>
              <input
                type="date"
                className="tb-input"
                value={manualDueDate}
                onChange={(e) => setManualDueDate(e.target.value)}
                required
              />
            </div>

            <div className="tb-field">
              <label>Scheduled Slot</label>
              <input
                type="text"
                className="tb-input"
                placeholder="e.g. 02:30 PM"
                value={manualScheduledSlot}
                onChange={(e) => setManualScheduledSlot(e.target.value)}
              />
            </div>
          </div>

          <div className="tb-grid-2">
            <div className="tb-field">
              <label>Priority</label>
              <select className="tb-select" value={manualPriority} onChange={(e) => setManualPriority(e.target.value)}>
                <option value="P1">P1 — High</option>
                <option value="P2">P2 — Normal</option>
                <option value="P0">P0 — Escalation (4h SLA)</option>
              </select>
            </div>

            <div className="tb-field">
              <label>Approval</label>
              <select className="tb-select" value={manualApproval} onChange={(e) => setManualApproval(e.target.value)}>
                <option value="Manager">Manager</option>
                <option value="Manager → Client">Manager → Client</option>
                <option value="None">None</option>
              </select>
            </div>
          </div>

          <div className="tb-field">
            <label>Brief &amp; Deliverable Notes</label>
            <textarea
              className="tb-textarea"
              value={manualDesc}
              onChange={(e) => setManualDesc(e.target.value)}
              placeholder="Include key hooks, brand guidelines, or asset link..."
            />
          </div>

          <div className="tb-grid-2">
            <div className="tb-field">
              <label>Upload Video / File (Auto-pushes to Google Drive)</label>
              <input
                type="file"
                multiple
                className="tb-input"
                style={{ padding: '7px 10px', fontSize: 12.5 }}
                onChange={handleManualFileUpload}
              />
              {manualUploadQueue.length > 0 && (
                <div style={{ display: 'grid', gap: 5, marginTop: 6 }}>
                  {manualUploadQueue.map((mq) => (
                    <div key={mq.id} style={{ fontSize: 12, color: '#6366f1', fontWeight: 650 }}>
                      Uploading {mq.name}... {mq.pct}%
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="tb-field">
              <label>Google Drive / Video Link (Fast Streaming)</label>
              <input
                type="url"
                className="tb-input"
                placeholder="https://drive.google.com/file/d/..."
                value={manualDriveUrl}
                onChange={(e) => setManualDriveUrl(e.target.value)}
              />
            </div>
          </div>

          {(manualAttachments.length > 0 || manualDriveUrl.trim()) && (
            <div style={{ display: 'grid', gap: 8 }}>
              <TaskAttachmentsBar
                attachments={[
                  ...manualAttachments,
                  ...(manualDriveUrl.trim()
                    ? [{ url: manualDriveUrl.trim(), originalName: 'Google Drive Video', type: 'drive_link' }]
                    : []),
                ]}
              />
              {manualAttachments.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {manualAttachments.map((f, idx) => (
                    <span
                      key={idx}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '3px 9px',
                        borderRadius: 999,
                        fontSize: 11.5,
                        background: 'var(--card-2)',
                        border: '1px solid var(--border)',
                        color: 'var(--muted)',
                        fontWeight: 600,
                      }}
                    >
                      <span>Remove {f.originalName || f.filename}</span>
                      <button
                        type="button"
                        onClick={() => setManualAttachments((prev) => prev.filter((_, i) => i !== idx))}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', padding: 0, fontWeight: 700 }}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="tb-action-row">
            <button type="submit" className="tb-btn-primary" disabled={submittingManual}>
              {submittingManual ? 'Mapping to Calendar...' : 'Dispatch & Map to Calendar'}
            </button>
            <span className="tb-helper">
              Task will appear on the calendar below, department board, and assignee&apos;s My work.
            </span>
          </div>
        </form>
      )}

      {/* KPI Summary Strip */}
      <div className="ccp-kpis">
        <div className="ccp-kpi-card">
          <span>Total Mapped</span>
          <strong>{filteredCalendarTasks.length}</strong>
        </div>
        <div className="ccp-kpi-card">
          <span>Scheduled / Todo</span>
          <strong>{filteredCalendarTasks.filter((t) => normalizeColumn(t) === 'todo').length}</strong>
        </div>
        <div className="ccp-kpi-card">
          <span>In Progress / Review</span>
          <strong>{filteredCalendarTasks.filter((t) => ['in_progress', 'in_review', 'changes_needed'].includes(normalizeColumn(t))).length}</strong>
        </div>
        <div className="ccp-kpi-card">
          <span>Delivered (Done)</span>
          <strong>{filteredCalendarTasks.filter((t) => normalizeColumn(t) === 'done').length}</strong>
        </div>
      </div>

      {/* CONTENT CALENDAR SECTION (Replaces Existing Tasks table) */}
      <section className="tb-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="ccp-cal-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <CalendarDays size={20} color="#3b82f6" />
            <div>
              <h2 style={{ margin: 0 }}>{monthLabel} — Mapped Content Calendar ({filteredCalendarTasks.length})</h2>
              <p className="tb-suggest-sub" style={{ margin: '2px 0 0' }}>
                Click any date to select it for task mapping · Drag tasks between dates to change deadline
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="tb-btn-outline" style={{ padding: '6px 11px', fontSize: 12.5 }} onClick={() => loadTasksList(true)} disabled={refreshing}>
              <RefreshCw size={13} className={refreshing ? 'spin-icon' : ''} />
              <span>Refresh</span>
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button
                type="button"
                className="tb-btn-outline"
                style={{ padding: '6px 8px' }}
                onClick={() => setMonthCursor(new Date(year, monthIdx - 1, 1))}
                aria-label="Previous month"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                className="tb-btn-outline"
                style={{ padding: '6px 10px', fontSize: 12 }}
                onClick={() => {
                  const now = new Date()
                  setMonthCursor(new Date(now.getFullYear(), now.getMonth(), 1))
                  setSelectedDate(todayKey)
                  setManualDueDate(todayKey)
                }}
              >
                Today
              </button>
              <button
                type="button"
                className="tb-btn-outline"
                style={{ padding: '6px 8px' }}
                onClick={() => setMonthCursor(new Date(year, monthIdx + 1, 1))}
                aria-label="Next month"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>

        <div className="ccp-filters">
          <select className="tb-select" style={{ padding: '6px 10px', fontSize: 12.5 }} value={calClientFilter} onChange={(e) => setCalClientFilter(e.target.value)}>
            <option value="all">All Clients</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="tb-select" style={{ padding: '6px 10px', fontSize: 12.5 }} value={calDeptFilter} onChange={(e) => setCalDeptFilter(e.target.value)}>
            <option value="all">All Departments</option>
            {deptNames.map((dn) => <option key={dn} value={dn}>{dn}</option>)}
          </select>
          <select className="tb-select" style={{ padding: '6px 10px', fontSize: 12.5 }} value={calAssigneeFilter} onChange={(e) => setCalAssigneeFilter(e.target.value)}>
            <option value="all">All Employees</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <select className="tb-select" style={{ padding: '6px 10px', fontSize: 12.5 }} value={calStatusFilter} onChange={(e) => setCalStatusFilter(e.target.value)}>
            <option value="all">All Status</option>
            <option value="todo">Scheduled</option>
            <option value="in_progress">In Progress</option>
            <option value="in_review">In Review</option>
            <option value="changes_needed">Changes Needed</option>
            <option value="done">Done</option>
          </select>
          {(calClientFilter !== 'all' || calDeptFilter !== 'all' || calAssigneeFilter !== 'all' || calStatusFilter !== 'all') && (
            <button
              type="button"
              className="tb-btn-outline"
              style={{ padding: '6px 10px', fontSize: 12 }}
              onClick={() => {
                setCalClientFilter('all')
                setCalDeptFilter('all')
                setCalAssigneeFilter('all')
                setCalStatusFilter('all')
              }}
            >
              Reset Filters
            </button>
          )}
        </div>

        <div className="ccp-legend" style={{ marginBottom: 0 }}>
          <span><i className="ccp-dot is-todo" /> Scheduled</span>
          <span><i className="ccp-dot is-in_progress" /> In Progress</span>
          <span><i className="ccp-dot is-in_review" /> In Review</span>
          <span><i className="ccp-dot is-changes_needed" /> Changes Needed</span>
          <span><i className="ccp-dot is-done" /> Done</span>
        </div>

        <div className="ccp-main-grid">
          <div>
            <div className="ccp-weekdays">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d}>{d}</div>)}
            </div>
            <div className="ccp-cal-grid">
              {calendarCells.map((cell, idx) => {
                if (!cell) return <div key={`empty-${idx}`} className="ccp-cal-cell is-empty" />
                const isToday = cell.dateKey === todayKey
                const isSelected = cell.dateKey === selectedDate
                const isDragOver = cell.dateKey === dragOverDate
                return (
                  <div
                    key={cell.dateKey}
                    className={`ccp-cal-cell ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''} ${isDragOver ? 'is-drag-over' : ''}`}
                    onClick={() => {
                      setSelectedDate(cell.dateKey)
                      setManualDueDate(cell.dateKey)
                    }}
                    onDragOver={(e) => {
                      e.preventDefault()
                      if (dragOverDate !== cell.dateKey) setDragOverDate(cell.dateKey)
                    }}
                    onDragLeave={() => {
                      if (dragOverDate === cell.dateKey) setDragOverDate(null)
                    }}
                    onDrop={() => handleDropOnDate(cell.dateKey)}
                  >
                    <div className="ccp-cell-top">
                      <span className="ccp-day-num">{cell.day}</span>
                      {cell.items.length > 0 && (
                        <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)' }}>{cell.items.length}</span>
                      )}
                    </div>
                    {cell.items.slice(0, 3).map((t) => {
                      const col = normalizeColumn(t)
                      const cName = t.client_name || clientNameMap[String(t.client_id)] || ''
                      return (
                        <div
                          key={t.id}
                          draggable
                          onDragStart={() => setDragTaskId(t.id)}
                          onDragEnd={() => {
                            setDragTaskId(null)
                            setDragOverDate(null)
                          }}
                          className={`ccp-task-chip is-${col}`}
                          title={`${cName ? `[${cName}] ` : ''}${t.title} · ${t.priority || 'P1'}${t.assignee_name ? ` · ${t.assignee_name}` : ''}`}
                        >
                          {t.priority ? `[${t.priority}] ` : ''}{cName ? `${cName}: ` : ''}{t.title}
                        </div>
                      )
                    })}
                    {cell.items.length > 3 && (
                      <span className="ccp-more-count">+{cell.items.length - 3} more</span>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          <div className="ccp-card" style={{ padding: 14 }}>
            <div className="ccp-card-head" style={{ marginBottom: 10 }}>
              <div>
                <h3>{selectedDateFormatted}</h3>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                  {selectedDayTasks.length} {selectedDayTasks.length === 1 ? 'task' : 'tasks'} mapped on this date
                </span>
              </div>
            </div>

            {selectedDayTasks.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
                No tasks mapped for this date yet. Use the Task Builder above to assign a task to this date.
              </p>
            ) : (
              <div className="ccp-detail-list">
                {selectedDayTasks.map((t) => {
                  const col = normalizeColumn(t)
                  const cName = t.client_name || clientNameMap[String(t.client_id)] || 'Internal'
                  const media = t.attachments || t.attachments_json
                  return (
                    <div key={t.id} className="ccp-detail-item">
                      <div className="ccp-detail-top">
                        <span className="ccp-detail-title">{t.title}</span>
                        <span className={`ccp-task-chip is-${col}`} style={{ cursor: 'default', borderLeft: 'none' }}>
                          {STATUS_LABELS[col]}
                        </span>
                      </div>
                      <div className="ccp-detail-meta">
                        <span className="ccp-tag">
                          <Building2 size={10} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                          {cName}
                        </span>
                        <span className="ccp-tag" style={{ background: t.priority === 'P0' ? 'rgba(239,68,68,0.15)' : undefined, color: t.priority === 'P0' ? '#ef4444' : undefined }}>
                          {t.priority || 'P1'}
                        </span>
                        {t.department_name && <span>{t.department_name}</span>}
                        {t.assignee_name && (
                          <span>
                            · <User size={11} style={{ verticalAlign: 'middle' }} /> {t.assignee_name}
                          </span>
                        )}
                      </div>
                      {media && <TaskAttachmentsBar attachments={media} compact />}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
