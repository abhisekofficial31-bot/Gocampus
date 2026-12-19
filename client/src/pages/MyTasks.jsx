import { useEffect, useState, useCallback } from 'react';
import { useLive } from '../utils/bazaar';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import Icon from '../components/Icon';
import TaskCard from '../components/TaskCard';
import ConfirmButton from '../components/ConfirmButton';
import ReportBox from '../components/ReportBox';
import { useToast } from '../components/Toast';
import PaySheet from '../components/PaySheet';
import RateModal from '../components/RateModal';
import { JourneyMap } from '../components/Crew';

function Contact({ person }) {
  if (!person?.phone) return null;
  return <a className="btn btn-secondary btn-sm" href={`tel:${person.phone}`}>Call {person.phone}</a>;
}

function ReviewForm({ taskId, onDone }) {
  const toast = useToast();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await api.post('/reviews', { taskId, rating, comment });
      toast('Review submitted. Thanks for rating your helper.');
      onDone();
    } catch (err) {
      toast(errMsg(err), 'error');
      setBusy(false);
    }
  };

  return (
    <div className="review">
      <div role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} star${n > 1 ? 's' : ''}`}
            className={`star-btn ${n <= rating ? 'on' : ''}`}
            onClick={() => setRating(n)}
          >
            <Icon name="star" size={26} fill={n <= rating} />
          </button>
        ))}
      </div>
      <input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="How did it go? (optional)" maxLength={300} aria-label="Review comment" />
      <button className="btn btn-primary btn-sm" onClick={submit} disabled={busy}>
        {busy ? 'Submitting…' : 'Submit review'}
      </button>
    </div>
  );
}

export default function MyTasks() {
  const [paying, setPaying] = useState(null);
  const toast = useToast();
  const [data, setData] = useState({ posted: [], accepted: [] });
  const [tab, setTab] = useState('posted');
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(null);

  const load = useCallback(async (o) => {
    try {
      const res = await api.get('/tasks/mine');
      setData(res.data);
    } catch (err) {
      if (!o?.quiet) toast(errMsg(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);
  useLive(load, 4000);
  const closeRating = useCallback(() => { setRating(null); load(); }, [load]);

  const act = async (id, action, message) => {
    try {
      const res = await api.patch(`/tasks/${id}/${action}`);
      if (action === 'complete') setRating(res.data.task);
      else toast(message);
    } catch (err) {
      toast(errMsg(err), 'error');
    }
    load();
  };

  const list = data[tab];
  const live = list.find((t) => t.status === 'accepted');
  const partner = tab === 'posted' ? live?.acceptedBy : live?.postedBy;
  const partnerName = partner?.name?.split(' ')[0] || 'Your partner';

  return (
    <div>
      <div className="tabs" role="tablist" aria-label="My gigs">
        <button role="tab" aria-selected={tab === 'posted'} onClick={() => setTab('posted')}>
          I posted <span className="tab-count">{data.posted.length}</span>
        </button>
        <button role="tab" aria-selected={tab === 'accepted'} onClick={() => setTab('accepted')}>
          I’m helping <span className="tab-count">{data.accepted.length}</span>
        </button>
      </div>

      {!loading && live && (
        <section className="mission" aria-label="Gig in progress">
          <div className="mission-head">
            <h2>Mission: {live.title}</h2>
            <span className="price-stamp">₹{live.budget}</span>
          </div>
          <JourneyMap location={live.location} status={live.status} note={tab === 'posted' ? `${partnerName} grabbed it!` : 'You’re on it!'} />
        </section>
      )}

      {loading ? (
        <div className="chit-grid">
          {[0, 1].map((i) => <div key={i} className="skeleton" />)}
        </div>
      ) : list.length === 0 ? (
        <div className="empty">
          <h3>{tab === 'posted' ? 'You haven’t posted a gig yet' : 'You’re not helping with anything yet'}</h3>
          <p>
            {tab === 'posted'
              ? 'Need something picked up or printed? Post it and a student nearby can take it.'
              : 'Browse open tasks, accept one and it will show up here.'}
          </p>
          <Link to={tab === 'posted' ? '/post-task' : '/dashboard'} className="btn btn-primary">
            {tab === 'posted' ? 'Post a gig' : 'Browse gigs'}
          </Link>
        </div>
      ) : (
        <div className="chit-grid">
          {tab === 'posted'
            ? list.map((t) => (
                <TaskCard key={t._id} task={t} steps>
                  {['pending', 'accepted'].includes(t.status) && (
                    <ConfirmButton onConfirm={() => act(t._id, 'cancel', 'Task cancelled.')} confirmLabel="Tap again to cancel">
                      Cancel gig
                    </ConfirmButton>
                  )}
                  {t.status === 'accepted' && <Contact person={t.acceptedBy} />}
                  {t.acceptedBy && ['accepted', 'completed'].includes(t.status) && <Link className="btn btn-secondary btn-sm" to={`/chat/${t._id}`}>Chat</Link>}
                  {t.status === 'accepted' && (
                    <ConfirmButton onConfirm={() => act(t._id, 'release', 'Helper removed. The gig is open again.')} confirmLabel="Tap again to remove">
                      Remove helper
                    </ConfirmButton>
                  )}
                  {t.acceptedBy && <ReportBox taskId={t._id} onDone={load} />}
                  {t.status === 'accepted' && (
                    <button className="btn btn-primary btn-sm" onClick={() => act(t._id, 'complete', 'Marked as done. Your helper’s earnings are updated.')}>
                      Got it! Mark as done ✅
                    </button>
                  )}
                  {t.status === 'completed' && t.payTo && (
                    <button className="btn btn-secondary btn-sm" onClick={() => setPaying(t)}>Pay ₹{t.budget} with UPI 💸</button>
                  )}
                  {t.status === 'completed' && !t.reviewed && <ReviewForm taskId={t._id} onDone={load} />}
                  {t.status === 'completed' && t.reviewed && <span className="chit-note">Review submitted</span>}
                </TaskCard>
              ))
            : list.map((t) => (
                <TaskCard key={t._id} task={t} steps>
                  {t.status === 'accepted' && <span className="chit-note">Waiting for the poster to mark it as done.</span>}
                  {t.status === 'accepted' && <Contact person={t.postedBy} />}
                  {['accepted', 'completed'].includes(t.status) && <Link className="btn btn-secondary btn-sm" to={`/chat/${t._id}`}>Chat &amp; Send QR</Link>}
                  {t.status === 'accepted' && (
                    <ConfirmButton onConfirm={() => act(t._id, 'release', 'You left the task.')} confirmLabel="Tap again to leave">
                      I can’t do this
                    </ConfirmButton>
                  )}
                  {t.postedBy && <ReportBox taskId={t._id} onDone={load} />}
                  {t.status === 'completed' && <span className="chit-note">You earned ₹{t.budget} for this task.</span>}
                </TaskCard>
              ))}
        </div>
      )}
      {rating && <RateModal task={rating} onClose={closeRating} />}
      {paying && <PaySheet gig={paying} onClose={() => setPaying(null)} />}
    </div>
  );
}
