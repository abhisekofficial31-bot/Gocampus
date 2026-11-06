import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import demoApi from '../demoApi';
import { errMsg } from '../api';
import { useDemo } from '../DemoContext';
import TaskCard from '../components/TaskCard';
import Icon from '../components/Icon';
import { useToast } from '../components/Toast';

// Map a demo job onto the existing chit card.
const asTask = (j) => ({
  ...j,
  title: j.item,
  location: `${j.pickup} → ${j.dropoff}`,
  budget: j.amount,
  postedBy: { name: j.ownerName },
  acceptedBy: j.partnerName ? { name: j.partnerName } : null,
});

export function DemoBadge() {
  return <span className="demo-badge">Demo mode</span>;
}

// Gate: every demo page needs a guest session
export function DemoGate({ children }) {
  const { guest, startDemo } = useDemo();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (guest) return children;

  const start = async () => {
    setBusy(true); setError('');
    try { await startDemo(); } catch (e) { setError(errMsg(e)); setBusy(false); }
  };
  return (
    <div className="wrap page">
      <div className="empty">
        <DemoBadge />
        <h3>Try GoCampus without signing up</h3>
        <p>You get a temporary guest name. Demo jobs are only visible to other guests, and real tasks stay private.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary" onClick={start} disabled={busy}>{busy ? 'Starting…' : 'Continue as guest'}</button>
      </div>
    </div>
  );
}

function Head({ title, sub, children }) {
  const { guest } = useDemo();
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        <p className="sub">{sub}</p>
      </div>
      <div className="demo-who"><span>You are <strong>{guest?.name}</strong></span>{children}</div>
    </div>
  );
}

function Skeletons() {
  return (
    <div className="chit-grid">
      <div className="skeleton" />
      <div className="skeleton" />
    </div>
  );
}

// ---------- Available demo jobs ----------
export function DemoAvailable() {
  const { available, loaded, refresh } = useDemo();
  const toast = useToast();
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState(null);

  const accept = async (id) => {
    setBusyId(id);
    try {
      await demoApi.patch(`/demo/jobs/${id}/accept`);
      toast('Job accepted. Ask the customer for the OTP at drop-off.');
      await refresh();
      navigate('/demo/accepted');
    } catch (e) {
      toast(errMsg(e), 'error');
      refresh();
    } finally { setBusyId(null); }
  };

  return (
    <div className="wrap page">
      <Head title="Demo jobs" sub="Jobs posted by other guests. Open this in a second browser to play both sides." />
      {!loaded ? <Skeletons /> : available.length === 0 ? (
        <div className="empty">
          <h3>No demo jobs right now</h3>
          <p>Post one here, then open the demo in another browser or device and accept it as a second guest.</p>
          <Link to="/demo/post" className="btn btn-primary">Post a demo job</Link>
        </div>
      ) : (
        <div className="chit-grid">
          {available.map((j) => (
            <TaskCard key={j._id} task={asTask(j)}>
              <button className="btn btn-primary btn-sm" disabled={busyId === j._id} onClick={() => accept(j._id)}>
                {busyId === j._id ? 'Accepting…' : 'Accept job'}
              </button>
            </TaskCard>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- Post a demo job ----------
const URGENCIES = [
  { key: 'low', label: 'Anytime' },
  { key: 'medium', label: 'Today' },
  { key: 'high', label: 'Urgent' },
];

export function DemoPost() {
  const { guest, refresh } = useDemo();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ item: '', pickup: '', dropoff: '', description: '', amount: '', urgency: 'medium' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      await demoApi.post('/demo/jobs', form);
      toast('Demo job posted. Other guests can see it now.');
      await refresh();
      navigate('/demo/posted');
    } catch (err) { setError(errMsg(err)); setBusy(false); }
  };

  const preview = {
    ...form,
    title: form.item || 'Your item',
    location: `${form.pickup || 'Pickup'} → ${form.dropoff || 'Drop'}`,
    budget: Number(form.amount) || 0,
    status: 'pending',
    postedBy: { name: guest?.name },
  };

  return (
    <div className="wrap page">
      <Head title="Post a demo job" sub="It is saved on the server as Pending. No OTP exists until someone accepts it." />
      <div className="post-grid">
        <form className="panel" onSubmit={submit}>
          <label className="field">
            <span className="field-label">Item <span className="count">{form.item.length}/100</span></span>
            <input value={form.item} onChange={set('item')} placeholder="Notebook, A4 ruled" maxLength={100} required />
          </label>
          <label className="field">
            <span className="field-label">Pickup location</span>
            <input value={form.pickup} onChange={set('pickup')} placeholder="Stationery shop" maxLength={100} required />
          </label>
          <label className="field">
            <span className="field-label">Drop location</span>
            <input value={form.dropoff} onChange={set('dropoff')} placeholder="Block A, room 204" maxLength={100} required />
          </label>
          <label className="field">
            <span className="field-label">Description <span className="count">{form.description.length}/500</span></span>
            <textarea value={form.description} onChange={set('description')} placeholder="Anything the partner should know" maxLength={500} />
          </label>
          <label className="field">
            <span className="field-label">Amount (₹)</span>
            <input type="number" inputMode="numeric" min="1" max="10000" value={form.amount} onChange={set('amount')} placeholder="30" required />
          </label>
          <div className="field">
            <span className="field-label">Urgency</span>
            <div className="chip-row">
              {URGENCIES.map((u) => (
                <button type="button" key={u.key} className="chip" aria-pressed={form.urgency === u.key} onClick={() => setForm({ ...form, urgency: u.key })}>
                  {u.label}
                </button>
              ))}
            </div>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Posting…' : 'Post demo job'}</button>
        </form>
        <aside className="preview" aria-label="Preview">
          <TaskCard task={preview} />
        </aside>
      </div>
    </div>
  );
}

// ---------- OTP box (owner only) ----------
function OtpBox({ job, onNew }) {
  const [busy, setBusy] = useState(false);
  const mins = job.otpExpiresAt ? Math.max(0, Math.ceil((new Date(job.otpExpiresAt) - Date.now()) / 60000)) : 0;

  if (!job.otp) {
    return (
      <div className="otp-box expired" role="status">
        <p><strong>This OTP is no longer valid.</strong> It expired or too many wrong tries were made.</p>
        <button className="btn btn-yellow btn-sm" disabled={busy} onClick={async () => { setBusy(true); await onNew(job._id); setBusy(false); }}>
          Get a new OTP
        </button>
      </div>
    );
  }
  return (
    <div className="otp-box">
      <span className="otp-label">Your delivery OTP</span>
      <div className="otp-digits" aria-label={`OTP ${job.otp.split('').join(' ')}`}>
        {job.otp.split('').map((d, i) => <span key={i}>{d}</span>)}
      </div>
      <p>Share this OTP with your delivery partner after receiving your order.</p>
      <small>Valid for about {mins} more min</small>
    </div>
  );
}

// ---------- OTP entry (assigned partner only) ----------
function OtpEntry({ job }) {
  const { refresh, celebrate } = useDemo();
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const { data } = await demoApi.post(`/demo/jobs/${job._id}/verify-otp`, { otp });
      if (data.completed) celebrate('partner', data.job); // success shown ONLY when the server says completed
      setOtp('');
    } catch (err) {
      setError(errMsg(err)); // wrong OTP: stays Accepted, no success animation
    } finally {
      setBusy(false);
      refresh();
    }
  };

  return (
    <form className="otp-entry" onSubmit={submit}>
      <label htmlFor={`otp-${job._id}`} className="field-label">Ask the customer for their 6-digit OTP</label>
      <div className="otp-row">
        <input
          id={`otp-${job._id}`} value={otp} inputMode="numeric" autoComplete="one-time-code" maxLength={6}
          pattern="\d{6}" placeholder="______" onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
          aria-invalid={!!error} required
        />
        <button className="btn btn-primary" disabled={busy || otp.length !== 6}>{busy ? 'Checking…' : 'Verify OTP'}</button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!error && job.attemptsLeft < 5 && <p className="chit-note">{job.attemptsLeft} attempt{job.attemptsLeft === 1 ? '' : 's'} left</p>}
    </form>
  );
}

// ---------- My posted ----------
export function DemoPosted() {
  const { posted, loaded, refresh } = useDemo();
  const toast = useToast();

  const newOtp = async (id) => {
    try { await demoApi.patch(`/demo/jobs/${id}/new-otp`); await refresh(); toast('New OTP ready.'); }
    catch (e) { toast(errMsg(e), 'error'); }
  };

  return (
    <div className="wrap page">
      <Head title="My posted jobs" sub="Your OTP appears here the moment a guest accepts the job.">
        <Link to="/demo/post" className="btn btn-primary btn-sm"><Icon name="plus" size={18} />Post job</Link>
      </Head>
      {!loaded ? <Skeletons /> : posted.length === 0 ? (
        <div className="empty">
          <h3>You haven’t posted a demo job</h3>
          <p>Post one, then accept it from a second browser as another guest.</p>
          <Link to="/demo/post" className="btn btn-primary">Post a demo job</Link>
        </div>
      ) : (
        <div className="chit-grid">
          {posted.map((j) => (
            <TaskCard key={j._id} task={asTask(j)} steps>
              {j.status === 'pending' && <p className="chit-note">Waiting for another guest to accept.</p>}
              {j.status === 'accepted' && <OtpBox job={j} onNew={newOtp} />}
              {j.status === 'completed' && <p className="done-note"><Icon name="check" size={18} /> Delivered by {j.partnerName}</p>}
            </TaskCard>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- My accepted / active delivery ----------
export function DemoAccepted() {
  const { accepted, loaded } = useDemo();
  const active = accepted.filter((j) => j.status === 'accepted');
  const done = accepted.filter((j) => j.status === 'completed');

  return (
    <div className="wrap page">
      <Head title="My accepted jobs" sub="Deliver the item, then enter the OTP the customer shows you." />
      {!loaded ? <Skeletons /> : accepted.length === 0 ? (
        <div className="empty">
          <h3>No accepted jobs yet</h3>
          <p>Pick one from the demo jobs list.</p>
          <Link to="/demo" className="btn btn-primary">Browse demo jobs</Link>
        </div>
      ) : (
        <>
          {active.length > 0 && <h2 className="section-title">Active delivery</h2>}
          <div className="chit-grid">
            {active.map((j) => (
              <TaskCard key={j._id} task={asTask(j)} steps><OtpEntry job={j} /></TaskCard>
            ))}
          </div>
          {done.length > 0 && <h2 className="section-title">Completed</h2>}
          <div className="chit-grid">
            {done.map((j) => (
              <TaskCard key={j._id} task={asTask(j)} steps>
                <p className="done-note"><Icon name="check" size={18} /> Delivery completed</p>
              </TaskCard>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
