// Chat between the poster and the helper of a gig, with shop payment requests (Send QR).
const crypto = require('crypto');
const router = require('express').Router();
const Task = require('../models/Task');
const User = require('../models/User');
const GigMessage = require('../models/GigMessage');
const PaymentRequest = require('../models/PaymentRequest');
const QrPhoto = require('../models/QrPhoto');
const { protect } = require('../middleware/auth');
const UPI = require('../utils/upi');

router.use(protect);
const EXPIRY_MS = (Number(process.env.PAYMENT_EXPIRY_MINUTES) || 30) * 60000;
const bad = (res, message, status = 400, code) => res.status(status).json({ message, ...(code ? { code } : {}) });
const OPEN = ['CREATED', 'PENDING'];
const PHOTO = /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/;
const same = (a, b) => String(a) === String(b);

// load the gig and make sure the person is its poster or its helper
async function room(req, res, next) {
  try {
    const task = await Task.findById(req.params.taskId).select('title postedBy acceptedBy status').lean();
    if (!task || !task.acceptedBy || !['accepted', 'completed'].includes(task.status)) return bad(res, 'Chat opens when a helper accepts the gig.', 404);
    const me = req.user._id;
    if (!same(task.postedBy, me) && !same(task.acceptedBy, me)) return bad(res, 'This chat is private.', 403);
    req.task = task;
    req.role = same(task.postedBy, me) ? 'customer' : 'partner';
    next();
  } catch (e) { next(e); }
}
async function owned(req, res, next) {
  try {
    const pr = await PaymentRequest.findOne({ requestId: req.params.id });
    if (!pr) return bad(res, 'No such payment request', 404);
    if (!same(pr.customer, req.user._id) && !same(pr.partner, req.user._id)) return bad(res, 'This chat is private.', 403);
    req.pr = pr; req.role = same(pr.customer, req.user._id) ? 'customer' : 'partner';
    next();
  } catch (e) { next(e); }
}

const step = (to, by, note = '') => ({ $set: { status: to }, $push: { audit: { status: to, by, note, at: new Date() } } });
// Open requests that ran out of time become EXPIRED, once, atomically.
async function expireOld(filter) {
  const old = await PaymentRequest.find({ ...filter, status: { $in: OPEN }, expiresAt: { $lt: new Date() } }).select('_id').lean();
  for (const o of old) await PaymentRequest.findOneAndUpdate({ _id: o._id, status: { $in: OPEN } }, step('EXPIRED', 'system', 'time ran out'));
}

const card = (pr, role) => ({
  id: pr.requestId, merchant: pr.merchantName, amount: pr.amountPaise / 100, currency: pr.currency, status: pr.status,
  reference: pr.transactionReference, createdAt: pr.createdAt, expiresAt: pr.expiresAt, verifiedAt: pr.verifiedAt || null,
  attempts: pr.attempts, utr: pr.customerUtr || '', confirmedBy: pr.verifiedBy ? 'helper' : '',
  // only the customer gets the pay link, and only while it can still be paid
  method: pr.method || 'qr', hasPhoto: !!pr.hasPhoto,
  ...(role === 'customer' && OPEN.includes(pr.status)
    ? { ...(pr.method === 'mobile' ? {} : { payLink: UPI.link(pr), payLinks: UPI.links(pr) }), manual: { kind: pr.method === 'mobile' ? 'mobile' : 'upi', upi: pr.merchantUpi, name: pr.merchantName, amount: (pr.amountPaise / 100).toFixed(2) } } : {}),
});

router.get('/:taskId/messages', room, async (req, res, next) => {
  try {
    await expireOld({ task: req.task._id });
    const msgs = await GigMessage.find({ task: req.task._id }).sort({ at: 1 }).limit(300).lean();
    const ids = msgs.filter((m) => m.payment).map((m) => m.payment);
    const prs = ids.length ? await PaymentRequest.find({ _id: { $in: ids } }) : [];
    const byId = new Map(prs.map((p) => [String(p._id), p]));
    const other = await User.findById(same(req.task.postedBy, req.user._id) ? req.task.acceptedBy : req.task.postedBy).select('name').lean();
    res.json({
      role: req.role, gig: req.task.title, with: other?.name || 'Student', closed: req.task.status === 'completed',
      messages: msgs.map((m) => ({
        id: m._id, mine: same(m.sender, req.user._id), kind: m.kind, text: m.text, at: m.at,
        ...(m.kind === 'payment' && byId.get(String(m.payment)) ? { payment: card(byId.get(String(m.payment)), req.role) } : {}),
      })),
    });
  } catch (e) { next(e); }
});

router.post('/:taskId/messages', room, async (req, res, next) => {
  try {
    const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
    if (!text || text.length > 500) return bad(res, 'Write a message of up to 500 characters.');
    if (req.task.status === 'completed') return bad(res, 'This gig is finished. The chat is read only.', 409);
    const m = await GigMessage.create({ task: req.task._id, sender: req.user._id, text });
    res.status(201).json({ id: m._id });
  } catch (e) { next(e); }
});

// the helper sends a shop's QR: the server reads it again, checks it and makes the payment card
router.post('/:taskId/payment-requests', room, async (req, res, next) => {
  try {
    if (req.role !== 'partner') return bad(res, 'Only the helper can send a payment request.', 403);
    if (req.task.status !== 'accepted') return bad(res, 'This gig is finished.', 409);
    // the receiver comes from a scanned QR, or from a typed UPI ID or mobile number
    const method = ['upi', 'mobile'].includes(req.body.method) ? req.body.method : 'qr';
    const nameIn = typeof req.body.name === 'string' ? req.body.name.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60) : '';
    let q;
    if (method === 'upi') {
      const id = typeof req.body.upiId === 'string' ? req.body.upiId.trim() : '';
      if (!UPI.validUpiId(id)) return bad(res, 'That UPI ID does not look right. It looks like name@bank.', 422, 'qr');
      q = { upi: id, name: nameIn || id.split('@')[0], amountPaise: null, ref: '', mc: '', qrQuery: new URLSearchParams({ pa: id, ...(nameIn ? { pn: nameIn } : {}) }).toString() };
    } else if (method === 'mobile') {
      const num = typeof req.body.mobile === 'string' ? req.body.mobile.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '') : '';
      if (!/^[6-9]\d{9}$/.test(num)) return bad(res, 'Enter a 10 digit mobile number.', 422, 'qr');
      q = { upi: num, name: nameIn || `+91 ${num}`, amountPaise: null, ref: '', mc: '', qrQuery: '' };
    } else q = UPI.parse(req.body.qr);
    if (q.error) return bad(res, q.error, 422, 'qr');
    let paise = q.amountPaise;
    if (paise === null) {
      const typed = String(req.body.amount ?? '').trim();
      if (!/^\d{1,7}(\.\d{1,2})?$/.test(typed) || Number(typed) <= 0) return bad(res, 'Enter the amount you paid at the shop.', 422, 'amount');
      paise = Math.round(Number(typed) * 100);
    } else if (req.body.amount !== undefined && Math.round(Number(req.body.amount) * 100) !== paise) {
      return bad(res, 'The shop QR already has its own amount. It cannot be changed.', 422, 'amount');
    }
    if (paise < UPI.MIN_PAISE || paise > UPI.MAX_PAISE) return bad(res, 'The amount must be between ₹1 and ₹10,000.', 422, 'amount');
    await expireOld({ task: req.task._id });
    const photo = req.body.photo;
    if (photo !== undefined && (typeof photo !== 'string' || photo.length > 600000 || !PHOTO.test(photo))) return bad(res, 'The QR photo must be a small JPEG.', 422, 'photo');
    const qrHash = crypto.createHash('sha256').update(`${method}|${q.upi}|${paise}|${q.ref}`).digest('hex');
    // the same shop and amount cannot be sent twice while the first one is still open
    if (await PaymentRequest.findOne({ task: req.task._id, qrHash, status: { $in: OPEN } }).select('_id').lean()) return bad(res, 'You already sent this payment request.', 409, 'duplicate');
    if ((await PaymentRequest.countDocuments({ task: req.task._id, status: { $in: OPEN } })) >= 3) return bad(res, 'Three payment requests are already waiting. Finish or cancel one first.', 429);
    const requestId = `GCP-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    const pr = await PaymentRequest.create({
      requestId, method, task: req.task._id, customer: req.task.postedBy, partner: req.user._id, merchantName: q.name, merchantUpi: q.upi,
      amountPaise: paise, qrHash, qrQuery: q.qrQuery, qrRef: q.ref, mc: q.mc, transactionReference: q.ref || `GC${requestId.slice(4)}`,
      expiresAt: new Date(Date.now() + EXPIRY_MS), audit: [{ status: 'CREATED', by: 'partner', note: 'sent in chat', at: new Date() }],
    });
    if (photo) { await QrPhoto.create({ request: pr._id, data: photo }); await PaymentRequest.updateOne({ _id: pr._id }, { $set: { hasPhoto: true } }); pr.hasPhoto = true; }
    await GigMessage.create({ task: req.task._id, sender: req.user._id, kind: 'payment', payment: pr._id });
    res.status(201).json({ payment: card(pr, 'partner') });
  } catch (e) { next(e); }
});

// the photo of the shop's QR, for the two people in this chat only
router.get('/payment-requests/:id/photo', owned, async (req, res, next) => {
  try {
    const p = await QrPhoto.findOne({ request: req.pr._id }).lean();
    if (!p) return bad(res, 'There is no QR photo for this request.', 404);
    res.json({ photo: p.data });
  } catch (e) { next(e); }
});

// customer tapped Pay. This only records the attempt; it never means paid.
router.post('/payment-requests/:id/started', owned, async (req, res, next) => {
  try {
    if (req.role !== 'customer') return bad(res, 'Only the customer pays.', 403);
    await expireOld({ _id: req.pr._id });
    const pr = await PaymentRequest.findOneAndUpdate({ _id: req.pr._id, status: { $in: OPEN } }, { $set: { status: 'PENDING' }, $inc: { attempts: 1 }, $push: { audit: { status: 'PENDING', by: 'customer', note: 'opened the UPI app', at: new Date() } } }, { new: true });
    if (!pr) return bad(res, 'This payment request is no longer open.', 409);
    res.json({ payment: card(pr, 'customer') });
  } catch (e) { next(e); }
});

// customer says they paid and may type the reference number their UPI app shows
router.post('/payment-requests/:id/reported', owned, async (req, res, next) => {
  try {
    if (req.role !== 'customer') return bad(res, 'Only the customer can do this.', 403);
    const utr = typeof req.body.utr === 'string' ? req.body.utr.trim() : '';
    if (utr && !/^\d{12}$/.test(utr)) return bad(res, 'The UPI reference is 12 digits.', 422);
    await expireOld({ _id: req.pr._id });
    const pr = await PaymentRequest.findOneAndUpdate({ _id: req.pr._id, status: { $in: OPEN } }, { $set: { status: 'PENDING', customerUtr: utr }, $push: { audit: { status: 'PENDING', by: 'customer', note: utr ? 'says paid, gave reference' : 'says paid', at: new Date() } } }, { new: true });
    if (!pr) return bad(res, 'This payment request is no longer open.', 409);
    res.json({ payment: card(pr, 'customer') });
  } catch (e) { next(e); }
});

// Only the helper, who is standing at the shop, can confirm the shop got the money. This is NOT a bank check.
router.post('/payment-requests/:id/confirm', owned, async (req, res, next) => {
  try {
    if (req.role !== 'partner') return bad(res, 'Only the helper can confirm a payment.', 403);
    await expireOld({ _id: req.pr._id });
    const pr = await PaymentRequest.findOneAndUpdate({ _id: req.pr._id, status: { $in: OPEN } }, { $set: { status: 'PAID', verifiedAt: new Date(), verifiedBy: 'partner' }, $push: { audit: { status: 'PAID', by: 'partner', note: 'shop received the money', at: new Date() } } }, { new: true });
    if (!pr) return bad(res, req.pr.status === 'PAID' ? 'Already confirmed.' : 'This payment request is no longer open.', 409);
    res.json({ payment: card(pr, 'partner') });
  } catch (e) { next(e); }
});

const close = (to, who, note) => async (req, res, next) => {
  try {
    if (!who.includes(req.role)) return bad(res, 'You cannot do this.', 403);
    const pr = await PaymentRequest.findOneAndUpdate({ _id: req.pr._id, status: { $in: OPEN } }, step(to, req.role, note), { new: true });
    if (!pr) return bad(res, 'This payment request is no longer open.', 409);
    res.json({ payment: card(pr, req.role) });
  } catch (e) { next(e); }
};
router.post('/payment-requests/:id/not-received', owned, close('FAILED', ['partner'], 'helper did not get the money'));
router.post('/payment-requests/:id/cancel', owned, close('CANCELLED', ['partner', 'customer'], 'cancelled'));

module.exports = router;
