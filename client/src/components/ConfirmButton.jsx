import { useEffect, useState } from 'react';

// Two-step button: first tap arms it, second tap confirms. Disarms after 3s.
export default function ConfirmButton({ onConfirm, children, confirmLabel = 'Tap again to confirm', className = 'btn btn-secondary btn-sm' }) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return undefined;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  const click = () => {
    if (!armed) return setArmed(true);
    setArmed(false);
    onConfirm();
  };

  return (
    <button type="button" className={`${className} ${armed ? 'armed' : ''}`} onClick={click}>
      {armed ? confirmLabel : children}
    </button>
  );
}
