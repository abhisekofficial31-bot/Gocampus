import { useEffect, useRef } from 'react';

// A panel that slides up from the bottom. Tap outside or press Escape to close it.
export default function Sheet({ label, onClose, children }) {
  const box = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    box.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') close.current(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="sheet-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label} ref={box} tabIndex={-1}>
        <i className="sheet-grip" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}
