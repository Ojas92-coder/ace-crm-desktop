import React, { useState } from 'react'
import { authFetch } from '../utils/api'
import './approval-form.css'

export default function AddApprovalForm({ clients = [], onClose, onCreated, initialClientId = '', initialDescription = '', initialAttachments = [] }){
  const [clientId, setClientId] = useState(initialClientId || clients[0]?._id || '')
  const [description, setDescription] = useState(initialDescription || '')
  const [notes, setNotes] = useState('')
  // attachments prop may be array of {type,url,filename} or newline string
  const [attachments, setAttachments] = useState(Array.isArray(initialAttachments) ? (initialAttachments.map(a => a.url || a.filename || '').join('\n')) : (initialAttachments || ''))
  const [files, setFiles] = useState([])
  const [filePreviews, setFilePreviews] = useState([])
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  function handleFileChange(e){
    const selectedFiles = Array.from(e.target.files || [])
    setFiles(selectedFiles)
    
    // Create previews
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

  async function submit(e){
    e.preventDefault()
    setError(null)
    setLoading(true)
    
    try {
      if(!clientId) throw new Error('Please select a client')
      if(!description) throw new Error('Please enter a description')
      
      // upload files first if provided
      const uploaded = []
      if(files.length){
        console.log('Uploading files:', files)
        const form = new FormData()
        for(const f of files) form.append('files', f)
        const upl = await authFetch('/api/uploads', { method: 'POST', body: form })
        if(!upl.ok){ 
          const t = await upl.text()
          throw new Error(t || 'File upload failed') 
        }
        const data = await upl.json()
        console.log('Upload response:', data)
        for(const fi of (data.files||[])) {
          uploaded.push({ 
            type: 'file', 
            url: fi.url, 
            filename: fi.filename 
          })
        }
        console.log('Uploaded attachments:', uploaded)
      }

      const linkList = (attachments||'').split('\n').map(s=>s.trim()).filter(Boolean).map(u=>({ type: 'link', url: u }))
      const payload = { 
        clientId, 
        type: 'approval', 
        description, 
        attachments: [...uploaded, ...linkList], 
        status: 'new',
        priority: 'high',
        dueDate: new Date(Date.now() + 7*24*60*60*1000).toISOString()
      }
      
      const res = await authFetch('/api/tasks', { 
        method: 'POST', 
        headers: {'Content-Type':'application/json'}, 
        body: JSON.stringify(payload) 
      })
      
      if(!res.ok){ 
        const t = await res.text()
        throw new Error(t || 'Create failed') 
      }
      
      const result = await res.json()
      console.log('Approval created:', result)
      
      // Reset form
      setClientId(clients[0]?._id || '')
      setDescription('')
      setAttachments('')
      setFiles([])
      setFilePreviews([])
      
      // Notify parent to close and refresh
      onCreated && onCreated()
    }catch(e){ 
      console.error('Form error:', e)
      setError(e.message || 'Error creating approval') 
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="approval-form-backdrop">
      <div className="approval-form-modal">
        <div className="approval-form-header">
          <h2>Create Approval Request</h2>
          <button 
            type="button" 
            className="close-button" 
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <form onSubmit={submit} className="approval-form">
          {/* Client Selection */}
          <div className="form-group">
            <label htmlFor="client">Client *</label>
            <select 
              id="client"
              value={clientId} 
              onChange={e => setClientId(e.target.value)}
              required
            >
              <option value="">Select a client...</option>
              {clients.map(c => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
          </div>

          {/* Description */}
          <div className="form-group">
            <label htmlFor="description">What needs approval? *</label>
            <textarea 
              id="description"
              value={description} 
              onChange={e => setDescription(e.target.value)}
              placeholder="Describe the content that needs approval (e.g., Facebook ad copy, Instagram post content, video script, etc.)"
              rows="4"
              required
            />
            <div className="char-count">{description.length} characters</div>
          </div>

          {/* Notes */}
          <div className="form-group">
            <label htmlFor="notes">Additional Notes</label>
            <textarea 
              id="notes"
              value={notes} 
              onChange={e => setNotes(e.target.value)}
              placeholder="Any specific feedback or requirements?"
              rows="3"
            />
          </div>

          {/* File Upload */}
          <div className="form-group">
            <label>Upload Files (Images & Videos)</label>
            <div className="file-upload-section">
              <div className="file-input-wrapper">
                <input 
                  type="file" 
                  id="file-input"
                  multiple 
                  onChange={handleFileChange}
                  accept="image/*,video/*"
                  className="file-input-hidden"
                />
                <label htmlFor="file-input" className="file-upload-label">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                    <polyline points="17 8 12 3 7 8"></polyline>
                    <line x1="12" y1="3" x2="12" y2="15"></line>
                  </svg>
                  <span className="upload-text">Click to upload or drag and drop</span>
                  <span className="upload-hint">PNG, JPG, MP4, WebM (max. 50MB)</span>
                </label>
              </div>

              {/* File Previews */}
              {filePreviews.length > 0 && (
                <div className="file-previews">
                  {filePreviews.map((file, idx) => (
                    <div key={idx} className="file-preview-card">
                      <div className="file-preview-media">
                        {file.isImage ? (
                          <img src={file.url} alt={file.name} className="preview-img" />
                        ) : file.isVideo ? (
                          <video src={file.url} className="preview-video" controls />
                        ) : (
                          <div className="preview-icon">📎</div>
                        )}
                      </div>
                      <div className="file-preview-info">
                        <div className="file-name">{file.name}</div>
                        <div className="file-size">{file.size} KB</div>
                      </div>
                      <button
                        type="button"
                        className="remove-file-btn"
                        onClick={() => removeFile(idx)}
                        title="Remove file"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* URLs */}
          <div className="form-group">
            <label htmlFor="attachments">Or add URLs (one per line)</label>
            <textarea 
              id="attachments"
              value={attachments} 
              onChange={e => setAttachments(e.target.value)} 
              placeholder="https://..."
              rows="3"
            />
            <div className="form-hint">Add links to images, videos, or documents</div>
          </div>

          {/* Error Message */}
          {error && (
            <div className="form-error">
              <div className="error-icon">⚠</div>
              <div>{error}</div>
            </div>
          )}

          {/* Form Actions */}
          <div className="form-actions">
            <button 
              type="button" 
              onClick={onClose} 
              className="btn-cancel"
              disabled={loading}
            >
              Cancel
            </button>
            <button 
              type="submit" 
              className="btn-submit"
              disabled={loading}
            >
              {loading ? 'Creating...' : 'Create Approval Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

