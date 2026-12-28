import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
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
  if (type === 'content_calendar') return '/ace/content-calendar';
  if (type === 'suggestion') return '/ace/suggestions';
  if (type === 'department_board') return '/ace/department-boards';
  if (type === 'approval_pending') return '/approvals';
  if (type === 'escalation' || type === 'escalation_sla_breach') return '/ace/escalations';
  if (type === 'task_assigned' || type === 'task_changes_needed' || type === 'task_approved') return '/ace/my-work';
  return '/';
}

export default function NotificationPoller() {
  const navigate = useNavigate();
  const seenIdsRef = useRef(new Set());
  const initializedRef = useRef(false);

  async function markReadAndNavigate(n) {
    const route = resolveRoute(n);
    if (n?.id && !n?.is_read) {
      try {
        await api.authFetch(`/api/notifications/${n.id}/read`, { method: 'PATCH' });
      } catch {}
    }
    if (route) navigate(route);
  }

  useEffect(() => {
    const user = auth.getUser();
    if (!user) return undefined;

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
          api.authFetch(`/api/notifications/${payload.id}/read`, { method: 'PATCH' }).catch(() => {});
        }
        if (payload?.route) {
          navigate(payload.route);
        }
      });
    }

    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }

    async function poll() {
      try {
        const res = await api.authFetch('/api/notifications?limit=25');
        if (!res.ok) return;
        const data = await res.json();
        const list = Array.isArray(data.notifications) ? data.notifications : [];

        const unread = list.filter((n) => !n.is_read);
        if (!initializedRef.current) {
          unread.forEach((n) => seenIdsRef.current.add(n.id));
          initializedRef.current = true;
          return;
        }

        let hasNew = false;
        for (const n of unread) {
          if (!seenIdsRef.current.has(n.id)) {
            seenIdsRef.current.add(n.id);
            hasNew = true;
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

        if (hasNew) {
          window.dispatchEvent(new Event('ace-chat-unread-updated'));
          window.dispatchEvent(new Event('ace-mywork-updated'));
          window.dispatchEvent(new Event('ace-donetoday-updated'));
          window.dispatchEvent(new Event('ace-notifications-updated'));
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

  return null;
}
