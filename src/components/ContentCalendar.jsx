import React, { useState, useEffect } from 'react'
import { authFetch } from '../utils/api'
import './content-calendar.css'

export default function ContentCalendar({ clientId, clientName }){
  const [content, setContent] = useState([])
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [selectedDate, setSelectedDate] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [users, setUsers] = useState([])

  useEffect(() => {
    loadContent()
    loadUsers()
  }, [clientId])

  async function loadUsers(){
    try{
      const res = await authFetch('/api/users')
      if(res.ok) setUsers(await res.json())
    }catch(e){
      console.error('Error loading users:', e)
    }
  }

  async function loadContent(){
    setLoading(true)
    setError(null)
    try{
      console.log('Loading content for client:', clientId)
      const res = await authFetch(`/api/content/client/${clientId}`)
      if(!res.ok) {
        const errText = await res.text()
        throw new Error(`API Error: ${res.status} ${errText}`)
      }
      const data = await res.json()
      console.log('Content loaded:', data)
      setContent(data)
    }catch(e){
      console.error('Error loading content:', e)
      setError(e.message)
    }finally{
      setLoading(false)
    }
  }

  async function generateShareLink(){
    try{
      setError(null)
      if(!clientId) throw new Error('Client ID missing')
      const res = await authFetch(`/api/content/client/${clientId}/share`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) })
      if(!res.ok){ const t = await res.text(); throw new Error(t || 'Failed to create share') }
      const data = await res.json()
      const link = `${window.location.origin}/api/content/share/${data.token}`
      window.prompt('Shareable calendar URL (read-only):', link)
    }catch(e){ console.error('Share error', e); setError(e.message || 'Error creating share') }
  }

  // Get days in month
  const getDaysInMonth = (date) => {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  }

  // Get first day of month
  const getFirstDayOfMonth = (date) => {
    return new Date(date.getFullYear(), date.getMonth(), 1).getDay()
  }

  // Format date as YYYY-MM-DD
  const formatDateKey = (date) => {
    return date.toISOString().split('T')[0]
  }

  // Get content count for each date
  const getContentForDate = (date) => {
    const dateKey = formatDateKey(date)
    return content.filter(c => formatDateKey(new Date(c.scheduledDate)) === dateKey)
  }

  return (
    <div className="content-calendar-container">
      <div className="calendar-header">
        <h3>Content Calendar - {clientName}</h3>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button className="btn-primary" onClick={() => setShowForm(true)}>+ Add Content</button>
          <button className="btn-secondary" onClick={generateShareLink} disabled={!clientId}>Share</button>
        </div>
      </div>

      {loading && (
        <div style={{ padding: '20px', textAlign: 'center', color: 'var(--muted)' }}>
          Loading calendar...
        </div>
      )}

      {error && (
        <div style={{ 
          padding: '12px', 
          background: '#fce8e6', 
          color: '#c5221f', 
          borderRadius: '4px', 
          marginBottom: '12px',
          fontSize: '13px'
        }}>
          ⚠️ {error}
        </div>
      )}

      {!loading && (
        <>
          <div className="calendar-controls">
            <button 
              onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1))}
              className="btn-nav"
            >
              ←
            </button>
            <span className="month-label">{currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>
            <button 
              onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1))}
              className="btn-nav"
            >
              →
            </button>
          </div>

          <div className="calendar-weekdays">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
              <div key={day} className="weekday">{day}</div>
            ))}
          </div>

          <div className="calendar-grid">
            {Array(getFirstDayOfMonth(currentMonth)).fill(null).map((_, idx) => (
              <div key={`empty-${idx}`} className="calendar-day empty"></div>
            ))}
            {Array(getDaysInMonth(currentMonth)).fill(null).map((_, idx) => {
              const date = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), idx + 1)
              const dateContent = getContentForDate(date)
              const isSelected = selectedDate && formatDateKey(selectedDate) === formatDateKey(date)
              const isToday = formatDateKey(date) === formatDateKey(new Date())
              
              return (
                <div 
                  key={formatDateKey(date)}
                  className={`calendar-day ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''} ${dateContent.length > 0 ? 'has-content' : ''}`}
                  onClick={() => setSelectedDate(date)}
                >
                  <div className="day-number">{date.getDate()}</div>
                  {dateContent.length > 0 && (
                    <div className="day-content-count">{dateContent.length}</div>
                  )}
                </div>
              )
            })}
          </div>

          {selectedDate && (
            <div className="date-content-panel">
              <div className="panel-header">
                <h4>{selectedDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</h4>
                <button 
                  className="btn-close"
                  onClick={() => setSelectedDate(null)}
                >
                  ×
                </button>
              </div>

              <div className="date-content-list">
                {getContentForDate(selectedDate).map(item => (
                  <ContentItem 
                    key={item._id} 
                    item={item}
                    users={users}
                    onCreatedApproval={loadContent}
                  />
                ))}
                {getContentForDate(selectedDate).length === 0 && (
                  <div className="empty-content">
                    <div className="empty-icon">📅</div>
                    <div className="empty-text">No content scheduled for this date</div>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {showForm && (
        <AddContentForm 
          clientId={clientId}
          users={users}
          onClose={() => setShowForm(false)}
          onCreated={() => {
            setShowForm(false)
            loadContent()
          }}
        />
      )}
    </div>
  )
}

function ContentItem({ item, users = [], onCreatedApproval }){
  const [loadingApproval, setLoadingApproval] = useState(false)
  const [assigning, setAssigning] = useState(false)

  async function handleCreateApproval(){
    try{
      setLoadingApproval(true)
      const res = await authFetch(`/api/content/${item._id}/create-approval`, { method: 'POST' })
      if(!res.ok) throw new Error('Failed to create approval')
      alert('Approval request created! Navigate to Approvals page to review.')
      onCreatedApproval && onCreatedApproval()
    }catch(e){
      console.error('Error:', e)
      alert(e.message || 'Error creating approval')
    }finally{
      setLoadingApproval(false)
    }
  }

  async function assignContent(userId){
    try{
      setAssigning(true)
      const res = await authFetch(`/api/content/${item._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignedTo: userId })
      })
      if(!res.ok) throw new Error('Failed to assign content')
      onCreatedApproval && onCreatedApproval()
    }catch(e){
      console.error('Assign content error:', e)
      alert(e.message || 'Error assigning content')
    }finally{
      setAssigning(false)
    }
  }

  return (
    <div className="content-item">
      <div className="content-item-info">
        <div className="content-title">{item.title || 'Untitled'}</div>
        <div className="content-type">{item.type}</div>
        {item.description && (
          <div className="content-description">{item.description}</div>
        )}
        <div className="content-description">
          Owner: {item.assignedTo?.username || item.assignedTo?.fullName || item.assignedTo?.email || 'Unassigned'}
        </div>
      </div>

      <div className="content-files">
        {item.files && item.files.map((file, idx) => (
          <a 
            key={idx}
            href={file.url}
            target="_blank"
            rel="noreferrer"
            className="file-link"
            title={file.filename}
          >
            {file.filename?.substring(0, 20)}...
          </a>
        ))}
      </div>

      <div className="content-actions">
        <button 
          className="btn-secondary"
          onClick={handleCreateApproval}
          disabled={loadingApproval}
        >
          {loadingApproval ? 'Creating...' : 'Send to Approval'}
        </button>
        {users.length > 0 && (
          <select
            value={item.assignedTo?._id || ''}
            onChange={event => assignContent(event.target.value)}
            disabled={assigning}
            className="content-assignee-select"
          >
            <option value="">Assign owner</option>
            {users.map(user => (
              <option key={user._id} value={user._id}>{user.username || user.fullName || user.email}</option>
            ))}
          </select>
        )}
      </div>
    </div>
  )
}

function AddContentForm({ clientId, users = [], onClose, onCreated }){
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [scheduledDate, setScheduledDate] = useState(new Date().toISOString().split('T')[0])
  const [type, setType] = useState('graphic')
  const [assignedTo, setAssignedTo] = useState('')
  const [files, setFiles] = useState([])
  const [filePreviews, setFilePreviews] = useState([])
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  function handleFileChange(e){
    const selectedFiles = Array.from(e.target.files || [])
    setFiles(selectedFiles)
    
    const previews = selectedFiles.map(file => ({
      name: file.name,
      size: (file.size / 1024).toFixed(2),
      type: file.type,
      url: URL.createObjectURL(file),
      isImage: file.type.startsWith('image/'),
      isVideo: file.type.startsWith('video/')
    }))
    setFilePreviews(previews)
  }

  function removeFile(index){
    setFiles(files.filter((_, i) => i !== index))
    setFilePreviews(filePreviews.filter((_, i) => i !== index))
  }

  async function handleSubmit(e){
    e.preventDefault()
    setError(null)
    setLoading(true)

    try{
      if(!title) throw new Error('Title is required')
      if(!scheduledDate) throw new Error('Please select a date')
      if(files.length === 0) throw new Error('Please upload at least one file')

      // Upload files first
      const uploaded = []
      if(files.length){
        const form = new FormData()
        for(const f of files) form.append('files', f)
        const upl = await authFetch('/api/uploads', { method: 'POST', body: form })
        if(!upl.ok) throw new Error('File upload failed')
        const data = await upl.json()
        for(const fi of (data.files||[])) {
          uploaded.push({ 
            url: fi.url, 
            filename: fi.filename,
            mimetype: fi.mimetype,
            size: fi.size
          })
        }
      }

      // Create content
      const payload = {
        clientId,
        title,
        description,
        scheduledDate: new Date(scheduledDate),
        type,
        assignedTo: assignedTo || undefined,
        files: uploaded
      }

      const res = await authFetch('/api/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })

      if(!res.ok) throw new Error('Failed to create content')
      onCreated && onCreated()
    }catch(e){
      console.error('Error:', e)
      setError(e.message || 'Error creating content')
    }finally{
      setLoading(false)
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal">
        <div className="modal-header">
          <h3>Add Content</h3>
          <button className="btn-close" onClick={onClose}>×</button>
        </div>

        <form onSubmit={handleSubmit} className="add-content-form">
          <div className="form-group">
            <label>Content Title *</label>
            <input 
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g., Instagram Post - Product Launch"
              required
            />
          </div>

          <div className="form-group">
            <label>Description</label>
            <textarea 
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Add any notes or requirements"
              rows="3"
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Scheduled Date *</label>
              <input 
                type="date"
                value={scheduledDate}
                onChange={e => setScheduledDate(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label>Content Type *</label>
              <select value={type} onChange={e => setType(e.target.value)}>
                <option value="graphic">Graphic</option>
                <option value="video">Video</option>
                <option value="post">Post</option>
                <option value="story">Story</option>
              </select>
            </div>
          </div>

          {users.length > 0 && (
            <div className="form-group">
              <label>Assign To</label>
              <select value={assignedTo} onChange={e => setAssignedTo(e.target.value)}>
                <option value="">Assign to me</option>
                {users.map(user => (
                  <option key={user._id} value={user._id}>{user.username || user.fullName || user.email}</option>
                ))}
              </select>
            </div>
          )}

          <div className="form-group">
            <label>Upload Files *</label>
            <div className="file-upload-wrapper">
              <input 
                type="file"
                id="file-input"
                multiple
                onChange={handleFileChange}
                accept="image/*,video/*"
                className="file-input-hidden"
              />
              <label htmlFor="file-input" className="file-upload-label">
                <span>📁 Click to upload or drag and drop</span>
                <span className="hint">PNG, JPG, MP4, WebM (max 50MB each)</span>
              </label>
            </div>

            {filePreviews.length > 0 && (
              <div className="file-previews">
                {filePreviews.map((file, idx) => (
                  <div key={idx} className="file-preview">
                    {file.isImage ? (
                      <img src={file.url} alt={file.name} />
                    ) : file.isVideo ? (
                      <video src={file.url} controls />
                    ) : (
                      <div className="preview-placeholder">📎</div>
                    )}
                    <div className="preview-info">
                      <div className="preview-name">{file.name}</div>
                      <div className="preview-actions">
                        <button type="button" onClick={() => removeFile(idx)} className="btn-remove">Remove</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {error && (
            <div className="error-message">{error}</div>
          )}

          <div className="form-actions">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Uploading...' : 'Add Content'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
