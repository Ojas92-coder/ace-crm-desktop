import React, { useEffect, useRef, useState } from 'react'
import {
  Sparkles,
  Send,
  KeyRound,
  Trash2,
  X,
  CheckCircle2,
  ExternalLink,
  Info,
} from 'lucide-react'
import { authFetch } from '../utils/api'
import '../components/dashboard.css'
import './claude-agent.css'

const QUICK_PROMPTS = [
  { label: 'Daily Briefing', prompt: 'Give me an executive daily standup briefing across active clients, open tasks, and pending approvals.' },
  { label: 'Overdue Tasks', prompt: 'List overdue tasks and recommend priority actions.' },
  { label: 'Pending Approvals', prompt: 'Summarize all deliverables currently waiting for approval.' },
  { label: 'Client Overview', prompt: 'Give me a quick overview of active clients and workload.' },
]

export default function ClaudeAIAgent({ collapsed }) {
  const [status, setStatus] = useState(null)
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: 'Hi! I am Ask Ace AI (powered by Google Gemini). Ask me anything about your clients, tasks, approvals, or daily operations.',
      timestamp: 'Ready',
    },
  ])
  const [prompt, setPrompt] = useState('')
  const [loading, setLoading] = useState(false)
  const [showKeyModal, setShowKeyModal] = useState(false)
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [keyNotice, setKeyNotice] = useState(null)

  const chatEndRef = useRef(null)

  useEffect(() => {
    loadAgentStatus()
  }, [])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  async function loadAgentStatus() {
    try {
      const res = await authFetch('/api/claude/status')
      if (res.ok) setStatus(await res.json())
    } catch {
      // ignore
    }
  }

  async function sendInstruction(customText) {
    const text = (customText || prompt).trim()
    if (!text || loading) return

    setPrompt('')
    setMessages((prev) => [
      ...prev,
      { role: 'user', content: text, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
    ])
    setLoading(true)

    try {
      const res = await authFetch('/api/claude/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: text, history: messages.slice(-8) }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || err.error || 'Ask Ace AI failed to respond')
      }
      const data = await res.json()
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ])
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `Error: ${err.message || 'Could not reach Ask Ace AI.'}`,
          timestamp: 'Error',
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  async function handleSaveKey(e) {
    e.preventDefault()
    if (!apiKeyInput.trim()) return
    setKeyNotice({ type: 'loading', text: 'Saving Gemini API key...' })
    try {
      const res = await authFetch('/api/claude/key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: apiKeyInput.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || data.message || 'Invalid API key')
      setStatus(data)
      setApiKeyInput('')
      setKeyNotice({ type: 'success', text: 'Gemini API key connected!' })
      setTimeout(() => {
        setShowKeyModal(false)
        setKeyNotice(null)
      }, 900)
    } catch (err) {
      setKeyNotice({ type: 'error', text: err.message })
    }
  }

  return (
    <div className={`dash-page-wrapper ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '22px 28px', maxWidth: 980, margin: '0 auto' }}>
      {/* Clean Minimal Header */}
      <header className="page-header-v2" style={{ marginBottom: 16 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            <Sparkles size={20} style={{ color: 'var(--accent)' }} />
            <h1>Ask Ace AI</h1>
            <span
              className="page-count-badge"
              style={{
                background: status?.configured ? 'var(--success-bg)' : 'var(--warning-bg)',
                color: status?.configured ? 'var(--success)' : 'var(--warning)',
              }}
            >
              {status?.configured ? 'Gemini Connected' : 'Local Mode'}
            </span>
          </div>
          <p className="page-subtitle">Your clean AI assistant for tasks, clients, approvals &amp; daily briefings</p>
        </div>

        <div className="page-header-actions" style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn-dash-action"
            onClick={() =>
              setMessages([
                { role: 'assistant', content: 'Chat cleared! How can I help you today?', timestamp: 'Ready' },
              ])
            }
          >
            <Trash2 size={14} /> <span>New Chat</span>
          </button>
          <button type="button" className="btn-primary" onClick={() => setShowKeyModal(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <KeyRound size={14} /> <span>{status?.configured ? 'Gemini Key ✓' : 'Connect Gemini'}</span>
          </button>
        </div>
      </header>

      {/* Focused Chat Card */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 165px)', minHeight: 480, overflow: 'hidden' }}>
        {/* Messages */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {messages.map((m, idx) => {
            const isUser = m.role === 'user'
            return (
              <div
                key={idx}
                style={{
                  alignSelf: isUser ? 'flex-end' : 'flex-start',
                  maxWidth: '80%',
                  padding: '12px 16px',
                  borderRadius: 14,
                  background: isUser ? 'var(--accent)' : 'var(--card-2)',
                  color: isUser ? '#ffffff' : 'var(--text)',
                  border: isUser ? 'none' : '1px solid var(--border)',
                  fontSize: 13.5,
                  lineHeight: 1.55,
                  whiteSpace: 'pre-wrap',
                }}
              >
                <div>{m.content}</div>
                <div style={{ fontSize: 10, opacity: 0.7, marginTop: 6, textAlign: isUser ? 'right' : 'left' }}>
                  {isUser ? 'You' : 'Ask Ace AI'} • {m.timestamp}
                </div>
              </div>
            )
          })}
          {loading && (
            <div style={{ alignSelf: 'flex-start', padding: '10px 14px', borderRadius: 12, background: 'var(--card-2)', border: '1px solid var(--border)', fontSize: 13, color: 'var(--muted)' }}>
              Ask Ace AI is thinking...
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Quick Prompts + Input */}
        <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', background: 'var(--card-2)' }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q.label}
                type="button"
                disabled={loading}
                onClick={() => sendInstruction(q.prompt)}
                style={{
                  padding: '5px 11px',
                  borderRadius: 999,
                  border: '1px solid var(--border)',
                  background: 'var(--card)',
                  color: 'var(--text)',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {q.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendInstruction()
            }}
            style={{ display: 'flex', gap: 10, alignItems: 'center' }}
          >
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask Ace AI anything..."
              style={{
                flex: 1,
                padding: '11px 14px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--card)',
                color: 'var(--text)',
                fontSize: 13.5,
                outline: 'none',
              }}
            />
            <button type="submit" className="btn-primary" disabled={loading || !prompt.trim()} style={{ padding: '11px 18px', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Send size={14} /> <span>Send</span>
            </button>
          </form>
        </div>
      </div>

      {/* Gemini API Key Modal */}
      {showKeyModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }} onClick={() => setShowKeyModal(false)}>
          <div className="card" style={{ width: '100%', maxWidth: 460, padding: 24 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Connect Google Gemini API</h3>
              <button type="button" onClick={() => setShowKeyModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}><X size={18} /></button>
            </div>
            <form onSubmit={handleSaveKey} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input
                type="password"
                placeholder="Paste Google Gemini API Key (starts with AIza...)"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                autoFocus
                style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card-2)', color: 'var(--text)' }}
              />
              {status?.maskedKey && (
                <div style={{ fontSize: 12, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <CheckCircle2 size={14} /> Active Key: <code>{status.maskedKey}</code>
                </div>
              )}
              <div style={{ fontSize: 12, color: 'var(--muted)', display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                <Info size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  Get your Gemini API key (starts with <code>AIza</code>) from{' '}
                  <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>
                    Google AI Studio <ExternalLink size={11} style={{ display: 'inline' }} />
                  </a>
                </span>
              </div>
              {keyNotice && (
                <div style={{ fontSize: 12, fontWeight: 600, color: keyNotice.type === 'error' ? 'var(--danger)' : 'var(--success)' }}>
                  {keyNotice.text}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn-dash-action" onClick={() => setShowKeyModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Save Key</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
