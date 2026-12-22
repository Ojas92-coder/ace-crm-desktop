import React, { useState, useEffect, useRef } from 'react'
import { authFetch } from '../utils/api'
import { getAuth } from '../utils/auth'
import {
  Sparkles,
  ChevronRight,
  ChevronLeft,
  History,
  Plus,
  Trash2,
  X,
  Send,
  Square,
  BarChart3,
  AlertTriangle,
  CheckSquare,
  Users,
} from 'lucide-react'
import './claude-copilot.css'

// Helper to render markdown-like formatting cleanly without heavy dependencies
function renderClaudeMarkdown(text) {
  if (!text) return ''

  // Split into lines for table & block formatting
  const lines = text.split('\n')
  const elements = []
  let inTable = false
  let tableHeaders = []
  let tableRows = []
  let keyIdx = 0

  const flushTable = () => {
    if (tableHeaders.length > 0 || tableRows.length > 0) {
      elements.push(
        <div className="claude-table-wrapper" key={`tbl-${keyIdx++}`}>
          <table className="claude-table">
            {tableHeaders.length > 0 && (
              <thead>
                <tr>
                  {tableHeaders.map((th, i) => (
                    <th key={i}>{parseInline(th)}</th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {tableRows.map((tr, rIdx) => (
                <tr key={rIdx}>
                  {tr.map((td, cIdx) => (
                    <td key={cIdx}>{parseInline(td)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
      tableHeaders = []
      tableRows = []
      inTable = false
    }
  }

  const parseInline = (str) => {
    if (!str) return ''
    // Parse bold, code chips, badges
    const parts = []
    let remaining = str

    // Simple regex replacements for bold and inline code
    const regex = /(\*\*.*?\*\*|`.*?`|\[✓.*?\]|\[🚨.*?\]|\[🟡.*?\]|\[🛡️.*?\])/g
    let match
    let lastIndex = 0

    while ((match = regex.exec(str)) !== null) {
      if (match.index > lastIndex) {
        parts.push(str.substring(lastIndex, match.index))
      }
      const token = match[0]
      if (token.startsWith('**') && token.endsWith('**')) {
        parts.push(<strong key={match.index}>{token.slice(2, -2)}</strong>)
      } else if (token.startsWith('`') && token.endsWith('`')) {
        parts.push(<code key={match.index} className="claude-inline-code">{token.slice(1, -1)}</code>)
      } else if (token.startsWith('[') && token.endsWith(']')) {
        parts.push(<span key={match.index} className="claude-badge-token">{token.slice(1, -1)}</span>)
      }
      lastIndex = regex.lastIndex
    }

    if (lastIndex < str.length) {
      parts.push(str.substring(lastIndex))
    }

    return parts.length > 0 ? parts : str
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    // Table rows: | col1 | col2 |
    if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
      const cells = line
        .trim()
        .slice(1, -1)
        .split('|')
        .map(c => c.trim())

      // Check if separator row (---)
      if (cells.every(c => c.replace(/[: -]/g, '').length === 0)) {
        continue
      }

      if (!inTable) {
        inTable = true
        tableHeaders = cells
      } else {
        tableRows.push(cells)
      }
      continue
    } else if (inTable) {
      flushTable()
    }

    // Headings
    if (line.startsWith('### ')) {
      elements.push(<h4 key={`h3-${keyIdx++}`} className="claude-h4">{parseInline(line.slice(4))}</h4>)
    } else if (line.startsWith('## ')) {
      elements.push(<h3 key={`h2-${keyIdx++}`} className="claude-h3">{parseInline(line.slice(3))}</h3>)
    } else if (line.startsWith('> ')) {
      elements.push(<blockquote key={`bq-${keyIdx++}`} className="claude-blockquote">{parseInline(line.slice(2))}</blockquote>)
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      elements.push(
        <li key={`li-${keyIdx++}`} className="claude-bullet-item">
          <span className="bullet-dot">▪</span>
          <span>{parseInline(line.slice(2))}</span>
        </li>
      )
    } else if (line.trim() === '---') {
      elements.push(<hr key={`hr-${keyIdx++}`} className="claude-divider" />)
    } else if (line.trim().length > 0) {
      elements.push(<p key={`p-${keyIdx++}`} className="claude-paragraph">{parseInline(line)}</p>)
    }
  }

  flushTable()
  return elements
}

function getSessionsStorageKey() {
  const user = getAuth()?.user
  const uid = user?.id || user?.email || 'default'
  return `ace_ai_sessions_${uid}`
}

function loadSavedSessions() {
  try {
    const raw = localStorage.getItem(getSessionsStorageKey())
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function formatShortTimeAgo(iso) {
  if (!iso) return ''
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime())
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins}m`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h`
  const days = Math.floor(hrs / 24)
  return `${days}d`
}

function getLoadingLabel(messages) {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content || ''
  const text = lastUser.toLowerCase()
  const isCrm = /crm|task|client|approval|overdue|brief|standup|team|workload|attendance|leave|lead|board|audit|assign|pending/.test(text)
  return isCrm ? 'Checking CRM data...' : 'Thinking...'
}

export default function ClaudeCopilotDrawer() {
  const [isOpen, setIsOpen] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [loading, setLoading] = useState(false)
  const [sessions, setSessions] = useState(() => loadSavedSessions())
  const [activeSessionId, setActiveSessionId] = useState(() => `sess_${Date.now()}`)
  const [messages, setMessages] = useState([])
  const [showHistory, setShowHistory] = useState(false)
  const [showAllHistory, setShowAllHistory] = useState(false)
  const [drawerWidth, setDrawerWidth] = useState(() => {
    const saved = Number(localStorage.getItem('ace_ai_drawer_width') || 460)
    return Number.isFinite(saved) && saved >= 360 ? saved : 460
  })
  const [isResizing, setIsResizing] = useState(false)

  const [agentStatus, setAgentStatus] = useState(null)
  const [selectedModel, setSelectedModel] = useState(
    () => localStorage.getItem('ace_ai_selected_model') || 'gemini-2.5-flash'
  )

  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)
  const abortControllerRef = useRef(null)

  // Fetch status on mount
  useEffect(() => {
    checkStatus()
  }, [])

  // Listen for global Ace AI open/toggle events (from Sidebar & page buttons)
  useEffect(() => {
    const handleOpen = (ev) => {
      setIsOpen(true)
      const incomingPrompt = ev?.detail?.prompt ? String(ev.detail.prompt).trim() : ''
      if (incomingPrompt) {
        setPrompt(incomingPrompt)
        if (ev?.detail?.autoSubmit) {
          setTimeout(() => handleSendMessage(incomingPrompt), 120)
        }
      }
      setTimeout(() => inputRef.current?.focus(), 140)
    }
    const handleToggle = () => {
      setIsOpen((prev) => {
        const next = !prev
        if (next) setTimeout(() => inputRef.current?.focus(), 140)
        return next
      })
    }
    window.addEventListener('ace-ai:open', handleOpen)
    window.addEventListener('ace-ai:toggle', handleToggle)
    window.addEventListener('ace-ai:status-refresh', checkStatus)
    return () => {
      window.removeEventListener('ace-ai:open', handleOpen)
      window.removeEventListener('ace-ai:toggle', handleToggle)
      window.removeEventListener('ace-ai:status-refresh', checkStatus)
    }
  }, [])

  // Drag-resize handler on left edge of drawer
  function startResize(e) {
    e.preventDefault()
    setIsResizing(true)
    const onMouseMove = (moveEvt) => {
      const maxWidth = Math.max(480, Math.floor(window.innerWidth * 0.85))
      const nextWidth = Math.min(maxWidth, Math.max(360, window.innerWidth - moveEvt.clientX))
      setDrawerWidth(nextWidth)
    }
    const onMouseUp = () => {
      setIsResizing(false)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
  }

  useEffect(() => {
    localStorage.setItem('ace_ai_drawer_width', String(drawerWidth))
  }, [drawerWidth])

  // Auto-save current session messages to ChatGPT-style history
  useEffect(() => {
    if (!messages || messages.length === 0) return
    const firstUser = messages.find((m) => m.role === 'user')?.content || 'New Conversation'
    const title = firstUser.replace(/\s+/g, ' ').trim().slice(0, 52)
    const now = new Date().toISOString()

    setSessions((prev) => {
      const existing = prev.find((s) => s.id === activeSessionId)
      const updatedSession = {
        id: activeSessionId,
        title: title || existing?.title || 'New Conversation',
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        messages,
      }
      const next = [updatedSession, ...prev.filter((s) => s.id !== activeSessionId)].slice(0, 40)
      try {
        localStorage.setItem(getSessionsStorageKey(), JSON.stringify(next))
      } catch {}
      return next
    })
  }, [messages, activeSessionId])

  function handleNewChat() {
    setActiveSessionId(`sess_${Date.now()}`)
    setMessages([])
    setShowHistory(false)
    setTimeout(() => inputRef.current?.focus(), 80)
  }

  function handleSelectSession(session) {
    setActiveSessionId(session.id)
    setMessages(Array.isArray(session.messages) ? session.messages : [])
    setShowHistory(false)
    setTimeout(() => inputRef.current?.focus(), 80)
  }

  function handleDeleteSession(e, sessionId) {
    e.stopPropagation()
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== sessionId)
      try {
        localStorage.setItem(getSessionsStorageKey(), JSON.stringify(next))
      } catch {}
      return next
    })
    if (sessionId === activeSessionId) {
      setActiveSessionId(`sess_${Date.now()}`)
      setMessages([])
    }
  }

  // Auto-scroll when messages update
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, isOpen, loading])

  // Auto-grow prompt textarea height with new lines / Shift+Enter (up to ~15 lines)
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(320, Math.max(44, el.scrollHeight))}px`
  }, [prompt, isOpen])

  // Global Keyboard Shortcut: Cmd+K / Ctrl+K to toggle Claude Copilot
  useEffect(() => {
    function handleKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setIsOpen(prev => {
          const next = !prev
          if (next) {
            setTimeout(() => inputRef.current?.focus(), 150)
          }
          return next
        })
      } else if (e.key === 'Escape' && isOpen) {
        setIsOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen])

  async function checkStatus() {
    try {
      const res = await authFetch('/api/claude/status')
      if (res.ok) {
        const data = await res.json()
        setAgentStatus(data)
        const list = Array.isArray(data?.availableModels) ? data.availableModels : []
        if (list.length > 0) {
          setSelectedModel((curr) => {
            const exists = list.some((m) => m.id === curr)
            const next = exists ? curr : list[0].id
            localStorage.setItem('ace_ai_selected_model', next)
            return next
          })
        }
      }
    } catch (err) {
      console.warn('Ace AI status check skipped', err)
    }
  }

  function handleStopGeneration() {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
    setLoading(false)
    setTimeout(() => inputRef.current?.focus(), 80)
  }

  async function handleSendMessage(customPrompt) {
    const textToSend = (customPrompt || prompt).trim()
    if (!textToSend || loading) return

    setPrompt('')
    const newHistory = [...messages, { role: 'user', content: textToSend }]
    setMessages(newHistory)
    setLoading(true)

    const controller = new AbortController()
    abortControllerRef.current = controller

    try {
      const res = await authFetch('/api/claude/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: textToSend,
          history: messages.slice(-6),
          model: selectedModel,
        })
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.message || 'Ace AI failed to respond')
      }

      const data = await res.json()
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: data.reply,
          actions: data.actions || []
        }
      ])

      // If an action was executed (e.g. task created/updated), re-check status
      if (data.actions && data.actions.length > 0) {
        checkStatus()
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        setMessages(prev => [
          ...prev,
          {
            role: 'assistant',
            content: '⏹️ *Response stopped.*',
            actions: []
          }
        ])
      } else {
        setMessages(prev => [
          ...prev,
          {
            role: 'assistant',
            content: `> ⚠️ **Error:** ${err.message || 'Could not communicate with Ace AI.'}\n\nPlease verify your network or check Integrations Hub.`,
            actions: []
          }
        ])
      }
    } finally {
      abortControllerRef.current = null
      setLoading(false)
      setTimeout(() => inputRef.current?.focus(), 80)
    }
  }

  const starterCards = [
    {
      icon: BarChart3,
      color: '#6366f1',
      title: 'Daily Standup',
      sub: 'Live client, task & approval brief',
      query: 'Give me a complete daily standup briefing for our agency CRM.',
    },
    {
      icon: AlertTriangle,
      color: '#ef4444',
      title: 'Overdue Audit',
      sub: 'Find delayed items & action plan',
      query: 'Find all overdue tasks and list recommendations to resolve them.',
    },
    {
      icon: CheckSquare,
      color: '#10b981',
      title: 'Pending Approvals',
      sub: 'Review deliverables awaiting sign-off',
      query: 'List all deliverables awaiting approval.',
    },
    {
      icon: Users,
      color: '#8b5cf6',
      title: 'Team Capacity',
      sub: 'Check specialist workloads & balance',
      query: 'Show all workforce team members and their active workloads.',
    },
  ]

  const promptCapsules = [
    { label: '📊 Daily Standup Briefing', query: 'Give me a complete daily standup briefing for our agency CRM.' },
    { label: '🚨 Audit Overdue Tasks', query: 'Find all overdue tasks and list recommendations to resolve them.' },
    { label: '✍️ Create Launch Task', query: 'Create a high priority task titled "Review Q3 Ad Copy & Creative" for our primary client with due date in 3 days.' },
    { label: '🛡️ Pending Approvals', query: 'List all deliverables awaiting approval.' },
    { label: '👥 Team Capacity', query: 'Show all workforce team members and their active workloads.' }
  ]

  return (
    <>
      {/* ✦ Right-Edge Collapse/Expand Tab (<) when drawer is hidden */}
      {!isOpen && (
        <button
          type="button"
          className={`ace-ai-edge-tab ${loading ? 'working' : ''}`}
          onClick={() => {
            setIsOpen(true)
            setTimeout(() => inputRef.current?.focus(), 140)
          }}
          title={loading ? 'Ace AI is working in background — click to expand' : 'Expand Ask Ace AI'}
          aria-label="Expand Ask Ace AI"
        >
          <ChevronLeft size={16} strokeWidth={2.5} />
          {loading && <span className="ace-ai-edge-dot" />}
        </button>
      )}

      {/* ✦ Omnipresent Floating Copilot Trigger */}
      <button
        type="button"
        className={`claude-copilot-floating-btn ${isOpen ? 'active' : ''}`}
        onClick={() => {
          setIsOpen(!isOpen)
          if (!isOpen) setTimeout(() => inputRef.current?.focus(), 120)
        }}
        title="Open Ace AI CRM Agent (⌘K)"
        aria-label="Open Ace AI CRM Agent"
      >
        <span className="copilot-sparkle-icon">
          <Sparkles size={15} strokeWidth={2.4} />
        </span>
        <span className="copilot-btn-text">{loading && !isOpen ? 'Ace AI Working...' : 'Ace AI'}</span>
        <kbd className="copilot-kbd-pill">⌘K</kbd>
        <span className="copilot-beacon-dot"></span>
      </button>

      {/* Slide-Out AI Copilot Drawer (Non-blocking: left CRM remains 100% interactive) */}
      <div className={`claude-drawer-backdrop ${isOpen ? 'visible' : ''}`}>
        <aside
          className={`claude-drawer-container ${isOpen ? 'open' : ''} ${isResizing ? 'resizing' : ''}`}
          style={{ width: `${drawerWidth}px` }}
        >
          {/* Left-edge Drag Resize Handle */}
          <div
            className="ace-ai-resize-handle"
            onMouseDown={startResize}
            title="Drag left or right to resize width"
          />

          {/* Header */}
          <div className="claude-drawer-header">
            <div className="claude-header-brand">
              <div className="claude-avatar-halo">
                <Sparkles size={17} strokeWidth={2.4} className="claude-logo-glyph" />
              </div>
              <div className="claude-header-copy">
                <div className="claude-title-row">
                  <h3>Ace AI</h3>
                </div>
                <div className="claude-status-line">
                  <span className={`status-indicator ${agentStatus?.configured ? 'online' : 'ready'}`}></span>
                  <span>{loading ? 'Working in background...' : agentStatus?.configured ? 'Online' : 'Ready'}</span>
                </div>
              </div>
            </div>

            <div className="claude-header-actions">
              <button
                type="button"
                className={`drawer-history-btn ${showHistory ? 'active' : ''}`}
                onClick={() => setShowHistory((s) => !s)}
                title="Chat History (Sessions)"
              >
                <History size={14} strokeWidth={2.2} />
                <span>History{sessions.length > 0 ? ` (${sessions.length})` : ''}</span>
              </button>
              <button
                type="button"
                className="drawer-icon-btn"
                onClick={handleNewChat}
                title="New Chat Session"
              >
                <Plus size={16} strokeWidth={2.3} />
              </button>
              <button
                type="button"
                className="drawer-icon-btn close-btn"
                onClick={() => setIsOpen(false)}
                title="Hide to right edge (AI keeps running)"
                aria-label="Hide Ask Ace AI to right edge"
              >
                <ChevronRight size={17} strokeWidth={2.4} />
              </button>
            </div>
          </div>

          {/* Antigravity-Style Left Slide-Over History Sidebar */}
          {showHistory && (
            <div className="ace-ai-history-overlay" onClick={() => setShowHistory(false)}>
              <div className="ace-ai-history-sidebar" onClick={(e) => e.stopPropagation()}>
                <div className="ace-ai-history-top">
                  <button
                    type="button"
                    className="ace-ai-history-close"
                    onClick={() => setShowHistory(false)}
                    title="Close sidebar"
                  >
                    <X size={15} strokeWidth={2.2} />
                  </button>
                </div>

                <button type="button" className="ace-ai-new-conv-btn" onClick={handleNewChat}>
                  <Plus size={14} strokeWidth={2.2} />
                  <span>New Conversation</span>
                </button>

                <div className="ace-ai-history-section-label">
                  <span>Recent</span>
                  {sessions.length > 0 && <span>{sessions.length}</span>}
                </div>

                {sessions.length === 0 ? (
                  <div className="ace-ai-history-empty">
                    No conversations yet. Start chatting to save your history.
                  </div>
                ) : (
                  <div className="ace-ai-history-list">
                    {(showAllHistory ? sessions : sessions.slice(0, 6)).map((sess) => {
                      const isActive = sess.id === activeSessionId
                      return (
                        <div
                          key={sess.id}
                          role="button"
                          tabIndex={0}
                          className={`ace-ai-history-item ${isActive ? 'active' : ''}`}
                          onClick={() => handleSelectSession(sess)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSelectSession(sess)
                          }}
                        >
                          <span className="ace-ai-history-title">{sess.title || 'New Conversation'}</span>
                          <span className="ace-ai-history-time">
                            {formatShortTimeAgo(sess.updatedAt || sess.createdAt)}
                          </span>
                          <button
                            type="button"
                            className="ace-ai-history-del"
                            onClick={(e) => handleDeleteSession(e, sess.id)}
                            title="Delete conversation"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      )
                    })}
                    {sessions.length > 6 && (
                      <button
                        type="button"
                        className="ace-ai-show-more-btn"
                        onClick={() => setShowAllHistory((v) => !v)}
                      >
                        {showAllHistory ? 'Show Less' : `Show ${sessions.length - 6} More`}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Quick Prompt Capsule Bar (shown during active conversation) */}
          {messages.length > 0 && (
            <div className="claude-prompt-capsules">
              {promptCapsules.map((cap, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="prompt-capsule-chip"
                  onClick={() => handleSendMessage(cap.query)}
                  disabled={loading}
                >
                  {cap.label}
                </button>
              ))}
            </div>
          )}

          {/* Messages Viewport */}
          <div className="claude-messages-feed">
            {messages.length === 0 && !loading ? (
              <div className="ace-ai-welcome-hero">
                <div className="ace-ai-hero-orb">
                  <Sparkles size={26} strokeWidth={2.2} />
                </div>
                <div>
                  <h4>How can Ace AI help you today?</h4>
                  <p>
                    Ask anything about your clients, tasks, approvals, or team workload while you work on the CRM.
                  </p>
                </div>
                <div className="ace-ai-starter-grid">
                  {starterCards.map((card, idx) => {
                    const CardIcon = card.icon
                    return (
                      <button
                        key={idx}
                        type="button"
                        className="ace-ai-starter-card"
                        onClick={() => handleSendMessage(card.query)}
                      >
                        <span className="ace-ai-starter-title">
                          <CardIcon size={14} color={card.color} />
                          <span>{card.title}</span>
                        </span>
                        <span className="ace-ai-starter-sub">{card.sub}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : (
              messages.map((msg, i) => (
                <div key={i} className={`claude-message-row ${msg.role}`}>
                  {msg.role === 'assistant' && (
                    <div className="claude-msg-avatar">✦</div>
                  )}
                  <div className="claude-bubble-wrapper">
                    <div className="claude-message-bubble">
                      {renderClaudeMarkdown(msg.content)}
                    </div>

                    {/* Render executed tool action pills if any */}
                    {msg.actions && msg.actions.length > 0 && (
                      <div className="claude-action-pills-wrap">
                        <span className="action-pills-label">⚡ ACTIONS EXECUTED IN CRM</span>
                        <div className="action-pills-list">
                          {msg.actions.map((act, actIdx) => (
                            <div key={actIdx} className="action-pill-card">
                              <span className="action-badge-name">{act.tool}</span>
                              <span className="action-summary-text">{act.summary}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="claude-message-row assistant">
                <div className="claude-msg-avatar pulsing">✦</div>
                <div className="claude-bubble-wrapper">
                  <div className="claude-message-bubble loading-shimmer">
                    <span className="typing-dot"></span>
                    <span className="typing-dot"></span>
                    <span className="typing-dot"></span>
                    <span className="loading-label">{getLoadingLabel(messages)}</span>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Footer */}
          <div className="claude-drawer-footer">
            <form
              className="claude-input-form"
              onSubmit={e => {
                e.preventDefault()
                handleSendMessage()
              }}
            >
              <textarea
                ref={inputRef}
                className="claude-input-textarea"
                placeholder="Ask Ace AI anything..."
                value={prompt}
                onChange={e => setPrompt(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSendMessage()
                  }
                }}
                rows={2}
                disabled={loading}
              />
              {loading ? (
                <button
                  type="button"
                  className="claude-stop-btn"
                  onClick={handleStopGeneration}
                  title="Stop AI response"
                  aria-label="Stop AI response"
                >
                  <Square size={12} fill="currentColor" strokeWidth={2} />
                </button>
              ) : (
                <button
                  type="submit"
                  className="claude-send-btn"
                  disabled={!prompt.trim()}
                  title="Send instruction to Ask Ace AI (Enter)"
                >
                  <Send size={14} strokeWidth={2.4} />
                </button>
              )}
            </form>
            <div className="claude-footer-hints">
              <div className="ace-ai-model-picker-wrap">
                <select
                  className="ace-ai-model-select"
                  value={selectedModel}
                  onChange={(e) => {
                    const next = e.target.value
                    setSelectedModel(next)
                    localStorage.setItem('ace_ai_selected_model', next)
                  }}
                  disabled={loading}
                  title="Select Ace AI Model"
                >
                  {(agentStatus?.availableModels?.length
                    ? agentStatus.availableModels
                    : [
                        { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
                        { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
                      ]
                  ).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <span className="mode-tag">Enter to send · Shift+Enter new line</span>
            </div>
          </div>
        </aside>
      </div>
    </>
  )
}
