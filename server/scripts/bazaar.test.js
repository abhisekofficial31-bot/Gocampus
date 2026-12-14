// End-to-end test of the Bazaar, groups and the 1-hour timer against a RUNNING server.
// Start the API with ADMIN_EMAILS=admin@test.edu, then: npm run test:bazaar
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
const signup = async (name, email, phone = '') => (await call('POST', '/auth/register', null, { name, email, phone, password: 'secret123', acceptTerms: true })).data.token;
const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==';

(async () => {
  const a = await signup('Abhi', `ba${stamp}@t.edu`, '9000000011');
  const b = await signup('Ravi', `bb${stamp}@t.edu`, '9000000012');
  const c = await signup('Meera', `bc${stamp}@t.edu`, '9000000013');
  const adminRes = await call('POST', '/auth/register', null, { name: 'Admin', email: 'admin@test.edu', password: 'secret123', acceptTerms: true });
  const admin = adminRes.data.token || (await call('POST', '/auth/login', null, { email: 'admin@test.edu', password: 'secret123' })).data.token;
  const sale = { title: 'Masala chips', description: 'Sealed', price: 20, qty: 5, category: 'snacks', hostel: 'Hostel 7', room: 'ROOM-214', minutes: 60, photos: [PHOTO] };
  const post = (token, extra = {}) => call('POST', '/items', token, { ...sale, ...extra });

  check('more than 1 hour is refused', (await post(a, { minutes: 90 })).status === 400);
  check('banned goods are refused', (await post(a, { title: 'Cigarette pack' })).status === 400);
  check('non-photo upload is refused', (await post(a, { photos: ['data:text/html;base64,PGI+'] })).status === 400);
  const made = await post(a);
  check('item goes up', made.status === 201, made.raw);
  const id = made.data.item._id;
  const list = await call('GET', '/items', b);
  check('others see it, without room, phone or photo', list.raw.includes('Masala chips') && !list.raw.includes('ROOM-214') && !list.raw.includes('9000000011') && !list.raw.includes('base64'));
  check('photo is served on request', (await call('GET', `/items/${id}/photos`, b)).data.photos?.[0] === PHOTO);
  check('owner cannot buy own item', (await call('POST', `/items/${id}/order`, a, { qty: 1 })).status === 409);
  check('cannot buy more than there is', (await call('POST', `/items/${id}/order`, b, { qty: 6 })).status === 409);
  check('negative quantity is refused', (await call('POST', `/items/${id}/order`, b, { qty: -3 })).status === 400);
  const two = await Promise.all([call('POST', `/items/${id}/order`, b, { qty: 4 }), call('POST', `/items/${id}/order`, c, { qty: 4 })]);
  check('the same stock cannot be sold twice', two.filter((r) => r.status === 201).length === 1);
  const buyer = two[0].status === 201 ? b : c;
  const other = buyer === b ? c : b;
  const order = two.find((r) => r.status === 201).data.order;
  check('buyer gets room and seller phone', order.room === 'ROOM-214' && order.other.phone === '9000000011');
  check('stock goes down', (await call('GET', `/items/${id}`, other)).data.item.left === 1);
  check('outsider cannot cancel the order', (await call('PATCH', `/items/orders/${order._id}/cancel`, other)).status === 409);
  check('buyer cannot mark delivered', (await call('PATCH', `/items/orders/${order._id}/delivered`, buyer)).status === 409);
  check('seller sees buyer phone', (await call('GET', '/items/mine', a)).raw.includes(buyer === b ? '9000000012' : '9000000013'));
  check('buyer can cancel, stock returns', (await call('PATCH', `/items/orders/${order._id}/cancel`, buyer)).status === 200 && (await call('GET', `/items/${id}`, a)).data.item.left === 5);
  check('cancelled order hides the room', !(await call('GET', '/items/mine', buyer)).raw.includes('ROOM-214'));

  const ext = await call('POST', `/items/${id}/extend`, a, { minutes: 60 });
  const mins = (new Date(ext.data.item?.expiresAt) - Date.now()) / 60000;
  check('adding time never goes past 1 hour', ext.status === 200 && mins <= 60.1 && mins > 59, String(mins));
  check('only the owner can add time', (await call('POST', `/items/${id}/extend`, b, { minutes: 15 })).status === 409);
  check('only the owner can cancel the sale', (await call('DELETE', `/items/${id}`, b)).status === 404);

  const group = (await call('POST', '/groups', a, { name: 'Room 202' })).data.group;
  check('group gets an invite code', /^[A-Z2-9]{6}$/.test(group.code));
  check('wrong code is refused', (await call('POST', '/groups/join', b, { code: 'ZZZZZZ9' })).status === 404);
  check('room mate joins with the code', (await call('POST', '/groups/join', b, { code: group.code.toLowerCase() })).data.group?.members.length === 2);
  check('outsider cannot open the group', (await call('GET', `/groups/${group._id}`, c)).status === 404);
  check('outsider cannot post into it', (await post(c, { group: group._id })).status === 404);
  const inside = (await post(a, { title: 'Secret noodles', group: group._id })).data.item._id;
  check('member sees the group item', (await call('GET', `/items?group=${group._id}`, b)).raw.includes('Secret noodles'));
  check('outsider does not see it anywhere', !(await call('GET', '/items', c)).raw.includes('Secret noodles') && (await call('GET', `/items?group=${group._id}`, c)).status === 404);
  check('outsider cannot open, see photos or buy', (await call('GET', `/items/${inside}`, c)).status === 404 && (await call('GET', `/items/${inside}/photos`, c)).status === 404 && (await call('POST', `/items/${inside}/order`, c, { qty: 1 })).status === 409);
  check('only the owner can remove members', (await call('DELETE', `/groups/${group._id}/members/${group.members[0]._id}`, b)).status === 403);
  const full = (await call('GET', `/groups/${group._id}`, a)).data.group;
  const removed = await call('DELETE', `/groups/${group._id}/members/${full.members.find((m) => !m.me)._id}`, a);
  check('owner removes a member and the code changes', removed.data.group?.members.length === 1 && removed.data.group.code !== group.code);
  check('removed member loses the items', (await call('GET', `/items/${inside}`, b)).status === 404);

  const want = await post(b, { kind: 'wanted', title: 'Need a charger', photos: [] });
  const have = await call('POST', `/items/${want.data.item._id}/order`, c, { qty: 1 });
  check('"I have it" makes the poster the buyer', have.status === 201 && have.data.order.iSell === true && have.data.order.other.name === 'Ravi');

  check('report a Bazaar post', (await call('POST', '/reports', c, { itemId: id, reason: 'Spam' })).status === 201);
  const reports = (await call('GET', '/admin/reports', admin)).data.reports || [];
  const mine = reports.find((r) => r.itemId?.title === 'Masala chips');
  check('admin sees it', !!mine);
  check('admin removes the post', mine && (await call('PATCH', `/admin/reports/${mine._id}`, admin, { action: 'remove' })).status === 200 && (await call('GET', `/items/${id}`, c)).status === 404);
  const pen = (await post(a, { title: 'Blue pen' })).data.item._id;
  await call('POST', '/blocks', c, { itemId: pen });
  check('blocked seller’s items are hidden', !(await call('GET', '/items', c)).raw.includes('Blue pen'));

  check('account deletion works', (await call('DELETE', '/auth/me', a, { password: 'secret123' })).status === 200);
  check('their posts are gone', !(await call('GET', '/items', b)).raw.includes('Blue pen'));
  console.log(failed ? `${failed} FAILED` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
