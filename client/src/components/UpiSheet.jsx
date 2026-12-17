import { useState } from 'react';
import api, { errMsg } from '../api';
import Sheet from './Sheet';
import { Mascot, CREW } from './Crew';

export const needsUpi = (err) => err?.response?.data?.code === 'upi';

// Asks for a UPI ID before accepting a gig, selling or buying. The ID stays private.
export default function UpiSheet({ onClose, onSaved }) {
  const [upi, setUpi] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setProblem('');
    try {
      await api.put('/wallet/upi', { upiId: upi.trim().toLowerCase() });
      await onSaved();
    } catch (err) { setProblem(errMsg(err)); setBusy(false); }
  };
  return (
    <Sheet label="Add your UPI ID" onClose={onClose}>
      <form className="sheet-center" onSubmit={save}>
        <Mascot size={92} color={CREW.yellow} mood="wow" />
        <h2>Add your UPI ID</h2>
        <p>You need one to accept gigs, sell and buy. Only you can see it.</p>
        <label htmlFor="upi-need" className="sr-only">UPI ID</label>
        <input id="upi-need" value={upi} onChange={(e) => setUpi(e.target.value)} placeholder="name@bank" autoComplete="off" autoCapitalize="none" required />
        {problem && <p className="form-error" role="alert">{problem}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Saving…' : 'Save and continue'}</button>
        <button type="button" className="btn btn-ghost btn-block" onClick={onClose}>Not now</button>
      </form>
    </Sheet>
  );
}
