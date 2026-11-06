import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../AuthContext';
import TaskCard from '../components/TaskCard';
import { useToast } from '../components/Toast';

const SPOTS = ['Library', 'Canteen', 'Hostel', 'Main gate', 'Department'];
const AMOUNTS = [20, 50, 100, 200];
const URGENCIES = [
  { key: 'low', label: 'Anytime' },
  { key: 'medium', label: 'Today' },
  { key: 'high', label: 'Urgent' },
];

export default function PostTask() {
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const [form, setForm] = useState({ title: '', description: '', location: '', budget: '', urgency: 'medium' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.post('/tasks', form);
      toast('Task posted. Helpers can see it now.');
      navigate('/my-tasks');
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  const preview = {
    ...form,
    title: form.title || 'Your task title',
    location: form.location || 'Pickup or drop spot',
    budget: Number(form.budget) || 0,
    status: 'pending',
    postedBy: { name: user.name },
  };

  return (
    <div className="wrap page">
      <div className="page-head">
        <div>
          <h1>Post a task</h1>
          <p className="sub">Tell students what you need and what it’s worth.</p>
        </div>
      </div>

      <div className="post-grid">
        <form className="panel" onSubmit={submit}>
          <label className="field">
            <span className="field-label">What do you need? <span className="count">{form.title.length}/100</span></span>
            <input value={form.title} onChange={set('title')} placeholder="Photocopy 20 pages" maxLength={100} required />
          </label>

          <label className="field">
            <span className="field-label">Details <span className="count">{form.description.length}/500</span></span>
            <textarea value={form.description} onChange={set('description')} placeholder="Anything the helper should know" maxLength={500} />
          </label>

          <div className="field">
            <label className="field-label" htmlFor="loc">Where</label>
            <input id="loc" value={form.location} onChange={set('location')} placeholder="Library, ground floor" maxLength={100} required />
            <div className="chip-row">
              {SPOTS.map((s) => (
                <button type="button" key={s} className="chip" aria-pressed={form.location === s} onClick={() => setForm({ ...form, location: s })}>
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="budget">Budget</label>
            <div className="money">
              <b>₹</b>
              <input id="budget" type="number" inputMode="numeric" min={1} max={10000} value={form.budget} onChange={set('budget')} required />
            </div>
            <div className="chip-row">
              {AMOUNTS.map((a) => (
                <button type="button" key={a} className="chip" aria-pressed={Number(form.budget) === a} onClick={() => setForm({ ...form, budget: String(a) })}>
                  ₹{a}
                </button>
              ))}
            </div>
          </div>

          <fieldset className="field">
            <legend className="field-label">How soon?</legend>
            <div className="segmented">
              {URGENCIES.map((u) => (
                <label key={u.key} className="seg">
                  <input type="radio" name="urgency" value={u.key} checked={form.urgency === u.key} onChange={set('urgency')} />
                  <span>{u.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Posting…' : 'Post task'}</button>
        </form>

        <aside className="preview">
          <p className="preview-title">This is how helpers will see it</p>
          <TaskCard task={preview} />
        </aside>
      </div>
    </div>
  );
}
