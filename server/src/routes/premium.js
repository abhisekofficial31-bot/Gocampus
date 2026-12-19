// Gigs Premium: Rs 49 for 30 days, needed to accept gigs. Paid from the app balance for now.
const router = require('express').Router();
const User = require('../models/User');
const Task = require('../models/Task');
const { protect, isAdmin } = require('../middleware/auth');
const crypto = require('crypto');
const { PRICE, DAYS, active, settle } = require('../utils/premium');

router.use(protect);

const status = async (id) => {
  const u = await User.findById(id).select('premiumStart premiumUntil premiumPaid premiumSettled balance').lean();
  const on = active(u);
  const earned = on
    ? (await Task.find({ acceptedBy: id, status: 'completed', completedAt: { $gte: u.premiumStart } }).select('budget').lean()).reduce((s, t) => s + t.budget, 0)
    : 0;
  return {
    price: PRICE, days: DAYS, active: on, until: on ? u.premiumUntil : null, earned,
    refundPending: on && earned === 0, balance: u.balance || 0,
  };
};

router.get('/', async (req, res, next) => {
  try {
    const refund = await settle(req.user._id);
    res.json({ ...(await status(req.user._id)), refunded: refund?.refunded || 0 });
  } catch (e) { next(e); }
});

const KEY = () => process.env.RAZORPAY_KEY_ID, SECRET = () => process.env.RAZORPAY_KEY_SECRET;
const razorpayOn = () => !!(KEY() && SECRET());

const turnOn = (id, extra = {}) => {
  const now = new Date();
  return User.findOneAndUpdate(
    { _id: id, ...extra, $or: [{ premiumUntil: null }, { premiumUntil: { $lte: now } }] },
    { $set: { premiumStart: now, premiumUntil: new Date(now.getTime() + DAYS * 864e5), premiumPaid: PRICE, premiumSettled: false, premiumOrder: '' } },
    { new: true });
};

// Step 1 of paying with Razorpay: make an order for Rs 49 and remember it for this user
router.post('/order', async (req, res, next) => {
  try {
    if (!razorpayOn()) return res.status(503).json({ message: 'Online payment is not switched on yet' });
    await settle(req.user._id);
    if ((await status(req.user._id)).active) return res.status(409).json({ message: 'You already have Premium' });
    let orderId;
    if (process.env.RAZORPAY_TEST_STUB) orderId = `order_stub${Date.now()}${Math.floor(Math.random() * 1e6)}`;
    else {
      const r = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + Buffer.from(`${KEY()}:${SECRET()}`).toString('base64') },
        body: JSON.stringify({ amount: PRICE * 100, currency: 'INR', receipt: `prem_${String(req.user._id).slice(-8)}_${Date.now() % 1e8}`, notes: { user: String(req.user._id) } }),
      });
      const o = await r.json();
      if (!r.ok || !o.id) return res.status(502).json({ message: 'Payment could not start. Try again.' });
      orderId = o.id;
    }
    await User.updateOne({ _id: req.user._id }, { $set: { premiumOrder: orderId } });
    res.json({ keyId: KEY(), orderId, amount: PRICE * 100, currency: 'INR' });
  } catch (e) { next(e); }
});

const rz = async (path, method = 'GET', body) => {
  const r = await fetch('https://api.razorpay.com/v1' + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + Buffer.from(`${KEY()}:${SECRET()}`).toString('base64') },
    body: body ? JSON.stringify(body) : undefined,
  });
  return r.json().catch(() => ({}));
};
async function reallyPaid(oid, pid) {
  let p = await rz(`/payments/${encodeURIComponent(pid)}`);
  if (p.status === 'authorized') p = await rz(`/payments/${encodeURIComponent(pid)}/capture`, 'POST', { amount: PRICE * 100, currency: 'INR' });
  if (p.status === 'authorized') p = await rz(`/payments/${encodeURIComponent(pid)}`);
  return p.status === 'captured' && p.order_id === oid && p.amount === PRICE * 100;
}

// Step 2: Razorpay sends back a signature. Only a payment Razorpay really signed for this user's order turns Premium on.
router.post('/verify', async (req, res, next) => {
  try {
    if (!razorpayOn()) return res.status(503).json({ message: 'Online payment is not switched on yet' });
    const { razorpay_order_id: oid, razorpay_payment_id: pid, razorpay_signature: sig } = req.body || {};
    if ([oid, pid, sig].some((v) => typeof v !== 'string' || !v)) return res.status(400).json({ message: 'Payment details missing' });
    const want = crypto.createHmac('sha256', SECRET()).update(`${oid}|${pid}`).digest('hex');
    const a = Buffer.from(want), b = Buffer.from(sig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(400).json({ message: 'Payment could not be confirmed' });
    // Ask Razorpay itself: the money must really be captured, for this order and this amount
    if (!process.env.RAZORPAY_TEST_STUB && !(await reallyPaid(oid, pid))) {
      return res.status(402).json({ message: 'Payment is not complete yet. You were not given Premium.' });
    }
    // the order must be the one made for this user, and it can be used only once (turnOn clears it)
    const on = await turnOn(req.user._id, { premiumOrder: oid });
    if (!on) return res.status(409).json({ message: 'This payment was already used or does not match your account' });
    res.status(201).json(await status(req.user._id));
  } catch (e) { next(e); }
});

router.get('/config', (req, res) => res.json({ online: razorpayOn(), price: PRICE }));

// Balance payment (used when online payment is off)
router.post('/buy', async (req, res, next) => {
  try {
    if (razorpayOn()) return res.status(400).json({ message: 'Please pay online' });
    await settle(req.user._id);
    const now = new Date();
    const bought = await User.findOneAndUpdate(
      { _id: req.user._id, balance: { $gte: PRICE }, $or: [{ premiumUntil: null }, { premiumUntil: { $lte: now } }] },
      { $inc: { balance: -PRICE }, $set: { premiumStart: now, premiumUntil: new Date(now.getTime() + DAYS * 864e5), premiumPaid: PRICE, premiumSettled: false } },
      { new: true });
    if (!bought) {
      const s = await status(req.user._id);
      return res.status(s.active ? 409 : 402).json({ message: s.active ? 'You already have Premium' : `You need ₹${PRICE} in your balance`, ...s });
    }
    res.status(201).json(await status(req.user._id));
  } catch (e) { next(e); }
});

// Admin: give Premium to someone for free, take it away, or see who has it
const admin = (req, res, next) => (isAdmin(req.user) ? next() : res.status(403).json({ message: 'Not allowed' }));
const byEmail = (b) => (typeof b.email === 'string' ? b.email.trim().toLowerCase() : '');

router.get('/admin/list', admin, async (req, res, next) => {
  try {
    const users = await User.find({ premiumUntil: { $gt: new Date() } }).select('name email premiumUntil premiumPaid').sort({ premiumUntil: -1 }).limit(200).lean();
    res.json({ users: users.map((u) => ({ id: u._id, name: u.name, email: u.email, until: u.premiumUntil, free: !u.premiumPaid })) });
  } catch (e) { next(e); }
});

router.post('/admin/grant', admin, async (req, res, next) => {
  try {
    const days = Number(req.body.days) || 30;
    if (!Number.isInteger(days) || days < 1 || days > 3650) return res.status(400).json({ message: 'Days must be 1 to 3650' });
    const now = new Date();
    const user = await User.findOneAndUpdate({ email: byEmail(req.body) },
      { $set: { premiumStart: now, premiumUntil: new Date(now.getTime() + days * 86400000), premiumPaid: 0, premiumSettled: true, premiumOrder: null } }, { new: true });
    if (!user) return res.status(404).json({ message: 'No user with that email' });
    res.json({ name: user.name, until: user.premiumUntil });
  } catch (e) { next(e); }
});

router.post('/admin/revoke', admin, async (req, res, next) => {
  try {
    const user = await User.findOneAndUpdate({ email: byEmail(req.body) }, { $set: { premiumUntil: null, premiumSettled: true } }, { new: true });
    if (!user) return res.status(404).json({ message: 'No user with that email' });
    res.json({ name: user.name });
  } catch (e) { next(e); }
});

module.exports = router;
