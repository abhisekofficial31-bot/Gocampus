import { useEffect, useRef, useState } from 'react';
import api, { errMsg } from '../api';

// The seller's photos, whole and uncropped. They are only downloaded when this opens.
export default function PhotoViewer({ item, onClose, action }) {
  const [photos, setPhotos] = useState(null);
  const [error, setError] = useState('');
  const [at, setAt] = useState(0);
  const closeBtn = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    let live = true;
    api.get(`/items/${item._id}/photos`)
      .then((r) => { if (live) setPhotos(r.data.photos); })
      .catch((e) => { if (live) setError(errMsg(e)); });
    closeBtn.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') close.current(); };
    document.addEventListener('keydown', onKey);
    return () => { live = false; document.removeEventListener('keydown', onKey); };
  }, [item._id]);

  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={`Photos of ${item.title}`}>
      <div className="viewer-top">
        <button type="button" ref={closeBtn} onClick={onClose} aria-label="Close photos">✕</button>
        {photos?.length > 0 && <span>{at + 1} / {photos.length}</span>}
        <i />
      </div>
      <div className="viewer-stage">
        {error ? <p>{error}</p> : !photos ? <p>Loading photo…</p> : photos.length === 0 ? <p>No photo</p> : <img src={photos[at]} alt={`${item.title}, photo ${at + 1}`} />}
      </div>
      {photos?.length > 1 && (
        <div className="viewer-thumbs">
          {photos.map((p, i) => (
            <button type="button" key={i} className={i === at ? 'on' : ''} onClick={() => setAt(i)} aria-label={`Photo ${i + 1}`}>
              <img src={p} alt="" />
            </button>
          ))}
        </div>
      )}
      <div className="viewer-bar">
        <div>
          <b>{item.title}</b>
          <span>{[`by ${item.owner?.name}`, item.hostel].filter(Boolean).join(' · ')}</span>
        </div>
        {action}
      </div>
    </div>
  );
}
