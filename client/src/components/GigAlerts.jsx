import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../AuthContext';
import { useToast } from './Toast';
import { getPosition } from '../utils/geo';
import { useLive } from '../utils/bazaar';
import { alertsOn, notify, turnOnAlerts, turnOffAlerts, canAlert } from '../utils/alerts';

// Watches for gigs other people post and tells this person right away
export default function GigAlerts() {
  const { user } = useAuth();
  const toast = useToast();
  const seen = useRef(null);
  useEffect(() => {
    if (!user) { seen.current = null; return undefined; }
    let stop = false;
    const tick = async () => {
      if (stop) return;
      if (!alertsOn()) { seen.current = null; return; }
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

// A green dot and how many helpers are online near you. Nothing else is shown here; tapping it opens the full page.
function OnlineNow() {
  const [n, setN] = useState(null);
  const pos = useRef(null);
  const at = useRef(0);
  const load = useCallback(async () => {
    try {
      if (!pos.current || Date.now() - at.current > 60000) { pos.current = await getPosition({ maxAge: 60000 }); at.current = Date.now(); }
      setN((await api.get('/peers/nearby', { params: pos.current })).data.total);
    } catch { /* location off or offline: show nothing */ }
  }, []);
  useEffect(() => { load(); }, [load]);
  useLive(load, 10000);
  if (n === null) return null;
  return <Link to="/nearby" className="online-now" aria-label={`${n} helpers online near you`}><i className={n ? 'on' : ''} />{n} online</Link>;
}

// Always-visible switch on the home page: gig alerts on or off
export function AlertsPrompt() {
  const [on, setOn] = useState(alertsOn());
  const [denied, setDenied] = useState(false);
  const toast = useToast();
  const flip = async () => {
    setDenied(false);
    if (on) { turnOffAlerts(); setOn(false); toast('Alerts are off'); return; }
    if (!canAlert) { setDenied(true); return; }
    if (await turnOnAlerts()) { setOn(true); toast('Alerts are on'); } else setDenied(true);
  };
  return (
    <div className="card alerts-prompt">
      <span>🔔 New gig alerts<small className="alerts-state">{on ? 'On. You get a ping when someone posts a gig.' : 'Off'}</small></span>
      <OnlineNow />
      <button type="button" role="switch" aria-checked={on} aria-label="New gig alerts" className={`switch${on ? ' on' : ''}`} onClick={flip}><i /></button>
      {denied && <small role="alert">Notifications are blocked. Allow them in your browser or phone settings, then try again.</small>}
    </div>
  );
}
