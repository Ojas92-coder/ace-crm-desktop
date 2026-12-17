import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  MessageSquare,
  Users,
  Building2,
  Sparkles,
  MessageCircle,
  Zap,
  RefreshCw,
  Video,
  Settings,
  Plus,
  Search,
  X,
  Hash,
  UserCheck
} from 'lucide-react'
import ConversationList from '../components/ConversationList'
import ConversationView from '../components/ConversationView'
import TeamsConversationView from '../components/TeamsConversationView'
import TeamsConfigModal from '../components/TeamsConfigModal'
import TeamsLogo from '../components/TeamsLogo'
import api from '../utils/api'
import '../components/messages.css'
import '../components/teams.css'
import '../components/dashboard.css'

export default function Messages({ collapsed }) {
  const navigate = useNavigate()
  const [selected, setSelected] = useState(null)
  const [chatType, setChatType] = useState('msteams') // 'msteams' | 'client'
  const [counts, setCounts] = useState({ team: 0, client: 0, teams: 4 })
  const [allClients, setAllClients] = useState([])
  const [clientConvs, setClientConvs] = useState([])
  const [clientSearch, setClientSearch] = useState('')

  // Microsoft Teams specific state
  const [teamsSubMode, setTeamsSubMode] = useState('channels') // 'channels' or 'employees'
  const [teamsChannels, setTeamsChannels] = useState([])
  const [teamsEmployees, setTeamsEmployees] = useState([])
  const [teamsStatus, setTeamsStatus] = useState(null)
  const [teamsLoading, setTeamsLoading] = useState(false)
  const [teamsSearch, setTeamsSearch] = useState('')
  const [showConfigModal, setShowConfigModal] = useState(false)
  const [showNewChannelModal, setShowNewChannelModal] = useState(false)
  const [newChannelTitle, setNewChannelTitle] = useState('')
  const [selectedGroupMembers, setSelectedGroupMembers] = useState([])
  const [isGroupMode, setIsGroupMode] = useState(false)
  const [creatingChannel, setCreatingChannel] = useState(false)
  const [selectedEmployeeMeta, setSelectedEmployeeMeta] = useState(null)

  useEffect(() => {
    loadCounts()
    loadTeamsData()
  }, [])

  async function loadCounts() {
    try {
      const [teamRes, clientRes, statusRes, clientsRes] = await Promise.all([
        api.authFetch('/api/messages/conversations?type=team'),
        api.authFetch('/api/messages/conversations?type=client'),
        api.authFetch('/api/teams/status'),
        api.authFetch('/api/clients')
      ])
      const teamList = teamRes.ok ? await teamRes.json() : []
      const clientList = clientRes.ok ? await clientRes.json() : []
      const statusData = statusRes.ok ? await statusRes.json() : null
      const rawClients = clientsRes.ok ? await clientsRes.json() : []
      const clientsArr = Array.isArray(rawClients) ? rawClients : (rawClients?.clients || [])
      const clientConvsArr = Array.isArray(clientList) ? clientList : (clientList?.conversations || [])

      setAllClients(clientsArr)
      setClientConvs(clientConvsArr)
      setCounts({
        team: Array.isArray(teamList) ? teamList.length : 0,
        client: clientsArr.length || clientConvsArr.length,
        teams: statusData?.channelsCount || 4
      })
      if (statusData) setTeamsStatus(statusData)
    } catch (e) {
      console.error('Error loading counts:', e)
    }
  }

  async function loadTeamsData() {
    setTeamsLoading(true)
    try {
      const [chRes, empRes, statusRes] = await Promise.all([
        api.authFetch('/api/teams/channels'),
        api.authFetch('/api/teams/employees'),
        api.authFetch('/api/teams/status')
      ])

      let channels = []
      if (chRes.ok) {
        channels = await chRes.json()
        setTeamsChannels(channels)
      }

      if (empRes.ok) {
        const employees = await empRes.json()
        setTeamsEmployees(employees)
      }

      if (statusRes.ok) {
        const s = await statusRes.json()
        setTeamsStatus(s)
      }

      // If in Teams mode and no conversation selected yet, pick the first channel (#general)
      if (channels.length > 0 && !selected) {
        setSelected(channels[0])
      }
    } catch (err) {
      console.error('Error loading Teams data:', err)
    } finally {
      setTeamsLoading(false)
    }
  }

  async function handleCreateTeamsChannel(e) {
    e.preventDefault()
    if (!newChannelTitle.trim()) return
    setCreatingChannel(true)
    try {
      const res = await api.authFetch('/api/teams/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newChannelTitle.trim(),
          isGroup: isGroupMode,
          members: isGroupMode ? selectedGroupMembers : [],
        })
      })
      if (res.ok) {
        const created = await res.json()
        setTeamsChannels(prev => [created, ...prev])
        setNewChannelTitle('')
        setSelectedGroupMembers([])
        setIsGroupMode(false)
        setShowNewChannelModal(false)
        setSelected(created)
        loadCounts()
      }
    } catch (e) {
      console.error('Error creating Teams channel:', e)
    } finally {
      setCreatingChannel(false)
    }
  }

  async function handleSelectEmployee(emp) {
    setSelectedEmployeeMeta(emp)
    try {
      const res = await api.authFetch('/api/teams/direct-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUserId: emp.isClient ? null : (emp.id || emp._id),
          targetClientId: emp.isClient ? emp.clientId : null,
          targetUsername: emp.username,
          targetFullName: emp.fullName
        })
      })
      if (res.ok) {
        const conv = await res.json()
        setSelected(conv)
      }
    } catch (err) {
      console.error('Error starting 1:1 Teams chat:', err)
    }
  }

  // Filtered Teams channels and employees
  const filteredChannels = teamsChannels.filter(c =>
    (c.title || '').toLowerCase().includes(teamsSearch.toLowerCase())
  )

  const filteredEmployees = teamsEmployees.filter(e =>
    (e.fullName || e.username || '').toLowerCase().includes(teamsSearch.toLowerCase()) ||
    (e.department || '').toLowerCase().includes(teamsSearch.toLowerCase()) ||
    (e.role || '').toLowerCase().includes(teamsSearch.toLowerCase())
  )

  return (
    <div className={`messages-page-wrapper ${collapsed ? 'collapsed-main' : ''}`}>
      {/* 1. Executive Page Header */}
      <header className="page-header-v2">
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Team Chat & Communications</h1>
            <span className="page-count-badge" style={{ background: 'var(--teams-purple-light)', color: 'var(--teams-purple)' }}>
              INTERNAL CHAT LIVE
            </span>
          </div>
          <p className="page-subtitle">
            Direct 1-on-1 employee messaging, department channels, and client threads — stored directly in Ace OS
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-dash-action"
            onClick={() => navigate('/claude')}
            title="Ask Ace AI to summarize messages"
          >
            <Sparkles size={15} strokeWidth={2.4} color="#f59e0b" />
            <span>✦ Ask Ace AI</span>
          </button>
        </div>
      </header>

      {/* 2. Top Executive KPI Ribbon */}
      <section className="dash-kpi-ribbon" style={{ marginBottom: 0 }}>
        <div className="kpi-card card-indigo" style={{ borderLeftColor: 'var(--teams-purple)' }}>
          <div className="kpi-icon-wrap" style={{ background: 'var(--teams-purple-light)', color: 'var(--teams-purple)' }}>
            <TeamsLogo size={24} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Team Channels</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{teamsChannels.length || 4}</span>
              <span className="kpi-sub-badge badge-active" style={{ background: 'var(--teams-purple-light)', color: 'var(--teams-purple)' }}>
                Ace OS
              </span>
            </div>
            <span className="kpi-footer-note">Internal department channels</span>
          </div>
        </div>

        <div className="kpi-card card-emerald">
          <div className="kpi-icon-wrap icon-emerald">
            <Users size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Workforce Online</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{teamsEmployees.length || 4}</span>
              <span className="kpi-sub-badge badge-emerald">Presence Live</span>
            </div>
            <span className="kpi-footer-note">Active team members</span>
          </div>
        </div>

        <div className="kpi-card card-purple">
          <div className="kpi-icon-wrap icon-purple">
            <Building2 size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Client Portals</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{counts.client}</span>
              <span className="kpi-sub-badge badge-purple">External</span>
            </div>
            <span className="kpi-footer-note">Direct client deliverables feed</span>
          </div>
        </div>

        <div className="kpi-card card-rose">
          <div className="kpi-icon-wrap icon-rose">
            <Zap size={22} strokeWidth={2.2} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Chat Engine</span>
            <div className="kpi-number-row">
              <span className="kpi-number" style={{ fontSize: '1.35rem', color: '#10B981' }}>Connected</span>
              <span className="kpi-sub-badge badge-active">Active</span>
            </div>
            <span className="kpi-footer-note">Native Ace OS MySQL sync</span>
          </div>
        </div>
      </section>

      {/* 3. Messages Interface */}
      <div className="messages-page">
        <div className="messages-sidebar">
          {/* Chat Category Tabs */}
          <div className="messages-category-tabs">
            <button
              type="button"
              className={`category-tab-btn tab-teams ${chatType === 'msteams' ? 'active' : ''}`}
              onClick={() => {
                setChatType('msteams')
                if (teamsChannels.length > 0) setSelected(teamsChannels[0])
              }}
            >
              <MessageSquare size={13} />
              <span>Channels & DMs</span>
            </button>

            <button
              type="button"
              className={`category-tab-btn ${chatType === 'client' ? 'active' : ''}`}
              onClick={() => { setChatType('client'); setSelected(null); }}
            >
              <Building2 size={13} />
              <span>Clients ({allClients.length})</span>
            </button>
          </div>

          {/* Microsoft Teams Sidebar Content */}
          {chatType === 'msteams' ? (
            <div className="teams-sidebar-view" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
              {/* Status Banner */}
              <div className="teams-status-banner">
                <div className="teams-status-left">
                  <span className="teams-status-pulse"></span>
                  <span>Ace OS Workspace</span>
                </div>
              </div>

              {/* Submode Switch: Channels vs Colleagues */}
              <div className="teams-submode-nav">
                <button
                  type="button"
                  className={`teams-submode-btn ${teamsSubMode === 'channels' ? 'active' : ''}`}
                  onClick={() => setTeamsSubMode('channels')}
                >
                  <MessageSquare size={12} />
                  <span>Channels ({teamsChannels.length})</span>
                </button>

                <button
                  type="button"
                  className={`teams-submode-btn ${teamsSubMode === 'employees' ? 'active' : ''}`}
                  onClick={() => setTeamsSubMode('employees')}
                >
                  <UserCheck size={12} />
                  <span>Colleagues ({teamsEmployees.length})</span>
                </button>
              </div>

              {/* Search & Actions */}
              <div className="conv-sidebar-controls">
                <div className="conv-search-box">
                  <Search size={13} className="text-muted" />
                  <input
                    type="text"
                    placeholder={teamsSubMode === 'channels' ? 'Search Teams channels...' : 'Search colleagues...'}
                    value={teamsSearch}
                    onChange={e => setTeamsSearch(e.target.value)}
                  />
                  {teamsSearch && (
                    <button
                      type="button"
                      className="btn-clear-search-tiny"
                      onClick={() => setTeamsSearch('')}
                    >
                      <X size={11} />
                    </button>
                  )}
                </div>

                {teamsSubMode === 'channels' && (
                  <button
                    type="button"
                    className="btn-new-channel"
                    onClick={() => setShowNewChannelModal(true)}
                    title="Add a new Teams channel"
                    style={{ background: 'var(--teams-purple)', borderColor: 'var(--teams-purple-dark)' }}
                  >
                    <Plus size={14} />
                    <span>New</span>
                  </button>
                )}
              </div>

              {/* Channels List */}
              {teamsSubMode === 'channels' ? (
                <div className="conv-list">
                  {teamsLoading ? (
                    <div className="conv-loading">
                      <div className="dash-spinner small-spinner"></div>
                      <span>Loading Teams channels...</span>
                    </div>
                  ) : filteredChannels.length === 0 ? (
                    <div className="conv-empty">
                      <MessageSquare size={20} className="text-muted" />
                      <p>{teamsSearch ? 'No matching channels found' : 'No channels created yet'}</p>
                    </div>
                  ) : (
                    filteredChannels.map(c => {
                      const isActive = selected?._id === c._id
                      const cleanTitle = String(c.title || 'Channel').replace(/^#+/, '').trim()
                      const subtitle = c.lastMessage?.lastText || 'Team channel'

                      return (
                        <button
                          key={c._id}
                          type="button"
                          className={`conv-item ${isActive ? 'active' : ''}`}
                          onClick={() => {
                            setSelected(c)
                            setSelectedEmployeeMeta(null)
                          }}
                        >
                          <div className="conv-item-avatar avatar-teams">
                            <span style={{ fontSize: 12, fontWeight: 600 }}>
                              {cleanTitle.charAt(0).toUpperCase() || 'C'}
                            </span>
                          </div>

                          <div className="conv-item-info">
                            <div className="conv-item-topline">
                              <span className="conv-title" title={cleanTitle}>{cleanTitle}</span>
                            </div>
                            <div className="conv-last" title={subtitle}>{subtitle}</div>
                          </div>
                        </button>
                      )
                    })
                  )}
                </div>
              ) : (
                /* Colleagues (1:1 Direct Chat) List */
                <div className="conv-list">
                  {filteredEmployees.length === 0 ? (
                    <div className="conv-empty">
                      <Users size={20} className="text-muted" />
                      <p>No colleagues found</p>
                    </div>
                  ) : (
                    filteredEmployees.map(emp => {
                      const isActive = selected?.title === emp.fullName || selected?.title === emp.username
                      const presenceClass = (emp.presence || 'Available').toLowerCase()

                      return (
                        <button
                          key={emp.id || emp._id}
                          type="button"
                          className={`conv-item ${isActive ? 'active' : ''}`}
                          onClick={() => handleSelectEmployee(emp)}
                        >
                          <div className="conv-item-avatar avatar-teams" style={{ position: 'relative' }}>
                            <span style={{ fontSize: 11, fontWeight: 700 }}>
                              {(emp.fullName || emp.username).substring(0, 2).toUpperCase()}
                            </span>
                            <span className={`presence-dot ${presenceClass}`} />
                          </div>

                          <div className="conv-item-info">
                            <div className="conv-item-topline">
                              <span className="conv-title">{emp.fullName || emp.username}</span>
                              <span style={{
                                fontSize: 10,
                                fontWeight: 700,
                                textTransform: 'uppercase',
                                color: emp.isClient ? '#7c3aed' :
                                       emp.presence === 'Available' ? 'var(--teams-presence-available)' :
                                       emp.presence === 'InCall' ? 'var(--teams-presence-incall)' :
                                       emp.presence === 'Busy' ? 'var(--teams-presence-busy)' : 'var(--muted)'
                              }}>
                                {emp.isClient ? 'CLIENT' : emp.presence}
                              </span>
                            </div>
                            <div className="conv-last" title={emp.statusMessage}>
                              {emp.department} • {emp.statusMessage}
                            </div>
                          </div>
                        </button>
                      )
                    })
                  )}
                </div>
              )}
            </div>
          ) : (
            /* Clients Chat Directory (All Clients) */
            <div className="teams-sidebar-view" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
              <div className="conv-sidebar-controls" style={{ marginTop: 4 }}>
                <div className="conv-search-box">
                  <Search size={13} className="text-muted" />
                  <input
                    type="text"
                    placeholder="Search clients to chat..."
                    value={clientSearch}
                    onChange={e => setClientSearch(e.target.value)}
                  />
                  {clientSearch && (
                    <button
                      type="button"
                      className="btn-clear-search-tiny"
                      onClick={() => setClientSearch('')}
                    >
                      <X size={11} />
                    </button>
                  )}
                </div>
              </div>

              <div className="conv-list">
                {allClients
                  .filter(cl => {
                    if (!clientSearch.trim()) return true
                    return String(cl.name || '').toLowerCase().includes(clientSearch.toLowerCase())
                  })
                  .map(cl => {
                    const cid = cl._id || cl.id
                    const existingConv = clientConvs.find(
                      cv => String(cv.client?._id || cv.client || cv.client_id || '') === String(cid) || String(cv.title || '').toLowerCase() === String(cl.name || '').toLowerCase()
                    )
                    const isActive = selected && (String(selected.client?._id || selected.client || selected.client_id || '') === String(cid) || selected._id === existingConv?._id)
                    return (
                      <button
                        key={cid}
                        type="button"
                        className={`conv-item ${isActive ? 'active' : ''}`}
                        onClick={async () => {
                          if (existingConv) {
                            setSelected({ ...existingConv, type: 'client' })
                            setSelectedEmployeeMeta(null)
                            return
                          }
                          try {
                            const res = await api.authFetch('/api/messages/conversations', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                title: cl.name,
                                type: 'client',
                                clientId: cid
                              })
                            })
                            if (res.ok) {
                              const created = await res.json()
                              const convObj = created?.conversation || created
                              setClientConvs(prev => [convObj, ...prev])
                              setSelected({ ...convObj, type: 'client' })
                              setSelectedEmployeeMeta(null)
                            }
                          } catch (err) {
                            console.error('Failed to open client chat:', err)
                          }
                        }}
                      >
                        <div className="conv-item-avatar avatar-client">
                          <span style={{ fontSize: 12, fontWeight: 600 }}>
                            {String(cl.name || 'C').charAt(0).toUpperCase()}
                          </span>
                        </div>
                        <div className="conv-item-info">
                          <div className="conv-item-topline">
                            <span className="conv-title" title={cl.name}>{cl.name}</span>
                          </div>
                          <div className="conv-last">
                            {existingConv?.lastMessage?.lastText || cl.industry || 'Client chat thread'}
                          </div>
                        </div>
                      </button>
                    )
                  })}
                {allClients.length === 0 && (
                  <div className="conv-empty">
                    <Building2 size={20} className="text-muted" />
                    <p>No clients found</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 4. Active Conversation View */}
        <div className="messages-panel">
          {selected ? (
            chatType === 'msteams' ? (
              <TeamsConversationView
                conversation={selected}
                employeeMeta={selectedEmployeeMeta}
                employees={teamsEmployees}
                onRefresh={loadTeamsData}
                onChannelUpdated={(updated) => {
                  setSelected(updated)
                  loadTeamsData()
                }}
                onChannelDeleted={() => {
                  setSelected(null)
                  loadTeamsData()
                }}
              />
            ) : (
              <ConversationView conversation={selected} />
            )
          ) : (
            <div className="empty-chat-state" style={{ padding: '80px 24px' }}>
              <div className="empty-chat-icon" style={{ width: 64, height: 64, background: 'var(--teams-purple-light)', color: 'var(--teams-purple)' }}>
                <TeamsLogo size={36} />
              </div>
              <h4>Ace OS Team Chat</h4>
              <p>Select a channel, group, or colleague from the sidebar to start chatting.</p>
              <div style={{ marginTop: 20, display: 'flex', gap: 10, justifyContent: 'center' }}>
                <button
                  type="button"
                  className="btn-teams-call-action"
                  onClick={() => {
                    if (teamsChannels.length > 0) setSelected(teamsChannels[0])
                  }}
                >
                  <MessageSquare size={14} />
                  <span>Open General Channel</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 5. Teams Configuration Modal */}
      <TeamsConfigModal
        isOpen={showConfigModal}
        onClose={() => setShowConfigModal(false)}
        onSaved={loadTeamsData}
      />

      {/* 6. New Teams Channel Modal */}
      {showNewChannelModal && (
        <div className="onboarding-modal-overlay">
          <div className="onboarding-modal" style={{ maxWidth: 440 }}>
            <div className="onboarding-modal-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{
                  width: 34,
                  height: 34,
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--teams-purple-light)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <TeamsLogo size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 15 }}>Create Channel or Group</h3>
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
                    Start a public team channel or a private multi-member group
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn-close-quick"
                onClick={() => setShowNewChannelModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateTeamsChannel}>
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <button
                  type="button"
                  className={`btn-dash-action ${!isGroupMode ? 'active' : ''}`}
                  style={!isGroupMode ? { background: 'var(--teams-purple)', color: '#fff', borderColor: 'var(--teams-purple)' } : {}}
                  onClick={() => setIsGroupMode(false)}
                >
                  # Public Channel
                </button>
                <button
                  type="button"
                  className={`btn-dash-action ${isGroupMode ? 'active' : ''}`}
                  style={isGroupMode ? { background: 'var(--teams-purple)', color: '#fff', borderColor: 'var(--teams-purple)' } : {}}
                  onClick={() => setIsGroupMode(true)}
                >
                  👥 Private Group
                </button>
              </div>

              <div style={{ display: 'grid', gap: 12, margin: '14px 0' }}>
                <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
                  <span>{isGroupMode ? 'Group Name' : 'Channel Name'}</span>
                  <input
                    type="text"
                    required
                    placeholder={isGroupMode ? 'e.g. Video Shoot Team' : 'e.g. dev-frontend or marketing-leads'}
                    value={newChannelTitle}
                    onChange={e => setNewChannelTitle(e.target.value)}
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

                {isGroupMode && (
                  <div style={{ display: 'grid', gap: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>
                      Select Members ({selectedGroupMembers.length} selected)
                    </span>
                    <div style={{
                      maxHeight: 160,
                      overflowY: 'auto',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                      padding: 8,
                      display: 'grid',
                      gap: 6
                    }}>
                      {teamsEmployees.map((emp) => {
                        const empId = emp.id || emp._id
                        const checked = selectedGroupMembers.includes(empId)
                        return (
                          <label key={empId} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                setSelectedGroupMembers((prev) =>
                                  checked ? prev.filter((id) => id !== empId) : [...prev, empId]
                                )
                              }}
                            />
                            <span>{emp.fullName || emp.username}</span>
                            <span style={{ fontSize: 11, color: 'var(--muted)', marginLeft: 'auto' }}>{emp.department}</span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="onboarding-modal-actions">
                <button
                  type="button"
                  className="btn-dash-action"
                  onClick={() => setShowNewChannelModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-dash-primary"
                  disabled={creatingChannel || !newChannelTitle.trim()}
                  style={{ background: 'var(--teams-purple)', borderColor: 'var(--teams-purple-dark)' }}
                >
                  <span>{creatingChannel ? 'Creating...' : isGroupMode ? 'Create Group' : 'Create Channel'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
