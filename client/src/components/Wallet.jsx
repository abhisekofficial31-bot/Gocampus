import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import { useToast } from './Toast';
import { itemsChanged, useItemsChanged, useLive } from '../utils/bazaar';

const STATUS = {
  pending: { icon: '⏳', label: 'On the way', note: 'We will send it to your UPI soon' },
  paid: { icon: '💸', label: 'Paid', note: 'Sent to your UPI' },
  rejected: { icon: '↩️', label: 'Returned', note: 'Money is back in your balance' },
};
const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

// Balance, UPI id and withdrawals
export default function Wallet() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [upi, setUpi] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = (await api.get('/wallet')).data;
      setData(d);
      setUpi((cur) => (cur === '' || cur === undefined ? d.upiId : cur));
    } catch { /* shown next time */ }
  }, []);
  useEffect(() => { load(); }, [load]);
  useLive(load, 5000);
  useItemsChanged(load);
  if (!data) return null;

  const run = async (call, ok) => {
    setBusy(true);
    try { await call(); toast(ok); await load(); itemsChanged(); } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  };

  return (
    <section className="panel wallet" aria-label="Balance">
      <div className="wallet-top"><span>My balance</span><strong>₹{data.balance}</strong></div>
      <form onSubmit={(e) => { e.preventDefault(); run(() => api.put('/wallet/upi', { upiId: upi }), 'UPI ID saved.'); }}>
        <label className="field-label" htmlFor="wallet-upi">My UPI ID</label>
        <div className="wallet-row">
          <input id="wallet-upi" value={upi} onChange={(e) => setUpi(e.target.value)} placeholder="name@bank" autoCapitalize="none" autoCorrect="off" maxLength={60} />
          <button className="btn btn-secondary btn-sm" disabled={busy}>Save</button>
        </div>
      </form>
      <form onSubmit={(e) => { e.preventDefault(); run(() => api.post('/wallet/withdraw', { amount: Number(amount) }).then(() => setAmount('')), 'Withdrawal asked. It will be sent to your UPI ID.'); }}>
        <label className="field-label" htmlFor="wallet-amt">Withdraw (any amount, from ₹1)</label>
        <div className="wallet-row">
          <input id="wallet-amt" type="number" inputMode="numeric" min="1" max={data.balance} step="1" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="₹" required />
          <button className="btn btn-primary btn-sm" disabled={busy || data.balance < 1}>Withdraw</button>
        </div>
      </form>
      {data.withdrawals.length > 0 && (
        <>
          <h3 className="payouts-title">Your withdrawals</h3>
          <ul className="payouts">
            {data.withdrawals.map((w) => {
              const st = STATUS[w.status];
              return (
                <li key={w._id} className={`payout ${w.status}`}>
                  <span className="payout-icon" aria-hidden="true">{st.icon}</span>
                  <span className="payout-text">
                    <b>₹{w.amount}</b>
                    <small>{day(w.createdAt)} · {w.upi}</small>
                  </span>
                  <span className="payout-status">{st.label}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
