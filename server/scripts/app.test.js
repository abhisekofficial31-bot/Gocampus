// End-to-end test of accounts, tasks, safety and deletion against a RUNNING server.
// Start the API with ADMIN_EMAILS=admin@test.edu, then: npm test
const API = process.env.API || 'http://localhost:5000/api';
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name} ${ok ? '' : extra}`); };
async function call(method, path, token, body) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, raw: JSON.stringify(data) };
}
const stamp = Date.now();
async function withUpi(tok) { await call('PUT', '/wallet/upi', tok, { upiId: `u${Math.random().toString(36).slice(2, 10)}@upi` }); return tok; }
const signup = async (name, email, phone = '') => withUpi((await call('POST', '/auth/register', null, { name, email, phone, password: 'secret123', acceptTerms: true })).data.token);

(async () => {
  const noTerms = await call('POST', '/auth/register', null, { name: 'x', email: `x${stamp}@t.edu`, password: 'secret123' });
  check('signup needs terms accepted', noTerms.status === 400);
  const a = await signup('Asha', `a${stamp}@t.edu`, '9000000001');
  const b = await signup('Ravi', `b${stamp}@t.edu`, '9000000002');
  const c = await signup('Meera', `c${stamp}@t.edu`);
  const admin = await signup('Admin', 'admin@test.edu');
  check('signup works', a && b && c);
  for (const [who, email] of [[b, `b${stamp}@t.edu`], [c, `c${stamp}@t.edu`]]) {
    await call('POST', '/wallet/admin/credit', admin, { email, amount: 50 });
    await call('POST', '/premium/buy', who);
  }

  const make = async (title) => (await call('POST', '/tasks', a, { title, location: 'Library', budget: 40 })).data.task._id;
  check('unsafe post is refused', (await call('POST', '/tasks', a, { title: 'buy ganja', location: 'x', budget: 10 })).status === 400);
  const id = await make('Print notes');
  const open = await call('GET', '/tasks', b);
  check('others see the task, without phone numbers', open.raw.includes('Print notes') && !open.raw.includes('9000000001'));
  const two = await Promise.all([call('PATCH', `/tasks/${id}/accept`, b), call('PATCH', `/tasks/${id}/accept`, c)]);
  check('only one helper wins', two.filter((r) => r.status === 200).length === 1);
  const helper = two[0].status === 200 ? b : c;
  const other = helper === b ? c : b;
  check('partners can see the phone number', (await call('GET', '/tasks/mine', helper)).raw.includes('9000000001'));
  check('outsider cannot release', (await call('PATCH', `/tasks/${id}/release`, other)).status === 409);
  check('helper can release', (await call('PATCH', `/tasks/${id}/release`, helper)).status === 200);
  await call('PATCH', `/tasks/${id}/accept`, b);
  check('helper cannot mark complete', (await call('PATCH', `/tasks/${id}/complete`, b)).status === 409);
  check('poster completes', (await call('PATCH', `/tasks/${id}/complete`, a)).status === 200);
  const long = await call('POST', '/reviews', a, { taskId: id, rating: 5, comment: 'x'.repeat(400) });
  check('bad review is refused', long.status === 400);
  check('review can still be left after that', (await call('POST', '/reviews', a, { taskId: id, rating: 4 })).status === 201);
  check('second review is refused', (await call('POST', '/reviews', a, { taskId: id, rating: 1 })).status === 409);
  const me = (await call('GET', '/auth/me', b)).data.user;
  check('earnings and rating are right', me.earnings === 40 && me.rating === 4 && me.totalTasks === 1, JSON.stringify(me));

  const id2 = await make('Get tea');
  check('report a task', (await call('POST', '/reports', b, { taskId: id2, reason: 'Spam' })).status === 201);
  check('normal user cannot see reports', (await call('GET', '/admin/reports', b)).status === 403);
  const reports = (await call('GET', '/admin/reports', admin)).data.reports;
  check('admin sees the report', reports.length === 1);
  check('admin removes the task', (await call('PATCH', `/admin/reports/${reports[0]._id}`, admin, { action: 'remove' })).status === 200);
  const id3 = await make('Get pen');
  await call('POST', '/blocks', b, { taskId: id3 });
  check('blocked user’s tasks are hidden', !(await call('GET', '/tasks', b)).raw.includes('Get pen'));
  check('blocked user’s task cannot be accepted', (await call('PATCH', `/tasks/${id3}/accept`, b)).status === 409);

  check('delete needs the right password', (await call('DELETE', '/auth/me', a, { password: 'nope' })).status === 400);
  check('account deleted', (await call('DELETE', '/auth/me', a, { password: 'secret123' })).status === 200);
  check('old token stops working', (await call('GET', '/auth/me', a)).status === 401);
  const after = await call('GET', '/tasks/mine', b);
  check('helper keeps history without personal details', !after.raw.includes('Asha') && (await call('GET', '/auth/me', b)).data.user.earnings === 40);

  let last;
  for (let i = 0; i < 12; i++) last = await call('POST', '/auth/login', null, { email: 'no@t.edu', password: 'wrongpass' });
  check('repeated logins are rate limited', last.status === 429, last.status);
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
