import React, { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2, RefreshCw, Users, Building2, Layers, ArrowLeft } from 'lucide-react';
import api from '../utils/api';
import '../components/dashboard.css';

const CORE_DEPARTMENTS = [
  { key: 'ad_run', label: 'Meta Ads', match: /meta[\s_-]*ad|ad[\s_-]*run|paid[\s_-]*media|\bads\b/i, bg: '#fff7ed', color: '#c2410c', border: '#fed7aa' },
  { key: 'video', label: 'Video', match: /video/i, bg: '#f5f3ff', color: '#6d28d9', border: '#ddd6fe' },
  { key: 'graphics', label: 'Graphics', match: /graphic/i, bg: '#fdf2f8', color: '#be185d', border: '#fbcfe8' },
  { key: 'social_media', label: 'Social media', match: /social/i, bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  { key: 'website', label: 'IT Department', match: /\bit\b|it[\s_&-]*tech|web/i, bg: '#ecfdf5', color: '#15803d', border: '#bbf7d0' },
];

function mapCoreDepartments(rawList = []) {
  return CORE_DEPARTMENTS.map((spec) => {
    const found = rawList.find(
      (d) => spec.match.test(String(d.name || '')) || spec.match.test(String(d.slug || ''))
    );
    return found ? { ...found, displayName: found.name || spec.label, tone: spec } : null;
  }).filter(Boolean);
}

const APPROVAL_STAGES = [
  {
    key: 'step_1_dept_manager',
    stepLabel: 'STEP 1',
    title: 'Manager',
    desc: 'First review for department quality',
    bg: 'rgba(234, 88, 12, 0.08)',
    border: 'rgba(234, 88, 12, 0.28)',
    accent: '#c2410c',
  },
  {
    key: 'step_2_sm_assistant',
    stepLabel: 'STEP 2',
    title: 'Level 2 Check',
    desc: 'Second-level quality & deliverable check',
    bg: 'rgba(37, 99, 235, 0.08)',
    border: 'rgba(37, 99, 235, 0.28)',
    accent: '#1d4ed8',
  },
  {
    key: 'step_3_final_check',
    stepLabel: 'STEP 3',
    title: 'Final check',
    desc: 'Final check & send to client',
    bg: 'rgba(124, 58, 237, 0.08)',
    border: 'rgba(124, 58, 237, 0.28)',
    accent: '#6d28d9',
  },
  {
    key: 'client_approval',
    stepLabel: 'STEP 4',
    title: 'Client',
    desc: 'Client portal & sign-off owner',
    bg: 'rgba(22, 163, 74, 0.08)',
    border: 'rgba(22, 163, 74, 0.28)',
    accent: '#15803d',
  },
];

const EMPTY_STAGES = {
  step_1_dept_manager: [],
  step_2_sm_assistant: [],
  step_3_final_check: [],
  client_approval: [],
};

export default function BuildApprovalTeamPage({ collapsed, onBack }) {
  const [departments, setDepartments] = useState([]);
  const [members, setMembers] = useState([]);
  const [routeMap, setRouteMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function load(silent = false) {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await api.authFetch('/api/integrations/approval-team');
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || d.message || 'Failed to load approval team settings');
      }
      const data = await res.json();
      const rawDepts = Array.isArray(data.departments) ? data.departments : [];
      setDepartments(mapCoreDepartments(rawDepts));
      const rawMembers = Array.isArray(data.departmentHeads) ? data.departmentHeads : [];
      setMembers(rawMembers.filter((m) => String(m?.role || '').toLowerCase() !== 'client'));
      const map = {};
      (data.routes || []).forEach((r) => {
        const key = r.departmentId || r.departmentName;
        if (!key) return;
        const s = r.stages && typeof r.stages === 'object' ? r.stages : {};
        map[key] = {
          step_1_dept_manager: Array.isArray(s.step_1_dept_manager)
            ? s.step_1_dept_manager.map(Number)
            : Array.isArray(r.approverHeadIds)
            ? r.approverHeadIds.map(Number)
            : [],
          step_2_sm_assistant: Array.isArray(s.step_2_sm_assistant) ? s.step_2_sm_assistant.map(Number) : [],
          step_3_final_check: Array.isArray(s.step_3_final_check) ? s.step_3_final_check.map(Number) : [],
          client_approval: Array.isArray(s.client_approval) ? s.client_approval.map(Number) : [],
        };
      });
      setRouteMap((prev) => (silent && Object.keys(prev).length > 0 ? { ...map, ...prev } : map));
    } catch (err) {
      if (!silent) setError(err.message || 'Could not load approval team');
    } finally {
      if (!silent) setLoading(false);
    }
  }

  async function handleManualRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    setMessage('');
    try {
      await Promise.all([
        load(true),
        new Promise((resolve) => setTimeout(resolve, 400)),
      ]);
      setMessage('Refreshed latest departments & team members.');
      setTimeout(() => setMessage((cur) => (cur === 'Refreshed latest departments & team members.' ? '' : cur)), 2500);
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    load(false);
    const onFocus = () => load(true);
    window.addEventListener('focus', onFocus);
    const timer = setInterval(() => load(true), 15000);
    return () => {
      window.removeEventListener('focus', onFocus);
      clearInterval(timer);
    };
  }, []);

  function addStageApprover(deptId, stageKey, userId) {
    const uid = Number(userId);
    if (!uid) return;
    setRouteMap((prev) => {
      const currDept = prev[deptId] || { ...EMPTY_STAGES };
      const currList = currDept[stageKey] || [];
      if (currList.includes(uid)) return prev;
      return {
        ...prev,
        [deptId]: {
          ...currDept,
          [stageKey]: [...currList, uid],
        },
      };
    });
  }

  function removeStageApprover(deptId, stageKey, userId) {
    const uid = Number(userId);
    setRouteMap((prev) => {
      const currDept = prev[deptId] || { ...EMPTY_STAGES };
      return {
        ...prev,
        [deptId]: {
          ...currDept,
          [stageKey]: (currDept[stageKey] || []).filter((id) => id !== uid),
        },
      };
    });
  }

  async function handleSave() {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const routes = departments.map((dept) => {
        const stages = routeMap[dept.id] || { ...EMPTY_STAGES };
        return {
          departmentId: dept.id,
          departmentName: dept.name,
          stages,
          approverHeadIds: stages.step_1_dept_manager || [],
        };
      });
      const res = await api.authFetch('/api/integrations/approval-team', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to save approval team');
      setMessage('4-Stage Task Approval Team saved & synced with Creative Approvals and Department Boards.');
      window.dispatchEvent(new Event('ace-approval-team-updated'));
    } catch (err) {
      setError(err.message || 'Failed to save approval team');
    } finally {
      setSaving(false);
    }
  }

  const configuredCount = departments.filter((d) => {
    const s = routeMap[d.id];
    if (!s) return false;
    return Object.values(s).some((arr) => Array.isArray(arr) && arr.length > 0);
  }).length;

  return (
    <div className={`dashboard-container ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px 48px' }}>
      <header className="page-header-v2">
        <div className="page-header-left">
          <div className="page-title-row">
            {onBack && (
              <button
                type="button"
                className="btn-dash-action"
                onClick={onBack}
                style={{ padding: '6px 10px', marginRight: 6 }}
                title="Back to Settings"
              >
                <ArrowLeft size={15} />
                <span>Back</span>
              </button>
            )}
            <h1>Build Task Approval Team</h1>
            <span className="page-count-badge">SUPER ADMIN</span>
          </div>
          <p className="page-subtitle">
            Configure the 4-stage approval pipeline (Manager → Level 2 Check → Final check → Client) for each department. Changes sync directly with Creative Approvals.
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-dash-action"
            onClick={handleManualRefresh}
            disabled={refreshing || loading}
            style={{ opacity: refreshing ? 0.85 : 1 }}
          >
            <RefreshCw size={14} className={refreshing || loading ? 'spin-icon' : ''} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          <button type="button" className="btn-dash-primary" onClick={handleSave} disabled={saving || loading}>
            <CheckCircle2 size={15} />
            <span>{saving ? 'Saving...' : 'Save 4-Stage Team'}</span>
          </button>
        </div>
      </header>

      <section className="dash-kpi-ribbon" style={{ marginBottom: 22 }}>
        <div className="kpi-card card-indigo">
          <div className="kpi-icon-wrap icon-indigo">
            <Building2 size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Departments</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{departments.length}</span>
              <span className="kpi-sub-badge badge-active">Active Units</span>
            </div>
            <span className="kpi-footer-note">Departments with 4-stage pipelines</span>
          </div>
        </div>

        <div className="kpi-card card-emerald">
          <div className="kpi-icon-wrap icon-emerald">
            <ShieldCheck size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Configured Pipelines</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{configuredCount}</span>
              <span className="kpi-sub-badge badge-emerald">Synced Live</span>
            </div>
            <span className="kpi-footer-note">Synced with Creative Approvals</span>
          </div>
        </div>

        <div className="kpi-card card-purple">
          <div className="kpi-icon-wrap icon-purple">
            <Layers size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Approval Stages</span>
            <div className="kpi-number-row">
              <span className="kpi-number">4</span>
              <span className="kpi-sub-badge badge-purple">Multi-Gate</span>
            </div>
            <span className="kpi-footer-note">Manager · Level 2 Check · Final · Client</span>
          </div>
        </div>

        <div className="kpi-card card-amber">
          <div className="kpi-icon-wrap icon-amber">
            <Users size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Team Members</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{members.length}</span>
              <span className="kpi-sub-badge badge-warning">Eligible</span>
            </div>
            <span className="kpi-footer-note">Available for stage assignment</span>
          </div>
        </div>
      </section>

      {error && (
        <div style={{ marginBottom: 16, padding: '10px 14px', borderRadius: 10, background: 'var(--danger-bg)', color: 'var(--danger-text)', fontSize: 13 }}>
          {error}
        </div>
      )}
      {message && (
        <div style={{ marginBottom: 16, padding: '10px 14px', borderRadius: 10, background: 'var(--success-bg)', color: 'var(--success-text)', fontSize: 13 }}>
          {message}
        </div>
      )}

      {loading ? (
        <div className="dash-loading-card" style={{ padding: '48px 20px', textAlign: 'center' }}>
          <div className="dash-spinner" style={{ margin: '0 auto 12px' }} />
          <p>Loading departments and team members...</p>
        </div>
      ) : departments.length === 0 ? (
        <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, padding: 24 }}>
          <p style={{ fontSize: 13, color: 'var(--muted)', margin: 0 }}>
            No departments found yet. Create departments in Employee & clients first.
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 16 }}>
          {departments.map((dept) => {
            const deptStages = routeMap[dept.id] || EMPTY_STAGES;
            return (
              <div
                key={dept.id}
                style={{
                  background: 'var(--card)',
                  border: '1px solid var(--border)',
                  borderRadius: 16,
                  padding: '18px 20px',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        padding: '5px 12px',
                        borderRadius: 9,
                        background: dept.tone?.bg || '#f3f4f6',
                        color: dept.tone?.color || '#111827',
                        border: `1.5px solid ${dept.tone?.border || '#e5e7eb'}`,
                        fontSize: 13.5,
                        fontWeight: 700,
                      }}
                    >
                      {dept.displayName || dept.name}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                      Assign who reviews at each stage when {dept.displayName || dept.name} submits deliverables
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: 12,
                  }}
                >
                  {APPROVAL_STAGES.map((stage) => {
                    const selectedIds = deptStages[stage.key] || [];
                    const selectedUsers = selectedIds
                      .map((id) => members.find((m) => Number(m.id) === Number(id)))
                      .filter(Boolean);
                    const availableUsers = members.filter((m) => !selectedIds.includes(Number(m.id)));

                    return (
                      <div
                        key={stage.key}
                        style={{
                          background: stage.bg,
                          border: `1px solid ${stage.border}`,
                          borderRadius: 12,
                          padding: 12,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div>
                          <div style={{ fontSize: 10.5, fontWeight: 750, color: stage.accent, letterSpacing: '0.05em' }}>
                            {stage.stepLabel}
                          </div>
                          <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)' }}>
                            {stage.title}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{stage.desc}</div>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, minHeight: 28 }}>
                          {selectedUsers.length === 0 ? (
                            <span style={{ fontSize: 11.5, color: 'var(--muted)', fontStyle: 'italic' }}>
                              Default / Admin
                            </span>
                          ) : (
                            selectedUsers.map((u) => (
                              <span
                                key={u.id}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 5,
                                  padding: '3px 8px',
                                  borderRadius: 999,
                                  background: 'var(--card)',
                                  border: `1px solid ${stage.border}`,
                                  fontSize: 11.5,
                                  fontWeight: 600,
                                  color: 'var(--text)',
                                }}
                              >
                                <span>{u.name}</span>
                                <button
                                  type="button"
                                  onClick={() => removeStageApprover(dept.id, stage.key, u.id)}
                                  style={{
                                    border: 'none',
                                    background: 'transparent',
                                    color: '#dc2626',
                                    cursor: 'pointer',
                                    padding: 0,
                                    fontSize: 13,
                                    lineHeight: 1,
                                    fontWeight: 700,
                                  }}
                                  title="Remove"
                                >
                                  ×
                                </button>
                              </span>
                            ))
                          )}
                        </div>

                        {(() => {
                          const deptNameLower = String(dept.displayName || dept.name || '').trim().toLowerCase();
                          const roleRank = (r) => {
                            const rl = String(r || '').toLowerCase();
                            if (rl === 'department_head' || rl === 'dept_manager') return 0;
                            if (rl === 'superadmin' || rl === 'founder') return 1;
                            if (rl === 'admin' || rl === 'operations') return 2;
                            return 3;
                          };
                          const roleText = (r) => {
                            const rl = String(r || '').toLowerCase();
                            if (rl === 'department_head' || rl === 'dept_manager') return 'Dept Head';
                            if (rl === 'superadmin' || rl === 'founder') return 'Super Admin';
                            if (rl === 'admin') return 'Admin';
                            if (rl === 'user' || rl === 'employee') return 'Employee';
                            return rl || 'Team';
                          };
                          const formatOption = (u) =>
                            `${u.name} — ${u.department || 'No Dept'} (${roleText(u.role)})`;

                          const sortMembers = (arr) =>
                            [...arr].sort(
                              (a, b) =>
                                roleRank(a.role) - roleRank(b.role) ||
                                String(a.name || '').localeCompare(String(b.name || ''))
                            );

                          const isPrimaryForStage = (u) => {
                            const uDept = String(u.department || '').trim().toLowerCase();
                            const uRole = String(u.role || '').toLowerCase();
                            if (stage.key === 'step_1_dept_manager') {
                              return uDept === deptNameLower;
                            }
                            if (stage.key === 'step_2_sm_assistant') {
                              return uDept.includes('social');
                            }
                            return ['superadmin', 'founder', 'admin', 'department_head', 'dept_manager', 'operations'].includes(uRole);
                          };

                          const primaryUsers = sortMembers(availableUsers.filter(isPrimaryForStage));
                          const otherUsers = sortMembers(availableUsers.filter((u) => !isPrimaryForStage(u)));
                          const primaryGroupLabel =
                            stage.key === 'step_1_dept_manager'
                              ? `${dept.displayName || dept.name} Team`
                              : stage.key === 'step_2_sm_assistant'
                              ? 'Social Media Team'
                              : 'Leadership & Heads';

                          return (
                            <select
                              value=""
                              onChange={(e) => {
                                if (e.target.value) {
                                  addStageApprover(dept.id, stage.key, e.target.value);
                                }
                              }}
                              style={{
                                width: '100%',
                                padding: '6px 9px',
                                borderRadius: 8,
                                border: '1px solid var(--border)',
                                background: 'var(--card)',
                                color: 'var(--text)',
                                fontSize: 12,
                                cursor: 'pointer',
                              }}
                            >
                              <option value="">+ Add {stage.title} approver...</option>
                              {primaryUsers.length > 0 && (
                                <optgroup label={primaryGroupLabel}>
                                  {primaryUsers.map((u) => (
                                    <option key={u.id} value={u.id}>
                                      {formatOption(u)}
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                              {otherUsers.length > 0 && (
                                <optgroup label="Other Departments">
                                  {otherUsers.map((u) => (
                                    <option key={u.id} value={u.id}>
                                      {formatOption(u)}
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                            </select>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
