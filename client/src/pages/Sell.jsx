import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import UpiSheet, { needsUpi } from '../components/UpiSheet';
import { useToast } from '../components/Toast';
import { useAuth } from '../AuthContext';
import { Mascot } from '../components/Crew';
import { CATEGORIES, DURATIONS, durationLabel, itemsChanged, shrinkPhoto } from '../utils/bazaar';
import { askToRemind, canRemind, WARN_MINUTES } from '../utils/reminders';

// Hostel and room are remembered on this phone only, to save typing next time.
const PLACE = 'gocampus-place';
const remembered = () => {
  try { return JSON.parse(localStorage.getItem(PLACE)) || {}; } catch { return {}; }
};

export default function Sell() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const [kind, setKind] = useState(params.get('kind') === 'wanted' ? 'wanted' : 'sale');
  const [groups, setGroups] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [form, setForm] = useState(() => ({
    title: '', description: '', price: '', qty: '1', category: 'snacks', hostel: '', room: '', timing: '',
    ...remembered(), group: params.get('group') || '', minutes: 60,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const wanted = kind === 'wanted';

  useEffect(() => {
    api.get('/groups').then((r) => setGroups(r.data.groups)).catch(() => {});
  }, []);

  const addPhotos = async (e) => {
    const files = [...e.target.files].slice(0, 3 - photos.length);
    e.target.value = '';
    for (const file of files) {
      try {
        const data = await shrinkPhoto(file);
        setPhotos((p) => (p.length < 3 ? [...p, data] : p));
      } catch (err) {
        toast(err.message, 'error');
      }
    }
  };

  const [askUpi, setAskUpi] = useState(false);
  const submit = async (e) => {
    e?.preventDefault();
    setError('');
    setBusy(true);
    try {
      await askToRemind();
      await api.post('/items', { ...form, kind, photos: wanted ? [] : photos, price: Number(form.price), qty: Number(form.qty) });
      try { localStorage.setItem(PLACE, JSON.stringify({ hostel: form.hostel, room: form.room, timing: form.timing })); } catch { /* storage is optional */ }
      itemsChanged();
      toast(wanted ? 'Your request is up.' : 'Your item is up.');
      navigate(form.group ? `/groups/${form.group}` : '/my-tasks?tab=selling');
    } catch (err) {
      if (needsUpi(err)) setAskUpi(true);
      else setError(errMsg(err));
      setBusy(false);
    }
  };

  const field = (k, label, props = {}) => (
    <div className="field">
      <label className="field-label" htmlFor={`sell-${k}`}>{label}</label>
      <input id={`sell-${k}`} value={form[k]} onChange={set(k)} {...props} />
    </div>
  );

  return (
    <div className="wrap page narrow">
      <div className="page-head">
        <div>
          <h1>{wanted ? 'Ask for something 🙋' : 'Sell something 🛍️'}</h1>
          <p className="sub">Stays up for at most 1 hour. You can add more time.</p>
        </div>
      </div>
      <div className="tabs" role="tablist" aria-label="Sell or ask">
        <button type="button" role="tab" aria-selected={!wanted} onClick={() => setKind('sale')}>I’m selling</button>
        <button type="button" role="tab" aria-selected={wanted} onClick={() => setKind('wanted')}>I’m looking for</button>
      </div>

      <form className="slip-form" onSubmit={submit}>
        <div className="slip">
          {!wanted && (
            <div className="field">
              <span className="field-label">Photos (up to 3)</span>
              <div className="uploads">
                {photos.map((p, i) => (
                  <div className="upload" key={p.slice(-24) + i}>
                    <img src={p} alt={`Photo ${i + 1}`} />
                    <button type="button" onClick={() => setPhotos(photos.filter((_, j) => j !== i))} aria-label={`Remove photo ${i + 1}`}>✕</button>
                  </div>
                ))}
                {photos.length < 3 && (
                  <label className="upload add">
                    <input type="file" accept="image/*" multiple onChange={addPhotos} />
                    <span>📷<br />add photo</span>
                  </label>
                )}
              </div>
            </div>
          )}
          {field('title', wanted ? 'What do you need?' : 'What are you selling?', { placeholder: wanted ? 'Phone charger' : 'Masala chips', maxLength: 60, required: true, minLength: 2 })}
          <div className="two">
            {field('price', wanted ? 'You’ll pay (₹)' : 'Price (₹)', { type: 'number', inputMode: 'numeric', min: 1, max: 100000, placeholder: '20', required: true })}
            {!wanted && field('qty', 'How many?', { type: 'number', inputMode: 'numeric', min: 1, max: 99, required: true })}
          </div>
          <div className="field">
            <span className="field-label">Category</span>
            <div className="choices wrap-choices" role="radiogroup" aria-label="Category">
              {CATEGORIES.map((c) => (
                <button type="button" role="radio" aria-checked={form.category === c.key} key={c.key} onClick={() => setForm({ ...form, category: c.key })}>{c.icon} {c.label}</button>
              ))}
            </div>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="sell-desc">Details</label>
            <textarea id="sell-desc" value={form.description} onChange={set('description')} maxLength={500} placeholder="Sealed pack, 50 g, expiry date…" />
          </div>
          <div className="two">
            {field('hostel', form.group ? 'Hostel / block (optional)' : 'Hostel / block', { placeholder: 'Hostel 7', maxLength: 40, required: !form.group })}
            {field('room', 'Room no. (optional)', { placeholder: '214', maxLength: 20 })}
          </div>
          {field('timing', 'When are you there?', { placeholder: 'Evening, after 6 pm', maxLength: 80 })}
          {!user?.phone && <p className="muted small">You have no phone number on your account, so buyers cannot call you.</p>}

          <fieldset className="field">
            <legend className="field-label">Who can see it?</legend>
            <div className="audience">
              {[{ _id: '', name: 'Whole campus', hint: 'everyone in the Bazaar', icon: '🌍' }, ...groups.map((g) => ({ _id: g._id, name: `${g.name} only`, hint: `${g.members.length} member${g.members.length > 1 ? 's' : ''}`, icon: '🏠' }))].map((a) => (
                <label key={a._id || 'campus'}>
                  <input type="radio" name="audience" checked={form.group === a._id} onChange={() => setForm({ ...form, group: a._id })} />
                  <span><i aria-hidden="true">{a.icon}</i><b>{a.name}</b><small>{a.hint}</small></span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="field">
            <span className="field-label">Keep it up for (max 1 hour)</span>
            <div className="choices" role="radiogroup" aria-label="How long">
              {DURATIONS.map((m) => (
                <button type="button" role="radio" aria-checked={form.minutes === m} key={m} onClick={() => setForm({ ...form, minutes: m })}>{durationLabel(m)}</button>
              ))}
            </div>
          </div>
          <p className="remind-note">
            <Mascot size={34} />
            {canRemind ? `We’ll remind you ${WARN_MINUTES} minutes before it ends.` : `Keep this page open and we’ll ask you ${WARN_MINUTES} minutes before it ends.`}
          </p>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Putting it up…' : 'Put it up 🚀'}</button>
      </form>
      {askUpi && <UpiSheet onClose={() => setAskUpi(false)} onSaved={async () => { setAskUpi(false); toast('UPI ID saved.'); await submit(); }} />}
    </div>
  );
}
