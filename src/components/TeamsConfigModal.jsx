import React, { useState, useEffect } from 'react'
import {
  X,
  CheckCircle2,
  AlertCircle,
  Zap,
  Radio,
  Send,
  ExternalLink,
  ShieldCheck,
  RefreshCw
} from 'lucide-react'
import TeamsLogo from './TeamsLogo'
import api from '../utils/api'

export default function TeamsConfigModal({ isOpen, onClose, onSaved }) {
  const [config, setConfig] = useState({
    mode: 'hybrid',
    teamWorkspaceName: 'AgencyFlow HQ Teams',
    webhookUrl: '',
    tenantId: '',
    clientId: '',
    clientSecret: '',
    autoSyncPresence: true,
    connected: true
  })
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (isOpen) {
      loadConfig()
      setTestResult(null)
      setError(null)
    }
  }, [isOpen])

  async function loadConfig() {
    setLoading(true)
    try {
      const res = await api.authFetch('/api/teams/config')
      if (res.ok) {
        const data = await res.json()
        setConfig(prev => ({
          ...prev,
          ...data,
          clientSecret: '' // Keep empty unless updating
        }))
      }
    } catch (err) {
      console.error('Failed to load Teams config:', err)
    } finally {
      setLoading(false)
    }
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    setTestResult(null)
    try {
      const payload = {
        mode: config.mode,
        teamWorkspaceName: config.teamWorkspaceName,
        webhookUrl: config.webhookUrl,
        tenantId: config.tenantId,
        clientId: config.clientId,
        autoSyncPresence: config.autoSyncPresence,
        connected: config.connected
      }
      if (config.clientSecret) {
        payload.clientSecret = config.clientSecret
      }

      const res = await api.authFetch('/api/teams/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.message || 'Failed to update Teams configuration')
      }

      if (onSaved) onSaved()
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleTestConnectivity() {
    setTesting(true)
    setTestResult(null)
    setError(null)
    try {
      const res = await api.authFetch('/api/teams/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookUrl: config.webhookUrl })
      })
      const data = await res.json()
      if (res.ok) {
        setTestResult({
          type: 'success',
          message: data.message || 'Microsoft Teams test ping sent successfully!'
        })
      } else {
        setTestResult({
          type: 'error',
          message: data.message || 'Could not reach Microsoft Teams endpoint'
        })
      }
    } catch (err) {
      setTestResult({
        type: 'error',
        message: err.message || 'Connection test failed'
      })
    } finally {
      setTesting(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="onboarding-modal-overlay">
      <div className="onboarding-modal" style={{ maxWidth: 560 }}>
        {/* Modal Header */}
        <div className="onboarding-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 38,
              height: 38,
              borderRadius: 'var(--radius-sm)',
              background: 'var(--teams-purple-light)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid var(--teams-purple-border)'
            }}>
              <TeamsLogo size={22} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 16 }}>Microsoft Teams Integration</h3>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                Configure employee conversation channels, webhook sync & presence
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn-close-quick"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        {/* Modal Body */}
        {loading ? (
          <div style={{ padding: '40px 0', textAlign: 'center' }}>
            <div className="dash-spinner small-spinner" style={{ margin: '0 auto 12px' }}></div>
            <p style={{ fontSize: 13, color: 'var(--muted)' }}>Loading Teams configuration...</p>
          </div>
        ) : (
          <form onSubmit={handleSave} style={{ marginTop: 16, display: 'grid', gap: 16 }}>
            {error && (
              <div style={{
                padding: '10px 14px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--danger-bg)',
                color: 'var(--danger-text)',
                fontSize: 12.5,
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}>
                <AlertCircle size={16} flexShrink={0} />
                <span>{error}</span>
              </div>
            )}

            {testResult && (
              <div style={{
                padding: '10px 14px',
                borderRadius: 'var(--radius-sm)',
                background: testResult.type === 'success' ? 'var(--success-bg)' : 'var(--danger-bg)',
                color: testResult.type === 'success' ? 'var(--success-text)' : 'var(--danger-text)',
                fontSize: 12.5,
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}>
                {testResult.type === 'success' ? <CheckCircle2 size={16} flexShrink={0} /> : <AlertCircle size={16} flexShrink={0} />}
                <span>{testResult.message}</span>
              </div>
            )}

            {/* Operating Mode Selector */}
            <div className="teams-form-group">
              <label>Operating Environment Mode</label>
              <div className="teams-mode-selector">
                <div
                  className={`teams-mode-card ${config.mode === 'hybrid' ? 'selected' : ''}`}
                  onClick={() => setConfig(prev => ({ ...prev, mode: 'hybrid' }))}
                >
                  <h6>⚡ Hybrid Sandbox</h6>
                  <p>Immediate live demo channels, instant coworker presence & interactive bot replies</p>
                </div>

                <div
                  className={`teams-mode-card ${config.mode === 'webhook_only' ? 'selected' : ''}`}
                  onClick={() => setConfig(prev => ({ ...prev, mode: 'webhook_only' }))}
                >
                  <h6>🔗 Webhook Connector</h6>
                  <p>Lightweight incoming/outgoing webhook sync without requiring Azure admin consent</p>
                </div>

                <div
                  className={`teams-mode-card ${config.mode === 'live' ? 'selected' : ''}`}
                  onClick={() => setConfig(prev => ({ ...prev, mode: 'live' }))}
                >
                  <h6>🏢 Microsoft Graph</h6>
                  <p>Enterprise Azure AD Entra ID OAuth app with full tenant synchronization</p>
                </div>
              </div>
            </div>

            {/* Workspace / Team Title */}
            <div className="teams-form-group">
              <label>Teams Workspace Display Name</label>
              <input
                type="text"
                value={config.teamWorkspaceName}
                onChange={e => setConfig(prev => ({ ...prev, teamWorkspaceName: e.target.value }))}
                placeholder="e.g. AgencyFlow Enterprise Teams"
                required
              />
            </div>

            {/* Incoming Webhook URL */}
            <div className="teams-form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label>Teams Channel Incoming Webhook URL</label>
                <span style={{ fontSize: 11, color: 'var(--muted)' }}>Optional for live channel sync</span>
              </div>
              <input
                type="url"
                value={config.webhookUrl}
                onChange={e => setConfig(prev => ({ ...prev, webhookUrl: e.target.value }))}
                placeholder="https://your-tenant.webhook.office.com/webhookb2/..."
              />
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                Create in MS Teams: Channel Options (•••) → Connectors → Incoming Webhook.
              </span>
            </div>

            {/* Azure AD OAuth Details (if in live mode or configured) */}
            {(config.mode === 'live' || config.clientId || config.tenantId) && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="teams-form-group">
                  <label>Azure AD Tenant ID</label>
                  <input
                    type="text"
                    value={config.tenantId}
                    onChange={e => setConfig(prev => ({ ...prev, tenantId: e.target.value }))}
                    placeholder="common or UUID"
                  />
                </div>
                <div className="teams-form-group">
                  <label>Azure AD Client (App) ID</label>
                  <input
                    type="text"
                    value={config.clientId}
                    onChange={e => setConfig(prev => ({ ...prev, clientId: e.target.value }))}
                    placeholder="Application ID"
                  />
                </div>
              </div>
            )}

            {/* Toggles */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={config.autoSyncPresence}
                  onChange={e => setConfig(prev => ({ ...prev, autoSyncPresence: e.target.checked }))}
                />
                <span style={{ fontWeight: 600 }}>Sync Employee Live Presence (Available, InCall, Busy)</span>
              </label>

              <button
                type="button"
                className="btn-teams-settings-tiny"
                onClick={handleTestConnectivity}
                disabled={testing}
                style={{ padding: '6px 12px' }}
              >
                <Send size={12} className={testing ? 'spin-icon' : ''} />
                <span>{testing ? 'Testing...' : 'Test Connection'}</span>
              </button>
            </div>

            {/* Modal Actions */}
            <div className="onboarding-modal-actions" style={{ marginTop: 8 }}>
              <button
                type="button"
                className="btn-dash-action"
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-dash-primary"
                disabled={saving}
                style={{ background: 'var(--teams-purple)', borderColor: 'var(--teams-purple-dark)' }}
              >
                <ShieldCheck size={14} />
                <span>{saving ? 'Saving...' : 'Save Teams Settings'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
