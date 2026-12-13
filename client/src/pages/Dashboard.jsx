import { useEffect, useMemo, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import Icon from '../components/Icon';
import TaskCard from '../components/TaskCard';
import ReportBox from '../components/ReportBox';
import { useToast } from '../components/Toast';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'high', label: 'Urgent' },
  { key: 'medium', label: 'Today' },
  { key: 'low', label: 'Anytime' },
];

export default function Dashboard() {
  const toast = useToast();
  const [tasks, setTasks] = useState([]);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('new');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async (query = '') => {
    try {
      const { data } = await api.get('/tasks', { params: { q: query } });
      setTasks(data.tasks);
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const t = setTimeout(() => load(q), 250);
    return () => clearTimeout(t);
  }, [q, load]);

  const accept = async (id) => {
    setBusyId(id);
    try {
      await api.patch(`/tasks/${id}/accept`);
      setTasks((prev) => prev.filter((t) => t._id !== id));
      toast('Task accepted. Find it under My tasks.');
    } catch (err) {
      toast(errMsg(err), 'error');
      load(q);
    } finally {
      setBusyId(null);
    }
  };

  const visible = useMemo(() => {
    const list = filter === 'all' ? tasks : tasks.filter((t) => t.urgency === filter);
    return [...list].sort((a, b) => (sort === 'pay' ? b.budget - a.budget : 0));
  }, [tasks, filter, sort]);

  return (
    <div className="wrap page">
      <div className="page-head">
        <div>
          <h1>Open tasks</h1>
          <p className="sub">
            {loading ? 'Looking for tasks…' : `${tasks.length} waiting for a helper`}
          </p>
        </div>
      </div>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={18} />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by task or place"
            aria-label="Search tasks"
          />
        </div>
        {FILTERS.map((f) => (
          <button key={f.key} className="chip" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
            {f.label}
          </button>
        ))}
        <span className="spacer" />
        <label>
          <span className="sr-only">Sort tasks</span>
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
          <h3>{tasks.length === 0 ? 'No open tasks yet' : 'Nothing matches those filters'}</h3>
          <p>
            {tasks.length === 0
              ? 'New tasks from other students show up here. Post one of your own to get things moving.'
              : 'Try a different urgency or clear the search.'}
          </p>
          {tasks.length === 0 ? (
            <Link to="/post-task" className="btn btn-primary">Post a task</Link>
          ) : (
            <button className="btn btn-secondary" onClick={() => { setQ(''); setFilter('all'); }}>Clear filters</button>
          )}
        </div>
      ) : (
        <div className="chit-grid">
          {visible.map((t) => (
            <TaskCard key={t._id} task={t}>
              <button className="btn btn-primary btn-sm" disabled={busyId === t._id} onClick={() => accept(t._id)}>
                {busyId === t._id ? 'Accepting…' : 'Accept task'}
              </button>
              <ReportBox taskId={t._id} onDone={() => load(q)} />
            </TaskCard>
          ))}
        </div>
      )}
    </div>
  );
}
