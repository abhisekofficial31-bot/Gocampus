import { useEffect, useRef, useState } from 'react';
import api, { errMsg } from '../api';

// The photo of the shop's QR that the helper took, full screen, so it can be scanned from another phone too.
export default function QrViewer({ id, merchant, onClose }) {
  const [photo, setPhoto] = useState(null);
  const [error, setError] = useState('');
  const closeBtn = useRef(null);
  useEffect(() => {
    let live = true;
    api.get(`/chat/payment-requests/${id}/photo`).then((r) => { if (live) setPhoto(r.data.photo); }).catch((e) => { if (live) setError(errMsg(e)); });
    closeBtn.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => { live = false; document.removeEventListener('keydown', onKey); };
  }, [id, onClose]);
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={`QR of ${merchant}`}>
      <div className="viewer-top"><button type="button" ref={closeBtn} onClick={onClose} aria-label="Close QR">✕</button><span>Shop QR</span><i /></div>
      <div className="viewer-stage">{error ? <p>{error}</p> : !photo ? <p>Loading QR…</p> : <img src={photo} alt={`The QR of ${merchant}`} />}</div>
      <div className="viewer-bar"><div><b>{merchant}</b><span>The photo your helper took at the shop</span></div></div>
    </div>
  );
}
