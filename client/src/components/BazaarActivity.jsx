import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useToast } from './Toast';
import ConfirmButton from './ConfirmButton';
import ReportBox from './ReportBox';
import PhotoViewer from './PhotoViewer';
import { Mascot } from './Crew';
import { TimeLeft, PhotoButton } from './ItemTicket';
import { categoryOf, itemsChanged, upiLink, useItemsChanged, useLive, useNow } from '../utils/bazaar';

const STATUS = { delivered: 'done ✅', cancelled: 'cancelled' };

const Icon = ({ category }) => {
  const c = categoryOf(category);
  return <span className="ticket-icon" style={{ background: c.color }} aria-hidden="true">{c.icon}</span>;
};

// One deal between two people
function Order({ order, act, reload }) {
  const open = order.status === 'reserved';
  const name = order.other?.name?.split(' ')[0] || 'Deleted user';
  return (
    <article className={`panel deal ${open ? 'open' : ''}`} aria-label={order.title}>
      <div className="deal-top">
        <Icon category={order.category} />
        <div>
          <b>{order.title} × {order.qty}</b>
          <small>{order.iSell ? `${name} is waiting` : `from ${name}`} · ₹{order.price * order.qty}</small>
          <span className={`timer ${open ? '' : 'over'}`}>{open ? (order.iSell ? 'new order 🔔' : 'go pick it up') : STATUS[order.status]}</span>
        </div>
      </div>
      <p className="pay-line">
        {order.pay === 'balance' && (order.iSell
          ? (order.status === 'delivered' ? `💰 ₹${order.total} added to your balance` : `💰 Paid from balance. ₹${order.total} reaches you when you mark it delivered.`)
          : `💰 Paid ₹${order.total} from your balance${order.status === 'cancelled' ? ' (refunded)' : ''}`)}
        {order.pay === 'upi' && (order.iSell ? `📲 ${name} pays ₹${order.total} by UPI. Check your UPI app.` : `📲 Pay ₹${order.total} by UPI`)}
      </p>
      {open && order.payTo && (
        <a className="btn btn-primary btn-sm btn-block" href={upiLink(order.payTo, order.total, order.title)}>Pay ₹{order.total} with UPI 📲</a>
      )}
      {open && order.payTo && <p className="muted small">UPI ID: {order.payTo.upi}. If your UPI app does not open, pay to this ID.</p>}
      {open && (
        <>
          <div className="pickup">
            {order.hostel && <span>{order.hostel}</span>}
            {order.room && <strong>Room {order.room}</strong>}
            {order.timing && <small>{order.timing}</small>}
          </div>
          <div className="deal-actions">
            {order.other?.phone && <a className="btn btn-secondary btn-sm" href={`tel:${order.other.phone}`}>📞 Call {name}</a>}
            {order.iSell && <button type="button" className="btn btn-primary btn-sm" onClick={() => act(() => api.patch(`/items/orders/${order._id}/delivered`), 'Marked as delivered.')}>Mark delivered ✅</button>}
            <ConfirmButton onConfirm={() => act(() => api.patch(`/items/orders/${order._id}/cancel`), 'Order cancelled.')} confirmLabel="Tap again to cancel">Cancel order</ConfirmButton>
          </div>
        </>
      )}
      <ReportBox itemId={order.item} onDone={reload} />
    </article>
  );
}

export default function BazaarActivity({ tab, fresh }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [viewing, setViewing] = useState(null);
  const now = useNow(15000);

  const load = useCallback(async (o) => {
    try { setData((await api.get('/items/mine')).data); }
    catch (err) { if (!o?.quiet) { toast(errMsg(err), 'error'); setData((cur) => cur || { items: [], selling: [], buying: [] }); } }
  }, [toast]);
  useEffect(() => { load(); }, [load]);
  useLive(load, 3000);
  useItemsChanged(load);

  const act = async (call, message) => {
    try { await call(); toast(message); } catch (err) { toast(errMsg(err), 'error'); }
    await load();
    itemsChanged();
  };

  if (!data) return <div className="skeleton" />;
  const orders = tab === 'selling' ? data.selling : data.buying;
  const posts = tab === 'selling' ? data.items : [];
  const celebrate = fresh && orders.some((o) => o._id === fresh && o.status === 'reserved');

  return (
    <div className="activity">
      {celebrate && (
        <div className="yours">
          <Mascot size={90} mood="wow" />
          <h2>{tab === 'bought' ? 'it’s yours!' : 'deal on!'}</h2>
        </div>
      )}
      {orders.map((o) => <Order key={o._id} order={o} act={act} reload={load} />)}
      {posts.map((i) => (
        <article className="panel deal" key={i._id} aria-label={i.title}>
          <div className="deal-top">
            <Icon category={i.category} />
            <div>
              <b><Link to={`/item/${i._id}`}>{i.kind === 'wanted' && 'Wanted: '}{i.title}</Link></b>
              <small>₹{i.price} · {i.left} of {i.qty} left{i.group && ` · ${i.group.name}`}</small>
              <span><TimeLeft item={i} now={now} /> <PhotoButton item={i} onClick={setViewing} /></span>
            </div>
          </div>
          <div className="deal-actions">
            {i.left > 0 && (
              <button type="button" className="btn btn-yellow btn-sm" onClick={() => act(() => api.post(`/items/${i._id}/extend`, { minutes: 60 }), 'Up for another hour.')}>
                {new Date(i.expiresAt) > now ? 'Reset to 1 hr' : 'Put up again'}
              </button>
            )}
            <ConfirmButton onConfirm={() => act(() => api.delete(`/items/${i._id}`), 'Post removed.')} confirmLabel="Tap again to remove">Remove</ConfirmButton>
          </div>
        </article>
      ))}
      {orders.length === 0 && posts.length === 0 && (
        <div className="empty">
          <h3>{tab === 'selling' ? 'You have nothing up' : 'You haven’t bought anything yet'}</h3>
          <Link to={tab === 'selling' ? '/sell' : '/bazaar'} className="btn btn-primary">{tab === 'selling' ? 'Sell something' : 'Open the Bazaar'}</Link>
        </div>
      )}
      {viewing && <PhotoViewer item={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
