import React, { useState, useContext } from 'react'
import { authFetch } from '../utils/api'
import { AuthContext } from '../context/AuthProvider'
import './create-forms.css'

export default function CreateContentForm({ clients = [], users = [], onCreated, onClose }) {
  const { user: currentUser } = useContext(AuthContext)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [clientId, setClientId] = useState(clients[0]?._id || '')
  const [contentType, setContentType] = useState('graphic')
  const [assignedTo, setAssignedTo] = useState('')
  const [scheduledDate, setScheduledDate] = useState('')
  const [fileUrl, setFileUrl] = useState('')
  const [fileName, setFileName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [previewUrl, setPreviewUrl] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)

  const isAdmin = currentUser?.roles?.some(r => ['admin', 'superadmin'].includes(r))

  if (!isAdmin) return null

  function handleFileChange(e) {
    const file = e.target.files?.[0]
    if (file) {
      setFileName(file.name)
      setSelectedFile(file)
      // For preview
      const reader = new FileReader()
      reader.onloadend = () => {
        setPreviewUrl(reader.result)
      }
      reader.readAsDataURL(file)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (!fileName && !fileUrl) {
        throw new Error('Please select a file or provide URL')
      }

      let uploadedFiles = []
      if (selectedFile) {
        const fd = new FormData()
        fd.append('files', selectedFile)
        
        // upload files
        const uploadRes = await authFetch('/api/uploads', {
          method: 'POST',
          body: fd
        })
        if (!uploadRes.ok) {
          const errText = await uploadRes.text()
          throw new Error(errText || 'File upload failed')
        }
        const uploadData = await uploadRes.json()
        uploadedFiles = uploadData.files || []
      } else if (fileUrl) {
        uploadedFiles = [{
          url: fileUrl,
          filename: fileName || 'Linked File',
          mimetype: getMimeType(contentType, fileName || 'Linked File'),
          size: 0
        }]
      }

      const res = await authFetch('/api/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          clientId,
          type: contentType,
          assignedTo: assignedTo || undefined,
          scheduledDate: scheduledDate || undefined,
          files: uploadedFiles,
          status: 'draft'
        })
      })

      if (!res.ok) {
        const errData = await res.json()
        throw new Error(errData.message || 'Failed to create content')
      }

      setTitle('')
      setDescription('')
      setContentType('graphic')
      setAssignedTo('')
      setScheduledDate('')
      setFileUrl('')
      setFileName('')
      setPreviewUrl('')
      setSelectedFile(null)
      onCreated?.()
    } catch (err) {
      setError(err.message || 'Error creating content')
    } finally {
      setLoading(false)
    }
  }

  function getMimeType(type, filename = '') {
    const mimeTypes = {
      'graphic': 'image/jpeg',
      'video': 'video/mp4',
      'post': 'text/plain',
      'story': 'image/jpeg'
    }
    return mimeTypes[type] || 'application/octet-stream'
  }

  return (
    <form className="create-form" onSubmit={handleSubmit}>
      <div className="form-header">
        <h4>📦 Create Content</h4>
        <button type="button" className="close-btn" onClick={onClose}>✕</button>
      </div>

      {error && <div className="form-error">{error}</div>}

      <div className="form-group">
        <label>Content Title</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Content title"
          required
        />
      </div>

      {users.length > 0 && (
        <div className="form-group">
          <label>Assign To</label>
          <select value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
            <option value="">Assign to me</option>
            {users.map((u) => (
              <option key={u._id} value={u._id}>{u.username || u.fullName || u.email}</option>
            ))}
          </select>
        </div>
      )}

      <div className="form-group">
        <label>Description</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Content description"
          rows={3}
        />
      </div>

      <div className="form-row">
        <div className="form-group">
          <label>Client</label>
          <select value={clientId} onChange={(e) => setClientId(e.target.value)} required>
            {clients.map((c) => (
              <option key={c._id} value={c._id}>{c.name}</option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label>Content Type</label>
          <select value={contentType} onChange={(e) => setContentType(e.target.value)}>
            <option value="graphic">🖼️ Graphic</option>
            <option value="video">🎥 Video</option>
            <option value="post">📝 Post</option>
            <option value="story">📖 Story</option>
          </select>
        </div>
      </div>

      <div className="form-group">
        <label>Scheduled Date (Optional)</label>
        <input
          type="date"
          value={scheduledDate}
          onChange={(e) => setScheduledDate(e.target.value)}
        />
      </div>

      <div className="form-group">
        <label>Upload File</label>
        <div className="file-upload">
          <input
            type="file"
            onChange={handleFileChange}
            accept={contentType === 'video' ? 'video/*' : 'image/*'}
            id="file-input"
            className="file-input"
          />
          <label htmlFor="file-input" className="file-label">
            {fileName ? `✓ ${fileName}` : `Choose ${contentType === 'video' ? 'Video' : 'Image'}`}
          </label>
        </div>
      </div>

      {previewUrl && (
        <div className="preview">
          {contentType === 'video' ? (
            <video src={previewUrl} style={{ maxWidth: '100%', maxHeight: '200px' }} controls />
          ) : (
            <img src={previewUrl} alt="Preview" style={{ maxWidth: '100%', maxHeight: '200px', objectFit: 'cover' }} />
          )}
        </div>
      )}

      <div className="form-group">
        <label>File URL (Alternative)</label>
        <input
          type="url"
          value={fileUrl}
          onChange={(e) => setFileUrl(e.target.value)}
          placeholder="https://example.com/media/file.jpg"
        />
      </div>

      <div className="form-actions">
        <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? 'Creating...' : 'Create Content'}
        </button>
      </div>
    </form>
  )
}
