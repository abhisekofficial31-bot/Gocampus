import { useCallback, useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import api from '../api';
import { useLive } from '../utils/bazaar';

const initials = (n) => n.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const pin = (p) => L.divIcon({
  className: 'pm-wrap', iconSize: [44, 52], iconAnchor: [22, 50],
  html: `<div class="pm-pin ${p.status === 'BUSY' ? 'busy' : 'free'}"><span>${initials(p.name).replace(/[<>&"]/g, '')}</span></div>`,
});

// Live map of online helpers, like a delivery app's rider map. Admins only.
export default function PeerMap({ onPick }) {
  const box = useRef(null);
  const map = useRef(null);
  const marks = useRef(new Map());
  const fitted = useRef(false);

  useEffect(() => {
    map.current = L.map(box.current, { zoomControl: false, attributionControl: true }).setView([20.5937, 78.9629], 5);
    L.control.zoom({ position: 'bottomright' }).addTo(map.current);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      maxZoom: 19, subdomains: 'abcd', attribution: '© OpenStreetMap © CARTO',
    }).addTo(map.current);
    return () => { map.current.remove(); map.current = null; marks.current.clear(); };
  }, []);

  const load = useCallback(async () => {
    try {
      const { points } = (await api.get('/peers/admin/map')).data;
      const m = map.current;
      if (!m) return;
      const keep = new Set();
      for (const p of points) {
        const id = String(p.id); keep.add(id);
        const old = marks.current.get(id);
        if (old) { old.setLatLng([p.lat, p.lng]); old.setIcon(pin(p)); old.data = p; }
        else {
          const mk = L.marker([p.lat, p.lng], { icon: pin(p) }).addTo(m);
          mk.data = p;
          mk.bindTooltip(() => `${mk.data.name} · ${mk.data.status === 'BUSY' ? 'on a delivery' : 'online'}`, { direction: 'top', offset: [0, -42] });
          mk.on('click', () => onPick?.(String(mk.data.id)));
          marks.current.set(id, mk);
        }
      }
      for (const [id, mk] of marks.current) if (!keep.has(id)) { mk.remove(); marks.current.delete(id); }
      if (!fitted.current && points.length) {
        fitted.current = true;
        m.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])).pad(0.4), { maxZoom: 16 });
      }
    } catch { /* keep the last picture */ }
  }, [onPick]);
  useEffect(() => { load(); }, [load]);
  useLive(load, 5000);

  return (
    <div className="pm-card">
      <div ref={box} className="pm-map" />
      <div className="pm-legend"><span><i className="free" />Online</span><span><i className="busy" />On a delivery</span></div>
    </div>
  );
}
