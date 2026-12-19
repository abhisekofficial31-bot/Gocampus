import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import { Mascot, CREW } from '../components/Crew';
import { useToast } from '../components/Toast';
import { getPosition, peersChanged } from '../utils/geo';
import { useLive } from '../utils/bazaar';

const COLORS = Object.values(CREW);
const ROWS = [['m500', '500 m'], ['m1000', '1 km'], ['m3000', '3 km'], ['m5000', '5 km']];
const STATUS = { AVAILABLE: 'Online', BUSY: 'Busy', OFFLINE: 'Offline', SUSPENDED: 'Paused by admin' };

// A delivery partner turns themselves on and off here
function Availability() {
  const toast = useToast();
  const [me, setMe] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { try { setMe((await api.get('/peers/me')).data); } catch { /* ignore */ } }, []);
  useEffect(() => { load(); }, [load]);
  useLive(load, 10000);
  if (!me) return null;
  const toggle = async () => {
    setBusy(true);
    try {
      if (me.online) await api.post('/peers/availability', { online: false });
      else {
        const pos = await getPosition({ maxAge: 0 });
        await api.post('/peers/availability', { online: true, ...pos });
      }
      peersChanged(); await load();
    } catch (e) {
      if (e.code === 'denied') api.post('/peers/permission', { state: 'denied' }).catch(() => {});
      toast(e.code ? e.message : errMsg(e), 'error');
    } finally { setBusy(false); }
  };
  const need = me.needs.premium ? 'Gigs Premium' : me.needs.upi ? 'a saved UPI ID' : '';
  return (
    <section className="panel np-me">
      <div className="np-me-top">
        <div>
          <h2>Your availability</h2>
          <span className={`np-pill s-${me.status}`}>{STATUS[me.status]}</span>
        </div>
        {me.suspended ? <p className="muted">An admin paused your delivery access{me.suspendedReason ? `: ${me.suspendedReason}` : ''}.</p>
          : need ? <Link className="btn btn-secondary btn-sm" to="/profile">Get {need}</Link>
            : <button className={`btn btn-sm ${me.online ? 'btn-secondary' : 'btn-primary'}`} disabled={busy || me.status === 'BUSY'} onClick={toggle}>
              {busy ? 'One moment…' : me.online ? 'Go offline' : 'Go online'}
            </button>}
      </div>
      <p className="muted np-small">
        {me.status === 'BUSY' ? 'You are on a delivery. You will be available again when it ends.'
          : 'While you are online, your location is used only to show students roughly how far you are. Your switch stays on until you turn it off, even if you close the app (your last spot is used then).'}
      </p>
    </section>
  );
}

export default function Nearby() {
  const toast = useToast();
  const [phase, setPhase] = useState('asking'); // asking | ready | denied | error
  const [msg, setMsg] = useState('');
  const [data, setData] = useState(null);
  const pos = useRef(null);
  const at = useRef(0);

  const load = useCallback(async (opts = {}) => {
    try {
      if (!pos.current || Date.now() - at.current > 30000 || !opts.quiet) { pos.current = await getPosition(); at.current = Date.now(); }
      api.post('/peers/permission', { state: 'granted' }).catch(() => {});
      const { lat, lng } = pos.current;
      setData((await api.get('/peers/nearby', { params: { lat, lng } })).data);
      setPhase('ready');
    } catch (e) {
      if (e.code === 'denied') { api.post('/peers/permission', { state: 'denied' }).catch(() => {}); setPhase('denied'); setMsg(e.message); }
      else if (!opts.quiet) { setPhase('error'); setMsg(e.code ? e.message : errMsg(e)); }
      else if (e.code) toast(e.message, 'error');
    }
  }, [toast]);
  useEffect(() => { load(); }, [load]);
  useLive(load, 8000);

  return (
    <div className="wrap page">
      <div className="page-head"><div><h1>Helpers near you</h1><p className="sub">Students who are online and ready to take a delivery.</p></div></div>
      <Availability />
      {phase === 'asking' && <div className="panel np-ask"><h2>Finding helpers near you…</h2><p className="muted">Your phone will ask to share your location. GoCampus uses it only to count helpers around you. We do not save your position.</p></div>}
      {(phase === 'denied' || phase === 'error') && (
        <div className="panel np-ask">
          <h2>{phase === 'denied' ? 'Location is off' : 'Could not load'}</h2>
          <p className="muted">{msg}</p>
          <button className="btn btn-primary btn-sm" onClick={() => { setPhase('asking'); load(); }}>Try again</button>
        </div>
      )}
      {phase === 'ready' && data && (
        <>
          <section className="panel np-hero">
            <div className="np-total">{data.total}</div>
            <div>
              <h2>{data.total === 1 ? 'Delivery partner' : 'Delivery partners'} available near you</h2>
              <p className="muted">Updates by itself every few seconds.</p>
            </div>
          </section>
          <section className="panel np-bands">
            {ROWS.map(([k, label]) => (
              <div className="np-band" key={k}>
                <span>Within {label}</span>
                <div className="np-bar"><i style={{ width: `${data.counts.m5000 ? (data.counts[k] / data.counts.m5000) * 100 : 0}%` }} /></div>
                <b>{data.counts[k]}</b>
              </div>
            ))}
          </section>
          <h2 className="section-title">Closest first</h2>
          {data.peers.length === 0 ? <div className="empty"><h3>Nobody is online nearby right now</h3><p>Post a gig and the next helper who comes online will see it.</p></div>
            : data.peers.map((p, i) => (
              <div className="panel np-peer" key={p.id}>
                <Mascot size={44} color={COLORS[(p.name.charCodeAt(0) + i) % COLORS.length]} />
                <div className="np-peer-main">
                  <b>{p.name}{p.verified && <span className="np-badge">Verified</span>}</b>
                  <span className="muted">{p.college ? `${p.college} · ` : ''}{p.rating ? `${p.rating} ★` : 'New'}</span>
                </div>
                <div className="np-peer-side"><b>{p.distance}</b><span className="np-pill s-AVAILABLE">Online</span></div>
              </div>
            ))}
        </>
      )}
    </div>
  );
}
