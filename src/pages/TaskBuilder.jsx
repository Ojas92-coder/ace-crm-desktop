import React, { useEffect, useRef, useState } from 'react'
import { Sparkles, Trash2, Clock, CheckCircle2, AlertTriangle, Globe } from 'lucide-react'
import { authFetch } from '../utils/api'
import { uploadFileToCrmDrive } from '../utils/driveUpload'
import TaskAttachmentsBar, { formatFileSize } from '../components/TaskAttachmentsBar'
import './task-builder.css'

const DEFAULT_DEPARTMENTS = ['Ad run', 'Video', 'Graphics', 'Social media', 'Website']

function getTodayLocalDate() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function formatAssignedDateTime(raw) {
  if (!raw) return ''
  const dt = new Date(raw)
  if (Number.isNaN(dt.getTime())) return ''
  const datePart = dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const timePart = dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
  return `${datePart} · ${timePart}`
}

export default function TaskBuilder({ collapsed }) {
  const [mode, setMode] = useState('ai') // 'ai' | 'manual'
  const [clients, setClients] = useState([])
  const [users, setUsers] = useState([])
  const [departments, setDepartments] = useState([])
  const [whatsappTickets, setWhatsappTickets] = useState([])
  const [existingTasks, setExistingTasks] = useState([])
  const [taskSearch, setTaskSearch] = useState('')
  const [taskStatusFilter, setTaskStatusFilter] = useState('all')

  // With AI state
  const [clientId, setClientId] = useState('')
  const [source, setSource] = useState('Manual brief / New ticket')
  const [brief, setBrief] = useState('')
  const [aiUploads, setAiUploads] = useState([]) // [{ id, name, size, pct, status, uploadedFile, error }]
  const [uploadProgressMap, setUploadProgressMap] = useState({})
  const aiUploadPromisesRef = useRef({})
  const aiUploadControllersRef = useRef({})
  const [dispatchQueue, setDispatchQueue] = useState([]) // [{ id, clientName, taskCount, titles, uploadIds, status, error }]
  const [tbQueue, setTbQueue] = useState([]) // Manual task dispatches waiting for Drive uploads
  const [generating, setGenerating] = useState(false)
  const [suggestedTasks, setSuggestedTasks] = useState([])
  const [submittingAi, setSubmittingAi] = useState(false)

  // Manual mode state (includes full format, platform, slot, priority, approval, file upload & Drive link)
  const [manualTitle, setManualTitle] = useState('')
  const [manualDesc, setManualDesc] = useState('')
  const [manualClientId, setManualClientId] = useState('')
  const [manualDept, setManualDept] = useState('Social media')
  const [manualFormat, setManualFormat] = useState('Carousel')
  const [manualPlatform, setManualPlatform] = useState('Instagram')
  const [manualAssigneeId, setManualAssigneeId] = useState('')
  const [manualDueDate, setManualDueDate] = useState(() => getTodayLocalDate())
  const [manualScheduledSlot, setManualScheduledSlot] = useState('')
  const [manualPriority, setManualPriority] = useState('P1')
  const [manualApproval, setManualApproval] = useState('Manager')
  const [manualDriveUrl, setManualDriveUrl] = useState('')
  const [manualAttachments, setManualAttachments] = useState([])
  const [manualUploadQueue, setManualUploadQueue] = useState([])
  const manualUploadPromisesRef = useRef({})
  const manualUploadControllersRef = useRef({})
  const manualUploadProgressRef = useRef({})
  const manualUploadErrorsRef = useRef({})
  const manualDraftGenerationRef = useRef(0)
  const [submittingManual, setSubmittingManual] = useState(false)

  const [notice, setNotice] = useState(null)

  async function loadTasksList() {
    try {
      const tRes = await authFetch('/api/tasks')
      if (tRes.ok) {
        const tData = await tRes.json()
        const list = Array.isArray(tData) ? tData : tData.tasks || []
        setExistingTasks(list)
      }
    } catch {
      // non-fatal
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
          setUsers(
            list.filter(
              (u) =>
                u.is_active !== 0 &&
                String(u.role || '').toLowerCase() !== 'client' &&
                String(u.user_type || '').toLowerCase() !== 'client'
            )
          )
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
            setManualDept((cur) =>
              dData.departmentLoad.some((d) => String(d.name || '').toLowerCase() === String(cur || '').toLowerCase())
                ? cur
                : dData.departmentLoad[0].name
            )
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
  const manualDeptSpecialists = users.filter((u) => {
    if (!manualDept) return true
    return String(u.department || '').trim().toLowerCase() === String(manualDept).trim().toLowerCase()
  })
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
      const controller = new AbortController()
      aiUploadControllersRef.current[uploadId] = controller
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
          setAiUploads((prev) =>
            prev.map((u) => (u.id === uploadId ? { ...u, pct } : u))
          )
        },
        { signal: controller.signal }
      )
        .then((uploaded) => {
          delete aiUploadControllersRef.current[uploadId]
          setUploadProgressMap((prev) => ({ ...prev, [uploadId]: 100 }))
          setAiUploads((prev) =>
            prev.map((u) =>
              u.id === uploadId ? { ...u, pct: 100, status: 'done', uploadedFile: uploaded } : u
            )
          )
          return uploaded
        })
        .catch((err) => {
          const cancelled = controller.signal.aborted || err.name === 'AbortError'
          delete aiUploadControllersRef.current[uploadId]
          setAiUploads((prev) =>
            prev.map((u) =>
              u.id === uploadId
                ? { ...u, status: cancelled ? 'cancelled' : 'error', error: cancelled ? null : err.message || 'Upload failed' }
                : u
            )
          )
          if (cancelled) return null
          throw err
        })

      aiUploadPromisesRef.current[uploadId] = promise
    })

    e.target.value = ''
  }

  function removeAiUpload(uploadId) {
    aiUploadControllersRef.current[uploadId]?.abort()
    delete aiUploadControllersRef.current[uploadId]
    delete aiUploadPromisesRef.current[uploadId]
    setAiUploads((prev) => prev.filter((item) => item.id !== uploadId))
  }

  async function handleGenerateAi() {
    if (!brief.trim()) {
      setNotice({ type: 'error', text: 'Please enter a command or brief for AI.' })
      return
    }

    // Snapshot form inputs and IMMEDIATELY clear form so user can assign next task right away
    const snapshotClientId = clientId
    const snapshotClientName = selectedClientName || 'Internal'
    const snapshotSource = source
    const snapshotBrief = brief.trim()
    const snapshotUploads = aiUploads.filter((u) => !['error', 'cancelled'].includes(u.status))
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

    // Clear form immediately for fast consecutive task creation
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

      const today = getTodayLocalDate()
      const generated = (data.tasks || []).map((t) => ({
        title: t.title || 'New task',
        department: t.department || deptNames[0],
        assigneeId: t.assigneeId ? String(t.assigneeId) : '',
        assigneeName: t.assigneeName || 'Unassigned',
        dueDate: t.dueDate && String(t.dueDate).slice(0, 10) >= today ? String(t.dueDate).slice(0, 10) : today,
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
        dueDate: new Date().toISOString().slice(0, 10),
        approval: 'Manager',
        taskType: 'generic',
      },
    ])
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
            departmentName: t.department || null,
            assigneeId: t.assigneeId || null,
            title: t.title.trim(),
            description: descriptionText || null,
            dueDate: t.dueDate || null,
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

  async function handleAddAllToBoards() {
    const valid = suggestedTasks.filter((t) => String(t.title || '').trim())
    if (valid.length === 0) return

    const activeUploads = aiUploads.filter((u) => !['error', 'cancelled'].includes(u.status))
    const hasUploading = activeUploads.some((u) => u.status === 'uploading')
    const snapshotClientId = clientId
    const snapshotClientName = selectedClientName || 'Internal'
    const snapshotBrief = brief.trim()

    // Fast path: all files already uploaded (or no files attached)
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
          text: `Added ${valid.length} ${valid.length === 1 ? 'task' : 'tasks'} to department boards & assigned team members.`,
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

    // Background Queue path: video still uploading -> queue tasks & auto-create when upload completes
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
    setNotice({
      type: 'success',
      text: `Queued ${valid.length} ${valid.length === 1 ? 'task' : 'tasks'}! Video is uploading in background — tasks will auto-create as soon as upload finishes.`,
    })
    setSuggestedTasks([])
    setBrief('')
    setAiUploads([])

    try {
      const uploadedFiles = await Promise.all(
        uploadIds.map((id) => aiUploadPromisesRef.current[id]).filter(Boolean)
      )
      setDispatchQueue((prev) =>
        prev.map((q) => (q.id === queueId ? { ...q, status: 'creating' } : q))
      )
      await createTasksBatch({
        tasksPayload: valid,
        targetClientId: snapshotClientId,
        descriptionText: snapshotBrief,
        attachmentsList: uploadedFiles.filter(Boolean),
      })
      setDispatchQueue((prev) =>
        prev.map((q) => (q.id === queueId ? { ...q, status: 'done' } : q))
      )
      await loadTasksList()
    } catch (err) {
      setDispatchQueue((prev) =>
        prev.map((q) =>
          q.id === queueId ? { ...q, status: 'error', error: err.message || 'Task creation failed' } : q
        )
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
      const controller = new AbortController()
      controller.draftGeneration = manualDraftGenerationRef.current
      manualUploadControllersRef.current[uid] = controller
      manualUploadProgressRef.current[uid] = 0
      setManualUploadQueue((prev) => [...prev, { id: uid, name: file.name, size: file.size || 0, pct: 0, status: 'uploading' }])

      const p = uploadFileToCrmDrive(
        file,
        { clientId: manualClientId || null, clientName: manualClientName, taskTitle: taskTitleSnap },
        (pct) => {
          manualUploadProgressRef.current[uid] = pct
          setManualUploadQueue((prev) => prev.map((x) => (x.id === uid ? { ...x, pct } : x)))
          setTbQueue((prev) => prev.map((q) => {
            if (!q.uploadIds?.includes(uid)) return q
            const progress = q.uploadIds.reduce((sum, uploadId) => sum + Number(manualUploadProgressRef.current[uploadId] || 0), 0)
            return { ...q, uploadPct: Math.round(progress / q.uploadIds.length) }
          }))
        },
        { signal: controller.signal }
      )
        .then((uploaded) => {
          delete manualUploadControllersRef.current[uid]
          delete manualUploadErrorsRef.current[uid]
          if (uploaded && controller.draftGeneration === manualDraftGenerationRef.current) {
            setManualAttachments((prev) => [...prev, uploaded])
          }
          setManualUploadQueue((prev) => prev.filter((x) => x.id !== uid))
          delete manualUploadPromisesRef.current[uid]
          return uploaded
        })
        .catch((err) => {
          const cancelled = controller.signal.aborted || err.name === 'AbortError'
          delete manualUploadControllersRef.current[uid]
          delete manualUploadPromisesRef.current[uid]
          if (!cancelled) {
            manualUploadErrorsRef.current[uid] = err.message || `Upload failed for ${file.name}`
          }
          setManualUploadQueue((prev) => prev.map((x) =>
            x.id === uid ? { ...x, status: cancelled ? 'cancelled' : 'error', error: cancelled ? null : err.message } : x
          ))
          if (!cancelled && controller.draftGeneration === manualDraftGenerationRef.current) {
            setNotice({ type: 'error', text: err.message || `Upload failed for ${file.name}` })
          }
          return null
        })

      manualUploadPromisesRef.current[uid] = p
    }
    e.target.value = ''
  }

  function cancelManualUpload(uploadId) {
    manualUploadControllersRef.current[uploadId]?.abort()
    setManualUploadQueue((prev) => prev.map((item) =>
      item.id === uploadId ? { ...item, status: 'cancelled' } : item
    ))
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
    if (manualDueDate && manualDueDate < getTodayLocalDate()) {
      setNotice({ type: 'error', text: 'Due date cannot be before today.' })
      return
    }
    setNotice(null)

    const pendingUploadEntries = Object.entries(manualUploadPromisesRef.current)
    const pendingPromises = pendingUploadEntries.map(([, promise]) => promise)
    const snapTitle = manualTitle.trim()
    const snapClientId = manualClientId && manualClientId !== 'custom' ? manualClientId : null
    const snapClientName = clients.find((c) => String(c.id) === String(manualClientId))?.name || 'Internal'
    const snapDeptName = manualDept
    const snapDeptId = resolveDepartmentId(manualDept)
    const snapAssigneeId = manualAssigneeId || null
    const snapDueDate = manualDueDate || null
    const snapPriority = manualPriority
    const snapApproval = manualApproval
    const snapFormat = manualFormat
    const snapPlatform = manualPlatform
    const snapSlot = manualScheduledSlot.trim()
    const snapDesc = manualDesc.trim()
    const snapDriveUrl = manualDriveUrl.trim()
    const snapAttachments = [...manualAttachments]

    manualDraftGenerationRef.current += 1
    const dispatchedUploadIds = new Set(pendingUploadEntries.map(([uploadId]) => uploadId))
    for (const [uploadId] of pendingUploadEntries) {
      delete manualUploadPromisesRef.current[uploadId]
    }

    // Reset form immediately so user can keep creating tasks without waiting
    setManualTitle('')
    setManualDesc('')
    setManualScheduledSlot('')
    setManualDriveUrl('')
    setManualAttachments([])
    setManualUploadQueue((prev) => prev.filter((item) => !dispatchedUploadIds.has(item.id) && item.status === 'uploading'))

    if (pendingPromises.length > 0) {
      const queueId = `mq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      const uploadIdList = pendingUploadEntries.map(([uploadId]) => uploadId)
      setTbQueue((prev) => [
        {
          id: queueId,
          clientName: snapClientName,
          brief: snapTitle,
          status: 'waiting_upload',
          uploadIds: uploadIdList,
          fileNames: manualUploadQueue
            .filter((item) => dispatchedUploadIds.has(item.id))
            .map((item) => `${item.name} (${formatFileSize(item.size)})`),
          uploadPct: Math.round(
            pendingUploadEntries.reduce((sum, [uploadId]) => sum + Number(manualUploadProgressRef.current[uploadId] || 0), 0) /
              Math.max(1, pendingUploadEntries.length)
          ),
          createdCount: 0,
          createdTitles: [snapTitle],
          error: null,
        },
        ...prev,
      ])

      try {
        const uploadResults = await Promise.all(pendingPromises)
        const uploadedList = uploadResults.filter(Boolean)
        const firstUploadErr = uploadIdList.map((id) => manualUploadErrorsRef.current[id]).find(Boolean)
        if (uploadedList.length === 0 && firstUploadErr) {
          throw new Error(firstUploadErr)
        }
        setTbQueue((prev) => prev.map((q) => q.id === queueId ? { ...q, status: 'creating', uploadPct: 100 } : q))
        const normalizedLink = snapDriveUrl
          ? (/^https?:\/\//i.test(snapDriveUrl) ? snapDriveUrl : `https://${snapDriveUrl}`)
          : ''
        const attachmentsPayload = [
          ...snapAttachments,
          ...uploadedList,
          ...(normalizedLink
            ? [{ url: normalizedLink, originalName: 'Reference Link', type: 'external_link', mimetype: 'link/external' }]
            : []),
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
            departmentName: snapDeptName,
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
        setTbQueue((prev) =>
          prev.map((q) => (q.id === queueId
            ? {
                ...q,
                status: 'done',
                uploadPct: 100,
                createdCount: 1,
                warning: uploadedList.length < uploadResults.length
                  ? (firstUploadErr || 'Task dispatched; one or more uploads were cancelled or failed.')
                  : null,
              }
            : q
          ))
        )
        await loadTasksList()
      } catch (err) {
        setTbQueue((prev) =>
          prev.map((q) => (q.id === queueId ? { ...q, status: 'error', error: err.message } : q))
        )
      }
      return
    }

    setSubmittingManual(true)
    try {
      const normalizedLink = snapDriveUrl
        ? (/^https?:\/\//i.test(snapDriveUrl) ? snapDriveUrl : `https://${snapDriveUrl}`)
        : ''
      const attachmentsPayload = [
        ...snapAttachments,
        ...(normalizedLink
          ? [{ url: normalizedLink, originalName: 'Reference Link', type: 'external_link', mimetype: 'link/external' }]
          : []),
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
          departmentName: snapDeptName,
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
      setNotice({ type: 'success', text: `Task "${snapTitle}" dispatched to boards.` })
      loadTasksList()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setSubmittingManual(false)
    }
  }

  const filteredExistingTasks = existingTasks.filter((t) => {
    const isDone = t.board_column === 'done' || ['completed', 'approved'].includes(String(t.status || '').toLowerCase())
    if (taskStatusFilter === 'open' && isDone) return false
    if (taskStatusFilter === 'done' && !isDone) return false
    const q = taskSearch.trim().toLowerCase()
    if (!q) return true
    return (
      String(t.title || '').toLowerCase().includes(q) ||
      String(t.client_name || '').toLowerCase().includes(q) ||
      String(t.assignee_name || '').toLowerCase().includes(q) ||
      String(t.department_name || '').toLowerCase().includes(q)
    )
  })

  return (
    <div className={`tb-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* Header */}
      <header className="tb-header">
        <div>
          <h1>Task builder</h1>
          <p>Break a ticket into tasks with AI, or create a task manually</p>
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

      {/* MODE 1: WITH AI */}
      {mode === 'ai' && (
        <>
          <section className="tb-card">
            <div className="tb-grid-2">
              <div className="tb-field">
                <label>Client</label>
                <select
                  className="tb-select"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                >
                  <option value="">Internal</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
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
                    if (found?.body && !brief.trim()) {
                      setBrief(found.body)
                    }
                  }}
                >
                  <option value="Manual brief / New ticket">Manual brief / New ticket</option>
                  {whatsappTickets.map((m) => {
                    const label = `${m.ticket_id ? `Ticket #${m.ticket_id}` : `WhatsApp #${m.id}`} (${m.client_name || m.sender_name || 'Client'})`
                    return (
                      <option key={m.id} value={label}>
                        {label}
                      </option>
                    )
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
                            color: u.status === 'done' ? '#10b981' : u.status === 'error' ? '#ef4444' : u.status === 'cancelled' ? 'var(--muted)' : '#6366f1',
                          }}
                        >
                          {u.status === 'done'
                            ? 'Uploaded 100%'
                            : u.status === 'error'
                            ? u.error || 'Failed'
                            : u.status === 'cancelled'
                            ? 'Cancelled'
                            : `Uploading ${u.pct}%`}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeAiUpload(u.id)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', padding: 0, fontWeight: 700 }}
                          title={u.status === 'uploading' ? 'Stop upload' : 'Remove file'}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                    {u.status === 'uploading' && (
                      <div style={{ height: 5, borderRadius: 999, background: 'var(--border)', overflow: 'hidden' }}>
                        <div
                          style={{
                            height: '100%',
                            width: `${u.pct}%`,
                            background: 'linear-gradient(90deg, #6366f1, #10b981)',
                            transition: 'width 0.2s ease',
                          }}
                        />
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
              <label>AI Command / Brief</label>
              <textarea
                className="tb-textarea"
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
              />
            </div>

            <div className="tb-action-row">
              <button
                type="button"
                className="tb-btn-ai"
                onClick={handleGenerateAi}
                disabled={generating}
              >
                <Sparkles size={15} />
                <span>{generating ? 'Generating tasks...' : 'Generate tasks with AI'}</span>
              </button>
              <span className="tb-helper">
                AI suggests the department, assignee (based on current workload) and due date — you can edit everything.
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
                      <th style={{ width: 150 }}>Department</th>
                      <th style={{ width: 165 }}>Assignee</th>
                      <th style={{ width: 140 }}>Due</th>
                      <th style={{ width: 155 }}>Approval</th>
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
                            {deptNames.map((dn) => (
                              <option key={dn} value={dn}>
                                {dn}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <select
                            className="tb-cell-select"
                            value={row.assigneeId}
                            onChange={(e) => updateSuggestedRow(row.localId, 'assigneeId', e.target.value)}
                          >
                            <option value="">Unassigned</option>
                            {users.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.name}
                              </option>
                            ))}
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
                            onClick={() =>
                              setSuggestedTasks((prev) => prev.filter((r) => r.localId !== row.localId))
                            }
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
                <button
                  type="button"
                  className="tb-btn-primary"
                  onClick={handleAddAllToBoards}
                  disabled={submittingAi}
                >
                  {submittingAi
                    ? 'Adding to boards...'
                    : aiUploads.some((u) => u.status === 'uploading')
                    ? `Queue & Add ${suggestedTasks.length} to boards`
                    : `Add all ${suggestedTasks.length} to boards`}
                </button>
                <button type="button" className="tb-btn-outline" onClick={addBlankSuggestedRow}>
                  + Add a task
                </button>
                <span className="tb-helper">
                  {aiUploads.some((u) => u.status === 'uploading')
                    ? 'Video is uploading in background — tasks will auto-create once upload finishes.'
                    : 'Assignees will receive the task and due date notification automatically.'}
                </span>
              </div>
            </section>
          )}

          {/* BACKGROUND TASK DISPATCH QUEUE */}
          {dispatchQueue.length > 0 && (
            <section className="tb-card">
              <div className="tb-suggest-head">
                <div>
                  <h2>Task Processing Queue ({dispatchQueue.length})</h2>
                  <p className="tb-suggest-sub">
                    Tasks waiting for large video uploads automatically dispatch as soon as upload reaches 100%
                  </p>
                </div>
              </div>
              <div style={{ display: 'grid', gap: 10 }}>
                {dispatchQueue.map((q) => {
                  const avgPct =
                    q.status === 'done'
                      ? 100
                      : q.uploadIds.length > 0
                      ? Math.round(q.uploadIds.reduce((s, id) => s + Number(uploadProgressMap[id] ?? 0), 0) / q.uploadIds.length)
                      : q.status === 'analyzing_ai'
                      ? 30
                      : 90
                  return (
                    <div
                      key={q.id}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 12,
                        background: 'var(--card-2)',
                        border: `1px solid ${
                          q.status === 'done'
                            ? 'rgba(16, 185, 129, 0.35)'
                            : q.status === 'error'
                            ? 'rgba(239, 68, 68, 0.35)'
                            : 'rgba(99, 102, 241, 0.35)'
                        }`,
                        display: 'grid',
                        gap: 8,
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
                          <strong style={{ fontSize: 13.5, color: 'var(--text)' }}>
                            {q.clientName} · {q.titles.join(', ')}
                          </strong>
                        </div>
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: q.status === 'done' ? '#10b981' : q.status === 'error' ? '#ef4444' : '#6366f1',
                          }}
                        >
                          {q.status === 'done'
                            ? `Done (${q.taskCount} assigned)`
                            : q.status === 'analyzing_ai'
                            ? 'Processing · AI analyzing command...'
                            : q.status === 'creating'
                            ? 'Processing · Assigning task...'
                            : q.status === 'error'
                            ? `Failed: ${q.error}`
                            : `Processing · Video Upload ${avgPct}%`}
                        </span>
                      </div>

                      {q.status !== 'done' && q.status !== 'error' && (
                        <div style={{ height: 6, borderRadius: 999, background: 'var(--border)', overflow: 'hidden' }}>
                          <div
                            style={{
                              height: '100%',
                              width: `${avgPct}%`,
                              background: 'linear-gradient(90deg, #6366f1, #10b981)',
                              transition: 'width 0.25s ease',
                            }}
                          />
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          )}
        </>
      )}

      {/* MODE 2: MANUAL (All Original Dispatch Fields in Clean Design) */}
      {mode === 'manual' && (
        <>
        <form className="tb-card" onSubmit={handleCreateManual}>
          <div className="tb-grid-2">
            <div className="tb-field">
              <label>Client Account</label>
              <select
                className="tb-select"
                value={manualClientId}
                onChange={(e) => setManualClientId(e.target.value)}
              >
                <option value="">Select client account...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.tier ? `(${c.tier})` : ''}
                  </option>
                ))}
                <option value="custom">Other / Ace Digital Marketing</option>
              </select>
            </div>

            <div className="tb-field">
              <label>Deliverable / Task Title *</label>
              <input
                type="text"
                required
                className="tb-input"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="e.g. Q4 Growth Framework Carousel - 5 Slides"
              />
            </div>
          </div>

          <div className="tb-grid-2">
            <div className="tb-field">
              <label>Deliverable / Content Format</label>
              <select
                className="tb-select"
                value={manualFormat}
                onChange={(e) => {
                  const fmt = e.target.value
                  const platformMap = {
                    'UI/UX & Wireframe': 'Web App',
                    'Landing Page': 'Landing Page / Funnel',
                    'Frontend / Web Page': 'Website (Live)',
                    'Backend / REST API': 'Backend / API',
                    'Database & Schema': 'Database',
                    'Full-Stack Feature': 'Web App',
                    'Mobile App Feature': 'Android App',
                    'CMS / E-Commerce': 'CMS / E-Commerce',
                    'Third-Party Integration': 'Backend / API',
                    'SEO & Core Web Vitals': 'Website (Live)',
                    'QA & Bug Fix': 'Web App',
                    'Security & Auth': 'Backend / API',
                    'DevOps & Deployment': 'Cloud / Hosting / Server',
                    'CRM & Automation': 'CRM / Automation',
                  }
                  const socialPlatforms = ['Instagram', 'Meta Ads', 'TikTok', 'LinkedIn', 'YouTube', 'Facebook']
                  let nextPlatform = manualPlatform
                  if (platformMap[fmt]) {
                    if (socialPlatforms.includes(nextPlatform) || Object.values(platformMap).includes(nextPlatform)) {
                      nextPlatform = platformMap[fmt]
                    }
                  } else if (!socialPlatforms.includes(nextPlatform)) {
                    nextPlatform = 'Instagram'
                  }
                  setManualFormat(fmt)
                  setManualPlatform(nextPlatform)
                }}
              >
                <optgroup label="Social & Content">
                  <option value="Carousel">Carousel Post</option>
                  <option value="Reel">Instagram Reel / Video</option>
                  <option value="Static">Static Graphic Ad</option>
                  <option value="Story">Story Sequence</option>
                  <option value="Ad">Performance Meta Ad</option>
                </optgroup>
                <optgroup label="Website, Software & Tech Engineering">
                  <option value="UI/UX & Wireframe">UI/UX Design & Wireframe (Figma)</option>
                  <option value="Landing Page">Landing Page / Sales Funnel</option>
                  <option value="Frontend / Web Page">Frontend UI / Web Page Build</option>
                  <option value="Backend / REST API">Backend / REST API Development</option>
                  <option value="Database & Schema">Database Design / Migration</option>
                  <option value="Full-Stack Feature">Full-Stack Feature / Module</option>
                  <option value="Mobile App Feature">Mobile App Feature (Android / iOS)</option>
                  <option value="CMS / E-Commerce">WordPress / Shopify / E-Commerce</option>
                  <option value="Third-Party Integration">Payment / Webhook / API Integration</option>
                  <option value="SEO & Core Web Vitals">Technical SEO & Speed Optimization</option>
                  <option value="QA & Bug Fix">Bug Fix / QA Testing / Hotfix</option>
                  <option value="Security & Auth">Auth / Security Audit / SSL</option>
                  <option value="DevOps & Deployment">Server / Domain / CI-CD Deployment</option>
                  <option value="CRM & Automation">CRM / Workflow / AI Automation</option>
                </optgroup>
              </select>
            </div>

            <div className="tb-field">
              <label>Target Platform</label>
              <select
                className="tb-select"
                value={manualPlatform}
                onChange={(e) => setManualPlatform(e.target.value)}
              >
                <optgroup label="Social & Ads">
                  <option value="Instagram">Instagram</option>
                  <option value="Meta Ads">Meta Ads Manager</option>
                  <option value="TikTok">TikTok</option>
                  <option value="LinkedIn">LinkedIn</option>
                  <option value="YouTube">YouTube Shorts</option>
                  <option value="Facebook">Facebook</option>
                </optgroup>
                <optgroup label="Website, Software & Tech Stack">
                  <option value="Website (Live)">Client Website (Live)</option>
                  <option value="Landing Page / Funnel">Landing Page / Funnel</option>
                  <option value="Web App">Web App / SaaS Portal</option>
                  <option value="Backend / API">Backend / Server / API</option>
                  <option value="Database">Database / Data Store</option>
                  <option value="CMS / E-Commerce">CMS / E-Commerce Store</option>
                  <option value="Android App">Android App</option>
                  <option value="iOS App">iOS App</option>
                  <option value="Desktop App">Desktop Application</option>
                  <option value="Cloud / Hosting / Server">Cloud / Hosting / Server</option>
                  <option value="CRM / Automation">CRM / WhatsApp / AI Workflow</option>
                </optgroup>
              </select>
            </div>
          </div>

          <div className="tb-grid-2">
            <div className="tb-field">
              <label>Department</label>
              <select
                className="tb-select"
                value={manualDept}
                onChange={(e) => {
                  const nextDept = e.target.value
                  setManualDept(nextDept)
                  const currentEmp = users.find((u) => String(u.id) === String(manualAssigneeId))
                  if (
                    currentEmp &&
                    String(currentEmp.department || '').trim().toLowerCase() !== String(nextDept).trim().toLowerCase()
                  ) {
                    setManualAssigneeId('')
                  }
                }}
              >
                {deptNames.map((dn) => (
                  <option key={dn} value={dn}>
                    {dn}
                  </option>
                ))}
              </select>
            </div>

            <div className="tb-field">
              <label>Assigned Specialist (Employees &amp; Dept Heads)</label>
              <select
                className="tb-select"
                value={manualAssigneeId}
                onChange={(e) => setManualAssigneeId(e.target.value)}
              >
                <option value="">
                  {manualDeptSpecialists.length > 0
                    ? `Select from ${manualDept}...`
                    : `No employee in ${manualDept}`}
                </option>
                {manualDeptSpecialists.map((u) => {
                  const roleTag =
                    u.role === 'department_head' || u.role === 'dept_manager'
                      ? 'Dept Head'
                      : u.role === 'user' || u.role === 'employee'
                      ? 'Employee'
                      : u.role || ''
                  return (
                    <option key={u.id} value={u.id}>
                      {u.name || u.fullName}
                      {u.department ? ` — ${u.department}` : ''}
                      {roleTag ? ` (${roleTag})` : ''}
                    </option>
                  )
                })}
              </select>
            </div>
          </div>

          <div className="tb-grid-2" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
            <div className="tb-field">
              <label>Due date</label>
              <input
                type="date"
                className="tb-input"
                min={getTodayLocalDate()}
                value={manualDueDate}
                onChange={(e) => setManualDueDate(e.target.value)}
              />
            </div>

            <div className="tb-field">
              <label>Priority</label>
              <select
                className="tb-select"
                value={manualPriority}
                onChange={(e) => setManualPriority(e.target.value)}
              >
                <option value="P1">P1 — High</option>
                <option value="P2">P2 — Normal</option>
                <option value="P0">P0 — Escalation (4h SLA)</option>
              </select>
            </div>

            <div className="tb-field">
              <label>Approval</label>
              <select
                className="tb-select"
                value={manualApproval}
                onChange={(e) => setManualApproval(e.target.value)}
              >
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
              <label>Upload File (Auto-pushes to Google Drive if configured)</label>
              <input
                type="file"
                multiple
                className="tb-input"
                style={{ padding: '7px 10px', fontSize: 12.5 }}
                onChange={handleManualFileUpload}
              />
              {manualUploadQueue.length > 0 && (
                <div style={{ display: 'grid', gap: 6, marginTop: 8 }} aria-live="polite">
                  {manualUploadQueue.map((item) => (
                      <div key={item.id} title={item.error || ''} style={{ display: 'grid', gap: 3, fontSize: 11.5, color: item.status === 'error' ? '#ef4444' : 'var(--muted)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.name} {item.size ? `(${formatFileSize(item.size)})` : ''}
                        </span>
                        <span style={{ whiteSpace: 'nowrap' }}>
                          {item.status === 'cancelled' ? 'Cancelled' : item.status === 'error' ? (item.error || 'Failed') : `${item.pct}%`}
                          <button
                            type="button"
                            onClick={() => item.status === 'uploading'
                              ? cancelManualUpload(item.id)
                              : setManualUploadQueue((prev) => prev.filter((queued) => queued.id !== item.id))
                            }
                            style={{ marginLeft: 8, border: 0, background: 'transparent', color: item.status === 'uploading' ? '#ef4444' : 'var(--muted)', cursor: 'pointer', fontWeight: 700 }}
                            title={item.status === 'uploading' ? 'Stop upload' : 'Remove upload'}
                          >
                            {item.status === 'uploading' ? 'Stop' : '×'}
                          </button>
                        </span>
                      </div>
                      <div style={{ height: 4, borderRadius: 999, background: 'var(--border)', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${Math.max(2, Math.min(100, item.pct || 0))}%`,
                            height: '100%',
                            background: item.status === 'error' ? '#ef4444' : item.status === 'cancelled' ? '#94a3b8' : '#6366f1',
                            transition: 'width 0.2s ease',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="tb-field">
              <label>Reference / Drive / Website Link (Optional)</label>
              <input
                type="text"
                className="tb-input"
                placeholder="https://drive.google.com/... or any URL"
                value={manualDriveUrl}
                onChange={(e) => setManualDriveUrl(e.target.value)}
              />
            </div>
          </div>

          {manualAttachments.length > 0 && (
            <div style={{ display: 'grid', gap: 8 }}>
              <TaskAttachmentsBar attachments={manualAttachments} />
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
              {submittingManual ? 'Dispatching...' : 'Dispatch into Operations'}
            </button>
            <span className="tb-helper">
              Task will be added directly to the selected department board and assignee&apos;s My work.
            </span>
          </div>
        </form>
        {tbQueue.length > 0 && (
          <section className="tb-card" style={{ marginTop: 14 }}>
            <div className="tb-suggest-head">
              <div>
                <h2>Dispatch queue ({tbQueue.length})</h2>
                <p className="tb-suggest-sub">Tasks dispatch automatically when their uploads finish.</p>
              </div>
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              {tbQueue.map((item) => (
                <div key={item.id} style={{ display: 'grid', gap: 6, padding: '10px 12px', borderRadius: 10, background: 'var(--card-2)', border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 12.5 }}>
                    <strong>{item.brief}</strong>
                    <span style={{ color: item.status === 'error' ? '#ef4444' : item.status === 'done' ? '#10b981' : '#6366f1' }}>
                      {item.status === 'waiting_upload'
                        ? `Waiting for upload · ${item.uploadPct}%`
                        : item.status === 'creating'
                        ? 'Dispatching task…'
                        : item.status === 'done'
                        ? `Dispatched${item.warning ? ' · upload warning' : ''}`
                        : `Failed: ${item.error}`}
                    </span>
                  </div>
                  {item.fileNames?.length > 0 && <span className="tb-helper">{item.fileNames.join(', ')}</span>}
                  {item.status === 'waiting_upload' && (
                    <div style={{ height: 4, borderRadius: 999, background: 'var(--border)', overflow: 'hidden' }}>
                      <div style={{ width: `${Math.max(2, Math.min(100, item.uploadPct || 0))}%`, height: '100%', background: '#6366f1', transition: 'width 0.2s ease' }} />
                    </div>
                  )}
                  {item.warning && <span className="tb-helper" style={{ color: '#d97706' }}>{item.warning}</span>}
                </div>
              ))}
            </div>
          </section>
        )}
        </>
      )}

      {/* EXISTING TASKS LIST FROM DATABASE */}
      <section className="tb-card">
        <div className="tb-suggest-head">
          <div>
            <h2>Existing tasks ({filteredExistingTasks.length})</h2>
            <p className="tb-suggest-sub">All tasks saved in your CRM</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <input
              type="text"
              className="tb-input"
              style={{ width: 220, padding: '7px 11px' }}
              placeholder="Search task, client, assignee..."
              value={taskSearch}
              onChange={(e) => setTaskSearch(e.target.value)}
            />
            <div className="tb-mode-toggle">
              {[
                { key: 'all', label: 'All' },
                { key: 'open', label: 'Open' },
                { key: 'done', label: 'Done' },
              ].map((st) => (
                <button
                  key={st.key}
                  type="button"
                  className={`tb-mode-btn ${taskStatusFilter === st.key ? 'active' : ''}`}
                  style={{ padding: '5px 10px', fontSize: 12 }}
                  onClick={() => setTaskStatusFilter(st.key)}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="tb-table-wrap">
          <table className="tb-table">
            <thead>
              <tr>
                <th>Task</th>
                <th>Client</th>
                <th>Department</th>
                <th>Assignee</th>
                <th>Assigned By</th>
                <th>Due</th>
                <th>Priority</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredExistingTasks.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', color: 'var(--muted)', padding: 22 }}>
                    No tasks found.
                  </td>
                </tr>
              ) : (
                filteredExistingTasks.slice(0, 50).map((t) => {
                  const isDone =
                    t.board_column === 'done' ||
                    ['completed', 'approved'].includes(String(t.status || '').toLowerCase())
                  return (
                    <tr key={t.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{t.title}</div>
                        <TaskAttachmentsBar attachments={t.attachments || t.attachments_json} compact />
                      </td>
                      <td>
                        <div>{t.client_name || 'Internal'}</div>
                        {(t.client_website || t.clientWebsite) && (
                          <button
                            type="button"
                            onClick={() => window.open(t.client_website || t.clientWebsite, '_blank', 'noopener,noreferrer')}
                            title={t.client_website || t.clientWebsite}
                            style={{
                              marginTop: 4,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '2px 7px',
                              borderRadius: 999,
                              border: '1px solid rgba(14, 165, 233, 0.3)',
                              background: 'rgba(14, 165, 233, 0.1)',
                              color: '#0284c7',
                              fontSize: 10.5,
                              fontWeight: 650,
                              cursor: 'pointer',
                            }}
                          >
                            <Globe size={10} />
                            <span>Website</span>
                          </button>
                        )}
                      </td>
                      <td>
                        <span className="tb-dept-select" style={{ display: 'inline-block' }}>
                          {t.department_name || 'Operations'}
                        </span>
                      </td>
                      <td>{t.assignee_name || 'Unassigned'}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 600, fontSize: 12.5, color: 'var(--text)' }}>
                          {t.created_by_name || 'System'}
                        </div>
                        {formatAssignedDateTime(t.created_at) && (
                          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                            {formatAssignedDateTime(t.created_at)}
                          </div>
                        )}
                      </td>
                      <td style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                        {t.due_date ? new Date(t.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—'}
                      </td>
                      <td style={{ fontWeight: 700, color: t.priority === 'P0' ? '#dc2626' : 'var(--text)' }}>
                        {t.priority || 'P1'}
                      </td>
                      <td style={{ fontWeight: 700, color: isDone ? '#16a34a' : '#2563eb' }}>
                        {isDone ? 'Done' : t.board_column === 'review' ? 'In review' : 'Open'}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
