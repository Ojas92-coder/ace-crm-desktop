import React, { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AuthContext } from '../context/AuthProvider'
import { useUploadQueue } from '../context/UploadQueueProvider'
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
  Ticket,
  Paperclip,
  ExternalLink,
  Link2,
  MessageCircle,
  Search,
  Users,
  AtSign,
  Image as ImageIcon,
  Download,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  CheckCircle2,
  Clock,
} from 'lucide-react'
import { authFetch, resolveUrl } from '../utils/api'
import auth from '../utils/auth'
import { buildAuthenticatedDbStreamUrl, buildAuthenticatedDriveStreamUrl, downloadFileInChunks, uploadFileToCrmDrive } from '../utils/driveUpload'
import TaskAttachmentsBar, { extractDriveFileId } from '../components/TaskAttachmentsBar'
import ChatVideoPlayer from '../components/ChatVideoPlayer'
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

function getChatMediaMimeType(file) {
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

function getChatUploadFile(file) {
  const type = getChatMediaMimeType(file)
  return file.type === type ? file : new File([file], file.name, { type })
}

function createChatUploadId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function getChatAttachmentSource(attachment) {
  const driveFileId = String(attachment?.driveFileId || attachment?.fileId || '').trim()
  const filename = attachment?.originalName || attachment?.filename || 'Chat attachment'
  const mediaUid = String(attachment?.dbMediaUid || '').trim()
  if (mediaUid) return buildAuthenticatedDbStreamUrl(mediaUid, filename)
  if (driveFileId) return buildAuthenticatedDriveStreamUrl(driveFileId, filename)
  const url = String(attachment?.url || '').trim()
  if (/^\/uploads\/[a-zA-Z0-9._-]+$/.test(url)) return resolveUrl(url)
  if (/^https:\/\/drive\.google\.com\//i.test(url)) return url
  return ''
}

function isChatImage(attachment) {
  const type = String(attachment?.mimetype || attachment?.mimeType || '').toLowerCase()
  const name = String(attachment?.originalName || attachment?.filename || '')
  return type.startsWith('image/') || /\.(png|jpe?g|gif|webp|avif|bmp)$/i.test(name)
}

function isChatVideo(attachment) {
  const type = String(attachment?.mimetype || attachment?.mimeType || '').toLowerCase()
  const name = String(attachment?.originalName || attachment?.filename || '')
  return type.startsWith('video/') || /\.(mp4|mov|webm|m4v|mkv|avi)$/i.test(name)
}

function isChatMediaPlaceholder(text) {
  return !String(text || '').trim() || /^(?:shared media|.*attachment)$/i.test(String(text || '').trim())
}

function renderChatText(text, isMine) {
  return String(text || '').split(/(@[A-Za-z0-9_.-]+)/g).map((part, index) =>
    part.startsWith('@') && part.length > 1
      ? (
        <strong key={index} className={`cp-chat-mention ${isMine ? 'is-mine' : ''}`}>
          {part}
        </strong>
      )
      : <React.Fragment key={index}>{part}</React.Fragment>
  )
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
  const [reportMonth, setReportMonth] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [selectedReportDate, setSelectedReportDate] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  const [chatInput, setChatInput] = useState('')
  const [sending, setSending] = useState(false)
  const [chatSearch, setChatSearch] = useState('')
  const [chatError, setChatError] = useState('')
  const [chatAttachments, setChatAttachments] = useState([])
  const [chatMentions, setChatMentions] = useState([])
  const [chatMentionQuery, setChatMentionQuery] = useState(null)
  const [chatUploadJobs, setChatUploadJobs] = useState([])
  const [chatDownloadState, setChatDownloadState] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [previewTask, setPreviewTask] = useState(null)
  const [homeReqFilter, setHomeReqFilter] = useState('all') // 'all' | 'website'
  const [selectedChatManagerId, setSelectedChatManagerId] = useState('')
  const [chatSidebarTab, setChatSidebarTab] = useState('dealers') // 'dealers' | 'groups'
  const [portalGroups, setPortalGroups] = useState([])
  const [selectedChatGroupId, setSelectedChatGroupId] = useState('')
  const [groupMessages, setGroupMessages] = useState([])
  const [groupChatInput, setGroupChatInput] = useState('')
  const [groupMentionQuery, setGroupMentionQuery] = useState(null)
  const [groupMentions, setGroupMentions] = useState([])
  const [groupAttachments, setGroupAttachments] = useState([])
  const [groupUploadJobs, setGroupUploadJobs] = useState([])
  const [sendingGroup, setSendingGroup] = useState(false)
  const chatMessagesEndRef = useRef(null)
  const chatFileInputRef = useRef(null)
  const groupFileInputRef = useRef(null)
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
  const [sugRefUrl, setSugRefUrl] = useState('')
  const [sugFilter, setSugFilter] = useState('all') // 'all' | 'client' | 'agency'
  const [sugPendingFile, setSugPendingFile] = useState(null)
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
  const [tktSubmitting, setTktSubmitting] = useState(false)
  const [tktMsg, setTktMsg] = useState(null)
  const [tktError, setTktError] = useState(null)

  const {
    tktQueue,
    sugQueue,
    queueVersion,
    lastDoneNotice,
    enqueueTicket,
    enqueueSuggestion,
    dismissTicketQueueItem,
    dismissSuggestionQueueItem,
  } = useUploadQueue()

  useEffect(() => {
    if (queueVersion > 0) {
      loadPortal(true)
    }
  }, [queueVersion])

  useEffect(() => {
    if (!lastDoneNotice) return
    if (lastDoneNotice.kind === 'ticket') setTktMsg(lastDoneNotice.text)
    if (lastDoneNotice.kind === 'suggestion') setSugMsg(lastDoneNotice.text)
  }, [lastDoneNotice])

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

  // Auto-clear status notices once their queue has finished
  useEffect(() => {
    if (!tktMsg) return
    const active = tktQueue.some((q) => q.status === 'uploading' || q.status === 'creating')
    if (active) return
    const timer = setTimeout(() => setTktMsg(null), 3000)
    return () => clearTimeout(timer)
  }, [tktMsg, tktQueue])

  useEffect(() => {
    if (!tbMsg) return
    const active = tbQueue.some((q) => q.status === 'uploading' || q.status === 'creating')
    if (active) return
    const timer = setTimeout(() => setTbMsg(null), 3000)
    return () => clearTimeout(timer)
  }, [tbMsg, tbQueue])

  useEffect(() => {
    if (!sugMsg) return
    const active = sugQueue.some((q) => q.status === 'uploading' || q.status === 'creating')
    if (active) return
    const timer = setTimeout(() => setSugMsg(null), 3000)
    return () => clearTimeout(timer)
  }, [sugMsg, sugQueue])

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
      const [feedRes, groupsRes] = await Promise.all([
        authFetch(`/api/clients/${myClient.id}/portal-feed?monthKey=${monthKey}`),
        authFetch(`/api/clients/${myClient.id}/portal-groups`).catch(() => null),
      ])
      if (groupsRes && groupsRes.ok) {
        const gd = await groupsRes.json()
        setPortalGroups(Array.isArray(gd.groups) ? gd.groups : [])
      }
      if (selectedChatGroupId) {
        authFetch(`/api/clients/${myClient.id}/portal-groups/${selectedChatGroupId}/messages`)
          .then((r) => (r.ok ? r.json() : null))
          .then((gm) => {
            const list = Array.isArray(gm) ? gm : Array.isArray(gm?.messages) ? gm.messages : null
            if (list) setGroupMessages(list)
          })
          .catch(() => {})
      }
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
        if (handlers.length > 0) {
          const firstId = String(handlers[0].id)
          setTbAssigneeId((prev) => prev || firstId)
          setTktDealerId((prev) => prev || firstId)
          setSelectedChatManagerId((prev) =>
            handlers.some((handler) => String(handler.id) === prev) ? prev : firstId
          )
        } else {
          setSelectedChatManagerId('')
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

  useEffect(() => {
    if (navTab !== 'chat' || !client?.id) return undefined
    let active = true
    const refreshChatThread = async () => {
      try {
        const res = await authFetch(`/api/clients/${client.id}/portal-messages/thread`)
        if (!res.ok) throw new Error('Unable to refresh client chat')
        const data = await res.json()
        if (active && Array.isArray(data.messages)) setMessages(data.messages)
      } catch (error) {
        if (active) console.error('Client chat refresh error:', error)
      }
    }
    const timer = setInterval(refreshChatThread, 4000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [navTab, client?.id])

  useEffect(() => {
    if (navTab !== 'chat' || !client?.id || !selectedChatManagerId) return undefined
    const hasUnreadMessages = messages.some(
      (message) =>
        Number(message.sender_id) === Number(selectedChatManagerId) &&
        Number(message.sender_id) !== Number(currentUser?.id) &&
        !message.read_at
    )
    if (!hasUnreadMessages) return undefined
    let active = true
    authFetch(`/api/clients/${client.id}/portal-messages/read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dealerUserId: Number(selectedChatManagerId) }),
    })
      .then((res) => {
        if (!res.ok) throw new Error('Could not mark dealer messages as read')
        if (!active) return
        const now = new Date().toISOString()
        setMessages((prev) => {
          let changed = false
          const updated = prev.map((message) => {
            if (Number(message.sender_id) !== Number(selectedChatManagerId) || message.read_at) return message
            changed = true
            return { ...message, read_at: now }
          })
          return changed ? updated : prev
        })
      })
      .catch((error) => console.error('Client chat read-state error:', error))
    return () => {
      active = false
    }
  }, [navTab, client?.id, selectedChatManagerId, messages, currentUser?.id])

  useEffect(() => {
    if (navTab === 'chat') {
      chatMessagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }, [navTab, messages, selectedChatManagerId])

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

  function handleCreateTicket(e) {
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

    enqueueTicket({
      clientId: client.id,
      clientName: client.name || '',
      title,
      description,
      assignedDealerId,
      tag,
      priority,
      pendingFile,
    })
  }

  function handleSuggestionSubmit(e) {
    e.preventDefault()
    if (!client) return
    setSugError(null)
    setSugMsg(null)
    if (!sugTitle.trim()) return setSugError('Please enter a suggestion title or idea.')
    const title = sugTitle.trim()
    const description = sugDesc.trim()
    const category = sugCategory
    const referenceUrl = sugRefUrl.trim()
    const pendingFile = sugPendingFile
    setSugTitle('')
    setSugDesc('')
    setSugRefUrl('')
    setSugPendingFile(null)

    enqueueSuggestion({
      clientId: client.id,
      clientName: client.name || '',
      title,
      description,
      category,
      referenceUrl,
      pendingFile,
    })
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

  function handleChatInputChange(event) {
    const value = event.target.value
    setChatInput(value)
    const match = value.match(/(?:^|\s)@([A-Za-z0-9_.-]*)$/)
    setChatMentionQuery(match ? match[1].toLowerCase() : null)
  }

  function insertChatMention(dealer) {
    const tag = `@${String(dealer.name || 'dealer').replace(/[^A-Za-z0-9_.-]/g, '')}`
    const updated = chatInput.replace(/(?:^|\s)@([A-Za-z0-9_.-]*)$/, (match) =>
      `${match.startsWith(' ') ? ' ' : ''}${tag} `
    )
    setChatInput(updated)
    setChatMentions((prev) =>
      prev.some((mention) => Number(mention.id) === Number(dealer.id))
        ? prev
        : [...prev, { id: Number(dealer.id), name: dealer.name }]
    )
    setChatMentionQuery(null)
  }

  function handleGroupChatInputChange(event) {
    const value = event.target.value
    setGroupChatInput(value)
    const match = value.match(/(?:^|\s)@([A-Za-z0-9_.-]*)$/)
    setGroupMentionQuery(match ? match[1].toLowerCase() : null)
  }

  function insertGroupMention(member) {
    const tag = `@${String(member.name || 'member').replace(/[^A-Za-z0-9_.-]/g, '')}`
    const updated = groupChatInput.replace(/(?:^|\s)@([A-Za-z0-9_.-]*)$/, (match) =>
      `${match.startsWith(' ') ? ' ' : ''}${tag} `
    )
    setGroupChatInput(updated)
    setGroupMentions((prev) => prev.some((item) => Number(item.id) === Number(member.id))
      ? prev : [...prev, { id: Number(member.id), name: member.name }])
    setGroupMentionQuery(null)
  }

  function handleChatFileSelect(event) {
    const selectedFiles = Array.from(event.target.files || [])
    event.target.value = ''
    if (selectedFiles.length === 0) return
    const supportedFiles = selectedFiles.filter((file) => getChatMediaMimeType(file))
    const rejectedCount = selectedFiles.length - supportedFiles.length
    const availableSlots = Math.max(0, 10 - chatAttachments.length)
    const acceptedFiles = supportedFiles.slice(0, availableSlots)
    setChatAttachments((prev) => [
      ...prev,
      ...acceptedFiles.map((file) => ({
        file,
        uploadId: createChatUploadId(),
      })),
    ])
    if (rejectedCount > 0) setChatError('Only image and video files can be attached.')
    else if (supportedFiles.length > availableSlots) setChatError('You can attach up to 10 media files per message.')
    else setChatError('')
  }

  async function uploadChatAttachment(job) {
    setChatUploadJobs((prev) =>
      prev.map((item) => item.uploadId === job.uploadId
        ? { ...item, status: 'uploading', pct: 0, error: '' }
        : item)
    )
    try {
      const file = getChatUploadFile(job.file)
      let uploaded = job.uploaded
      if (!uploaded) {
        const result = await uploadFileToCrmDrive(
          file,
          { clientId: job.clientId || client?.id || null, clientName: job.clientName, taskTitle: job.taskTitle },
          (progress) => {
            const pct = typeof progress === 'number' ? progress : Number(progress?.pct || 0)
            setChatUploadJobs((prev) =>
              prev.map((item) => item.uploadId === job.uploadId ? { ...item, pct } : item)
            )
          }
        )
        const driveFileId = result?.driveFileId || result?.fileId || null
        const dbMediaUid = result?.dbMediaUid || null
        const dbStreamUrl = result?.dbStreamUrl || null
        const url = dbStreamUrl || result?.url || result?.driveUrl || null
        if (!driveFileId && !url) {
          throw new Error(`Drive upload did not return a file reference for ${file.name}`)
        }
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
          mimetype: getChatMediaMimeType(file),
        }
        setChatUploadJobs((prev) =>
          prev.map((item) => item.uploadId === job.uploadId ? { ...item, uploaded } : item)
        )
      }

      const res = await authFetch(
        `/api/clients/${job.clientId}/portal-messages/${job.messageId}/attachments/${encodeURIComponent(job.uploadId)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            attachment: uploaded,
          }),
        }
      )
      if (!res.ok) {
        const response = await res.json().catch(() => ({}))
        throw new Error(response.message || `Could not finish uploading ${file.name}`)
      }
      setChatUploadJobs((prev) => prev.filter((item) => item.uploadId !== job.uploadId))
      void loadPortal(true)
    } catch (error) {
      try {
        const statusRes = await authFetch(
          `/api/clients/${job.clientId}/portal-messages/${job.messageId}/attachments/${encodeURIComponent(job.uploadId)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'failed' }),
          }
        )
        if (!statusRes.ok) throw new Error('The server could not save the failed upload status')
      } catch (statusError) {
        console.error('Unable to update failed chat upload status:', statusError)
      }
      setChatUploadJobs((prev) =>
        prev.map((item) => item.uploadId === job.uploadId
          ? { ...item, status: 'failed', error: error.message || 'Upload failed' }
          : item)
      )
      void loadPortal(true)
    }
  }

  function retryChatAttachment(uploadId) {
    const job = chatUploadJobs.find((item) => item.uploadId === uploadId)
    if (job?.status === 'failed') void uploadChatAttachment(job)
  }

  async function downloadChatAttachment(attachment, key) {
    const fileName = attachment.originalName || attachment.filename || 'Chat media'
    const driveId = attachment.driveFileId || attachment.fileId || extractDriveFileId(attachment)
    const url = getChatAttachmentSource(attachment)
    if (!driveId && !url) {
      setChatError(`Download is unavailable for ${fileName}.`)
      return
    }

    setChatError('')
    setChatDownloadState({ key, pct: 0 })
    try {
      await downloadFileInChunks({
        driveId,
        url: driveId ? undefined : url,
        fileName,
        onProgress: (progress) => {
          setChatDownloadState({ key, pct: Number(progress?.pct || 0) })
        },
      })
    } catch (error) {
      setChatError(`Could not download ${fileName}: ${error.message || 'Please try again.'}`)
    } finally {
      setChatDownloadState(null)
    }
  }

  async function uploadChatAttachmentBatch(jobs) {
    for (const job of jobs) {
      await uploadChatAttachment(job)
    }
  }

  async function handleSelectChatGroup(groupId) {
    if (!client) return
    setChatError('')
    setChatSidebarTab('groups')
    setSelectedChatGroupId(String(groupId))
    try {
      const res = await authFetch(`/api/clients/${client.id}/portal-groups/${groupId}/messages`)
      const data = await res.json().catch(() => ([]))
      if (!res.ok) {
        setChatError(data?.error || data?.message || 'Failed to load group messages')
        return
      }
      const list = Array.isArray(data) ? data : Array.isArray(data?.messages) ? data.messages : []
      setGroupMessages(list)
    } catch (err) {
      setChatError(err?.message || 'Failed to load group messages')
    }
  }

  useEffect(() => {
    if (!client?.id || !selectedChatGroupId || navTab !== 'chat') return undefined
    const timer = setInterval(async () => {
      try {
        const res = await authFetch(`/api/clients/${client.id}/portal-groups/${selectedChatGroupId}/messages`)
        if (res.ok) {
          const data = await res.json()
          const list = Array.isArray(data) ? data : Array.isArray(data?.messages) ? data.messages : null
          if (list) setGroupMessages(list)
        }
      } catch {}
    }, 4000)
    return () => clearInterval(timer)
  }, [client?.id, selectedChatGroupId, navTab])

  function handleGroupFileSelect(event) {
    const selectedFiles = Array.from(event.target.files || [])
    event.target.value = ''
    if (selectedFiles.length === 0) return
    const supportedFiles = selectedFiles.filter((file) => getChatMediaMimeType(file))
    const availableSlots = Math.max(0, 10 - groupAttachments.length)
    const accepted = supportedFiles.slice(0, availableSlots)
    setGroupAttachments((prev) => [
      ...prev,
      ...accepted.map((file) => ({ file, uploadId: createChatUploadId() })),
    ])
    if (supportedFiles.length !== selectedFiles.length) {
      setChatError('Only image and video files can be attached.')
    } else if (supportedFiles.length > availableSlots) {
      setChatError('You can attach up to 10 files per message.')
    } else {
      setChatError('')
    }
  }

  async function uploadGroupChatAttachment(job) {
    setGroupUploadJobs((prev) => prev.map((item) => item.uploadId === job.uploadId
      ? { ...item, status: 'uploading', pct: 0, error: '' } : item))
    try {
      const file = getChatUploadFile(job.file)
      let uploaded = job.uploaded
      if (!uploaded) {
        const result = await uploadFileToCrmDrive(file, { clientId: job.clientId || client?.id || null, clientName: job.clientName, taskTitle: job.taskTitle }, (progress) => {
          const pct = typeof progress === 'number' ? progress : Number(progress?.pct || 0)
          setGroupUploadJobs((prev) => prev.map((item) => item.uploadId === job.uploadId ? { ...item, pct } : item))
        })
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
          mimetype: getChatMediaMimeType(file),
        }
        setGroupUploadJobs((prev) => prev.map((item) => item.uploadId === job.uploadId ? { ...item, uploaded } : item))
      }
      const response = await authFetch(
        `/api/clients/${job.clientId}/portal-groups/${job.groupId}/messages/${job.messageId}/attachments/${encodeURIComponent(job.uploadId)}`,
        { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ attachment: uploaded }) }
      )
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        throw new Error(data.message || data.error || `Could not finish uploading ${file.name}`)
      }
      setGroupUploadJobs((prev) => prev.filter((item) => item.uploadId !== job.uploadId))
      void handleSelectChatGroup(job.groupId)
    } catch (error) {
      await authFetch(
        `/api/clients/${job.clientId}/portal-groups/${job.groupId}/messages/${job.messageId}/attachments/${encodeURIComponent(job.uploadId)}`,
        { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'failed' }) }
      ).catch(() => {})
      setGroupUploadJobs((prev) => prev.map((item) => item.uploadId === job.uploadId
        ? { ...item, status: 'failed', error: error.message || 'Upload failed' } : item))
      void handleSelectChatGroup(job.groupId)
    }
  }

  async function handleSendGroupMessage(e) {
    e.preventDefault()
    if (!client || !selectedChatGroupId || (!groupChatInput.trim() && groupAttachments.length === 0)) return
    const text = groupChatInput.trim()
    const pending = [...groupAttachments]
    const activeGroup = portalGroups.find((g) => String(g.id) === String(selectedChatGroupId))
    setSendingGroup(true)
    setChatError('')
    try {
      const placeholders = pending.map(({ file, uploadId }) => ({
        uploadId,
        filename: file.name,
        originalName: file.name,
        size: file.size,
        mimetype: getChatMediaMimeType(file),
        status: 'uploading',
      }))
      const res = await authFetch(`/api/clients/${client.id}/portal-groups/${selectedChatGroupId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          attachments: placeholders,
          mentions: groupMentions,
        }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d?.message || d?.error || 'Failed to send message')
      }
      const resData = await res.json().catch(() => null)
      const createdMsg = resData?.id ? resData : resData?.message || null
      setGroupChatInput('')
      setGroupAttachments([])
      setGroupMentions([])
      setGroupMentionQuery(null)
      if (createdMsg) {
        setGroupMessages((prev) => [...prev, createdMsg])
        const jobs = pending.map(({ file, uploadId }) => ({
          file,
          uploadId,
          messageId: createdMsg.id,
          groupId: selectedChatGroupId,
          clientId: client.id,
          clientName: client.name || '',
          taskTitle: `Group - ${activeGroup?.title || 'Chat'}`,
        }))
        if (jobs.length > 0) {
          setGroupUploadJobs((prev) => [...prev, ...jobs.map((job) => ({ ...job, status: 'queued', pct: 0 }))])
          for (const job of jobs) void uploadGroupChatAttachment(job)
        }
      } else if (pending.length > 0) {
        throw new Error('The group message was sent without an upload reference; refresh before retrying.')
      }
      await handleSelectChatGroup(selectedChatGroupId)
      loadPortal(true)
    } catch (err) {
      setChatError(err.message || 'Failed to send message')
    } finally {
      setSendingGroup(false)
    }
  }

  async function handleSendMessage(e) {
    e.preventDefault()
    if (!client || !selectedChatManagerId || (!chatInput.trim() && chatAttachments.length === 0)) return
    const messageText = chatInput.trim()
    const pendingAttachments = [...chatAttachments]
    const mentions = [...chatMentions]
    setSending(true)
    setChatError('')
    try {
      const placeholders = pendingAttachments.map(({ file, uploadId }) => ({
        uploadId,
        filename: file.name,
        originalName: file.name,
        size: file.size,
        mimetype: getChatMediaMimeType(file),
        status: 'uploading',
      }))
      const res = await authFetch(`/api/clients/${client.id}/portal-messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: messageText,
          recipientUserId: Number(selectedChatManagerId),
          attachments: placeholders,
          mentions,
        }),
      })
      if (!res.ok) {
        const result = await res.json().catch(() => ({}))
        throw new Error(result.message || 'Failed to send message')
      }
      const result = await res.json()
      if (pendingAttachments.length > 0 && !result?.id) {
        throw new Error('The chat message was sent without an upload reference; refresh the chat before retrying.')
      }
      const uploadJobs = pendingAttachments.map(({ file, uploadId }) => ({
        file,
        uploadId,
        messageId: result.id,
        clientId: client.id,
        recipientUserId: Number(selectedChatManagerId),
        clientName: client.name || '',
        taskTitle: `Chat - ${activeChatDealer?.name || 'Client dealer'}`,
      }))
      setChatInput('')
      setChatAttachments([])
      setChatMentions([])
      setChatMentionQuery(null)
      if (uploadJobs.length > 0) {
        setChatUploadJobs((prev) => [...prev, ...uploadJobs.map((job) => ({ ...job, status: 'queued', pct: 0 }))])
        void uploadChatAttachmentBatch(uploadJobs)
      }
      void loadPortal(true)
    } catch (err) {
      setChatError(err.message || 'Failed to send message')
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
          { clientId: client.id || null, clientName: client.name || '', taskTitle: title || pendingFile.name },
          (pct) => {
            setTbQueue((prev) => prev.map((it) => (it.id === qid ? { ...it, pct } : it)))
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
  const chatUnreadCounts = useMemo(() => {
    const counts = {}
    messages.forEach((message) => {
      if (message.read_at || Number(message.sender_id) === Number(currentUser?.id)) return
      const dealer = dealHandlers.find((handler) => Number(handler.id) === Number(message.sender_id))
      if (!dealer) return
      const dealerId = String(dealer.id)
      counts[dealerId] = (counts[dealerId] || 0) + 1
    })
    return counts
  }, [messages, dealHandlers, currentUser?.id])

  const unreadChatCount = Object.values(chatUnreadCounts).reduce((total, count) => total + count, 0)
  const activeChatDealer = dealHandlers.find((handler) => String(handler.id) === selectedChatManagerId)
  const activeChatUploads = chatUploadJobs.filter(
    (job) => Number(job.recipientUserId) === Number(selectedChatManagerId)
  )
  const filteredChatDealers = dealHandlers.filter((handler) => {
    const search = chatSearch.trim().toLowerCase()
    return !search || `${handler.name || ''} ${(handler.client_departments || []).join(' ')} ${handler.department || ''}`
      .toLowerCase()
      .includes(search)
  })
  const selectedThreadMessages = messages.filter(
    (message) =>
      Number(message.sender_id) === Number(selectedChatManagerId) ||
      Number(message.recipient_user_id) === Number(selectedChatManagerId) ||
      (Array.isArray(message.mentions) &&
        message.mentions.some((mention) => Number(mention.id) === Number(selectedChatManagerId)))
  )
  const chatMentionCandidates = chatMentionQuery === null
    ? []
    : dealHandlers
        .filter((dealer) =>
          `${dealer.name || ''} ${(dealer.client_departments || []).join(' ')} ${dealer.department || ''}`
            .toLowerCase()
            .includes(chatMentionQuery)
        )
        .slice(0, 6)

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('ace-client-chat-unread-updated', { detail: { unreadCount: unreadChatCount } })
    )
  }, [unreadChatCount])

  const navCounters = {
    approvals: readyTasks.length,
    suggestions: pendingSuggestionsCount,
    leads: Number(leadsSummary.unmarked || 0),
    chat: unreadChatCount,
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

      <main className={navTab === 'chat' ? 'cp-main cp-main-chat' : 'cp-main'}>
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
                  className="cp-btn-raise-smart"
                  onClick={() => setNavTab('requests')}
                >
                  <Ticket size={15} />
                  <span>+ Raise a Ticket</span>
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
                      const reqMedia = buildTaskMedia(t)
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
                          {reqMedia.length > 0 && (
                            <div style={{ marginTop: 4, marginBottom: 6 }}>
                              <TaskAttachmentsBar attachments={reqMedia} compact />
                            </div>
                          )}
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

        {/* RAISE TICKETS PAGE */}
        {navTab === 'requests' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <h1 style={{ margin: 0, fontSize: 24, fontWeight: 750, letterSpacing: '-0.02em', color: '#0f172a' }}>
                    Raise Tickets
                  </h1>
                  <span style={{ fontSize: 11, fontWeight: 750, padding: '3px 10px', borderRadius: 999, background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' }}>
                    {tickets.length} TICKETS
                  </span>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
                  Submit support or work tickets directly to your brand&apos;s authorized client dealer
                </p>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => setTktStatusFilter((prev) => (prev === 'open' ? 'all' : 'open'))}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 13.5,
                    fontWeight: 700,
                    padding: '9px 16px',
                    borderRadius: 12,
                    background: '#fef3c7',
                    color: '#92400e',
                    border: tktStatusFilter === 'open' ? '2px solid #d97706' : '1px solid #fde68a',
                    boxShadow: '0 2px 8px rgba(217, 119, 6, 0.1)',
                    cursor: 'pointer',
                  }}
                >
                  <span>Open</span>
                  <strong style={{ fontSize: 16, fontWeight: 800, color: '#78350f' }}>
                    {tickets.filter((tk) => tk.status === 'open').length}
                  </strong>
                </button>
                <button
                  type="button"
                  onClick={() => setTktStatusFilter((prev) => (prev === 'in_progress' ? 'all' : 'in_progress'))}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 13.5,
                    fontWeight: 700,
                    padding: '9px 16px',
                    borderRadius: 12,
                    background: '#eff6ff',
                    color: '#1d4ed8',
                    border: tktStatusFilter === 'in_progress' ? '2px solid #2563eb' : '1px solid #bfdbfe',
                    boxShadow: '0 2px 8px rgba(37, 99, 235, 0.1)',
                    cursor: 'pointer',
                  }}
                >
                  <span>In Progress</span>
                  <strong style={{ fontSize: 16, fontWeight: 800, color: '#1e3a8a' }}>
                    {tickets.filter((tk) => tk.status === 'in_progress').length}
                  </strong>
                </button>
                <button
                  type="button"
                  onClick={() => setTktStatusFilter((prev) => (prev === 'closed' ? 'all' : 'closed'))}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 13.5,
                    fontWeight: 700,
                    padding: '9px 16px',
                    borderRadius: 12,
                    background: '#dcfce7',
                    color: '#166534',
                    border: tktStatusFilter === 'closed' ? '2px solid #16a34a' : '1px solid #bbf7d0',
                    boxShadow: '0 2px 8px rgba(22, 163, 74, 0.1)',
                    cursor: 'pointer',
                  }}
                >
                  <span>Closed</span>
                  <strong style={{ fontSize: 16, fontWeight: 800, color: '#14532d' }}>
                    {tickets.filter((tk) => ['resolved', 'closed'].includes(tk.status)).length}
                  </strong>
                </button>
              </div>
            </div>

            <div className="cp-home-grid" style={{ gridTemplateColumns: 'minmax(0, 1.35fr) minmax(380px, 1fr)', gap: 22, alignItems: 'start' }}>
              <section className="cp-card" style={{ boxShadow: '0 4px 16px rgba(15,23,42,0.03)' }}>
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
                  const stAccent = tk.status === 'in_progress' ? '#2563eb' : tk.status === 'resolved' || tk.status === 'closed' ? '#16a34a' : '#f59e0b'
                  const clientWords = String(client?.name || '').replace(/[^a-zA-Z0-9\s]/g, ' ').trim().split(/\s+/).filter(Boolean)
                  const fallbackPrefix = clientWords.length >= 2
                    ? clientWords.slice(0, 4).map((w) => w[0].toUpperCase()).join('')
                    : (clientWords[0]?.slice(0, 3).toUpperCase() || 'TKT')
                  const ticketCode = tk.ticket_number || `${fallbackPrefix}-${String(tk.id).padStart(3, '0')}`
                  const matchedDealer = dealHandlers.find((h) => Number(h.id) === Number(tk.assigned_dealer_id))
                  const dealerDept =
                    matchedDealer?.client_departments?.length > 0
                      ? matchedDealer.client_departments.join(', ')
                      : tk.assigned_dealer_department
                  return (
                    <div
                      key={tk.id}
                      className="cp-request-row"
                      style={{
                        background: '#ffffff',
                        borderLeft: `4px solid ${stAccent}`,
                        boxShadow: '0 2px 8px rgba(15,23,42,0.03)',
                      }}
                    >
                      <div className="cp-request-top">
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span style={{ fontFamily: 'monospace', fontSize: 11.5, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: '#f1f5f9', color: '#0f172a' }}>
                              #{ticketCode}
                            </span>
                            <span className="cp-request-title">{tk.title}</span>
                            <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: tk.tag === 'concern' ? '#fef2f2' : '#eff6ff', color: tk.tag === 'concern' ? '#dc2626' : '#1d4ed8', textTransform: 'uppercase' }}>
                              {tk.tag === 'concern' ? 'Concern' : 'New Work'}
                            </span>
                            <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: '#f8fafc', border: '1px solid #e2e8f0', color: '#334155' }}>
                              {tk.priority || 'P2'}
                            </span>
                          </div>
                          <div style={{ fontSize: 11.5, color: '#6b7280', marginTop: 6 }}>
                            Assigned to: <strong style={{ color: '#111827' }}>{tk.assigned_dealer_name || 'Client Dealer'}</strong>
                            {dealerDept ? ` · ${dealerDept}` : ''}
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
                        <span style={{ padding: '4px 11px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, background: stBg, color: stColor, flexShrink: 0 }}>
                          {stLabel}
                        </span>
                      </div>
                      {tk.description && (
                        <div style={{ background: '#f8fafc', border: '1px solid #f1f5f9', borderRadius: 9, padding: '9px 12px', fontSize: 12.5, lineHeight: 1.5, color: '#374151' }}>
                          {tk.description}
                        </div>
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

            <section className="cp-card" style={{ position: 'sticky', top: 20, boxShadow: '0 4px 16px rgba(15,23,42,0.04)' }}>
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
                          <div style={{ fontSize: 13, fontWeight: 700 }}>Attach Banner / File / Video</div>
                          <div style={{ fontSize: 11.5, color: '#6b7280' }}>Images, PDFs, Docs, Videos — uploads in background queue</div>
                        </div>
                      </div>
                      <label className="cp-btn-primary" style={{ padding: '8px 14px', fontSize: 12.5, cursor: 'pointer' }}>
                        <Paperclip size={14} />
                        <span>{tktPendingFile ? 'Change File' : 'Attach Banner / File'}</span>
                        <input
                          type="file"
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

                    <button type="submit" className="cp-btn-ticket-submit" disabled={tktSubmitting}>
                      <Ticket size={15} />
                      <span>{tktSubmitting ? 'Submitting Ticket...' : 'Submit Ticket'}</span>
                      <Send size={14} />
                    </button>
                  </form>

                  {(() => {
                    const activeQueue = tktQueue.filter((q) => q.status !== 'done')
                    if (activeQueue.length === 0) return null
                    return (
                      <div
                        style={{
                          background: '#f8fafc',
                          border: '1px solid #bfdbfe',
                          borderRadius: 11,
                          padding: '10px 12px',
                          marginTop: 14,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <UploadCloud size={14} color="#2563eb" />
                            <strong style={{ fontSize: 12, color: '#0f172a' }}>
                              Ticket Queue ({activeQueue.length})
                            </strong>
                          </div>
                          <span style={{ fontSize: 11, color: '#64748b' }}>
                            Auto-clears once raised
                          </span>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {activeQueue.map((q) => (
                            <div
                              key={q.id}
                              style={{
                                background: '#ffffff',
                                border: '1px solid #e2e8f0',
                                borderRadius: 9,
                                padding: '8px 10px',
                                fontSize: 12,
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                <strong style={{ color: '#0f172a' }}>{q.title}</strong>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <span
                                    style={{
                                      fontWeight: 700,
                                      fontSize: 11.5,
                                      color: q.status === 'failed' ? '#dc2626' : '#2563eb',
                                    }}
                                  >
                                    {q.status === 'uploading'
                                      ? `Uploading ${q.pct}%`
                                      : q.status === 'creating'
                                      ? 'Creating ticket...'
                                      : q.error || 'Failed'}
                                  </span>
                                  {q.status === 'failed' && (
                                    <button
                                      type="button"
                                      onClick={() => dismissTicketQueueItem(q.id)}
                                      title="Dismiss"
                                      style={{ border: 'none', background: 'transparent', color: '#94a3b8', cursor: 'pointer', padding: 2, display: 'inline-flex' }}
                                    >
                                      <X size={13} />
                                    </button>
                                  )}
                                </div>
                              </div>
                              {q.fileName && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: '#6b7280', marginTop: 3 }}>
                                  <span>{q.fileName}</span>
                                  {q.fileSize > 0 && (
                                    <span style={{ background: '#e2e8f0', color: '#334155', padding: '1px 6px', borderRadius: 999, fontSize: 10.5, fontWeight: 700 }}>
                                      {q.status === 'uploading'
                                        ? `${formatFileSize((q.fileSize * (q.pct || 0)) / 100)} / ${formatFileSize(q.fileSize)}`
                                        : formatFileSize(q.fileSize)}
                                    </span>
                                  )}
                                </div>
                              )}
                              {(q.status === 'uploading' || q.status === 'creating') && (
                                <div className="cp-deliv-track" style={{ marginTop: 5 }}>
                                  <div className="cp-deliv-fill" style={{ width: `${q.pct}%` }} />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )
                  })()}
                </>
              )}
            </section>
            </div>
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <h1 style={{ margin: 0, fontSize: 24, fontWeight: 750, letterSpacing: '-0.02em', color: '#0f172a' }}>
                    Reference &amp; Suggestion
                  </h1>
                  <span style={{ fontSize: 11, fontWeight: 750, padding: '3px 10px', borderRadius: 999, background: '#eef2ff', color: '#4338ca', border: '1px solid #c7d2fe' }}>
                    {suggestions.length} ITEMS
                  </span>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
                  Share reference reels, banners, links &amp; creative ideas with your team
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 700, padding: '5px 11px', borderRadius: 9, background: '#eff6ff', color: '#2563eb' }}>
                  My Suggestions: {suggestions.filter((s) => s.source === 'client').length}
                </span>
                <span style={{ fontSize: 12, fontWeight: 700, padding: '5px 11px', borderRadius: 9, background: '#dcfce7', color: '#15803d' }}>
                  From Team: {suggestions.filter((s) => s.source !== 'client').length}
                </span>
              </div>
            </div>

            <div className="cp-home-grid" style={{ gridTemplateColumns: 'minmax(0, 1.35fr) minmax(380px, 1fr)', gap: 22, alignItems: 'start' }}>
              <section className="cp-card" style={{ boxShadow: '0 4px 16px rgba(15,23,42,0.03)' }}>
                <div className="cp-card-head">
                  <div>
                    <h3>Submitted Suggestions &amp; References ({suggestions.length})</h3>
                    <span style={{ fontSize: 12, color: '#6b7280' }}>
                      Every reference video, banner, link &amp; idea recorded here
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

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
                  {[
                    { key: 'all', label: `All (${suggestions.length})` },
                    { key: 'client', label: `My Suggestions (${suggestions.filter((s) => s.source === 'client').length})` },
                    { key: 'agency', label: `From Ace Team (${suggestions.filter((s) => s.source !== 'client').length})` },
                  ].map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      className={`cp-nav-item ${sugFilter === f.key ? 'is-active' : ''}`}
                      style={{
                        padding: '5px 11px',
                        fontSize: 11.5,
                        border: sugFilter === f.key ? '1px solid #111827' : '1px solid #e5e7eb',
                      }}
                      onClick={() => setSugFilter(f.key)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {(() => {
                  const visibleSuggestions = suggestions.filter((s) => {
                    if (sugFilter === 'client') return s.source === 'client'
                    if (sugFilter === 'agency') return s.source !== 'client'
                    return true
                  })
                  if (visibleSuggestions.length === 0) {
                    return (
                      <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>
                        No suggestions yet. Share an idea, reference link, or file on the right.
                      </p>
                    )
                  }
                  return visibleSuggestions.map((s) => {
                    let sugMedia = []
                    if (s.attachments_json) {
                      try {
                        const parsed = typeof s.attachments_json === 'string' ? JSON.parse(s.attachments_json) : s.attachments_json
                        if (Array.isArray(parsed)) sugMedia = parsed
                      } catch {}
                    }
                    const isFromClient = s.source === 'client'
                    const accent = isFromClient ? '#4f46e5' : '#10b981'
                    return (
                      <div
                        key={s.id}
                        className="cp-request-row"
                        style={{
                          background: '#ffffff',
                          borderLeft: `4px solid ${accent}`,
                          boxShadow: '0 2px 8px rgba(15,23,42,0.03)',
                        }}
                      >
                        <div className="cp-request-top">
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <strong style={{ fontSize: 14, color: '#0f172a' }}>{s.title}</strong>
                              {s.category && (
                                <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: '#eef2ff', color: '#4338ca' }}>
                                  {s.category}
                                </span>
                              )}
                              <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: isFromClient ? '#f0fdf4' : '#eff6ff', color: isFromClient ? '#15803d' : '#1d4ed8' }}>
                                {isFromClient ? 'Your Suggestion' : `From ${s.author_name || 'Ace Team'}`}
                              </span>
                            </div>
                            {s.created_at && (
                              <div style={{ fontSize: 11.5, color: '#6b7280', marginTop: 4 }}>
                                Shared on{' '}
                                <strong>
                                  {new Date(s.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                </strong>{' '}
                                ({new Date(s.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                              </div>
                            )}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: '#f8fafc', border: '1px solid #e2e8f0', color: '#334155', textTransform: 'capitalize' }}>
                              {String(s.stage || 'new').replace('_', ' ')}
                            </span>
                          </div>
                        </div>

                        {s.description && (
                          <div style={{ background: '#f8fafc', border: '1px solid #f1f5f9', borderRadius: 9, padding: '9px 12px', fontSize: 12.5, lineHeight: 1.5, color: '#374151', marginTop: 4 }}>
                            {s.description}
                          </div>
                        )}

                        {s.reference_url && (
                          <div style={{ marginTop: 4 }}>
                            <a
                              href={s.reference_url.startsWith('http') ? s.reference_url : `https://${s.reference_url}`}
                              target="_blank"
                              rel="noreferrer"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '5px 11px',
                                borderRadius: 8,
                                background: '#eff6ff',
                                border: '1px solid #bfdbfe',
                                color: '#1d4ed8',
                                fontSize: 12,
                                fontWeight: 650,
                                textDecoration: 'none',
                              }}
                            >
                              <Link2 size={13} />
                              <span style={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {s.reference_url}
                              </span>
                              <ExternalLink size={12} />
                            </a>
                          </div>
                        )}

                        {sugMedia.length > 0 && (
                          <div style={{ marginTop: 4 }}>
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
                })()}
              </section>

              <section className="cp-card" style={{ position: 'sticky', top: 20, boxShadow: '0 4px 16px rgba(15,23,42,0.04)' }}>
                <div className="cp-card-head">
                  <div>
                    <h3>Share Suggestion / Reference Video</h3>
                    <span style={{ fontSize: 12, color: '#6b7280' }}>
                      Upload a reference reel/banner or paste a URL link for your team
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
                        <div style={{ fontSize: 13, fontWeight: 700 }}>Attach Banner / File / Video</div>
                        <div style={{ fontSize: 11.5, color: '#6b7280' }}>Images, PDFs, Docs, Videos — uploads in background queue</div>
                      </div>
                    </div>
                    <label className="cp-btn-primary" style={{ padding: '8px 14px', fontSize: 12.5, cursor: 'pointer' }}>
                      <Paperclip size={14} />
                      <span>{sugPendingFile ? 'Change File' : 'Attach Banner / File'}</span>
                      <input
                        type="file"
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
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5, color: '#374151' }}>
                      Suggestion Title *
                    </label>
                    <input
                      type="text"
                      className="cp-input"
                      value={sugTitle}
                      onChange={(e) => setSugTitle(e.target.value)}
                      placeholder="e.g. Behind-the-scenes packaging reel"
                      required
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5, color: '#374151' }}>
                        Category
                      </label>
                      <select className="cp-input" value={sugCategory} onChange={(e) => setSugCategory(e.target.value)}>
                        <option value="Reel / Video">Reel / Video</option>
                        <option value="Post / Graphic">Post / Graphic</option>
                        <option value="Website">Website</option>
                        <option value="Campaign">Campaign</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5, color: '#374151' }}>
                        Reference URL (optional)
                      </label>
                      <input
                        type="url"
                        className="cp-input"
                        value={sugRefUrl}
                        onChange={(e) => setSugRefUrl(e.target.value)}
                        placeholder="https://instagram.com/reel/..."
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5, color: '#374151' }}>
                      Idea / Notes
                    </label>
                    <textarea
                      rows={3}
                      className="cp-input"
                      value={sugDesc}
                      onChange={(e) => setSugDesc(e.target.value)}
                      placeholder="Describe your idea or what you liked in the reference video/link..."
                    />
                  </div>

                  <button type="submit" className="cp-btn-ticket-submit">
                    <Sparkles size={15} />
                    <span>Submit Suggestion</span>
                    <Send size={14} />
                  </button>
                </form>

                {(() => {
                  const activeSugQueue = sugQueue.filter((q) => q.status !== 'done')
                  if (activeSugQueue.length === 0) return null
                  return (
                    <div style={{ background: '#f8fafc', border: '1px solid #bfdbfe', borderRadius: 11, padding: '10px 12px', marginTop: 14 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <UploadCloud size={14} color="#2563eb" />
                          <strong style={{ fontSize: 12, color: '#0f172a' }}>Suggestion Queue ({activeSugQueue.length})</strong>
                        </div>
                        <span style={{ fontSize: 11, color: '#64748b' }}>Auto-clears once sent</span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {activeSugQueue.map((q) => (
                          <div key={q.id} style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 9, padding: '8px 10px', fontSize: 12 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                              <strong style={{ color: '#0f172a' }}>{q.title}</strong>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span style={{ fontWeight: 700, fontSize: 11.5, color: q.status === 'failed' ? '#dc2626' : '#2563eb' }}>
                                  {q.status === 'uploading' ? `Uploading ${q.pct}%` : q.status === 'creating' ? 'Sending...' : q.error || 'Failed'}
                                </span>
                                {q.status === 'failed' && (
                                  <button
                                    type="button"
                                    onClick={() => dismissSuggestionQueueItem(q.id)}
                                    title="Dismiss"
                                    style={{ border: 'none', background: 'transparent', color: '#94a3b8', cursor: 'pointer', padding: 2, display: 'inline-flex' }}
                                  >
                                    <X size={13} />
                                  </button>
                                )}
                              </div>
                            </div>
                            {q.fileName && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: '#6b7280', marginTop: 3 }}>
                                <span>{q.fileName}</span>
                                {q.fileSize > 0 && (
                                  <span style={{ background: '#e2e8f0', color: '#334155', padding: '1px 6px', borderRadius: 999, fontSize: 10.5, fontWeight: 700 }}>
                                    {q.status === 'uploading'
                                      ? `${formatFileSize((q.fileSize * (q.pct || 0)) / 100)} / ${formatFileSize(q.fileSize)}`
                                      : formatFileSize(q.fileSize)}
                                  </span>
                                )}
                              </div>
                            )}
                            {(q.status === 'uploading' || q.status === 'creating') && (
                              <div className="cp-deliv-track" style={{ marginTop: 5 }}><div className="cp-deliv-fill" style={{ width: `${q.pct}%` }} /></div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })()}
              </section>
            </div>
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

        {navTab === 'chat' && (
          <section className="cp-card cp-chat-workspace">
            <div className="cp-chat-workspace-head">
              <div>
                <div className="cp-chat-title-row">
                  <span className="cp-chat-title-icon"><MessageCircle size={17} /></span>
                  <h3>Client dealer chat</h3>
                  <span className="cp-chat-live-pill"><span /> Private &amp; direct</span>
                </div>
                <p>Chat directly with dealers assigned to your account.</p>
              </div>
              <button
                type="button"
                className="cp-chat-refresh"
                onClick={() => loadPortal(true)}
                disabled={refreshing}
                title="Refresh conversations"
              >
                <RefreshCw size={14} className={refreshing ? 'cp-spin' : ''} />
                <span>Refresh</span>
              </button>
            </div>

            <div className="cp-chat-layout">
              <aside className="cp-chat-contacts">
                {/* Side-by-side Tab Switcher: Dealers | Groups */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 6,
                    marginBottom: 10,
                    padding: 4,
                    borderRadius: 10,
                    background: 'var(--bg, #f1f5f9)',
                    border: '1px solid var(--border, #e2e8f0)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setChatSidebarTab('dealers')}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      padding: '7px 8px',
                      borderRadius: 8,
                      border: 'none',
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: chatSidebarTab === 'dealers' ? '#2563eb' : 'transparent',
                      color: chatSidebarTab === 'dealers' ? '#ffffff' : 'var(--muted, #64748b)',
                    }}
                  >
                    <span>Dealers</span>
                    <span
                      style={{
                        fontSize: 11,
                        padding: '1px 6px',
                        borderRadius: 999,
                        background: chatSidebarTab === 'dealers' ? 'rgba(255,255,255,0.22)' : 'rgba(148,163,184,0.2)',
                      }}
                    >
                      {dealHandlers.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChatSidebarTab('groups')
                      if (!selectedChatGroupId && portalGroups.length > 0) {
                        handleSelectChatGroup(portalGroups[0].id)
                      }
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      padding: '7px 8px',
                      borderRadius: 8,
                      border: 'none',
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: chatSidebarTab === 'groups' ? '#4f46e5' : 'transparent',
                      color: chatSidebarTab === 'groups' ? '#ffffff' : 'var(--muted, #64748b)',
                    }}
                  >
                    <span>Groups</span>
                    <span
                      style={{
                        fontSize: 11,
                        padding: '1px 6px',
                        borderRadius: 999,
                        background: chatSidebarTab === 'groups' ? 'rgba(255,255,255,0.22)' : 'rgba(148,163,184,0.2)',
                      }}
                    >
                      {portalGroups.length}
                    </span>
                  </button>
                </div>

                <label className="cp-chat-search">
                  <Search size={15} />
                  <input
                    type="search"
                    value={chatSearch}
                    onChange={(event) => setChatSearch(event.target.value)}
                    placeholder={chatSidebarTab === 'groups' ? 'Search groups' : 'Search dealers'}
                    aria-label={chatSidebarTab === 'groups' ? 'Search groups' : 'Search assigned dealers'}
                  />
                </label>

                {chatSidebarTab === 'dealers' ? (
                  filteredChatDealers.length > 0 ? (
                    <div className="cp-chat-contact-list">
                      {filteredChatDealers.map((dealer) => {
                        const dealerId = String(dealer.id)
                        const unread = chatUnreadCounts[dealerId] || 0
                        const departments = Array.isArray(dealer.client_departments) && dealer.client_departments.length > 0
                          ? dealer.client_departments.join(', ')
                          : (dealer.department || 'Client dealer')
                        const active = !selectedChatGroupId && selectedChatManagerId === dealerId
                        const initials = String(dealer.name || 'D')
                          .trim()
                          .split(/\s+/)
                          .map((part) => part[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase()
                        const lastMessage = messages
                          .filter((message) =>
                            Number(message.sender_id) === Number(dealer.id) ||
                            Number(message.recipient_user_id) === Number(dealer.id) ||
                            (Array.isArray(message.mentions) &&
                              message.mentions.some((mention) => Number(mention.id) === Number(dealer.id)))
                          )
                          .slice(-1)[0]
                        return (
                          <button
                            key={dealer.id}
                            type="button"
                            className={`cp-chat-contact ${active ? 'is-active' : ''}`}
                            onClick={() => {
                              setChatError('')
                              setSelectedChatGroupId('')
                              setSelectedChatManagerId(dealerId)
                            }}
                            aria-current={active ? 'page' : undefined}
                          >
                            <span className="cp-chat-avatar">{initials}</span>
                            <span className="cp-chat-contact-copy">
                              <span className="cp-chat-contact-name">{dealer.name}</span>
                              <span className="cp-chat-contact-dept">{departments}</span>
                              <span className="cp-chat-contact-preview">
                                {(lastMessage?.message_text && lastMessage.message_text.trim() !== 'Shared media')
                                  ? lastMessage.message_text
                                  : lastMessage?.attachments?.length
                                  ? (isChatVideo(lastMessage.attachments[0]) ? 'Video' : 'Media')
                                  : 'Start a conversation'}
                              </span>
                            </span>
                            {unread > 0 && (
                              <span className="cp-chat-unread-badge" aria-label={`${unread} unread messages`}>
                                {unread > 99 ? '99+' : unread}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  ) : (
                    <div className="cp-chat-contacts-empty">
                      <Users size={20} />
                      <p>{dealHandlers.length ? 'No dealers match your search.' : 'No client dealer is assigned yet.'}</p>
                    </div>
                  )
                ) : portalGroups.length > 0 ? (
                  <div className="cp-chat-contact-list">
                    {portalGroups
                      .filter((g) => {
                        const q = chatSearch.trim().toLowerCase()
                        if (!q) return true
                        return String(g.title || '').toLowerCase().includes(q)
                      })
                      .map((grp) => {
                        const active = String(selectedChatGroupId) === String(grp.id)
                        const initials = String(grp.title || 'G')
                          .trim()
                          .split(/\s+/)
                          .map((p) => p[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase()
                        return (
                          <button
                            key={`grp-${grp.id}`}
                            type="button"
                            className={`cp-chat-contact ${active ? 'is-active' : ''}`}
                            onClick={() => handleSelectChatGroup(grp.id)}
                            aria-current={active ? 'page' : undefined}
                          >
                            <span className="cp-chat-avatar" style={{ background: '#4f46e5', color: '#ffffff' }}>
                              {initials || 'G'}
                            </span>
                            <span className="cp-chat-contact-copy">
                              <span className="cp-chat-contact-name">{grp.title}</span>
                              <span className="cp-chat-contact-dept">
                                Group · {grp.members?.length || 0} members
                              </span>
                              <span className="cp-chat-contact-preview">
                                {grp.latestMessage || 'Open group chat'}
                              </span>
                            </span>
                          </button>
                        )
                      })}
                  </div>
                ) : (
                  <div className="cp-chat-contacts-empty">
                    <Users size={20} />
                    <p>No groups created with your account yet.</p>
                  </div>
                )}
              </aside>

              <div className="cp-chat-conversation">
                {selectedChatGroupId && portalGroups.some((g) => String(g.id) === String(selectedChatGroupId)) ? (() => {
                  const activeGroup = portalGroups.find((g) => String(g.id) === String(selectedChatGroupId))
                  const memberNames = (activeGroup?.members || []).map((m) => m.name).filter(Boolean).join(', ')
                  return (
                    <>
                      <header className="cp-chat-conversation-head">
                        <span className="cp-chat-avatar cp-chat-avatar-large" style={{ background: '#4f46e5', color: '#ffffff' }}>
                          {String(activeGroup?.title || 'G').trim().slice(0, 2).toUpperCase()}
                        </span>
                        <div>
                          <h4>{activeGroup?.title}</h4>
                          <span>{memberNames || `${activeGroup?.members?.length || 0} members`}</span>
                        </div>
                        <span className="cp-chat-authorized"><span /> Group</span>
                      </header>

                      <div className="cp-chat-thread" aria-live="polite">
                        {groupMessages.length === 0 ? (
                          <div className="cp-chat-empty-thread">
                            <span><Users size={23} /></span>
                            <strong>Group conversation</strong>
                            <p>Send a message to {activeGroup?.title}. Everyone in this group will see it.</p>
                          </div>
                        ) : (
                          groupMessages.map((gm) => {
                            const isMine = Number(gm.sender_id) === Number(currentUser?.id)
                            const media = Array.isArray(gm.attachments) ? gm.attachments : []
                            const hasVideo = media.some(isChatVideo)
                            const ts = gm.created_at
                              ? new Date(gm.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
                              : ''
                            return (
                              <div key={gm.id} className={`cp-chat-message-row ${isMine ? 'is-mine' : 'is-theirs'}`}>
                                <div className={`cp-chat-message ${isMine ? 'is-mine' : 'is-theirs'}${hasVideo ? ' has-video' : ''}${media.length > 0 && isChatMediaPlaceholder(gm.text) ? ' media-only' : ''}`}>
                                  {!isMine && <span className="cp-chat-message-author">{gm.sender_name || 'Member'}</span>}
                                  {gm.text && !(media.length > 0 && isChatMediaPlaceholder(gm.text)) && (
                                    <p>{renderChatText(gm.text, isMine)}</p>
                                  )}
                                  {media.length > 0 && (
                                    <div className="cp-chat-media-grid">
                                      {media.map((attachment, mediaIndex) => {
                                        const src = getChatAttachmentSource(attachment)
                                        const name = attachment.originalName || attachment.filename || 'Group file'
                                        const sizeLabel = formatFileSize(attachment.size || attachment.fileSize || attachment.file_size_bytes)
                                        if (attachment.status === 'uploading' || attachment.status === 'failed') {
                                          return <div className="cp-chat-pending-media" key={`${gm.id}-${mediaIndex}`}>
                                            <span>{name}</span>
                                            <small>{attachment.status === 'uploading' ? 'File is being sent…' : 'Could not send file'}</small>
                                          </div>
                                        }
                                        if (!src) return null
                                        return (
                                          <div className="cp-chat-media-item" key={`${gm.id}-${mediaIndex}`}>
                                            {isChatVideo(attachment) ? (
                                              <ChatVideoPlayer attachment={attachment} src={src} name={name} />
                                            ) : isChatImage(attachment) ? (
                                              <img src={src} alt={name} loading="lazy" />
                                            ) : (
                                              <a href={src} target="_blank" rel="noreferrer">{name}</a>
                                            )}
                                            <div className="cp-chat-media-actions">
                                              <span>{name}{sizeLabel ? ` · ${sizeLabel}` : ''}</span>
                                              <button
                                                type="button"
                                                onClick={() => downloadChatAttachment(attachment, `grp-${gm.id}-${mediaIndex}`)}
                                                disabled={Boolean(chatDownloadState)}
                                                aria-label={`Download ${name}`}
                                              >
                                                <Download size={13} />
                                                {chatDownloadState?.key === `grp-${gm.id}-${mediaIndex}`
                                                  ? `${chatDownloadState.pct}%`
                                                  : 'Download'}
                                              </button>
                                            </div>
                                          </div>
                                        )
                                      })}
                                    </div>
                                  )}
                                  {ts && <time>{ts}</time>}
                                </div>
                              </div>
                            )
                          })
                        )}
                      </div>

                      <form className="cp-chat-composer" onSubmit={handleSendGroupMessage}>
                        {chatError && <p className="cp-chat-error" role="alert">{chatError}</p>}
                        {groupAttachments.length > 0 && (
                          <div className="cp-chat-staged-media">
                            {groupAttachments.map((item, index) => (
                              <div key={`${item.file.name}-${index}`} className="cp-chat-staged-file">
                                {String(item.file.type || '').startsWith('video/') ? <Film size={15} /> : <ImageIcon size={15} />}
                                <span title={item.file.name}>{item.file.name}</span>
                                <small>{formatFileSize(item.file.size)}</small>
                                <button
                                  type="button"
                                  onClick={() => setGroupAttachments((prev) => prev.filter((_, i) => i !== index))}
                                  disabled={sendingGroup}
                                  aria-label={`Remove ${item.file.name}`}
                                >
                                  <X size={13} />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                        {groupUploadJobs.length > 0 && (
                          <div className="cp-chat-background-uploads" role="status">
                            {groupUploadJobs.map((job) => (
                              <div key={job.uploadId}>
                                <span>{job.status === 'failed' ? `Upload failed: ${job.file.name}` : `Uploading ${job.file.name}`}</span>
                                <strong>{job.status === 'failed'
                                  ? <button type="button" onClick={() => void uploadGroupChatAttachment(job)}>Retry</button>
                                  : job.status === 'queued' ? 'Queued' : `${job.pct}%`}</strong>
                                <i><b style={{ width: `${job.pct || 0}%` }} /></i>
                              </div>
                            ))}
                          </div>
                        )}
                        {(() => {
                          if (groupMentionQuery === null) return null
                          const groupMembersOnly = (activeGroup?.members || []).filter(
                            (m) =>
                              Number(m.id) !== Number(currentUser?.id) &&
                              `${m.name || ''} ${m.role || ''}`.toLowerCase().includes(groupMentionQuery)
                          )
                          if (groupMembersOnly.length === 0) return null
                          return (
                            <div className="cp-chat-mention-popover">
                              {groupMembersOnly.slice(0, 10).map((member) => (
                                <button
                                  key={member.id}
                                  type="button"
                                  onClick={() => insertGroupMention(member)}
                                >
                                  <AtSign size={13} />
                                  <span>{member.name}</span>
                                  <small>{String(member.role || '').toLowerCase() === 'client' ? 'Client' : 'Group Member'}</small>
                                </button>
                              ))}
                            </div>
                          )
                        })()}
                        <input
                          ref={groupFileInputRef}
                          type="file"
                          accept="image/*,video/*"
                          multiple
                          hidden
                          onChange={handleGroupFileSelect}
                        />
                        <div className="cp-chat-composer-row">
                          <button
                            type="button"
                            className="cp-chat-tool-button"
                            onClick={() => groupFileInputRef.current?.click()}
                            disabled={sendingGroup || groupAttachments.length >= 10}
                            title="Attach videos, images, or files"
                            aria-label="Attach videos, images, or files"
                          >
                            <Paperclip size={17} />
                          </button>
                          <textarea
                            rows={2}
                            value={groupChatInput}
                            onChange={handleGroupChatInputChange}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault()
                                if (groupMentionQuery !== null) {
                                  const firstMatch = (activeGroup?.members || []).find(
                                    (m) =>
                                      Number(m.id) !== Number(currentUser?.id) &&
                                      `${m.name || ''} ${m.role || ''}`.toLowerCase().includes(groupMentionQuery)
                                  )
                                  if (firstMatch) {
                                    insertGroupMention(firstMatch)
                                    return
                                  }
                                }
                                handleSendGroupMessage(e)
                              } else if (e.key === 'Escape' && groupMentionQuery !== null) {
                                setGroupMentionQuery(null)
                              }
                            }}
                            placeholder={`Message ${activeGroup?.title || 'group'}... (Type @ to mention group members)`}
                            aria-label={`Message ${activeGroup?.title}`}
                            maxLength={5000}
                            disabled={sendingGroup}
                          />
                          <button type="submit" disabled={sendingGroup || (!groupChatInput.trim() && groupAttachments.length === 0)}>
                            <Send size={15} />
                            <span>{sendingGroup ? 'Sending' : 'Send'}</span>
                          </button>
                        </div>
                      </form>
                    </>
                  )
                })() : activeChatDealer ? (
                  <>
                    <header className="cp-chat-conversation-head">
                      <span className="cp-chat-avatar cp-chat-avatar-large">
                        {String(activeChatDealer.name || 'D')
                          .trim()
                          .split(/\s+/)
                          .map((part) => part[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase()}
                      </span>
                      <div>
                        <h4>{activeChatDealer.name}</h4>
                        <span>
                          {Array.isArray(activeChatDealer.client_departments) && activeChatDealer.client_departments.length > 0
                            ? activeChatDealer.client_departments.join(', ')
                            : (activeChatDealer.department || 'Assigned client dealer')}
                        </span>
                      </div>
                      <span className="cp-chat-authorized"><span /> Assigned dealer</span>
                    </header>

                    <div className="cp-chat-thread" aria-live="polite">
                      {selectedThreadMessages.length === 0 ? (
                        <div className="cp-chat-empty-thread">
                          <span><MessageCircle size={23} /></span>
                          <strong>Your conversation starts here</strong>
                          <p>Send a message to {activeChatDealer.name}. Only your assigned client dealers are available here.</p>
                        </div>
                      ) : (
                        selectedThreadMessages.map((message) => {
                          const isMine = Number(message.sender_id) === Number(currentUser?.id)
                          const media = Array.isArray(message.attachments) ? message.attachments : []
                          const hasVideo = media.some(isChatVideo)
                          const timestamp = message.created_at
                            ? new Date(message.created_at).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: 'numeric',
                                minute: '2-digit',
                              })
                            : ''
                          return (
                            <div
                              key={message.id}
                              className={`cp-chat-message-row ${isMine ? 'is-mine' : 'is-theirs'}`}
                            >
                              <div className={`cp-chat-message ${isMine ? 'is-mine' : 'is-theirs'}${hasVideo ? ' has-video' : ''}${media.length > 0 && isChatMediaPlaceholder(message.message_text) ? ' media-only' : ''}`}>
                                {!isMine && <span className="cp-chat-message-author">{message.sender_name || activeChatDealer.name}</span>}
                                {message.message_text && !(media.length > 0 && isChatMediaPlaceholder(message.message_text)) && (
                                  <p>{renderChatText(message.message_text, isMine)}</p>
                                )}
                                {media.length > 0 && (
                                  <div className="cp-chat-media-grid">
                                    {media.map((attachment, mediaIndex) => {
                                      const src = getChatAttachmentSource(attachment)
                                      const name = attachment.originalName || attachment.filename || 'Chat media'
                                      const sizeLabel = formatFileSize(attachment.size || attachment.fileSize || attachment.file_size_bytes)
                                      if (attachment.status === 'uploading' || attachment.status === 'failed') {
                                        const job = chatUploadJobs.find((item) => item.uploadId === attachment.uploadId)
                                        const progressText = attachment.status === 'failed'
                                          ? 'Could not send file'
                                          : isMine && job?.status === 'uploading'
                                          ? `Sending ${job.pct}%`
                                          : isMine
                                          ? 'Sending file…'
                                          : 'File is being sent…'
                                        return (
                                          <div className="cp-chat-pending-media" key={`${message.id}-${mediaIndex}`}>
                                            {isChatVideo(attachment) ? <Film size={16} /> : <ImageIcon size={16} />}
                                            <div>
                                              <strong>{name}</strong>
                                              {sizeLabel && <small>{sizeLabel}</small>}
                                              <span>{progressText}</span>
                                              {isMine && attachment.status === 'uploading' && job?.status === 'uploading' && (
                                                <i className="cp-chat-send-progress" aria-label={`Sending ${job.pct}%`}>
                                                  <b style={{ width: `${job.pct}%` }} />
                                                </i>
                                              )}
                                            </div>
                                            {isMine && attachment.status === 'failed' && job && (
                                              <button type="button" onClick={() => retryChatAttachment(job.uploadId)}>
                                                Retry
                                              </button>
                                            )}
                                          </div>
                                        )
                                      }
                                      if (!src) return null
                                      return (
                                        <div className="cp-chat-media-item" key={`${message.id}-${mediaIndex}`}>
                                          {isChatVideo(attachment) ? (
                                            <ChatVideoPlayer attachment={attachment} src={src} name={name} />
                                          ) : isChatImage(attachment) ? (
                                            <img src={src} alt={name} loading="lazy" />
                                          ) : (
                                            <a href={src} target="_blank" rel="noreferrer">{name}</a>
                                          )}
                                          <div className="cp-chat-media-actions">
                                            <span>{name}{sizeLabel ? ` · ${sizeLabel}` : ''}</span>
                                            <button
                                              type="button"
                                              onClick={() => downloadChatAttachment(attachment, `${message.id}-${mediaIndex}`)}
                                              disabled={Boolean(chatDownloadState)}
                                              aria-label={`Download ${name}`}
                                            >
                                              <Download size={13} />
                                              {chatDownloadState?.key === `${message.id}-${mediaIndex}`
                                                ? `${chatDownloadState.pct}%`
                                                : 'Download'}
                                            </button>
                                          </div>
                                        </div>
                                      )
                                    })}
                                  </div>
                                )}
                                {timestamp && <time>{timestamp}</time>}
                              </div>
                            </div>
                          )
                        })
                      )}
                      <div ref={chatMessagesEndRef} />
                    </div>

                    <form className="cp-chat-composer" onSubmit={handleSendMessage}>
                      {chatError && <p className="cp-chat-error" role="alert">{chatError}</p>}
                      {chatMentionCandidates.length > 0 && (
                        <div className="cp-chat-mention-popover">
                          {chatMentionCandidates.map((dealer) => (
                            <button
                              key={dealer.id}
                              type="button"
                              onClick={() => insertChatMention(dealer)}
                            >
                              <AtSign size={13} />
                              <span>{dealer.name}</span>
                              <small>{dealer.department || dealer.client_departments?.join(', ') || 'Client dealer'}</small>
                            </button>
                          ))}
                        </div>
                      )}
                      {chatMentions.length > 0 && (
                        <div className="cp-chat-mention-chips">
                          {chatMentions.map((mention) => (
                            <span key={mention.id}>
                              <AtSign size={11} /> {mention.name}
                              <button
                                type="button"
                                onClick={() => setChatMentions((prev) => prev.filter((item) => item.id !== mention.id))}
                                aria-label={`Remove mention for ${mention.name}`}
                              >
                                <X size={12} />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                      {chatAttachments.length > 0 && (
                        <div className="cp-chat-staged-media">
                          {chatAttachments.map((item, index) => (
                            <div key={`${item.file.name}-${index}`} className="cp-chat-staged-file">
                              {getChatMediaMimeType(item.file).startsWith('video/') ? <Film size={15} /> : <ImageIcon size={15} />}
                              <span title={item.file.name}>{item.file.name}</span>
                              <small>{formatFileSize(item.file.size)}</small>
                              <button
                                type="button"
                                onClick={() => setChatAttachments((prev) => prev.filter((_, itemIndex) => itemIndex !== index))}
                                disabled={sending}
                                aria-label={`Remove ${item.file.name}`}
                              >
                                <X size={13} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                      {activeChatUploads.length > 0 && (
                        <div className="cp-chat-background-uploads" role="status">
                          {activeChatUploads.map((job) => (
                            <div key={job.uploadId} className={job.status === 'failed' ? 'is-failed' : ''}>
                              <span>
                                {job.status === 'failed'
                                  ? `Could not send: ${job.file.name}`
                                  : job.status === 'queued'
                                  ? `Waiting to send: ${job.file.name}`
                                  : `Sending ${job.file.name}`}
                              </span>
                              {job.status === 'failed' ? (
                                <button type="button" onClick={() => retryChatAttachment(job.uploadId)}>Retry</button>
                              ) : (
                                <strong>{job.status === 'queued' ? 'Queued' : `${job.pct}%`}</strong>
                              )}
                              {job.status === 'uploading' && (
                                <i><b style={{ width: `${job.pct}%` }} /></i>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      <input
                        ref={chatFileInputRef}
                        type="file"
                        accept="image/*,video/*"
                        multiple
                        hidden
                        onChange={handleChatFileSelect}
                      />
                      <div className="cp-chat-composer-row">
                        <button
                          type="button"
                          className="cp-chat-tool-button"
                          onClick={() => chatFileInputRef.current?.click()}
                          disabled={sending || chatAttachments.length >= 10}
                          title="Attach images or videos"
                          aria-label="Attach images or videos"
                        >
                          <Paperclip size={17} />
                        </button>
                        <textarea
                          rows={2}
                          value={chatInput}
                          onChange={handleChatInputChange}
                          onKeyDown={(event) => {
                            if (event.key !== 'Enter' || event.shiftKey) return
                            event.preventDefault()
                            if (chatMentionQuery !== null && chatMentionCandidates.length > 0) {
                              insertChatMention(chatMentionCandidates[0])
                            } else {
                              handleSendMessage(event)
                            }
                          }}
                          aria-label={`Message ${activeChatDealer.name}`}
                          maxLength={5000}
                          disabled={sending}
                        />
                        <button
                          type="submit"
                          disabled={sending || (!chatInput.trim() && chatAttachments.length === 0)}
                        >
                          <Send size={15} />
                          <span>{sending ? 'Sending' : 'Send'}</span>
                        </button>
                      </div>
                      <span className="cp-chat-composer-note">
                        Images and videos upload securely to CRM Drive. Shift + Enter for a new line.
                      </span>
                    </form>
                  </>
                ) : (
                  <div className="cp-chat-no-dealer">
                    <span><MessageCircle size={26} /></span>
                    <strong>No dealer chat available</strong>
                    <p>Your account team will appear here once a client dealer is assigned.</p>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {navTab === 'reports' && (() => {
          const year = reportMonth.getFullYear()
          const monthIdx = reportMonth.getMonth()
          const reportMonthLabel = reportMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' })
          const firstDayOfWeek = new Date(year, monthIdx, 1).getDay()
          const daysInMonth = new Date(year, monthIdx + 1, 0).getDate()
          const todayObj = new Date()
          const todayKey = `${todayObj.getFullYear()}-${String(todayObj.getMonth() + 1).padStart(2, '0')}-${String(todayObj.getDate()).padStart(2, '0')}`

          const toDateKey = (val) => {
            if (!val) return null
            const d = new Date(val)
            if (Number.isNaN(d.getTime())) return null
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
          }

          const calendarMap = {}
          const pushItem = (dateKey, item) => {
            if (!dateKey) return
            if (!calendarMap[dateKey]) calendarMap[dateKey] = []
            calendarMap[dateKey].push(item)
          }

          tasks.forEach((t) => {
            const dk = toDateKey(t.due_date || t.scheduled_date || t.created_at)
            const step = getTaskStepIndex(t)
            const st = getTaskClientStatus(t)
            const mgr = getClientFacingManager(t)
            pushItem(dk, {
              uid: `task-${t.id}`,
              kind: 'task',
              id: t.id,
              title: t.title,
              statusLabel: st.label,
              tone: step === 4 ? 'done' : step === 3 ? 'review' : 'progress',
              assignee: mgr.name || t.assignee_name || '',
              dept: t.department_name || '',
              raw: t,
            })
          })

          tickets.forEach((tk) => {
            const dk = toDateKey(tk.created_at)
            const isDone = tk.status === 'resolved' || tk.status === 'closed'
            pushItem(dk, {
              uid: `tkt-${tk.id}`,
              kind: 'ticket',
              id: tk.id,
              title: tk.ticket_number ? `#${tk.ticket_number} · ${tk.title}` : tk.title,
              statusLabel: isDone ? 'Closed' : tk.status === 'in_progress' ? 'In Progress' : 'Open Ticket',
              tone: isDone ? 'done' : 'ticket',
              assignee: tk.assigned_dealer_name || '',
              dept: tk.tag === 'concern' ? 'Concern' : 'Ticket',
              raw: tk,
            })
          })

          const completedCount = tasks.filter((t) => getTaskStepIndex(t) === 4).length
          const activeCount = tasks.filter((t) => {
            const s = getTaskStepIndex(t)
            return s === 2 || s === 3
          }).length

          const cells = []
          for (let i = 0; i < firstDayOfWeek; i += 1) cells.push(null)
          for (let day = 1; day <= daysInMonth; day += 1) {
            const dk = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
            cells.push({ day, dateKey: dk, items: calendarMap[dk] || [] })
          }

          const selectedItems = calendarMap[selectedReportDate] || []
          const selectedDateLabel = selectedReportDate
            ? new Date(`${selectedReportDate}T00:00:00`).toLocaleDateString('en-IN', {
                weekday: 'short',
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })
            : 'Select a date'

          return (
            <div className="cp-report-page">
              <div className="cp-report-head">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <h1 style={{ margin: 0, fontSize: 24, fontWeight: 750, letterSpacing: '-0.02em' }}>
                      Reports &amp; Work Calendar
                    </h1>
                    <span className="cp-report-badge">{monthLabel}</span>
                  </div>
                  <p className="cp-greeting-sub" style={{ margin: '4px 0 0' }}>
                    Track monthly deliverables, lead conversions, and day-by-day scheduled work
                  </p>
                </div>
                <button
                  type="button"
                  className="cp-btn-outline"
                  disabled={refreshing}
                  onClick={() => loadPortal(true)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <RefreshCw size={13} className={refreshing ? 'spin-icon' : ''} />
                  <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
                </button>
              </div>

              {/* 4 KPI Summary Cards */}
              <div className="cp-report-kpis">
                <div className="cp-card cp-report-kpi">
                  <div className="cp-report-kpi-top">
                    <span>Deliverables Completion</span>
                    <BarChart3 size={16} className="cp-kpi-ico is-blue" />
                  </div>
                  <strong>{overallDelivPct}%</strong>
                  <small>{deliverableCards.reduce((s, c) => s + c.completed, 0)} of {deliverableCards.reduce((s, c) => s + c.target, 0)} deliverables done</small>
                </div>
                <div className="cp-card cp-report-kpi">
                  <div className="cp-report-kpi-top">
                    <span>Completed Work</span>
                    <CheckCircle2 size={16} className="cp-kpi-ico is-green" />
                  </div>
                  <strong>{completedCount}</strong>
                  <small>Out of {tasks.length} total tasks</small>
                </div>
                <div className="cp-card cp-report-kpi">
                  <div className="cp-report-kpi-top">
                    <span>Active / In Review</span>
                    <Clock size={16} className="cp-kpi-ico is-amber" />
                  </div>
                  <strong>{activeCount}</strong>
                  <small>{readyTasks.length} awaiting your approval</small>
                </div>
                <div className="cp-card cp-report-kpi">
                  <div className="cp-report-kpi-top">
                    <span>Leads Tracked</span>
                    <Users size={16} className="cp-kpi-ico is-indigo" />
                  </div>
                  <strong>{leadsSummary.total}</strong>
                  <small>Good {leadsSummary.good} · Converted {leadsSummary.converted}</small>
                </div>
              </div>

              <div className="cp-report-grid">
                {/* Left: Interactive Work Calendar */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                  <section className="cp-card">
                    <div className="cp-card-head" style={{ flexWrap: 'wrap', gap: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <CalendarDays size={18} color="#3b82f6" />
                        <h3 style={{ margin: 0 }}>{reportMonthLabel}</h3>
                      </div>
                      <div className="cp-cal-controls">
                        <button
                          type="button"
                          className="cp-btn-outline cp-cal-nav-btn"
                          onClick={() => setReportMonth(new Date(year, monthIdx - 1, 1))}
                          aria-label="Previous month"
                        >
                          <ChevronLeft size={15} />
                        </button>
                        <button
                          type="button"
                          className="cp-btn-outline"
                          style={{ padding: '5px 11px', fontSize: 12 }}
                          onClick={() => {
                            const now = new Date()
                            setReportMonth(new Date(now.getFullYear(), now.getMonth(), 1))
                            setSelectedReportDate(todayKey)
                          }}
                        >
                          Today
                        </button>
                        <button
                          type="button"
                          className="cp-btn-outline cp-cal-nav-btn"
                          onClick={() => setReportMonth(new Date(year, monthIdx + 1, 1))}
                          aria-label="Next month"
                        >
                          <ChevronRight size={15} />
                        </button>
                      </div>
                    </div>

                    <div className="cp-cal-legend">
                      <span><i className="dot is-done" /> Completed</span>
                      <span><i className="dot is-review" /> Review / Approval</span>
                      <span><i className="dot is-progress" /> In Progress / Task</span>
                      <span><i className="dot is-ticket" /> Ticket</span>
                    </div>

                    <div className="cp-cal-weekdays">
                      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                        <div key={d}>{d}</div>
                      ))}
                    </div>

                    <div className="cp-cal-grid">
                      {cells.map((cell, idx) => {
                        if (!cell) return <div key={`empty-${idx}`} className="cp-cal-cell is-empty" />
                        const isToday = cell.dateKey === todayKey
                        const isSelected = cell.dateKey === selectedReportDate
                        return (
                          <button
                            key={cell.dateKey}
                            type="button"
                            onClick={() => setSelectedReportDate(cell.dateKey)}
                            className={`cp-cal-cell ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}`}
                          >
                            <div className="cp-cal-day-row">
                              <span className="cp-cal-day-num">{cell.day}</span>
                              {cell.items.length > 0 && (
                                <span className="cp-cal-count">{cell.items.length}</span>
                              )}
                            </div>
                            <div className="cp-cal-pills">
                              {cell.items.slice(0, 2).map((it) => (
                                <span key={it.uid} className={`cp-cal-pill is-${it.tone}`} title={it.title}>
                                  {it.title}
                                </span>
                              ))}
                              {cell.items.length > 2 && (
                                <span className="cp-cal-more">+{cell.items.length - 2} more</span>
                              )}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </section>

                  {/* Selected Date Work Details */}
                  <section className="cp-card">
                    <div className="cp-card-head">
                      <div>
                        <h3>Work on {selectedDateLabel}</h3>
                        <span className="cp-greeting-sub" style={{ fontSize: 12 }}>
                          {selectedItems.length} {selectedItems.length === 1 ? 'item' : 'items'} scheduled or logged on this date
                        </span>
                      </div>
                    </div>
                    {selectedItems.length === 0 ? (
                      <p className="cp-greeting-sub" style={{ margin: 0, fontSize: 13 }}>
                        No tasks or tickets recorded on this date. Click any highlighted date on the calendar to inspect its work.
                      </p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {selectedItems.map((it) => (
                          <div key={it.uid} className="cp-request-row" style={{ marginBottom: 0 }}>
                            <div className="cp-request-top">
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <span className={`cp-cal-status-dot is-${it.tone}`} />
                                <span className="cp-request-title">{it.title}</span>
                                {it.dept && (
                                  <span className="cp-report-dept-pill">{it.dept}</span>
                                )}
                              </div>
                              <span className={`cp-cal-status-pill is-${it.tone}`}>{it.statusLabel}</span>
                            </div>
                            {it.assignee && (
                              <div className="cp-greeting-sub" style={{ fontSize: 12 }}>
                                Assigned to <strong>{it.assignee}</strong>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>

                {/* Right: Deliverables & Leads Breakdown */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                  <section className="cp-card">
                    <div className="cp-card-head">
                      <div>
                        <h3>{monthLabel} Deliverables</h3>
                        <span className="cp-greeting-sub" style={{ fontSize: 12 }}>Category-wise completion</span>
                      </div>
                      <strong style={{ fontSize: 18, color: '#3b82f6' }}>{overallDelivPct}%</strong>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      {deliverableCards.map((c) => (
                        <div key={c.key} className="cp-report-bar-item">
                          <div className="cp-report-bar-top">
                            <span>{c.label}</span>
                            <strong>{c.completed} / {c.target} ({c.pct}%)</strong>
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
                  </section>

                  <section className="cp-card">
                    <div className="cp-card-head">
                      <div>
                        <h3>Leads Summary</h3>
                        <span className="cp-greeting-sub" style={{ fontSize: 12 }}>Quality &amp; conversion breakdown</span>
                      </div>
                      <strong style={{ fontSize: 18 }}>{leadsSummary.total}</strong>
                    </div>
                    <div className="cp-report-leads-list">
                      {[
                        { label: 'Good Leads', value: leadsSummary.good, color: '#10b981' },
                        { label: 'Converted', value: leadsSummary.converted, color: '#3b82f6' },
                        { label: 'Not Picked', value: leadsSummary.not_picked, color: '#f59e0b' },
                        { label: 'Bad Leads', value: leadsSummary.bad, color: '#ef4444' },
                      ].map((row) => {
                        const pct = leadsSummary.total > 0 ? Math.round((row.value / leadsSummary.total) * 100) : 0
                        return (
                          <div key={row.label} className="cp-report-bar-item">
                            <div className="cp-report-bar-top">
                              <span>{row.label}</span>
                              <strong>{row.value} ({pct}%)</strong>
                            </div>
                            <div className="cp-deliv-track">
                              <div
                                className="cp-deliv-fill"
                                style={{ width: `${pct}%`, background: row.color }}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </section>
                </div>
              </div>
            </div>
          )
        })()}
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
