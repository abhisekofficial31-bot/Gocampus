import { useCallback, useEffect, useState } from 'react';
import api from '../api';
import { useToast } from './Toast';
import { useLive, useItemsChanged, itemsChanged } from '../utils/bazaar';

const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

// Gigs Premium status on the profile page
export default function PremiumCard() {
  const toast = useToast();
  const [p, setP] = useState(null);
  const load = useCallback(async () => {
    try {
      const d = (await api.get('/premium')).data;
      setP(d);
      if (d.refunded) { toast(`₹${d.refunded} refunded to your balance.`); itemsChanged(); }
    } catch { /* shown next time */ }
  }, [toast]);
  useEffect(() => { load(); }, [load]);
  useLive(load, 10000);
  useItemsChanged(load);
  if (!p) return null;
  return (
    <section className={`panel premium-card${p.active ? ' on' : ''}`} aria-label="Gigs Premium">
      <span className="premium-card-icon" aria-hidden="true">{p.active ? '⭐' : '🔒'}</span>
      <span className="premium-card-text">
        <b>{p.active ? 'Gigs Premium is on' : 'Gigs Premium'}</b>
        <small>
          {p.active
            ? `Until ${day(p.until)} · earned ₹${p.earned}${p.refundPending ? ` · ₹${p.price} back if you earn nothing` : ''}`
            : `Accept gigs for ₹${p.price} a month`}
        </small>
      </span>
    </section>
  );
}
