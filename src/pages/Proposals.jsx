import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { authFetch } from '../utils/api'
import './proposals.css'

const DEFAULT_APPROACH = [
  'Meta and Google lead campaigns with qualifying questions on budget and purchase timeline.',
  'A dedicated landing page with full pixel tracking, so campaigns optimise for quality, not volume.',
  'Creative ad testing — multiple video formats every month to find the winning ads.',
  'A shared lead CRM in Ace OS, where your team marks lead quality and we adjust spend weekly.',
]

const DEFAULT_WHY_ACE =
  'A dedicated point of contact with proactive updates — you never chase us for follow-ups. Brand pages we manage are followed by celebrities, and one of our clients reached Shark Tank India. We work with a limited number of clients so every brand gets a customised plan.'

const DEFAULT_NEXT_STEPS =
  'Approve this proposal → onboarding call within 24 hours → campaigns live in week 2 → first monthly review in week 4.'

function extractJsonObject(text) {
  if (!text || typeof text !== 'string') return null
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) return null
  try {
    return JSON.parse(match[0])
  } catch {
    return null
  }
}

function formatINR(val) {
  return '₹' + (Number(val) || 0).toLocaleString('en-IN')
}

function toSqlDateTime(dateObj) {
  return dateObj.toISOString().slice(0, 19).replace('T', ' ')
}

function statusTone(st) {
  const s = String(st || '').toLowerCase()
  if (s === 'approved' || s === 'accepted') return 'green'
  if (s === 'sent') return 'blue'
  if (s === 'declined') return 'amber'
  return 'gray'
}

export default function Proposals({ collapsed }) {
  const navigate = useNavigate()
  const [deals, setDeals] = useState([])
  const [recentProposals, setRecentProposals] = useState([])
  const [selectedDealId, setSelectedDealId] = useState('')
  const [addonSmm, setAddonSmm] = useState(false)
  const [addonLp, setAddonLp] = useState(true)
  const [term, setTerm] = useState(4)
  const [editing, setEditing] = useState(false)
  const [customGoal, setCustomGoal] = useState('')
  const [approach, setApproach] = useState(DEFAULT_APPROACH)
  const [whyAce, setWhyAce] = useState(DEFAULT_WHY_ACE)
  const [nextSteps, setNextSteps] = useState(DEFAULT_NEXT_STEPS)
  const [draftVersion, setDraftVersion] = useState(1)
  const [genSeconds, setGenSeconds] = useState('0.8')
  const [regenerating, setRegenerating] = useState(false)
  const [sending, setSending] = useState(false)
  const [toast, setToast] = useState('')
  const [loading, setLoading] = useState(true)

  function showToast(msg) {
    setToast(msg)
    setTimeout(() => setToast(''), 3400)
  }

  async function loadAll() {
    setLoading(true)
    try {
      const [dRes, pRes] = await Promise.all([
        authFetch('/api/sales/deals'),
        authFetch('/api/sales/proposals'),
      ])
      if (dRes.ok) {
        const dData = await dRes.json()
        const list = Array.isArray(dData?.deals) ? dData.deals : []
        setDeals(list)
        if (list.length > 0 && !selectedDealId) {
          setSelectedDealId(String(list[0].id))
        }
      }
      if (pRes.ok) {
        const pData = await pRes.json()
        setRecentProposals(Array.isArray(pData?.proposals) ? pData.proposals : [])
      }
    } catch (err) {
      showToast(err.message || 'Could not load proposals data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  const deal = useMemo(
    () => deals.find(d => String(d.id) === String(selectedDealId)) || deals[0] || null,
    [deals, selectedDealId]
  )

  const leadName = deal ? (deal.company_name || deal.lead_name) : 'New Prospect'
  const baseMonthly = deal && Number(deal.monthly_value) > 0 ? Number(deal.monthly_value) : 25000
  const monthlyTotal = baseMonthly + (addonSmm ? 15000 : 0)
  const oneTimeTotal = addonLp ? 10000 : 0
  const grandTotal = monthlyTotal * term + oneTimeTotal

  const defaultGoalParagraph = deal
    ? `Grow ${leadName} with qualified enquiries and measurable ROI through ${deal.service_interest || 'SMM + Ads'} (${deal.source || 'inbound lead'}). ${deal.notes ? `Notes: ${deal.notes}` : 'Focus on consistent high-intent lead quality and weekly optimization.'}`
    : 'Generate qualified enquiries every month with full tracking, creative testing, and weekly CRM-backed optimization.'

  const proposalStats = useMemo(() => {
    const sent = recentProposals.filter(p => p.status === 'sent').length
    const accepted = recentProposals.filter(p => p.status === 'approved').length
    const draft = recentProposals.filter(p => p.status === 'draft').length
    return { total: recentProposals.length, sent, accepted, draft }
  }, [recentProposals])

  async function handleRegenerateWithAI() {
    if (regenerating) return
    setRegenerating(true)
    const startedAt = performance.now()
    const selectedPackages = [
      `Core: ${deal?.service_interest || 'Lead generation'} (${formatINR(baseMonthly)}/mo)`,
      ...(addonSmm ? ['Social media management (₹15,000/mo)'] : []),
      ...(addonLp ? ['Landing page website (₹10,000 one-time)'] : []),
    ]

    const prompt = [
      `Rewrite a crisp B2B marketing agency proposal for "${leadName}".`,
      `Contact: ${deal?.lead_name || 'Founder'}`,
      `Interest: ${deal?.service_interest || 'Lead generation'} · Source: ${deal?.source || 'Direct'}`,
      `Notes: ${deal?.notes || 'Focus on ROI & quality leads'}`,
      `Packages: ${selectedPackages.join(', ')}`,
      `Term: ${term} months (Monthly: ${formatINR(monthlyTotal)}, One-time: ${formatINR(oneTimeTotal)}, Total: ${formatINR(grandTotal)}).`,
      `Return ONLY valid JSON with keys: "goal" (string, 2 sentences), "approach" (array of 4 concise strings), "whyAce" (string, 2 sentences), "nextSteps" (string, 1 arrow-separated line).`,
    ].join('\n')

    try {
      const res = await authFetch('/api/claude/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, history: [] }),
      })
      if (res.ok) {
        const data = await res.json()
        const parsed = extractJsonObject(data?.reply)
        if (parsed && (parsed.goal || Array.isArray(parsed.approach))) {
          if (parsed.goal) setCustomGoal(parsed.goal)
          if (Array.isArray(parsed.approach) && parsed.approach.length) {
            setApproach(parsed.approach.slice(0, 5).map(String))
          }
          if (parsed.whyAce) setWhyAce(parsed.whyAce)
          if (parsed.nextSteps) setNextSteps(parsed.nextSteps)
          setDraftVersion(v => v + 1)
          setGenSeconds(Math.max(0.4, (performance.now() - startedAt) / 1000).toFixed(1))
          showToast(`AI regenerated proposal v${draftVersion + 1} for ${leadName}!`)
          return
        }
      }
      throw new Error('Fallback')
    } catch {
      const nextV = draftVersion + 1
      setCustomGoal(
        `Over the next ${term} months, Ace Marketing Solutions will scale ${leadName} with ${deal?.service_interest || 'Lead generation'}${addonSmm ? ', social media growth' : ''}${addonLp ? ', and a conversion landing page' : ''} backed by weekly CRM quality optimization.`
      )
      setApproach([
        `Launch targeted campaigns aligned to ${deal?.service_interest || 'Lead generation'} with strict budget & intent qualification.`,
        addonLp
          ? 'Build a high-converting landing page with pixel & Conversion API tracking.'
          : 'Optimize lead forms with qualifying questions to reduce junk leads.',
        addonSmm
          ? 'Publish high-retention Reels, carousels, and trust-building social assets weekly.'
          : 'Run structured creative A/B testing every two weeks to lower cost per lead.',
        `Track every lead inside Ace OS shared CRM over the ${term}-month roadmap and optimize spend weekly.`,
      ])
      setWhyAce(
        'You get a dedicated Ace strategist, transparent live CRM reporting, and fast proactive execution — with experience scaling high-growth Indian brands including Shark Tank India-featured clients.'
      )
      setNextSteps(
        `Approve v${nextV} proposal → onboarding call within 24 hrs → tracking & creatives live in week 1–2 → weekly reviews over ${term} months.`
      )
      setDraftVersion(nextV)
      setGenSeconds(Math.max(0.3, (performance.now() - startedAt) / 1000).toFixed(1))
      showToast(`Regenerated draft v${nextV} for ${leadName}!`)
    } finally {
      setRegenerating(false)
    }
  }

  function buildItemsPayload() {
    const items = [
      { name: `${deal?.service_interest || 'Lead generation'} — campaigns, CRM, weekly optimisation`, billing: 'monthly', amount: baseMonthly },
    ]
    if (addonSmm) items.push({ name: 'Social media management — content, posting and growth', billing: 'monthly', amount: 15000 })
    if (addonLp) items.push({ name: 'Landing page website', billing: 'one_time', amount: 10000 })
    return items
  }

  async function handleSendProposal() {
    if (!deal) {
      showToast('Add a lead in Sales pipeline first.')
      return
    }
    setSending(true)
    try {
      const items = buildItemsPayload()
      const res = await authFetch('/api/sales/proposals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dealId: deal.id,
          clientOrLeadName: leadName,
          title: `${deal.service_interest || 'Growth'} proposal for ${leadName}`,
          items,
          durationMonths: term,
        }),
      })
      if (!res.ok) throw new Error('Failed to save proposal')
      const created = await res.json()
      const propId = created?.proposal?.id

      const followUpAt = toSqlDateTime(new Date(Date.now() + 48 * 3600 * 1000))
      await Promise.all([
        propId
          ? authFetch(`/api/sales/proposals/${propId}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: 'sent' }),
            })
          : Promise.resolve(),
        authFetch(`/api/sales/deals/${deal.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stage: 'proposal', markCalled: true }),
        }),
        authFetch('/api/sales/followups', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dealId: deal.id,
            leadName,
            channel: 'WhatsApp',
            scheduledAt: followUpAt,
            notes: `48h proposal follow-up (${term}m · ${formatINR(grandTotal)})`,
          }),
        }),
      ])

      const cleanPhone = String(deal.phone || '').replace(/[^\d]/g, '')
      if (cleanPhone.length >= 10) {
        const waText = encodeURIComponent(
          `Hi ${deal.lead_name || leadName}, sharing the ${term}-month ${deal.service_interest || 'Growth'} proposal from Ace Marketing Solutions. Monthly: ${formatINR(monthlyTotal)}, One-time: ${formatINR(oneTimeTotal)}, Total: ${formatINR(grandTotal)}.`
        )
        window.open(`https://wa.me/${cleanPhone}?text=${waText}`, '_blank', 'noopener,noreferrer')
      }

      showToast(`Proposal saved, deal moved to Proposal sent & 48h follow-up scheduled!`)
      await loadAll()
    } catch (err) {
      showToast(err.message || 'Could not send proposal')
    } finally {
      setSending(false)
    }
  }

  async function handleAcceptProposal() {
    if (!deal) {
      showToast('Select a real lead first.')
      return
    }
    try {
      const existing = recentProposals.find(p => Number(p.deal_id) === Number(deal.id))
      let propId = existing?.id
      if (!propId) {
        const res = await authFetch('/api/sales/proposals', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dealId: deal.id,
            clientOrLeadName: leadName,
            title: `${deal.service_interest || 'Growth'} proposal for ${leadName}`,
            items: buildItemsPayload(),
            durationMonths: term,
          }),
        })
        if (res.ok) {
          const data = await res.json()
          propId = data?.proposal?.id
        }
      }
      await Promise.all([
        propId
          ? authFetch(`/api/sales/proposals/${propId}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: 'approved' }),
            })
          : Promise.resolve(),
        authFetch(`/api/sales/deals/${deal.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stage: 'won', monthlyValue: monthlyTotal, oneTimeValue: oneTimeTotal, markCalled: true }),
        }),
      ])
      showToast(`Proposal accepted! ${leadName} moved to Won in Sales pipeline.`)
      await loadAll()
    } catch {
      showToast('Could not accept proposal')
    }
  }

  return (
    <div className={`pr-page ${collapsed ? 'collapsed-main' : ''}`}>
      {toast && <div className="pr-toast">{toast}</div>}

      {/* Header */}
      <header className="pr-header">
        <div className="pr-header-left">
          <h1>Proposals</h1>
          <p>Live MySQL proposals — send saves to DB, moves pipeline stage &amp; schedules a 48h follow-up</p>
        </div>

        <div className="pr-stat-pills">
          <span className="pr-stat-pill"><strong>{proposalStats.total}</strong> total</span>
          <span className="pr-stat-pill"><strong>{proposalStats.sent}</strong> sent</span>
          <span className="pr-stat-pill mint"><strong>{proposalStats.accepted}</strong> accepted</span>
          <span className="pr-stat-pill"><strong>{proposalStats.draft}</strong> drafts</span>
        </div>
      </header>

      {/* Main 2-Column Layout */}
      <div className="pr-layout">
        {/* Left Builder Column */}
        <aside className="pr-left">
          <div className="pr-card">
            <label className="pr-label" htmlFor="pr-lead-select">Lead (from Sales Pipeline)</label>
            <select
              id="pr-lead-select"
              className="pr-select"
              value={selectedDealId}
              onChange={e => {
                setSelectedDealId(e.target.value)
                setCustomGoal('')
              }}
            >
              {deals.length === 0 ? (
                <option value="">No leads yet — add one in Sales Pipeline</option>
              ) : (
                deals.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.company_name || d.lead_name} ({d.stage})
                  </option>
                ))
              )}
            </select>

            <div className="pr-crm-box">
              <div className="pr-crm-eyebrow">Pulled from Sales CRM</div>
              <div><strong>Contact:</strong> {deal?.lead_name || '—'}</div>
              <div><strong>Phone:</strong> {deal?.phone || '—'}</div>
              <div><strong>Interest:</strong> {deal?.service_interest || '—'} · {deal?.source || '—'}</div>
              <div><strong>Notes:</strong> {deal?.notes || 'No notes saved yet'}</div>
            </div>

            <span className="pr-label">Core package</span>
            <div className="pr-pkg-card selected">
              <div className="pr-pkg-left">
                <div>
                  <div className="pr-pkg-title">{deal?.service_interest || 'Lead generation'}</div>
                  <div className="pr-pkg-sub">Campaigns, tracking, CRM &amp; weekly optimisation</div>
                </div>
              </div>
              <div className="pr-pkg-price">{formatINR(baseMonthly)}/mo</div>
            </div>

            <span className="pr-label" style={{ marginTop: 12 }}>Add-ons</span>
            <label className={`pr-pkg-card ${addonSmm ? 'selected' : ''}`}>
              <div className="pr-pkg-left">
                <input type="checkbox" checked={addonSmm} onChange={e => setAddonSmm(e.target.checked)} />
                <div>
                  <div className="pr-pkg-title">Social media management</div>
                  <div className="pr-pkg-sub">Content, posting and growth · 4-month minimum</div>
                </div>
              </div>
              <div className="pr-pkg-price">₹15,000/mo</div>
            </label>

            <label className={`pr-pkg-card ${addonLp ? 'selected' : ''}`}>
              <div className="pr-pkg-left">
                <input type="checkbox" checked={addonLp} onChange={e => setAddonLp(e.target.checked)} />
                <div>
                  <div className="pr-pkg-title">Landing page website</div>
                  <div className="pr-pkg-sub">High-conversion page with pixel and form tracking</div>
                </div>
              </div>
              <div className="pr-pkg-price">₹10,000 one-time</div>
            </label>

            <span className="pr-label" style={{ marginTop: 12 }}>Term</span>
            <div className="pr-term-row">
              {[4, 6, 12].map(m => (
                <button
                  key={m}
                  type="button"
                  className={`pr-term-btn ${term === m ? 'active' : ''}`}
                  onClick={() => setTerm(m)}
                >
                  {m} months
                </button>
              ))}
            </div>

            <button
              type="button"
              className="pr-ai-btn"
              disabled={regenerating}
              onClick={handleRegenerateWithAI}
            >
              {regenerating ? 'Regenerating with AI...' : 'Regenerate with AI'}
            </button>
          </div>

          <div className="pr-card">
            <h3 className="pr-recent-title">Recent proposals ({recentProposals.length})</h3>
            {loading ? (
              <div style={{ fontSize: 12, color: '#6b7280' }}>Loading...</div>
            ) : recentProposals.length === 0 ? (
              <div style={{ fontSize: 12, color: '#6b7280' }}>No proposals saved yet. Click <strong>Send on WhatsApp + email</strong>.</div>
            ) : (
              recentProposals.slice(0, 8).map(item => (
                <div key={item.id} className="pr-recent-row">
                  <div className="pr-recent-name">
                    <strong>{item.client_or_lead_name}</strong> · {item.duration_months}m · {formatINR(item.monthly_total)}/mo
                  </div>
                  <div className={`pr-recent-status ${statusTone(item.status)}`} style={{ textTransform: 'capitalize' }}>
                    {item.status}
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Right Live Preview Column */}
        <section className="pr-right">
          <div className="pr-draft-note">
            AI draft v{draftVersion} · generated in {genSeconds} seconds · review before sending
          </div>

          <div className="pr-toolbar">
            <button type="button" className="pr-tool-btn" onClick={() => setEditing(v => !v)}>
              {editing ? 'Done editing' : 'Edit text'}
            </button>
            <button type="button" className="pr-tool-btn" onClick={() => window.print()}>
              Download PDF
            </button>
            <button
              type="button"
              className="pr-send-btn"
              disabled={sending}
              onClick={handleSendProposal}
            >
              {sending ? 'Sending...' : 'Send on WhatsApp + email'}
            </button>
          </div>

          <article className="pr-doc">
            <div className="pr-doc-banner">
              <div>
                <div className="pr-doc-brand">
                  <span className="pr-doc-logo">A</span>
                  <span>Ace Marketing Solutions</span>
                </div>
                <h2>{deal?.service_interest || 'Lead generation'} proposal for {leadName}</h2>
              </div>
              <div className="pr-doc-meta">
                <div>Prepared by {deal?.owner_name || 'Ace Team'}</div>
                <div>{new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
                <div>Ref. ACE-P-{deal ? String(deal.id).padStart(4, '0') : 'NEW'}</div>
              </div>
            </div>

            <div className="pr-doc-body">
              <h4>Your goal</h4>
              {editing ? (
                <textarea
                  className="pr-edit-area"
                  value={customGoal || defaultGoalParagraph}
                  onChange={e => setCustomGoal(e.target.value)}
                />
              ) : (
                <p>{customGoal || defaultGoalParagraph}</p>
              )}

              <h4>Our approach</h4>
              <ol>
                {approach.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>

              <h4>Investment</h4>
              <table className="pr-table">
                <thead>
                  <tr><th>Item</th><th>Billing</th><th>Amount</th></tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{deal?.service_interest || 'Lead generation'} — campaigns, CRM, weekly optimisation</td>
                    <td>Monthly</td>
                    <td>{formatINR(baseMonthly)}</td>
                  </tr>
                  {addonSmm && (
                    <tr>
                      <td>Social media management — content, posting and growth</td>
                      <td>Monthly</td>
                      <td>₹15,000</td>
                    </tr>
                  )}
                  {addonLp && (
                    <tr>
                      <td>Landing page website</td>
                      <td>One-time</td>
                      <td>₹10,000</td>
                    </tr>
                  )}
                </tbody>
              </table>

              <div className="pr-totals-row">
                <span>Monthly: <strong>{formatINR(monthlyTotal)}</strong></span>
                <span>One-time: <strong>{formatINR(oneTimeTotal)}</strong></span>
                <span>{term}-month total: <strong>{formatINR(grandTotal)}</strong></span>
              </div>
              <div className="pr-gst-note">
                Prices exclude GST. Ad spend is paid directly to Meta and Google.
              </div>

              <h4>Why Ace</h4>
              <p>{whyAce}</p>

              <h4>Next steps</h4>
              <p>{nextSteps}</p>

              <div className="pr-doc-actions">
                <button type="button" className="pr-accept-btn" onClick={handleAcceptProposal}>
                  Accept proposal
                </button>
                <button type="button" className="pr-tool-btn" onClick={() => navigate('/meetings')}>
                  Request a call
                </button>
              </div>
            </div>
          </article>
        </section>
      </div>
    </div>
  )
}
