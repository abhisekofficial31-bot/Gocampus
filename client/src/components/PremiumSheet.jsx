import { useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import Sheet from './Sheet';
import { Mascot, CREW } from './Crew';
import { itemsChanged } from '../utils/bazaar';

// Shown when someone without Gigs Premium taps Accept
export default function PremiumSheet({ onClose, onBought }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const [online, setOnline] = useState(null);
  const [price, setPrice] = useState(50);
  useEffect(() => { api.get('/premium/config').then((r) => (setOnline(r.data.online), setPrice(r.data.price)), () => setOnline(false)); }, []);

  const done = async () => { itemsChanged(); await onBought(); };

  const loadCheckout = () => new Promise((ok, fail) => {
    if (window.Razorpay) return ok();
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = ok; s.onerror = () => fail(new Error('Could not load the payment window. Check your internet.'));
    document.body.appendChild(s);
  });

  const payOnline = async () => {
    const o = (await api.post('/premium/order')).data;
    await loadCheckout();
    await new Promise((resolve, reject) => {
      const rz = new window.Razorpay({
        key: o.keyId, order_id: o.orderId, amount: o.amount, currency: o.currency,
        name: 'GoCampus', description: 'Gigs Premium, 30 days', theme: { color: '#1f5cff' },
        handler: (r) => api.post('/premium/verify', r).then(resolve, reject),
        modal: { ondismiss: () => reject(new Error('Payment cancelled')) },
      });
      rz.on('payment.failed', () => reject(new Error('Payment failed. You were not charged.')));
      rz.open();
    });
  };

  const buy = async () => {
    setBusy(true); setProblem('');
    try {
      if (online) await payOnline(); else await api.post('/premium/buy');
      await done();
    } catch (e) {
      setProblem(e.response ? errMsg(e) : e.message);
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
        <p className="premium-price"><b>₹{price}</b> for 30 days</p>
        <p className="premium-promise">
          Pay ₹{price} — you will earn it back with your first gigs.
          <br />If you earn nothing in 30 days, we refund your ₹{price}.
        </p>
        {problem && <p className="form-error" role="alert">{problem}</p>}
        <button className="btn btn-primary btn-block" onClick={buy} disabled={busy || online === null}>{busy ? 'Please wait…' : 'Get Premium for ₹' + price}</button>
        <button className="btn btn-ghost btn-block" onClick={onClose}>Not now</button>
      </div>
    </Sheet>
  );
}
