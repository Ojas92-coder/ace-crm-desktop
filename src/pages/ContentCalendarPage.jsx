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
  ChevronDown,
  RefreshCw,
  User,
  Building2,
  Pencil,
  Plus,
  X,
  Globe,
} from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import { uploadFileToCrmDrive } from '../utils/driveUpload'
import TaskAttachmentsBar, { formatFileSize, normalizeAttachments } from '../components/TaskAttachmentsBar'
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
  const currentUser = auth.getUser()
  const currentUserId = Number(currentUser?.id || currentUser?._id || 0)
  const currentRoles = (currentUser?.roles || (currentUser?.role ? [currentUser.role] : [])).map((r) => String(r).toLowerCase())
  const isSuperAdmin = currentRoles.includes('superadmin') || currentRoles.includes('founder')
  const isAdminViewer = isSuperAdmin || currentRoles.some((r) => ['admin', 'operations'].includes(r))
  const isDeptHeadViewer = !isAdminViewer && currentRoles.some((r) => ['department_head', 'dept_manager'].includes(r))

  const [keepFormOpen, setKeepFormOpen] = useState(() => {
    try { return localStorage.getItem('ace_cc_keep_form_open') === 'true' } catch { return false }
  })
  const [formOpen, setFormOpen] = useState(() => {
    try { return localStorage.getItem('ace_cc_keep_form_open') === 'true' } catch { return false }
  })
  const isFormVisible = keepFormOpen || formOpen

  const formRef = useRef(null)
  const [editingTaskId, setEditingTaskId] = useState(null)
  const [calOwnershipTab, setCalOwnershipTab] = useState('all') // 'all' | 'assigned_to_me' | 'assigned_by_me'
  const [kpiScope, setKpiScope] = useState('month') // 'month' | 'year' | 'range'
  const [kpiYear, setKpiYear] = useState(() => new Date().getFullYear())
  const [kpiFromDate, setKpiFromDate] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
  })
  const [kpiToDate, setKpiToDate] = useState(() => {
    const d = new Date()
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(last).padStart(2, '0')}`
  })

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
  const [refreshedOk, setRefreshedOk] = useState(false)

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
  const [manualAssignDate, setManualAssignDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [manualDueDate, setManualDueDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [manualPriority, setManualPriority] = useState('P1')
  const [manualApproval, setManualApproval] = useState('Manager')
  const [manualDriveUrl, setManualDriveUrl] = useState('')
  const [manualAttachments, setManualAttachments] = useState([])
  const [manualUploadQueue, setManualUploadQueue] = useState([])
  const manualUploadPromisesRef = useRef({})
  const [submittingManual, setSubmittingManual] = useState(false)

  const [notice, setNotice] = useState(null)

  useEffect(() => {
    if (!notice || notice.type !== 'success') return undefined
    const timer = setTimeout(() => setNotice(null), 3500)
    return () => clearTimeout(timer)
  }, [notice])

  async function loadTasksList(silent = false) {
    const startedAt = Date.now()
    if (silent) {
      setRefreshing(true)
      setRefreshedOk(false)
    }
    try {
      const tRes = await authFetch('/api/tasks?scope=calendar')
      if (tRes.ok) {
        const tData = await tRes.json()
        const list = Array.isArray(tData) ? tData : tData.tasks || []
        setExistingTasks(list)
      }
      if (silent) {
        const elapsed = Date.now() - startedAt
        if (elapsed < 450) {
          await new Promise((r) => setTimeout(r, 450 - elapsed))
        }
        setRefreshedOk(true)
        setTimeout(() => setRefreshedOk(false), 1500)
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
    const timer = setInterval(() => loadTasksList(false), 15000)
    const onFocus = () => loadTasksList(false)
    window.addEventListener('focus', onFocus)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [currentUserId])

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
        { clientId: clientId || null, clientName: selectedClientName, taskTitle: brief.trim().slice(0, 80) },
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
        { clientId: manualClientId || null, clientName: manualClientName, taskTitle: taskTitleSnap },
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

  function buildReferenceLinkAttachment(rawUrl) {
    const trimmed = String(rawUrl || '').trim()
    if (!trimmed) return null
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    const lower = normalized.toLowerCase()
    if (lower.includes('drive.google.com')) {
      return { url: normalized, originalName: 'Google Drive Link', type: 'drive_link' }
    }
    let label = 'Reference Link'
    if (lower.includes('instagram.com')) label = 'Instagram Reel / Post'
    else if (lower.includes('youtube.com') || lower.includes('youtu.be')) label = 'YouTube Link'
    else if (lower.includes('figma.com')) label = 'Figma Link'
    else {
      try {
        label = new URL(normalized).hostname.replace(/^www\./, '')
      } catch {
        label = 'Reference Link'
      }
    }
    return { url: normalized, originalName: label, type: 'external_link' }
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
    const snapAssignDate = manualAssignDate || selectedDate || null
    const snapDueDate = manualDueDate || snapAssignDate || null
    const snapPriority = manualPriority
    const snapApproval = manualApproval
    const snapFormat = manualFormat
    const snapPlatform = manualPlatform
    const snapDesc = manualDesc.trim()
    const snapDriveUrl = manualDriveUrl.trim()
    const snapAttachments = [...manualAttachments]

    const isEdit = Boolean(editingTaskId)
    const targetId = editingTaskId
    setManualTitle('')
    setManualDesc('')
    setManualDriveUrl('')
    setManualAttachments([])
    setEditingTaskId(null)

    setSubmittingManual(true)
    try {
      const uploadedList = pendingPromises.length > 0 ? (await Promise.all(pendingPromises)).filter(Boolean) : []
      const refLinkAtt = buildReferenceLinkAttachment(snapDriveUrl)
      const attachmentsPayload = [
        ...snapAttachments,
        ...uploadedList,
        ...(refLinkAtt ? [refLinkAtt] : []),
      ]
      const metaSummary = [
        snapDesc,
        `Format: ${snapFormat} | Platform: ${snapPlatform}`,
      ]
        .filter(Boolean)
        .join('\n\n')

      const res = await authFetch(isEdit ? `/api/tasks/${targetId}` : '/api/tasks', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: snapClientId,
          departmentId: snapDeptId,
          assigneeId: snapAssigneeId,
          title: snapTitle,
          description: metaSummary || null,
          assignDate: snapAssignDate,
          dueDate: snapDueDate,
          source: 'content_calendar',
          priority: snapPriority,
          isEscalation: snapPriority === 'P0',
          taskType: snapApproval === 'Manager → Client' ? 'approval' : inferTaskTypeFromFormat(snapFormat),
          requiresCreativeApproval: snapApproval !== 'None',
          attachments: attachmentsPayload.length ? attachmentsPayload : null,
        }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || d.message || (isEdit ? 'Failed to update task' : 'Failed to create task'))
      if (snapAssignDate) setSelectedDate(snapAssignDate)
      if (!keepFormOpen) setFormOpen(false)
      setNotice({
        type: 'success',
        text: isEdit
          ? `Task "${snapTitle}" updated (${snapAssignDate}, Deadline: ${snapDueDate})!`
          : `Task "${snapTitle}" scheduled for ${snapAssignDate} (Deadline: ${snapDueDate})!`,
      })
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

  const year = monthCursor.getFullYear()
  const monthIdx = monthCursor.getMonth()
  const monthLabel = monthCursor.toLocaleString('en-US', { month: 'long', year: 'numeric' })

  const isTaskInActivePeriod = (t) => {
    const dk = toDateKey(t.assign_date || t.assignDate || t.due_date || t.dueDate || t.created_at)
    if (!dk) return false
    if (kpiScope === 'month') {
      const ymPrefix = `${year}-${String(monthIdx + 1).padStart(2, '0')}`
      return dk.startsWith(ymPrefix)
    }
    if (kpiScope === 'year') {
      return dk.startsWith(`${kpiYear}-`)
    }
    if (kpiScope === 'range') {
      if (kpiFromDate && dk < kpiFromDate) return false
      if (kpiToDate && dk > kpiToDate) return false
      return true
    }
    return true
  }

  const periodScopedTasks = useMemo(() => {
    return existingTasks.filter(isTaskInActivePeriod)
  }, [existingTasks, kpiScope, year, monthIdx, kpiYear, kpiFromDate, kpiToDate])

  const ownershipCounts = useMemo(() => {
    const toMe = periodScopedTasks.filter((t) => currentUserId && Number(t.assignee_id) === currentUserId).length
    const byMe = periodScopedTasks.filter((t) => currentUserId && Number(t.created_by) === currentUserId).length
    return { all: periodScopedTasks.length, toMe, byMe }
  }, [periodScopedTasks, currentUserId])

  const ownershipScopedTasks = useMemo(() => {
    return periodScopedTasks.filter((t) => {
      if (calOwnershipTab === 'assigned_to_me' && Number(t.assignee_id) !== currentUserId) return false
      if (calOwnershipTab === 'assigned_by_me' && Number(t.created_by) !== currentUserId) return false
      return true
    })
  }, [periodScopedTasks, calOwnershipTab, currentUserId])

  const dynamicFilterOptions = useMemo(() => {
    const cMap = {}
    const dMap = {}
    const uMap = {}
    const sMap = { todo: 0, in_progress: 0, in_review: 0, changes_needed: 0, done: 0 }

    ownershipScopedTasks.forEach((t) => {
      if (t.client_id) {
        const cid = String(t.client_id)
        const cname = t.client_name || clientNameMap[cid] || `Client #${cid}`
        if (!cMap[cid]) cMap[cid] = { id: cid, name: cname, count: 0 }
        cMap[cid].count += 1
      }
      if (t.department_name) {
        const dname = String(t.department_name).trim()
        const key = dname.toLowerCase()
        if (!dMap[key]) dMap[key] = { name: dname, count: 0 }
        dMap[key].count += 1
      }
      if (t.assignee_id) {
        const uid = String(t.assignee_id)
        const uname = t.assignee_name || users.find((u) => String(u.id) === uid)?.name || `User #${uid}`
        if (!uMap[uid]) uMap[uid] = { id: uid, name: uname, count: 0 }
        uMap[uid].count += 1
      }
      const st = normalizeColumn(t)
      if (sMap[st] !== undefined) sMap[st] += 1
    })

    return {
      clients: Object.values(cMap).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      departments: Object.values(dMap).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      employees: Object.values(uMap).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      statuses: sMap,
    }
  }, [ownershipScopedTasks, clientNameMap, users])

  const filteredCalendarTasks = useMemo(() => {
    return ownershipScopedTasks.filter((t) => {
      if (calClientFilter !== 'all' && String(t.client_id || '') !== String(calClientFilter)) return false
      if (calDeptFilter !== 'all' && String(t.department_name || '').toLowerCase() !== String(calDeptFilter).toLowerCase()) {
        return false
      }
      if (calAssigneeFilter !== 'all' && String(t.assignee_id || '') !== String(calAssigneeFilter)) return false
      if (calStatusFilter !== 'all' && normalizeColumn(t) !== calStatusFilter) return false
      return true
    })
  }, [existingTasks, calOwnershipTab, currentUserId, calClientFilter, calDeptFilter, calAssigneeFilter, calStatusFilter])

  function extractShortNote(rawDesc) {
    if (!rawDesc) return ''
    return String(rawDesc)
      .replace(/\n*\s*Format:\s*[^|\n]+(?:\|\s*Platform:\s*[^\n]+)?/gi, '')
      .trim()
  }

  function cancelEditInMainForm() {
    setEditingTaskId(null)
    setManualTitle('')
    setManualDesc('')
    setManualDriveUrl('')
    setManualAttachments([])
    if (!keepFormOpen) setFormOpen(false)
  }

  function openEditInMainForm(t) {
    const rawDesc = String(t.description || '')
    const fmtMatch = rawDesc.match(/Format:\s*([^|\n]+)/i)
    const platMatch = rawDesc.match(/Platform:\s*([^\n]+)/i)
    const cleanNote = extractShortNote(rawDesc)
    const atts = normalizeAttachments(t.attachments || t.attachments_json)
    const linkAtt = atts.find((a) => a?.type === 'external_link' || a?.type === 'drive_link')
    const fileAtts = atts.filter((a) => a !== linkAtt)

    setEditingTaskId(t.id)
    setManualTitle(t.title || '')
    setManualClientId(t.client_id ? String(t.client_id) : '')
    if (t.department_name) setManualDept(t.department_name)
    if (fmtMatch?.[1]) setManualFormat(fmtMatch[1].trim())
    if (platMatch?.[1]) setManualPlatform(platMatch[1].trim())
    setManualAssigneeId(t.assignee_id ? String(t.assignee_id) : '')
    setManualAssignDate(toDateKey(t.assign_date || t.assignDate || t.created_at) || new Date().toISOString().slice(0, 10))
    setManualDueDate(toDateKey(t.due_date || t.dueDate || t.assign_date || t.created_at) || new Date().toISOString().slice(0, 10))
    setManualPriority(t.priority || 'P1')
    setManualDesc(cleanNote)
    setManualDriveUrl(linkAtt?.url || '')
    setManualAttachments(fileAtts)
    setFormOpen(true)
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 60)
  }

  const tasksByDate = useMemo(() => {
    const map = {}
    filteredCalendarTasks.forEach((t) => {
      const dk = toDateKey(t.assign_date || t.assignDate || t.due_date || t.dueDate || t.created_at)
      if (!dk) return
      if (!map[dk]) map[dk] = []
      map[dk].push(t)
    })
    return map
  }, [filteredCalendarTasks])

  const kpiScopedTasks = filteredCalendarTasks

  const kpiYearsList = useMemo(() => {
    const set = new Set([new Date().getFullYear(), year, 2025, 2026, 2027])
    existingTasks.forEach((t) => {
      const dk = toDateKey(t.assign_date || t.assignDate || t.due_date || t.dueDate || t.created_at)
      if (dk) set.add(Number(dk.slice(0, 4)))
    })
    return Array.from(set).filter((y) => !Number.isNaN(y)).sort((a, b) => a - b)
  }, [existingTasks, year])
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
    const currentKey = toDateKey(task.assign_date || task.assignDate || task.due_date || task.dueDate || task.created_at)
    if (currentKey === targetDateKey) return

    setExistingTasks((prev) =>
      prev.map((t) => (Number(t.id) === Number(task.id) ? { ...t, assign_date: targetDateKey, assignDate: targetDateKey } : t))
    )
    setSelectedDate(targetDateKey)

    try {
      const res = await authFetch(`/api/tasks/${task.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignDate: targetDateKey }),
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
            <span className="ccp-pill-badge">
              {isAdminViewer
                ? 'Full Agency View'
                : isDeptHeadViewer
                ? `${currentUser?.department || 'Department'} + Team View`
                : 'My Assigned & Created'}
            </span>
          </div>
          <p className="tb-subtitle">
            Map deliverables manually on the calendar — assign deadline, priority &amp; specialist directly
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => {
              const next = !keepFormOpen
              setKeepFormOpen(next)
              try { localStorage.setItem('ace_cc_keep_form_open', String(next)) } catch {}
              if (next) setFormOpen(true)
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              height: 36,
              padding: '0 12px',
              borderRadius: 10,
              border: `1px solid ${keepFormOpen ? 'rgba(79, 70, 229, 0.4)' : 'var(--border)'}`,
              background: keepFormOpen ? 'rgba(79, 70, 229, 0.1)' : 'var(--card)',
              color: keepFormOpen ? '#4f46e5' : 'var(--text)',
              fontSize: 12.5,
              fontWeight: 650,
              cursor: 'pointer',
            }}
            title="Keep task creation form always open above the calendar"
          >
            <span
              style={{
                width: 30,
                height: 17,
                borderRadius: 999,
                background: keepFormOpen ? '#4f46e5' : '#94a3b8',
                position: 'relative',
                display: 'inline-block',
                transition: 'background 0.15s ease',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: 2,
                  left: keepFormOpen ? 15 : 2,
                  width: 13,
                  height: 13,
                  borderRadius: '50%',
                  background: '#ffffff',
                  transition: 'left 0.15s ease',
                }}
              />
            </span>
            <span>Keep Form Open</span>
          </button>

          {!keepFormOpen && (
            <button
              type="button"
              className="tb-btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: 'linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)',
                boxShadow: '0 4px 12px rgba(79, 70, 229, 0.25)',
              }}
              onClick={() => setFormOpen((v) => !v)}
            >
              <Plus size={15} />
              <span>{formOpen ? 'Hide Form' : 'Add Task'}</span>
            </button>
          )}
        </div>
      </header>

      {notice && <div className={`tb-notice ${notice.type}`}>{notice.text}</div>}

      {/* Colorful Manual Calendar Mapping Form */}
      {isFormVisible && (
        <form
          ref={formRef}
          className="tb-card"
          onSubmit={handleCreateManual}
          style={{
            border: '1.5px solid rgba(79, 70, 229, 0.42)',
            borderTop: '4px solid #4f46e5',
            borderRadius: 16,
            background: 'linear-gradient(180deg, rgba(79, 70, 229, 0.07) 0%, rgba(37, 99, 235, 0.03) 100%)',
            boxShadow: '0 14px 32px -10px rgba(79, 70, 229, 0.18)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{
                padding: '3px 9px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 700,
                background: editingTaskId ? 'rgba(245, 158, 11, 0.16)' : 'linear-gradient(135deg, rgba(37,99,235,0.14), rgba(124,58,237,0.14))',
                color: editingTaskId ? '#b45309' : '#4f46e5',
              }}>
                {editingTaskId ? 'EDITING TASK' : 'NEW DELIVERABLE'}
              </span>
              <span style={{ fontSize: 13, fontWeight: 650, color: 'var(--text)' }}>
                {editingTaskId ? 'Update Scheduled Task & Calendar Mapping' : 'Assign Task & Map to Calendar'}
              </span>
            </div>
            {(editingTaskId || !keepFormOpen) && (
              <button
                type="button"
                className="tb-btn-outline"
                style={{ padding: '4px 8px' }}
                onClick={editingTaskId ? cancelEditInMainForm : () => setFormOpen(false)}
                aria-label="Close form"
              >
                <X size={14} />
              </button>
            )}
          </div>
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
                  const pickDept = (patterns) => {
                    const match = deptNames.find((dn) => patterns.some((rx) => rx.test(dn)))
                    if (match) setManualDept(match)
                  }
                  if (/reel|video|ugc|motion|testimonial|footage/i.test(fmt)) {
                    pickDept([/video/i])
                  } else if (/static|carousel|story|graphic|banner|thumbnail|brochure|ui\s*\/\s*ux|mockup|ad creative/i.test(fmt)) {
                    pickDept([/graphic/i])
                  } else if (/meta ads|google ads|pixel|conversion|a\/b test/i.test(fmt)) {
                    pickDept([/ad\s*run/i, /ads/i])
                    if (/google ads/i.test(fmt)) setManualPlatform('Google Ads')
                    else if (/meta ads/i.test(fmt)) setManualPlatform('Meta Ads')
                  } else if (/calendar|caption|blog|community/i.test(fmt)) {
                    pickDept([/social/i])
                  } else if (/landing|frontend|backend|api|admin|database|bug|performance|seo|payment|crm|webhook|auth|security|mobile|server|devops|domain|dns|hosting|shopify|woocommerce|wordpress|website/i.test(fmt)) {
                    pickDept([/it\s*&?\s*tech/i, /website/i, /tech/i])
                    if (/mobile app/i.test(fmt)) setManualPlatform('Mobile App (Android / iOS)')
                    else if (/admin panel/i.test(fmt)) setManualPlatform('Admin Panel')
                    else if (/shopify|woocommerce/i.test(fmt)) setManualPlatform('Shopify / E-commerce')
                    else if (/wordpress/i.test(fmt)) setManualPlatform('WordPress')
                    else if (/backend|database|server|devops|crm|webhook/i.test(fmt)) setManualPlatform('Backend / Cloud Server')
                    else setManualPlatform('Website')
                  }
                }}
              >
                <optgroup label="IT &amp; Tech / Web &amp; App">
                  <option value="Website Page / Landing Page">Website Page / Landing Page</option>
                  <option value="Frontend UI / Component">Frontend UI / Component</option>
                  <option value="Backend / REST API">Backend / REST API</option>
                  <option value="Admin Panel / Dashboard Feature">Admin Panel / Dashboard Feature</option>
                  <option value="Database / Schema Migration">Database / Schema Migration</option>
                  <option value="Bug Fix / Hotfix">Bug Fix / Hotfix</option>
                  <option value="Performance / Speed Optimization">Performance / Speed Optimization</option>
                  <option value="SEO / Technical Audit & Schema">SEO / Technical Audit &amp; Schema</option>
                  <option value="Payment Gateway / Checkout Integration">Payment Gateway / Checkout Integration</option>
                  <option value="CRM / Webhook / API Integration">CRM / Webhook / API Integration</option>
                  <option value="Authentication / Security / SSL">Authentication / Security / SSL</option>
                  <option value="Mobile App Feature (iOS / Android)">Mobile App Feature (iOS / Android)</option>
                  <option value="Server Deployment / DevOps / CI-CD">Server Deployment / DevOps / CI-CD</option>
                  <option value="Domain / DNS / Hosting Setup">Domain / DNS / Hosting Setup</option>
                  <option value="E-commerce / Shopify / WooCommerce">E-commerce / Shopify / WooCommerce</option>
                  <option value="WordPress / CMS Update">WordPress / CMS Update</option>
                </optgroup>
                <optgroup label="Video &amp; Motion">
                  <option value="Reel">Reel</option>
                  <option value="UGC Video">UGC Video</option>
                  <option value="YouTube Video (Long-form)">YouTube Video (Long-form)</option>
                  <option value="Product Demo / Explainer Video">Product Demo / Explainer Video</option>
                  <option value="Motion Graphics / Logo Animation">Motion Graphics / Logo Animation</option>
                  <option value="Testimonial Video">Testimonial Video</option>
                  <option value="Ad Video Creative">Ad Video Creative</option>
                  <option value="Raw Footage Edit / Revision">Raw Footage Edit / Revision</option>
                </optgroup>
                <optgroup label="Graphics &amp; Design">
                  <option value="Carousel">Carousel</option>
                  <option value="Static Post">Static Post</option>
                  <option value="Story">Story</option>
                  <option value="Ad Creative (Banner / Poster)">Ad Creative (Banner / Poster)</option>
                  <option value="Website Banner / Hero Image">Website Banner / Hero Image</option>
                  <option value="Thumbnail">Thumbnail</option>
                  <option value="Brochure / Flyer / Print">Brochure / Flyer / Print</option>
                  <option value="UI / UX Mockup (Figma)">UI / UX Mockup (Figma)</option>
                </optgroup>
                <optgroup label="Social Media &amp; Content">
                  <option value="Content Calendar / Monthly Plan">Content Calendar / Monthly Plan</option>
                  <option value="Caption & Hashtag Copy">Caption &amp; Hashtag Copy</option>
                  <option value="Blog / Article / SEO Copy">Blog / Article / SEO Copy</option>
                  <option value="Community / DM / Comment Management">Community / DM / Comment Management</option>
                </optgroup>
                <optgroup label="Performance Ads">
                  <option value="Meta Ads Campaign Setup">Meta Ads Campaign Setup</option>
                  <option value="Google Ads Campaign Setup">Google Ads Campaign Setup</option>
                  <option value="Pixel / Conversion Tracking (GTM / CAPI)">Pixel / Conversion Tracking (GTM / CAPI)</option>
                  <option value="Ad Optimization & A/B Test">Ad Optimization &amp; A/B Test</option>
                </optgroup>
              </select>
            </div>

            <div className="tb-field">
              <label>Platform</label>
              <select className="tb-select" value={manualPlatform} onChange={(e) => setManualPlatform(e.target.value)}>
                <optgroup label="Social &amp; Ads">
                  <option value="Instagram">Instagram</option>
                  <option value="Facebook">Facebook</option>
                  <option value="YouTube">YouTube</option>
                  <option value="LinkedIn">LinkedIn</option>
                  <option value="Meta Ads">Meta Ads</option>
                  <option value="Google Ads">Google Ads</option>
                  <option value="WhatsApp">WhatsApp</option>
                </optgroup>
                <optgroup label="Web, App &amp; Tech">
                  <option value="Website">Website</option>
                  <option value="Admin Panel">Admin Panel</option>
                  <option value="Mobile App (Android / iOS)">Mobile App (Android / iOS)</option>
                  <option value="Shopify / E-commerce">Shopify / E-commerce</option>
                  <option value="WordPress">WordPress</option>
                  <option value="Backend / Cloud Server">Backend / Cloud Server</option>
                  <option value="CRM / Internal Tool">CRM / Internal Tool</option>
                </optgroup>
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
              <label>Assign Date * (Auto-assigns on this date)</label>
              <input
                type="date"
                className="tb-input"
                value={manualAssignDate}
                onChange={(e) => {
                  const val = e.target.value
                  setManualAssignDate(val)
                  if (manualDueDate && val && manualDueDate < val) {
                    setManualDueDate(val)
                  }
                }}
                required
              />
            </div>

            <div className="tb-field">
              <label>Delivery Deadline *</label>
              <input
                type="date"
                className="tb-input"
                min={manualAssignDate || undefined}
                value={manualDueDate}
                onChange={(e) => setManualDueDate(e.target.value)}
                required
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
              <label>Reference / Video / Website Link (Any URL)</label>
              <input
                type="text"
                className="tb-input"
                placeholder="Paste Instagram Reel, Website, YouTube, Figma, or Drive URL..."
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
                  ...(buildReferenceLinkAttachment(manualDriveUrl) ? [buildReferenceLinkAttachment(manualDriveUrl)] : []),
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
            <button
              type="submit"
              className="tb-btn-primary"
              disabled={submittingManual}
              style={{
                background: 'linear-gradient(135deg, #2563eb 0%, #4f46e5 50%, #7c3aed 100%)',
                boxShadow: '0 4px 14px rgba(79, 70, 229, 0.28)',
              }}
            >
              {submittingManual
                ? (editingTaskId ? 'Updating Task...' : 'Mapping to Calendar...')
                : (editingTaskId ? 'Update Scheduled Task' : 'Dispatch & Map to Calendar')}
            </button>
            {editingTaskId && (
              <button
                type="button"
                className="tb-btn-outline"
                onClick={cancelEditInMainForm}
              >
                Cancel Edit
              </button>
            )}
            <span className="tb-helper">
              Task will appear on the calendar below, department board, and assignee&apos;s My work.
            </span>
          </div>
        </form>
      )}

      {/* KPI Period Scope Selector + Summary Strip */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {[
              { id: 'month', label: `Month (${monthCursor.toLocaleString('en-US', { month: 'short', year: 'numeric' })})` },
              { id: 'year', label: `Year (${kpiYear})` },
              { id: 'range', label: 'Date Range' },
            ].map((s) => {
              const active = kpiScope === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setKpiScope(s.id)}
                  style={{
                    height: 32,
                    padding: '0 13px',
                    borderRadius: 999,
                    border: `1px solid ${active ? '#4f46e5' : 'var(--border)'}`,
                    background: active ? 'rgba(79, 70, 229, 0.12)' : 'var(--card)',
                    color: active ? '#4f46e5' : 'var(--muted)',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {s.label}
                </button>
              )
            })}
          </div>

          {kpiScope === 'year' && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>Select Year:</span>
              <select
                className="tb-select"
                style={{ width: 'auto', height: 32, padding: '0 10px', fontSize: 12.5, borderRadius: 9 }}
                value={kpiYear}
                onChange={(e) => setKpiYear(Number(e.target.value))}
              >
                {kpiYearsList.map((yr) => (
                  <option key={yr} value={yr}>{yr}</option>
                ))}
              </select>
            </div>
          )}

          {kpiScope === 'range' && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>From</span>
              <input
                type="date"
                className="tb-input"
                style={{ width: 'auto', height: 32, padding: '0 10px', fontSize: 12, borderRadius: 9 }}
                value={kpiFromDate}
                onChange={(e) => setKpiFromDate(e.target.value)}
              />
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>To</span>
              <input
                type="date"
                className="tb-input"
                style={{ width: 'auto', height: 32, padding: '0 10px', fontSize: 12, borderRadius: 9 }}
                value={kpiToDate}
                onChange={(e) => setKpiToDate(e.target.value)}
              />
            </div>
          )}
        </div>

        <div className="ccp-kpis">
          <div className="ccp-kpi-card is-total">
            <span>Total Mapped</span>
            <strong>{kpiScopedTasks.length}</strong>
          </div>
          <div className="ccp-kpi-card is-todo">
            <span>Scheduled / Todo</span>
            <strong>{kpiScopedTasks.filter((t) => normalizeColumn(t) === 'todo').length}</strong>
          </div>
          <div className="ccp-kpi-card is-progress">
            <span>In Progress / Review</span>
            <strong>{kpiScopedTasks.filter((t) => ['in_progress', 'in_review', 'changes_needed'].includes(normalizeColumn(t))).length}</strong>
          </div>
          <div className="ccp-kpi-card is-done">
            <span>Delivered (Done)</span>
            <strong>{kpiScopedTasks.filter((t) => normalizeColumn(t) === 'done').length}</strong>
          </div>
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

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {/* Date Navigation & Refresh First (Bigger & Prominent) */}
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <button
                type="button"
                className="tb-btn-outline"
                style={{ width: 36, height: 36, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10 }}
                onClick={() => {
                  const next = new Date(year, monthIdx - 1, 1)
                  setMonthCursor(next)
                  const nextYm = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
                  setSelectedDate(todayKey.startsWith(nextYm) ? todayKey : `${nextYm}-01`)
                }}
                aria-label="Previous month"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                className="tb-btn-outline"
                style={{
                  height: 36,
                  padding: '0 15px',
                  fontSize: 13,
                  fontWeight: 700,
                  borderRadius: 10,
                  background: 'rgba(37, 99, 235, 0.08)',
                  borderColor: 'rgba(37, 99, 235, 0.35)',
                  color: '#2563eb',
                }}
                onClick={() => {
                  const now = new Date()
                  setMonthCursor(new Date(now.getFullYear(), now.getMonth(), 1))
                  setSelectedDate(todayKey)
                  setManualAssignDate(todayKey)
                }}
              >
                Today
              </button>
              <button
                type="button"
                className="tb-btn-outline"
                style={{ width: 36, height: 36, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10 }}
                onClick={() => {
                  const next = new Date(year, monthIdx + 1, 1)
                  setMonthCursor(next)
                  const nextYm = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
                  setSelectedDate(todayKey.startsWith(nextYm) ? todayKey : `${nextYm}-01`)
                }}
                aria-label="Next month"
              >
                <ChevronRight size={15} />
              </button>
            </div>

            <button
              type="button"
              className="tb-btn-outline"
              style={{
                height: 36,
                padding: '0 13px',
                fontSize: 12.5,
                fontWeight: 650,
                borderRadius: 10,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                borderColor: refreshedOk ? 'rgba(16, 185, 129, 0.45)' : refreshing ? 'rgba(79, 70, 229, 0.45)' : undefined,
                background: refreshedOk ? 'rgba(16, 185, 129, 0.1)' : refreshing ? 'rgba(79, 70, 229, 0.08)' : undefined,
                color: refreshedOk ? '#059669' : refreshing ? '#4f46e5' : undefined,
                transition: 'all 0.18s ease',
              }}
              onClick={() => loadTasksList(true)}
              disabled={refreshing}
            >
              <RefreshCw size={13} className={refreshing ? 'ccp-spin' : ''} />
              <span>{refreshing ? 'Syncing...' : refreshedOk ? 'Synced ✓' : 'Refresh'}</span>
            </button>

            {/* Smart Color-Coded Filter Dropdowns */}
            {[
              {
                key: 'client',
                val: calClientFilter,
                set: setCalClientFilter,
                color: '#2563eb',
                soft: 'rgba(37, 99, 235, 0.1)',
                border: 'rgba(37, 99, 235, 0.38)',
                allLabel: `All Clients (${dynamicFilterOptions.clients.length})`,
                options: dynamicFilterOptions.clients.map((c) => ({ value: c.id, label: `${c.name} (${c.count})` })),
              },
              {
                key: 'dept',
                val: calDeptFilter,
                set: setCalDeptFilter,
                color: '#7c3aed',
                soft: 'rgba(124, 58, 237, 0.1)',
                border: 'rgba(124, 58, 237, 0.38)',
                allLabel: `All Depts (${dynamicFilterOptions.departments.length})`,
                options: dynamicFilterOptions.departments.map((d) => ({ value: d.name, label: `${d.name} (${d.count})` })),
              },
              {
                key: 'emp',
                val: calAssigneeFilter,
                set: setCalAssigneeFilter,
                color: '#059669',
                soft: 'rgba(5, 150, 105, 0.1)',
                border: 'rgba(5, 150, 105, 0.38)',
                allLabel: `All Assignees (${dynamicFilterOptions.employees.length})`,
                options: dynamicFilterOptions.employees.map((u) => ({ value: u.id, label: `${u.name} (${u.count})` })),
              },
              {
                key: 'status',
                val: calStatusFilter,
                set: setCalStatusFilter,
                color: '#d97706',
                soft: 'rgba(217, 119, 6, 0.1)',
                border: 'rgba(217, 119, 6, 0.38)',
                allLabel: 'All Status',
                options: [
                  { value: 'todo', label: `Scheduled (${dynamicFilterOptions.statuses.todo})` },
                  { value: 'in_progress', label: `In Progress (${dynamicFilterOptions.statuses.in_progress})` },
                  { value: 'in_review', label: `In Review (${dynamicFilterOptions.statuses.in_review})` },
                  { value: 'changes_needed', label: `Changes (${dynamicFilterOptions.statuses.changes_needed})` },
                  { value: 'done', label: `Done (${dynamicFilterOptions.statuses.done})` },
                ],
              },
            ].map((flt) => {
              const isActive = flt.val !== 'all'
              return (
                <div
                  key={flt.key}
                  style={{
                    position: 'relative',
                    display: 'inline-flex',
                    alignItems: 'center',
                    height: 36,
                    borderRadius: 10,
                    border: `1px solid ${isActive ? flt.border : 'var(--border)'}`,
                    background: isActive ? flt.soft : 'var(--card-2)',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <select
                    value={flt.val}
                    onChange={(e) => flt.set(e.target.value)}
                    style={{
                      appearance: 'none',
                      WebkitAppearance: 'none',
                      MozAppearance: 'none',
                      backgroundImage: 'none',
                      background: 'transparent',
                      border: 'none',
                      outline: 'none',
                      boxShadow: 'none',
                      color: isActive ? flt.color : 'var(--text)',
                      fontSize: 12,
                      fontWeight: isActive ? 700 : 600,
                      padding: '0 32px 0 11px',
                      height: '100%',
                      cursor: 'pointer',
                      maxWidth: 165,
                    }}
                  >
                    <option value="all" style={{ color: '#111827', background: '#ffffff' }}>{flt.allLabel}</option>
                    {flt.options.map((o) => (
                      <option key={o.value} value={o.value} style={{ color: '#111827', background: '#ffffff' }}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <span
                    style={{
                      position: 'absolute',
                      right: 7,
                      width: 19,
                      height: 19,
                      borderRadius: 6,
                      background: isActive ? flt.soft : 'var(--panel)',
                      border: `1px solid ${isActive ? flt.border : 'var(--border)'}`,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      pointerEvents: 'none',
                      color: isActive ? flt.color : 'var(--muted)',
                    }}
                  >
                    <ChevronDown size={11} strokeWidth={2.5} />
                  </span>
                </div>
              )
            })}
            {(calClientFilter !== 'all' || calDeptFilter !== 'all' || calAssigneeFilter !== 'all' || calStatusFilter !== 'all') && (
              <button
                type="button"
                className="tb-btn-outline"
                style={{ padding: '0 11px', fontSize: 12, height: 36, borderRadius: 10, color: '#ef4444', borderColor: 'rgba(239,68,68,0.35)' }}
                onClick={() => {
                  setCalClientFilter('all')
                  setCalDeptFilter('all')
                  setCalAssigneeFilter('all')
                  setCalStatusFilter('all')
                }}
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Prominent Colorful Ownership Tabs */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: 10,
            marginBottom: 12,
          }}
        >
          {[
            {
              id: 'all',
              label: isAdminViewer ? 'All Tasks' : isDeptHeadViewer ? 'Dept & Team Tasks' : 'All My Tasks',
              count: ownershipCounts.all,
              sub: isAdminViewer
                ? 'Full agency roadmap'
                : isDeptHeadViewer
                ? `${currentUser?.department || 'Department'} & your tasks`
                : 'Assigned to or created by you',
              activeBg: 'linear-gradient(135deg, #2563eb 0%, #4f46e5 100%)',
              softBg: 'rgba(37, 99, 235, 0.08)',
              border: 'rgba(37, 99, 235, 0.3)',
              color: '#2563eb',
            },
            {
              id: 'assigned_to_me',
              label: 'Assigned to Me',
              count: ownershipCounts.toMe,
              sub: 'Tasks assigned to you',
              activeBg: 'linear-gradient(135deg, #059669 0%, #0d9488 100%)',
              softBg: 'rgba(5, 150, 105, 0.08)',
              border: 'rgba(5, 150, 105, 0.3)',
              color: '#059669',
            },
            {
              id: 'assigned_by_me',
              label: 'Assigned by Me',
              count: ownershipCounts.byMe,
              sub: 'Tasks you assigned',
              activeBg: 'linear-gradient(135deg, #7c3aed 0%, #9333ea 100%)',
              softBg: 'rgba(124, 58, 237, 0.08)',
              border: 'rgba(124, 58, 237, 0.3)',
              color: '#7c3aed',
            },
          ].map((tab) => {
            const active = calOwnershipTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCalOwnershipTab(tab.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 16px',
                  borderRadius: 12,
                  border: `1.5px solid ${active ? 'transparent' : tab.border}`,
                  background: active ? tab.activeBg : tab.softBg,
                  color: active ? '#ffffff' : 'var(--text)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  boxShadow: active ? '0 8px 18px rgba(15, 23, 42, 0.16)' : 'none',
                  transition: 'all 0.16s ease',
                }}
              >
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 750, lineHeight: 1.2 }}>{tab.label}</div>
                  <div style={{ fontSize: 11.5, marginTop: 2, opacity: active ? 0.88 : 0.72, color: active ? '#ffffff' : 'var(--muted)' }}>
                    {tab.sub}
                  </div>
                </div>
                <span
                  style={{
                    minWidth: 32,
                    height: 30,
                    padding: '0 10px',
                    borderRadius: 999,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 14,
                    fontWeight: 800,
                    background: active ? 'rgba(255, 255, 255, 0.22)' : 'var(--panel)',
                    color: active ? '#ffffff' : tab.color,
                    border: active ? '1px solid rgba(255,255,255,0.28)' : `1px solid ${tab.border}`,
                  }}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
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
                const isWeekend = idx % 7 === 0 || idx % 7 === 6
                const hasTasks = cell.items.length > 0
                return (
                  <div
                    key={cell.dateKey}
                    className={`ccp-cal-cell ${isWeekend ? 'is-weekend' : ''} ${hasTasks ? 'has-tasks' : ''} ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''} ${isDragOver ? 'is-drag-over' : ''}`}
                    onClick={() => {
                      setSelectedDate(cell.dateKey)
                      setManualAssignDate(cell.dateKey)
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
                      {hasTasks && (
                        <span className="ccp-cell-count">{cell.items.length}</span>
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

          <div className="ccp-card" style={{ padding: 16 }}>
            <div className="ccp-card-head" style={{ marginBottom: 14, paddingBottom: 12, borderBottom: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                {selectedDate && (
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 12,
                      background: 'linear-gradient(135deg, #2563eb 0%, #6366f1 100%)',
                      color: '#ffffff',
                      boxShadow: '0 6px 14px rgba(37, 99, 235, 0.25)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      lineHeight: 1.05,
                      flexShrink: 0,
                    }}
                  >
                    <span style={{ fontSize: 14.5, fontWeight: 800 }}>
                      {selectedDate.slice(8, 10)}
                    </span>
                    <span style={{ fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase', opacity: 0.9 }}>
                      {new Date(`${selectedDate}T00:00:00`).toLocaleString('en-US', { month: 'short' })}
                    </span>
                  </div>
                )}
                <div>
                  <h3 style={{ fontSize: 15, fontWeight: 750 }}>{selectedDateFormatted}</h3>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                    Scheduled deliverables for this date
                  </span>
                </div>
              </div>
              <span
                style={{
                  padding: '4px 11px',
                  borderRadius: 999,
                  fontSize: 11.5,
                  fontWeight: 750,
                  background: selectedDayTasks.length > 0 ? 'rgba(79, 70, 229, 0.12)' : 'var(--card-2)',
                  border: `1px solid ${selectedDayTasks.length > 0 ? 'rgba(79, 70, 229, 0.3)' : 'var(--border)'}`,
                  color: selectedDayTasks.length > 0 ? '#4f46e5' : 'var(--muted)',
                }}
              >
                {selectedDayTasks.length} {selectedDayTasks.length === 1 ? 'task' : 'tasks'}
              </span>
            </div>

            {selectedDayTasks.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
                No tasks mapped for this date yet. Click &quot;Add Task&quot; above to schedule one.
              </p>
            ) : (
              <div className="ccp-detail-list">
                {selectedDayTasks.map((t) => {
                  const col = normalizeColumn(t)
                  const cName = t.client_name || clientNameMap[String(t.client_id)] || 'Internal'
                  const baseAtts = normalizeAttachments(t.attachments || t.attachments_json)
                  const existingUrls = new Set(baseAtts.map((a) => String(a?.url || '').trim()))
                  const descUrls = Array.from(new Set(String(t.description || '').match(/https?:\/\/[^\s<>"')]+/gi) || []))
                    .filter((u) => !existingUrls.has(u))
                    .map((u) => buildReferenceLinkAttachment(u))
                    .filter(Boolean)
                  const combinedMedia = [...baseAtts, ...descUrls]
                  const isP0 = t.priority === 'P0'
                  const isP1 = !t.priority || t.priority === 'P1'
                  return (
                    <div key={t.id} className={`ccp-detail-item is-${col}`}>
                      <div className="ccp-detail-top">
                        <span className="ccp-detail-title">{t.title}</span>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                          {(isSuperAdmin || (currentUserId && Number(t.created_by) === currentUserId)) && (
                            <button
                              type="button"
                              className="ccp-edit-btn"
                              onClick={() => openEditInMainForm(t)}
                              title="Edit task in main form"
                            >
                              <Pencil size={10} />
                              <span>Edit</span>
                            </button>
                          )}
                          <span
                            className={`ccp-task-chip is-${col}`}
                            style={{ cursor: 'default', borderLeft: 'none', padding: '3px 9px', borderRadius: 999, fontSize: 11 }}
                          >
                            {STATUS_LABELS[col]}
                          </span>
                        </div>
                      </div>
                      <div className="ccp-detail-meta">
                        <span className="ccp-tag is-client">
                          <Building2 size={10} />
                          {cName}
                        </span>
                        {(t.client_website || t.clientWebsite) && (
                          <button
                            type="button"
                            className="ccp-tag"
                            style={{
                              background: 'rgba(14, 165, 233, 0.1)',
                              borderColor: 'rgba(14, 165, 233, 0.3)',
                              color: '#0284c7',
                              cursor: 'pointer',
                            }}
                            onClick={(e) => {
                              e.stopPropagation()
                              window.open(t.client_website || t.clientWebsite, '_blank', 'noopener,noreferrer')
                            }}
                            title={t.client_website || t.clientWebsite}
                          >
                            <Globe size={10} />
                            Website
                          </button>
                        )}
                        <span
                          className="ccp-tag"
                          style={{
                            background: isP0 ? 'rgba(239,68,68,0.12)' : isP1 ? 'rgba(245,158,11,0.12)' : undefined,
                            borderColor: isP0 ? 'rgba(239,68,68,0.3)' : isP1 ? 'rgba(245,158,11,0.3)' : undefined,
                            color: isP0 ? '#dc2626' : isP1 ? '#b45309' : undefined,
                          }}
                        >
                          {t.priority || 'P1'}
                        </span>
                        {t.department_name && (
                          <span className="ccp-tag is-dept">{t.department_name}</span>
                        )}
                        {t.assignee_name && (
                          <span className="ccp-tag">
                            <User size={10} />
                            To: {t.assignee_name}
                          </span>
                        )}
                        {t.created_by_name && (
                          <span className="ccp-tag" style={{ background: 'var(--card-2)', color: 'var(--muted)' }}>
                            By: {t.created_by_name}
                          </span>
                        )}
                        {(t.due_date || t.dueDate) && (
                          <span className={`ccp-tag is-due ${col === 'done' ? 'is-done' : ''}`}>
                            <Clock size={10} />
                            Due {new Date(`${toDateKey(t.due_date || t.dueDate)}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                          </span>
                        )}
                      </div>
                      {extractShortNote(t.description) && (
                        <div
                          style={{
                            fontSize: 12,
                            lineHeight: 1.45,
                            color: 'var(--muted)',
                            background: 'var(--card-2)',
                            border: '1px solid var(--border)',
                            borderRadius: 8,
                            padding: '7px 10px',
                            whiteSpace: 'pre-wrap',
                          }}
                        >
                          {extractShortNote(t.description)}
                        </div>
                      )}
                      {combinedMedia.length > 0 && (
                        <div className="ccp-detail-media">
                          <TaskAttachmentsBar attachments={combinedMedia} compact />
                        </div>
                      )}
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
