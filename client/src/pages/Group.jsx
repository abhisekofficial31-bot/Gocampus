import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useToast } from '../components/Toast';
import { Mascot, CREW } from '../components/Crew';
import ItemTicket from '../components/ItemTicket';
import PhotoViewer from '../components/PhotoViewer';
import ConfirmButton from '../components/ConfirmButton';
import { useItemsChanged, useNow } from '../utils/bazaar';
import { Faces } from './Groups';

export default function Group() {
  const { id } = useParams();
  const toast = useToast();
  const navigate = useNavigate();
  const [group, setGroup] = useState(null);
  const [items, setItems] = useState([]);
  const [kind, setKind] = useState('sale');
  const [viewing, setViewing] = useState(null);
  const now = useNow();

  const load = useCallback(async () => {
    try {
      const [g, list] = await Promise.all([api.get(`/groups/${id}`), api.get('/items', { params: { group: id } })]);
      setGroup(g.data.group);
      setItems(list.data.items);
    } catch (err) {
      toast(errMsg(err), 'error');
      navigate('/groups', { replace: true });
    }
  }, [id, toast, navigate]);
  useEffect(() => {
    load();
    const poll = setInterval(() => { if (!document.hidden) load(); }, 45000);
    return () => clearInterval(poll);
  }, [load]);
  useItemsChanged(load);

  if (!group) return <div className="wrap page"><div className="skeleton" /></div>;

  const text = `Join my GoCampus group “${group.name}” with code ${group.code}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(group.code); toast('Code copied.'); } catch { toast(`The code is ${group.code}`); }
  };
  const act = async (call) => {
    try { await call(); await load(); } catch (err) { toast(errMsg(err), 'error'); }
  };
  const leave = async () => {
    try { await api.post(`/groups/${id}/leave`); toast('You left the group.'); navigate('/groups'); } catch (err) { toast(errMsg(err), 'error'); }
  };
  const visible = items.filter((i) => i.kind === kind && new Date(i.expiresAt) > now);

  return (
    <div className="wrap page narrow">
      <Link to="/groups" className="chip">← groups</Link>
      <section className="group-head">
        <div>
          <h1>{group.name}</h1>
          <p>{group.members.map((m) => (m.me ? 'you' : m.name.split(' ')[0])).join(', ')}</p>
        </div>
        <Faces count={group.members.length} />
      </section>

      <section className="panel invite" aria-label="Invite">
        <span>invite code</span>
        <strong>{group.code}</strong>
        <div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={copy}>Copy</button>
          <a className="btn btn-yellow btn-sm" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a>
        </div>
      </section>

      <div className="tabs" role="tablist" aria-label="Group posts">
        <button role="tab" aria-selected={kind === 'sale'} onClick={() => setKind('sale')}>For sale</button>
        <button role="tab" aria-selected={kind === 'wanted'} onClick={() => setKind('wanted')}>Wanted 🙋</button>
      </div>

      {visible.length === 0 ? (
        <div className="empty">
          <Mascot size={70} mood="sleep" color={CREW.green} />
          <h3>Nothing up right now</h3>
        </div>
      ) : (
        <div className="ticket-grid">
          {visible.map((i) => <ItemTicket key={i._id} item={i} now={now} onPhotos={setViewing} />)}
        </div>
      )}
      <Link to={`/sell?group=${group._id}${kind === 'wanted' ? '&kind=wanted' : ''}`} className="btn btn-primary btn-block">＋ Post in {group.name}</Link>

      <details className="panel members">
        <summary>Members ({group.members.length})</summary>
        <ul>
          {group.members.map((m) => (
            <li key={m._id}>
              <span>{m.name}{m.me && ' (you)'}</span>
              {group.isOwner && !m.me && (
                <ConfirmButton onConfirm={() => act(() => api.delete(`/groups/${id}/members/${m._id}`))} confirmLabel="Tap again to remove">Remove</ConfirmButton>
              )}
            </li>
          ))}
        </ul>
        <ConfirmButton onConfirm={leave} confirmLabel="Tap again to leave">Leave group</ConfirmButton>
      </details>
      {viewing && <PhotoViewer item={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
