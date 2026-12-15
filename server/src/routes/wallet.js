// Balance held in the app, the seller's UPI ID, and withdrawals that an admin pays by hand.
const router = require('express').Router();
const User = require('../models/User');
const Withdrawal = require('../models/Withdrawal');
const { protect, isAdmin } = require('../middleware/auth');

router.use(protect);
const UPI = /^[a-z0-9._-]{1,40}@[a-z][a-z0-9]{1,20}$/;

router.get('/', async (req, res, next) => {
  try {
    const me = await User.findById(req.user._id).select('balance upiId').lean();
    const withdrawals = await Withdrawal.find({ user: me._id }).sort({ createdAt: -1 }).limit(15).lean();
    res.json({ balance: me.balance || 0, upiId: me.upiId || '', withdrawals });
  } catch (e) {
    next(e);
  }
});

router.put('/upi', async (req, res, next) => {
  try {
    const upiId = typeof req.body.upiId === 'string' ? req.body.upiId.trim().toLowerCase() : '';
    if (upiId && !UPI.test(upiId)) return res.status(400).json({ message: 'Enter a UPI ID like name@bank. A phone number alone will not work.' });
    await User.updateOne({ _id: req.user._id }, { upiId });
    res.json({ upiId });
  } catch (e) {
    next(e);
  }
});

// Any amount from 1 rupee up to the whole balance
router.post('/withdraw', async (req, res, next) => {
  try {
    const amount = Number(req.body.amount);
    if (!Number.isInteger(amount) || amount < 1) return res.status(400).json({ message: 'Enter a whole number of rupees' });
    const me = await User.findById(req.user._id).select('upiId').lean();
    if (!me.upiId) return res.status(400).json({ message: 'Add your UPI ID first, so we know where to send it' });
    if (await Withdrawal.countDocuments({ user: req.user._id, status: 'pending' }) >= 5) return res.status(429).json({ message: 'You already have 5 withdrawals waiting' });
    const taken = await User.findOneAndUpdate({ _id: req.user._id, balance: { $gte: amount } }, { $inc: { balance: -amount } }, { new: true });
    if (!taken) return res.status(402).json({ message: 'That is more than your balance' });
    try {
      await Withdrawal.create({ user: req.user._id, amount, upi: me.upiId });
    } catch (e) {
      await User.updateOne({ _id: req.user._id }, { $inc: { balance: amount } });
      throw e;
    }
    res.status(201).json({ balance: taken.balance });
  } catch (e) {
    next(e);
  }
});

// Admin: pay or refuse withdrawals, and add balance to someone (until real payments are connected)
const admin = (req, res, next) => (isAdmin(req.user) ? next() : res.status(403).json({ message: 'Not allowed' }));

router.get('/admin/withdrawals', admin, async (req, res, next) => {
  try {
    const list = await Withdrawal.find({ status: 'pending' }).sort({ createdAt: 1 }).limit(100).lean();
    const out = await Promise.all(list.map(async (w) => ({ ...w, user: await User.findById(w.user).select('name email phone').lean() })));
    res.json({ withdrawals: out });
  } catch (e) {
    next(e);
  }
});

router.patch('/admin/withdrawals/:id', admin, async (req, res, next) => {
  try {
    const { action } = req.body;
    if (!['paid', 'reject'].includes(action)) return res.status(400).json({ message: 'Bad request' });
    const w = await Withdrawal.findOneAndUpdate({ _id: req.params.id, status: 'pending' }, { status: action === 'paid' ? 'paid' : 'rejected' }, { new: true });
    if (!w) return res.status(409).json({ message: 'Already handled' });
    if (action === 'reject') await User.updateOne({ _id: w.user }, { $inc: { balance: w.amount } });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.post('/admin/credit', admin, async (req, res, next) => {
  try {
    const amount = Number(req.body.amount);
    if (!Number.isInteger(amount) || amount < 1 || amount > 100000) return res.status(400).json({ message: 'Enter whole rupees, 1 to 100000' });
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const user = await User.findOneAndUpdate({ email }, { $inc: { balance: amount } }, { new: true });
    if (!user) return res.status(404).json({ message: 'No user with that email' });
    res.json({ name: user.name, balance: user.balance });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
