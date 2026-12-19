import { useEffect, useMemo, useState, useCallback } from 'react';
import { useLive } from '../utils/bazaar';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import Icon from '../components/Icon';
import TaskCard from '../components/TaskCard';
import { AlertsPrompt } from '../components/GigAlerts';
import UpiSheet, { needsUpi } from '../components/UpiSheet';
import PremiumSheet from '../components/PremiumSheet';
import ReportBox from '../components/ReportBox';
import { useToast } from '../components/Toast';
import { Mascot, CREW } from '../components/Crew';
import { useAuth } from '../AuthContext';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'high', label: '🔥 Urgent' },
  { key: 'medium', label: '⚡ Today' },
  { key: 'low', label: '🕒 Anytime' },
];

export default function Dashboard() {
  const toast = useToast();
  const { user, refresh } = useAuth();
  useEffect(() => { refresh(); }, [refresh]);
  const [tasks, setTasks] = useState([]);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('new');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async (query = '', quiet = false) => {
    try {
      const { data } = await api.get('/tasks', { params: { q: query } });
      setTasks(data.tasks);
    } catch (err) {
      if (!quiet) toast(errMsg(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);
  const live = useCallback(() => load(q, true), [load, q]);
  useLive(live, 5000);

  useEffect(() => {
    const t = setTimeout(() => load(q), 250);
    return () => clearTimeout(t);
  }, [q, load]);

  const [needPremium, setNeedPremium] = useState(null);
  const [needUpi, setNeedUpi] = useState(null);

  const accept = async (id) => {
    setBusyId(id);
    try {
      await api.patch(`/tasks/${id}/accept`);
      setTasks((prev) => prev.filter((t) => t._id !== id));
      toast('Gig accepted. Find it under Activity.');
    } catch (err) {
      if (needsUpi(err)) setNeedUpi(id);
      else if (err.response?.data?.code === 'premium') setNeedPremium(id);
      else { toast(errMsg(err), 'error'); load(q); }
    } finally {
      setBusyId(null);
    }
  };

  const visible = useMemo(() => {
    const list = filter === 'all' ? tasks : tasks.filter((t) => t.urgency === filter);
    return [...list].sort((a, b) => (sort === 'pay' ? b.budget - a.budget : 0));
  }, [tasks, filter, sort]);

  // The newest urgent task gets the big card while no filter or search is on.
  const featured = filter === 'all' && !q ? visible.find((t) => t.urgency === 'high') : undefined;
  const rest = featured ? visible.filter((t) => t !== featured) : visible;

  return (
    <div className="wrap page">
      <div className="page-head greet">
        <div>
          <p className="hello">heyy {user.name.split(' ')[0]} 👋</p>
          <h1>Who needs a hand?</h1>
          <p className="sub">
            {loading ? 'Looking for gigs…' : `${tasks.length} waiting for a helper`}
          </p>
        </div>
        <Link to="/profile" className="greet-me" aria-label={`Your profile, ₹${user.earnings || 0} earned`}>
          <Mascot size={56} />
          <span className="money-pill">₹{user.earnings || 0}</span>
        </Link>
      </div>

      {featured && (
        <section className="featured" aria-label="Most urgent gig">
          <div className="featured-copy">
            <span className="flag">🚨 urgent</span>
            <h2>{featured.title}</h2>
            <p>{featured.location}</p>
            {featured.description && <p className="featured-desc">{featured.description}</p>}
            {featured.postedBy?.name && <p className="featured-desc">by {featured.postedBy.name}</p>}
          </div>
          <Mascot size={88} mood="panic" color={CREW.orange} className="featured-face" />
          <div className="featured-actions">
            <strong>₹{featured.budget}</strong>
            <button className="btn btn-yellow btn-sm" disabled={busyId === featured._id} onClick={() => accept(featured._id)}>
              {busyId === featured._id ? 'Grabbing…' : 'I’ll do it'}
            </button>
            <ReportBox taskId={featured._id} onDone={() => load(q)} />
          </div>
        </section>
      )}

      <AlertsPrompt />
      <Link className="panel np-link" to="/nearby"><b>Helpers near you</b><span className="muted">See who is online around you, or go online to take deliveries</span></Link>
      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={18} />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by gig or place"
            aria-label="Search gigs"
          />
        </div>
        {FILTERS.map((f) => (
          <button key={f.key} className="chip" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
            {f.label}
          </button>
        ))}
        <span className="spacer" />
        <label>
          <span className="sr-only">Sort gigs</span>
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="new">Newest first</option>
            <option value="pay">Highest pay</option>
          </select>
        </label>
      </div>

      {loading ? (
        <div className="chit-grid">
          {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" />)}
        </div>
      ) : visible.length === 0 ? (
        <div className="empty">
          <h3>{tasks.length === 0 ? 'No open gigs yet' : 'Nothing matches those filters'}</h3>
          <p>
            {tasks.length === 0
              ? 'New gigs from other students show up here. Post one of your own to get things moving.'
              : 'Try a different urgency or clear the search.'}
          </p>
          {tasks.length === 0 ? (
            <Link to="/post-task" className="btn btn-primary">Post a gig</Link>
          ) : (
            <button className="btn btn-secondary" onClick={() => { setQ(''); setFilter('all'); }}>Clear filters</button>
          )}
        </div>
      ) : (
        <div className="chit-grid">
          {rest.map((t) => (
            <TaskCard key={t._id} task={t}>
              <button className="btn btn-primary btn-sm" disabled={busyId === t._id} onClick={() => accept(t._id)}>
                {busyId === t._id ? 'Grabbing…' : 'Grab it →'}
              </button>
              <ReportBox taskId={t._id} onDone={() => load(q)} />
            </TaskCard>
          ))}
        </div>
      )}
      {needUpi && <UpiSheet onClose={() => setNeedUpi(null)} onSaved={async () => { const id = needUpi; setNeedUpi(null); toast('UPI ID saved.'); await accept(id); }} />}
      {needPremium && (
        <PremiumSheet
          onClose={() => setNeedPremium(null)}
          onBought={async () => { const id = needPremium; setNeedPremium(null); toast('Premium is on.'); await accept(id); }}
        />
      )}
    </div>
  );
}
