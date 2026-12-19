import { useEffect, useRef, useState } from 'react';
import api, { errMsg } from '../api';
import { useToast } from './Toast';

// The photo of the shop's QR that the helper took, full screen, so it can be scanned from another phone too.
export default function QrViewer({ id, merchant, onClose }) {
  const [photo, setPhoto] = useState(null);
  const [error, setError] = useState('');
  const closeBtn = useRef(null);
  const toast = useToast();
  useEffect(() => {
    let live = true;
    api.get(`/chat/payment-requests/${id}/photo`).then((r) => { if (live) setPhoto(r.data.photo); }).catch((e) => { if (live) setError(errMsg(e)); });
    closeBtn.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => { live = false; document.removeEventListener('keydown', onKey); };
  }, [id, onClose]);
  // Saves the photo. iPhone has no plain download, so it opens the share sheet where "Save Image" is.
  const save = async () => {
    const name = `GoCampus-QR-${merchant.replace(/[^A-Za-z0-9]+/g, '-').slice(0, 30) || 'shop'}.jpg`;
    try {
      const blob = await (await fetch(photo)).blob();
      const file = new File([blob], name, { type: 'image/jpeg' });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Shop QR' }); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast('QR saved');
    } catch (e) { if (e?.name !== 'AbortError') toast('Could not save. Press and hold the image to save it.', 'error'); }
  };
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={`QR of ${merchant}`}>
      <div className="viewer-top"><button type="button" ref={closeBtn} onClick={onClose} aria-label="Close QR">✕</button><span>Shop QR</span><i /></div>
      <div className="viewer-stage">{error ? <p>{error}</p> : !photo ? <p>Loading QR…</p> : <img src={photo} alt={`The QR of ${merchant}`} />}</div>
      <div className="viewer-bar"><div><b>{merchant}</b><span>The photo your helper took at the shop</span></div>{photo && <button type="button" className="btn btn-primary btn-sm" onClick={save}>Download</button>}</div>
    </div>
  );
}
