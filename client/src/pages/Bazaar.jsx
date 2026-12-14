import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useToast } from '../components/Toast';
import { Mascot, CREW } from '../components/Crew';
import ItemTicket from '../components/ItemTicket';
import PhotoViewer from '../components/PhotoViewer';
import { CATEGORIES, categoryOf, useItemsChanged, useNow } from '../utils/bazaar';

export default function Bazaar() {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [category, setCategory] = useState('');
  const [kind, setKind] = useState('sale');
  const [search, setSearch] = useState('');
  const [viewing, setViewing] = useState(null);
  const now = useNow();

  const load = useCallback(async () => {
    try {
      setItems((await api.get('/items')).data.items);
    } catch (err) {
      toast(errMsg(err), 'error');
      setItems([]);
    }
  }, [toast]);
  useEffect(() => {
    load();
    const poll = setInterval(() => { if (!document.hidden) load(); }, 45000);
    return () => clearInterval(poll);
  }, [load]);
  useItemsChanged(load);

  const q = search.trim().toLowerCase();
  const visible = (items || []).filter(
    (i) => i.kind === kind && (!category || i.category === category) && (!q || `${i.title} ${i.description} ${i.hostel}`.toLowerCase().includes(q)) && new Date(i.expiresAt) > now
  );
  const newest = !q && !category && kind === 'sale' ? visible.find((i) => !i.mine) : undefined;
  const rest = visible.filter((i) => i !== newest);

  return (
    <div className="wrap page bazaar">
      <div className="page-head greet">
        <div>
          <p className="hello">campus bazaar 🛍️</p>
          <h1>Steal the deal 👀</h1>
        </div>
        <Mascot size={58} mood="cool" color={CREW.peach} />
      </div>

      <div className="bazaar-actions">
        <Link to="/groups" className="btn btn-secondary btn-sm">🔒 My groups</Link>
        <Link to="/sell" className="btn btn-yellow btn-sm">＋ Sell something</Link>
      </div>

      {newest && (
        <section className="featured" aria-label="Just dropped">
          <div className="featured-copy">
            <span className="flag">🔥 just dropped</span>
            <h2>{newest.title}</h2>
            <p>{newest.hostel} · by {newest.owner?.name}</p>
          </div>
          <span className="featured-emoji" aria-hidden="true">{categoryOf(newest.category).icon}</span>
          <div className="featured-actions">
            <strong>₹{newest.price}</strong>
            <Link to={`/item/${newest._id}`} className="btn btn-yellow btn-sm">Buy now</Link>
          </div>
        </section>
      )}

      <input className="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search chips, books, cycle…" aria-label="Search the Bazaar" />

      <div className="cats" role="group" aria-label="Category">
        {[{ key: '', label: 'all', icon: '✨', color: '#fff' }, ...CATEGORIES].map((c) => (
          <button type="button" key={c.key} aria-pressed={category === c.key} onClick={() => setCategory(c.key)}>
            <span style={{ background: c.color }} aria-hidden="true">{c.icon}</span>
            {c.label}
          </button>
        ))}
      </div>

      <div className="tabs" role="tablist" aria-label="Bazaar">
        <button role="tab" aria-selected={kind === 'sale'} onClick={() => setKind('sale')}>For sale</button>
        <button role="tab" aria-selected={kind === 'wanted'} onClick={() => setKind('wanted')}>Wanted 🙋</button>
      </div>

      {items === null ? (
        <div className="skeleton" />
      ) : visible.length === 0 ? (
        <div className="empty">
          <Mascot size={76} mood="sleep" color={CREW.green} />
          <h3>{kind === 'sale' ? 'Nothing for sale right now' : 'Nobody is looking for anything'}</h3>
          <p>Posts stay up for at most an hour, so check back or put something up yourself.</p>
          <Link to={kind === 'sale' ? '/sell' : '/sell?kind=wanted'} className="btn btn-primary">{kind === 'sale' ? 'Sell something' : 'Ask for something'}</Link>
        </div>
      ) : (
        <div className="ticket-grid">
          {rest.map((i) => <ItemTicket key={i._id} item={i} now={now} onPhotos={setViewing} />)}
        </div>
      )}
      {viewing && (
        <PhotoViewer item={viewing} onClose={() => setViewing(null)} action={<Link to={`/item/${viewing._id}`} className="btn btn-primary btn-sm">₹{viewing.price}</Link>} />
      )}
    </div>
  );
}
