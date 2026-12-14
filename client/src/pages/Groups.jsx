import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useToast } from '../components/Toast';
import { Mascot, CREW } from '../components/Crew';

export function Faces({ count }) {
  const colors = [CREW.yellow, CREW.blue, CREW.green, CREW.peach];
  return <span className="faces" aria-hidden="true">{colors.slice(0, Math.min(count, 4)).map((c) => <Mascot key={c} size={30} color={c} />)}</span>;
}

export default function Groups() {
  const toast = useToast();
  const navigate = useNavigate();
  const [groups, setGroups] = useState(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setGroups((await api.get('/groups')).data.groups); }
    catch (err) { toast(errMsg(err), 'error'); setGroups([]); }
  }, [toast]);
  useEffect(() => { load(); }, [load]);

  const go = async (e, url, body) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { group } = (await api.post(url, body)).data;
      navigate(`/groups/${group._id}`);
    } catch (err) {
      toast(errMsg(err), 'error');
      setBusy(false);
    }
  };

  return (
    <div className="wrap page narrow">
      <div className="page-head greet">
        <div>
          <p className="hello">private circles 🔒</p>
          <h1>My groups</h1>
        </div>
        <Mascot size={58} color={CREW.green} />
      </div>

      {groups === null ? <div className="skeleton" /> : groups.map((g) => (
        <Link to={`/groups/${g._id}`} className="panel group-row" key={g._id}>
          <span className="ticket-icon" aria-hidden="true">🏠</span>
          <span className="group-row-text">
            <b>{g.name}</b>
            <small>{g.members.length} member{g.members.length > 1 ? 's' : ''} · {g.liveItems} up now</small>
            <Faces count={g.members.length} />
          </span>
          <span aria-hidden="true">›</span>
        </Link>
      ))}
      {groups?.length === 0 && <p className="muted">Make a group for your room, then share the code with your room mates.</p>}

      <form className="panel group-form" onSubmit={(e) => go(e, '/groups', { name })}>
        <label className="field-label" htmlFor="group-name">Create a group</label>
        <div>
          <input id="group-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Room 202" maxLength={40} minLength={2} required />
          <button className="btn btn-primary" disabled={busy}>Create</button>
        </div>
      </form>
      <form className="panel group-form" onSubmit={(e) => go(e, '/groups/join', { code })}>
        <label className="field-label" htmlFor="group-code">Got a code from a friend?</label>
        <div>
          <input id="group-code" className="code-input" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="CODE" maxLength={6} required autoCapitalize="characters" />
          <button className="btn btn-secondary" disabled={busy}>Join</button>
        </div>
      </form>
    </div>
  );
}
