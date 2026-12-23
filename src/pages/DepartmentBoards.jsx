import React, { useEffect, useMemo, useState } from 'react';
import { Plus, GripVertical, AlertTriangle } from 'lucide-react';
import { authFetch } from '../utils/api';
import auth from '../utils/auth';
import TaskCreate from '../components/TaskCreate';
import TaskAttachmentsBar from '../components/TaskAttachmentsBar';
import '../components/dashboard.css';
import './department-boards.css';

const COLUMNS = [
  { key: 'todo', label: 'To do', dot: '#94a3b8' },
  { key: 'in_progress', label: 'In progress', dot: '#3b82f6' },
  { key: 'in_review', label: 'In review', dot: '#f59e0b' },
  { key: 'changes_needed', label: 'Changes needed', dot: '#ec4899' },
  { key: 'done', label: 'Done', dot: '#10b981' },
];

function getDeptTone(name = '') {
  const n = String(name).toLowerCase();
  if (n.includes('ad')) return 'tone-orange';
  if (n.includes('video')) return 'tone-purple';
  if (n.includes('graphic')) return 'tone-pink';
  if (n.includes('social')) return 'tone-blue';
  if (n.includes('web') || n.includes('tech')) return 'tone-green';
  return 'tone-gray';
}

function getDeptManagerLabel(name = '') {
  const n = String(name).toLowerCase();
  if (n.includes('video')) return 'Anuj';
  if (n.includes('graphic')) return 'Shivam';
  if (n.includes('social')) return 'Deepanshi';
  if (n.includes('ad')) return 'Ad Lead';
  if (n.includes('web') || n.includes('tech')) return 'Tech Head';
  return 'Manager';
}

function getInReviewProgress(stage) {
  if (stage === 'step_2_sm_assistant') {
    return { done: 1, left: 2, label: '1/3 approved · 2 left (SM assistant)' };
  }
  if (stage === 'step_3_final_check') {
    return { done: 2, left: 1, label: '2/3 approved · 1 left (Final check)' };
  }
  if (stage === 'client_approval' || stage === 'approved') {
    return { done: 3, left: 0, label: '3/3 approved · With Client' };
  }
  return { done: 0, left: 3, label: '0/3 approved · 3 left (Manager)' };
}

function formatDue(value) {
  if (!value) return 'No due';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'No due';
  const today = new Date().toISOString().slice(0, 10);
  if (d.toISOString().slice(0, 10) === today) return 'Today';
  return d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' });
}

function getInitials(name) {
  const clean = String(name || 'U').trim();
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default function DepartmentBoards({ collapsed }) {
  const [departments, setDepartments] = useState([]);
  const [selectedDeptId, setSelectedDeptId] = useState('all');
  const [columns, setColumns] = useState({
    todo: [],
    in_progress: [],
    in_review: [],
    changes_needed: [],
    done: [],
  });
  const [approvalRoutes, setApprovalRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dragTaskId, setDragTaskId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [showCreate, setShowCreate] = useState(false);

  const currentUser = auth.getUser();
  const currentRoles = (currentUser?.roles || (currentUser?.role ? [currentUser.role] : [])).map((r) =>
    String(r).toLowerCase()
  );
  const isSuperAdminOrFounder = currentRoles.some((r) => ['superadmin', 'founder'].includes(r));
  const isAdmin = currentRoles.some((r) => ['superadmin', 'admin', 'founder', 'operations'].includes(r));
  const isDeptHead = currentRoles.some((r) => ['department_head', 'dept_manager'].includes(r));
  const loggedInName = currentUser?.full_name || currentUser?.name || currentUser?.username || 'User';
  const loggedInRole = String(currentUser?.role || 'employee').replace(/_/g, ' ').toUpperCase();

  function getDeptApprovalIds(task) {
    const deptId = task.department_id ? Number(task.department_id) : null;
    const deptName = String(task.department_name || task.assigneeId?.department || '').trim().toLowerCase();
    const route =
      approvalRoutes.find((r) => deptId && r.departmentId && Number(r.departmentId) === deptId) ||
      approvalRoutes.find((r) => deptName && r.departmentName && String(r.departmentName).trim().toLowerCase() === deptName);
    if (!route) return [];
    const s = route.stages && typeof route.stages === 'object' ? route.stages : {};
    return Array.from(
      new Set(
        [
          ...(Array.isArray(route.approverHeadIds) ? route.approverHeadIds : []),
          ...(Array.isArray(s.step_1_dept_manager) ? s.step_1_dept_manager : []),
          ...(Array.isArray(s.step_2_sm_assistant) ? s.step_2_sm_assistant : []),
          ...(Array.isArray(s.step_3_final_check) ? s.step_3_final_check : []),
          ...(Array.isArray(s.client_approval) ? s.client_approval : []),
        ]
          .map(Number)
          .filter(Boolean)
      )
    );
  }

  function hasBoardAccess(task) {
    if (isSuperAdminOrFounder) return true;
    const ids = getDeptApprovalIds(task);
    if (ids.length > 0) {
      return ids.includes(Number(currentUser?.id));
    }
    return currentRoles.includes('admin');
  }

  function canApproveCurrentStage(task) {
    if (isSuperAdminOrFounder) return true;
    const stageKey = task.approval_stage || 'step_1_dept_manager';
    const deptId = task.department_id ? Number(task.department_id) : null;
    const deptName = String(task.department_name || task.assigneeId?.department || '').trim().toLowerCase();
    const route =
      approvalRoutes.find((r) => deptId && r.departmentId && Number(r.departmentId) === deptId) ||
      approvalRoutes.find((r) => deptName && r.departmentName && String(r.departmentName).trim().toLowerCase() === deptName);
    const s = route?.stages && typeof route.stages === 'object' ? route.stages : {};
    const stageIds =
      (Array.isArray(s[stageKey]) && s[stageKey].length > 0 ? s[stageKey] : null) ||
      (stageKey === 'step_1_dept_manager' && Array.isArray(route?.approverHeadIds) ? route.approverHeadIds : []);
    if (stageIds.length > 0) {
      return stageIds.map(Number).includes(Number(currentUser?.id));
    }
    return currentRoles.includes('admin');
  }

  function canApproveTask(task) {
    return hasBoardAccess(task);
  }

  async function loadBoard(silent = false) {
    if (!silent) setLoading(true);
    try {
      const [deptRes, boardRes] = await Promise.all([
        authFetch('/api/team/departments'),
        authFetch('/api/tasks/board'),
      ]);
      if (deptRes.ok) {
        const dData = await deptRes.json();
        setDepartments(Array.isArray(dData.departments) ? dData.departments : []);
      }
      if (boardRes.ok) {
        const bData = await boardRes.json();
        setColumns(
          bData.columns || {
            todo: [],
            in_progress: [],
            in_review: [],
            changes_needed: [],
            done: [],
          }
        );
        setApprovalRoutes(Array.isArray(bData.approvalRoutes) ? bData.approvalRoutes : []);
      }
    } catch (err) {
      console.error('DepartmentBoards load error:', err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBoard();
    const timer = setInterval(() => loadBoard(true), 15000);
    return () => clearInterval(timer);
  }, []);

  const allTasks = useMemo(
    () => [
      ...(columns.todo || []),
      ...(columns.in_progress || []),
      ...(columns.in_review || []),
      ...(columns.changes_needed || []),
      ...(columns.done || []),
    ],
    [columns]
  );

  function taskMatchesDept(task, dept) {
    if (!dept) return true;
    if (task.department_id && Number(task.department_id) === Number(dept.id)) return true;
    const tDept = String(task.department_name || task.assigneeId?.department || '').trim().toLowerCase();
    return tDept && tDept === String(dept.name || '').trim().toLowerCase();
  }

  const selectedDeptObj = useMemo(
    () => departments.find((d) => String(d.id) === String(selectedDeptId)) || null,
    [departments, selectedDeptId]
  );

  const filteredColumns = useMemo(() => {
    const next = {};
    for (const col of COLUMNS) {
      const list = (columns[col.key] || []).filter((t) =>
        selectedDeptId === 'all' ? true : taskMatchesDept(t, selectedDeptObj)
      );
      // Pin escalations at the top
      next[col.key] = [...list].sort((a, b) => (b.is_escalation ? 1 : 0) - (a.is_escalation ? 1 : 0));
    }
    return next;
  }, [columns, selectedDeptId, selectedDeptObj]);

  async function moveTaskToColumn(task, targetColumn) {
    const tid = task._id || task.id;
    if (!hasBoardAccess(task)) {
      alert('Read-only access: Only users with approval access for this department can move or approve cards.');
      return;
    }
    if (targetColumn === 'done' && task.board_column === 'in_review' && task.approval_id && !canApproveCurrentStage(task)) {
      alert('You can only approve the stage assigned to you in Settings → Build Task Approval Team.');
      return;
    }
    if ((targetColumn === 'done' || targetColumn === 'changes_needed') && !canApproveTask(task)) {
      alert('Switch to Manager view to move cards to Done or Changes needed.');
      return;
    }
    setBusyId(tid);
    try {
      let res;
      if (targetColumn === 'done' && task.board_column === 'in_review' && task.approval_id) {
        res = await authFetch(`/api/approvals/${task.approval_id}/approve`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ comment: 'Approved from Department Board' }),
        });
      } else if (targetColumn === 'done') {
        res = await authFetch(`/api/tasks/${tid}/approve`, { method: 'POST' });
      } else if (targetColumn === 'changes_needed' && task.board_column === 'in_review' && task.approval_id) {
        const reason = window.prompt('Enter feedback / changes needed (required):');
        if (!reason || !reason.trim()) {
          setBusyId(null);
          return;
        }
        res = await authFetch(`/api/approvals/${task.approval_id}/reject`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ comment: reason.trim() }),
        });
      } else if (targetColumn === 'changes_needed') {
        const reason = window.prompt('Enter feedback / changes needed (optional):');
        if (reason === null) {
          setBusyId(null);
          return;
        }
        res = await authFetch(`/api/tasks/${tid}/reject`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: reason || 'Changes requested from board' }),
        });
      } else {
        res = await authFetch(`/api/tasks/${tid}/move`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetColumn, boardColumn: targetColumn }),
        });
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || err.message || 'Could not update task stage');
      }
      await loadBoard(true);
      window.dispatchEvent(new Event('ace-mywork-updated'));
      window.dispatchEvent(new Event('ace-donetoday-updated'));
    } catch (err) {
      alert(err.message || 'Failed to move task');
    } finally {
      setBusyId(null);
      setDragTaskId(null);
      setDragOverCol(null);
    }
  }

  return (
    <div className={`dept-boards-page ${collapsed ? 'collapsed-main' : ''}`}>
      <header className="db-header">
        <div>
          <h1>Department boards</h1>
          <p className="db-subtitle">
            Drag cards between stages. Only the department manager can mark work as Done.
          </p>
        </div>

        <div className="db-header-right">
          <div className="db-role-toggle" style={{ padding: '6px 12px', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)' }}>{loggedInName}</span>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 750,
                padding: '2px 7px',
                borderRadius: 6,
                background: '#111827',
                color: '#ffffff',
                letterSpacing: '0.03em',
              }}
            >
              {loggedInRole}
            </span>
          </div>
          <button type="button" className="db-btn-add" onClick={() => setShowCreate(true)}>
            <Plus size={14} />
            <span>Task</span>
          </button>
        </div>
      </header>

      {/* Department Filter Pills (5 Core Departments) */}
      <div className="dept-pills-bar">
        {[
          { label: 'Ad run', match: /ad[\s_-]*run/i },
          { label: 'Video', match: /video/i },
          { label: 'Graphics', match: /graphic/i },
          { label: 'Social media', match: /social/i },
          { label: 'Website', match: /web|it[\s_&-]*tech/i },
        ]
          .map((spec) => {
            const dept = departments.find(
              (d) => spec.match.test(String(d.name || '')) || spec.match.test(String(d.slug || ''))
            );
            return dept ? { ...dept, displayLabel: spec.label } : null;
          })
          .filter(Boolean)
          .map((dept) => {
            const count = allTasks.filter((t) => taskMatchesDept(t, dept)).length;
            const isActive = String(selectedDeptId) === String(dept.id);
            return (
              <button
                key={dept.id}
                type="button"
                className={`dept-pill-tab ${getDeptTone(dept.displayLabel)} ${isActive ? 'active' : ''}`}
                onClick={() => setSelectedDeptId((prev) => (String(prev) === String(dept.id) ? 'all' : dept.id))}
              >
                <span>{dept.displayLabel}</span>
                <span className="dept-pill-count">{count}</span>
              </button>
            );
          })}
      </div>

      {/* Rules Banner */}
      <div className="dept-rules-banner">
        <div>
          <strong>Rules:</strong> Employees can move cards through <em>To do</em>, <em>In progress</em> and <em>In review</em>. Only{' '}
          <strong>{selectedDeptObj ? getDeptManagerLabel(selectedDeptObj.name) : 'Anuj'}</strong>{' '}
          ({selectedDeptObj ? `${selectedDeptObj.name} manager` : 'Department manager'}) can move cards to <em>Done</em> or <em>Changes needed</em>.{' '}
          <span style={{ color: '#dc2626', fontWeight: 650 }}>Escalation cards always stay at the top.</span>
        </div>
        <span className="dept-rules-tip">Tip: drag a card and drop it into another column</span>
      </div>

      {/* 5-Column Kanban Board */}
      {loading ? (
        <div className="dash-loading-card" style={{ padding: '60px 20px', textAlign: 'center' }}>
          <div className="dash-spinner" style={{ margin: '0 auto 12px' }} />
          <p>Loading department boards...</p>
        </div>
      ) : (
        <div className="kanban-board-grid">
          {COLUMNS.map((col) => {
            const cards = filteredColumns[col.key] || [];
            return (
              <div
                key={col.key}
                className={`kanban-col ${dragOverCol === col.key ? 'drag-over' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverCol !== col.key) setDragOverCol(col.key);
                }}
                onDragLeave={() => {
                  if (dragOverCol === col.key) setDragOverCol(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverCol(null);
                  const dropped = allTasks.find((t) => String(t._id || t.id) === String(dragTaskId));
                  if (dropped && dropped.board_column !== col.key) {
                    moveTaskToColumn(dropped, col.key);
                  }
                }}
              >
                <div className="kanban-col-head">
                  <span className="kanban-col-title">
                    <span className="kanban-dot" style={{ background: col.dot }} />
                    <span>{col.label}</span>
                  </span>
                  <span className="kanban-col-count">{cards.length}</span>
                </div>

                <div className="kanban-cards-stack">
                  {cards.map((task) => {
                    const tid = task._id || task.id;
                    const assigneeName = task.assigneeId?.name || task.assignee_name || 'Unassigned';
                    const clientName = task.clientId?.name || task.client_name || 'Internal';
                    const canApprove = canApproveTask(task);
                    const canDragOrAct = hasBoardAccess(task);
                    const dueLabel = formatDue(task.due_date || task.dueDate);
                    const isBusy = busyId === tid;

                    const history = Array.isArray(task.history) ? task.history : [];
                    const latestReject = [...history].reverse().find((h) => h.status === 'rejected');

                    return (
                      <div
                        key={tid}
                        draggable={canDragOrAct && !isBusy}
                        onDragStart={() => {
                          if (canDragOrAct) setDragTaskId(tid);
                        }}
                        className={`kanban-card ${task.is_escalation ? 'is-escalation' : ''}`}
                        style={!canDragOrAct ? { cursor: 'default' } : undefined}
                      >
                        <div className="kanban-card-top">
                          <span>{clientName}</span>
                          {canDragOrAct ? (
                            <GripVertical size={13} style={{ opacity: 0.5 }} />
                          ) : (
                            <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)' }}>READ-ONLY</span>
                          )}
                        </div>

                        {task.is_escalation ? (
                          <span className="kanban-esc-badge">
                            <AlertTriangle size={11} />
                            <span>ESCALATION · {String(task.priority || 'P0').toUpperCase()}</span>
                          </span>
                        ) : null}

                        <h4 className="kanban-card-title">{task.title || 'Untitled Task'}</h4>

                        {col.key === 'changes_needed' && (latestReject?.reason || task.completion_remark) && (
                          <div className="kanban-feedback-box">
                            {latestReject?.reason || task.completion_remark}
                          </div>
                        )}

                        <div className="kanban-card-meta">
                          <span className="kanban-assignee">
                            <span className="kanban-avatar">{getInitials(assigneeName)}</span>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {assigneeName}
                            </span>
                          </span>
                          <span style={{ color: dueLabel === 'Today' ? 'var(--danger-text)' : undefined, fontWeight: dueLabel === 'Today' ? 600 : 400 }}>
                            {dueLabel}
                          </span>
                        </div>

                        <span className="kanban-type-chip">{task.type || task.task_type || 'Task'}</span>

                        <TaskAttachmentsBar attachments={task.attachments || task.attachments_json} compact />

                        {col.key === 'in_review' && (() => {
                          const prog = getInReviewProgress(task.approval_stage);
                          return (
                            <div
                              style={{
                                margin: '6px 0 8px',
                                padding: '7px 9px',
                                borderRadius: 8,
                                background: 'var(--bg-subtle, #f8fafc)',
                                border: '1px solid var(--border, #e5e7eb)',
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  fontSize: 11,
                                  fontWeight: 700,
                                  color: prog.done === 3 ? '#15803d' : '#b45309',
                                  marginBottom: 5,
                                }}
                              >
                                <span>{prog.label}</span>
                              </div>
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                                {[0, 1, 2].map((idx) => (
                                  <div
                                    key={idx}
                                    style={{
                                      height: 4,
                                      borderRadius: 999,
                                      background:
                                        idx < prog.done
                                          ? '#16a34a'
                                          : idx === prog.done
                                          ? '#f59e0b'
                                          : '#e2e8f0',
                                    }}
                                  />
                                ))}
                              </div>
                            </div>
                          );
                        })()}

                        {!canDragOrAct ? (
                          <span className="kanban-waiting-note">Read-only · No approval access</span>
                        ) : (
                          <>
                            {col.key === 'todo' && (
                              <button
                                type="button"
                                className="kanban-card-btn"
                                disabled={isBusy}
                                onClick={() => moveTaskToColumn(task, 'in_progress')}
                              >
                                Start →
                              </button>
                            )}

                            {col.key === 'in_progress' && (
                              <button
                                type="button"
                                className="kanban-card-btn"
                                disabled={isBusy}
                                onClick={() => moveTaskToColumn(task, 'in_review')}
                              >
                                Send for review →
                              </button>
                            )}

                            {col.key === 'in_review' && (
                              canApproveCurrentStage(task) ? (
                                <div style={{ display: 'flex', gap: 6 }}>
                                  <button
                                    type="button"
                                    className="kanban-card-btn approve"
                                    disabled={isBusy}
                                    onClick={() => moveTaskToColumn(task, 'done')}
                                  >
                                    Approve ✓
                                  </button>
                                  <button
                                    type="button"
                                    className="kanban-card-btn reject"
                                    disabled={isBusy}
                                    onClick={() => moveTaskToColumn(task, 'changes_needed')}
                                  >
                                    Changes
                                  </button>
                                </div>
                              ) : (
                                <span className="kanban-waiting-note">
                                  Waiting: {getInReviewProgress(task.approval_stage).label}
                                </span>
                              )
                            )}

                            {col.key === 'changes_needed' && (
                              <button
                                type="button"
                                className="kanban-card-btn"
                                disabled={isBusy}
                                onClick={() => moveTaskToColumn(task, 'in_progress')}
                              >
                                Restart work →
                              </button>
                            )}

                            {col.key === 'done' && (
                              <span className="kanban-approved-note">
                                {task.approved_by_name ? `Approved by ${task.approved_by_name}` : 'Approved & Done ✓'}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showCreate && (
        <TaskCreate
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            loadBoard(true);
          }}
        />
      )}
    </div>
  );
}
