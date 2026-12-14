import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../AuthContext';
import { useToast } from './Toast';
import Sheet from './Sheet';
import { Mascot, CREW } from './Crew';
import { DURATIONS, durationLabel, itemsChanged, useItemsChanged, useNow } from '../utils/bazaar';
import { onReminderTap, syncReminders, WARN_MINUTES } from '../utils/reminders';

// Watches my posts while the app is open: keeps phone reminders up to date,
// and asks "add time or cancel?" when one is about to end.
export default function ExpiryWatcher() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [items, setItems] = useState([]);
  const [later, setLater] = useState([]); // "not now" answers, by post and end time
  const [asked, setAsked] = useState(null); // opened from a notification
  const [minutes, setMinutes] = useState(60);
  const [busy, setBusy] = useState(false);
  const now = useNow(5000);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const mine = (await api.get('/items/mine')).data.items || [];
      setItems(mine);
      syncReminders(mine);
    } catch {
      // try again on the next round
    }
  }, [user]);

  useEffect(() => {
    load();
    const poll = setInterval(() => { if (!document.hidden) load(); }, 60000);
    const back = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', back);
    return () => { clearInterval(poll); document.removeEventListener('visibilitychange', back); };
  }, [load]);
  useItemsChanged(load);
  useEffect(() => onReminderTap((id) => { setAsked(id); load(); navigate('/my-tasks?tab=selling'); }), [load, navigate]);

  if (!user || pathname.startsWith('/demo')) return null;

  const keyOf = (i) => `${i._id}:${i.expiresAt}`;
  const secondsLeft = (i) => Math.floor((new Date(i.expiresAt).getTime() - now) / 1000);
  const item =
    items.find((i) => i._id === asked && i.left > 0) ||
    items.find((i) => i.left > 0 && secondsLeft(i) > 0 && secondsLeft(i) <= WARN_MINUTES * 60 && !later.includes(keyOf(i)));
  if (!item) return null;

  const dismiss = () => { setLater((l) => [...l, keyOf(item)]); setAsked(null); };
  const run = async (call, message) => {
    setBusy(true);
    try {
      await call();
      toast(message);
      setAsked(null);
      await load();
      itemsChanged();
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  const s = Math.max(0, secondsLeft(item));

  return (
    <Sheet label="Your post is about to end" onClose={dismiss}>
      <div className="sheet-center">
        <Mascot size={84} mood="panic" color={CREW.orange} />
        <h2>{s > 0 ? 'time’s almost up!' : 'time’s up!'}</h2>
        <p className="muted">{item.title} · {s > 0 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left` : 'no longer showing'} · {item.left} left</p>
        <div className="choices" role="radiogroup" aria-label="How much more time">
          {DURATIONS.map((m) => (
            <button type="button" role="radio" aria-checked={minutes === m} key={m} onClick={() => setMinutes(m)}>+{durationLabel(m)}</button>
          ))}
        </div>
        <button type="button" className="btn btn-primary btn-block" disabled={busy} onClick={() => run(() => api.post(`/items/${item._id}/extend`, { minutes }), 'Time added. Never more than 1 hour at once.')}>
          Add time ⏳
        </button>
        <button type="button" className="btn btn-secondary btn-block danger-text" disabled={busy} onClick={() => run(() => api.delete(`/items/${item._id}`), 'Sale cancelled.')}>
          Cancel the sale
        </button>
        <button type="button" className="link-btn" onClick={dismiss}>Not now</button>
      </div>
    </Sheet>
  );
}
