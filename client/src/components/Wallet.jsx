import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import { useToast } from './Toast';
import { itemsChanged, useItemsChanged, useLive } from '../utils/bazaar';

const WORD = { pending: 'waiting to be paid', paid: 'paid ✅', rejected: 'refused, money returned' };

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
        <p className="muted small">Buyers who pay by UPI go straight to your UPI app. A phone number alone will not work.</p>
      </form>
      <form onSubmit={(e) => { e.preventDefault(); run(() => api.post('/wallet/withdraw', { amount: Number(amount) }).then(() => setAmount('')), 'Withdrawal asked. It will be sent to your UPI ID.'); }}>
        <label className="field-label" htmlFor="wallet-amt">Withdraw (any amount, from ₹1)</label>
        <div className="wallet-row">
          <input id="wallet-amt" type="number" inputMode="numeric" min="1" max={data.balance} step="1" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="₹" required />
          <button className="btn btn-primary btn-sm" disabled={busy || data.balance < 1}>Withdraw</button>
        </div>
      </form>
      {data.withdrawals.length > 0 && (
        <ul className="wallet-list">
          {data.withdrawals.map((w) => <li key={w._id}><b>₹{w.amount}</b> <span>{WORD[w.status]}</span></li>)}
        </ul>
      )}
    </section>
  );
}
