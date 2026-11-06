import { useEffect, useRef } from 'react';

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
        <svg className="done-tick" viewBox="0 0 120 120" aria-hidden="true">
          <circle className="done-ring" cx="60" cy="60" r="54" />
          <path className="done-check" d="M34 62l17 17 35-38" />
        </svg>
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
