import { useState } from 'react';
import api, { errMsg } from '../api';
import { useToast } from './Toast';
import { rupees } from '../utils/upi';
import QrViewer from './QrViewer';

// iPhone has no UPI app chooser, and WhatsApp answers a plain upi:// link. So on iPhone we show one button per payment app.
const IOS = typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const APPS = [['phonepe', 'PhonePe'], ['gpay', 'Google Pay'], ['paytm', 'Paytm']];
const LABEL = { CREATED: 'Waiting', PENDING: 'Pending', PAID: 'Paid', FAILED: 'Failed', EXPIRED: 'Expired', CANCELLED: 'Cancelled' };
const when = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function Copy({ label, value }) {
  const toast = useToast();
  const copy = async () => { try { await navigator.clipboard.writeText(value); toast(`${label} copied`); } catch { toast(`${label}: ${value}`); } };
  return <div className="pm-copy"><span><small>{label}</small><b>{value}</b></span><button type="button" className="btn btn-secondary btn-sm" onClick={copy}>Copy</button></div>;
}

// The payment request inside the chat
export default function PaymentCard({ p, role, onChange }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState(false);
  const [report, setReport] = useState(false);
  const [utr, setUtr] = useState('');
  const [manual, setManual] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const open = p.status === 'CREATED' || p.status === 'PENDING';
  const call = async (path, body) => {
    setBusy(true);
    try { await api.post(`/chat/payment-requests/${p.id}/${path}`, body); onChange(); } catch (e) { toast(errMsg(e), 'error'); onChange(); } finally { setBusy(false); }
  };
  const pay = () => {
    // the browser follows the upi:// link; we only note that an attempt started. That never marks it paid.
    api.post(`/chat/payment-requests/${p.id}/started`).then(onChange).catch(() => {});
    setOpened(true);
  };
  return (
    <div className={`pay-msg s-${p.status}`}>
      <div className="pm-head"><span>GoCampus Payment Request</span><i className={`pm-status s-${p.status}`}>{LABEL[p.status]}</i></div>
      <div className="pm-body">
        <small>Merchant</small><b>{p.merchant}</b>
        <div className="pm-amount">{rupees(p.amount)}</div>
      </div>
      {role === 'customer' && open && p.manual && (
        <>
          {p.payLink && (IOS && p.payLinks ? (
            <>
              <p className="pm-note">Pay with</p>
              <div className="pm-apps">
                {APPS.map(([k, name]) => <a key={k} className="pm-app" href={p.payLinks[k]} onClick={pay}>{name}</a>)}
                <a className="pm-app other" href={p.payLinks.upi} onClick={pay}>Other UPI app</a>
              </div>
            </>
          ) : <a className="pay-go" href={p.payLink} onClick={pay}>Pay {rupees(p.amount)} via UPI</a>)}
          {p.payLink && !manual && <button className="pm-link" onClick={() => setManual(true)}>Payment declined? Pay another way</button>}
          {(manual || !p.payLink) && (
            <div className="pm-manual">
              <p className="pm-note">{p.manual.kind === 'mobile'
                ? <>Open any UPI app, choose <b>Pay to mobile number</b>, and enter these:</>
                : <>Some apps block payments that start from another app. Open any UPI app, choose <b>Pay to UPI ID</b>, and enter these:</>}</p>
              <Copy label={p.manual.kind === 'mobile' ? 'Mobile number' : 'UPI ID'} value={p.manual.upi} />
              <Copy label="Amount" value={p.manual.amount} />
              <small>Shop: {p.manual.name}</small>
            </div>
          )}
          {opened && <p className="pm-note">If the app did not open, make sure it is installed, or try another one.</p>}
          {(opened || p.status === 'PENDING' || !p.payLink) && !report && <button className="pm-link" onClick={() => setReport(true)}>I have paid</button>}
          {report && (
            <div className="pm-report">
              <input inputMode="numeric" maxLength={12} value={utr} onChange={(e) => setUtr(e.target.value.replace(/\D/g, ''))} placeholder="UPI reference, 12 digits (optional)" aria-label="UPI reference" />
              <button className="btn btn-primary btn-sm" disabled={busy || (utr && utr.length !== 12)} onClick={() => call('reported', { utr })}>Tell the helper</button>
            </div>
          )}
          <button className="pm-link" onClick={() => call('cancel')} disabled={busy}>Cancel request</button>
        </>
      )}
      {role === 'customer' && p.status === 'PENDING' && !p.payLink && <p className="pm-note">Waiting for your helper to confirm.</p>}
      {role === 'partner' && open && (
        <>
          <p className="pm-note">{p.status === 'PENDING' ? `The customer says they paid${p.utr ? ` (ref ${p.utr})` : ''}. Check with the shop, then confirm.` : 'Waiting for the customer to pay.'}</p>
          <div className="pm-actions">
            <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => call('confirm')}>Shop got the money</button>
            <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => call('not-received')}>Not received</button>
            <button className="pm-link" disabled={busy} onClick={() => call('cancel')}>Cancel</button>
          </div>
        </>
      )}
      {p.status === 'PAID' && <p className="pm-note ok">Confirmed by your helper{p.verifiedAt ? ` · ${when(p.verifiedAt)}` : ''}. This is not a bank statement.</p>}
      {p.status === 'FAILED' && <p className="pm-note">The shop did not get the money. Your helper can send a new request.</p>}
      {p.status === 'EXPIRED' && <p className="pm-note">This request ran out of time. Ask for a new one.</p>}
      {p.hasPhoto && <button className="pm-link" onClick={() => setShowQr(true)}>Open QR</button>}
      {showQr && <QrViewer id={p.id} merchant={p.merchant} onClose={() => setShowQr(false)} />}
      <div className="pm-foot"><span>Ref {p.reference}</span><span>{when(p.createdAt)}</span></div>
    </div>
  );
}
