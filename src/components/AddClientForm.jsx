import React, { useEffect, useState } from 'react'
import {
  Building2,
  Globe,
  Layers,
  UserCheck,
  Share2,
  FileText,
  X,
  Check,
  Sparkles,
  Mail,
  Phone,
  MapPin
} from 'lucide-react'
import { authFetch } from '../utils/api'
import auth from '../utils/auth'
import './clients.css'

const INDUSTRY_CHIPS = [
  'E-commerce & D2C',
  'Real Estate & PropTech',
  'SaaS & Software',
  'Health & Wellness'
]

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active Managed Account', dot: '#10b981' },
  { value: 'inactive', label: 'Inactive / Paused', dot: '#f59e0b' },
  { value: 'past', label: 'Past Client', dot: '#94a3b8' }
]

const ONBOARDING_PLANS = [
  {
    key: 'social_media',
    title: 'Social Media Management',
    badge: '12 Steps',
    desc: 'Kickoff, brand kit, competitor research, content pillars, calendar, design/video & reporting.'
  },
  {
    key: 'ads',
    title: 'Performance Ads & Funnel',
    badge: '12 Steps',
    desc: 'Offer & funnel audit, pixel/conversion QA, audience research, creatives, launch & ROAS scaling.'
  },
  {
    key: 'website',
    title: 'Website & Tech Build',
    badge: '12 Steps',
    desc: 'Discovery, sitemap, wireframes, UI design, responsive build, CMS, SEO & production launch.'
  },
  {
    key: 'branding',
    title: 'Brand Identity & Design',
    badge: '12 Steps',
    desc: 'Brand questionnaire, moodboard, primary logo, typography & color system, guidelines deck.'
  },
  {
    key: 'production',
    title: 'Video & Content Production',
    badge: '12 Steps',
    desc: 'Creative brief, scripting, storyboard, shoot execution, rough cut, color/sound & master delivery.'
  }
]

export default function AddClientForm({ onClose, onCreated, client, onUpdated }) {
  const isEdit = Boolean(client && (client._id || client.id))
  const [activeTab, setActiveTab] = useState('general') // 'general' | 'onboarding' | 'contact' | 'social'

  const [name, setName] = useState('')
  const [industry, setIndustry] = useState('')
  const [website, setWebsite] = useState('')
  const [status, setStatus] = useState('active')
  const [notes, setNotes] = useState('')

  const [onboardingTemplate, setOnboardingTemplate] = useState('social_media')

  const [contactName, setContactName] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [address, setAddress] = useState('')

  const [facebook, setFacebook] = useState('')
  const [twitter, setTwitter] = useState('')
  const [linkedin, setLinkedin] = useState('')
  const [instagram, setInstagram] = useState('')
  const [youtube, setYoutube] = useState('')
  const [tiktok, setTiktok] = useState('')

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (client) {
      setName(client.name || '')
      setIndustry(client.industry || client.contactInfo?.industry || '')
      setWebsite(client.website || '')
      setStatus(client.status || 'active')
      setNotes(client.notes || client.contactInfo?.notes || '')
      setContactName(client.contactInfo?.name || '')
      setContactEmail(client.contactInfo?.email || '')
      setContactPhone(client.contactInfo?.phone || '')
      setAddress(client.contactInfo?.address || '')
      setFacebook(client.socialLinks?.facebook || '')
      setTwitter(client.socialLinks?.twitter || '')
      setLinkedin(client.socialLinks?.linkedin || '')
      setInstagram(client.socialLinks?.instagram || '')
      setYoutube(client.socialLinks?.youtube || '')
      setTiktok(client.socialLinks?.tiktok || '')
    }
  }, [client])

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        onClose && onClose()
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault()
        handleSubmit()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  async function handleSubmit(e) {
    if (e) e.preventDefault()
    setError(null)
    if (!name.trim()) {
      setActiveTab('general')
      return setError('Business / Client Name is required')
    }

    const socialLinks = {}
    if (facebook.trim()) socialLinks.facebook = facebook.trim()
    if (twitter.trim()) socialLinks.twitter = twitter.trim()
    if (linkedin.trim()) socialLinks.linkedin = linkedin.trim()
    if (instagram.trim()) socialLinks.instagram = instagram.trim()
    if (youtube.trim()) socialLinks.youtube = youtube.trim()
    if (tiktok.trim()) socialLinks.tiktok = tiktok.trim()

    const payload = {
      name: name.trim(),
      companyName: name.trim(),
      industry: industry.trim(),
      website: website.trim(),
      status,
      notes: notes.trim(),
      contactInfo: {
        name: contactName.trim(),
        email: contactEmail.trim(),
        phone: contactPhone.trim(),
        address: address.trim(),
        industry: industry.trim(),
        notes: notes.trim()
      },
      socialLinks: Object.keys(socialLinks).length ? socialLinks : undefined,
      onboardingTemplate,
      ownerUserId: auth.getUser()?.id
    }

    setSaving(true)
    try {
      const targetId = client?._id || client?.id
      const res = isEdit
        ? await authFetch('/api/clients/' + targetId, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          })
        : await authFetch('/api/clients', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          })

      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error || data?.message || (isEdit ? 'Update failed' : 'Create failed'))
      }
      if (isEdit) onUpdated && onUpdated()
      else onCreated && onCreated()
    } catch (err) {
      setError(err.message || 'Error saving client')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="client-modal-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose && onClose() }}>
      <div className="client-modal-card">
        {/* Header */}
        <div className="client-modal-header">
          <div>
            <div className="client-modal-eyebrows">
              <span className="eyebrow-pill">
                <span className="eyebrow-dot" />
                CLIENT_PORTFOLIO // {isEdit ? 'EDIT' : 'NEW'}
              </span>
              {!isEdit && (
                <span className="eyebrow-sub">AUTO_DISPATCH_ONBOARDING</span>
              )}
            </div>
            <h2 className="client-modal-title">
              <Building2 size={20} className="title-icon" />
              <span>{isEdit ? 'Edit Client Account' : 'Add New Client Account'}</span>
            </h2>
            <p className="client-modal-subtitle">
              Configure client profile, assign an onboarding workflow, and initialize brand workspace
            </p>
          </div>
          <button type="button" className="client-modal-close" onClick={onClose} title="Close (ESC)">
            <X size={18} />
          </button>
        </div>

        {/* 4 Tabs */}
        <div className="client-modal-tabs">
          <button
            type="button"
            className={`client-modal-tab ${activeTab === 'general' ? 'active' : ''}`}
            onClick={() => setActiveTab('general')}
          >
            <Building2 size={14} />
            <span>General & Brand</span>
          </button>
          <button
            type="button"
            className={`client-modal-tab ${activeTab === 'onboarding' ? 'active' : ''}`}
            onClick={() => setActiveTab('onboarding')}
          >
            <Sparkles size={14} />
            <span>Onboarding Plan</span>
          </button>
          <button
            type="button"
            className={`client-modal-tab ${activeTab === 'contact' ? 'active' : ''}`}
            onClick={() => setActiveTab('contact')}
          >
            <UserCheck size={14} />
            <span>Point of Contact</span>
          </button>
          <button
            type="button"
            className={`client-modal-tab ${activeTab === 'social' ? 'active' : ''}`}
            onClick={() => setActiveTab('social')}
          >
            <Share2 size={14} />
            <span>Social & Channels</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="client-modal-form">
          <div className="client-modal-body">
            {activeTab === 'general' && (
              <div className="client-tab-pane">
                <div className="cm-field">
                  <label className="cm-label">Business / Client Name *</label>
                  <div className="cm-input-wrap">
                    <Building2 size={15} className="cm-input-icon" />
                    <input
                      value={name}
                      onChange={e => setName(e.target.value)}
                      placeholder="e.g. Acme Studio, Nova Health, Horizon PropTech"
                      required
                    />
                  </div>
                </div>

                <div className="cm-grid-2">
                  <div className="cm-field">
                    <label className="cm-label">Industry / Sector</label>
                    <div className="cm-input-wrap">
                      <Layers size={15} className="cm-input-icon" />
                      <input
                        value={industry}
                        onChange={e => setIndustry(e.target.value)}
                        placeholder="e.g. E-commerce, Real Estate"
                      />
                    </div>
                    <div className="cm-chip-row">
                      {INDUSTRY_CHIPS.map(chip => (
                        <button
                          key={chip}
                          type="button"
                          className={`cm-chip ${industry === chip ? 'active' : ''}`}
                          onClick={() => setIndustry(chip)}
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="cm-field">
                    <label className="cm-label">Official Website</label>
                    <div className="cm-input-wrap">
                      <Globe size={15} className="cm-input-icon" />
                      <input
                        value={website}
                        onChange={e => setWebsite(e.target.value)}
                        placeholder="https://company.com"
                      />
                    </div>
                  </div>
                </div>

                <div className="cm-field">
                  <label className="cm-label">Account Status</label>
                  <div className="cm-status-grid">
                    {STATUS_OPTIONS.map(opt => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`cm-status-pill ${status === opt.value ? `active status-${opt.value}` : ''}`}
                        onClick={() => setStatus(opt.value)}
                      >
                        <span className="cm-status-dot" style={{ background: opt.dot }} />
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="cm-field">
                  <label className="cm-label">
                    <FileText size={13} style={{ marginRight: 6, verticalAlign: -2 }} />
                    Internal Notes & Strategy Summary
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    placeholder="Key milestones, primary deliverables, brand voice guidelines or specific requirements..."
                  />
                </div>
              </div>
            )}

            {activeTab === 'onboarding' && (
              <div className="client-tab-pane">
                <div className="cm-plan-intro">
                  <Sparkles size={15} color="#0284c7" />
                  <span>
                    Creating this client automatically dispatches <strong>6 onboarding tasks</strong> and a{' '}
                    <strong>12-step pipeline</strong> based on the selected plan.
                  </span>
                </div>
                <div className="cm-plans-grid">
                  {ONBOARDING_PLANS.map(plan => (
                    <button
                      key={plan.key}
                      type="button"
                      className={`cm-plan-card ${onboardingTemplate === plan.key ? 'active' : ''}`}
                      onClick={() => setOnboardingTemplate(plan.key)}
                    >
                      <div className="cm-plan-top">
                        <strong>{plan.title}</strong>
                        <span className="cm-plan-badge">{plan.badge}</span>
                      </div>
                      <p>{plan.desc}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'contact' && (
              <div className="client-tab-pane">
                <div className="cm-grid-2">
                  <div className="cm-field">
                    <label className="cm-label">Contact Person Name</label>
                    <div className="cm-input-wrap">
                      <UserCheck size={15} className="cm-input-icon" />
                      <input
                        value={contactName}
                        onChange={e => setContactName(e.target.value)}
                        placeholder="e.g. Rajesh Sharma"
                      />
                    </div>
                  </div>

                  <div className="cm-field">
                    <label className="cm-label">Contact Email</label>
                    <div className="cm-input-wrap">
                      <Mail size={15} className="cm-input-icon" />
                      <input
                        type="email"
                        value={contactEmail}
                        onChange={e => setContactEmail(e.target.value)}
                        placeholder="client@company.com"
                      />
                    </div>
                  </div>
                </div>

                <div className="cm-grid-2">
                  <div className="cm-field">
                    <label className="cm-label">Phone / WhatsApp Number</label>
                    <div className="cm-input-wrap">
                      <Phone size={15} className="cm-input-icon" />
                      <input
                        value={contactPhone}
                        onChange={e => setContactPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                      />
                    </div>
                  </div>

                  <div className="cm-field">
                    <label className="cm-label">Office / Billing Address</label>
                    <div className="cm-input-wrap">
                      <MapPin size={15} className="cm-input-icon" />
                      <input
                        value={address}
                        onChange={e => setAddress(e.target.value)}
                        placeholder="City, State, Address"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'social' && (
              <div className="client-tab-pane">
                <div className="cm-grid-2">
                  <div className="cm-field">
                    <label className="cm-label">Instagram URL</label>
                    <input
                      value={instagram}
                      onChange={e => setInstagram(e.target.value)}
                      placeholder="https://instagram.com/brand"
                    />
                  </div>
                  <div className="cm-field">
                    <label className="cm-label">Facebook URL</label>
                    <input
                      value={facebook}
                      onChange={e => setFacebook(e.target.value)}
                      placeholder="https://facebook.com/brand"
                    />
                  </div>
                  <div className="cm-field">
                    <label className="cm-label">LinkedIn URL</label>
                    <input
                      value={linkedin}
                      onChange={e => setLinkedin(e.target.value)}
                      placeholder="https://linkedin.com/company/brand"
                    />
                  </div>
                  <div className="cm-field">
                    <label className="cm-label">YouTube URL</label>
                    <input
                      value={youtube}
                      onChange={e => setYoutube(e.target.value)}
                      placeholder="https://youtube.com/@brand"
                    />
                  </div>
                  <div className="cm-field">
                    <label className="cm-label">Twitter / X URL</label>
                    <input
                      value={twitter}
                      onChange={e => setTwitter(e.target.value)}
                      placeholder="https://x.com/brand"
                    />
                  </div>
                  <div className="cm-field">
                    <label className="cm-label">TikTok URL</label>
                    <input
                      value={tiktok}
                      onChange={e => setTiktok(e.target.value)}
                      placeholder="https://tiktok.com/@brand"
                    />
                  </div>
                </div>
              </div>
            )}

            {error && <div className="cm-error">{error}</div>}
          </div>

          {/* Footer */}
          <div className="client-modal-footer">
            <span className="cm-shortcut-hint">
              Press <kbd>ESC</kbd> to cancel · <kbd>⌘</kbd> + <kbd>Enter</kbd> to save
            </span>
            <div className="cm-footer-actions">
              <button type="button" className="cm-btn-cancel" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="cm-btn-submit" disabled={saving}>
                <Check size={15} strokeWidth={2.5} />
                <span>{saving ? 'Saving...' : isEdit ? 'Save Client Account' : 'Create Client Account'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
