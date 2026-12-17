import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import UpiSheet, { needsUpi } from '../components/UpiSheet';
import { useToast } from '../components/Toast';
import { Mascot } from '../components/Crew';
import PhotoViewer from '../components/PhotoViewer';
import ReportBox from '../components/ReportBox';
import ConfirmButton from '../components/ConfirmButton';
import { TimeLeft } from '../components/ItemTicket';
import { categoryOf, itemsChanged, useItemsChanged, useLive, useNow } from '../utils/bazaar';

export default function Item() {
  const { id } = useParams();
  const [askUpi, setAskUpi] = useState(false);
  const toast = useToast();
  const navigate = useNavigate();
  const [item, setItem] = useState(null);
  const [gone, setGone] = useState('');
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState(false);
  const now = useNow();

  const [wallet, setWallet] = useState(null);
  const [pay, setPay] = useState('');
  const load = useCallback(async (o) => {
    try {
      setItem((await api.get(`/items/${id}`)).data.item);
    } catch (err) {
      if (!o?.quiet || err.response?.status === 404) setGone(errMsg(err));
    }
    api.get('/wallet').then((r) => setWallet(r.data)).catch(() => {});
  }, [id]);
  useEffect(() => { load(); }, [load]);
  useLive(load, 4000);
  useItemsChanged(load);

  if (gone) {
    return (
      <div className="wrap page">
        <div className="empty">
          <h3>{gone}</h3>
          <Link to="/bazaar" className="btn btn-primary">Back to the Bazaar</Link>
        </div>
      </div>
    );
  }
  if (!item) return <div className="wrap page"><div className="skeleton" /></div>;

  const cat = categoryOf(item.category);
  const wanted = item.kind === 'wanted';
  const open = item.left > 0 && new Date(item.expiresAt) > now;
  const count = Math.min(qty, item.left || 1);
  const total = item.price * count;
  const canBalance = (wallet?.balance ?? 0) >= total;
  const canUpi = !!item.owner?.hasUpi;
  const way = pay || (canUpi ? 'upi' : 'balance');

  const order = async () => {
    setBusy(true);
    try {
      const res = await api.post(`/items/${item._id}/order`, { qty: count, pay: way });
      itemsChanged();
      navigate('/my-tasks?tab=' + (wanted ? 'selling' : 'bought'), { state: { fresh: res.data.order._id } });
    } catch (err) {
      if (needsUpi(err)) setAskUpi(true);
      else { toast(errMsg(err), 'error'); load(); }
      setBusy(false);
    }
  };
  const cancel = async () => {
    try {
      await api.delete(`/items/${item._id}`);
      itemsChanged();
      toast('Post cancelled.');
      navigate('/bazaar');
    } catch (err) {
      toast(errMsg(err), 'error');
    }
  };

  return (
    <div className="wrap page item-page">
      <div className="item-hero">
        <div className="item-hero-top">
          <button type="button" className="chip" onClick={() => navigate(-1)}>← back</button>
          <TimeLeft item={item} now={now} />
        </div>
        <span aria-hidden="true">{cat.icon}</span>
      </div>

      <div className="item-title">
        <h1>{wanted && 'Wanted: '}{item.title}</h1>
        <strong>₹{item.price}</strong>
      </div>
      {item.description && <p className="item-desc">{item.description}</p>}
      <p className="item-meta">{!wanted && `${item.left} left · `}{item.group ? `🔒 only ${item.group.name}` : '🌍 whole campus'}</p>

      {!wanted && item.photoCount > 0 && (
        <div className="panel photo-box">
          {Array.from({ length: item.photoCount }, (_, i) => <i key={i} aria-hidden="true">👁</i>)}
          <div>
            <b>{item.photoCount} photo{item.photoCount > 1 ? 's' : ''}</b>
            <button type="button" className="view-image" onClick={() => setViewing(true)}>👁 view image</button>
          </div>
        </div>
      )}

      <div className="panel person">
        <Mascot size={46} />
        <div>
          <b>{item.mine ? 'You' : item.owner?.name}{item.owner?.rating > 0 && ` · ⭐ ${item.owner.rating}`}</b>
          <span>{[item.hostel && `📍 ${item.hostel}${item.mine && item.room ? `, room ${item.room}` : ''}`, item.timing].filter(Boolean).join(' · ') || '📍 Details after you buy'}</span>
        </div>
      </div>

      {item.mine ? (
        <div className="item-own">
          <Link to="/my-tasks?tab=selling" className="btn btn-primary btn-block">See my posts and orders</Link>
          <ConfirmButton onConfirm={cancel} confirmLabel="Tap again to cancel">Cancel this post</ConfirmButton>
        </div>
      ) : (
        <>
          {!wanted && (
            <fieldset className="field">
              <legend className="field-label">How will you pay?</legend>
              <div className="audience">
                <label>
                  <input type="radio" name="pay" checked={way === 'balance'} onChange={() => setPay('balance')} />
                  <span><i aria-hidden="true">💰</i><b>Balance</b><small>{wallet ? `₹${wallet.balance} in your balance${canBalance ? '' : ' (not enough)'}` : '…'}</small></span>
                </label>
                <label className={canUpi ? '' : 'off'}>
                  <input type="radio" name="pay" disabled={!canUpi} checked={way === 'upi'} onChange={() => setPay('upi')} />
                  <span><i aria-hidden="true">📲</i><b>UPI</b>{!canUpi && <small>this seller has no UPI ID</small>}</span>
                </label>
              </div>
            </fieldset>
          )}
          <div className="buy-bar">
            {!wanted && (
              <div className="counter">
                <button type="button" onClick={() => setQty(Math.max(1, count - 1))} aria-label="One less">−</button>
                <b aria-live="polite">{count}</b>
                <button type="button" onClick={() => setQty(Math.min(item.left, count + 1))} aria-label="One more">+</button>
              </div>
            )}
            <button type="button" className="btn btn-primary" disabled={busy || !open || (!wanted && ((way === 'balance' && !canBalance) || (way === 'upi' && !canUpi)))} onClick={order}>
              {!open ? 'No longer available' : busy ? 'One moment…' : wanted ? 'I have it 🙌' : `I’ll buy it · ₹${total}`}
            </button>
          </div>
          <ReportBox itemId={item._id} onDone={() => navigate('/bazaar')} />
        </>
      )}
      {viewing && <PhotoViewer item={item} onClose={() => setViewing(false)} />}
      {askUpi && <UpiSheet onClose={() => setAskUpi(false)} onSaved={async () => { setAskUpi(false); toast('UPI ID saved.'); await order(); }} />}
    </div>
  );
}
