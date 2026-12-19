// Nearby Peers. Start the API with ADMIN_EMAILS=admin@test.edu PEER_HEARTBEAT_SECONDS=3 PEER_MIN_UPDATE_SECONDS=0.0001 PREMIUM_PRICE=50, then run this.
const API = process.env.API || 'http://localhost:5000/api';
let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${n} ${ok ? '' : x}`); };
async function call(method, path, token, body) {
  const res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
const stamp = Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const reg = async (n, email) => { const r = await call('POST', '/auth/register', null, { name: n, email, password: 'secret123', acceptTerms: true }); if (email !== 'admin@test.edu') await call('PUT', '/wallet/upi', r.data.token, { upiId: `u${Math.random().toString(36).slice(2, 10)}@upi` }); return { t: r.data.token, email, id: r.data.user?._id || r.data.user?.id }; };
const C = { lat: 20.35, lng: 85.82 }; // campus
const at = (dLat, dLng = 0) => ({ lat: C.lat + dLat, lng: C.lng + dLng, accuracy: 10 });
(async () => {
  const admin = (await reg('Admin', 'admin@test.edu')).t || (await call('POST', '/auth/login', null, { email: 'admin@test.edu', password: 'secret123' })).data.token;
  const S = await reg('Student', `ns${stamp}@t.edu`), A = await reg('Near', `na${stamp}@t.edu`), B = await reg('Mid', `nb${stamp}@t.edu`), F = await reg('Far', `nf${stamp}@t.edu`), X = await reg('Free', `nx${stamp}@t.edu`);
  for (const u of [A, B, F]) { await call('POST', '/wallet/admin/credit', admin, { email: u.email, amount: 100 }); await call('POST', '/premium/buy', u.t); }
  const q = (p) => `?lat=${p.lat}&lng=${p.lng}`;
  const nearby = async (t = S.t, p = C) => (await call('GET', '/peers/nearby' + q(p), t)).data;

  console.log('-- 4 GPS permission denied / 3 location required');
  check('going online without a position is refused', (await call('POST', '/peers/availability', A.t, { online: true })).status === 422);
  check('permission denied is recorded', (await call('POST', '/peers/permission', S.t, { state: 'denied' })).status === 200);
  check('nearby needs a position', (await call('GET', '/peers/nearby', S.t)).status === 422);
  check('a user without Premium cannot go online', (await call('POST', '/peers/availability', X.t, { online: true, ...at(0) })).data.code === 'premium');
  check('bad numbers refused', (await call('POST', '/peers/availability', A.t, { online: true, lat: 500, lng: 0 })).status === 422 && (await call('POST', '/peers/availability', A.t, { online: true, lat: 'x', lng: 'y' })).status === 422);
  check('poor GPS accuracy refused', (await call('POST', '/peers/availability', A.t, { online: true, ...at(0), accuracy: 900 })).data.code === 'accuracy');
  check('nobody is nearby yet', (await nearby()).total === 0);

  console.log('-- 1 goes online / 5 permission granted');
  check('A goes online (about 100 m away)', (await call('POST', '/peers/availability', A.t, { online: true, ...at(0.0009) })).data.status === 'AVAILABLE');
  check('B goes online (about 2 km away)', (await call('POST', '/peers/availability', B.t, { online: true, ...at(0.018) })).data.status === 'AVAILABLE');
  check('F goes online (about 9 km away)', (await call('POST', '/peers/availability', F.t, { online: true, ...at(0.08) })).data.status === 'AVAILABLE');
  await call('POST', '/peers/permission', S.t, { state: 'granted' });
  const n = await nearby();
  check('counts are exact: 1 within 500 m, 1 within 1 km, 2 within 3 km, 2 within 5 km', n.total === 2 && n.counts.m500 === 1 && n.counts.m1000 === 1 && n.counts.m3000 === 2 && n.counts.m5000 === 2, JSON.stringify(n.counts));
  check('list is sorted nearest first', n.peers[0].name === 'Near' && n.peers[1].name === 'Mid' && n.peers[0].distance === '100 m', JSON.stringify(n.peers));
  check('the far partner (9 km) is not listed', !n.peers.some((p) => p.name === 'Far'));
  const body = JSON.stringify(n);
  check('student sees no coordinates, phone, email or UPI', !/lat|lng|coordinates|phone|email|upi/i.test(body.replace(/"id":"[^"]*"/g, '')), body.slice(0, 300));
  check('does not count the viewer themself', (await nearby(A.t)).total === 1);

  console.log('-- 5 moves / fake GPS');
  check('A moves from 100 m to 300 m north', (await call('POST', '/peers/location', A.t, at(0.0027))).status === 200);
  check('the list shows the new distance', (await nearby()).peers[0].distance === '300 m');
  const jump = await call('POST', '/peers/location', A.t, { lat: C.lat + 5, lng: C.lng, accuracy: 10 });
  check('an impossible jump is refused and counted', jump.status === 422 && jump.data.code === 'jump', JSON.stringify(jump));
  check('student cannot use /location without being online', (await call('POST', '/peers/location', S.t, at(0))).status === 409);

  console.log('-- 6 7 delivery makes busy / 8 completes');
  await call('POST', '/peers/location', A.t, at(0.0009));
  const gig = (await call('POST', '/tasks', S.t, { title: 'Chai', location: 'Canteen', budget: 20 })).data.task;
  check('A accepts the gig', (await call('PATCH', `/tasks/${gig._id}/accept`, A.t)).status === 200);
  check('A is BUSY and leaves the nearby results', (await call('GET', '/peers/me', A.t)).data.status === 'BUSY' && (await nearby()).peers.every((p) => p.name !== 'Near'));
  check('count updated: only Mid left', (await nearby()).total === 1);
  check('heartbeat keeps BUSY', ((await call('POST', '/peers/location', A.t, at(0.0009))).data.status === 'BUSY'));
  check('poster completes the gig', (await call('PATCH', `/tasks/${gig._id}/complete`, S.t)).status === 200);
  check('A is AVAILABLE again', (await call('GET', '/peers/me', A.t)).data.status === 'AVAILABLE' && (await nearby()).total === 2);
  const gig2 = (await call('POST', '/tasks', S.t, { title: 'Pen', location: 'Library', budget: 20 })).data.task;
  await call('PATCH', `/tasks/${gig2._id}/accept`, A.t);
  await call('PATCH', `/tasks/${gig2._id}/release`, A.t);
  check('giving a gig up frees the partner', (await call('GET', '/peers/me', A.t)).data.status === 'AVAILABLE');

  console.log('-- 2 goes offline / 9 loses internet');
  check('B goes offline', (await call('POST', '/peers/availability', B.t, { online: false })).data.status === 'OFFLINE');
  check('B is gone from results', (await nearby()).peers.every((p) => p.name !== 'Mid'));
  check('B cannot send heartbeats when offline', (await call('POST', '/peers/location', B.t, at(0.018))).status === 409);
  await wait(3600); // A closes the app: no more heartbeats for a long time
  check('app closed: A stays online and counted', (await nearby()).total === 1);
  check('and is still AVAILABLE', (await call('GET', '/peers/me', A.t)).data.status === 'AVAILABLE');
  check('A switches off: gone from counts', (await call('POST', '/peers/availability', A.t, { online: false })).data.status === 'OFFLINE' && (await nearby()).total === 0);
  check('A switches on again: back', (await call('POST', '/peers/availability', A.t, { online: true, ...at(0.0009) })).data.status === 'AVAILABLE' && (await nearby()).total === 1);

  await call('POST', '/peers/availability', F.t, { online: false }); // Far leaves (nobody times out any more)
  console.log('-- 10 admin suspends / 11 admin stats / 12 student blocked from admin');
  const st = (await call('GET', '/peers/admin/stats', admin)).data;
  check('stats: counts add up', st.partners >= 3 && st.online === 1 && st.partners === st.online + st.busy + st.suspended + st.offline, JSON.stringify(st));
  check('stats: students and permissions', st.students >= 6 && st.locationGranted >= 4 && st.locationDenied === 0 && st.locationNotGranted === st.students - st.locationGranted, JSON.stringify(st));
  check('student cannot read stats', (await call('GET', '/peers/admin/stats', S.t)).status === 403);
  check('student cannot list partners', (await call('GET', '/peers/admin/list', S.t)).status === 403);
  check('student cannot suspend', (await call('POST', `/peers/admin/partner/${A.id}/suspend`, S.t, { reason: 'test test' })).status === 403);
  check('student cannot see the audit log or exact position', (await call('GET', '/peers/admin/audit', S.t)).status === 403 && (await call('POST', `/peers/admin/partner/${A.id}/precise`, S.t, { reason: 'curious' })).status === 403);
  check('no token: refused', (await call('GET', '/peers/admin/stats')).status === 401);
  const list = (await call('GET', `/peers/admin/list?status=available&refLat=${C.lat}&refLng=${C.lng}`, admin)).data;
  check('admin list filters by status and shows a rough distance', list.total === 1 && list.partners[0].name === 'Near' && list.partners[0].distanceKm !== null && !JSON.stringify(list).match(/coordinates|"lat"/), JSON.stringify(list).slice(0, 300));
  check('admin filter by name', (await call('GET', '/peers/admin/list?q=mid', admin)).data.total === 1);
  check('suspend needs a reason', (await call('POST', `/peers/admin/partner/${A.id}/suspend`, admin, {})).status === 400);
  check('admin suspends A', (await call('POST', `/peers/admin/partner/${A.id}/suspend`, admin, { reason: 'fake GPS reports' })).data.status === 'SUSPENDED');
  check('A leaves the results', (await nearby()).total === 0);
  check('suspended A cannot go online', (await call('POST', '/peers/availability', A.t, { online: true, ...at(0) })).data.code === 'suspended');
  const gig3 = (await call('POST', '/tasks', S.t, { title: 'Snack', location: 'Gate', budget: 20 })).data.task;
  check('suspended A cannot accept gigs', (await call('PATCH', `/tasks/${gig3._id}/accept`, A.t)).data.code === 'suspended');
  check('stats count the suspension', (await call('GET', '/peers/admin/stats', admin)).data.suspended === 1);
  check('admin reactivates A', (await call('POST', `/peers/admin/partner/${A.id}/reactivate`, admin, {})).data.status === 'OFFLINE');
  check('A can go online again', (await call('POST', '/peers/availability', A.t, { online: true, ...at(0.0009) })).data.status === 'AVAILABLE');
  check('admin flags and unflags GPS', (await call('POST', `/peers/admin/partner/${A.id}/flag`, admin, { reason: 'jumps' })).data.flagged === true && (await call('POST', `/peers/admin/partner/${A.id}/unflag`, admin, {})).data.flagged === false);
  const det = (await call('GET', `/peers/admin/partner/${A.id}`, admin)).data;
  check('admin sees availability and delivery history', det.history.length >= 5 && det.deliveries.length >= 1 && det.availability.status === 'AVAILABLE');
  check('exact position needs a real reason', (await call('POST', `/peers/admin/partner/${A.id}/precise`, admin, { reason: 'x' })).status === 400);
  const pr = (await call('POST', `/peers/admin/partner/${A.id}/precise`, admin, { reason: 'delivery dispute 123' })).data;
  check('exact position is given with a reason', pr.available === true && Math.abs(pr.lat - (C.lat + 0.0009)) < 1e-6);
  const logs = (await call('GET', '/peers/admin/audit', admin)).data.logs.map((l) => l.action);
  check('every admin action is in the audit log', ['suspend', 'reactivate', 'flag_gps', 'unflag_gps', 'view_partner', 'view_precise_location'].every((a) => logs.includes(a)), logs.join(','));

  const mp = await call('GET', '/peers/admin/map', admin);
  check('admin map lists online partners with positions', mp.status === 200 && mp.data.points.some((x) => x.name === 'Near' && Math.abs(x.lat - (C.lat + 0.0009)) < 1e-6) && !mp.data.points.some((x) => x.name === 'Far' || x.name === 'Mid'), JSON.stringify(mp.data).slice(0, 200));
  await call('GET', '/peers/admin/map', admin);
  check('opening the map is logged, but only once in 5 minutes', (await call('GET', '/peers/admin/audit', admin)).data.logs.filter((l) => l.action === 'view_live_map').length === 1);
  check('student cannot open the map', (await call('GET', '/peers/admin/map', S.t)).status === 403);
  console.log('-- switch abuse / delete');
  let last; for (let i = 0; i < 45; i++) last = await call('POST', '/peers/availability', B.t, { online: i % 2 === 0, ...at(0.018) });
  check('flipping the switch endlessly is stopped', last.status === 429 || (await call('POST', '/peers/availability', B.t, { online: true, ...at(0.018) })).status === 429);
  console.log(failed ? `${failed} FAILED` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
