import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import ConfirmButton from './ConfirmButton';
import { useToast } from './Toast';
import { useLive } from '../utils/bazaar';

// Admin: pay withdrawals by hand, and add balance to a user
export default function Payouts() {
  const toast = useToast();
  const [list, setList] = useState(null);
  const [email, setEmail] = useState('');
  const [amount, setAmount] = useState('');
  const load = useCallback(async () => {
    try { setList((await api.get('/wallet/admin/withdrawals')).data.withdrawals); } catch { setList([]); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useLive(load, 10000);
  const act = async (id, action) => {
    try { await api.patch(`/wallet/admin/withdrawals/${id}`, { action }); } catch (e) { toast(errMsg(e), 'error'); }
    load();
  };
  const credit = async (e) => {
    e.preventDefault();
    try {
      const r = (await api.post('/wallet/admin/credit', { email, amount: Number(amount) })).data;
      toast(`${r.name} now has ₹${r.balance}`);
      setEmail(''); setAmount('');
    } catch (err) { toast(errMsg(err), 'error'); }
  };
  return (
    <>
      <h2 className="section-title">Withdrawals to pay</h2>
      {list === null ? <div className="skeleton" /> : list.length === 0 ? <p className="muted">Nothing waiting.</p> : list.map((w) => (
        <div className="panel report-row" key={w._id}>
          <p><strong>₹{w.amount}</strong> to <b>{w.upi}</b></p>
          <p className="muted">{w.user?.name} ({w.user?.email}) {w.user?.phone}</p>
          <p className="muted small">Send it from your UPI app first, then tap Paid.</p>
          <div className="chit-actions">
            <ConfirmButton onConfirm={() => act(w._id, 'paid')} confirmLabel="Tap again: I sent it">Paid</ConfirmButton>
            <ConfirmButton onConfirm={() => act(w._id, 'reject')} confirmLabel="Tap again to refuse">Refuse and return money</ConfirmButton>
          </div>
        </div>
      ))}
      <form className="panel wallet" onSubmit={credit}>
        <label className="field-label" htmlFor="credit-email">Add balance to a user</label>
        <div className="wallet-row">
          <input id="credit-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="their email" aria-label="Their email" required />
          <input type="number" min="1" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="₹" aria-label="Amount" required />
          <button className="btn btn-secondary btn-sm">Add</button>
        </div>
      </form>
    </>
  );
}
