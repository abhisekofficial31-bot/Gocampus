import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../AuthContext';
import TaskCard from '../components/TaskCard';
import { useToast } from '../components/Toast';
import { Mascot, moodFor } from '../components/Crew';

const SPOTS = ['Library', 'Canteen', 'Hostel', 'Main gate', 'Department'];
const URGENCIES = [
  { key: 'high', label: 'Urgent' },
  { key: 'medium', label: 'Today' },
  { key: 'low', label: 'Anytime' },
];

export default function PostTask() {
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const [form, setForm] = useState({ title: '', description: '', location: '', budget: '', urgency: 'medium' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const bump = (step) => setForm({ ...form, budget: String(Math.min(10000, Math.max(1, (Number(form.budget) || 0) + step))) });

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
          <h1>Drop your task here ✍️</h1>
          <p className="sub">Say what you need and what it’s worth.</p>
        </div>
        <Mascot size={62} mood="wow" className="head-face" />
      </div>

      <div className="post-grid">
        <form className="slip-form" onSubmit={submit}>
          <div className="slip">
          <p className="slip-head"><b>TASK SLIP</b><span>campus crew</span></p>
          <label className="field">
            <span className="field-label">I need <span className="count">{form.title.length}/100</span></span>
            <input value={form.title} onChange={set('title')} placeholder="Veg thali" maxLength={100} required />
          </label>

          <label className="field">
            <span className="field-label">Psst… <span className="count">{form.description.length}/500</span></span>
            <textarea value={form.description} onChange={set('description')} placeholder="Anything the helper should know" maxLength={500} />
          </label>

          <div className="field">
            <label className="field-label" htmlFor="loc">From → to</label>
            <input id="loc" value={form.location} onChange={set('location')} placeholder="Canteen → Hostel 7" maxLength={100} required />
            <div className="chip-row">
              {SPOTS.map((s) => (
                <button type="button" key={s} className="chip" aria-pressed={form.location === s} onClick={() => setForm({ ...form, location: s })}>
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="field pay">
            <label className="field-label" htmlFor="budget">I’ll pay</label>
            <div className="stepper">
              <button type="button" onClick={() => bump(-10)} aria-label="₹10 less">−</button>
              <div className="money">
                <b>₹</b>
                <input id="budget" type="number" inputMode="numeric" min={1} max={10000} value={form.budget} onChange={set('budget')} placeholder="50" required />
              </div>
              <button type="button" onClick={() => bump(10)} aria-label="₹10 more">+</button>
            </div>
          </div>

          <fieldset className="field">
            <legend className="field-label">How soon?</legend>
            <div className="segmented moods">
              {URGENCIES.map((u) => (
                <label key={u.key} className="seg">
                  <input type="radio" name="urgency" value={u.key} checked={form.urgency === u.key} onChange={set('urgency')} />
                  <span><Mascot size={38} {...moodFor({ urgency: u.key })} />{u.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Sending…' : 'Send it to the crew 🚀'}</button>
        </form>

        <aside className="preview">
          <p className="preview-title">This is how helpers will see it</p>
          <TaskCard task={preview} />
        </aside>
      </div>
    </div>
  );
}
