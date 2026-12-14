import { useState } from 'react';
import api, { errMsg } from '../api';
import { useToast } from './Toast';

const REASONS = ['Spam or fake post', 'Abusive or rude', 'Unsafe or illegal item or request', 'Payment problem', 'Other'];

export default function ReportBox({ taskId, itemId, onDone }) {
  const about = itemId ? { itemId } : { taskId };
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(REASONS[0]);
  const [busy, setBusy] = useState(false);

  const send = async (block) => {
    setBusy(true);
    try {
      await api.post('/reports', { ...about, reason });
      if (block) await api.post('/blocks', about);
      toast(block ? 'Reported and blocked.' : 'Reported. We review reports within 24 hours.');
      setOpen(false);
      onDone?.();
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!open) return <button type="button" className="link-btn" onClick={() => setOpen(true)}>Report</button>;
  return (
    <div className="report-box">
      <select value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason">
        {REASONS.map((r) => <option key={r}>{r}</option>)}
      </select>
      <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => send(false)}>Report</button>
      <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => send(true)}>Report and block</button>
      <button type="button" className="link-btn" onClick={() => setOpen(false)}>Cancel</button>
    </div>
  );
}
