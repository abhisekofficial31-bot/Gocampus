import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import api, { errMsg } from '../api';
import Sheet from './Sheet';
import { useToast } from './Toast';
import { parseUpi, rupees } from '../utils/upi';
import { shrinkPhoto } from '../utils/bazaar';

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
  const [mode, setMode] = useState('qr'); // qr | upi | mobile
  const [id, setId] = useState('');
  const [shop, setShop] = useState('');
  const [photo, setPhoto] = useState(''); // the picture of the shop's QR the helper took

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

  // a small JPEG of the camera picture, to show the customer
  const snap = (v) => {
    const scale = Math.min(1, 900 / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale);
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    const d = c.toDataURL('image/jpeg', 0.75);
    return d.length <= 550000 ? d : c.toDataURL('image/jpeg', 0.5);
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
          if (text && found(text)) { setPhoto(snap(v)); stop(); return; }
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
    shrinkPhoto(f).then(setPhoto).catch(() => setPhoto(''));
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const text = decode(img, Math.round(img.width * scale), Math.round(img.height * scale));
      URL.revokeObjectURL(img.src);
      if (!text) setErr('No QR code found in that photo. Try again with the QR filling the frame.'); else found(text);
    };
    img.onerror = () => setErr('That file could not be read as an image.');
    img.src = URL.createObjectURL(f);
  };

  const typed = mode !== 'qr';
  const needsAmount = typed || (q && q.amount == null);
  const amountOk = /^\d{1,7}(\.\d{1,2})?$/.test(amount) && Number(amount) >= 1 && Number(amount) <= 10000;
  const idOk = mode === 'upi' ? /^[a-zA-Z0-9][a-zA-Z0-9.\-_]{1,255}@[a-zA-Z][a-zA-Z0-9]{1,63}$/.test(id.trim()) : /^[6-9]\d{9}$/.test(id.replace(/\D/g, '').slice(-10)) && id.replace(/\D/g, '').length >= 10;
  const valid = typed ? idOk && amountOk : q && (q.amount != null || amountOk);
  const send = async () => {
    setBusy(true);
    try {
      const body = mode === 'qr' ? { qr: q.raw, ...(photo ? { photo } : {}), ...(needsAmount ? { amount } : {}) }
        : mode === 'upi' ? { method: 'upi', upiId: id.trim(), name: shop, amount }
          : { method: 'mobile', mobile: id.replace(/\D/g, '').slice(-10), name: shop, amount };
      await api.post(`/chat/${taskId}/payment-requests`, body);
      toast('Payment request sent');
      onSent(); onClose();
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <Sheet label="Send QR" onClose={() => { stop(); onClose(); }}>
      <div className="qr-sheet">
        <div className="chips qr-tabs" role="tablist">
          {[['qr', 'Scan QR'], ['upi', 'UPI ID'], ['mobile', 'Mobile number']].map(([k, label]) => (
            <button key={k} type="button" role="tab" className="chip" aria-selected={mode === k} aria-pressed={mode === k} onClick={() => { setMode(k); setErr(''); setQ(null); stop(); }}>{label}</button>
          ))}
        </div>
        {typed && (
          <>
            <h2>{mode === 'upi' ? 'Shop’s UPI ID' : 'Shop’s mobile number'}</h2>
            <p className="muted">{mode === 'upi' ? 'Your customer gets a Pay button with this UPI ID and the amount filled in.' : 'Your customer gets the number and amount to copy, then pays with “Pay to mobile number” in any UPI app.'}</p>
            <input value={id} onChange={(e) => setId(e.target.value)} inputMode={mode === 'upi' ? 'email' : 'tel'} autoCapitalize="none" autoComplete="off" placeholder={mode === 'upi' ? 'shopname@okaxis' : '98765 43210'} aria-label={mode === 'upi' ? 'UPI ID' : 'Mobile number'} />
            <input value={shop} onChange={(e) => setShop(e.target.value)} maxLength={60} placeholder="Shop name (optional)" aria-label="Shop name" />
            <div className="qr-card"><small>Amount you paid</small><div className="qr-amt"><span>₹</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} placeholder="0" aria-label="Amount" /></div></div>
            {err && <p role="alert" className="qr-err">{err}</p>}
            <button className="btn btn-primary btn-block" disabled={!valid || busy} onClick={send}>{busy ? 'Sending…' : `Send ${valid ? rupees(Number(amount)) : ''} request`}</button>
          </>
        )}
        {!typed && !q && (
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
        {!typed && q && (
          <>
            <h2>Check and send</h2>
            <div className="qr-card">
              {photo && <img className="qr-thumb" src={photo} alt="The QR you scanned" />}
              <small>Shop</small><b>{q.name}</b>
              <small>{needsAmount ? 'Amount you paid' : 'Amount in the QR'}</small>
              {needsAmount
                ? <div className="qr-amt"><span>₹</span><input inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} placeholder="0" aria-label="Amount" /></div>
                : <b className="qr-fixed">{rupees(q.amount)}</b>}
            </div>
            {err && <p role="alert" className="qr-err">{err}</p>}
            <button className="btn btn-primary btn-block" disabled={!valid || busy} onClick={send}>{busy ? 'Sending…' : `Send ${valid ? rupees(Number(needsAmount ? amount : q.amount)) : ''} request`}</button>
            <button className="btn btn-ghost btn-block" onClick={() => { setQ(null); setErr(''); setPhoto(''); }}>Scan a different QR</button>
          </>
        )}
      </div>
    </Sheet>
  );
}
