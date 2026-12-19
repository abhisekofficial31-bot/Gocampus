import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../AuthContext';
import { useToast } from '../components/Toast';
import Sheet from '../components/Sheet';
import PeerMap from '../components/PeerMap';
import ConfirmButton from '../components/ConfirmButton';
import { useLive } from '../utils/bazaar';
import { getPosition } from '../utils/geo';

const STATUS = { AVAILABLE: 'Online', BUSY: 'Busy', OFFLINE: 'Offline', SUSPENDED: 'Suspended' };
const ago = (d) => {
  if (!d) return 'never';
  const s = Math.max(0, Math.round((Date.now() - new Date(d)) / 1000));
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`;
};

export default function AdminPeers() {
  const { user } = useAuth();
  if (!user?.isAdmin) return <Navigate to="/dashboard" replace />;
  return <Page />;
}

function Page() {
  const toast = useToast();
  const [stats, setStats] = useState(null);
  const [list, setList] = useState(null);
  const [audit, setAudit] = useState([]);
  const [f, setF] = useState({ status: '', q: '', college: '', onlineMinutes: '', staleMinutes: '' });
  const [ref, setRef] = useState(null);
  const [open, setOpen] = useState(null);

  const load = useCallback(async () => {
    try {
      const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
      if (ref) { params.refLat = ref.lat; params.refLng = ref.lng; }
      const [s, l, a] = await Promise.all([api.get('/peers/admin/stats'), api.get('/peers/admin/list', { params }), api.get('/peers/admin/audit')]);
      setStats(s.data); setList(l.data); setAudit(a.data.logs);
    } catch (e) { toast(errMsg(e), 'error'); setList({ partners: [], total: 0 }); }
  }, [f, ref, toast]);
  useEffect(() => { load(); }, [load]);
  useLive(load, 6000);

  const useMine = async () => { try { setRef(await getPosition()); toast('Distances are now from your location'); } catch (e) { toast(e.message, 'error'); } };
  const tiles = stats && [
    ['Students', stats.students], ['Delivery partners', stats.partners], ['Online', stats.online], ['Offline', stats.offline],
    ['Busy', stats.busy], ['Suspended', stats.suspended], ['Active now', stats.active],
    ['Location allowed', stats.locationGranted], ['Not allowed', stats.locationNotGranted],
  ];
  return (
    <div className="wrap page">
      <div className="page-head"><div><h1>Nearby peers</h1><p className="sub">Live availability of delivery partners. <Link to="/admin">Back to moderation</Link></p></div></div>
      <PeerMap onPick={setOpen} />
      {!stats ? <div className="skeleton" /> : <div className="ap-tiles">{tiles.map(([k, v]) => <div className="panel ap-tile" key={k}><b>{v}</b><span>{k}</span></div>)}</div>}

      <section className="panel ap-filters">
        <div className="chips">
          {['', 'AVAILABLE', 'BUSY', 'OFFLINE', 'SUSPENDED'].map((s) => (
            <button type="button" key={s} className="chip" aria-pressed={f.status === s} onClick={() => setF({ ...f, status: s })}>{s ? STATUS[s] : 'All'}</button>
          ))}
        </div>
        <div className="ap-grid">
          <input value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Name or email" aria-label="Search partners" />
          <input value={f.college} onChange={(e) => setF({ ...f, college: e.target.value })} placeholder="College" aria-label="College" />
          <input type="number" min="0" value={f.onlineMinutes} onChange={(e) => setF({ ...f, onlineMinutes: e.target.value })} placeholder="Online min (minutes)" aria-label="Online for minutes" />
          <input type="number" min="0" value={f.staleMinutes} onChange={(e) => setF({ ...f, staleMinutes: e.target.value })} placeholder="Silent for (min)" aria-label="No update for minutes" />
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={useMine}>{ref ? 'Distances from my location' : 'Show distance from my location'}</button>
      </section>

      <h2 className="section-title">Partners{list ? ` (${list.total})` : ''}</h2>
      {list === null ? <div className="skeleton" /> : list.partners.length === 0 ? <p className="muted">No partners match.</p> : list.partners.map((p) => (
        <button type="button" className="panel ap-row" key={p.id} onClick={() => setOpen(p.id)}>
          <span className="ap-av">{p.name.slice(0, 2).toUpperCase()}</span>
          <span className="ap-main">
            <b>{p.name} <i className={`np-pill s-${p.status}`}>{STATUS[p.status]}</i>{p.flagged && <i className="np-pill s-SUSPENDED">GPS flagged</i>}</b>
            <small>{p.email} · {p.college || 'no college'}</small>
            <small>Active {ago(p.lastActive)} · location {ago(p.lastLocationAt)} · permission {p.permission}{p.distanceKm != null ? ` · ${p.distanceKm} km away` : ''}</small>
          </span>
        </button>
      ))}

      <h2 className="section-title">Audit log</h2>
      <div className="panel">
        {audit.length === 0 ? <p className="muted">Nothing yet.</p> : audit.map((a) => (
          <p className="ap-log" key={a.id}><b>{a.action.replace(/_/g, ' ')}</b> by {a.admin} <span className="muted">{ago(a.at)}{a.reason ? ` · ${a.reason}` : ''}</span></p>
        ))}
      </div>
      {open && <Detail id={open} onClose={() => { setOpen(null); load(); }} />}
    </div>
  );
}

function Detail({ id, onClose }) {
  const toast = useToast();
  const [d, setD] = useState(null);
  const [reason, setReason] = useState('');
  const [exact, setExact] = useState(null);
  const load = useCallback(async () => { try { setD((await api.get(`/peers/admin/partner/${id}`)).data); } catch (e) { toast(errMsg(e), 'error'); onClose(); } }, [id, toast, onClose]);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (what) => {
    try { await api.post(`/peers/admin/partner/${id}/${what}`, { reason }); toast('Done'); setReason(''); load(); } catch (e) { toast(errMsg(e), 'error'); }
  };
  const precise = async () => {
    try {
      const r = (await api.post(`/peers/admin/partner/${id}/precise`, { reason })).data;
      setExact(r.available ? `${r.lat.toFixed(5)}, ${r.lng.toFixed(5)} (${ago(r.at)})` : 'No live position right now');
    } catch (e) { toast(errMsg(e), 'error'); }
  };
  return (
    <Sheet label="Delivery partner" onClose={onClose}>
      {!d ? <div className="skeleton" /> : (
        <div className="ap-detail">
          <h2>{d.user.name}</h2>
          <p className="muted">{d.user.email} · {d.user.college || 'no college'}</p>
          <p>Status <b>{STATUS[d.availability?.status || 'OFFLINE']}</b> · location permission <b>{d.user.permission}</b> · GPS flags <b>{d.availability?.gpsFlags || 0}</b></p>
          {d.active.length > 0 && <p>On a delivery: <b>{d.active[0].title}</b> at {d.active[0].location}</p>}
          <label className="field-label" htmlFor="ap-reason">Reason (needed to suspend, flag or see the exact position)</label>
          <input id="ap-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Write why" />
          <div className="chit-actions">
            {d.availability?.suspended
              ? <ConfirmButton onConfirm={() => act('reactivate')} confirmLabel="Tap again to reactivate">Reactivate</ConfirmButton>
              : <ConfirmButton onConfirm={() => act('suspend')} confirmLabel="Tap again to suspend">Suspend</ConfirmButton>}
            {d.availability?.flagged
              ? <ConfirmButton onConfirm={() => act('unflag')}>Clear GPS flag</ConfirmButton>
              : <ConfirmButton onConfirm={() => act('flag')}>Flag GPS</ConfirmButton>}
            <ConfirmButton onConfirm={precise} confirmLabel="Logged. Tap again">Exact position</ConfirmButton>
          </div>
          {exact && <p className="ap-exact">{exact}</p>}
          <h3>Availability history</h3>
          {d.history.map((h, i) => <p className="ap-log" key={i}><b>{STATUS[h.status]}</b> <span className="muted">{h.reason} · {ago(h.at)}</span></p>)}
          <h3>Delivery history</h3>
          {d.deliveries.length === 0 ? <p className="muted">No deliveries yet.</p> : d.deliveries.map((t) => <p className="ap-log" key={t._id}><b>{t.title}</b> ₹{t.budget} <span className="muted">{t.status}</span></p>)}
        </div>
      )}
    </Sheet>
  );
}
