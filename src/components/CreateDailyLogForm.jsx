import React, { useState, useContext } from 'react'
import { authFetch } from '../utils/api'
import { AuthContext } from '../context/AuthProvider'
import './create-forms.css'

export default function CreateDailyLogForm({ clients = [], users = [], onCreated, onClose }) {
  const { user: currentUser } = useContext(AuthContext)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [clientId, setClientId] = useState(clients[0]?._id || '')
  const [assignedTo, setAssignedTo] = useState(users[0]?._id || '')
  const [type, setType] = useState('generic')
  const [priority, setPriority] = useState('medium')
  const [dueDate, setDueDate] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const isAdmin = currentUser?.roles?.some(r => ['admin', 'superadmin'].includes(r))

  if (!isAdmin) return null

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const res = await authFetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          clientId,
          assignedTo,
          type,
          priority,
          dueDate: dueDate || undefined
        })
      })

      if (!res.ok) throw new Error('Failed to create task')

      setTitle('')
      setDescription('')
      setType('generic')
      setPriority('medium')
      setDueDate('')
      onCreated?.()
    } catch (err) {
      setError(err.message || 'Error creating task')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form className="create-form" onSubmit={handleSubmit}>
      <div className="form-header">
        <h4>📋 Create Daily Log Task</h4>
        <button type="button" className="close-btn" onClick={onClose}>✕</button>
      </div>

      {error && <div className="form-error">{error}</div>}

      <div className="form-group">
        <label>Task Title</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Task title"
          required
        />
      </div>

      <div className="form-group">
        <label>Description</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Task description"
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
          <label>Assign To</label>
          <select value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} required>
            {users.map((u) => (
              <option key={u._id} value={u._id}>{u.username}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="form-row">
        <div className="form-group">
          <label>Type</label>
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="generic">Generic Task</option>
            <option value="approval">Approval Task</option>
          </select>
        </div>

        <div className="form-group">
          <label>Priority</label>
          <select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
        </div>
      </div>

      <div className="form-group">
        <label>Due Date</label>
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
        />
      </div>

      <div className="form-actions">
        <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? 'Creating...' : 'Create Task'}
        </button>
      </div>
    </form>
  )
}
