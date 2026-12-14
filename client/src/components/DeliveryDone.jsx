import { useEffect, useRef } from 'react';
import { Confetti, Party } from './Crew';

// Full-screen success moment. Only ever rendered after the server confirmed completion.
export default function DeliveryDone({ role, job, onClose }) {
  const btn = useRef(null);

  useEffect(() => {
    btn.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="done-overlay" role="dialog" aria-modal="true" aria-labelledby="done-title">
      <div className="done-card">
        <Confetti />
        <Party />
        <span className="stamp">DELIVERED!</span>
        <h2 id="done-title">Delivery Completed Successfully!</h2>
        <p>
          {role === 'owner'
            ? `${job.partnerName || 'Your partner'} delivered “${job.item}” to ${job.dropoff}.`
            : `You delivered “${job.item}” to ${job.dropoff}. ₹${job.amount} earned (demo).`}
        </p>
        <button ref={btn} className="btn btn-primary" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}
