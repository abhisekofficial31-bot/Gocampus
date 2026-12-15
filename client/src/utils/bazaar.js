import { useEffect, useState } from 'react';
import { CREW } from '../components/Crew';

export const CATEGORIES = [
  { key: 'snacks', label: 'snacks', icon: '🍿', color: '#ffe3d6' },
  { key: 'books', label: 'books', icon: '📚', color: '#dbe6ff' },
  { key: 'rides', label: 'rides', icon: '🚲', color: '#d3f79f' },
  { key: 'stuff', label: 'stuff', icon: '🔌', color: '#fff1b8' },
  { key: 'other', label: 'other', icon: '📦', color: CREW.peach },
];
export const categoryOf = (key) => CATEGORIES.find((c) => c.key === key) || CATEGORIES[4];

export const DURATIONS = [15, 30, 45, 60];
export const durationLabel = (m) => (m === 60 ? '1 hr' : `${m} min`);

// A clock that ticks, so countdowns stay current
export function useNow(every = 30000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [every]);
  return now;
}

export const minutesLeft = (item, now) => Math.ceil((new Date(item.expiresAt).getTime() - now) / 60000);

// Screens that list posts listen for this, so they refresh after a change made elsewhere.
export const itemsChanged = () => window.dispatchEvent(new Event('items-changed'));
export function useItemsChanged(load) {
  useEffect(() => {
    window.addEventListener('items-changed', load);
    return () => window.removeEventListener('items-changed', load);
  }, [load]);
}

// Phone photos are several MB. Shrink to a clear JPEG that is small enough to store, without cropping.
export async function shrinkPhoto(file) {
  if (!file.type.startsWith('image/')) throw new Error('Choose a photo');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('This photo could not be opened'));
      el.src = url;
    });
    for (const [side, quality] of [[1280, 0.8], [1280, 0.65], [1000, 0.65], [800, 0.6], [640, 0.55]]) {
      const scale = Math.min(1, side / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length <= 450000) return data;
    }
    throw new Error('This photo is too large');
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Refresh a screen every few seconds while it is visible, and the moment the app comes back to the front.
export function useLive(load, ms = 4000) {
  useEffect(() => {
    const tick = () => { if (!document.hidden) load({ quiet: true }); };
    const id = setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [load, ms]);
}

export const upiLink = (payTo, total, title) =>
  `upi://pay?pa=${encodeURIComponent(payTo.upi)}&pn=${encodeURIComponent(payTo.name)}&am=${total}.00&cu=INR&tn=${encodeURIComponent(`GoCampus ${title}`.slice(0, 40))}`;
