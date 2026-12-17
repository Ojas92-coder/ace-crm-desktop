import { useEffect, useRef } from 'react';
import api from '../utils/api';
import auth from '../utils/auth';

export default function NotificationPoller() {
  const seenIdsRef = useRef(new Set());
  const initializedRef = useRef(false);

  useEffect(() => {
    const user = auth.getUser();
    if (!user) return;

    // Register desktop device identifier for tracking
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

    async function poll() {
      try {
        const res = await api.authFetch('/api/notifications?unreadOnly=true');
        if (!res.ok) return;
        const data = await res.json();
        const list = Array.isArray(data.notifications) ? data.notifications : [];

        if (!initializedRef.current) {
          list.forEach((n) => seenIdsRef.current.add(n.id));
          initializedRef.current = true;
          return;
        }

        for (const n of list) {
          if (!seenIdsRef.current.has(n.id)) {
            seenIdsRef.current.add(n.id);
            if (window.aceDesktop?.notify) {
              window.aceDesktop.notify(n.title, n.body);
            } else if ('Notification' in window && Notification.permission === 'granted') {
              new Notification(n.title, { body: n.body });
            }
          }
        }
      } catch {}
    }

    poll();
    const timer = setInterval(poll, 8000);
    return () => clearInterval(timer);
  }, []);

  return null;
}
