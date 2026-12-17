// Tester-style checks: bad input, other people's data, double clicks, money edge cases.
// Start the API with ADMIN_EMAILS=admin@test.edu, then: node server/scripts/attack.test.js
const API = process.env.API || 'http://localhost:5000/api';
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name} ${ok ? '' : extra}`); };
async function call(method, path, token, body, raw) {
  const res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: raw ?? (body ? JSON.stringify(body) : undefined) });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, raw: JSON.stringify(data) };
}
const stamp = Date.now();
const reg = async (name, email, extra = {}) => { const r = await call('POST', '/auth/register', null, { name, email, password: 'secret123', acceptTerms: true, ...extra }); if (r.data?.token && email !== 'admin@test.edu' && !extra.noUpi) await call('PUT', '/wallet/upi', r.data.token, { upiId: `u${Math.random().toString(36).slice(2, 10)}@upi` }); return r; };
const user = async (n, phone = '') => { const r = await reg(n, `at${n}${stamp}@t.edu`, { phone }); return { t: r.data.token, id: r.data.user?._id, email: `at${n}${stamp}@t.edu` }; };
const sale = { title: 'Chips', description: 'x', price: 20, qty: 5, category: 'snacks', hostel: 'H7', room: '214', minutes: 60, photos: [] };
const BAD_ID = 'not-an-id';

(async () => {
  const A = await user('A', '9000000021'), B = await user('B', '9000000022'), C = await user('C', '9000000023');
  const admin = (await reg('Admin', 'admin@test.edu')).data.token || (await call('POST', '/auth/login', null, { email: 'admin@test.edu', password: 'secret123' })).data.token;

  console.log('-- sign up and login');
  check('short password refused', (await reg('X', `x1${stamp}@t.edu`, { password: '123' })).status === 400);
  check('bad email refused', (await reg('X', 'nope')).status === 400);
  check('terms required', (await reg('X', `x2${stamp}@t.edu`, { acceptTerms: false })).status === 400);
  check('bad phone refused', (await reg('X', `x3${stamp}@t.edu`, { phone: '12ab' })).status === 400);
  check('duplicate email refused', (await reg('Dup', A.email)).status === 409);
  check('email case does not make a second account', (await reg('Dup', A.email.toUpperCase())).status === 409);
  check('object instead of text is refused', (await call('POST', '/auth/login', null, { email: { $ne: '' }, password: { $ne: '' } })).status === 400);
  check('wrong password refused', (await call('POST', '/auth/login', null, { email: A.email, password: 'wrong' })).status === 401);
  check('broken JSON gives 400 not 500', (await call('POST', '/auth/login', null, null, '{bad')).status === 400);
  check('no token refused', (await call('GET', '/items')).status === 401);
  check('fake token refused', (await call('GET', '/items', 'abc.def.ghi')).status === 401);
  check('password never returned', !(await call('GET', '/auth/me', A.t)).raw.includes('password'));
  check('script in name is not a crash', (await reg('<script>alert(1)</script>', `x4${stamp}@t.edu`)).status === 201);

  console.log('-- tasks');
  const post = (t, b = {}) => call('POST', '/tasks', t, { title: 'Get notes', description: 'd', location: 'Library', budget: 50, urgency: 'low', ...b });
  check('zero budget refused', (await post(A.t, { budget: 0 })).status === 400);
  check('text budget refused', (await post(A.t, { budget: 'abc' })).status === 400);
  check('huge budget refused', (await post(A.t, { budget: 999999 })).status === 400);
  check('bad urgency refused', (await post(A.t, { urgency: 'now!!' })).status === 400);
  check('empty title refused', (await post(A.t, { title: '   ' })).status === 400);
  check('huge title refused', (await post(A.t, { title: 'x'.repeat(500) })).status === 400);
  const task = (await post(A.t)).data.task;
  check('task is posted', !!task?._id);
  console.log('-- gigs premium');
  const noPrem = await call('PATCH', `/tasks/${task._id}/accept`, B.t);
  check('accept without premium: 402 premium', noPrem.status === 402 && noPrem.data.code === 'premium');
  check('everyone can still see and post gigs', (await call('GET', '/tasks', B.t)).raw.includes('Get notes'));
  check('buy premium without balance: 402', (await call('POST', '/premium/buy', B.t)).status === 402);
  check('admin gives B 120', (await call('POST', '/wallet/admin/credit', admin, { email: B.email, amount: 120 })).status === 200);
  const buys = await Promise.all([call('POST', '/premium/buy', B.t), call('POST', '/premium/buy', B.t)]);
  check('double click buys once', buys.filter((r) => r.status === 201).length === 1);
  const st = (await call('GET', '/premium', B.t)).data;
  check('premium active 30 days, balance 70', st.active && st.balance === 70 && Math.round((new Date(st.until) - Date.now()) / 864e5) === 30, JSON.stringify(st));
  check('buying again while active refused', (await call('POST', '/premium/buy', B.t)).status === 409);
  check('refund shown as pending while earnings are 0', st.refundPending === true);
  await call('POST', '/wallet/admin/credit', admin, { email: A.email, amount: 50 });
  await call('POST', '/premium/buy', A.t);
  await call('POST', '/wallet/admin/credit', admin, { email: C.email, amount: 50 });
  await call('POST', '/premium/buy', C.t);
  check('bad id gives 4xx not 500', (await call('PATCH', `/tasks/${BAD_ID}/accept`, B.t)).status < 500);
  check('own task cannot be accepted', (await call('PATCH', `/tasks/${task._id}/accept`, A.t)).status === 409);
  const acc = await Promise.all([B, C].map((u) => call('PATCH', `/tasks/${task._id}/accept`, u.t)));
  check('two helpers racing: exactly one wins', acc.filter((r) => r.status === 200).length === 1);
  const winner = acc[0].status === 200 ? B : C, loser = winner === B ? C : B;
  check('helper cannot complete', (await call('PATCH', `/tasks/${task._id}/complete`, winner.t)).status === 409);
  check('stranger cannot complete or release', (await call('PATCH', `/tasks/${task._id}/complete`, loser.t)).status === 409 && (await call('PATCH', `/tasks/${task._id}/release`, loser.t)).status === 409);
  check('cannot cancel an accepted task', (await call('PATCH', `/tasks/${task._id}/cancel`, A.t)).status === 409);
  check('unknown action refused', (await call('PATCH', `/tasks/${task._id}/delete`, A.t)).status === 404);
  check('helper phone only after accept, to the two people', (await call('GET', '/tasks/mine', A.t)).raw.includes(winner === B ? '9000000022' : '9000000023') && !(await call('GET', '/tasks/mine', loser.t)).raw.includes('9000000021'));
  check('review before complete refused', (await call('POST', '/reviews', A.t, { taskId: task._id, rating: 5 })).status === 409);
  check('poster completes', (await call('PATCH', `/tasks/${task._id}/complete`, A.t)).status === 200);
  check('rating 0 / 6 / 2.5 refused', (await call('POST', '/reviews', A.t, { taskId: task._id, rating: 0 })).status === 400 && (await call('POST', '/reviews', A.t, { taskId: task._id, rating: 6 })).status === 400 && (await call('POST', '/reviews', A.t, { taskId: task._id, rating: 2.5 })).status === 400);
  check('helper cannot review themselves', (await call('POST', '/reviews', winner.t, { taskId: task._id, rating: 5 })).status === 409);
  const rv = await Promise.all([1, 2].map(() => call('POST', '/reviews', A.t, { taskId: task._id, rating: 5 })));
  check('double review click: only one counts', rv.filter((r) => r.status === 201).length === 1);
  const me = (await call('GET', '/auth/me', winner.t)).data;
  check('helper stats updated', (me.user || me).totalTasks === 1 && ((me.user || me).earnings === 50), JSON.stringify(me).slice(0, 200));

  console.log('-- bazaar input');
  const mk = (t, b = {}) => call('POST', '/items', t, { ...sale, ...b });
  check('price 0 / text / huge refused', (await mk(A.t, { price: 0 })).status === 400 && (await mk(A.t, { price: 'x' })).status === 400 && (await mk(A.t, { price: 10 ** 7 })).status === 400);
  check('qty 0 / 2.5 / 500 refused', (await mk(A.t, { qty: 0 })).status === 400 && (await mk(A.t, { qty: 2.5 })).status === 400 && (await mk(A.t, { qty: 500 })).status === 400);
  check('bad category refused', (await mk(A.t, { category: 'guns' })).status === 400);
  check('no hostel on campus refused', (await mk(A.t, { hostel: '' })).status === 400);
  check('minutes 0 / -5 / text refused', (await mk(A.t, { minutes: 0 })).status === 400 && (await mk(A.t, { minutes: -5 })).status === 400 && (await mk(A.t, { minutes: 'a' })).status === 400);
  check('30 minutes is not on the list but 15/30/45/60 are', (await mk(A.t, { minutes: 20 })).status === 400);
  check('group id as object refused', (await mk(A.t, { group: { $ne: null } })).status < 500);
  check('rude text refused', (await mk(A.t, { description: 'fuck' })).status === 400);
  check('alcohol in the details refused', (await mk(A.t, { description: 'cheap beer' })).status === 400);
  check('4 photos refused', (await mk(A.t, { photos: Array(4).fill('data:image/jpeg;base64,/9j/AAAA') })).status === 400);
  check('SVG photo refused', (await mk(A.t, { photos: ['data:image/svg+xml;base64,PHN2Zz4='] })).status === 400);
  check('items bad id 4xx', (await call('GET', `/items/${BAD_ID}`, A.t)).status < 500 && (await call('POST', `/items/${BAD_ID}/order`, B.t, { qty: 1, pay: 'upi' })).status < 500 && (await call('DELETE', `/items/${BAD_ID}`, A.t)).status < 500);
  const it = (await mk(A.t)).data.item;
  check('item up', !!it?._id);
  check('others cannot delete or extend it', (await call('DELETE', `/items/${it._id}`, B.t)).status >= 400 && (await call('POST', `/items/${it._id}/extend`, B.t, { minutes: 15 })).status >= 400);
  check('extend never goes past 1 hour from now', (await call('POST', `/items/${it._id}/extend`, A.t, { minutes: 60 })).data.item?.expiresAt && (new Date((await call('GET', `/items/${it._id}`, A.t)).data.item.expiresAt) - Date.now()) <= 3600000 + 5000);
  check('11th post refused', await (async () => { let last; for (let i = 0; i < 10; i++) last = await mk(A.t, { title: `Bulk ${i}` }); return last.status === 429; })());

  console.log('-- money');
  const A0 = A; A.t = (await user('S', '9000000024')).t; // fresh seller: the earlier one is at the 10-post limit
  await call('PUT', '/wallet/upi', A.t, { upiId: 'a@okbank' });
  await call('POST', '/wallet/admin/credit', admin, { email: B.email, amount: 100 });
  const w = async (u) => (await call('GET', '/wallet', u.t)).data.balance;
  const it2 = (await mk(A.t, { title: 'Pens', price: 30, qty: 10 })).data.item;
  const b0 = await w(B), can = Math.min(4, Math.floor(b0 / 30));
  const race = await Promise.all([1, 2, 3, 4].map(() => call('POST', `/items/${it2._id}/order`, B.t, { qty: 1, pay: 'balance' })));
  const okN = race.filter((r) => r.status === 201).length;
  check('4 clicks at once buy only what the balance allows', okN === can && (await w(B)) === b0 - 30 * can, `ok=${okN} bal=${await w(B)}`);
  check('balance never negative via withdraw race', await (async () => {
    await call('PUT', '/wallet/upi', B.t, { upiId: 'b@upi' });
    const rem = await w(B);
    const r = await Promise.all([1, 2, 3].map(() => call('POST', '/wallet/withdraw', B.t, { amount: rem })));
    return r.filter((x) => x.status === 201).length === 1 && (await w(B)) === 0;
  })());
  check('withdraw 0 / -5 / text / NaN refused', (await call('POST', '/wallet/withdraw', B.t, { amount: 0 })).status === 400 && (await call('POST', '/wallet/withdraw', B.t, { amount: -5 })).status === 400 && (await call('POST', '/wallet/withdraw', B.t, { amount: 'x' })).status === 400);
  check('credit: negative / huge refused', (await call('POST', '/wallet/admin/credit', admin, { email: B.email, amount: -50 })).status === 400 && (await call('POST', '/wallet/admin/credit', admin, { email: B.email, amount: 10 ** 9 })).status === 400);
  check('user cannot credit themselves', (await call('POST', '/wallet/admin/credit', B.t, { email: B.email, amount: 50 })).status === 403 && (await call('PATCH', '/wallet/admin/withdrawals/x', B.t, { action: 'paid' })).status === 403);
  const ords = race.filter((r) => r.status === 201).map((r) => r.data.order);
  check('seller cannot cancel-then-keep money: cancel refunds once', await (async () => {
    const before = await w(B);
    const r = await Promise.all([1, 2].map(() => call('PATCH', `/items/orders/${ords[0]._id}/cancel`, B.t)));
    return r.filter((x) => x.status === 200).length === 1 && (await w(B)) === before + 30;
  })());
  check('cancel after delivered refused, no refund', await (async () => {
    await call('PATCH', `/items/orders/${ords[1]._id}/delivered`, A.t);
    const before = await w(B);
    return (await call('PATCH', `/items/orders/${ords[1]._id}/cancel`, B.t)).status === 409 && (await w(B)) === before && (await w(A)) === 30;
  })());
  check('removing a post keeps an open order alive, and the buyer can still cancel for a refund', await (async () => {
    const before = await w(B);
    await call('DELETE', `/items/${it2._id}`, A.t);
    if ((await w(B)) !== before) return false;
    return (await call('PATCH', `/items/orders/${ords[2]._id}/cancel`, B.t)).status === 200 && (await w(B)) === before + 30;
  })());
  check('banned/blocked buyer cannot buy', await (async () => {
    const it3 = (await mk(A.t, { title: 'Cap', price: 5, qty: 1 })).data.item;
    await call('POST', '/blocks', A.t, { itemId: (await mk(B.t, { title: 'Bpost' })).data.item._id });
    return (await call('POST', `/items/${it3._id}/order`, B.t, { qty: 1, pay: 'balance' })).status === 409;
  })());
  check('delete account blocked while balance > 0', await (async () => {
    await call('POST', '/wallet/admin/credit', admin, { email: C.email, amount: 5 });
    return (await call('DELETE', '/auth/me', C.t, { password: 'secret123' })).status === 400;
  })());

  console.log('-- groups');
  const g = (await call('POST', '/groups', A.t, { name: 'Room 1' })).data.group;
  check('empty group name refused', (await call('POST', '/groups', A.t, { name: ' ' })).status === 400);
  check('wrong code refused, lower case code works', (await call('POST', '/groups/join', B.t, { code: 'ZZZZZZ' })).status === 404 && (await call('POST', '/groups/join', B.t, { code: g.code.toLowerCase() })).status === 200);
  check('joining twice does not duplicate', (await call('GET', `/groups/${g._id}`, A.t)).data.group.members.length === 2 && (await call('POST', '/groups/join', B.t, { code: g.code })).status === 200 && (await call('GET', `/groups/${g._id}`, A.t)).data.group.members.length === 2);
  check('non member cannot read or remove', (await call('GET', `/groups/${g._id}`, C.t)).status === 404 && (await call('DELETE', `/groups/${g._id}/members/${B.id}`, B.t)).status === 403);
  check('owner cannot remove self through remove', (await call('DELETE', `/groups/${g._id}/members/${A.id}`, A.t)).status === 400);
  check('code query injection gives no group', (await call('POST', '/groups/join', C.t, { code: { $ne: '' } })).status === 404);
  check('group item hidden from outsiders in the list and by id', await (async () => {
    const gi = (await mk(A.t, { title: 'GroupOnly', group: g._id, hostel: '' })).data.item;
    const parts = [!(await call('GET', '/items', C.t)).raw.includes('GroupOnly'), (await call('GET', `/items/${gi._id}`, C.t)).status === 404, (await call('GET', `/items?group=${g._id}`, C.t)).status, (await call('GET', `/items/${gi._id}`, A.t)).status];
    return parts[0] && parts[1] && parts[2] === 404 && parts[3] === 200;
  })());
  check('removed member loses sight of group posts', await (async () => {
    await call('DELETE', `/groups/${g._id}/members/${B.id}`, A.t);
    return !(await call('GET', '/items', B.t)).raw.includes('GroupOnly');
  })());

  console.log('-- safety');
  check('report without target refused', (await call('POST', '/reports', B.t, { reason: 'spam' })).status >= 400);
  check('admin routes closed to users', (await call('GET', '/admin/reports', B.t)).status === 403 && (await call('GET', '/wallet/admin/withdrawals', B.t)).status === 403);
  check('wallet upi: spaces / long / script refused', (await call('PUT', '/wallet/upi', B.t, { upiId: 'a b@upi' })).status === 400 && (await call('PUT', '/wallet/upi', B.t, { upiId: '<b>@x' })).status === 400 && (await call('PUT', '/wallet/upi', B.t, { upiId: 'a'.repeat(80) + '@upi' })).status === 400);
  check('huge body refused', (await call('POST', '/tasks', A.t, null, JSON.stringify({ title: 'x'.repeat(200000) }))).status === 413);
  check('health works without login', (await call('GET', '/health')).status === 200);
  check('unknown route is 404 JSON', (await call('GET', '/nothing', A.t)).status === 404);

  console.log(failed ? `${failed} FAILED` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
