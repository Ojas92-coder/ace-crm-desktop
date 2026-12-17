import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, X } from 'lucide-react';
import api from '../utils/api';
import auth from '../utils/auth';

function resolveRoute(n) {
  let data = n?.data || n?.data_json;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      data = {};
    }
  }
  if (data?.route) return data.route;
  const type = String(n?.type || '').toLowerCase();
  if (type === 'chat_message' || type === 'chat_mention') return '/messages';
  if (type === 'department_board') return '/ace/department-boards';
  if (type === 'task_assigned' || type === 'escalation') return '/ace/my-work';
  return '/';
}

function formatAgo(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function NotificationPoller() {
  const navigate = useNavigate();
  const seenIdsRef = useRef(new Set());
  const initializedRef = useRef(false);

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);

  async function markReadAndNavigate(n) {
    const route = resolveRoute(n);
    setOpen(false);
    if (n?.id && !n?.is_read) {
      try {
        await api.authFetch(`/api/notifications/${n.id}/read`, { method: 'PUT' });
        setNotifications((prev) =>
          prev.map((item) => (item.id === n.id ? { ...item, is_read: 1 } : item))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {}
    }
    if (route) navigate(route);
  }

  async function markAllRead() {
    try {
      await api.authFetch('/api/notifications/read-all', { method: 'PUT' });
      setNotifications((prev) => prev.map((item) => ({ ...item, is_read: 1 })));
      setUnreadCount(0);
    } catch {}
  }

  useEffect(() => {
    const user = auth.getUser();
    if (!user) return;

    if (window.aceDesktop?.deviceFingerprint) {
      api
        .authFetch('/api/notifications/device-token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: `desktop-${window.aceDesktop.deviceFingerprint}`,
            platform: 'desktop',
            deviceLabel: window.aceDesktop.deviceLabel,
          }),
        })
        .catch(() => {});
    }

    let unsubscribeClick = null;
    if (window.aceDesktop?.onNotificationClick) {
      unsubscribeClick = window.aceDesktop.onNotificationClick((payload) => {
        if (payload?.id) {
          api.authFetch(`/api/notifications/${payload.id}/read`, { method: 'PUT' }).catch(() => {});
        }
        if (payload?.route) {
          navigate(payload.route);
        }
      });
    }

    async function poll() {
      try {
        const res = await api.authFetch('/api/notifications?limit=25');
        if (!res.ok) return;
        const data = await res.json();
        const list = Array.isArray(data.notifications) ? data.notifications : [];
        setNotifications(list);
        setUnreadCount(Number(data.unreadCount || 0));

        const unread = list.filter((n) => !n.is_read);
        if (!initializedRef.current) {
          unread.forEach((n) => seenIdsRef.current.add(n.id));
          initializedRef.current = true;
          return;
        }

        for (const n of unread) {
          if (!seenIdsRef.current.has(n.id)) {
            seenIdsRef.current.add(n.id);
            const route = resolveRoute(n);
            if (window.aceDesktop?.notify) {
              window.aceDesktop.notify(n.title, n.body, route, n.id);
            } else if ('Notification' in window && Notification.permission === 'granted') {
              const browserNotif = new Notification(n.title, { body: n.body });
              browserNotif.onclick = () => {
                window.focus();
                markReadAndNavigate(n);
              };
            }
          }
        }
      } catch {}
    }

    poll();
    const timer = setInterval(poll, 8000);
    return () => {
      clearInterval(timer);
      if (unsubscribeClick) unsubscribeClick();
    };
  }, [navigate]);

  return (
    <>
      {/* Floating Notification Bell next to Ace AI */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Notifications"
        style={{
          position: 'fixed',
          right: 138,
          bottom: 20,
          zIndex: 950,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '8px 12px',
          borderRadius: 999,
          border: '1px solid var(--border)',
          background: 'var(--panel)',
          color: 'var(--text)',
          boxShadow: 'var(--shadow-md)',
          cursor: 'pointer',
          fontSize: 13,
          fontWeight: 500,
        }}
      >
        <Bell size={15} color={unreadCount > 0 ? 'var(--accent)' : 'var(--muted)'} />
        {unreadCount > 0 && (
          <span
            style={{
              minWidth: 18,
              height: 18,
              padding: '0 5px',
              borderRadius: 999,
              background: '#ef4444',
              color: '#ffffff',
              fontSize: 11,
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Notification Inbox Popover */}
      {open && (
        <div
          style={{
            position: 'fixed',
            right: 24,
            bottom: 72,
            width: 'min(380px, 92vw)',
            maxHeight: 460,
            zIndex: 960,
            background: 'var(--panel)',
            border: '1px solid var(--border)',
            borderRadius: 16,
            boxShadow: 'var(--shadow-lg)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 16px',
              borderBottom: '1px solid var(--border)',
              background: 'var(--card-2)',
            }}
          >
            <strong style={{ fontSize: 14, color: 'var(--text)' }}>
              Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
            </strong>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--accent)',
                    fontSize: 12,
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  <CheckCheck size={13} />
                  <span>Mark all read</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--muted)', cursor: 'pointer', padding: 2 }}
              >
                <X size={15} />
              </button>
            </div>
          </div>

          <div style={{ overflowY: 'auto', maxHeight: 390 }}>
            {notifications.length === 0 ? (
              <div style={{ padding: '36px 16px', textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>
                No notifications yet.
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => markReadAndNavigate(n)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '11px 16px',
                    border: 'none',
                    borderBottom: '1px solid var(--border-subtle)',
                    background: n.is_read ? 'transparent' : 'var(--accent-light)',
                    color: 'var(--text)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 3,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                    <strong style={{ fontSize: 13, fontWeight: n.is_read ? 500 : 600 }}>{n.title}</strong>
                    <span style={{ fontSize: 11, color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                      {formatAgo(n.created_at)}
                    </span>
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.35 }}>{n.body}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </>
  );
}
