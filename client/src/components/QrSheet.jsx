import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import api, { errMsg } from '../api';
import Sheet from './Sheet';
import { useToast } from './Toast';
import { parseUpi, rupees } from '../utils/upi';

// Send QR: scan the shop's UPI QR with the camera (or pick a photo), check the amount, send it into the chat.
export default function QrSheet({ taskId, onClose, onSent }) {
  const toast = useToast();
  const video = useRef(null);
  const stream = useRef(null);
  const [q, setQ] = useState(null); // the scanned QR, once it is a valid UPI code
  const [err, setErr] = useState('');
  const [camera, setCamera] = useState(false);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);

  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setCamera(false); };
  useEffect(() => stop, []);

  const found = (text) => {
    const r = parseUpi(text);
    if (r.error) { setErr(r.error); return false; }
    setErr(''); setQ(r); setAmount(r.amount != null ? String(r.amount) : ''); return true;
  };
  const decode = (img, w, h) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
    return jsQR(x.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'attemptBoth' })?.data || null;
  };

  const openCamera = async () => {
    setErr('');
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
      setCamera(true);
      await new Promise((r) => setTimeout(r, 50));
      const v = video.current; v.srcObject = stream.current; await v.play();
      const tick = () => {
        if (!stream.current) return;
        if (v.videoWidth) {
          const text = decode(v, v.videoWidth, v.videoHeight);
          if (text && found(text)) { stop(); return; }
        }
        requestAnimationFrame(tick);
      };
      tick();
    } catch { stop(); setErr('We could not open the camera. Allow camera access, or choose a photo of the QR instead.'); }
  };

  const fromFile = (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const text = decode(img, Math.round(img.width * scale), Math.round(img.height * scale));
      URL.revokeObjectURL(img.src);
      if (!text) setErr('No QR code found in that photo. Try again with the QR filling the frame.'); else found(text);
    };
    img.onerror = () => setErr('That file could not be read as an image.');
    img.src = URL.createObjectURL(f);
  };

  const needsAmount = q && q.amount == null;
  const valid = q && (q.amount != null || (/^\d{1,7}(\.\d{1,2})?$/.test(amount) && Number(amount) >= 1 && Number(amount) <= 10000));
  const send = async () => {
    setBusy(true);
    try {
      await api.post(`/chat/${taskId}/payment-requests`, { qr: q.raw, ...(needsAmount ? { amount } : {}) });
      toast('Payment request sent');
      onSent(); onClose();
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <Sheet label="Send QR" onClose={() => { stop(); onClose(); }}>
      <div className="qr-sheet">
        {!q && (
          <>
            <h2>Scan the shop’s QR</h2>
            <p className="muted">Point the camera at the shopkeeper’s UPI QR. Your customer will get a Pay button with everything filled in.</p>
            {camera ? <div className="qr-cam"><video ref={video} playsInline muted /><i /></div> : null}
            {err && <p role="alert" className="qr-err">{err}</p>}
            <div className="qr-actions">
              {camera ? <button className="btn btn-secondary" onClick={stop}>Stop camera</button> : <button className="btn btn-primary" onClick={openCamera}>Scan with camera</button>}
              <label className="btn btn-secondary">Choose a photo<input type="file" accept="image/*" hidden onChange={fromFile} /></label>
            </div>
          </>
        )}
        {q && (
          <>
            <h2>Check and send</h2>
            <div className="qr-card">
              <small>Shop</small><b>{q.name}</b>
              <small>{needsAmount ? 'Amount you paid' : 'Amount in the QR'}</small>
              {needsAmount
                ? <div className="qr-amt"><span>₹</span><input inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} placeholder="0" aria-label="Amount" /></div>
                : <b className="qr-fixed">{rupees(q.amount)}</b>}
            </div>
            {err && <p role="alert" className="qr-err">{err}</p>}
            <button className="btn btn-primary btn-block" disabled={!valid || busy} onClick={send}>{busy ? 'Sending…' : `Send ${valid ? rupees(Number(needsAmount ? amount : q.amount)) : ''} request`}</button>
            <button className="btn btn-ghost btn-block" onClick={() => { setQ(null); setErr(''); }}>Scan a different QR</button>
          </>
        )}
      </div>
    </Sheet>
  );
}
