// Money-back promise. Start the API with ADMIN_EMAILS=admin@test.edu PREMIUM_DAYS=0.00004 (about 3.5 seconds), then run this.
const API = process.env.API || 'http://localhost:5000/api';
let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${n} ${ok ? '' : x}`); };
async function call(method, path, token, body) {
  const res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
const stamp = Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const reg = async (n, email) => { const r = await call('POST', '/auth/register', null, { name: n, email, password: 'secret123', acceptTerms: true }); if (email !== 'admin@test.edu') await call('PUT', '/wallet/upi', r.data.token, { upiId: `u${Math.random().toString(36).slice(2, 10)}@upi` }); return { t: r.data.token, email }; };
(async () => {
  const admin = (await reg('Admin', 'admin@test.edu')).t || (await call('POST', '/auth/login', null, { email: 'admin@test.edu', password: 'secret123' })).data.token;
  const P = await reg('Poster', `pp${stamp}@t.edu`), W = await reg('Worker', `pw${stamp}@t.edu`), L = await reg('Lazy', `pl${stamp}@t.edu`);
  if (!process.env.RAZORPAY_KEY_SECRET) {
  for (const u of [W, L]) { await call('POST', '/wallet/admin/credit', admin, { email: u.email, amount: 50 }); check('premium bought', (await call('POST', '/premium/buy', u.t)).status === 201); }
  const g = (await call('POST', '/tasks', P.t, { title: 'Get notes', location: 'Library', budget: 30 })).data.task;
  check('worker accepts', (await call('PATCH', `/tasks/${g._id}/accept`, W.t)).status === 200);
  check('poster completes', (await call('PATCH', `/tasks/${g._id}/complete`, P.t)).status === 200);
  check('before the end: refund pending only for the one with no earnings',
    (await call('GET', '/premium', W.t)).data.refundPending === false && (await call('GET', '/premium', L.t)).data.refundPending === true);
  await wait(4500);
  const ls = await Promise.all([call('GET', '/premium', L.t), call('GET', '/premium', L.t)]);
  check('no earnings: 50 back exactly once', ls.reduce((n, r) => n + r.data.refunded, 0) === 50 && (await call('GET', '/wallet', L.t)).data.balance === 50);
  const ws = (await call('GET', '/premium', W.t)).data;
  check('earned: no refund, premium over', ws.refunded === 0 && !ws.active && (await call('GET', '/wallet', W.t)).data.balance === 0);
  const g2 = (await call('POST', '/tasks', P.t, { title: 'Another', location: 'Library', budget: 30 })).data.task;
  check('after it ends accepting needs premium', (await call('PATCH', `/tasks/${g2._id}/accept`, L.t)).data.code === 'premium');
  check('can buy again after the end', (await call('POST', '/premium/buy', L.t)).status === 201);
  }
  if (process.env.RAZORPAY_KEY_SECRET) {
    console.log('-- razorpay (stub orders)');
    const crypto = require('crypto'), sec = process.env.RAZORPAY_KEY_SECRET;
    const sign = (o, p) => crypto.createHmac('sha256', sec).update(`${o}|${p}`).digest('hex');
    const R = await reg('Rz', `rz${stamp}@t.edu`), R2 = await reg('Rz2', `rz2${stamp}@t.edu`);
    check('balance buying is closed when online payment is on', (await call('POST', '/premium/buy', R.t)).status === 400);
    const o = (await call('POST', '/premium/order', R.t)).data;
    check('order is Rs 50 and gives the key id', o.amount === 5000 && o.keyId === process.env.RAZORPAY_KEY_ID);
    check('forged signature refused', (await call('POST', '/premium/verify', R.t, { razorpay_order_id: o.orderId, razorpay_payment_id: 'pay_1', razorpay_signature: 'abc' })).status === 400);
    check('premium still off after forgery', (await call('GET', '/premium', R.t)).data.active === false);
    check("someone else cannot use this user's payment", (await call('POST', '/premium/verify', R2.t, { razorpay_order_id: o.orderId, razorpay_payment_id: 'pay_1', razorpay_signature: sign(o.orderId, 'pay_1') })).status === 409);
    const body = { razorpay_order_id: o.orderId, razorpay_payment_id: 'pay_1', razorpay_signature: sign(o.orderId, 'pay_1') };
    const v = await Promise.all([call('POST', '/premium/verify', R.t, body), call('POST', '/premium/verify', R.t, body)]);
    check('real signature turns premium on (once)', v.filter((x) => x.status === 201).length === 1 && (await call('GET', '/premium', R.t)).data.active === true);
    check('same payment cannot be replayed later', (await call('POST', '/premium/verify', R.t, body)).status === 409);
    check('cannot order while already premium', (await call('POST', '/premium/order', R.t)).status === 409);
  }
  console.log(failed ? `${failed} FAILED` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
