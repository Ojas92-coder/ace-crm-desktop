import React from 'react'
import { NavLink } from 'react-router-dom'
import {
  Building2,
  Mail,
  Phone,
  MapPin,
  Globe,
  Camera,
  Share2,
  ArrowUpRight,
  Pencil,
  Trash2,
  User,
  CheckCircle2,
  AlertCircle
} from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import './clients.css'

export default function ClientCard({ client, onUpdated, onEdit }) {
  function normalizeUrl(u) {
    if (!u) return ''
    const s = String(u).trim()
    if (s === '#' || !s) return ''
    if (s.startsWith('http://') || s.startsWith('https://')) return s
    return 'https://' + s.replace(/^\/+/, '')
  }

  async function doDelete() {
    if (!confirm(`Are you sure you want to delete "${client.name}"? This will remove all associated settings.`)) return
    try {
      const res = await authFetch('/api/clients/' + client._id, { method: 'DELETE' })
      if (!res.ok) throw new Error('Delete failed')
      onUpdated && onUpdated()
    } catch (e) {
      alert(e.message || 'Error deleting client')
    }
  }

  const current = auth.getUser()
  const roles = current?.roles || (current?.role ? [current.role] : [])
  const isAdmin = roles.some(r => typeof r === 'string' && ['admin', 'superadmin'].includes(r.toLowerCase()))

  const status = String(client.status || 'active').toLowerCase()
  const isActive = status === 'active'

  const contactName = client.contactInfo?.name && client.contactInfo.name !== '—' ? client.contactInfo.name : null
  const email = client.contactInfo?.email && client.contactInfo.email !== '—' ? client.contactInfo.email : null
  const phone = client.contactInfo?.phone && client.contactInfo.phone !== '—' ? client.contactInfo.phone : null
  const address = client.contactInfo?.address && client.contactInfo.address !== '—' ? client.contactInfo.address : null

  const websiteUrl = normalizeUrl(client.website)
  const socialLinks = client.socialLinks || {}

  async function toggleStatus(e) {
    e.stopPropagation()
    const nextStatus = isActive ? 'inactive' : 'active'
    try {
      const res = await authFetch('/api/clients/' + (client._id || client.id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      })
      if (!res.ok) throw new Error('Could not update status')
      onUpdated && onUpdated()
    } catch (err) {
      alert(err.message || 'Status update failed')
    }
  }

  return (
    <div className="client-card">
      {/* 1. Header: Monogram Avatar, Title & Tags, Status Pill */}
      <div className="client-card-header">
        <div className="client-card-brand">
          <div className="client-avatar-monogram">
            {client.name ? client.name.charAt(0).toUpperCase() : 'C'}
          </div>

          <div className="client-title-col">
            <h3 className="client-card-name" title={client.name}>
              {client.name}
            </h3>
            <div className="client-tags-row">
              <span className="client-industry-tag">
                {client.industry || client.category || 'Retainer Client'}
              </span>
              {client.tier && (
                <span className="client-tier-tag">{client.tier}</span>
              )}
            </div>
          </div>
        </div>

        <div className="client-card-status-col">
          <button
            type="button"
            className={`client-status-pill ${status}`}
            onClick={isAdmin ? toggleStatus : undefined}
            title={isAdmin ? `Click to mark ${isActive ? 'Inactive' : 'Active'}` : status}
            style={{ border: 'none', cursor: isAdmin ? 'pointer' : 'default' }}
          >
            <span className="status-dot" />
            <span>{isActive ? 'Active' : 'Paused'}</span>
          </button>
        </div>
      </div>

      {/* 2. Body: Contact Details */}
      <div className="client-card-body">
        {contactName && (
          <div className="client-contact-item" title={`Contact Person: ${contactName}`}>
            <User size={13} className="contact-icon" />
            <span className="contact-text">{contactName}</span>
          </div>
        )}

        {email && (
          <div className="client-contact-item" title={email}>
            <Mail size={13} className="contact-icon" />
            <a
              href={`mailto:${email}`}
              className="contact-link"
              onClick={e => e.stopPropagation()}
            >
              {email}
            </a>
          </div>
        )}

        {phone && (
          <div className="client-contact-item" title={phone}>
            <Phone size={13} className="contact-icon" />
            <a
              href={`tel:${phone}`}
              className="contact-link"
              onClick={e => e.stopPropagation()}
            >
              {phone}
            </a>
          </div>
        )}

        {address && (
          <div className="client-contact-item address-item" title={address}>
            <MapPin size={13} className="contact-icon" />
            <span className="contact-text address-text">{address}</span>
          </div>
        )}
      </div>

      {/* 3. Footer: Dedicated Workspace Action + Sleek Icon Links & Admin Controls */}
      <div className="client-card-footer">
        <NavLink
          to={`/clients/${client._id || client.id}`}
          className="btn-open-client-workspace"
          onClick={e => e.stopPropagation()}
          title="Open dedicated client CRM dashboard"
        >
          <span>View Dashboard</span>
          <ArrowUpRight size={14} />
        </NavLink>

        <div className="client-quick-icons-group">
          {websiteUrl && (
            <a
              href={websiteUrl}
              target="_blank"
              rel="noreferrer"
              className="client-icon-btn"
              title="Visit Website"
              onClick={e => e.stopPropagation()}
            >
              <Globe size={14} />
            </a>
          )}

          {socialLinks.instagram && normalizeUrl(socialLinks.instagram) && (
            <a
              href={normalizeUrl(socialLinks.instagram)}
              target="_blank"
              rel="noreferrer"
              className="client-icon-btn"
              title="Instagram Profile"
              onClick={e => e.stopPropagation()}
            >
              <Camera size={14} />
            </a>
          )}

          {socialLinks.facebook && normalizeUrl(socialLinks.facebook) && (
            <a
              href={normalizeUrl(socialLinks.facebook)}
              target="_blank"
              rel="noreferrer"
              className="client-icon-btn"
              title="Facebook Page"
              onClick={e => e.stopPropagation()}
            >
              <Share2 size={14} />
            </a>
          )}

          {isAdmin && (
            <>
              <button
                type="button"
                className="client-icon-btn"
                title="Edit Client Info"
                onClick={e => {
                  e.stopPropagation()
                  onEdit && onEdit()
                }}
              >
                <Pencil size={13} />
              </button>

              <button
                type="button"
                className="client-icon-btn danger"
                title="Delete Client"
                onClick={e => {
                  e.stopPropagation()
                  doDelete()
                }}
              >
                <Trash2 size={13} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
