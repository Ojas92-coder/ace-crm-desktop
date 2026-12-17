import React, { useEffect, useState, useMemo } from 'react'
import {
  Hash,
  Building2,
  Search,
  Plus,
  X,
  MessageSquare,
  Users
} from 'lucide-react'
import api from '../utils/api'

function getInitials(name) {
  if (!name) return 'CH'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

export default function ConversationList({
  type = 'team',
  selectedId = null,
  onSelect = () => {},
  onCreated = () => {}
}){
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    let mounted = true
    load(mounted)
    return () => { mounted = false }
  }, [type])

  async function load(mounted = true){
    setLoading(true)
    try{
      const res = await api.authFetch(`/api/messages/conversations?type=${type}`)
      if(!res.ok) return
      const data = await res.json()
      if(mounted) setList(data)
    }catch(e){
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  async function handleCreate(e) {
    e.preventDefault()
    if (!newTitle.trim()) return
    setCreating(true)
    try {
      const res = await api.authFetch('/api/messages/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newTitle.trim(),
          type
        })
      })
      if (res.ok) {
        const created = await res.json()
        setList(prev => [created, ...prev])
        setNewTitle('')
        setShowCreateModal(false)
        onSelect(created)
        if (onCreated) onCreated()
      }
    } catch (e) {
      console.error(e)
    } finally {
      setCreating(false)
    }
  }

  const filtered = useMemo(() => {
    if (!search.trim()) return list
    const q = search.toLowerCase()
    return list.filter(c => {
      const titleMatch = (c.title || '').toLowerCase().includes(q)
      const clientMatch = (c.client?.name || '').toLowerCase().includes(q)
      const memberMatch = (c.members || []).some(m => (m.username || '').toLowerCase().includes(q))
      return titleMatch || clientMatch || memberMatch
    })
  }, [list, search])

  const isClient = type === 'client'

  return (
    <div className="conv-list-wrapper">
      {/* Search & New Channel Action */}
      <div className="conv-sidebar-controls">
        <div className="conv-search-box">
          <Search size={13} className="text-muted" />
          <input
            type="text"
            placeholder={isClient ? 'Search client threads...' : 'Search team channels...'}
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {search && (
            <button
              type="button"
              className="btn-clear-search-tiny"
              onClick={() => setSearch('')}
            >
              <X size={11} />
            </button>
          )}
        </div>

        <button
          type="button"
          className="btn-new-channel"
          onClick={() => setShowCreateModal(true)}
          title={isClient ? 'Start new client discussion' : 'Create new team channel'}
        >
          <Plus size={14} />
          <span>New</span>
        </button>
      </div>

      {/* Conversations Stream */}
      <div className="conv-list">
        {loading ? (
          <div className="conv-loading">
            <div className="dash-spinner small-spinner"></div>
            <span>Loading channels...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="conv-empty">
            <MessageSquare size={20} className="text-muted" />
            <p>{search ? 'No matching channels found' : 'No discussions yet'}</p>
          </div>
        ) : (
          filtered.map(c => {
            const isActive = c._id === selectedId
            const subtitle = (c.members && c.members.length > 0)
              ? c.members.map(m => m.username).join(', ')
              : (c.client?.name || (isClient ? 'Client Thread' : 'Team Channel'))

            return (
              <button
                key={c._id}
                type="button"
                className={`conv-item ${isActive ? 'active' : ''}`}
                onClick={() => onSelect(c)}
              >
                <div className={`conv-item-avatar ${isClient ? 'avatar-client' : 'avatar-team'}`}>
                  {isClient ? <Building2 size={14} /> : <Hash size={14} />}
                </div>

                <div className="conv-item-info">
                  <div className="conv-item-topline">
                    <span className="conv-title" title={c.title}>{c.title}</span>
                  </div>
                  <div className="conv-last" title={subtitle}>{subtitle}</div>
                </div>
              </button>
            )
          })
        )}
      </div>

      {/* New Channel Modal */}
      {showCreateModal && (
        <div className="onboarding-modal-overlay">
          <div className="onboarding-modal" style={{ maxWidth: 440 }}>
            <div className="onboarding-modal-head">
              <div>
                <h3>{isClient ? 'New Client Discussion' : 'Create Team Channel'}</h3>
                <p>Start a new messaging channel for your team or client portfolio.</p>
              </div>
              <button
                type="button"
                className="btn-close-quick"
                onClick={() => setShowCreateModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreate}>
              <div style={{ display: 'grid', gap: 12, margin: '16px 0' }}>
                <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
                  <span>Channel Name / Topic</span>
                  <input
                    type="text"
                    required
                    placeholder={isClient ? 'e.g. Website Launch Strategy' : 'e.g. Design Standup'}
                    value={newTitle}
                    onChange={e => setNewTitle(e.target.value)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border)',
                      background: 'var(--card-2)',
                      color: 'var(--text)',
                      font: 'inherit'
                    }}
                  />
                </label>
              </div>

              <div className="onboarding-modal-actions">
                <button
                  type="button"
                  className="btn-dash-action"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-dash-primary"
                  disabled={creating || !newTitle.trim()}
                >
                  <span>{creating ? 'Creating...' : 'Create Channel'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
