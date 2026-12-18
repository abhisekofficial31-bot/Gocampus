// Gig stay time. Start the API with ADMIN_EMAILS=admin@test.edu MIN_STAY_MINUTES=0.02, then run this.
const API = process.env.API || 'http://localhost:5000/api';
let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${n} ${ok ? '' : x}`); };
async function call(method, path, token, body) {
  const res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
const stamp = Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const reg = async (n, email) => { const r = await call('POST', '/auth/register', null, { name: n, email, password: 'secret123', acceptTerms: true }); if (email !== 'admin@test.edu') await call('PUT', '/wallet/upi', r.data.token, { upiId: `u${Math.random().toString(36).slice(2, 10)}@upi` }); return { t: r.data.token, email }; };
const gig = (t, extra = {}) => call('POST', '/tasks', t, { title: 'Chai ' + Math.random(), location: 'Canteen', budget: 20, ...extra });
(async () => {
  const admin = (await reg('Admin', 'admin@test.edu')).t || (await call('POST', '/auth/login', null, { email: 'admin@test.edu', password: 'secret123' })).data.token;
  const P = await reg('Poster', `ep${stamp}@t.edu`), H = await reg('Helper', `eh${stamp}@t.edu`);
  await call('POST', '/wallet/admin/credit', admin, { email: H.email, amount: 100 }); await call('POST', '/premium/buy', H.t);
  const mins = (g) => Math.round((new Date(g.expiresAt) - Date.now()) / 60000);
  const d = (await gig(P.t)).data.task;
  check('no choice: stays 1 hour', mins(d) === 60 || mins(d) === 59, mins(d));
  const any = (await gig(P.t, { stayMinutes: 360 })).data.task;
  check('Anytime: 6 hours', mins(any) >= 359 && mins(any) <= 360, mins(any));
  check('more than 6 hours refused', (await gig(P.t, { stayMinutes: 361 })).status === 400);
  check('0 or negative refused', (await gig(P.t, { stayMinutes: 0 })).status === 400 && (await gig(P.t, { stayMinutes: -5 })).status === 400);
  check('text refused', (await gig(P.t, { stayMinutes: 'abc' })).status === 400);
  const short = (await gig(P.t, { stayMinutes: 0.03 })).data.task;
  const list = async () => (await call('GET', '/tasks', H.t)).data.tasks;
  check('new gig is listed, newest first', (await list())[0]._id === short._id);
  check('presented with endsAt', !!(await list())[0].endsAt);
  await wait(2600);
  const after = await list();
  check('expired gig disappears for others', !after.some((t) => t._id === short._id) && after.some((t) => t._id === d._id));
  check('expired gig cannot be accepted', (await call('PATCH', `/tasks/${short._id}/accept`, H.t)).status === 409);
  const mine = (await call('GET', '/tasks/mine', P.t)).data.posted.find((t) => t._id === short._id);
  check('poster still sees it, marked expired', mine && mine.expired === true);
  check('poster can cancel an expired gig', (await call('PATCH', `/tasks/${short._id}/cancel`, P.t)).status === 200);
  check('a live gig is still accepted', (await call('PATCH', `/tasks/${d._id}/accept`, H.t)).status === 200);
  // pay button: only the poster of a finished gig gets the helper's UPI ID
  const hUpi = (await call('GET', '/wallet', H.t)).data.upiId;
  const postedBefore = JSON.stringify((await call('GET', '/tasks/mine', P.t)).data);
  check('no pay details before the gig is done', !postedBefore.includes(hUpi));
  check('poster completes', (await call('PATCH', `/tasks/${d._id}/complete`, P.t)).status === 200);
  const mine2 = (await call('GET', '/tasks/mine', P.t)).data.posted.find((t) => t._id === d._id);
  check('poster gets pay details after completion', mine2.payTo?.upi === hUpi && mine2.payTo?.name === 'Helper', JSON.stringify(mine2.payTo));
  check('helper never gets the pay details', !JSON.stringify((await call('GET', '/tasks/mine', H.t)).data).includes(hUpi));
  check('person objects never carry a UPI ID', !JSON.stringify(mine2.acceptedBy).includes('upi'));
  const raw = (await call('POST', '/auth/register', null, { name: 'NoUpi', email: `nu${stamp}@t.edu`, password: 'secret123', acceptTerms: true })).data.token;
  const g2 = (await gig(P.t)).data.task;
  check('no UPI id: cannot accept a gig', (await call('PATCH', `/tasks/${g2._id}/accept`, raw)).data.code === 'upi');
  console.log(failed ? `${failed} FAILED` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
