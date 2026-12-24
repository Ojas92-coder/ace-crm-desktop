import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { authFetch } from '../utils/api'
import './proposals.css'

const CORE_PACKAGES = [
  {
    id: 'lead_gen',
    name: 'Lead generation',
    desc: 'Meta + Google campaigns, landing page tracking, CRM',
    amount: 25000,
  },
  {
    id: 'smm_core',
    name: 'Social media management',
    desc: 'Content calendar, reels, carousels & monthly growth',
    amount: 15000,
  },
  {
    id: 'website_core',
    name: 'Website & funnel build',
    desc: 'Conversion-focused site, pixel & CRM integration',
    amount: 25000,
  },
]

const ADDONS = [
  {
    id: 'addon_smm',
    name: 'Social media management',
    desc: 'Content, posting and growth · 4-month minimum',
    billing: 'monthly',
    amount: 15000,
  },
  {
    id: 'addon_lp',
    name: 'Landing page website',
    desc: 'High-conversion page with pixel and form tracking',
    billing: 'one_time',
    amount: 10000,
  },
]

export default function Proposals({ collapsed }) {
  const navigate = useNavigate()
  const [proposals, setProposals] = useState([])
  const [leads, setLeads] = useState([])
  const [stats, setStats] = useState({ sentCount: 0, viewedCount: 0, acceptedCount: 0 })
  const [selectedLeadId, setSelectedLeadId] = useState('')
  const [coreId, setCoreId] = useState('lead_gen')
  const [selectedAddons, setSelectedAddons] = useState(['addon_lp'])
  const [termMonths, setTermMonths] = useState(4)
  const [editingText, setEditingText] = useState(false)
  const [activeProposalId, setActiveProposalId] = useState(null)
  const [generating, setGenerating] = useState(false)
  const [draftVersion, setDraftVersion] = useState(1)
  const [feedback, setFeedback] = useState('')

  const [customGoal, setCustomGoal] = useState('')
  const [customApproach, setCustomApproach] = useState('')

  async function loadData() {
    const [propRes, dealsRes] = await Promise.all([
      authFetch('/api/sales/proposals'),
      authFetch('/api/sales/deals'),
    ])
    let leadList = []
    if (propRes.ok) {
      const d = await propRes.json()
      const list = Array.isArray(d.proposals) ? d.proposals : []
      setProposals(list)
      if (Array.isArray(d.leads) && d.leads.length > 0) leadList = d.leads
      if (d.stats) setStats(d.stats)
    }
    if (leadList.length === 0 && dealsRes.ok) {
      const dd = await dealsRes.json()
      if (Array.isArray(dd.deals)) leadList = dd.deals
    }
    setLeads(leadList)
    if (!selectedLeadId && leadList[0]?.id) {
      setSelectedLeadId(String(leadList[0].id))
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const selectedLead = useMemo(
    () => leads.find((l) => String(l.id) === String(selectedLeadId)) || leads[0] || null,
    [leads, selectedLeadId]
  )

  const corePkg = useMemo(
    () => CORE_PACKAGES.find((p) => p.id === coreId) || CORE_PACKAGES[0],
    [coreId]
  )

  const lineItems = useMemo(() => {
    const items = [
      { name: `${corePkg.name} — ${corePkg.desc}`, billing: 'monthly', amount: corePkg.amount },
    ]
    ADDONS.forEach((a) => {
      if (selectedAddons.includes(a.id)) {
        items.push({ name: a.name, billing: a.billing, amount: a.amount })
      }
    })
    return items
  }, [corePkg, selectedAddons])

  const monthlyTotal = useMemo(
    () => lineItems.filter((i) => i.billing === 'monthly').reduce((a, b) => a + b.amount, 0),
    [lineItems]
  )
  const oneTimeTotal = useMemo(
    () => lineItems.filter((i) => i.billing !== 'monthly').reduce((a, b) => a + b.amount, 0),
    [lineItems]
  )
  const grandTotal = monthlyTotal * termMonths + oneTimeTotal

  const clientTitle = selectedLead?.company_name || selectedLead?.lead_name || 'Client Account'
  const preparedBy = selectedLead?.owner_name || 'Ace Sales Team'
  const defaultGoal = `Generate qualified enquiries every month for ${clientTitle} through ${corePkg.name.toLowerCase()}, replacing low-intent leads with high-converting prospects who have a genuine budget and timeline.`
  const defaultApproach = [
    `1. ${corePkg.name} campaigns with qualifying questions on budget and purchase timeline.`,
    '2. A dedicated landing page / funnel with full pixel tracking, so campaigns optimise for quality, not volume.',
    '3. Creative ad testing — multiple video & static formats every month to find winning creatives.',
    '4. A shared lead CRM in Ace OS, where your team marks lead quality and we adjust spend weekly.',
  ].join('\n')

  const goalText = customGoal || defaultGoal
  const approachLines = (customApproach || defaultApproach).split('\n').filter(Boolean)

  function toggleAddon(id) {
    setSelectedAddons((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  async function handleRegenerate() {
    if (generating) return
    setGenerating(true)
    try {
      const addonNames = ADDONS.filter((a) => selectedAddons.includes(a.id)).map((a) => a.name)
      const addonStr = addonNames.length > 0 ? addonNames.join(' + ') : 'Ace OS conversion tracking'
      let nextGoal = ''
      let nextApproach = ''

      try {
        const res = await authFetch('/api/sales/proposals/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dealId: selectedLead?.id || null,
            clientOrLeadName: clientTitle,
            corePackage: corePkg.name,
            addons: addonNames,
            durationMonths: termMonths,
            variation: draftVersion,
          }),
        })
        if (res.ok) {
          const d = await res.json()
          if (d.goalText) nextGoal = d.goalText
          if (d.approachText) nextApproach = d.approachText
        }
      } catch {
        // fallback to client-side generation if backend route not yet deployed
      }

      if (!nextGoal || !nextApproach) {
        const goalVariants = [
          `Build a predictable ${corePkg.name.toLowerCase()} engine for ${clientTitle} over the next ${termMonths} months, turning ${selectedLead?.source || 'inbound'} enquiries into qualified sales conversations.`,
          `Scale qualified monthly pipeline for ${clientTitle} with ${corePkg.name.toLowerCase()} and ${addonStr}, aligned directly to your notes (${selectedLead?.notes || 'growth plan'}).`,
          `Deliver measurable ROI for ${clientTitle} in ${termMonths} months through targeted ${corePkg.name.toLowerCase()}, ${addonStr}, and weekly performance optimisation.`,
        ]
        nextGoal = goalVariants[draftVersion % goalVariants.length]
        nextApproach = [
          `1. Launch ${corePkg.name} campaigns tailored to ${clientTitle} (${selectedLead?.service_interest || corePkg.name}) with budget & timeline qualification.`,
          `2. Set up conversion tracking & ${addonStr} so every ${selectedLead?.source || 'inbound'} lead is captured in Ace OS within 60 seconds.`,
          `3. Run weekly creative & copy iterations across formats to lower cost per qualified lead over ${termMonths} months.`,
          `4. Review lead quality & ROI together every week inside your shared Ace OS dashboard.`,
        ].join('\n')
      }

      setCustomGoal(nextGoal)
      setCustomApproach(nextApproach)
      setDraftVersion((v) => v + 1)
      setFeedback('Proposal regenerated!')
      setTimeout(() => setFeedback(''), 3000)
    } finally {
      setGenerating(false)
    }
  }

  async function saveOrUpdateProposal(nextStatus) {
    if (activeProposalId) {
      const res = await authFetch(`/api/sales/proposals/${activeProposalId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          goalText: customGoal || null,
          approachText: customApproach || null,
        }),
      })
      if (res.ok) {
        await loadData()
        return activeProposalId
      }
      return null
    }

    const res = await authFetch('/api/sales/proposals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dealId: selectedLead?.id || null,
        clientOrLeadName: clientTitle,
        title: `${corePkg.name} proposal for ${clientTitle}`,
        items: lineItems,
        durationMonths: termMonths,
        goalText: customGoal || defaultGoal,
        approachText: customApproach || defaultApproach,
      }),
    })
    if (res.ok) {
      const d = await res.json()
      const newId = d.proposal?.id
      if (newId && nextStatus && nextStatus !== 'draft') {
        await authFetch(`/api/sales/proposals/${newId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextStatus }),
        })
      }
      setActiveProposalId(newId || null)
      await loadData()
      return newId
    }
    return null
  }

  async function handleSendProposal() {
    const subject = `${corePkg.name} proposal for ${clientTitle} (Ref. ACE-P-${String(activeProposalId || selectedLead?.id || 1).padStart(4, '0')})`
    const bodyLines = [
      `Hi ${selectedLead?.lead_name || clientTitle},`,
      '',
      `Please find your ${corePkg.name} proposal from Ace Marketing Solutions:`,
      '',
      'YOUR GOAL',
      goalText,
      '',
      'OUR APPROACH',
      ...approachLines,
      '',
      'INVESTMENT',
      ...lineItems.map((it) => `- ${it.name}: ₹${it.amount.toLocaleString('en-IN')} (${it.billing === 'monthly' ? 'Monthly' : 'One-time'})`),
      `Monthly: ₹${monthlyTotal.toLocaleString('en-IN')} | One-time: ₹${oneTimeTotal.toLocaleString('en-IN')} | ${termMonths}-month total: ₹${grandTotal.toLocaleString('en-IN')} (+ GST)`,
      '',
      'NEXT STEPS',
      'Approve this proposal -> onboarding call within 24 hours -> campaigns live in week 2.',
      '',
      `Prepared by ${preparedBy}`,
      'Ace Marketing Solutions',
    ]
    const recipientEmail = selectedLead?.email || ''
    const mailtoUrl = `mailto:${encodeURIComponent(recipientEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyLines.join('\n'))}`

    const link = document.createElement('a')
    link.href = mailtoUrl
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    const id = await saveOrUpdateProposal('sent')
    setFeedback(
      id
        ? 'Mail compose opened & proposal marked as Sent!'
        : 'Mail compose opened with proposal details!'
    )
    setTimeout(() => setFeedback(''), 3500)
  }

  async function handleAcceptProposal() {
    const id = await saveOrUpdateProposal('approved')
    if (id) {
      setFeedback('Proposal Accepted — Deal moved to Won & handed to Operations!')
      setTimeout(() => setFeedback(''), 3500)
    }
  }

  async function handleRequestCall() {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
    const schedSql = `${tomorrow.toISOString().slice(0, 10)} 11:00:00`
    const res = await authFetch('/api/sales/followups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dealId: selectedLead?.id || null,
        leadName: clientTitle,
        channel: 'Call',
        scheduledAt: schedSql,
        notes: `Discuss ${corePkg.name} proposal`,
      }),
    })
    if (res.ok) {
      setFeedback('Call scheduled in Calls & follow-ups!')
      setTimeout(() => setFeedback(''), 3000)
    }
  }

  const todayStr = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const validStr = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

  return (
    <div className={`pr-page ${collapsed ? 'collapsed-main' : ''}`}>
      {/* Header */}
      <header className="pr-header">
        <div>
          <h1 className="pr-title">Proposals</h1>
          <p className="pr-subtitle">
            Generated automatically from the lead&apos;s details, call notes and Ace&apos;s package templates
          </p>
        </div>

        <div className="pr-header-pills">
          <span className="pr-stat-chip">
            <strong>{stats.sentCount}</strong> sent this month
          </span>
          <span className="pr-stat-chip">
            <strong>{stats.viewedCount}</strong> viewed
          </span>
          <span className="pr-stat-chip is-green">
            <strong>{stats.acceptedCount}</strong> accepted
          </span>
          <span className="pr-stat-chip">
            Avg. <strong>6 min</strong> to send
          </span>
        </div>
      </header>

      {/* Automatic Proposals Flow Banner */}
      <section className="pr-flow-banner">
        <div className="pr-flow-head">
          <strong>Automatic proposals</strong>
          <span>From meeting to proposal in minutes</span>
        </div>
        <div className="pr-flow-steps">
          <span className="pr-flow-pill">Lead details + call notes</span>
          <span className="pr-flow-arrow">›</span>
          <span className="pr-flow-pill">Package template + add-ons</span>
          <span className="pr-flow-arrow">›</span>
          <span className="pr-flow-pill">AI writes the proposal</span>
          <span className="pr-flow-arrow">›</span>
          <span className="pr-flow-pill">Sent on WhatsApp + email</span>
          <span className="pr-flow-arrow">›</span>
          <span className="pr-flow-pill is-track">Open tracking → pipeline + 48h follow-up reminder</span>
        </div>
      </section>

      {/* Main 2-Column Builder & Live Preview */}
      <div className="pr-main-grid">
        {/* Left Column */}
        <div className="pr-left-col">
          <section className="pr-panel">
            <label className="pr-label">Lead</label>
            <select
              className="pr-select"
              value={selectedLeadId}
              onChange={(e) => {
                setSelectedLeadId(e.target.value)
                setActiveProposalId(null)
              }}
            >
              {leads.length === 0 && <option value="">No leads in pipeline</option>}
              {leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.company_name || l.lead_name}
                </option>
              ))}
            </select>

            <div className="pr-crm-notes">
              <div className="pr-crm-notes-title">Pulled from CRM and call notes</div>
              <div>
                <strong>Interest:</strong> {selectedLead?.service_interest || 'SMM'} · source{' '}
                {selectedLead?.source || 'Direct'}
              </div>
              <div>
                <strong>Notes:</strong> {selectedLead?.notes || 'Ready for proposal'}
              </div>
              <div>
                <strong>Owner:</strong> {preparedBy} · stage {selectedLead?.stage || 'new'}
              </div>
            </div>

            <div className="pr-pkg-section">
              <label className="pr-label">Core package</label>
              {CORE_PACKAGES.map((pkg) => (
                <button
                  key={pkg.id}
                  type="button"
                  className={`pr-pkg-card ${coreId === pkg.id ? 'selected' : ''}`}
                  onClick={() => setCoreId(pkg.id)}
                >
                  <div>
                    <div className="pr-pkg-name">{pkg.name}</div>
                    <div className="pr-pkg-desc">{pkg.desc}</div>
                  </div>
                  <span className="pr-pkg-price">₹{pkg.amount.toLocaleString('en-IN')}/mo</span>
                </button>
              ))}
            </div>

            <div className="pr-pkg-section">
              <label className="pr-label">Add-ons</label>
              {ADDONS.map((addon) => {
                const checked = selectedAddons.includes(addon.id)
                return (
                  <button
                    key={addon.id}
                    type="button"
                    className={`pr-pkg-card ${checked ? 'selected' : ''}`}
                    onClick={() => toggleAddon(addon.id)}
                  >
                    <div className="pr-pkg-left">
                      <input type="checkbox" checked={checked} readOnly style={{ marginTop: 3 }} />
                      <div>
                        <div className="pr-pkg-name">{addon.name}</div>
                        <div className="pr-pkg-desc">{addon.desc}</div>
                      </div>
                    </div>
                    <span className="pr-pkg-price">
                      ₹{addon.amount.toLocaleString('en-IN')}
                      {addon.billing === 'monthly' ? '/mo' : ' one-time'}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="pr-pkg-section">
              <label className="pr-label">Term</label>
              <div className="pr-term-row">
                {[4, 6, 12].map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`pr-term-btn ${termMonths === m ? 'active' : ''}`}
                    onClick={() => setTermMonths(m)}
                  >
                    {m} months
                  </button>
                ))}
              </div>
            </div>

            <button type="button" className="pr-btn-ai" onClick={handleRegenerate} disabled={generating}>
              {generating ? 'Generating with AI...' : 'Regenerate with AI'}
            </button>
          </section>

          {/* Recent Proposals */}
          <section className="pr-panel">
            <h3 className="pr-recent-title">Recent proposals</h3>
            {proposals.length === 0 ? (
              <div style={{ fontSize: 13, color: '#6b7280' }}>No proposals created yet.</div>
            ) : (
              proposals.slice(0, 6).map((p) => {
                const stLabel =
                  p.status === 'approved'
                    ? 'Accepted'
                    : p.status === 'sent'
                    ? 'Sent'
                    : p.status === 'declined'
                    ? 'Declined'
                    : 'Draft'
                const stCls =
                  p.status === 'approved'
                    ? 'st-approved'
                    : p.status === 'sent'
                    ? 'st-sent'
                    : 'st-draft'

                return (
                  <button
                    key={p.id}
                    type="button"
                    className="pr-recent-row"
                    onClick={() => {
                      setActiveProposalId(p.id)
                      if (p.deal_id) setSelectedLeadId(String(p.deal_id))
                      if (p.duration_months) setTermMonths(Number(p.duration_months))
                      setCustomGoal(p.goal_text || '')
                      setCustomApproach(p.approach_text || '')
                    }}
                  >
                    <span style={{ color: '#111827', fontWeight: 600 }}>
                      <strong>{p.client_or_lead_name}</strong> · {p.title}
                    </span>
                    <span className={`pr-recent-status ${stCls}`}>{stLabel}</span>
                  </button>
                )
              })
            )}
          </section>
        </div>

        {/* Right Column: Live Proposal Preview */}
        <div>
          <div className="pr-preview-toolbar">
            <span className="pr-draft-tag">AI draft v{draftVersion} · review before sending</span>
            <div className="pr-toolbar-btns">
              <button
                type="button"
                className="pr-btn-outline"
                onClick={() => setEditingText((v) => !v)}
              >
                {editingText ? 'Done editing' : 'Edit text'}
              </button>
              <button type="button" className="pr-btn-outline" onClick={() => window.print()}>
                Download PDF
              </button>
              <button type="button" className="pr-btn-send" onClick={handleSendProposal}>
                Send on WhatsApp + email
              </button>
            </div>
          </div>

          {feedback && (
            <div
              style={{
                marginBottom: 12,
                padding: '10px 14px',
                borderRadius: 10,
                background: '#ecfdf5',
                border: '1px solid #a7f3d0',
                color: '#047857',
                fontSize: 13.5,
                fontWeight: 600,
              }}
            >
              {feedback}
            </div>
          )}

          <article className="pr-doc">
            <div className="pr-doc-hero">
              <div>
                <div className="pr-doc-brand">
                  <span className="pr-doc-logo">A</span>
                  <span>Ace Marketing Solutions</span>
                </div>
                <h2>
                  {corePkg.name} proposal
                  <br />
                  for {clientTitle}
                </h2>
              </div>

              <div className="pr-doc-meta">
                <div>Prepared by {preparedBy} · {todayStr}</div>
                <div>Valid until {validStr}</div>
                <div>Ref. ACE-P-{String(activeProposalId || selectedLead?.id || 1).padStart(4, '0')}</div>
              </div>
            </div>

            <div className="pr-doc-body">
              <div className="pr-doc-section">
                <h3>Your goal</h3>
                {editingText ? (
                  <textarea
                    rows={3}
                    className="pr-doc-textarea"
                    value={goalText}
                    onChange={(e) => setCustomGoal(e.target.value)}
                  />
                ) : (
                  <p>{goalText}</p>
                )}
              </div>

              <div className="pr-doc-section">
                <h3>Our approach</h3>
                {editingText ? (
                  <textarea
                    rows={5}
                    className="pr-doc-textarea"
                    value={customApproach || defaultApproach}
                    onChange={(e) => setCustomApproach(e.target.value)}
                  />
                ) : (
                  <ol>
                    {approachLines.map((line, i) => (
                      <li key={i}>{line.replace(/^\d+\.\s*/, '')}</li>
                    ))}
                  </ol>
                )}
              </div>

              <div className="pr-doc-section">
                <h3>Investment</h3>
                <table className="pr-inv-table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Billing</th>
                      <th style={{ textAlign: 'right' }}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lineItems.map((it, idx) => (
                      <tr key={idx}>
                        <td>{it.name}</td>
                        <td>{it.billing === 'monthly' ? 'Monthly' : 'One-time'}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>
                          ₹{it.amount.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="pr-inv-summary">
                  Monthly: <strong>₹{monthlyTotal.toLocaleString('en-IN')}</strong>
                  {'   '}One-time: <strong>₹{oneTimeTotal.toLocaleString('en-IN')}</strong>
                  {'   '}
                  {termMonths}-month total: <strong>₹{grandTotal.toLocaleString('en-IN')}</strong>
                </div>
                <div className="pr-inv-gst">
                  Prices exclude GST. Ad spend is paid directly to Meta and Google.
                </div>
              </div>

              <div className="pr-doc-section">
                <h3>Why Ace</h3>
                <p>
                  A dedicated point of contact with proactive updates — you never chase us for
                  follow-ups. Brand pages we manage are followed by celebrities, and one of our
                  clients reached Shark Tank India. We work with a limited number of clients so every
                  brand gets a customised plan.
                </p>
              </div>

              <div className="pr-doc-section">
                <h3>Next steps</h3>
                <p>
                  Approve this proposal → onboarding call within 24 hours → campaigns live in week 2
                  → first monthly review in week 4.
                </p>
              </div>

              <div className="pr-doc-footer-actions">
                <button type="button" className="pr-btn-accept" onClick={handleAcceptProposal}>
                  Accept proposal
                </button>
                <button type="button" className="pr-btn-outline" onClick={handleRequestCall}>
                  Request a call
                </button>
                <button
                  type="button"
                  className="pr-btn-outline"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => navigate('/ace/sales-pipeline')}
                >
                  Open pipeline
                </button>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  )
}
