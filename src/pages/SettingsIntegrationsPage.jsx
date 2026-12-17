import React, { useEffect, useState } from 'react';
import {
  Bell,
  Database,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Trash2,
  Send,
  Globe,
  Monitor,
  Smartphone,
  ShieldCheck,
  Sparkles,
  FolderOpen,
  ArrowLeft,
  ChevronRight,
} from 'lucide-react';
import api from '../utils/api';
import '../components/dashboard.css';

const PLATFORM_TABS = [
  { key: 'web', label: 'Web App', icon: Globe, hint: 'Browser portal & Web Push' },
  { key: 'desktop', label: 'Desktop App', icon: Monitor, hint: 'Windows Electron .exe' },
  { key: 'android', label: 'Android', icon: Smartphone, hint: 'APK / Play Store app' },
  { key: 'ios', label: 'iOS', icon: Smartphone, hint: 'iPhone / TestFlight app' },
];

const fieldLabelStyle = {
  display: 'grid',
  gap: 6,
  fontSize: 12,
  fontWeight: 600,
  color: 'var(--text)',
};

const inputStyle = {
  width: '100%',
  padding: '10px 12px',
  borderRadius: 'var(--radius-sm, 8px)',
  border: '1px solid var(--border)',
  background: 'var(--card-2, #f8fafc)',
  color: 'var(--text)',
  font: 'inherit',
  fontSize: 13,
};

export default function SettingsIntegrationsPage({ collapsed }) {
  const [fcmStatus, setFcmStatus] = useState(null);
  const [dbStatus, setDbStatus] = useState(null);
  const [platforms, setPlatforms] = useState(null);
  const [activePlatform, setActivePlatform] = useState('web');

  const [inputMode, setInputMode] = useState('json');
  const [serviceAccountJson, setServiceAccountJson] = useState('');
  const [projectId, setProjectId] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [privateKey, setPrivateKey] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingPlatform, setSavingPlatform] = useState(false);
  const [activeSection, setActiveSection] = useState('home'); // 'home' | 'notifications' | 'drive'
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Separate Google Drive Setup state
  const [driveStatus, setDriveStatus] = useState(null);
  const [driveRootFolderId, setDriveRootFolderId] = useState('');
  const [driveEmail, setDriveEmail] = useState('');
  const [drivePrivateKey, setDrivePrivateKey] = useState('');
  const [driveJson, setDriveJson] = useState('');
  const [driveMode, setDriveMode] = useState('manual');
  const [savingDrive, setSavingDrive] = useState(false);
  const [testingDrive, setTestingDrive] = useState(false);

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [fcmRes, dbRes, platRes, driveRes] = await Promise.all([
        api.authFetch('/api/integrations/fcm'),
        api.authFetch('/api/security/db-status'),
        api.authFetch('/api/integrations/platforms'),
        api.authFetch('/api/integrations/google-drive'),
      ]);
      if (fcmRes.ok) {
        const f = await fcmRes.json();
        setFcmStatus(f);
        setProjectId(f.projectId || '');
        setClientEmail(f.clientEmail || '');
      }
      if (dbRes.ok) {
        const d = await dbRes.json();
        setDbStatus(d.status || null);
      }
      if (platRes.ok) {
        const p = await platRes.json();
        setPlatforms(p.platforms || null);
      }
      if (driveRes.ok) {
        const dr = await driveRes.json();
        setDriveStatus(dr);
        setDriveRootFolderId(dr.rootFolderId || '');
        setDriveEmail(dr.serviceAccountEmail || '');
      }
    } catch (err) {
      setError(
        err.message === 'Failed to fetch'
          ? 'Could not reach backend server. Make sure ACE-CRM-backend is running.'
          : err.message
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleSaveFcm(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setSaving(true);
    try {
      const payload =
        inputMode === 'json'
          ? { serviceAccountJson }
          : { projectId, clientEmail, privateKey };

      const res = await api.authFetch('/api/integrations/fcm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save FCM credentials');

      setMessage(data.message || 'FCM credentials saved and activated.');
      setServiceAccountJson('');
      setPrivateKey('');
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveFcm() {
    setError('');
    setMessage('');
    setSaving(true);
    try {
      const res = await api.authFetch('/api/integrations/fcm', { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to remove FCM credentials');
      setMessage(data.message || 'FCM credentials removed.');
      setProjectId('');
      setClientEmail('');
      setPrivateKey('');
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleTestPush() {
    setError('');
    setMessage('');
    setTesting(true);
    try {
      const res = await api.authFetch('/api/notifications/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Ace OS Push Test',
          body: 'Push notifications are active from Super Admin Settings!',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Test push failed');
      setMessage(
        `Test notification sent (mode: ${data.mode}, pushSent: ${data.pushSent}, saved: ${data.saved}).`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setTesting(false);
    }
  }

  function updatePlatformField(platformKey, field, value) {
    setPlatforms((prev) => ({
      ...prev,
      [platformKey]: {
        ...(prev?.[platformKey] || {}),
        [field]: value,
      },
    }));
  }

  async function handleSavePlatform(e) {
    e.preventDefault();
    if (!platforms?.[activePlatform]) return;
    setError('');
    setMessage('');
    setSavingPlatform(true);
    try {
      const res = await api.authFetch(`/api/integrations/platforms/${activePlatform}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(platforms[activePlatform]),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save platform config');
      setMessage(data.message || `${activePlatform.toUpperCase()} settings saved.`);
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingPlatform(false);
    }
  }

  async function handleSyncDb() {
    setError('');
    setMessage('');
    try {
      const res = await api.authFetch('/api/security/db-sync', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setDbStatus(data.status);
        setMessage('Database health check & sync completed.');
      }
    } catch (err) {
      setError(err.message);
    }
  }

  const currentPlat = platforms?.[activePlatform] || {};
  const totalDevices = PLATFORM_TABS.reduce(
    (sum, t) => sum + Number(platforms?.[t.key]?.registeredDevices || 0),
    0
  );

  async function handleSaveDrive(e) {
    e.preventDefault();
    setSavingDrive(true);
    setError('');
    setMessage('');
    try {
      const payload =
        driveMode === 'json'
          ? { rootFolderId: driveRootFolderId, serviceAccountJson: driveJson }
          : {
              rootFolderId: driveRootFolderId,
              serviceAccountEmail: driveEmail,
              privateKey: drivePrivateKey || undefined,
            };
      const res = await api.authFetch('/api/integrations/google-drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to save Google Drive settings');
      setMessage(data.message || 'Google Drive settings saved.');
      setDrivePrivateKey('');
      setDriveJson('');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Failed to save Google Drive settings');
    } finally {
      setSavingDrive(false);
    }
  }

  async function handleTestDrive() {
    setTestingDrive(true);
    setError('');
    setMessage('');
    try {
      const res = await api.authFetch('/api/integrations/google-drive/test', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || 'Drive connection test failed');
      setMessage(data.message || 'Google Drive connected!');
    } catch (err) {
      setError(err.message || 'Drive connection test failed');
    } finally {
      setTestingDrive(false);
    }
  }

  async function handleDeleteDrive() {
    if (!window.confirm('Remove saved Google Drive credentials from database?')) return;
    setError('');
    setMessage('');
    try {
      const res = await api.authFetch('/api/integrations/google-drive', { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to remove Drive credentials');
      setMessage(data.message || 'Google Drive credentials removed.');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Failed to remove Drive credentials');
    }
  }

  return (
    <div
      className={`dashboard-container ${collapsed ? 'collapsed-main' : ''}`}
      style={{ width: '100%', padding: '24px 28px 40px', display: 'flex', flexDirection: 'column', gap: 16 }}
    >
      {/* 1. Full-Width Executive Header */}
      <header className="page-header-v2" style={{ marginBottom: 0 }}>
        <div className="page-header-left">
          <div className="page-title-row">
            {activeSection !== 'home' && (
              <button
                type="button"
                className="btn-dash-action"
                onClick={() => setActiveSection('home')}
                style={{ padding: '6px 12px' }}
              >
                <ArrowLeft size={14} />
                <span>Back</span>
              </button>
            )}
            <h1>
              {activeSection === 'notifications'
                ? 'Notification Integration'
                : activeSection === 'drive'
                ? 'Google Drive Integration'
                : 'Settings & Integrations'}
            </h1>
            <span
              className="page-count-badge"
              style={{ background: 'rgba(99, 102, 241, 0.12)', color: '#6366f1' }}
            >
              SUPER ADMIN
            </span>
          </div>
          <p className="page-subtitle">
            {activeSection === 'notifications'
              ? 'Configure Firebase Cloud Messaging (FCM) and Web, Desktop, Android & iOS push settings'
              : activeSection === 'drive'
              ? 'Configure Google Drive Service Account for fast video/audio streaming links and client folders'
              : 'Monitor MySQL Primary/Backup database status and open Notification or Google Drive integrations'}
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-dash-action"
            onClick={loadAll}
            disabled={loading}
            title="Refresh configuration status"
          >
            <RefreshCw size={15} className={loading ? 'spin-icon' : ''} />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          {activeSection === 'notifications' && (
            <button
              type="button"
              className="btn-dash-primary"
              onClick={handleTestPush}
              disabled={testing}
            >
              <Send size={14} />
              <span>{testing ? 'Sending...' : 'Send Test Push'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Alerts */}
      {error && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            background: '#fef2f2',
            color: '#dc2626',
            border: '1px solid #fecaca',
            padding: '12px 16px',
            borderRadius: 10,
            fontSize: 13,
          }}
        >
          <span>{error}</span>
          <button type="button" className="btn-dash-action" onClick={loadAll}>
            Retry
          </button>
        </div>
      )}

      {message && (
        <div
          style={{
            background: '#f0fdf4',
            color: '#15803d',
            border: '1px solid #bbf7d0',
            padding: '12px 16px',
            borderRadius: 10,
            fontSize: 13,
            fontWeight: 500,
          }}
        >
          {message}
        </div>
      )}

      {/* HOME OVERVIEW: Database Status + 2 Separate Integration Cards */}
      {activeSection === 'home' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* 1. Database Status Card */}
          <div
            style={{
              background: 'var(--card, #fff)',
              border: '1px solid var(--border, #e5e7eb)',
              borderRadius: 14,
              padding: '18px 20px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Database size={18} color="#10b981" />
                <div>
                  <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>Database Status (MySQL Primary & Backup)</h2>
                  <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>
                    Automatic dual-write replication & failover health monitor
                  </p>
                </div>
              </div>
              <button type="button" className="btn-dash-action" onClick={handleSyncDb}>
                <RefreshCw size={13} />
                <span>Sync Now</span>
              </button>
            </div>

            {dbStatus ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, fontSize: 13 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 14px', borderRadius: 10, background: 'var(--card-2)', border: '1px solid var(--border)' }}>
                  <span style={{ color: 'var(--muted)' }}>Primary ({dbStatus.primaryDb})</span>
                  <strong style={{ color: dbStatus.primaryHealthy ? '#16a34a' : '#dc2626' }}>
                    {dbStatus.primaryHealthy ? 'Healthy' : 'Failover'}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 14px', borderRadius: 10, background: 'var(--card-2)', border: '1px solid var(--border)' }}>
                  <span style={{ color: 'var(--muted)' }}>Backup ({dbStatus.backupDb || 'Off'})</span>
                  <strong style={{ color: dbStatus.secondaryHealthy ? '#16a34a' : '#dc2626' }}>
                    {dbStatus.secondaryHealthy ? 'Synced' : 'Offline'}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 14px', borderRadius: 10, background: 'var(--card-2)', border: '1px solid var(--border)' }}>
                  <span style={{ color: 'var(--muted)' }}>Pending Queue</span>
                  <strong>{dbStatus.pendingPrimarySyncCount}</strong>
                </div>
              </div>
            ) : (
              <p style={{ fontSize: 12.5, color: 'var(--muted)', margin: 0 }}>
                Database status will appear once connected to backend.
              </p>
            )}
          </div>

          {/* 2. Integration Launchers (2-column compact professional grid) */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
          {/* Button 1: Notification Integration */}
          <button
            type="button"
            onClick={() => setActiveSection('notifications')}
            style={{
              width: '100%',
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 14,
              padding: '16px 20px',
              borderRadius: 14,
              border: '1px solid var(--border)',
              background: 'var(--card)',
              color: 'var(--text)',
              cursor: 'pointer',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--accent-light)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Bell size={20} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <strong style={{ fontSize: 15.5, fontWeight: 600 }}>Notification Integration</strong>
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 600,
                      padding: '2px 9px',
                      borderRadius: 999,
                      background: fcmStatus?.configured ? 'var(--success-bg)' : 'var(--warning-bg)',
                      color: fcmStatus?.configured ? 'var(--success-text)' : 'var(--warning-text)',
                    }}
                  >
                    {fcmStatus?.configured ? `Connected (${fcmStatus.source})` : 'Setup Needed'}
                  </span>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                  Firebase Cloud Messaging (FCM) Server Key + Web, Desktop, Android & iOS push configurations
                </p>
              </div>
            </div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--accent)', fontWeight: 600, fontSize: 13 }}>
              <span>Open</span>
              <ChevronRight size={16} />
            </span>
          </button>

          {/* Button 2: Google Drive Integration */}
          <button
            type="button"
            onClick={() => setActiveSection('drive')}
            style={{
              width: '100%',
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 14,
              padding: '16px 20px',
              borderRadius: 14,
              border: '1px solid var(--border)',
              background: 'var(--card)',
              color: 'var(--text)',
              cursor: 'pointer',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--success-bg)', color: 'var(--success-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <FolderOpen size={20} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <strong style={{ fontSize: 15.5, fontWeight: 600 }}>Google Drive Integration</strong>
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 600,
                      padding: '2px 9px',
                      borderRadius: 999,
                      background: driveStatus?.configured ? 'var(--success-bg)' : 'var(--warning-bg)',
                      color: driveStatus?.configured ? 'var(--success-text)' : 'var(--warning-text)',
                    }}
                  >
                    {driveStatus?.configured ? `Configured (${driveStatus.source})` : 'Virtual Mode'}
                  </span>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                  Root Folder ID, Service Account credentials, client folder sync & fast video/media streaming uploads
                </p>
              </div>
            </div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--accent)', fontWeight: 600, fontSize: 13 }}>
              <span>Open</span>
              <ChevronRight size={16} />
            </span>
          </button>
          </div>
        </div>
      )}

      {/* SUBPAGE 1: NOTIFICATION INTEGRATION */}
      {activeSection === 'notifications' && (
      <>
      {/* 2. Top KPI Ribbon (Full Width) */}
      <section className="dash-kpi-ribbon" style={{ marginBottom: 0 }}>
        <div className="kpi-card card-indigo">
          <div className="kpi-icon-wrap icon-indigo">
            <Bell size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">FCM Push Engine</span>
            <div className="kpi-number-row">
              <span className="kpi-number" style={{ fontSize: '1.25rem' }}>
                {fcmStatus?.configured ? 'Connected' : 'In-App Only'}
              </span>
              <span className={`kpi-sub-badge ${fcmStatus?.configured ? 'badge-emerald' : 'badge-active'}`}>
                {fcmStatus?.configured ? fcmStatus.source : 'Setup Needed'}
              </span>
            </div>
            <span className="kpi-footer-note">
              {fcmStatus?.projectId || 'Add Firebase Service Account'}
            </span>
          </div>
        </div>

        <div className="kpi-card card-emerald">
          <div className="kpi-icon-wrap icon-emerald">
            <Smartphone size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Registered Devices</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{totalDevices}</span>
              <span className="kpi-sub-badge badge-emerald">4 Platforms</span>
            </div>
            <span className="kpi-footer-note">
              Web {platforms?.web?.registeredDevices || 0} · Desktop {platforms?.desktop?.registeredDevices || 0} · Android {platforms?.android?.registeredDevices || 0} · iOS {platforms?.ios?.registeredDevices || 0}
            </span>
          </div>
        </div>

        <div className="kpi-card card-purple">
          <div className="kpi-icon-wrap icon-purple">
            <Database size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Active MySQL DB</span>
            <div className="kpi-number-row">
              <span className="kpi-number" style={{ fontSize: '1.15rem' }}>
                {dbStatus ? (dbStatus.activeTarget === 'primary' ? dbStatus.primaryDb : dbStatus.backupDb) : '—'}
              </span>
              <span className="kpi-sub-badge badge-purple">
                {dbStatus?.failoverActive ? 'Failover' : 'Primary'}
              </span>
            </div>
            <span className="kpi-footer-note">
              Backup: {dbStatus?.backupDb || 'Disabled'} ({dbStatus?.secondaryHealthy ? 'Synced' : 'Offline'})
            </span>
          </div>
        </div>

        <div className="kpi-card card-rose">
          <div className="kpi-icon-wrap icon-rose">
            <ShieldCheck size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Failover Sync Queue</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{dbStatus?.pendingPrimarySyncCount ?? 0}</span>
              <span className="kpi-sub-badge badge-active">
                {dbStatus?.primaryHealthy ? 'All Synced' : 'Queued'}
              </span>
            </div>
            <span className="kpi-footer-note">Automatic dual-write replication</span>
          </div>
        </div>
      </section>

      {/* 3. Full-Width Two-Column Workspace */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.45fr) minmax(320px, 1fr)',
          gap: 20,
          alignItems: 'start',
        }}
      >
        {/* Left: Client App Platforms (Web, Desktop, Android, iOS) */}
        <div
          style={{
            background: 'var(--card, #fff)',
            border: '1px solid var(--border, #e5e7eb)',
            borderRadius: 14,
            padding: 22,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
                Client App Platforms
              </h2>
              <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>
                Configure Web, Desktop, Android & iOS settings individually
              </p>
            </div>
            <span className="badge" style={{ fontSize: 12 }}>
              {activePlatform.toUpperCase()} devices: {currentPlat.registeredDevices || 0}
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: 8,
              marginBottom: 18,
            }}
          >
            {PLATFORM_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activePlatform === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActivePlatform(tab.key)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 4,
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: active ? '1.5px solid #6366f1' : '1px solid var(--border)',
                    background: active ? 'rgba(99, 102, 241, 0.09)' : 'var(--card-2)',
                    color: 'var(--text)',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13, color: active ? '#6366f1' : 'var(--text)' }}>
                    <Icon size={14} />
                    <span>{tab.label}</span>
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                    {platforms?.[tab.key]?.registeredDevices || 0} devices
                  </span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSavePlatform} style={{ display: 'grid', gap: 14 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={Boolean(currentPlat.enabled)}
                onChange={(e) => updatePlatformField(activePlatform, 'enabled', e.target.checked)}
              />
              <span>Enable {activePlatform.toUpperCase()} Platform</span>
            </label>

            {activePlatform === 'web' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
                <label style={fieldLabelStyle}>
                  <span>Web App Name</span>
                  <input style={inputStyle} value={currentPlat.appName || ''} onChange={(e) => updatePlatformField('web', 'appName', e.target.value)} />
                </label>
                <label style={fieldLabelStyle}>
                  <span>Live Backend Origin</span>
                  <input style={inputStyle} placeholder="https://api.yourdomain.com" value={currentPlat.apiOrigin || ''} onChange={(e) => updatePlatformField('web', 'apiOrigin', e.target.value)} />
                </label>
                <label style={fieldLabelStyle}>
                  <span>Firebase API Key</span>
                  <input style={inputStyle} placeholder="AIzaSy..." value={currentPlat.apiKey || ''} onChange={(e) => updatePlatformField('web', 'apiKey', e.target.value)} />
                </label>
                <label style={fieldLabelStyle}>
                  <span>Auth Domain</span>
                  <input style={inputStyle} placeholder="project.firebaseapp.com" value={currentPlat.authDomain || ''} onChange={(e) => updatePlatformField('web', 'authDomain', e.target.value)} />
                </label>
                <label style={fieldLabelStyle}>
                  <span>Project ID</span>
                  <input style={inputStyle} placeholder="ace-crm-26b4d" value={currentPlat.projectId || ''} onChange={(e) => updatePlatformField('web', 'projectId', e.target.value)} />
                </label>
                <label style={fieldLabelStyle}>
                  <span>Messaging Sender ID</span>
                  <input style={inputStyle} placeholder="979757566159" value={currentPlat.messagingSenderId || ''} onChange={(e) => updatePlatformField('web', 'messagingSenderId', e.target.value)} />
                </label>
                <label style={fieldLabelStyle}>
                  <span>Web App ID</span>
                  <input style={inputStyle} placeholder="1:979757566159:web:..." value={currentPlat.appId || ''} onChange={(e) => updatePlatformField('web', 'appId', e.target.value)} />
                </label>
                <label style={fieldLabelStyle}>
                  <span>Web Push VAPID Key</span>
                  <input style={inputStyle} placeholder="B..." value={currentPlat.vapidKey || ''} onChange={(e) => updatePlatformField('web', 'vapidKey', e.target.value)} />
                </label>
              </div>
            )}

            {activePlatform === 'desktop' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
                <label style={fieldLabelStyle}>
                  <span>Desktop App Name</span>
                  <input style={inputStyle} value={currentPlat.appName || ''} onChange={(e) => updatePlatformField('desktop', 'appName', e.target.value)} />
                </label>
                <label style={fieldLabelStyle}>
                  <span>Electron App ID</span>
                  <input style={inputStyle} value={currentPlat.appId || ''} onChange={(e) => updatePlatformField('desktop', 'appId', e.target.value)} />
                </label>
                <label style={fieldLabelStyle}>
                  <span>Backend API Origin</span>
                  <input style={inputStyle} value={currentPlat.apiOrigin || ''} onChange={(e) => updatePlatformField('desktop', 'apiOrigin', e.target.value)} />
                </label>
                <label style={fieldLabelStyle}>
                  <span>Notification Poll Interval (sec)</span>
                  <input type="number" min={3} style={inputStyle} value={currentPlat.pollIntervalSec || 8} onChange={(e) => updatePlatformField('desktop', 'pollIntervalSec', Number(e.target.value))} />
                </label>
                <label style={{ ...fieldLabelStyle, gridColumn: '1 / -1' }}>
                  <span>Auto-Update / Installer Download URL</span>
                  <input style={inputStyle} placeholder="https://yourdomain.com/downloads/Ace-OS-Setup.exe" value={currentPlat.autoUpdateUrl || ''} onChange={(e) => updatePlatformField('desktop', 'autoUpdateUrl', e.target.value)} />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, gridColumn: '1 / -1' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(currentPlat.nativeToastEnabled)}
                    onChange={(e) => updatePlatformField('desktop', 'nativeToastEnabled', e.target.checked)}
                  />
                  <span>Enable Native Windows Toast Notifications</span>
                </label>
              </div>
            )}

            {activePlatform === 'android' && (
              <div style={{ display: 'grid', gap: 12 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
                  <label style={fieldLabelStyle}>
                    <span>Android Package Name</span>
                    <input style={inputStyle} placeholder="in.acemarketing.aceos" value={currentPlat.packageName || ''} onChange={(e) => updatePlatformField('android', 'packageName', e.target.value)} />
                  </label>
                  <label style={fieldLabelStyle}>
                    <span>Firebase Android App ID</span>
                    <input style={inputStyle} placeholder="1:979757566159:android:..." value={currentPlat.firebaseAppId || ''} onChange={(e) => updatePlatformField('android', 'firebaseAppId', e.target.value)} />
                  </label>
                  <label style={fieldLabelStyle}>
                    <span>FCM Sender ID</span>
                    <input style={inputStyle} placeholder="979757566159" value={currentPlat.fcmSenderId || ''} onChange={(e) => updatePlatformField('android', 'fcmSenderId', e.target.value)} />
                  </label>
                  <label style={fieldLabelStyle}>
                    <span>Min Supported Version</span>
                    <input style={inputStyle} placeholder="1.0.0" value={currentPlat.minVersion || ''} onChange={(e) => updatePlatformField('android', 'minVersion', e.target.value)} />
                  </label>
                  <label style={{ ...fieldLabelStyle, gridColumn: '1 / -1' }}>
                    <span>Play Store / APK URL</span>
                    <input style={inputStyle} placeholder="https://play.google.com/store/apps/details?id=..." value={currentPlat.storeUrl || ''} onChange={(e) => updatePlatformField('android', 'storeUrl', e.target.value)} />
                  </label>
                </div>
                <label style={fieldLabelStyle}>
                  <span>google-services.json (Optional backup)</span>
                  <textarea
                    rows={4}
                    placeholder="Paste google-services.json content..."
                    value={currentPlat.googleServicesJson || ''}
                    onChange={(e) => updatePlatformField('android', 'googleServicesJson', e.target.value)}
                    style={{ ...inputStyle, fontFamily: 'monospace', fontSize: 12 }}
                  />
                </label>
              </div>
            )}

            {activePlatform === 'ios' && (
              <div style={{ display: 'grid', gap: 12 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
                  <label style={fieldLabelStyle}>
                    <span>iOS Bundle ID</span>
                    <input style={inputStyle} placeholder="in.acemarketing.aceos" value={currentPlat.bundleId || ''} onChange={(e) => updatePlatformField('ios', 'bundleId', e.target.value)} />
                  </label>
                  <label style={fieldLabelStyle}>
                    <span>Apple Team ID</span>
                    <input style={inputStyle} placeholder="ABCDE12345" value={currentPlat.teamId || ''} onChange={(e) => updatePlatformField('ios', 'teamId', e.target.value)} />
                  </label>
                  <label style={fieldLabelStyle}>
                    <span>APNs Key ID</span>
                    <input style={inputStyle} placeholder="XYZ1234567" value={currentPlat.apnsKeyId || ''} onChange={(e) => updatePlatformField('ios', 'apnsKeyId', e.target.value)} />
                  </label>
                  <label style={fieldLabelStyle}>
                    <span>Firebase iOS App ID</span>
                    <input style={inputStyle} placeholder="1:979757566159:ios:..." value={currentPlat.firebaseAppId || ''} onChange={(e) => updatePlatformField('ios', 'firebaseAppId', e.target.value)} />
                  </label>
                  <label style={fieldLabelStyle}>
                    <span>Min Supported Version</span>
                    <input style={inputStyle} placeholder="1.0.0" value={currentPlat.minVersion || ''} onChange={(e) => updatePlatformField('ios', 'minVersion', e.target.value)} />
                  </label>
                  <label style={fieldLabelStyle}>
                    <span>App Store / TestFlight URL</span>
                    <input style={inputStyle} placeholder="https://apps.apple.com/..." value={currentPlat.storeUrl || ''} onChange={(e) => updatePlatformField('ios', 'storeUrl', e.target.value)} />
                  </label>
                </div>
                <label style={fieldLabelStyle}>
                  <span>GoogleService-Info.plist (Optional backup)</span>
                  <textarea
                    rows={4}
                    placeholder="Paste GoogleService-Info.plist XML content..."
                    value={currentPlat.googleServiceInfoPlist || ''}
                    onChange={(e) => updatePlatformField('ios', 'googleServiceInfoPlist', e.target.value)}
                    style={{ ...inputStyle, fontFamily: 'monospace', fontSize: 12 }}
                  />
                </label>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn-dash-primary" disabled={savingPlatform}>
                <span>{savingPlatform ? 'Saving...' : `Save ${activePlatform.toUpperCase()} Settings`}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: FCM Server Key + MySQL Failover */}
        <div style={{ display: 'grid', gap: 20 }}>
          <div
            style={{
              background: 'var(--card, #fff)',
              border: '1px solid var(--border, #e5e7eb)',
              borderRadius: 14,
              padding: 22,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Bell size={18} color="#6366f1" />
                <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>FCM Server Key</h2>
              </div>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '4px 10px',
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 600,
                  background: fcmStatus?.configured ? '#dcfce7' : '#fef3c7',
                  color: fcmStatus?.configured ? '#15803d' : '#b45309',
                }}
              >
                {fcmStatus?.configured ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                <span>{fcmStatus?.configured ? `Active (${fcmStatus.source})` : 'Not Set'}</span>
              </span>
            </div>

            <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 12 }}>
              Paste the Service Account JSON from Firebase Console → Project Settings → Service Accounts.
            </p>

            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <button
                type="button"
                className="btn-dash-action"
                onClick={() => setInputMode('json')}
                style={inputMode === 'json' ? { background: '#6366f1', color: '#fff', borderColor: '#6366f1' } : {}}
              >
                JSON Paste
              </button>
              <button
                type="button"
                className="btn-dash-action"
                onClick={() => setInputMode('manual')}
                style={inputMode === 'manual' ? { background: '#6366f1', color: '#fff', borderColor: '#6366f1' } : {}}
              >
                Manual Fields
              </button>
            </div>

            <form onSubmit={handleSaveFcm} style={{ display: 'grid', gap: 10 }}>
              {inputMode === 'json' ? (
                <textarea
                  rows={5}
                  required
                  placeholder='{ "type": "service_account", "project_id": "...", "client_email": "...", "private_key": "..." }'
                  value={serviceAccountJson}
                  onChange={(e) => setServiceAccountJson(e.target.value)}
                  style={{ ...inputStyle, fontFamily: 'monospace', fontSize: 11.5 }}
                />
              ) : (
                <>
                  <input type="text" required placeholder="Project ID" value={projectId} onChange={(e) => setProjectId(e.target.value)} style={inputStyle} />
                  <input type="email" required placeholder="Client Email" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} style={inputStyle} />
                  <textarea
                    rows={3}
                    required
                    placeholder={fcmStatus?.hasPrivateKey ? 'Private Key saved (paste new to replace)' : 'Private Key'}
                    value={privateKey}
                    onChange={(e) => setPrivateKey(e.target.value)}
                    style={{ ...inputStyle, fontFamily: 'monospace', fontSize: 11.5 }}
                  />
                </>
              )}

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                <button type="submit" className="btn-dash-primary" disabled={saving}>
                  <Sparkles size={13} />
                  <span>{saving ? 'Saving...' : 'Save Key'}</span>
                </button>
                {fcmStatus?.source === 'database' && (
                  <button
                    type="button"
                    className="btn-dash-action"
                    onClick={handleRemoveFcm}
                    disabled={saving}
                    style={{ color: '#dc2626', borderColor: '#fecaca' }}
                  >
                    <Trash2 size={13} />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* Database Failover Card */}
          <div
            style={{
              background: 'var(--card, #fff)',
              border: '1px solid var(--border, #e5e7eb)',
              borderRadius: 14,
              padding: 22,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Database size={18} color="#10b981" />
                <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>MySQL Failover</h2>
              </div>
              <button type="button" className="btn-dash-action" onClick={handleSyncDb}>
                <RefreshCw size={13} />
                <span>Sync</span>
              </button>
            </div>

            {dbStatus ? (
              <div style={{ display: 'grid', gap: 8, fontSize: 13 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 8, background: 'var(--card-2)' }}>
                  <span style={{ color: 'var(--muted)' }}>Primary ({dbStatus.primaryDb})</span>
                  <strong style={{ color: dbStatus.primaryHealthy ? '#16a34a' : '#dc2626' }}>
                    {dbStatus.primaryHealthy ? 'Healthy' : 'Failover'}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 8, background: 'var(--card-2)' }}>
                  <span style={{ color: 'var(--muted)' }}>Backup ({dbStatus.backupDb || 'Off'})</span>
                  <strong style={{ color: dbStatus.secondaryHealthy ? '#16a34a' : '#dc2626' }}>
                    {dbStatus.secondaryHealthy ? 'Synced' : 'Offline'}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 8, background: 'var(--card-2)' }}>
                  <span style={{ color: 'var(--muted)' }}>Pending Queue</span>
                  <strong>{dbStatus.pendingPrimarySyncCount}</strong>
                </div>
              </div>
            ) : (
              <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>
                Database status will appear once connected to backend.
              </p>
            )}
          </div>
        </div>
      </div>
      </>
      )}

      {/* SUBPAGE 2: GOOGLE DRIVE INTEGRATION */}
      {activeSection === 'drive' && (
      <div
        style={{
          marginTop: 4,
          background: 'var(--card, #fff)',
          border: '1px solid var(--border, #e5e7eb)',
          borderRadius: 14,
          padding: 22,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <FolderOpen size={18} color="var(--accent, #4F46E5)" />
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>Google Drive Integration (Separate Storage Setup)</h2>
              <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>
                Configure Google Drive Service Account for fast video/audio streaming links and auto client folders
              </p>
            </div>
          </div>
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              padding: '4px 10px',
              borderRadius: 999,
              background: driveStatus?.configured ? 'var(--success-bg)' : 'var(--warning-bg)',
              color: driveStatus?.configured ? 'var(--success-text)' : 'var(--warning-text)',
            }}
          >
            {driveStatus?.configured ? `Configured (${driveStatus.source})` : 'Virtual Mode (Not Configured)'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          <button
            type="button"
            className={driveMode === 'manual' ? 'btn-dash-primary' : 'btn-dash-action'}
            onClick={() => setDriveMode('manual')}
          >
            Manual Fields
          </button>
          <button
            type="button"
            className={driveMode === 'json' ? 'btn-dash-primary' : 'btn-dash-action'}
            onClick={() => setDriveMode('json')}
          >
            Paste Service Account JSON
          </button>
        </div>

        <form onSubmit={handleSaveDrive} style={{ display: 'grid', gap: 12 }}>
          <label style={fieldLabelStyle}>
            <span>Google Drive Root Folder ID *</span>
            <input
              style={inputStyle}
              value={driveRootFolderId}
              onChange={(e) => setDriveRootFolderId(e.target.value)}
              placeholder="e.g. 1A2B3C4D5E6F7G8H9I0J (from Drive folder URL)"
              required
            />
          </label>

          {driveMode === 'json' ? (
            <label style={fieldLabelStyle}>
              <span>Service Account JSON (Google Cloud → IAM → Service Accounts → Keys)</span>
              <textarea
                rows={5}
                style={{ ...inputStyle, fontFamily: 'var(--font-mono)', fontSize: 12 }}
                value={driveJson}
                onChange={(e) => setDriveJson(e.target.value)}
                placeholder='{ "type": "service_account", "client_email": "...", "private_key": "-----BEGIN PRIVATE KEY-----..." }'
              />
            </label>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <label style={fieldLabelStyle}>
                <span>Service Account Email</span>
                <input
                  style={inputStyle}
                  value={driveEmail}
                  onChange={(e) => setDriveEmail(e.target.value)}
                  placeholder="ace-drive@project-id.iam.gserviceaccount.com"
                />
              </label>
              <label style={fieldLabelStyle}>
                <span>Private Key {driveStatus?.hasPrivateKey ? '(leave blank to keep saved)' : ''}</span>
                <textarea
                  rows={2}
                  style={{ ...inputStyle, fontFamily: 'var(--font-mono)', fontSize: 12 }}
                  value={drivePrivateKey}
                  onChange={(e) => setDrivePrivateKey(e.target.value)}
                  placeholder="-----BEGIN PRIVATE KEY-----..."
                />
              </label>
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
            <button type="submit" className="btn-dash-primary" disabled={savingDrive}>
              <CheckCircle2 size={14} />
              <span>{savingDrive ? 'Saving...' : 'Save Drive Settings'}</span>
            </button>
            <button
              type="button"
              className="btn-dash-action"
              onClick={handleTestDrive}
              disabled={testingDrive || !driveStatus?.configured}
            >
              <Send size={14} />
              <span>{testingDrive ? 'Testing...' : 'Test Drive Connection'}</span>
            </button>
            {driveStatus?.source === 'database' && (
              <button
                type="button"
                className="btn-dash-action"
                onClick={handleDeleteDrive}
                style={{ color: '#ef4444' }}
              >
                <Trash2 size={14} />
                <span>Remove Saved Key</span>
              </button>
            )}
          </div>
        </form>
      </div>
      )}
    </div>
  );
}
