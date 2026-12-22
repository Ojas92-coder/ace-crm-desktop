import React, { useEffect, useState } from 'react'
import { Sparkles, Trash2 } from 'lucide-react'
import { authFetch } from '../utils/api'
import { uploadFileToCrmDrive } from '../utils/driveUpload'
import TaskAttachmentsBar from '../components/TaskAttachmentsBar'
import './task-builder.css'

const DEFAULT_DEPARTMENTS = ['Ad run', 'Video', 'Graphics', 'Social media', 'Website']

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
  const [manualDueDate, setManualDueDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [manualScheduledSlot, setManualScheduledSlot] = useState('')
  const [manualPriority, setManualPriority] = useState('P1')
  const [manualApproval, setManualApproval] = useState('Manager')
  const [manualDriveUrl, setManualDriveUrl] = useState('')
  const [manualAttachments, setManualAttachments] = useState([])
  const [uploadingFiles, setUploadingFiles] = useState(false)
  const [uploadPct, setUploadPct] = useState(0)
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
          setUsers(list.filter((u) => u.is_active !== 0))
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

  async function handleGenerateAi() {
    if (!brief.trim()) {
      setNotice({ type: 'error', text: 'Please enter a brief to break into tasks.' })
      return
    }
    setGenerating(true)
    setNotice(null)
    try {
      const res = await authFetch('/api/claude/task-breakdown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName: selectedClientName,
          source,
          brief: brief.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to generate tasks')
      const rows = (data.tasks || []).map((t, idx) => ({
        localId: `${Date.now()}_${idx}`,
        title: t.title || 'New task',
        department: t.department || deptNames[0],
        assigneeId: t.assigneeId ? String(t.assigneeId) : '',
        dueDate: t.dueDate || new Date().toISOString().slice(0, 10),
        approval: t.approval || 'Manager',
        taskType: t.taskType || 'generic',
      }))
      setSuggestedTasks(rows)
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setGenerating(false)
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

  async function handleAddAllToBoards() {
    const valid = suggestedTasks.filter((t) => String(t.title || '').trim())
    if (valid.length === 0) return
    setSubmittingAi(true)
    setNotice(null)
    try {
      await Promise.all(
        valid.map((t) =>
          authFetch('/api/tasks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              clientId: clientId || null,
              departmentId: resolveDepartmentId(t.department),
              assigneeId: t.assigneeId || null,
              title: t.title.trim(),
              description: brief.trim() || null,
              dueDate: t.dueDate || null,
              taskType: t.approval === 'Manager → Client' ? 'approval' : t.taskType || 'generic',
              requiresCreativeApproval: t.approval !== 'None',
              priority: 'P1',
            }),
          }).then(async (r) => {
            if (!r.ok) {
              const e = await r.json().catch(() => ({}))
              throw new Error(e.error || e.message || 'Failed to create task')
            }
          })
        )
      )
      setNotice({
        type: 'success',
        text: `Added ${valid.length} tasks to department boards & assigned team members.`,
      })
      setSuggestedTasks([])
      setBrief('')
      loadTasksList()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setSubmittingAi(false)
    }
  }

  async function handleManualFileUpload(e) {
    const files = Array.from(e.target.files || [])
    if (!files.length) return
    setUploadingFiles(true)
    setUploadPct(0)
    setNotice(null)
    try {
      const manualClientName = clients.find((c) => String(c.id) === String(manualClientId))?.name || ''
      for (const file of files) {
        const uploaded = await uploadFileToCrmDrive(
          file,
          { clientName: manualClientName, taskTitle: manualTitle.trim() },
          (pct) => setUploadPct(pct)
        )
        if (uploaded) {
          setManualAttachments((prev) => [...prev, uploaded])
        }
      }
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Upload failed' })
    } finally {
      setUploadingFiles(false)
      setUploadPct(0)
      e.target.value = ''
    }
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
    setSubmittingManual(true)
    setNotice(null)
    try {
      const attachmentsPayload = [
        ...manualAttachments,
        ...(manualDriveUrl.trim() ? [{ url: manualDriveUrl.trim(), originalName: 'Google Drive Link', type: 'drive_link' }] : []),
      ]
      const metaSummary = [
        manualDesc.trim(),
        `Format: ${manualFormat} | Platform: ${manualPlatform}${manualScheduledSlot.trim() ? ` | Slot: ${manualScheduledSlot.trim()}` : ''}`,
      ]
        .filter(Boolean)
        .join('\n\n')

      const res = await authFetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: manualClientId && manualClientId !== 'custom' ? manualClientId : null,
          departmentId: resolveDepartmentId(manualDept),
          assigneeId: manualAssigneeId || null,
          title: manualTitle.trim(),
          description: metaSummary || null,
          dueDate: manualDueDate || null,
          priority: manualPriority,
          isEscalation: manualPriority === 'P0',
          taskType: manualApproval === 'Manager → Client' ? 'approval' : inferTaskTypeFromFormat(manualFormat),
          requiresCreativeApproval: manualApproval !== 'None',
          attachments: attachmentsPayload.length ? attachmentsPayload : null,
        }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || d.message || 'Failed to create task')
      setNotice({ type: 'success', text: `Task "${manualTitle.trim()}" dispatched to boards.` })
      setManualTitle('')
      setManualDesc('')
      setManualScheduledSlot('')
      setManualDriveUrl('')
      setManualAttachments([])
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
                  <option value="">Internal / All Clients</option>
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
                      <option key={m.id} value={label}>
                        {label}
                      </option>
                    )
                  })}
                </select>
              </div>
            </div>

            <div className="tb-field">
              <label>Brief</label>
              <textarea
                className="tb-textarea"
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                placeholder="e.g. 3 posts for the New Year sale by Friday — 1 carousel + 2 statics. Offer: 20% off organic boxes. Client approval required before posting."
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
                  {submittingAi ? 'Adding to boards...' : `Add all ${suggestedTasks.length} to boards`}
                </button>
                <button type="button" className="tb-btn-outline" onClick={addBlankSuggestedRow}>
                  + Add a task
                </button>
                <span className="tb-helper">
                  Assignees will receive the task and due date notification automatically.
                </span>
              </div>
            </section>
          )}
        </>
      )}

      {/* MODE 2: MANUAL (All Original Dispatch Fields in Clean Design) */}
      {mode === 'manual' && (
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
              <label>Assigned Specialist (Employees &amp; Dept Heads)</label>
              <select
                className="tb-select"
                value={manualAssigneeId}
                onChange={(e) => setManualAssigneeId(e.target.value)}
              >
                <option value="">Select employee or department head...</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} {u.role ? `(${u.role})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="tb-field">
              <label>Department</label>
              <select
                className="tb-select"
                value={manualDept}
                onChange={(e) => setManualDept(e.target.value)}
              >
                {deptNames.map((dn) => (
                  <option key={dn} value={dn}>
                    {dn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="tb-grid-2">
            <div className="tb-field">
              <label>Due date</label>
              <input
                type="date"
                className="tb-input"
                value={manualDueDate}
                onChange={(e) => setManualDueDate(e.target.value)}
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
              {uploadingFiles && <span className="tb-helper">Uploading to Drive... {uploadPct}%</span>}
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
            <button type="submit" className="tb-btn-primary" disabled={submittingManual || uploadingFiles}>
              {submittingManual ? 'Dispatching...' : 'Dispatch into Operations'}
            </button>
            <span className="tb-helper">
              Task will be added directly to the selected department board and assignee&apos;s My work.
            </span>
          </div>
        </form>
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
                <th>Due</th>
                <th>Priority</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredExistingTasks.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--muted)', padding: 22 }}>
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
                      <td>{t.client_name || 'Internal'}</td>
                      <td>
                        <span className="tb-dept-select" style={{ display: 'inline-block' }}>
                          {t.department_name || 'Operations'}
                        </span>
                      </td>
                      <td>{t.assignee_name || 'Unassigned'}</td>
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
