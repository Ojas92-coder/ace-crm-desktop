import React, { useState, useEffect } from 'react'
import { authFetch } from '../utils/api'
import './content-library.css'

export default function ContentLibrary() {
  const [content, setContent] = useState([])
  const [filteredContent, setFilteredContent] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterType, setFilterType] = useState('all')
  const [filterStatus, setFilterStatus] = useState('all')
  const [viewMode, setViewMode] = useState('grid') // grid or list
  const [selectedContent, setSelectedContent] = useState(null)
  const [awaitingApprovalCount, setAwaitingApprovalCount] = useState(0)

  useEffect(() => {
    loadContentLibrary()
  }, [])

  useEffect(() => {
    filterContent()
  }, [content, searchQuery, filterType, filterStatus])

  async function loadContentLibrary() {
    setLoading(true)
    try {
      const res = await authFetch('/api/dashboard/content-library')
      if (res.ok) {
        const data = await res.json()
        setContent(data.content || [])
        // Count items awaiting approval (status is 'scheduled' or has approvalTaskId)
        const awaitingCount = (data.content || []).filter(c => 
          c.status === 'scheduled' || c.approvalTaskId
        ).length
        setAwaitingApprovalCount(awaitingCount)
      }
    } catch (err) {
      console.error('Error loading content library:', err)
    } finally {
      setLoading(false)
    }
  }

  function filterContent() {
    let filtered = content

    // Filter by type
    if (filterType !== 'all') {
      filtered = filtered.filter(c => c.type === filterType)
    }

    // Filter by status
    if (filterStatus !== 'all') {
      if (filterStatus === 'awaiting_approval') {
        filtered = filtered.filter(c => c.status === 'scheduled' || c.approvalTaskId)
      } else {
        filtered = filtered.filter(c => c.status === filterStatus)
      }
    }

    // Search by title or description
    if (searchQuery) {
      const query = searchQuery.toLowerCase()
      filtered = filtered.filter(c =>
        (c.title?.toLowerCase().includes(query) ||
          c.description?.toLowerCase().includes(query) ||
          c.clientId?.name?.toLowerCase().includes(query))
      )
    }

    setFilteredContent(filtered)
  }

  const getTypeIcon = (type) => {
    const icons = {
      'graphic': '🖼️',
      'video': '🎥',
      'post': '📝',
      'story': '📖'
    }
    return icons[type] || '📌'
  }

  const getStatusBadgeStyle = (status) => {
    const styles = {
      'draft': { background: '#fff3cd', color: '#856404' },
      'scheduled': { background: '#cfe2ff', color: '#084298' },
      'published': { background: '#d1e7dd', color: '#0f5132' },
      'rejected': { background: '#f8d7da', color: '#842029' }
    }
    return styles[status] || { background: '#e9ecef', color: '#333' }
  }

  const getContentPreview = (contentItem) => {
    if (contentItem.files && contentItem.files.length > 0) {
      const file = contentItem.files[0]
      if (file.mimetype?.startsWith('image/')) {
        return (
          <div className="content-thumb">
            <img src={file.url} alt={contentItem.title} />
          </div>
        )
      } else if (file.mimetype?.startsWith('video/')) {
        return (
          <div className="content-thumb video">
            <video src={file.url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            <div className="video-badge">🎥</div>
          </div>
        )
      }
    }
    return (
      <div className="content-thumb placeholder">
        {getTypeIcon(contentItem.type)}
      </div>
    )
  }

  if (loading) {
    return (
      <div className="content-library-container">
        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}>
          Loading content library...
        </div>
      </div>
    )
  }

  return (
    <div className="content-library-container">
      <div className="library-header">
        <div>
          <h3 style={{ margin: 0, marginBottom: 4 }}>📚 Content Library</h3>
          <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13 }}>
            Browse all graphics, videos and content
          </p>
        </div>
        <div className="view-controls">
          <button
            className={`view-btn ${viewMode === 'grid' ? 'active' : ''}`}
            onClick={() => setViewMode('grid')}
            title="Grid view"
          >
            ⊞
          </button>
          <button
            className={`view-btn ${viewMode === 'list' ? 'active' : ''}`}
            onClick={() => setViewMode('list')}
            title="List view"
          >
            ☰
          </button>
        </div>
      </div>

      <div className="library-filters">
        <input
          type="text"
          placeholder="Search content by title, description or client..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="filter-input"
        />
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="filter-select"
        >
          <option value="all">All Types</option>
          <option value="graphic">Graphic</option>
          <option value="video">Video</option>
          <option value="post">Post</option>
          <option value="story">Story</option>
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="filter-select"
        >
          <option value="all">All Status</option>
          <option value="awaiting_approval">⏳ Awaiting Approval ({awaitingApprovalCount})</option>
          <option value="draft">Draft</option>
          <option value="scheduled">Scheduled</option>
          <option value="published">Published</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {filteredContent.length === 0 ? (
        <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--muted)' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>📭</div>
          <p>No content found</p>
          <p style={{ fontSize: 12 }}>Try adjusting your search or filters</p>
        </div>
      ) : (
        <>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 12 }}>
            {filteredContent.length} content
            {searchQuery && ` for "${searchQuery}"`}
            {filterType !== 'all' && ` of type "${filterType}"`}
          </div>

          {viewMode === 'grid' ? (
            <div className="content-grid">
              {filteredContent.map((item) => (
                <div
                  key={item._id}
                  className="content-card"
                  onClick={() => setSelectedContent(item)}
                >
                  {getContentPreview(item)}
                  <div className="content-info">
                    <div className="content-title">{item.title || 'Untitled'}</div>
                    <div className="content-meta">
                      <span className="meta-badge">
                        {getTypeIcon(item.type)} {item.type}
                      </span>
                      <span
                        className="status-badge"
                        style={getStatusBadgeStyle(item.status)}
                      >
                        {item.status}
                      </span>
                    </div>
                    {item.clientId && (
                      <div className="content-client">{item.clientId.name}</div>
                    )}
                    {item.scheduledDate && (
                      <div className="content-date">
                        📅 {new Date(item.scheduledDate).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="content-list">
              {filteredContent.map((item) => (
                <div
                  key={item._id}
                  className="content-list-item"
                  onClick={() => setSelectedContent(item)}
                >
                  <div className="list-content-thumb">
                    {getContentPreview(item)}
                  </div>
                  <div className="list-content-info">
                    <div className="list-title">{item.title || 'Untitled'}</div>
                    {item.description && (
                      <div className="list-description">{item.description}</div>
                    )}
                    <div className="list-meta">
                      <span>{getTypeIcon(item.type)} {item.type}</span>
                      {item.clientId && <span>👤 {item.clientId.name}</span>}
                      {item.scheduledDate && (
                        <span>📅 {new Date(item.scheduledDate).toLocaleDateString()}</span>
                      )}
                    </div>
                  </div>
                  <div className="list-status">
                    <span
                      className="status-badge"
                      style={getStatusBadgeStyle(item.status)}
                    >
                      {item.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Detail Modal */}
      {selectedContent && (
        <div className="modal-overlay" onClick={() => setSelectedContent(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setSelectedContent(null)}>
              ✕
            </button>
            {selectedContent.files && selectedContent.files.length > 0 && (
              <div className="modal-preview">
                {selectedContent.files[0].mimetype?.startsWith('image/') ? (
                  <img src={selectedContent.files[0].url} alt={selectedContent.title} />
                ) : selectedContent.files[0].mimetype?.startsWith('video/') ? (
                  <video controls src={selectedContent.files[0].url} />
                ) : (
                  <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}>
                    File: {selectedContent.files[0].filename}
                  </div>
                )}
              </div>
            )}
            <div className="modal-body">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <h3>{selectedContent.title || 'Untitled'}</h3>
                  {selectedContent.description && (
                    <p>{selectedContent.description}</p>
                  )}
                </div>
                {(selectedContent.status === 'scheduled' || selectedContent.approvalTaskId) && (
                  <a 
                    href="/approvals"
                    style={{
                      padding: '8px 12px',
                      background: '#ea4335',
                      color: 'white',
                      borderRadius: '4px',
                      textDecoration: 'none',
                      fontSize: '12px',
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                      display: 'inline-block',
                      transition: 'opacity 0.2s'
                    }}
                    onMouseOver={(e) => e.target.style.opacity = '0.8'}
                    onMouseOut={(e) => e.target.style.opacity = '1'}
                  >
                    ⏳ Review Approval
                  </a>
                )}
              </div>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 12 }}>
                <div>
                  <strong>Type:</strong> {selectedContent.type}
                </div>
                <div>
                  <strong>Status:</strong>{' '}
                  <span
                    style={{
                      ...getStatusBadgeStyle(selectedContent.status),
                      padding: '2px 6px',
                      borderRadius: 4,
                      display: 'inline-block'
                    }}
                  >
                    {selectedContent.status}
                  </span>
                </div>
                {selectedContent.clientId && (
                  <div>
                    <strong>Client:</strong> {selectedContent.clientId.name}
                  </div>
                )}
              </div>
              {selectedContent.scheduledDate && (
                <div style={{ marginTop: 12 }}>
                  <strong>Scheduled:</strong>{' '}
                  {new Date(selectedContent.scheduledDate).toLocaleDateString()}
                </div>
              )}
              {selectedContent.approvalTaskId && (
                <div style={{ marginTop: 12, padding: 12, background: 'rgba(234, 67, 53, 0.05)', borderRadius: 6, border: '1px solid #fcc' }}>
                  <strong style={{ color: '#ea4335' }}>⏳ Awaiting Approval</strong>
                  <p style={{ margin: '6px 0 0 0', fontSize: 12, color: 'var(--muted)' }}>
                    This content is pending approval. <a href="/approvals" style={{ color: '#ea4335', textDecoration: 'none', fontWeight: 600 }}>Click here</a> to review.
                  </p>
                </div>
              )}
              {selectedContent.files && selectedContent.files.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <strong>Files:</strong>
                  <ul style={{ margin: '6px 0', paddingLeft: 20 }}>
                    {selectedContent.files.map((file, idx) => (
                      <li key={idx} style={{ fontSize: 13, color: 'var(--muted)' }}>
                        {file.filename} ({(file.size / 1024).toFixed(2)} KB)
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
