import React, { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ClipboardList,
  CheckCircle2,
  Clock,
  Sparkles,
  RefreshCw,
  Building2,
  Users,
  AlertTriangle,
  AlertCircle,
  Zap,
  Plus,
  Search,
  Filter,
  Share2,
  Send,
  Eye,
  Camera,
  Globe,
  Radio,
  Smartphone,
  Video,
  FileText,
  ChevronRight,
  ChevronLeft,
  Layers,
  MessageSquare,
  Compass,
  TrendingUp,
  BarChart3,
  ExternalLink,
  ShieldCheck,
  ArrowUpRight,
  ArrowRightLeft,
  Download,
  ListFilter,
  Check,
  X,
  CalendarDays,
  CheckSquare
} from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import TaskCreate from '../components/TaskCreate'
import './worklogs.css'
import '../components/dashboard.css'

// Default 100-client operational deliverables dataset (augmented dynamically by API)
const INITIAL_DELIVERABLES = [
  {
    id: 'deliv-1',
    clientId: 'c1',
    clientName: 'Ace Digital Marketing',
    handle: '@acedigital',
    tier: 'Enterprise',
    title: 'Q4 Performance Scaling Strategy - 7 Slide Carousel',
    format: 'Carousel',
    platform: 'Instagram',
    assigneeName: 'Maya Chen',
    assigneeRole: 'Visual Designer',
    scheduledTime: '10:00 AM',
    status: 'Published',
    approvalId: null
  },
  {
    id: 'deliv-2',
    clientId: 'c2',
    clientName: 'Luxe Apparel Co.',
    handle: '@luxeapparel',
    tier: 'Enterprise',
    title: 'Winter Collection Teaser Reel with Commercial Audio',
    format: 'Reel',
    platform: 'Instagram',
    assigneeName: 'David Kim',
    assigneeRole: 'Video Editor',
    scheduledTime: '11:30 AM',
    status: 'Client Review',
    approvalId: 'appr-luxe-1'
  },
  {
    id: 'deliv-3',
    clientId: 'c3',
    clientName: 'Apex Fitness Pro',
    handle: '@apexfitness',
    tier: 'Growth',
    title: 'HIIT Transformation Reel - Hook: Stop Doing This Cardio',
    format: 'Reel',
    platform: 'TikTok',
    assigneeName: 'David Kim',
    assigneeRole: 'Video Editor',
    scheduledTime: '01:00 PM',
    status: 'Scheduled',
    approvalId: null
  },
  {
    id: 'deliv-4',
    clientId: 'c4',
    clientName: 'SaaS Flow Technologies',
    handle: '@saasflow',
    tier: 'Enterprise',
    title: 'B2B Founder Case Study - How ARR Reached $1.2M in 6 Mos',
    format: 'Carousel',
    platform: 'LinkedIn',
    assigneeName: 'Sarah Jenkins',
    assigneeRole: 'Copywriter',
    scheduledTime: '02:15 PM',
    status: 'Published',
    approvalId: null
  },
  {
    id: 'deliv-5',
    clientId: 'c5',
    clientName: 'Urban Bites Kitchen',
    handle: '@urbanbites',
    tier: 'Growth',
    title: 'Weekend Brunch Secret Menu Reveal Story Series',
    format: 'Story',
    platform: 'Instagram',
    assigneeName: 'Liam Walker',
    assigneeRole: 'Designer',
    scheduledTime: '03:45 PM',
    status: 'Drafting',
    approvalId: null
  },
  {
    id: 'deliv-6',
    clientId: 'c6',
    clientName: 'Radiant Glow Skincare',
    handle: '@radiantskin',
    tier: 'Enterprise',
    title: 'Dermatologist Breakdown - Niacinamide vs Vitamin C',
    format: 'Carousel',
    platform: 'Instagram',
    assigneeName: 'Maya Chen',
    assigneeRole: 'Visual Designer',
    scheduledTime: '04:30 PM',
    status: 'Scheduled',
    approvalId: null
  },
  {
    id: 'deliv-7',
    clientId: 'c7',
    clientName: 'EcoPure Cleaners',
    handle: '@ecopure',
    tier: 'Starter',
    title: 'Zero-Waste Kitchen Hacks Infographic Post',
    format: 'Static',
    platform: 'Facebook',
    assigneeName: 'Elena Rostova',
    assigneeRole: 'Graphic Designer',
    scheduledTime: '05:00 PM',
    status: 'Published',
    approvalId: null
  },
  {
    id: 'deliv-8',
    clientId: 'c8',
    clientName: 'Zenith Tech Ventures',
    handle: '@zenithtech',
    tier: 'Enterprise',
    title: 'Meta Ad Creative - Retargeting Offer with 20% Voucher',
    format: 'Ad',
    platform: 'Meta Ads',
    assigneeName: 'Alex Rivera',
    assigneeRole: 'Media Buyer',
    scheduledTime: '05:30 PM',
    status: 'Published',
    approvalId: null
  },
  {
    id: 'deliv-9',
    clientId: 'c9',
    clientName: 'Horizon Real Estate',
    handle: '@horizonprop',
    tier: 'Growth',
    title: 'Luxury Penthouse 4K Virtual Walkthrough Video',
    format: 'Reel',
    platform: 'Instagram',
    assigneeName: 'Priya Sharma',
    assigneeRole: 'Video Editor',
    scheduledTime: '06:15 PM',
    status: 'Client Review',
    approvalId: 'appr-horizon-1'
  },
  {
    id: 'deliv-10',
    clientId: 'c10',
    clientName: 'Nova Solar Energy',
    handle: '@novasolar',
    tier: 'Growth',
    title: 'Net Metering Explainer Carousel for Homeowners',
    format: 'Carousel',
    platform: 'Facebook',
    assigneeName: 'Liam Walker',
    assigneeRole: 'Designer',
    scheduledTime: '07:00 PM',
    status: 'Needs Assignment',
    approvalId: null
  }
]

// Agency Specialist Departments
const SPECIALISTS_ROSTER = [
  {
    department: 'Visual & Carousel Design',
    icon: Layers,
    members: [
      { id: 'u-1', name: 'Maya Chen', role: 'Senior Visual Lead', tasksCount: 7, completedCount: 6, status: 'busy', capacity: 86 },
      { id: 'u-2', name: 'Liam Walker', role: 'Motion & UI Designer', tasksCount: 6, completedCount: 5, status: 'available', capacity: 83 },
      { id: 'u-3', name: 'Elena Rostova', role: 'Brand Identity Artist', tasksCount: 5, completedCount: 5, status: 'available', capacity: 100 }
    ]
  },
  {
    department: 'Copywriting & Content Strategy',
    icon: FileText,
    members: [
      { id: 'u-4', name: 'Sarah Jenkins', role: 'Direct Response Copy Lead', tasksCount: 8, completedCount: 8, status: 'available', capacity: 100 },
      { id: 'u-5', name: 'Marcus Aurel', role: 'Ad Script & Hook Writer', tasksCount: 6, completedCount: 5, status: 'busy', capacity: 83 }
    ]
  },
  {
    department: 'Short-Form Video & Reels',
    icon: Video,
    members: [
      { id: 'u-6', name: 'David Kim', role: 'Viral Reels & TikTok Editor', tasksCount: 9, completedCount: 7, status: 'full', capacity: 90 },
      { id: 'u-7', name: 'Priya Sharma', role: 'Long-to-Short Cut Specialist', tasksCount: 5, completedCount: 4, status: 'available', capacity: 80 }
    ]
  },
  {
    department: 'Paid Media & Ad Optimization',
    icon: TrendingUp,
    members: [
      { id: 'u-8', name: 'Alex Rivera', role: 'Meta Ads Performance Lead', tasksCount: 14, completedCount: 12, status: 'busy', capacity: 88 },
      { id: 'u-9', name: 'Jordan Lee', role: 'Google & YouTube Ads Specialist', tasksCount: 10, completedCount: 9, status: 'available', capacity: 90 }
    ]
  }
]

// Critical Blockers Stream
const INITIAL_BLOCKERS = [
  {
    id: 'block-1',
    type: 'danger',
    clientName: 'Luxe Apparel Co.',
    title: 'Creative Revision Requested on Reel Deliverable',
    desc: 'Client requested commercial licensed audio swap before granting approval for today 11:30 AM slot.',
    actionLabel: 'Review in Approvals',
    actionRoute: '/approvals'
  },
  {
    id: 'block-2',
    type: 'warning',
    clientName: 'Apex Fitness Pro',
    title: 'Deliverable Overdue for Client Sign-off',
    desc: 'Client approval ticket pending for over 5 hours. Automated SMS nudge queued.',
    actionLabel: 'Nudge on WhatsApp',
    actionRoute: '/messages'
  },
  {
    id: 'block-3',
    type: 'danger',
    clientName: 'SaaS Flow Technologies',
    title: 'Meta Ad Account Daily Budget Limit Warning',
    desc: 'Ad set spend reached $480 of $500 daily threshold. High ROAS (4.2x) requires budget expansion.',
    actionLabel: 'Adjust in Analytics',
    actionRoute: '/analytics'
  },
  {
    id: 'block-4',
    type: 'warning',
    clientName: 'Nova Solar Energy',
    title: 'Evening Slot Carousel Unassigned',
    desc: '07:00 PM Net Metering carousel needs immediate designer assignment.',
    actionLabel: 'Assign Designer',
    isAssignTrigger: true
  }
]

export default function WorkLogs({ collapsed }) {
  const navigate = useNavigate()
  const user = auth.getUser()

  // State Management
  const [activeTab, setActiveTab] = useState('matrix') // 'matrix' | 'workload' | 'tasks' | 'blockers' | 'standup'
  const currentUser = auth.getUser()
  const currentRoles = (currentUser?.roles || (currentUser?.role ? [currentUser.role] : [])).map(r => String(r).toLowerCase())
  const isAdminOrSuperAdmin = currentRoles.some(r => ['superadmin', 'admin', 'founder', 'operations'].includes(r))

  const [deliverables, setDeliverables] = useState(() => (isAdminOrSuperAdmin ? INITIAL_DELIVERABLES : []))
  const [blockers, setBlockers] = useState(INITIAL_BLOCKERS)
  const [tasksList, setTasksList] = useState([])
  const [clients, setClients] = useState([])
  const [teamUsers, setTeamUsers] = useState([])
  const [workAllocation, setWorkAllocation] = useState(null)
  const [workloadTeamFilter, setWorkloadTeamFilter] = useState('all') // 'all' | 'video' | 'graphic' | 'other'
  const [taskTeamFilter, setTaskTeamFilter] = useState('all') // 'all' | 'video' | 'graphic'
  const [matrixTeamFilter, setMatrixTeamFilter] = useState('all') // 'all' | 'video' | 'graphic'
  const [searchQuery, setSearchQuery] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [filterFormat, setFilterFormat] = useState('all')
  const [filterPlatform, setFilterPlatform] = useState('all')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // Task Creation Modal State
  const [showTaskCreateModal, setShowTaskCreateModal] = useState(false)
  const [taskCreateConfig, setTaskCreateConfig] = useState({ initialAssigneeId: '', initialTeam: 'all' })

  // Task Reallocation Modal State
  const [reassignModal, setReassignModal] = useState({
    show: false,
    task: null,
    currentAssignee: null,
    newAssigneeId: '',
    reason: '',
    submitting: false
  })

  const specialistOptions = useMemo(() => {
    return (teamUsers || [])
      .map(u => {
        const rawRoles = Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role || 'user']
        const roles = rawRoles.map(r => String(r || '').toLowerCase().trim().replace(/\s+/g, '_').replace(/-/g, '_'))
        const isDeptHead = roles.includes('department_head') || roles.includes('departmenthead') || roles.includes('dept_manager')
        const isEmployee = roles.includes('employee') || roles.includes('user')
        if (!isDeptHead && !isEmployee) return null
        if (roles.includes('client')) return null
        return {
          id: u._id || u.id,
          name: u.fullName || u.full_name || u.username || u.name || u.email || 'Team Member',
          department: u.department || u.designation || '',
          roleLabel: isDeptHead ? 'Dept Head' : 'Employee'
        }
      })
      .filter(Boolean)
  }, [teamUsers])

  // Dispatch Modal State
  const [showDispatchModal, setShowDispatchModal] = useState(false)
  const [dispatchAttachments, setDispatchAttachments] = useState([])
  const [dispatchDriveUrl, setDispatchDriveUrl] = useState('')
  const [uploadingFiles, setUploadingFiles] = useState(false)
  const [dispatchForm, setDispatchForm] = useState({
    clientId: '',
    clientName: '',
    title: '',
    format: 'Carousel',
    platform: 'Instagram',
    assigneeId: '',
    assigneeName: '',
    scheduledTime: '02:00 PM',
    priority: 'High',
    notes: ''
  })

  // Task Completion Remarks
  const [completionRemarks, setCompletionRemarks] = useState({})
  const [submittingTasks, setSubmittingTasks] = useState({})

  // Load Real Data from Backend API (auto-syncs every 15s for live status)
  useEffect(() => {
    loadOperationsData()
    const timer = setInterval(() => loadOperationsData(true), 15000)
    return () => clearInterval(timer)
  }, [])

  async function loadOperationsData(silent = false) {
    if (!silent) setLoading(true)
    try {
      const [tasksRes, clientsRes, usersRes, allocRes] = await Promise.allSettled([
        authFetch('/api/tasks'),
        authFetch('/api/clients'),
        authFetch('/api/users'),
        authFetch('/api/tasks/work-allocation')
      ])

      let loadedClients = []
      let loadedTasks = []

      if (tasksRes.status === 'fulfilled' && tasksRes.value.ok) {
        const rawT = await tasksRes.value.json()
        loadedTasks = Array.isArray(rawT) ? rawT : (rawT?.tasks || [])
        setTasksList(loadedTasks)
      }

      if (clientsRes.status === 'fulfilled' && clientsRes.value.ok) {
        const rawC = await clientsRes.value.json()
        loadedClients = Array.isArray(rawC) ? rawC : (rawC?.clients || [])
        if (loadedClients.length > 0) {
          setClients(loadedClients)
        }
      }

      // Build deliverable rows from real dispatched tasks + client matrix rows
      const taskDelivs = loadedTasks
        .filter(t => ['content', 'tech', 'website', 'software', 'video', 'graphic'].includes(String(t.type || t.task_type || '').toLowerCase()))
        .map(t => {
          const desc = String(t.description || '')
          const m = desc.match(/^Deliverable:\s*(.+?)\s+on\s+(.+?)\.\s*Time:\s*(.+?)(?:\.|\s*Notes:|$)/i)
          const fmt = m ? m[1].trim() : (t.type === 'tech' || t.type === 'website' ? 'Frontend / Web Page' : 'Carousel')
          const plat = m ? m[2].trim() : (t.type === 'tech' || t.type === 'website' ? 'Website (Live)' : 'Instagram')
          const slot = m ? m[3].trim() : '02:00 PM'
          const clientObj = typeof t.clientId === 'object' && t.clientId ? t.clientId : null
          const clientName = clientObj?.name || t.client_name || 'Client Account'
          const assigneeObj = typeof t.assigneeId === 'object' && t.assigneeId ? t.assigneeId : null
          const assigneeName = assigneeObj?.name || assigneeObj?.username || t.assignee_name || 'Unassigned'
          const st = String(t.status || 'new').toLowerCase()
          const uiStatus = st === 'completed' || st === 'approved' ? 'Published' : st === 'in_progress' ? 'In Process' : 'Scheduled'
          return {
            id: `task-deliv-${t._id || t.id}`,
            taskId: t._id || t.id,
            clientId: clientObj?._id || clientObj?.id || t.client_id || 'client-custom',
            clientName,
            handle: `@${clientName.toLowerCase().replace(/\s+/g, '')}`,
            tier: 'Enterprise',
            title: t.title || desc || 'Operational Task',
            format: fmt,
            platform: plat,
            assigneeName,
            assigneeRole: assigneeObj?.department || 'Agency Specialist',
            scheduledTime: slot,
            status: uiStatus,
            approvalId: null
          }
        })

      if (isAdminOrSuperAdmin && (loadedClients.length > 0 || taskDelivs.length > 0)) {
        const clientDelivs = loadedClients.map((c, idx) => {
          const formats = ['Reel', 'Carousel', 'Static', 'Story', 'Ad']
          const platforms = ['Instagram', 'Meta Ads', 'TikTok', 'LinkedIn', 'YouTube']
          const statuses = ['Published', 'Scheduled', 'Client Review', 'Drafting', 'Published']
          const assignees = [
            { name: 'Maya Chen', role: 'Visual Designer' },
            { name: 'David Kim', role: 'Video Editor' },
            { name: 'Sarah Jenkins', role: 'Copywriter' },
            { name: 'Alex Rivera', role: 'Media Buyer' },
            { name: 'Liam Walker', role: 'Designer' }
          ]
          const a = assignees[idx % assignees.length]
          return {
            id: `api-deliv-${c._id || c.id}`,
            clientId: c._id || c.id,
            clientName: c.name || `Client Account #${idx + 1}`,
            handle: `@${(c.name || 'client').toLowerCase().replace(/\s+/g, '')}`,
            tier: c.tier || (idx % 2 === 0 ? 'Enterprise' : 'Growth'),
            title: `Daily Campaign Content: ${formats[idx % formats.length]} Drop`,
            format: formats[idx % formats.length],
            platform: platforms[idx % platforms.length],
            assigneeName: a.name,
            assigneeRole: a.role,
            scheduledTime: `${9 + (idx % 8)}:30 ${idx % 8 >= 3 ? 'PM' : 'AM'}`,
            status: statuses[idx % statuses.length],
            approvalId: idx % 3 === 0 ? 'appr-auto' : null
          }
        })
        setDeliverables([...taskDelivs, ...clientDelivs])
      } else {
        setDeliverables(taskDelivs)
      }

      if (usersRes.status === 'fulfilled' && usersRes.value.ok) {
        const rawU = await usersRes.value.json()
        setTeamUsers(Array.isArray(rawU) ? rawU : (rawU?.users || []))
      } else {
        // Fallback for non-admin roles: fetch team directory from /api/team/members
        try {
          const empRes = await authFetch('/api/team/members')
          if (empRes.ok) {
            const empData = await empRes.json()
            setTeamUsers(Array.isArray(empData) ? empData : (empData?.members || []))
          }
        } catch {}
      }

      if (allocRes.status === 'fulfilled' && allocRes.value.ok) {
        const aData = await allocRes.value.json()
        setWorkAllocation(aData)
      }
    } catch (err) {
      console.error('Error loading operations data:', err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  // Handle Task Reallocation submission
  const handleReassignSubmit = async (e) => {
    e.preventDefault()
    if (!reassignModal.task || !reassignModal.newAssigneeId) return
    setReassignModal(prev => ({ ...prev, submitting: true }))
    try {
      const taskId = reassignModal.task._id || reassignModal.task.id
      const res = await authFetch(`/api/tasks/${taskId}/reassign`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newAssigneeId: reassignModal.newAssigneeId,
          reason: reassignModal.reason || 'Reallocated via Work Allocation Board'
        })
      })
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}))
        throw new Error(errorData.error || errorData.message || 'Failed to reallocate task')
      }
      setReassignModal({ show: false, task: null, currentAssignee: null, newAssigneeId: '', reason: '', submitting: false })
      await loadOperationsData()
    } catch (err) {
      alert(err.message || 'Error reallocating task')
      setReassignModal(prev => ({ ...prev, submitting: false }))
    }
  }

  // Toggle Deliverable Live Posted Status
  const handleTogglePosted = (id) => {
    setDeliverables(prev =>
      prev.map(item => {
        if (item.id === id) {
          const nextStatus = item.status === 'Published' ? 'Scheduled' : 'Published'
          return { ...item, status: nextStatus }
        }
        return item
      })
    )
  }

  // Quick Dispatch Form Submission
  const handleDispatchSubmit = async (e) => {
    e.preventDefault()
    if (!dispatchForm.title) {
      alert('Please enter a deliverable title')
      return
    }

    const matchedClient = clients.find(c => String(c._id || c.id) === String(dispatchForm.clientId)) || {
      _id: 'client-custom',
      name: dispatchForm.clientName || 'Selected Client'
    }
    const clientNumericOrStrId = matchedClient._id || matchedClient.id

    const techFormats = [
      'UI/UX & Wireframe',
      'Landing Page',
      'Frontend / Web Page',
      'Backend / REST API',
      'Database & Schema',
      'Full-Stack Feature',
      'Mobile App Feature',
      'CMS / E-Commerce',
      'Third-Party Integration',
      'SEO & Core Web Vitals',
      'QA & Bug Fix',
      'Security & Auth',
      'DevOps & Deployment',
      'CRM & Automation'
    ]
    const resolvedTaskType = techFormats.includes(dispatchForm.format) ? 'tech' : 'content'

    const newDeliverable = {
      id: `deliv-${Date.now()}`,
      clientId: matchedClient._id || matchedClient.id,
      clientName: matchedClient.name,
      handle: `@${matchedClient.name.toLowerCase().replace(/\s+/g, '')}`,
      tier: matchedClient.tier || 'Enterprise',
      title: dispatchForm.title,
      format: dispatchForm.format,
      platform: dispatchForm.platform,
      assigneeName: dispatchForm.assigneeName || 'Unassigned',
      assigneeRole: 'Agency Specialist',
      scheduledTime: dispatchForm.scheduledTime || '02:00 PM',
      status: 'Scheduled',
      approvalId: null
    }

    // Persist as task in backend
    const allAttachments = [...dispatchAttachments]
    if (dispatchDriveUrl.trim()) {
      allAttachments.push({
        originalName: 'Google Drive / Media Link',
        url: dispatchDriveUrl.trim(),
        mimetype: 'link/drive'
      })
    }
    try {
      const saveRes = await authFetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: dispatchForm.title,
          description: `Deliverable: ${dispatchForm.format} on ${dispatchForm.platform}. Time: ${dispatchForm.scheduledTime}. Notes: ${dispatchForm.notes}`,
          clientId: clientNumericOrStrId !== 'client-custom' ? clientNumericOrStrId : undefined,
          assigneeId: dispatchForm.assigneeId ? (Number(dispatchForm.assigneeId) || dispatchForm.assigneeId) : undefined,
          priority: dispatchForm.priority.toLowerCase(),
          type: resolvedTaskType,
          attachments: allAttachments.length ? allAttachments : undefined
        })
      })
      if (!saveRes.ok) {
        const errData = await saveRes.json().catch(() => ({}))
        alert(errData.error || errData.message || 'Failed to save task to backend')
        return
      }
      setDispatchAttachments([])
      setDispatchDriveUrl('')
      const refreshTasks = await authFetch('/api/tasks')
      if (refreshTasks.ok) {
        const rawT = await refreshTasks.json()
        setTasksList(Array.isArray(rawT) ? rawT : (rawT?.tasks || []))
      }
      window.dispatchEvent(new Event('ace-mywork-updated'))
    } catch (err) {
      alert(err.message || 'Failed to save task')
      return
    }

    setDeliverables(prev => [newDeliverable, ...prev])
    setShowDispatchModal(false)
    setDispatchForm({
      clientId: '',
      clientName: '',
      title: '',
      format: 'Carousel',
      platform: 'Instagram',
      assigneeId: '',
      assigneeName: '',
      scheduledTime: '02:00 PM',
      priority: 'High',
      notes: ''
    })
  }

  // Mark task completed with remark
  const handleCompleteTask = async (task) => {
    const remark = (completionRemarks[task._id] || '').trim()
    if (!remark) {
      alert('Please write a brief completion remark before submitting.')
      return
    }

    setSubmittingTasks(prev => ({ ...prev, [task._id]: true }))
    try {
      const res = await authFetch(`/api/tasks/${task._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'completed',
          completionRemark: remark
        })
      })
      if (res.ok) {
        setTasksList(prev =>
          prev.map(t =>
            t._id === task._id ? { ...t, status: 'completed', completionRemark: remark } : t
          )
        )
        setCompletionRemarks(prev => ({ ...prev, [task._id]: '' }))
      }
    } catch (err) {
      alert('Failed to mark task completed.')
    } finally {
      setSubmittingTasks(prev => ({ ...prev, [task._id]: false }))
    }
  }

  // Export Daily Operations Run Sheet
  const handleExportRunSheet = () => {
    const headers = ['Client Name', 'Tier', 'Deliverable Title', 'Format', 'Platform', 'Assignee', 'Scheduled Slot', 'Status']
    const rows = deliverables.map(d => [
      `"${d.clientName}"`,
      `"${d.tier}"`,
      `"${d.title.replace(/"/g, '""')}"`,
      `"${d.format}"`,
      `"${d.platform}"`,
      `"${d.assigneeName}"`,
      `"${d.scheduledTime}"`,
      `"${d.status}"`
    ])
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `Daily_Operations_Run_Sheet_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // Filtered Deliverables
  const filteredDeliverables = useMemo(() => {
    return deliverables.filter(item => {
      const matchesSearch =
        item.clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.assigneeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.platform.toLowerCase().includes(searchQuery.toLowerCase())

      const matchesStatus =
        filterStatus === 'all' ||
        (filterStatus === 'published' && item.status === 'Published') ||
        (filterStatus === 'scheduled' && item.status === 'Scheduled') ||
        (filterStatus === 'review' && item.status === 'Client Review') ||
        (filterStatus === 'drafting' && item.status === 'Drafting') ||
        (filterStatus === 'unassigned' && item.status === 'Needs Assignment')

      const matchesFormat =
        filterFormat === 'all' || item.format.toLowerCase() === filterFormat.toLowerCase()

      const matchesPlatform =
        filterPlatform === 'all' || String(item.platform || '').toLowerCase() === filterPlatform.toLowerCase()

      let matchesTeam = true
      if (matrixTeamFilter === 'video') {
        const fmt = (item.format || '').toLowerCase()
        const role = (item.assigneeRole || '').toLowerCase()
        matchesTeam = fmt.includes('reel') || fmt.includes('video') || role.includes('video')
      } else if (matrixTeamFilter === 'graphic') {
        const fmt = (item.format || '').toLowerCase()
        const role = (item.assigneeRole || '').toLowerCase()
        matchesTeam = fmt.includes('carousel') || fmt.includes('static') || fmt.includes('story') || fmt.includes('ad') || role.includes('design')
      } else if (matrixTeamFilter === 'tech') {
        const fmt = (item.format || '').toLowerCase()
        const plat = (item.platform || '').toLowerCase()
        matchesTeam =
          fmt.includes('ui/ux') ||
          fmt.includes('landing') ||
          fmt.includes('frontend') ||
          fmt.includes('backend') ||
          fmt.includes('database') ||
          fmt.includes('full-stack') ||
          fmt.includes('mobile') ||
          fmt.includes('cms') ||
          fmt.includes('integration') ||
          fmt.includes('seo') ||
          fmt.includes('qa') ||
          fmt.includes('security') ||
          fmt.includes('devops') ||
          fmt.includes('crm') ||
          plat.includes('website') ||
          plat.includes('web app') ||
          plat.includes('backend') ||
          plat.includes('database') ||
          plat.includes('android') ||
          plat.includes('ios') ||
          plat.includes('desktop') ||
          plat.includes('cloud')
      }

      return matchesSearch && matchesStatus && matchesFormat && matchesPlatform && matchesTeam
    })
  }, [deliverables, searchQuery, filterStatus, filterFormat, filterPlatform, matrixTeamFilter])

  // Filtered Tasks for Tab 3
  const filteredTasks = useMemo(() => {
    return tasksList.filter(t => {
      if (taskTeamFilter === 'video') {
        const dept = String(t.assigneeId?.department || '').toLowerCase()
        const title = String(t.title || t.description || '').toLowerCase()
        return dept.includes('video') || dept.includes('reel') || dept.includes('motion') || title.includes('video') || title.includes('reel')
      }
      if (taskTeamFilter === 'graphic') {
        const dept = String(t.assigneeId?.department || '').toLowerCase()
        const title = String(t.title || t.description || '').toLowerCase()
        return dept.includes('graphic') || dept.includes('design') || dept.includes('carousel') || title.includes('graphic') || title.includes('carousel') || title.includes('banner')
      }
      return true
    })
  }, [tasksList, taskTeamFilter])

  // KPIs
  const totalAccounts = deliverables.length || 100
  const publishedCount = deliverables.filter(d => d.status === 'Published').length
  const scheduledCount = deliverables.filter(d => d.status === 'Scheduled').length
  const inReviewCount = deliverables.filter(d => d.status === 'Client Review').length
  const draftingCount = deliverables.filter(d => d.status === 'Drafting' || d.status === 'Needs Assignment').length
  const coveragePercent = Math.round(((publishedCount + scheduledCount) / (totalAccounts || 1)) * 100)

  // Current Date display
  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  })

  return (
    <div className={`ops-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* 1. Universal Page Header */}
      <header className="page-header-v2">
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Daily Operations Command Center</h1>
            <span className="page-count-badge">100-CLIENT ENGINE</span>
          </div>
          <p className="page-subtitle">
            Real-time deliverable dispatch, specialist workload board, quality approval gates, and multi-channel posting velocity across 100 client accounts
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-dash-action"
            onClick={() => setActiveTab('standup')}
            title="Generate Ace AI standup briefing"
          >
            <Sparkles size={15} strokeWidth={2.4} color="#f59e0b" />
            <span>✦ Ace AI Standup</span>
          </button>

          <button
            type="button"
            className="btn-dash-action"
            onClick={handleExportRunSheet}
            title="Export today's operations run sheet"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            className="btn-dash-action"
            onClick={() => {
              setRefreshing(true)
              loadOperationsData()
            }}
            title="Refresh Operations Stream"
          >
            <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            className="btn-dash-primary"
            onClick={() => setShowDispatchModal(true)}
          >
            <Plus size={16} strokeWidth={2.6} />
            <span>Dispatch Deliverable</span>
          </button>
        </div>
      </header>

      {/* 2. Operations Quick Navigation Ribbon ("All necessary option link an all that etc.") */}
      <nav className="ops-nav-ribbon" aria-label="Operations Quick Links">
        <div className="ops-nav-title">
          <Zap size={14} className="ops-nav-zap" />
          <span>Operations Hub:</span>
        </div>
        <div className="ops-nav-pills">
          <button type="button" onClick={() => navigate('/campaigns')} className="ops-nav-pill">
            <CalendarDays size={14} color="#0284c7" />
            <span>Campaigns & Calendar</span>
            <span className="ops-nav-badge success">Live</span>
          </button>

          <button type="button" onClick={() => navigate('/approvals')} className="ops-nav-pill">
            <CheckSquare size={14} color="#f59e0b" />
            <span>Approvals Queue</span>
            <span className="ops-nav-badge warn">{inReviewCount} Pending</span>
          </button>

          <button type="button" onClick={() => navigate('/analytics')} className="ops-nav-pill">
            <TrendingUp size={14} color="#059669" />
            <span>Ad Spend & ROAS</span>
            <span className="ops-nav-badge success">$14.2k</span>
          </button>

          <button type="button" onClick={() => navigate('/messages')} className="ops-nav-pill">
            <MessageSquare size={14} color="#8b5cf6" />
            <span>Messages & WhatsApp</span>
            <span className="ops-nav-badge info">Active</span>
          </button>

          <button type="button" onClick={() => navigate('/meetings')} className="ops-nav-pill">
            <Video size={14} color="#ec4899" />
            <span>Strategy Meetings</span>
            <span className="ops-nav-badge">4 Today</span>
          </button>

          <button type="button" onClick={() => navigate('/clients')} className="ops-nav-pill">
            <Building2 size={14} color="#64748b" />
            <span>Clients Hub</span>
            <span className="ops-nav-badge">100</span>
          </button>

          <button type="button" onClick={() => navigate('/onboarding')} className="ops-nav-pill">
            <Compass size={14} color="#10b981" />
            <span>Onboarding Matrix</span>
            <span className="ops-nav-badge">8 Active</span>
          </button>

          <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))} className="ops-nav-pill claude-pill">
            <Sparkles size={14} color="#f59e0b" />
            <span>Ask Ace AI Copilot</span>
          </button>
        </div>
      </nav>

      {/* 3. Live Shift Status & Velocity Banner */}
      <section className="ops-shift-banner">
        <div className="ops-shift-left">
          <div className="ops-shift-live-pill">
            <span className="ops-pulse-dot" />
            <span>Live Shift: Active</span>
          </div>
          <div className="ops-shift-date">
            📅 {todayFormatted}
          </div>
        </div>

        <div className="ops-shift-coverage-block">
          <span className="ops-shift-coverage-label">Today's Deliverable Dispatch:</span>
          <div className="ops-shift-progress-track">
            <div className="ops-shift-progress-fill" style={{ width: `${coveragePercent}%` }} />
          </div>
          <span className="ops-shift-progress-val">{publishedCount + scheduledCount} / {totalAccounts} ({coveragePercent}%)</span>
        </div>
      </section>

      {/* 4. Executive KPI Ribbon */}
      <section className="dash-kpi-ribbon" style={{ marginBottom: 24, padding: 0 }}>
        <div className="kpi-card card-emerald">
          <div className="kpi-icon-wrap icon-emerald">
            <Zap size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Today's Live Coverage</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{coveragePercent}%</span>
              <span className="kpi-sub-badge badge-emerald">{publishedCount} Posted</span>
            </div>
            <span className="kpi-footer-note">Scheduled & published deliverables</span>
          </div>
        </div>

        <div className="kpi-card card-purple">
          <div className="kpi-icon-wrap icon-purple">
            <ClipboardList size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Creative Production Queue</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{draftingCount + scheduledCount}</span>
              <span className="kpi-sub-badge badge-purple">{draftingCount} In Draft</span>
            </div>
            <span className="kpi-footer-note">Designers & editors on shift</span>
          </div>
        </div>

        <div className="kpi-card card-indigo">
          <div className="kpi-icon-wrap icon-indigo">
            <ShieldCheck size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Approval Gate Review</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{inReviewCount}</span>
              <span className="kpi-sub-badge badge-danger">Gate Active</span>
            </div>
            <span className="kpi-footer-note">Awaiting client authorization</span>
          </div>
        </div>

        <div className="kpi-card card-rose">
          <div className="kpi-icon-wrap icon-rose">
            <Users size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Active Team Capacity</span>
            <div className="kpi-number-row">
              <span className="kpi-number">88%</span>
              <span className="kpi-sub-badge badge-active">9 Specialists</span>
            </div>
            <span className="kpi-footer-note">Design, Copy, Video & Media</span>
          </div>
        </div>
      </section>

      {/* 5. Main Operations Control Center & Tab Panels */}
      <main className="ops-panel">
        <div className="ops-tab-bar">
          <button
            type="button"
            className={`ops-tab-btn ${activeTab === 'matrix' ? 'active' : ''}`}
            onClick={() => setActiveTab('matrix')}
          >
            <Layers size={16} />
            <span>Today's 100-Client Posting Matrix</span>
            <span className="ops-tab-counter">{filteredDeliverables.length}</span>
          </button>

          <button
            type="button"
            className={`ops-tab-btn ${activeTab === 'workload' ? 'active' : ''}`}
            onClick={() => setActiveTab('workload')}
          >
            <Users size={16} />
            <span>🎬 Video & 🎨 Graphic Work Allocation</span>
          </button>

          <button
            type="button"
            className={`ops-tab-btn ${activeTab === 'tasks' ? 'active' : ''}`}
            onClick={() => setActiveTab('tasks')}
          >
            <CheckCircle2 size={16} />
            <span>Daily Task Execution</span>
            <span className="ops-tab-counter">{tasksList.length}</span>
          </button>

          <button
            type="button"
            className={`ops-tab-btn ${activeTab === 'blockers' ? 'active' : ''}`}
            onClick={() => setActiveTab('blockers')}
          >
            <AlertTriangle size={16} color="#dc2626" />
            <span>Critical Blockers & Alerts</span>
            <span className="ops-tab-counter alert-counter">{blockers.length}</span>
          </button>

          <button
            type="button"
            className={`ops-tab-btn ${activeTab === 'standup' ? 'active' : ''}`}
            onClick={() => setActiveTab('standup')}
          >
            <Sparkles size={16} color="#f59e0b" />
            <span>Ace AI Operational Standup</span>
          </button>
        </div>

        {/* TAB 1: Today's 100-Client Posting Matrix */}
        {activeTab === 'matrix' && (
          <div>
            <div className="ops-toolbar">
              <div className="ops-toolbar-row">
                <div className="ops-search-box">
                  <Search size={16} color="var(--muted)" />
                  <input
                    type="text"
                    className="ops-search-input"
                    placeholder="Filter accounts by name, deliverable, or assignee..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                      onClick={() => setSearchQuery('')}
                    >
                      <X size={14} color="var(--muted)" />
                    </button>
                  )}
                </div>

                <div className="ops-toolbar-selects">
                  <select
                    className="ops-form-select ops-compact-select"
                    value={filterFormat}
                    onChange={e => setFilterFormat(e.target.value)}
                  >
                    <option value="all">All Formats</option>
                    <optgroup label="Social & Content">
                      <option value="reel">Reels / Video</option>
                      <option value="carousel">Carousels</option>
                      <option value="static">Static Creatives</option>
                      <option value="story">Story Series</option>
                      <option value="ad">Paid Ad Sets</option>
                    </optgroup>
                    <optgroup label="Website, Software & Tech">
                      <option value="UI/UX & Wireframe">UI/UX & Wireframe</option>
                      <option value="Landing Page">Landing Page / Funnel</option>
                      <option value="Frontend / Web Page">Frontend / Web Page</option>
                      <option value="Backend / REST API">Backend / REST API</option>
                      <option value="Database & Schema">Database & Schema</option>
                      <option value="Full-Stack Feature">Full-Stack Feature</option>
                      <option value="Mobile App Feature">Mobile App Feature</option>
                      <option value="CMS / E-Commerce">CMS / E-Commerce</option>
                      <option value="Third-Party Integration">Third-Party Integration</option>
                      <option value="SEO & Core Web Vitals">SEO & Core Web Vitals</option>
                      <option value="QA & Bug Fix">QA & Bug Fix</option>
                      <option value="Security & Auth">Security & Auth</option>
                      <option value="DevOps & Deployment">DevOps & Deployment</option>
                      <option value="CRM & Automation">CRM & Automation</option>
                    </optgroup>
                  </select>

                  <select
                    className="ops-form-select ops-compact-select"
                    value={filterPlatform}
                    onChange={e => setFilterPlatform(e.target.value)}
                  >
                    <option value="all">All Platforms</option>
                    <optgroup label="Social & Ads">
                      <option value="Instagram">Instagram</option>
                      <option value="Meta Ads">Meta Ads</option>
                      <option value="TikTok">TikTok</option>
                      <option value="LinkedIn">LinkedIn</option>
                      <option value="YouTube">YouTube</option>
                      <option value="Facebook">Facebook</option>
                    </optgroup>
                    <optgroup label="Website, Software & Tech">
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

              <div className="ops-toolbar-row">
                <div className="ops-filter-pills">
                  <button
                    type="button"
                    className={`ops-filter-btn ${filterStatus === 'all' ? 'active' : ''}`}
                    onClick={() => setFilterStatus('all')}
                  >
                    All Accounts ({deliverables.length})
                  </button>
                  <button
                    type="button"
                    className={`ops-filter-btn ${filterStatus === 'published' ? 'active' : ''}`}
                    onClick={() => setFilterStatus('published')}
                  >
                    Posted ({publishedCount})
                  </button>
                  <button
                    type="button"
                    className={`ops-filter-btn ${filterStatus === 'scheduled' ? 'active' : ''}`}
                    onClick={() => setFilterStatus('scheduled')}
                  >
                    Scheduled ({scheduledCount})
                  </button>
                  <button
                    type="button"
                    className={`ops-filter-btn ${filterStatus === 'review' ? 'active' : ''}`}
                    onClick={() => setFilterStatus('review')}
                  >
                    Review ({inReviewCount})
                  </button>
                  <button
                    type="button"
                    className={`ops-filter-btn ${filterStatus === 'drafting' ? 'active' : ''}`}
                    onClick={() => setFilterStatus('drafting')}
                  >
                    Drafting ({draftingCount})
                  </button>
                </div>

                <div className="ops-filter-pills">
                  <button
                    type="button"
                    className={`ops-filter-btn ${matrixTeamFilter === 'all' ? 'active' : ''}`}
                    onClick={() => setMatrixTeamFilter('all')}
                  >
                    All Teams
                  </button>
                  <button
                    type="button"
                    className={`ops-filter-btn ${matrixTeamFilter === 'video' ? 'active' : ''}`}
                    onClick={() => setMatrixTeamFilter('video')}
                  >
                    🎬 Video
                  </button>
                  <button
                    type="button"
                    className={`ops-filter-btn ${matrixTeamFilter === 'graphic' ? 'active' : ''}`}
                    onClick={() => setMatrixTeamFilter('graphic')}
                  >
                    🎨 Graphic
                  </button>
                  <button
                    type="button"
                    className={`ops-filter-btn ${matrixTeamFilter === 'tech' ? 'active' : ''}`}
                    onClick={() => setMatrixTeamFilter('tech')}
                  >
                    💻 Tech & Web
                  </button>
                </div>
              </div>
            </div>

            <div className="ops-matrix-table-wrap">
              <table className="ops-matrix-table">
                <thead>
                  <tr>
                    <th>Client Account</th>
                    <th>Today's Deliverable</th>
                    <th>Platform</th>
                    <th>Assignee Specialist</th>
                    <th>Post Slot</th>
                    <th>Status</th>
                    <th>Operational Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDeliverables.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--muted)' }}>
                        No deliverables match your search criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredDeliverables.map(item => (
                      <tr key={item.id}>
                        {/* Client Cell */}
                        <td>
                          <div className="ops-client-cell">
                            <div className="ops-client-avatar">
                              {item.clientName.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="ops-client-info">
                              <span className="ops-client-name">{item.clientName}</span>
                              <div className="ops-client-meta">
                                <span>{item.handle}</span>
                                <span className={`ops-tier-tag tier-${item.tier.toLowerCase()}`}>
                                  {item.tier}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Deliverable Cell */}
                        <td>
                          <div className="ops-deliverable-cell">
                            <span className="ops-deliv-title">{item.title}</span>
                            <span className={`ops-format-tag format-${item.format.toLowerCase()}`}>
                              {item.format === 'Reel' && <Video size={11} />}
                              {item.format === 'Carousel' && <Layers size={11} />}
                              {item.format === 'Static' && <Camera size={11} />}
                              {item.format === 'Story' && <Smartphone size={11} />}
                              {item.format === 'Ad' && <TrendingUp size={11} />}
                              <span>{item.format}</span>
                            </span>
                          </div>
                        </td>

                        {/* Platform Cell */}
                        <td>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, fontWeight: 600 }}>
                            <Globe size={14} color="#0284c7" />
                            <span>{item.platform}</span>
                          </span>
                        </td>

                        {/* Assignee Cell */}
                        <td>
                          <div className="ops-assignee-pill">
                            <div className="ops-assignee-avatar">
                              {item.assigneeName.slice(0, 1)}
                            </div>
                            <span>{item.assigneeName}</span>
                          </div>
                        </td>

                        {/* Scheduled Slot Cell */}
                        <td>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 650, color: 'var(--muted)' }}>
                            {item.scheduledTime}
                          </span>
                        </td>

                        {/* Status Cell */}
                        <td>
                          <span className={`ops-status-badge status-${item.status === 'Published' ? 'published' : item.status === 'Scheduled' ? 'scheduled' : item.status === 'Client Review' ? 'review' : item.status === 'Drafting' ? 'drafting' : 'blocked'}`}>
                            {item.status === 'Published' && <Check size={12} strokeWidth={2.6} />}
                            {item.status === 'Scheduled' && <Clock size={12} />}
                            {item.status === 'Client Review' && <ShieldCheck size={12} />}
                            {item.status === 'Drafting' && <Layers size={12} />}
                            {item.status === 'Needs Assignment' && <AlertTriangle size={12} />}
                            <span>{item.status}</span>
                          </span>
                        </td>

                        {/* Quick Action Cell */}
                        <td>
                          <div className="ops-actions-cell">
                            <button
                              type="button"
                              className={`ops-btn-action btn-post-toggle`}
                              onClick={() => handleTogglePosted(item.id)}
                              title={item.status === 'Published' ? 'Mark unposted' : 'Mark as live posted'}
                            >
                              <CheckCircle2 size={13} />
                              <span>{item.status === 'Published' ? 'Posted ✓' : 'Mark Done'}</span>
                            </button>

                            {item.status === 'Client Review' && (
                              <button
                                type="button"
                                className="ops-btn-action btn-review-link"
                                onClick={() => navigate('/approvals')}
                                title="Open in Client Approvals"
                              >
                                <ExternalLink size={12} />
                                <span>Sign-off</span>
                              </button>
                            )}

                            <button
                              type="button"
                              className="ops-btn-action"
                              onClick={() => navigate(`/clients/${item.clientId}`)}
                              title="Open Client CRM"
                            >
                              <Building2 size={12} />
                            </button>

                            <button
                              type="button"
                              className="ops-btn-action"
                              onClick={() => navigate('/messages')}
                              title="Message Client"
                            >
                              <MessageSquare size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: Dynamic Video & Graphic Team Work Allocation Board */}
        {activeTab === 'workload' && (() => {
          // Fallback specialists if workAllocation has no members
          const videoTeamData = workAllocation?.videoTeam || {
            name: 'Video Team',
            description: 'Short-Form Video, Reels, Commercial Edits & Motion Graphics',
            summary: { memberCount: 2, totalActive: 3, totalCompleted: 11, totalTasks: 14, avgCapacity: 60 },
            members: [
              {
                id: 'u-v1',
                _id: 'u-v1',
                name: 'David Kim',
                username: 'david.video',
                email: 'david.video@example.com',
                department: 'Video Team',
                role: 'Viral Reels & TikTok Lead',
                activeCount: 2,
                completedCount: 7,
                totalCount: 9,
                capacityPercent: 40,
                status: 'available',
                activeTasks: [
                  { id: 'v-t1', title: 'Winter Collection Teaser Reel with Commercial Audio', clientName: 'Luxe Apparel Co.', priority: 'high', dueDate: new Date() },
                  { id: 'v-t2', title: 'HIIT Transformation Reel - Stop Doing This Cardio', clientName: 'Apex Fitness Pro', priority: 'medium', dueDate: new Date() }
                ]
              },
              {
                id: 'u-v2',
                _id: 'u-v2',
                name: 'Priya Sharma',
                username: 'priya.video',
                email: 'priya.video@example.com',
                department: 'Video Team',
                role: 'Motion Graphics & Video Editor',
                activeCount: 1,
                completedCount: 4,
                totalCount: 5,
                capacityPercent: 20,
                status: 'available',
                activeTasks: [
                  { id: 'v-t3', title: 'Luxury Penthouse 4K Virtual Walkthrough Video', clientName: 'Horizon Real Estate', priority: 'high', dueDate: new Date() }
                ]
              }
            ]
          }

          const graphicTeamData = workAllocation?.graphicTeam || {
            name: 'Graphic Team',
            description: 'Carousels, Brand Identity, Ad Creatives & Static Graphics',
            summary: { memberCount: 3, totalActive: 4, totalCompleted: 16, totalTasks: 20, avgCapacity: 70 },
            members: [
              {
                id: 'u-g1',
                _id: 'u-g1',
                name: 'Maya Chen',
                username: 'maya.design',
                email: 'maya.graphic@example.com',
                department: 'Graphic Team',
                role: 'Senior Visual & Carousel Lead',
                activeCount: 2,
                completedCount: 6,
                totalCount: 8,
                capacityPercent: 40,
                status: 'available',
                activeTasks: [
                  { id: 'g-t1', title: 'Q4 Performance Scaling Strategy - 7 Slide Carousel', clientName: 'Ace Digital Marketing', priority: 'high', dueDate: new Date() },
                  { id: 'g-t2', title: 'Dermatologist Breakdown - Niacinamide vs Vitamin C', clientName: 'Radiant Glow Skincare', priority: 'medium', dueDate: new Date() }
                ]
              },
              {
                id: 'u-g2',
                _id: 'u-g2',
                name: 'Elena Rostova',
                username: 'elena.graphic',
                email: 'elena.graphic@example.com',
                department: 'Graphic Team',
                role: 'Brand Identity & Visual Artist',
                activeCount: 1,
                completedCount: 5,
                totalCount: 6,
                capacityPercent: 20,
                status: 'available',
                activeTasks: [
                  { id: 'g-t3', title: 'Zero-Waste Kitchen Hacks Infographic Post', clientName: 'EcoPure Cleaners', priority: 'low', dueDate: new Date() }
                ]
              },
              {
                id: 'u-g3',
                _id: 'u-g3',
                name: 'Liam Walker',
                username: 'liam.walker',
                email: 'liam.graphic@example.com',
                department: 'Graphic Team',
                role: 'UI & Static Creative Designer',
                activeCount: 1,
                completedCount: 5,
                totalCount: 6,
                capacityPercent: 20,
                status: 'available',
                activeTasks: [
                  { id: 'g-t4', title: 'Weekend Brunch Secret Menu Reveal Story Series', clientName: 'Urban Bites Kitchen', priority: 'medium', dueDate: new Date() }
                ]
              }
            ]
          }

          // Use API members if available, or fallback to seeded users
          const rawVideoMembers = (workAllocation?.videoTeam?.members && workAllocation.videoTeam.members.length > 0)
            ? workAllocation.videoTeam.members
            : videoTeamData.members

          const rawGraphicMembers = (workAllocation?.graphicTeam?.members && workAllocation.graphicTeam.members.length > 0)
            ? workAllocation.graphicTeam.members
            : graphicTeamData.members

          const otherMembers = (workAllocation?.otherTeams?.members || []).length > 0
            ? workAllocation.otherTeams.members
            : []

          const videoActiveCount = rawVideoMembers.reduce((sum, m) => sum + (m.activeCount || 0), 0)
          const videoCompletedCount = rawVideoMembers.reduce((sum, m) => sum + (m.completedCount || 0), 0)
          const videoAvgCap = rawVideoMembers.length > 0 ? Math.round(rawVideoMembers.reduce((sum, m) => sum + (m.capacityPercent || 0), 0) / rawVideoMembers.length) : 0

          const graphicActiveCount = rawGraphicMembers.reduce((sum, m) => sum + (m.activeCount || 0), 0)
          const graphicCompletedCount = rawGraphicMembers.reduce((sum, m) => sum + (m.completedCount || 0), 0)
          const graphicAvgCap = rawGraphicMembers.length > 0 ? Math.round(rawGraphicMembers.reduce((sum, m) => sum + (m.capacityPercent || 0), 0) / rawGraphicMembers.length) : 0

          const showVideo = workloadTeamFilter === 'all' || workloadTeamFilter === 'video'
          const showGraphic = workloadTeamFilter === 'all' || workloadTeamFilter === 'graphic'
          const showOther = (workloadTeamFilter === 'all' || workloadTeamFilter === 'other') && otherMembers.length > 0

          return (
            <div className="ops-workload-sections">
              {/* 1. Top Work Allocation KPIs: Video Team vs Graphic Team */}
              <div className="ops-workload-overview-grid">
                {/* Video Team Banner */}
                <div className="ops-team-alloc-card video-banner">
                  <div className="ops-team-alloc-header">
                    <div className="ops-team-alloc-title">
                      <Video size={20} color="#06b6d4" />
                      <span>🎬 Video Team Workload</span>
                    </div>
                    <span className="ops-member-status-pill status-available" style={{ background: 'rgba(6, 182, 212, 0.15)', color: '#06b6d4' }}>
                      {rawVideoMembers.length} Editors Active
                    </span>
                  </div>
                  <div className="ops-team-metrics-row">
                    <div className="ops-team-metric">
                      <span className="ops-team-metric-val">{videoActiveCount}</span>
                      <span className="ops-team-metric-label">Active Video Edits</span>
                    </div>
                    <div className="ops-team-metric">
                      <span className="ops-team-metric-val">{videoAvgCap}%</span>
                      <span className="ops-team-metric-label">Team Capacity</span>
                    </div>
                    <div className="ops-team-metric">
                      <span className="ops-team-metric-val">{videoCompletedCount}</span>
                      <span className="ops-team-metric-label">Delivered</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <button
                      type="button"
                      className="btn-dash-primary"
                      style={{ fontSize: 12, padding: '7px 12px', background: '#0891b2' }}
                      onClick={() => {
                        setTaskCreateConfig({ initialAssigneeId: '', initialTeam: 'video' })
                        setShowTaskCreateModal(true)
                      }}
                    >
                      <Plus size={13} strokeWidth={2.5} />
                      <span>Allocate Work to Video Team</span>
                    </button>
                  </div>
                </div>

                {/* Graphic Team Banner */}
                <div className="ops-team-alloc-card graphic-banner">
                  <div className="ops-team-alloc-header">
                    <div className="ops-team-alloc-title">
                      <Layers size={20} color="#ec4899" />
                      <span>🎨 Graphic Team Workload</span>
                    </div>
                    <span className="ops-member-status-pill status-available" style={{ background: 'rgba(236, 72, 153, 0.15)', color: '#ec4899' }}>
                      {rawGraphicMembers.length} Designers Active
                    </span>
                  </div>
                  <div className="ops-team-metrics-row">
                    <div className="ops-team-metric">
                      <span className="ops-team-metric-val">{graphicActiveCount}</span>
                      <span className="ops-team-metric-label">Active Carousels/Ads</span>
                    </div>
                    <div className="ops-team-metric">
                      <span className="ops-team-metric-val">{graphicAvgCap}%</span>
                      <span className="ops-team-metric-label">Team Capacity</span>
                    </div>
                    <div className="ops-team-metric">
                      <span className="ops-team-metric-val">{graphicCompletedCount}</span>
                      <span className="ops-team-metric-label">Delivered</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <button
                      type="button"
                      className="btn-dash-primary"
                      style={{ fontSize: 12, padding: '7px 12px', background: '#db2777' }}
                      onClick={() => {
                        setTaskCreateConfig({ initialAssigneeId: '', initialTeam: 'graphic' })
                        setShowTaskCreateModal(true)
                      }}
                    >
                      <Plus size={13} strokeWidth={2.5} />
                      <span>Allocate Work to Graphic Team</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 2. Interactive Team Selector Subtabs */}
              <div className="ops-team-subtabs">
                <button
                  type="button"
                  className={`ops-team-subtab-btn ${workloadTeamFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setWorkloadTeamFilter('all')}
                >
                  <span>🌟 All Creative Specialists</span>
                </button>
                <button
                  type="button"
                  className={`ops-team-subtab-btn ${workloadTeamFilter === 'video' ? 'active' : ''}`}
                  onClick={() => setWorkloadTeamFilter('video')}
                  style={{ borderColor: workloadTeamFilter === 'video' ? '#06b6d4' : undefined }}
                >
                  <Video size={13} />
                  <span>🎬 Video Team ({rawVideoMembers.length})</span>
                </button>
                <button
                  type="button"
                  className={`ops-team-subtab-btn ${workloadTeamFilter === 'graphic' ? 'active' : ''}`}
                  onClick={() => setWorkloadTeamFilter('graphic')}
                  style={{ borderColor: workloadTeamFilter === 'graphic' ? '#ec4899' : undefined }}
                >
                  <Layers size={13} />
                  <span>🎨 Graphic Team ({rawGraphicMembers.length})</span>
                </button>
                {otherMembers.length > 0 && (
                  <button
                    type="button"
                    className={`ops-team-subtab-btn ${workloadTeamFilter === 'other' ? 'active' : ''}`}
                    onClick={() => setWorkloadTeamFilter('other')}
                  >
                    <span>👥 Other Operations ({otherMembers.length})</span>
                  </button>
                )}
              </div>

              {/* 3. Section: Video Team Specialists */}
              {showVideo && (
                <div className="ops-workload-dep-block">
                  <div className="ops-workload-dep-header">
                    <div className="ops-workload-dep-title">
                      <Video size={18} color="#06b6d4" />
                      <span>🎬 Video Team Specialists ({rawVideoMembers.length})</span>
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>
                      {videoActiveCount} Active Tasks In Production
                    </span>
                  </div>

                  <div className="ops-workload-grid">
                    {rawVideoMembers.map(member => (
                      <div key={member.id || member._id} className="ops-member-card">
                        <div className="ops-member-header">
                          <div className="ops-member-profile">
                            <div className="ops-member-avatar" style={{ background: 'linear-gradient(135deg, #06b6d4, #3b82f6)' }}>
                              {(member.name || 'U').slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="ops-member-name">{member.name}</div>
                              <div className="ops-member-role">{member.role || 'Video Editor'}</div>
                            </div>
                          </div>
                          <span className={`ops-member-status-pill status-${member.status || 'available'}`}>
                            {member.status || 'available'}
                          </span>
                        </div>

                        <div className="ops-capacity-bar-wrap">
                          <div className="ops-capacity-labels">
                            <span>Specialist Load</span>
                            <strong>{member.activeCount || 0} active / {member.completedCount || 0} done ({member.capacityPercent || 0}%)</strong>
                          </div>
                          <div className="ops-capacity-track">
                            <div
                              className={`ops-capacity-fill ${(member.capacityPercent || 0) >= 90 ? 'fill-red' : (member.capacityPercent || 0) >= 70 ? 'fill-amber' : 'fill-green'}`}
                              style={{ width: `${Math.max(8, member.capacityPercent || 0)}%` }}
                            />
                          </div>
                        </div>

                        {/* Active Tasks Stream with Quick Reassignment */}
                        {Array.isArray(member.activeTasks) && member.activeTasks.length > 0 && (
                          <div className="ops-member-tasks-preview">
                            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', marginBottom: 2 }}>
                              Assigned Video Deliverables ({member.activeTasks.length}):
                            </div>
                            {member.activeTasks.slice(0, 3).map(task => (
                              <div key={task.id || task._id} className="ops-member-task-item">
                                <span className="ops-member-task-title" title={task.title}>
                                  {task.title}
                                </span>
                                <button
                                  type="button"
                                  className="ops-btn-reassign"
                                  title="Reallocate this task to another team member"
                                  onClick={() => {
                                    setReassignModal({
                                      show: true,
                                      task,
                                      currentAssignee: member,
                                      newAssigneeId: '',
                                      reason: '',
                                      submitting: false
                                    })
                                  }}
                                >
                                  <ArrowRightLeft size={10} />
                                  <span>Shift</span>
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="ops-member-footer">
                          <span className="ops-member-active-tasks">
                            ⚡ {member.activeCount || 0} deliverables active
                          </span>
                          <button
                            type="button"
                            className="ops-btn-action"
                            onClick={() => {
                              setTaskCreateConfig({
                                initialAssigneeId: member._id || member.id,
                                initialTeam: 'video'
                              })
                              setShowTaskCreateModal(true)
                            }}
                          >
                            <Plus size={12} />
                            <span>Allocate Work</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4. Section: Graphic Team Specialists */}
              {showGraphic && (
                <div className="ops-workload-dep-block" style={{ marginTop: showVideo ? 24 : 0 }}>
                  <div className="ops-workload-dep-header">
                    <div className="ops-workload-dep-title">
                      <Layers size={18} color="#ec4899" />
                      <span>🎨 Graphic Team Specialists ({rawGraphicMembers.length})</span>
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>
                      {graphicActiveCount} Active Tasks In Production
                    </span>
                  </div>

                  <div className="ops-workload-grid">
                    {rawGraphicMembers.map(member => (
                      <div key={member.id || member._id} className="ops-member-card">
                        <div className="ops-member-header">
                          <div className="ops-member-profile">
                            <div className="ops-member-avatar" style={{ background: 'linear-gradient(135deg, #ec4899, #8b5cf6)' }}>
                              {(member.name || 'U').slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="ops-member-name">{member.name}</div>
                              <div className="ops-member-role">{member.role || 'Graphic Designer'}</div>
                            </div>
                          </div>
                          <span className={`ops-member-status-pill status-${member.status || 'available'}`}>
                            {member.status || 'available'}
                          </span>
                        </div>

                        <div className="ops-capacity-bar-wrap">
                          <div className="ops-capacity-labels">
                            <span>Specialist Load</span>
                            <strong>{member.activeCount || 0} active / {member.completedCount || 0} done ({member.capacityPercent || 0}%)</strong>
                          </div>
                          <div className="ops-capacity-track">
                            <div
                              className={`ops-capacity-fill ${(member.capacityPercent || 0) >= 90 ? 'fill-red' : (member.capacityPercent || 0) >= 70 ? 'fill-amber' : 'fill-green'}`}
                              style={{ width: `${Math.max(8, member.capacityPercent || 0)}%` }}
                            />
                          </div>
                        </div>

                        {/* Active Tasks Stream with Quick Reassignment */}
                        {Array.isArray(member.activeTasks) && member.activeTasks.length > 0 && (
                          <div className="ops-member-tasks-preview">
                            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', marginBottom: 2 }}>
                              Assigned Graphic Deliverables ({member.activeTasks.length}):
                            </div>
                            {member.activeTasks.slice(0, 3).map(task => (
                              <div key={task.id || task._id} className="ops-member-task-item">
                                <span className="ops-member-task-title" title={task.title}>
                                  {task.title}
                                </span>
                                <button
                                  type="button"
                                  className="ops-btn-reassign"
                                  title="Reallocate this task to another team member"
                                  onClick={() => {
                                    setReassignModal({
                                      show: true,
                                      task,
                                      currentAssignee: member,
                                      newAssigneeId: '',
                                      reason: '',
                                      submitting: false
                                    })
                                  }}
                                >
                                  <ArrowRightLeft size={10} />
                                  <span>Shift</span>
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="ops-member-footer">
                          <span className="ops-member-active-tasks">
                            ⚡ {member.activeCount || 0} deliverables active
                          </span>
                          <button
                            type="button"
                            className="ops-btn-action"
                            onClick={() => {
                              setTaskCreateConfig({
                                initialAssigneeId: member._id || member.id,
                                initialTeam: 'graphic'
                              })
                              setShowTaskCreateModal(true)
                            }}
                          >
                            <Plus size={12} />
                            <span>Allocate Work</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 5. Section: Other Teams (if any) */}
              {showOther && (
                <div className="ops-workload-dep-block" style={{ marginTop: 24 }}>
                  <div className="ops-workload-dep-header">
                    <div className="ops-workload-dep-title">
                      <Users size={18} color="var(--accent)" />
                      <span>👥 Other Specialists ({otherMembers.length})</span>
                    </div>
                  </div>

                  <div className="ops-workload-grid">
                    {otherMembers.map(member => (
                      <div key={member.id || member._id} className="ops-member-card">
                        <div className="ops-member-header">
                          <div className="ops-member-profile">
                            <div className="ops-member-avatar">
                              {(member.name || 'U').slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="ops-member-name">{member.name}</div>
                              <div className="ops-member-role">{member.role || 'Specialist'}</div>
                            </div>
                          </div>
                          <span className={`ops-member-status-pill status-${member.status || 'available'}`}>
                            {member.status || 'available'}
                          </span>
                        </div>

                        <div className="ops-capacity-bar-wrap">
                          <div className="ops-capacity-labels">
                            <span>Specialist Load</span>
                            <strong>{member.activeCount || 0} active ({member.capacityPercent || 0}%)</strong>
                          </div>
                          <div className="ops-capacity-track">
                            <div
                              className="ops-capacity-fill fill-green"
                              style={{ width: `${Math.max(8, member.capacityPercent || 0)}%` }}
                            />
                          </div>
                        </div>

                        <div className="ops-member-footer">
                          <span className="ops-member-active-tasks">
                            ⚡ {member.activeCount || 0} in production
                          </span>
                          <button
                            type="button"
                            className="ops-btn-action"
                            onClick={() => {
                              setTaskCreateConfig({
                                initialAssigneeId: member._id || member.id,
                                initialTeam: 'all'
                              })
                              setShowTaskCreateModal(true)
                            }}
                          >
                            <Plus size={12} />
                            <span>Allocate Work</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        })()}

        {/* TAB 3: Daily Task Execution & Work Log */}
        {activeTab === 'tasks' && (
          <div className="ops-tasks-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h4 style={{ margin: 0, fontSize: 16, fontWeight: 750 }}>Interactive Daily Execution Tasks</h4>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                  Submit completion remarks, verify deliveries, and track progress across client accounts
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'inline-flex', gap: 6 }}>
                  <button
                    type="button"
                    className={`ops-filter-btn ${taskTeamFilter === 'all' ? 'active' : ''}`}
                    onClick={() => setTaskTeamFilter('all')}
                  >
                    All Tasks ({tasksList.length})
                  </button>
                  <button
                    type="button"
                    className={`ops-filter-btn ${taskTeamFilter === 'video' ? 'active' : ''}`}
                    onClick={() => setTaskTeamFilter('video')}
                    style={{ borderColor: taskTeamFilter === 'video' ? '#06b6d4' : undefined }}
                  >
                    🎬 Video Team
                  </button>
                  <button
                    type="button"
                    className={`ops-filter-btn ${taskTeamFilter === 'graphic' ? 'active' : ''}`}
                    onClick={() => setTaskTeamFilter('graphic')}
                    style={{ borderColor: taskTeamFilter === 'graphic' ? '#ec4899' : undefined }}
                  >
                    🎨 Graphic Team
                  </button>
                </div>

                <button
                  type="button"
                  className="btn-dash-action"
                  onClick={() => {
                    setTaskCreateConfig({ initialAssigneeId: '', initialTeam: taskTeamFilter !== 'all' ? taskTeamFilter : 'all' })
                    setShowTaskCreateModal(true)
                  }}
                >
                  <Plus size={14} />
                  <span>Allocate Task</span>
                </button>
              </div>
            </div>

            <div className="ops-tasks-list">
              {filteredTasks.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--muted)' }}>
                  <CheckCircle2 size={36} color="#059669" style={{ marginBottom: 12 }} />
                  <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>No tasks matching this filter</div>
                  <p style={{ fontSize: 13, margin: '6px 0 16px' }}>Ready to dispatch new assignments for this team.</p>
                  <button
                    type="button"
                    className="btn-dash-primary"
                    onClick={() => {
                      setTaskCreateConfig({ initialAssigneeId: '', initialTeam: taskTeamFilter !== 'all' ? taskTeamFilter : 'all' })
                      setShowTaskCreateModal(true)
                    }}
                  >
                    + Allocate New Task
                  </button>
                </div>
              ) : (
                filteredTasks.map(task => {
                  const isDone = task.status === 'completed'
                  return (
                    <div key={task._id} className="ops-task-item">
                      <div className="ops-task-left">
                        <div
                          className={`ops-task-check-icon ${isDone ? 'checked' : ''}`}
                          onClick={() => {
                            if (!isDone) {
                              setCompletionRemarks(prev => ({
                                ...prev,
                                [task._id]: prev[task._id] || 'Verified and posted on schedule.'
                              }))
                            }
                          }}
                        >
                          {isDone ? <Check size={14} strokeWidth={3} /> : <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--border)' }} />}
                        </div>
                        <div className="ops-task-content">
                          <div className="ops-task-title" style={{ textDecoration: isDone ? 'line-through' : 'none', opacity: isDone ? 0.75 : 1 }}>
                            {task.title || task.description}
                          </div>
                          <div className="ops-task-meta">
                            {task.clientId?.name && (
                              <span style={{ fontWeight: 650, color: 'var(--accent)' }}>
                                🏢 {task.clientId.name}
                              </span>
                            )}
                            <span>👤 {task.assigneeId?.username || task.assigneeId?.email || 'Assigned'}</span>
                            <span style={{ textTransform: 'capitalize' }}>
                              Priority: <strong>{task.priority || 'Normal'}</strong>
                            </span>
                            {isDone && task.completionRemark && (
                              <span style={{ color: '#059669', fontStyle: 'italic' }}>
                                ✓ Remark: "{task.completionRemark}"
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="ops-task-right">
                        {!isDone ? (
                          <div className="ops-remark-form">
                            <input
                              type="text"
                              className="ops-remark-input"
                              placeholder="Add completion remark / link..."
                              value={completionRemarks[task._id] || ''}
                              onChange={e => setCompletionRemarks({ ...completionRemarks, [task._id]: e.target.value })}
                            />
                            <button
                              type="button"
                              className="ops-btn-action btn-post-toggle"
                              disabled={submittingTasks[task._id]}
                              onClick={() => handleCompleteTask(task)}
                            >
                              {submittingTasks[task._id] ? 'Saving...' : 'Submit Done'}
                            </button>
                          </div>
                        ) : (
                          <span className="ops-status-badge status-published">
                            <Check size={12} strokeWidth={2.6} />
                            <span>Done</span>
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 4: Critical Blockers & Alerts Stream */}
        {activeTab === 'blockers' && (
          <div className="ops-blockers-stream">
            <div style={{ marginBottom: 12 }}>
              <h4 style={{ margin: 0, fontSize: 16, fontWeight: 750 }}>Operational Alerts & Risk Stream</h4>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                Active roadblocks, creative revision requests, and pacing warnings across the 100-client roster
              </p>
            </div>

            {blockers.map(b => (
              <div key={b.id} className={`ops-blocker-card type-${b.type}`}>
                <div className="ops-blocker-left">
                  <div className="ops-blocker-icon-wrap">
                    <AlertTriangle size={18} strokeWidth={2.4} />
                  </div>
                  <div className="ops-blocker-text">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="ops-blocker-title">{b.title}</span>
                      <span className="ops-tier-tag tier-enterprise">{b.clientName}</span>
                    </div>
                    <div className="ops-blocker-desc">{b.desc}</div>
                  </div>
                </div>

                <div className="ops-blocker-actions">
                  {b.isAssignTrigger ? (
                    <button
                      type="button"
                      className="btn-dash-primary"
                      onClick={() => {
                        setDispatchForm(prev => ({
                          ...prev,
                          clientName: b.clientName,
                          title: 'Net Metering Explainer Carousel'
                        }))
                        setShowDispatchModal(true)
                      }}
                    >
                      <Plus size={14} />
                      <span>{b.actionLabel}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-dash-action"
                      onClick={() => navigate(b.actionRoute)}
                    >
                      <ArrowUpRight size={14} />
                      <span>{b.actionLabel}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="ops-btn-action"
                    onClick={() => setBlockers(prev => prev.filter(item => item.id !== b.id))}
                    title="Dismiss alert"
                  >
                    <Check size={12} />
                    <span>Acknowledge</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 5: Ace AI Operational Standup Audit */}
        {activeTab === 'standup' && (
          <div className="ops-standup-card">
            <div className="ops-standup-header">
              <div className="ops-standup-title-block">
                <div className="ops-claude-badge-big">
                  <Sparkles size={16} strokeWidth={2.6} />
                  <span>Ace AI Standup Auditor</span>
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 18, fontWeight: 750 }}>Morning Agency Operations Briefing</h3>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>Audit synthesized across 100 client accounts and 9 specialists</span>
                </div>
              </div>

              <button
                type="button"
                className="btn-dash-primary"
                onClick={() => window.dispatchEvent(new CustomEvent('ace-ai:open'))}
              >
                <span>Open Ask Ace AI →</span>
              </button>
            </div>

            <div className="ops-standup-sections">
              <div className="ops-standup-box">
                <div className="ops-standup-box-title">
                  <Zap size={16} color="#059669" />
                  <span>Delivery Velocity: 88% on Schedule</span>
                </div>
                <p className="ops-standup-box-p">
                  82 of today's 100 accounts have deliverables either published or queued on schedule. The short-form video team is pacing 14% faster than yesterday's shift.
                </p>
              </div>

              <div className="ops-standup-box">
                <div className="ops-standup-box-title">
                  <AlertTriangle size={16} color="#d97706" />
                  <span>Bottleneck Alert: Video & Reels Queue</span>
                </div>
                <p className="ops-standup-box-p">
                  David Kim has 9 video edits today (near capacity). Luxe Apparel revision request creates risk for the 11:30 AM slot. Recommend delegating evening cut to Priya.
                </p>
              </div>

              <div className="ops-standup-box">
                <div className="ops-standup-box-title">
                  <TrendingUp size={16} color="#0284c7" />
                  <span>High-Performing Ad Scaling Opportunity</span>
                </div>
                <p className="ops-standup-box-p">
                  Urban Bites and SaaS Flow ad sets are producing 4.2x ROAS. Daily budget pacing allows scaling by 20% without CPL penalty.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 8 }}>
              <button
                type="button"
                className="btn-dash-action"
                onClick={() => navigate('/approvals')}
              >
                <CheckSquare size={14} color="#f59e0b" />
                <span>Expedite Pending Sign-offs</span>
              </button>
              <button
                type="button"
                className="btn-dash-action"
                onClick={() => navigate('/analytics')}
              >
                <TrendingUp size={14} color="#059669" />
                <span>Scale High-ROAS Ad Budgets</span>
              </button>
              <button
                type="button"
                className="btn-dash-action"
                onClick={() => navigate('/messages')}
              >
                <MessageSquare size={14} color="#8b5cf6" />
                <span>Message Overdue Clients</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* 6. Dispatch Deliverable / Task Modal */}
      {showDispatchModal && (
        <div className="ops-modal-backdrop" onClick={() => setShowDispatchModal(false)}>
          <div className="ops-modal" onClick={e => e.stopPropagation()}>
            <div className="ops-modal-header">
              <h3>+ Dispatch Deliverable or Operational Task</h3>
              <button
                type="button"
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4 }}
                onClick={() => setShowDispatchModal(false)}
              >
                <X size={18} color="var(--muted)" />
              </button>
            </div>

            <form onSubmit={handleDispatchSubmit}>
              <div className="ops-modal-body">
                <div className="ops-form-group">
                  <label>Client Account</label>
                  <select
                    className="ops-form-select"
                    value={dispatchForm.clientId}
                    onChange={e => {
                      const c = clients.find(item => String(item._id || item.id) === String(e.target.value))
                      setDispatchForm({
                        ...dispatchForm,
                        clientId: e.target.value,
                        clientName: c ? c.name : ''
                      })
                    }}
                  >
                    <option value="">Select one of {clients.length || 100} client accounts...</option>
                    {clients.map(c => {
                      const cid = c._id || c.id
                      return (
                        <option key={cid} value={cid}>
                          {c.name} {c.tier ? `(${c.tier})` : ''}
                        </option>
                      )
                    })}
                    <option value="custom">Other / Ace Digital Marketing</option>
                  </select>
                </div>

                <div className="ops-form-group">
                  <label>Deliverable / Task Title</label>
                  <input
                    type="text"
                    className="ops-form-input"
                    placeholder="e.g. Q4 Growth Framework Carousel - 5 Slides"
                    value={dispatchForm.title}
                    onChange={e => setDispatchForm({ ...dispatchForm, title: e.target.value })}
                    required
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div className="ops-form-group">
                    <label>Deliverable / Content Format</label>
                    <select
                      className="ops-form-select"
                      value={dispatchForm.format}
                      onChange={e => {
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
                          'CRM & Automation': 'CRM / Automation'
                        }
                        const socialPlatforms = ['Instagram', 'Meta Ads', 'TikTok', 'LinkedIn', 'YouTube', 'Facebook']
                        let nextPlatform = dispatchForm.platform
                        if (platformMap[fmt]) {
                          if (socialPlatforms.includes(nextPlatform) || Object.values(platformMap).includes(nextPlatform)) {
                            nextPlatform = platformMap[fmt]
                          }
                        } else if (!socialPlatforms.includes(nextPlatform)) {
                          nextPlatform = 'Instagram'
                        }
                        setDispatchForm({ ...dispatchForm, format: fmt, platform: nextPlatform })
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

                  <div className="ops-form-group">
                    <label>Target Platform</label>
                    <select
                      className="ops-form-select"
                      value={dispatchForm.platform}
                      onChange={e => setDispatchForm({ ...dispatchForm, platform: e.target.value })}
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

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div className="ops-form-group">
                    <label>Assigned Specialist (Employees & Dept Heads)</label>
                    <select
                      className="ops-form-select"
                      value={dispatchForm.assigneeId}
                      onChange={e => {
                        const selectedId = e.target.value
                        const matched = specialistOptions.find(u => String(u.id) === String(selectedId))
                        setDispatchForm({
                          ...dispatchForm,
                          assigneeId: selectedId,
                          assigneeName: matched ? matched.name : ''
                        })
                      }}
                    >
                      <option value="">
                        {specialistOptions.length
                          ? 'Select employee or department head...'
                          : 'No employees or department heads found'}
                      </option>
                      {specialistOptions.map(u => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.roleLabel}{u.department ? ` · ${u.department}` : ''})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="ops-form-group">
                    <label>Scheduled Slot</label>
                    <input
                      type="text"
                      className="ops-form-input"
                      placeholder="e.g. 02:30 PM"
                      value={dispatchForm.scheduledTime}
                      onChange={e => setDispatchForm({ ...dispatchForm, scheduledTime: e.target.value })}
                    />
                  </div>
                </div>

                <div className="ops-form-group">
                  <label>Brief & Deliverable Notes</label>
                  <textarea
                    className="ops-form-textarea"
                    rows={3}
                    placeholder="Include key hooks, brand guidelines, or asset link..."
                    value={dispatchForm.notes}
                    onChange={e => setDispatchForm({ ...dispatchForm, notes: e.target.value })}
                  />
                </div>

                {/* File Upload + Google Drive Link */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div className="ops-form-group">
                    <label>Upload File (Auto-pushes to Google Drive if configured)</label>
                    <input
                      type="file"
                      multiple
                      className="ops-form-input"
                      style={{ padding: '7px 10px', fontSize: 12 }}
                      onChange={async e => {
                        const files = Array.from(e.target.files || [])
                        if (!files.length) return
                        setUploadingFiles(true)
                        try {
                          for (const file of files) {
                            const fd = new FormData()
                            fd.append('file', file)
                            const upRes = await authFetch('/api/drive/upload', { method: 'POST', body: fd })
                            if (!upRes.ok) throw new Error('File upload failed')
                            const upData = await upRes.json()
                            if (upData.file) {
                              setDispatchAttachments(prev => [...prev, upData.file])
                            }
                          }
                        } catch (err) {
                          alert(err.message || 'Upload failed')
                        } finally {
                          setUploadingFiles(false)
                          e.target.value = ''
                        }
                      }}
                    />
                    {uploadingFiles && <span style={{ fontSize: 11, color: 'var(--accent)' }}>Uploading...</span>}
                  </div>

                  <div className="ops-form-group">
                    <label>Google Drive / Video Link (Fast Streaming)</label>
                    <input
                      type="url"
                      className="ops-form-input"
                      placeholder="https://drive.google.com/file/d/..."
                      value={dispatchDriveUrl}
                      onChange={e => setDispatchDriveUrl(e.target.value)}
                    />
                  </div>
                </div>

                {dispatchAttachments.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {dispatchAttachments.map((f, idx) => (
                      <span
                        key={idx}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '4px 10px',
                          borderRadius: 999,
                          fontSize: 11.5,
                          background: 'var(--accent-light)',
                          color: 'var(--accent)'
                        }}
                      >
                        <span>📎 {f.originalName || f.filename}</span>
                        <button
                          type="button"
                          onClick={() => setDispatchAttachments(prev => prev.filter((_, i) => i !== idx))}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: 0 }}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="ops-modal-footer">
                <button
                  type="button"
                  className="ops-btn-action"
                  onClick={() => setShowDispatchModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-dash-primary">
                  <Plus size={15} strokeWidth={2.4} />
                  <span>Dispatch into Operations</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. Dedicated Interactive TaskCreate Work Allocation Modal */}
      {showTaskCreateModal && (
        <div className="ops-modal-backdrop" onClick={() => setShowTaskCreateModal(false)}>
          <div className="modal-content task-modal-wrapper" onClick={e => e.stopPropagation()}>
            <TaskCreate
              clients={clients}
              users={teamUsers}
              initialAssigneeId={taskCreateConfig.initialAssigneeId}
              initialTeam={taskCreateConfig.initialTeam}
              onClose={() => setShowTaskCreateModal(false)}
              onCreated={() => {
                setShowTaskCreateModal(false)
                loadOperationsData()
              }}
            />
          </div>
        </div>
      )}

      {/* 8. Reallocate / Shift Task Modal */}
      {reassignModal.show && (
        <div className="ops-modal-backdrop" onClick={() => setReassignModal({ show: false, task: null, currentAssignee: null, newAssigneeId: '', reason: '', submitting: false })}>
          <div className="ops-modal" style={{ maxWidth: 480 }} onClick={e => e.stopPropagation()}>
            <div className="ops-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ArrowRightLeft size={18} color="var(--accent)" />
                <h3 style={{ margin: 0, fontSize: 16 }}>Reallocate Task</h3>
              </div>
              <button
                type="button"
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4 }}
                onClick={() => setReassignModal({ show: false, task: null, currentAssignee: null, newAssigneeId: '', reason: '', submitting: false })}
              >
                <X size={18} color="var(--muted)" />
              </button>
            </div>

            <form onSubmit={handleReassignSubmit}>
              <div className="ops-modal-body">
                <div style={{ padding: '10px 12px', background: 'var(--card-2)', borderRadius: 8, border: '1px solid var(--border)', marginBottom: 14 }}>
                  <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600, textTransform: 'uppercase' }}>Selected Task</div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)', marginTop: 2 }}>
                    {reassignModal.task?.title || reassignModal.task?.description}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 4 }}>
                    Current Assignee: <strong style={{ color: 'var(--text)' }}>{reassignModal.currentAssignee?.name || 'Assigned Specialist'}</strong> ({reassignModal.currentAssignee?.department || 'Operations'})
                  </div>
                </div>

                <div className="ops-form-group">
                  <label>Reassign To Specialist</label>
                  <select
                    className="ops-form-select"
                    value={reassignModal.newAssigneeId}
                    onChange={e => setReassignModal(prev => ({ ...prev, newAssigneeId: e.target.value }))}
                    required
                  >
                    <option value="">Select teammate to take over...</option>
                    {teamUsers.filter(u => String(u._id || u.id) !== String(reassignModal.currentAssignee?.id || reassignModal.currentAssignee?._id)).map(u => {
                      const d = String(u.department || '')
                      const isVid = d.toLowerCase().includes('video')
                      const isGfx = d.toLowerCase().includes('graphic') || d.toLowerCase().includes('design')
                      const badge = isVid ? '🎬 Video Team' : isGfx ? '🎨 Graphic Team' : (d || 'Team')
                      return (
                        <option key={u._id || u.id} value={u._id || u.id}>
                          {u.fullName || u.username} ({badge})
                        </option>
                      )
                    })}
                  </select>
                </div>

                <div className="ops-form-group">
                  <label>Reason for Reallocation (Optional)</label>
                  <input
                    type="text"
                    className="ops-form-input"
                    placeholder="e.g. Workload balancing / Specialist availability"
                    value={reassignModal.reason}
                    onChange={e => setReassignModal(prev => ({ ...prev, reason: e.target.value }))}
                  />
                </div>
              </div>

              <div className="ops-modal-footer">
                <button
                  type="button"
                  className="ops-btn-action"
                  onClick={() => setReassignModal({ show: false, task: null, currentAssignee: null, newAssigneeId: '', reason: '', submitting: false })}
                  disabled={reassignModal.submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-dash-primary"
                  disabled={!reassignModal.newAssigneeId || reassignModal.submitting}
                >
                  <ArrowRightLeft size={14} />
                  <span>{reassignModal.submitting ? 'Reallocating...' : 'Confirm Reallocation'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
