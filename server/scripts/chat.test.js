// Gig chat and Send QR payment requests. Start the API with ADMIN_EMAILS=admin@test.edu PAYMENT_EXPIRY_MINUTES=0.03 PREMIUM_PRICE=50, then run this.
const API = process.env.API || 'http://localhost:5000/api';
let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${n} ${ok ? '' : x}`); };
async function call(method, path, token, body) {
  const res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
const stamp = Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const reg = async (n, email) => { const r = await call('POST', '/auth/register', null, { name: n, email, password: 'secret123', acceptTerms: true }); await call('PUT', '/wallet/upi', r.data.token, { upiId: `u${Math.random().toString(36).slice(2, 10)}@upi` }); return { t: r.data.token, email }; };
const QR = (o) => `upi://pay?${new URLSearchParams({ pa: 'abcstore@okaxis', pn: 'ABC Store', cu: 'INR', ...o })}`;
(async () => {
  const admin = (await call('POST', '/auth/register', null, { name: 'Admin', email: 'admin@test.edu', password: 'secret123', acceptTerms: true })).data.token || (await call('POST', '/auth/login', null, { email: 'admin@test.edu', password: 'secret123' })).data.token;
  const C = await reg('Customer', `cc${stamp}@t.edu`), H = await reg('Helper', `ch${stamp}@t.edu`), O = await reg('Other', `co${stamp}@t.edu`);
  await call('POST', '/wallet/admin/credit', admin, { email: H.email, amount: 100 }); await call('POST', '/premium/buy', H.t);
  const gig = (await call('POST', '/tasks', C.t, { title: 'Buy medicines', location: 'Medical store', budget: 30 })).data.task;
  const M = `/chat/${gig._id}`;
  check('no chat before a helper accepts', (await call('GET', M + '/messages', C.t)).status === 404);
  await call('PATCH', `/tasks/${gig._id}/accept`, H.t);

  console.log('-- chat');
  check('customer sends a message', (await call('POST', M + '/messages', C.t, { text: 'Please get the blue strip' })).status === 201);
  check('empty or huge message refused', (await call('POST', M + '/messages', C.t, { text: '  ' })).status === 400 && (await call('POST', M + '/messages', C.t, { text: 'x'.repeat(501) })).status === 400);
  check('outsider cannot read or write', (await call('GET', M + '/messages', O.t)).status === 403 && (await call('POST', M + '/messages', O.t, { text: 'hi' })).status === 403);
  const list = (await call('GET', M + '/messages', H.t)).data;
  check('helper reads it', list.role === 'partner' && list.messages.length === 1 && list.messages[0].mine === false && list.with === 'Customer');

  console.log('-- 7 invalid QR / 5 invalid UPI id / 3 no amount / 4 pre-filled amount');
  const send = (body, t = H.t) => call('POST', M + '/payment-requests', t, body);
  check('not a UPI QR', (await send({ qr: 'https://example.com/pay' })).data.code === 'qr' && (await send({ qr: 'hello' })).status === 422 && (await send({})).status === 422);
  check('invalid UPI id', (await send({ qr: QR({ pa: 'not a upi id' }), amount: 30 })).data.code === 'qr' && (await send({ qr: QR({ pa: 'abc@' }), amount: 30 })).status === 422);
  check('non-rupee refused', (await send({ qr: QR({ cu: 'USD' }), amount: 30 })).status === 422);
  check('QR with no amount needs one', (await send({ qr: QR({}) })).data.code === 'amount');
  check('bad typed amounts refused', (await send({ qr: QR({}), amount: -5 })).status === 422 && (await send({ qr: QR({}), amount: 'abc' })).status === 422 && (await send({ qr: QR({}), amount: 0.5 })).status === 422 && (await send({ qr: QR({}), amount: 20000 })).status === 422 && (await send({ qr: QR({}), amount: 10.999 })).status === 422);
  check('customer cannot send a request', (await send({ qr: QR({}), amount: 30 }, C.t)).status === 403);
  check('QR amount cannot be changed', (await send({ qr: QR({ am: '45.00' }), amount: 10 })).data.code === 'amount');
  const a = await send({ qr: QR({}), amount: 30 });
  check('valid QR + typed amount makes a card', a.status === 201 && a.data.payment.amount === 30 && a.data.payment.merchant === 'ABC Store' && a.data.payment.status === 'CREATED' && /^GCP-/.test(a.data.payment.id));
  const id = a.data.payment.id;
  check('the same request twice is refused', (await send({ qr: QR({}), amount: 30 })).data.code === 'duplicate');
  const b = await send({ qr: QR({ am: '45.50', tr: 'TR12345', mc: '5411' }) });
  check('pre-filled amount is used (45.50) and the shop reference kept', b.status === 201 && b.data.payment.amount === 45.5 && b.data.payment.reference === 'TR12345');

  console.log('-- 3 customer one-click experience');
  const cm = (await call('GET', M + '/messages', C.t)).data.messages.filter((m) => m.kind === 'payment');
  const cardC = cm.find((m) => m.payment.id === id).payment;
  const link = cardC.payLink;
  check('customer gets the pay link with receiver, exact amount, name', /^upi:\/\/pay\?/.test(link) && link.includes('pa=abcstore%40okaxis') && link.includes('am=30.00') && link.includes('pn=ABC%20Store') && link.includes('cu=INR') && link.includes(id));
  const L = cm.find((m) => m.payment.id === id).payment.payLinks;
  check('each payment app has its own link with the same receiver and amount', ['phonepe://pay?', 'gpay://upi/pay?', 'paytmmp://pay?', 'upi://pay?'].every((b) => Object.values(L).some((u) => u.startsWith(b) && u.includes('pa=abcstore%40okaxis') && u.includes('am=30.00'))), JSON.stringify(L));
  const bLink = cm.find((m) => m.payment.reference === 'TR12345').payment.payLink;
  check('shop reference and category go into the link only when the QR had them', bLink.includes('tr=TR12345') && bLink.includes('mc=5411') && !link.includes('tr=') && bLink.includes('am=45.50'));
  const sg = await send({ qr: QR({ pa: 'bigshop@icici', pn: 'Big Shop', mc: '5411', mode: '02', orgid: '000000', sign: 'MEYCIQDabc123==', tn: 'Bill 77' }), amount: 80 });
  const sgl = (await call('GET', M + '/messages', C.t)).data.messages.find((m) => m.payment?.id === sg.data.payment.id).payment;
  check('a signed shop QR keeps its signature and own note, and gets only the amount added', ['sign=MEYCIQDabc123%3D%3D', 'mode=02', 'orgid=000000', 'mc=5411', 'tn=Bill%2077', 'am=80.00'].every((x) => sgl.payLink.includes(x)) && !sgl.payLink.includes('GoCampus'), sgl.payLink);
  check('the customer also gets the UPI id and amount to pay by hand', sgl.manual.upi === 'bigshop@icici' && sgl.manual.amount === '80.00');
  await call('POST', `/chat/payment-requests/${sg.data.payment.id}/cancel`, C.t);
  console.log('-- typed UPI id and mobile number');
  const u1 = await send({ method: 'upi', upiId: 'chaiwala@paytm', name: 'Chai Wala', amount: 25 });
  check('typed UPI id makes a card with Pay links', u1.status === 201 && u1.data.payment.method === 'upi');
  const u1c = (await call('GET', M + '/messages', C.t)).data.messages.find((m) => m.payment?.id === u1.data.payment.id).payment;
  check('its link has the UPI id, amount and name', u1c.payLink.includes('pa=chaiwala%40paytm') && u1c.payLink.includes('am=25.00') && u1c.payLink.includes('pn=Chai%20Wala'));
  check('typed UPI id is checked', (await send({ method: 'upi', upiId: 'nonsense', amount: 25 })).status === 422 && (await send({ method: 'upi', upiId: 'a@b', amount: 25 })).status === 422);
  check('typed UPI request needs an amount', (await send({ method: 'upi', upiId: 'chaiwala2@paytm' })).data.code === 'amount');
  check('same typed request twice is refused', (await send({ method: 'upi', upiId: 'chaiwala@paytm', name: 'Chai Wala', amount: 25 })).data.code === 'duplicate');
  await call('POST', `/chat/payment-requests/${u1.data.payment.id}/cancel`, C.t);
  const mo = await send({ method: 'mobile', mobile: '+91 98765-43210', name: 'Raju Store', amount: 40 });
  check('mobile number makes a card', mo.status === 201 && mo.data.payment.method === 'mobile');
  const moc = (await call('GET', M + '/messages', C.t)).data.messages.find((m) => m.payment?.id === mo.data.payment.id).payment;
  check('mobile card has no UPI link, only the number and amount to copy', !moc.payLink && !moc.payLinks && moc.manual.kind === 'mobile' && moc.manual.upi === '9876543210' && moc.manual.amount === '40.00');
  check('the helper does not get the copy box', !(await call('GET', M + '/messages', H.t)).data.messages.find((m) => m.payment?.id === mo.data.payment.id).payment.manual);
  check('bad mobile numbers refused', (await send({ method: 'mobile', mobile: '12345', amount: 40 })).status === 422 && (await send({ method: 'mobile', mobile: '1234567890', amount: 40 })).status === 422);
  check('mobile request can be reported paid and confirmed', (await call('POST', `/chat/payment-requests/${mo.data.payment.id}/reported`, C.t, {})).data.payment.status === 'PENDING' && (await call('POST', `/chat/payment-requests/${mo.data.payment.id}/confirm`, H.t)).data.payment.status === 'PAID');
  const hm = (await call('GET', M + '/messages', H.t)).data.messages.filter((m) => m.kind === 'payment');
  check('the helper does not get a pay link', hm.every((m) => !m.payment.payLink && !m.payment.payLinks));
  check('merchant UPI id is not shown as a field', !JSON.stringify(cm.map((m) => ({ ...m.payment, payLink: 0, payLinks: 0, manual: 0 }))).includes('okaxis'));

  console.log('-- 12 duplicate attempts / 14 closes the app / 15 returns / 4 never trusted');
  check('customer cannot confirm', (await call('POST', `/chat/payment-requests/${id}/confirm`, C.t)).status === 403);
  check('outsider cannot touch it', (await call('POST', `/chat/payment-requests/${id}/started`, O.t)).status === 403 && (await call('POST', `/chat/payment-requests/${id}/confirm`, O.t)).status === 403);
  check('helper cannot press "started"', (await call('POST', `/chat/payment-requests/${id}/started`, H.t)).status === 403);
  const st = await call('POST', `/chat/payment-requests/${id}/started`, C.t);
  check('Pay tapped: PENDING, never PAID', st.data.payment.status === 'PENDING' && st.data.payment.attempts === 1);
  check('tapping again keeps it PENDING and counts', (await call('POST', `/chat/payment-requests/${id}/started`, C.t)).data.payment.attempts === 2);
  check('a made-up UPI reference is refused', (await call('POST', `/chat/payment-requests/${id}/reported`, C.t, { utr: '12ab' })).status === 422);
  check('customer says paid with a reference: still PENDING', (await call('POST', `/chat/payment-requests/${id}/reported`, C.t, { utr: '412345678901' })).data.payment.status === 'PENDING');
  check('helper sees the reference', (await call('GET', M + '/messages', H.t)).data.messages.find((m) => m.payment?.id === id).payment.utr === '412345678901');

  console.log('-- 8 successful / 9 failed / 11 cancelled / duplicate confirm');
  const ok = await call('POST', `/chat/payment-requests/${id}/confirm`, H.t);
  check('helper confirms: PAID with time', ok.data.payment.status === 'PAID' && !!ok.data.payment.verifiedAt && ok.data.payment.payLink === undefined);
  check('confirming twice is refused', (await call('POST', `/chat/payment-requests/${id}/confirm`, H.t)).status === 409);
  check('a PAID request cannot be paid again or cancelled', (await call('POST', `/chat/payment-requests/${id}/started`, C.t)).status === 409 && (await call('POST', `/chat/payment-requests/${id}/cancel`, C.t)).status === 409);
  const bid = b.data.payment.id;
  check('helper says money not received: FAILED', (await call('POST', `/chat/payment-requests/${bid}/not-received`, H.t)).data.payment.status === 'FAILED');
  check('a FAILED request cannot be confirmed', (await call('POST', `/chat/payment-requests/${bid}/confirm`, H.t)).status === 409);
  const c = await send({ qr: QR({ pa: 'chaishop@ybl', pn: 'Chai Shop' }), amount: 12 });
  check('customer cancels', (await call('POST', `/chat/payment-requests/${c.data.payment.id}/cancel`, C.t)).data.payment.status === 'CANCELLED');
  check('customer cannot mark not-received', (await call('POST', `/chat/payment-requests/${(await send({ qr: QR({ pa: 'x1@ybl' }), amount: 5 })).data.payment.id}/not-received`, C.t)).status === 403);

  console.log('-- 13 expired');
  const e = await send({ qr: QR({ pa: 'slow@ybl', pn: 'Slow Shop' }), amount: 9 });
  await wait(2300);
  const after = (await call('GET', M + '/messages', C.t)).data.messages.find((m) => m.payment?.id === e.data.payment.id).payment;
  check('open request expires after the time limit and loses its pay link', after.status === 'EXPIRED' && !after.payLink);
  check('expired request cannot be paid or confirmed', (await call('POST', `/chat/payment-requests/${e.data.payment.id}/started`, C.t)).status === 409 && (await call('POST', `/chat/payment-requests/${e.data.payment.id}/confirm`, H.t)).status === 409);
  check('after expiry a new one can be sent for the same shop', (await send({ qr: QR({ pa: 'slow@ybl', pn: 'Slow Shop' }), amount: 9 })).status === 201);

  console.log('-- limits and finishing');
  let n = 0; for (let i = 0; i < 5; i++) if ((await send({ qr: QR({ pa: `s${i}@ybl` }), amount: 7 + i })).status === 201) n++;
  check('only 3 open requests at a time', n <= 2, `${n} more accepted`);
  await call('PATCH', `/tasks/${gig._id}/complete`, C.t);
  check('after the gig ends no new messages or requests', (await call('POST', M + '/messages', C.t, { text: 'hi' })).status === 409 && (await send({ qr: QR({}), amount: 30 })).status === 409);
  check('old chat can still be read', (await call('GET', M + '/messages', C.t)).data.closed === true);
  check('no token refused', (await call('GET', M + '/messages')).status === 401);
  console.log(failed ? `${failed} FAILED` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
