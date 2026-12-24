import React, { useContext, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AuthContext } from '../context/AuthProvider'
import {
  Send,
  RefreshCw,
  Sparkles,
  UploadCloud,
  Film,
  X,
  LogOut,
  Play,
  Trash2,
  AlertTriangle,
} from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import { uploadFileToCrmDrive } from '../utils/driveUpload'
import TaskAttachmentsBar from '../components/TaskAttachmentsBar'
import './client-portal.css'

const DELIVERABLE_SLOTS = [
  { key: 'posts', label: 'Posts', match: ['post', 'carousel', 'static'] },
  { key: 'reels', label: 'Reels', match: ['reel'] },
  { key: 'ugc', label: 'UGC videos', match: ['ugc'] },
  { key: 'ads', label: 'Ad creatives', match: ['ad', 'creative'] },
  { key: 'stories', label: 'Stories', match: ['story', 'stories'] },
  { key: 'website', label: 'Website', match: ['web', 'website', 'landing'] },
]

function getTaskCategoryKey(t) {
  const dept = String(t?.department_name || '').toLowerCase()
  const title = String(t?.title || '').toLowerCase()
  const combined = `${dept} ${title}`
  if (dept.includes('web') || title.includes('website') || title.includes('landing page') || title.includes('web ')) {
    return 'website'
  }
  if (combined.includes('ugc')) return 'ugc'
  if (combined.includes('reel') || dept.includes('video')) return 'reels'
  if (combined.includes('story') || combined.includes('stories')) return 'stories'
  if (combined.includes('ad ') || combined.includes('ads') || dept.includes('ad run') || combined.includes('creative')) {
    return 'ads'
  }
  if (combined.includes('post') || combined.includes('carousel') || combined.includes('static') || dept.includes('graphic') || dept.includes('social')) {
    return 'posts'
  }
  return null
}

function isWebsiteTask(t) {
  return getTaskCategoryKey(t) === 'website'
}

function formatFileSize(bytes) {
  const b = Number(bytes || 0)
  if (!b) return ''
  if (b >= 1024 * 1024 * 1024) return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`
  if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`
  if (b >= 1024) return `${Math.round(b / 1024)} KB`
  return `${b} B`
}

function getTaskStepIndex(t) {
  const col = String(t?.board_column || '').toLowerCase()
  const st = String(t?.status || '').toLowerCase()
  if (col === 'done' || ['completed', 'approved', 'published'].includes(st)) return 4
  if (t.approval_stage === 'client_approval' || col === 'in_review') return 3
  if (col === 'in_progress' || st === 'in_progress') return 2
  return 1
}

function getTaskClientStatus(t) {
  const col = String(t?.board_column || '').toLowerCase()
  const st = String(t?.status || '').toLowerCase()
  if (t.approval_stage === 'client_approval') {
    return { key: 'client_review', label: 'Ready for your approval', color: '#b45309' }
  }
  if (t.approval_stage === 'approved' || col === 'done' || ['completed', 'approved', 'published'].includes(st)) {
    return { key: 'done', label: 'Completed', color: '#15803d' }
  }
  if (col === 'in_review') {
    return { key: 'in_review', label: 'Final quality check', color: '#b45309' }
  }
  if (col === 'in_progress' || st === 'in_progress') {
    return { key: 'in_progress', label: 'In progress', color: '#2563eb' }
  }
  return { key: 'todo', label: 'Received', color: '#4b5563' }
}

function splitTaskMedia(task) {
  const editedMedia = []
  const sourceMedia = []
  const seenEdited = new Set()
  if (Array.isArray(task.uploads)) {
    for (const u of task.uploads) {
      if (u.drive_url) {
        const key = u.drive_file_id || u.drive_url
        seenEdited.add(key)
        editedMedia.push({
          url: u.drive_url,
          driveFileId: u.drive_file_id,
          filename: u.file_name || 'Edited Deliverable',
          originalName: u.file_name || 'Edited Deliverable',
          size: u.file_size_bytes || 0,
          mimetype: u.mime_type || 'video/mp4',
        })
      }
    }
  }
  if (task.attachments_json) {
    try {
      const parsed =
        typeof task.attachments_json === 'string'
          ? JSON.parse(task.attachments_json)
          : task.attachments_json
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          const key = item?.driveFileId || item?.url
          if (key && seenEdited.has(key)) continue
          sourceMedia.push(item)
        }
      }
    } catch {}
  }
  return { editedMedia, sourceMedia }
}

function buildTaskMedia(task) {
  const { editedMedia, sourceMedia } = splitTaskMedia(task)
  return [...editedMedia, ...sourceMedia]
}

function extractWebsiteUrl(task) {
  const media = buildTaskMedia(task)
  for (const m of media) {
    const u = String(m?.url || '').trim()
    if (/^https?:\/\//i.test(u) && !u.includes('drive.google.com') && !u.includes('docs.google.com')) {
      return u
    }
  }
  const text = `${task?.completion_remark || ''} ${task?.description || ''}`
  const match = text.match(/https?:\/\/[^\s"'<>]+/i)
  if (match && !match[0].includes('drive.google.com')) return match[0]
  return null
}

export default function ClientPortal() {
  const location = useLocation()
  const navigate = useNavigate()
  const authCtx = useContext(AuthContext)
  const currentUser = authCtx?.user || auth.getUser()

  const initialNav = new URLSearchParams(location.search).get('tab') || 'home'
  const resolveTab = (t) =>
    ['home', 'requests', 'approvals', 'suggestions', 'leads', 'reports', 'chat'].includes(t)
      ? t
      : t === 'task-builder'
      ? 'suggestions'
      : 'home'
  const [navTab, setNavTab] = useState(resolveTab(initialNav))

  useEffect(() => {
    const q = new URLSearchParams(location.search).get('tab') || 'home'
    setNavTab(resolveTab(q))
  }, [location.search])

  useEffect(() => {
    const onOpenAi = () => setAiOpen(true)
    window.addEventListener('ace-ai:open', onOpenAi)
    return () => window.removeEventListener('ace-ai:open', onOpenAi)
  }, [])

  const [client, setClient] = useState(null)
  const [deliverables, setDeliverables] = useState([])
  const [tasks, setTasks] = useState([])
  const [files, setFiles] = useState([])
  const [messages, setMessages] = useState([])
  const [dealHandlers, setDealHandlers] = useState([])
  const [suggestions, setSuggestions] = useState([])
  const [tickets, setTickets] = useState([])
  const [leads, setLeads] = useState([])
  const [leadsSummary, setLeadsSummary] = useState({ total: 0, good: 0, bad: 0, not_picked: 0, converted: 0, unmarked: 0 })
  const [loading, setLoading] = useState(true)
  const [chatInput, setChatInput] = useState('')
  const [sending, setSending] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [previewTask, setPreviewTask] = useState(null)
  const [homeReqFilter, setHomeReqFilter] = useState('all') // 'all' | 'website'
  const [selectedChatManagerId, setSelectedChatManagerId] = useState('')
  const [seenMsgCount, setSeenMsgCount] = useState(0)
  const [feedbackTarget, setFeedbackTarget] = useState(null)
  const [feedbackRating, setFeedbackRating] = useState(5)
  const [feedbackText, setFeedbackText] = useState('')
  const [feedbackSaving, setFeedbackSaving] = useState(false)
  const [changesTarget, setChangesTarget] = useState(null)
  const [changesText, setChangesText] = useState('')
  const [changesSaving, setChangesSaving] = useState(false)
  const [deleteTaskTarget, setDeleteTaskTarget] = useState(null)
  const [deletingTask, setDeletingTask] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [reqStatusFilter, setReqStatusFilter] = useState('all') // 'all' | 'todo' | 'in_progress' | 'review' | 'done'
  const [reqDateFilter, setReqDateFilter] = useState('')

  // Client Suggestion + Video Upload Queue state
  const [sugTitle, setSugTitle] = useState('')
  const [sugDesc, setSugDesc] = useState('')
  const [sugCategory, setSugCategory] = useState('Reel / Video')
  const [sugPendingFile, setSugPendingFile] = useState(null)
  const [sugQueue, setSugQueue] = useState([])
  const [sugMsg, setSugMsg] = useState(null)
  const [sugError, setSugError] = useState(null)

  // Raise Ticket state
  const [tktTitle, setTktTitle] = useState('')
  const [tktDesc, setTktDesc] = useState('')
  const [tktDealerId, setTktDealerId] = useState('')
  const [tktTag, setTktTag] = useState('new_work')
  const [tktPriority, setTktPriority] = useState('P2')
  const [tktStatusFilter, setTktStatusFilter] = useState('all')
  const [tktDateFilter, setTktDateFilter] = useState('')
  const [tktPendingFile, setTktPendingFile] = useState(null)
  const [tktQueue, setTktQueue] = useState([])
  const [tktSubmitting, setTktSubmitting] = useState(false)
  const [tktMsg, setTktMsg] = useState(null)
  const [tktError, setTktError] = useState(null)

  // Task Builder state (Requests tab)
  const [tbMode, setTbMode] = useState('manual')
  const [tbTitle, setTbTitle] = useState('')
  const [tbDescription, setTbDescription] = useState('')
  const [tbAssigneeId, setTbAssigneeId] = useState('')
  const [tbPriority, setTbPriority] = useState('medium')
  const [tbDueDate, setTbDueDate] = useState('')
  const [tbRefUrl, setTbRefUrl] = useState('')
  const [tbUploads, setTbUploads] = useState([])
  const [tbPendingFile, setTbPendingFile] = useState(null)
  const [tbQueue, setTbQueue] = useState([]) // [{ id, title, fileName, pct, status, error }]
  const [tbUploading, setTbUploading] = useState(false)
  const [tbUploadPct, setTbUploadPct] = useState(0)
  const [tbUploadName, setTbUploadName] = useState('')
  const [tbAiPrompt, setTbAiPrompt] = useState('')
  const [tbSubmitting, setTbSubmitting] = useState(false)
  const [tbMsg, setTbMsg] = useState(null)
  const [tbError, setTbError] = useState(null)

  // Client Ace AI Modal
  const [aiOpen, setAiOpen] = useState(false)
  const [aiInput, setAiInput] = useState('')
  const [aiMessages, setAiMessages] = useState([
    {
      role: 'assistant',
      text: 'Hi! Main aapka Client Ace AI hoon. Aap apne deliverables, approvals, leads ya naye task requests ke baare mein pooch sakte hain.',
    },
  ])

  async function loadPortal(silent = false) {
    if (!silent) setLoading(true)
    else setRefreshing(true)
    try {
      const cRes = await authFetch('/api/clients')
      if (!cRes.ok) throw new Error('Failed to load client account')
      const cData = await cRes.json()
      const list = Array.isArray(cData) ? cData : cData?.clients || []
      const myClient = list[0]
      if (!myClient) {
        setClient(null)
        return
      }
      setClient(myClient)
      const monthKey = new Date().toISOString().slice(0, 7)
      const feedRes = await authFetch(`/api/clients/${myClient.id}/portal-feed?monthKey=${monthKey}`)
      if (feedRes.ok) {
        const feed = await feedRes.json()
        setDeliverables(Array.isArray(feed.deliverables) ? feed.deliverables : [])
        setTasks(Array.isArray(feed.tasks) ? feed.tasks : [])
        setFiles(Array.isArray(feed.files) ? feed.files : [])
        setMessages(Array.isArray(feed.messages) ? feed.messages : [])
        setSuggestions(Array.isArray(feed.suggestions) ? feed.suggestions : [])
        setTickets(Array.isArray(feed.tickets) ? feed.tickets : [])
        setLeads(Array.isArray(feed.leads) ? feed.leads : [])
        if (feed.leadsSummary) setLeadsSummary(feed.leadsSummary)
        const handlers = Array.isArray(feed.dealHandlers) ? feed.dealHandlers : []
        setDealHandlers(handlers)
        if (handlers.length > 0 && !tbAssigneeId) {
          setTbAssigneeId(String(handlers[0].id))
        }
        if (handlers.length > 0 && !tktDealerId) {
          setTktDealerId(String(handlers[0].id))
        }
        if (handlers.length > 0 && !selectedChatManagerId) {
          setSelectedChatManagerId(String(handlers[0].id))
        }
      }
    } catch (err) {
      console.error('ClientPortal load error:', err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadPortal()
    const timer = setInterval(() => loadPortal(true), 15000)
    return () => clearInterval(timer)
  }, [])

  const websiteTasks = useMemo(() => tasks.filter(isWebsiteTask), [tasks])

  const deliverableCards = useMemo(() => {
    return DELIVERABLE_SLOTS.map((slot) => {
      const matched = deliverables.filter((d) =>
        slot.match.some((kw) => String(d.category || '').toLowerCase().includes(kw))
      )
      let target = matched.reduce((s, d) => s + Number(d.target_count || 0), 0)
      let completed = matched.reduce((s, d) => s + Number(d.completed_count || 0), 0)
      const slotTasks = tasks.filter((t) => getTaskCategoryKey(t) === slot.key)
      if (target === 0 && slotTasks.length > 0) {
        target = slotTasks.length
        completed = slotTasks.filter((t) => getTaskClientStatus(t).key === 'done').length
      }
      const pct = target > 0 ? Math.min(100, Math.round((completed / target) * 100)) : 0
      return { ...slot, completed, target, pct, isComplete: target > 0 && completed >= target }
    })
  }, [deliverables, tasks])

  const overallDelivPct = useMemo(() => {
    const totalTarget = deliverableCards.reduce((s, c) => s + c.target, 0)
    const totalDone = deliverableCards.reduce((s, c) => s + c.completed, 0)
    if (totalTarget > 0) return Math.round((totalDone / totalTarget) * 100)
    if (tasks.length === 0) return 0
    const doneTasks = tasks.filter((t) => getTaskClientStatus(t).key === 'done').length
    return Math.round((doneTasks / tasks.length) * 100)
  }, [deliverableCards, tasks])

  function getClientFacingManager(t) {
    const direct = dealHandlers.find((h) => Number(h.id) === Number(t.assignee_id))
    if (direct) {
      return {
        name: direct.name,
        dept: direct.client_departments?.length > 0 ? direct.client_departments.join(', ') : t.department_name,
      }
    }
    const taskDept = String(t.department_name || '').toLowerCase()
    const byDept =
      dealHandlers.find((h) =>
        (h.client_departments || []).some((dn) => {
          const l = String(dn || '').toLowerCase()
          return taskDept && (l.includes(taskDept) || taskDept.includes(l))
        })
      ) || dealHandlers[0]
    if (byDept) {
      return {
        name: byDept.name,
        dept: t.department_name || (byDept.client_departments?.length > 0 ? byDept.client_departments.join(', ') : ''),
      }
    }
    return { name: t.assignee_name || 'Account Team', dept: t.department_name || '' }
  }

  const readyTasks = useMemo(
    () => tasks.filter((t) => getTaskClientStatus(t).key === 'client_review'),
    [tasks]
  )

  async function handleClientRespond(task, decision, customComment = '') {
    if (!client || !task.approval_id) return
    if (decision === 'changes' && !customComment.trim()) {
      setChangesText('')
      setChangesTarget(task)
      return
    }
    setBusyId(`app-${task.approval_id}`)
    try {
      const res = await authFetch(
        `/api/clients/${client.id}/portal-approvals/${task.approval_id}/respond`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision, comment: customComment.trim() }),
        }
      )
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.error || d.message || 'Action failed')
      }
      await loadPortal(true)
      if (decision === 'approve') {
        setFeedbackRating(5)
        setFeedbackText('')
        setFeedbackTarget(task)
      }
    } catch (err) {
      alert(err.message || 'Could not submit response')
    } finally {
      setBusyId(null)
    }
  }

  async function handleConfirmDeleteTask() {
    if (!client || !deleteTaskTarget) return
    setDeletingTask(true)
    try {
      const res = await authFetch(`/api/clients/${client.id}/portal-tasks/${deleteTaskTarget.id}`, {
        method: 'DELETE',
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.error || d.message || 'Could not delete task')
      }
      setDeleteTaskTarget(null)
      await loadPortal(true)
    } catch (err) {
      alert(err.message || 'Failed to delete task')
    } finally {
      setDeletingTask(false)
    }
  }

  async function handleSubmitChangesModal(e) {
    e.preventDefault()
    if (!changesTarget || !changesText.trim()) return
    setChangesSaving(true)
    try {
      await handleClientRespond(changesTarget, 'changes', changesText.trim())
      setChangesTarget(null)
      setChangesText('')
    } finally {
      setChangesSaving(false)
    }
  }

  async function handleSubmitFeedback(e) {
    e.preventDefault()
    if (!client || !feedbackTarget?.approval_id) return
    setFeedbackSaving(true)
    try {
      const res = await authFetch(
        `/api/clients/${client.id}/portal-approvals/${feedbackTarget.approval_id}/feedback`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rating: feedbackRating,
            feedback: feedbackText.trim(),
          }),
        }
      )
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.error || d.message || 'Failed to save feedback')
      }
      setFeedbackTarget(null)
      setFeedbackText('')
      await loadPortal(true)
    } catch (err) {
      alert(err.message || 'Could not submit feedback')
    } finally {
      setFeedbackSaving(false)
    }
  }

  async function handleCreateTicket(e) {
    e.preventDefault()
    if (!client) return
    setTktError(null)
    setTktMsg(null)
    if (!tktTitle.trim()) return setTktError('Please enter a ticket heading.')
    if (!tktDealerId) return setTktError('Please select a client dealer.')

    const title = tktTitle.trim()
    const description = tktDesc.trim()
    const assignedDealerId = Number(tktDealerId)
    const tag = tktTag
    const priority = tktPriority
    const pendingFile = tktPendingFile

    setTktTitle('')
    setTktDesc('')
    setTktTag('new_work')
    setTktPriority('P2')
    setTktPendingFile(null)
    setTktMsg(
      pendingFile
        ? `Queued! Uploading "${pendingFile.name}" and raising ticket.`
        : 'Ticket queued & submitting!'
    )

    const qid = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    setTktQueue((prev) => [
      {
        id: qid,
        title,
        fileName: pendingFile ? pendingFile.name : null,
        fileSize: pendingFile ? pendingFile.size : 0,
        pct: pendingFile ? 0 : 100,
        status: pendingFile ? 'uploading' : 'creating',
        error: null,
      },
      ...prev,
    ])

    try {
      const attachments = []
      if (pendingFile) {
        const uploaded = await uploadFileToCrmDrive(
          pendingFile,
          { clientName: client.name || '', taskTitle: `Ticket - ${title}` },
          (pct) => {
            setTktQueue((prev) => prev.map((it) => (it.id === qid ? { ...it, pct } : it)))
          }
        )
        attachments.push({
          url: uploaded.url || uploaded.driveUrl,
          driveFileId: uploaded.driveFileId || uploaded.fileId,
          filename: uploaded.originalName || uploaded.filename || pendingFile.name,
          originalName: uploaded.originalName || pendingFile.name,
          size: uploaded.size || pendingFile.size,
          mimetype: uploaded.mimetype || pendingFile.type || 'video/mp4',
        })
      }

      setTktQueue((prev) => prev.map((it) => (it.id === qid ? { ...it, pct: 100, status: 'creating' } : it)))
      const res = await authFetch(`/api/clients/${client.id}/portal-tickets`, {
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
      setTktQueue((prev) => prev.map((it) => (it.id === qid ? { ...it, status: 'done', pct: 100 } : it)))
      await loadPortal(true)
    } catch (err) {
      setTktQueue((prev) =>
        prev.map((it) => (it.id === qid ? { ...it, status: 'failed', error: err.message || 'Failed' } : it))
      )
    }
  }

  async function handleSuggestionSubmit(e) {
    e.preventDefault()
    if (!client) return
    setSugError(null)
    setSugMsg(null)
    if (!sugTitle.trim()) return setSugError('Please enter a suggestion title or idea.')
    const title = sugTitle.trim()
    const description = sugDesc.trim()
    const category = sugCategory
    const pendingFile = sugPendingFile
    setSugTitle('')
    setSugDesc('')
    setSugPendingFile(null)
    setSugMsg(
      pendingFile
        ? `Queued! Uploading "${pendingFile.name}" and sending suggestion.`
        : 'Suggestion queued & sending!'
    )

    const qid = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    setSugQueue((prev) => [
      {
        id: qid,
        title,
        fileName: pendingFile ? pendingFile.name : null,
        fileSize: pendingFile ? pendingFile.size : 0,
        pct: pendingFile ? 0 : 100,
        status: pendingFile ? 'uploading' : 'creating',
        error: null,
      },
      ...prev,
    ])

    try {
      const attachments = []
      if (pendingFile) {
        const uploaded = await uploadFileToCrmDrive(
          pendingFile,
          { clientName: client.name || '', taskTitle: `Suggestion - ${title}` },
          (pct) => {
            setSugQueue((prev) => prev.map((it) => (it.id === qid ? { ...it, pct } : it)))
          }
        )
        attachments.push({
          url: uploaded.url || uploaded.driveUrl,
          driveFileId: uploaded.driveFileId || uploaded.fileId,
          filename: uploaded.originalName || uploaded.filename || pendingFile.name,
          originalName: uploaded.originalName || pendingFile.name,
          size: uploaded.size || pendingFile.size,
          mimetype: uploaded.mimetype || pendingFile.type || 'video/mp4',
        })
      }

      setSugQueue((prev) => prev.map((it) => (it.id === qid ? { ...it, pct: 100, status: 'creating' } : it)))
      const res = await authFetch(`/api/clients/${client.id}/portal-suggestions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          category,
          attachments: attachments.length > 0 ? attachments : undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || 'Could not submit suggestion')
      setSugQueue((prev) => prev.map((it) => (it.id === qid ? { ...it, status: 'done', pct: 100 } : it)))
      await loadPortal(true)
    } catch (err) {
      setSugQueue((prev) =>
        prev.map((it) => (it.id === qid ? { ...it, status: 'failed', error: err.message || 'Failed' } : it))
      )
    }
  }

  async function handleSuggestionRespond(suggestionId, decision) {
    if (!client) return
    setBusyId(`sug-${suggestionId}`)
    try {
      await authFetch(`/api/clients/${client.id}/portal-suggestions/${suggestionId}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      })
      await loadPortal(true)
    } finally {
      setBusyId(null)
    }
  }

  async function handleMarkLead(leadId, quality) {
    if (!client) return
    setBusyId(`lead-${leadId}`)
    try {
      await authFetch(`/api/clients/${client.id}/portal-leads/${leadId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quality }),
      })
      await loadPortal(true)
    } finally {
      setBusyId(null)
    }
  }

  async function handleSendMessage(e) {
    e.preventDefault()
    if (!client || !chatInput.trim()) return
    setSending(true)
    try {
      const res = await authFetch(`/api/clients/${client.id}/portal-messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: chatInput.trim(),
          recipientUserId: selectedChatManagerId && selectedChatManagerId !== 'all' ? Number(selectedChatManagerId) : null,
        }),
      })
      if (!res.ok) throw new Error('Failed to send message')
      setChatInput('')
      await loadPortal(true)
    } catch (err) {
      alert(err.message || 'Failed to send message')
    } finally {
      setSending(false)
    }
  }

  function handleClientFileSelect(fileList) {
    const file = fileList?.[0]
    if (!file) return
    setTbError(null)
    setTbPendingFile(file)
  }

  async function enqueueClientTask({ title, description, assigneeId, priority, dueDate, referenceUrl, pendingFile }) {
    const qid = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    setTbQueue((prev) => [
      {
        id: qid,
        title,
        fileName: pendingFile ? pendingFile.name : null,
        fileSize: pendingFile ? pendingFile.size : 0,
        pct: pendingFile ? 0 : 100,
        status: pendingFile ? 'uploading' : 'creating',
        error: null,
      },
      ...prev,
    ])

    try {
      let attachments = [...tbUploads]
      if (pendingFile) {
        const uploaded = await uploadFileToCrmDrive(
          pendingFile,
          { clientName: client.name || '', taskTitle: title || pendingFile.name },
          (pct) => {
            setTbQueue((prev) => prev.map((it) => (it.id === qid ? { ...it, pct } : it)))
          }
        )
        attachments.push({
          url: uploaded.url || uploaded.driveUrl,
          driveFileId: uploaded.driveFileId || uploaded.fileId,
          filename: uploaded.originalName || uploaded.filename || pendingFile.name,
          originalName: uploaded.originalName || pendingFile.name,
          size: uploaded.size || pendingFile.size,
          mimetype: uploaded.mimetype || pendingFile.type || 'video/mp4',
        })
      }

      setTbQueue((prev) => prev.map((it) => (it.id === qid ? { ...it, pct: 100, status: 'creating' } : it)))

      const res = await authFetch(`/api/clients/${client.id}/portal-tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          assigneeId: Number(assigneeId),
          priority,
          dueDate: dueDate || null,
          referenceUrl: referenceUrl || null,
          attachments: attachments.length > 0 ? attachments : undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || 'Could not create task')

      setTbQueue((prev) => prev.map((it) => (it.id === qid ? { ...it, status: 'done', pct: 100 } : it)))
      await loadPortal(true)
    } catch (err) {
      setTbQueue((prev) =>
        prev.map((it) => (it.id === qid ? { ...it, status: 'failed', error: err.message || 'Failed' } : it))
      )
    }
  }

  function parseClientAiTaskCommand(rawText) {
    const text = String(rawText || '').trim()
    const lower = text.toLowerCase()
    let matchedHandler = dealHandlers.find((emp) =>
      lower.includes(String(emp.name || '').toLowerCase())
    )
    if (!matchedHandler) {
      matchedHandler = dealHandlers.find((emp) => {
        const depts = [
          ...(Array.isArray(emp.client_departments) ? emp.client_departments : []),
          emp.department || '',
        ]
          .join(' ')
          .toLowerCase()
        if ((lower.includes('video') || lower.includes('reel') || lower.includes('edit')) && depts.includes('video')) return true
        if ((lower.includes('graphic') || lower.includes('post') || lower.includes('design')) && depts.includes('graphic')) return true
        if ((lower.includes('ad') || lower.includes('meta') || lower.includes('campaign')) && depts.includes('ad')) return true
        if ((lower.includes('web') || lower.includes('site')) && depts.includes('web')) return true
        if ((lower.includes('social') || lower.includes('insta')) && depts.includes('social')) return true
        return false
      })
    }
    if (!matchedHandler) matchedHandler = dealHandlers[0] || null
    let priority = 'medium'
    if (/\b(urgent|asap|immediately|turant|abhi)\b/i.test(lower)) priority = 'urgent'
    else if (/\b(high|priority|jaldi|fast)\b/i.test(lower)) priority = 'high'
    return {
      title: text.slice(0, 110),
      description: text,
      assigneeId: matchedHandler ? Number(matchedHandler.id) : null,
      assigneeName: matchedHandler?.name || 'Team',
      priority,
    }
  }

  async function handleCreateClientTask(e) {
    e.preventDefault()
    if (!client) return
    setTbError(null)
    setTbMsg(null)
    if (!tbTitle.trim()) return setTbError('Please enter a task title.')
    if (!tbAssigneeId) return setTbError('Please select an assigned employee.')
    const payload = {
      title: tbTitle.trim(),
      description: tbDescription.trim(),
      assigneeId: Number(tbAssigneeId),
      priority: tbPriority,
      dueDate: tbDueDate || null,
      referenceUrl: tbRefUrl.trim() || null,
      pendingFile: tbPendingFile,
    }
    setTbTitle('')
    setTbDescription('')
    setTbRefUrl('')
    setTbDueDate('')
    setTbPriority('medium')
    setTbUploads([])
    setTbPendingFile(null)
    setTbMsg(
      payload.pendingFile
        ? `Queued! "${payload.pendingFile.name}" is uploading in the background and will auto-send.`
        : 'Request queued & sending to your team!'
    )
    enqueueClientTask(payload)
  }

  async function handleAiCreateTask(e) {
    e.preventDefault()
    if (!client) return
    setTbError(null)
    setTbMsg(null)
    if (!tbAiPrompt.trim()) return setTbError('Please describe what you need.')
    if (dealHandlers.length === 0) return setTbError('No authorized team member assigned yet.')
    const parsed = parseClientAiTaskCommand(tbAiPrompt)
    const pendingFile = tbPendingFile
    setTbAiPrompt('')
    setTbUploads([])
    setTbRefUrl('')
    setTbPendingFile(null)
    setTbMsg(
      pendingFile
        ? `Queued! Uploading "${pendingFile.name}" and assigning "${parsed.title}" to ${parsed.assigneeName}.`
        : `AI assigned "${parsed.title}" to ${parsed.assigneeName}!`
    )
    enqueueClientTask({
      title: parsed.title,
      description: parsed.description,
      assigneeId: parsed.assigneeId,
      priority: parsed.priority,
      dueDate: tbDueDate || null,
      referenceUrl: tbRefUrl.trim() || null,
      pendingFile,
    })
  }

  async function handleAskClientAi(e) {
    e.preventDefault()
    const q = aiInput.trim()
    if (!q) return
    setAiMessages((prev) => [...prev, { role: 'user', text: q }])
    setAiInput('')
    const lower = q.toLowerCase()
    let reply = ''
    if (/\b(create|assign|make|banao|karo|edit|upload|task|request)\b/i.test(lower) && dealHandlers.length > 0 && q.length > 14) {
      const parsed = parseClientAiTaskCommand(q)
      try {
        const res = await authFetch(`/api/clients/${client.id}/portal-tasks`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: parsed.title,
            description: parsed.description,
            assigneeId: parsed.assigneeId,
            priority: parsed.priority,
          }),
        })
        if (res.ok) {
          await loadPortal(true)
          reply = `Done! "${parsed.title}" request create karke ${parsed.assigneeName} ko assign kar diya gaya hai.`
        }
      } catch {}
    }
    if (!reply) {
      if (lower.includes('lead')) {
        reply = `Is month abhi ${leadsSummary.total} leads hain (${leadsSummary.good} Good, ${leadsSummary.converted} Converted, ${leadsSummary.unmarked} unmarked). Leads tab mein jakar mark kar sakte hain.`
      } else if (lower.includes('approv') || lower.includes('review')) {
        reply = readyTasks.length > 0
          ? `${readyTasks.length} deliverables aapke approval ke liye ready hain.`
          : 'Abhi koi bhi deliverable pending approval mein nahi hai.'
      } else {
        reply = `${client?.name}: Deliverables ${overallDelivPct}% complete hain, ${readyTasks.length} items approval ke liye ready hain, aur ${leadsSummary.total} leads tracked hain.`
      }
    }
    setAiMessages((prev) => [...prev, { role: 'assistant', text: reply }])
  }

  async function handleLogout() {
    if (authCtx?.logout) {
      await authCtx.logout()
    } else {
      auth.clearAuth()
    }
    navigate('/login')
  }

  const pendingSuggestionsCount = useMemo(
    () => suggestions.filter((s) => !['approved', 'not_now'].includes(String(s.stage || '').toLowerCase())).length,
    [suggestions]
  )
  const unreadAgencyMsgs = useMemo(() => {
    const agencyCount = messages.filter((m) => Number(m.sender_id) !== Number(currentUser?.id)).length
    return Math.max(0, agencyCount - seenMsgCount)
  }, [messages, seenMsgCount, currentUser?.id])

  useEffect(() => {
    if (navTab === 'chat' || navTab === 'reports') {
      const agencyCount = messages.filter((m) => Number(m.sender_id) !== Number(currentUser?.id)).length
      setSeenMsgCount(agencyCount)
    }
  }, [navTab, messages, currentUser?.id])

  const navCounters = {
    approvals: readyTasks.length,
    suggestions: pendingSuggestionsCount,
    leads: Number(leadsSummary.unmarked || 0),
    reports: unreadAgencyMsgs,
  }

  const topbar = null

  if (loading) {
    return (
      <div className="cp-shell">
        {topbar}
        <div className="cp-main">
          <div className="cp-card" style={{ textAlign: 'center', padding: 48, color: '#6b7280' }}>
            Loading your client portal...
          </div>
        </div>
      </div>
    )
  }

  if (!client) {
    const initials = String(currentUser?.name || 'C').trim().slice(0, 2).toUpperCase()
    return (
      <div className="cp-shell">
        {topbar}
        <div className="cp-onboard-wrap">
          <div className="cp-onboard-card">
            <div className="cp-onboard-avatar">
              <span>{initials}</span>
              <span className="cp-onboard-status-dot" />
            </div>
            <h2>Welcome, {currentUser?.name || 'Client'}</h2>
            <p className="cp-onboard-desc">
              Your workspace is being prepared. Once your account manager links your brand, your
              deliverables, approvals, and team chat will appear here.
            </p>
            <div className="cp-onboard-meta">
              <div className="cp-onboard-meta-row">
                <span>Registered Mobile</span>
                <strong>{currentUser?.phone || currentUser?.email || '—'}</strong>
              </div>
              <div className="cp-onboard-meta-row">
                <span>Workspace Status</span>
                <span className="cp-onboard-badge">Pending Brand Link</span>
              </div>
            </div>
            <button type="button" className="cp-onboard-btn" onClick={() => loadPortal(true)}>
              <RefreshCw size={14} />
              <span>Refresh Workspace</span>
            </button>
          </div>
        </div>
      </div>
    )
  }

  const monthLabel = new Date().toLocaleString('en-US', { month: 'long' })
  const managerName = client.account_manager_name || dealHandlers[0]?.name || 'Account Manager'
  const managerInitials = String(managerName).trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'AM'
  const topSuggestion = suggestions[0] || null

  return (
    <div className="cp-shell">
      {topbar}

      <main className="cp-main">
        {/* HOME PAGE */}
        {navTab === 'home' && (
          <>
            <div className="cp-greeting-row">
              <div>
                <h1>Welcome back, {currentUser?.name || client.name}</h1>
                <p className="cp-greeting-sub">
                  {monthLabel} deliverables are {overallDelivPct}% complete · {readyTasks.length} item{readyTasks.length === 1 ? '' : 's'} awaiting your approval
                </p>
              </div>
              <div className="cp-raise-wrap">
                <button
                  type="button"
                  className="cp-btn-primary"
                  onClick={() => setNavTab('requests')}
                >
                  + Raise a request
                </button>
                <span className="cp-raise-hint">or chat directly with your team</span>
              </div>
            </div>

            {/* 5-Card Deliverables Strip */}
            <div className="cp-deliv-grid">
              {deliverableCards.map((c) => (
                <div key={c.key} className="cp-deliv-card">
                  <div className="cp-deliv-label">{c.label}</div>
                  <div className="cp-deliv-count">
                    <strong>{c.completed}</strong> of {c.target}
                  </div>
                  <div className="cp-deliv-track">
                    <div
                      className={`cp-deliv-fill ${c.isComplete ? 'is-complete' : ''}`}
                      style={{ width: `${c.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="cp-home-grid">
              {/* Left Column */}
              <div className="cp-col-stack">
                <section className="cp-card">
                  <div className="cp-card-head">
                    <h3>Needs your approval</h3>
                    {readyTasks.length > 0 && (
                      <button type="button" className="cp-nav-item" onClick={() => setNavTab('approvals')}>
                        View all →
                      </button>
                    )}
                  </div>

                  {readyTasks.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>
                      No deliverables awaiting approval right now.
                    </p>
                  ) : (
                    <div className="cp-approval-grid">
                      {readyTasks.slice(0, 4).map((t) => {
                        const { editedMedia, sourceMedia } = splitTaskMedia(t)
                        const allMedia = [...editedMedia, ...sourceMedia]
                        const webUrl = extractWebsiteUrl(t)
                        const mgrInfo = getClientFacingManager(t)
                        return (
                          <div key={t.id} className="cp-approval-card">
                            <div className="cp-approval-top">
                              <div
                                className="cp-reel-thumb"
                                onClick={() => {
                                  if (allMedia.length > 0) setPreviewTask({ task: t, media: allMedia })
                                  else if (webUrl) window.open(webUrl, '_blank', 'noopener,noreferrer')
                                }}
                                title={allMedia.length > 0 ? 'Click to play video' : webUrl ? 'Open website page' : 'Preview'}
                              >
                                <Play size={16} />
                                <span>{webUrl && allMedia.length === 0 ? 'Web' : 'Video'}</span>
                              </div>
                              <div className="cp-approval-info">
                                <div className="cp-approval-title">{t.title}</div>
                                <div className="cp-approval-meta">
                                  Ready for your review · {mgrInfo.name}
                                </div>
                              </div>
                            </div>

                            {webUrl && (
                              <a
                                href={webUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ display: 'inline-block', fontSize: 12, fontWeight: 700, color: '#2563eb', textDecoration: 'none' }}
                              >
                                Visit Website / Page ↗
                              </a>
                            )}

                            {editedMedia.length > 0 && (
                              <div>
                                <span className="cp-media-tag is-new">Edited · New Version</span>
                                <TaskAttachmentsBar attachments={editedMedia} compact />
                              </div>
                            )}

                            {sourceMedia.length > 0 && (
                              <div>
                                <span className="cp-media-tag is-old">Source · Original Brief</span>
                                <TaskAttachmentsBar attachments={sourceMedia} compact />
                              </div>
                            )}

                            <div className="cp-approval-actions">
                              <button
                                type="button"
                                className="cp-btn-approve"
                                disabled={busyId === 'app-' + t.approval_id}
                                onClick={() => handleClientRespond(t, 'approve')}
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                className="cp-btn-changes"
                                disabled={busyId === 'app-' + t.approval_id}
                                onClick={() => handleClientRespond(t, 'changes')}
                              >
                                Need changes
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </section>

                <section className="cp-card">
                  <div className="cp-card-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <h3>My requests</h3>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          className={`cp-nav-item ${homeReqFilter === 'all' ? 'is-active' : ''}`}
                          style={{ padding: '4px 10px', fontSize: 11.5 }}
                          onClick={() => setHomeReqFilter('all')}
                        >
                          All ({tasks.length})
                        </button>
                        <button
                          type="button"
                          className={`cp-nav-item ${homeReqFilter === 'website' ? 'is-active' : ''}`}
                          style={{ padding: '4px 10px', fontSize: 11.5 }}
                          onClick={() => setHomeReqFilter('website')}
                        >
                          Website ({websiteTasks.length})
                        </button>
                      </div>
                    </div>
                    <button type="button" className="cp-nav-item" onClick={() => setNavTab('requests')}>
                      + New request
                    </button>
                  </div>
                  {(homeReqFilter === 'website' ? websiteTasks : tasks).length === 0 ? (
                    <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>
                      {homeReqFilter === 'website'
                        ? 'No website requests yet. Click + New request to submit website work.'
                        : <>No requests yet. Click <strong>+ Raise a request</strong> to submit work.</>}
                    </p>
                  ) : (
                    (homeReqFilter === 'website' ? websiteTasks : tasks).slice(0, 6).map((t) => {
                      const step = getTaskStepIndex(t)
                      const st = getTaskClientStatus(t)
                      const mgrInfo = getClientFacingManager(t)
                      return (
                        <div key={t.id} className="cp-request-row">
                          <div className="cp-request-top">
                            <span className="cp-request-title">
                              #{t.id} · {t.title}
                              {isWebsiteTask(t) && (
                                <span style={{ marginLeft: 8, fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: '#ecfdf5', color: '#047857' }}>
                                  Website
                                </span>
                              )}
                              {mgrInfo.name && (
                                <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 600, color: '#4b5563' }}>
                                  · Assigned to <strong>{mgrInfo.name}</strong>
                                </span>
                              )}
                            </span>
                            <span className="cp-request-status" style={{ color: st.color }}>
                              {st.label}
                            </span>
                          </div>
                          <div className="cp-steps-4">
                            {['Received', 'In progress', 'Review', 'Done'].map((lbl, idx) => {
                              const pos = idx + 1
                              const cls = step === 4 ? 'is-done' : pos <= step ? 'is-on' : ''
                              return (
                                <div key={lbl}>
                                  <div className={`cp-step-seg-bar ${cls}`} />
                                  <div className="cp-step-seg-lbl">{lbl}</div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })
                  )}
                </section>
              </div>

              {/* Right Column */}
              <div className="cp-col-stack">
                <section className="cp-card">
                  <div className="cp-card-head">
                    <h3>Suggestion from Ace</h3>
                    {topSuggestion?.author_name && (
                      <span style={{ fontSize: 12, color: '#6b7280' }}>from {topSuggestion.author_name}</span>
                    )}
                  </div>
                  {!topSuggestion ? (
                    <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>
                      No new suggestions from Ace right now.
                    </p>
                  ) : (
                    <>
                      <div className="cp-suggest-title">{topSuggestion.title}</div>
                      <p className="cp-suggest-desc">{topSuggestion.description}</p>
                      <div className="cp-btn-row">
                        <button
                          type="button"
                          className="cp-btn-primary"
                          style={{ padding: '7px 14px', fontSize: 12.5 }}
                          disabled={busyId === 'sug-' + topSuggestion.id}
                          onClick={() => handleSuggestionRespond(topSuggestion.id, 'approve')}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="cp-btn-outline"
                          disabled={busyId === 'sug-' + topSuggestion.id}
                          onClick={() => handleSuggestionRespond(topSuggestion.id, 'discuss')}
                        >
                          Discuss
                        </button>
                        <button
                          type="button"
                          className="cp-btn-outline"
                          disabled={busyId === 'sug-' + topSuggestion.id}
                          onClick={() => handleSuggestionRespond(topSuggestion.id, 'not_now')}
                        >
                          Not now
                        </button>
                      </div>
                    </>
                  )}
                </section>

                <section className="cp-card">
                  <div className="cp-card-head">
                    <h3>Your leads</h3>
                    <button
                      type="button"
                      className="cp-nav-item"
                      style={{ color: '#2563eb', padding: '4px 8px' }}
                      onClick={() => setNavTab('leads')}
                    >
                      Mark leads →
                    </button>
                  </div>
                  <div className="cp-leads-big">
                    {leadsSummary.total}
                    <span>this month</span>
                  </div>
                  <div className="cp-leads-breakdown">
                    Good {leadsSummary.good} · Bad {leadsSummary.bad} · Not picked {leadsSummary.not_picked} · Converted {leadsSummary.converted}
                  </div>
                  {leadsSummary.unmarked > 0 && (
                    <div className="cp-leads-alert">
                      {leadsSummary.unmarked} new lead{leadsSummary.unmarked === 1 ? ' is' : 's are'} waiting to be marked
                    </div>
                  )}
                </section>

                {dealHandlers.length > 0 ? (
                  dealHandlers.map((mgr) => {
                    const mInitials = String(mgr.name || 'AM').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'AM'
                    const depts = Array.isArray(mgr.client_departments) && mgr.client_departments.length > 0
                      ? mgr.client_departments.join(', ')
                      : (mgr.department || 'Account Manager')
                    return (
                      <div key={mgr.id} className="cp-manager-card">
                        <div className="cp-manager-left">
                          <div className="cp-manager-avatar">{mInitials}</div>
                          <div>
                            <div className="cp-manager-name">{mgr.name}</div>
                            <div className="cp-manager-role">{depts}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="cp-btn-whatsapp"
                          onClick={() => {
                            setSelectedChatManagerId(String(mgr.id))
                            setNavTab('chat')
                          }}
                        >
                          Chat
                        </button>
                      </div>
                    )
                  })
                ) : (
                  <div className="cp-manager-card">
                    <div className="cp-manager-left">
                      <div className="cp-manager-avatar">{managerInitials}</div>
                      <div>
                        <div className="cp-manager-name">{managerName}</div>
                        <div className="cp-manager-role">Your account manager</div>
                      </div>
                    </div>
                    <button type="button" className="cp-btn-whatsapp" onClick={() => setNavTab('chat')}>
                      WhatsApp / Chat
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* REFERENCE & SUGGESTION: TASKS & TASK BUILDER */}
        {navTab === 'suggestions' && (
          <div className="cp-col-stack">
            <div className="cp-home-grid" style={{ gridTemplateColumns: 'minmax(0, 1.35fr) minmax(360px, 1fr)', gap: 22 }}>
              <section className="cp-card" style={{ order: 2 }}>
              <div className="cp-card-head">
                <div>
                  <h3>Raise a Ticket — Task Builder</h3>
                  <span style={{ fontSize: 12, color: '#6b7280' }}>
                    Upload raw video/files &amp; assign to your authorized team
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className={`cp-nav-item ${tbMode === 'manual' ? 'is-active' : ''}`}
                    onClick={() => setTbMode('manual')}
                  >
                    Manual
                  </button>
                  <button
                    type="button"
                    className={`cp-nav-item ${tbMode === 'ai' ? 'is-active' : ''}`}
                    onClick={() => setTbMode('ai')}
                  >
                    ✨ AI Task
                  </button>
                </div>
              </div>

              {tbError && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', padding: '10px 12px', borderRadius: 9, fontSize: 13, marginBottom: 12 }}>
                  {tbError}
                </div>
              )}
              {tbMsg && (
                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#15803d', padding: '10px 12px', borderRadius: 9, fontSize: 13, marginBottom: 12 }}>
                  {tbMsg}
                </div>
              )}

              {dealHandlers.length === 0 ? (
                <div style={{ background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', padding: 14, borderRadius: 10, fontSize: 13 }}>
                  No authorized team member is assigned to <strong>{client.name}</strong> yet in Build Task Approval Team.
                </div>
              ) : (
                <>
                  <div style={{ border: '1.5px dashed #cbd5e1', borderRadius: 12, padding: 14, background: '#f8fafc', marginBottom: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <UploadCloud size={19} color="#2563eb" />
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 700 }}>Attach Video / Reference File (Background Queue)</div>
                          <div style={{ fontSize: 11.5, color: '#6b7280' }}>No waiting — submit immediately &amp; video uploads in background</div>
                        </div>
                      </div>
                      <label className="cp-btn-primary" style={{ padding: '8px 14px', fontSize: 12.5, cursor: 'pointer' }}>
                        <Film size={14} />
                        <span>{tbPendingFile ? 'Change Video / File' : 'Choose Video / File'}</span>
                        <input
                          type="file"
                          accept="video/*,image/*,.pdf"
                          style={{ display: 'none' }}
                          onChange={(e) => {
                            handleClientFileSelect(e.target.files)
                            e.target.value = ''
                          }}
                        />
                      </label>
                    </div>
                    {tbPendingFile && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                        <span style={{ background: '#eff6ff', color: '#1d4ed8', padding: '5px 10px', borderRadius: 7, fontSize: 12, fontWeight: 650, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <Film size={13} />
                          <span>{tbPendingFile.name} ({(tbPendingFile.size / (1024 * 1024)).toFixed(1)} MB)</span>
                          <X size={13} style={{ cursor: 'pointer' }} onClick={() => setTbPendingFile(null)} />
                        </span>
                      </div>
                    )}
                  </div>

                  {tbMode === 'ai' ? (
                    <form onSubmit={handleAiCreateTask} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      <textarea
                        rows={4}
                        className="cp-input"
                        value={tbAiPrompt}
                        onChange={(e) => setTbAiPrompt(e.target.value)}
                        placeholder={`Example: Edit this reel and assign to ${dealHandlers[0]?.name || 'team'}`}
                        required
                      />
                      <button type="submit" className="cp-btn-primary" disabled={tbSubmitting || tbUploading}>
                        <Sparkles size={14} />
                        <span>{tbSubmitting ? 'Assigning...' : 'Generate & Assign Task'}</span>
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleCreateClientTask} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      <input
                        type="text"
                        className="cp-input"
                        value={tbTitle}
                        onChange={(e) => setTbTitle(e.target.value)}
                        placeholder="Task title (e.g. Correct price in reel)"
                        required
                      />
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        <select className="cp-input" value={tbAssigneeId} onChange={(e) => setTbAssigneeId(e.target.value)} required>
                          <option value="">Assign to team member</option>
                          {dealHandlers.map((emp) => (
                            <option key={emp.id} value={emp.id}>
                              {emp.name} {emp.client_departments?.length ? `(${emp.client_departments.join(', ')})` : ''}
                            </option>
                          ))}
                        </select>
                        <select className="cp-input" value={tbPriority} onChange={(e) => setTbPriority(e.target.value)}>
                          <option value="low">Low Priority</option>
                          <option value="medium">Normal Priority</option>
                          <option value="high">High Priority</option>
                          <option value="urgent">Urgent</option>
                        </select>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        <input type="date" className="cp-input" value={tbDueDate} onChange={(e) => setTbDueDate(e.target.value)} />
                        <input type="url" className="cp-input" value={tbRefUrl} onChange={(e) => setTbRefUrl(e.target.value)} placeholder="Reference URL (optional)" />
                      </div>
                      <textarea rows={3} className="cp-input" value={tbDescription} onChange={(e) => setTbDescription(e.target.value)} placeholder="Task instructions..." />
                      <button type="submit" className="cp-btn-primary" disabled={tbSubmitting || tbUploading}>
                        {tbSubmitting ? 'Creating...' : 'Create & Assign Task'}
                      </button>
                    </form>
                  )}

                  {tbQueue.length > 0 && (
                    <div style={{ background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 10, padding: '10px 12px', marginTop: 14 }}>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: '#4b5563', marginBottom: 6 }}>
                        Upload &amp; Request Queue ({tbQueue.length})
                      </div>
                      {tbQueue.map((q) => (
                        <div key={q.id} style={{ padding: '6px 0', borderBottom: '1px solid #e5e7eb', fontSize: 12 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <strong>{q.title}</strong>
                            <span style={{ fontWeight: 700, color: q.status === 'done' ? '#15803d' : q.status === 'failed' ? '#dc2626' : '#2563eb' }}>
                              {q.status === 'uploading' ? `Uploading ${q.pct}%` : q.status === 'creating' ? 'Sending...' : q.status === 'done' ? 'Sent!' : q.error || 'Failed'}
                            </span>
                          </div>
                          {q.fileName && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: '#6b7280', marginTop: 2 }}>
                              <span>{q.fileName}</span>
                              {q.fileSize > 0 && (
                                <span style={{ background: '#e2e8f0', color: '#334155', padding: '1px 7px', borderRadius: 999, fontSize: 10.5, fontWeight: 700 }}>
                                  {q.status === 'uploading'
                                    ? `${formatFileSize((q.fileSize * (q.pct || 0)) / 100)} / ${formatFileSize(q.fileSize)}`
                                    : formatFileSize(q.fileSize)}
                                </span>
                              )}
                            </div>
                          )}
                          {q.status === 'uploading' && (
                            <div className="cp-deliv-track" style={{ marginTop: 4 }}><div className="cp-deliv-fill" style={{ width: `${q.pct}%` }} /></div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>

            <section className="cp-card" style={{ order: 1 }}>
              <div className="cp-card-head">
                <h3>All My Tickets ({tasks.length})</h3>
                <button
                  type="button"
                  className="cp-btn-outline"
                  disabled={refreshing}
                  onClick={() => loadPortal(true)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', fontSize: 12 }}
                >
                  <RefreshCw size={13} className={refreshing ? 'spin-icon' : ''} />
                  <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
                </button>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {[
                    { key: 'all', label: `All (${tasks.length})` },
                    { key: 'todo', label: `Received (${tasks.filter((t) => getTaskClientStatus(t).key === 'todo').length})` },
                    { key: 'in_progress', label: `In progress (${tasks.filter((t) => getTaskClientStatus(t).key === 'in_progress').length})` },
                    { key: 'review', label: `Review (${tasks.filter((t) => ['client_review', 'in_review'].includes(getTaskClientStatus(t).key)).length})` },
                    { key: 'done', label: `Completed (${tasks.filter((t) => getTaskClientStatus(t).key === 'done').length})` },
                  ].map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      className={`cp-nav-item ${reqStatusFilter === f.key ? 'is-active' : ''}`}
                      style={{
                        padding: '5px 11px',
                        fontSize: 11.5,
                        border: reqStatusFilter === f.key ? '1px solid #111827' : '1px solid #e5e7eb',
                      }}
                      onClick={() => setReqStatusFilter(f.key)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="date"
                    value={reqDateFilter}
                    onChange={(e) => setReqDateFilter(e.target.value)}
                    title="Filter requests by assigned date"
                    style={{
                      padding: '5px 9px',
                      borderRadius: 8,
                      border: '1px solid #d1d5db',
                      background: '#ffffff',
                      color: '#111827',
                      fontSize: 12,
                    }}
                  />
                  {reqDateFilter && (
                    <button
                      type="button"
                      className="cp-btn-outline"
                      style={{ padding: '5px 9px', fontSize: 11.5 }}
                      onClick={() => setReqDateFilter('')}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              {(() => {
                const visibleTasks = tasks.filter((t) => {
                  if (reqDateFilter && t.created_at) {
                    const d = new Date(t.created_at)
                    const localDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
                    if (localDate !== reqDateFilter) return false
                  } else if (reqDateFilter && !t.created_at) {
                    return false
                  }
                  if (reqStatusFilter === 'all') return true
                  const k = getTaskClientStatus(t).key
                  if (reqStatusFilter === 'review') return k === 'client_review' || k === 'in_review'
                  return k === reqStatusFilter
                })
                if (visibleTasks.length === 0) {
                  return <p style={{ fontSize: 13, color: '#6b7280' }}>No requests in this status.</p>
                }
                return visibleTasks.map((t) => {
                  const step = getTaskStepIndex(t)
                  const st = getTaskClientStatus(t)
                  const media = buildTaskMedia(t)
                  const mgrInfo = getClientFacingManager(t)
                  return (
                    <div key={t.id} className="cp-request-row">
                      <div className="cp-request-top">
                        <div>
                          <span className="cp-request-title">#{t.id} · {t.title}</span>
                          {mgrInfo.name && (
                            <div style={{ fontSize: 11.5, color: '#6b7280', marginTop: 3 }}>
                              Assigned to: <strong style={{ color: '#111827' }}>{mgrInfo.name}</strong>
                              {mgrInfo.dept ? ` · ${mgrInfo.dept}` : ''}
                              {t.created_at && (
                                <span style={{ marginLeft: 8, color: '#4b5563' }}>
                                  · Assigned on{' '}
                                  <strong>
                                    {new Date(t.created_at).toLocaleDateString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric',
                                    })}
                                  </strong>{' '}
                                  ({new Date(t.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="cp-request-status" style={{ color: st.color }}>{st.label}</span>
                          {Number(t.created_by) === Number(currentUser?.id) && (
                            <button
                              type="button"
                              onClick={() => setDeleteTaskTarget(t)}
                              title="Delete this task request"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '3px 8px',
                                borderRadius: 7,
                                border: '1px solid #fecaca',
                                background: '#fef2f2',
                                color: '#dc2626',
                                fontSize: 11.5,
                                fontWeight: 650,
                                cursor: 'pointer',
                              }}
                            >
                              <Trash2 size={12} />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>
                      {media.length > 0 && (
                        <div style={{ marginBottom: 8 }}>
                          <TaskAttachmentsBar attachments={media} compact />
                        </div>
                      )}
                      <div className="cp-steps-4">
                        {['Received', 'In progress', 'Review', 'Done'].map((lbl, idx) => (
                          <div key={lbl}>
                            <div className={`cp-step-seg-bar ${step === 4 ? 'is-done' : idx + 1 <= step ? 'is-on' : ''}`} />
                            <div className="cp-step-seg-lbl">{lbl}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })
              })()}
            </section>
            </div>
          </div>
        )}

        {/* RAISE TICKETS PAGE */}
        {navTab === 'requests' && (
          <div className="cp-home-grid" style={{ gridTemplateColumns: 'minmax(0, 1.35fr) minmax(360px, 1fr)', gap: 22 }}>
            <section className="cp-card">
              <div className="cp-card-head">
                <div>
                  <h3>Raised Tickets Records ({tickets.length})</h3>
                  <span style={{ fontSize: 12, color: '#6b7280' }}>
                    Track every ticket raised with assigned client dealer, date &amp; time
                  </span>
                </div>
                <button
                  type="button"
                  className="cp-btn-outline"
                  disabled={refreshing}
                  onClick={() => loadPortal(true)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', fontSize: 12 }}
                >
                  <RefreshCw size={13} className={refreshing ? 'spin-icon' : ''} />
                  <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
                </button>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {[
                    { key: 'all', label: `All (${tickets.length})` },
                    { key: 'open', label: `Open (${tickets.filter((tk) => tk.status === 'open').length})` },
                    { key: 'in_progress', label: `In progress (${tickets.filter((tk) => tk.status === 'in_progress').length})` },
                    { key: 'closed', label: `Closed (${tickets.filter((tk) => ['resolved', 'closed'].includes(tk.status)).length})` },
                  ].map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      className={`cp-nav-item ${tktStatusFilter === f.key ? 'is-active' : ''}`}
                      style={{
                        padding: '5px 11px',
                        fontSize: 11.5,
                        border: tktStatusFilter === f.key ? '1px solid #111827' : '1px solid #e5e7eb',
                      }}
                      onClick={() => setTktStatusFilter(f.key)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="date"
                    value={tktDateFilter}
                    onChange={(e) => setTktDateFilter(e.target.value)}
                    style={{ padding: '5px 9px', borderRadius: 8, border: '1px solid #d1d5db', background: '#ffffff', color: '#111827', fontSize: 12 }}
                  />
                  {tktDateFilter && (
                    <button type="button" className="cp-btn-outline" style={{ padding: '5px 9px', fontSize: 11.5 }} onClick={() => setTktDateFilter('')}>
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {(() => {
                const visibleTickets = tickets.filter((tk) => {
                  if (tktDateFilter && tk.created_at) {
                    const d = new Date(tk.created_at)
                    const localDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
                    if (localDate !== tktDateFilter) return false
                  } else if (tktDateFilter) {
                    return false
                  }
                  if (tktStatusFilter === 'all') return true
                  if (tktStatusFilter === 'closed') return tk.status === 'resolved' || tk.status === 'closed'
                  return tk.status === tktStatusFilter
                })
                if (visibleTickets.length === 0) {
                  return <p style={{ fontSize: 13, color: '#6b7280' }}>No tickets found. Raise a ticket on the right.</p>
                }
                return visibleTickets.map((tk) => {
                  const stLabel = tk.status === 'in_progress' ? 'In Progress' : tk.status === 'resolved' || tk.status === 'closed' ? 'Closed' : 'Open'
                  const stColor = tk.status === 'in_progress' ? '#2563eb' : tk.status === 'resolved' || tk.status === 'closed' ? '#15803d' : '#b45309'
                  const stBg = tk.status === 'in_progress' ? '#eff6ff' : tk.status === 'resolved' || tk.status === 'closed' ? '#dcfce7' : '#fef3c7'
                  const clientWords = String(client?.name || '').replace(/[^a-zA-Z0-9\s]/g, ' ').trim().split(/\s+/).filter(Boolean)
                  const fallbackPrefix = clientWords.length >= 2
                    ? clientWords.slice(0, 4).map((w) => w[0].toUpperCase()).join('')
                    : (clientWords[0]?.slice(0, 3).toUpperCase() || 'TKT')
                  const ticketCode = tk.ticket_number || `${fallbackPrefix}-${String(tk.id).padStart(3, '0')}`
                  return (
                    <div key={tk.id} className="cp-request-row">
                      <div className="cp-request-top">
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span className="cp-request-title">#{ticketCode} · {tk.title}</span>
                            <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: tk.tag === 'concern' ? '#fef2f2' : '#eff6ff', color: tk.tag === 'concern' ? '#dc2626' : '#1d4ed8', textTransform: 'uppercase' }}>
                              {tk.tag === 'concern' ? 'Concern' : 'New Work'}
                            </span>
                            <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: '#f1f5f9', color: '#334155' }}>
                              {tk.priority || 'P2'}
                            </span>
                          </div>
                          <div style={{ fontSize: 11.5, color: '#6b7280', marginTop: 4 }}>
                            Assigned to: <strong style={{ color: '#111827' }}>{tk.assigned_dealer_name || 'Client Dealer'}</strong>
                            {tk.assigned_dealer_department ? ` · ${tk.assigned_dealer_department}` : ''}
                            {tk.created_at && (
                              <span style={{ marginLeft: 8, color: '#4b5563' }}>
                                · Raised on{' '}
                                <strong>
                                  {new Date(tk.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                </strong>{' '}
                                ({new Date(tk.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                              </span>
                            )}
                          </div>
                        </div>
                        <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, background: stBg, color: stColor, flexShrink: 0 }}>
                          {stLabel}
                        </span>
                      </div>
                      {tk.description && (
                        <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5, color: '#374151' }}>
                          {tk.description}
                        </p>
                      )}
                      {(() => {
                        let tktMedia = []
                        if (tk.attachments_json) {
                          try {
                            const p = typeof tk.attachments_json === 'string' ? JSON.parse(tk.attachments_json) : tk.attachments_json
                            if (Array.isArray(p)) tktMedia = p
                          } catch {}
                        }
                        if (tktMedia.length === 0) return null
                        return (
                          <div style={{ marginTop: 4 }}>
                            <TaskAttachmentsBar attachments={tktMedia} compact />
                          </div>
                        )
                      })()}
                    </div>
                  )
                })
              })()}
            </section>

            <section className="cp-card">
              <div className="cp-card-head">
                <div>
                  <h3>Raise a Ticket</h3>
                  <span style={{ fontSize: 12, color: '#6b7280' }}>
                    Choose your client dealer, add heading &amp; description
                  </span>
                </div>
              </div>

              {tktError && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', padding: '10px 12px', borderRadius: 9, fontSize: 13, marginBottom: 12 }}>
                  {tktError}
                </div>
              )}
              {tktMsg && (
                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#15803d', padding: '10px 12px', borderRadius: 9, fontSize: 13, marginBottom: 12 }}>
                  {tktMsg}
                </div>
              )}

              {dealHandlers.length === 0 ? (
                <div style={{ background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', padding: 14, borderRadius: 10, fontSize: 13 }}>
                  No authorized client dealer is assigned to <strong>{client.name}</strong> yet.
                </div>
              ) : (
                <>
                  <div style={{ border: '1.5px dashed #cbd5e1', borderRadius: 12, padding: 14, background: '#f8fafc', marginBottom: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <UploadCloud size={19} color="#2563eb" />
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 700 }}>Attach Video / Reference File (Background Queue)</div>
                          <div style={{ fontSize: 11.5, color: '#6b7280' }}>No waiting — submit immediately &amp; video uploads in background</div>
                        </div>
                      </div>
                      <label className="cp-btn-primary" style={{ padding: '8px 14px', fontSize: 12.5, cursor: 'pointer' }}>
                        <Film size={14} />
                        <span>{tktPendingFile ? 'Change Video / File' : 'Choose Video / File'}</span>
                        <input
                          type="file"
                          accept="video/*,image/*,.pdf"
                          style={{ display: 'none' }}
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            if (f) {
                              setTktError(null)
                              setTktPendingFile(f)
                            }
                            e.target.value = ''
                          }}
                        />
                      </label>
                    </div>
                    {tktPendingFile && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                        <span style={{ background: '#eff6ff', color: '#1d4ed8', padding: '5px 10px', borderRadius: 7, fontSize: 12, fontWeight: 650, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <Film size={13} />
                          <span>{tktPendingFile.name} ({formatFileSize(tktPendingFile.size)})</span>
                          <X size={13} style={{ cursor: 'pointer' }} onClick={() => setTktPendingFile(null)} />
                        </span>
                      </div>
                    )}
                  </div>

                  <form onSubmit={handleCreateTicket} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5, color: '#374151' }}>
                        Ticket Heading *
                      </label>
                      <input
                        type="text"
                        className="cp-input"
                        value={tktTitle}
                        onChange={(e) => setTktTitle(e.target.value)}
                        placeholder="e.g. Website testimonial update or Urgent reel fix"
                        required
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5, color: '#374151' }}>
                        Assign To (Client Dealer) *
                      </label>
                      <select className="cp-input" value={tktDealerId} onChange={(e) => setTktDealerId(e.target.value)} required>
                        <option value="">Select client dealer</option>
                        {dealHandlers.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name} {emp.client_departments?.length ? `(${emp.client_departments.join(', ')})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5, color: '#374151' }}>
                          Ticket Type
                        </label>
                        <select className="cp-input" value={tktTag} onChange={(e) => setTktTag(e.target.value)}>
                          <option value="new_work">New Work</option>
                          <option value="concern">Concern / Issue</option>
                          <option value="general">General</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5, color: '#374151' }}>
                          Priority
                        </label>
                        <select className="cp-input" value={tktPriority} onChange={(e) => setTktPriority(e.target.value)}>
                          <option value="P2">Normal (P2)</option>
                          <option value="P1">High (P1)</option>
                          <option value="P0">Urgent (P0)</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5, color: '#374151' }}>
                        Description *
                      </label>
                      <textarea
                        rows={4}
                        className="cp-input"
                        value={tktDesc}
                        onChange={(e) => setTktDesc(e.target.value)}
                        placeholder="Describe your ticket details, concern, or work requirement..."
                        required
                      />
                    </div>

                    <button type="submit" className="cp-btn-primary" disabled={tktSubmitting}>
                      {tktSubmitting ? 'Submitting Ticket...' : 'Submit Ticket'}
                    </button>
                  </form>

                  {tktQueue.length > 0 && (
                    <div style={{ background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 10, padding: '10px 12px', marginTop: 14 }}>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: '#4b5563', marginBottom: 6 }}>
                        Ticket Upload Queue ({tktQueue.length})
                      </div>
                      {tktQueue.map((q) => (
                        <div key={q.id} style={{ padding: '6px 0', borderBottom: '1px solid #e5e7eb', fontSize: 12 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <strong>{q.title}</strong>
                            <span style={{ fontWeight: 700, color: q.status === 'done' ? '#15803d' : q.status === 'failed' ? '#dc2626' : '#2563eb' }}>
                              {q.status === 'uploading' ? `Uploading ${q.pct}%` : q.status === 'creating' ? 'Sending...' : q.status === 'done' ? 'Sent!' : q.error || 'Failed'}
                            </span>
                          </div>
                          {q.fileName && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: '#6b7280', marginTop: 2 }}>
                              <span>{q.fileName}</span>
                              {q.fileSize > 0 && (
                                <span style={{ background: '#e2e8f0', color: '#334155', padding: '1px 7px', borderRadius: 999, fontSize: 10.5, fontWeight: 700 }}>
                                  {q.status === 'uploading'
                                    ? `${formatFileSize((q.fileSize * (q.pct || 0)) / 100)} / ${formatFileSize(q.fileSize)}`
                                    : formatFileSize(q.fileSize)}
                                </span>
                              )}
                            </div>
                          )}
                          {q.status === 'uploading' && (
                            <div className="cp-deliv-track" style={{ marginTop: 4 }}><div className="cp-deliv-fill" style={{ width: `${q.pct}%` }} /></div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}

        {/* APPROVALS PAGE */}
        {navTab === 'approvals' && (
          <div className="cp-col-stack">
            <section className="cp-card">
              <div className="cp-card-head">
                <h3>Awaiting Your Approval ({readyTasks.length})</h3>
              </div>
              {readyTasks.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>All sent deliverables are approved.</p>
              ) : (
                <div className="cp-approval-grid">
                  {readyTasks.map((t) => {
                    const { editedMedia, sourceMedia } = splitTaskMedia(t)
                    const allMedia = [...editedMedia, ...sourceMedia]
                    const webUrl = extractWebsiteUrl(t)
                    return (
                      <div key={t.id} className="cp-approval-card">
                        <div className="cp-approval-top">
                          <div
                            className="cp-reel-thumb"
                            onClick={() => {
                              if (allMedia.length > 0) setPreviewTask({ task: t, media: allMedia })
                              else if (webUrl) window.open(webUrl, '_blank', 'noopener,noreferrer')
                            }}
                          >
                            <Play size={16} />
                            <span>{webUrl && allMedia.length === 0 ? 'Web' : 'Video'}</span>
                          </div>
                          <div className="cp-approval-info">
                            <div className="cp-approval-title">{t.title}</div>
                            <div className="cp-approval-meta">{t.completion_remark || 'Ready for sign-off'}</div>
                          </div>
                        </div>
                        {webUrl && (
                          <a
                            href={webUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ display: 'inline-block', fontSize: 12, fontWeight: 700, color: '#2563eb', textDecoration: 'none' }}
                          >
                            Visit Website / Page ↗
                          </a>
                        )}
                        {editedMedia.length > 0 && (
                          <div>
                            <span className="cp-media-tag is-new">Edited · New Version</span>
                            <TaskAttachmentsBar attachments={editedMedia} compact />
                          </div>
                        )}
                        {sourceMedia.length > 0 && (
                          <div>
                            <span className="cp-media-tag is-old">Source · Original Brief</span>
                            <TaskAttachmentsBar attachments={sourceMedia} compact />
                          </div>
                        )}
                        <div className="cp-approval-actions">
                          <button type="button" className="cp-btn-approve" onClick={() => handleClientRespond(t, 'approve')}>Approve</button>
                          <button type="button" className="cp-btn-changes" onClick={() => handleClientRespond(t, 'changes')}>Need changes</button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>

            <section className="cp-card">
              <div className="cp-card-head">
                <h3>Approved Deliverables &amp; Feedback</h3>
              </div>
              {(() => {
                const approvedList = tasks.filter((t) => t.approval_stage === 'approved')
                if (approvedList.length === 0) {
                  return <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>Approved deliverables will appear here for feedback.</p>
                }
                return approvedList.map((t) => {
                  const media = buildTaskMedia(t)
                  return (
                    <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0', borderBottom: '1px solid #f1f5f9', flexWrap: 'wrap', gap: 10 }}>
                      <div style={{ flex: 1, minWidth: 220 }}>
                        <strong style={{ fontSize: 13.5 }}>{t.title}</strong>
                        <div style={{ fontSize: 11.5, color: '#15803d', fontWeight: 650, marginTop: 2 }}>
                          Approved
                          {t.client_rating ? ` · ${'★'.repeat(Number(t.client_rating))}` : ''}
                        </div>
                        {t.client_feedback && (
                          <div style={{ fontSize: 12, color: '#4b5563', marginTop: 4 }}>
                            &ldquo;{t.client_feedback}&rdquo;
                          </div>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        {media.length > 0 && <TaskAttachmentsBar attachments={media} compact />}
                        {!t.client_feedback && t.approval_id && (
                          <button
                            type="button"
                            className="cp-btn-outline"
                            onClick={() => {
                              setFeedbackRating(5)
                              setFeedbackText('')
                              setFeedbackTarget(t)
                            }}
                          >
                            Give Feedback
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })
              })()}
            </section>

            <section className="cp-card">
              <div className="cp-card-head">
                <h3>Completed &amp; Delivered Files ({files.length})</h3>
              </div>
              {files.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>No completed files delivered yet.</p>
              ) : (
                files.map((f) => (
                  <div key={f.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid #f1f5f9', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <strong style={{ fontSize: 13.5 }}>{f.task_title || f.file_name}</strong>
                      <div style={{ fontSize: 11.5, color: '#6b7280' }}>{f.file_name}</div>
                    </div>
                    <TaskAttachmentsBar
                      attachments={[{ url: f.drive_url, driveFileId: f.drive_file_id, filename: f.file_name, originalName: f.file_name, size: f.file_size_bytes || 0, mimetype: 'link/drive' }]}
                      compact
                    />
                  </div>
                ))
              )}
            </section>
          </div>
        )}

        {/* SUGGESTIONS PAGE */}
        {navTab === 'suggestions' && (
          <div className="cp-home-grid" style={{ gridTemplateColumns: 'minmax(0, 1.35fr) minmax(360px, 1fr)', gap: 22 }}>
            <section className="cp-card">
              <div className="cp-card-head">
                <h3>Reference &amp; Suggestion ({suggestions.length})</h3>
                <button
                  type="button"
                  className="cp-btn-outline"
                  disabled={refreshing}
                  onClick={() => loadPortal(true)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', fontSize: 12 }}
                >
                  <RefreshCw size={13} className={refreshing ? 'spin-icon' : ''} />
                  <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
                </button>
              </div>
              {suggestions.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>No suggestions yet. Share an idea or reference video on the right.</p>
              ) : (
                suggestions.map((s) => {
                  let sugMedia = []
                  if (s.attachments_json) {
                    try {
                      const parsed = typeof s.attachments_json === 'string' ? JSON.parse(s.attachments_json) : s.attachments_json
                      if (Array.isArray(parsed)) sugMedia = parsed
                    } catch {}
                  }
                  const isFromClient = s.source === 'client'
                  return (
                    <div key={s.id} className="cp-request-row">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 14 }}>{s.title}</strong>
                        <span style={{ fontSize: 11.5, color: '#6b7280' }}>
                          {isFromClient ? 'Your suggestion' : `from ${s.author_name || 'Ace Team'}`} · {s.stage}
                        </span>
                      </div>
                      {s.description && <p className="cp-suggest-desc" style={{ margin: '4px 0' }}>{s.description}</p>}
                      {sugMedia.length > 0 && (
                        <div style={{ margin: '4px 0' }}>
                          <TaskAttachmentsBar attachments={sugMedia} compact />
                        </div>
                      )}
                      {!isFromClient && (
                        <div className="cp-btn-row" style={{ marginTop: 4 }}>
                          <button type="button" className="cp-btn-primary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => handleSuggestionRespond(s.id, 'approve')}>Approve</button>
                          <button type="button" className="cp-btn-outline" onClick={() => handleSuggestionRespond(s.id, 'discuss')}>Discuss</button>
                          <button type="button" className="cp-btn-outline" onClick={() => handleSuggestionRespond(s.id, 'not_now')}>Not now</button>
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </section>

            <section className="cp-card">
              <div className="cp-card-head">
                <div>
                  <h3>Share Suggestion / Reference Video</h3>
                  <span style={{ fontSize: 12, color: '#6b7280' }}>
                    Upload a reference reel/video &amp; send your idea to the team
                  </span>
                </div>
              </div>

              {sugError && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', padding: '10px 12px', borderRadius: 9, fontSize: 13, marginBottom: 12 }}>
                  {sugError}
                </div>
              )}
              {sugMsg && (
                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#15803d', padding: '10px 12px', borderRadius: 9, fontSize: 13, marginBottom: 12 }}>
                  {sugMsg}
                </div>
              )}

              <div style={{ border: '1.5px dashed #cbd5e1', borderRadius: 12, padding: 14, background: '#f8fafc', marginBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <UploadCloud size={19} color="#2563eb" />
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700 }}>Attach Video / Reference File (Background Queue)</div>
                      <div style={{ fontSize: 11.5, color: '#6b7280' }}>No waiting — submit immediately &amp; video uploads in background</div>
                    </div>
                  </div>
                  <label className="cp-btn-primary" style={{ padding: '8px 14px', fontSize: 12.5, cursor: 'pointer' }}>
                    <Film size={14} />
                    <span>{sugPendingFile ? 'Change Video / File' : 'Choose Video / File'}</span>
                    <input
                      type="file"
                      accept="video/*,image/*,.pdf"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) {
                          setSugError(null)
                          setSugPendingFile(f)
                        }
                        e.target.value = ''
                      }}
                    />
                  </label>
                </div>
                {sugPendingFile && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                    <span style={{ background: '#eff6ff', color: '#1d4ed8', padding: '5px 10px', borderRadius: 7, fontSize: 12, fontWeight: 650, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Film size={13} />
                      <span>{sugPendingFile.name} ({formatFileSize(sugPendingFile.size)})</span>
                      <X size={13} style={{ cursor: 'pointer' }} onClick={() => setSugPendingFile(null)} />
                    </span>
                  </div>
                )}
              </div>

              <form onSubmit={handleSuggestionSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <input
                  type="text"
                  className="cp-input"
                  value={sugTitle}
                  onChange={(e) => setSugTitle(e.target.value)}
                  placeholder="Suggestion title (e.g. Behind-the-scenes packaging reel)"
                  required
                />
                <select className="cp-input" value={sugCategory} onChange={(e) => setSugCategory(e.target.value)}>
                  <option value="Reel / Video">Reel / Video</option>
                  <option value="Post / Graphic">Post / Graphic</option>
                  <option value="Website">Website</option>
                  <option value="Campaign">Campaign</option>
                </select>
                <textarea
                  rows={3}
                  className="cp-input"
                  value={sugDesc}
                  onChange={(e) => setSugDesc(e.target.value)}
                  placeholder="Describe your idea or what you liked in the reference video..."
                />
                <button type="submit" className="cp-btn-primary">
                  Submit Suggestion
                </button>
              </form>

              {sugQueue.length > 0 && (
                <div style={{ background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 10, padding: '10px 12px', marginTop: 14 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: '#4b5563', marginBottom: 6 }}>
                    Suggestion Upload Queue ({sugQueue.length})
                  </div>
                  {sugQueue.map((q) => (
                    <div key={q.id} style={{ padding: '6px 0', borderBottom: '1px solid #e5e7eb', fontSize: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <strong>{q.title}</strong>
                        <span style={{ fontWeight: 700, color: q.status === 'done' ? '#15803d' : q.status === 'failed' ? '#dc2626' : '#2563eb' }}>
                          {q.status === 'uploading' ? `Uploading ${q.pct}%` : q.status === 'creating' ? 'Sending...' : q.status === 'done' ? 'Sent!' : q.error || 'Failed'}
                        </span>
                      </div>
                      {q.fileName && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: '#6b7280', marginTop: 2 }}>
                          <span>{q.fileName}</span>
                          {q.fileSize > 0 && (
                            <span style={{ background: '#e2e8f0', color: '#334155', padding: '1px 7px', borderRadius: 999, fontSize: 10.5, fontWeight: 700 }}>
                              {q.status === 'uploading'
                                ? `${formatFileSize((q.fileSize * (q.pct || 0)) / 100)} / ${formatFileSize(q.fileSize)}`
                                : formatFileSize(q.fileSize)}
                            </span>
                          )}
                        </div>
                      )}
                      {q.status === 'uploading' && (
                        <div className="cp-deliv-track" style={{ marginTop: 4 }}><div className="cp-deliv-fill" style={{ width: `${q.pct}%` }} /></div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* LEADS PAGE */}
        {navTab === 'leads' && (
          <section className="cp-card">
            <div className="cp-card-head">
              <h3>Your Leads ({leadsSummary.total})</h3>
              <span style={{ fontSize: 12.5, color: '#4b5563' }}>
                Good {leadsSummary.good} · Bad {leadsSummary.bad} · Not picked {leadsSummary.not_picked} · Converted {leadsSummary.converted}
              </span>
            </div>
            {leads.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>No leads synced yet.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #e5e7eb', color: '#6b7280', fontSize: 11.5 }}>
                      <th style={{ padding: '9px 10px' }}>Lead</th>
                      <th style={{ padding: '9px 10px' }}>Phone</th>
                      <th style={{ padding: '9px 10px' }}>Campaign</th>
                      <th style={{ padding: '9px 10px' }}>Mark Quality</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leads.map((l) => (
                      <tr key={l.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px' }}><strong>{l.lead_name || 'Lead'}</strong></td>
                        <td style={{ padding: '10px' }}>{l.phone || '—'}</td>
                        <td style={{ padding: '10px', color: '#6b7280' }}>{l.campaign_name || l.source || '—'}</td>
                        <td style={{ padding: '10px' }}>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {['good', 'bad', 'not_picked', 'converted'].map((q) => (
                              <button
                                key={q}
                                type="button"
                                disabled={busyId === `lead-${l.id}`}
                                onClick={() => handleMarkLead(l.id, q)}
                                className="cp-btn-outline"
                                style={{
                                  padding: '4px 9px',
                                  fontSize: 11.5,
                                  background: l.quality === q ? '#111827' : '#ffffff',
                                  color: l.quality === q ? '#ffffff' : '#111827',
                                }}
                              >
                                {q.replace('_', ' ')}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* REPORTS & CHAT PAGE */}
        {(navTab === 'reports' || navTab === 'chat') && (
          <div className="cp-home-grid">
            <section className="cp-card">
              <div className="cp-card-head" style={{ flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <h3>Direct Agency Chat</h3>
                  <span style={{ fontSize: 12, color: '#6b7280' }}>
                    Choose a department manager to discuss their work
                  </span>
                </div>
              </div>
              {dealHandlers.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                  {dealHandlers.map((mgr) => {
                    const depts = Array.isArray(mgr.client_departments) && mgr.client_departments.length > 0
                      ? mgr.client_departments.join(', ')
                      : (mgr.department || 'Manager')
                    const active = String(selectedChatManagerId) === String(mgr.id)
                    return (
                      <button
                        key={mgr.id}
                        type="button"
                        onClick={() => setSelectedChatManagerId(String(mgr.id))}
                        style={{
                          padding: '6px 12px',
                          borderRadius: 9,
                          border: `1px solid ${active ? '#111827' : '#d1d5db'}`,
                          background: active ? '#111827' : '#ffffff',
                          color: active ? '#ffffff' : '#111827',
                          fontSize: 12,
                          fontWeight: 650,
                          cursor: 'pointer',
                        }}
                      >
                        {mgr.name} · {depts}
                      </button>
                    )
                  })}
                  <button
                    type="button"
                    onClick={() => setSelectedChatManagerId('all')}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 9,
                      border: `1px solid ${selectedChatManagerId === 'all' ? '#111827' : '#d1d5db'}`,
                      background: selectedChatManagerId === 'all' ? '#111827' : '#ffffff',
                      color: selectedChatManagerId === 'all' ? '#ffffff' : '#111827',
                      fontSize: 12,
                      fontWeight: 650,
                      cursor: 'pointer',
                    }}
                  >
                    All
                  </button>
                </div>
              )}
              <div className="cp-chat-list">
                {(() => {
                  const activeMgr = dealHandlers.find((m) => String(m.id) === String(selectedChatManagerId))
                  const threadMsgs =
                    !selectedChatManagerId || selectedChatManagerId === 'all'
                      ? messages
                      : messages.filter(
                          (m) =>
                            Number(m.sender_id) === Number(selectedChatManagerId) ||
                            Number(m.recipient_user_id) === Number(selectedChatManagerId) ||
                            (!m.recipient_user_id && Number(m.sender_id) === Number(currentUser?.id))
                        )
                  if (threadMsgs.length === 0) {
                    return (
                      <p style={{ fontSize: 13, color: '#6b7280' }}>
                        {activeMgr
                          ? `Start a conversation with ${activeMgr.name} (${activeMgr.client_departments?.join(', ') || activeMgr.department || 'Manager'}).`
                          : 'Start a conversation with your account team.'}
                      </p>
                    )
                  }
                  return threadMsgs.map((m) => (
                    <div key={m.id} className={`cp-msg ${Number(m.sender_id) === Number(currentUser?.id) ? 'mine' : 'agency'}`}>
                      <div className="cp-msg-meta">
                        {m.sender_name}
                        {m.recipient_name ? ` → ${m.recipient_name}` : ''}
                      </div>
                      <div>{m.message_text}</div>
                    </div>
                  ))
                })()}
              </div>
              <form className="cp-chat-form" onSubmit={handleSendMessage}>
                <input type="text" className="cp-input" value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Write a message..." />
                <button type="submit" className="cp-btn-primary" disabled={sending || !chatInput.trim()}>
                  <Send size={13} />
                  <span>Send</span>
                </button>
              </form>
            </section>

            <section className="cp-card">
              <div className="cp-card-head">
                <h3>{monthLabel} Performance Report</h3>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {deliverableCards.map((c) => (
                  <div key={c.key} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, paddingBottom: 8, borderBottom: '1px solid #f1f5f9' }}>
                    <span>{c.label}</span>
                    <strong>{c.completed} / {c.target} ({c.pct}%)</strong>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, paddingTop: 4 }}>
                  <span>Overall Completion</span>
                  <strong style={{ color: '#2563eb' }}>{overallDelivPct}%</strong>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* VIDEO PREVIEW MODAL */}
      {previewTask && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, zIndex: 1000 }}>
          <div className="cp-card" style={{ width: '100%', maxWidth: 640 }}>
            <div className="cp-card-head">
              <h3>{previewTask.task.title}</h3>
              <button type="button" className="cp-btn-outline" onClick={() => setPreviewTask(null)}>Close</button>
            </div>
            <TaskAttachmentsBar attachments={previewTask.media} />
          </div>
        </div>
      )}

      {/* DELETE TASK CONFIRMATION MODAL */}
      {deleteTaskTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, zIndex: 1000 }}>
          <div className="cp-card" style={{ width: '100%', maxWidth: 440, borderRadius: 18, padding: '24px 26px', boxShadow: '0 20px 50px rgba(15,23,42,0.2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <div style={{ width: 42, height: 42, borderRadius: 12, background: '#fef2f2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 750 }}>Delete Task Request?</h3>
                <span style={{ fontSize: 12, color: '#6b7280' }}>#{deleteTaskTarget.id} · {deleteTaskTarget.title}</span>
              </div>
            </div>
            <p style={{ margin: '0 0 18px', fontSize: 13, lineHeight: 1.55, color: '#4b5563' }}>
              Are you sure you want to delete this task request? It will be permanently removed from your requests and your team&apos;s queue.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="cp-btn-outline" disabled={deletingTask} onClick={() => setDeleteTaskTarget(null)}>
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingTask}
                onClick={handleConfirmDeleteTask}
                style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: '#dc2626', color: '#ffffff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}
              >
                {deletingTask ? 'Deleting...' : 'Delete Request'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NEED CHANGES MODAL */}
      {changesTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, zIndex: 1000 }}>
          <div className="cp-card" style={{ width: '100%', maxWidth: 460 }}>
            <div className="cp-card-head">
              <div>
                <h3>Request Changes</h3>
                <span style={{ fontSize: 12, color: '#6b7280' }}>{changesTarget.title}</span>
              </div>
              <button type="button" className="cp-btn-outline" onClick={() => setChangesTarget(null)}>Cancel</button>
            </div>
            <form onSubmit={handleSubmitChangesModal} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <p style={{ margin: 0, fontSize: 12.5, color: '#4b5563' }}>
                Describe what changes you need. This will be sent directly to your client manager to forward to the team.
              </p>
              <textarea
                rows={4}
                className="cp-input"
                value={changesText}
                onChange={(e) => setChangesText(e.target.value)}
                placeholder="e.g. Please update the text color and trim the first 2 seconds..."
                required
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="cp-btn-outline" onClick={() => setChangesTarget(null)}>Cancel</button>
                <button type="submit" className="cp-btn-primary" style={{ background: '#dc2626' }} disabled={changesSaving || !changesText.trim()}>
                  {changesSaving ? 'Sending...' : 'Send Change Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POST-APPROVAL FEEDBACK MODAL */}
      {feedbackTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, zIndex: 1000 }}>
          <div className="cp-card" style={{ width: '100%', maxWidth: 460 }}>
            <div className="cp-card-head">
              <div>
                <h3>Share Your Feedback</h3>
                <span style={{ fontSize: 12, color: '#6b7280' }}>{feedbackTarget.title}</span>
              </div>
              <button type="button" className="cp-btn-outline" onClick={() => setFeedbackTarget(null)}>Skip</button>
            </div>
            <form onSubmit={handleSubmitFeedback} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 650, marginBottom: 6 }}>How did you like this deliverable?</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setFeedbackRating(star)}
                      style={{
                        fontSize: 22,
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                        color: star <= feedbackRating ? '#f59e0b' : '#d1d5db',
                        padding: '2px 4px',
                      }}
                    >
                      ★
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={3}
                className="cp-input"
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder="Write your feedback for the team..."
                required
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="cp-btn-outline" onClick={() => setFeedbackTarget(null)}>Skip</button>
                <button type="submit" className="cp-btn-primary" disabled={feedbackSaving}>
                  {feedbackSaving ? 'Saving...' : 'Submit Feedback'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CLIENT ACE AI MODAL */}
      {aiOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, zIndex: 1000 }}>
          <div className="cp-card" style={{ width: '100%', maxWidth: 520 }}>
            <div className="cp-card-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={17} color="#4338ca" />
                <h3>Ask Ace AI — {client.name}</h3>
              </div>
              <button type="button" className="cp-btn-outline" onClick={() => setAiOpen(false)}>Close</button>
            </div>
            <div className="cp-chat-list" style={{ maxHeight: 300 }}>
              {aiMessages.map((m, i) => (
                <div key={i} className={`cp-msg ${m.role === 'user' ? 'mine' : 'agency'}`}>
                  <div className="cp-msg-meta">{m.role === 'user' ? currentUser?.name || 'You' : 'Ace AI'}</div>
                  <div>{m.text}</div>
                </div>
              ))}
            </div>
            <form className="cp-chat-form" onSubmit={handleAskClientAi}>
              <input type="text" className="cp-input" value={aiInput} onChange={(e) => setAiInput(e.target.value)} placeholder="Ask about deliverables, leads, or create a task..." />
              <button type="submit" className="cp-btn-primary" disabled={!aiInput.trim()}>Ask</button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
