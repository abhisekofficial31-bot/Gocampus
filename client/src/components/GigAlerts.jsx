import { useEffect, useRef, useState } from 'react';
import api from '../api';
import { useAuth } from '../AuthContext';
import { useToast } from './Toast';
import { alertsOn, notify } from '../utils/alerts';

// Watches for gigs other people post and tells this person right away
export default function GigAlerts() {
  const { user } = useAuth();
  const toast = useToast();
  const seen = useRef(null);
  useEffect(() => {
    if (!user) { seen.current = null; return undefined; }
    let stop = false;
    const tick = async () => {
      if (stop || !alertsOn()) return;
      try {
        const { data } = await api.get('/tasks');
        const ids = new Set(data.tasks.map((t) => t._id));
        if (seen.current) {
          const fresh = data.tasks.filter((t) => !seen.current.has(t._id));
          if (fresh.length) {
            const t = fresh[0];
            const title = fresh.length > 1 ? `${fresh.length} new gigs near you` : `New gig: ${t.title}`;
            const body = fresh.length > 1 ? 'Open GoCampus to see them.' : `₹${t.budget} · ${t.location}`;
            toast(title);
            notify(title, body);
          }
        }
        seen.current = ids;
      } catch { /* try again next time */ }
    };
    tick();
    const id = setInterval(tick, 8000);
    return () => { stop = true; clearInterval(id); };
  }, [user, toast]);
  return null;
}

// Button on the home page to switch alerts on
export function AlertsPrompt() {
  const [on, setOn] = useState(alertsOn());
  const [denied, setDenied] = useState(false);
  const toast = useToast();
  if (on) return null;
  return (
    <div className="card alerts-prompt">
      <span>🔔 Get an alert when a new gig is posted</span>
      <button className="btn btn-primary btn-sm" onClick={async () => {
        const { turnOnAlerts, canAlert } = await import('../utils/alerts');
        if (!canAlert) { setDenied(true); return; }
        const ok = await turnOnAlerts();
        if (ok) { setOn(true); toast('Alerts are on'); } else setDenied(true);
      }}>Turn on</button>
      {denied && <small role="alert">Notifications are blocked. Allow them in your browser or phone settings, then try again.</small>}
    </div>
  );
}
