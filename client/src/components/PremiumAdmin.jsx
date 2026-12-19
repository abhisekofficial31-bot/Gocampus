import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import ConfirmButton from './ConfirmButton';
import { useToast } from './Toast';

// Admin: give Premium to a user, or take it away
export default function PremiumAdmin() {
  const toast = useToast();
  const [list, setList] = useState(null);
  const [email, setEmail] = useState('');
  const [days, setDays] = useState(30);
  const load = useCallback(async () => {
    try { setList((await api.get('/premium/admin/list')).data.users); } catch { setList([]); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const grant = async (e) => {
    e.preventDefault();
    try {
      const r = (await api.post('/premium/admin/grant', { email, days })).data;
      toast(`${r.name} has Premium for ${days} days`);
      setEmail('');
      load();
    } catch (err) { toast(errMsg(err), 'error'); }
  };
  const revoke = async (mail) => {
    try { await api.post('/premium/admin/revoke', { email: mail }); toast('Premium removed'); } catch (err) { toast(errMsg(err), 'error'); }
    load();
  };
  return (
    <>
      <h2 className="section-title">Premium</h2>
      <form className="panel wallet" onSubmit={grant}>
        <label className="field-label" htmlFor="prem-email">Give Premium to a user</label>
        <div className="wallet-row">
          <input id="prem-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="their email" aria-label="Their email" required />
          <button className="btn btn-primary btn-sm">Give</button>
        </div>
        <div className="chips">
          {[[7, '7 days'], [30, '30 days'], [90, '90 days'], [365, '1 year']].map(([d, label]) => (
            <button type="button" key={d} className="chip" aria-pressed={days === d} onClick={() => setDays(d)}>{label}</button>
          ))}
        </div>
      </form>
      {list === null ? <div className="skeleton" /> : list.length === 0 ? <p className="muted">Nobody has Premium right now.</p> : list.map((u) => (
        <div className="panel report-row" key={u.id}>
          <p><strong>{u.name}</strong> <span className="muted">({u.email})</span></p>
          <p className="muted">{u.free ? 'Given by admin' : 'Paid'} · till {new Date(u.until).toLocaleDateString()}</p>
          <div className="chit-actions">
            <ConfirmButton onConfirm={() => revoke(u.email)} confirmLabel="Tap again to remove">Remove Premium</ConfirmButton>
          </div>
        </div>
      ))}
    </>
  );
}
