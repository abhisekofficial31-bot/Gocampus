import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useToast } from '../components/Toast';
import PaymentCard from '../components/PaymentCard';
import QrSheet from '../components/QrSheet';
import { notify } from '../utils/alerts';
import { useLive } from '../utils/bazaar';
import { rupees } from '../utils/upi';

export default function Chat() {
  const { taskId } = useParams();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [fail, setFail] = useState('');
  const [text, setText] = useState('');
  const [qr, setQr] = useState(false);
  const end = useRef(null);
  const seen = useRef(new Map());

  const load = useCallback(async () => {
    try {
      const d = (await api.get(`/chat/${taskId}/messages`)).data;
      // tell the helper when a payment changes
      for (const m of d.messages) {
        if (!m.payment) continue;
        const before = seen.current.get(m.payment.id);
        if (before && before !== m.payment.status && d.role === 'partner' && m.payment.status === 'PENDING') {
          toast(`Customer says they paid ${rupees(m.payment.amount)}. Check and confirm.`);
          notify('GoCampus', `Customer says they paid ${rupees(m.payment.amount)}. Please confirm.`);
        }
        seen.current.set(m.payment.id, m.payment.status);
      }
      setData(d); setFail('');
    } catch (e) { setFail(errMsg(e)); }
  }, [taskId, toast]);
  useEffect(() => { load(); }, [load]);
  useLive(load, 3000);
  useEffect(() => { const f = () => document.visibilityState === 'visible' && load(); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [load]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [data?.messages.length]);

  const send = async (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText('');
    try { await api.post(`/chat/${taskId}/messages`, { text: t }); load(); } catch (er) { toast(errMsg(er), 'error'); setText(t); }
  };

  if (fail && !data) return <div className="wrap page"><div className="empty"><h3>{fail}</h3><Link className="btn btn-primary" to="/my-tasks">Back to my gigs</Link></div></div>;
  if (!data) return <div className="wrap page"><div className="skeleton" /></div>;
  return (
    <div className="wrap page chat">
      <div className="chat-head"><Link to="/my-tasks" aria-label="Back">←</Link><div><b>{data.with}</b><small>{data.gig}</small></div></div>
      <div className="chat-list">
        {data.messages.length === 0 && <p className="muted chat-empty">Say hi. Messages here are only between you two.</p>}
        {data.messages.map((m) => m.payment
          ? <div key={m.id} className={`chat-row ${m.mine ? 'mine' : ''}`}><PaymentCard p={m.payment} role={data.role} onChange={load} /></div>
          : <div key={m.id} className={`chat-row ${m.mine ? 'mine' : ''}`}><p className="bubble">{m.text}</p></div>)}
        <div ref={end} />
      </div>
      {data.closed ? <p className="muted chat-closed">This gig is finished. The chat is read only.</p> : (
        <form className="chat-compose" onSubmit={send}>
          {data.role === 'partner' && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setQr(true)}>Send QR</button>}
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Message" aria-label="Message" />
          <button className="btn btn-primary btn-sm" disabled={!text.trim()}>Send</button>
        </form>
      )}
      {qr && <QrSheet taskId={taskId} onClose={() => setQr(false)} onSent={load} />}
    </div>
  );
}
