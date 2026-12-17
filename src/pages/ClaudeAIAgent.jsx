import React, { useState, useEffect, useRef } from 'react'
import {
  Sparkles,
  Bot,
  BarChart3,
  AlertTriangle,
  ShieldCheck,
  Building2,
  Users,
  CheckSquare,
  KeyRound,
  Send,
  CornerDownLeft,
  RefreshCw,
  Copy,
  Check,
  Activity,
  ArrowRight,
  TrendingUp,
  FileText,
  Clock,
  ExternalLink,
  X,
  Zap,
  Flame,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  ChevronDown,
  Info
} from 'lucide-react'
import { authFetch } from '../utils/api'
import './claude-agent.css'

// Advanced Rich Markdown & Table Renderer
function renderRichClaudeContent(text) {
  if (!text) return null

  const lines = text.split('\n')
  const elements = []
  let inTable = false
  let tableHeaders = []
  let tableRows = []
  let keyIdx = 0

  const parseInline = (str) => {
    if (!str) return ''
    const parts = []
    // Match bold-italic (***...***), bold (**...**), italic (*...*), inline code (`...`), and status tokens ([...])
    const regex = /(\*\*\*.*?\*\*\*|\*\*.*?\*\*|\*.*?\*|`.*?`|\[✓.*?\]|\[🚨.*?\]|\[🟡.*?\]|\[🛡️.*?\]|\[.*?\])/g
    let match
    let lastIndex = 0

    while ((match = regex.exec(str)) !== null) {
      if (match.index > lastIndex) {
        parts.push(str.substring(lastIndex, match.index))
      }
      const token = match[0]

      if (token.startsWith('***') && token.endsWith('***') && token.length > 6) {
        parts.push(
          <strong key={`bi-${match.index}`} className="agent-bold-italic">
            <em>{token.slice(3, -3)}</em>
          </strong>
        )
      } else if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
        parts.push(
          <strong key={`b-${match.index}`} className="agent-bold">
            {token.slice(2, -2)}
          </strong>
        )
      } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2 && !token.startsWith('**')) {
        parts.push(
          <em key={`i-${match.index}`} className="agent-italic">
            {token.slice(1, -1)}
          </em>
        )
      } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
        parts.push(
          <code key={`c-${match.index}`} className="agent-inline-code">
            {token.slice(1, -1)}
          </code>
        )
      } else if (token.startsWith('[') && token.endsWith(']')) {
        const inner = token.slice(1, -1)
        let badgeType = 'default'
        if (inner.includes('Done') || inner.includes('✓')) badgeType = 'success'
        else if (inner.includes('Urgent') || inner.includes('🚨')) badgeType = 'urgent'
        else if (inner.includes('Progress') || inner.includes('🟡')) badgeType = 'warning'
        else if (inner.includes('Approval') || inner.includes('🛡️')) badgeType = 'approval'

        parts.push(
          <span key={`badge-${match.index}`} className={`agent-badge-token badge-${badgeType}`}>
            {inner}
          </span>
        )
      } else {
        parts.push(token)
      }
      lastIndex = regex.lastIndex
    }

    if (lastIndex < str.length) {
      parts.push(str.substring(lastIndex))
    }

    return parts.length > 0 ? parts : str
  }

  const flushTable = () => {
    if (tableHeaders.length > 0 || tableRows.length > 0) {
      elements.push(
        <div className="agent-table-container" key={`tbl-${keyIdx++}`}>
          <table className="agent-rendered-table">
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
              {tableRows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx}>{parseInline(cell)}</td>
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

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i]
    const trimmed = rawLine.trim()

    // Table rows: | col1 | col2 | ... |
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map(c => c.trim())

      // Skip separator row (e.g. | :--- | :--- |)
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

    // Horizontal Rule
    if (trimmed === '---' || trimmed === '***') {
      elements.push(<hr key={`hr-${keyIdx++}`} className="agent-divider" />)
      continue
    }

    // Callout / Blockquote
    if (rawLine.startsWith('> ')) {
      const quoteContent = rawLine.slice(2).trim()
      let calloutClass = 'callout-note'
      let CalloutIcon = Info

      if (quoteContent.includes('⚠️') || quoteContent.toLowerCase().includes('warning') || quoteContent.toLowerCase().includes('note:')) {
        calloutClass = 'callout-warning'
        CalloutIcon = AlertTriangle
      } else if (quoteContent.includes('🚨') || quoteContent.toLowerCase().includes('urgent') || quoteContent.toLowerCase().includes('bottleneck')) {
        calloutClass = 'callout-danger'
        CalloutIcon = Flame
      } else if (quoteContent.includes('✓') || quoteContent.toLowerCase().includes('all on schedule') || quoteContent.toLowerCase().includes('success')) {
        calloutClass = 'callout-success'
        CalloutIcon = CheckCircle2
      }

      elements.push(
        <div key={`bq-${keyIdx++}`} className={`agent-callout ${calloutClass}`}>
          <CalloutIcon size={18} className="callout-icon" />
          <div className="callout-text">{parseInline(quoteContent.replace(/^[⚠️🚨✓\s]+/, ''))}</div>
        </div>
      )
      continue
    }

    // Headings
    if (rawLine.startsWith('#### ')) {
      elements.push(<h5 key={`h4-${keyIdx++}`} className="agent-h5">{parseInline(rawLine.slice(5))}</h5>)
      continue
    }
    if (rawLine.startsWith('### ')) {
      elements.push(<h4 key={`h3-${keyIdx++}`} className="agent-h4">{parseInline(rawLine.slice(4))}</h4>)
      continue
    }
    if (rawLine.startsWith('## ')) {
      elements.push(<h3 key={`h2-${keyIdx++}`} className="agent-h3">{parseInline(rawLine.slice(3))}</h3>)
      continue
    }
    if (rawLine.startsWith('# ')) {
      elements.push(<h2 key={`h1-${keyIdx++}`} className="agent-h2">{parseInline(rawLine.slice(2))}</h2>)
      continue
    }

    // Ordered list item (e.g., "1. ***title*** — text")
    const numMatch = rawLine.match(/^(\d+)\.\s+(.*)$/)
    if (numMatch) {
      elements.push(
        <div key={`num-${keyIdx++}`} className="agent-ordered-item">
          <span className="ordered-badge">{numMatch[1]}</span>
          <div className="ordered-text">{parseInline(numMatch[2])}</div>
        </div>
      )
      continue
    }

    // Unordered bullet item (- or *)
    if (rawLine.startsWith('- ') || rawLine.startsWith('* ')) {
      elements.push(
        <div key={`li-${keyIdx++}`} className="agent-bullet-item">
          <span className="bullet-indicator" />
          <div className="bullet-text">{parseInline(rawLine.slice(2))}</div>
        </div>
      )
      continue
    }

    // Standard paragraph
    if (trimmed.length > 0) {
      elements.push(
        <p key={`p-${keyIdx++}`} className="agent-paragraph">
          {parseInline(rawLine)}
        </p>
      )
    }
  }

  flushTable()
  return elements
}

export default function ClaudeAIAgent({ collapsed }) {
  const [prompt, setPrompt] = useState('')
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState(null)
  const [metrics, setMetrics] = useState(null)
  const [actionsLog, setActionsLog] = useState([])
  const [showKeyModal, setShowKeyModal] = useState(false)
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [workspaceIdInput, setWorkspaceIdInput] = useState('')
  const [keyNotice, setKeyNotice] = useState(null)
  const [copiedIdx, setCopiedIdx] = useState(null)

  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: `### ✦ Claude AI CRM Command Center Ready

I am directly connected to your AgencyFlow database with full autonomous function-calling capability:

1. **Automated Task Dispatch**: Create, reprioritize, and schedule client deliverables with deadline management.
2. **Deliverable Approvals & Quality Gate**: Review submissions, reject with feedback, or approve for client delivery.
3. **Client Portfolio Operations**: Inspect client accounts, check open workloads, and onboard new clients.
4. **Team Capacity Balancing**: Monitor specialist task allocations to eliminate bottlenecks and prevent burnout.

Click any quick action button above or type your instruction below.`,
      actions: [],
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ])

  const chatEndRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    loadAgentStatus()
    loadLiveMetrics()
  }, [])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  async function loadAgentStatus() {
    try {
      const res = await authFetch('/api/claude/status')
      if (res.ok) {
        const data = await res.json()
        setStatus(data)
      }
    } catch (err) {
      console.warn('Failed to fetch status', err)
    }
  }

  async function loadLiveMetrics() {
    try {
      const res = await authFetch('/api/dashboard/stats')
      if (res.ok) {
        const data = await res.json()
        setMetrics(data)
      }
    } catch (err) {
      console.warn('Failed to load metrics', err)
    }
  }

  async function sendInstruction(customText) {
    const text = (customText || prompt).trim()
    if (!text || loading) return

    setPrompt('')
    const userMsg = {
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
    setMessages(prev => [...prev, userMsg])
    setLoading(true)

    try {
      const res = await authFetch('/api/claude/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: text,
          history: messages.slice(-8)
        })
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || 'Claude failed to respond')
      }

      const data = await res.json()
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: data.reply,
          actions: data.actions || [],
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ])

      if (data.actions && data.actions.length > 0) {
        setActionsLog(prev => [...data.actions, ...prev].slice(0, 25))
        loadLiveMetrics()
      }
    } catch (err) {
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: `> ⚠️ **Error processing request:** ${err.message}`,
          actions: [],
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ])
    } finally {
      setLoading(false)
      setTimeout(() => inputRef.current?.focus(), 100)
    }
  }

  async function handleSaveKey(e) {
    e.preventDefault()
    if (!apiKeyInput.trim()) return

    setKeyNotice({ type: 'loading', text: 'Connecting Anthropic key...' })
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
      if (!res.ok) throw new Error(data.message || 'Key configuration failed')

      setKeyNotice({ type: 'success', text: data.message })
      setApiKeyInput('')
      setWorkspaceIdInput('')
      await loadAgentStatus()
      setTimeout(() => {
        setShowKeyModal(false)
        setKeyNotice(null)
      }, 1500)
    } catch (err) {
      setKeyNotice({ type: 'error', text: err.message })
    }
  }

  const copyMessage = (idx, text) => {
    navigator.clipboard.writeText(text)
    setCopiedIdx(idx)
    setTimeout(() => setCopiedIdx(null), 2000)
  }

  // Quick Action Accelerators
  const quickActions = [
    {
      label: 'Executive Standup Briefing',
      icon: BarChart3,
      query: 'Provide an executive daily standup briefing for our agency.'
    },
    {
      label: 'Audit Overdue Deliverables',
      icon: AlertTriangle,
      query: 'Find all overdue tasks and recommend actions.'
    },
    {
      label: 'Review Pending Approvals',
      icon: ShieldCheck,
      query: 'List all pending approval deliverables.'
    },
    {
      label: 'Team Capacity & Workload',
      icon: Users,
      query: 'List our workforce team members and their active tasks.'
    },
    {
      label: 'Client Portfolio Roster',
      icon: Building2,
      query: 'List all clients and summarize active work for each account.'
    }
  ]

  return (
    <div className={`claude-agent-page ${collapsed ? 'sidebar-collapsed' : ''}`}>
      {/* Top Header Card */}
      <header className="claude-agent-header">
        <div className="header-left">
          <div className="agent-logo-badge">
            <Sparkles size={24} strokeWidth={2.4} />
          </div>
          <div>
            <div className="agent-title-row">
              <h1>Claude AI CRM Agent</h1>
              <span className={`agent-pill-model ${status?.configured ? 'pill-active' : 'pill-local'}`}>
                <span className="pill-dot"></span>
                {status?.configured ? 'Claude 3.5 Sonnet (API Active)' : 'Smart CRM Dispatcher'}
              </span>
            </div>
            <p className="agent-subtitle">
              Autonomous agency operations: task dispatch, client lifecycle, deliverable review gates, and live audits.
            </p>
          </div>
        </div>

        <div className="header-right">
          <button
            type="button"
            className="btn-agent-header"
            onClick={() => sendInstruction('Provide an executive daily standup briefing for our agency.')}
            disabled={loading}
          >
            <BarChart3 size={15} strokeWidth={2.2} />
            <span>Standup Brief</span>
          </button>
          <button
            type="button"
            className="btn-agent-header highlight-danger"
            onClick={() => sendInstruction('Find all overdue tasks and recommend actions.')}
            disabled={loading}
          >
            <AlertTriangle size={15} strokeWidth={2.2} />
            <span>Overdue Audit</span>
          </button>
          <button
            type="button"
            className="btn-agent-header btn-key"
            onClick={() => setShowKeyModal(true)}
          >
            <KeyRound size={15} strokeWidth={2.2} />
            <span>API Key</span>
          </button>
        </div>
      </header>

      {/* Live CRM Metrics Ribbon */}
      <section className="claude-metrics-ribbon">
        <div className="metric-chip card-indigo">
          <div className="metric-icon-wrap icon-indigo">
            <CheckSquare size={20} strokeWidth={2.2} />
          </div>
          <div className="metric-copy">
            <span className="metric-label">Total Tasks</span>
            <span className="metric-val">{metrics?.totalTasks ?? '—'}</span>
          </div>
        </div>

        <div className={`metric-chip card-rose ${(metrics?.overdueTasks || 0) > 0 ? 'highlight-glow' : ''}`}>
          <div className="metric-icon-wrap icon-rose">
            <Flame size={20} strokeWidth={2.2} />
          </div>
          <div className="metric-copy">
            <span className="metric-label">Overdue Deliverables</span>
            <span className="metric-val">{metrics?.overdueTasks ?? '0'}</span>
          </div>
        </div>

        <div className="metric-chip card-purple">
          <div className="metric-icon-wrap icon-purple">
            <ShieldCheck size={20} strokeWidth={2.2} />
          </div>
          <div className="metric-copy">
            <span className="metric-label">Pending Approvals</span>
            <span className="metric-val">{metrics?.pendingApprovals ?? '0'}</span>
          </div>
        </div>

        <div className="metric-chip card-emerald">
          <div className="metric-icon-wrap icon-emerald">
            <Building2 size={20} strokeWidth={2.2} />
          </div>
          <div className="metric-copy">
            <span className="metric-label">Managed Clients</span>
            <span className="metric-val">{metrics?.totalClients ?? '—'}</span>
          </div>
        </div>

        <div className="metric-chip card-sky">
          <div className="metric-icon-wrap icon-sky">
            <Users size={20} strokeWidth={2.2} />
          </div>
          <div className="metric-copy">
            <span className="metric-label">Active Team</span>
            <span className="metric-val">{metrics?.totalUsers ?? '—'}</span>
          </div>
        </div>
      </section>

      {/* Main Workspace Split */}
      <div className="claude-agent-workspace">
        {/* Left: Interactive Console */}
        <div className="claude-console-panel">
          {/* Quick Action Chips */}
          <div className="console-action-chips">
            {quickActions.map((act, idx) => {
              const Icon = act.icon
              return (
                <button
                  key={idx}
                  type="button"
                  className="console-chip-btn"
                  onClick={() => sendInstruction(act.query)}
                  disabled={loading}
                >
                  <Icon size={14} strokeWidth={2.2} />
                  <span>{act.label}</span>
                </button>
              )
            })}
          </div>

          {/* Messages Feed */}
          <div className="console-messages-feed">
            {messages.map((m, idx) => (
              <div key={idx} className={`console-msg-row ${m.role}`}>
                {m.role === 'assistant' ? (
                  <div className="console-msg-avatar assistant">
                    <Sparkles size={16} strokeWidth={2.5} />
                  </div>
                ) : null}

                <div className="console-bubble-wrap">
                  <div className="bubble-header-meta">
                    <span className="bubble-author">
                      {m.role === 'assistant' ? 'Claude 3.5 Sonnet' : 'You (Agency Operator)'}
                    </span>
                    {m.timestamp && <span className="bubble-time">{m.timestamp}</span>}
                    {m.role === 'assistant' && (
                      <button
                        className="btn-copy-bubble"
                        onClick={() => copyMessage(idx, m.content)}
                        title="Copy message"
                      >
                        {copiedIdx === idx ? <Check size={13} /> : <Copy size={13} />}
                      </button>
                    )}
                  </div>

                  <div className="console-bubble-body">
                    {m.role === 'user' ? (
                      <p className="user-message-text">{m.content}</p>
                    ) : (
                      renderRichClaudeContent(m.content)
                    )}
                  </div>

                  {/* Actions Executed Summary Badge */}
                  {m.actions && m.actions.length > 0 && (
                    <div className="console-action-executed-card">
                      <div className="action-tag-head">
                        <Zap size={14} className="zap-icon" />
                        <span>{m.actions.length} CRM DATABASE OPERATION(S) EXECUTED</span>
                      </div>
                      <div className="action-tag-items">
                        {m.actions.map((act, aIdx) => (
                          <div key={aIdx} className="action-row-item">
                            <span className="act-name">{act.tool}</span>
                            <span className="act-summary">{act.summary}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="console-msg-row assistant">
                <div className="console-msg-avatar assistant pulsing">
                  <Sparkles size={16} strokeWidth={2.5} />
                </div>
                <div className="console-bubble-wrap">
                  <div className="console-bubble-body loading-bubble">
                    <div className="wave-loader">
                      <span className="wave-bar"></span>
                      <span className="wave-bar"></span>
                      <span className="wave-bar"></span>
                    </div>
                    <span>Claude is analyzing CRM state and executing operations...</span>
                  </div>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Input Console Dock */}
          <div className="console-input-dock">
            <form
              className="console-input-form"
              onSubmit={e => {
                e.preventDefault()
                sendInstruction()
              }}
            >
              <textarea
                ref={inputRef}
                className="console-textarea"
                placeholder="Give Claude a command (e.g., 'read complete crm', 'Create high priority task for Alturaa Property due Friday', 'Reassign overdue items to Alex')..."
                value={prompt}
                onChange={e => setPrompt(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    sendInstruction()
                  }
                }}
                rows={2}
                disabled={loading}
              />
              <div className="console-form-bottom">
                <span className="input-hint">
                  Press <kbd>Enter</kbd> to execute • <kbd>Shift + Enter</kbd> for new line
                </span>
                <button
                  type="submit"
                  className="btn-console-submit"
                  disabled={loading || !prompt.trim()}
                >
                  {loading ? (
                    <>
                      <RefreshCw size={14} className="spin-icon" />
                      <span>Executing...</span>
                    </>
                  ) : (
                    <>
                      <span>Execute</span>
                      <Send size={14} strokeWidth={2.2} />
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Right: Live Intel Sidebar */}
        <aside className="claude-sidebar-intel">
          {/* Real-Time Action Log Card */}
          <div className="intel-panel-card">
            <div className="intel-card-header">
              <Activity size={16} className="header-icon-accent" />
              <h3>Real-Time Action Log</h3>
            </div>
            <p className="intel-sub">Operations executed in this session</p>
            <div className="intel-log-list">
              {actionsLog.length === 0 ? (
                <div className="empty-intel-log">
                  <FileText size={28} strokeWidth={1.5} className="empty-icon" />
                  <span className="empty-title">No actions dispatched yet</span>
                  <span className="empty-desc">Ask Claude to query, create, or reassign CRM tasks.</span>
                </div>
              ) : (
                actionsLog.map((log, idx) => (
                  <div key={idx} className="intel-log-entry">
                    <div className="log-entry-top">
                      <span className="intel-log-tool">{log.tool}</span>
                      <span className="log-time-tag">Just now</span>
                    </div>
                    <span className="intel-log-text">{log.summary}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Connected CRM Capabilities Card */}
          <div className="intel-panel-card">
            <div className="intel-card-header">
              <ShieldCheck size={16} className="header-icon-accent" />
              <h3>Connected CRM Capabilities</h3>
            </div>
            <ul className="capabilities-checklist">
              <li>
                <CheckCircle2 size={15} className="check-ico" />
                <span>Task Creation & Lifecycle Management</span>
              </li>
              <li>
                <CheckCircle2 size={15} className="check-ico" />
                <span>Deliverable Approvals & Quality Gate</span>
              </li>
              <li>
                <CheckCircle2 size={15} className="check-ico" />
                <span>Team Workload Capacity & Reassignment</span>
              </li>
              <li>
                <CheckCircle2 size={15} className="check-ico" />
                <span>Client Portfolio Inspection & Onboarding</span>
              </li>
              <li>
                <CheckCircle2 size={15} className="check-ico" />
                <span>Overdue Bottleneck Audit & Remediation</span>
              </li>
              <li>
                <CheckCircle2 size={15} className="check-ico" />
                <span>Standup Briefings & Executive Summaries</span>
              </li>
            </ul>
          </div>

          {/* Anthropic API Key Card */}
          <div className="intel-panel-card key-card">
            <div className="key-card-head">
              <div className="key-title-wrap">
                <KeyRound size={16} className="key-icon" />
                <h4>Anthropic API Key</h4>
              </div>
              <span className={`key-dot ${status?.configured ? 'active' : ''}`} />
            </div>
            <p className="key-sub">
              {status?.configured
                ? `Active: ${status.maskedKey}`
                : 'Running in Local Dispatcher mode. Connect key to unlock open-ended Claude 3.5 Sonnet.'}
            </p>
            <button
              type="button"
              className="btn-manage-key"
              onClick={() => setShowKeyModal(true)}
            >
              <KeyRound size={14} />
              <span>{status?.configured ? 'Configure API Key' : 'Connect Claude 3.5 Sonnet'}</span>
            </button>
          </div>
        </aside>
      </div>

      {/* API Key Modal */}
      {showKeyModal && (
        <div className="claude-modal-overlay" onClick={() => setShowKeyModal(false)}>
          <div className="claude-modal-card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title-wrap">
                <div className="modal-icon-badge">
                  <KeyRound size={20} />
                </div>
                <div>
                  <h3>Anthropic Claude API Credentials</h3>
                  <p className="modal-subheading">Power autonomous reasoning and tools with Claude 3.5 Sonnet</p>
                </div>
              </div>
              <button type="button" className="btn-modal-close" onClick={() => setShowKeyModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveKey} className="modal-form">
              <div className="form-group">
                <label>Anthropic API Key</label>
                <input
                  type="password"
                  placeholder="sk-ant-api03-... or sk-ant-usr-..."
                  value={apiKeyInput}
                  onChange={e => setApiKeyInput(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="form-group">
                <label>
                  Workspace ID <span className="label-hint">(Required if using a User-Level <code>sk-ant-usr</code> key)</span>
                </label>
                <input
                  type="text"
                  placeholder="wrkspc_01... (or leave blank if workspace key)"
                  value={workspaceIdInput}
                  onChange={e => setWorkspaceIdInput(e.target.value)}
                />
              </div>

              {status?.maskedKey && (
                <div className="modal-curr-key">
                  <CheckCircle2 size={14} className="key-verified-ico" />
                  <span>Currently Active: <code>{status.maskedKey}</code></span>
                </div>
              )}

              <div className="modal-tip-box">
                <Info size={16} className="tip-ico" />
                <span>
                  Standard project keys starting with <code>sk-ant-api03-</code> do not require a Workspace ID. You can generate one in your{' '}
                  <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener noreferrer">
                    Anthropic Console <ExternalLink size={11} style={{ display: 'inline', verticalAlign: 'middle' }} />
                  </a>.
                </span>
              </div>

              {keyNotice && (
                <div className={`modal-notice ${keyNotice.type}`}>
                  {keyNotice.text}
                </div>
              )}

              <div className="modal-actions">
                <button type="button" className="btn-cancel" onClick={() => setShowKeyModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-submit" disabled={!apiKeyInput.trim()}>
                  Save & Verify Credentials
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
