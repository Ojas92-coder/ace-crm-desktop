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
  MessageCircle,
  KeyRound,
  FileCode,
  Clock,
  Lock,
  Eye,
  EyeOff,
  UserCheck,
  Phone,
} from 'lucide-react';
import api from '../utils/api';
import auth from '../utils/auth';
import BuildApprovalTeamPage from './BuildApprovalTeamPage';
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

export default function SettingsIntegrationsPage({ collapsed, pageMode = 'all' }) {
  const [fcmStatus, setFcmStatus] = useState(null);
  const [dbStatus, setDbStatus] = useState(null);
  const [platforms, setPlatforms] = useState(null);
  const [activePlatform, setActivePlatform] = useState('web');

  const [inputMode, setInputMode] = useState('json');
  const [fcmPlatform, setFcmPlatform] = useState('web');
  const [serviceAccountJson, setServiceAccountJson] = useState('');
  const [projectId, setProjectId] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [privateKey, setPrivateKey] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingPlatform, setSavingPlatform] = useState(false);
  const [activeSection, setActiveSection] = useState('home'); // 'home' | 'db-sync' | 'notifications' | 'drive' | 'gemini' | 'whatsapp'
  const [testing, setTesting] = useState(false);
  const [syncingDb, setSyncingDb] = useState(false);
  const [syncStartHour, setSyncStartHour] = useState(0);
  const [syncEndHour, setSyncEndHour] = useState(3);
  const [savingSyncWindow, setSavingSyncWindow] = useState(false);
  const [showSyncConfirmModal, setShowSyncConfirmModal] = useState(false);
  const [syncConfirmChecked, setSyncConfirmChecked] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Separate Google Drive Setup state
  const [driveStatus, setDriveStatus] = useState(null);
  const [driveRootFolderId, setDriveRootFolderId] = useState('');
  const [driveEmail, setDriveEmail] = useState('');
  const [drivePrivateKey, setDrivePrivateKey] = useState('');
  const [driveJson, setDriveJson] = useState('');
  const [driveAppsScriptUrl, setDriveAppsScriptUrl] = useState('');
  const [driveMode, setDriveMode] = useState('apps_script');
  const [savingDrive, setSavingDrive] = useState(false);
  const [testingDrive, setTestingDrive] = useState(false);

  // Gemini AI & Anthropic Claude AI (Ace AI), WhatsApp Business states
  const [geminiStatus, setGeminiStatus] = useState(null);
  const [geminiKey, setGeminiKey] = useState('');
  const [savingGemini, setSavingGemini] = useState(false);
  const [claudeKey, setClaudeKey] = useState('');
  const [claudeModel, setClaudeModel] = useState('claude-3-5-sonnet-latest');
  const [savingClaude, setSavingClaude] = useState(false);

  const [waConfig, setWaConfig] = useState({ configured: false, webhookUrl: '', verifyToken: '', phoneNumberId: '', hasAccessToken: false });
  const [waVerifyToken, setWaVerifyToken] = useState('');
  const [waPhoneId, setWaPhoneId] = useState('');
  const [waAccessToken, setWaAccessToken] = useState('');

  // Smart Integration Key Removal Confirmation Modal states
  const [removeConfirmModal, setRemoveConfirmModal] = useState(null);
  const [removeConfirmChecked, setRemoveConfirmChecked] = useState(false);
  const [removingIntegrationKey, setRemovingIntegrationKey] = useState(false);

  // Super Admin Delete All Data states
  const [currentUser, setCurrentUser] = useState(() => auth.getUser());
  const currentRole = String(currentUser?.role || '').toLowerCase();
  const isSuperAdmin = currentRole === 'superadmin';
  const canManageApprovalTeam =
    ['superadmin', 'founder', 'admin', 'hr', 'tech_head'].includes(currentRole) ||
    ['read', 'write'].includes(String(currentUser?.featurePermissions?.settings || '').toLowerCase());

  // Profile & Change Password states (Available to all users)
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileName, setProfileName] = useState(() => currentUser?.name || currentUser?.full_name || '');
  const [profilePhone, setProfilePhone] = useState(() => currentUser?.phone || currentUser?.contact_number || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');

  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [currPassword, setCurrPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurrPwd, setShowCurrPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [settingsNotice, setSettingsNotice] = useState('');

  const [showPurgeModal, setShowPurgeModal] = useState(false);
  const [purgeConfirmChecked, setPurgeConfirmChecked] = useState(false);
  const [purgeConfirmText, setPurgeConfirmText] = useState('');
  const [purgePassword, setPurgePassword] = useState('');
  const [showPurgePassword, setShowPurgePassword] = useState(false);
  const [purgingAllData, setPurgingAllData] = useState(false);
  const [purgeError, setPurgeError] = useState('');
  const [purgeSuccess, setPurgeSuccess] = useState('');
  const [savingWa, setSavingWa] = useState(false);

  useEffect(() => {
    setActiveSection('home');
  }, [pageMode]);

  useEffect(() => {
    if (pageMode !== 'settings') {
      loadAll();
    }
  }, [pageMode]);

  if (pageMode === 'settings') {
    if (activeSection === 'approval-team') {
      return <BuildApprovalTeamPage collapsed={collapsed} onBack={() => setActiveSection('home')} />;
    }

    const handleSaveProfile = async (e) => {
      e.preventDefault();
      setProfileError('');
      if (!profileName.trim()) {
        setProfileError('Name is required.');
        return;
      }
      setSavingProfile(true);
      try {
        const res = await api.authFetch('/api/auth/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: profileName.trim(),
            phone: profilePhone.trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || data.message || 'Failed to update profile');
        if (data.user) {
          const existingAuth = auth.getAuth() || {};
          const mergedUser = { ...currentUser, ...data.user };
          auth.setAuth({ ...existingAuth, user: mergedUser });
          setCurrentUser(mergedUser);
        }
        setSettingsNotice('Profile updated successfully.');
        setShowProfileModal(false);
      } catch (err) {
        setProfileError(err.message || 'Failed to update profile');
      } finally {
        setSavingProfile(false);
      }
    };

    const handleChangePassword = async (e) => {
      e.preventDefault();
      setPasswordError('');
      if (!currPassword || !newPassword) {
        setPasswordError('Current password and new password are required.');
        return;
      }
      if (newPassword.length < 8) {
        setPasswordError('New password must be at least 8 characters.');
        return;
      }
      if (newPassword !== confirmNewPassword) {
        setPasswordError('New password and confirm password do not match.');
        return;
      }
      setSavingPassword(true);
      try {
        await api.post('/api/auth/change-password', {
          currentPassword: currPassword,
          newPassword,
        });
        setSettingsNotice('Password changed successfully.');
        setShowPasswordModal(false);
        setCurrPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
      } catch (err) {
        setPasswordError(err.message || 'Failed to change password');
      } finally {
        setSavingPassword(false);
      }
    };

    const handlePurgeAllData = async (e) => {
      e.preventDefault();
      setPurgeError('');
      if (!purgeConfirmChecked) {
        setPurgeError('Please confirm that you understand this action is permanent.');
        return;
      }
      if (purgeConfirmText.trim() !== 'DELETE ALL DATA') {
        setPurgeError('Please type DELETE ALL DATA exactly to confirm.');
        return;
      }
      if (!purgePassword) {
        setPurgeError('Super Admin password is required.');
        return;
      }

      setPurgingAllData(true);
      try {
        const res = await api.post('/api/security/purge-all-data', {
          password: purgePassword,
          confirmText: purgeConfirmText.trim(),
        });
        setPurgeSuccess(res.message || 'All data deleted from Primary & Backup DB (users preserved).');
        setShowPurgeModal(false);
        setPurgePassword('');
        setPurgeConfirmText('');
        setPurgeConfirmChecked(false);
      } catch (err) {
        setPurgeError(err.message || 'Failed to delete all data.');
      } finally {
        setPurgingAllData(false);
      }
    };

    return (
      <div className={`dashboard-container ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px 48px' }}>
        <header className="page-header-v2">
          <div className="page-header-left">
            <div className="page-title-row">
              <h1>Settings</h1>
              <span className="page-count-badge">
                {String(currentUser?.role || 'USER').replace('_', ' ').toUpperCase()}
              </span>
            </div>
            <p className="page-subtitle">
              Manage your profile, password{canManageApprovalTeam ? ', and workspace approval settings' : ' and account preferences'}
            </p>
          </div>
        </header>

        {(purgeSuccess || settingsNotice) && (
          <div
            style={{
              marginTop: 14,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              background: '#ecfdf5',
              color: '#065f46',
              border: '1px solid #a7f3d0',
              padding: '12px 16px',
              borderRadius: 12,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <CheckCircle2 size={16} />
              {purgeSuccess || settingsNotice}
            </span>
            <button
              type="button"
              onClick={() => {
                setPurgeSuccess('');
                setSettingsNotice('');
              }}
              style={{ border: 'none', background: 'transparent', color: '#065f46', cursor: 'pointer', fontWeight: 700 }}
            >
              Dismiss
            </button>
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
            gap: 16,
            marginTop: 18,
          }}
        >
          {/* Card 1: Profile Info (All Users: Name & Number only) */}
          <div
            style={{
              background: 'var(--card)',
              border: '1px solid var(--border)',
              borderRadius: 16,
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 14,
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
                <div
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 12,
                    background: 'rgba(37, 99, 235, 0.12)',
                    color: '#2563eb',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <UserCheck size={22} />
                </div>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '4px 10px',
                    borderRadius: 999,
                    background: 'rgba(37, 99, 235, 0.1)',
                    color: '#2563eb',
                  }}
                >
                  MY PROFILE
                </span>
              </div>
              <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>
                Profile Information
              </h3>
              <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
                Update your display name and contact phone number.
              </p>
              <div style={{ fontSize: 12.5, color: 'var(--text)', display: 'grid', gap: 4, background: 'var(--card-2)', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border)' }}>
                <div><strong>Name:</strong> {currentUser?.name || currentUser?.full_name || '—'}</div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Phone size={12} color="var(--muted)" />
                  <strong>Number:</strong> {currentUser?.phone || currentUser?.contact_number || 'Not set'}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => {
                  setProfileError('');
                  setProfileName(currentUser?.name || currentUser?.full_name || '');
                  setProfilePhone(currentUser?.phone || currentUser?.contact_number || '');
                  setShowProfileModal(true);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 14px',
                  borderRadius: 10,
                  border: '1px solid rgba(37, 99, 235, 0.35)',
                  background: 'rgba(37, 99, 235, 0.1)',
                  color: '#2563eb',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <span>Edit Profile</span>
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          {/* Card 2: Change Password (All Users) */}
          <div
            style={{
              background: 'var(--card)',
              border: '1px solid var(--border)',
              borderRadius: 16,
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 14,
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
                <div
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 12,
                    background: 'rgba(124, 58, 237, 0.12)',
                    color: '#7c3aed',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <KeyRound size={22} />
                </div>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '4px 10px',
                    borderRadius: 999,
                    background: 'rgba(124, 58, 237, 0.1)',
                    color: '#7c3aed',
                  }}
                >
                  SECURITY
                </span>
              </div>
              <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>
                Change Password
              </h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
                Keep your account secure by updating your login password regularly.
              </p>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => {
                  setPasswordError('');
                  setCurrPassword('');
                  setNewPassword('');
                  setConfirmNewPassword('');
                  setShowCurrPwd(false);
                  setShowNewPwd(false);
                  setShowPasswordModal(true);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 14px',
                  borderRadius: 10,
                  border: '1px solid rgba(124, 58, 237, 0.35)',
                  background: 'rgba(124, 58, 237, 0.1)',
                  color: '#7c3aed',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <span>Update Password</span>
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          {canManageApprovalTeam && (
            <div
              role="button"
              tabIndex={0}
              onClick={() => setActiveSection('approval-team')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') setActiveSection('approval-team');
              }}
              style={{
                background: 'var(--card)',
                border: '1px solid var(--border)',
                borderRadius: 16,
                padding: 20,
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 14,
                boxShadow: 'var(--shadow-sm)',
                transition: 'border-color 0.15s ease, transform 0.15s ease',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 12,
                      background: 'rgba(99, 102, 241, 0.12)',
                      color: '#6366f1',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <ShieldCheck size={22} />
                  </div>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: '4px 10px',
                      borderRadius: 999,
                      background: 'rgba(16, 185, 129, 0.12)',
                      color: '#10b981',
                    }}
                  >
                    4-Stage Pipeline
                  </span>
                </div>

                <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>
                  Build Task Approval Team
                </h3>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
                  Configure Manager, Level 2 Check, Final check, and Client approval owners for Meta Ads, Video, Graphics, Social media &amp; IT.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13,
                    fontWeight: 700,
                    color: '#6366f1',
                  }}
                >
                  <span>Open</span>
                  <ChevronRight size={15} />
                </span>
              </div>
            </div>
          )}

          {isSuperAdmin && (
            <div
              style={{
                background: 'linear-gradient(155deg, rgba(239, 68, 68, 0.05) 0%, var(--card) 70%)',
                border: '1.5px solid rgba(239, 68, 68, 0.35)',
                borderRadius: 16,
                padding: 20,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 14,
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 12,
                      background: 'rgba(239, 68, 68, 0.12)',
                      color: '#dc2626',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Trash2 size={21} />
                  </div>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: '4px 10px',
                      borderRadius: 999,
                      background: 'rgba(239, 68, 68, 0.12)',
                      color: '#dc2626',
                    }}
                  >
                    DANGER ZONE
                  </span>
                </div>

                <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 750, color: '#dc2626' }}>
                  Delete All Data
                </h3>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
                  Clear all operational data from both <strong>Primary &amp; Backup DB</strong>. Only the <code>users</code> table is preserved so all users can still log in.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => {
                    setPurgeError('');
                    setPurgeConfirmChecked(false);
                    setPurgeConfirmText('');
                    setPurgePassword('');
                    setShowPurgePassword(false);
                    setShowPurgeModal(true);
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                    padding: '9px 15px',
                    borderRadius: 10,
                    border: 'none',
                    background: '#dc2626',
                    color: '#ffffff',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: '0 4px 12px rgba(220, 38, 38, 0.25)',
                  }}
                >
                  <Trash2 size={14} />
                  <span>Delete All Data</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {showProfileModal && (
          <div
            role="dialog"
            aria-modal="true"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1200,
              background: 'rgba(15, 23, 42, 0.55)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
          >
            <form
              onSubmit={handleSaveProfile}
              style={{
                width: '100%',
                maxWidth: 440,
                background: 'var(--card)',
                border: '1px solid var(--border)',
                borderRadius: 18,
                padding: 24,
                boxShadow: '0 24px 48px rgba(15, 23, 42, 0.25)',
                display: 'flex',
                flexDirection: 'column',
                gap: 15,
              }}
            >
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: 'var(--text)' }}>
                Edit Profile Information
              </h3>
              <label style={fieldLabelStyle}>
                <span>Full Name *</span>
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="Enter your full name"
                  style={inputStyle}
                />
              </label>
              <label style={fieldLabelStyle}>
                <span>Phone / WhatsApp Number</span>
                <input
                  type="text"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="Enter your phone number"
                  style={inputStyle}
                />
              </label>
              {profileError && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', borderRadius: 10, padding: '9px 12px', fontSize: 12.5, fontWeight: 600 }}>
                  {profileError}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  disabled={savingProfile}
                  style={{ padding: '9px 16px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--card-2)', color: 'var(--text)', fontSize: 13, fontWeight: 650, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  style={{ padding: '9px 18px', borderRadius: 10, border: 'none', background: '#2563eb', color: '#ffffff', fontSize: 13, fontWeight: 700, cursor: 'pointer', opacity: savingProfile ? 0.65 : 1 }}
                >
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          </div>
        )}

        {showPasswordModal && (
          <div
            role="dialog"
            aria-modal="true"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1200,
              background: 'rgba(15, 23, 42, 0.55)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
          >
            <form
              onSubmit={handleChangePassword}
              style={{
                width: '100%',
                maxWidth: 440,
                background: 'var(--card)',
                border: '1px solid var(--border)',
                borderRadius: 18,
                padding: 24,
                boxShadow: '0 24px 48px rgba(15, 23, 42, 0.25)',
                display: 'flex',
                flexDirection: 'column',
                gap: 15,
              }}
            >
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: 'var(--text)' }}>
                Change Password
              </h3>
              <label style={fieldLabelStyle}>
                <span>Current Password *</span>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showCurrPwd ? 'text' : 'password'}
                    value={currPassword}
                    onChange={(e) => setCurrPassword(e.target.value)}
                    placeholder="Enter current password"
                    style={{ ...inputStyle, paddingRight: 38 }}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrPwd((v) => !v)}
                    style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', color: 'var(--muted)', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                  >
                    {showCurrPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
              <label style={fieldLabelStyle}>
                <span>New Password * (min 8 chars)</span>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showNewPwd ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    style={{ ...inputStyle, paddingRight: 38 }}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPwd((v) => !v)}
                    style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', color: 'var(--muted)', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                  >
                    {showNewPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
              <label style={fieldLabelStyle}>
                <span>Confirm New Password *</span>
                <input
                  type="password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  style={inputStyle}
                  autoComplete="new-password"
                />
              </label>
              {passwordError && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', borderRadius: 10, padding: '9px 12px', fontSize: 12.5, fontWeight: 600 }}>
                  {passwordError}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  disabled={savingPassword}
                  style={{ padding: '9px 16px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--card-2)', color: 'var(--text)', fontSize: 13, fontWeight: 650, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPassword}
                  style={{ padding: '9px 18px', borderRadius: 10, border: 'none', background: '#7c3aed', color: '#ffffff', fontSize: 13, fontWeight: 700, cursor: 'pointer', opacity: savingPassword ? 0.65 : 1 }}
                >
                  {savingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        )}

        {showPurgeModal && (
          <div
            role="dialog"
            aria-modal="true"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1200,
              background: 'rgba(15, 23, 42, 0.6)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
          >
            <form
              onSubmit={handlePurgeAllData}
              style={{
                width: '100%',
                maxWidth: 480,
                background: 'var(--card)',
                border: '1.5px solid rgba(239, 68, 68, 0.35)',
                borderRadius: 18,
                padding: 24,
                boxShadow: '0 24px 48px rgba(15, 23, 42, 0.28)',
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    background: 'rgba(239, 68, 68, 0.14)',
                    color: '#dc2626',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <AlertTriangle size={22} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: 'var(--text)' }}>
                    Confirm Delete All Data
                  </h3>
                  <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                    Wipes both Primary DB &amp; Backup DB (keeps <code>users</code> table only)
                  </p>
                </div>
              </div>

              <div
                style={{
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.24)',
                  borderRadius: 12,
                  padding: '11px 14px',
                  fontSize: 12.5,
                  color: '#b91c1c',
                  lineHeight: 1.5,
                }}
              >
                <strong>Warning:</strong> Tasks, Clients, Approvals, Chat, Content Calendar, Media, Sales, Leads, and Logs will be permanently erased from both databases. Only user login accounts remain.
              </div>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9, fontSize: 12.5, color: 'var(--text)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={purgeConfirmChecked}
                  onChange={(e) => setPurgeConfirmChecked(e.target.checked)}
                  style={{ width: 16, height: 16, minWidth: 16, marginTop: 2, accentColor: '#ef4444', cursor: 'pointer', flexShrink: 0 }}
                />
                <span>I understand this permanently deletes all data from Primary and Backup databases.</span>
              </label>

              <label style={fieldLabelStyle}>
                <span>Type <code>DELETE ALL DATA</code> to confirm</span>
                <input
                  type="text"
                  value={purgeConfirmText}
                  onChange={(e) => setPurgeConfirmText(e.target.value)}
                  placeholder="DELETE ALL DATA"
                  style={inputStyle}
                  autoComplete="off"
                />
              </label>

              <label style={fieldLabelStyle}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Lock size={12} /> Super Admin Password *
                </span>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPurgePassword ? 'text' : 'password'}
                    value={purgePassword}
                    onChange={(e) => setPurgePassword(e.target.value)}
                    placeholder="Enter your Super Admin password"
                    style={{ ...inputStyle, paddingRight: 38 }}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPurgePassword((p) => !p)}
                    aria-label={showPurgePassword ? 'Hide password' : 'Show password'}
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--muted)',
                      cursor: 'pointer',
                      padding: 0,
                      display: 'inline-flex',
                    }}
                  >
                    {showPurgePassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>

              {purgeError && (
                <div
                  style={{
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#dc2626',
                    borderRadius: 10,
                    padding: '9px 12px',
                    fontSize: 12.5,
                    fontWeight: 600,
                  }}
                >
                  {purgeError}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
                <button
                  type="button"
                  onClick={() => setShowPurgeModal(false)}
                  disabled={purgingAllData}
                  style={{
                    padding: '9px 16px',
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                    background: 'var(--card-2)',
                    color: 'var(--text)',
                    fontSize: 13,
                    fontWeight: 650,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={purgingAllData}
                  style={{
                    padding: '9px 18px',
                    borderRadius: 10,
                    border: 'none',
                    background: '#dc2626',
                    color: '#ffffff',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: purgingAllData ? 'not-allowed' : 'pointer',
                    opacity: purgingAllData ? 0.65 : 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Trash2 size={14} />
                  <span>{purgingAllData ? 'Deleting All Data...' : 'Confirm & Delete All Data'}</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [fcmRes, dbRes, platRes, driveRes, gemRes, waRes] = await Promise.all([
        api.authFetch('/api/integrations/fcm'),
        api.authFetch('/api/security/db-status'),
        api.authFetch('/api/integrations/platforms'),
        api.authFetch('/api/integrations/google-drive'),
        api.authFetch('/api/claude/status'),
        api.authFetch('/api/integrations/whatsapp-config'),
      ]);
      if (gemRes.ok) {
        const g = await gemRes.json();
        setGeminiStatus(g);
        if (g?.providers?.claude?.model) setClaudeModel(g.providers.claude.model);
      }
      if (waRes.ok) {
        const w = await waRes.json();
        setWaConfig(w);
        setWaVerifyToken(w.verifyToken || '');
        setWaPhoneId(w.phoneNumberId || '');
      }
      if (fcmRes.ok) {
        const f = await fcmRes.json();
        setFcmStatus(f);
        setProjectId(f.projectId || '');
        setClientEmail(f.clientEmail || '');
      }
      if (dbRes.ok) {
        const d = await dbRes.json();
        setDbStatus(d.status || null);
        if (d.status) {
          setSyncStartHour(Number(d.status.syncWindowStartHour ?? 0));
          setSyncEndHour(Number(d.status.syncWindowEndHour ?? 3));
        }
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
        setDriveAppsScriptUrl(dr.appsScriptUrl || '');
        if (dr.appsScriptUrl) setDriveMode('apps_script');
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

  async function handleSaveFcm(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setSaving(true);
    try {
      const payload = { serviceAccountJson, platform: activePlatform };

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

  function handleRemoveFcm() {
    setRemoveConfirmChecked(false);
    setRemoveConfirmModal({
      title: 'Remove Firebase Push (FCM) Key?',
      summary: 'You are about to remove the saved Firebase Service Account credentials from the CRM database.',
      impacts: [
        'All real-time push notifications for Web, Desktop (.exe), Android, and iOS will stop immediately.',
        'Employees and clients will miss live push alerts for team chats, task assignments, and approvals.',
        'Registered device tokens will remain inactive until a new Service Account JSON is saved.',
      ],
      confirmLabel: 'Remove FCM Key',
      onConfirm: async () => {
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
        } finally {
          setSaving(false);
        }
      },
    });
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

  function handleSyncDb() {
    setSyncConfirmChecked(false);
    setShowSyncConfirmModal(true);
  }

  async function handleSaveSyncWindow() {
    setSavingSyncWindow(true);
    setError('');
    setMessage('');
    try {
      const res = await api.authFetch('/api/security/db-sync-window', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startHour: Number(syncStartHour), endHour: Number(syncEndHour) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to update sync window');
      if (data.status) setDbStatus(data.status);
      setMessage(data.message || 'Auto-sync window updated!');
    } catch (err) {
      setError(err.message || 'Failed to update sync window');
    } finally {
      setSavingSyncWindow(false);
    }
  }

  async function executeManualDbSync() {
    setShowSyncConfirmModal(false);
    setSyncingDb(true);
    setError('');
    setMessage('');
    try {
      const res = await api.authFetch('/api/security/db-sync', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (data.status) setDbStatus(data.status);
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Database sync failed');
      }
      const syncedBatches = data.syncResult?.syncedBatches ?? 0;
      const syncedStatements = data.syncResult?.syncedStatements ?? 0;
      setMessage(
        syncedBatches > 0
          ? `Synced ${syncedBatches} batches (${syncedStatements} queries) from Primary to Backup DB.`
          : 'Database health check passed. Primary & Backup are already up to date.'
      );
    } catch (err) {
      setError(err.message || 'Database sync failed');
    } finally {
      setSyncingDb(false);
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
        driveMode === 'apps_script'
          ? { appsScriptUrl: driveAppsScriptUrl }
          : driveMode === 'json'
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

  function handleDeleteDrive() {
    setRemoveConfirmChecked(false);
    setRemoveConfirmModal({
      title: 'Remove Google Drive Credentials?',
      summary: 'You are about to disconnect the saved Google Drive integration from the CRM database.',
      impacts: [
        'Video, image, and large file uploads in Task Builder, Team Chat, Client Portal, and Files & Drive will stop working.',
        'New uploads will fail until Google Drive (Apps Script / Service Account) is reconfigured.',
        'Existing file links already saved in tasks and chats will remain untouched.',
      ],
      confirmLabel: 'Remove Drive Key',
      onConfirm: async () => {
        setError('');
        setMessage('');
        const res = await api.authFetch('/api/integrations/google-drive', { method: 'DELETE' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || data.message || 'Failed to remove Drive credentials');
        setMessage(data.message || 'Google Drive credentials removed.');
        await loadAll();
      },
    });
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
              {activeSection === 'db-sync'
                ? 'Database Sync & Failover'
                : activeSection === 'notifications'
                ? 'Notification Integration'
                : activeSection === 'drive'
                ? 'Google Drive Integration'
                : activeSection === 'gemini'
                ? 'Google Gemini AI (Ace AI)'
                : activeSection === 'anthropic'
                ? 'Anthropic Claude AI (Ace AI)'
                : activeSection === 'whatsapp'
                ? 'WhatsApp Business Integration'
                : 'Integrations Hub'}
            </h1>
            <span
              className="page-count-badge"
              style={{ background: 'rgba(99, 102, 241, 0.12)', color: '#6366f1' }}
            >
              SUPER ADMIN
            </span>
          </div>
          <p className="page-subtitle">
            {activeSection === 'db-sync'
              ? 'Daytime Primary writes, 12:00 AM – 03:00 AM nightly Backup sync tracking & automatic failover'
              : activeSection === 'notifications'
              ? 'Configure Firebase Cloud Messaging (FCM) and Web, Desktop, Android & iOS push settings'
              : activeSection === 'drive'
              ? 'Configure Google Drive Service Account for fast video/audio streaming links and client folders'
              : activeSection === 'gemini'
              ? 'Connect your Google Gemini API key to power Ace AI across the CRM'
              : activeSection === 'anthropic'
              ? 'Connect your Anthropic Claude API key to enable Claude models in Ace AI'
              : activeSection === 'whatsapp'
              ? 'Configure Meta WhatsApp Business Cloud API webhook & credentials for WhatsApp Inbox'
              : 'Connect & manage Gemini AI, Push Notifications, Google Drive, WhatsApp Business & Database Sync'}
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

      {/* HOME OVERVIEW: Top Live DB Status & Sync + Integration Cards Below */}
      {activeSection === 'home' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* 1. Database Status & Sync Card (Always visible at top without clicking) */}
          <div
            style={{
              background: 'var(--card, #fff)',
              border: '1px solid var(--border, #e5e7eb)',
              borderRadius: 16,
              padding: '24px 26px',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    background: 'rgba(16, 185, 129, 0.14)',
                    color: '#10b981',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Database size={22} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>Database Sync (MySQL Primary &amp; Backup)</h2>
                    {dbStatus && (
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          padding: '3px 10px',
                          borderRadius: 999,
                          background: dbStatus.activeTarget === 'secondary' ? 'rgba(239,68,68,0.14)' : 'rgba(16,185,129,0.14)',
                          color: dbStatus.activeTarget === 'secondary' ? '#dc2626' : '#059669',
                        }}
                      >
                        {dbStatus.activeTarget === 'secondary'
                          ? `Live Transactions: Secondary (${dbStatus.backupDb})`
                          : `Live Transactions: Primary (${dbStatus.primaryDb})`}
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 600,
                        padding: '3px 10px',
                        borderRadius: 999,
                        background: dbStatus?.isSyncWindowNow ? 'rgba(16,185,129,0.14)' : 'rgba(99,102,241,0.12)',
                        color: dbStatus?.isSyncWindowNow ? '#10b981' : '#6366f1',
                      }}
                    >
                      {dbStatus?.syncMode === 'immediate'
                        ? 'Immediate Dual-Write'
                        : `Nightly Sync: ${dbStatus?.syncWindow || '12:00 AM - 03:00 AM'}`}
                    </span>
                  </div>
                  <p style={{ fontSize: 13, color: 'var(--muted)', margin: '4px 0 0' }}>
                    Daytime transactions run on Primary DB; nightly batch syncs to Backup (12 AM – 3 AM) with instant auto-failover
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button type="button" className="btn-dash-action" onClick={() => setActiveSection('db-sync')}>
                  <span>Open Sync &amp; Tracking</span>
                  <ChevronRight size={14} />
                </button>
                <button type="button" className="btn-dash-primary" onClick={handleSyncDb} disabled={syncingDb}>
                  <RefreshCw size={13} className={syncingDb ? 'spin-icon' : ''} />
                  <span>{syncingDb ? 'Syncing...' : 'Sync Now'}</span>
                </button>
              </div>
            </div>

            {dbStatus ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, fontSize: 13 }}>
                <div style={{ padding: '14px 16px', borderRadius: 12, background: 'var(--card-2)', border: '1px solid var(--border)', display: 'grid', gap: 4 }}>
                  <span style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600 }}>Primary ({dbStatus.primaryDb})</span>
                  <strong style={{ fontSize: 15, color: dbStatus.primaryHealthy ? 'var(--success)' : 'var(--danger)' }}>
                    {dbStatus.primaryHealthy ? 'Healthy' : 'Failover'}
                  </strong>
                </div>
                <div style={{ padding: '14px 16px', borderRadius: 12, background: 'var(--card-2)', border: '1px solid var(--border)', display: 'grid', gap: 4 }}>
                  <span style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600 }}>Backup ({dbStatus.backupDb || 'Off'})</span>
                  <strong style={{ fontSize: 15, color: dbStatus.secondaryHealthy ? 'var(--success)' : 'var(--danger)' }}>
                    {dbStatus.secondaryHealthy ? 'Connected' : 'Offline'}
                  </strong>
                </div>
                <div style={{ padding: '14px 16px', borderRadius: 12, background: 'var(--card-2)', border: '1px solid var(--border)', display: 'grid', gap: 4 }}>
                  <span style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600 }}>Pending Nightly Queue</span>
                  <strong style={{ fontSize: 15 }}>{dbStatus.pendingBackupSyncCount ?? 0} batches ({dbStatus.pendingBackupStatementsCount ?? 0} queries)</strong>
                </div>
                <div style={{ padding: '14px 16px', borderRadius: 12, background: 'var(--card-2)', border: '1px solid var(--border)', display: 'grid', gap: 4 }}>
                  <span style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600 }}>Last Sync</span>
                  <strong style={{ fontSize: 15 }}>
                    {dbStatus.lastBackupSyncAt
                      ? new Date(dbStatus.lastBackupSyncAt).toLocaleString()
                      : 'Scheduled 12 AM'}
                  </strong>
                </div>
              </div>
            ) : (
              <p style={{ fontSize: 12.5, color: 'var(--muted)', margin: 0 }}>
                Database status will appear once connected to backend.
              </p>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 18 }}>
            {[
              {
                key: 'notifications',
                title: 'Notification Integration',
                badge: fcmStatus?.configured ? `Connected (${fcmStatus.source})` : 'Setup Needed',
                badgeOk: Boolean(fcmStatus?.configured),
                storedApi: fcmStatus?.configured
                  ? `Project: ${fcmStatus.projectId || 'FCM'}${fcmStatus.clientEmail ? ` • ${fcmStatus.clientEmail}` : ''}`
                  : null,
                desc: 'Firebase Cloud Messaging (FCM) Server Key + Web, Desktop, Android & iOS push configurations.',
                meta: `FCM • ${totalDevices} registered devices`,
                icon: Bell,
                iconBg: 'var(--accent-light)',
                iconColor: 'var(--accent)',
              },
              {
                key: 'drive',
                title: 'Google Drive Integration',
                badge: driveStatus?.configured ? `Configured (${driveStatus.source})` : 'Virtual Mode',
                badgeOk: Boolean(driveStatus?.configured),
                storedApi: driveStatus?.configured
                  ? driveStatus.appsScriptUrl
                    ? `Apps Script 5GB Bridge: ${driveStatus.appsScriptUrl.slice(0, 46)}...`
                    : `Folder: ${driveStatus.rootFolderId || 'Root'}${driveStatus.serviceAccountEmail ? ` • ${driveStatus.serviceAccountEmail}` : ''}`
                  : null,
                desc: 'Apps Script 5GB Resumable Drive Bridge or Service Account for fast video streaming uploads.',
                meta: 'Up to 5 GB Chunked Upload • Google Sheet Log',
                icon: FolderOpen,
                iconBg: 'var(--success-bg)',
                iconColor: 'var(--success-text)',
              },
              {
                key: 'gemini',
                title: 'Google Gemini AI (Ace AI)',
                badge: geminiStatus?.providers?.gemini?.configured
                  ? `Connected (${geminiStatus?.providers?.gemini?.model || 'gemini-2.5-flash'})`
                  : 'Local Fallback',
                badgeOk: Boolean(geminiStatus?.providers?.gemini?.configured),
                storedApi: geminiStatus?.providers?.gemini?.configured && geminiStatus?.providers?.gemini?.maskedKey
                  ? `API Key: ${geminiStatus.providers.gemini.maskedKey}`
                  : null,
                desc: 'Connect your Google Gemini API key (AIza...) to power Gemini models in Ace AI.',
                meta: 'Models: Gemini 2.5 Flash • Gemini 2.5 Pro',
                icon: Sparkles,
                iconBg: 'rgba(139, 92, 246, 0.14)',
                iconColor: '#8b5cf6',
              },
              {
                key: 'anthropic',
                title: 'Anthropic Claude AI (Ace AI)',
                badge: geminiStatus?.providers?.claude?.configured
                  ? `Connected (${geminiStatus?.providers?.claude?.model || 'Claude 3.5'})`
                  : 'Not Configured',
                badgeOk: Boolean(geminiStatus?.providers?.claude?.configured),
                storedApi: geminiStatus?.providers?.claude?.configured && geminiStatus?.providers?.claude?.maskedKey
                  ? `API Key: ${geminiStatus.providers.claude.maskedKey}`
                  : null,
                desc: 'Connect Anthropic Claude API key (sk-ant-...) to unlock Claude models inside Ace AI model selector.',
                meta: 'Models: Claude 3.5 Sonnet • Claude 3.5 Haiku',
                icon: KeyRound,
                iconBg: 'rgba(245, 158, 11, 0.14)',
                iconColor: '#f59e0b',
              },
              {
                key: 'whatsapp',
                title: 'WhatsApp Business Cloud API',
                badge: waConfig?.configured ? 'Configured' : 'Webhook Ready',
                badgeOk: Boolean(waConfig?.configured),
                storedApi: waConfig?.configured
                  ? `Phone ID: ${waConfig.phoneNumberId || 'Set'}${waConfig.hasAccessToken ? ' • Token Saved' : ''}`
                  : null,
                desc: 'Meta Cloud API webhook URL, verify token & Phone Number ID for WhatsApp Inbox.',
                meta: 'Meta Cloud API • Live Inbox',
                icon: MessageCircle,
                iconBg: 'rgba(16, 185, 129, 0.14)',
                iconColor: '#10b981',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveSection(item.key)}
                  style={{
                    width: '100%',
                    minHeight: 196,
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 16,
                    padding: '24px 26px',
                    borderRadius: 16,
                    border: item.badgeOk ? '1px solid rgba(16, 185, 129, 0.38)' : '1px solid var(--border)',
                    background: 'var(--card)',
                    color: 'var(--text)',
                    cursor: 'pointer',
                    boxShadow: 'var(--shadow-sm)',
                    position: 'relative',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16, width: '100%' }}>
                    <div
                      style={{
                        width: 52,
                        height: 52,
                        borderRadius: 14,
                        background: item.iconBg,
                        color: item.iconColor,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Icon size={24} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 16.5, fontWeight: 700, color: 'var(--text)' }}>{item.title}</strong>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              fontSize: 11.5,
                              fontWeight: 600,
                              padding: '3px 10px',
                              borderRadius: 999,
                              background: item.badgeOk ? 'var(--success-bg)' : 'var(--warning-bg)',
                              color: item.badgeOk ? 'var(--success-text)' : 'var(--warning-text)',
                            }}
                          >
                            {item.badgeOk && <CheckCircle2 size={13} />}
                            <span>{item.badge}</span>
                          </span>
                        </div>
                        {item.badgeOk && (
                          <span
                            title="API Configured"
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: '50%',
                              background: 'rgba(16, 185, 129, 0.14)',
                              color: '#10b981',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <CheckCircle2 size={17} />
                          </span>
                        )}
                      </div>
                      <p style={{ margin: '8px 0 0', fontSize: 13.5, lineHeight: 1.5, color: 'var(--muted)' }}>
                        {item.desc}
                      </p>

                      {item.storedApi && (
                        <div
                          style={{
                            marginTop: 12,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '6px 12px',
                            borderRadius: 8,
                            background: 'var(--card-2)',
                            border: '1px solid var(--border)',
                            fontSize: 12,
                            fontWeight: 600,
                            color: 'var(--text)',
                            maxWidth: '100%',
                          }}
                        >
                          <KeyRound size={13} color="#10b981" style={{ flexShrink: 0 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.storedApi}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingTop: 14,
                      borderTop: '1px solid var(--border)',
                      width: '100%',
                    }}
                  >
                    <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--muted)' }}>{item.meta}</span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '6px 14px',
                        borderRadius: 999,
                        background: 'var(--accent-light)',
                        color: 'var(--accent)',
                        fontWeight: 600,
                        fontSize: 13,
                      }}
                    >
                      <span>Configure</span>
                      <ChevronRight size={15} />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBPAGE 3: GOOGLE GEMINI AI */}
      {activeSection === 'gemini' && (
        <div className="card" style={{ padding: 22, maxWidth: 640 }}>
          <h3 style={{ marginTop: 0, fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <KeyRound size={17} style={{ color: 'var(--accent)' }} /> Google Gemini API Key (Ask Ace AI)
          </h3>
          <p style={{ fontSize: 13, color: 'var(--muted)' }}>
            Active key: <code>{geminiStatus?.maskedKey || 'None (Local Dispatcher Mode)'}</code> • Model: <code>{geminiStatus?.model || 'gemini-2.5-flash'}</code>
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!geminiKey.trim()) return;
              setSavingGemini(true);
              setError('');
              setMessage('');
              try {
                const res = await api.authFetch('/api/claude/key', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ apiKey: geminiKey.trim() }),
                });
                const d = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(d.error || 'Failed to save Gemini key');
                setGeminiStatus(d);
                setGeminiKey('');
                window.dispatchEvent(new CustomEvent('ace-ai:status-refresh'));
                setMessage('Google Gemini API Key saved and activated for Ace AI!');
              } catch (err) {
                setError(err.message);
              } finally {
                setSavingGemini(false);
              }
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <input
              type="password"
              required
              placeholder="Paste Google Gemini API Key (AIza...)"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              style={inputStyle}
            />
            <div>
              <button type="submit" className="btn-primary" disabled={savingGemini}>
                {savingGemini ? 'Saving...' : 'Save Gemini API Key'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUBPAGE: ANTHROPIC CLAUDE AI */}
      {activeSection === 'anthropic' && (
        <div className="card" style={{ padding: 22, maxWidth: 640 }}>
          <h3 style={{ marginTop: 0, fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <KeyRound size={17} style={{ color: '#f59e0b' }} /> Anthropic Claude API Key (Ace AI)
          </h3>
          <p style={{ fontSize: 13, color: 'var(--muted)' }}>
            Active key: <code>{geminiStatus?.providers?.claude?.maskedKey || 'Not Configured'}</code> • Default Model:{' '}
            <code>{geminiStatus?.providers?.claude?.model || 'claude-3-5-sonnet-latest'}</code>
          </p>
          <p style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 0 }}>
            Once configured, Claude models will automatically appear in the Ace AI model selector alongside Gemini.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!claudeKey.trim()) return;
              setSavingClaude(true);
              setError('');
              setMessage('');
              try {
                const res = await api.authFetch('/api/claude/anthropic-key', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ apiKey: claudeKey.trim(), model: claudeModel }),
                });
                const d = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(d.error || 'Failed to save Claude key');
                setGeminiStatus(d);
                setClaudeKey('');
                window.dispatchEvent(new CustomEvent('ace-ai:status-refresh'));
                setMessage('Anthropic Claude API Key saved! Claude models are now available in Ace AI.');
              } catch (err) {
                setError(err.message);
              } finally {
                setSavingClaude(false);
              }
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Anthropic API Key</label>
              <input
                type="password"
                required
                placeholder="Paste Anthropic API Key (sk-ant-...)"
                value={claudeKey}
                onChange={(e) => setClaudeKey(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Default Claude Model</label>
              <select value={claudeModel} onChange={(e) => setClaudeModel(e.target.value)} style={inputStyle}>
                <option value="claude-3-5-sonnet-latest">Claude 3.5 Sonnet</option>
                <option value="claude-3-5-haiku-latest">Claude 3.5 Haiku</option>
              </select>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <button type="submit" className="btn-primary" disabled={savingClaude}>
                {savingClaude ? 'Saving...' : 'Save Claude API Key'}
              </button>
              {geminiStatus?.providers?.claude?.configured && (
                <button
                  type="button"
                  className="btn-dash-action"
                  style={{ color: '#ef4444' }}
                  onClick={() => {
                    setRemoveConfirmChecked(false);
                    setRemoveConfirmModal({
                      title: 'Remove Anthropic Claude API Key?',
                      summary: 'You are about to delete the saved Anthropic Claude API key from Ace AI.',
                      impacts: [
                        'Claude 3.5 Sonnet and Claude 3.5 Haiku will immediately disappear from the Ace AI model selector.',
                        'Team members using Ace AI will fall back to Gemini or local mode until a new Claude key is added.',
                      ],
                      confirmLabel: 'Remove Claude Key',
                      onConfirm: async () => {
                        setError('');
                        setMessage('');
                        const res = await api.authFetch('/api/claude/anthropic-key', { method: 'DELETE' });
                        const d = await res.json().catch(() => ({}));
                        if (!res.ok) throw new Error(d.error || 'Failed to remove Claude key');
                        setGeminiStatus(d);
                        window.dispatchEvent(new CustomEvent('ace-ai:status-refresh'));
                        setMessage('Anthropic Claude API key removed.');
                      },
                    });
                  }}
                >
                  <Trash2 size={14} />
                  <span>Remove Key</span>
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* SUBPAGE 4: WHATSAPP BUSINESS CLOUD API */}
      {activeSection === 'whatsapp' && (
        <div className="card" style={{ padding: 22, maxWidth: 680 }}>
          <h3 style={{ marginTop: 0, fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <MessageCircle size={17} style={{ color: '#10b981' }} /> WhatsApp Business Cloud API
          </h3>
          <p style={{ fontSize: 12.5, color: 'var(--muted)' }}>
            Webhook URL for Meta Developer Console: <code>{waConfig.webhookUrl || 'https://your-api-domain/api/whatsapp/webhook'}</code>
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingWa(true);
              setError('');
              setMessage('');
              try {
                const res = await api.authFetch('/api/integrations/whatsapp-config', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ verifyToken: waVerifyToken, phoneNumberId: waPhoneId, accessToken: waAccessToken }),
                });
                const d = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(d.error || 'Failed to save WhatsApp settings');
                setMessage(d.message || 'WhatsApp settings saved!');
                loadAll();
              } catch (err) {
                setError(err.message);
              } finally {
                setSavingWa(false);
              }
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Webhook Verify Token</label>
              <input type="text" placeholder="e.g. ace_os_wa_verify_123" value={waVerifyToken} onChange={(e) => setWaVerifyToken(e.target.value)} style={inputStyle} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Phone Number ID</label>
              <input type="text" placeholder="Meta WhatsApp Phone Number ID" value={waPhoneId} onChange={(e) => setWaPhoneId(e.target.value)} style={inputStyle} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Permanent Access Token</label>
              <input type="password" placeholder={waConfig.hasAccessToken ? 'Saved (enter new token to replace)' : 'EAAG...'} value={waAccessToken} onChange={(e) => setWaAccessToken(e.target.value)} style={inputStyle} />
            </div>
            <div>
              <button type="submit" className="btn-primary" disabled={savingWa}>
                {savingWa ? 'Saving...' : 'Save WhatsApp Settings'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUBPAGE: DATABASE SYNC & FAILOVER TRACKING */}
      {activeSection === 'db-sync' && (
        <div style={{ display: 'grid', gap: 18 }}>
          {/* Active Transaction DB Banner */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              padding: '14px 18px',
              borderRadius: 12,
              background: dbStatus?.activeTarget === 'secondary' ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)',
              border: `1px solid ${dbStatus?.activeTarget === 'secondary' ? 'rgba(239,68,68,0.3)' : 'rgba(16,185,129,0.3)'}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Database size={20} color={dbStatus?.activeTarget === 'secondary' ? '#dc2626' : '#059669'} />
              <div>
                <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Currently Serving Live CRM Transactions
                </div>
                <div style={{ fontSize: 15, fontWeight: 700, color: dbStatus?.activeTarget === 'secondary' ? '#dc2626' : '#059669' }}>
                  {dbStatus
                    ? dbStatus.activeTarget === 'secondary'
                      ? `Secondary / Backup DB (${dbStatus.backupDb}) — Failover Mode Active`
                      : `Primary DB (${dbStatus.primaryDb}) — Normal Mode`
                    : 'Checking database connection...'}
                </div>
              </div>
            </div>
            <span
              style={{
                fontSize: 12,
                fontWeight: 700,
                padding: '5px 12px',
                borderRadius: 999,
                background: dbStatus?.activeTarget === 'secondary' ? '#dc2626' : '#059669',
                color: '#fff',
              }}
            >
              {dbStatus?.activeTarget === 'secondary' ? 'ACTIVE: SECONDARY' : 'ACTIVE: PRIMARY'}
            </span>
          </div>

          {/* Top KPI Ribbon */}
          <section className="dash-kpi-ribbon" style={{ marginBottom: 0 }}>
            <div className="kpi-card card-emerald">
              <div className="kpi-icon-wrap icon-emerald">
                <Database size={22} />
              </div>
              <div className="kpi-content">
                <span className="kpi-label">Primary DB ({dbStatus?.primaryDb || '—'})</span>
                <div className="kpi-number-row">
                  <span className="kpi-number" style={{ fontSize: '1.15rem' }}>
                    {dbStatus?.primaryHealthy ? 'Healthy' : 'Failover'}
                  </span>
                  <span className="kpi-sub-badge badge-active">
                    {dbStatus?.activeTarget === 'primary' ? 'Active' : 'Standby'}
                  </span>
                </div>
                <span className="kpi-footer-note">Handles all live daytime transactions</span>
              </div>
            </div>

            <div className="kpi-card card-purple">
              <div className="kpi-icon-wrap icon-purple">
                <ShieldCheck size={22} />
              </div>
              <div className="kpi-content">
                <span className="kpi-label">Backup DB ({dbStatus?.backupDb || 'Off'})</span>
                <div className="kpi-number-row">
                  <span className="kpi-number" style={{ fontSize: '1.15rem' }}>
                    {dbStatus?.secondaryHealthy ? 'Connected' : 'Offline'}
                  </span>
                  <span className="kpi-sub-badge badge-purple">
                    {dbStatus?.failoverActive ? 'Serving Live' : 'Auto-Failover Ready'}
                  </span>
                </div>
                <span className="kpi-footer-note">Takes over instantly if Primary fails</span>
              </div>
            </div>

            <div className="kpi-card card-indigo">
              <div className="kpi-icon-wrap icon-indigo">
                <Clock size={22} />
              </div>
              <div className="kpi-content">
                <span className="kpi-label">Pending Nightly Queue</span>
                <div className="kpi-number-row">
                  <span className="kpi-number">{dbStatus?.pendingBackupSyncCount ?? 0}</span>
                  <span className="kpi-sub-badge badge-active">
                    {dbStatus?.pendingBackupStatementsCount ?? 0} queries
                  </span>
                </div>
                <span className="kpi-footer-note">
                  Auto-syncs {dbStatus?.syncWindow || '12:00 AM - 03:00 AM'}
                </span>
              </div>
            </div>

            <div className="kpi-card card-rose">
              <div className="kpi-icon-wrap icon-rose">
                <RefreshCw size={22} />
              </div>
              <div className="kpi-content">
                <span className="kpi-label">Failover Recovery Queue</span>
                <div className="kpi-number-row">
                  <span className="kpi-number">{dbStatus?.pendingPrimarySyncCount ?? 0}</span>
                  <span className="kpi-sub-badge badge-active">
                    {dbStatus?.pendingPrimarySyncCount ? 'Waiting Primary' : 'Clear'}
                  </span>
                </div>
                <span className="kpi-footer-note">Backup writes awaiting Primary recovery</span>
              </div>
            </div>
          </section>

          {/* Schedule & Manual Sync Control Card */}
          <div
            style={{
              background: 'var(--card, #fff)',
              border: '1px solid var(--border, #e5e7eb)',
              borderRadius: 14,
              padding: 22,
              display: 'grid',
              gap: 16,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
                  Nightly Backup Sync Schedule &amp; Tracking
                </h2>
                <p style={{ fontSize: 12.5, color: 'var(--muted)', margin: '4px 0 0' }}>
                  All write queries execute on Primary DB during the day and queue locally. Between{' '}
                  <strong>{dbStatus?.syncWindow || '12:00 AM - 03:00 AM'}</strong>, queued transactions automatically sync to Backup DB.
                </p>
              </div>
              <button type="button" className="btn-dash-primary" onClick={handleSyncDb} disabled={syncingDb}>
                <RefreshCw size={14} className={syncingDb ? 'spin-icon' : ''} />
                <span>{syncingDb ? 'Syncing to Backup...' : 'Sync Now (Manual)'}</span>
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12, fontSize: 13 }}>
              <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--card-2)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 4 }}>Sync Window Status</div>
                <strong style={{ color: dbStatus?.isSyncWindowNow ? 'var(--success)' : 'var(--text)' }}>
                  {dbStatus?.isSyncWindowNow ? 'Active Window (Syncing Automatically)' : `Scheduled (${dbStatus?.syncWindow || '12:00 AM - 03:00 AM'})`}
                </strong>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                  <select
                    value={syncStartHour}
                    onChange={(e) => setSyncStartHour(Number(e.target.value))}
                    style={{ padding: '4px 6px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 11.5 }}
                    title="Auto-sync start hour"
                  >
                    {Array.from({ length: 24 }, (_, h) => {
                      const lbl = `${String(h % 12 === 0 ? 12 : h % 12).padStart(2, '0')}:00 ${h >= 12 ? 'PM' : 'AM'}`;
                      return <option key={h} value={h}>{lbl}</option>;
                    })}
                  </select>
                  <span style={{ fontSize: 11, color: 'var(--muted)' }}>to</span>
                  <select
                    value={syncEndHour}
                    onChange={(e) => setSyncEndHour(Number(e.target.value))}
                    style={{ padding: '4px 6px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 11.5 }}
                    title="Auto-sync end hour"
                  >
                    {Array.from({ length: 24 }, (_, h) => {
                      const lbl = `${String(h % 12 === 0 ? 12 : h % 12).padStart(2, '0')}:00 ${h >= 12 ? 'PM' : 'AM'}`;
                      return <option key={h} value={h}>{lbl}</option>;
                    })}
                  </select>
                  <button
                    type="button"
                    className="btn-dash-action"
                    disabled={savingSyncWindow}
                    onClick={handleSaveSyncWindow}
                    style={{ padding: '4px 9px', fontSize: 11.5 }}
                  >
                    {savingSyncWindow ? 'Saving...' : 'Set'}
                  </button>
                </div>
              </div>
              <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--card-2)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 4 }}>Last Successful Sync</div>
                <strong>
                  {dbStatus?.lastBackupSyncAt ? new Date(dbStatus.lastBackupSyncAt).toLocaleString() : 'Not synced yet'}
                </strong>
              </div>
              <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--card-2)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 4 }}>Last Sync Volume</div>
                <strong>
                  {dbStatus?.lastBackupSyncCount ?? 0} batches ({dbStatus?.lastBackupSyncStatements ?? 0} queries)
                </strong>
              </div>
              <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--card-2)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 4 }}>Last Sync Trigger</div>
                <strong style={{ textTransform: 'capitalize' }}>
                  {dbStatus?.lastBackupSyncMode ? dbStatus.lastBackupSyncMode.replace('-', ' ') : '—'}
                </strong>
              </div>
            </div>

            {dbStatus?.lastBackupSyncError && (
              <div style={{ padding: '10px 14px', borderRadius: 10, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.28)', color: '#dc2626', fontSize: 12.5 }}>
                <strong>Last Backup Sync Error:</strong> {dbStatus.lastBackupSyncError}
              </div>
            )}

            {dbStatus?.lastFailoverAt && (
              <div style={{ padding: '10px 14px', borderRadius: 10, background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.28)', color: '#b45309', fontSize: 12.5 }}>
                <strong>Failover History:</strong> Last failover at {new Date(dbStatus.lastFailoverAt).toLocaleString()}
                {dbStatus.lastRecoveredAt ? ` • Recovered at ${new Date(dbStatus.lastRecoveredAt).toLocaleString()}` : ''}
                {dbStatus.lastError ? ` (${dbStatus.lastError})` : ''}
              </div>
            )}
          </div>

          {/* Recent Sync Activity Log */}
          <div
            style={{
              background: 'var(--card, #fff)',
              border: '1px solid var(--border, #e5e7eb)',
              borderRadius: 14,
              padding: 22,
            }}
          >
            <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 12px' }}>Recent Sync Activity Log</h3>
            {Array.isArray(dbStatus?.recentSyncLogs) && dbStatus.recentSyncLogs.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>
                      <th style={{ padding: '8px 10px' }}>Time</th>
                      <th style={{ padding: '8px 10px' }}>Trigger</th>
                      <th style={{ padding: '8px 10px' }}>Batches</th>
                      <th style={{ padding: '8px 10px' }}>Queries</th>
                      <th style={{ padding: '8px 10px' }}>Status</th>
                      <th style={{ padding: '8px 10px' }}>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dbStatus.recentSyncLogs.map((log) => (
                      <tr key={log.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '9px 10px' }}>{new Date(log.timestamp).toLocaleString()}</td>
                        <td style={{ padding: '9px 10px', textTransform: 'capitalize' }}>
                          {String(log.mode || 'manual').replace('-', ' ')}
                        </td>
                        <td style={{ padding: '9px 10px' }}>{log.batches ?? 0}</td>
                        <td style={{ padding: '9px 10px' }}>{log.statements ?? 0}</td>
                        <td style={{ padding: '9px 10px' }}>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: 999,
                              fontSize: 11.5,
                              fontWeight: 600,
                              background:
                                log.status === 'failed'
                                  ? 'rgba(239,68,68,0.12)'
                                  : 'rgba(16,185,129,0.12)',
                              color: log.status === 'failed' ? '#dc2626' : '#10b981',
                            }}
                          >
                            {log.status === 'up_to_date' ? 'Up to Date' : log.status}
                          </span>
                        </td>
                        <td style={{ padding: '9px 10px', color: 'var(--muted)' }}>{log.error || 'Completed'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p style={{ fontSize: 13, color: 'var(--muted)', margin: 0 }}>
                No sync runs recorded yet. Transactions will auto-sync tonight between 12:00 AM and 03:00 AM, or click &ldquo;Sync Now&rdquo; above.
              </p>
            )}
          </div>
        </div>
      )}

      {/* End of Integrations Subpages */}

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
              const platInfo = platforms?.[tab.key];
              const isSaved = Boolean(platInfo?.updatedAt);
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActivePlatform(tab.key)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 6,
                    padding: '11px 13px',
                    borderRadius: 12,
                    border: active ? '1.5px solid #4338ca' : '1px solid var(--border)',
                    background: active ? 'linear-gradient(135deg, #4f46e5, #6366f1)' : 'var(--card-2)',
                    color: active ? '#ffffff' : 'var(--text)',
                    boxShadow: active ? '0 8px 18px rgba(79, 70, 229, 0.24)' : 'none',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.16s ease',
                  }}
                >
                  <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
                      <Icon size={14} />
                      <span>{tab.label}</span>
                    </div>
                    {isSaved && (
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: 999,
                          background: active ? 'rgba(255,255,255,0.22)' : '#dcfce7',
                          color: active ? '#ffffff' : '#15803d',
                        }}
                      >
                        Saved
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: 11, color: active ? 'rgba(255,255,255,0.86)' : 'var(--muted)' }}>
                    {platInfo?.registeredDevices || 0} devices · {platInfo?.enabled ? 'Active' : 'Off'}
                  </span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSavePlatform} style={{ display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 9,
                  padding: '8px 13px',
                  borderRadius: 9,
                  border: '1px solid var(--border)',
                  background: 'var(--card-2)',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  width: 'fit-content',
                }}
              >
                <input
                  type="checkbox"
                  checked={Boolean(currentPlat.enabled)}
                  onChange={(e) => updatePlatformField(activePlatform, 'enabled', e.target.checked)}
                  style={{ width: 16, height: 16, minWidth: 16, margin: 0, accentColor: '#4f46e5', cursor: 'pointer', flexShrink: 0 }}
                />
                <span>Enable {activePlatform.toUpperCase()} Platform</span>
              </label>

              {currentPlat.updatedAt && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '5px 10px',
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 600,
                    background: '#ecfdf5',
                    color: '#047857',
                    border: '1px solid #a7f3d0',
                  }}
                >
                  <CheckCircle2 size={13} />
                  <span>Saved · {new Date(currentPlat.updatedAt).toLocaleString()}</span>
                </span>
              )}
            </div>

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
                    style={{ width: 16, height: 16, minWidth: 16, margin: 0, accentColor: '#4f46e5', cursor: 'pointer', flexShrink: 0 }}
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

        {/* Right Column: FCM Server Key (synced with selected left platform) */}
        <div style={{ display: 'grid', gap: 20 }}>
          {(() => {
            const activeTabInfo = PLATFORM_TABS.find((t) => t.key === activePlatform);
            const platFcm = fcmStatus?.byPlatform?.[activePlatform];
            const isPlatConfigured = Boolean(platFcm?.configured);
            return (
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
                <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>
                  FCM Server Key · {activeTabInfo?.label || activePlatform.toUpperCase()}
                </h2>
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
                  background: isPlatConfigured ? '#dcfce7' : '#fef3c7',
                  color: isPlatConfigured ? '#15803d' : '#b45309',
                }}
              >
                {isPlatConfigured ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                <span>{isPlatConfigured ? 'Saved' : 'Not Set'}</span>
              </span>
            </div>

            <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 12 }}>
              Paste the Firebase Service Account JSON for <strong>{activeTabInfo?.label || activePlatform.toUpperCase()}</strong>. Switching tabs on the left switches this key automatically.
            </p>

            {isPlatConfigured && (
              <div
                style={{
                  marginBottom: 12,
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: '#ecfdf5',
                  border: '1px solid #a7f3d0',
                  display: 'grid',
                  gap: 4,
                  fontSize: 12,
                  color: '#065f46',
                }}
              >
                <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <CheckCircle2 size={14} />
                  <span>Saved {activeTabInfo?.label || activePlatform.toUpperCase()} Key</span>
                </div>
                {platFcm.projectId && <div>Project ID: <strong>{platFcm.projectId}</strong></div>}
                {platFcm.clientEmail && (
                  <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    Client Email: <strong>{platFcm.clientEmail}</strong>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleSaveFcm} style={{ display: 'grid', gap: 10 }}>
              <textarea
                rows={5}
                required
                placeholder={`Paste ${activeTabInfo?.label || activePlatform.toUpperCase()} Service Account JSON:\n{ "type": "service_account", "project_id": "...", "client_email": "...", "private_key": "..." }`}
                value={serviceAccountJson}
                onChange={(e) => setServiceAccountJson(e.target.value)}
                style={{ ...inputStyle, fontFamily: 'monospace', fontSize: 11.5 }}
              />

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                <button type="submit" className="btn-dash-primary" disabled={saving}>
                  <Sparkles size={13} />
                  <span>{saving ? 'Saving...' : `Save ${activePlatform.toUpperCase()} Key`}</span>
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
            );
          })()}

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

        <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={driveMode === 'apps_script' ? 'btn-dash-primary' : 'btn-dash-action'}
            onClick={() => setDriveMode('apps_script')}
          >
            Apps Script (5 GB Personal Drive)
          </button>
          <button
            type="button"
            className={driveMode === 'manual' ? 'btn-dash-primary' : 'btn-dash-action'}
            onClick={() => setDriveMode('manual')}
          >
            Service Account Fields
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
          {driveMode !== 'apps_script' && (
            <label style={fieldLabelStyle}>
              <span>Google Drive Root Folder ID *</span>
              <input
                style={inputStyle}
                value={driveRootFolderId}
                onChange={(e) => setDriveRootFolderId(e.target.value)}
                placeholder="e.g. 1rakKHO0R59VGR25IcYaim_arNk8Uj19j"
                required
              />
            </label>
          )}

          {driveMode === 'apps_script' ? (
            <label style={fieldLabelStyle}>
              <span>Google Apps Script Web App URL (/exec) *</span>
              <input
                type="url"
                required
                style={inputStyle}
                value={driveAppsScriptUrl}
                onChange={(e) => setDriveAppsScriptUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
              />
              <span style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 400 }}>
                Bypasses 50 MB limit using 8 MB resumable chunks (supports up to 5 GB+ videos &amp; logs links in Google Sheet).
              </span>
            </label>
          ) : driveMode === 'json' ? (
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

      {/* SMART MANUAL DB SYNC CONFIRMATION MODAL */}
      {showSyncConfirmModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.58)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: 16,
          }}
          onClick={() => setShowSyncConfirmModal(false)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 520,
              background: 'var(--card, #fff)',
              border: '1px solid var(--border, #e5e7eb)',
              borderRadius: 16,
              padding: 24,
              boxShadow: '0 24px 48px rgba(0,0,0,0.22)',
              display: 'grid',
              gap: 16,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  background: 'rgba(16, 185, 129, 0.14)',
                  color: '#10b981',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Database size={22} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--text)' }}>
                  Confirm Manual Database Sync
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                  Review what will happen when you run manual sync right now
                </p>
              </div>
            </div>

            <div
              style={{
                background: 'var(--card-2, #f8fafc)',
                border: '1px solid var(--border, #e5e7eb)',
                borderRadius: 12,
                padding: '14px 16px',
                display: 'grid',
                gap: 10,
                fontSize: 13,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 9 }}>
                <CheckCircle2 size={16} color="#10b981" style={{ marginTop: 2, flexShrink: 0 }} />
                <span>
                  <strong>Live Health Check:</strong> Both Primary (<code>{dbStatus?.primaryDb || 'primary'}</code>) and Backup (<code>{dbStatus?.backupDb || 'backup'}</code>) database connections will be verified.
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 9 }}>
                <CheckCircle2 size={16} color="#10b981" style={{ marginTop: 2, flexShrink: 0 }} />
                <span>
                  <strong>Immediate Primary → Backup Sync:</strong> Without waiting for the 12:00 AM – 03:00 AM nightly window,{' '}
                  <strong>{dbStatus?.pendingBackupSyncCount ?? 0} batches ({dbStatus?.pendingBackupStatementsCount ?? 0} SQL queries)</strong> will be synced to the Backup DB right now.
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 9 }}>
                <CheckCircle2 size={16} color="#10b981" style={{ marginTop: 2, flexShrink: 0 }} />
                <span>
                  <strong>Failover Recovery Check:</strong> Any pending failover writes on Backup ({dbStatus?.pendingPrimarySyncCount ?? 0}) will be replayed back to the Primary DB.
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 9 }}>
                <CheckCircle2 size={16} color="#10b981" style={{ marginTop: 2, flexShrink: 0 }} />
                <span>
                  <strong>Zero Downtime &amp; Audit Log:</strong> Live CRM transactions will continue without interruption, and a <strong>Manual</strong> trigger entry will be recorded in the Sync Activity Log.
                </span>
              </div>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 10,
                border: `1px solid ${syncConfirmChecked ? '#10b981' : 'var(--border)'}`,
                background: syncConfirmChecked ? 'rgba(16, 185, 129, 0.08)' : 'transparent',
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 600,
                color: 'var(--text)',
              }}
            >
              <input
                type="checkbox"
                checked={syncConfirmChecked}
                onChange={(e) => setSyncConfirmChecked(e.target.checked)}
                style={{ width: 16, height: 16, accentColor: '#10b981', cursor: 'pointer' }}
              />
              <span>I understand — run Manual DB Sync right now</span>
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn-dash-action"
                onClick={() => setShowSyncConfirmModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-dash-primary"
                disabled={!syncConfirmChecked || syncingDb}
                onClick={executeManualDbSync}
                style={{ opacity: syncConfirmChecked ? 1 : 0.5, cursor: syncConfirmChecked ? 'pointer' : 'not-allowed' }}
              >
                <RefreshCw size={14} />
                <span>Confirm &amp; Run Sync</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INTEGRATION KEY REMOVAL IMPACT CONFIRMATION MODAL */}
      {removeConfirmModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.58)',
            backdropFilter: 'blur(4px)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
          onClick={() => !removingIntegrationKey && setRemoveConfirmModal(null)}
        >
          <div
            className="card"
            style={{
              maxWidth: 500,
              width: '100%',
              padding: 24,
              borderRadius: 16,
              border: '1px solid rgba(239, 68, 68, 0.35)',
              boxShadow: '0 24px 54px rgba(15, 23, 42, 0.3)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  background: 'rgba(239, 68, 68, 0.12)',
                  color: '#ef4444',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 17 }}>{removeConfirmModal.title}</h3>
                <p style={{ margin: '3px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                  {removeConfirmModal.summary}
                </p>
              </div>
            </div>

            <div
              style={{
                background: 'rgba(239, 68, 68, 0.06)',
                border: '1px solid rgba(239, 68, 68, 0.22)',
                borderRadius: 10,
                padding: '12px 14px',
                marginBottom: 14,
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 700, color: '#ef4444', marginBottom: 6 }}>
                What will happen if you remove this key:
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.55, color: 'var(--text)' }}>
                {removeConfirmModal.impacts.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
                marginBottom: 16,
              }}
            >
              <input
                type="checkbox"
                checked={removeConfirmChecked}
                onChange={(e) => setRemoveConfirmChecked(e.target.checked)}
              />
              <span>I understand the impact and want to remove this saved key.</span>
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn-dash-action"
                disabled={removingIntegrationKey}
                onClick={() => setRemoveConfirmModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-dash-primary"
                disabled={!removeConfirmChecked || removingIntegrationKey}
                style={{
                  background: '#dc2626',
                  borderColor: '#dc2626',
                  opacity: removeConfirmChecked && !removingIntegrationKey ? 1 : 0.5,
                  cursor: removeConfirmChecked && !removingIntegrationKey ? 'pointer' : 'not-allowed',
                }}
                onClick={async () => {
                  setRemovingIntegrationKey(true);
                  try {
                    await removeConfirmModal.onConfirm();
                    setRemoveConfirmModal(null);
                  } catch (err) {
                    setError(err.message || 'Failed to remove integration key');
                    setRemoveConfirmModal(null);
                  } finally {
                    setRemovingIntegrationKey(false);
                  }
                }}
              >
                <Trash2 size={14} />
                <span>{removingIntegrationKey ? 'Removing...' : removeConfirmModal.confirmLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
