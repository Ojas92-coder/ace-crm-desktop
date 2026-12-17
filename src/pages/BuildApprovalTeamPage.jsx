import React, { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2, RefreshCw, Users, Building2 } from 'lucide-react';
import api from '../utils/api';
import '../components/dashboard.css';

export default function BuildApprovalTeamPage({ collapsed }) {
  const [departments, setDepartments] = useState([]);
  const [heads, setHeads] = useState([]);
  const [routeMap, setRouteMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await api.authFetch('/api/integrations/approval-team');
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || d.message || 'Failed to load approval team settings');
      }
      const data = await res.json();
      setDepartments(Array.isArray(data.departments) ? data.departments : []);
      setHeads(Array.isArray(data.departmentHeads) ? data.departmentHeads : []);
      const map = {};
      (data.routes || []).forEach((r) => {
        const key = r.departmentId || r.departmentName;
        if (key) map[key] = Array.isArray(r.approverHeadIds) ? r.approverHeadIds.map(Number) : [];
      });
      setRouteMap(map);
    } catch (err) {
      setError(err.message || 'Could not load approval team');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function toggleApprover(deptId, headId) {
    setRouteMap((prev) => {
      const curr = prev[deptId] || [];
      const exists = curr.includes(headId);
      return {
        ...prev,
        [deptId]: exists ? curr.filter((id) => id !== headId) : [...curr, headId],
      };
    });
  }

  async function handleSave() {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const routes = departments.map((dept) => ({
        departmentId: dept.id,
        departmentName: dept.name,
        approverHeadIds: routeMap[dept.id] || [],
      }));
      const res = await api.authFetch('/api/integrations/approval-team', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to save approval team');
      setMessage('Task Approval Team routing saved.');
    } catch (err) {
      setError(err.message || 'Failed to save approval team');
    } finally {
      setSaving(false);
    }
  }

  const configuredCount = departments.filter((d) => (routeMap[d.id] || []).length > 0).length;

  return (
    <div className={`dashboard-container ${collapsed ? 'collapsed-main' : ''}`} style={{ padding: '24px 28px 48px' }}>
      <header className="page-header-v2">
        <div className="page-header-left">
          <div className="page-title-row">
            <h1>Build Task Approval Team</h1>
            <span className="page-count-badge">SUPER ADMIN</span>
          </div>
          <p className="page-subtitle">
            Configure which Department Head(s) receive completed tasks from each department for approval checkup
          </p>
        </div>

        <div className="page-header-actions">
          <button type="button" className="btn-dash-action" onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin-icon' : ''} />
            <span>Refresh</span>
          </button>
          <button type="button" className="btn-dash-primary" onClick={handleSave} disabled={saving || loading}>
            <CheckCircle2 size={15} />
            <span>{saving ? 'Saving...' : 'Save Approval Team'}</span>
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
            <span className="kpi-footer-note">Total departments in workspace</span>
          </div>
        </div>

        <div className="kpi-card card-emerald">
          <div className="kpi-icon-wrap icon-emerald">
            <ShieldCheck size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Configured Routes</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{configuredCount}</span>
              <span className="kpi-sub-badge badge-emerald">Custom Rules</span>
            </div>
            <span className="kpi-footer-note">Departments with assigned approvers</span>
          </div>
        </div>

        <div className="kpi-card card-purple">
          <div className="kpi-icon-wrap icon-purple">
            <Users size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Available Approvers</span>
            <div className="kpi-number-row">
              <span className="kpi-number">{heads.length}</span>
              <span className="kpi-sub-badge badge-purple">Heads & Admins</span>
            </div>
            <span className="kpi-footer-note">Department heads eligible to approve</span>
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

      <div
        style={{
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: 16,
          padding: 22,
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        {loading ? (
          <div className="dash-loading-card" style={{ padding: '48px 20px', textAlign: 'center' }}>
            <div className="dash-spinner" style={{ margin: '0 auto 12px' }} />
            <p>Loading departments and department heads...</p>
          </div>
        ) : departments.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--muted)', margin: 0 }}>
            No departments found yet. Create departments in Employee & clients first.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {departments.map((dept) => {
              const selectedIds = routeMap[dept.id] || [];
              return (
                <div
                  key={dept.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 16,
                    flexWrap: 'wrap',
                    padding: '14px 16px',
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    background: 'var(--card-2)',
                  }}
                >
                  <div style={{ minWidth: 200 }}>
                    <strong style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)', display: 'block' }}>
                      {dept.name}
                    </strong>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                      {selectedIds.length
                        ? `${selectedIds.length} approver${selectedIds.length > 1 ? 's' : ''} assigned`
                        : 'Default: Department reporting head, Admin, Super Admin & Task creator'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flex: 1, justifyContent: 'flex-end' }}>
                    {heads.length === 0 ? (
                      <span style={{ fontSize: 12, color: 'var(--muted)' }}>No Department Heads created yet</span>
                    ) : (
                      heads.map((head) => {
                        const checked = selectedIds.includes(head.id);
                        return (
                          <button
                            key={head.id}
                            type="button"
                            onClick={() => toggleApprover(dept.id, head.id)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              padding: '7px 12px',
                              borderRadius: 999,
                              fontSize: 12.5,
                              fontWeight: 500,
                              cursor: 'pointer',
                              border: checked ? '1px solid var(--accent)' : '1px solid var(--border)',
                              background: checked ? 'var(--accent-light)' : 'var(--panel)',
                              color: checked ? 'var(--accent)' : 'var(--text-dim)',
                            }}
                          >
                            <span>{checked ? '✓' : '+'}</span>
                            <span>{head.name}</span>
                            {head.department && (
                              <span style={{ fontSize: 11, opacity: 0.75 }}>({head.department})</span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
