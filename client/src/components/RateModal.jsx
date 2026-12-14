import { useEffect, useRef, useState } from 'react';
import api, { errMsg } from '../api';
import { useToast } from './Toast';
import { Confetti, Party } from './Crew';

const WORDS = ['', 'not great', 'could be better', 'all good', 'really nice', 'absolute legend 🏆'];

// The "delivered!" moment, shown once the server has marked a task as done.
export default function RateModal({ task, onClose }) {
  const toast = useToast();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const card = useRef(null);
  const name = task.acceptedBy?.name?.split(' ')[0] || 'your helper';

  useEffect(() => {
    card.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const send = async () => {
    setBusy(true);
    try {
      await api.post('/reviews', { taskId: task._id, rating, comment });
      toast('Rating sent. Thanks!');
      onClose();
    } catch (err) {
      toast(errMsg(err), 'error');
      setBusy(false);
    }
  };

  return (
    <div className="done-overlay" role="dialog" aria-modal="true" aria-labelledby="rate-title">
      <div className="done-card" ref={card} tabIndex={-1}>
        <Confetti />
        <Party />
        <span className="stamp">DELIVERED!</span>
        <h2 id="rate-title">How was {name}?</h2>
        <div role="radiogroup" aria-label="Rating" className="rate-stars">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} className={n <= rating ? 'on' : ''} onClick={() => setRating(n)}>
              ⭐
            </button>
          ))}
        </div>
        <span className="verdict">{WORDS[rating]}</span>
        <input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Say something nice (optional)" maxLength={300} aria-label="Review comment" />
        <button type="button" className="btn btn-primary btn-block" onClick={send} disabled={busy}>
          {busy ? 'Sending…' : 'Send rating 🤜'}
        </button>
        <button type="button" className="link-btn" onClick={onClose}>Skip for now</button>
      </div>
    </div>
  );
}
