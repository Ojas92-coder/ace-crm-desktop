import React, { useState, useEffect, useRef } from 'react'
import { authFetch } from '../utils/api'
import { useNavigate } from 'react-router-dom'
import {
  Sparkles,
  Maximize2,
  Settings,
  Trash2,
  X,
  Send,
  Zap,
  BarChart3,
  AlertTriangle,
  CheckSquare,
  ShieldCheck,
  Users,
  CornerDownLeft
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

export default function ClaudeCopilotDrawer() {
  const navigate = useNavigate()
  const [isOpen, setIsOpen] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [loading, setLoading] = useState(false)
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: `### ✦ Hello! I'm Claude, your Executive CRM Agent.
I can manage your entire AgencyFlow operations end-to-end:
- **Tasks:** Create, reassign, update deadlines, and prioritize.
- **Approvals:** Review client deliverables and make decision sign-offs.
- **Clients:** Onboard new accounts, inspect health metrics, and send messages.
- **Intelligence:** Provide live standup summaries and audit overdue bottlenecks.

What would you like me to accomplish for you today?`,
      actions: []
    }
  ])

  const [agentStatus, setAgentStatus] = useState(null)
  const [showSettings, setShowSettings] = useState(false)
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [workspaceIdInput, setWorkspaceIdInput] = useState('')
  const [keySaveMessage, setKeySaveMessage] = useState(null)

  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)

  // Fetch status on mount
  useEffect(() => {
    checkStatus()
  }, [])

  // Auto-scroll when messages update
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, isOpen, loading])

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
      } else if (e.key === 'Escape' && isOpen && !showSettings) {
        setIsOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, showSettings])

  async function checkStatus() {
    try {
      const res = await authFetch('/api/claude/status')
      if (res.ok) {
        const data = await res.json()
        setAgentStatus(data)
      }
    } catch (err) {
      console.warn('Claude status check skipped', err)
    }
  }

  async function handleSendMessage(customPrompt) {
    const textToSend = (customPrompt || prompt).trim()
    if (!textToSend || loading) return

    setPrompt('')
    const newHistory = [...messages, { role: 'user', content: textToSend }]
    setMessages(newHistory)
    setLoading(true)

    try {
      const res = await authFetch('/api/claude/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: textToSend,
          history: messages.slice(-6)
        })
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.message || 'Claude failed to respond')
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
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: `> ⚠️ **Error:** ${err.message || 'Could not communicate with Claude AI.'}\n\nPlease verify your network or check your API key settings.`,
          actions: []
        }
      ])
    } finally {
      setLoading(false)
      setTimeout(() => inputRef.current?.focus(), 80)
    }
  }

  async function saveApiKey(e) {
    e.preventDefault()
    if (!apiKeyInput.trim()) return

    setKeySaveMessage({ type: 'loading', text: 'Validating key...' })
    try {
      const res = await authFetch('/api/claude/key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: apiKeyInput.trim(),
          workspaceId: workspaceIdInput.trim()
        })
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Key validation failed')

      setKeySaveMessage({ type: 'success', text: data.message })
      setApiKeyInput('')
      setWorkspaceIdInput('')
      await checkStatus()
      setTimeout(() => {
        setShowSettings(false)
        setKeySaveMessage(null)
      }, 1500)
    } catch (err) {
      setKeySaveMessage({ type: 'error', text: err.message })
    }
  }

  const promptCapsules = [
    { label: '📊 Daily Standup Briefing', query: 'Give me a complete daily standup briefing for our agency CRM.' },
    { label: '🚨 Audit Overdue Tasks', query: 'Find all overdue tasks and list recommendations to resolve them.' },
    { label: '✍️ Create Launch Task', query: 'Create a high priority task titled "Review Q3 Ad Copy & Creative" for our primary client with due date in 3 days.' },
    { label: '🛡️ Pending Approvals', query: 'List all deliverables awaiting approval.' },
    { label: '👥 Team Capacity', query: 'Show all workforce team members and their active workloads.' }
  ]

  return (
    <>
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
        <span className="copilot-btn-text">Ace AI</span>
        <kbd className="copilot-kbd-pill">⌘K</kbd>
        <span className="copilot-beacon-dot"></span>
      </button>

      {/* Slide-Out AI Copilot Drawer */}
      <div className={`claude-drawer-backdrop ${isOpen ? 'visible' : ''}`} onClick={() => setIsOpen(false)}>
        <aside
          className={`claude-drawer-container ${isOpen ? 'open' : ''}`}
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="claude-drawer-header">
            <div className="claude-header-brand">
              <div className="claude-avatar-halo">
                <Sparkles size={16} strokeWidth={2.4} className="claude-logo-glyph" />
              </div>
              <div className="claude-header-copy">
                <div className="claude-title-row">
                  <h3>Ace AI</h3>
                  <span className="claude-model-badge">
                    {agentStatus?.configured ? 'Claude 3.5 Sonnet' : 'CRM Dispatcher'}
                  </span>
                </div>
                <div className="claude-status-line">
                  <span className={`status-indicator ${agentStatus?.configured ? 'online' : 'ready'}`}></span>
                  <span>{agentStatus?.configured ? 'Anthropic API Connected' : 'End-to-End Ready (Local)'}</span>
                </div>
              </div>
            </div>

            <div className="claude-header-actions">
              <button
                type="button"
                className="drawer-icon-btn"
                onClick={() => {
                  setIsOpen(false)
                  navigate('/claude')
                }}
                title="Open Fullscreen Command Center"
              >
                <Maximize2 size={15} strokeWidth={2.2} />
              </button>
              <button
                type="button"
                className={`drawer-icon-btn ${showSettings ? 'active' : ''}`}
                onClick={() => setShowSettings(!showSettings)}
                title="Configure Anthropic API Key"
              >
                <Settings size={15} strokeWidth={2.2} />
              </button>
              <button
                type="button"
                className="drawer-icon-btn"
                onClick={() => {
                  if (window.confirm('Clear conversation history?')) {
                    setMessages([
                      {
                        role: 'assistant',
                        content: '### Conversation Reset\nAce AI is ready. How can I help you manage the CRM?',
                        actions: []
                      }
                    ])
                  }
                }}
                title="Reset Chat"
              >
                <Trash2 size={15} strokeWidth={2.2} />
              </button>
              <button
                type="button"
                className="drawer-icon-btn close-btn"
                onClick={() => setIsOpen(false)}
                title="Close Drawer (ESC)"
              >
                <X size={16} strokeWidth={2.2} />
              </button>
            </div>
          </div>

          {/* Settings Overlay Drawer Panel */}
          {showSettings && (
            <div className="claude-settings-panel">
              <div className="settings-panel-head">
                <h4>Anthropic Claude API Configuration</h4>
                <button type="button" onClick={() => setShowSettings(false)}>✕</button>
              </div>
              <p className="settings-desc">
                Connect your Anthropic API Key to activate Claude 3.5 Sonnet's full multi-turn autonomous tool execution.
              </p>

              <form onSubmit={saveApiKey} className="settings-form">
                <label className="settings-input-label">Anthropic API Key</label>
                <input
                  type="password"
                  className="settings-key-input"
                  placeholder="sk-ant-api03-..."
                  value={apiKeyInput}
                  onChange={e => setApiKeyInput(e.target.value)}
                />
                <label className="settings-input-label" style={{ marginTop: 6 }}>
                  Workspace ID <span style={{ opacity: 0.6, textTransform: 'none', fontWeight: 400 }}>(Optional - only if unscoped)</span>
                </label>
                <input
                  type="text"
                  className="settings-key-input"
                  placeholder="wrkspc_..."
                  value={workspaceIdInput}
                  onChange={e => setWorkspaceIdInput(e.target.value)}
                />
                {agentStatus?.maskedKey && (
                  <span className="current-key-note">
                    Current active key: <code>{agentStatus.maskedKey}</code>
                  </span>
                )}
                {keySaveMessage && (
                  <div className={`settings-msg ${keySaveMessage.type}`}>
                    {keySaveMessage.text}
                  </div>
                )}
                <div className="settings-actions">
                  <button type="button" className="btn-secondary" onClick={() => setShowSettings(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary" disabled={!apiKeyInput.trim()}>
                    Save & Activate
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Quick Prompt Capsule Bar */}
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

          {/* Messages Viewport */}
          <div className="claude-messages-feed">
            {messages.map((msg, i) => (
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
            ))}

            {loading && (
              <div className="claude-message-row assistant">
                <div className="claude-msg-avatar pulsing">✦</div>
                <div className="claude-bubble-wrapper">
                  <div className="claude-message-bubble loading-shimmer">
                    <span className="typing-dot"></span>
                    <span className="typing-dot"></span>
                    <span className="typing-dot"></span>
                    <span className="loading-label">Claude is analyzing CRM & executing actions...</span>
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
                placeholder="Ask Claude to create tasks, approve items, query clients..."
                value={prompt}
                onChange={e => setPrompt(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSendMessage()
                  }
                }}
                rows={1}
                disabled={loading}
              />
              <button
                type="submit"
                className="claude-send-btn"
                disabled={loading || !prompt.trim()}
                title="Send instruction to Claude (Enter)"
              >
                {loading ? <span className="send-spinner"></span> : <Send size={14} strokeWidth={2.4} />}
              </button>
            </form>
            <div className="claude-footer-hints">
              <span>Press <kbd>Enter</kbd> to send, <kbd>Shift + Enter</kbd> for new line</span>
              <span className="mode-tag">{agentStatus?.configured ? '✦ 3.5 Sonnet' : '✦ CRM Agent'}</span>
            </div>
          </div>
        </aside>
      </div>
    </>
  )
}
