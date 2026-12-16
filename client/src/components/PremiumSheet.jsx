import { useState } from 'react';
import api, { errMsg } from '../api';
import Sheet from './Sheet';
import { Mascot, CREW } from './Crew';
import { itemsChanged } from '../utils/bazaar';

// Shown when someone without Gigs Premium taps Accept
export default function PremiumSheet({ onClose, onBought }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const buy = async () => {
    setBusy(true); setProblem('');
    try {
      await api.post('/premium/buy');
      itemsChanged();
      await onBought();
    } catch (e) {
      setProblem(errMsg(e));
      setBusy(false);
    }
  };

  return (
    <Sheet label="Gigs Premium" onClose={onClose}>
      <div className="sheet-center premium">
        <div className="premium-stage" aria-hidden="true">
          <i className="coin c1">₹</i><i className="coin c2">₹</i><i className="coin c3">₹</i>
          <Mascot size={110} color={CREW.yellow} mood="wow" className="premium-mascot" />
        </div>
        <h2>Unlock Gigs Premium</h2>
        <p className="premium-price"><b>₹50</b> for 30 days</p>
        <p className="premium-promise">
          Pay ₹50 — you will earn it back with your first gigs.
          <br />If you earn nothing in 30 days, we refund your ₹50.
        </p>
        {problem && <p className="form-error" role="alert">{problem}</p>}
        <button className="btn btn-primary btn-block" onClick={buy} disabled={busy}>{busy ? 'Please wait…' : 'Get Premium for ₹50'}</button>
        <button className="btn btn-ghost btn-block" onClick={onClose}>Not now</button>
      </div>
    </Sheet>
  );
}
