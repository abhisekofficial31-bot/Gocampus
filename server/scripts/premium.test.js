// Money-back promise. Start the API with ADMIN_EMAILS=admin@test.edu PREMIUM_DAYS=0.00004 (about 3.5 seconds), then run this.
const API = process.env.API || 'http://localhost:5000/api';
let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${n} ${ok ? '' : x}`); };
async function call(method, path, token, body) {
  const res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
const stamp = Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const reg = async (n, email) => { const r = await call('POST', '/auth/register', null, { name: n, email, password: 'secret123', acceptTerms: true }); return { t: r.data.token, email }; };
(async () => {
  const admin = (await reg('Admin', 'admin@test.edu')).t || (await call('POST', '/auth/login', null, { email: 'admin@test.edu', password: 'secret123' })).data.token;
  const P = await reg('Poster', `pp${stamp}@t.edu`), W = await reg('Worker', `pw${stamp}@t.edu`), L = await reg('Lazy', `pl${stamp}@t.edu`);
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
  console.log(failed ? `${failed} FAILED` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
