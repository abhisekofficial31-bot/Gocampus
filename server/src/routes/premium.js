// Gigs Premium: Rs 50 for 30 days, needed to accept gigs. Paid from the app balance for now.
const router = require('express').Router();
const User = require('../models/User');
const Task = require('../models/Task');
const { protect } = require('../middleware/auth');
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

router.post('/buy', async (req, res, next) => {
  try {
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

module.exports = router;
